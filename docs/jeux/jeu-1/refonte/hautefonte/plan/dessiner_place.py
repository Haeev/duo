#!/usr/bin/env python3
"""La place de la Gare en métropole (GM06): proposition, avant toute pose. Aujourd'hui à gauche, proposé à droite, même échelle.

Lancer: python3 -I dessiner_place.py   (écrit place-de-la-gare.svg et .md; rsvg-convert pour le PNG).
Le dessin et la mesure lisent le plan d'aujourd'hui; ce script n'y ajoute que ce qui est proposé ci-dessous. Coordonnées du lieu, en mètres.
"""
import contextlib
import copy
import importlib.util
import io
import math
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('dessiner_plan', os.path.join(ICI, 'dessiner_plan.py'))
m = importlib.util.module_from_spec(spec)
sys.modules['dessiner_plan'] = m
with contextlib.redirect_stdout(io.StringIO()):
    spec.loader.exec_module(m)
    PROTO = m.exporter_prototype(False)

CADRE = (82, 326, 78, 64)
CENTRE = (121, 363)
# Deux bandes plantées à bordure tiennent les six tilleuls; entre elles, 14 m de dalles.
BANDES = [(111, 354, 3, 18), (128, 354, 3, 18)]
# id: (type, x, y, rotation, voir, faire, toucher, à remettre, pourquoi)
POSES = {
    'monument': ('monument', 121, 363, 0, 1, 1, 1, '', "le centre de la place, où l'on se donne rendez-vous. GESTE 1, brique `relieve` (« Se débarbouiller », celle des autres fontaines): on sort du train, on se lave les mains et la figure"),
    'colonne-centre': ('colonne-d-affiches', 114.5, 352, 0, 1, 0, 1, '', "brique `read`: on lit ce qui se joue ce soir; à gauche en sortant du porche, elle tient avec l'horloge la porte de la place, hors des deux flux"),
    'horloge-centre': ('horloge-sur-pied', 127.5, 351.5, 0, 1, 0, 0, '', "l'heure à quatre cadrans et ses globes allumés: à droite en sortant du porche, elle éclaire la moitié nord et ferme son vide de la nuit"),
    'banc-centre-n': ('banc-de-ville', 121, 356.5, 2, 0, 0, 1, '', "tourné vers le porche: on y attend celui qui descend du train"),
    'banc-centre-s': ('banc-de-ville', 121, 369.5, 0, 0, 0, 1, '', "tourné vers la rue de la Lampisterie: on y attend quelqu'un qui en vient"),
    'banc-bande-e-1': ('banc', 128.5, 359.5, 3, 0, 0, 1, 'banc-terre-plein-ne, déplacé', "dans une échancrure de la bande plantée, tourné vers l'eau: l'allée garde ses 4 m"),
    'banc-bande-e-2': ('banc', 128.5, 367, 3, 0, 0, 1, 'banc-terre-plein-se, déplacé', "le même, plus au sud, à l'ombre du tilleul"),
    'banc-bande-o-1': ('banc', 113.5, 367, 1, 0, 0, 1, 'banc-terre-plein-s', "en face, tourné vers l'eau; plus au nord, l'abreuvoir garde sa place"),
    'lampe-ne': ('candelabre', 124.5, 357.5, 0, 0, 0, 0, '', "quatre lampes en carré autour de l'eau, au lieu de deux en biais"),
    'lampe-so': ('candelabre', 117.5, 368.5, 0, 0, 0, 0, '', "la quatrième"),
}
DEPLACES = {
    # GESTE 2, brique `shop`: la marchande des quatre-saisons quitte le bord ouest pour le coin de l'eau, où la foule se rejoint.
    'ville-etal-marchande': (129, 374.5), 'ville-nuit-etal-marchande': (129, 374.5), 'ville-marchande-1': (130.5, 374.5), 'ville-marchande-2': (130.5, 375.5), 'ville-ardoise-marchande': (127, 373.5),
    # La colonne d'affiches du parvis est déjà à gauche du porche: le plan du quartier vient à droite, face à elle.
    'ville-plan-place': (127.5, 340),
    # GESTE 3, brique `perform`: le pupitre quitte le bord ouest pour l'eau; les bancs autour deviennent ceux du public.
    'pupitre-place-ouest': (117.5, 373.5),
    'ville-terre-plein-candelabre-n': (117.5, 357.5), 'ville-terre-plein-candelabre-s': (124.5, 368.5), 'ville-pigeons-place': (121, 353)}
