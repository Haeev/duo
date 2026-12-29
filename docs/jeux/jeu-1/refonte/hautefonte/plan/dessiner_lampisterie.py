#!/usr/bin/env python3
"""Plan de la rue de la Lampisterie qui tient ses seuils de jour (proposition, avant toute pose).

Lancer: python3 -I dessiner_lampisterie.py   (écrit rue-de-la-lampisterie.svg et .md; rsvg-convert pour le PNG).
La mesure est celle de dessiner_plan.py, inchangée: ce script lui ajoute seulement les objets proposés ci-dessous.
Il compte à part ce qui répond à la touche. Coordonnées du lieu, en mètres.
"""
import contextlib
import importlib.util
import io
import json
import math
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
PAQUET = os.path.join(ICI, *['..'] * 6, 'games', 'la-petite-ligne-2')
spec = importlib.util.spec_from_file_location('dessiner_plan', os.path.join(ICI, 'dessiner_plan.py'))
m = importlib.util.module_from_spec(spec)
sys.modules['dessiner_plan'] = m
with contextlib.redirect_stdout(io.StringIO()):
    spec.loader.exec_module(m)
    PROTO = m.exporter_prototype(False)

JOUR, BOUTIQUE, CAFE = (0, 1440), (480, 1140), (420, 1380)
HEURES = [('8 h 15', 495), ('12 h 15', 735), ('18 h', 1080)]
# (nom court, type compté par la mesure, x, y, voir, faire, toucher, heures, ce que le joueur a, pourquoi là)
RETOUR = [   # posés aujourd'hui, ils se lisent, mais leur type neuf échappe à la mesure
    ('ardoise du tabac', 'ardoise-de-boutique', 127.5, 407.5, 1, 0, 1, JOUR, 'lire', 'déjà posée'),
    ('présentoir de la librairie', 'ardoise-de-boutique', 114.5, 435.5, 1, 0, 1, JOUR, 'lire', 'déjà posé'),
    ('avis du dortoir', 'panneau-d-affichage', 127.5, 435.5, 1, 0, 1, JOUR, 'lire', 'déjà posé'),
    ('avis de Belair', 'panneau-d-affichage', 121.5, 444.5, 1, 0, 1, JOUR, 'lire', 'déjà posé'),
]
NEUFS = [
    ('fleuriste, seau 1', 'pot-de-fleurs', 114.5, 385.5, 1, 1, 1, BOUTIQUE, 'prendre une fleur du jour', "la boutique du coin de la place est un fleuriste: ses seaux débordent vers la gare, où l'on attend quelqu'un"),
    ('fleuriste, seau 2', 'pot-de-fleurs', 114.5, 387.5, 1, 1, 1, BOUTIQUE, 'prendre une fleur du jour', 'le second seau, une autre fleur: chacun la sienne'),
    ('ardoise de la mercerie', 'ardoise-de-boutique', 114.5, 393, 1, 0, 1, JOUR, 'lire', "entre sa vitrine et la caisse à fouiller, qu'elle annonce"),
    ('affiche du chapelier', 'panneau-d-affichage', 114.5, 394.6, 1, 0, 1, JOUR, 'lire', 'la vitrine est cachée à la caméra: son annonce sort sur le trottoir'),
    ('caisse du chapelier', 'caisse', 114.5, 395.5, 0, 0, 0, BOUTIQUE, '', 'livraison du matin, avant la porte cochère (y 398,5), laissée libre'),
    ('invendus du matin', 'caisse-a-un-euro', 127.5, 383.5, 0, 1, 1, (390, 1140), 'prendre un journal', "à la sortie de la place, au bord de l'allée où passe toute la gare: le crieur y laisse sa pile"),
    ('trains du jour', 'panneau-d-affichage', 115, 382.4, 1, 0, 1, JOUR, 'lire', "à l'angle ouest du débouché, à côté du candélabre: qui remonte vers la gare lit son train avant d'y entrer"),
    ('manchette', 'journal', 128, 385.4, 1, 0, 1, (390, 1140), 'lire', "la une d'hier au-dessus de la pile, à l'angle: « Invendus d'hier, servez-vous »"),
    ("colonne d'affiches", 'colonne-d-affiches', 131.5, 383.3, 1, 0, 1, JOUR, 'lire', "à l'angle de la rue des Voyageurs, tournée vers ceux qui sortent"),
    ('cagettes pour la brasserie', 'caisse-de-legumes', 130, 384.5, 1, 0, 0, (360, 1140), '', 'déposées au coin par les Halles, près de la cuisine'),
    ('voiture à l\'arrêt', 'fiacre', 131.5, 387.4, 1, 0, 1, (360, 1320), 'écouter le cocher', 'au bord de la rue des Voyageurs, elle guette la sortie de la gare'),
    ('guéridon 1', 'gueridon-de-marbre', 127.5, 399.5, 0, 1, 1, CAFE, 'commander à table', "déjà posé, muet: on s'assoit et Suzon sert (comptoir du café, même commerce)"),
    ('guéridon 2', 'gueridon-de-marbre', 127.5, 403.5, 0, 1, 1, CAFE, 'commander à table', 'déjà posé, muet: la même chose, à deux face à face'),
    ('ardoise du café', 'ardoise-de-boutique', 127.5, 405.3, 1, 0, 1, JOUR, 'lire', 'le plat du jour, au bout des tables, avant le réverbère'),
    ('ardoise de la lampisterie', 'ardoise-de-boutique', 114.5, 403.9, 1, 0, 1, JOUR, 'lire', "devant sa vitrine, de l'autre côté du tabouret d'Isidore: il répare aussi"),
    ('caisse du bazar', 'caisse-a-un-euro', 114.5, 407, 0, 1, 1, BOUTIQUE, 'fouiller', "le bazar sort ses fins de série: autre contenu que la mercerie"),
    ('marchandises du bazar', 'seau', 114.5, 408.2, 0, 0, 0, BOUTIQUE, '', 'à côté de la caisse: on voit que la boutique est ouverte'),
    ('dépôt de presse de Nanou', 'depot-de-presse', 114.5, 410.5, 0, 1, 1, (420, 1260), 'acheter le journal', "au coin de la rue du Terminus, dernier pas avant le carrefour: même commerce que le kiosque de la gare, on laisse sa pièce dans le tronc"),
    ('titres du jour', 'panneau-d-affichage', 114.6, 413.8, 1, 0, 1, JOUR, 'lire', "à l'angle, à côté du dépôt: on lit les titres des deux rues, même quand il est fermé"),
    ('fruits tachés', 'caisse-a-un-euro', 127.5, 410.4, 0, 1, 1, BOUTIQUE, 'prendre un fruit', 'ce que le primeur ne vend plus, au bout de ses cagettes'),
    ('poteau du carrefour', 'poteau-indicateur', 121, 418.3, 1, 0, 1, JOUR, 'lire', 'au bord nord du refuge: quatre rues, quatre flèches'),
    ("dernier horaire de l'omnibus", 'panneau-d-affichage', 122.5, 418.7, 1, 0, 1, JOUR, 'lire', "resté sur le refuge où l'omnibus tournait: « Départ toutes les vingt minutes, chevaux permettant »"),
    ("borne-fontaine de l'omnibus", 'pompe', 122.5, 420.5, 0, 1, 1, JOUR, 'se rafraîchir', "les chevaux de l'omnibus y buvaient entre deux tours; les cochers y remplissent encore leur seau"),
    ('colonne du refuge', 'colonne-d-affiches', 119.9, 418.9, 1, 0, 1, JOUR, 'lire', "au coin nord-ouest du refuge; tout le sud reste libre, la foule y passe"),
    ("dépôt de pain d'Eustache", 'depot-de-pain', 114.5, 426.5, 0, 1, 1, (420, 1140), 'acheter du pain', "angle sud-ouest: la boulangerie du Terminus est 44 m plus à l'ouest, elle vend aussi au carrefour"),
    ('plaque de la rue', 'panneau-d-affichage', 112.7, 426.4, 1, 0, 1, JOUR, 'lire', "angle sud-ouest, au mur: pourquoi la rue s'appelle Terminus"),
    ('pièce au caniveau', 'point-de-fouille', 131.5, 415.4, 0, 1, 1, JOUR, 'chercher', "angle nord-est: la rue descend vers le carrefour, l'eau y pousse ce que les passants perdent"),
    ('ardoise du primeur', 'ardoise-de-boutique', 135.5, 413.6, 1, 0, 1, JOUR, 'lire', "devant sa seconde vitrine, rue du Terminus: « Fruits tachés, pour qui veut », et les prix des beaux"),
    ("voiture à l'angle sud-est", 'fiacre', 131, 423, 1, 0, 1, (360, 1320), 'écouter le cocher', "au bord du trottoir sud, à 1,5 m du passage piéton: les cochers ont gardé la place de l'omnibus"),
    ('ardoise du café, côté Voyageurs', 'ardoise-de-boutique', 129.3, 395.3, 1, 0, 1, JOUR, 'lire', "au débouché de la place: le café se voit aussi de la rue des Voyageurs"),
    ('livraison du café', 'caisse', 130.6, 395.3, 0, 0, 0, (420, 1140), '', "les caisses de Suzon, rue des Voyageurs: elle livre par le côté pour ne pas traverser ses tables"),
    ('feu des livreurs', 'brasero', 127.5, 429.2, 1, 1, 1, (420, 1140), 'se réchauffer', "contre la Cité, à côté du banc: on y attend la charrette; la nuit, le feu d'Yvonne prend le relais"),
    ('livres à prendre', 'caisse-a-un-euro', 114.5, 437.5, 0, 1, 1, BOUTIQUE, 'prendre un livre', 'devant la vitrine de la librairie, à côté du présentoir et face au dortoir'),
    ('ardoise de la pharmacie sud', 'ardoise-de-boutique', 114.5, 432.5, 1, 0, 1, JOUR, 'lire', 'entre la librairie et son présentoir'),
    ('cartons de la librairie', 'caisse', 114.5, 436.5, 0, 0, 0, BOUTIQUE, '', "à côté du présentoir: ce que l'on range encore"),
    ('boutons et rubans', 'caisse-a-un-euro', 114.5, 428.5, 0, 1, 1, BOUTIQUE, 'fouiller', 'la mercerie du sud, premier commerce après le carrefour: les cheminots de la Cité y recousent leurs boutons'),
    ('bidons du crémier', 'tonnelet', 114.5, 440.5, 0, 0, 0, BOUTIQUE, '', 'rendus vides, repris le soir'),
    ('ardoise du crémier', 'ardoise-de-boutique', 114.5, 442, 1, 0, 1, BOUTIQUE, 'lire', 'avant la porte de l\'immeuble (y 443,5), laissée libre'),
    ('pompe de la Cité', 'pompe', 127.5, 446.5, 0, 1, 1, JOUR, 'se rafraîchir', "la Cité n'a pas l'eau à l'étage: on la prend au bout de la rue"),
    ('plan de Belair', 'poteau-indicateur', 125, 446.8, 1, 0, 1, JOUR, 'lire', 'contre la palissade: ce que la rue deviendra'),
    ('rue barrée', 'panneau-d-affichage', 114.5, 445.1, 1, 0, 1, JOUR, 'lire', "au bout du trottoir ouest, après la porte: qui descend jusque-là apprend par où tourner"),
    ('gravats du chantier', 'point-de-fouille', 114.5, 446.7, 0, 1, 1, JOUR, 'chercher', "au pied de la palissade: le chantier rejette ce qu'il trouve sous la rue"),
    ('caisse du chantier', 'caisse', 115.6, 446.9, 0, 0, 0, BOUTIQUE, '', "ce que le chantier n'a pas rentré"),
]
# Ce qui est gratuit: (objet, pourquoi, écrit sur place, ce qu'on trouve). Prix de revente relevés dans les commerces.
GRATUIT = [
    ('fleuriste, seau 1', "« Fleurs d'hier, à qui veut »", 'bleuet, parfois une giroflée', 'personne ne les rachète'),
    ('fleuriste, seau 2', "« Fleurs d'hier, à qui veut »", 'violette, parfois une pensée', 'personne ne les rachète'),
    ('invendus du matin', "« Invendus d'hier, servez-vous »", "journal, rarement une vieille pièce", "journal: rien; vieille pièce: 2,00 € à la mercerie d'Aubrune"),
    ('caisse du bazar', "« Fins de série, une par jour »", "ficelle, rarement une bille d'agate", 'personne ne les rachète'),
    ('fruits tachés', "« Fruits tachés, pour qui veut »", 'pomme, parfois une tomate', '0,50 € la pomme à la charrette des quatre-saisons; la tomate 0,60 à 0,80 € à Aubrune'),
    ('livres à prendre', "« Boîte à livres, servez-vous »", 'pile de livres, parfois un journal', 'personne ne les rachète'),
    ('boutons et rubans', "« Bouts de bobine, pour recoudre »", 'bobine de fil, rarement un bouton de livrée', 'personne ne les rachète'),
    ('pièce au caniveau', 'perdu par les passants', 'jeton de cantine, rarement une vieille pièce', 'vieille pièce: 2,00 € à la mercerie d\'Aubrune'),
    ('gravats du chantier', 'jeté par le chantier', 'pierre, tesson de faïence', 'pierre 0,60 €, tesson 1,00 €, à Aubrune seulement'),
]
A_DEPLACER = "le banc de la Cité d'un mètre au sud (y 431) et l'horloge de 0,4 m (y 432,9), pour laisser 1,7 m au feu"
# Déjà posé (2026-12-29): compté par le prototype lui-même, donc plus ajouté ici.
POSES = {'borne-fontaine de l\'omnibus', 'colonne du refuge', 'dépôt de presse de Nanou', "dépôt de pain d'Eustache", 'pièce au caniveau', 'gravats du chantier', "voiture à l'angle sud-est",
         'caisse du chapelier', 'cagettes pour la brasserie', 'livraison du café', 'marchandises du bazar', 'cartons de la librairie', 'bidons du crémier',
         'fleuriste, seau 1', 'fleuriste, seau 2', 'invendus du matin', "colonne d'affiches", "voiture à l'arrêt", 'guéridon 1', 'guéridon 2',
         'caisse du bazar', 'fruits tachés', 'feu des livreurs', 'livres à prendre', 'boutons et rubans', 'pompe de la Cité'}
