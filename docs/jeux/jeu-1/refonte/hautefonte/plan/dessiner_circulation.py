#!/usr/bin/env python3
"""Plan de circulation d'Hautefonte (proposition, avant toute pose et tout code): qui roule, où, dans quel sens, à quelle heure.

Lancer: python3 -I dessiner_circulation.py   (écrit circulation.svg et circulation-releve.md; rsvg-convert pour le PNG).
Toutes les rues finissent sur une palissade: une voiture ne peut ni entrer ni sortir par un bout. Chaque tour est donc fermé,
d'une station à elle-même, et l'on mesure le vide de la chaussée avec et sans lui. Coordonnées du lieu, en mètres.
"""
import importlib.util
import math
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('dessiner_lampisterie', os.path.join(ICI, 'dessiner_lampisterie.py'))
rue = importlib.util.module_from_spec(spec)
sys.modules['dessiner_lampisterie'] = rue
spec.loader.exec_module(rue)
PROTO, m = rue.PROTO, rue.m

SECONDES_PAR_MINUTE = 125 / 60         # une minute de jeu, en secondes réelles (donnees/commun/reglages.json)
FIACRE, CHARRETTE = (4.9, 1.7), (3.4, 1.1)   # longueur, largeur: `hackney-cab` avec son cheval; `delivery-cart` avec qui la pousse
ALLURE = 2.4                           # m/s: le trot des fiacres; le même pour tous, donc personne ne rattrape personne
AU_PAS = 1.2                           # m/s: une charrette à bras chargée
CYCLE = 156.0                          # s réelles: tous les tours durent autant; deux files qui se croisent le font toujours au même endroit
FILE = 2.2                             # du milieu de la rue à la file de droite: 0,35 m de jeu avec un refuge de 2 m
# Les rues de 6 m (Voyageurs, Buffet, Horloge, Aiguilleurs, place, boulevard ouest) sont à sens unique: on roule d'un côté,
# les voitures à quai tiennent l'autre. Les nombres de `files` disent où, compté vers la droite du sens de marche
MONTEE = -0.4                          # la Lampisterie monte en sens unique (x 120,6): la rive est garde ses voitures à quai
VIRAGE = 4.0
ENTRE_DEUX = 0.5                       # m libres au moins entre deux voitures (gabarits orientés), partout et toujours
# Tours fermés, par leurs carrefours. Arrêt: (carrefour après lequel on s'arrête, mètres plus loin, part du temps d'arrêt,
# retrait vers le trottoir pour laisser passer, ce qu'on y fait).
TOURS = {
    'A': dict(nom='fiacres du boulevard', couleur='#B5452F', places=4, tour=[(182, 350), (194, 350), (194, 420), (121, 420), (121, 390), (182, 390)], files={0: 0.3, 1: 1.0, 3: MONTEE, 4: 1.1, 5: -1.0},
              arrets=[(5, 14, 0.6, 0.0, "la station du Buffet: on souffle, on attend le train"), (1, 31, 0.4, 0.0, "boulevard: on dépose à l'arrêt du tram, passé le passage des piétons")],
              pourquoi="du boulevard à la gare: rue du Terminus, la Lampisterie en montant, rue des Voyageurs, puis la rue du Buffet et l'Horloge"),
    'B': dict(nom='tour de la gare', couleur='#8A6A1F', places=4, tour=[(182, 420), (121, 420), (121, 390), (182, 390)], files={1: MONTEE, 2: 1.1, 3: 1.0},
              arrets=[(1, 11, 0.36, 3.0, 'la Lampisterie, à quai devant le primeur: on dépose'),
                      (3, 5, 0.32, 0.0, 'rue du Buffet: on prend la file des fiacres'),
                      (3, 12.5, 0.32, 0.0, 'rue du Buffet: tête de file, on charge')],
              pourquoi="le tour court, celui qui fait vivre la rue"),
    'C': dict(nom='tour des bureaux', couleur='#3E5A6B', places=3, tour=[(48, 327), (90, 327), (90, 420), (48, 420)], files={1: 1.0, 3: -1.0},
              arrets=[(0, 20, 0.6, 0.8, 'rue de la Compagnie, au pied du siège'), (3, 40, 0.4, 2.7, 'rue des Aiguilleurs: les logements')],
              pourquoi="rue de la Compagnie, le Terminus, les Aiguilleurs: les employés"),
    'D': dict(nom='charrettes à bras', couleur='#5E7A4A', places=2, gabarit=CHARRETTE, allure=AU_PAS, virage=1.4, tour=[(121, 427.5), (121, 440)], files={0: 1.0, 1: 1.0},
              arrets=[(0, 9, 0.55, 0.0, 'bout de la Lampisterie, rive ouest: un livreur monte ses caisses'), (1, 9, 0.45, 0.0, 'rive est: il charge les vides')],
              pourquoi="le cul-de-sac au sud du carrefour, poussées par un livreur à pied: aucun cheval n'y tournerait"),
}
# La place de chacune hors service: on l'y voit à l'arrêt, elle en part et elle y revient (x, y), dans l'ordre du service.
REPOS = {'A': [(183.7, 358.8), (183.7, 367.35), (183.7, 375.9), (183.7, 384.45)], 'B': [(183.7, 404.5), (162, 388.6), (150, 388.6), (138, 388.6)],
         'C': [(91.7, 342), (91.7, 402), (49.7, 358)], 'D': [(118.1, 438.5), (118.1, 431.5)]}
