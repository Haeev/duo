#!/usr/bin/env python3
"""La ferme paie-t-elle son temps, et la maison du duo se paie-t-elle toujours aux mêmes jours ?

Usage: python3 -I economie_ferme.py [--json]     (une minute; code 1 si une cible est manquée)
1. LA TOURNÉE DU JOUR, chronométrée: les pas sont mesurés sur la grille du plan (plus court chemin, à la course), de la
   porte de la maison et retour; les gestes ont la durée écrite dans `fiches.json`, plus une seconde pour viser.
2. CE QU'ELLE RAPPORTE: lait, une fournée par soir, bol du quai, vendus au café. Une moitié des plats est parfaite, comme
   les omelettes du simulateur.
3. CE QUE LE MÊME TEMPS RAPPORTE AILLEURS: le simulateur du jeu (`simulations/economie_aubrune.py`, chargé et jamais
   modifié) refait la journée avec ce temps en moins ET la caisse du café (85 € par jour) déjà entamée par la ferme.
   Rapport visé pour le duo médian: 90 à 110 %.
4. LA FERME JOUÉE: les jours de la maison si l'on fait la tournée tous les jours, dès le onzième jour, au rythme
   tranquille, médian et appliqué: au plus un jour d'écart avec aujourd'hui.
5. LA FERME GLANÉE: le plan posé sur une copie, le simulateur tourne tel quel: personne ne nourrit ni ne cuisine, on ramasse
   en passant ce qui se vend (pierres, bois, coquelicots, noisettes). Le duo médian ne doit pas bouger.
"""
import heapq
import json
import math
import os
import shutil
import subprocess
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.dont_write_bytecode = True
import marche_ferme  # noqa: E402
import mesurer_ferme as MF  # noqa: E402
import peser_ferme as PF  # noqa: E402

SIMULATEUR = os.path.join(PF.RACINE, 'docs', 'jeux', 'jeu-1', 'simulations', 'economie_aubrune.py')
MAISON, CAFE = (179.5, 116.5), 'cafe-de-la-halte'
VISER, POSER_LA_CASSEROLE, BONUS, PARFAIT = 1.0, 4.0, 1.5, 0.5
FICHES = {k.split('/', 2)[-1]: f['contenu'] for k, f in PF.FICHES['fichiers'].items()}
PRIX = {l['item']: l['price'] for r in PF.FICHES['rachats'] for l in r['lignes']}
PRIX.update(mures=50, farine=80)  # au mieux: le fournil rachète les mûres 0,50 €, l'épicerie vend la farine 0,80 €
RECETTES = {n: FICHES['recettes/%s.json' % n] for n in ('caille-aux-mures', 'creme-aux-noisettes', 'gouter')}

# La tournée, joueur par joueur: où il passe, dans l'ordre. On nourrit d'abord: à 18 h, les vaches se mettent
# en marche. Pendant qu'elles marchent, on fait le reste. Aux ruches, les deux sont au même banc: le bonus à deux y est dû.
TRAITE = ['duchesse-a-l-etable', 'reglisse-a-l-etable', 'biscotte-a-l-etable', 'lune-a-l-etable']
TOURNEES = {
    1: ("la tournée du lait", [['foin-de-la-grange', 'reglisse-au-pre', 'duchesse-au-pre', 'auge-du-passage', 'ronces-du-gue', 'quai-aux-bidons', 'bois-de-la-grange'] + TRAITE,
                               ['orniere-du-gue', 'foin-de-la-grange', 'trefle-pre-1', 'lune-au-pre', 'biscotte-au-pre', 'pierres-de-la-route', 'corde-de-margot'] + TRAITE]),
    2: ('le tour des champs, deux fois par semaine', [['orniere-1', 'ruban-1', 'orniere-2', 'cabane-du-rucher', 'ruches-1', 'ruches-2'],
                                                     ['cageot-a-remplir', 'epouvantail-champs', 'poireaux-3', 'eau-des-abeilles', 'ruches-1', 'ruches-2']]),
}
CASERNE = {}


