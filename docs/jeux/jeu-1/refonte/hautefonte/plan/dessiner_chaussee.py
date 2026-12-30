#!/usr/bin/env python3
"""La chaussée nue de la Lampisterie: ce qui l'habille sans modèle neuf (posé le 2026-12-29).

Lancer: python3 -I dessiner_chaussee.py   (écrit chaussee.svg et affiche le relevé; rsvg-convert pour le PNG).
Le vide est mesuré comme dans dessiner_circulation.py, inchangé: le plus grand cercle de chaussée sans meuble ni voiture.
Une deuxième colonne compte aussi ce qui est au sol (passages peints, bordures, bouches d'égout). Coordonnées en mètres.
"""
import importlib.util
import math
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('dessiner_circulation', os.path.join(ICI, 'dessiner_circulation.py'))
c = importlib.util.module_from_spec(spec)
sys.modules['dessiner_circulation'] = c
spec.loader.exec_module(c)

# Passages peints (x, y, largeur, hauteur, sens des bandes, pourquoi): là où la foule traverse déjà (relevé des passages).
PEINT_DEJA = [(124.5, 416, 4, 8, 'h', "bras est du carrefour, déjà peint")]
PASSAGES = [(125, 387, 3, 6, 'h', "débouché de la rue des Voyageurs: tout ce qui va de la gare au tram traverse là"),
            (117, 413, 8, 3, 'v', "bras nord du carrefour: d'une vitrine à l'autre"),
            (114.5, 416, 3, 8, 'h', "bras ouest: vers la boulangerie et la Brasserie"),
            (117, 425, 8, 3, 'v', "bras sud: vers la Cité")]
# Avancées de trottoir, rive ouest, entre les places de quai: la rue à sens unique n'a plus besoin de 8 m.
AVANCEES = [(117, 392, 1, 4, "entre deux places de quai: on y descend de voiture au sec"),
            (117, 402, 2, 4, "devant la lampisterie, avant la charrette du bazar: on traverse sans sortir d'entre deux voitures")]
# Meubles sur les avancées et au caniveau: (type existant, x, y, pourquoi).
MEUBLES = [('reverbere', 117.5, 394, "celui de (116,5; 392,5), avancé: il éclaire la chaussée et non la façade"),
           ('banc-de-ville', 117.5, 404.7, "dos aux vitrines, face à la rue: on y regarde passer les fiacres"),
           ('colonne-d-affiches', 118, 402.9, "au bout de l'avancée large de 2 m: vue de la place et de toute la rue, sans couvrir la bordure")]
# Celles où l'on cherche ce que l'eau a poussé (fiche `caniveau`, une fois par jour), contre leur grille.
FOUILLES = [(112.5, 416.5), (124.5, 429.5)]
EGOUTS = [(117.5, 412.5), (124.5, 412.5), (117.5, 428.5), (124.5, 428.5), (129.5, 416.5), (113.5, 416.5)]


def points(rects, pas=0.5):
    # Un rien à côté du milieu des cases de la mesure: jamais une distance nulle.
    return [(x + i * pas + 0.01, y + j * pas) for x, y, w, h, *_ in rects for i in range(int(w / pas) + 1) for j in range(int(h / pas) + 1)]


def bandes(x, y, w, h, sens):
    """Les bandes d'un passage: 0,5 m sur 0,5 m d'écart, en travers de la marche."""
    if sens == 'h':
        return [(x, y + k, w, 0.5) for k in range(int(h))]
    return [(x + k, y, 0.5, h) for k in range(int(w))]


def controler():
    """Rien sur une file, rien sur un arrêt: les avancées laissent 0,3 m à la voiture qui passe."""
    fautes = set()
    for _, lieu in c.JOURNEE:
        for (nom, k), p in lieu.items():
            for ax, ay, aw, ah, _ in AVANCEES:
                if c.libre(p, (ax + aw / 2, ay + ah / 2, (0, 1), (ah, aw))) < 0.3:
                    fautes.add('%s%d passe à moins de 0,3 m de l\'avancée (%s; %s)' % (nom, k, ax, ay))
    for t, x, y, _, _, _ in c.A_QUAI:
        l, w = c.FIACRE if t == 'fiacre' else (2.7, 1.1)
        for ax, ay, aw, ah, _ in AVANCEES:
            if c.libre((x, y, (0, 1), (l, w)), (ax + aw / 2, ay + ah / 2, (0, 1), (ah, aw))) < 0.3:
                fautes.add('le quai (%s; %s) touche une avancée' % (x, y))
    return sorted(fautes)