RETIRES = {'borne-fontaine': 'la pompe à bras du milieu: on boit au monument', 'banc-terre-plein-ne': 'déplacé', 'banc-terre-plein-se': 'déplacé'}
# Foule: les mêmes personnes, d'autres chemins. (id, zone, places aujourd'hui, places proposées, tracé, ce que c'est)
OUEST, EST = [(116, 355), (116, 371)], [(126, 355), (126, 371)]
CHEMINS = [
    ('quais-lampisterie', 'gare', 30, 24, [(121, 330), (121, 347), *EST, (121, 378), (121, 390)], 'du train à la Lampisterie, par la droite de la fontaine'),
    ('hall-arret', 'gare', 24, 24, [(121, 330), (121, 347), *EST, (121, 378), (121, 390), (146, 390)], 'du train au tram, par la droite'),
    ('cite-gare', 'gare', 14, 14, [(121, 390), (121, 378), OUEST[1], OUEST[0], (121, 347), (121, 330)], 'de la Cité au train, par la gauche'),
    ('lampisterie-gare', 'lampisterie', 10, 10, [(100.5, 383.5), (98.5, 379), (98.5, 352), (108, 345), (121, 344), (121, 330)], "le long de l'ouest, au lieu du même axe que les autres"),
    ('station-compagnie', 'bureaux', 0, 12, [(121, 330), (121, 344), (109, 349.5), (105.5, 354), (105.5, 371), (99, 374), (90, 373.5)], 'neuf: porche, station de fiacres, porte cochère de la loge, rue de la Compagnie'),
    ('horloge-boulevard', 'bureaux', 24, 18, None, 'inchangé, six places en moins'),
]
ATTENTES = [
    (105.5, 360, 3, 'la station de fiacres: arrêt de 1 à 4 min sur le chemin neuf (`windows` de foule.json, déjà au moteur)'),
    (104.5, 356.2, 2, 'le brasero du marchand de marrons: le même arrêt, de 8 h à 20 h'),
    (129.5, 334.3, 2, 'le feu des porteurs, le soir: figure `nuit-porteur-2`, dette du lot Foule'),
    (123.6, 354.6, 2, 'au pied de l\'horloge, face au porche: ceux qui attendent un train'),
]


def propose():
    p = copy.deepcopy(PROTO)
    for cle in ('poses', 'generes'):
        p[cle] = [e for e in p[cle] if e['id'] not in RETIRES]
        for e in p[cle]:
            if e['id'] in DEPLACES:
                e['x'], e['y'] = DEPLACES[e['id']]
    return p


ELEMENTS, COULOIRS = m.elements_densite, m.couloirs_foule


def elements(proto, etape=False):
    return ELEMENTS(proto, etape) + [
        {'id': i, 'type': 'fontaine-de-ville' if t == 'monument' else t, 'x': x, 'y': y, 'v': v, 'f': f, 'i': a, 'etat': 'actif', 'manque': [], 'quand': []}
        for i, (t, x, y, _, v, f, a, _, _) in POSES.items() if v or f or a]


def couloirs(noeuds):
    out, zones = COULOIRS(noeuds)
    sur_place = {c[0]: c for c in CHEMINS if c[4]}
    garde = []
    for c in out:
        if c['id'] in sur_place:      # on refait seulement la part qui traverse la place
            hors = [s for s in c['segs'] if not all(95 <= q[0] <= 157 and 329 <= q[1] <= 390.5 for q in s[:2])]
            c = {**c, 'segs': hors}
        garde.append(c)
    for i, zone, _, _, pts, _ in sur_place.values():
        garde.append({'id': i + '-place', 'zone': zone, 'segs': [(a, b, 0.0, 2.0) for a, b in zip(pts, pts[1:])]})
    return garde, zones


CADRES_NORD = [(115, 336), (121, 336), (127, 336), (115, 343), (121, 343), (127, 343), (115, 350), (121, 350), (127, 350)]