# Combien roulent, selon l'heure; les autres attendent à leur place.
ROULE = {'A': [(0, 0), (6, 1), (7, 2), (8, 4), (10, 3), (17, 4), (20, 3), (22, 2), (23, 1)],
         'B': [(0, 0), (6, 2), (7, 4), (9, 3), (12, 4), (14, 2), (17, 4), (20, 3), (22, 2), (23, 1)],
         'C': [(0, 0), (7, 1), (8, 3), (10, 1), (12, 3), (14, 1), (17, 3), (19, 1), (22, 0)],
         'D': [(0, 0), (6, 2), (11, 1), (12, 0), (14, 1), (18, 0)]}
# À quai, rive ouest de la Lampisterie que le sens unique libère: (modèle existant, x, y, de, à, pourquoi là).
A_QUAI = [('charrette-de-livraison', 118, 389, 390, 1140, "la charrette du fleuriste et du crieur, au débouché de la place: elle garnit l'entrée de la rue dès 6 h 30"),
          ('fiacre', 118, 389, 1140, 1440, 'le soir, un fiacre y attend la sortie du dernier train'),
          ('charrette-de-livraison', 118, 408, 390, 1140, 'la charrette du bazar, devant sa vitrine'),
          ('fiacre', 118, 399, 1140, 1440, 'le soir, en face du café')]
# Où les passants de `foule.json` coupent une file (relevé sur la foule du jeu, toute une journée, une demi-seconde à la fois):
# (x, y, largeur, hauteur, qui passe là).
PASSAGES = [(124, 389, 5, 4, 'du hall et de la Lampisterie vers la rue des Voyageurs et le tram'), (119, 414, 8, 6, 'le carrefour: la Cité, le Terminus, la gare'),
            (178, 392, 6, 5, 'de la rue des Voyageurs au boulevard'), (178, 412, 6, 5, 'du Terminus au boulevard'), (190.5, 376, 5, 5, "l'arrêt du tram"),
            (178, 350, 5, 5, "l'Horloge"), (49, 326, 7, 5, 'les Aiguilleurs et le siège'), (86, 328, 5, 7, 'de la gare au siège'), (87, 413, 5, 5, 'le Terminus'), (45, 413, 5, 5, 'les logements des Aiguilleurs')]
MESURES = [('7 h', 420), ('12 h', 720), ('18 h', 1080), ('22 h', 1320)]
CHAUSSEE = [(117, 384, 8, 64)]         # la Lampisterie, du nord au sud, carrefour compris


def en_route(nom, minute):
    v = 0
    for x, n in ROULE[nom]:
        if minute / 60 >= x:
            v = n
    return v


def gabarit(nom):
    return TOURS[nom].get('gabarit', FIACRE)


def allure(nom):
    return TOURS[nom].get('allure', ALLURE)


