"""Les Arcades, lot A1 en gros œuvre: du plan détaillé (`arcades.py`) à la source du lieu.

`../dessiner_plan.py --prototype` appelle `quartier(m)` et ajoute ce qu'il rend à la Gare: une seule fabrication écrit
`donnees-src/lieux/hautefonte/plan/dehors/`. Repère: le plan de la ville. Tout vient du plan (îlots, corps, styles, pose du
plan détaillé avec son pourquoi); ce fichier ne dit que ce qui change entre un plan et un lieu qui se marche:
le genre de vitrine existant qui tient lieu d'un métier, le meuble existant qui tient lieu d'un modèle à venir, les nœuds.

Éteint pour l'instant (`QUARTIERS` de `../dessiner_plan.py`): le poids du lieu dépasse son budget. À reprendre en l'allumant: un passage
piéton peint tout le long de la Ceinture (l'arête `voie-a-m` à `voie-a-s`), deux tuiles de voies juste au-dessus de 50 000 triangles
(retirer la voie 3), les sols de terre du passage, de la venelle et du Rempart (classes `sentier` et `chemin`), la foule.

Ce qui attend n'est pas écrit dans le lieu: `python3 -I arcades_lieu.py` en donne la liste (modèle neuf, brique, figure).
"""
import importlib.util
import json
import math
import os
import sys
from collections import Counter

ICI = os.path.dirname(os.path.abspath(__file__))
CADRE = (290, 140, 94, 116)              # le lot A1: x 290 à 384, y 140 à 256
FIN_VILLE = 448                          # la ville à venir des Arcades va jusqu'au bord de tuile suivant
# Un meuble à brique (s'asseoir, lire, attendre...) doit s'atteindre depuis l'arrivée du lieu (tests/aides-acces.ts). Les
# Arcades ne s'atteignent que par le tram, que cette règle ne suit pas encore: ces meubles attendent, pose et pourquoi prêts.
MEUBLES_A_BRIQUE = False

# --- Zones ------------------------------------------------------------------
ZONES = {
    'A': {'nom': 'Les Arcades: la place, les Halles, le Rempart', 'acte': 1, 'couleur': '#E6D2B5',
          'poly': [[290, 140], [384, 140], [384, 256], [290, 256]]},
    'VA': {'nom': 'Les Arcades à venir (lot A2, hors jeu)', 'acte': 9, 'couleur': '#D9D3C5',
           'poly': [[384, 140], [448, 140], [448, 256], [384, 256]]},
    'F': {'nom': 'La falaise de pierre blonde (décor)', 'acte': 9, 'couleur': '#C2AD86',
          'poly': [[256, 96], [448, 96], [448, 140], [256, 140]]},
    'T': {'nom': 'Le talus boisé de la seconde galerie (décor)', 'acte': 9, 'couleur': '#7F9367',
          'poly': [[256, 140], [290, 140], [290, 256], [256, 256]]},
}
SOLS_ZONES = {'A': 'place', 'VA': 'place', 'F': 'friche-rocheuse', 'T': 'sous-bois'}
REGLE = {'A|VA': 'cloture', 'VA|A': 'cloture', 'A|F': 'mur', 'F|A': 'mur', 'A|T': 'mur', 'T|A': 'mur', 'A|E': 'grille', 'E|A': 'grille',
         'VA|F': 'mur', 'F|VA': 'mur', 'VA|E': 'grille', 'E|VA': 'grille', 'T|E': 'grille', 'E|T': 'grille', 'T|F': 'mur', 'F|T': 'mur',
         'VA|hors': 'cloture', 'F|hors': 'mur', 'T|hors': 'mur'}
HABILLAGES = {'mur': "mur de pierre: le pied de la falaise et le mur du talus, la vieille ville est bâtie contre la colline"}
EXCEPTIONS = [
    (('A', 'F'), {'x_min': 325, 'x_max': 332}, 'grille', "la grille du tunnel de la Colline: la Ceinture y passe, les piétons non (avis 14 bis)"),
    (('A', 'F'), {'x_min': 365, 'x_max': 379}, 'cloture', "le pied des Escaliers: fermés tant que le relief des Hauteurs n'est pas bâti"),
    (('A', 'T'), {'y_min': 243, 'y_max': 256}, 'grille', "la grille du viaduc de la Mirande: la Rapide y passe, les piétons non (avis 14 bis)"),
]