def grille(minute):
    """Où l'on marche, sur toute la carte: portillons ouverts, barrière et bêtes comprises."""
    if minute not in CASERNE:
        b = [MF.boite(e) for e in MF.elements(3) if MF.present(e, 'summer', minute) and MF.emprise(e)[2] and e['type'] != 'portillon-de-jardin']
        CASERNE[minute] = MF.PLEIN | MF.MV.rectangles(b)
    return CASERNE[minute]


def pas(a, b, minute):
    """Mètres de marche entre deux points, par les cases libres (huit voisins); on s'arrête à côté de la chose."""
    plein = grille(minute)
    but = lambda x, y: math.hypot(x + 0.5 - b[0], y + 0.5 - b[1]) <= b[2]
    d0 = (math.floor(a[0]), math.floor(a[1]))
    file, vus = [(0.0, d0)], set()
    while file:
        d, (x, y) = heapq.heappop(file)
        if (x, y) in vus:
            continue
        vus.add((x, y))
        if but(x, y):
            return d, (x + 0.5, y + 0.5)
        for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            u, v = x + i, y + j
            if not plein[v, u] and not (i and j and (plein[y, u] or plein[v, x])):
                heapq.heappush(file, (d + math.hypot(i, j), (u, v)))
    raise ValueError('pas de chemin vers %s' % (b,))


def geste(type_):
    """Secondes du geste, telles que la fiche les écrit."""
    b = (FICHES.get('meubles/%s.json' % type_) or MF.FICHES[type_])['bricks'][0]
    if b['brick'] == 'harvest':
        r = FICHES.get('ressources/%s.json' % b['resource']) or MF.RESSOURCES[b['resource']]
        return r['seconds'] * r['work']
    return b.get('seconds', 0) * b.get('work', 1)


def en_plus(i, type_):
    """Ce qu'un geste à deux ajoute au geste simple qu'il remplace: une seule vache agitée par soir, une ruche par banc."""
    duo = FICHES['meubles/%s.json' % type_]['bricks'][0].get('duo') if 'meubles/%s.json' % type_ in FICHES else None
    if not duo or (duo == 'vache-agitee' and i != 'duchesse-a-l-etable'):
        return 0
    return FICHES['gestes-a-deux/%s.json' % duo]['seconds'] - geste(type_)


def chrono(tournee, vitesse, retour=True):
    """Secondes de chaque joueur: marche, gestes."""
    els, out = {e['id']: e for e in MF.FERME['elements']}, []
    for etapes in tournee:
        ici, metres, gestes = MAISON, 0.0, 0.0
        for i in etapes:
            e = els[i]
            soir = i.endswith('-a-l-etable')
            w, h, _ = MF.emprise(e)
            d, ici = pas(ici, (e['x'], e['y'], max(w, h) / 2 + 1.0), 1200 if soir else 1050)
            metres += d
            gestes += VISER + geste(e['type']) + en_plus(i, e['type'])
        d = pas(ici, (*MAISON, 1.5), 1200)[0] if retour else 0
        out.append({'metres': round(metres + d), 'marche': round((metres + d) / vitesse, 1), 'gestes': round(gestes, 1)})
    return out


def recette(n):
    """Une fournée: secondes, crémeux pris, ce qu'elle vaut en moyenne, ce que valaient ses ingrédients vendus tels quels."""
    r = RECETTES[n]
    p, sorti = PRIX[r['output']['item']], r['output']['count']
    pris = {i['item']: i['count'] for i in r['inputs']}
    moyen = sorti + PARFAIT * (r['quality']['perfect']['count'] - sorti)
    return {'secondes': POSER_LA_CASSEROLE + r['seconds'], 'cremeux': pris['lait-cremeux'], 'vaut': moyen * p, 'parfait': r['quality']['perfect']['count'] * p, 'rate': sorti * p,
            'nu': sum(k * PRIX[i] for i, k in pris.items())}


