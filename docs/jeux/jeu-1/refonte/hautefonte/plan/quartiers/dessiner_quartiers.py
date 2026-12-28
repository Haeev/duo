#!/usr/bin/env python3
"""Plans détaillés des trois quartiers d'Hautefonte à construire (Arcades, Quais, Hauteurs).

Tout le terrain (îlots, corps, rues, places, eau, voies, tram, graphe à pied) vient de `../dessiner_plan.py`, lu et
jamais modifié: le plan d'ensemble fait foi. Chaque quartier ajoute son fichier de données (`arcades.py`, `quais.py`,
`hauteurs.py`): lots de façade, poses, figures, foule, sols, trajets, points de vue, vides voulus.

    python3 -I dessiner_quartiers.py             # contrôles, mesures, SVG, JSON, tableaux « généré » des .md
    for q in arcades quais hauteurs ensemble; do rsvg-convert -z Z $q.svg -o $q.png; done   (Z: voir README.md)

La densité est mesurée par `mesurer_densite` et `depassements_densite` du plan, telles quelles, avec leurs seuils
(cahier 12-densite.md): ce fichier ne fournit que leurs entrées (cases, éléments, couloirs de foule). Il ajoute deux
relevés qui n'y sont pas: les cadres de caméra sans aucun élément, et la même mesure en ne gardant que ce que la caméra
par défaut voit (fonction `masque` du plan).
"""
import importlib.util
import json
import math
import multiprocessing
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))


def charger(nom, chemin):
    s = importlib.util.spec_from_file_location(nom, chemin)
    mod = importlib.util.module_from_spec(s)
    s.loader.exec_module(mod)
    return mod


m = charger('plan_hautefonte', os.path.join(ICI, '..', 'dessiner_plan.py'))
QUARTIERS = ['arcades', 'quais', 'hauteurs']
FACE_VUE = {'s', 'o'}             # faces que la caméra par défaut voit de plein fouet
PAS_LOT = 6.5                     # une devanture tous les 6,5 m (plan, 8 bis)
NORMALE = {'n': (0, -1), 's': (0, 1), 'e': (1, 0), 'o': (-1, 0)}

