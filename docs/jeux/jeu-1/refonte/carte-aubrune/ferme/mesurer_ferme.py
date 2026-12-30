#!/usr/bin/env python3
"""Mesure les vides de la ferme d'Aubrune, tranche par tranche, saison par saison, à midi et à 21 h.

Usage: python3 -I mesurer_ferme.py [--json]     (une trentaine de secondes; écrit mesures.json avec --json)

Trois états, cumulés: la tranche 1 seule, 1 et 2, 1 à 3. À chaque case où l'on marche dans la zone de la ferme (tous
verrous levés, ferme habitée):
1. « Rien à faire »: la méthode de l'essai QC01 (`tests/friche-du-tunnel.test.ts`). Un cadre de 14 m sur 10,28 m,
   tourné de 45 degrés, centré sur le joueur; il est vide s'il ne contient aucun meuble qui a une brique.
   LE VRAI CHIFFRE (`vrai`) retire:
   - ce qui met deux jours ou plus à revenir (`respawnDays` lu dans fiches.json, ou dans la fiche du jeu);
   - une récolte sans butin dans la saison, sauf un soin, qui se voit;
   - le fourrage (trèfle, liseron, pissenlits, meules à foin, et le saule hors de l'hiver), les sièges, ce qui se lit;
   - tout GESTE posé trois fois ou plus dans le plan, tous meubles confondus: cinq bêtes à nourrir, c'est un seul geste;
   - ce qui ne paraît qu'une fois (le veau) ou un jour sur trois (un ruban).
   `avec_repetes` garde les gestes posés trois fois ou plus: ce qui reste vide n'a rien du tout, même répété.
   `tout_compte` ne retire que la repousse et le veau.
2. « Rien à voir ni à faire »: la méthode de `../ajouts-2026-12-28/mesurer_vides.py`. Le cadre par défaut du
   jeu (18 m sur 13,2 m) ne contient ni objet, ni bâtiment, ni repère, ni eau; plus grande surface d'un
   seul tenant. Les arbres semés ne comptent pas.
Puis, pour chaque tranche: les cinq plus grands vides du VRAI compte (surface, boîte, chemin le plus proche, décision écrite dans
`ferme.json`), et la part du vrai vide le long de chaque chemin (à 1,5 m de son axe).
Les insectes se comptent à part. Seul le cœur d'une zone compte (la moitié au centre), si une espèce peut s'y poser à cette
heure et en cette saison.
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('mv', os.path.join(ICI, '..', 'ajouts-2026-12-28', 'mesurer_vides.py'))
MV = importlib.util.module_from_spec(spec)
spec.loader.exec_module(MV)


def dossier(*c):
    d = os.path.join(MV.JEU, 'donnees', 'commun', *c)
    return {f[:-5]: MV.lire(d, f) for f in os.listdir(d) if f.endswith('.json')}


FERME, FICHES, RESSOURCES, INSECTES = MV.lire(ICI, 'ferme.json'), dossier('meubles'), dossier('ressources'), dossier('insectes')
SAISONS = ('spring', 'summer', 'autumn', 'winter')
NOMS = {'spring': 'printemps', 'summer': 'été', 'autumn': 'automne', 'winter': 'hiver'}
MIDI, SOIR = 720, 1260
TRANCHES = {1: 'tranche 1', 2: 'tranches 1 et 2', 3: 'tranches 1 à 3'}
NEUVES = {k: f['contenu'] for k, f in MV.lire(ICI, 'fiches.json')['fichiers'].items()}
PETITS = [k for k, f in FERME['fiches_neuves'].items() if f.get('famille') == 'petit']
FOURRAGE = [k for k, f in FERME['fiches_neuves'].items() if f.get('famille') == 'fourrage']
X0, X1, Y0, Y1 = 130, 334, 138, 204
EST = 214  # à l'ouest de cette ligne, les lieux de la tranche 1


def modele(type_):
    """Ce que le plan dit d'un type: (taille, solide, saisons où il y a un geste)."""
    if type_ in FERME['fiches_neuves']:
        n = FERME['fiches_neuves'][type_]
        return n['taille'], n['solide'], n['saisons']
    f, saisons = FICHES[type_], set()
    for b in f['bricks']:
        if b['brick'] != 'harvest':
            saisons |= set(SAISONS)
        else:
            for l in ressource(b['resource'])['loot']:
                saisons |= set(l['seasons'] or SAISONS)
    return [f['size']['w'], f['size']['h']], f['solid'], [s for s in SAISONS if s in saisons]


