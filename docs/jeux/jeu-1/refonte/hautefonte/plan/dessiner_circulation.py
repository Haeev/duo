#!/usr/bin/env python3
"""Plan de circulation d'Hautefonte (proposition, avant toute pose et tout code): qui roule, où, dans quel sens, à quelle heure.

Lancer: python3 -I dessiner_circulation.py   (écrit circulation.svg et circulation-releve.md; rsvg-convert pour le PNG).
Toutes les rues finissent sur une palissade: une voiture ne peut ni entrer ni sortir par un bout. Chaque tour est donc fermé,
d'une station à elle-même, et l'on mesure le vide de la chaussée avec et sans lui. Coordonnées du lieu, en mètres.
"""
import importlib.util
import json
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
              arrets=[(5, 14, 0.7, 0.0, "la station du Buffet: on souffle, on attend le train"), (1, 31, 0.3, 0.0, "boulevard: on dépose à l'arrêt du tram, passé le passage des piétons")],
              pourquoi="du boulevard à la gare: rue du Terminus, la Lampisterie en montant, rue des Voyageurs, puis la rue du Buffet et l'Horloge"),
    'B': dict(nom='tour de la gare', couleur='#8A6A1F', places=4,
              tour=[(89, 348.6), (89, 422.2), (118.7, 422.2), (118.7, 416), (120.6, 410), (120.6, 380), (106.6, 380), (106.6, 348.6)], files={k: 0 for k in range(8)},
              virage=2.4, arrets=[(1, 14, 0.3, 0.0, 'rue du Terminus, avant le croisement: on dépose qui va dans la Lampisterie'),
                      (6, 4, 0.5, 0.0, 'place de la Gare: on prend la file de la station'),
                      (6, 13, 0.2, 0.0, 'tête de file: on charge qui sort du train')],
              pourquoi="du Terminus à la station de la gare par la Lampisterie, et retour le long de la place: jamais devant le hall, la foule n'y laisse aucune trouée"),
    'C': dict(nom='tour des bureaux', couleur='#3E5A6B', places=3, tour=[(48, 327), (90, 327), (90, 420), (48, 420)], files={1: 1.0, 3: -1.0},
              arrets=[(0, 20, 0.6, 0.8, 'rue de la Compagnie, au pied du siège'), (3, 40, 0.4, 2.7, 'rue des Aiguilleurs: les logements')],
              pourquoi="rue de la Compagnie, le Terminus, les Aiguilleurs: les employés"),
    'D': dict(nom='charrettes à bras', couleur='#5E7A4A', places=2, gabarit=CHARRETTE, allure=AU_PAS, virage=1.4, tour=[(121, 427.5), (121, 440)], files={0: 1.0, 1: 1.0},
              arrets=[(0, 9, 0.55, 0.0, 'bout de la Lampisterie, rive ouest: un livreur monte ses caisses'), (1, 9, 0.45, 0.0, 'rive est: il charge les vides')],
              pourquoi="le cul-de-sac au sud du carrefour, poussées par un livreur à pied: aucun cheval n'y tournerait"),
}
# La place de chacune hors service: on l'y voit à l'arrêt, elle en part et elle y revient (x, y), dans l'ordre du service.
REPOS = {'A': [(183.7, 372), (162, 388.6), (150, 388.6), (138, 388.6)], 'B': [(109.1, 351.5), (109.1, 365.5), (91.7, 372), (91.7, 384.5)],
         'C': [(91.7, 340), (91.7, 402), (49.7, 358)], 'D': [(118.1, 438.5), (118.1, 431.5)]}
