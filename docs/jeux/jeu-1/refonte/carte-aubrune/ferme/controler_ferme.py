#!/usr/bin/env python3
"""Contrôle le plan de la ferme, tranche par tranche: chacune se livre seule, chacune doit tenir seule.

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
- un grand vide sans décision écrite, ou une décision qui ne tombe plus dans aucun vide;
- (version 5) une chose que l'on n'atteint pas à pied, un objet dans l'ouverture ou devant une stalle, un portillon hors
  de l'axe, un identifiant en double, un meuble solide dont la récolte disparaît;
- (version 8) des laitières qui arrivent après l'ouverture de la traite, ou passent la barrière fermée (`marche_ferme.py`);
  une décision qui cite un objet hors de son vide, ou dit « rien n'y mène » au bord d'un chemin; la ferme sans Delmas à
  l'heure de la tournée;
- (version 7) un poste d'habitant sur un chemin ou contre un soin; une raison d'être fausse (ombre, piquet sans clôture, pan
  isolé); un fumier près d'un point d'eau ou au vent de lui; plus de 1,6 m libre au bout du vantail ouvert; un trajet hors
  du chemin; un indice de l'ardoise qu'une bête porte déjà;
- (version 6) une tranche qui a besoin d'une fiche ou d'un objet livré plus tard; une ornière hors d'un chemin; un linge à
  l'ombre; un soin qui ne se voit pas, ou qui passe par la brique « feed »; celui qui tient la barrière sans l'ardoise à
  portée; une vache sans préférence, ou deux qui ont la même; un identifiant de soin inconnu du panier.
Éprouvé par `eprouver_ferme.py`: chaque règle voit sa faute.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import marche_ferme  # noqa: E402
import portes_ferme  # noqa: E402
import mesurer_ferme as MF  # noqa: E402

if len(sys.argv) > 1:
    MF.FERME.clear()
    MF.FERME.update(MF.MV.lire(sys.argv[1]))

MV, F = MF.MV, MF.FERME
LARGEURS = {'route': 5, 'rue': 4, 'chemin': 3}
BETES = {k for k, f in F['fiches_neuves'].items() if f.get('famille') == 'bete'}
SOUS_LE_TOIT = BETES | {'tabouret-de-ferme', 'abreuvoir-de-pierre', 'lanterne-de-quai'}
QUARTS = range(0, 1440, 15)
fautes = []


def faute(version, texte):
    fautes.append('tranche %d: %s' % (version, texte))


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
            if d < LARGEURS.get(a['classe'], 2) / 2 and not e.get('sur_le_chemin') and e['type'] != 'orniere':
                faute(version, '%s: sur le chemin %s (%.1f m de son axe)' % (e['id'], a['nom'], d))
        for arbre in F['arbres_semes']:
            if au_rect(arbre, b) < 0.8:
                faute(version, '%s: contre le tronc semé en (%g ; %g)' % (e['id'], *arbre))


def pre_ferme(version, els):
    """La clôture, le vantail et son gond, puis l'horaire: rien ne sort du pré hors du passage."""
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
    # Le bout du vantail dessiné (décalage compris) touche le gond, au haut de l'ouverture.
    dx, dy = F['fiches_neuves']['barriere-ouverte'].get('decal', [0, 0])
    a = math.radians(90 * ouverte['rotation'])
    bouts = [(ouverte['x'] + dx + k * vantail / 2 * math.cos(a), ouverte['y'] + dy - k * vantail / 2 * math.sin(a)) for k in (-1, 1)]
    if min(math.hypot(x - ferme['x'], y - haut) for x, y in bouts) > 0.1:
        faute(version, "le vantail ouvert n'est pas sur son gond")
    if croise((ferme['x'] - 0.5, haut, ferme['x'] + 0.5, bas), rect(ouverte)):
        faute(version, 'le vantail ouvert bouche le passage')
    libres = [e for e in els if e['type'] in BETES and not e.get('piquet') and dedans[math.floor(e['y']), math.floor(e['x'])]]
    for s in MF.SAISONS:
        passages = [m for m in QUARTS for e in libres if MF.present(e, s, m) != MF.present(e, s, (m - 15) % 1440)]
        table = {h['id']: h for h in F['horaires']}
        for d, a in ((table['pre']['a'], table['pre']['a'] + marche_ferme.marche(F)['derniere_a_la_barriere_min']), (table['etable']['a'], table['pre']['de'])):
            passages += [m for m in QUARTS if d <= m <= a]  # elles marchent, Paulin ou le duo avec elles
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
    """Le bout du nez: une bête regarde le sud à la rotation 0, comme une façade."""
    l = 1.4 if MF.modele(e['type'])[0][1] == 3 else 1.0
    dx, dy = ((0, 1), (1, 0), (0, -1), (-1, 0))[e['rotation']]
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
            if sous:
                minute = next(m for m in QUARTS if MF.present(e, 'winter', m))
                sol, b = MF.libre(version, 'winter', minute), rect(e)
                if e['rotation'] % 2 == 0:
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
    liens = [F['fiches_neuves'].get(e['type'], {}).get('lien') for e in els if not F['fiches_neuves'].get(e['type'], {}).get('meme')]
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
    autour = portes_ferme.releve(version)
    for p in autour['portes']:
        for q in p['devant']:
            faute(version, '%s: devant la porte (%s)' % (q, p['nom']))
    for p in autour['passages']:
        for q in p['devant']:
            faute(version, '%s: dans le passage (%s)' % (q, p['nom']))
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
    if True:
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
    # Paulin est à la barrière avant qu'elle s'ouvre: le chemin depuis son poste d'avant, à 1,4 m par seconde.
    lieux = {p['id']: (p['x'], p['y']) for p in MF.MV.lire(MF.ICI, 'fiches.json')['points']}
    flanc = next((e['x'], e['y']) for e in F['elements'] if e['id'] == 'tabouret-de-traite')
    for ici, passage, avant in (('paulin-barriere-matin', 'passage-du-matin', flanc), ('paulin-barriere', 'passage-du-soir', lieux['paulin-au-labour'])):
        but = lieux['paulin-a-la-barriere']
        minutes = (abs(avant[0] - but[0]) + 0.42 * abs(avant[1] - but[1])) / 1.4 * 60 / 125
        if table[ici]['de'] + minutes > table[passage]['de'] or table[ici]['a'] < table[passage]['a']:
            faute(version, "%s: la barrière s'ouvre ou se ferme sans Paulin" % passage)
    fiches = MF.MV.lire(MF.ICI, 'fiches.json')
    for qui, lignes in fiches['horaires'].items():
        for s in lignes.get('brume', []) + lignes['par'] + [x for x in lignes.get('soir', {}).get('par', []) if x['at'].get('point') != 'pl']:
            if not any((h['de'], h['a']) == (s['from'], s['to']) and h['id'].startswith(qui) for h in F['horaires']):
                faute(version, "%s: %d h %02d n'est pas dans la table" % (qui, s['from'] // 60, s['from'] % 60))


def vides(version):
    r = MF.mesurer(version)[0]['spring']['rien_a_faire']['grands_vides']
    for g in r:
        if g['m2'] >= 100 and not g['decision']:
            faute(version, 'un vide de %d m² autour de (%d ; %d), sans décision écrite' % (g['m2'], *g['centre']))
    for g in r:
        d = next((d for d in F['vides'] if d['nom'] == g['nom']), {})
        par = {e['id']: e for e in MF.elements(version)}
        for i in d.get('cite', []):
            e, b = par.get(i), g['boite']
            if e is None or not (b[0] <= e['x'] <= b[2] and b[1] <= e['y'] <= b[3]):
                faute(version, 'la décision « %s » cite %s, qui n\'est pas dans ce vide' % (g['nom'], i))
        if d and g['au_chemin'] < 1.5 and any(m in d['decision'] for m in ('aucun chemin', "rien n'y mène")):
            faute(version, 'la décision « %s » dit que rien n\'y mène, à %.1f m d\'un chemin' % (g['nom'], g['au_chemin']))
    for d in F['vides']:
        if version in d['tranches'] and d['nom'] not in [g['nom'] for g in r]:
            faute(version, 'la décision « %s » ne tombe dans aucun des cinq plus grands vides' % d['nom'])


SOLEIL = ((390, 80, 14), (540, 115, 36), (780, 180, 58), (1020, 245, 32), (1170, 280, 12))  # src/rendu/reglages.ts: minute, azimut, hauteur


def tournee(version):
    """La marche tient dans l'horaire, et les Delmas sont là quand le duo y est."""
    m, h = marche_ferme.marche(F), {x['id']: x for x in F['horaires']}
    depart = h['pre']['a']
    premiere = min(b['stalle'] for b in m['betes']) * 60 / 125
    if depart + premiere > h['etable']['de'] or depart + m['minutes_de_jeu'] > h['etable']['de'] + 5:
        faute(version, "les vaches ne sont pas à leur stalle quand la traite s'ouvre")
    p = h['passage-du-soir']
    if p['de'] > depart or p['a'] < depart + m['derniere_a_la_barriere_min']:
        faute(version, 'la barrière est fermée quand les vaches y arrivent')
    if h['etable']['a'] + m['matin_secondes'] * 60 / 125 > h['pre']['de']:
        faute(version, 'le matin, elles ne sont pas encore au pré quand on les y nourrit')
    fiches = MF.MV.lire(MF.ICI, 'fiches.json')
    points = {q['id']: q for q in fiches['points']}
    for qui, l in fiches['horaires'].items():
        lignes = l['par'] + l.get('soir', {}).get('par', [])
        la = [x for x in lignes if x['from'] <= depart < x['to'] and ('seat' in x['at'] or x['at']['point'] in points)]
        if not any('seat' in x['at'] or points[x['at']['point']]['x'] < MF.EST for x in la):
            faute(version, "%s n'est pas sur le chemin du duo à l'heure de la tournée" % qui)


def soleil(version, els):
    """Ce qui doit sécher est au soleil: ni l'ombre d'un arbre semé (5 m, houppier de 2 m), ni celle d'un mur (7 m) ne l'atteint."""
    for e in els:
        if e['id'] not in F['soleil']['elements']:
            continue
        b = rect(e)
        for m in range(F['soleil']['de'], F['soleil']['a'] + 1, 30):
            p, q = next((p, q) for p, q in zip(SOLEIL, SOLEIL[1:]) if p[0] <= m <= q[0])
            t = (m - p[0]) / (q[0] - p[0])
            az, el = (math.radians(p[k] + (q[k] - p[k]) * t) for k in (1, 2))
            dx, dy = -math.sin(az), math.cos(az)  # l'ombre part à l'opposé du soleil
            for nom, h, pts, large in [('un arbre', 5, [a], 2) for a in F['arbres_semes']] + [('la grange', 7, [(x, y) for x in range(a['x'], a['x'] + a['w'] + 1) for y in range(a['y'], a['y'] + a['h'] + 1)], 0.5) for a in F['appuis']]:
                l = h / math.tan(el)
                if any(au_rect((x + dx * l * k / 12, y + dy * l * k / 12), b) < large for x, y in pts for k in range(13)):
                    faute(version, "%s: à l'ombre de %s à %d h" % (e['id'], nom, m // 60))
                    break


def chemins_et_soins(version, els):
    axes = [[(MV.PLAN['noeuds'][a[k]]['x'], MV.PLAN['noeuds'][a[k]]['y']) for k in 'ab'] + [LARGEURS.get(a['classe'], 2) / 2] for a in MV.PLAN['aretes']]
    noeuds = [(n['x'], n['y']) for n in MV.PLAN['noeuds'].values()]
    fiches = MF.MV.lire(MF.ICI, 'fiches.json')
    par = {k: f for k, f in fiches['fichiers'].items()}
    posables = {k.split('/')[-1][:-5]: f for k, f in par.items() if '/meubles/' in k}
    comptes = {b['count'] for t in {e['type'] for e in els} if t in posables for b in posables[t]['contenu']['bricks'] if b['brick'] == 'care'}
    for e in els:
        if e['type'] == 'orniere':
            p = (e['x'], e['y'])
            if min(au_segment(p, a, b) - l for a, b, l in axes) > 0:
                faute(version, '%s: hors du chemin' % e['id'])
            elif min(math.hypot(p[0] - x, p[1] - y) for x, y in noeuds) > 4:
                faute(version, '%s: la charrette ne tourne pas là' % e['id'])
        f = posables.get(e['type'])
        if f and f['tranche'] > e['tranche']:
            faute(version, '%s: sa fiche arrive à la tranche %d' % (e['id'], f['tranche']))
        if f:
            m = fiches['modeles'].get(f['contenu']['model'])
            if m and m['tranche'] > e['tranche']:
                faute(version, '%s: son modèle arrive à la tranche %d' % (e['id'], m['tranche']))
            for b in f['contenu']['bricks']:
                if b['brick'] == 'care' and not (b['before'] and all(k in b['texts'] for k in ('done', 'already'))):
                    faute(version, '%s: un soin qui ne se voit pas' % e['id'])
                if b['brick'] == 'feed' and F['fiches_neuves'].get(e['type'], {}).get('famille') != 'bete' and b['bond'] not in ('mesanges', 'pigeons-du-toit'):
                    faute(version, '%s: un soin par la brique qui nourrit' % e['id'])
                if b['brick'] == 'harvest' and (r := par.get('donnees/commun/ressources/%s.json' % b['resource'])) and r['tranche'] > e['tranche']:
                    faute(version, '%s: sa récolte arrive à la tranche %d' % (e['id'], r['tranche']))
                if b['brick'] == 'harvest' and r and not r['contenu']['loot']:
                    faute(version, '%s: un geste sans objet ni image' % e['id'])
    if True:
        dits = {c['equals'] for k, f in par.items() if '-panier-' in k and f['tranche'] <= version for c in f['contenu']['when'] if c.get('key') == 'rue.soin.favori'}
        for c in comptes ^ dits:
            faute(version, 'le soin « %s » et les paniers ne se répondent pas' % c)
    gouts = {t: tuple(f['contenu']['bricks'][0].get('favourite', ())) for t, f in posables.items() if t in {e['type'] for e in els if e.get('quand') == 'laitieres-au-pre'}}
    if any(not g for g in gouts.values()) or len({x for g in gouts.values() for x in g}) != sum(len(g) for g in gouts.values()):
        faute(version, 'chaque laitière a sa préférence, et pas celle d\'une autre')
    postes(version, els, axes, posables, fiches)
    raisons(version, els)
    ouverte = next((e for e in els if e.get('quand') == 'barriere-ouverte'), None)
    ardoise = next((e for e in els if e['type'] == 'ardoise-du-troupeau'), None)
    if ardoise and ouverte:
        t = F['tenue']
        dx, dy = F['fiches_neuves']['barriere-ouverte']['decal']
        bout = (ouverte['x'] + dx + MF.modele('barriere-ouverte')[0][0] / 2, ouverte['y'] + dy)
        if math.hypot(t['x'] - bout[0], t['y'] - bout[1]) > 1.5:
            faute(version, 'celui qui tient n\'est pas au bout du vantail ouvert')
        if math.hypot(t['x'] - ardoise['x'], t['y'] - ardoise['y']) > 2:
            faute(version, 'celui qui tient ne peut pas lire l\'ardoise')
        if not MF.libre(version, 'winter', MF.MIDI)[math.floor(t['y']), math.floor(t['x'])]:
            faute(version, 'celui qui tient est sur une case prise')


def postes(version, els, axes, posables, fiches):
    """Un habitant ne se tient ni sur un chemin, ni contre ce que le duo doit soigner."""
    soins = [e for e in els if e['type'] in posables and any(b['brick'] == 'care' for b in posables[e['type']]['contenu']['bricks'])]
    for p in fiches['points']:
        if p['tranche'] > version:
            continue
        q = (p['x'], p['y'])
        if min(au_segment(q, a, b) - l for a, b, l in axes) < 0:
            faute(version, '%s: le poste de %s est sur un chemin' % (p['id'], p['qui']))
        for e in soins:
            if math.hypot(q[0] - e['x'], q[1] - e['y']) < 1.5:
                faute(version, '%s: à moins de 1,5 m de %s' % (p['id'], e['id']))
    noms = {p['id'] for p in fiches['points'] if p['tranche'] <= version}
    for qui, l in fiches['horaires'].items():
        for h in l['par']:
            if 'point' in h['at'] and h['at']['point'] not in noms:
                faute(version, '%s: posté sur un nœud de chemin (%s)' % (qui, h['at']['point']))


def raisons(version, els):
    """Ce que la raison d'être affirme se vérifie: ombre, eau, vent, clôture, passage."""
    n = F['noyer']
    for e in els:
        if "à l'ombre" in e['pourquoi'] and min([math.hypot(e['x'] - n['x'], e['y'] - n['y']) - n['houppier']] + [math.hypot(e['x'] - x, e['y'] - y) - 2 for x, y in F['arbres_semes']]) > 0:
            faute(version, "%s: dit à l'ombre, et n'est sous aucun houppier" % e['id'])
        if e['type'] == 'cloture-a-relier' and not any(o['type'] in ('cloture', 'cloture-de-pre') and au_rect((e['x'], e['y']), rect(o)) < 1 for o in els):
            faute(version, '%s: un piquet sans clôture' % e['id'])
        if e['type'] in ('cloture', 'cloture-de-pre') and not any(o is not e and o['type'] in ('cloture', 'cloture-de-pre', 'barriere-de-pre', 'portillon-de-jardin') and croise((rect(e)[0] - 0.6, rect(e)[1] - 0.6, rect(e)[2] + 0.6, rect(e)[3] + 0.6), rect(o)) for o in els):
            faute(version, '%s: un pan de clôture isolé' % e['id'])
    eaux = [(o['x'], o['y'], o['id']) for o in els if o['type'] in ('pompe', 'auge-a-remplir', 'eau-des-abeilles', 'mare')] + [(o['x'], o['y'], o['id']) for o in MV.CARTE['objects'] if o['type'] == 'pompe']
    vx, vy = F['fumier']['vent']
    for e in els:
        if e['type'] == 'tas-de-fumier':
            for x, y, nom in eaux:
                d = math.hypot(x - e['x'], y - e['y'])
                if d < F['fumier']['eau']:
                    faute(version, "%s: à %.0f m d'un point d'eau (%s)" % (e['id'], d, nom))
                if d < 30 and ((x - e['x']) * vx + (y - e['y']) * vy) / d > math.cos(math.radians(30)):
                    faute(version, '%s: %s est sous son vent' % (e['id'], nom))
    ouverte = next((e for e in els if e.get('quand') == 'barriere-ouverte'), None)
    if ouverte is None:
        return  # dit par pre_ferme
    bout = ouverte['x'] + F['fiches_neuves']['barriere-ouverte']['decal'][0] + 2
    pan = min((rect(e)[0] for e in els if e['type'] == 'cloture' and e['rotation'] % 2 == 0 and abs(e['y'] - ouverte['y']) < 0.6 and rect(e)[0] >= bout), default=999)
    if not 1.2 <= pan - bout <= 1.6:
        faute(version, 'au bout du vantail ouvert, il reste %.1f m de libre: 1,5 m, pas plus' % (pan - bout))
    for t in F['trajets']:
        axes = [[(MV.PLAN['noeuds'][a[k]]['x'], MV.PLAN['noeuds'][a[k]]['y']) for k in 'ab'] + [LARGEURS.get(a['classe'], 2) / 2] for a in MV.PLAN['aretes']]
        for p in t['points'][1:-1]:
            if min(au_segment(p, a, b) - l for a, b, l in axes) > 0:
                faute(version, 'le trajet des laitières sort du chemin en (%g ; %g)' % tuple(p))
    pre = {e['type'] for e in els if e['lieu'] == 'pre'}
    # Les deux joueurs sont dans la même pièce: un signe donné à un seul doit se VOIR, sinon l'autre l'entend aussi.
    for k, f in MF.MV.lire(MF.ICI, 'fiches.json')['fichiers'].items():
        if '/gestes-a-deux/' in k and not f['contenu']['sign'].get('see'):
            faute(version, '%s: un signe qui ne passe que par le son' % k.split('/')[-1])
    for i in F['indices']:
        if not i.get('voir'):
            faute(version, "l'indice « %s » ne passe que par le son" % i['mot'])
        for t in pre:
            if F['fiches_neuves'].get(t, {}).get(i['signe']):
                faute(version, "l'indice « %s »: %s le porte déjà tous les jours" % (i['mot'], t))


def a_pied(version, els):
    """Chaque chose avec laquelle on agit se touche à pied, l'ouverture fait 4 m, les stalles sont libres."""
    for s, m in (('spring', 720), ('winter', 1260)):
        sol = MF.libre(version, s, m)
        for e in els:
            if not MF.present(e, s, m) or e['type'] in ('cloture-de-pre', 'cloture', 'noisetier-en-haie', 'barriere-de-pre', 'barriere-ouverte', 'etable-ouverte'):
                continue
            pris = set(cases(rect(e)))
            autour = {(x + i, y + j) for x, y in pris for i, j in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))}
            if not any(sol[y, x] for x, y in autour):
                faute(version, "%s: on ne l'atteint pas à pied" % e['id'])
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
            faute(version, '%s: regarde « %s », absent de cette tranche' % (e['id'], r))
            continue
        pts = eau if r == 'eau' else [(x + 0.5, y + 0.5) for x in range(214, 262) for y in range(164, 190)] if r == 'labour' else [(par[r]['x'], par[r]['y'])]
        if not voit(e, pts):
            faute(version, "%s: ne voit pas « %s » dans l'écran, droit devant" % (e['id'], r))
        vide = [(s, m) for s in MF.SAISONS for m in QUARTS if r in par and (MF.rare(par[r]) or not MF.present(par[r], s, m))]
        if vide:
            faute(version, '%s: « %s » manque une partie de l\'année ou du jour' % (e['id'], r))
    if True:
        for h in F['habitants']:
            if h.get('tranche', 1) > version:
                continue
            o = par.get(h['objet'])
            if o is None or not MF.dans_le_cadre(h['x'], h['y'], o['x'], o['y'], MV.LARGE, MV.PROFOND):
                faute(version, '%s: %s, sans %s' % (h['qui'], h['quoi'], h['objet']))
            elif au_rect((h['x'], h['y']), rect(o)) > h.get('portee', 1.5):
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
    els = MF.elements(3)
    n = lambda t: sum(e['type'] == t for e in els)
    dit = {l['id']: l['dit'] for l in F['lieux']}
    for ident, mot, compte in (('champs', 'Six piquets', n('piquet-a-ruban') == 6), ('champs', 'Deux ornières', n('orniere') == 3), ('gue', 'Une ornière', sum(e['type'] == 'orniere' and e['tranche'] == 1 for e in els) == 1),
                               ('rucher', 'Six ruches', n('banc-de-ruches') == 2), ('pre-bas', 'Deux génisses', n('noisette') + n('paquerette') == 2), ('pre-bas', 'deux vaches sans lait', n('marquise') + n('grisette') == 2),
                               ('rive', 'Deux bancs', sum(e['type'] == 'banc-de-ferme' and e['regarde'] == 'eau' and e['x'] > 240 for e in els) == 2),
                               ('rive', 'Trois saules', n('saule-tetard') == 3), ('cloture', 'Trois portillons', n('portillon-de-jardin') == 3), ('etable', 'deux lanternes', n('lanterne-de-quai') == 8),
                               ('cour', 'un banc', sum(e['lieu'] == 'cour' and e['type'] == 'banc-de-ferme' for e in els) == 1),
                               ('pre', 'Quatre laitières', sum(e.get('quand') == 'laitieres-au-pre' for e in els) == 4)):
        if mot not in dit[ident] or not compte:
            faute(3, 'le dessin dit « %s », le plan non' % mot)


for v in (1, 2, 3):
    LISTE = MF.elements(v)
    places(v, LISTE, MF.libre(0))
    pre_ferme(v, LISTE)
    betes(v, LISTE)
    vues(v, LISTE)
    passages(v, LISTE)
    vides(v)
    soleil(v, LISTE)
    tournee(v)
    chemins_et_soins(v, LISTE)
    a_pied(v, LISTE)
    recoltes(v, LISTE)
    print('tranche%s: %d éléments' % (('s 1 à %d' % v) if v > 1 else ' 1', len(LISTE)))
chiffres()
heures(3)
print('%d faute(s)' % len(set(fautes)))
print('\n'.join(sorted(set(fautes))))
sys.exit(1 if fautes else 0)