def releve():
    f = lambda v: ('%.1f' % v).replace('.', ',')
    out = ["| Heure | Aujourd'hui | Voitures qui roulent | Et avancées meublées | Et ce qui est au sol | Bout de la rue: aujourd'hui, tout compris |", '|---|---|---|---|---|---|']
    sol_deja = points([b for p in PEINT_DEJA for b in bandes(*p[:5])])
    sol = sol_deja + points([b for p in PASSAGES for b in bandes(*p[:5])]) + points([a[:4] for a in AVANCEES]) + EGOUTS
    for lib, minute in c.MESURES:
        avant = c.vide(c.presents(minute))
        fixes = c.presents(minute, True) + [(x, y) for _, x, y, de, a, _ in c.A_QUAI if de <= minute < a]
        cas = {'voitures': fixes, 'avancees': fixes + [(x, y) for _, x, y, _ in MEUBLES], 'sol': fixes + [(x, y) for _, x, y, _ in MEUBLES] + sol}
        med = {}
        for nom, base in cas.items():
            v = [c.vide(base + [(x, y) for _, x, y in c.places(minute - 37.4 + k / 2.083)]) for k in range(0, 156, 3)]
            med[nom] = [sorted(q[z][0] for q in v)[len(v) // 2] for z in ('rue', 'bout')]
        out.append('| %s | %s | %s | %s | **%s** | %s, %s m |' % (lib, f(avant['rue'][0]), f(med['voitures'][0]), f(med['avancees'][0]), f(med['sol'][0]), f(avant['bout'][0]), f(med['sol'][1])))
    return out


K, X0, Y0 = 17, 106, 380


def dessin():
    X, Y = lambda x: (x - X0) * K + 20, lambda y: (y - Y0) * K + 56
    L, H = int(30 * K) + 520, int(68 * K) + 90
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" font-family="sans-serif" fill="#231A17"><rect width="%d" height="%d" fill="#F6F0E2"/>' % (L, H, L, H),
         '<text x="20" y="32" font-size="20" font-weight="bold">La chaussée de la Lampisterie, sans modèle neuf (nord en haut)</text>',
         '<clipPath id="c"><rect x="20" y="56" width="%d" height="%d"/></clipPath><g clip-path="url(#c)">' % (30 * K, 68 * K)]

    def rect(x, y, w, h, coul, extra=''):
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" %s/>' % (X(x), Y(y), w * K, h * K, coul, extra))
    rect(X0, Y0, 30, 68, '#E4DAC2')
    for x, y, w, h in ((117, 384, 8, 64), (106, 416, 30, 8), (125, 387, 11, 6)):
        rect(x, y, w, h, '#CFC4AE')
    for b in c.PROTO['batiments']:
        if b['porte'] and b['rect'][1] < 450:
            rect(*b['rect'], '#B98C6A', 'stroke="#8A6A50"')
    rect(120, 419, 2, 2, '#E4DAC2', 'stroke="#231A17"')
    for p in PEINT_DEJA + PASSAGES:
        for b in bandes(*p[:5]):
            rect(*b, '#FFFDF6', 'opacity="%s"' % ('0.55' if p in PEINT_DEJA else '1'))
    for x, y, w, h, _ in AVANCEES:
        rect(x, y, w, h, '#E4DAC2', 'stroke="#231A17" stroke-width="2"')
    for x, y in EGOUTS + FOUILLES:
        rect(x - 0.45, y - 0.3, 0.9, 0.6, '#B5452F' if (x, y) in FOUILLES else '#231A17')
    for nom, t in c.TOURS.items():
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%.1f" opacity="0.22"/>' % (' '.join('%.1f,%.1f' % (X(x), Y(y)) for x, y, _, _ in c.TRACES[nom][0]), t['couleur'], c.gabarit(nom)[1] * K))
    for _, x, y, _, _, _ in c.A_QUAI:
        rect(x - 0.85, y - 1.8, 1.7, 3.6, '#7A9A6B', 'stroke="#231A17"')
    for x, y in c.REPOS['D']:
        rect(x - 0.55, y - 1.7, 1.1, 3.4, c.TOURS['D']['couleur'], 'stroke="#231A17"')
    for n, (t, x, y, _) in enumerate(MEUBLES):
        o.append('<circle cx="%.1f" cy="%.1f" r="9" fill="#fff" stroke="#B5452F" stroke-width="3"/><text x="%.1f" y="%.1f" font-size="11" text-anchor="middle">%d</text>' % (X(x), Y(y), X(x), Y(y) + 4, n + 1))
    for q in c.PROTO['poses'] + c.PROTO['generes']:
        if q['id'] not in c.GENANTES and 117 <= q['x'] <= 125 and 384 <= q['y'] <= 448:
            o.append('<circle cx="%.1f" cy="%.1f" r="5" fill="#231A17"/>' % (X(q['x']), Y(q['y'])))
    o.append('</g>')
    y = 80

    def T(t, g=13, w=''):
        nonlocal y
        mots, ligne = t.split(' '), ''
        for mot in mots + [None]:
            if mot is None or len(ligne) + len(mot) > 62:
                o.append('<text x="%d" y="%d" font-size="%d" %s>%s</text>' % (30 * K + 40, y, g, w, ligne))
                y, ligne = y + g + 5, mot or ''
            else:
                ligne = (ligne + ' ' + mot).strip()
        y += 5
    T('Passages peints (blanc; pâle: déjà là)', 15, 'font-weight="bold"')
    for p in PASSAGES:
        T('(%s; %s) %s' % (p[0], p[1], p[5]))
    T('Avancées de trottoir (rive ouest)', 15, 'font-weight="bold"')
    for a in AVANCEES:
        T('(%s; %s), %s x %s m: %s' % (a[0], a[1], a[2], a[3], a[4]))
    for n, (t, x, yy, pq) in enumerate(MEUBLES):
        T('%d. %s: %s' % (n + 1, t, pq))
    T("Bouches d'égout (noir; rouge: à fouiller, une fois par jour)", 15, 'font-weight="bold"')
    T("à côté de chaque passage, au caniveau: l'eau ne traverse pas les gens")
    T('Vert: voitures à quai et charrettes au repos. Bandes de couleur: la largeur que prennent les voitures qui roulent.')
    return '\n'.join(o + ['</svg>'])


if __name__ == '__main__':
    fautes = controler()
    if fautes:
        raise SystemExit('\n'.join(fautes))
    print('\n'.join(releve()))
    open(os.path.join(ICI, 'chaussee.svg'), 'w', encoding='utf-8').write(dessin())