SEUILS = [(93, 346, 3, 5.2, "le bateau du trottoir ouest de la place: la station de fiacres sort par là")]
# Combien roulent, selon l'heure; les autres attendent à leur place.
ROULE = {'A': [(0, 1), (3, 0), (6, 1), (7, 2), (8, 4), (10, 3), (17, 4), (20, 3), (22, 2), (23, 1)],
         # Trois au plus: la quatrième aux pointes (7 h, midi, 17 h) faisait déborder le carrefour, où A et B se rejoignent.
         'B': [(0, 0), (6, 2), (7, 3), (14, 2), (17, 3), (22, 2), (23, 1)],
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
            (178, 350, 5, 5, "l'Horloge"), (49, 326, 7, 5, 'les Aiguilleurs et le siège'), (86, 328, 5, 7, 'de la gare au siège'), (87, 413, 5, 5, 'le Terminus'), (45, 413, 5, 5, 'les logements des Aiguilleurs'), (112, 377, 10, 6, 'sur la place, du hall à la Lampisterie: pavé, sans bandes')]
# Le sens de chaque rue, rive par rive (rectangle, quart de tour d'un fiacre garé): on tient sa droite, ou le sens unique.
SENS = [((87, 331, 6, 85), 0), ((45, 331, 6, 85), 2), ((117, 384, 8, 32), 2), ((125, 387, 54, 6), 1), ((179, 353, 6, 34), 2), ((146, 347, 45, 6), 1),
        ((191, 316, 6, 100), 0), ((0, 416, 224, 4), 3), ((0, 420, 224, 4), 1), ((0, 323, 87, 4), 3), ((0, 327, 87, 4), 1)]
PLACE = [(96, 344, 15, 40), (111, 372, 20, 12)]   # le côté ouest de la place, pavé d'un tenant: on y roule au pas, la foule n'y passe pas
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
    dirs, files, coude = [], [t['files'].get(i, FILE) for i in range(n)], t.get('virage', VIRAGE)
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
            p0, p2 = (c[0] - ux * coude, c[1] - uy * coude), (c[0] + vx * coude, c[1] + vy * coude)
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


SE_RANGER = 1.6                        # longueurs de voiture pour quitter sa file ou la reprendre: elle avance en braquant, jamais de côté


def horaire(nom):
    """Un tour: [(début, fin, distance de départ, distance d'arrivée)]. Route et arrêts font un cycle entier."""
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
    for d, pause in sorted((marques[k] + plus, repos * part / parts) for k, plus, part, _, _ in t['arrets']) + [(long, 0)]:
        out += [(temps, temps + (d - s) / v, s, d), (temps + (d - s) / v, temps + (d - s) / v + pause, d, d)]
        temps, s = temps + (d - s) / v + pause, d
    return out


HORAIRES = {nom: horaire(nom) for nom in TOURS}


def projeter(nom, p):
    """Où une place de repos tombe sur le tour: (mètres depuis le départ, mètres à droite de la file)."""
    x, y, s, (rx, ry) = min(TRACES[nom][0], key=lambda q: math.dist(q[:2], p))
    return s, (p[0] - x) * rx + (p[1] - y) * ry


PLACES = {nom: [projeter(nom, p) for p in REPOS[nom]] for nom in TOURS}
RETRAITS = {nom: [(TRACES[nom][1][k] + plus, r) for k, plus, _, r, _ in t['arrets'] if r] for nom, t in TOURS.items()}


def au_repos(nom, k):
    """Le moment du cycle où la voiture k passe devant sa place."""
    s = PLACES[nom][k][0]
    a, _, s0, _ = next(h for h in HORAIRES[nom] if h[3] > h[2] and h[2] <= s < h[3])
    return a + (s - s0) / allure(nom)


AU_REPOS = {(nom, k): au_repos(nom, k) for nom in TOURS for k in range(TOURS[nom]['places'])}


def braquer(ecart, retrait, portee):
    """Retrait à `ecart` mètres de l'endroit, et de combien il change par mètre: la voiture tourne d'autant."""
    k = max(0.0, 1 - abs(ecart) / portee)
    return retrait * k * k * (3 - 2 * k), (0 if ecart == 0 else -math.copysign(1, ecart)) * retrait * 6 * k * (1 - k) / portee


def en_service(nom, k, t):
    return en_route(nom, (t / SECONDES_PAR_MINUTE) % 1440) > k