GLANE = 200  # la bûche de la grange (1,40 € à la menuiserie) et la pierre de la route (0,60 € à la forge)


def soir(preferees, fournees=1, plat='caille-aux-mures', file=False, seul=False, a_jeun=False):
    """Centimes d'un soir de traite, et secondes de cuisine et de vente."""
    if a_jeun:
        return 4 * BONUS * PRIX['lait'] + PRIX['lait'], 6.0
    c, r = 4 * (1 if seul else BONUS) + preferees + (4 if file else 0), recette(plat)
    f = min(fournees, int(c // r['cremeux']))
    return (c - f * r['cremeux']) * PRIX['lait-cremeux'] + f * r['vaut'] + PRIX['lait'], f * r['secondes'] + 12.0


def simulateur():
    """Le simulateur du jeu, chargé tel quel: rien n'y est modifié, on règle seulement ses hypothèses en mémoire."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('eco', SIMULATEUR)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def journee_jouee(m, periode, part, cuisine, secondes, centimes):
    """La journée du simulateur, la tournée faite d'abord: son temps en moins, sa part du café déjà prise."""
    cafe, fixe = m.COMMERCES[CAFE], m.HYPOTHESES['tournee_fixe']
    plafond, pris = cafe['dailyBuyCap'], min(centimes, cafe['dailyBuyCap'])
    m.HYPOTHESES['tournee_fixe'], cafe['dailyBuyCap'] = fixe + secondes, plafond - pris
    try:
        revenu, repas, _ = m._journee(periode, part, cuisine)
    finally:
        m.HYPOTHESES['tournee_fixe'], cafe['dailyBuyCap'] = fixe, plafond
    return revenu, pris, repas


def jours(m, secondes=0.0, centimes=0.0):
    """Les jours de la maison, avec la tournée faite chaque jour à partir du onzième. Secondes et centimes: un nombre, ou un par saison."""
    selon = lambda q, periode: q[periode['cueillette']] if isinstance(q, dict) else q
    def journee(periode, part, cuisine=False):
        if secondes and periode['jours'][0] >= 11:
            autre, pris, repas = journee_jouee(m, periode, part, cuisine, selon(secondes, periode), selon(centimes, periode))
            return autre + pris, repas, []
        return m._journee(periode, part, cuisine)
    m.journee = journee
    ordre = next(iter(m.ORDRES.values()))
    out = {}
    for nom, part in m.PROFILS:
        j = dict(m.jours_de_la_maison(part, ordre, cueillette=True))
        out[nom.split()[1]] = [j['troisieme-piece'], j['etage']]
    m.journee = m._journee
    return out


def rapport(m, part, secondes, centimes):
    """Ce que rapporte la ferme, sur ce que ce temps et cette caisse auraient rapporté sans elle (moyenne des saisons)."""
    perdus = []
    for _, s in m.SAISONS:
        p = dict(m.PERIODES[-1], cueillette=s)
        perdus.append(m._journee(p, part, True)[0] - journee_jouee(m, p, part, True, secondes, centimes)[0])
    return centimes / (sum(perdus) / len(perdus))


def glanee():
    base, jeu = PF.copie()
    PF.appliquer(jeu, 3)
    r = subprocess.run([sys.executable, '-I', SIMULATEUR, '--avec-cueillette', '--jeu', jeu], capture_output=True, text=True, check=True).stdout
    shutil.rmtree(base)
    lignes = [next(l for l in r.split('\n') if l.startswith('| ' + p + ' ')) for p in ('Troisième pièce', 'Étage')]
    par = [[int(c.split('puis')[1]) for c in l.split('|')[2:5]] for l in lignes]
    return {n: [par[0][k], par[1][k]] for k, n in enumerate(('tranquille', 'médian', 'appliqué'))}


if __name__ == '__main__':
    m = simulateur()
    m._journee = m.journee
    vitesse = m.REGLAGES['movement']['runSpeed']
    out, rate = {'prix': PRIX}, []
    out['chrono'] = {t: {'nom': n, 'joueurs': chrono(q, vitesse)} for t, (n, q) in TOURNEES.items()}
    dehors = {t: sum(j['marche'] + j['gestes'] for j in c['joueurs']) for t, c in out['chrono'].items()}
    for c in out['chrono'].values():
        print(c['nom'], c['joueurs'])
    file_a_deux = marche_ferme.marche(MF.FERME)['file_a_deux_secondes']
    cas = {'une préférence, une fournée (le cas normal)': (1, 1, {}), 'aucune préférence': (0, 1, {}), 'les quatre premiers jours: ni recette ni préférence': (0, 0, {}), 'quatre préférences': (4, 1, {}), 'deux fournées': (1, 2, {}), 'aucune fournée': (1, 0, {}),
           'crème aux noisettes': (1, 1, {'plat': 'creme-aux-noisettes'}), 'goûter (tranche 2)': (1, 1, {'plat': 'gouter'}), 'chacun de son côté, sans traire à deux': (1, 1, {'seul': True}),
           'sans nourrir': (0, 0, {'a_jeun': True}), 'tranche 3: la file réussie': (1, 1, {'file': True}), 'en deux voyages': (1, 1, {'voyages': 2}), 'partis une demi-heure trop tôt': (1, 1, {'attente': True})}
    grenier = next(e for e in MF.FERME['elements'] if e['id'] == 'foin-de-la-grange')
    voyage = 2 * 2 * pas(MAISON, (grenier['x'], grenier['y'], 2.0), 1050)[0] / vitesse  # aller et retour, à deux
    # Les vaches quittent le pré à 18 h: nourries avant, elles marchent pendant que le duo fait ses soins, puis on trait.
    seconde = 60 / m.REGLAGES['clock']['secondsPerHour']
    M, h = marche_ferme.marche(MF.FERME), {x['id']: x for x in MF.FERME['horaires']}
    couper = lambda q, n: [c['marche'] + c['gestes'] for c in chrono([x[:k] for x, k in zip(q, n)], vitesse, retour=False)]
    joueurs = TOURNEES[1][1]
    nourri = couper(joueurs, (3, 5))  # la dernière bête nourrie
    traire = VISER + geste('duchesse-a-traire') + en_plus('duchesse-a-l-etable', 'duchesse-a-traire')  # la première vache: on l'attend, puis on la trait
    au_flanc = [q - traire for q in couper(joueurs, (8, 8))]
    apres = [a - n for a, n in zip(au_flanc, nourri)]
    walk = (h['etable']['de'] - h['pre']['a']) / seconde
    creux = [max(0.0, walk - a) for a in apres]
    out['depart'] = {'nourrir': [round(n) for n in nourri], 'depart_de_la_maison': [round(h['pre']['a'] - n * seconde) for n in nourri], 'marche_des_vaches': round(walk, 1),
                     'soins_pendant_la_marche': [round(a) for a in apres], 'attente': [round(c) for c in creux]}
    print('Départ et attente', out['depart'])
    attente_normale = sum(creux)
    tot = 30 / seconde  # partis une demi-heure trop tôt: autant d'attente pour chacun
    attente = 2 * tot
    dehors[1] += attente_normale
    out['cas'] = {}
    for nom, (pref, f, k) in cas.items():
        c, s = soir(pref, f, **{a: b for a, b in k.items() if a not in ('voyages', 'attente')})
        c += GLANE
        s += dehors[1] + (voyage if k.get('voyages') else 0) + (attente if k.get('attente') else 0) + (2 * file_a_deux if k.get('file') else 0)
        out['cas'][nom] = {'centimes': round(c), 'secondes': round(s), 'par_seconde': round(c / s, 1), 'rapport': {n.split()[1]: round(100 * rapport(m, part, s, c)) for n, part in m.PROFILS[:2]}, 'jours': jours(m, s, c)}
        print('%-46s %5.2f € en %3d s de joueur, %4.1f c/s, %s, %s' % (nom, c / 100, s, c / s, out['cas'][nom]['rapport'], out['cas'][nom]['jours']))
    # La semaine de la tranche 2: sept tournées, et deux tours des champs au printemps et en été (les bancs se remplissent en trois jours), un seul ensuite.
    c, s = soir(1, 1)
    c, s = c + GLANE, s + dehors[1]
    pots = FICHES['ressources/ruches.json']['loot'][0]['min']
    miel = 2 * pots * BONUS * PRIX['miel']  # deux bancs, les deux joueurs au même banc
    semaine = {}
    for nom, plus, tours in (('printemps, été', miel, 2), ('automne, hiver', 0, 1)):
        cs, ss = (7 * c + tours * plus + 3 * 70) / 7, (7 * s + tours * dehors[2]) / 7
        out['cas']['tranche 2, une semaine: ' + nom] = x = {'centimes': round(cs), 'secondes': round(ss), 'par_seconde': round(cs / ss, 1), 'rapport': {n.split()[1]: round(100 * rapport(m, part, ss, cs)) for n, part in m.PROFILS[:2]}, 'jours': None}
        semaine[nom] = (ss, cs)
        print('tranche 2, une semaine, %s' % nom, x)
    par_saison = [{q: semaine['printemps, été' if q in ('spring', 'summer') else 'automne, hiver'][k] for q in ('spring', 'summer', 'autumn', 'winter')} for k in (0, 1)]
    j2 = jours(m, *par_saison)
    for nom in semaine:
        out['cas']['tranche 2, une semaine: ' + nom]['jours'] = j2
    print('tranche 2, les jours de la maison, saison après saison', j2)
    out['plats'] = {n: recette(n) for n in RECETTES}
    for n, r in out['plats'].items():
        print('%-20s nu %4.2f €, cuisiné: ordinaire %4.2f, parfait %4.2f, en moyenne %4.2f (%+.2f), %+.1f c par seconde de cuisine' % (n, r['nu'] / 100, r['rate'] / 100, r['parfait'] / 100, r['vaut'] / 100, (r['vaut'] - r['nu']) / 100, (r['vaut'] - r['nu']) / r['secondes']))
        if r['vaut'] <= r['nu']:
            rate.append('%s: cuisiner fait perdre' % n)
    out['sans_ferme'], out['ferme_glanee'] = jours(m), glanee()
    # Le carré prêté: son temps, et ce qu'il ne rapporte pas.
    t = m.HYPOTHESES['seconde_par_case_et_par_jour'] * 6
    out['carre'] = {'cases': 6, 'secondes_par_jour': round(t, 1), 'betteraves_par_jour': 3, 'revente': [q for q in PRIX if q == 'betterave']}
    print('Carré prêté: 6 cases, %.1f s par jour, 3 betteraves par jour, revente: aucune' % t)
    print('sans la ferme', out['sans_ferme'], '; ferme glanée', out['ferme_glanee'])
    normal = out['cas']['une préférence, une fournée (le cas normal)']
    for nom in ('une préférence, une fournée (le cas normal)', 'tranche 3: la file réussie', 'tranche 2, une semaine: printemps, été', 'tranche 2, une semaine: automne, hiver'):
        x = out['cas'][nom]
        if not 90 <= x['rapport']['médian'] <= 110:
            rate.append('%s: %d %% au lieu de 90 à 110' % (nom, x['rapport']['médian']))
        for p, (a, b) in x['jours'].items():
            u, v = out['sans_ferme'][p]
            if abs(a - u) > 1 or abs(b - v) > 1:
                rate.append('%s, duo %s: %d et %d au lieu de %d et %d' % (nom, p, a, b, u, v))
    if any(abs(a - b) > (p != 'médian') for p in out['sans_ferme'] for a, b in zip(out['sans_ferme'][p], out['ferme_glanee'][p])):
        rate.append('la ferme glanée fait bouger la maison')
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'economie.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
            f.write('\n')
    print('Cibles tenues' if not rate else 'CIBLES MANQUÉES: ' + '; '.join(rate))
    sys.exit(1 if rate else 0)