# --- Rues: (id des nœuds, x, y), au plan ---------------------------------------
NOEUDS = {
    'arret-arcades': (325, 200), 'tramways-n': (325, 190), 'tramways-s': (325, 209.5), 'terre-plein-tram': (325, 217.5),
    'halles': (319.5, 194), 'place-arcades-o': (333, 197), 'place-arc': (351, 196.6), 'place-arc-n': (341, 177), 'bazar': (341, 173),
    'galtier': (357, 210), 'place-arc-e': (378.5, 192), 'montee-s': (372, 174), 'montee-n': (372, 146.5), 'merciers-s': (322, 172),
    'merciers': (322, 160), 'merciers-n': (322, 148), 'lampions': (309, 160), 'cabaret': (307, 160), 'basse-merciers': (322, 143),
    'basse-montee': (372, 143), 'basse-o': (291, 143), 'venelle-cave': (291, 158), 'venelle-s': (291, 241),
    'neuve-venelle': (291, 243.5), 'neuve-tramways': (325, 243.5), 'neuve-galtier': (357, 243.5), 'neuve-pont': (374, 243.5),
    'rempart-o': (296, 252.5), 'rempart-tramways': (330, 252.5), 'rempart-galtier': (357, 252.5), 'rempart-e': (376, 252.5),
    'voie-neuve': (345, 248), 'voie-b-n': (321.5, 200), 'voie-b-s': (321.5, 243.5), 'voie-a-n': (328.5, 143), 'voie-a-m': (328.5, 197), 'voie-a-s': (328.5, 243.5),
}
SEUILS = {   # au bord du lot: le nœud appartient à la zone d'en face, la limite coupe la rue d'équerre
    'basse-e': ((383, 143), 'VA', "la rue Basse continue vers la rue des Abattoirs (lot A2): palissade"),
    'fontaine-e': ((383, 192), 'VA', "la rue de la Fontaine continue vers la rue des Abattoirs (lot A2): palissade"),
    'neuve-e': ((383, 248), 'VA', "la rue Neuve continue vers la rue des Abattoirs (lot A2): palissade"),
    'neuve-o': ((291, 248), 'T', "le viaduc de la Mirande: grille du tram, avis 14 bis"),
    'tunnel': ((328.5, 141), 'F', "la bouche du tunnel de la Colline: grille du tram, avis 14 bis"),
    'pont-du-port': ((368, 254), 'E', "le pont du Port: grille du tram, avis 14 bis"),
}
IMPASSES = {'cabaret': "la porte du Moineau Gris, au fond du passage des Lampions", 'halles': 'la porte des Halles, sous le pignon vitré',
            'bazar': 'la porte du Bazar Pivoine', 'terre-plein-tram': 'le bout sud du terre-plein, au kiosque des tramways',
            'rempart-o': 'le bout ouest de la promenade, contre la grille du viaduc'}