# ---------------------------------------------------------------------------
# 1. Ce qu'apporte un élément (VOIR, FAIRE, INTERAGIR): la fiche du meuble quand elle existe (règles du plan), sinon
#    ce tableau, d'après le catalogue du cahier de densité (numéro E..). Dernier champ: triangles attendus du modèle.
# ---------------------------------------------------------------------------
NEUFS = {
    # type: (voir, faire, interagir, largeur, profondeur, triangles, animé, ce que c'est)
    'devanture': (1, 0, 0, 0, 0, 0, 0, 'vitrine garnie du lot (atlas des façades)'),
    'enseigne-en-drapeau': (1, 0, 0, 0.2, 1, 60, 0, 'enseigne perpendiculaire au mur, vue du côté caché de la rue'),
    'commerce': (1, 1, 1, 0, 0, 0, 0, 'porte de commerce où l’on achète (gabarit commerce)'),
    'porte-nommee': (1, 0, 1, 0, 0, 0, 0, 'porte d’un lieu nommé (intérieur ou scène)'),
    'histoire': (0, 1, 1, 0, 0, 0, 0, 'point d’une étape de quête'),
    'figure': (1, 0, 1, 0.6, 0.6, 1100, 1, 'figure de métier, trois répliques selon l’heure (E04)'),
    'figure-vendeur': (1, 1, 1, 0.6, 0.6, 1100, 1, 'vendeur ambulant et son panier (E13, gabarit commerce)'),
    'passant-pose': (1, 0, 0, 0.6, 0.6, 1000, 0, 'passant de foule arrêté, muet, instancié (ADR 0026)'),
    'marquise': (1, 0, 0, 0, 0, 900, 0, 'grande marquise de fer et de verre'),
    'remise-a-toit-plat': (1, 1, 1, 4, 3, 400, 0, 'remise de 3 m à toit plat, échelle: poste de scène'),
    'cheminee-d-usine': (1, 0, 0, 2, 2, 700, 0, 'cheminée de brique de 28 m, repère'),
    'mat-d-antenne': (1, 0, 0, 2, 2, 1500, 0, 'mât de 45 m et ses feux'),
    'file-d-attente': (1, 0, 0, 2, 1, 3300, 1, 'trois passants figés en file (E02)'),
    'musicien': (1, 0, 1, 1, 1, 1300, 1, 'musicien de rue, brique listen (E31)'),
    'coin-de-musique': (0, 1, 1, 1, 1, 80, 0, 'chapeau posé: on joue à deux, brique perform (E47)'),
    'sol-qui-scintille': (0, 0, 0, 1, 1, 0, 0, 'point de chute possible: un seul actif par jour, donc aucun ne compte (E43, E44)'),
    'caisse-a-chiner': (1, 1, 1, 1, 1, 180, 0, 'caisse de brocante à feuilleter, brique harvest (E45)'),
    'etal-de-marche': (1, 1, 1, 2, 1, 600, 0, 'étal sous toile, vendeur derrière (gabarit commerce)'),
    'kiosque-de-rue': (1, 1, 1, 2, 2, 700, 0, 'petit kiosque à une fenêtre (gabarit commerce)'),
    'terrasse-de-cafe': (1, 1, 1, 2, 2, 750, 0, 'une table, deux chaises, un client: on s’attable (E11)'),
    'vitrine-a-regarder': (1, 0, 1, 0, 0, 0, 0, 'vitrine au gros plan, brique browse (E40)'),
    'fenetre-qui-parle': (1, 0, 1, 0, 0, 0, 0, 'fenêtre ouverte: radio, dispute, piano, brique listen (E33)'),
    'reclame-peinte': (1, 0, 1, 0, 0, 0, 0, 'réclame peinte ou plaque, brique read (E28, E30)'),
    'longue-vue': (1, 0, 1, 1, 1, 220, 0, 'longue-vue à un sou, brique read (vue peinte)'),
    'jeu-de-rue': (1, 1, 1, 3, 1, 400, 0, 'palets, boules ou quilles, brique skittles (E48)'),
    'table-de-jeu': (1, 1, 1, 2, 2, 420, 0, 'table de dames et ses deux chaises (gabarit jeu-de-cafe)'),
    'sujet-de-photo': (0, 1, 1, 0, 0, 0, 0, 'sujet de carte postale (HF/08, 3.6)'),
    'fontaine-des-arcades': (1, 1, 1, 6, 6, 1800, 1, 'bassin de pierre, margelle où l’on s’assoit, on y boit (relieve)'),
    'grille-du-tram': (0, 0, 1, 3, 1, 260, 0, 'grille de l’ouvrage du tram et avis 14 bis (read)'),
    'charrette-a-bras': (1, 0, 0, 2, 1, 420, 0, 'charrette chargée, à demi vidée'),
    'cagettes': (1, 0, 0, 1, 1, 240, 0, 'cagettes empilées, garnies ou vides'),
    'travail-en-cours': (1, 0, 0, 2, 1, 1500, 1, 'un artisan au travail devant sa porte, sans dialogue'),
    'animal': (1, 0, 1, 1, 1, 350, 1, 'chat, âne ou chien à nourrir, brique feed (E35)'),
    'enfants-au-jeu': (1, 0, 1, 2, 2, 2200, 1, 'deux ou trois enfants (ballon, marelle, cerceau) (E46)'),
    'mannequin': (1, 0, 0, 1, 1, 380, 0, 'mannequin d’étalage sorti sur le trottoir'),
    'fil-de-lampions': (1, 0, 0, 4, 1, 528, 0, 'guirlande de lampions tendue (modèle existant)'),
    'tram-garde': (1, 0, 0, 0, 0, 0, 1, 'passage du tram à l’arrêt'),
    'glycine': (1, 0, 0, 2, 1, 500, 0, 'glycine en treille au mur ou sur la grille'),
    'balance-publique': (1, 0, 1, 1, 1, 260, 0, 'balance publique (read)'),
    'bloc-de-pierre': (1, 0, 0, 1, 1, 60, 0, 'bloc de pierre blonde entamé'),
    'bac-a-fleurs': (1, 0, 0, 1, 1, 300, 0, 'arbuste en caisse'),
    'faiences': (1, 0, 0, 1, 1, 260, 0, 'piles de vaisselle'),
    'crochets-d-abattoir': (1, 0, 0, 4, 1, 320, 0, 'auvent, crochets et lustres pendus'),
    'gantiere': (1, 0, 1, 1, 1, 1100, 0, 'la Gantière, statue-enseigne articulée, 3 m sur son socle'),
    'echelle-de-service': (0, 1, 1, 1, 1, 60, 0, 'échelle vers un toit plat, point de scène'),
    # Quais
    'peniche': (1, 0, 0, 5, 26, 3200, 0, 'péniche amarrée (coque, pont, cabine)'),
    'passerelle-de-peniche': (1, 0, 1, 1, 3, 90, 0, 'planche d’embarquement et sonnette d’une péniche habitée'),
    'coin-de-peche': (0, 1, 1, 1, 1, 60, 0, 'coin de pêche (peche.md)'),
    'pecheur': (1, 0, 1, 1, 1, 1200, 1, 'pêcheur assis, sa ligne à l’eau'),
    'bitte-d-amarrage': (0, 0, 0, 1, 1, 90, 0, 'bitte de fonte'),
    'filets-a-secher': (1, 0, 0, 3, 1, 300, 0, 'filets sur perches'),
    'grue-de-quai': (1, 0, 0, 3, 3, 1400, 0, 'petite grue à bras'),
    'fut-et-cordages': (1, 0, 0, 1, 1, 300, 0, 'fûts, cordages lovés, ancre'),
    'triporteur': (1, 0, 0, 1, 2, 700, 0, 'triporteur de la Gazette'),
    'manege': (1, 1, 1, 8, 8, 4500, 1, 'manège de chevaux de bois'),
    'baraque-de-tir': (1, 1, 1, 6, 3, 1500, 0, 'baraque du tir à la ficelle (HF/08)'),
    'estrade-de-bal': (1, 1, 1, 6, 4, 900, 0, 'estrade de l’orchestre: on y joue (perform)'),
    'balancoire': (1, 0, 1, 4, 2, 500, 1, 'balançoires de fête'),
    'portes-de-rechange': (1, 0, 1, 6, 2, 500, 0, 'vantaux de rechange de l’écluse sur chevalets, plaque à lire'),
    'cabestan': (1, 0, 1, 2, 2, 500, 0, 'cabestan de l’écluse (repair ou read)'),
    'wagon-de-marchandises': (1, 0, 0, 3, 9, 900, 0, 'wagon couvert à quai'),
    'linge-aux-fenetres': (1, 0, 0, 4, 1, 262, 0, 'linge tendu (corde existante)'),
    'cheval-de-halage': (1, 0, 1, 1, 2, 800, 1, 'cheval de halage à l’anneau, on lui donne une carotte (feed)'),
    'roue-de-manoeuvre': (1, 0, 1, 1, 1, 260, 0, 'roue de secours du pont (geste à deux)'),
    'velo': (1, 0, 0, 1, 2, 420, 0, 'vélo appuyé'),
    'barque': (1, 0, 1, 2, 5, 600, 0, 'barque sur tréteaux (repair)'),
    'bottes-de-paille': (1, 0, 0, 2, 1, 160, 0, 'bottes de paille du virage'),
    'gradins-de-course': (1, 0, 1, 6, 2, 300, 0, 'gradins de planches'),
    'tour-de-l-ecluse': (1, 0, 1, 1, 1, 700, 0, 'tourelle de guet et ses feux, sujet des lampions du bal'),
    'barriere': (1, 0, 1, 1, 6, 400, 0, 'barrière de l’octroi (read)'),
    'echeveaux': (1, 0, 0, 2, 1, 260, 0, 'écheveaux teints sur perches'),
    'passementiere': (1, 0, 1, 0.6, 0.6, 1100, 1, 'la passementière'),
    'roulotte': (1, 0, 1, 2, 5, 1300, 0, 'roulotte de forain'),
    'mat-aux-lampions': (0, 0, 0, 1, 1, 180, 0, 'mât d’où partent les lampions'),
    'stand-de-force': (1, 1, 1, 1, 1, 420, 0, 'maillet et cloche de force (jeu court)'),
    'cloche-de-cour': (0, 0, 1, 1, 1, 160, 0, 'cloche de l’école (listen)'),
    'portes-nommees': (0, 0, 1, 0, 0, 0, 0, 'on frappe'),
    'baraque-foraine': (1, 1, 1, 6, 3, 1300, 0, 'baraque de foire: loterie, sucre, photo, avenir, canards'),
    'stand-des-anneaux': (1, 1, 1, 2, 1, 380, 0, 'jeu d’anneaux'),
    'poneys': (1, 0, 1, 3, 3, 1700, 1, 'deux poneys, brique feed'),
    'bas-relief': (1, 0, 1, 1, 1, 200, 0, 'bas-relief dans la roche (read)'),
    # Hauteurs
    'parterre': (1, 0, 0, 2, 2, 400, 0, 'parterre fleuri'),
    'plante-a-cueillir': (1, 1, 1, 1, 1, 200, 0, 'simple à cueillir une fois par jour (gather)'),
    'papillons': (1, 1, 1, 1, 1, 60, 1, 'touffe à papillons (HF/08, 3.2)'),
    'table-d-orientation': (1, 0, 1, 2, 2, 350, 0, 'table d’orientation (read)'),
    'tombe-a-lire': (1, 0, 1, 1, 2, 200, 0, 'tombe et son épitaphe (read)'),
    'bassin-aux-voiliers': (1, 1, 1, 14, 8, 1200, 1, 'bassin: on loue un voilier'),
    'statue-de-pierre': (1, 0, 1, 2, 2, 900, 0, 'statue et sa plaque (read)'),
    'gloriette': (1, 1, 1, 6, 6, 1600, 0, 'gloriette de fer: on y joue de la musique'),
    'gradins-de-verdure': (1, 0, 1, 12, 5, 700, 0, 'gradins d’herbe et de pierre, on s’y assoit'),
    'voliere': (1, 1, 1, 3, 3, 900, 1, 'volière des pigeons bagués: photo, graines'),
    'ruches': (1, 1, 1, 4, 1, 500, 0, 'quatre ruches, le miel de Cyprien'),
    'potager-ouvrier': (1, 1, 1, 5, 4, 600, 0, 'carré de jardin ouvrier, on aide, on reçoit un légume'),
    'cabane-de-jardin': (1, 0, 0, 2, 2, 300, 0, 'cabane de planches'),
    'moulin-ruine': (1, 0, 1, 7, 7, 900, 0, 'base ronde de l’ancien moulin et sa meule (read)'),
    'cascade': (1, 0, 1, 4, 3, 700, 1, 'source de la carrière (listen)'),
    'pique-nique': (1, 1, 1, 2, 2, 600, 1, 'nappe et panier: on s’invite (gabarit étal)'),
    'banc-circulaire': (0, 0, 1, 3, 1, 420, 0, 'banc autour du tronc'),
    'banc-de-pierre': (0, 0, 1, 2, 1, 120, 0, 'bloc de carrière'),
    'toboggan': (1, 0, 1, 4, 1, 380, 0, 'toboggan'),
    'lampe-rouge': (1, 0, 1, 0, 0, 60, 0, 'lampe d’antenne (read)'),
    'scene-de-verdure': (1, 1, 1, 8, 4, 400, 0, 'scène de pierre (perform)'),
    'affiche-de-theatre': (1, 0, 1, 1, 1, 302, 0, 'affiche (read)'),
    'arbre-a-cueillir': (0, 1, 1, 1, 1, 900, 0, 'pommier dont on cueille (gather)'),
    'caisse-aux-lumignons': (0, 1, 1, 1, 1, 180, 0, 'lumignons de la fête d’hiver'),
    'grille-de-cimetiere': (0, 0, 1, 1, 4, 420, 0, 'grille (read)'),
    'rang-de-tombes': (1, 0, 0, 5, 2, 260, 0, 'trois tombes et leurs vases, vus de l’allée'),
    'chapelle': (1, 0, 1, 6, 5, 1800, 0, 'chapelle du cimetière (porte, cloche)'),
    'monument-du-rail': (1, 0, 1, 3, 2, 700, 0, 'monument du Rail (read)'),
    'cypres': (0, 0, 0, 1, 1, 320, 0, 'cyprès'),
    'fleurs-de-toussaint': (1, 1, 1, 2, 1, 700, 0, 'étal de fleurs (gabarit commerce)'),
    'bouton-de-porte': (1, 0, 1, 0, 0, 0, 0, 'plaque de porte (read)'),
    'grille-de-villa': (1, 0, 0, 1, 1, 260, 0, 'pilier et vantail'),
    'sonnette-de-villa': (0, 0, 1, 0, 0, 0, 0, 'on sonne'),
    'table-de-jardin': (1, 0, 1, 3, 2, 500, 0, 'table et fauteuils de jardin (sit)'),
    'hauban': (1, 0, 0, 1, 1, 120, 0, 'hauban de l’antenne et son massif'),
}
GENRES_PRETS = {'bazar', 'boulangerie', 'cafe', 'chapelier', 'cremerie', 'fleuriste', 'horlogerie', 'journaux',
                'lampisterie', 'librairie', 'mercerie', 'pharmacie', 'primeurs', 'tabac'}
ARBRES = {'tilleul', 'chene', 'frene', 'pommier', 'cypres', 'arbre-a-cueillir'}
STRUCTURE = {'reverbere', 'candelabre', 'tilleul', 'lampadaire-a-globes', 'bitte-d-amarrage', 'grille-d-arbre',
             'lanterne-de-porte', 'lanterne-de-quai', 'bouche-d-egout', 'chene', 'frene'}


def fiches():
    d = os.path.join(m.JEU, 'donnees', 'commun', 'meubles')
    with open(os.path.join(m.JEU, 'assets', 'commun', 'decors', 'decors.json'), encoding='utf-8') as f:
        man = json.load(f)
    man = man.get('models') or man.get('modeles') or man
    out = {}
    for f in os.listdir(d):
        if f.endswith('.json'):
            with open(os.path.join(d, f), encoding='utf-8') as fh:
                j = json.load(fh)
            tri = man.get(j.get('model'), {}) if isinstance(man, dict) else {}
            out[f[:-5]] = ([b.get('brick') for b in j.get('bricks', [])], j.get('size', {'w': 1, 'h': 1}),
                           tri.get('triangles', 0) if isinstance(tri, dict) else 0)
    return out


FICHES = fiches()
NOUVELLES = {'read', 'listen', 'feed', 'wait', 'browse'}