def present(e, saison, minute):
    q = FERME['conditions'].get(e.get('quand') or '', {})
    if q.get('defait'):
        return False  # un piquet sur trois jours: jamais compté
    plages = q.get('plages', [[0, 1440]])
    if not any(a <= minute < b if a <= b else minute >= a or minute < b for a, b in plages):
        return False
    return saison in q.get('saisons', SAISONS)


def ressource(nom):
    return NEUVES.get('donnees/commun/ressources/%s.json' % nom) or RESSOURCES[nom]


def briques(type_):
    return (NEUVES.get('donnees/commun/meubles/%s.json' % type_) or FICHES[type_])['bricks']


def le_geste(type_):
    """Le geste, et non le meuble: nourrir Duchesse ou Réglisse, c'est nourrir; remplir une auge ou l'eau des abeilles, c'est remplir."""
    if FERME['fiches_neuves'].get(type_, {}).get('famille') == 'bete':
        return 'traire' if type_.endswith('-a-traire') else 'nourrir une bête'
    for b in briques(type_):
        if b['brick'] == 'care':
            return 'soin: ' + b['count']
        if b['brick'] == 'harvest':
            return 'récolte: ' + b['resource']
    return type_


def repetes(tranche):
    """Les types dont le geste se répète: trois fois ou plus dans le plan, tous types confondus."""
    n = {}
    for e in elements(tranche):
        g = le_geste(e['type'])
        n[g] = n.get(g, 0) + 1
    return {t for t in {e['type'] for e in elements(tranche)} if n[le_geste(t)] >= 3}


def rare(e):
    """Ce qui ne paraît qu'une fois, plus tard dans l'histoire (le veau)."""
    return bool(FERME['conditions'].get(e.get('quand') or '', {}).get('rare'))


def elements(tranche):
    return [e for e in FERME['elements'] if e['tranche'] <= tranche]


def emprise(e):
    (w, h), solide, _ = modele(e['type'])
    return (h, w, solide) if e['rotation'] % 2 else (w, h, solide)


def boite(e, j=0.01):
    w, h, _ = emprise(e)
    return e['x'] - w / 2 + j, e['y'] - h / 2 + j, w - 2 * j, h - 2 * j


def zone_ferme():
    z = np.zeros((MV.H, MV.L), bool)
    z[Y0:Y1, X0:X1] = True
    return z & MV.polygone(MV.PLAN['zones']['F']['poly'])


def pleins():
    legende, codes = MV.sols()
    plein = np.isin(codes, [legende.index(n) for n in MV.PLEINS if n in legende])
    plein |= MV.rectangles([(r['x'], r['y'], r['w'], r['h']) for r in MV.CARTE['blocked'] if r['y'] < MV.H])
    return plein | MV.solides()


PLEIN, ZONE = pleins(), zone_ferme()


def libre(tranche, saison='winter', minute=MIDI):
    boites = [boite(e) for e in elements(tranche) if present(e, saison, minute) and emprise(e)[2]]
    return MV.atteintes(PLEIN | MV.rectangles(boites)) & ZONE


def anciens():
    return [o for o in MV.CARTE['objects'] if o['type'] != 'obstacle-de-verrou' and not (o.get('when') and o['id'].startswith('fete'))]