def moitie_nord(proto, elems):
    """Entre le porche et l'eau: ce qu'on voit de fixe dans chaque cadre de la caméra du jeu, et le plus grand vide sans la foule."""
    l = ['| Cadre centré en | ' + ' | '.join(h[0] for h in (('7 h', 420), ('22 h', 1320))) + ' |', '|---|---|---|']
    for cx, cy in CADRES_NORD:
        cel = []
        for minute in (420, 1320):
            vus = [e for e in elems if (e['v'] or e['f'] or e['i']) and m._actif_a(e, minute) and abs((e['x'] - cx + e['y'] - cy) * 0.7071) <= m.CADRE_TRAVERS and abs((e['x'] - cx - e['y'] + cy) * 0.7071) <= m.CADRE_PROF]
            noms = {}
            for e in vus:
                noms[e['type']] = noms.get(e['type'], 0) + 1
            cel.append(', '.join('%s%s' % (n.replace('-', ' '), ' x%d' % k if k > 1 else '') for n, k in sorted(noms.items())) or 'rien')
        l.append('| (%d; %d) | %s |' % (cx, cy, ' | '.join(cel)))
    pire = []
    for minute in (420, 1320):
        la = [e for e in elems if (e['v'] or e['f'] or e['i']) and m._actif_a(e, minute)]
        pire.append(max((min(math.hypot(e['x'] - x - 0.5, e['y'] - y - 0.5) for e in la), x, y) for x in range(108, 134) for y in range(331, 357)))
    l.append('| plus grand vide, foule non comptée | ' + ' | '.join('%s m en (%d; %d)' % (m.nombre(d, 1), x, y) for d, x, y in pire) + ' |')
    return l


def mesures():
    avant = m.mesurer_densite(PROTO)
    m.elements_densite, m.couloirs_foule = elements, couloirs
    apres = m.mesurer_densite(propose())
    m.elements_densite, m.couloirs_foule = ELEMENTS, COULOIRS
    l = ['| Place de la Gare | Centres qui tiennent, aujourd\'hui → proposé | Plus grand vide |', '|---|---|---|']
    for lib, _ in m.HEURES_DENSITE:
        a, b = avant['heures'][lib][2]['place'], apres['heures'][lib][2]['place']
        l.append('| %s | %d → %d %% | %s → %s m en (%d; %d) |' % (lib, round(100 * a['ok'] / a['centres']), round(100 * b['ok'] / b['centres']), m.nombre(a['vide'][0], 1), m.nombre(b['vide'][0], 1), *b['vide'][1]))
    a, b = ELEMENTS(PROTO), None
    m.elements_densite = elements
    b = m.elements_densite(propose())
    m.elements_densite = ELEMENTS
    l += ['', '**La moitié nord aujourd\'hui**, entre le porche et l\'eau:', ''] + moitie_nord(PROTO, a) + ['', '**La moitié nord proposée**:', ''] + moitie_nord(propose(), b)
    return '\n'.join(l)


K = 11
TEINTES = {'fiacre': '#3B2F2A', 'banc': '#8C5A2B', 'candelabre': '#E0A526', 'reverbere': '#E0A526', 'fontaine': '#4F8FA8', 'pompe': '#4F8FA8', 'abreuvoir': '#4F8FA8', 'colonne-d-affiches': '#2F6B4F', 'horloge': '#2B2420', 'etal': '#B5452F', 'pupitre': '#6B4F8A', 'brasero': '#C0432B'}
TAILLES = {'fiacre': (2, 6), 'banc': (2, 0.8), 'fontaine': (1.7, 1.7)}