def apport(typ):
    """(v, f, i) d'un type: fiche existante par la règle du plan (les cinq briques nouvelles donnent VOIR et
    INTERAGIR, cahier 1.5), sinon NEUFS."""
    if typ in NEUFS:
        return NEUFS[typ][:3]
    if typ not in FICHES:
        raise SystemExit('type sans fiche ni entrée NEUFS: ' + typ)
    v, f, i, _, _ = m.apport_element(typ, FICHES[typ][0])
    if typ == 'banc':        # sa fiche permet d'y jouer un air: vrai, mais 140 bancs ne font pas 140 choses à faire
        f = 0
    if set(FICHES[typ][0]) & NOUVELLES:
        v, i = 1, 1
    return (v, f, i)


def taille(typ, rot):
    if typ in NEUFS:
        w, h = NEUFS[typ][3:5]
    else:
        w, h = FICHES[typ][1]['w'], FICHES[typ][1]['h']
    return (h, w) if rot in ('e', 'o') else (w, h)


def triangles(typ):
    return NEUFS[typ][5] if typ in NEUFS else FICHES[typ][2]


# ---------------------------------------------------------------------------
# 2. Lecture des données d'un quartier
# ---------------------------------------------------------------------------
def heure(t):
    h, _, mn = t.partition('h')
    return int(h) * 60 + int(mn or 0)