def siege(type_):
    """Un meuble où l'on ne fait que s'asseoir."""
    if type_ in FERME['fiches_neuves']:
        return FERME['fiches_neuves'][type_].get('famille') == 'siege'
    b = FICHES[type_]['bricks']
    return bool(b) and all(k['brick'] == 'sit' for k in b)


def lent(type_):
    """Tout ce qu'on y fait met deux jours ou plus à revenir (ou ne revient pas): cueilli, il ne compte plus."""
    b = briques(type_)
    return bool(b) and all(k['brick'] == 'read' or (k['brick'] == 'harvest' and (ressource(k['resource'])['respawnDays'] or 99) > 1) for k in b) and any(k['brick'] == 'harvest' for k in b)


def fourrage(type_, saison):
    return type_ in FOURRAGE or saison in FERME['fiches_neuves'].get(type_, {}).get('fourrage_en', [])


def muet(type_):
    """On ne fait qu'y lire ou y regarder."""
    b = briques(type_)
    return bool(b) and all(k['brick'] == 'read' for k in b)


def buts(tranche, saison, minute=MIDI, vrai=True):
    """Ce que l'on peut faire: tout, ou seulement ce que retient le vrai chiffre."""
    rep = () if vrai == 'repetes' else repetes(tranche)
    def compte(t):
        if saison not in modele(t)[2] or lent(t):
            return False
        return not vrai or not (siege(t) or fourrage(t, saison) or muet(t) or t in rep or saison in FERME['fiches_neuves'].get(t, {}).get('lecture', []))
    pts = [(o['x'], o['y']) for o in anciens() if compte(o['type'])]
    pts += [(e['x'], e['y']) for e in elements(tranche) if not rare(e) and present(e, saison, minute) and compte(e['type'])]
    return np.array(pts, float)


def dans_le_cadre(px, py, x, y, large, profond):
    r = math.sqrt(0.5)
    return abs(px - x + py - y) * r <= large / 2 and abs(px - x - py + y) * r <= profond / 2


def cadre(cases, pts, large, profond):
    ys, xs = np.nonzero(cases)
    r = math.sqrt(0.5)
    vide = np.zeros_like(cases)
    for d in range(0, len(xs), 2000):
        cx, cy = xs[d:d + 2000] + 0.5, ys[d:d + 2000] + 0.5
        dx, dy = pts[None, :, 0] - cx[:, None], pts[None, :, 1] - cy[:, None]
        dedans = (np.abs(dx + dy) * r <= large / 2) & (np.abs(dx - dy) * r <= profond / 2)
        vide[ys[d:d + 2000], xs[d:d + 2000]] = ~dedans.any(axis=1)
    return vide


def par_chemin(vide, cases):
    """La part de vide à 1,5 m de chaque chemin de la ferme."""
    out, n = {}, dict(MV.PLAN['noeuds'])
    ys, xs = np.mgrid[0:MV.H, 0:MV.L] + 0.5
    for a in MV.PLAN['aretes']:
        p, q = n[a['a']], n[a['b']]
        dx, dy = q['x'] - p['x'], q['y'] - p['y']
        t = np.clip(((xs - p['x']) * dx + (ys - p['y']) * dy) / (dx * dx + dy * dy), 0, 1)
        bande = cases & (np.hypot(xs - p['x'] - t * dx, ys - p['y'] - t * dy) <= 1.5)
        if bande.sum() >= 20 and min(p['x'], q['x']) >= X0:
            nom = '%s, de (%g ; %g) à (%g ; %g)' % (a['nom'] or 'sentier', p['x'], p['y'], q['x'], q['y'])
            out[nom] = part(vide, bande)
    return out


def aux_chemins(ys, xs):
    """Mètres du bord du vide au chemin le plus proche, et son nom."""
    mieux = (999, '')
    for a in MV.PLAN['aretes']:
        p, q = MV.PLAN['noeuds'][a['a']], MV.PLAN['noeuds'][a['b']]
        dx, dy = q['x'] - p['x'], q['y'] - p['y']
        t = np.clip(((xs + 0.5 - p['x']) * dx + (ys + 0.5 - p['y']) * dy) / (dx * dx + dy * dy), 0, 1)
        mieux = min(mieux, (round(float(np.hypot(xs + 0.5 - p['x'] - t * dx, ys + 0.5 - p['y'] - t * dy).min()), 1), a['nom'] or 'sentier'))
    return mieux