def ou(nom, k, t):
    """Où est la voiture k à l'instant t (s depuis minuit): (x, y, sens, gabarit, roule)."""
    pts, _, long = TRACES[nom]
    u = (t + DEPARTS.get(nom, 0) + k * CYCLE / TOURS[nom]['places']) % CYCLE
    depuis = (u - AU_REPOS[nom, k]) % CYCLE
    passage = t - depuis
    portee = SE_RANGER * gabarit(nom)[0]
    place_s, place_r = PLACES[nom][k]
    autres = lambda s: [braquer((s - a + long / 2) % long - long / 2, r, portee) for a, r in RETRAITS[nom]]
    roule = False
    if not en_service(nom, k, passage):
        s, r, pente = place_s, place_r, 0
    else:
        a, _, s0, s1 = next(h for h in HORAIRES[nom] if h[0] <= u < h[1])
        roule = s1 > s0
        s = s0 + (u - a) * allure(nom) if roule else s0
        r, pente = (sum(q) for q in zip((0, 0), *autres(s)))
        if not en_service(nom, k, passage + (-CYCLE if depuis < CYCLE / 2 else CYCLE)):
            propre = place_r - sum(q[0] for q in autres(place_s))
            dr, dp = braquer((s - place_s + long / 2) % long - long / 2, propre, portee)
            r, pente = r + dr, pente + dp
    x, y, _, (rx, ry) = pts[min(len(pts) - 1, int(s / long * len(pts)))]
    d = math.hypot(1, pente)
    return x + rx * r, y + ry * r, ((ry + rx * pente) / d, (-rx + ry * pente) / d), gabarit(nom), roule


def libre(p, q):
    """Mètres libres entre deux voitures: le plus grand écart le long ou en travers de l'une ou de l'autre."""
    pire = -99.0
    for (x, y, (ux, uy), (l1, w1)), (x2, y2, (vx, vy), (l2, w2)) in ((p[:4], q[:4]), (q[:4], p[:4])):
        c, t = abs(ux * vx + uy * vy), abs(ux * vy - uy * vx)
        demi_l, demi_t = (l2 * c + w2 * t) / 2, (l2 * t + w2 * c) / 2
        along, travers = abs((x2 - x) * ux + (y2 - y) * uy), abs((x2 - x) * uy - (y2 - y) * ux)
        pire = max(pire, along - l1 / 2 - demi_l, travers - w1 / 2 - demi_t)
    return pire


def regler():
    """Les départs des tours qui laissent le plus de place entre deux voitures, toutes en route. Le meilleur ensemble:
    l'écart de deux tours ne dépend que de la différence de leurs départs."""
    global DEPARTS
    DEPARTS = {}
    n = int(CYCLE)
    pos = {nom: [ou(nom, 0, 8 * 60 * SECONDES_PAR_MINUTE + t) for t in range(n)] for nom in TOURS}

    def ecart(a, b, decalage, meme=False):
        pas = int(CYCLE / TOURS[b]['places'])
        return min([99.0] + [libre(pos[a][t], pos[b][(t + decalage + j * pas) % n]) for t in range(n) for j in range(1 if meme else 0, TOURS[b]['places'])
                             if math.dist(pos[a][t][:2], pos[b][(t + decalage + j * pas) % n][:2]) < 9])
    noms = list(TOURS)
    if min(ecart(nom, nom, 0, True) for nom in noms) < ENTRE_DEUX:
        raise SystemExit("deux voitures d'un même tour se touchent")
    table = {(a, b): [ecart(a, b, d) for d in range(n)] for i, a in enumerate(noms) for b in noms[i + 1:]}
    choix = {noms[0]: 0}
    essais = [(99.0, choix)]
    for nom in noms[1:]:
        essais = [(min([m] + [table[a, nom][(d - e[a]) % n] for a in e]), {**e, nom: d}) for m, e in essais for d in range(0, int(CYCLE / TOURS[nom]['places']))]
        essais = [e for e in essais if e[0] >= ENTRE_DEUX] or essais
    return max(essais, key=lambda e: e[0])[1]


