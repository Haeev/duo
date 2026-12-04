#!/usr/bin/env python3
"""Dessine le plan vu du dessus d'Aubrune (SVG, PNG) et remplit les tableaux marqués « généré » de plan.md.

Usage: python3 -I dessiner_plan.py (ou `pnpm lieu aubrune --dessins` depuis games/la-petite-ligne-2).
Ce script ne compose plus rien (ADR 0024). La source du plan est le dossier de données
`games/la-petite-ligne-2/donnees-src/lieux/aubrune/plan/`; `pnpm lieu aubrune` en fabrique le plan composé
(`games/la-petite-ligne-2/donnees/lieux/aubrune/plan.json`), lu ici avec les réglages de dessin de `dessins.json`
(étiquettes, vues, couleurs, semis du bois). Ne jamais retoucher les SVG, les PNG ni les tableaux à la main.
Unité: 1 m. Axes: x vers l'est, y vers le sud. Origine au coin nord-ouest.
L'histoire de la composition (versions 1 à 9 de l'ancien `construire_plan.py`): `journal-de-composition.md`.
"""
import json
import math
import os
import random
import subprocess

ICI = os.path.dirname(os.path.abspath(__file__))
JEU = os.path.join(ICI, '..', '..', '..', '..', '..', 'games', 'la-petite-ligne-2')


def lire(*chemin):
    with open(os.path.join(*chemin), encoding='utf-8') as f:
        return json.load(f)


PLAN = lire(JEU, 'donnees', 'lieux', 'aubrune', 'plan.json')
DESSINS = lire(ICI, 'dessins.json')
L, H = PLAN['taille']['largeur'], PLAN['taille']['hauteur']
MARCHE, COURSE = PLAN['vitesses']['marche'], PLAN['vitesses']['course']
ZONES, EAUX, PLANS_EAU, RAILS = PLAN['zones'], PLAN['eaux'], PLAN['plans_eau'], PLAN['rails']
N, A, VERROUS, OUVRAGES = PLAN['noeuds'], PLAN['aretes'], PLAN['verrous'], PLAN['ouvrages']
B, REPERES, P, PARCELLES, QUETES = PLAN['batiments'], PLAN['reperes'], PLAN['points_interet'], PLAN['parcelles'], PLAN['quetes']
M_, VEGETATION, ARBRES_SINGULIERS, RESSOURCES = PLAN['mobilier'], PLAN['vegetation'], PLAN['arbres'], PLAN['ressources']
POINTS_NOMMES, INT, BORD = PLAN['points_nommes'], PLAN['interieurs'], PLAN['bordures']
ORDRE_HISTOIRE, ANTICHAMBRES, MANQUES = PLAN['ordre_histoire'], PLAN['antichambres'], PLAN['manques']
# Tailles des types de meubles du jeu (`donnees/commun/meubles`): les grilles des intérieurs montrent l'emprise réelle.
_DOSSIER_MEUBLES = os.path.join(JEU, 'donnees', 'commun', 'meubles')
TAILLES = {f[:-5]: lire(_DOSSIER_MEUBLES, f)['size'] for f in sorted(os.listdir(_DOSSIER_MEUBLES)) if f.endswith('.json')}
# Manifeste des modèles de décor: dit lesquels portent une lampe (tableau des fêtes).
_MAN = lire(JEU, 'assets', 'commun', 'decors', 'decors.json')['models']


def dec(v):
    """Nombre à virgule des tableaux: toujours une décimale (4 s'écrit 4,0), comme avant le plan en données."""
    return str(float(v)).replace('.', ',')


def vit(v):
    return ('%g' % v).replace('.', ',')


def emprise(m):
    """Cases (x, y) que le jeu bloque pour ce meuble: centre, taille du type, rotation; un modèle à créer: sa case."""
    t = TAILLES.get(m['type'])
    if t is None:
        return [(int(m['x']), int(m['y']))]
    w, h = (t['w'], t['h']) if m['rotation'] % 2 == 0 else (t['h'], t['w'])
    x0, x1 = math.floor(m['x'] - w / 2 + 1e-6), math.floor(m['x'] + w / 2 - 1e-6)
    y0, y1 = math.floor(m['y'] - h / 2 + 1e-6), math.floor(m['y'] + h / 2 - 1e-6)
    return [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]


def aire(poly):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]))) / 2


def dans(poly, x, y):
    r = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            r = not r
    return r