def lire_poses(q):
    """Lignes « type x,y x,y ... [de=x0,y0 a=x1,y1 pas=p] [h=7h-13h] [>s] | pourquoi »."""
    out, compte = [], {}
    for ligne in q.POSES.strip().splitlines():
        ligne = ligne.strip()
        if not ligne or ligne.startswith('#'):
            continue
        tete, _, pourquoi = ligne.partition('|')
        if not pourquoi.strip():
            raise SystemExit('pose sans pourquoi: ' + ligne)
        mots = tete.split()
        typ, pos, hr, rot, opt = mots[0], [], None, 's', {}
        for w in mots[1:]:
            if w.startswith('h='):
                a, b = w[2:].split('-')
                hr = (heure(a), heure(b))
            elif w.startswith('>'):
                rot = w[1:]
            elif w == 'dimanche':
                hr = (0, 0)
            elif '=' in w:
                k, val = w.split('=')
                opt[k] = val
            else:
                x, y = w.split(',')
                pos.append((float(x), float(y)))
        if 'de' in opt:
            a = tuple(map(float, opt['de'].split(',')))
            b = tuple(map(float, opt['a'].split(',')))
            n = int(m.dist(a, b) // float(opt['pas']))
            sauf = [tuple(map(float, s.split(':'))) for s in opt.get('sauf', '').split(';') if s]
            for k in range(n + 1):
                t = k * float(opt['pas']) / m.dist(a, b)
                p = (round(a[0] + (b[0] - a[0]) * t, 1), round(a[1] + (b[1] - a[1]) * t, 1))
                lib = p[0] if abs(b[0] - a[0]) > abs(b[1] - a[1]) else p[1]
                if not any(s0 <= lib <= s1 for s0, s1 in sauf):
                    pos.append(p)
        for p in pos:
            compte[typ] = compte.get(typ, 0) + 1
            out.append(elem('%s-%s-%d' % (q.ID[0], typ, compte[typ]), typ, p, rot, hr, pourquoi.strip()))
    return out


def elem(ident, typ, p, rot='s', hr=None, pourquoi='', nom=''):
    v, f, i = apport(typ)
    return {'id': ident, 'type': typ, 'x': p[0], 'y': p[1], 'rot': rot, 'h': hr, 'pourquoi': pourquoi, 'nom': nom,
            'v': v, 'f': f, 'i': i, 'etat': 'actif', 'manque': []}


ILOT = {i['id']: i for i in m.ILOTS}


def lire_lots(q):
    """Lots de façade: « ilot.face [x0-x1]: métier=Nom, métier*, P, C » dans l'ordre ouest-est ou nord-sud.
    P porte d'immeuble (2 m), C porte cochère (3,5 m), G passage couvert (4 m), -n: mur aveugle de n m;
    * commerce où l'on achète, ! lieu nommé (porte d'intérieur). Les commerces se partagent le reste."""
    lots, elems = [], []
    for ligne in q.LOTS.strip().splitlines():
        ligne = ligne.strip()
        if not ligne or ligne.startswith('#'):
            continue
        cle, _, suite = ligne.partition(':')
        cle, _, borne = cle.partition(' ')
        il, face = cle.split('.')
        x, y, w, h = ILOT[il]['r'] if il in ILOT else q.MURS[il]
        horiz = face in 'ns'
        s0, s1 = (x, x + w) if horiz else (y, y + h)
        if borne:
            s0, s1 = map(float, borne.strip().split('-'))
        fixe = y if face == 'n' else y + h if face == 's' else x if face == 'o' else x + w
        items = [t.strip() for t in suite.split(',')]
        larg = {'P': 2.0, 'C': 3.5, 'G': 4.0}
        pris = sum(larg.get(t[0], 0) if t[0] in larg and (len(t) == 1 or t[1] == '=') else float(t[1:]) if t[0] == '-' else 0
                   for t in items)
        n = sum(1 for t in items if not (t[0] == '-' or (t[0] in larg and (len(t) == 1 or t[1] == '='))))
        part = (s1 - s0 - pris) / n if n else 0
        if n and not 3.6 <= part <= 11.5 or (not n and pris > s1 - s0 + 0.01):
            q.ERREURS.append('lots %s: largeur de boutique %.1f m' % (cle, part))
        s = s0
        nx, ny = NORMALE[face]
        for t in items:
            nom = ''
            if '=' in t:
                t, nom = t.split('=', 1)
            hr = None
            if '@' in nom:
                nom, hh = nom.split('@')
                a, b = hh.split('-')
                hr = (heure(a), heure(b))
            if t[0] in larg and len(t) == 1:
                sorte, lg, met = {'P': 'porte', 'C': 'cochere', 'G': 'passage'}[t], larg[t], ''
            elif t[0] == '-':
                sorte, lg, met = 'aveugle', float(t[1:]), ''
            else:
                sorte, lg, met = 'commerce' if '*' in t else 'lieu' if '!' in t else 'vitrine', part, t.rstrip('*!')
            c = s + lg / 2
            p = (c, fixe) if horiz else (fixe, c)
            lot = {'ilot': il, 'face': face, 'sorte': sorte, 'metier': met, 'nom': nom, 'de': round(s, 2),
                   'a': round(s + lg, 2), 'x': round(p[0], 2), 'y': round(p[1], 2)}
            lots.append(lot)
            dehors = (round(p[0] + 0.7 * nx, 2), round(p[1] + 0.7 * ny, 2))
            ident = 'lot-%s-%s-%d' % (il, face, round(c * 10))
            etiq = (met + (' « %s »' % nom if nom else '')).strip()
            if sorte in ('vitrine', 'commerce', 'lieu'):
                typ = 'devanture' if face in FACE_VUE else 'enseigne-en-drapeau'
                elems.append(elem(ident, typ, dehors, face, None, 'devanture: ' + etiq, etiq))
            if sorte == 'commerce':
                elems.append(elem(ident + '-porte', 'commerce', (round(p[0] + 1.0 * nx, 2), round(p[1] + 1.0 * ny, 2)),
                                  face, hr or (540, 1140), 'on y achète: ' + etiq, etiq))
                elems[-1]['v'] = 0        # la vitrine compte déjà le VOIR du commerce
            elif sorte == 'lieu':
                elems.append(elem(ident + '-porte', 'porte-nommee', (round(p[0] + 1.0 * nx, 2), round(p[1] + 1.0 * ny, 2)),
                                  face, hr, 'porte: ' + etiq, etiq))
                elems[-1]['v'] = 0
            s += lg
        if abs(s - s1) > 0.05:
            q.ERREURS.append('lots %s: %.1f m sur %.1f' % (cle, s - s0, s1 - s0))
    return lots, elems


# ---------------------------------------------------------------------------
# 3. Terrain: cases marchables, types d'endroit, vides voulus
# ---------------------------------------------------------------------------
def dans(p, forme):
    """forme: rectangle (x, y, l, p) ou polygone (liste de points) ou bande ('l', demi-largeur, points)."""
    if isinstance(forme, tuple) and forme and forme[0] == 'l':
        return m.d_poly(p, forme[2]) <= forme[1]
    if isinstance(forme, tuple) and len(forme) == 4 and not isinstance(forme[0], tuple):
        return m._dans_rect_l(p, forme)
    return m.dans_poly(p, forme)


def solides(q):
    out = [r for il in m.ILOTS if il['z'] == q.ZONE for r, _, _ in m.CORPS[il['id']]]
    out += [b[2] for b in m.REPERES if b[5] == q.ZONE and b[0] not in q.REPERES_OUVERTS]
    out += [m.COURS[il['id']] for il in m.ILOTS if il['z'] == q.ZONE and m.COURS[il['id']] and il['id'] not in q.COURS_OUVERTES]
    return out + list(q.MURS_PLEINS)


def tram_de(q):
    """Segments de surface du tram dans le quartier (hors tunnel)."""
    out = []
    for t in m.TRAM.values():
        for i, (a, b) in enumerate(zip(t['pts'], t['pts'][1:])):
            if any(s <= i < e for s, e in t['souterrain']):
                continue
            out.append(((a[0], a[1]), (b[0], b[1]), t['ligne']))
    return out


def cases(q):
    pleins, tram = solides(q), tram_de(q)
    x0, y0, x1, y1 = q.CADRE
    marche = {}
    for y in range(int(y0), int(y1)):
        for x in range(int(x0), int(x1)):
            p = (x + 0.5, y + 0.5)
            if any(dans(p, o) for o in q.OUVERTURES):
                pass
            elif any(dans(p, r) for r in pleins) or any(dans(p, e) for e in q.EXCLUS):
                continue
            elif not (m.rue_en(p) or any(m._dans_rect_l(p, pl['rect']) for pl in m.PLACES) or any(dans(p, s) for s in q.SOLS)):
                continue
            elif m.sur_eau(p) and not any(dans(p, s) for s in q.PONTS):
                continue
            marche[(x, y)] = None
    dep = q.DEPART
    vus, pile = {dep}, [dep]
    while pile:
        x, y = pile.pop()
        for c in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if c in marche and c not in vus:
                vus.add(c)
                pile.append(c)
    perdues = [c for c in marche if c not in vus]
    out = {}
    for c in vus:
        p = (c[0] + 0.5, c[1] + 0.5)
        vv = next((nom for nom, f, _ in q.VIDES if dans(p, f)), None)
        if vv is None and any(m.d_seg(p, a, b) <= 1.5 for a, b, _ in tram):
            vv = 'chaussée du tram'
        out[c] = (next((t for t, _, f in q.ENDROITS if dans(p, f)), 'rue-secondaire'), vv)
    return out, len(perdues)


# ---------------------------------------------------------------------------
# 4. Mesures
# ---------------------------------------------------------------------------
def couloirs(q):
    out = []
    for cid, zone, larg, pts_ in q.FOULE:
        out.append({'id': cid, 'zone': zone, 'segs': [(a, b, 0.0, larg / 2) for a, b in zip(pts_, pts_[1:])]})
    return out, {z: {'keys': [{'minute': heure(h), 'density': d} for h, d in c]} for z, c in q.COURBES.items()}


def graphe(q):
    n = {k: {'x': p[0], 'y': p[1]} for k, p in {**{k: v for k, v in m.N.items() if m.ZONE_NOEUD[k] == q.ZONE or k in q.NOEUDS_REPRIS}, **q.NOEUDS}.items()}
    ar = [{'a': a, 'b': b, 'l': m.LONGUEURS_FIXEES.get((a, b))} for a, b in m.A
          if a in n and b in n and (a, b) not in q.ARETES_RETIREES]
    ar += [{'a': a, 'b': b, 'l': q.LONGUEURS.get((a, b))} for a, b in q.ARETES]
    return n, ar


def mesurer(q, elems, cs):
    n, ar = graphe(q)
    anciens = (m.elements_densite, m.grille_densite, m.couloirs_foule, dict(m.HORAIRES_DENSITE))
    m.elements_densite = lambda proto: [e for e in elems if e['v'] or e['f'] or e['i']]
    m.grille_densite = lambda proto: cs
    m.couloirs_foule = lambda noeuds: couloirs(q)
    m.HORAIRES_DENSITE.clear()
    m.HORAIRES_DENSITE.update({e['id']: e['h'] for e in elems if e['h']})
    try:
        res = m.mesurer_densite({'noeuds': n, 'aretes': ar})
        return res, m.depassements_densite(res)
    finally:
        m.elements_densite, m.grille_densite, m.couloirs_foule = anciens[:3]
        m.HORAIRES_DENSITE.clear()
        m.HORAIRES_DENSITE.update(anciens[3])


def dans_cadre(p, e, k=1.0):
    dx, dy = e['x'] - p[0], e['y'] - p[1]
    return abs((dx + dy) * 0.7071) <= m.CADRE_TRAVERS * k and abs((dx - dy) * 0.7071) <= m.CADRE_PROF * k


def actif(e, minute):
    return e['h'] is None or e['h'][0] <= minute < e['h'][1]


def proches_de(elems):
    """Accès par carrés de 12 m: les neuf carrés autour d'un point couvrent un cadre (11,2 m de demi-diagonale)."""
    seau = {}
    for e in elems:
        seau.setdefault((int(e['x'] // 12), int(e['y'] // 12)), []).append(e)
    return lambda p: [e for i in (-1, 0, 1) for j in (-1, 0, 1) for e in seau.get((int(p[0] // 12) + i, int(p[1] // 12) + j), [])]


def manques(q, elems, cs, minute=735):
    """Où la densité manque: par carré de 8 m, ce que les cadres y ont et ce qu'il leur faut (aide à la pose)."""
    pres, blocs = proches_de([e for e in elems if actif(e, minute)]), {}
    for (x, y), (typ, vv) in cs.items():
        if vv or x % 2 or y % 2:
            continue
        p = (x + 0.5, y + 0.5)
        ici = [e for e in pres(p) if dans_cadre(p, e)]
        blocs.setdefault((typ, x // 8 * 8 + 4, y // 8 * 8 + 4), []).append(
            (len({e['id'] for e in ici if e['v']}), sum(e['f'] for e in ici), sum(e['i'] for e in ici)))
    for (typ, x, y), l in sorted(blocs.items()):
        sv = m.SEUILS_DENSITE[typ]
        moy = [sum(c[k] for c in l) / len(l) for k in range(3)]
        if len(l) > 3 and any(moy[k] < sv[k] for k in range(3)):
            print('%-16s (%d; %d) voir %.1f/%d faire %.1f/%d toucher %.1f/%d' % (typ, x, y, moy[0], sv[0], moy[1], sv[1], moy[2], sv[2]))


def cadres_vides(cs, elems, minute):
    """Cadres (centres tous les 2 m, hors vides voulus) où aucun élément actif n'apporte rien, foule non comptée."""
    pres = proches_de([e for e in elems if (e['v'] or e['f'] or e['i']) and actif(e, minute)])
    total, vides, bruit, anim = 0, [], 0, 0
    for (x, y), (typ, vv) in cs.items():
        if vv or x % 2 or y % 2:
            continue
        total += 1
        p = (x + 0.5, y + 0.5)
        ici = [e for e in pres(p) if dans_cadre(p, e)]
        if not ici:
            vides.append((x, y))
        an = sum(1 for e in ici if e['type'] in NEUFS and NEUFS[e['type']][6])
        bruit += sum(1 for e in ici if e['v']) - an > 12
        anim += an > 3
    return total, vides, bruit, anim


def cachants(p, h):
    """Volumes que traverse le rayon du point (à la hauteur h) vers la caméra par défaut."""
    tmax, out, t = 55.0 / m.PENTE_RAYON, set(), 0.25
    proches = [(k, v) for k, v in VOLS if v[0][0] < p[0] and v[0][0] + v[0][2] > p[0] - tmax and
               v[0][1] + v[0][3] > p[1] and v[0][1] < p[1] + tmax]
    while t < tmax:
        c = (p[0] - t, p[1] + t)
        out |= {k for k, v in proches if k not in out and m.dans_rect(c, v[0]) and v[1] > t * m.PENTE_RAYON + h}
        t += 0.25
    return out


def hauteur_point(e):
    return HAUTS.get(e['type'], 1.2)


def cadres_en_jeu(cs, elems, minute):
    """Cadres sans rien de vu, comme en jeu: l'immeuble qui cache le joueur s'estompe (occultation du moteur), donc un
    élément se voit si rien d'autre que ces immeubles-là ne le cache."""
    pres = proches_de([e for e in elems if (e['v'] or e['f'] or e['i']) and actif(e, minute)])
    vides, comptes = [], []
    for (x, y), (typ, vv) in cs.items():
        if vv or x % 2 or y % 2:
            continue
        p = (x + 0.5, y + 0.5)
        eff = CACHES.setdefault((x, y), cachants(p, 1.2))
        n = sum(1 for e in pres(p) if dans_cadre(p, e) and e['cachants'] <= eff)
        comptes.append(n)
        if not n:
            vides.append((x, y))
    comptes.sort()
    return vides, comptes[len(comptes) // 2]


CACHES = {}
VOLS = list(enumerate(m.VOLUMES_TOIT))
HAUTS = {'enseigne-en-drapeau': 3.4, 'fil-de-lampions': 3.4, 'fenetre-qui-parle': 5.0}


def visible(e):
    """L'élément est-il vu de la caméra par défaut (1,2 m de haut; enseigne en drapeau à 3 m) ?"""
    return not e['cachants']


# ---------------------------------------------------------------------------
# 5. Contrôles de pose
# ---------------------------------------------------------------------------
def controler(q, elems, lots, cs):
    err = list(q.ERREURS)
    pleins, tram = solides(q), tram_de(q)
    poses = [e for e in elems if not e['id'].startswith('lot-')]
    portes = [(l['x'], l['y'], l['face']) for l in lots if l['sorte'] in ('commerce', 'lieu', 'cochere', 'passage')]
    sur_mur = {'fenetre-qui-parle', 'reclame-peinte', 'vitrine-a-regarder', 'histoire', 'linge-aux-fenetres', 'glycine',
               'enseigne-en-drapeau', 'marquise', 'porte-nommee', 'commerce', 'lanterne-de-porte', 'peniche',
               'sujet-de-photo', 'portes-nommees', 'tram-garde', 'grille-du-tram', 'lampe-rouge', 'bouton-de-porte',
               'sonnette-de-villa', 'bas-relief'}
    for e in poses:
        p, t = (e['x'], e['y']), e['type']
        if t not in sur_mur:
            if any(dans(p, r) for r in pleins) and t not in ('cheminee-d-usine', 'mat-d-antenne') and not any(dans(p, o) for o in q.OUVERTURES):
                err.append('%s (%s; %s) dans un bâtiment' % (e['id'], *p))
            if m.sur_eau(p) and not any(dans(p, s) for s in q.PONTS):
                err.append('%s (%s; %s) sur l’eau' % (e['id'], *p))
            w, h = taille(t, e['rot'])
            d = min([m.d_seg(p, a, b) for a, b, _ in tram] or [99])
            if d < 1.4 + min(w, h) / 2:
                err.append('%s (%s; %s) dans le gabarit du tram (%.1f m)' % (e['id'], *p, d))
            for px, py, f in portes:
                nx, ny = NORMALE[f]
                if t != 'fil-de-lampions' and m.dist(p, (px + nx, py + ny)) < 0.5 + min(w, h) / 2 and w:
                    err.append('%s (%s; %s) devant une porte (%s; %s)' % (e['id'], *p, px, py))
        # le sol marchable, ou son bord: à 1,5 m pour ce qu'on touche, à 2,5 m pour un simple décor (massif, vélo)
        marge = 1 if e['i'] or e['f'] else 2
        if t not in sur_mur and t not in q.HORS_SOL and not any((int(p[0]) + i, int(p[1]) + j) in cs for i in range(-marge, marge + 1) for j in range(-marge, marge + 1)):
            err.append('%s (%s; %s) hors du sol marchable' % (e['id'], *p))
    # Le graphe à pied: chaque arête de surface reste sur le sol marchable (à une case près, les portes sont au bord)
    n, ar = graphe(q)
    x0, y0, x1, y1 = q.CADRE
    for a_ in ar:
        a, b = n[a_['a']], n[a_['b']]
        if (a_['a'], a_['b']) in q.TRACES or not all(x0 <= k['x'] < x1 and y0 <= k['y'] < y1 for k in (a, b)):
            continue
        lg = max(1, int(m.dist((a['x'], a['y']), (b['x'], b['y']))))
        hors = [k for k in range(lg + 1) if not any((int(a['x'] + (b['x'] - a['x']) * k / lg) + i, int(a['y'] + (b['y'] - a['y']) * k / lg) + j) in cs
                                                    for i in (-1, 0, 1) for j in (-1, 0, 1))]
        if len(hors) > 1:
            err.append('arête %s, %s: %d m hors du sol marchable' % (a_['a'], a_['b'], len(hors)))
    # Pentes: 13 % au plus sur une allée, sinon des marches déclarées
    for a_ in ar:
        k = (a_['a'], a_['b'])
        if k[0] in q.COTES and k[1] in q.COTES:
            lg = a_['l'] or m.dist((n[k[0]]['x'], n[k[0]]['y']), (n[k[1]]['x'], n[k[1]]['y']))
            if abs(q.COTES[k[0]] - q.COTES[k[1]]) / lg > 0.131 and k not in q.MARCHES:
                err.append('pente %.0f %% sans marches: %s, %s' % (100 * abs(q.COTES[k[0]] - q.COTES[k[1]]) / lg, *k))
    inter = [e for e in elems if e['i']]
    serres = 0
    for k, a in enumerate(inter):
        for b in inter[k + 1:]:
            if abs(a['x'] - b['x']) < 1.5 and m.dist((a['x'], a['y']), (b['x'], b['y'])) < 1.45:
                err.append('deux invites à moins de 1,5 m: %s, %s' % (a['id'], b['id']))
                serres += 1
    corps = [e for e in poses if e['type'] not in sur_mur | {'fil-de-lampions'} and taille(e['type'], e['rot'])[0]]
    for k, a in enumerate(corps):
        wa, ha = taille(a['type'], a['rot'])
        for b in corps[k + 1:]:
            wb, hb = taille(b['type'], b['rot'])
            if {a['type'], b['type']} == {'tilleul', 'grille-d-arbre'}:
                continue
            if abs(a['x'] - b['x']) < (wa + wb) / 2 - 0.15 and abs(a['y'] - b['y']) < (ha + hb) / 2 - 0.15:
                err.append('emprises qui se touchent: %s, %s en (%s; %s)' % (a['id'], b['id'], b['x'], b['y']))
    return err


# ---------------------------------------------------------------------------
# 6. Trajets
# ---------------------------------------------------------------------------
def chemin(q, a, b):
    n, ar = graphe(q)
    adj = {k: [] for k in n}
    for e in ar:
        pa, pb = n[e['a']], n[e['b']]
        d = e['l'] or math.hypot(pa['x'] - pb['x'], pa['y'] - pb['y'])
        adj[e['a']].append((e['b'], d))
        adj[e['b']].append((e['a'], d))
    best, prec, reste = {a: 0.0}, {}, {a}
    while reste:
        k = min(reste, key=best.get)
        reste.discard(k)
        for v, d in adj[k]:
            if best[k] + d < best.get(v, 1e9):
                best[v], prec[v] = best[k] + d, k
                reste.add(v)
    if b not in best:
        raise SystemExit('pas de chemin %s, %s' % (a, b))
    seq = [b]
    while seq[-1] != a:
        seq.append(prec[seq[-1]])
    seq.reverse()
    pts_ = []
    for u, v in zip(seq, seq[1:]):
        t = q.TRACES.get((u, v)) or list(reversed(q.TRACES.get((v, u), []))) or [(n[k]['x'], n[k]['y']) for k in (u, v)]
        pts_ += t if not pts_ else t[1:]
    return best[b], pts_ or [(n[a]['x'], n[a]['y'])]


def trajet(q, etapes):
    lg, pts_ = 0.0, []
    for a, b in zip(etapes, etapes[1:]):
        d, s = chemin(q, a, b)
        lg += d
        pts_ += s if not pts_ else s[1:]
    return lg, pts_


def temps(lg):
    s = lg / m.MARCHE
    mn = round(s * m.MIN_JEU_PAR_S)
    return '%d min %02d s' % (s // 60, s % 60) if s >= 60 else '%d s' % round(s), \
        '%d h %02d' % divmod(mn, 60) if mn >= 60 else '%d min' % mn


# ---------------------------------------------------------------------------
# 7. Dessin
# ---------------------------------------------------------------------------
COUL = {'faire': '#B5452F', 'inter': '#2F6E9E', 'voir': '#D39A2B', 'rien': '#6B665E'}


def coul_e(e):
    return COUL['faire'] if e['f'] else COUL['inter'] if e['i'] else COUL['voir'] if e['v'] else COUL['rien']


def dessiner(q, elems, lots, res):
    K = q.K
    x0, y0, x1, y1 = q.CADRE
    LG = 520                       # largeur de la légende
    TT = 60                        # bandeau de titre
    nt = len({e['type'] for e in elems if not e['id'].startswith('lot-')})
    colonnes = int((x1 - x0) * K // 170)
    BAS = (nt // colonnes + 1) * 10 + 30
    W, H = (x1 - x0) * K + LG, max((y1 - y0) * K + TT + BAS, q.HAUTEUR_MIN)
    o, etiq = [], m.Etiquettes()
    corps = []
    X, Y = lambda x: (x - x0) * K, lambda y: (y - y0) * K

    def rect(r, extra):
        return '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" %s/>' % (X(r[0]), Y(r[1]), r[2] * K, r[3] * K, extra)

    def forme(f, extra):
        if f[0] == 'l':
            return '<polyline points="%s" fill="none" stroke-width="%.1f" stroke-linejoin="round" %s/>' % (
                m.pts(f[2], K, x0, y0), 2 * f[1] * K, extra.split(' stroke=')[0].replace('fill=', 'stroke='))
        if isinstance(f, tuple) and not isinstance(f[0], tuple):
            return rect(f, extra)
        return '<polygon points="%s" %s/>' % (m.pts(f, K, x0, y0), extra)

    def texte(x, y, t, taille_, ancre='middle', gras=False, fond=None, coul=m.ENCRE, rot=0, ctrl=True):
        if ctrl:
            etiq.poser(X(x), Y(y), t, taille_, ancre, t, rot)
        corps.append(m.svg_texte(X(x), Y(y), t, taille_, coul, ancre, gras, fond, rot))
    m.dessin_ville(corps, K, x0, y0, detail=True)
    # Sols propres au quartier
    for coul, _, f in q.TEINTES:
        corps.append(forme(f, 'fill="%s"' % coul))
    for coul, _, f in q.VOLUMES:
        corps.append(forme(f, 'fill="%s" stroke="#5A4A3A" stroke-width="0.8"' % coul))
    # le tram et ses quais, redessinés par-dessus les sols propres au quartier
    for t in m.TRAM.values():
        for i, (a, b) in enumerate(zip(t['pts'], t['pts'][1:])):
            if not any(s <= i < e for s, e in t['souterrain']):
                corps.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f" stroke-linecap="round"/>' % (
                    X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), '#B5452F' if t['ligne'] == 'A' else '#2F6E9E', 0.8 * K))
    for r in m.QUAIS_TRAM.values():
        corps.append(rect(r, 'fill="#F4EFE3" stroke="%s" stroke-width="1"' % m.ENCRE))
    for nom, pts_, coul in q.TRAFIC:
        corps.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="1.4" stroke-dasharray="1.5 3.5" stroke-linecap="round"/>' % (m.pts(pts_, K, x0, y0), coul))
    # bordures de trottoir
    for r in m.RUES:
        if r['c'] in ('rue', 'secondaire', 'boulevard') and r['l'] >= 12 and any(x0 < p[0] < x1 and y0 < p[1] < y1 for p in r['pts']):
            for (ax, ay), (bx, by) in zip(r['pts'], r['pts'][1:]):
                lg = m.dist((ax, ay), (bx, by))
                nx, ny = -(by - ay) / lg, (bx - ax) / lg
                for sg in (-1, 1):
                    d = sg * (r['l'] / 2 - 3)
                    corps.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#A39882" stroke-width="0.7"/>' % (
                        X(ax + nx * d), Y(ay + ny * d), X(bx + nx * d), Y(by + ny * d)))
    # Tuiles
    for x in range(int(x0 // 32) * 32, int(x1) + 1, 32):
        if x > x0:
            corps.append('<line x1="%.1f" y1="0" x2="%.1f" y2="%.1f" stroke="#6B665E" stroke-width="0.5" stroke-dasharray="2 6"/>' % (X(x), X(x), Y(y1)))
    for y in range(int(y0 // 32) * 32, int(y1) + 1, 32):
        if y > y0:
            corps.append('<line x1="0" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#6B665E" stroke-width="0.5" stroke-dasharray="2 6"/>' % (Y(y), X(x1), Y(y)))
    for nom, f, _ in q.VIDES:
        corps.append(forme(f, 'fill="#FFFFFF" fill-opacity="0.35" stroke="#6B665E" stroke-width="0.8" stroke-dasharray="3 3"')
                     if f[0] != 'l' else forme(f, 'fill="#FFFFFF" stroke-opacity="0.35"'))
    # Foule
    for _, zone, larg, pts_ in q.FOULE:
        corps.append('<polyline points="%s" fill="none" stroke="#7A2E1E" stroke-opacity="0.14" stroke-width="%.1f" stroke-linejoin="round"/>' % (
            m.pts(pts_, K, x0, y0), larg * K))
    # Façades: trait de couleur par lot, métier dans le corps
    for l in lots:
        nx, ny = NORMALE[l['face']]
        horiz = l['face'] in 'ns'
        a, b = ((l['de'] + 0.25, l['y']), (l['a'] - 0.25, l['y'])) if horiz else ((l['x'], l['de'] + 0.25), (l['x'], l['a'] - 0.25))
        coul = {'vitrine': '#D39A2B', 'commerce': '#B5452F', 'lieu': '#2F6E9E', 'porte': '#2E2A26', 'cochere': '#F2C230',
                'passage': '#4F8A5B', 'aveugle': '#9C8B6C'}[l['sorte']]
        corps.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"/>' % (X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), coul, 0.55 * K))
        if l['metier']:
            t = l['metier']
            fs = min(5.0, (l['a'] - l['de']) * K / (0.62 * len(t))) if horiz else 4.6
            if horiz:
                corps.append(m.svg_texte(X(l['x']), Y(l['y']) + (-0.75 * K if ny > 0 else 1.75 * K), t, round(fs, 1), '#FFFDF5', 'middle'))
            else:
                corps.append(m.svg_texte(X(l['x']) + (-0.7 * K if nx > 0 else 0.7 * K), Y(l['y']) + 1.6, t, fs, '#FFFDF5', 'end' if nx > 0 else 'start'))
    for r in q.MURS.values():
        corps.append(rect(r, 'fill="none" stroke="#5A4A3A" stroke-width="0.6" stroke-dasharray="2 1"'))
    # Fermetures des rues
    for nom, a, b, coul in q.FERMETURES:
        corps.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="4"/>' % (X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), coul))
    # Trajets
    for k, (nom, et, coul, _) in enumerate(q.TRAJETS):
        _, p = trajet(q, et)
        d = (k - (len(q.TRAJETS) - 1) / 2) * 0.5
        corps.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="1.7" stroke-opacity="0.9" stroke-linejoin="round" stroke-dasharray="6 2"/>' % (
            m.pts([(x + d, y + d) for x, y in p], K, x0, y0), coul))
    # Éléments
    for e in elems:
        if e['id'].startswith('lot-'):
            continue
        t = e['type']
        w, h = taille(t, e['rot'])
        c = coul_e(e)
        cx, cy = X(e['x']), Y(e['y'])
        if t in ARBRES:
            corps.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#8DB06A" fill-opacity="0.75" stroke="#5E7A44" stroke-width="0.6"/>' % (cx, cy, 1.9 * K))
        elif t in ('reverbere', 'candelabre', 'lampadaire-a-globes'):
            corps.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (cx, cy, 0.38 * K, m.ENCRE))
        elif t == 'peniche':
            corps.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="#6E4B34" stroke="%s" stroke-width="0.8"/>' % (
                cx - h * K / 2, cy - w * K / 2, h * K, w * K, 2 * K, m.ENCRE) if e['rot'] in 'ns' else '')
        elif t in ('figure', 'figure-vendeur', 'musicien', 'pecheur', 'travail-en-cours', 'enfants-au-jeu', 'file-d-attente', 'animal'):
            corps.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="#FFFDF5" stroke-width="0.6"/>' % (cx, cy, 0.62 * K, c))
        elif e['h'] == (0, 0):
            corps.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="0.8" stroke-dasharray="2 1.5"/>' % (cx - w * K / 2, cy - h * K / 2, w * K, h * K, c))
        elif t == 'sol-qui-scintille':
            corps.append('<path d="M%.1f %.1f l3 3 l-3 3 l-3 -3 z" fill="%s"/>' % (cx, cy - 3, '#C9A227'))
        elif w and h:
            corps.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="0.5" %s/>' % (
                cx - w * K / 2, cy - h * K / 2, w * K, h * K, c, m.ENCRE, 'fill-opacity="0.55"' if w * h > 20 else ''))
        else:
            corps.append('<circle cx="%.1f" cy="%.1f" r="2.2" fill="none" stroke="%s" stroke-width="1.2"/>' % (cx, cy, c))
    # Code de chaque objet (liste sous la planche)
    codes = {t: k + 1 for k, t in enumerate(sorted({e['type'] for e in elems if not e['id'].startswith('lot-')}))}
    for e in elems:
        if not e['id'].startswith('lot-'):
            corps.append('<text x="%.1f" y="%.1f" font-family="DejaVu Sans" font-size="3.4" text-anchor="middle" fill="%s" stroke="#FFFDF5" stroke-width="0.9" paint-order="stroke">%d</text>' % (
                X(e['x']), Y(e['y']) + 1.2, m.ENCRE, codes[e['type']]))
    # Points de vue
    for k, (nom, p, _) in enumerate(q.VUES):
        u, w_ = (0.7071, -0.7071), (0.7071, 0.7071)
        co = [(p[0] + w_[0] * a + u[0] * b, p[1] + w_[1] * a + u[1] * b) for a, b in ((-9, -6.6), (9, -6.6), (9, 6.6), (-9, 6.6))]
        corps.append('<polygon points="%s" fill="none" stroke="#1F5E8C" stroke-width="1.1" stroke-dasharray="4 2"/>' % m.pts(co, K, x0, y0))
        corps.append('<rect x="%.1f" y="%.1f" width="15" height="9.5" rx="2" fill="#1F5E8C"/>' % (X(co[1][0]) - 7.5, Y(co[1][1]) - 9))
        corps.append(m.svg_texte(X(co[1][0]), Y(co[1][1]) - 1.6, 'V%d' % (k + 1), 7.5, '#FFFDF5', 'middle', True))
    # Étiquettes
    for x, y, t, ta, *r in q.ETIQUETTES:
        texte(x, y, t, ta, 'middle', ta >= 8, m.FOND, rot=r[0] if r else 0)
    # Pastilles des lieux
    for num, _, nom, (x, y), typ in m.LIEUX:
        if num in q.PASTILLES:
            x, y = q.PASTILLES[num] or (x, y)
            corps.append('<circle cx="%.1f" cy="%.1f" r="7.5" fill="%s" stroke="#FFFDF5" stroke-width="1.4"/>' % (X(x), Y(y), m.COUL_LIEU[typ]))
            corps.append(m.svg_texte(X(x), Y(y) + 3, str(num), 8, '#FFFDF5', 'middle', True))
    o.append('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (W, H, W, H))
    o.append('<rect width="100%%" height="100%%" fill="%s"/>' % m.FOND)
    o.append(m.svg_texte(10, 26, q.TITRE, 17, gras=True))
    o.append(m.svg_texte(10, 45, q.SOUS_TITRE, 9.5))
    ex = max((x1 - x0) * K - 250, 800)
    o.append('<path d="M%.0f 12 l6 13 h-12 z M%.0f 25 v14" fill="%s" stroke="%s" stroke-width="2"/>' % (ex, ex, m.ENCRE, m.ENCRE))
    o.append(m.svg_texte(ex + 10, 38, 'N', 11, gras=True))
    for a, c in ((0, m.ENCRE), (1, '#FFFFFF')):
        o.append('<rect x="%.1f" y="18" width="%.1f" height="6" fill="%s" stroke="%s"/>' % (ex + 35 + a * 10 * K, 10 * K, c, m.ENCRE))
    for a, t in ((0, '0'), (10, '10'), (20, '20 m: 13 s de marche')):
        o.append(m.svg_texte(ex + 33 + a * K, 38, t, 8))
    o.append('<svg x="0" y="%d" width="%.1f" height="%.1f" viewBox="0 0 %.1f %.1f">' % (TT, (x1 - x0) * K, (y1 - y0) * K, (x1 - x0) * K, (y1 - y0) * K))
    o += corps
    o.append('<rect width="100%%" height="100%%" fill="none" stroke="%s" stroke-width="1.5"/></svg>' % m.ENCRE)
    o.append(m.svg_texte(10, (y1 - y0) * K + TT + 18, 'Codes des objets (rouge: à faire, bleu: à toucher, ocre: à voir, gris: structure ou point de chute)', 10, gras=True))
    ex_ = {e['type']: e for e in elems}
    for t, k in codes.items():
        cx, cy = 10 + (k - 1) // (nt // colonnes + 1) * 170, (y1 - y0) * K + TT + 32 + (k - 1) % (nt // colonnes + 1) * 10
        o.append(m.svg_texte(cx, cy, '%d  %s' % (k, t), 7.6, coul_e(ex_[t])))
    # Légende
    lx, ly = (x1 - x0) * K + 14, 24

    def ligne(t, ta=8.2, gras=False, saut=11.2):
        nonlocal ly
        o.append(m.svg_texte(lx, ly, t, ta, gras=gras))
        ly += saut
    ligne('Lieux nommés (numéros du plan d’ensemble)', 10.5, True, 14)
    for num, _, nom, _, typ in m.LIEUX:
        if num in q.PASTILLES:
            o.append('<circle cx="%.1f" cy="%.1f" r="5.6" fill="%s"/>' % (lx + 5, ly - 3, m.COUL_LIEU[typ]))
            o.append(m.svg_texte(lx + 5, ly - 0.4, str(num), 6.6, '#FFFDF5', 'middle', True))
            o.append(m.svg_texte(lx + 15, ly, '%s: %s' % (nom, q.ADRESSES[num][0]), 7.6))
            ly += 11.2
    ly += 5
    ligne('Signes', 10.5, True, 14)
    for coul, t in ((COUL['faire'], 'à faire: acheter, chercher, jouer, étape d’histoire'), (COUL['inter'], 'à toucher: s’asseoir, lire, écouter, parler, nourrir, attendre'),
                    (COUL['voir'], 'à voir: étal, enseigne, travail, linge'), (COUL['rien'], 'structure (ne compte pas): réverbère, borne')):
        o.append('<rect x="%.1f" y="%.1f" width="9" height="7" fill="%s" stroke="%s" stroke-width="0.5"/>' % (lx, ly - 6.5, coul, m.ENCRE))
        o.append(m.svg_texte(lx + 15, ly, t, 7.8))
        ly += 11.2
    ligne('Carré: objet à sa taille. Rond: personnage. Losange: trouvaille. Rond vert: arbre.', 7.8)
    ligne('Trait de façade: ocre vitrine, rouge commerce où l’on achète, bleu lieu nommé,', 7.8)
    ligne('noir porte d’immeuble, jaune porte cochère, vert passage couvert. Mot blanc: le métier.', 7.8)
    ligne('Brun foncé: lieu nommé. Numéro sur un objet: son code, sous la planche. Tireté vide: le dimanche.', 7.8)
    ligne('Fin pointillé: trafic (fiacres, vélos, péniche).', 7.8)
    ligne('Bandes brunes: foule. Blanc tireté: vide voulu. Points gris: tuiles de 32 m.', 7.8)
    ligne('Traits rouge et bleu pleins: tram A (Ceinture) et B (Rapide). Trait épais au bord: rue fermée.', 7.8)
    ly += 5
    ligne('Trajets de l’histoire (depuis l’arrêt sauf mention)', 10.5, True, 14)
    for nom, et, coul, _ in q.TRAJETS:
        lg, _ = trajet(q, et)
        o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4" stroke-dasharray="6 2"/>' % (lx, ly - 3, lx + 20, ly - 3, coul))
        o.append(m.svg_texte(lx + 26, ly, '%s: %d m, %s, %s de jeu' % (nom, round(lg), *temps(lg)), 7.8))
        ly += 11.2
    ly += 5
    ligne('Points de vue (cadre de 18 x 13,2 m, caméra par défaut au sud-ouest)', 10.5, True, 14)
    for k, (nom, _, _) in enumerate(q.VUES):
        ligne('V%d  %s' % (k + 1, nom), 7.8)
    ly += 5
    ligne('Coupures et bords', 10.5, True, 14)
    for t in q.NOTES_PLAN:
        ligne(t, 7.8)
    if ly > H:
        etiq.conflits.append('légende trop haute: %d pour %d' % (ly, H))
    o.append('</svg>')
    return '\n'.join(o), etiq


# ---------------------------------------------------------------------------
# 8. Poids attendu, tuile par tuile
# ---------------------------------------------------------------------------
def poids(q, elems):
    x0, y0, x1, y1 = q.CADRE_TUILES
    tuiles = {}
    corps = [r for il in m.ILOTS if il['z'] == q.ZONE for r, _, _ in m.CORPS[il['id']]] + \
            [b[2] for b in m.REPERES if b[5] == q.ZONE and b[0] not in m.REPERES_DANS_ILOT]
    poses = [e for e in elems if not e['id'].startswith('lot-') and taille(e['type'], e['rot'])[0]]
    for tx in range(int(x0 // 32), int(math.ceil(x1 / 32))):
        for ty in range(int(y0 // 32), int(math.ceil(y1 / 32))):
            r = (tx * 32, ty * 32, 32, 32)
            ici = [e for e in poses if m._dans_rect_l((e['x'], e['y']), r)]
            tuiles[(tx, ty)] = {'objets': len(ici), 'triangles_objets': sum(triangles(e['type']) for e in ici),
                                'corps': sum(1 for c in corps if m.chevauche(c, r)),
                                'arbres': sum(e['type'] in ARBRES for e in ici)}
    pire18 = pire28 = (0, None)
    for e in poses:
        p = (e['x'], e['y'])
        n = sum(dans_cadre(p, f) for f in poses)
        g = sum(dans_cadre(p, f, 28 / 18) for f in poses)
        pire18, pire28 = max(pire18, (n, p)), max(pire28, (g, p))
    return {'tuiles': len(tuiles), 'corps': len(corps), 'poses': len(poses),
            'triangles_objets': sum(t['triangles_objets'] for t in tuiles.values()),
            'pire_tuile_objets': max(tuiles.items(), key=lambda t: t[1]['objets']),
            'pire_tuile_triangles': max(tuiles.items(), key=lambda t: t[1]['triangles_objets']),
            'pire_cadre_18': pire18, 'pire_cadre_28': pire28}


# ---------------------------------------------------------------------------
# 9. Tableaux du .md
# ---------------------------------------------------------------------------
def nb(x, d=0):
    return m.nombre(x, d)


def tableau(entete, lignes):
    return '\n'.join(['| ' + ' | '.join(entete) + ' |', '|' + '---|' * len(entete)] + ['| ' + ' | '.join(str(c) for c in l) + ' |' for l in lignes])


def facade_vue(p, lots):
    """Mètres de façade sud ou ouest dont le pied tombe dans le cadre, ou dans la bande de 8 m au-dessus (la façade monte)."""
    n = 0.0
    for l in lots:
        if l['face'] in FACE_VUE:
            dx, dy = l['x'] - p[0], l['y'] - p[1]
            if abs(dx + dy) * 0.7071 <= 9 and -6.6 <= (dx - dy) * 0.7071 <= 6.6:
                n += l['a'] - l['de']
    return round(n)


def tableaux(q, elems, lots, mes):
    t = {}
    t['lieux'] = tableau(['N°', 'Lieu', 'Adresse', 'Porte (x; y)', 'Fonction', 'Raison d’être'],
                         [(n, next(l[2] for l in m.LIEUX if l[0] == n), a, p, f, r) for n, (a, p, f, r) in q.ADRESSES.items()])
    rows = []
    vus = {}
    for l in lots:
        vus.setdefault((l['ilot'], l['face']), []).append(l)
    noms = {'n': 'nord', 'e': 'est', 's': 'sud', 'o': 'ouest'}
    for (il, f), ls in vus.items():
        rows.append((il, noms[f] + (' (vue)' if f in FACE_VUE else ' (dos)'), q.NOMS_FACES.get((il, f), ''), '; '.join(
            {'porte': 'porte', 'cochere': 'porte cochère', 'passage': 'passage couvert', 'aveugle': 'mur aveugle'}.get(l['sorte'], l['metier']) +
            (' « %s »' % l['nom'] if l['nom'] else '') + (' (on y achète)' if l['sorte'] == 'commerce' else '') + ' %s' % nb((l['de'] + l['a']) / 2, 1) for l in ls)))
    t['facades'] = tableau(['Îlot', 'Face', 'Donne sur', 'Du nord ou de l’ouest: lot et sa position au milieu (m)'], rows)
    t['trajets'] = tableau(['Trajet', 'À pied', 'Marche (réel)', 'Horloge du jeu', 'Confronté à l’horaire'],
                           [(nom, '%d m' % round(trajet(q, et)[0]), *temps(trajet(q, et)[0]), note) for nom, et, _, note in q.TRAJETS])
    rows = []
    for k, (nom, p, txt) in enumerate(q.VUES):
        ici = [e for e in elems if dans_cadre(p, e) and (e['v'] or e['f'] or e['i']) and actif(e, 735)]
        vis = [e for e in ici if visible(e)]
        rows.append(('V%d' % (k + 1), nom, '%s; %s' % (nb(p[0]), nb(p[1])), txt,
                     '%d à voir, %d à faire, %d à toucher (%d des %d éléments vus immeubles pleins)' % (
                         sum(e['v'] for e in ici), sum(e['f'] for e in ici), sum(e['i'] for e in ici), len(vis), len(ici)), '%d m' % facade_vue(p, lots)))
    t['vues'] = tableau(['', 'Point', '(x; y)', 'Ce que montre la caméra par défaut', 'Compte à 12 h 15, hors foule', 'Façades de face'], rows)
    t['vides-voulus'] = tableau(['Vide voulu', 'Raison'], [(n, r) for n, _, r in q.VIDES] + [
        ('chaussée du tram', 'le tram passe: rien n’y est posé, rien n’y compte (cahier 4.1), 1,5 m de part et d’autre de l’axe')])
    t['mesure'] = mes['tableau']
    return t


def injecter(nom, t):
    chemin_ = os.path.join(ICI, nom + '.md')
    if not os.path.exists(chemin_):
        return
    with open(chemin_, encoding='utf-8') as f:
        s = f.read()
    for k, v in t.items():
        a, b = '<!-- genere:%s:debut -->' % k, '<!-- genere:%s:fin -->' % k
        if a in s and b in s:
            s = s[:s.index(a) + len(a)] + '\n' + v + '\n' + s[s.index(b):]
        else:
            print('tableau sans place dans %s.md: %s' % (nom, k))
    with open(chemin_, 'w', encoding='utf-8') as f:
        f.write(s)


# ---------------------------------------------------------------------------
# 10. Un quartier de bout en bout
# ---------------------------------------------------------------------------
def traiter(nom, bavard):
    q = charger('q_' + nom, os.path.join(ICI, nom + '.py'))
    q.ERREURS = []
    lots, el = lire_lots(q)
    elems = el + lire_poses(q)
    cs, perdues = cases(q)
    err = controler(q, elems, lots, cs)
    if '--manques' in sys.argv:
        manques(q, elems, cs)
    res, deps = mesurer(q, elems, cs)
    for e in elems:
        e['cachants'] = cachants((e['x'], e['y']), hauteur_point(e))
        e['vu'] = visible(e)
    vus = [e for e in elems if e['vu']]
    CACHES.clear()
    lignes, js = [], {'cases_marchables': len(cs), 'heures': {}}
    for lib, minute in m.HEURES_DENSITE:
        tot, vides, bruit, anim = cadres_vides(cs, elems, minute)
        vides_v, mediane = cadres_en_jeu(cs, elems, minute)
        h = js['heures'][lib] = {'cadres': tot, 'cadres_vides': len(vides), 'cadres_vides_en_jeu': len(vides_v), 'elements_vus_mediane': mediane,
                                 'ou_vides': [list(c) for c in vides[:12]], 'ou_vides_en_jeu': [list(c) for c in vides_v[:60]],
                                 'cadres_plus_de_12_voir': bruit, 'cadres_plus_de_3_animes': anim, 'types': {}}
        for typ, d in sorted(res['heures'][lib][2].items()):
            sv = m.SEUILS_DENSITE[typ]
            h['types'][typ] = {
                'seuils': {'voir': sv[0], 'faire': sv[1], 'interagir': sv[2], 'trajet_m': sv[3], 'vide_m': sv[4]},
                'plus_grand_vide_m': round(d['vide'][0], 1), 'ou': d['vide'][1], 'surface_creuse_m2': len(d['creux_max']),
                'trajet_sans_rencontre_m': d.get('trajet', (0,))[0], 'centres': d['centres'], 'centres_qui_tiennent': d['ok'],
                'manque': {k: len(x) for k, x in d['manque'].items()}}
            if lib in ('8 h 15', '12 h 15', '22 h'):
                lignes.append((lib, m.NOM_ENDROIT[typ], '%s m (%s); %d m' % (nb(d['vide'][0], 1), '; '.join(nb(c) for c in d['vide'][1]), sv[4]),
                               '%d m²' % len(d['creux_max']), '%d m; %d m' % (d.get('trajet', (0,))[0], sv[3]),
                               '%d %%' % (100 * d['ok'] // max(1, d['centres']))))
    pd = poids(q, elems)
    js['poids'] = {k: (v if not isinstance(v, tuple) else [str(v[0]), v[1]]) for k, v in pd.items()}
    js['depassements'] = [list(d) for d in deps]
    entete = tableau(['Heure', 'Cadres (centres tous les 2 m)', 'Cadres sans rien', 'Sans rien de vu en jeu (l’immeuble devant le joueur s’estompe)', 'Éléments vus par cadre (médiane)'],
                     [(lib, h['cadres'], h['cadres_vides'], h['cadres_vides_en_jeu'], h['elements_vus_mediane']) for lib, h in js['heures'].items()])
    mes = {'tableau': entete + '\n\n' + tableau(['Heure', 'Type d’endroit', 'Plus grand vide (où); seuil', 'Surface creuse', 'Trajet sans rencontre; seuil',
                                                'Centres qui tiennent les trois minimums'], lignes)}
    svg, etiq = dessiner(q, elems, lots, res)
    if bavard:
        for e in err:
            print('ERREUR', nom, e)
        for c in etiq.conflits:
            print('CHEVAUCHEMENT', nom, c)
        for lib in [h[0] for h in m.HEURES_DENSITE if h[0] in ('12 h 15', '22 h')]:
            h = js['heures'][lib]
            print(nom, lib, 'cadres', h['cadres'], 'vides', h['cadres_vides'], 'vides en jeu', h['cadres_vides_en_jeu'], 'médiane vue', h['elements_vus_mediane'], 'bruit', h['cadres_plus_de_12_voir'], 'anim', h['cadres_plus_de_3_animes'])
            for typ, d in h['types'].items():
                print('   %-16s vide %s en %s, creux %d, trajet %s, tient %d/%d, manque %s' % (typ, d['plus_grand_vide_m'], d['ou'], d['surface_creuse_m2'],
                      d['trajet_sans_rencontre_m'], d['centres_qui_tiennent'], d['centres'], d['manque']))
        print(nom, 'poids', pd, 'cases hors d’atteinte', perdues)
        print(nom, 'éléments', len(elems), 'vus', len(vus), 'lots', len(lots), 'erreurs', len(err), 'chevauchements', len(etiq.conflits))
    return q, elems, lots, js, mes, svg, err, etiq, res


def travail(nom):
    """Un quartier de bout en bout, dans son processus: contrôles, mesures, fichiers."""
    ecrire = '--essai' not in sys.argv
    q, elems, lots, js, mes, svg, err, etiq, res = traiter(nom, True)
    with open(os.path.join(ICI, nom + '.svg'), 'w', encoding='utf-8') as f:
        f.write(svg)
    if ecrire:
        with open(os.path.join(ICI, nom + '-vides.json'), 'w', encoding='utf-8') as f:
            json.dump(js, f, ensure_ascii=False, indent=1)
            f.write('\n')
        cles = ('id', 'type', 'x', 'y', 'rot', 'h', 'vu', 'pourquoi')
        with open(os.path.join(ICI, nom + '-elements.json'), 'w', encoding='utf-8') as f:
            f.write('{"repere": "plan d’ensemble, 1 unité = 1 m, x est, y sud", "lots": [\n')
            f.write(',\n'.join(json.dumps(l, ensure_ascii=False) for l in lots) + '\n], "elements": [\n')
            f.write(',\n'.join(json.dumps({k: e[k] for k in cles}, ensure_ascii=False) for e in elems if not e['id'].startswith('lot-')) + '\n]}\n')
        injecter(nom, tableaux(q, elems, lots, mes))
    sys.stdout.flush()
    return nom, len(err) + len(etiq.conflits), [(e['x'], e['y'], coul_e(e)) for e in elems if not e['id'].startswith('lot-')], js


def main():
    noms = [a for a in sys.argv[1:] if not a.startswith('-')] or QUARTIERS
    if '--essai' in sys.argv:
        m.HEURES_DENSITE = [h for h in m.HEURES_DENSITE if h[0] in (('12 h 15',) if '--dessin' in sys.argv else ('12 h 15', '22 h'))]
    if '--ensemble' in sys.argv:         # la planche d'ensemble seule, sans refaire les mesures
        faits = []
        for nom in QUARTIERS:
            q = charger('q_' + nom, os.path.join(ICI, nom + '.py'))
            q.ERREURS = []
            with open(os.path.join(ICI, nom + '-vides.json'), encoding='utf-8') as f:
                faits.append((nom, 0, [(e['x'], e['y'], coul_e(e)) for e in lire_poses(q)], json.load(f)))
    elif len(noms) > 1:
        with multiprocessing.get_context('fork').Pool(len(noms)) as pool:
            faits = pool.map(travail, noms, chunksize=1)
    else:
        faits = [travail(noms[0])]
    total = sum(f[1] for f in faits)
    if len(faits) == 3:
        ens = charger('ensemble', os.path.join(ICI, 'ensemble.py'))
        svg, conflits = ens.dessiner(sys.modules[__name__], faits)
        total += len(conflits)
        for c in conflits:
            print('CHEVAUCHEMENT ensemble', c)
        with open(os.path.join(ICI, 'ensemble.svg'), 'w', encoding='utf-8') as f:
            f.write(svg)
        injecter('README', ens.tableaux(sys.modules[__name__], faits))
    print('%d erreur(s) ou chevauchement(s)' % total)
    return 1 if total else 0


if __name__ == '__main__':
    sys.exit(main())