ARETES = [   # (a, b, classe, nom, largeur, trottoir)
    # Rue des Tramways: une chaussée de 3 m sous chaque voie, un terre-plein entre elles, deux trottoirs.
    ('voie-b-n', 'voie-b-s', 'route', 'voie de la Rapide, rue des Tramways', 3, 2),
    ('voie-a-n', 'voie-a-m', 'route', 'voie de la Ceinture, rue des Merciers', 3, 2),
    ('voie-a-m', 'voie-a-s', 'route', 'voie de la Ceinture, rue des Tramways', 3, 2), ('tunnel', 'voie-a-n', 'route', 'bouche du tunnel', 3, None),
    ('arret-arcades', 'tramways-n', 'sentier', 'quai central de l’arrêt « Arcades »', None, None),
    ('arret-arcades', 'tramways-s', 'sentier', 'quai central de l’arrêt « Arcades »', None, None),
    ('tramways-s', 'terre-plein-tram', 'sentier', 'terre-plein de la rue des Tramways', None, None),
    ('tramways-n', 'halles', 'rue', 'devant les Halles', 2, None), ('tramways-n', 'merciers-s', 'rue', 'rue des Merciers', 3, None),
    ('tramways-n', 'place-arcades-o', 'rue', 'de l’arrêt à la place, au passage de la Ceinture', 4, None),
    ('place-arcades-o', 'place-arc', 'rue', 'place des Arcades', 3, None), ('place-arcades-o', 'place-arc-n', 'rue', 'place des Arcades', 3, None),
    ('place-arc-n', 'bazar', 'rue', 'devant le Bazar Pivoine', 3, None), ('place-arc', 'galtier', 'rue', 'devant Galtier', 3, None),
    ('place-arc', 'place-arc-e', 'rue', 'place des Arcades', 3, None), ('place-arc-n', 'montee-s', 'rue', 'place des Arcades', 3, None),
    ('place-arc-e', 'montee-s', 'rue', 'place des Arcades', 3, None),
    ('place-arc-e', 'fontaine-e', 'route', 'rue de la Fontaine', 6, None),
    ('montee-s', 'montee-n', 'route', 'montée des Escaliers', 6, 3), ('montee-n', 'basse-montee', 'rue', 'rue Basse', 4, None),
    ('merciers-s', 'merciers', 'rue', 'rue des Merciers', 4, None), ('merciers', 'merciers-n', 'rue', 'rue des Merciers', 4, None),
    ('merciers', 'lampions', 'sentier', 'passage des Lampions', 4, None), ('lampions', 'cabaret', 'sentier', 'passage des Lampions', 2, None),
    ('merciers-n', 'basse-merciers', 'rue', 'rue Basse', 4, None), ('basse-o', 'basse-merciers', 'rue', 'rue Basse', 4, None),
    ('basse-merciers', 'basse-montee', 'rue', 'rue Basse', 4, None), ('basse-montee', 'basse-e', 'rue', 'rue Basse', 4, None),
    ('basse-o', 'venelle-cave', 'sentier', 'venelle des Cageots', 2, None), ('venelle-cave', 'venelle-s', 'sentier', 'venelle des Cageots', 2, None),
    ('venelle-s', 'neuve-venelle', 'sentier', 'venelle des Cageots', 2, None),
    ('neuve-o', 'voie-neuve', 'route', 'rue Neuve', 6, 3), ('voie-neuve', 'neuve-e', 'route', 'rue Neuve', 6, 3), ('pont-du-port', 'neuve-pont', 'route', 'voie de la Ceinture vers le pont du Port', 4, None),
    ('neuve-venelle', 'neuve-tramways', 'rue', 'rue Neuve, trottoir nord', 2, None), ('neuve-tramways', 'neuve-galtier', 'rue', 'rue Neuve, trottoir nord', 2, None),
    ('neuve-galtier', 'neuve-pont', 'rue', 'rue Neuve, trottoir nord', 2, None),
    ('rempart-o', 'rempart-tramways', 'chemin', 'promenade du Rempart', 2, None), ('rempart-tramways', 'rempart-galtier', 'chemin', 'promenade du Rempart', 2, None),
    ('rempart-galtier', 'rempart-e', 'chemin', 'promenade du Rempart', 2, None),
    ('neuve-venelle', 'rempart-o', 'rue', 'traversée de la rue Neuve', 3, None), ('neuve-tramways', 'rempart-tramways', 'rue', 'traversée de la rue Neuve', 3, None),
    ('neuve-pont', 'rempart-e', 'rue', 'traversée de la rue Neuve', 3, None),
]
LIAISONS = [{'id': 'rapide-gare-arcades', 'a': 'arret-gare', 'b': 'arret-arcades', 'ligne': 'la Rapide (B)', 'verrou': None,
             'pourquoi': "les voies et la Mirande séparent la Gare des Arcades, 6 m plus haut: aucun chemin à pied, la Rapide passe le viaduc"}]


def coin(p, q, r, ray):
    """Un angle de voie arrondi: 11 points sur l'arc tangent aux deux segments."""
    def unite(a, b):
        n = math.dist(a, b)
        return (b[0] - a[0]) / n, (b[1] - a[1]) / n
    u, v = unite(q, p), unite(q, r)
    c = (q[0] + (u[0] + v[0]) * ray, q[1] + (u[1] + v[1]) * ray)
    return [(round(c[0] - v[0] * ray * math.cos(t) - u[0] * ray * math.sin(t), 2), round(c[1] - v[1] * ray * math.cos(t) - u[1] * ray * math.sin(t), 2))
            for t in (math.radians(9 * k) for k in range(11))]


RAILS = [
    ('tram-ceinture-arcades', 'voie du tram, Ceinture (A), aux Arcades',
     [(328.5, 140.5)] + coin((328.5, 141), (328.5, 249), (368, 249), 3) + coin((328.5, 249), (368, 249), (368, 256), 3) + [(368, 255.5)],
     "la Ceinture sort du tunnel de la Colline, longe la place, prend la rue Neuve et file vers le pont du Port; rails noyés dans le pavé"),
    ('tram-rapide-arcades', 'voie du tram, Rapide (B), aux Arcades',
     [(321.5, 192)] + coin((321.5, 200), (321.5, 247), (290, 247), 3) + [(290.5, 247)],
     "la Rapide arrive du viaduc par la rue Neuve et rebrousse contre le quai central: correspondance d'un quai à l'autre"),
]