def temps(m, v):
    s = round(m / v)
    return '%d s' % s if s < 60 else '%d min %02d' % (s // 60, s % 60)


# ================================================================ tableaux injectés dans plan.md
def tableaux(dist_t, dens):
    t = {}
    z = ['| Zone | Ouverte à | Surface | Bâtiments | Points d’intérêt |', '|---|---|---|---|---|']
    for k, zz in ZONES.items():
        nb = sum(1 for bb in B if N[bb['noeud']]['zone'] == k); np_ = sum(1 for q in P if N[q['noeud']]['zone'] == k)
        z.append('| %s | acte %d | %d m² | %d | %d |' % (zz['nom'], zz['acte'], round(aire(zz['poly'])), nb, np_))
    z.append('| **Total jouable** | | **%d m²** sur %d m² de carte (%d x %d m) | %d | %d |' % (
        sum(round(aire(zz['poly'])) for zz in ZONES.values()), L * H, L, H, len(B), len(P)))
    t['zones'] = z
    d = ['| De | À | Distance | Marche (%s m/s) | Course (%s m/s) |' % (vit(MARCHE), vit(COURSE)), '|---|---|---|---|---|']
    for r in dist_t:
        d.append('| %s | %s | %d m | %s | %s |' % (r['de_nom'], r['a_nom'], r['m'], temps(r['m'], MARCHE), temps(r['m'], COURSE)))
    t['distances'] = d
    q = ['| Sentier | Forme | Aller | Retour | Total à la marche | Total à la course |', '|---|---|---|---|---|---|']
    for qq in QUETES:
        tot = qq['aller_m'] + qq['retour_m']
        q.append('| %s | %s | %d m | %s | %s | %s |' % (qq['titre'], qq['forme'], round(qq['aller_m']),
                 ('%d m' % round(qq['retour_m'])) if qq['retour_m'] else 'sur place', temps(tot, MARCHE), temps(tot, COURSE)))
    t['quetes'] = q
    t['densite'] = ['- Réseau de chemins: %d m; %d points d’intérêt et bâtiments, soit un tous les %s m de chemin en moyenne.' % (
        dens['longueur_reseau_m'], dens['points'], dec(dens['metres_par_point'])),
        '- Distance moyenne, depuis un point quelconque du réseau, au point d’intérêt le plus proche: %s m (%s à la marche).' % (
            dec(dens['moyenne_m']), temps(dens['moyenne_m'], MARCHE)),
        '- Pire cas: %s m (%s à la marche, %s à la course), sur le tronçon %s.' % (
            dec(dens['pire_m']), temps(dens['pire_m'], MARCHE), temps(dens['pire_m'], COURSE), ' - '.join(dens['pire_arete']))]
    v = ['| Verrou | Où | Obstacle | Ce qui le lève |', '|---|---|---|---|']
    for k, vv in VERROUS.items():
        v.append('| %s (acte %d%s) | x %s, y %s | %s | %s |' % (k, vv['acte'], ', raccourci' if vv.get('sens') else '', vv['x'], vv['y'], vv['obstacle'], vv['leve']))
    t['verrous'] = v
    bt = ['| Bâtiment | Emprise | Qui | Porte | Pourquoi là, pourquoi dans ce sens |', '|---|---|---|---|---|']
    for bb in B:
        x, y, l, h = bb['rect']
        cote = '(pas de porte: plateforme)'
        if bb['porte']:
            px, py = bb['porte']
            cote = 'ouest' if px == x else 'est' if px == x + l else 'nord' if py == y else 'sud'
        bt.append('| %s | %g x %g m | %s | %s | %s |' % (bb['nom'], l, h, bb['qui'], cote, bb['raison']))
    t['batiments'] = bt
    t['verrous_v2'] = ['| Verrou | Objet posé | Modèle | Phrase « pas encore » |', '|---|---|---|---|'] + [
        '| %s | %s | `%s` | %s |' % (k, v['objet'], v['modele'], v['pas_encore']) for k, v in VERROUS.items()]
    gb = ['| Bâtiment | Gabarit de base | Largeur x profondeur | Étages | Toit | Porte (façade, position) | Couleurs ou note |', '|---|---|---|---|---|---|---|']
    for bb in B:
        g = bb['gabarit']
        pt = ', '.join('%s %.2f' % (q['facade'], q['position']) for q in g.get('portes', [])) or '(aucune)'
        gb.append('| %s | `%s` | %g x %g m | %s | %s | %s | %s |' % (bb['nom'], g['base'], g['largeur'], g['profondeur'], g.get('etages', '(modèle)'),
                  g.get('toit', '(modèle)'), pt, ', '.join('%s %s' % kv for kv in g.get('couleurs', {}).items()) or g.get('note', '')))
    t['gabarits'] = gb
    t['mobilier'] = ['| Objet | Type du jeu | Modèle | Où (x, y) | Face au | Pourquoi |', '|---|---|---|---|---|---|'] + [
        '| %s | %s | `%s` | %g, %g | %s | %s |' % (m['id'], m['type'] or '(à créer)', m['modele'], m['x'], m['y'], 'sud est nord ouest'.split()[m['rotation']], m['pourquoi'])
        for m in M_ if not m.get('fete')]

    def _cond(m):
        out = []
        for c in m['when']:
            if c['type'] == 'time_is':
                out.append('de %d h %02d à %d h %02d' % (c['from'] // 60, c['from'] % 60, c['to'] // 60, c['to'] % 60))
            elif c['type'] == 'remembered':
                out.append('`%s` = `%s`' % (c['key'], c['equals']))
        return ', '.join(out) or 'toute la fête'
    _lum = lambda m: 'oui' if (_MAN.get(m['modele']) or {}).get('light') else ''
    t['fetes'] = ['| Objet | Type du jeu | Fête | Où (x, y) | Face au | En plus de la fête | Lampe | Pourquoi |', '|---|---|---|---|---|---|---|---|'] + [
        '| %s | %s | %s | %g, %g | %s | %s | %s | %s |' % (m['id'], m['type'], m['fete'], m['x'], m['y'], 'sud est nord ouest'.split()[m['rotation']],
                                                       _cond(m), _lum(m), m['pourquoi']) for m in M_ if m.get('fete')]
    t['vegetation'] = ['| Zone | Arbres pour 100 m² | Essences | Sous-étage | Recul des chemins | Pourquoi |', '|---|---|---|---|---|---|'] + [
        '| %s | %s | %s | %s | %s m | %s |' % (ZONES[v['zone']]['nom'], dec(v['densite']), ', '.join(v['essences']), ', '.join(v['sous_etage']),
                                            dec(v['recul_chemins']), v['pourquoi']) for v in VEGETATION]
    t['ressources'] = ['| Ressource | Nature | Où | Acte | Heures | Saisons | Pourquoi |', '|---|---|---|---|---|---|---|'] + [
        '| %s | %s | %s | %d | %s | %s | %s |' % (r['id'], r['nature'], ('x %g, y %g' % (r['x'], r['y'])) if 'x' in r else 'rectangle %s' % r['rect'], r['acte'],
                                               r.get('heures', 'toutes'), ', '.join(r.get('saisons', [])) or 'toutes', r['pourquoi']) for r in RESSOURCES]
    it = []
    for i in INT:
        it.append('**%s** (`interieurs/%s.json`, %d x %d m, %d m², niveau %d): %s.' % (i['nom'], i['id'], i['largeur'], i['hauteur'], i['surface_m2'], i['niveau'], i['note']))
        grille = [['.'] * i['largeur'] for _ in range(i['hauteur'])]
        for c in i['cloisons']:
            for yy in range(c[1], c[1] + c[3]):
                for xx in range(c[0], c[0] + c[2]):
                    grille[yy][xx] = '#'
        # Toute l'emprise du meuble, telle que le jeu la bloque (centre, taille du type, rotation).
        # Un objet posé sur un meuble (`on`) ne prend pas de case: il est listé avec son porteur.
        for m in i['meubles']:
            if m.get('on') is not None:
                continue
            for xx, yy in emprise(m):
                if 0 <= yy < i['hauteur'] and 0 <= xx < i['largeur']:
                    grille[yy][xx] = (m['type'] or m['modele'])[0].upper()
        for q in i['points']:
            grille[int(q['y'])][int(q['x'])] = '*'
        if i['porte']:
            grille[int(i['porte'][1])][int(i['porte'][0])] = 'P'
        for e in i['escaliers']:
            grille[int(e['y'])][int(e['x'])] = 'E'
        it += ['', '```text'] + [' '.join(r) for r in grille] + ['```', '',
               'Pièces: ' + '; '.join('%s (%d x %d)' % (n, r[2], r[3]) for n, r in i['pieces']) + '. Meubles: ' +
               (', '.join('%s (%s%s)' % (m['id'], m['type'] or m['modele'] + ', à créer', ', sur ' + m['on'] if m.get('on') else '')
                          for m in i['meubles']) or 'aucun') + '. Points: ' +
               (', '.join('%s (%s%s)' % (q['id'], q['role'], ', ' + q['qui'] if q['qui'] else '') for q in i['points']) or 'aucun') + '.', '']
    t['interieurs'] = it
    t['ordre_histoire'] = ['| Acte | Étape (fiche) | Verrous levés | Zone ouverte | Ce qui s’ouvre sur la carte |', '|---|---|---|---|---|'] + [
        '| %d | `%s` | %s | %s | %s |' % (o['acte'], o['etape'], ', '.join(o['verrous']), ', '.join(ZONES[z]['nom'] for z in o['zones']) or '(aucune: dans une zone déjà ouverte)', o['effet'])
        for o in ORDRE_HISTOIRE] + [''] + ['Antichambre: %s, nœuds %s: %s.' % (ZONES[k]['nom'], ', '.join('`%s`' % n_ for n_ in v['noeuds']), v['raison']) for k, v in ANTICHAMBRES.items()]
    oh = DESSINS['tableau_objets_histoire']
    nouveaux = [m for m in M_ if m['id'].startswith(tuple(oh['meubles']))]
    t['objets_histoire'] = ['| Objet | Type du jeu | Où (x, y) | Pourquoi là |', '|---|---|---|---|'] + [
        '| %s | %s | %g, %g | %s |' % (m['id'], m['type'] or '(à créer: `%s`)' % m['modele'], m['x'], m['y'], m['pourquoi']) for m in nouveaux] + [
        '| %s | %s | %g, %g | %s |' % (a['id'], a['type'], a['x'], a['y'], a['pourquoi']) for a in ARBRES_SINGULIERS if a['id'].startswith(tuple(oh['arbres']))] + oh['lignes']
    t['manques'] = ['| Besoin de l’histoire | Ce qui manque dans `donnees/commun/` (ou ailleurs) | En attendant |', '|---|---|---|'] + [
        '| %s | %s | %s |' % (m['besoin'], m['type_a_creer'], m['en_attendant']) for m in MANQUES]
    t['points_nommes'] = ['| Point | Rôle | Qui | Pourquoi |', '|---|---|---|---|'] + [
        '| %s | %s | %s | %s |' % (q['id'], q['role'], q['qui'] or 'tous', q['pourquoi']) for q in POINTS_NOMMES]
    chemin_md = os.path.join(ICI, 'plan.md')
    if os.path.exists(chemin_md):
        txt = open(chemin_md, encoding='utf-8').read()
        for k, lignes in t.items():
            deb, fin = '<!-- genere:%s:debut -->' % k, '<!-- genere:%s:fin -->' % k
            if deb in txt and fin in txt:
                i, j = txt.index(deb) + len(deb), txt.index(fin)
                txt = txt[:i] + '\n' + '\n'.join(lignes) + '\n' + txt[j:]
        with open(chemin_md, 'w', encoding='utf-8', newline='\n') as f:
            f.write(txt)


# ================================================================ dessin
STYLE_A = {'route': ('#B9A27A', 4.0, None), 'rue': ('#C9B79A', 3.0, None), 'chemin': ('#CFB489', 2.2, None),
           'sentier': ('#B08A56', 1.1, '2.2 1.6'), 'voie': ('#7A5F47', 0.9, '0.8 1.4'), 'interieur': ('#5B5470', 1.2, '1.2 1.2')}
COUL_P = {'histoire': '#9B4C3B', 'service': '#3F6F8F', 'commerce': '#3F6F8F', 'activite': '#C2812B', 'collecte': '#5E8A3A', 'repos': '#7A6FA0'}
NOM_P = {'histoire': 'histoire', 'service': 'service, commerce', 'activite': 'activité', 'collecte': 'cueillette, fouilles, insectes', 'repos': 'banc, point de vue'}


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def texte(x, y, s, t=3.0, anc='middle', coul='#2E2A26', gras=False, halo=True, ital=False):
    a = 'font-family="DejaVu Sans" font-size="%g" text-anchor="%s"%s%s' % (t, anc, ' font-weight="bold"' if gras else '', ' font-style="italic"' if ital else '')
    o = ''
    if halo:
        o += '<text x="%g" y="%g" %s fill="none" stroke="#FFFDF5" stroke-width="%g" stroke-linejoin="round" opacity="0.9">%s</text>' % (x, y, a, t * 0.28, esc(s))
    return o + '<text x="%g" y="%g" %s fill="%s">%s</text>' % (x, y, a, coul, esc(s))


def pts(l):
    return ' '.join('%g,%g' % (x, y) for x, y in l)


def fond(detail, attenue=False, numeros=None, noms_bat=True, noms_poi=False, zones_teinte=True, sans_poi=False):
    """Rend la liste des éléments SVG du plan, en mètres. detail: facteur de taille des textes (1 = plan d'ensemble)."""
    s = []
    k = detail
    s.append('<rect x="0" y="0" width="%d" height="%d" fill="#B7CC8E"/>' % (L, H))
    s.append('<rect x="0" y="0" width="%d" height="%d" fill="#A7B38F"/>' % (L, H))
    if zones_teinte:
        for z in ZONES.values():
            s.append('<polygon points="%s" fill="%s" opacity="0.55"/>' % (pts(z['poly']), z['couleur']))
    # bois: arbres semés hors des chemins, des bâtiments et des clairières (réglages: `bois` de dessins.json)
    bois = DESSINS['bois']
    rnd = random.Random(bois['graine'])
    segs = [((N[a['a']]['x'], N[a['a']]['y']), (N[a['b']]['x'], N[a['b']]['y'])) for a in A]
    arbres = []
    for _ in range(bois['tirages']):
        x, y = rnd.uniform(0, L), rnd.uniform(0, bois['y_tirage'])
        if not any(dans(ZONES[z]['poly'], x, y) for z in bois['zones']) or y > bois['y_max']:
            continue
        if any(dans(ZONES[z]['poly'], x, y) and (y > lim['y_max'] or x > lim['x_max']) for z, lim in bois['limites'].items()):
            continue
        if min(dseg((x, y), a, b_) for a, b_ in segs) < bois['recul_chemins']:
            continue
        if any(math.hypot((x - c['x']) / c['rx'], (y - c['y']) / c['ry']) < 1 for c in bois['clairieres']):
            continue
        if any(bb['rect'][0] - 3 < x < bb['rect'][0] + bb['rect'][2] + 3 and bb['rect'][1] - 3 < y < bb['rect'][1] + bb['rect'][3] + 3 for bb in B):
            continue
        if any(math.hypot(x - ax, y - ay) < bois['ecart'] for ax, ay in arbres[-400:]):
            continue
        arbres.append((x, y))
    for x, y in arbres:
        s.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#6E9A5B" opacity="0.8"/>' % (x, y, rnd.uniform(1.6, 2.4)))
    for pc in PARCELLES:
        x, y, l, h = pc['rect']
        s.append('<rect x="%g" y="%g" width="%g" height="%g" fill="%s" stroke="#8C7B5A" stroke-width="0.25" stroke-dasharray="1 0.8" opacity="0.9"/>' % (x, y, l, h, pc['couleur']))
    # lisières habillées (version 2)
    styl = {'haie': ('#4F7244', '0.9 0.7'), 'talus': ('#8C6A45', None), 'cloture': ('#5A4632', '0.4 0.6'), 'bois': ('#3F6453', None), 'muret': ('#9A8F80', None)}
    for zk, ms in BORD.items():
        for m in ms:
            if m['habillage'] in styl:
                c_, da = styl[m['habillage']]
                s.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="%g"%s opacity="0.85"/>' % (
                    m['de'][0], m['de'][1], m['a'][0], m['a'][1], c_, 0.9, ' stroke-dasharray="%s"' % da if da else ''))
    # eau
    for w in EAUX:
        s.append('<polyline points="%s" fill="none" stroke="#7090A5" stroke-width="%g" stroke-linecap="round" stroke-linejoin="round"/>' % (pts(w['pts']), w['largeur']))
    for w in PLANS_EAU:
        s.append('<ellipse cx="%g" cy="%g" rx="%g" ry="%g" fill="#7090A5"/>' % (w['cx'], w['cy'], w['rx'], w['ry']))
    s += [t['svg'] for t in DESSINS['traits'] if t['apres'] == 'eau']
    # chemins
    for passe in (0, 1):
        for a in A:
            coul, larg, tirets = STYLE_A[a['classe']]
            p1, p2 = N[a['a']], N[a['b']]
            if passe == 0 and not tirets:
                s.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#8C7B5A" stroke-width="%g" stroke-linecap="round"/>' % (p1['x'], p1['y'], p2['x'], p2['y'], larg + 0.6))
            if passe == 1:
                s.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="%g" stroke-linecap="round"%s/>' % (
                    p1['x'], p1['y'], p2['x'], p2['y'], coul, larg, ' stroke-dasharray="%s"' % tirets if tirets else ''))
    # rails
    for r in RAILS:
        op = ' opacity="0.45"' if r.get('tunnel') else ''
        s.append('<polyline points="%s" fill="none" stroke="#8E8576" stroke-width="3" stroke-linejoin="round"%s/>' % (pts(r['pts']), op))
        s.append('<polyline points="%s" fill="none" stroke="#3D3833" stroke-width="1.5" stroke-dasharray="0.35 0.9" stroke-linejoin="round"%s/>' % (pts(r['pts']), op))
    s += [t['svg'] for t in DESSINS['traits'] if t['apres'] == 'rails']
    # ouvrages
    for o in OUVRAGES:
        if o['nature'] in ('pont', 'passerelle', 'planches', 'gué', 'ponton', 'digue'):
            s.append('<circle cx="%g" cy="%g" r="%g" fill="none" stroke="#5A4632" stroke-width="0.5"/>' % (o['x'], o['y'], 2.2))
        elif o['nature'] == 'passage à niveau':
            s.append('<path d="M%g,%g l3,3 M%g,%g l-3,3" stroke="#9B4C3B" stroke-width="0.7"/>' % (o['x'] - 1.5, o['y'] - 1.5, o['x'] + 1.5, o['y'] - 1.5))
    # bâtiments
    for i, bb in enumerate(B):
        x, y, l, h = bb['rect']
        quai = bb['porte'] is None
        s.append('<rect x="%g" y="%g" width="%g" height="%g" fill="%s" stroke="#5A4632" stroke-width="0.45"/>' % (x, y, l, h, '#D5CCBC' if quai else '#B86B4F' if bb['acte'] < 4 else '#A9A39A'))
        if bb['porte']:
            px, py = bb['porte']; nn = N[bb['noeud']]
            s.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#CFB489" stroke-width="1.0" stroke-dasharray="0.8 0.6"/>' % (px, py, nn['x'], nn['y']))
            s.append('<circle cx="%g" cy="%g" r="1.0" fill="#FFF3C4" stroke="#2E2A26" stroke-width="0.35"/>' % (px, py))
    # verrous
    s += etiquettes_verrous(k)
    # points d'intérêt
    for q in ([] if sans_poi else P):
        s.append('<circle cx="%g" cy="%g" r="%g" fill="%s" stroke="#FFFDF5" stroke-width="0.35"/>' % (q['x'], q['y'], 1.15 * max(k, 0.7), COUL_P[q['type']]))
    # repères
    for r in REPERES:
        s.append(etoile(r['x'], r['y'], 3.0 * max(k, 0.75)))
    if attenue:
        s.append('<rect x="0" y="0" width="%d" height="%d" fill="#FFFDF5" opacity="0.45"/>' % (L, H))
    return s