def panneau(proto, neuf, dx):
    X0, Y0, W, H = CADRE
    P = lambda x, y: ((x - X0) * K + dx, (y - Y0) * K + 46)
    o = []

    def rect(r, fill, trait='none', ep=1, extra=''):
        x, y = P(r[0], r[1])
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="%s" %s/>' % (x, y, r[2] * K, r[3] * K, fill, trait, ep, extra))

    def texte(x, y, t, taille=11, ancre='middle', couleur='#2B2420'):
        px, py = P(x, y)
        o.append('<text x="%.1f" y="%.1f" font-size="%d" text-anchor="%s" fill="%s" font-family="sans-serif" paint-order="stroke" stroke="#F6F0E2" stroke-width="3">%s</text>' % (px, py, taille, ancre, couleur, t))

    x0, y0 = P(X0, Y0)
    o.append('<clipPath id="c%d"><rect x="%.1f" y="%.1f" width="%d" height="%d"/></clipPath><g clip-path="url(#c%d)">' % (dx, x0, y0, W * K, H * K, dx))
    rect(CADRE, '#D9CCAF')
    for r_, c_ in (((82, 326, 14, 64), '#B9AE98'), ((84, 326, 2.5, 64), '#DDD3BF'), ((93, 330, 3, 64), '#DDD3BF'), ((146, 344, 14, 12), '#B9AE98'), ((125, 384, 35, 12), '#B9AE98')):
        rect(r_, c_)
    if neuf:
        rect((111, 354, 20, 18), '#E6DDC8', '#8C7F6A', 1.5)
        for b in BANDES:
            rect(b, '#9DB67C', '#6E6250', 2)
        for bx in (111, 128):      # échancrures des bancs et de l'abreuvoir
            rect((bx, 365.8, 3, 2.4), '#E6DDC8')
        rect((128, 358.3, 3, 2.4), '#E6DDC8')
        rect((111, 358, 3, 3), '#E6DDC8')
    else:
        rect((111, 354, 20, 18), '#D9B97A', '#8C6A40', 1.5)
    rect((133, 340, 9, 5), '#E6DDC8', '#8C7F6A', 1.5)
    # la foule: largeur = places
    noeuds = proto['noeuds']
    lignes = [(c[4], c[3], c[0], c[2] == 0) for c in CHEMINS if c[4]] if neuf else []
    if not neuf:
        for c in COULOIRS(noeuds)[0]:
            lignes.append(([s[0] for s in c['segs']] + [c['segs'][-1][1]], {q[0]: q[2] for q in CHEMINS}.get(c['id'], 12), c['id'], False))
    else:
        lignes += [([s[0] for s in c['segs']] + [c['segs'][-1][1]], 12, c['id'], False) for c in COULOIRS(noeuds)[0] if c['id'] not in {q[0] for q in CHEMINS if q[4]}]
    for pts, places, _, est_neuf in lignes:
        d = ' '.join('%.1f,%.1f' % P(x, y) for x, y in pts)
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%.1f" stroke-opacity="%s" stroke-linejoin="round" stroke-linecap="round"/>' % (d, '#C2571A' if est_neuf else '#7A5232', places * 0.75, '0.45' if est_neuf else '0.22'))
    for b in proto['batiments']:
        rect(b['rect'], '#8FA0A0', '#3E4646', 1.5)
    for a in proto['arbres']:
        x, y = P(a['x'], a['y'])
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#5E8A3A" fill-opacity="0.5" stroke="#3F5F26"/><circle cx="%.1f" cy="%.1f" r="3" fill="#4A3320"/>' % (x, y, 2.6 * K, x, y))

    def meuble(i, t, mx, my, ro, marque=False):
        cle = next((q for q in TEINTES if q in t), None)
        l_, p_ = next((v for q, v in TAILLES.items() if q in t), (0.9, 0.9))
        if (ro or 0) % 2 and cle != 'fiacre' or cle == 'fiacre' and (ro or 0) % 2:
            l_, p_ = p_, l_
        if 'candelabre' in t or 'reverbere' in t:
            x, y = P(mx, my)
            o.append('<circle cx="%.1f" cy="%.1f" r="5" fill="#E0A526" stroke="%s" stroke-width="%s"/>' % (x, y, '#C2571A' if marque else '#5A4416', 2.5 if marque else 1))
            return
        rect((mx - l_ / 2, my - p_ / 2, l_, p_), TEINTES.get(cle, '#A08C6E'), '#C2571A' if marque else '#4A3C2C', 2.5 if marque else 0.7)
    for e in proto['poses'] + proto['generes']:
        if X0 <= e['x'] <= X0 + W and Y0 <= e['y'] <= Y0 + H:
            meuble(e['id'], e['type'], e['x'], e['y'], e.get('rotation'), neuf and e['id'] in DEPLACES)
    if neuf:
        for i, (t, x, y, ro, *_) in POSES.items():
            if t == 'monument':
                cx, cy = P(x, y)
                pts = ' '.join('%.1f,%.1f' % (cx + 3 * K * math.cos(math.pi / 8 + k * math.pi / 4) / math.cos(math.pi / 8), cy + 3 * K * math.sin(math.pi / 8 + k * math.pi / 4) / math.cos(math.pi / 8)) for k in range(8))
                o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#F2C552" fill-opacity="0.18"/><polygon points="%s" fill="#6FA9BE" stroke="#C2571A" stroke-width="3"/><circle cx="%.1f" cy="%.1f" r="%.1f" fill="#8A8172" stroke="#3E3A32"/><circle cx="%.1f" cy="%.1f" r="5" fill="#F2C552" stroke="#5A4416"/>' % (cx, cy, 9 * K, pts, cx, cy, 1.1 * K, cx, cy))
            else:
                meuble(i, t, x, y, ro, True)
        for x, y, n, _ in ATTENTES:
            for k in range(n):
                px, py = P(x - 0.45 * (n - 1) + 0.9 * k, y)
                o.append('<circle cx="%.1f" cy="%.1f" r="4" fill="#2F4A6B" stroke="#F6F0E2"/>' % (px, py))
    if neuf:
        for x, y, t in ((114.5, 350.6, 'affiches'), (128.6, 338.8, 'plan'), (128.5, 350.2, 'horloge'), (130.5, 378, '2. acheter'), (116.5, 375.9, '3. jouer un air'), (121, 363.4, '1')):
            texte(x, y, t, 12, 'middle', '#9A3F0C')
    for x, y, t in ((121, 329.2, 'porche'), (143, 329.2, 'guichets'), (136, 368.6, 'kiosque'), (152, 371, 'Brasserie'), (89.7, 340, 'rue de la Compagnie'), (152, 351, "rue de l'Horloge"), (150, 388.5, 'rue des Voyageurs'), (108, 369.7, 'fiacres'), (143.5, 378.6, 'terrasse')):
        texte(x, y, t, 12)
    if neuf:
        texte(121, 367.3, '1. se débarbouiller', 11, 'middle', '#9A3F0C')
        texte(103, 348, 'chemin neuf', 12, 'middle', '#9A3F0C')
        texte(100.5, 365, "le long de l'ouest", 12, 'middle', '#5A3A20')
    else:
        texte(121, 360, 'sable et pompe à bras', 12)
    o.append('</g>')
    o.append('<text x="%.1f" y="30" font-size="20" font-family="sans-serif" fill="#2B2420">%s</text>' % (x0, 'Proposé (orange: neuf ou déplacé; bleu: gens qui attendent)' if neuf else "Aujourd'hui"))
    return o