# --- Bâtiments ----------------------------------------------------------------
# Le métier du plan vers le genre de vitrine livré (src/rendu/lieu/devantures/). Un métier sans genre proche attend sa vitrine.
GENRES = {'boulangerie': 'boulangerie', 'cafe': 'cafe', 'bouillon': 'cafe', 'vins': 'cafe', 'caviste': 'cafe', 'chapelier': 'chapelier', 'modiste': 'chapelier',
          'mercerie': 'mercerie', 'fripier': 'mercerie', 'tailleur': 'mercerie', 'lingerie': 'mercerie', 'bazar': 'bazar', 'jouets': 'bazar', 'parapluies': 'chapelier',
          'lampisterie': 'lampisterie', 'horlogerie': 'horlogerie', 'tabac': 'tabac', 'journaux': 'journaux', 'papetier': 'librairie',
          'librairie': 'librairie', 'estampes': 'librairie', 'imagier': 'librairie', 'cartes': 'librairie', 'pharmacie': 'pharmacie',
          'herboriste': 'pharmacie', 'fleuriste': 'fleuriste', 'graineterie': 'primeurs', 'volailler': 'primeurs', 'champignons': 'primeurs',
          'affineur': 'cremerie', 'cremerie': 'cremerie', 'glacier': 'cremerie', 'confiserie': 'boulangerie', 'patisserie': 'boulangerie'}
GALTIER = ['chapelier', 'mercerie', 'bazar', 'horlogerie', 'lampisterie', 'fleuriste', 'librairie']
# Le corps est du cabaret s'ouvre sur 4 m: le passage des Lampions, à ciel ouvert (le moteur ne sait pas la voûte sous un immeuble).
CORPS_LIEU = {
    'a-cabaret': [((292, 146, 27, 7), 3, 'n', 0), ((312, 153, 7, 5), 4, 'e', 1), ((312, 162, 7, 3), 4, 'e', 1, '2'), ((292, 165, 27, 7), 5, 's', 2)],
}
PORTES = {   # les portes que l'histoire nomme (plan d'ensemble); ailleurs, le milieu de la face sur rue
    ('a-bazar', 's'): ((341, 172), 'bazar'), ('halles', 'pignon'): ((318, 194), 'halles'), ('galtier', 'n'): ((357, 212), 'galtier'),
}
NOMS = {('a-bazar', 's'): 'le Bazar Pivoine', ('halles', 'pignon'): 'les Halles, pignon vitré', ('galtier', 'n'): 'les Grands Magasins Galtier'}
ILOTS_LOT = ('a-cabaret', 'a-bazar', 'halles', 'a-neuve-o', 'galtier', 'a-escaliers', 'a-belair', 'a-fontaine')
ROCHER = [('rocher-o', (292, 136, 30, 4), ['cafe', 'primeurs', 'cremerie'], (307, 140)), ('rocher-m', (332, 136, 32, 4), ['cremerie', 'librairie', 'mercerie'], (348, 140)),
          ('rocher-e', (379, 136, 40, 4), ['bazar', 'cremerie', 'horlogerie'], (381, 140))]
KIOSQUES = [
    ('kiosque-fleurs', 'le kiosque à fleurs de la place', (351, 202, 3, 3), "entre le bassin et Galtier: on achète un bouquet avant le salon de thé; guichet au sud, vu de face"),
    ('kiosque-tramways', 'le kiosque des tramways', (323.5, 212, 3, 3), "sur le terre-plein, au bout du quai: tickets, plan, Indicateur; guichet au sud, vu de face"),
    ('buvette-rempart', 'la buvette du Rempart', (336, 252, 3, 3), "face à la rue des Tramways, dos à la grille: guichet à l'ouest, du côté où l'on arrive"),
]

