#!/usr/bin/env python3
"""Portes et passages de la ferme: ce qu'il y a autour (consigne du client, 30 décembre 2026: « surveiller les placements »).

Usage: python3 -I portes_ferme.py [--json]     (instantané; code 1 si quelque chose est devant une porte ou dans un passage)
Pour chaque bâtiment, sa porte (`portes` dans ferme.json) et les 2 m devant elle, sur sa largeur. On y cherche TOUT, à toute
heure et en toute saison: les meubles déjà dans le jeu, ceux du plan, solides ou non, les bêtes au repos, les postes
des habitants. Puis les passages: les portillons (2 m de chaque côté) et la barrière du pré. Enfin les quatre
objets que la consigne nomme, et leur distance à la porte ou au passage le plus proche.
"""
import json
import math
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.dont_write_bytecode = True
import mesurer_ferme as MF  # noqa: E402

DEVANT = 2
JEU = os.path.normpath(os.path.join(ICI, *['..'] * 6, 'games', 'la-petite-ligne-2', 'donnees'))


def deja_la():
    """Les meubles que le jeu pose aujourd'hui: nom, rectangle."""
    out = []
    for o in MF.MV.lire(JEU, 'lieux', 'aubrune', 'carte.json')['objects']:
        t = MF.MV.lire(JEU, 'commun', 'meubles', o['type'] + '.json')['size']
        w, h = (t['h'], t['w']) if o.get('rotation', 0) % 2 else (t['w'], t['h'])
        out.append((o['id'], (o['x'] - w / 2, o['y'] - h / 2, o['x'] + w / 2, o['y'] + h / 2)))
    return out


def du_plan(version):
    out = []
    for e in MF.elements(version):
        x, y, w, h = MF.boite(e, 0)
        out.append((e['id'], (x, y, x + w, y + h)))
    postes = MF.MV.lire(ICI, 'fiches.json')['points']
    return out + [('le poste de %s (%s)' % (p['qui'], p['id']), (p['x'] - 0.25, p['y'] - 0.25, p['x'] + 0.25, p['y'] + 0.25)) for p in postes if p['tranche'] <= version]


def croise(a, b):
    return a[0] < b[2] - 0.01 and b[0] < a[2] - 0.01 and a[1] < b[3] - 0.01 and b[1] < a[3] - 0.01


def devant(p):
    (x, y), (vx, vy), l = (p['x'], p['y']), p['vers'], p['large']
    if vy:
        return (x - l, min(y, y + DEVANT * vy), x + l, max(y, y + DEVANT * vy))
    return (min(x, x + DEVANT * vx), y - l, max(x, x + DEVANT * vx), y + l)


def passages(version):
    """Les endroits où l'on passe sans porte: nom, rectangle, ce qui en fait partie."""
    els = MF.elements(version)
    out = [(e['id'], (e['x'] - DEVANT - 0.5, e['y'] - 0.5, e['x'] + DEVANT + 0.5, e['y'] + 0.5), {e['id']}) for e in els if e['type'] == 'portillon-de-jardin']
    b = next((e for e in els if e['id'] == 'barriere-fermee'), None)
    if b:
        out.append(('la barrière du pré', (b['x'] - DEVANT - 0.5, b['y'] - 2, b['x'] + DEVANT + 0.5, b['y'] + 2), {'barriere-fermee', 'barriere-ouverte'}))
    return out


def ecart(a, b):
    return math.hypot(max(a[0] - b[2], b[0] - a[2], 0), max(a[1] - b[3], b[1] - a[3], 0))


def releve(version=3):
    choses = deja_la() + du_plan(version)
    portes = [dict(p, devant=[n for n, r in choses if croise(devant(p), r)]) for p in MF.FERME['portes'] if p.get('tranche', 1) <= version]
    voies = [{'nom': n, 'devant': [c for c, r in choses if c not in siens and croise(z, r)]} for n, z, siens in passages(version)]
    zones = [(p['nom'], devant(p)) for p in portes] + [(n, z) for n, z, _ in passages(version)]
    betes = {e['id'] for e in MF.elements(version) if MF.FERME['fiches_neuves'].get(e['type'], {}).get('famille') == 'bete'}
    nommes = []
    for n, r in du_plan(version):
        if n in betes or n.startswith(('auge', 'tas-de-fumier', 'quai-aux')):
            d, ou = min((ecart(r, z), nom) for nom, z in zones)
            nommes.append({'id': n, 'bete': n in betes, 'metres': round(d, 1), 'de': ou})
    return {'portes': portes, 'passages': voies, 'nommes': nommes}


if __name__ == '__main__':
    r = releve()
    for p in r['portes'] + r['passages']:
        print('%-24s %s' % (p['nom'], ', '.join(p['devant']) or 'rien'))
    for n in sorted(r['nommes'], key=lambda n: n['metres']):
        print('%-24s à %4.1f m de la zone libre de: %s' % (n['id'], n['metres'], n['de']))
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'portes.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(r, f, ensure_ascii=False, indent=1)
            f.write('\n')
    sys.exit(1 if any(p['devant'] for p in r['portes'] + r['passages']) else 0)
