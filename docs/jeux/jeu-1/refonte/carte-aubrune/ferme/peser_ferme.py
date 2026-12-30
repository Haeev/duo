#!/usr/bin/env python3
"""Pèse le plan de la ferme: ce qu'il ajouterait, à l'octet, à la famille « données » du jeu.

Usage: python3 -I peser_ferme.py [--garder] [--json]     (écrit poids.json avec --json; une vingtaine de secondes)
Travaille sur une COPIE des données dans un dossier temporaire: rien ne change dans le dépôt. On y ajoute les
fiches de `fiches.json` et les éléments de `ferme.json`, la vraie chaîne du jeu (`outils/lieu.ts`) y refabrique
Aubrune, puis on compte les JSON comme le fait `tests/poids-paquet.test.ts`.
"""
import json
import os
import re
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
                    ignore=lambda d, fs: [f for f in fs if os.path.isfile(os.path.join(d, f)) and not f.endswith(('.json', '.glb', '.svg'))])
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


def horaires(jeu):
    """Les postes changés (Léon, Margot, Martial, Paulin) et leurs points nommés."""
    points = os.path.join(jeu, PLAN, 'reperes.json')
    with open(points, encoding='utf-8') as f:
        t = f.read()
    ligne = ' "points_nommes": [\n'
    assert t.count(ligne) == 1
    t = t.replace(ligne, ligne + ''.join('  %s,\n' % json.dumps(p, ensure_ascii=False) for p in FICHES['points']))
    with open(points, 'w', encoding='utf-8', newline='\n') as f:
        f.write(t)
    for qui, lignes in FICHES['horaires'].items():
        chemin = os.path.join('donnees', 'lieux', 'aubrune', 'habitants', qui + '.json')
        d = lire(jeu, chemin)
        neuf = []
        for s in d['life']['schedule']:
            neuf += lignes['par'] if s['activity'] == lignes['remplace'] and 'when' not in s else [s]
        assert len(neuf) >= len(d['life']['schedule'])
        d['life']['schedule'] = neuf
        ecrire(chemin, d, jeu)
        subprocess.run(['node_modules/.bin/prettier', '--write', '--log-level', 'silent', chemin], cwd=jeu, check=True)


def appliquer(jeu, version, echanges=True, etape=1):
    quoi = {version} | ({'suite'} if etape > 1 else set())
    neufs = []
    for chemin, f in FICHES['fichiers'].items():
        if quoi & set(f['versions']):
            neufs.append(chemin.removeprefix('pleine:'))
            ecrire(neufs[-1], f['contenu'], jeu)
    if neufs:
        subprocess.run(['node_modules/.bin/prettier', '--write', '--log-level', 'silent'] + neufs, cwd=jeu, check=True)
    if version == 'pleine':
        for chemin in FICHES['retires']:
            os.remove(os.path.join(jeu, chemin))
    decors = os.path.join(jeu, 'assets', 'commun', 'decors', 'decors.json')
    with open(decors, encoding='utf-8') as f:
        t = f.read()
    ligne = '"scarecrow": {'
    assert t.count(ligne) == 1
    plus = ''.join('"%s": %s,\n' % (k, json.dumps(m['fiche'], ensure_ascii=False)) for k, m in FICHES['modeles'].items() if quoi & set(m['versions']))
    with open(decors, 'w', encoding='utf-8', newline='\n') as f:
        f.write(t.replace(ligne, plus + ligne))
    otes = FERME['echanges'][version] if echanges else []
    els = [e for e in FERME['elements'] if version in e['versions'] and e.get('etape', 1) <= etape]
    lignes = []
    for e in els:
        o = dict(id=e['id'], type=e['type'], x=e['x'], y=e['y'], rotation=e['rotation'], pourquoi=e['pourquoi'], acte=3)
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
        quand = list(q.get('histoire', []))
        plages = [{'type': 'time_is', 'from': a, 'to': b} for a, b in q.get('plages', [])]
        quand += plages if len(plages) < 2 else [{'type': 'any', 'conditions': plages}]
        if 'saisons' in q:
            quand.append({'type': 'season_is', 'seasons': q['saisons']})
        bloc = json.dumps({'pourquoi': q['pourquoi'], 'when': quand}, ensure_ascii=False)
        t = t.replace(' "conditions": {\n', ' "conditions": {\n  "%s": %s,\n' % (nom, bloc), 1)
    with open(c, 'w', encoding='utf-8', newline='\n') as f:
        f.write(t)
    if version == 'pleine':
        horaires(jeu)
    r = FICHES['rachats']
    for q in [r] + ([r['cour']] if version == 'pleine' else []):
        d = lire(jeu, q['fichier'])
        d['buys'] += q['lignes'] + q.get(version, [])
        ecrire(q['fichier'], d, jeu)
        subprocess.run(['node_modules/.bin/prettier', '--write', '--log-level', 'silent', q['fichier']], cwd=jeu, check=True)
    if version == 'pleine':
        c = os.path.join(jeu, PLAN, 'chemins.json')
        with open(c, encoding='utf-8') as f:
            t = f.read()
        q = FERME['chemins']
        for ancre, lignes in ((' "noeuds": {\n', ['  "%s": %s,\n' % (k, json.dumps(v, ensure_ascii=False)) for k, v in q['noeuds'].items()]), (' "aretes": [\n', ['  %s,\n' % json.dumps(a, ensure_ascii=False) for a in q['aretes']])):
            assert t.count(ancre) == 1
            t = t.replace(ancre, ancre + ''.join(lignes))
        with open(c, 'w', encoding='utf-8', newline='\n') as f:
            f.write(t)
        n = 'donnees/lieux/aubrune/nature.json'
        d = lire(jeu, n)
        d['zones'] += [{k: z[k] for k in ('id', 'terrain', 'area', 'max')} for z in FERME['zones_insectes']]
        ecrire(n, d, jeu)
        subprocess.run(['node_modules/.bin/prettier', '--write', '--log-level', 'silent', n], cwd=jeu, check=True)
    r = subprocess.run(['node', 'outils/lieu.ts', 'aubrune'], cwd=jeu, capture_output=True, text=True)
    return [l for l in (r.stdout + r.stderr).split('\n') if 'fichiers fabriqués' in l or 'erreur' in l.lower() or 'refus' in l.lower() or 'inconnu' in l]


