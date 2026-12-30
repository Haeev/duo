#!/usr/bin/env python3
"""L'ordre du soir, à l'ardoise: tire l'ordre d'abord, écrit la phrase ensuite.

Usage: python3 -I ardoise.py     (vingt secondes; code 1 si un tirage n'a pas une solution et une seule)
Chaque soir, le jeu tire l'ordre des quatre laitières (24), deux indices parmi quatre (6 paires), et la vache que
désigne chacun (4 x 4): 2 304 soirs. Un ruban au cou, une fleur, de la paille sur le dos se voient; une cloche
fêlée aussi, par trois traits d'encre à chaque tintement: aucun indice ne passe par le son seul. Aucune bête du pré ne porte d'office l'un de ces signes: l'épreuve le refuse. L'ardoise
commence par « Des quatre laitières »: Comtesse et le veau n'en sont pas.
La phrase se choisit parmi des modèles; un modèle n'est gardé que si, ce soir-là:
- lu avec les deux indices sous les yeux, il ne laisse qu'un ordre possible, le bon;
- lu seul, sans voir le pré, il en laisse au moins six: celui qui tient la barrière a besoin de l'autre;
- vu du pré, sans la phrase, rien ne dit l'ordre: celui qui voit les vaches a besoin de lui.
Les indices se remplacent mot pour mot: l'épreuve d'une paire (384 soirs) vaut pour les six.
Puis « ce que voit celui qui tient »: depuis sa vraie place, au bout du vantail OUVERT (`tenue` dans ferme.json), à tout zoom et sous tout angle, aucune laitière du pré ne doit
entrer dans l'écran, le corps compris.
Le jeu portera la même règle; ce fichier en est l'épreuve, pas le code.
"""
import itertools
import json
import math
import os
import sys

VACHES = ('Duchesse', 'Réglisse', 'Biscotte', 'Lune')
PLAN = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ferme.json')
with open(PLAN, encoding='utf-8') as _f:
    FERME = json.load(_f)
INDICES = tuple(i['mot'] for i in FERME['indices'])
PAIRES = list(itertools.combinations(INDICES, 2))
RUBAN, PAILLE = INDICES[0], INDICES[2]  # la paire témoin: les autres s'y ramènent en changeant les mots
LARGE, PROFOND = 28, 28 * 9 / 16 / math.sin(math.radians(50))  # le zoom le plus large du jeu (src/rendu, maxWidth)
ORDRES = list(itertools.permutations(VACHES))
RANGS = ('la première', 'la deuxième', 'la troisième', 'la dernière')


def qui(nom, ruban, paille):
    return {RUBAN: ruban, PAILLE: paille}.get(nom, nom)


def vrai(regle, ordre, ruban, paille):
    sorte, a, b = regle
    i = ordre.index(qui(a, ruban, paille))
    if sorte == 'rang':
        return i == b
    j = ordre.index(qui(b, ruban, paille))
    return j == i + 1 if sorte == 'suivie' else i < j


def dire(regle):
    sorte, a, b = regle
    if sorte == 'rang':
        return '%s: %s' % (RANGS[b], a)
    return '%s juste avant %s' % (a, b) if sorte == 'suivie' else '%s avant %s' % (a, b)


def solutions(phrase, ruban, paille):
    return [o for o in ORDRES if all(vrai(r, o, ruban, paille) for r in phrase)]


def lus_seuls(phrase):
    """Les ordres encore possibles pour qui lit sans rien voir du pré."""
    return {o for r in VACHES for c in VACHES for o in solutions(phrase, r, c)}


NOMS = VACHES + (RUBAN, PAILLE)
REGLES = [('rang', a, k) for a in NOMS for k in range(4)] + [(s, a, b) for s in ('suivie', 'avant') for a in NOMS for b in NOMS if a != b]


def phrases():
    """Trois règles, dont l'une parle du premier signe et une autre du second."""
    avec = lambda n: [r for r in REGLES if n in r]
    return {tuple(sorted({a, b, c}, key=str)) for a in avec(RUBAN) for b in avec(PAILLE) for c in REGLES if len({a, b, c}) == 3}


def table():
    """Pour chaque soir, les phrases permises."""
    bonnes = [p for p in phrases() if len(lus_seuls(p)) >= 6]
    out = {}
    for ruban in VACHES:
        for paille in VACHES:
            for p in bonnes:
                s = solutions(p, ruban, paille)
                if len(s) == 1:
                    out.setdefault((s[0], ruban, paille), []).append(p)
    return out


def phrase(p, paire):
    mots = dict(zip((RUBAN, PAILLE), paire))
    dits = [dire(tuple(mots.get(x, x) for x in r)) for r in sorted(p, key=lambda r: (r[0] != 'rang', str(r)))]
    return 'Des quatre laitières. ' + '. '.join(d[0].upper() + d[1:] for d in dits) + '.'


def portes_d_office():
    """Les signes qu'une bête du pré porte déjà, tous les jours: deux bêtes répondraient alors à l'indice."""
    pre = {e['type'] for e in FERME['elements'] if e['lieu'] == 'pre'}
    return [(i['mot'], t) for i in FERME['indices'] for t in sorted(pre) if FERME['fiches_neuves'].get(t, {}).get(i['signe'])]


def celui_qui_tient(plan):
    """Les laitières du pré qui entreraient dans l'écran de celui qui tient la barrière, au zoom le plus large."""
    els = {e['id']: e for e in plan['elements']}
    a = plan['tenue']
    portee = math.hypot(LARGE, PROFOND) / 2 + 1.25  # le coin de l'écran, plus une demi-vache
    betes = [e for e in plan['elements'] if e.get('quand') == 'laitieres-au-pre']
    ardoise = math.hypot(els['ardoise-du-troupeau']['x'] - a['x'], els['ardoise-du-troupeau']['y'] - a['y'])
    return ardoise, {e['id']: round(math.hypot(e['x'] - a['x'], e['y'] - a['y']), 1) for e in betes}, portee


if __name__ == '__main__':
    t = table()
    temoins = [(o, r, c) for o in ORDRES for r in VACHES for c in VACHES]
    sans = [s for s in temoins if not t.get(s)]
    print('%d soirs, %d sans phrase; de %d à %d phrases par soir' % (len(temoins) * len(PAIRES), len(sans) * len(PAIRES), min(len(t.get(s, [])) for s in temoins), max(len(t.get(s, [])) for s in temoins)))
    for k, (o, r, c) in enumerate((temoins[0], temoins[150], temoins[383])):
        paire = PAIRES[(0, 4, 5)[k]]
        p = min(t[(o, r, c)], key=lambda q: (len(phrase(q, paire)), str(q)))
        print('%s: %s; %s: %s. « %s » Ordre: %s' % (paire[0], r, paire[1], c, phrase(p, paire), ', '.join(o)))
    ardoise, loin, portee = celui_qui_tient(FERME)
    office = portes_d_office()
    print('Signes portés d\'office par une bête du pré:', office or 'aucun')
    vues = [i for i, d in loin.items() if d <= portee]
    print("Celui qui tient le vantail ouvert a l'ardoise à %.1f m et voit jusqu'à %.1f m, au plus large; les laitières sont à" % (ardoise, portee), ', '.join('%s m' % d for d in loin.values()), '-> il en voit %d' % len(vues))
    sys.exit(1 if sans or vues or office or ardoise > 2 else 0)