def etiquettes_verrous(k):
    """Étiquettes des verrous; jamais plus petites qu'à 0,6 de l'échelle du plan d'ensemble (zone 5: k = 0,26)."""
    s = []
    kv = max(k, 0.6)
    for kk, v in VERROUS.items():
        c = '#3F6F8F' if v.get('sens') else '#B3261E'
        lv = max(5.2, 1.55 * len(kk) + 1.4)
        s.append('<rect x="%g" y="%g" width="%g" height="%g" rx="%g" fill="%s" stroke="#FFFDF5" stroke-width="%g"/>' % (
            v['x'] - lv / 2 * kv, v['y'] - 1.7 * kv, lv * kv, 3.4 * kv, 0.8 * kv, c, 0.4 * kv))
        s.append(texte(v['x'], v['y'] + 0.85 * kv, kk, 2.3 * kv, coul='#FFFFFF', gras=True, halo=False))
    return s


def etoile(x, y, r):
    p_ = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5; rr = r if i % 2 == 0 else r * 0.45
        p_.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    return '<polygon points="%s" fill="#F2C230" stroke="#5A4632" stroke-width="0.4"/>' % pts(p_)


def dseg(p, a, b_):
    (px, py), (ax, ay), (bx, by) = p, a, b_
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def nord_echelle(x, y, k):
    s = ['<g transform="translate(%g,%g) scale(%g)">' % (x, y, k)]
    s.append('<rect x="-3" y="-13" width="62" height="19" fill="#FFFDF5" opacity="0.92" stroke="#5A4632" stroke-width="0.3"/>')
    s.append('<path d="M2,2 L2,-9 M2,-10.5 L0.2,-6.5 L3.8,-6.5 Z" stroke="#2E2A26" stroke-width="0.6" fill="#2E2A26"/>')
    s.append(texte(2, 5, 'N', 2.8, halo=False, gras=True))
    s.append('<rect x="8" y="-2" width="25" height="1.6" fill="#2E2A26"/><rect x="33" y="-2" width="25" height="1.6" fill="#FFFDF5" stroke="#2E2A26" stroke-width="0.3"/>')
    s.append(texte(8, -4, '0', 2.6, halo=False)); s.append(texte(33, -4, '25 m', 2.6, halo=False)); s.append(texte(56, -4, '50 m', 2.6, halo=False))
    s.append(texte(33, 4, '1 case = 1 m; course %s m/s: 50 m = %d s' % (vit(COURSE), round(50 / COURSE)), 2.2, halo=False))
    s.append('</g>')
    return s