def trace(t, pas=0.25):
    """La file du tour, coins arrondis: [(x, y, distance, normale de droite)], et la distance de chaque carrefour."""
    tour, n = t['tour'], len(t['tour'])
    dirs, files = [], [t['files'].get(i, FILE) for i in range(n)]
    for i in range(n):
        (ax, ay), (bx, by) = tour[i], tour[(i + 1) % n]
        d = math.dist((ax, ay), (bx, by))
        dirs.append(((bx - ax) / d, (by - ay) / d))
    droite = [(-uy, ux) for ux, uy in dirs]
    pts, marques = [], {}
    for i in range(n):
        j = (i + 1) % n
        (ux, uy), (vx, vy) = dirs[i], dirs[j]
        (rx, ry), (qx, qy) = droite[i], droite[j]
        x, y = tour[j]
        if ux * vx + uy * vy < -0.9:      # demi-tour, dans un boulevard de 14 m
            a, b = (x + rx * files[i], y + ry * files[i]), (x + qx * files[j], y + qy * files[j])
            arc = [a] + [(x + (a[0] - x) * math.cos(math.pi * k / 8) + ux * files[i] * math.sin(math.pi * k / 8),
                          y + (a[1] - y) * math.cos(math.pi * k / 8) + uy * files[i] * math.sin(math.pi * k / 8)) for k in range(1, 8)] + [b]
        else:
            c = (x + rx * files[i] + qx * files[j], y + ry * files[i] + qy * files[j])
            p0, p2 = (c[0] - ux * VIRAGE, c[1] - uy * VIRAGE), (c[0] + vx * VIRAGE, c[1] + vy * VIRAGE)
            arc = [tuple((1 - k / 8) ** 2 * p0[q] + 2 * k / 8 * (1 - k / 8) * c[q] + (k / 8) ** 2 * p2[q] for q in (0, 1)) for k in range(9)]
        pts.append((j, arc))
    pts = pts[-1:] + pts[:-1]            # on part du premier carrefour
    ligne = [p for _, arc in pts for p in arc]
    debuts, k = {}, 0
    for j, arc in pts:
        k += len(arc)
        debuts[j] = k - 1
    out, s = [], 0.0
    for i, q in enumerate(ligne):
        p = ligne[(i + 1) % len(ligne)]
        d = math.dist(p, q)
        if i in debuts.values():
            marques[[j for j, v in debuts.items() if v == i][0]] = s
        if d > 1e-6:
            nn = max(1, int(d / pas))
            out += [(q[0] + (p[0] - q[0]) * e / nn, q[1] + (p[1] - q[1]) * e / nn, s + d * e / nn, (-(p[1] - q[1]) / d, (p[0] - q[0]) / d)) for e in range(nn)]
        s += d
    return out, marques, s


TRACES = {nom: trace(t) for nom, t in TOURS.items()}


def horaire(nom):
    """Un tour: [(début, fin, distance de départ, distance d'arrivée, retrait)]. Route et arrêts font un cycle entier."""
    t = TOURS[nom]
    _, marques, long = TRACES[nom]
    v = allure(nom)
    repos = CYCLE - long / v
    if repos < 5:
        raise SystemExit('tour %s trop long pour le cycle: %.0f m' % (nom, long))
    if any(marques[k] + plus >= long - 0.5 for k, plus, _, _, _ in t['arrets']):
        raise SystemExit('tour %s: un arrêt au-delà de la fin du tour' % nom)
    out, s, temps = [], 0.0, 0.0
    parts = sum(p for _, _, p, _, _ in t['arrets'])
    for d, pause, retrait in sorted((marques[k] + plus, repos * part / parts, r) for k, plus, part, r, _ in t['arrets']) + [(long, 0, 0)]:
        out += [(temps, temps + (d - s) / v, s, d, 0), (temps + (d - s) / v, temps + (d - s) / v + pause, d, d, retrait)]
        temps, s = temps + (d - s) / v + pause, d
    return out


HORAIRES = {nom: horaire(nom) for nom in TOURS}


def ou(nom, t):
    pts, _, long = TRACES[nom]
    for a, b, s0, s1, retrait in HORAIRES[nom]:
        if a <= t < b:
            s = s0 + (s1 - s0) * (t - a) / (b - a)
            x, y, _, (rx, ry) = pts[min(len(pts) - 1, int(s / long * len(pts)))]
            # On se range et l'on repart en deux secondes.
            r = retrait * min(1, (t - a) / 2, (b - t) / 2) if retrait else 0
            return x + rx * r, y + ry * r, (ry, -rx), gabarit(nom)
    return pts[0][0], pts[0][1], (pts[0][3][1], -pts[0][3][0]), gabarit(nom)


