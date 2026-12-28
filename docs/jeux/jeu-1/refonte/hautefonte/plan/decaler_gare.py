#!/usr/bin/env python3
"""Pose la Gare au repère du plan de la ville: +280 m sur les y absolus de sa source (décision du 2026-12-28,
`instruction-etendue-2026-12-28.md`). Gardé comme preuve du décalage; il ne sert qu'une fois et refuse un second passage.

    python3 -I decaler_gare.py          # depuis n'importe où

Il translate `dehors/*.json` et l'annexe des trois intérieurs, met `lieu.json` à la taille de la ville et déclare la
lisière « E|hors » (l'emprise des voies ne touche plus le bord de la carte). x, largeurs, profondeurs, rotations,
identifiants et repère propre des intérieurs ne bougent pas. `dessiner_plan.py --prototype` doit redonner les mêmes
fichiers `dehors/` à l'octet près: les deux chemins se contrôlent l'un l'autre.
"""
import json
import os
import re
import sys

DY = 280
VILLE = {'largeur': 512, 'hauteur': 512}
ANNEXE, ANNEXE_Y = 48, 515      # 3 m sous le dehors, comme avant (171 sous 168)
PLAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), *['..'] * 6,
                    'games', 'la-petite-ligne-2', 'donnees-src', 'lieux', 'hautefonte', 'plan')
# Une ligne de liste ou de table de `donnees-src`: indentation, clé éventuelle, élément JSON, virgule.
LIGNE = re.compile(r'^(  )("[^"]+": )?(\{.*\})(,?)$')
# Les « pourquoi » qui citent un y de l'ancien repère (le texte seul; le reste de la phrase est inchangé).
TEXTES = {'y 87 à 91': 'y 367 à 371', 'y 102,5': 'y 382,5', 'y 51,5': 'y 331,5'}


def y_ville(y):
    v = round(y + DY, 2)
    return int(v) if float(v).is_integer() else v


def translater(e):
    """Un élément du dehors: x, y d'un point; rect; porte; points d'une ligne ou d'un polygone."""
    if 'y' in e:
        e['y'] = y_ville(e['y'])
    if 'rect' in e:
        e['rect'][1] = y_ville(e['rect'][1])
    if e.get('porte'):
        e['porte'][1] = y_ville(e['porte'][1])
    for cle in ('pts', 'poly'):
        for p in e.get(cle, []):
            p[1] = y_ville(p[1])
    for ancien, neuf in TEXTES.items():
        if 'pourquoi' in e:
            e['pourquoi'] = e['pourquoi'].replace(ancien, neuf)
    return e


def lire(chemin):
    with open(os.path.join(PLAN, chemin), encoding='utf-8') as f:
        return f.read()


def ecrire(chemin, texte):
    json.loads(texte)
    with open(os.path.join(PLAN, chemin), 'w', encoding='utf-8') as f:
        f.write(texte)


def remplacer(texte, motif, neuf):
    texte, n = re.subn(motif, neuf, texte, count=1)
    if n != 1:
        sys.exit('motif introuvable: %s' % motif)
    return texte


def main():
    lieu = lire('lieu.json')
    if json.loads(lieu)['annotations']['repere_ville']['dy'] != DY:
        sys.exit('la Gare est déjà au repère de la ville: rien à faire')
    for nom in ('batiments', 'chemins', 'eau-et-rail', 'mobilier', 'nature', 'reperes', 'sols', 'zones'):
        chemin = 'dehors/%s.json' % nom
        lignes = []
        for ligne in lire(chemin).split('\n'):
            m = LIGNE.match(ligne)
            if m:
                e = translater(json.loads(m[3]))
                ligne = m[1] + (m[2] or '') + json.dumps(e, ensure_ascii=False) + m[4]
            lignes.append(ligne)
        texte = '\n'.join(lignes)
        if nom == 'zones':
            texte = remplacer(texte, '"E\\|bord": "grille", ', '"E|bord": "grille", "E|hors": "grille", ')
        ecrire(chemin, texte)
    for nom in ('brasserie', 'siege', 'siege-cinquieme'):
        chemin = 'interieurs/%s.json' % nom
        ecrire(chemin, remplacer(lire(chemin), r'("annexe":\s*\{[^}]*"y":\s*)171', r'\g<1>%d' % ANNEXE_Y))
    lieu = remplacer(lieu, r'"taille": \{[^}]*\}', '"taille": ' + json.dumps(VILLE))
    lieu = remplacer(lieu, r'"annexe": \d+', '"annexe": %d' % ANNEXE)
    lieu = remplacer(lieu, r'"repere_ville": \{[^}]*\}', '"repere_ville": ' + json.dumps({
        'note': "un seul repère, celui du plan de la ville (docs/jeux/jeu-1/refonte/hautefonte/plan): x et y du lieu = x et y "
                "du plan, dehors de 512 x 512 m; la Gare, seule construite, occupe x 0 à 224, y 280 à 448 (8 m de plus au "
                "nord que le cadre du plan pour que le siège y tienne entier)", 'dx': 0, 'dy': 0}, ensure_ascii=False))
    lieu = remplacer(lieu, r'"statut": "jalon prototype \(H0\): zone du prototype seulement ',
                     '"statut": "socle de la ville: dehors aux dimensions de la ville entière, seule la Gare est construite ')
    ecrire('lieu.json', lieu)
    print('Gare au repère de la ville: +%d m en y' % DY)


if __name__ == '__main__':
    main()
