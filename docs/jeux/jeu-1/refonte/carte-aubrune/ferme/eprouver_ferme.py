#!/usr/bin/env python3
"""Éprouve controler_ferme.py: chaque erreur volontaire, posée sur une copie du plan, doit être refusée.

Usage: python3 -I eprouver_ferme.py     (près de six minutes: au moins dix minutes de délai; code 1 si une erreur passe)
"""
import copy
import json
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

ICI = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(ICI, 'ferme.json'), encoding='utf-8') as f:
    PLAN = json.load(f)


def ote(*ids):
    return lambda d, e: d.update(elements=[x for x in d['elements'] if x['id'] not in ids])


def bouge(ident, **k):
    return lambda d, e: e[ident].update(k)


def condition(nom, **k):
    return lambda d, e: d['conditions'][nom].update(k)


ERREURS = [
    ('barrière retirée', ote('barriere-fermee', 'barriere-ouverte'), 'il faut une barrière'),
    ('pan de clôture retiré', ote('cloture-1'), 'ne ferme pas'),
    ('vantail loin de son gond', bouge('barriere-ouverte', y=164.5), 'gond'),
    ('vantail en travers', bouge('barriere-ouverte', x=161, y=169.5), 'bouche le passage'),
    ('barrière ouverte la nuit', condition('barriere-ouverte', plages=[[480, 540], [1065, 480]]), 'la barrière ouverte'),
    ('barrière fermée au passage', lambda d, e: (d['conditions']['barriere-ouverte'].update(plages=[[600, 615]]), d['conditions']['barriere-fermee'].update(plages=[[615, 600]])), 'les bêtes passent'),
    ('pré sans eau', ote('pompe-du-pre'), "pas de point d'eau"),
    ('étable sans eau', ote('auge-de-l-etable-2'), "à l'étable, son mufle"),
    ('bête qui boit de loin', bouge('reglisse-au-pre', x=150.5), 'elle boirait'),
    ('corde trop courte', bouge('pompe-pre-bas', y=172.5), 'la corde fait'),
    ('vaches côte à côte', lambda d, e: [e[n + '-a-l-etable'].update(x=185.5 + k) for k, n in enumerate(('duchesse', 'reglisse', 'biscotte', 'lune'))], 'aucun flanc'),
    ("poteau dans l'allée", lambda d, e: e['etable']['poteaux'].append([188.5, 176.4]), "milieu d'une allée"),
    ('poteau devant une stalle', lambda d, e: e['etable']['poteaux'].append([187.9, 177.9]), "barre l'entrée"),
    ('tabouret dehors', bouge('tabouret-de-traite', y=179.5), 'hors du toit'),
    ('Paulin à côté de son siège', lambda d, e: d['habitants'][2].update(y=177.5), 'siège'),
    ("Margot loin de l'étal", lambda d, e: d['habitants'][1].update(x=198, y=159), 'trop loin'),
    ('banc devant une meule de saison', bouge('banc-du-noyer', regarde='biscotte-au-pre'), "partie de l'année"),
    ('banc de dos', bouge('banc-du-rucher', rotation=1), 'droit devant'),
    ('banc derrière la haie', bouge('banc-du-rucher', x=267, y=176, rotation=1), 'droit devant'),
    ('panneau de dos', bouge('panneau-du-rucher', rotation=0), 'tourne le dos'),
    ('piquet égaré', bouge('piquet-4', x=300.5, y=172.5), 'on ne voit pas'),
    ('file loin de la cour', ote('piquet-1'), 'ne ramène pas'),
    ('deux robes pareilles', lambda d, e: d['fiches_neuves']['biscotte'].update(d['fiches_neuves']['duchesse']), 'même robe'),
    ('ornière oubliée', ote('orniere-2'), 'le dessin dit'),
    ('objet sur le chemin', bouge('trefle-rive-1', y=157.5), 'sur le chemin'),
    ("objet dans l'eau", bouge('banc-rive-2', y=136), 'case prise'),
    # Version 4: portes, trajets, vol, cordes, liens, heures, vides.
    ('étal devant la porte du logis', bouge('etal-de-margot', x=204, y=154.5), 'devant la porte (logis)'),
    ('tas devant la porte de la grange', bouge('tas-de-fumier', x=193, y=167), 'devant la porte (grange)'),
    ('meule sur le trajet des vaches', bouge('foin-de-la-grange', x=176, y=183), 'sur le trajet'),
    ('meule dans le couloir de vol', bouge('foin-pre-bas-1', x=277, y=178), 'couloir de vol'),
    ('ruches tournées vers la haie', bouge('ruches-1', rotation=3), 'sud-est'),
    ('laitière hors du pré à midi', bouge('duchesse-au-pre', x=170.5, y=176.5), 'hors du pré'),
    ('piquet oublié', ote('piquet-de-marquise'), "n'est pas posé"),
    ('cordes croisées', lambda d, e: (e['marquise'].update(piquet=[305.5, 168.5]), e['piquet-de-marquise'].update(x=305.5, y=168.5)), 'se croisent'),
    ('nichoir dans le cercle de corde', bouge('nichoir-du-pre-bas', x=303.5, y=163.5), "s'enroule"),
    ('un lien pour deux bêtes', lambda d, e: d['fiches_neuves']['paquerette'].update(lien='noisette'), 'deux par jour'),
    ('heure hors de la table', condition('laitieres-au-pre', plages=[[500, 1080]]), 'celles de la table'),
    ("poste d'un habitant à une autre heure", lambda d, e: next(h for h in d['horaires'] if h['id'] == 'paulin-soir').update(de=1080), 'paulin'),
    ('étable plus large que la grange', bouge('etable', x=189.5), 'dépasse du bâtiment'),
    ('ardoise devant un portillon', bouge('ardoise-du-troupeau', x=162.5, y=162.5), 'bouche portillon-nord'),
    ('étable loin de la grange', bouge('etable', y=178), "n'est pas contre la grange"),
    ('ruches au bord du chemin', bouge('ruches-1', y=165.5), "d'un chemin"),
    ('Margot du côté des clients', lambda d, e: next(h for h in d['habitants'] if h['qui'] == 'Margot').update(y=160.6), 'côté des clients'),
    ('banc enfermé par quatre haies', lambda d, e: d['elements'].extend(dict(e['cloture-1'], id='mur-%d' % k, x=x, y=y, rotation=o) for k, (x, y, o) in enumerate(((241.5, 191.5, 0), (241.5, 195.5, 0), (238.5, 193.5, 1), (243.5, 193.5, 1)))), 'pas à pied'),
    ("tas de pierres dans l'ouverture", bouge('pierres-du-labour-1', x=162.5, y=169.5), "dans l'ouverture"),
    ('auge devant une stalle', bouge('auge-du-sud', x=188, y=177.5), "devant l'entrée"),
    ("portillon hors de l'axe", bouge('portillon-nord', x=160.5), "n'est pas dans l'axe"),
    ('ardoise loin de la barrière', bouge('ardoise-du-troupeau', y=176.5), 'ne peut pas lire'),
    ('identifiant en double', lambda d, e: d['elements'].append(dict(e['tas-de-fumier'], x=196.5, y=199.5)), 'identifiant en double'),
    ('meuble solide dont la récolte disparaît', lambda d, e: d.update(epreuve_disparait=['tas-de-pierres']), 'sa récolte disparaît'),
    ('grand vide sans décision', lambda d, e: d['vides'].pop(0), 'sans décision écrite'),
    ('décision qui ne vise plus rien', lambda d, e: d['vides'][1].update(x=150, y=150), 'ne tombe dans aucun'),
    ("ornière dans l'herbe", bouge('orniere-1', y=164.5), 'hors du chemin'),
    ('ornière en ligne droite', bouge('orniere-1', x=245.5, y=159.5), 'ne tourne pas là'),
    ("linge sous l'arbre de la cour", bouge('corde-de-margot', x=204, y=165.5), "à l'ombre"),
    ('ruches livrées à la tranche 1', bouge('ruches-1', tranche=1), 'sa fiche arrive à la tranche 2'),
    ("celui qui tient, loin du vantail", lambda d, e: d['tenue'].update(x=170.5, y=171.5), "n'est pas au bout du vantail"),
    ('celui qui tient, dans un mur', lambda d, e: (e['pierres-de-la-route'].update(x=166.5, y=166.5)), 'case prise'),
    # Version 7
    ('fumier contre la pompe', bouge('tas-de-fumier', x=192, y=187), "d'un point d'eau"),
    ('fumier au vent de la pompe', bouge('tas-de-fumier', x=180, y=189), 'sous son vent'),
    ('banc du noyer en plein soleil', bouge('banc-du-noyer', x=156, y=190), 'sous aucun houppier'),
    ('piquet loin de sa clôture', bouge('cloture-a-relier-2', x=175.5, y=194.5), 'un piquet sans clôture'),
    ('pan de clôture isolé', lambda d, e: d['elements'].append(dict(e['cloture-1'], id='fin', x=182.5, y=200.5, rotation=0)), 'pan de clôture isolé'),
    ('rien au bout du vantail ouvert', ote('pan-du-passage-1', 'pan-du-passage-2'), 'au bout du vantail ouvert'),
    ('trajet dans le pré aux foins', lambda d, e: d['trajets'][0]['points'].__setitem__(3, [170.5, 172]), 'sort du chemin'),
    ('indice que Lune porte toujours', lambda d, e: (d['indices'][0].update(signe='couchee'), d['fiches_neuves']['lune'].update(couchee=True)), 'le porte déjà tous les jours'),
    ('soin aux pieds de Paulin', bouge('poireaux-1', x=232.5, y=172.5), 'à moins de 1,5 m'),
    ('soin aux pieds de Paulin, épouvantail', bouge('epouvantail-champs', x=233.5, y=174.5), 'à moins de 1,5 m'),
    # Version 8
    ('vaches trop lentes pour la traite', lambda d, e: d['marche'].update(pas=1.0), 'à leur stalle quand la traite'),
    ('barrière refermée avant la file', lambda d, e: next(h for h in d['horaires'] if h['id'] == 'passage-du-soir').update(a=1083), 'la barrière est fermée quand'),
    ('raison qui cite un objet ailleurs', lambda d, e: d['vides'][-1].update(cite=['duchesse-au-pre']), "n'est pas dans ce vide"),
    # Version 8.2: ce qu'il y a autour des portes et des passages.
    ('auge devant le portillon', bouge('auge-du-passage', x=163, y=162.5), 'dans le passage (portillon-nord)'),
    ('fumier devant l\'étable', bouge('tas-de-fumier', x=188, y=179), "devant la porte (étable, au sud)"),
    ('quai devant le logis', bouge('quai-aux-bidons', x=204.5, y=154.5), 'devant la porte (logis)'),
    ('bête devant la barrière', bouge('duchesse-au-pre', x=159.5, y=169), 'dans le passage (la barrière du pré)'),
    ('barrière sans Paulin, le matin', lambda d, e: next(h for h in d['horaires'] if h['id'] == 'paulin-barriere-matin').update(de=478), 'sans Paulin'),
    # Version 8.3
    ('indice qui ne fait que tinter', lambda d, e: d['indices'][-1].pop('voir'), 'ne passe que par le son'),
    ("« rien n'y mène » au bord d'un chemin", lambda d, e: [v.update(decision="friche: rien n'y mène") for v in d['vides']], "dit que rien n'y mène"),
]


def essai(cas):
    nom, change, attendu = cas
    d = copy.deepcopy(PLAN)
    change(d, {x['id']: x for x in d['elements']})
    with tempfile.NamedTemporaryFile('w', suffix='.json', encoding='utf-8') as f:
        json.dump(d, f)
        f.flush()
        r = subprocess.run([sys.executable, '-I', os.path.join(ICI, 'controler_ferme.py'), f.name], capture_output=True, text=True)
    return nom, r.returncode == 1 and attendu in r.stdout


if __name__ == '__main__':
    with ThreadPoolExecutor(4) as pool:
        vus = list(pool.map(essai, ERREURS))
    for nom, vu in vus:
        print('%-34s %s' % (nom, 'refusée' if vu else 'PASSE'))
    print('%d erreurs refusées sur %d' % (sum(v for _, v in vus), len(vus)))
    sys.exit(0 if all(v for _, v in vus) else 1)