# --- Mobilier: le type du plan vers ce que le kit sait montrer --------------------
# type du plan: [(type du jeu, dx, dy)], ou une chaîne: ce qu'il attend. Un type absent d'ici est posé tel quel.
TENANT_LIEU = {
    'etal-de-marche': [('table-a-manger', 0, 0), ('caisse-de-legumes', 0, 1)],
    'cagettes': [('caisse-de-legumes', 0, 0)], 'charrette-a-bras': [('chariot-a-bagages', 0, 0)], 'balance-publique': [('bascule-de-meunier', 0, 0)],
    'caisse-a-chiner': [('caisse', 0, 0)], 'terrasse-de-cafe': [('gueridon-de-marbre', 0, 0), ('chaise-bistrot', 0, 1), ('chaise-bistrot', 0, -1)],
    'table-de-jeu': [('gueridon-de-marbre', 0, 0)], 'fil-de-lampions': [('guirlande-de-lampions', 0, 0)], 'travail-en-cours': [('meuble-en-chantier', 0, 0)],
    'lampadaire-a-globes': [('candelabre', 0, 0)], 'fontaine-des-arcades': [('fontaine-de-ville', 0, 0)], 'statue-de-pierre': 'modèle: statue de pierre',
    'bloc-de-pierre': [('rocher', 0, 0)], 'reclame-peinte': 'modèle: réclame peinte sur un mur', 'kiosque-de-rue': None, 'grille-du-tram': None,
    'mannequin': 'modèle: mannequin', 'longue-vue': 'modèle: longue-vue', 'marquise': 'modèle: marquise de Galtier',
    'vitrine-a-regarder': 'brique: vitrine que l’on regarde de près (les glaces peintes sont là)', 'figure': 'figure de métier', 'passant-pose': 'figure de métier',
    'figure-vendeur': 'figure de métier', 'musicien': 'figure de métier', 'coin-de-musique': 'brique: jouer avec le musicien', 'enfants-au-jeu': 'figure de métier',
    'file-d-attente': 'figure de métier (la foule attend déjà au bout de ses couloirs)', 'animal': 'modèle: chat et chien de rue',
    'sol-qui-scintille': 'fiche de ressource et liaison', 'histoire': 'étape de quête', 'fenetre-qui-parle': 'brique: fenêtre qui parle',
    'sujet-de-photo': 'fiche: sujet de photo', 'porte-nommee': 'intérieur du cabaret', 'tram-garde': 'sous-session du tramway',
}
SENS = {'s': 0, 'e': 1, 'n': 2, 'o': 3}
# Le kit n'a ni étal ni figure: ce qui occupe la place en attendant, posé ici pour un lieu qui se marche.
POSES_LOT = [
    ('caisse-halles-1', 'sacs-de-farine', 319.5, 189.5, 0, None, "sacs de grain au pied du pignon des Halles: on livre à l'aube, on vend le matin"),
    ('tonneau-halles', 'tonneau', 319.5, 187.5, 0, None, "tonneau de saumure devant les Halles, contre le mur"),
    ('butoir-rapide-arcades', 'butoir-de-voie', 321.5, 191, 0, None, "le butoir de la Rapide: elle rebrousse ici, la voie finit devant les Halles"),
    ('lanterne-tunnel', 'lanterne-de-quai', 325.5, 141.5, 0, None, "lanterne de la bouche du tunnel: on voit la rame avant qu'elle sorte"),
    ('avis-tunnel', 'panneau-d-affichage', 324.5, 141.5, 0, None, "avis 14 bis à côté de la grille du tunnel: interdit aux piétons"),
    ('avis-viaduc', 'panneau-d-affichage', 292.5, 252.5, 1, None, "avis 14 bis devant la grille du viaduc: la Rapide débouche ici"),
    ('avis-escaliers', 'panneau-d-affichage', 368.5, 141.5, 0, None, "« Escaliers fermés pour travaux »: la palissade ferme le pied des 140 marches"),
    ('poteau-lampions-o', 'poteau-de-guirlande', 312.5, 161.5, 0, None, "poteau de la guirlande du passage, contre le mur"),
    ('lampions-passage', 'guirlande-de-lampions', 315.5, 158.5, 0, None, "la guirlande court le long du passage: le chemin du cabaret la nuit"),
]

# --- Foule (ajoutée à foule.json) ------------------------------------------------


def _module_plan():
    chemin = os.path.join(ICI, '..', 'dessiner_plan.py')
    spec = importlib.util.spec_from_file_location('dessiner_plan', chemin)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _dans(p, r, marge=0.0):
    return r[0] - marge < p[0] < r[0] + r[2] + marge and r[1] - marge < p[1] < r[1] + r[3] + marge


def _emprise(fiche, x, y, rot):
    w, h = fiche['size']['w'], fiche['size']['h']
    if rot in (1, 3):
        w, h = h, w
    return (x - w / 2, y - h / 2, w, h)


def _caler(v, taille):
    """Le centre au milieu d'une case (taille impaire) ou sur un joint (taille paire): la grille du jeu."""
    return math.floor(v) + 0.5 if taille % 2 else float(round(v))


def _chevauche(a, b):
    return a[0] < b[0] + b[2] - 1e-6 and b[0] < a[0] + a[2] - 1e-6 and a[1] < b[1] + b[3] - 1e-6 and b[1] < a[1] + a[3] - 1e-6