CENTRES = [(121, y) for y in range(388, 445, 8)]
CARREFOUR = (412, 428)
BASE = m.elements_densite(PROTO)


def element(e):
    return dict(id=e[0], type=e[1], x=e[2], y=e[3], v=e[4], f=e[5], i=e[6], etat='actif', manque=[], heures=e[7])


AJOUTS = [element(e) for e in RETOUR + NEUFS if e[0] not in POSES]


def a_l_heure(minute):
    return [e for e in AJOUTS if e['heures'][0] <= minute < e['heures'][1]]


def dans_cadre(e, p):
    dx, dy = e['x'] - p[0], e['y'] - p[1]
    return abs((dx + dy) * 0.7071) <= m.CADRE_TRAVERS and abs((dx - dy) * 0.7071) <= m.CADRE_PROF


def centres_qui_tiennent(ajouts, lib, minute):
    m.elements_densite = lambda proto: BASE + ajouts
    m.HEURES_DENSITE = [(lib, minute)]
    res = m.mesurer_densite(PROTO)
    t = res['heures'][lib][2]['rue-commercante']
    rates = {p for ps in t['manque'].values() for p in ps}
    tous = [(x + 0.5, y + 0.5) for (x, y), (typ, vv) in res['cases'].items()
            if typ == 'rue-commercante' and not vv and x % 2 == 0 and y % 2 == 0]
    hors = [p for p in tous if not CARREFOUR[0] <= p[1] < CARREFOUR[1]]
    return {'tous': len(tous), 'ok': len(tous) - len(rates), 'hors': len(hors), 'ok_hors': len([p for p in hors if p not in rates]), 'rates': rates, 'centres': tous}


