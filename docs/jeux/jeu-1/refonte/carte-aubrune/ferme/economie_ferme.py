#!/usr/bin/env python3
"""Ce que la ferme rapporte, et si la maison du duo se paie toujours aux mêmes jours.

Usage: python3 -I economie_ferme.py [--json]     (une minute; code 1 si un jour du duo médian bouge)
Refait le calcul de `gameplay.md`. Le plan est posé sur une COPIE des données (`peser_ferme.py`), puis le simulateur du
jeu (`simulations/economie_aubrune.py`, cueillette comprise) y tourne, cas par cas:
- « tel quel »: le jeu d'aujourd'hui, sans la ferme;
- « ferme, chacun pour soi »: les données du plan telles qu'elles sont écrites, lait simple;
- « ferme, tout à deux »: bêtes nourries, lait crémeux, et le bonus à deux (1,5) sur le lait et le miel;
- « ferme, tout cuisiné »: en plus, chaque crémeux vaut ce qu'il rapporte dans la meilleure des trois recettes;
- « étape 2 »: le même, avec les deux crémeux de la bonne file.
Le simulateur ne sait pas cuisiner ces recettes: leur valeur est portée par le prix du lait, ce qui avantage la ferme
(ni le temps de cuisine ni les ingrédients ne lui coûtent rien). C'est donc un majorant.
Puis, saison par saison, la part du lait crémeux que le duo cuisine, selon le nombre de fournées par soir.
"""
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.dont_write_bytecode = True
import peser_ferme as PF  # noqa: E402

SIMULATEUR = os.path.join(PF.RACINE, 'docs', 'jeux', 'jeu-1', 'simulations', 'economie_aubrune.py')
CAFE = 'donnees/lieux/aubrune/commerces/cafe-de-la-halte.json'
BONUS, VACHES, SAISON = 1.5, 4, 14
FICHES = {k.removeprefix('pleine:').split('/', 2)[-1]: f['contenu'] for k, f in PF.FICHES['fichiers'].items() if 'pleine' in f['versions']}
PRIX = {l['item']: l['price'] for l in PF.FICHES['rachats']['lignes'] + PF.FICHES['rachats']['pleine'] + PF.FICHES['rachats']['cour']['lignes']}
PRIX['mures'], PRIX['farine'] = 50, 80
RECETTES = {n: FICHES['recettes/%s.json' % n] for n in ('gouter', 'caille-aux-mures', 'creme-aux-noisettes')}


def cremeux(r):
    return next(i['count'] for i in r['inputs'] if i['item'] == 'lait-cremeux')


def valeur(r):
    """Ce que rapporte un crémeux dans cette recette, les autres ingrédients payés à leur prix de vente."""
    autres = sum(i['count'] * PRIX[i['item']] for i in r['inputs'] if i['item'] != 'lait-cremeux')
    return (r['output']['count'] * PRIX[r['output']['item']] - autres) / cremeux(r)


def butin(jeu, ressource, quantite):
    p = os.path.join(jeu, 'donnees/commun/ressources/%s.json' % ressource)
    d = PF.lire(p)
    bas = int(quantite)
    d['loot'][0].update(min=bas, max=bas if bas == quantite else bas + 1)  # la moyenne du tirage
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(d, f)


def prix_du_lait(jeu, centimes):
    p = os.path.join(jeu, CAFE)
    d = PF.lire(p)
    for l in d['buys']:
        if l['item'] == 'lait':
            l['price'] = round(centimes)
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(d, f)


def cas(nom):
    base, jeu = PF.copie()
    if nom != 'tel quel':
        PF.appliquer(jeu, 'pleine')
    if nom in ('ferme, tout à deux', 'ferme, tout cuisiné', 'étape 2, tout cuisiné'):
        butin(jeu, 'traite', BONUS + (2 / VACHES if nom.startswith('étape 2') else 0))
        butin(jeu, 'ruches', 2 * BONUS)
        prix_du_lait(jeu, PRIX['lait-cremeux'] if nom.endswith('à deux') else max(map(valeur, RECETTES.values())))
    r = subprocess.run([sys.executable, '-I', SIMULATEUR, '--avec-cueillette', '--jeu', jeu], capture_output=True, text=True, check=True).stdout
    jours = {}
    for piece in ('Troisième pièce', 'Étage'):
        ligne = next(l for l in r.split('\n') if l.startswith('| ' + piece + ' '))
        jours[piece] = dict(zip(('tranquille', 'médian', 'appliqué'), (int(c.split('puis')[1]) for c in ligne.split('|')[2:5])))
    shutil.rmtree(base)
    return nom, jours


