#!/usr/bin/env python3
"""Pèse le plan de la ferme: ce qu'il ajouterait, à l'octet, à la famille « données » du jeu.

Usage: python3 -I peser_ferme.py [--garder]     (écrit poids.json; une dizaine de secondes)
Travaille sur une COPIE des données dans un dossier temporaire: rien ne change dans le dépôt. On y ajoute les
fiches de `fiches.json` et les éléments de `ferme.json`, la vraie chaîne du jeu (`outils/lieu.ts`) y refabrique
Aubrune, puis on compte les JSON comme le fait `tests/poids-paquet.test.ts`.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.normpath(os.path.join(ICI, *['..'] * 6))
JEU = os.path.join('games', 'la-petite-ligne-2')
PLAFOND = 3.2 * 1024 * 1024
PLAN = os.path.join('donnees-src', 'lieux', 'aubrune', 'plan', 'dehors')


def lire(*c):
    with open(os.path.join(*c), encoding='utf-8') as f:
        return json.load(f)


FERME, FICHES = lire(ICI, 'ferme.json'), lire(ICI, 'fiches.json')


def copie():
    base = tempfile.mkdtemp(prefix='ferme-')
    jeu = os.path.join(base, JEU)
    os.makedirs(jeu)
    for d in ('donnees', 'donnees-src', 'outils', 'src', 'tests'):
        shutil.copytree(os.path.join(RACINE, JEU, d), os.path.join(jeu, d))
    shutil.copytree(os.path.join(RACINE, JEU, 'assets'), os.path.join(jeu, 'assets'),
                    ignore=lambda d, fs: [f for f in fs if os.path.isfile(os.path.join(d, f)) and not f.endswith(('.json', '.glb'))])
    for f in ('package.json', 'tsconfig.json', 'vitest.config.ts', 'vite.config.ts'):
        shutil.copy(os.path.join(RACINE, JEU, f), jeu)
    for f in ('package.json', '.editorconfig', '.prettierignore'):
        shutil.copy(os.path.join(RACINE, f), base)
    os.symlink(os.path.join(RACINE, 'node_modules'), os.path.join(base, 'node_modules'))
    os.symlink(os.path.join(RACINE, 'packages'), os.path.join(base, 'packages'))
    os.symlink(os.path.join(RACINE, JEU, 'node_modules'), os.path.join(jeu, 'node_modules'))
    doc = os.path.join('docs', 'jeux', 'jeu-1', 'refonte', 'carte-aubrune')
    os.makedirs(os.path.join(base, doc))
    shutil.copy(os.path.join(RACINE, doc, 'peche-lieu.json'), os.path.join(base, doc))
    return base, jeu


def reserves(jeu):
    """Fiches réservées au lot d'Hautefonte: hors de la famille « données » (série « ville » et ressources citées)."""
    out = ['donnees/lieux/hautefonte/']
    for lieu in os.listdir(os.path.join(jeu, 'donnees-src', 'lieux')):
        lot = os.path.join(jeu, 'donnees-src', 'lieux', lieu, 'lot.json')
        if os.path.exists(lot):
            l = lire(lot)
            m = os.path.join(jeu, 'donnees', 'commun', 'meubles')
            out += ['donnees/commun/meubles/' + f for f in os.listdir(m) if f.endswith('.json') and lire(m, f).get('series') in l['series']]
            out += ['donnees/commun/ressources/%s.json' % r for r in l.get('ressources', [])]
    return tuple(out)


def poids(jeu):
    r, par = reserves(jeu), {}
    for d in ('donnees', 'assets'):
        for a, _, fs in os.walk(os.path.join(jeu, d)):
            for f in fs:
                p = os.path.relpath(os.path.join(a, f), jeu).replace(os.sep, '/')
                if p.endswith('.json') and not p.startswith(r):
                    par[p] = os.path.getsize(os.path.join(a, f))
    return par