# Ce qui répond aujourd'hui: briques des fiches et heures des commerces, au présent.
FAIRE = {'shop', 'harvest', 'gather', 'perform', 'skittles', 'repair', 'relieve'}
TOUCHER = FAIRE | {'sit', 'open', 'store', 'desk', 'sleep', 'travel', 'read', 'listen', 'feed', 'wait', 'browse'}


def _json(*p):
    with open(os.path.join(PAQUET, *p), encoding='utf-8') as f:
        return json.load(f)


FICHES = {f[:-5]: _json('donnees', 'commun', 'meubles', f)['bricks'] for f in os.listdir(os.path.join(PAQUET, 'donnees', 'commun', 'meubles')) if f.endswith('.json')}
_C = ('donnees-src', 'lieux', 'hautefonte', 'commerces')
OUVERT = {f[:-5]: _json(*_C, f)['hours'] for f in os.listdir(os.path.join(PAQUET, *_C))}


def dans_heures(a, b, minute):
    return a <= minute < b if a < b else (minute >= a or minute < b)


def vrai(c, minute):
    k = c['type']
    if k == 'time_is':
        return dans_heures(c['from'], c['to'], minute)
    if k == 'weekday_is':
        return 'tuesday' in c['weekdays']
    if k in ('any', 'all'):
        return (any if k == 'any' else all)(vrai(x, minute) for x in c['conditions'])
    return not vrai(c['condition'], minute)