def page(nom, vue, largeur_px, elements, panneau=None, titre=None):
    x0, y0, w, h = vue
    ech = largeur_px / w
    pan = 480 if panneau else 0
    haut = h * ech + (34 if titre else 0)
    if panneau:
        haut = max(haut, 34 + 30 + 14.5 * len(panneau) + 8 * sum(1 for p_ in panneau if p_[0] == 't'))
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (largeur_px + pan, haut, largeur_px + pan, haut),
         '<rect width="100%" height="100%" fill="#FFFDF5"/>']
    dy = 34 if titre else 0
    if titre:
        o.append('<text x="12" y="23" font-family="DejaVu Sans" font-size="17" font-weight="bold" fill="#2E2A26">%s</text>' % esc(titre))
        m = 50 if ech < 9 else 20
        bx = largeur_px + pan - 20 - m * ech
        o.append('<rect x="%g" y="20" width="%g" height="5" fill="#2E2A26"/><rect x="%g" y="20" width="%g" height="5" fill="#FFFDF5" stroke="#2E2A26" stroke-width="1"/>' % (bx, m * ech / 2, bx + m * ech / 2, m * ech / 2))
        lib = 'échelle: %d m (%d s de marche, %d s de course)' % (m, round(m / MARCHE), round(m / COURSE))
        o.append('<text x="%g" y="15" font-family="DejaVu Sans" font-size="11" fill="#2E2A26" text-anchor="end">%s</text>' % (largeur_px + pan - 12, lib))
        # La flèche du nord se tient à gauche de l'échelle et de son texte, jamais dessous.
        nx = min(bx, largeur_px + pan - 12 - 6.4 * len(lib)) - 30
        o.append('<path d="M%g,30 L%g,8 M%g,4 L%g,13 L%g,13 Z" stroke="#2E2A26" stroke-width="2" fill="#2E2A26"/><text x="%g" y="24" font-family="DejaVu Sans" font-size="12" font-weight="bold" fill="#2E2A26">N</text>' % (nx, nx, nx, nx - 5, nx + 5, nx + 8))
    o.append('<svg x="0" y="%d" width="%d" height="%g" viewBox="%g %g %g %g">' % (dy, largeur_px, h * ech, x0, y0, w, h))
    o += elements
    o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="none" stroke="#2E2A26" stroke-width="%g"/>' % (x0, y0, w, h, 1.5 / ech))
    o.append('</svg>')
    if panneau:
        yy = dy + 16
        for kind, txt_, coul in panneau:
            xx = largeur_px + 12
            if kind == 't':
                yy += 6
                o.append('<text x="%d" y="%d" font-family="DejaVu Sans" font-size="13" font-weight="bold" fill="#2E2A26">%s</text>' % (xx, yy, esc(txt_)))
                yy += 17
                continue
            if kind == 'pastille':
                o.append('<circle cx="%d" cy="%d" r="5" fill="%s" stroke="#5A4632" stroke-width="0.6"/>' % (xx + 8, yy - 4, coul))
            elif kind == 'carre':
                o.append('<rect x="%d" y="%d" width="16" height="11" fill="%s" stroke="#5A4632" stroke-width="0.6"/>' % (xx, yy - 10, coul))
            elif kind == 'trait':
                c, lw, dash = coul
                o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="%g"%s/>' % (xx, yy - 4, xx + 18, yy - 4, c, lw, ' stroke-dasharray="%s"' % dash if dash else ''))
            elif kind == 'etoile':
                o.append(etoile(xx + 8, yy - 4, 7))
            elif kind == 'pnum':
                o.append('<circle cx="%d" cy="%d" r="7.5" fill="%s"/>' % (xx + 8, yy - 4, coul[1]))
                o.append('<text x="%d" y="%d" font-family="DejaVu Sans" font-size="9" font-weight="bold" fill="#FFFFFF" text-anchor="middle">%s</text>' % (xx + 8, yy - 0.8, coul[0]))
            elif kind == 'num':
                o.append('<text x="%d" y="%d" font-family="DejaVu Sans" font-size="10.5" font-weight="bold" fill="#2E2A26" text-anchor="end">%s</text>' % (xx + 16, yy, coul))
            txt_ = txt_ if len(txt_) <= 74 else txt_[:72].rstrip() + '...'
            o.append('<text x="%d" y="%d" font-family="DejaVu Sans" font-size="10.5" fill="#2E2A26">%s</text>' % (xx + 24, yy, esc(txt_)))
            yy += 14.5
    o.append('</svg>')
    svg = os.path.join(ICI, nom + '.svg')
    with open(svg, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(o) + '\n')
    png = os.path.join(ICI, nom + '.png')
    subprocess.run(['rsvg-convert', svg, '-o', png], check=True)
    subprocess.run(['convert', png, '-strip', '-colors', '256', 'PNG8:' + png], check=True)