def compte(version, etape):
    """Les meubles à briques que la ferme ajoute, par type."""
    par = {}
    fiches = {k.removeprefix('pleine:'): f['contenu'] for k, f in FICHES['fichiers'].items() if version in f['versions'] or (etape > 1 and 'suite' in f['versions'])}
    for e in FERME['elements']:
        if version in e['versions'] and e.get('etape', 1) <= etape:
            c = 'donnees/commun/meubles/%s.json' % e['type']
            if (fiches.get(c) or lire(RACINE, JEU, c))['bricks']:
                par[e['type']] = par.get(e['type'], 0) + 1
    return {'total': sum(par.values()), 'par_type': dict(sorted(par.items(), key=lambda x: -x[1]))}


ESSAI = """import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { initialBrickStates } from '../src/etat/briques';
import { PLACE_BRICK_OBJECTS_MAX } from '../src/donnees/schemas/lieu';
import { aubruneContent } from './aides-suites-aubrune';
it('compte', () => {
  const content = aubruneContent();
  const par: Record<string, number> = {};
  const briques = (content.places.aubrune?.map.objects ?? []).map((o) => ({ type: o.type, bricks: content.props[o.type]?.bricks ?? [] })).filter((o) => o.bricks.length > 0);
  const etat = briques.filter((o) => Object.keys(initialBrickStates(o.bricks)).length > 0);
  for (const o of etat) par[o.type] = (par[o.type] ?? 0) + 1;
  writeFileSync('compte.json', JSON.stringify({ a_briques: briques.length, a_etat: etat.length, limite: PLACE_BRICK_OBJECTS_MAX, par }));
});
"""


def meubles_a_briques(jeu):
    """Compté par le jeu lui-même: les meubles à briques, et ceux « à état » (`initialBrickStates` leur en donne un)."""
    with open(os.path.join(jeu, 'tests', 'compte-ferme.test.ts'), 'w', encoding='utf-8') as f:
        f.write(ESSAI)
    r = subprocess.run(['node_modules/.bin/vitest', 'run', 'tests/compte-ferme.test.ts'], cwd=jeu, capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stdout + r.stderr)
    d = lire(jeu, 'compte.json')
    os.remove(os.path.join(jeu, 'compte.json'))
    os.remove(os.path.join(jeu, 'tests', 'compte-ferme.test.ts'))
    del d['par']
    return d


def famille(p):
    if p.endswith('aubrune/plan.json'):
        return 'plan.json (objets)'
    if p.endswith('aubrune/carte.json'):
        return 'carte.json (objets)'
    if '/habitants/' in p:
        return 'horaires (Léon, Margot, Martial, Paulin)'
    if p.endswith('decors.json'):
        return 'manifeste des modèles'
    return p


if __name__ == '__main__':
    out = {}
    for version, ech, etape in (('petite', True, 1), ('petite', False, 1), ('pleine', True, 1), ('pleine', True, 3)):
        base, jeu = copie()
        avant = poids(jeu)
        dit = appliquer(jeu, version, ech, etape)
        apres = poids(jeu)
        ecarts = {}
        for p in sorted(set(avant) | set(apres)):
            if apres.get(p, 0) != avant.get(p, 0):
                ecarts[famille(p)] = ecarts.get(famille(p), 0) + apres.get(p, 0) - avant.get(p, 0)
        nom = version + ('' if ech else ', sans échange') + (', toutes les étapes' if etape > 1 else '')
        out[nom] = {'elements': sum(version in e['versions'] and e.get('etape', 1) <= etape for e in FERME['elements']),
                    'total': sum(ecarts.values()), 'detail': ecarts,
                    'meubles_a_briques': dict(meubles_a_briques(jeu), ferme=compte(version, etape)),
                    'reste_sous_le_plafond': int(PLAFOND - sum(apres.values())), 'fabrication': dit}
        print(nom, json.dumps(out[nom], ensure_ascii=False, indent=1))
        if '--garder' in sys.argv:
            print('copie:', jeu)
        else:
            shutil.rmtree(base)
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'poids.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
            f.write('\n')