DEPARTS = regler()
def places(minute):
    """Où sont les voitures en service à cette minute: [(tour, x, y)]."""
    t = minute * SECONDES_PAR_MINUTE
    return [(nom, *ou(nom, k, t)[:2]) for nom in TOURS for k in range(TOURS[nom]['places'])]


def roulent(minute):
    """Celles qui avancent à cette minute: [(x, y)]."""
    lieu = [ou(nom, k, minute * SECONDES_PAR_MINUTE) for nom in TOURS for k in range(TOURS[nom]['places'])]
    return [p[:2] for p in lieu if p[4]]


CAPS = [(0, 1), (1, 0), (0, -1), (-1, 0)]    # où regarde un fiacre posé, par quart de tour: sud, est, nord, ouest


def garees():
    """Les voitures immobiles d'aujourd'hui: [(id, (x, y, sens, gabarit), rotation, type, condition)]."""
    out = []
    for o in PROTO['poses'] + PROTO['generes']:
        if o['type'] == 'fiacre':
            out.append((o['id'], (o['x'], o['y'], CAPS[o['rotation']], FIACRE), o['rotation'], 'fiacre', o.get('quand')))
        elif o['type'] == 'charrette-de-livraison':       # modelée d'est en ouest, celle du plan du nord au sud
            out.append((o['id'], (o['x'], o['y'], (1, 0) if o['rotation'] % 2 == 0 else (0, 1), (2.7, 1.1)), o['rotation'], 'charrette', o.get('quand')))
    return out


GAREES = garees()
INSTANTS = [m_ * SECONDES_PAR_MINUTE + t for m_ in sorted({int(h * 60) for v in ROULE.values() for h, _ in v}) for t in range(int(2 * CYCLE))]
TOUTES = [(nom, k) for nom in TOURS for k in range(TOURS[nom]['places'])]
JOURNEE = [(t, {c: ou(*c, t) for c in TOUTES}) for t in INSTANTS]      # chaque changement d'heure, puis deux cycles


def genantes():
    """Les voitures immobiles à lever: à moins de 0,5 m d'une voiture qui roule, se range ou se repose."""
    out = []
    for ident, g, _, _, _ in GAREES:
        if any(math.dist(p[:2], g[:2]) < 8 and libre(p, g) < ENTRE_DEUX for _, lieu in JOURNEE for p in lieu.values()):
            out.append(ident)
    return out


GENANTES = genantes()
FAUTES, AU_PLUS_PRES = [], 0.0            # remplis plus bas, une fois les voitures à quai connues


def quai(minute):
    """Les voitures à poser rive ouest, à cette minute, comme des gabarits."""
    return [((x, y), (x, y, (0, 1), FIACRE if t == 'fiacre' else (2.7, 1.1))) for t, x, y, de, a, _ in A_QUAI if de <= minute < a]