def legende_base():
    lg = [('t', 'Légende', None)]
    lg += [('trait', 'route (4 m)', ('#B9A27A', 5, None)), ('trait', 'rue, quai, place (3 m)', ('#C9B79A', 4, None)), ('trait', 'chemin de terre (2 m)', ('#CFB489', 3, None)),
           ('trait', 'sentier (1 m)', ('#B08A56', 2, '4 3')), ('trait', 'marche sur la voie', ('#7A5F47', 2, '2 3')), ('trait', 'tunnel, escalier (couvert)', ('#5B5470', 2, '3 3')),
           ('trait', 'voie ferrée', ('#3D3833', 3, '1 2')), ('carre', 'eau (toujours reliée à sa source)', '#7090A5'),
           ('carre', 'bâtiment habité; point clair: la porte', '#B86B4F'), ('carre', 'bâtiment en réserve (après la fin)', '#A9A39A'),
           ('etoile', 'repère visible de loin', None), ('carre', 'verrou d’histoire (zone fermée)', '#B3261E'), ('carre', 'raccourci qui se débloque', '#3F6F8F'),
           ('trait', 'lisière: haie, talus, clôture, bois', ('#4F7244', 3, '4 3')), ('carre', 'hors jeu (décor)', '#A7B38F')]
    for kk in ('histoire', 'service', 'activite', 'collecte', 'repos'):
        lg.append(('pastille', NOM_P[kk], COUL_P[kk]))
    return lg