def ecrire(chemin, data, jeu):
    os.makedirs(os.path.dirname(os.path.join(jeu, chemin)), exist_ok=True)
    with open(os.path.join(jeu, chemin), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')


def appliquer(jeu, version, echanges=True):
    neufs = [chemin for chemin, f in FICHES['fichiers'].items() if version in f['versions']]
    for chemin in neufs:
        ecrire(chemin, FICHES['fichiers'][chemin]['contenu'], jeu)
    if neufs:
        subprocess.run(['node_modules/.bin/prettier', '--write', '--log-level', 'silent'] + neufs, cwd=jeu, check=True)
    decors = os.path.join(jeu, 'assets', 'commun', 'decors', 'decors.json')
    with open(decors, encoding='utf-8') as f:
        t = f.read()
    ligne = '"scarecrow": {'
    assert t.count(ligne) == 1
    plus = ''.join('"%s": %s,\n' % (k, json.dumps(m['fiche'], ensure_ascii=False)) for k, m in FICHES['modeles'].items() if version in m['versions'])
    with open(decors, 'w', encoding='utf-8', newline='\n') as f:
        f.write(t.replace(ligne, plus + ligne))
    otes = FERME['echanges'][version] if echanges else []
    els = [e for e in FERME['elements'] if version == 'pleine' or e['petite']]
    lignes = []
    for e in els:
        t = FICHES['type_en_petite'].get(e['type'], e['type']) if version == 'petite' else e['type']
        o = dict(id=e['id'], type=t, x=e['x'], y=e['y'], rotation=e['rotation'], pourquoi=e['pourquoi'], acte=3)
        if e.get('quand'):
            o['quand'] = e['quand']
        lignes.append('  ' + json.dumps(o, ensure_ascii=False))
    m = os.path.join(jeu, PLAN, 'mobilier.json')
    with open(m, encoding='utf-8') as f:
        src = [l for l in f.read().split('\n') if not any('{"id": "%s",' % i in l for i in otes)]
    i = next(k for k, l in enumerate(src) if '"id": "coquelicots-champs"' in l)
    src[i + 1:i + 1] = [l + ',' for l in lignes]
    with open(m, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(src))
    c = os.path.join(jeu, PLAN, 'conditions.json')
    with open(c, encoding='utf-8') as f:
        t = f.read()
    for nom in sorted({e['quand'] for e in els if e.get('quand')}):
        q = FERME['conditions'][nom]
        bloc = json.dumps({'pourquoi': q['pourquoi'], 'when': [{'type': 'time_is', 'from': q['heures'][0], 'to': q['heures'][1]}]}, ensure_ascii=False)
        t = t.replace(' "conditions": {\n', ' "conditions": {\n  "%s": %s,\n' % (nom, bloc), 1)
    with open(c, 'w', encoding='utf-8', newline='\n') as f:
        f.write(t)
    r = subprocess.run(['node', 'outils/lieu.ts', 'aubrune'], cwd=jeu, capture_output=True, text=True)
    return [l for l in (r.stdout + r.stderr).split('\n') if 'fichiers fabriqués' in l or 'erreur' in l.lower() or 'refus' in l.lower() or 'inconnu' in l]


def famille(p):
    if p.endswith('aubrune/plan.json'):
        return 'plan.json (objets)'
    if p.endswith('aubrune/carte.json'):
        return 'carte.json (objets)'
    if p.endswith('decors.json'):
        return 'manifeste des modèles'
    return p


if __name__ == '__main__':
    out = {}
    for version, ech in (('petite', True), ('petite', False), ('pleine', True)):
        base, jeu = copie()
        avant = poids(jeu)
        dit = appliquer(jeu, version, ech)
        apres = poids(jeu)
        ecarts = {famille(p): apres.get(p, 0) - avant.get(p, 0) for p in sorted(set(avant) | set(apres)) if apres.get(p, 0) != avant.get(p, 0)}
        nom = version if ech else version + ', sans échange'
        out[nom] = {'elements': sum(1 for e in FERME['elements'] if version == 'pleine' or e['petite']),
                    'total': sum(ecarts.values()), 'detail': ecarts,
                    'reste_sous_le_plafond': int(PLAFOND - sum(apres.values())), 'fabrication': dit}
        print(nom, json.dumps(out[nom], ensure_ascii=False, indent=1))
        if '--garder' in sys.argv:
            print('copie:', jeu)
        else:
            shutil.rmtree(base)
    with open(os.path.join(ICI, 'poids.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
