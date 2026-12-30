#!/usr/bin/env python3
"""Contrôle le plan de la ferme, version par version.

Usage: python3 -I controler_ferme.py [autre.json]     (code 1 s'il y a une faute)
Ce qui est refusé:
- un objet dans l'eau, un mur, un chemin, un arbre semé ou un autre objet présent en même temps;
- un pré qui ne ferme pas, une barrière absente, un vantail hors de son gond;
- une bête libre au pré, barrière ouverte, hors du passage; une barrière fermée au moment du passage;
- une vache à traire sans flanc, un poteau devant une entrée, un siège de traite hors du toit;
- une bête sans eau à portée: attachée, à l'étable, ou libre dans un pré sans point d'eau;
- un banc, un habitant ou un piquet dont l'objet n'est pas dans l'écran (18 m sur 13,2 m), à toute saison et à
  toute heure où l'on s'y tient, à plus de 45 degrés du regard, ou caché derrière une haie; un panneau de dos;
- deux robes pareilles au troupeau; un chiffre du dessin que le plan ne tient pas.
Durci en version 4:
- un objet devant une porte (2 m sur 2 m), sur le trajet des laitières, ou haut dans le couloir de vol des ruches; des
  ruches tournées vers une haie ou un arbre;
- un portillon bouché, à l'étape 1 ou 2; une étable loin de la grange; des ruches à moins de 10 m d'un chemin;
- une bête libre ailleurs que dans le pré clos ou à l'étable, une laitière hors du pré le jour; deux bêtes, un même lien; une bête attachée sans piquet posé, deux cordes qui
  se croisent, un objet où la corde s'enroule;
- une heure qui n'est pas dans la table `horaires`, un habitant ou un texte qui dit autre chose;
- plus de 45 % d'écrans sans rien à faire, sans compter fourrage, sièges ni gestes répétés, à midi, en toute saison;
- (version 5) une chose que l'on n'atteint pas à pied, un objet dans l'ouverture ou devant une stalle, un portillon hors
  de l'axe, une ardoise trop loin, un identifiant en double, un meuble solide dont la récolte disparaît.
Éprouvé par `eprouver_ferme.py`: chaque règle voit sa faute.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import mesurer_ferme as MF  # noqa: E402

if len(sys.argv) > 1:
    MF.FERME.clear()
    MF.FERME.update(MF.MV.lire(sys.argv[1]))

MV, F = MF.MV, MF.FERME
LARGEURS = {'route': 5, 'rue': 4, 'chemin': 3}
BETES = {k for k, f in F['fiches_neuves'].items() if f.get('famille') == 'bete'}
SOUS_LE_TOIT = BETES | {'tabouret-de-ferme', 'abreuvoir-de-pierre'}
QUARTS = range(0, 1440, 15)
fautes = []


def faute(version, texte):
    fautes.append('%s: %s' % (version, texte))


def rect(e):
    x, y, w, h = MF.boite(e, 0)
    return x, y, x + w, y + h


def croise(a, b, j=0.01):
    return a[0] < b[2] - j and b[0] < a[2] - j and a[1] < b[3] - j and b[1] < a[3] - j


def cases(r):
    return [(x, y) for x in range(math.floor(r[0] + 0.01), math.ceil(r[2] - 0.01)) for y in range(math.floor(r[1] + 0.01), math.ceil(r[3] - 0.01))]


def au_segment(p, a, b):
    l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
    t = max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)) if l2 else 0
    return math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1]))


def au_rect(p, r):
    return math.hypot(max(r[0] - p[0], 0, p[0] - r[2]), max(r[1] - p[1], 0, p[1] - r[3]))


def ensemble(a, b):
    return any(MF.present(a, s, m) and MF.present(b, s, m) for s in MF.SAISONS for m in QUARTS)


def places(version, els, sol):
    for i, e in enumerate(els):
        b = rect(e)
        for x, y in cases(b):
            if not sol[y, x]:
                faute(version, '%s: case prise ou hors de la ferme (%d ; %d)' % (e['id'], x, y))
        for o in els[i + 1:]:
            toit = 'etable-ouverte' in (e['type'], o['type']) and {e['type'], o['type']} & SOUS_LE_TOIT
            if croise(b, rect(o)) and not toit and ensemble(e, o):
                faute(version, '%s et %s se chevauchent' % (e['id'], o['id']))
        coins = [(x, y) for x in (b[0], (b[0] + b[2]) / 2, b[2]) for y in (b[1], (b[1] + b[3]) / 2, b[3])]
        for a in MV.PLAN['aretes']:
            p, q = MV.PLAN['noeuds'][a['a']], MV.PLAN['noeuds'][a['b']]
            d = min(au_segment(c, (p['x'], p['y']), (q['x'], q['y'])) for c in coins)
            if d < LARGEURS.get(a['classe'], 2) / 2 and e['id'] != 'fin-de-la-route' and e['type'] != 'orniere':
                faute(version, '%s: sur le chemin %s (%.1f m de son axe)' % (e['id'], a['nom'], d))
        for arbre in F['arbres_semes']:
            if au_rect(arbre, b) < 0.8:
                faute(version, '%s: contre le tronc semé en (%g ; %g)' % (e['id'], *arbre))


def pre_ferme(version, els):
    """La clôture, le vantail et son gond, puis l'horaire: rien ne sort du pré hors du passage."""
    if version != 'pleine':
        return
    fermees, ouvertes = ([e for e in els if e['type'] == ty and e.get('quand') == q] for ty, q in (('barriere-de-pre', 'barriere-fermee'), ('barriere-ouverte', 'barriere-ouverte')))
    if len(fermees) != 1 or len(ouvertes) != 1:
        faute(version, 'il faut une barrière fermée et la même ouverte')
        return
    ferme, ouverte = fermees[0], ouvertes[0]
    clos = [e for e in els if e['type'] in ('cloture-de-pre', 'cloture', 'portillon-de-jardin')] + [ferme]
    mur = MF.PLEIN | ~MF.ZONE | MV.rectangles([MF.boite(e) for e in clos])
    dedans = MV.atteintes(mur, (150, 175))
    if dedans[:, 165:].any():
        faute(version, 'le pré ne ferme pas')
        return
    pans = [rect(e) for e in clos if e is not ferme and abs(e['x'] - ferme['x']) < 0.1]
    haut, bas = max((r[3] for r in pans if r[3] <= ferme['y']), default=0), min((r[1] for r in pans if r[1] >= ferme['y']), default=999)
    vantail = MF.modele('barriere-de-pre')[0][0]
    if abs(bas - haut - vantail) > 0.01:
        faute(version, "l'ouverture fait %.1f m pour un vantail de %.1f m" % (bas - haut, vantail))
    # Le bout du vantail dessiné (décalage compris) touche le gond, au bas de l'ouverture.
    dx, dy = F['fiches_neuves']['barriere-ouverte'].get('decal', [0, 0])
    a = math.radians(90 * ouverte['rotation'])
    bouts = [(ouverte['x'] + dx + k * vantail / 2 * math.cos(a), ouverte['y'] + dy - k * vantail / 2 * math.sin(a)) for k in (-1, 1)]
    if min(math.hypot(x - ferme['x'], y - bas) for x, y in bouts) > 0.1:
        faute(version, "le vantail ouvert n'est pas sur son gond")
    if croise((ferme['x'] - 0.5, haut, ferme['x'] + 0.5, bas), rect(ouverte)):
        faute(version, 'le vantail ouvert bouche le passage')
    libres = [e for e in els if e['type'] in BETES and not e.get('piquet') and dedans[math.floor(e['y']), math.floor(e['x'])]]
    for s in MF.SAISONS:
        passages = [m for m in QUARTS for e in libres if MF.present(e, s, m) != MF.present(e, s, (m - 15) % 1440)]
        for m in QUARTS:
            f, o = MF.present(ferme, s, m), MF.present(ouverte, s, m)
            pres = min((min(abs(m - q), 1440 - abs(m - q)) for q in passages), default=9999)
            if f == o:
                faute(version, 'à %d h %02d, la barrière est %s' % (m // 60, m % 60, 'à la fois ouverte et fermée' if f else 'absente'))
            if o and pres > 30 and any(MF.present(e, s, m) for e in libres):
                faute(version, 'à %d h %02d, une bête libre au pré et la barrière ouverte' % (m // 60, m % 60))
            if f and pres == 0:
                faute(version, 'à %d h %02d, les bêtes passent et la barrière est fermée' % (m // 60, m % 60))
    for e in els:
        if e.get('quand') == 'laitieres-au-pre' and not dedans[math.floor(e['y']), math.floor(e['x'])]:
            faute(version, '%s: en plein jour, elle est hors du pré' % e['id'])
    if libres and not any(dedans[math.floor(e['y']) + 1, math.floor(e['x'])] for e in els if e['type'] in ('pompe', 'abreuvoir-de-pierre', 'auge-a-remplir') and e['x'] < 160):
        faute(version, "pas de point d'eau dans le pré des bêtes libres")


def mufle(e):
    """Le bout du nez: une bête a la tête à l'ouest à la rotation 0."""
    l = 1.25 if MF.modele(e['type'])[0][0] == 3 else 0.95
    dx, dy = ((-1, 0), (0, 1), (1, 0), (0, -1))[e['rotation']]
    return e['x'] + dx * l, e['y'] + dy * l


def betes(version, els):
    eaux = [rect(e) for e in els if e['type'] in ('pompe', 'abreuvoir-de-pierre', 'auge-a-remplir')]
    toits = [e for e in els if e['type'] == 'etable-ouverte']
    for e in els:
        if e['type'] in BETES:
            nez = mufle(e)
            loin = min((au_rect(nez, r) for r in eaux), default=99)
            sous = any(rect(t)[0] <= e['x'] <= rect(t)[2] and rect(t)[1] <= e['y'] <= rect(t)[3] for t in toits)
            if e.get('piquet'):
                d = min((au_rect(e['piquet'], r) for r in eaux), default=99)
                if d > F['corde']:
                    faute(version, "%s: l'eau est à %.1f m de son piquet, la corde fait %d m" % (e['id'], d, F['corde']))
                if math.hypot(nez[0] - e['piquet'][0], nez[1] - e['piquet'][1]) > F['corde']:
                    faute(version, '%s: trop loin de son piquet' % e['id'])
            elif sous and loin > 0.8:
                faute(version, "%s: à l'étable, son mufle est à %.1f m de l'eau" % (e['id'], loin))
            if "l'auge de la pompe" in e['pourquoi'] and loin > 0.6:
                faute(version, "%s: elle boirait à %.1f m de l'auge" % (e['id'], loin))
            if sous or version == 'petite':
                minute = next(m for m in QUARTS if MF.present(e, 'winter', m))
                sol, b = MF.libre(version, 'winter', minute), rect(e)
                if e['rotation'] % 2:
                    flancs = [[(math.floor(x), y) for y in range(round(b[1]), round(b[3]))] for x in (b[0] - 0.5, b[2] + 0.5)]
                else:
                    flancs = [[(x, math.floor(y)) for x in range(round(b[0]), round(b[2]))] for y in (b[1] - 0.5, b[3] + 0.5)]
                if max(sum(bool(sol[y, x]) for x, y in f) for f in flancs) < 2:
                    faute(version, '%s: aucun flanc où se tenir pour traire' % e['id'])
                for t in toits:
                    for px, py in t.get('poteaux', []):
                        if abs(px - e['x']) < 0.38 + 0.4 and py > b[1]:
                            faute(version, "%s: un poteau barre l'entrée de sa stalle" % e['id'])
        if e['type'] == 'tabouret-de-ferme' and toits and not any(rect(t)[0] <= e['x'] <= rect(t)[2] and rect(t)[1] <= e['y'] <= rect(t)[3] for t in toits):
            faute(version, '%s: hors du toit' % e['id'])
    for t in toits:
        for px, py in t.get('poteaux', []):
            if any(rect(e)[3] > py - 1.5 and rect(t)[0] <= e['x'] <= rect(t)[2] for e in els if e['id'].endswith('-a-l-etable')):
                faute(version, "un poteau au milieu d'une allée de l'étable")
        for m in F['appuis']:
            if abs(m['y'] + m['h'] - rect(t)[1]) < 0.6 and m['x'] < t['x'] < m['x'] + m['w'] and (rect(t)[0] < m['x'] - 0.01 or rect(t)[2] > m['x'] + m['w'] + 0.01):
                faute(version, "l'étable dépasse du bâtiment où elle s'appuie")
    liens = [F['fiches_neuves'].get(e['type'], {}).get('lien') for e in els]
    for l in {l for l in liens if l and liens.count(l) > 1}:
        faute(version, 'deux bêtes portent le lien « %s »: il monterait de deux par jour' % l)
    attachees = [e for e in els if e.get('piquet')]
    for k, e in enumerate(attachees):
        q = e['piquet']
        if not F['fiches_neuves'][e['type']].get('piquet_compris') and not any(o['type'] == 'piquet-de-pature' and [o['x'], o['y']] == q for o in els):
            faute(version, "%s: son piquet n'est pas posé" % e['id'])
        for o in attachees[k + 1:]:
            if math.hypot(q[0] - o['piquet'][0], q[1] - o['piquet'][1]) < 2 * F['corde'] - 0.01:
                faute(version, '%s et %s: leurs cordes se croisent' % (e['id'], o['id']))
        for o in els:
            if o is not e and MF.emprise(o)[2] and au_rect(q, rect(o)) < F['corde'] - 0.6:
                faute(version, "%s: sa corde s'enroule autour de %s" % (e['id'], o['id']))
    robes = [(F['fiches_neuves'][e['type']]['couleur'], F['fiches_neuves'][e['type']]['tache']) for e in els if e.get('quand') == 'laitieres-au-pre']
    if len(set(robes)) != len(robes):
        faute(version, 'deux laitières ont la même robe: la rentrée se jouerait au hasard')


def passages(version, els):
    """Portes, trajet des laitières, couloir de vol."""
    solides = [e for e in els if MF.emprise(e)[2]]
    for p in F['portes']:
        (px, py), (vx, vy) = (p['x'], p['y']), p['vers']
        zone = (px - 1, py, px + 1, py + 2) if vy else (px, py - 1, px + 2, py + 1)
        for e in solides:
            if croise(zone, rect(e)):
                faute(version, '%s: devant la porte (%s)' % (e['id'], p['nom']))
    for g in els:
        if g['type'] == 'portillon-de-jardin':
            for d in (-1, 1):
                case = (g['x'] + d - 0.5, g['y'] - 0.5, g['x'] + d + 0.5, g['y'] + 0.5)
                for e in solides:
                    if e is not g and croise(case, rect(e)):
                        faute(version, '%s: bouche %s' % (e['id'], g['id']))
    mur = MF.PLEIN | ~MF.ZONE | MV.rectangles([MF.boite(e) for e in els if e['type'] in ('cloture-de-pre', 'cloture', 'portillon-de-jardin', 'barriere-de-pre')])
    pre = MV.atteintes(mur, (150, 175))
    clos = not pre[:, 165:].any()
    toits = [rect(e) for e in els if e['type'] == 'etable-ouverte']
    for e in els:
        if e['type'] in BETES and not e.get('piquet') and not any(au_rect((e['x'], e['y']), r) == 0 for r in toits) and not (clos and pre[math.floor(e['y']), math.floor(e['x'])]):
            faute(version, '%s: libre, ni close ni attachée' % e['id'])
    for r in toits:
        if not any(abs(m['y'] + m['h'] - r[1]) < 0.6 and m['x'] - 0.01 <= r[0] and r[2] <= m['x'] + m['w'] + 0.01 for m in F['appuis']):
            faute(version, "l'étable n'est pas contre la grange")
    if version == 'pleine':
        for t in F['trajets']:
            for e in solides:
                if e['type'] in BETES or e['type'] == 'barriere-de-pre':
                    continue
                b = rect(e)
                for u, w in zip(t['points'], t['points'][1:]):
                    n = max(2, int(math.hypot(w[0] - u[0], w[1] - u[1]) * 4))
                    if min(au_rect((u[0] + (w[0] - u[0]) * k / n, u[1] + (w[1] - u[1]) * k / n), b) for k in range(n + 1)) < 0.6:
                        faute(version, '%s: sur le trajet des laitières' % e['id'])
                        break
    v = F['vol']
    n = math.hypot(*v['cap'])
    cx, cy = v['cap'][0] / n, v['cap'][1] / n
    for r in els:
        if r['type'] != 'banc-de-ruches':
            continue
        loin = min(au_segment((r['x'], r['y']), *[(MV.PLAN['noeuds'][a[k]]['x'], MV.PLAN['noeuds'][a[k]]['y']) for k in 'ab']) for a in MV.PLAN['aretes'])
        if loin < 10:
            faute(version, '%s: à %.0f m d\'un chemin' % (r['id'], loin))
        if r['rotation'] != 1:
            faute(version, '%s: les entrées ne regardent plus le sud-est' % r['id'])
        for e in els:
            if e['type'] in v['bas'] or e['type'] == 'banc-de-ruches':
                continue
            for k in range(1, 4 * v['longueur'] + 1):
                if au_rect((r['x'] + cx * k / 4, r['y'] + cy * k / 4), rect(e)) < v['demi_largeur'] - 0.35:
                    faute(version, '%s: dans le couloir de vol de %s' % (e['id'], r['id']))
                    break
        for a in F['arbres_semes']:
            if any(math.hypot(r['x'] + cx * k / 4 - a[0], r['y'] + cy * k / 4 - a[1]) < 1.5 for k in range(1, 4 * v['longueur'] + 1)):
                faute(version, '%s: tournée vers un arbre' % r['id'])


def heures(version):
    """Une seule table: les conditions en sortent, les postes des habitants aussi."""
    table = {h['id']: h for h in F['horaires']}
    for nom, c in F['conditions'].items():
        if c.get('heure') and c['plages'] != [[table[h]['de'], table[h]['a']] for h in c['heure']]:
            faute(version, '%s: ses heures ne sont pas celles de la table' % nom)
    o, f = (sorted(F['conditions']['barriere-' + q]['plages']) for q in ('ouverte', 'fermee'))
    if sum((b - a) % 1440 for a, b in o + f) != 1440:
        faute(version, 'la barrière ouverte et la barrière fermée ne font pas le tour du jour')
    if not F['conditions']['laitieres-au-pre'].get('heure') or not F['conditions']['barriere-ouverte'].get('heure'):
        faute(version, 'une heure hors de la table')
    fiches = MF.MV.lire(MF.ICI, 'fiches.json')
    for qui, lignes in fiches['horaires'].items():
        for s in lignes['par']:
            if not any((h['de'], h['a']) == (s['from'], s['to']) and h['id'].startswith(qui) for h in F['horaires']):
                faute(version, "%s: %d h %02d n'est pas dans la table" % (qui, s['from'] // 60, s['from'] % 60))


def vides(version):
    for s in MF.SAISONS:
        sol = MF.libre(version, s)
        v = MF.part(MF.cadre(sol, MF.buts(version, s, MF.MIDI, MF.FOURRAGE + MF.repetes(), False), 14, 10.28), sol)
        if v > 45:
            faute(version, "%s: %s %% d'écrans sans rien à faire (45 au plus)" % (MF.NOMS[s], v))


def a_pied(version, els):
    """Chaque chose avec laquelle on agit se touche à pied, l'ouverture fait 4 m, les stalles sont libres."""
    for s, m in (('spring', 720), ('winter', 1260)):
        sol = MF.libre(version, s, m)
        for e in els:
            if e.get('etape', 1) > 1 or not MF.present(e, s, m) or e['type'] in ('cloture-de-pre', 'cloture', 'noisetier-en-haie', 'barriere-de-pre', 'barriere-ouverte', 'etable-ouverte'):
                continue
            pris = set(cases(rect(e)))
            autour = {(x + i, y + j) for x, y in pris for i, j in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))}
            if not any(sol[y, x] for x, y in autour):
                faute(version, "%s: on ne l'atteint pas à pied" % e['id'])
    if version != 'pleine':
        return
    solides = [e for e in els if MF.emprise(e)[2]]
    ferme = next((e for e in els if e['type'] == 'barriere-de-pre'), None)
    for e in solides:
        if ferme and e is not ferme and croise((ferme['x'] - 1.5, ferme['y'] - 2, ferme['x'] + 1.5, ferme['y'] + 2), rect(e)) and e.get('quand') != 'barriere-fermee':
            faute(version, "%s: dans l'ouverture de la barrière" % e['id'])
    for v in els:
        if v['id'].endswith('-a-l-etable'):
            for e in solides:
                if e is not v and croise((v['x'] - 0.5, v['y'] + 1.5, v['x'] + 0.5, v['y'] + 5), rect(e)):
                    faute(version, "%s: devant l'entrée de la stalle de %s" % (e['id'], v['id']))
    pans = [e for e in els if e['type'] in ('cloture-de-pre', 'cloture')]
    for g in els:
        if g['type'] == 'portillon-de-jardin' and not (g['rotation'] % 2 == 1 and sum(p['rotation'] % 2 == 1 and p['x'] == g['x'] and abs(abs(p['y'] - g['y']) - MF.modele(p['type'])[0][0] / 2 - 0.5) < 0.01 for p in pans) >= 1):
            faute(version, "%s: n'est pas dans l'axe de sa clôture" % g['id'])
        if g['type'] == 'ardoise-du-troupeau' and ferme and au_rect((g['x'], g['y']), rect(ferme)) > 1.5:
            faute(version, "l'ardoise est trop loin de la barrière pour qui la tient")
    ids = [e['id'] for e in F['elements']]
    for i in {i for i in ids if ids.count(i) > 1}:
        faute(version, 'identifiant en double: %s' % i)


def recoltes(version, els):
    """Un meuble solide ne porte pas une récolte qui disparaît et repousse: la case resterait pleine, et vide à l'œil."""
    fiches = MF.MV.lire(MF.ICI, 'fiches.json')['fichiers']
    lire = lambda q, i: next((f['contenu'] for k, f in fiches.items() if k.endswith('/%s/%s.json' % (q, i))), None) or {'meubles': MF.FICHES, 'ressources': MF.RESSOURCES}[q].get(i)
    for t in {e['type'] for e in els}:
        m = lire('meubles', t)
        if m is None:
            faute(version, '%s: aucune fiche' % t)
            continue
        for b in m['bricks']:
            r = lire('ressources', b['resource']) if b['brick'] == 'harvest' else None
            if m['solid'] and r and r['respawnDays'] and (r['after'] == 'gone' or t in F.get('epreuve_disparait', [])):
                faute(version, '%s: solide, et sa récolte disparaît' % t)


def vues(version, els):
    par = {e['id']: e for e in els}
    legende, codes = MV.sols()
    eau = [(x + 0.5, y + 0.5) for y in range(130, 160) for x in range(125, 340) if codes[y, x] == legende.index('eau')]
    haies = [rect(e) for e in els if e['type'] == 'noisetier-en-haie']

    def voit(e, pts):
        dx, dy = ((0, 1), (1, 0), (0, -1), (-1, 0))[e['rotation']]
        for x, y in pts:
            vx, vy = x - e['x'], y - e['y']
            devant = vx * dx + vy * dy >= math.hypot(vx, vy) * 0.7
            cache = any(au_rect((e['x'] + vx * k / 20, e['y'] + vy * k / 20), h) == 0 for h in haies for k in range(1, 20))
            if devant and not cache and MF.dans_le_cadre(e['x'], e['y'], x, y, MV.LARGE, MV.PROFOND):
                return True
        return False
    for e in els:
        if e.get('face') and not voit(e, [e['face']]):
            faute(version, '%s: tourne le dos à qui doit le lire' % e['id'])
        r = e.get('regarde')
        if e['type'] == 'banc-de-ferme' and not r:
            faute(version, '%s: ne dit pas ce que regarde ce banc' % e['id'])
        if not r:
            continue
        if r not in par and r not in ('eau', 'labour'):
            faute(version, '%s: regarde « %s », absent de cette version' % (e['id'], r))
            continue
        pts = eau if r == 'eau' else [(x + 0.5, y + 0.5) for x in range(214, 262) for y in range(164, 190)] if r == 'labour' else [(par[r]['x'], par[r]['y'])]
        if not voit(e, pts):
            faute(version, "%s: ne voit pas « %s » dans l'écran, droit devant" % (e['id'], r))
        vide = [(s, m) for s in MF.SAISONS for m in QUARTS if r in par and (MF.rare(par[r]) or not MF.present(par[r], s, m))]
        if vide:
            faute(version, '%s: « %s » manque une partie de l\'année ou du jour' % (e['id'], r))
    if version == 'pleine':
        for h in F['habitants']:
            o = par.get(h['objet'])
            if o is None or not MF.dans_le_cadre(h['x'], h['y'], o['x'], o['y'], MV.LARGE, MV.PROFOND):
                faute(version, '%s: %s, sans %s' % (h['qui'], h['quoi'], h['objet']))
            elif au_rect((h['x'], h['y']), rect(o)) > (8 if h['objet'] == 'croix' else 1.5):
                faute(version, '%s est trop loin de %s' % (h['qui'], h['objet']))
            if h['qui'] == 'Margot' and (h['y'] - o['y']) * (159 - o['y']) > 0:
                faute(version, 'Margot est du côté des clients')
            if h.get('siege') and (h['siege'] not in par or (par[h['siege']]['x'], par[h['siege']]['y']) != (h['x'], h['y'])):
                faute(version, "%s n'est pas sur son siège" % h['qui'])
    file = sorted((e for e in els if e['type'] == 'piquet-a-ruban'), key=lambda e: e['x'])
    for a, b in zip(file, file[1:]):
        if not MF.dans_le_cadre(a['x'], a['y'], b['x'], b['y'], MV.LARGE, MV.PROFOND):
            faute(version, 'de %s on ne voit pas %s' % (a['id'], b['id']))
    if file and au_rect((file[0]['x'], file[0]['y']), (192, 153, 206, 169)) > 4:
        faute(version, 'la file des piquets ne ramène pas à la cour')


def chiffres():
    """Les nombres écrits sous le dessin."""
    els = MF.elements('pleine')
    n = lambda t: sum(e['type'] == t for e in els)
    dit = {l['id']: l['dit'] for l in F['lieux']}
    for ident, mot, compte in (('champs', 'Six piquets', n('piquet-a-ruban') == 6), ('champs', 'Trois ornières', n('orniere') == 3), ('rucher', 'Six ruches', n('banc-de-ruches') == 2),
                               ('pre-bas', 'Deux génisses', n('noisette') + n('paquerette') == 2), ('pre-bas', 'deux vaches sans lait', n('marquise') + n('grisette') == 2),
                               ('rive', 'Deux bancs', sum(e['type'] == 'banc-de-ferme' and e['regarde'] == 'eau' and e['x'] > 240 for e in els) == 2),
                               ('rive', 'Trois saules', n('saule-tetard') == 3), ('cloture', 'Trois portillons', n('portillon-de-jardin') == 3), ('etable', 'deux lanternes', n('lanterne-de-quai') == 8),
                               ('cour', 'un banc', sum(e['lieu'] == 'cour' and e['type'] == 'banc-de-ferme' for e in els) == 1),
                               ('pre', 'Quatre laitières', sum(e.get('quand') == 'laitieres-au-pre' for e in els) == 4)):
        if mot not in dit[ident] or not compte:
            faute('pleine', 'le dessin dit « %s », le plan non' % mot)


for v in ('petite', 'pleine'):
    LISTE = MF.elements(v, 9)
    places(v, LISTE, MF.libre('avant'))
    pre_ferme(v, LISTE)
    betes(v, LISTE)
    vues(v, LISTE)
    passages(v, LISTE)
    if v == 'pleine':
        chiffres()
        heures(v)
        vides(v)
    a_pied(v, [e for e in LISTE])
    recoltes(v, LISTE)
    print('%s: %d éléments' % (v, len(LISTE)))
print('%d faute(s)' % len(set(fautes)))
print('\n'.join(sorted(set(fautes))))
sys.exit(1 if fautes else 0)
