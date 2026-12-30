#!/usr/bin/env python3
"""Éprouve controler_ferme.py: chaque erreur volontaire, posée sur une copie du plan, doit être refusée.

Usage: python3 -I eprouver_ferme.py     (une demi-minute; code 1 si une erreur passe)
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
    ('vantail loin de son gond', bouge('barriere-ouverte', y=164), 'gond'),
    ('vantail en travers', bouge('barriere-ouverte', rotation=0), 'gond'),
    ('barrière ouverte la nuit', condition('barriere-ouverte', plages=[[465, 510], [1095, 465]]), 'la barrière ouverte'),
    ('barrière fermée au passage', lambda d, e: (d['conditions']['barriere-ouverte'].update(plages=[[600, 615]]), d['conditions']['barriere-fermee'].update(plages=[[615, 600]])), 'les bêtes passent'),
    ('pré sans eau', ote('pompe-du-pre'), "pas de point d'eau"),
    ('étable sans eau', ote('auge-de-l-etable-2'), "à l'étable, son mufle"),
    ('bête qui boit de loin', bouge('reglisse-au-pre', x=151.5), 'elle boirait'),
    ('corde trop courte', bouge('pompe-pre-bas', y=175.5), 'la corde fait'),
    ('vaches côte à côte', lambda d, e: [e[n + '-a-l-etable'].update(x=186.5 + k) for k, n in enumerate(('duchesse', 'reglisse', 'biscotte', 'lune'))], 'aucun flanc'),
    ("poteau dans l'allée", lambda d, e: e['etable']['poteaux'].append([189.5, 176.8]), "milieu d'une allée"),
    ('poteau devant une stalle', lambda d, e: e['etable']['poteaux'].append([188.5, 176.8]), "barre l'entrée"),
    ('tabouret dehors', bouge('tabouret-de-traite', y=179.5), 'hors du toit'),
    ('Paulin à côté de son siège', lambda d, e: d['habitants'][3].update(y=177.5), 'siège'),
    ("Margot loin de l'étal", lambda d, e: d['habitants'][2].update(x=198, y=159), 'trop loin'),
    ('banc devant une meule de saison', bouge('banc-des-champs', regarde='foin-des-champs'), "partie de l'année"),
    ('banc de dos', bouge('banc-du-rucher', rotation=1), 'droit devant'),
    ('banc derrière la haie', bouge('banc-du-rucher', x=267.5, y=172, rotation=1), 'droit devant'),
    ('panneau de dos', bouge('panneau-du-rucher', rotation=0), 'tourne le dos'),
    ('piquet égaré', bouge('piquet-4', x=300.5, y=172.5), 'on ne voit pas'),
    ('file loin de la cour', ote('piquet-1'), 'ne ramène pas'),
    ('deux robes pareilles', lambda d, e: d['fiches_neuves']['biscotte'].update(d['fiches_neuves']['duchesse']), 'même robe'),
    ('touffe oubliée', ote('rang-3'), 'le dessin dit'),
    ('objet sur le chemin', bouge('foin-rive-1', y=159), 'sur le chemin'),
    ("objet dans l'eau", bouge('banc-rive-1', y=136), 'case prise'),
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
