#!/usr/bin/env python3
"""La marche des laitières: de leur place au pré jusqu'à leur stalle, calculée sur l'heure le long du trajet écrit.

Usage: python3 -I marche_ferme.py [--json]     (instantané; code 1 si la traite s'ouvre avant la première bête, ou cinq minutes avant la dernière)
Le même calcul est celui que le jeu ferait: une fonction de l'heure seule, donc rien à sauvegarder ni à transmettre.
Chaque bête va de sa place au bout du trajet (`trajets` dans ferme.json), à `marche.pas` mètres par seconde réelle, sans
doubler: au moins `marche.ecart` mètres derrière celle de devant. À l'auge du passage, deux têtes de front: chacune y
boit `marche.boire` secondes. Le matin, le même chemin à rebours, sans arrêt.
Puis la rentrée à deux (tranche 3): les bêtes appelées l'une après l'autre, toutes les `marche.appel` secondes (le temps
de se parler), jusqu'à la barrière; la file est prête quand la dernière y est.
"""
import json
import math
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))


def lire(nom):
    with open(os.path.join(ICI, nom), encoding='utf-8') as f:
        return json.load(f)


def longueur(points):
    return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(points, points[1:]))


def marche(f, seconde_par_heure=125):
    r, els = f['marche'], {e['id']: e for e in f['elements']}
    chemin = f['trajets'][0]['points'][::-1]  # écrit de l'étable au pré: le soir, on le prend à rebours
    auge = els[r['auge']]
    # Le point du trajet le plus près de l'auge, en mètres depuis la barrière.
    loin, s = (99, 0), 0
    for a, b in zip(chemin, chemin[1:]):
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        for k in range(101):
            loin = min(loin, (math.hypot(a[0] + (b[0] - a[0]) * k / 100 - auge['x'], a[1] + (b[1] - a[1]) * k / 100 - auge['y']), s + l * k / 100))
        s += l
    a_l_auge = loin[1]
    betes = []
    for e in f['elements']:
        if e.get('quand') == 'laitieres-au-pre':
            nom = e['id'].removesuffix('-au-pre')
            stalle = els[nom + '-a-l-etable']
            pre = math.hypot(chemin[0][0] - e['x'], chemin[0][1] - e['y'])
            fin = math.hypot(stalle['x'] - chemin[-1][0], stalle['y'] - chemin[-1][1])
            betes.append({'nom': nom, 'pre': pre, 'fin': fin})
    betes.sort(key=lambda b: b['pre'])  # la plus proche de la barrière passe la première
    v, ecart = r['pas'], r['ecart'] / r['pas']
    porte, boit = -99.0, []
    for k, b in enumerate(betes):
        porte = max(b['pre'] / v, porte + ecart)
        b['barriere'] = porte
        arrivee = porte + a_l_auge / v
        if k >= 2:
            arrivee = max(arrivee, boit[k - 2])
        boit.append(max(arrivee + r['boire'], boit[-1] if boit else 0))
        b['auge'] = arrivee
        b['stalle'] = boit[-1] + (longueur(chemin) - a_l_auge + b['fin']) / v
        b['metres'] = b['pre'] + longueur(chemin) + b['fin']
    appel = max(r['appel'] * (k + 1) + b['pre'] / v for k, b in enumerate(betes))
    minute = 60 / seconde_par_heure
    tout = max(b['stalle'] for b in betes)
    return {'pas': v, 'trajet_m': round(longueur(chemin), 1), 'auge_a_m': round(a_l_auge, 1), 'betes': [{k: (round(x, 1) if isinstance(x, float) else x) for k, x in b.items()} for b in betes],
            'secondes': round(tout, 1), 'minutes_de_jeu': round(tout * minute, 1), 'premiere_a_la_barriere_min': round(betes[0]['barriere'] * minute, 1), 'derniere_a_la_barriere_min': round(betes[-1]['barriere'] * minute, 1),
            'matin_secondes': round(max(b['metres'] for b in betes) / v + 3 * ecart, 1),
            'file_a_deux_secondes': round(appel, 1), 'file_jusqu_aux_stalles_secondes': round(appel + tout - betes[0]['barriere'], 1)}


if __name__ == '__main__':
    F = lire('ferme.json')
    m = marche(F)
    h = {x['id']: x for x in F['horaires']}
    m['depart'], m['traite'] = h['pre']['a'], h['etable']['de']
    print(json.dumps(m, ensure_ascii=False, indent=1))
    m['premiere_a_sa_stalle_min'] = round(min(b['stalle'] for b in m['betes']) * 60 / 125, 1)
    tard = m['depart'] + m['premiere_a_sa_stalle_min'] > m['traite'] or m['depart'] + m['minutes_de_jeu'] > m['traite'] + 5
    ferme_tot = h['passage-du-soir']['de'] > m['depart'] or h['passage-du-soir']['a'] < m['depart'] + m['derniere_a_la_barriere_min']
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'marche.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(m, f, ensure_ascii=False, indent=1)
            f.write('\n')
    print('La première est à sa stalle %.1f minutes de jeu après le départ, la dernière %.1f; traite ouverte %d minutes après: %s' % (m['premiere_a_sa_stalle_min'], m['minutes_de_jeu'], m['traite'] - m['depart'], 'TROP TARD' if tard else 'à temps'), '; barrière', 'MAL OUVERTE' if ferme_tot else 'ouverte tout du long')
    sys.exit(1 if tard or ferme_tot else 0)