def repond(minute):
    out = []
    for o in PROTO['poses'] + PROTO['generes']:
        if o.get('quand') and not all(vrai(c, minute) for c in m.CONDITIONS[o['quand']]['when']):
            continue
        briques = [b for b in FICHES.get(o['type'], []) if b['brick'] in TOUCHER and not (b['brick'] == 'shop' and not dans_heures(OUVERT[b['shop']]['from'], OUVERT[b['shop']]['to'], minute))]
        if briques:
            out.append({'x': o['x'], 'y': o['y'], 'f': int(any(b['brick'] in FAIRE for b in briques)), 'i': 1})
    out += [{'x': b['porte'][0], 'y': b['porte'][1], 'f': 0, 'i': 1} for b in PROTO['batiments'] if b.get('interieur') and b['porte']]
    return out


def controler():
    fautes = []
    cibles = [e for e in AJOUTS if e['i']]
    for k, a in enumerate(cibles):
        for b in cibles[k + 1:]:
            if math.hypot(a['x'] - b['x'], a['y'] - b['y']) < 1.5:
                fautes.append('%s et %s: moins de 1,5 m entre deux cibles' % (a['id'], b['id']))
    portes = [b['porte'] for b in PROTO['batiments'] if b['porte']]
    for e in AJOUTS:
        if any(math.hypot(e['x'] - d[0], e['y'] - d[1]) < 1.5 for d in portes):
            fautes.append('%s: devant une porte' % e['id'])
        refuge = 119 < e['x'] < 123 and 418 < e['y'] < 422       # 4 m de chaussée libre dans les angles: on tourne autour
        if 378 <= e['y'] < 446 and 116 < e['x'] < 126 and not refuge and e['id'] != 'avis de Belair':
            fautes.append('%s: dans le passage de la foule' % e['id'])
    for p in CENTRES:
        n = sum(e['v'] for e in BASE + AJOUTS if dans_cadre(e, p))
        if n > 12:
            fautes.append('cadre %s: %d choses à voir, 12 au plus' % (p, n))
    return fautes