def libre(p, q):
    """Mètres libres entre deux voitures: le plus grand écart le long ou en travers de l'une ou de l'autre."""
    pire = -99.0
    for (x, y, (ux, uy), (l1, w1)), (x2, y2, (vx, vy), (l2, w2)) in ((p, q), (q, p)):
        c, t = abs(ux * vx + uy * vy), abs(ux * vy - uy * vx)
        demi_l, demi_t = (l2 * c + w2 * t) / 2, (l2 * t + w2 * c) / 2
        along, travers = abs((x2 - x) * ux + (y2 - y) * uy), abs((x2 - x) * uy - (y2 - y) * ux)
        pire = max(pire, along - l1 / 2 - demi_l, travers - w1 / 2 - demi_t)
    return pire


def regler():
    """Les départs des tours B et C qui laissent le plus de place entre deux voitures, toutes places prises."""
    pas = 1.0
    temps = [k * pas for k in range(int(CYCLE / pas))]
    pos = {nom: [ou(nom, t) for t in temps] for nom in TOURS}

    def file_(nom, decalage):
        n = len(temps)
        return [[pos[nom][int((k + decalage + j * CYCLE / TOURS[nom]['places']) % CYCLE)] for j in range(TOURS[nom]['places'])] for k in range(n)]
    choix, posees, plus_pres = {}, [], 99.0
    for nom in TOURS:
        meilleur = (-99, 0)
        for dec in range(0, int(CYCLE / TOURS[nom]['places']), 1):
            f = file_(nom, dec)
            pire = 99.0
            for k in range(len(temps)):
                if pire <= meilleur[0]:
                    break
                autres = [q for g in posees for q in g[k]]
                for i, p in enumerate(f[k]):
                    pire = min([pire] + [libre(p, q) for q in autres if math.dist(p[:2], q[:2]) < 9] + [libre(p, q) for q in f[k][i + 1:] if math.dist(p[:2], q[:2]) < 9])
            meilleur = max(meilleur, (pire, dec))
        choix[nom] = meilleur[1]
        posees.append(file_(nom, meilleur[1]))
        plus_pres = min(plus_pres, meilleur[0])
    return choix, plus_pres


DEPARTS, AU_PLUS_PRES = regler()


def places(minute):
    """Où sont les voitures en route à cette minute."""
    out = []
    for nom, t in TOURS.items():
        for k in range(en_route(nom, minute)):
            # Les places se remplissent en s'écartant: 0, 2, 1, 3.
            j = [0, 2, 1, 3][k] if t['places'] == 4 else k
            out.append((nom, *(ou(nom, (minute * SECONDES_PAR_MINUTE + DEPARTS[nom] + j * CYCLE / t['places']) % CYCLE)[:2])))
    return out


def genantes():
    """Les voitures à l'arrêt aujourd'hui qui gêneraient: trop près d'une file, d'un arrêt ou d'une place de repos."""
    out = []
    for o in PROTO['poses'] + PROTO['generes']:
        if o['type'] not in ('fiacre', 'charrette-de-livraison'):
            continue
        # La charrette à bras est modelée d'est en ouest, le fiacre du nord au sud.
        en_x = (o['rotation'] % 2 == 1) == (o['type'] == 'fiacre')
        elle = (o['x'], o['y'], (1, 0) if en_x else (0, 1), FIACRE if o['type'] == 'fiacre' else (2.7, 1.1))
        for nom in TOURS:
            sur_la_file = [ou(nom, k) for k in range(int(CYCLE))]
            repos = [(x, y, (1, 0) if y == 388.6 else (0, 1), gabarit(nom)) for x, y in REPOS[nom]]
            if any(math.dist(p[:2], elle[:2]) < 8 and libre(p, elle) < 0.3 for p in sur_la_file + repos):
                out.append(o['id'])
                break
    return out


GENANTES = genantes()


def hors_chaussee():
    """Les places d'un tour où une roue monte sur un trottoir ou un refuge (sols de `dessiner_plan.py`)."""
    route = [r for _, rects in m.CHAUSSEES for r in rects]
    refuges = [r for _, rects in m.REFUGES for r in rects]
    fautes = set()
    for nom in TOURS:
        for k in range(int(CYCLE * 2)):
            x, y, (ux, uy), (long_, large) = ou(nom, k / 2)
            for a in (-long_ / 2, long_ / 2):
                for b in (-large / 2, large / 2):
                    px, py = x + ux * a - uy * b, y + uy * a + ux * b
                    if (not any(rx <= px <= rx + rw and ry <= py <= ry + rh for rx, ry, rw, rh in route)
                            or any(rx < px < rx + rw and ry < py < ry + rh for rx, ry, rw, rh in refuges)):
                        fautes.add('%s (%d; %d)' % (nom, round(x), round(y)))
    return sorted(fautes)


