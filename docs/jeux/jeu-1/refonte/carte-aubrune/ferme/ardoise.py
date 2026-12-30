#!/usr/bin/env python3
"""L'ordre du soir, à l'ardoise: tire l'ordre d'abord, écrit la phrase ensuite.

Usage: python3 -I ardoise.py     (vingt secondes; code 1 si un tirage n'a pas une solution et une seule)
Chaque soir, le jeu tire trois choses: l'ordre des quatre laitières (24), celle qui porte le ruban (4), celle qui
est couchée (4): 384 soirs. La phrase se choisit parmi des modèles; un modèle n'est gardé que si, ce soir-là:
- lu avec le ruban et la vache couchée sous les yeux, il ne laisse qu'un ordre possible, le bon;
- lu seul, sans voir le pré, il en laisse au moins six: celui qui tient la barrière a besoin de l'autre;
- vu du pré, sans la phrase, rien ne dit l'ordre: celui qui voit les vaches a besoin de lui.
Le jeu portera la même règle; ce fichier en est l'épreuve, pas le code.
"""
import itertools
import sys

VACHES = ('Duchesse', 'Réglisse', 'Biscotte', 'Lune')
RUBAN, COUCHEE = 'celle au ruban', 'celle qui est couchée'
ORDRES = list(itertools.permutations(VACHES))
RANGS = ('la première', 'la deuxième', 'la troisième', 'la dernière')


def qui(nom, ruban, couchee):
    return {RUBAN: ruban, COUCHEE: couchee}.get(nom, nom)


def vrai(regle, ordre, ruban, couchee):
    sorte, a, b = regle
    i = ordre.index(qui(a, ruban, couchee))
    if sorte == 'rang':
        return i == b
    j = ordre.index(qui(b, ruban, couchee))
    return j == i + 1 if sorte == 'suivie' else i < j


def dire(regle):
    sorte, a, b = regle
    if sorte == 'rang':
        return '%s: %s' % (RANGS[b], a)
    return '%s juste avant %s' % (a, b) if sorte == 'suivie' else '%s avant %s' % (a, b)


def solutions(phrase, ruban, couchee):
    return [o for o in ORDRES if all(vrai(r, o, ruban, couchee) for r in phrase)]


def lus_seuls(phrase):
    """Les ordres encore possibles pour qui lit sans rien voir du pré."""
    return {o for r in VACHES for c in VACHES for o in solutions(phrase, r, c)}


NOMS = VACHES + (RUBAN, COUCHEE)
REGLES = [('rang', a, k) for a in NOMS for k in range(4)] + [(s, a, b) for s in ('suivie', 'avant') for a in NOMS for b in NOMS if a != b]


def phrases():
    """Trois règles, dont l'une parle du ruban et une autre de la vache couchée."""
    avec = lambda n: [r for r in REGLES if n in r]
    return {tuple(sorted({a, b, c}, key=str)) for a in avec(RUBAN) for b in avec(COUCHEE) for c in REGLES if len({a, b, c}) == 3}


def table():
    """Pour chaque soir, les phrases permises."""
    bonnes = [p for p in phrases() if len(lus_seuls(p)) >= 6]
    out = {}
    for ruban in VACHES:
        for couchee in VACHES:
            for p in bonnes:
                s = solutions(p, ruban, couchee)
                if len(s) == 1:
                    out.setdefault((s[0], ruban, couchee), []).append(p)
    return out


if __name__ == '__main__':
    t = table()
    soirs = [(o, r, c) for o in ORDRES for r in VACHES for c in VACHES]
    sans = [s for s in soirs if not t.get(s)]
    print('%d soirs, %d sans phrase; de %d à %d phrases par soir' % (len(soirs), len(sans), min(len(t.get(s, [])) for s in soirs), max(len(t.get(s, [])) for s in soirs)))
    for o, r, c in (soirs[0], soirs[150], soirs[383]):
        p = min(t[(o, r, c)], key=lambda q: (sum(len(dire(x)) for x in q), str(q)))
        print('Ruban à %s, %s couchée: « %s. » Ordre: %s' % (r, c, '; '.join(map(dire, p)), ', '.join(o)))
    sys.exit(1 if sans else 0)