def batiments(m):
    import arcades as q
    metiers = {}
    for ligne in q.LOTS.strip().split('\n'):
        tete, _, corps = ligne.partition(':')
        il, _, reste = tete.partition('.')
        face = reste.split()[0]
        mots = [w.strip().split('=')[0].split('@')[0].rstrip('*!') for w in corps.split(',')]
        metiers.setdefault((il, face), []).extend(mots)
    out, noeuds, aretes = [], {}, []
    pieton = {k: p for k, p in NOEUDS.items() if not k.startswith('voie-')}
    par_id = {il['id']: il for il in m.ILOTS}

    def ajouter(bid, nom, rect, porte, noeud, qui, raison, gab):
        out.append({'id': bid, 'nom': nom, 'rect': list(rect), 'porte': list(porte) if porte else None, 'noeud': noeud, 'qui': qui, 'raison': raison,
                    'acte': 1, 'ancien': None, 'interieur': None, 'sur_rail': None, 'gabarit': gab})

    for iid in ILOTS_LOT:
        styles = m.STYLES
        corps = CORPS_LIEU.get(iid) or [(r, nv, f, k) for k, (r, nv, f) in enumerate(m.CORPS[iid])]
        for r, nv, f, k, *suite in corps:
            suffixe = suite[0] if suite else ''
            style = styles[(iid, tuple(m.CORPS[iid][k][0]))]
            gab = m._gabarit_txt(nv, 'rez-de-chaussée de 4,2 m, étages de 3,2 m; corps du plan, face %s' % m.NOM_FACE.get(f, f), style)
            face = {'pignon': 'e'}.get(f, f)
            genres = list(dict.fromkeys(GENRES[x] for x in metiers.get((iid, face), []) if x in GENRES))
            if iid == 'galtier':
                genres = GALTIER
            if f == 'pignon':
                gab['rdc'] = 'gare'
                gab['note'] = "le pignon vitré des Halles: grandes arcades vitrées en plein cintre, l'arrêt voit les étals"
            elif iid == 'halles' and f == 'o':
                gab['rdc'] = 'edifice'
            elif genres:
                gab['commerces'] = genres[:8]
            x, y, w, h = r
            if (iid, f) in PORTES:
                porte, noeud = PORTES[(iid, f)]
            else:
                milieux = {'s': (x + w / 2, y + h), 'o': (x, y + h / 2), 'e': (x + w, y + h / 2), 'n': (x + w / 2, y)}
                pas = {'n': (0, -1), 's': (0, 1), 'o': (-1, 0), 'e': (1, 0)}
                ordre = [face] + [c for c in 'soen' if c != face]
                fc = next(c for c in ordre if not any(_dans((milieux[c][0] + pas[c][0], milieux[c][1] + pas[c][1]), autre[0]) for i2 in ILOTS_LOT
                                                      for autre in (CORPS_LIEU.get(i2) or m.CORPS[i2])))
                porte = milieux[fc]
                noeud = min(pieton, key=lambda n: math.dist(pieton[n], porte))
            nom = NOMS.get((iid, f), '%s, corps %s' % (par_id[iid].get('nom', 'îlot ' + iid.split('-', 1)[-1]), m.NOM_FACE.get(f, f)))
            ajouter('%s-%s%s' % (iid, f, suffixe), nom, r, porte, noeud, 'commerces au rez-de-chaussée, logements au-dessus',
                    "corps %s de l'îlot, %d niveaux: les faces nord et est restent basses parce qu'elles cachent la rue à la caméra, les faces "
                    "sud et ouest, vues de face, portent la hauteur de la ville" % (m.NOM_FACE.get(f, f), nv), gab)
    ajouter('cabaret', 'le Moineau Gris', (292, 153, 14, 12), (306, 160), 'cabaret', 'Zita (cabaret)',
            "au cœur de l'îlot, sans façade sur rue: on y entre par le passage des Lampions, sans être vu, et la cave donne sur la venelle",
            dict(m._gabarit_txt(4, 'la salle et la scène; porte au fond du passage', ('terrasse', ['brique'])), rdc='edifice'))
    for bid, r, genres, porte in ROCHER:
        ajouter(bid, 'les boutiques du rocher', r, porte, min(('basse-o', 'basse-merciers', 'basse-montee'), key=lambda n: math.dist(NOEUDS[n], porte)),
                'boutiques taillées dans la falaise', "boutiques creusées au pied de la falaise: un niveau, faces au sud sur la rue Basse, vues de face; "
                "la falaise de 24 m au-dessus attend son modèle", dict(m._gabarit_txt(1, 'façade de pierre blonde, un niveau', ('terrasse', ['pierre-blonde'])), commerces=genres))
    for bid, nom, r, raison in KIOSQUES:
        ouest = bid == 'buvette-rempart'
        porte = (r[0], r[1] + 1.5) if ouest else (r[0] + 1.5, r[1] + 3)
        ajouter(bid, nom, r, porte, min(pieton, key=lambda n: math.dist(pieton[n], porte)), 'marchand', raison, {'base': 'kiosque', 'note': 'kiosque de 3 x 3 m, toit en pavillon'})
    ajouter('arret-arcades', "l'arrêt « Arcades » (lignes A et B)", m.QUAIS_TRAM['Arcades'], None, 'arret-arcades', 'tram',
            "au milieu de la rue des Tramways, entre les deux voies: on change de ligne en traversant le quai (4 x 16 m), face au pignon des Halles",
            {'base': 'quai', 'note': 'quai central de 16 m, desservi des deux côtés'})
    return out, noeuds, aretes