def cuisine():
    """La part du crémeux cuisinée, par saison. Le duo choisit la recette qui rapporte le plus, tant qu'il a de quoi."""
    els = [e['type'] for e in PF.FERME['elements'] if 'pleine' in e['versions'] and e.get('etape', 1) == 1]
    produit = VACHES * BONUS
    miel = 2 * BONUS * els.count('banc-de-ruches') / 7
    feuilles, noisetiers, ronces = els.count('feuilles-mortes'), 2 * els.count('noisetier'), 2 * els.count('ronces-de-la-ferme')
    par_jour = {'printemps': dict(miel=miel, noisette=feuilles, mures=0), 'été': dict(miel=miel, noisette=feuilles, mures=ronces),
                'automne': dict(miel=0, noisette=feuilles + noisetiers, mures=ronces), 'hiver': dict(miel=0, noisette=feuilles, mures=0)}
    out = {}
    for soir in (1, 2, 3):
        # Une année pour remplir le coffre, puis l'année mesurée. Seules les récoltes de la ferme comptent.
        coffre, parts = dict(miel=0, noisette=0, mures=0), {}
        for an in (1, 2):
            for s, apport in par_jour.items():
                fait = lait = 0
                for _ in range(SAISON):
                    for k, n in apport.items():
                        coffre[k] += n
                    lait += produit
                    reste = produit
                    for _ in range(soir):
                        for r in sorted(RECETTES.values(), key=lambda r: -valeur(r)):
                            besoin = {i['item']: i['count'] for i in r['inputs'] if i['item'] in coffre}
                            if reste >= cremeux(r) and all(coffre[k] >= n for k, n in besoin.items()):
                                for k, n in besoin.items():
                                    coffre[k] -= n
                                reste -= cremeux(r)
                                fait += cremeux(r)
                                break
                parts[s] = round(100 * fait / lait)
        out['%d fournée%s par soir' % (soir, 's' if soir > 1 else '')] = parts
    return produit, out


if __name__ == '__main__':
    noms = ['tel quel', 'ferme, chacun pour soi', 'ferme, tout à deux', 'ferme, tout cuisiné', 'étape 2, tout cuisiné']
    with ThreadPoolExecutor(3) as pool:
        jours = dict(pool.map(cas, noms))
    for n, j in jours.items():
        print('%-24s' % n, '; '.join('%s: %s' % (p, ', '.join('%s %d' % x for x in d.items())) for p, d in j.items()))
    valeurs = {n: round(valeur(r)) for n, r in RECETTES.items()}
    print('Un crémeux vaut %d centimes nu; cuisiné:' % PRIX['lait-cremeux'], valeurs)
    produit, parts = cuisine()
    print('Crémeux par jour, quatre vaches nourries et traites à deux: %g' % produit)
    for n, p in parts.items():
        print('%-20s' % n, ', '.join('%s %d %%' % x for x in p.items()))
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'economie.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump({'jours': jours, 'cremeux_nu': PRIX['lait-cremeux'], 'cremeux_cuisine': valeurs, 'cremeux_par_jour': produit, 'part_cuisinee': parts}, f, ensure_ascii=False, indent=1)
            f.write('\n')
    bouge = [n for n, j in jours.items() if any(j[p]['médian'] != jours['tel quel'][p]['médian'] for p in j)]
    print('Duo médian: %s' % ('les jours ne bougent pas' if not bouge else 'les jours bougent: ' + ', '.join(bouge)))
    sys.exit(1 if bouge else 0)