def voisins(m, n):
    """Combien de cases vraies dans le carré de 2n + 1 autour de chaque case."""
    c = np.cumsum(np.cumsum(np.pad(m.astype(int), ((n + 1, n), (n + 1, n))), 0), 1)
    d = 2 * n + 1
    return c[d:, d:] - c[:-d, d:] - c[d:, :-d] + c[:-d, :-d]


def taches(vide, cases):
    """Les vides, séparés là où ils ne tiennent que par un col de moins de 7 m: sans cela, tout se touche."""
    coeur = vide & (voisins(cases & ~vide, 3) == 0)
    label, n = np.zeros(vide.shape, int), 0
    for m2, x, y in MV.morceaux(coeur):
        if m2 < 10:
            break
        n += 1
        label[morceau(coeur, x, y)] = n
    for _ in range(40):  # chaque cœur reprend, pas à pas, les cases vides autour de lui
        for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            v = np.roll(label, d, (0, 1))
            label = np.where((label == 0) & vide, v, label)
    return sorted((label == i for i in range(1, n + 1)), key=lambda t: -t.sum())


def grands_vides(vide, cases, tranche, combien=5):
    out = []
    for t in taches(vide, cases)[:combien]:
        ys, xs = np.nonzero(t)
        m = np.argmin((xs - xs.mean()) ** 2 + (ys - ys.mean()) ** 2)
        loin, nom = aux_chemins(ys, xs)
        d = next((d for d in FERME['vides'] if tranche in d['tranches'] and t[int(d['y']), int(d['x'])]), None)
        out.append({'m2': int(t.sum()), 'centre': [int(xs[m]), int(ys[m])], 'boite': [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1],
                    'chemin': nom, 'au_chemin': loin, 'decision': d and d['decision'], 'nom': d and d['nom']})
    return out


def morceau(m, x, y):
    """La tache d'un seul tenant qui contient (x ; y)."""
    out = np.zeros_like(m)
    out[y, x], pile = True, [(y, x)]
    while pile:
        j, i = pile.pop()
        for b, a in ((j - 1, i), (j + 1, i), (j, i - 1), (j, i + 1)):
            if 0 <= b < MV.H and 0 <= a < MV.L and m[b, a] and not out[b, a]:
                out[b, a] = True
                pile.append((b, a))
    return out


def fixes():
    """Bâtiments, repères et eau: ce que la mesure « à voir » compte en plus des objets."""
    base = MV.presents(True)
    n = sum(1 for o in MV.CARTE['objects'] if not o.get('when') and o['type'] not in ('obstacle-de-verrou', 'terre-cultivable'))
    return [p for p in base[n:] if X0 - 12 < p[0] < X1 + 12 and Y0 - 12 < p[1] < Y1 + 12]


FIXES = fixes()


def a_voir(tranche, saison, minute):
    pts = [(o['x'], o['y']) for o in anciens() if not o.get('when') and o['type'] != 'terre-cultivable'] + FIXES
    for e in elements(tranche):
        if present(e, saison, minute) and not rare(e):
            w, h, _ = emprise(e)
            pts += [(e['x'] - w / 2 + 0.5 + i, e['y'] - h / 2 + 0.5 + j) for i in range(max(1, int(w))) for j in range(max(1, int(h)))]
    return np.array(pts, float)