def meubles(m, bats):
    """Les poses du plan détaillé, calées sur la grille du jeu, sans chevauchement, hors des voies, des portes et des nœuds."""
    j = os.path.join(m.JEU, 'donnees', 'commun', 'meubles')
    fiches = {f[:-5]: json.load(open(os.path.join(j, f), encoding='utf-8')) for f in os.listdir(j) if f.endswith('.json')}
    with open(os.path.join(ICI, 'arcades-elements.json'), encoding='utf-8') as f:
        plan = json.load(f)['elements']
    pleins = [b['rect'] for b in bats if b['porte'] is not None]
    portes = [b['porte'] for b in bats if b['porte']]
    noeuds = [p for k, p in NOEUDS.items() if not k.startswith('voie-')]
    poses, attente, conditions, pris = [], [], {}, []

    def libre(fiche, typ, x, y, rot, pres):
        r = _emprise(fiche, x, y, rot)
        c = (r[0] + r[2] / 2, r[1] + r[3] / 2)
        if r[0] < CADRE[0] or r[1] < CADRE[1] or r[0] + r[2] > CADRE[0] + CADRE[2] or r[1] + r[3] > CADRE[1] + CADRE[3]:
            return False
        if any(_chevauche(r, q) for q in pleins) or any(_chevauche(r, q) for q, dur in pris if dur or fiche['solid']):
            return False
        if typ != 'butoir-de-voie' and any(m.d_poly(p, rl[2]) < 1.5 for rl in RAILS for p in ((r[0], r[1]), (r[0] + r[2], r[1]), (r[0], r[1] + r[3]), (r[0] + r[2], r[1] + r[3]), c)):
            return False
        if fiche['solid']:
            if any(_dans(p, r, 1.2) for p in portes) or any(_dans(p, r, 0.3) for p in noeuds):
                return False
        return True

    def poser(ident, typ, x, y, rot, h, pourquoi):
        fiche = fiches[typ]
        if fiche['bricks'] and not MEUBLES_A_BRIQUE:
            attente.append((ident, typ, 'brique %s: attend que la règle d’accès suive la liaison du tram' % '/'.join(b['brick'] for b in fiche['bricks'])))
            return
        if fiche['model'] not in m.MODELES_LIVRES and typ not in ('tilleul',):
            attente.append((ident, typ, 'modèle %s' % fiche['model']))
            return
        w, prof = fiche['size']['w'], fiche['size']['h']
        if rot in (1, 3):
            w, prof = prof, w
        x0, y0 = _caler(x, w), _caler(y, prof)
        for d in sorted(((i, k) for i in range(-3, 4) for k in range(-3, 4)), key=lambda d: (d[0] ** 2 + d[1] ** 2, d)):
            if libre(fiche, typ, x0 + d[0], y0 + d[1], rot, None):
                x1, y1 = x0 + d[0], y0 + d[1]
                break
        else:
            attente.append((ident, typ, 'aucune place libre à moins de 3 m'))
            return
        pris.append((_emprise(fiche, x1, y1, rot), fiche['solid']))
        e = {'id': 'arc-' + ident, 'type': typ, 'x': x1, 'y': y1, 'rotation': rot, 'pourquoi': pourquoi, 'acte': 1}
        if h:
            de, a = h[0] % 1440, h[1] % 1440
            nom = 'heures-%d-%d' % (de, a)
            conditions[nom] = {'pourquoi': "ce qui ne sort que de %s à %s" % (m.heure(de), m.heure(a)) if hasattr(m, 'heure') else
                               'ce qui ne sort que de %d h %02d à %d h %02d' % (de // 60, de % 60, a // 60, a % 60),
                               'when': [{'type': 'time_is', 'from': de, 'to': a}]}
            e['quand'] = nom
        poses.append(e)

    for ident, typ, x, y, rot, h, pourquoi in POSES_LOT:
        poser(ident, typ, x, y, rot, h, pourquoi)
    for e in plan:
        if not _dans((e['x'], e['y']), CADRE):
            continue
        ident, typ = e['id'][2:], e['type']
        tl = TENANT_LIEU.get(typ, [(typ, 0, 0)])
        if tl is None:
            continue
        if isinstance(tl, str):
            attente.append((ident, typ, tl))
            continue
        for k, (t, dx, dy) in enumerate(tl):
            rot = SENS[e['rot']] if t != 'fiacre' or e['rot'] != 's' else 0
            if t == 'chaise-bistrot':
                rot = 0 if dy < 0 else 2
            poser(ident + ('' if k == 0 else '-%d' % (k + 1)), t, e['x'] + dx, e['y'] + dy, rot, e['h'], e['pourquoi'])
    return poses, attente, conditions


def quartier(m):
    """Tout ce que le lot A1 ajoute au dehors, prêt pour `exporter_prototype`."""
    sys.path.insert(0, ICI)
    try:
        bats, _, _ = batiments(m)
    finally:
        sys.path.remove(ICI)
    noeuds = {}
    for k, p in NOEUDS.items():
        noeuds[k] = {'x': p[0], 'y': p[1], 'zone': 'A'}
        if k in IMPASSES:
            noeuds[k]['impasse'] = IMPASSES[k]
    for k, (p, z, imp) in SEUILS.items():
        noeuds[k] = {'x': p[0], 'y': p[1], 'zone': z, 'impasse': imp}
    aretes = []
    for a, b, c, n, larg, tr in ARETES:
        e = {'a': a, 'b': b, 'classe': c, 'nom': n.replace('’', "'"), 'verrou': None}
        if larg:
            e['largeur'] = larg
        if tr:
            e['trottoir'] = tr
        aretes.append(e)
    rects = []
    for nom, y0, ch, tr in (('rue de la Fontaine', 186, 6, 3), ('rue Neuve', 242, 6, 3)):
        for sol, y, h in (('trottoir', y0, tr), ('route', y0 + tr, ch), ('trottoir', y0 + tr + ch, tr)):
            rects.append({'sol': sol, 'rect': [385, y, 63, h], 'pourquoi': '%s: elle continue après la palissade, à la même largeur' % nom})
    poses, attente, conditions = meubles(m, bats)
    exceptions = [dict({'zone': z_, 'voisin': v_}, **bornes, habillage=hab, pourquoi=pq) for (za, zb), bornes, hab, pq in EXCEPTIONS for z_, v_ in ((za, zb), (zb, za))]
    points = [{'id': 'arret-arcades', 'nom': "l'arrêt « Arcades »", 'type': 'service', 'noeud': 'arret-arcades', 'x': 325, 'y': 200, 'acte': 1},
              {'id': 'porte-bazar', 'nom': 'la porte du Bazar Pivoine', 'type': 'commerce', 'noeud': 'bazar', 'x': 341, 'y': 173, 'acte': 1},
              {'id': 'porte-halles', 'nom': 'la porte des Halles', 'type': 'commerce', 'noeud': 'halles', 'x': 319.5, 'y': 194, 'acte': 1}]
    return {'batiments': bats, 'noeuds': noeuds, 'aretes': aretes, 'liaisons': LIAISONS, 'zones': ZONES, 'sols_zones': SOLS_ZONES, 'regle': REGLE,
            'habillages': HABILLAGES, 'exceptions': exceptions, 'rects': rects, 'points': points, 'meubles': poses, 'conditions': conditions, 'attente': attente,
            'rails': [{'id': i, 'nom': n, 'noyee': True, 'pts': [list(p) for p in pts], 'raison': r} for i, n, pts, r in RAILS]}


def main():
    q = quartier(_module_plan())
    print('%d bâtiments, %d nœuds, %d arêtes, %d meubles posés, %d en attente' % (len(q['batiments']), len(q['noeuds']), len(q['aretes']), len(q['meubles']), len(q['attente'])))
    for (typ, quoi), n in sorted(Counter((t, a) for _, t, a in q['attente']).items(), key=lambda kv: (-kv[1], kv[0])):
        print('%3d  %-24s %s' % (n, typ, quoi))


if __name__ == '__main__':
    main()
