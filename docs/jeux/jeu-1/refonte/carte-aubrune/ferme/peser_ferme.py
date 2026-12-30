#!/usr/bin/env python3
"""Pèse chaque tranche de la ferme: ce qu'elle ajouterait à TOUS les plafonds que le jeu sait mesurer.

Usage: python3 -I peser_ferme.py [--garder] [--json]     (écrit poids.json avec --json; quatre minutes)
Travaille sur une COPIE des données dans un dossier temporaire: rien ne change dans le dépôt. On y ajoute les
fiches de `fiches.json` et les éléments de `ferme.json`, la vraie chaîne du jeu (`outils/lieu.ts`) y refabrique
Aubrune, puis on relève:
- les données, comme `tests/poids-paquet.test.ts`;
- le démarrage et le lot « fichiers », en fabriquant le jeu (`vite build`), avec le compte de `vite.config.ts`;
- la sauvegarde et le réseau, avec `tests/tailles-reelles.test.ts` et `tests/tailles.test.ts`;
- les triangles et les appels de dessin d'une vue de 28 m, avec le compteur du jeu (`buildPlaceView`), plus ceux de la
  ferme, comptés pour la scène et pour l'ombre;
- la place des modèles neufs sous le plafond des décors, au poids mesuré par l'artiste quand il existe, sinon à 80 octets par triangle (les
  fichiers du jeu: 57 à 90);
- les meubles à briques et à état, comptés par le chargeur du jeu.
Les fiches qui portent une brique à coder sont pesées telles qu'on les veut (`contenu`), et chargées dans leur version
d'aujourd'hui (`essai`): la différence est ajoutée à la pesée. Le code à écrire, lui, s'estime dans `couts.md`.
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
PLAFOND = int(3.5 * 1024 * 1024)  # décision du client, question 73, 30 décembre 2026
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
    for d in ('assets', 'public'):
        shutil.copytree(os.path.join(RACINE, JEU, d), os.path.join(jeu, d))
    for f in ('package.json', 'tsconfig.json', 'vitest.config.ts', 'vite.config.ts', 'duo-game.json', 'index.html'):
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


def horaires(jeu, tranche):
    """Les postes changés (Léon, Margot, Paulin) et leurs points nommés."""
    points = os.path.join(jeu, PLAN, 'reperes.json')
    with open(points, encoding='utf-8') as f:
        t = f.read()
    ligne = ' "points_nommes": [\n'
    assert t.count(ligne) == 1
    neufs = [{k: v for k, v in p.items() if k != 'tranche'} for p in FICHES['points'] if p['tranche'] <= tranche]
    t = t.replace(ligne, ligne + ''.join('  %s,\n' % json.dumps(p, ensure_ascii=False) for p in neufs))
    with open(points, 'w', encoding='utf-8', newline='\n') as f:
        f.write(t)
    for qui, lignes in FICHES['horaires'].items():
        chemin = os.path.join('donnees', 'lieux', 'aubrune', 'habitants', qui + '.json')
        d = lire(jeu, chemin)
        neuf = []
        for s in d['life']['schedule']:
            neuf += (lignes.get('brume', []) if tranche > 2 else []) + lignes['par'] if s['activity'] == lignes['remplace'] and 'when' not in s else [s]
        if 'soir' in lignes:
            neuf = [x for s in neuf for x in (lignes['soir']['par'] if s['activity'] == lignes['soir']['remplace'] and 'when' not in s else [s])]
        assert len(neuf) >= len(d['life']['schedule'])
        d['life']['schedule'] = neuf
        ecrire(chemin, d, jeu)
        joli(jeu, [chemin])


def joli(jeu, chemins):
    if chemins:
        subprocess.run(['node_modules/.bin/prettier', '--write', '--log-level', 'silent'] + chemins, cwd=jeu, check=True)


def taille(jeu, chemins):
    return sum(os.path.getsize(os.path.join(jeu, c)) for c in chemins)


def appliquer(jeu, tranche):
    """Pose la tranche (et celles d'avant) sur la copie. Rend (ce que dit la chaîne, l'écart d'octets des briques à coder)."""
    neufs = {c: f for c, f in FICHES['fichiers'].items() if f['tranche'] <= tranche}
    if tranche < 2:  # la betterave n'existe pas encore: aucune bête ne la demande
        neufs = json.loads(json.dumps(neufs).replace(', "betterave"', ''))
    for c, f in neufs.items():
        ecrire(c, f['contenu'], jeu)
    # Une sorte de fiche que le chargeur ne connaît pas encore: pesée une fois mise en forme, puis retirée.
    a_part = [c for c, f in neufs.items() if f.get('pese_seulement')]
    joli(jeu, a_part)
    plus_tard = taille(jeu, a_part)
    for c in a_part:
        os.remove(os.path.join(jeu, c))
        del neufs[c]
    a_coder = [c for c, f in neufs.items() if 'essai' in f or f.get('essai_seulement')]
    joli(jeu, list(neufs))
    vrai = taille(jeu, [c for c in a_coder if 'essai' in neufs[c]])
    for c in a_coder:
        if 'essai' in neufs[c]:
            ecrire(c, neufs[c]['essai'], jeu)
    joli(jeu, a_coder)
    ecart = vrai - taille(jeu, a_coder) + plus_tard
    decors = os.path.join(jeu, 'assets', 'commun', 'decors', 'decors.json')
    with open(decors, encoding='utf-8') as f:
        t = f.read()
    ligne = '"scarecrow": {'
    assert t.count(ligne) == 1
    plus = ''.join('"%s": %s,\n' % (k, json.dumps(m['fiche'], ensure_ascii=False)) for k, m in FICHES['modeles'].items() if m['tranche'] <= tranche)
    with open(decors, 'w', encoding='utf-8', newline='\n') as f:
        f.write(t.replace(ligne, plus + ligne))
    els = [e for e in FERME['elements'] if e['tranche'] <= tranche]
    lignes = []
    for e in els:
        o = dict(id=e['id'], type=e['type'], x=e['x'], y=e['y'], rotation=e['rotation'], pourquoi=e['pourquoi'], acte=3)
        if e.get('quand'):
            o['quand'] = e['quand']
        lignes.append('  ' + json.dumps(o, ensure_ascii=False))
    m = os.path.join(jeu, PLAN, 'mobilier.json')
    with open(m, encoding='utf-8') as f:
        src = f.read().split('\n')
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
    horaires(jeu, tranche)
    for q in FICHES['rachats']:
        if q['tranche'] <= tranche:
            d = lire(jeu, q['fichier'])
            d['buys'] += q['lignes']
            ecrire(q['fichier'], d, jeu)
            joli(jeu, [q['fichier']])
    if tranche > 1:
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
        joli(jeu, [n])
    r = subprocess.run(['node', 'outils/lieu.ts', 'aubrune'], cwd=jeu, capture_output=True, text=True)
    return [l for l in (r.stdout + r.stderr).split('\n') if 'fichiers fabriqués' in l or 'erreur' in l.lower() or 'refus' in l.lower() or 'inconnu' in l], ecart


def compte(tranche):
    """Les meubles à briques que la ferme ajoute, par type."""
    par = {}
    for e in FERME['elements']:
        if e['tranche'] <= tranche:
            c = 'donnees/commun/meubles/%s.json' % e['type']
            if (FICHES['fichiers'][c]['contenu'] if c in FICHES['fichiers'] else lire(RACINE, JEU, c))['bricks']:
                par[e['type']] = par.get(e['type'], 0) + 1
    return {'total': sum(par.values()), 'par_type': dict(sorted(par.items(), key=lambda x: -x[1]))}


def lots(jeu):
    """Fabrique le jeu de la copie: le démarrage tel que le jeu l'imprime (`outils/budget-code.ts`), et le lot « fichiers » écrit."""
    sortie = os.path.join(jeu, 'fabrique')
    r = subprocess.run(['node_modules/.bin/vite', 'build', '--outDir', sortie], cwd=jeu, capture_output=True, text=True)
    m = re.search(r'marrage: (\d+) octets', r.stdout + r.stderr)
    if m is None:
        sys.exit((r.stdout + r.stderr)[-1500:])
    a = os.path.join(sortie, 'assets')
    out = {'demarrage': int(m.group(1)), 'fichiers': sum(os.path.getsize(os.path.join(a, f)) for f in os.listdir(a) if re.match(r'fichiers-[^.]+\.js$', f))}
    shutil.rmtree(sortie)
    return out


def tailles(jeu):
    """Sauvegarde et réseau, au pire: les relevés des essais du jeu."""
    r = subprocess.run(['node_modules/.bin/vitest', 'run', 'tests/tailles-reelles.test.ts', 'tests/tailles.test.ts'], cwd=jeu, capture_output=True, text=True)
    t = r.stdout + r.stderr
    out = {}
    for nom, motif in (('sauvegarde', r'sauvegarde, lieux livrés: \d+, au jour 999: (\d+)'), ('sauvegarde_avec_hautefonte', r'sauvegarde avec Hautefonte: \d+, au jour 999: (\d+)'),
                       ('sauvegarde_ville_pleine', r'meubles à état \([^)]*\)[^\n]*sauvegarde (\d+)'),
                       ('etat_du_lieu', r'lieu aubrune au pire du contenu: (\d+)'), ('morceaux_du_lieu', r'lieu aubrune au pire du contenu: \d+ octets, (\d+)'), ('commun', r'"common":(\d+)')):
        v = re.search(motif, t)
        out[nom] = int(v.group(1)) if v else None
    out['essais'] = ' '.join(re.sub(r'\x1b\[[0-9;]*m', '', l).strip() for l in t.split('\n') if 'Tests ' in l)
    return out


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


VUES = (('étable', 188.5, 179), ('barrière', 166.5, 168), ('cour', 203, 162), ('pré', 150, 172), ('rucher', 276, 175), ('pré bas', 304, 172), ('labour', 236, 170))
ESSAI_VUES = """import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameContent } from '../aides';
import { buildPlaceView } from './vue-aubrune';
it('vues', { timeout: 100000 }, async () => {
  const view = await buildPlaceView(gameContent(), 'aubrune');
  const out: unknown[] = [];
  for (const [nom, x, y] of %s as [string, number, number][])
    for (const m of [720, 1110]) {
      let triangles = 0;
      let calls = 0;
      for (const c of view.spin(x, y, 28, m)) { triangles = Math.max(triangles, c.triangles); calls = Math.max(calls, c.calls); }
      out.push([nom, x, y, m, Math.round(triangles), calls]);
    }
  writeFileSync('vues.json', JSON.stringify(out));
});
"""


def vues(jeu):
    """Le pire d'un tour de caméra, aujourd'hui; puis tout ce que la ferme poserait à moins de 18 m, sans tri: un majorant."""
    p = os.path.join(jeu, 'tests', 'rendu', 'ferme-vue.test.ts')
    with open(p, 'w', encoding='utf-8') as f:
        f.write(ESSAI_VUES % json.dumps(VUES, ensure_ascii=False))
    r = subprocess.run(['node_modules/.bin/vitest', 'run', 'tests/rendu/ferme-vue.test.ts'], cwd=jeu, capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stdout + r.stderr)
    modeles = lire(jeu, 'assets', 'commun', 'decors', 'decors.json')
    modeles = modeles.get('models') or modeles
    tri = lambda m: FICHES['modeles'][m]['fiche']['triangles'] if m in FICHES['modeles'] else modeles.get(m, {}).get('triangles', 0)
    out = []
    for nom, x, y, minute, triangles, appels in lire(jeu, 'vues.json'):
        vus, plus, betes = set(), 0, 0
        for e in FERME['elements']:
            q = FERME['conditions'].get(e.get('quand') or '', {})
            la = any(a <= minute < b if a <= b else minute >= a or minute < b for a, b in q.get('plages', [[0, 1440]]))
            if la and (e['x'] - x) ** 2 + (e['y'] - y) ** 2 < 18 ** 2:
                c = 'donnees/commun/meubles/%s.json' % e['type']
                f = FICHES['fichiers'][c]['contenu'] if c in FICHES['fichiers'] else lire(jeu, c)
                plus += 2 * tri(f['model'])
                vus.add(f['model'])
                betes += f['model'] in ('cow', 'calf')
        # Deux matières par modèle, dans la scène et dans l'ombre; une bête animée: corps, tête et queue, dans les deux.
        out.append({'vue': nom, 'minute': minute, 'aujourd_hui': [triangles, appels], 'avec_la_ferme': [triangles + plus, appels + 4 * len(vus - {'cow', 'calf'}) + 6 * betes], 'betes': betes})
    return out


def decors_libres():
    d = os.path.join(RACINE, JEU, 'assets', 'commun', 'decors')
    return int(8.5 * 1024 * 1024) - sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d) if f.endswith('.glb') and not f.startswith('ville-'))