def zones_insectes(saison, minute, neuves):
    """Le cœur des zones où une espèce d'Aubrune peut se poser maintenant: celles du jeu, puis celles du plan."""
    ici = [z for z in MV.lire(MV.JEU, 'donnees', 'lieux', 'aubrune', 'nature.json')['zones'] if z['terrain'] != 'reverberes']
    pts = []
    for z in ici + (FERME['zones_insectes'] if neuves else []):
        for i in INSECTES.values():
            r = i['rarity']
            a, b = r['hours']['from'], r['hours']['to']
            heure = a == b or (a <= minute < b if a < b else minute >= a or minute < b)
            if 'aubrune' in i['places'] and z['terrain'] in i['terrains'] and heure and saison in (r['seasons'] or SAISONS):
                q = z['area']
                pts += [(x, y) for x in np.arange(q['x'] + q['w'] / 4, q['x'] + 3 * q['w'] / 4 + 0.1) for y in np.arange(q['y'] + q['h'] / 4, q['y'] + 3 * q['h'] / 4 + 0.1)]
                break
    return np.array(pts or [(-99, -99)], float)


def part(vide, cases):
    return round(100 * float((vide & cases).sum()) / float(cases.sum()), 1)


def mesurer(tranche, minute=MIDI):
    out, cartes = {}, {}
    ouest = np.mgrid[0:MV.H, 0:MV.L][1] < EST
    for s in SAISONS:
        cases = libre(tranche, s, minute)
        points = buts(tranche, s, minute)
        vrai = cadre(cases, points, 14, 10.28)
        tout = cadre(cases, buts(tranche, s, minute, False), 14, 10.28)
        presque = cadre(cases, buts(tranche, s, minute, 'repetes'), 14, 10.28)
        volent = [cadre(cases, np.vstack([points, zones_insectes(s, minute, neuves)]), 14, 10.28) for neuves in (False, tranche > 1)]
        voir = cadre(cases, a_voir(tranche, s, minute), MV.LARGE, MV.PROFOND)
        cartes[s] = vrai
        vu = MV.morceaux(voir) or [(0, 0, 0)]
        out[s] = {'praticable': int(cases.sum()),
                  'rien_a_faire': {'vrai': part(vrai, cases), 'vrai_a_l_ouest': part(vrai, cases & ouest), 'avec_repetes': part(presque, cases), 'tout_compte': part(tout, cases),
                                   'avec_insectes_du_jeu': part(volent[0], cases), 'avec_insectes_du_plan': part(volent[1], cases),
                                   'grands_vides': grands_vides(vrai, cases, tranche), 'par_chemin': par_chemin(vrai, cases)},
                  'rien_a_voir_ni_a_faire': {'plus_grand_vide': list(vu[0]), 'total': int(voir.sum()), 'part': part(voir, cases)}}
    return out, cartes


if __name__ == '__main__':
    res = {}
    for t in (0, 1, 2, 3):
        nom = TRANCHES.get(t, "aujourd'hui")
        res[nom] = {'midi': mesurer(t)[0], '21 h': mesurer(t, SOIR)[0]}
        for quand, r in res[nom].items():
            for s in SAISONS:
                f = r[s]['rien_a_faire']
                print('%-16s %-5s %-9s vrai %5.1f %% (ouest %5.1f %%), avec répétés %5.1f %%, tout compté %5.1f %%, insectes %5.1f %%' % (nom, quand, NOMS[s], f['vrai'], f['vrai_a_l_ouest'], f['avec_repetes'], f['tout_compte'], f['avec_insectes_du_plan']),
                      '| rien à voir', r[s]['rien_a_voir_ni_a_faire']['plus_grand_vide'][0], 'm²')
        if t:
            f = res[nom]['midi']['spring']['rien_a_faire']
            for g in f['grands_vides']:
                print('   %5d m² autour de %s, %s, à %.1f m du chemin (%s): %s' % (g['m2'], g['centre'], g['boite'], g['au_chemin'], g['chemin'], g['decision'] or 'SANS DÉCISION'))
            print('   le long des chemins:', '; '.join('%s %g %%' % x for x in f['par_chemin'].items()))
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'mesures.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(res, f, ensure_ascii=False, indent=1)
            f.write('\n')