def dessiner():
    # ---- plan d'ensemble: bâtiments numérotés, légende à droite
    el = fond(1.0)
    for i, bb in enumerate(B):
        x, y, l, h = bb['rect']
        el.append(texte(x + l / 2, y + h / 2 + 1.1, str(i + 1), 3.0, coul='#FFFFFF' if bb['porte'] else '#2E2A26', gras=True, halo=False))
    for kz, z in ZONES.items():
        lab = DESSINS['zones'][kz]
        el.append(texte(lab['x'], lab['y'], lab['etiquette'] + ' (acte %d)' % z['acte'], 3.4, gras=True, coul='#3A342C'))
    for r, lab in zip(REPERES, DESSINS['reperes']):
        nom_ = r['nom']
        for sans in DESSINS['reperes_sans']:
            nom_ = nom_.replace(sans, '')
        el.append(texte(r['x'] + lab['dx'], r['y'] + lab['dy'], nom_, 2.8, anc=lab['ancre'], ital=True))
    for e in DESSINS['etiquettes']:
        el.append(texte(e['x'], e['y'], e['texte'], 2.5, ital=True, coul='#4A4034'))
    lg = legende_base() + [('t', 'Bâtiments (porte du côté du chemin)', None)]
    for i, bb in enumerate(B):
        lg.append(('num', bb['nom'], str(i + 1)))
    page('plan-ensemble', (0, 0, L, H), 1500, el, lg, DESSINS['titre'])

    # ---- plans de zone
    for v_ in DESSINS['vues']:
        nom, vue, titre = v_['fichier'], tuple(v_['vue']), v_['titre']
        k = vue[2] / 250.0
        el = fond(k, numeros=False, sans_poi=True)
        vus = []

        def pose(x, y, s_, t, **kw):
            # évite les chevauchements: essaie au-dessus, au-dessous, à droite, à gauche, de plus en plus loin
            w = len(s_) * t * 0.56
            libre = lambda x1, yy: all(x1 + w < a or x1 > b_ or yy + 0.3 * t < c or yy - t > d for a, b_, c, d in vus)
            essais = [(0, 0)] + [(dx * j, dy * j) for j in (1, 2, 3, 4) for dx, dy in ((0, -1.1 * t), (0, 1.1 * t), (0.5 * w + t, 0), (-0.5 * w - t, 0))]
            x0, y0 = x, y
            for dx, dy in essais:
                x, y = x0 + dx, y0 + dy
                x1 = x - w / 2
                if libre(x1, y):
                    break
            else:
                x, y = x0, y0
                x1 = x - w / 2
            vus.append((x1, x1 + w, y - t, y + 0.3 * t))
            el.append(texte(x, y, s_, t, **dict(kw, anc='middle')))

        dedans = lambda x, y: vue[0] + 1 < x < vue[0] + vue[2] - 1 and vue[1] + 1 < y < vue[1] + vue[3] - 1
        kk_ = max(k, 0.42)
        lg = [('t', 'Bâtiments (numéros du plan d’ensemble)', None)]
        for i, bb in enumerate(B):
            x, y, l, h = bb['rect']
            if dedans(x + l / 2, y + h / 2):
                el.append(texte(x + l / 2, y + h / 2 + 1.0 * kk_, str(i + 1), 2.9 * kk_, coul='#FFFFFF' if bb['porte'] else '#2E2A26', gras=True, halo=False))
                vus.append((x, x + l, y, y + h))
                lg.append(('num', bb['nom'] + ' (' + bb['qui'].split(',')[0].split(' (')[0] + ')', str(i + 1)))
        lg.append(('t', 'Points d’intérêt', None))
        centres = [(bb['rect'][0] + bb['rect'][2] / 2, bb['rect'][1] + bb['rect'][3] / 2) for bb in B]
        for j, q in enumerate(P):
            if dedans(q['x'], q['y']):
                qx, qy = q['x'], q['y']
                while any(math.hypot(qx - cx_, qy - cy_) < 4.4 * kk_ for cx_, cy_ in centres):
                    qx += 1.2 * kk_
                q = dict(q, x=qx, y=qy)
                el.append('<circle cx="%g" cy="%g" r="%g" fill="%s" stroke="#FFFDF5" stroke-width="%g"/>' % (q['x'], q['y'], 1.9 * kk_, COUL_P[q['type']], 0.3 * kk_))
                el.append(texte(q['x'], q['y'] + 0.75 * kk_, str(j + 1), 2.1 * kk_, coul='#FFFFFF', gras=True, halo=False))
                vus.append((q['x'] - 2 * kk_, q['x'] + 2 * kk_, q['y'] - 2 * kk_, q['y'] + 2 * kk_))
                lg.append(('pnum', q['nom'] + ('' if q['acte'] == 1 else ' (acte %d)' % q['acte']), (str(j + 1), COUL_P[q['type']])))
        kv = max(k, 0.6)
        for kk, v in VERROUS.items():
            lv = max(5.2, 1.55 * len(kk) + 1.4) / 2
            vus.append((v['x'] - lv * kv, v['x'] + lv * kv, v['y'] - 1.7 * kv, v['y'] + 1.7 * kv))
        for r in REPERES:
            rr = 3.0 * max(k, 0.75)
            vus.append((r['x'] - rr, r['x'] + rr, r['y'] - rr, r['y'] + rr))
        for r in REPERES:
            if dedans(r['x'], r['y']):
                pose(r['x'], r['y'] - 4 * kk_, r['nom'], 2.6 * kk_, ital=True, gras=True)
        for o in OUVRAGES:
            if dedans(o['x'], o['y']):
                nom_ = o['id'].replace('_', ' ')
                for avant, apres in DESSINS['ouvrages_noms'].items():
                    nom_ = nom_.replace(avant, apres)
                pose(o['x'], o['y'] + 4.6 * kk_, nom_, 2.0 * kk_, ital=True, coul='#5A4632')
        lg.append(('t', 'Verrous', None))
        for kk, v in VERROUS.items():
            if dedans(v['x'], v['y']):
                lg.append(('num', v['obstacle'][:60], kk))
        lg += [('t', 'Signes', None), ('etoile', 'repère visible de loin', None), ('carre', 'point clair: la porte du bâtiment', '#B86B4F'),
               ('carre', 'rouge: verrou; bleu: raccourci', '#B3261E'), ('trait', 'sentier (1 m); plein: chemin, rue, route', ('#B08A56', 2, '4 3')),
               ('trait', 'lisière: haie', ('#4F7244', 3, '4 3')), ('trait', 'lisière: talus', ('#8C6A45', 3, None)), ('trait', 'lisière: clôture, grille', ('#5A4632', 3, '2 3')),
               ('trait', 'lisière: bois dense', ('#3F6453', 3, None)), ('carre', 'hors jeu (décor: talus, prés, bois)', '#A7B38F')]
        page(nom, vue, 1500, el, lg, titre)

    # ---- plans des trajets de quête
    coul_q = DESSINS['couleurs_quetes']
    for q_ in DESSINS['quetes']:
        nom, ids, titre, vue = q_['fichier'], q_['quetes'], q_['titre'], tuple(q_['vue'])
        k = vue[2] / 250.0
        el = fond(k, attenue=True)
        lg = [('t', 'Trajets', None)]
        # Pastilles: places déjà prises (étiquettes de verrous, puis pastilles posées); une pastille qui gêne
        # s'écarte autour de son nœud et y reste reliée par un trait.
        prises, pastilles, traits = [], [], []
        kv = max(k, 0.6)
        for kk, v in VERROUS.items():
            lv = max(5.2, 1.55 * len(kk) + 1.4) / 2
            prises.append((v['x'] - lv * kv, v['x'] + lv * kv, v['y'] - 1.7 * kv, v['y'] + 1.7 * kv))
        for qi in ids:
            q = next(x for x in QUETES if x['id'] == qi)
            c = coul_q[qi]
            dec = 0.9 * k * ids.index(qi)
            el.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linejoin="round" stroke-linecap="round" opacity="0.85"/>' % (
                pts([(N[i]['x'] + dec, N[i]['y'] + dec) for i in q['aller_noeuds']]), c, 1.5 * k))
            if q['retour_noeuds']:
                el.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-dasharray="%g %g" stroke-linejoin="round" opacity="0.9"/>' % (
                    pts([(N[i]['x'] + dec, N[i]['y'] + dec) for i in q['retour_noeuds']]), c, 1.5 * k, 3 * k, 2 * k))
            lg.append(('trait', q['titre'][:60], (c, 4, None)))
            lg.append(('trait', 'aller %d m, retour %d m' % (q['aller_m'], q['retour_m']), (c, 4, '6 4')))
            vu = {}
            for j, (nid, lib) in enumerate(q['etapes'] + [(a, b_) for a, b_ in q['retour'][1:]]):
                lettre = '%d' % (j + 1)
                if nid in vu:
                    vu[nid].append(lettre)
                else:
                    vu[nid] = [lettre]
                lg.append(('num', lib[:58], lettre))
            for nid, ls in vu.items():
                lab = ','.join(ls)
                w = max(2.6, 1.0 + len(lab) * 1.25) * k
                hy = 2.3 * k
                nx_, ny_ = N[nid]['x'] + dec, N[nid]['y'] + dec
                libre = lambda cx, cy: all(cx + w < a or cx - w > b_ or cy + hy < c_ or cy - hy > d_ for a, b_, c_, d_ in prises)
                cx, cy = nx_, ny_
                if not libre(cx, cy):
                    for j in (1, 2, 3, 4):
                        trouve = False
                        for ax, ay in ((0, -1), (0, 1), (1, 0), (-1, 0), (1, -1), (-1, -1), (1, 1), (-1, 1)):
                            px, py = nx_ + ax * j * (w + 0.6 * k), ny_ + ay * j * (2 * hy + 0.6 * k)
                            if libre(px, py):
                                cx, cy, trouve = px, py, True
                                break
                        if trouve:
                            break
                if (cx, cy) != (nx_, ny_):
                    traits.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="%g"/>' % (nx_, ny_, cx, cy, c, 0.5 * k))
                    traits.append('<circle cx="%g" cy="%g" r="%g" fill="%s"/>' % (nx_, ny_, 0.9 * k, c))
                prises.append((cx - w, cx + w, cy - hy, cy + hy))
                pastilles.append('<rect x="%g" y="%g" width="%g" height="%g" rx="%g" fill="%s" stroke="#FFFDF5" stroke-width="%g"/>' % (
                    cx - w, cy - hy, 2 * w, 2 * hy, 2.2 * k, c, 0.4 * k))
                pastilles.append(texte(cx, cy + 1.0 * k, lab, 2.7 * k, coul='#FFFFFF', gras=True, halo=False))
        for r in REPERES:
            if vue[0] < r['x'] < vue[0] + vue[2] and vue[1] + 6 * k < r['y'] < vue[1] + vue[3]:
                # au-dessus de l'étoile, ou dessous si une étiquette de verrou ou une pastille y est déjà
                t_, w_ = 2.6 * k, len(r['nom']) * 2.6 * k * 0.56
                for dy_ in (-4 * k, 6.5 * k, -8 * k):
                    yy = r['y'] + dy_
                    if all(r['x'] + w_ / 2 < a or r['x'] - w_ / 2 > b_ or yy < c_ or yy - t_ > d_ for a, b_, c_, d_ in prises):
                        break
                el.append(texte(r['x'], yy, r['nom'], t_, ital=True, gras=True))
        page(nom, vue, 1500, el + traits + etiquettes_verrous(k) + pastilles, lg, titre)


if __name__ == '__main__':
    tableaux(PLAN['distances'], PLAN['densite'])
    dessiner()
    print('11 SVG et PNG écrits, tableaux de plan.md à jour; réseau %d m, %d bâtiments, %d points; pire densité %s m' % (
        PLAN['densite']['longueur_reseau_m'], len(B), len(P), PLAN['densite']['pire_m']))