def famille(p):
    if p.endswith('aubrune/plan.json'):
        return 'plan.json (objets)'
    if p.endswith('aubrune/carte.json'):
        return 'carte.json (objets)'
    if '/habitants/' in p:
        return 'horaires (Léon, Margot, Paulin)'
    if p.endswith('decors.json'):
        return 'manifeste des modèles'
    return p


if __name__ == '__main__':
    out = {}
    for tranche in (0, 1, 2, 3):
        base, jeu = copie()
        avant = poids(jeu)
        dit, ecart = appliquer(jeu, tranche) if tranche else ([], 0)
        apres = poids(jeu)
        ecarts = {'briques à coder: écart des fiches': ecart} if ecart else {}
        for p in sorted(set(avant) | set(apres)):
            if apres.get(p, 0) != avant.get(p, 0):
                ecarts[famille(p)] = ecarts.get(famille(p), 0) + apres.get(p, 0) - avant.get(p, 0)
        nom = str(tranche)
        out[nom] = {'elements': sum(e['tranche'] <= tranche for e in FERME['elements']), 'total': sum(ecarts.values()), 'detail': ecarts,
                    'meubles_a_briques': dict(meubles_a_briques(jeu), ferme=compte(tranche)),
                    'reste_sous_le_plafond': int(PLAFOND - sum(apres.values()) - ecart), 'lots': lots(jeu), 'tailles': tailles(jeu), 'fabrication': dit}
        print(nom, json.dumps(out[nom], ensure_ascii=False, indent=1), flush=True)
        if not tranche:
            VUES_DU_JEU = vues(jeu)
        if '--garder' in sys.argv:
            print('copie:', jeu)
        else:
            shutil.rmtree(base)
    libre, cumul = decors_libres(), 0
    out['vues'] = VUES_DU_JEU
    out['decors'] = {'libre': libre, 'reste': {}}
    for t in (1, 2, 3):
        cumul += sum(m['octets'] for m in FICHES['modeles'].values() if m['tranche'] == t)
        out['decors']['reste'][t] = libre - cumul
    print('Décors:', out['decors'])
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'poids.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
            f.write('\n')