def presents(minute, sans=False):
    return [(o['x'], o['y']) for o in PROTO['poses'] + PROTO['generes']
            if not (sans and o['id'] in GENANTES) and not (o.get('quand') and not all(rue.vrai(c, minute) for c in m.CONDITIONS[o['quand']]['when']))]


def vide(points):
    """Le plus grand cercle de chaussée sans rien (diamètre, m) et son centre. Hors du cul-de-sac et avec lui."""
    pire = {'rue': (0, None), 'bout': (0, None)}
    for x0, y0, w, h in CHAUSSEE:
        for i in range(w):
            for j in range(h):
                c = (x0 + i + 0.5, y0 + j + 0.5)
                if any(b['rect'][0] <= c[0] <= b['rect'][0] + b['rect'][2] and b['rect'][1] <= c[1] <= b['rect'][1] + b['rect'][3] for b in PROTO['batiments']):
                    continue
                d = min(math.dist(c, p) for p in points)
                cle = 'rue' if c[1] < 425 else 'bout'
                pire[cle] = max(pire[cle], (2 * d, c))
    return pire


def releve():
    f = lambda v: ('%.1f' % v).replace('.', ',')
    lignes = ["| Heure | En route: A, B, C, D | Plus grand vide de la chaussée (y 384 à 425), aujourd'hui | Avec le plan: le plus petit, la médiane, le plus grand | Voiture qui roule dans le cadre, aujourd'hui, au plan | Bout de la rue (y 425 à 447), aujourd'hui, médiane au plan |", '|---|---|---|---|---|---|']
    for lib, minute in MESURES:
        avant, fixes = vide(presents(minute)), presents(minute, True) + [(x, y) for _, x, y, de, a, _ in A_QUAI if de <= minute < a]
        apres, bouts, vus, n = [], [], 0, 0
        for k in range(156):
            p = places(minute - 37.4 + k / 2.083)
            v = vide(fixes + [(x, y) for _, x, y in p])
            apres.append(v['rue'][0])
            bouts.append(v['bout'][0])
            for cy in (396, 404, 412):
                n += 1
                vus += any(abs((x - 121) + (y - cy)) * 0.7071 <= 9 and abs((x - 121) - (y - cy)) * 0.7071 <= 6.6 for _, x, y in p)
        apres.sort()
        bouts.sort()
        lignes.append('| %s | %s | %s m en (%s; %s) | %s, %s, %s m | 0 %%, %d %% du temps | %s, %s m |' % (lib, ', '.join(str(en_route(t, minute)) for t in TOURS), f(avant['rue'][0]), f(avant['rue'][1][0]), f(avant['rue'][1][1]), f(apres[0]), f(apres[len(apres) // 2]), f(apres[-1]), round(100 * vus / n), f(avant['bout'][0]), f(bouts[len(bouts) // 2])))
    lignes += ['', 'Au plus près, il reste %s m libres entre deux voitures (fiacre attelé de 4,9 x 1,7 m, charrette et son livreur de 3,4 x 1,1 m, orientés, toutes places prises, seconde par seconde sur un cycle entier; %s au moins).' % (f(AU_PLUS_PRES), f(ENTRE_DEUX)),
               '', 'À poser rive ouest de la Lampisterie (modèles existants): ' + '; '.join('%s en (%d; %d), de %d h %02d à %d h, %s' % (t, x, y, de // 60, de % 60, a // 60, pq) for t, x, y, de, a, pq in A_QUAI) + '.',
               '', 'À lever quand ça roulera, parce que sur une file, sur un arrêt ou à la place de celles qui rouleront (%d sur %d à l\'arrêt aujourd\'hui): %s.' % (len(GENANTES), sum(1 for o in PROTO['poses'] + PROTO['generes'] if o['type'] in ('fiacre', 'charrette-de-livraison')), ', '.join(GENANTES))]
    return lignes


K = 6.2


def P(x, y):
    return '%.1f,%.1f' % (x * K + 20, (y - 300) * K + 60)


def dessin():
    L, H = int(230 * K) + 40, 1572
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" font-family="sans-serif" fill="#231A17"><rect width="%d" height="%d" fill="#F6F0E2"/>' % (L, H, L, H),
         '<text x="20" y="34" font-size="22" font-weight="bold">Hautefonte: plan de circulation (proposition; nord en haut; on tient sa droite)</text>',
         '<clipPath id="c"><rect x="20" y="60" width="%d" height="%d"/></clipPath><g clip-path="url(#c)">' % (230 * K, 150 * K)]

    def rect(x, y, w, h, c, extra=''):
        a, b = P(x, y).split(',')
        o.append('<rect x="%s" y="%s" width="%.1f" height="%.1f" fill="%s" %s/>' % (a, b, w * K, h * K, c, extra))
    rect(0, 300, 230, 150, '#E4DAC2')
    for x, y, w, h in ((6, 323, 88, 8), (86, 323, 8, 101), (44, 323, 8, 125), (6, 416, 218, 8), (117, 384, 8, 64), (117, 386, 80, 8), (178, 346, 8, 78), (146, 346, 51, 8), (190, 316, 14, 132)):
        rect(x, y, w, h, '#CFC4AE')
    rect(120, 419, 2, 2, '#E4DAC2', 'stroke="#231A17"')
    rect(93, 419, 6, 2, '#E4DAC2', 'stroke="#231A17"')
    for b in PROTO['batiments']:
        if b['porte'] and b['rect'][1] < 450:
            rect(*b['rect'], '#B98C6A', 'stroke="#8A6A50" stroke-width="0.6"')
    for p in PROTO['poses'] + PROTO['generes']:
        if p['type'].startswith('palissade'):
            a, b = P(p['x'], p['y']).split(',')
            o.append('<rect x="%.1f" y="%.1f" width="6" height="6" fill="#7A4B22"/>' % (float(a) - 3, float(b) - 3))
        if p['type'] in ('fiacre', 'charrette-de-livraison'):
            a, b = P(p['x'], p['y']).split(',')
            o.append('<circle cx="%s" cy="%s" r="4.5" fill="%s" stroke="#231A17"/>' % (a, b, '#231A17' if p['id'] in GENANTES else '#fff'))
    for nom, places_ in REPOS.items():
        for x, y in places_:
            l, w = gabarit(nom)
            l, w = (l, w) if y == 388.6 else (w, l)
            rect(x - l / 2, y - w / 2, l, w, TOURS[nom]['couleur'], 'stroke="#231A17" opacity="0.85"')
    for _, x, y, _, _, _ in A_QUAI:
        rect(x - 0.85, y - 1.8, 1.7, 3.6, '#7A9A6B', 'stroke="#231A17"')
    for x, y, w, h, _ in PASSAGES:
        for k in range(int(w)):
            rect(x + k, y, 0.5, h, '#FFFDF6', 'opacity="0.9"')
    for nom, t in TOURS.items():
        pts, marques, long = TRACES[nom]
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="4" stroke-linejoin="round" %s/>' % (' '.join(P(x, y) for x, y, _, _ in pts), t['couleur'], 'stroke-dasharray="12 7"' if nom == 'B' else ''))
        for s in range(12, int(long), 24):
            k = min(range(len(pts) - 1), key=lambda i: abs(pts[i][2] - s))
            (x, y, _, _), (x2, y2, _, _) = pts[k], pts[min(k + 2, len(pts) - 1)]
            a, b = map(float, P(x, y).split(','))
            o.append('<path d="M-6,-6 L6,0 L-6,6 Z" fill="%s" transform="translate(%.1f,%.1f) rotate(%.0f)"/>' % (t['couleur'], a, b, math.degrees(math.atan2(y2 - y, x2 - x))))
        for n, (k, plus, _, r, _) in enumerate(t['arrets']):
            x, y, _, (rx, ry) = min(pts, key=lambda p: abs(p[2] - marques[k] - plus))
            a, b = P(x + rx * r, y + ry * r).split(',')
            o.append('<circle cx="%s" cy="%s" r="10" fill="#fff" stroke="%s" stroke-width="3"/><text x="%s" y="%.1f" font-size="12" text-anchor="middle">%s%d</text>' % (a, b, t['couleur'], a, float(b) + 4, nom, n + 1))
    for x, y, t in ((9, 328.4, 'rue de la Compagnie'), (9, 421.4, 'rue du Terminus'), (130, 391.3, 'rue des Voyageurs'), (108, 380, 'place de la Gare'), (191, 312, 'boulevard'), (118, 446, 'Lampisterie')):
        a, b = P(x, y).split(',')
        o.append('<text x="%s" y="%s" font-size="13" font-style="italic">%s</text>' % (a, b, t))
    o.append('</g>')
    y = 60 + 150 * K + 34
    T = lambda t, g=14, w='', x=20: o.append('<text x="%d" y="%d" font-size="%d" %s>%s</text>' % (x, y, g, w, t))
    for nom, t in TOURS.items():
        o.append('<rect x="20" y="%d" width="26" height="6" fill="%s"/>' % (y - 8, t['couleur']))
        T('%s, %s: %s. %d m, %d voitures au plus.' % (nom, t['nom'], t['pourquoi'], TRACES[nom][2], t['places']), 14, '', 56)
        pauses = {round(s0): b - a for a, b, s0, s1, r in HORAIRES[nom] if s0 == s1}
        for n, (k, plus, _, _, quoi) in enumerate(t['arrets']):
            y += 20
            d = min(pauses, key=lambda v: abs(v - TRACES[nom][1][k] - plus))
            T('%s%d, %d s (%d min de jeu): %s' % (nom, n + 1, pauses[d], pauses[d] / SECONDES_PAR_MINUTE, quoi), 13, '', 76)
        y += 28
    T('Heures (de 5 h à minuit)', 16, 'font-weight="bold"')
    base = y + 130
    for h in range(5, 24):
        x = 40 + (h - 5) * 52
        b = base
        for nom in TOURS:
            n = en_route(nom, h * 60 + 30)
            o.append('<rect x="%d" y="%d" width="34" height="%d" fill="%s"/>' % (x, b - n * 9, n * 9 - 1, TOURS[nom]['couleur']))
            b -= n * 9
        o.append('<text x="%d" y="%d" font-size="12" text-anchor="middle">%d h</text>' % (x + 17, base + 16, h))
    y = base + 44
    for t in ("Fiacres au trot (%s m/s), charrettes au pas, même cycle (%d s) pour tous: au plus près, il reste %s m libres entre deux voitures." % (str(ALLURE).replace('.', ','), CYCLE, ('%.1f' % AU_PLUS_PRES).replace('.', ',')),
              "Ronds: voitures à l'arrêt aujourd'hui, jour et nuit; noirs, celles qui cèdent la place aux voitures qui roulent; rectangles de couleur, la place de chacune hors service; verts, à poser rive ouest, à leurs heures.",
              "Rayures blanches: où les passants traversent; la voiture attend au bord une trouée assez longue. Brun: palissades; toutes les rues y finissent, donc chaque tour est fermé.",
              "De minuit à 6 h, rien ne roule. La Lampisterie monte en sens unique: sa rive est garde ses voitures à quai.",
              "Le bout de la Lampisterie (au sud du carrefour) est un cul-de-sac: pas de cheval, des charrettes poussées à la main, de 6 h à midi puis de 14 h à 18 h. Pas d'omnibus: la rue raconte qu'il s'est arrêté là."):
        T(t, 13)
        y += 20
    return '\n'.join(o + ['</svg>'])


if __name__ == '__main__':
    if AU_PLUS_PRES < ENTRE_DEUX:
        raise SystemExit("deux voitures se touchent: %.2f m libres" % AU_PLUS_PRES)
    fautes = hors_chaussee()
    if fautes:
        raise SystemExit('une roue hors de la chaussée: ' + ', '.join(fautes))
    lignes = releve()
    print('\n'.join(lignes))
    open(os.path.join(ICI, 'circulation.svg'), 'w', encoding='utf-8').write(dessin())
    open(os.path.join(ICI, 'circulation-releve.md'), 'w', encoding='utf-8').write(
        '# Circulation: relevé du plan proposé\n\nFabriqué par `dessiner_circulation.py`; décisions dans `plan.md`, 5.7. Vide: diamètre du plus grand cercle de chaussée sans meuble ni voiture; passants non comptés.\n\n' + '\n'.join(lignes) + '\n')