def fautes_du_plan():
    """Ce qui arrête le script: voitures trop près (en route, garées, à quai, au repos), roue hors de la chaussée, arrêt ou
    place sur un passage, voiture garée à contresens. Relevé seconde par seconde après chaque changement d'heure."""
    route = [r[:4] for _, rects in m.CHAUSSEES for r in rects] + [r[:4] for r in SEUILS] + PLACE
    refuges = [r for _, rects in m.REFUGES for r in rects]
    pires, fautes = {}, set()
    restent = [(i, g) for i, g, _, _, _ in GAREES if i not in GENANTES]
    for t, lieu in JOURNEE:
        minute = (t / SECONDES_PAR_MINUTE) % 1440
        fixes = restent + quai(minute)
        for n, (c, p) in enumerate(lieu.items()):
            nom_c = '%s%d' % c
            for autre, q in [('%s%d' % d, q) for d, q in list(lieu.items())[:n]] + fixes:
                if math.dist(p[:2], q[:2]) < 8:
                    pires[nom_c, autre] = min(pires.get((nom_c, autre), 99), libre(p, q))
            x, y, (ux, uy), (long_, large), roule = p
            for a in (-long_ / 2, long_ / 2):
                for b in (-large / 2, large / 2):
                    px, py = x + ux * a - uy * b, y + uy * a + ux * b
                    if (not any(rx <= px <= rx + rw and ry <= py <= ry + rh for rx, ry, rw, rh in route)
                            or any(rx < px < rx + rw and ry < py < ry + rh for rx, ry, rw, rh in refuges)):
                        fautes.add('%s: une roue hors de la chaussée en (%d; %d)' % (nom_c, round(x), round(y)))
            if not roule and any(rx < x < rx + rw and ry < y < ry + rh for rx, ry, rw, rh, _ in PASSAGES):
                fautes.add('%s: arrêtée sur un passage en (%d; %d)' % (nom_c, round(x), round(y)))
    fautes |= {'%s et %s: %.2f m' % (a, b, d) for (a, b), d in pires.items() if d < ENTRE_DEUX}
    fautes |= {'%s et %s: %.2f m' % (a[0], b[0], libre(a[1], b[1])) for a in restent for b in quai(480) + quai(1200) if libre(a[1], b[1]) < ENTRE_DEUX}
    return sorted(fautes), min(pires.values())


def a_contresens():
    """Les fiacres garés qui tournent le dos au sens de leur rue: (id, quart de tour qu'il faut)."""
    out = []
    for ident, (x, y, cap, _), rot, genre, _ in GAREES:
        if genre != 'fiacre':   # à lever ou non: tant que rien ne roule, on la voit
            continue
        for (rx, ry, rw, rh), sens in SENS:
            if rx <= x <= rx + rw and ry <= y <= ry + rh and CAPS[sens] != cap:
                out.append((ident, sens))
    return out


