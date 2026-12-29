#!/usr/bin/env python3
"""Ce qui répond vraiment à la touche dans Hautefonte: les tableaux de `../12-densite.md` (section 8).

Lancer: python3 -I mesurer_reponse.py   (réécrit les deux tableaux entre leurs repères `genere:`).
La mesure est celle de dessiner_plan.py, inchangée, passée sur quatre listes d'éléments:
- tableau: tout ce qu'elle compte (`plan.md`, 5.5);
- sans les feux: les braseros de nuit retirés;
- à l'heure vraie: seulement les meubles présents un mardi à cette heure;
- ce qui répond: seulement ce dont une brique répond, commerces à leurs heures, aux valeurs du jeu
  (`src/simulation/rue/densite.ts`). Les panneaux du tram, ouverts par le tramway, n'y sont pas.
"""
import contextlib
import importlib.util
import io
import os
import re
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('dessiner_lampisterie', os.path.join(ICI, 'dessiner_lampisterie.py'))
rue = importlib.util.module_from_spec(spec)
sys.modules['dessiner_lampisterie'] = rue
spec.loader.exec_module(rue)
m, PROTO, FICHES = rue.m, rue.PROTO, rue.FICHES

FAIRE = {'shop', 'harvest', 'gather', 'perform', 'skittles', 'apron', 'repair', 'relieve'}
LIRE = {'read', 'listen', 'feed', 'wait', 'browse'}
TOUCHER = {'sit', 'open', 'store', 'desk', 'sleep', 'craft', 'cook', 'travel'}
TYPES = (('place', 'place'), ('boulevard', 'boulevard'), ('rue-commercante', 'rue commerçante'),
         ('rue-secondaire', 'rue secondaire'), ('cour', "cour d'îlot"), ('quai-gare', 'hall et quai de gare'))
HEURES = (('8 h 15', 495), ('12 h 15', 735), ('22 h', 1320))
MEUBLES = PROTO['poses'] + PROTO['generes']
QUAND = {o['id']: m.CONDITIONS[o['quand']]['when'] for o in MEUBLES if o.get('quand')}
FEUX = {o['id'] for o in MEUBLES if o['type'] == 'brasero'}
TOUS = m.elements_densite(PROTO)


def present(i, minute):
    return all(rue.vrai(c, minute) for c in QUAND.get(i, []))


def repond(minute):
    out = []
    for o in MEUBLES:
        if not present(o['id'], minute):
            continue
        v = f = i = 0
        for b in FICHES.get(o['type'], []):
            sorte, heures = b['brick'], rue.OUVERT.get(b.get('shop'))
            ouvert = heures is None or rue.dans_heures(heures['from'], heures['to'], minute)
            if sorte == 'shop' and not ouvert:
                continue
            if sorte in FAIRE or (sorte == 'browse' and b.get('held') and ouvert):
                f = i = 1
            if sorte in LIRE:
                v = i = 1
            if sorte in TOUCHER:
                i = 1
        if v or f or i:
            out.append(dict(id=o['id'], type=o['type'], x=o['x'], y=o['y'], v=v, f=f, i=i, etat='actif', manque=[]))
    for b in PROTO['batiments']:
        if b.get('interieur') and b['porte']:
            out.append(dict(id='porte-' + b['id'], type='porte', x=b['porte'][0], y=b['porte'][1], v=0, f=0, i=1, etat='actif', manque=[]))
    return out


def parts(elements, minute):
    m.elements_densite = lambda proto: elements
    m.HEURES_DENSITE = [('h', minute)]
    with contextlib.redirect_stdout(io.StringIO()):
        r = m.mesurer_densite(PROTO)
    return {t: round(100 * r['heures']['h'][2][t]['ok'] / r['heures']['h'][2][t]['centres']) for t, _ in TYPES}, r


def main():
    colonnes, cadres = [], []
    for lib, minute in HEURES:
        vrais = [e for e in TOUS if present(e['id'], minute)]
        ce = repond(minute)
        for nom, liste in (('tableau', TOUS), ('sans les feux', [e for e in TOUS if e['id'] not in FEUX]), ("à l'heure vraie", vrais)):
            if lib != '12 h 15':
                colonnes.append((lib + ': ' + nom, parts(liste, minute)[0]))
        p, r = parts(ce, minute)
        if lib != '12 h 15':
            colonnes.append((lib + ': ce qui répond', p))
        centres = [(x + 0.5, y + 0.5) for (x, y), (t, vide) in r['cases'].items() if t == 'rue-commercante' and not vide and x % 2 == 0 and y % 2 == 0]
        moyennes = [sum(e[k] for c in centres for e in ce if rue.dans_cadre(e, c)) / len(centres) for k in 'vfi']
        cadres.append('| %s | %s |' % (lib, ' | '.join(('%.1f' % v).replace('.', ',') for v in moyennes)))
    un = ['| Part des centres qui tiennent | %s |' % ' | '.join(n for n, _ in colonnes), '|---' * (len(colonnes) + 1) + '|']
    un += ['| %s | %s |' % (nom, ' | '.join('%d %%' % p[t] for _, p in colonnes)) for t, nom in TYPES]
    deux = ['| Heure | VOIR | FAIRE | INTERAGIR |', '|---|---|---|---|'] + cadres
    # Une cible notée « interagir » par la mesure, dont aucune brique ne répond.
    muets = [e for e in TOUS if e['i'] and e['id'] in {o['id'] for o in MEUBLES} and not FICHES.get(e['type'])]
    trois = ['Cibles que la mesure note « interagir » et dont la fiche n\'a aucune brique: **%d sur %d**%s.' % (
        len(muets), sum(1 for e in TOUS if e['i']), ' (' + ', '.join(sorted({e['type'] for e in muets})) + ')' if muets else '')]
    chemin = os.path.join(ICI, '..', '12-densite.md')
    with open(chemin, encoding='utf-8') as f:
        texte = f.read()
    for nom, lignes in (('reponse-parts', un), ('reponse-cadres', deux), ('reponse-muets', trois)):
        bloc = '<!-- genere:%s -->\n\n%s\n\n<!-- fin:%s -->' % (nom, '\n'.join(lignes), nom)
        texte, n = re.subn(r'<!-- genere:%s -->.*?<!-- fin:%s -->' % (nom, nom), lambda _: bloc, texte, flags=re.S)
        if n != 1:
            raise SystemExit('12-densite.md: repère « %s » absent ou double' % nom)
    with open(chemin, 'w', encoding='utf-8') as f:
        f.write(texte)
    print('\n'.join(un + [''] + deux + [''] + trois))


if __name__ == '__main__':
    main()