def main():
    L, H = CADRE[2] * K, CADRE[3] * K
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d">' % (2 * L + 30, H + 90), '<rect width="100%" height="100%" fill="#F6F0E2"/>']
    o += panneau(PROTO, False, 5) + panneau(propose(), True, L + 25)
    x, y = 10, H + 66
    o.append('<path d="M%d %d h%d" stroke="#2B2420" stroke-width="3"/><text x="%d" y="%d" font-size="13" font-family="sans-serif">10 m. Nord en haut. Brun: la foule, large comme son nombre de places.</text>' % (x, y, 10 * K, x + 10 * K + 10, y + 5))
    o.append('</svg>')
    with open(os.path.join(ICI, 'place-de-la-gare.svg'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(o))
    l = ['<!-- fabriqué par dessiner_place.py -->', '', mesures(), '', '| Posé ou déplacé | Type | Place | Reprend | Pourquoi |', '|---|---|---|---|---|']
    l += ['| %s | %s | %s; %s | %s | %s |' % (i, t, m.nombre(x, 1), m.nombre(y, 1), r_ or 'neuf', q) for i, (t, x, y, _, _, _, _, r_, q) in POSES.items()]
    l += ['| %s | | %s; %s | déplacé | pour le carré autour de l\'eau |' % (i, m.nombre(x, 1), m.nombre(y, 1)) for i, (x, y) in DEPLACES.items()]
    l += ['| %s | | | retiré | %s |' % q for q in RETIRES.items() if q[1] != 'déplacé']
    l += ['', "| Chemin de la foule | Places, aujourd'hui → proposé | Où |", '|---|---|---|']
    l += ['| %s | %d → %d | %s |' % (c[0], c[2], c[3], c[5]) for c in CHEMINS]
    l += ['| total | %d → %d | la même foule, répartie |' % (sum(c[2] for c in CHEMINS), sum(c[3] for c in CHEMINS)), '', '| Gens qui attendent | Combien | Comment |', '|---|---|---|']
    l += ['| (%s; %s) | %d | %s |' % (m.nombre(x, 1), m.nombre(y, 1), n, q) for x, y, n, q in ATTENTES]
    with open(os.path.join(ICI, 'place-de-la-gare-releve.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(l) + '\n')
    print(mesures())
    return 0


if __name__ == '__main__':
    sys.exit(main())