FAUTES, AU_PLUS_PRES = fautes_du_plan()
CONTRESENS = a_contresens()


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
            en_marche = roulent(minute - 37.4 + k / 2.083)
            for cy in (396, 404, 412):
                n += 1
                vus += any(abs((x - 121) + (y - cy)) * 0.7071 <= 9 and abs((x - 121) - (y - cy)) * 0.7071 <= 6.6 for x, y in en_marche)
        apres.sort()
        bouts.sort()
        lignes.append('| %s | %s | %s m en (%s; %s) | %s, %s, %s m | 0 %%, %d %% du temps | %s, %s m |' % (lib, ', '.join(str(en_route(t, minute)) for t in TOURS), f(avant['rue'][0]), f(avant['rue'][1][0]), f(avant['rue'][1][1]), f(apres[0]), f(apres[len(apres) // 2]), f(apres[-1]), round(100 * vus / n), f(avant['bout'][0]), f(bouts[len(bouts) // 2])))
    lignes += ['', 'Au plus près, il reste %s m libres entre deux voitures (fiacre attelé de 4,9 x 1,7 m, charrette et son livreur de 3,4 x 1,1 m, orientés; en route, garées, à quai ou au repos, seconde par seconde après chaque changement d\'heure; %s au moins).' % (f(AU_PLUS_PRES), f(ENTRE_DEUX)),
               '', 'À poser rive ouest de la Lampisterie (modèles existants): ' + '; '.join('%s en (%d; %d), de %d h %02d à %d h, %s' % (t, x, y, de // 60, de % 60, a // 60, pq) for t, x, y, de, a, pq in A_QUAI) + '.',
               '', 'À lever quand ça roulera, parce que sur une file, sur un arrêt ou à la place de celles qui rouleront (%d sur %d à l\'arrêt aujourd\'hui): %s.' % (len(GENANTES), sum(1 for o in PROTO['poses'] + PROTO['generes'] if o['type'] in ('fiacre', 'charrette-de-livraison')), ', '.join(GENANTES))]
    lignes += ['', "À tourner dans le sens de leur rue: %s." % (', '.join('%s (%s)' % (i, ('sud', 'est', 'nord', 'ouest')[q]) for i, q in CONTRESENS) or 'aucune'),
               '', "Où la foule coupe une file (la Lampisterie et le carrefour sont peints, plan.md 5.8): " + '; '.join('(%s; %s), %s x %s m, %s' % (x, y, w, h, q) for x, y, w, h, q in PASSAGES if not q.startswith('sur la place')) + '.']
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
        pauses = {round(s0): b - a for a, b, s0, s1 in HORAIRES[nom] if s0 == s1}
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
              "Rayures blanches: où les passants traversent; la voiture sonne en arrivant, et la foule la laisse passer. Brun: palissades; toutes les rues y finissent, donc chaque tour est fermé.",
              "De minuit à 3 h, un seul fiacre, pour qui n'a plus de tram; puis rien jusqu'à 6 h. La Lampisterie monte en sens unique: sa rive est garde ses voitures à quai.",
              "Le bout de la Lampisterie (au sud du carrefour) est un cul-de-sac: pas de cheval, des charrettes poussées à la main, de 6 h à midi puis de 14 h à 18 h. Pas d'omnibus: la rue raconte qu'il s'est arrêté là."):
        T(t, 13)
        y += 20
    return '\n'.join(o + ['</svg>'])


# Là où deux tours se croisent ou se rejoignent: une seule voiture à la fois (ADR 0026, amendement, point 9).
# Les deux tours ne se croisent pas au carrefour, ils s'y rejoignent: la zone s'arrête où ils sont sur la même file (y 412). Plus
# longue, elle réservait à une seule voiture 5 m de rue où deux se suivent sans se gêner.
ZONES = [('croisement', (114, 412, 14, 12.5), 'le carrefour de la Lampisterie, où le tour de la gare prend la file du boulevard'),
         ('sortie-de-la-place', (86, 344, 8, 12), 'la rue de la Compagnie: la file de la station y rejoint les bureaux')]


def exporter():
    """Les tours pour le simulateur (`outils/circulation-sim/`): la file point par point, les arrêts, les places, les heures."""
    a = lambda v: round(v, 3)
    tours = []
    for nom, t in TOURS.items():
        pts, marques, long_ = TRACES[nom]
        parts, repos = sum(p for _, _, p, _, _ in t['arrets']), CYCLE - long_ / allure(nom)
        tours.append(dict(id=nom, nom=t['nom'], voitures=t['places'], longueur=gabarit(nom)[0], largeur=gabarit(nom)[1], allure=allure(nom), tour=a(long_),
                          file=[[a(x), a(y), a(d)] for x, y, d, _ in pts],
                          arrets=sorted((dict(a=a(marques[k] + plus), pause=a(repos * part / parts), retrait=r_, lieu=q) for k, plus, part, r_, q in t['arrets']), key=lambda e: e['a']),
                          repos=[dict(a=a(d), retrait=a(e)) for d, e in PLACES[nom]], heures=[[h * 60, n] for h, n in ROULE[nom]]))
    return dict(cycle=CYCLE, aLever=GENANTES, tours=tours, zones=[dict(id=i, rect=list(r_), lieu=q) for i, r_, q in ZONES])


if __name__ == '__main__':
    if FAUTES:
        raise SystemExit('\n'.join(FAUTES))
    lignes = releve()
    print('\n'.join(lignes))
    with open(os.path.join(ICI, *['..'] * 6, 'games', 'la-petite-ligne-2', 'outils', 'circulation-sim', 'tours.json'), 'w', encoding='utf-8') as f:
        json.dump(exporter(), f, ensure_ascii=False)
        f.write('\n')
    open(os.path.join(ICI, 'circulation.svg'), 'w', encoding='utf-8').write(dessin())
    open(os.path.join(ICI, 'circulation-releve.md'), 'w', encoding='utf-8').write(
        '# Circulation: relevé du plan proposé\n\nFabriqué par `dessiner_circulation.py`; décisions dans `plan.md`, 5.7. Vide: diamètre du plus grand cercle de chaussée sans meuble ni voiture; passants non comptés.\n\n' + '\n'.join(lignes) + '\n')