K, OX, OY = 14, 104.0, 379.0


def P(x, y):
    return (x - OX) * K + 20, (y - OY) * K + 60


def dessin(r):
    larg, haut = 960, 1250
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" font-family="sans-serif" fill="#231A17"><rect width="%d" height="%d" fill="#F6F0E2"/>' % (larg, haut, larg, haut),
         '<text x="20" y="34" font-size="21" font-weight="bold">Rue de la Lampisterie: plan vu du dessus (cerclé de vert: posé)</text>']

    def rect(x, y, w, h, c, extra=''):
        a, b = P(x, y)
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" %s/>' % (a, b, w * K, h * K, c, extra))
    rect(104, 379, 34, 69.5, '#E4DAC2')
    rect(117, 384, 8, 64, '#D8CDB4')
    rect(128, 386, 10, 8, '#D8CDB4')
    rect(104, 415.5, 34, 9, '#D8CDB4')
    for b in PROTO['batiments']:
        x, y, w, h = b['rect']
        x0, y0, x1, y1 = max(x, 104), max(y, 379), min(x + w, 138), min(y + h, 448.5)
        if b['porte'] and x1 > x0 and y1 > y0:
            rect(x0, y0, x1 - x0, y1 - y0, '#B98C6A', 'stroke="#231A17"')
    for x, y in r['centres']:
        a, b = P(x, y)
        o.append('<circle cx="%.1f" cy="%.1f" r="2.6" fill="%s"/>' % (a, b, '#B5452F' if (x, y) in r['rates'] else '#2F6B4F'))
    for n, p in enumerate(CENTRES):
        coins = [(p[0] + (s * 9 + t * 6.6) * 0.7071, p[1] + (s * 9 - t * 6.6) * 0.7071) for s, t in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
        if n in (1, 6):
            o.append('<polygon points="%s" fill="none" stroke="#3E5A6B" stroke-width="2" stroke-dasharray="7 5"/>' % ' '.join('%.1f,%.1f' % P(*q) for q in coins))
        a, b = P(*p)
        o.append('<circle cx="%.1f" cy="%.1f" r="10" fill="#3E5A6B"/><text x="%.1f" y="%.1f" font-size="12" fill="#fff" text-anchor="middle">%d</text>' % (a, b, a, b + 4, n + 1))
    for e in BASE:
        if 104 <= e['x'] < 138 and 379 <= e['y'] < 448.5 and e['type'] != 'devanture':
            a, b = P(e['x'], e['y'])
            o.append('<circle cx="%.1f" cy="%.1f" r="4" fill="#fff" stroke="#231A17"/>' % (a, b))
    for n, e in enumerate(NEUFS):
        a, b = P(e[2], e[3])
        o.append('<circle cx="%.1f" cy="%.1f" r="8.5" fill="%s" stroke="%s"/><text x="%.1f" y="%.1f" font-size="10" text-anchor="middle">%d</text>' % (a, b, '#E0A53A' if e[5] else '#A9C6D8' if e[6] else '#fff', '#2F6B4F" stroke-width="3' if e[0] in POSES else '#231A17', a, b + 3.5, n + 1))
    y = 84
    o.append('<text x="540" y="%d" font-size="16" font-weight="bold">Les objets, du nord au sud et trottoir par trottoir</text>' % y)
    for n, e in enumerate(NEUFS):
        y += 20
        o.append('<text x="540" y="%d" font-size="13">%d. %s%s</text>' % (y, n + 1, e[0], ': ' + e[8] if e[8] else ' (à voir)'))
    y += 34
    for c, t in (('#E0A53A', 'on y fait quelque chose'), ('#A9C6D8', 'on le lit ou on le touche'), ('#fff', 'à voir seulement (petit: déjà posé)'), ('#2F6B4F', 'petit point vert: un centre de cadre qui tient les trois seuils'), ('#B5452F', 'petit point rouge: un centre qui ne tient pas'), ('#3E5A6B', 'cadres relevés (1 à 8); le tireté montre les cadres 2 et 7')):
        o.append('<circle cx="548" cy="%d" r="7" fill="%s" stroke="#231A17"/><text x="564" y="%d" font-size="13">%s</text>' % (y, c, y + 4, t))
        y += 22
    return '\n'.join(o + ['</svg>'])


def tableaux(avant, apres):
    s = lambda t: str(t).replace('.', ',')
    out = ['| Heure | Centres qui tiennent, aujourd\'hui | Plan entier | Plan entier, hors carrefour |', '|---|---|---|---|']
    for lib, _ in HEURES:
        a, b = avant[lib], apres[lib]
        out.append('| %s | %d sur %d (%d %%) | %d sur %d (%d %%) | %d sur %d (%d %%) |' % (lib, a['ok'], a['tous'], round(100 * a['ok'] / a['tous']), b['ok'], b['tous'], round(100 * b['ok'] / b['tous']), b['ok_hors'], b['hors'], round(100 * b['ok_hors'] / b['hors'])))
    out += ['', '| Cadre (centre) | Heure | Répond aujourd\'hui: faire, toucher | Répondra: faire, toucher | Ce qui s\'ajoute: on y voit | on y fait | on y lit ou touche |', '|---|---|---|---|---|---|---|']
    for n, p in enumerate(CENTRES):
        for lib, minute in HEURES:
            h = [e for e in repond(minute) if dans_cadre(e, p)]
            neufs = {e[0]: e for e in NEUFS}
            j = [e for e in a_l_heure(minute) if e['id'] in neufs and dans_cadre(e, p)]
            nom = lambda f: ', '.join(e['id'] for e in j if f(e)) or 'rien'
            out.append('| %d (%d; %d) | %s | %d, %d | %d, %d | %s | %s | %s |' % (
                n + 1, p[0], p[1], lib, sum(e['f'] for e in h), len(h), sum(e['f'] for e in h + j), len(h) + sum(e['i'] for e in j),
                nom(lambda e: e['v'] and not e['i']), nom(lambda e: e['f']), nom(lambda e: e['i'] and not e['f'])))
    out += ['', '| N° | Objet | Place | Heures | On peut | Pourquoi là |', '|---|---|---|---|---|---|']
    for n, e in enumerate(NEUFS):
        h = 'toujours' if e[7] == JOUR else '%d h%s à %d h' % (e[7][0] // 60, ' %02d' % (e[7][0] % 60) if e[7][0] % 60 else '', e[7][1] // 60)
        out.append('| %d | %s | %s; %s | %s | %s | %s |' % (n + 1, e[0] + (' (posé)' if e[0] in POSES else ''), s(e[2]), s(e[3]), h, e[8] or 'voir', e[9]))
    out += ['', '| Gratuit | Écrit sur place, ou d\'où cela vient | On trouve | Revente |', '|---|---|---|---|'] + ['| %s | %s | %s | %s |' % g for g in GRATUIT]
    return '\n'.join(out)


if __name__ == '__main__':
    avant = {lib: centres_qui_tiennent([], lib, mn) for lib, mn in HEURES}
    apres = {lib: centres_qui_tiennent(a_l_heure(mn), lib, mn) for lib, mn in HEURES}
    fautes = controler()
    open(os.path.join(ICI, 'rue-de-la-lampisterie.svg'), 'w', encoding='utf-8').write(dessin(apres['8 h 15']))
    texte = tableaux(avant, apres)
    open(os.path.join(ICI, 'rue-de-la-lampisterie-releve.md'), 'w', encoding='utf-8').write('# Rue de la Lampisterie: relevé du plan proposé\n\nFabriqué par `dessiner_lampisterie.py`; raisons et décisions dans `plan.md`, 5.6.\n\n' + texte + '\n')
    print(texte.split('\n\n')[0])
    print('\n'.join(fautes) or 'aucune faute de pose')
