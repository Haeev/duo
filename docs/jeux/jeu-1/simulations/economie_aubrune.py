#!/usr/bin/env python3
"""Économie d'Aubrune (La Petite Ligne, refonte): revenu d'une journée à deux et jours pour payer la maison.

Usage (depuis la racine du dépôt): python3 -I docs/jeux/jeu-1/simulations/economie_aubrune.py
Le script lit les données du jeu (commerces, carte, ressources, cultures, pêche, logement): les prix et les
quantités ne sont écrits qu'à un endroit. Seules les durées des gestes « avec la marche » sont des hypothèses,
réunies dans HYPOTHESES et à recaler sur une vraie séance du client.
Avec `--avec-cueillette`: ajoute ce qui se ramasse sur la carte et se vend, et compare les jours de la maison
sans et avec (`--help` liste les réglages d'essai; sans cette option la sortie ne change pas).
Modèle: chaque jour, le duo consacre une part de sa journée à récolter et vendre; il prend d'abord ce qui
rapporte le plus à la seconde, dans la limite de ce que le lieu produit et de ce que chaque commerçant
peut payer par jour (plafond). Sans hasard: les tirages (butin, pêche) sont pris à leur moyenne.
"""
import argparse
import heapq
import json
import math
import os
import re
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.normpath(os.path.join(ICI, '..', '..', '..', '..', 'games', 'la-petite-ligne-2'))
if __name__ == '__main__' and '--jeu' in sys.argv[1:-1]:
    PKG = os.path.abspath(sys.argv[sys.argv.index('--jeu') + 1])  # lu ici: les données se chargent plus bas
COMMUN = os.path.join(PKG, 'donnees', 'commun')
LIEU = os.path.join(PKG, 'donnees', 'lieux', 'aubrune')


def lire(*chemin):
    with open(os.path.join(*chemin), encoding='utf-8') as f:
        return json.load(f)


def dossier(*chemin):
    d = os.path.join(*chemin)
    return {f[:-5]: lire(d, f) for f in sorted(os.listdir(d)) if f.endswith('.json')}


REGLAGES = lire(COMMUN, 'reglages.json')
COMMERCES = dossier(LIEU, 'commerces')
RESSOURCES = dossier(COMMUN, 'ressources')
MEUBLES = dossier(COMMUN, 'meubles')
CULTURES = dossier(COMMUN, 'cultures')
OBJETS = dossier(COMMUN, 'objets')
RECETTES = dossier(COMMUN, 'recettes')
CARTE = lire(LIEU, 'carte.json')
FICHE = lire(LIEU, 'lieu.json')
MAISON = lire(LIEU, 'logements', 'maison-du-garde.json')
POULE = lire(COMMUN, 'especes', 'poule.json')

# Journée de jeu en secondes réelles (du lever à la nuit).
JOUR_S = (REGLAGES['clock']['nightStart'] - REGLAGES['clock']['dayStart']) / 60 * REGLAGES['clock']['secondsPerHour']

HYPOTHESES = {
    # secondes réelles par unité, marche comprise
    'marche_par_arbre': 30, 'marche_par_caillou': 12, 'marche_par_fouille': 40, 'marche_par_tas': 20,
    'seconde_par_oeuf': 2, 'seconde_par_case_et_par_jour': 0.7, 'seconde_par_poisson': 45,
    'seconde_par_omelette': 22, 'part_d_omelettes_parfaites': 0.5,
    'vente_par_pile': 6,           # ouvrir la boutique et vendre une pile
    'tournee_fixe': 195,           # par jour: le tour des comptoirs (150 s), le potager et le poulailler (45 s)
    'poissons_par_jour_au_plus': 20,
    'pains_par_joueur_et_par_jour': 2,
}
# Ce que l'histoire a ouvert, par période (cahier 6.3): commerçants présents, potager, poules, canne.
PERIODES = [
    dict(nom='acte 1 (jours 1 à 4)', jours=(1, 4), absents={'cafe-de-la-halte', 'cour-des-delmas'}, cases=6,
         poules=2, peche=False, cuisine_possible=False),
    dict(nom='acte 2 (jours 5 à 10)', jours=(5, 10), absents={'cour-des-delmas'}, cases=24, poules=4, peche=True,
         cuisine_possible=True),
    dict(nom='acte 3 et après (jour 11 et suivants)', jours=(11, 10 ** 6), absents=set(), cases=24, poules=6,
         peche=True, cuisine_possible=True),
]
PROFILS = [('duo tranquille', 0.25), ('duo médian', 0.40), ('duo appliqué', 0.55)]


def prix_de_rachat(objet, absents):
    """Commerçants qui rachètent l'objet, du mieux payant au moins payant: (prix de base, commerce)."""
    offres = []
    for c in COMMERCES.values():
        if c['id'] in absents:
            continue
        for ligne in c['buys']:
            if ligne.get('item') == objet:
                offres.append((ligne['price'], c['id']))
    return sorted(offres, reverse=True)


def prix_d_achat(objet, absents=()):
    prix = [l['price'] for c in COMMERCES.values() if c['id'] not in absents for l in c['sells'] if l['item'] == objet]
    return min(prix) if prix else None


def moyenne_butin(ressource, objet):
    """Unités d'un objet par récolte d'une ressource (moyenne des tirages non rares)."""
    r = RESSOURCES[ressource]
    lignes = [l for l in r['loot'] if not l['rare'] and not l['weathers']]
    total = sum(l['weight'] for l in lignes)
    return r['rolls'] * sum(l['weight'] / total * (l['min'] + l['max']) / 2 for l in lignes if l['item'] == objet)


def compter(type_de_meuble, acte):
    """Meubles de ce type que le duo atteint à cet acte: derrière un verrou, ils ne comptent pas encore."""
    return sum(1 for o in CARTE['objects'] if o['type'] == type_de_meuble and ouvert(o, acte))


def valeur_moyenne_poisson(absents):
    """Prix moyen d'une prise, tous coins confondus, au meilleur commerçant (conditions de saison ignorées)."""
    total, poids = 0.0, 0.0
    for coin in FICHE['fishing']:
        for ligne in coin['table']:
            offres = prix_de_rachat(ligne['catch'], absents)
            total += ligne['weight'] * (offres[0][0] if offres else 0)
            poids += ligne['weight']
    return total / poids


def cycle_et_graine(culture, absents):
    """Jours du modèle entre deux récoltes et prix de la graine par récolte (centimes).
    Une culture qui repousse ne repart que de `regrowStage` et sa graine s'amortit (comptée nulle)."""
    if culture['regrowStage'] is not None:
        return sum(culture['stages'][culture['regrowStage']:]), 0
    return sum(culture['stages']), prix_d_achat(culture['seed'], absents)


def gain_d_une_case(culture, absents):
    """Centimes nets par case et par jour, arrosée chaque jour, au meilleur rachat (None si invendable)."""
    recolte = culture['qualities'][-1]
    offres = prix_de_rachat(recolte['item'], absents)
    cycle, graine = cycle_et_graine(culture, absents)
    if not offres or graine is None:
        return None
    return (offres[0][0] * recolte['count'] - graine) / cycle


def meilleure_culture(absents, saison=None, admises=None):
    """La culture vendable qui rapporte le plus par case et par jour (saison ignorée si None)."""
    gains = [(gain_d_une_case(c, absents), c) for c in CULTURES.values()
             if (saison is None or saison in c['seasons']) and (admises is None or c['id'] in admises)]
    gains = [(g, c) for g, c in gains if g is not None]
    if not gains:
        return None, None
    _, culture = max(gains, key=lambda gc: gc[0])
    return OBJETS[culture['qualities'][-1]['item']]['name'].lower(), culture


def table_des_saisons(part=0.40):
    """Acte 3, duo médian, saison par saison: potager en radis et tomates seuls (avant le 2026-11-11),
    puis avec carotte, poireau et pomme de terre."""
    avant = {'radis', 'tomate'}
    acte3 = PERIODES[-1]
    lignes = ['| Saison | Culture du potager, avant | Revenu avant | Culture du potager, après | Revenu après | Écart |',
              '|---|---|---|---|---|---|']
    for nom, saison in SAISONS:
        cellules = [nom]
        revenus = []
        for admises in (avant, None):
            periode = dict(acte3, saison=saison, cultures=admises)
            culture, _ = meilleure_culture(periode['absents'], saison, admises)
            revenu, _, _ = journee(periode, part)
            revenus.append(revenu)
            cellules += [culture or 'aucune', euros(revenu)]
        cellules.append(('%+.1f %%' % (100 * (revenus[1] / revenus[0] - 1))).replace('.', ','))
        lignes.append('| ' + ' | '.join(cellules) + ' |')
    return '\n'.join(lignes)


def table_des_cultures():
    """Ce que rapporte une case de potager, culture par culture (toutes les cultures vendables)."""
    lignes = ['| Culture | Saisons | Jours entre deux récoltes (modèle) | Récolte | Graine par récolte | Net par case et par jour |',
              '|---|---|---|---|---|---|']
    noms = {'spring': 'printemps', 'summer': 'été', 'autumn': 'automne', 'winter': 'hiver'}
    for c in CULTURES.values():
        gain = gain_d_une_case(c, set())
        if gain is None:
            continue
        r = c['qualities'][-1]
        lignes.append('| %s | %s | %d | %s x%d à %s | %s | %s |' % (
            c['name'], ', '.join(noms[s] for s in c['seasons']), cycle_et_graine(c, set())[0],
            OBJETS[r['item']]['name'].lower(), r['count'], euros(prix_de_rachat(r['item'], set())[0][0]),
            euros(cycle_et_graine(c, set())[1]), euros(gain)))
    return '\n'.join(lignes)


def activites(periode):
    """Liste de (nom, objet vendu, unités par jour au plus, secondes par unité, frais par unité en centimes)."""
    h = HYPOTHESES
    acte = acte_de(periode)
    hache = OBJETS['hache']['tool']
    coups = RESSOURCES['chene']['work'] / hache['work']['power'] * hache['gestureSeconds']
    buches = moyenne_butin('chene', 'buche')
    liste = [
        ('œufs du poulailler', 'oeuf', periode['poules'], h['seconde_par_oeuf'],
         prix_d_achat(POULE['food'], periode['absents']) * POULE['ration']),
        ('bûches des chênes', 'buche', compter('chene', acte) / RESSOURCES['chene']['respawnDays'] * buches,
         (coups + h['marche_par_arbre']) / buches, 0),
        ('pierres', 'pierre', compter('caillou', acte) / RESSOURCES['caillou']['respawnDays'], h['marche_par_caillou'], 0),
        ('vieilles pièces (fouilles)', 'vieille-piece',
         compter('point-de-fouille', acte) / RESSOURCES['point-de-fouille']['respawnDays']
         * moyenne_butin('point-de-fouille', 'vieille-piece'),
         h['marche_par_fouille'] + RESSOURCES['point-de-fouille']['work'] / OBJETS['beche']['tool']['work']['power'], 0),
    ]
    tas = MEUBLES['tas-de-bois']['bricks'][0]
    par_tas = tas['stock']['count'] * min(2, 1440 / tas['stock']['refillMinutes'])
    liste.append(('bûches des tas de bois', 'buche', compter('tas-de-bois', acte) * par_tas,
                  tas['seconds'] + h['marche_par_tas'] / tas['stock']['count'], 0))
    # Potager: la culture qui rapporte le plus par case et par jour, arrosée chaque jour (le meilleur
    # résultat), une récolte tous les `sum(stages)` jours; sans saison donnée, saisons ignorées (borne haute).
    nom, culture = meilleure_culture(periode['absents'], periode.get('saison'), periode.get('cultures'))
    if culture is not None:
        cycle, graine = cycle_et_graine(culture, periode['absents'])
        recolte = culture['qualities'][-1]
        liste.append(('%s du potager' % nom, recolte['item'], periode['cases'] * recolte['count'] / cycle,
                      h['seconde_par_case_et_par_jour'] * cycle / recolte['count'], graine / recolte['count']))
    if periode['peche']:
        liste.append(('pêche', '*poisson', h['poissons_par_jour_au_plus'], h['seconde_par_poisson'], 0))
    if 'cueillette' in periode:
        liste += lots_de_cueillette(periode, periode['cueillette'], periode.get('seulement'))
    return liste


def journee(periode, part, cuisine=False):
    """Revenu net d'une journée du duo (centimes), et son détail par activité."""
    temps = 2 * part * JOUR_S - HYPOTHESES['tournee_fixe']
    reste = {c['id']: c.get('dailyBuyCap', 10 ** 9) for c in COMMERCES.values() if c['id'] not in periode['absents']}
    lots = []
    for nom, objet, unites, secondes, frais in activites(periode):
        if objet == '*poisson':
            offres = [(valeur_moyenne_poisson(periode['absents']), 'cafe-de-la-halte')]
        else:
            offres = prix_de_rachat(objet, periode['absents'])
        if not offres:
            continue
        lots.append(dict(nom=nom, objet=objet, unites=unites, secondes=secondes, frais=frais, offres=offres))
    if cuisine and periode['cuisine_possible']:
        # La vraie cuisine transforme les œufs: deux œufs font une omelette, deux si elle est parfaite.
        h = HYPOTHESES
        oeufs = next(l for l in lots if l['objet'] == 'oeuf')
        offres = prix_de_rachat('omelette', periode['absents'])
        if offres:
            par_fournee = 1 + h['part_d_omelettes_parfaites']
            lots.append(dict(nom='omelettes (œufs cuisinés)', objet='omelette', unites=oeufs['unites'] / 2 * par_fournee,
                             secondes=(h['seconde_par_omelette'] + 2 * oeufs['secondes']) / par_fournee,
                             frais=2 * oeufs['frais'] / par_fournee, offres=offres))
            lots.remove(oeufs)
    # Le plus rentable à la seconde d'abord; une pile vendue coûte aussi le passage au comptoir.
    lots.sort(key=lambda l: (l['offres'][0][0] - l['frais']) / l['secondes'], reverse=True)
    detail, revenu = [], 0.0
    for lot in lots:
        vendues, gagne = 0.0, 0.0
        a_vendre = lot['unites']
        for prix, commerce in lot['offres']:
            if a_vendre <= 0 or temps <= 0:
                break
            pile = OBJETS.get(lot['objet'], {'stack': 3})['stack']
            par_unite = lot['secondes'] + HYPOTHESES['vente_par_pile'] / pile
            n = min(a_vendre, temps / par_unite, reste[commerce] / prix)
            if n <= 0:
                continue
            temps -= n * par_unite
            reste[commerce] -= n * prix
            a_vendre -= n
            vendues += n
            gagne += n * (prix - lot['frais'])
        if vendues > 0:
            detail.append((lot['nom'], vendues, gagne))
            revenu += gagne
    repas = 2 * HYPOTHESES['pains_par_joueur_et_par_jour'] * prix_d_achat('pain')
    return revenu, repas, detail


def revenu_net(periode, part, cuisine=False):
    """Revenu net du pain d'une journée du duo (centimes): la source unique des revenus, que `meubles_aubrune.py`
    reprend au lieu de les recalculer. `cuisine`: la cuisine est payée, les œufs deviennent des omelettes."""
    revenu, repas, _ = journee(periode, part, cuisine)
    return max(0.0, revenu - repas)


def euros(centimes):
    return ('%.2f' % (centimes / 100)).replace('.', ',')


def table_des_prix():
    lignes = ['| Objet | Meilleur rachat | Autres rachats | En rayon |', '|---|---|---|---|']
    noms = {c['id']: c['name'] for c in COMMERCES.values()}
    for ident, objet in OBJETS.items():
        rachats = prix_de_rachat(ident, ())
        ventes = sorted((l['price'], c['id']) for c in COMMERCES.values() for l in c['sells'] if l['item'] == ident)
        if not rachats and not ventes:
            continue
        meilleur = '%s (%s)' % (euros(rachats[0][0]), noms[rachats[0][1]]) if rachats else 'non'
        autres = ', '.join('%s (%s)' % (euros(p), noms[c]) for p, c in rachats[1:]) or ''
        rayon = ', '.join('%s (%s)' % (euros(p), noms[c]) for p, c in ventes) or ''
        lignes.append('| %s | %s | %s | %s |' % (objet['name'], meilleur, autres, rayon))
    return '\n'.join(lignes)


def table_des_revenus(cuisine=False):
    lignes = ['| Période | ' + ' | '.join('%s (%d %%)' % (n, p * 100) for n, p in PROFILS) + ' |', '|---|---|---|---|']
    for periode in PERIODES:
        cellules = []
        for _, part in PROFILS:
            revenu, repas, _ = journee(periode, part, cuisine)
            cellules.append('%s (net %s)' % (euros(revenu), euros(revenu - repas)))
        lignes.append('| %s | %s |' % (periode['nom'], ' | '.join(cellules)))
    return '\n'.join(lignes)


def table_du_detail(periode, part):
    revenu, repas, detail = journee(periode, part, cuisine=True)
    lignes = ['| Activité | Unités vendues | Gain (€) |', '|---|---|---|']
    for nom, unites, gagne in detail:
        lignes.append('| %s | %.1f | %s |' % (nom, unites, euros(gagne)))
    lignes.append('| **Total de la journée à deux** | | **%s** |' % euros(revenu))
    lignes.append('| pain (2 par joueur) | | -%s |' % euros(repas))
    return '\n'.join(lignes)


# Premier jour où l'histoire laisse payer chaque pièce (cahier 6.3): la cuisine après la scène du règlement
# (jour 5), la chambre, la troisième pièce et l'étage après la scène de la trappe (jour 11). La salle d'eau
# n'a pas de date: le devis de Basile paraît dès la cuisine faite (`requires: cuisine`, aucune étape ne
# l'exige). Une pièce payante absente de cette table fait échouer le script plutôt que passer en silence.
OUVERTURE = {'cuisine': 5, 'salle-d-eau': 0, 'chambre': 11, 'troisieme-piece': 11, 'etage': 11}
# Les deux ordres qui comptent: celui que propose le jeu (le devis de la salle d'eau suit la cuisine) et celui
# d'un duo qui la laisse pour la fin (rien ne l'exige). Chaque pièce garde ses `requires` (chambre, puis
# troisième pièce, puis étage).
ORDRES = {
    "conseillé (salle d'eau juste après la cuisine)": ['cuisine', 'salle-d-eau', 'chambre', 'troisieme-piece', 'etage'],
    "salle d'eau en dernier": ['cuisine', 'chambre', 'troisieme-piece', 'etage', 'salle-d-eau'],
}


def etapes_de_la_maison(ordre):
    """(identifiant, nom, prix en centimes, matériaux achetés en centimes, premier jour possible), dans l'ordre
    donné. Prix et matériaux sont lus dans la fiche de la maison, jamais écrits ici."""
    pieces = {p['id']: p for p in MAISON['rooms']}
    for ident, piece in pieces.items():
        if sum(e['cost'] for e in piece['stages']) > 0 and ident not in OUVERTURE:
            raise KeyError("pièce payante sans date d'ouverture dans OUVERTURE: %s" % ident)
    out = []
    for ident in ordre:
        piece = pieces[ident]
        prix = sum(e['cost'] for e in piece['stages'])
        achats = sum((prix_d_achat(m['item']) or 0) * m['count'] for e in piece['stages'] for m in e['materials'])
        out.append((ident, piece['name'], prix, achats, OUVERTURE[ident]))
    return out


def jours_de_la_maison(part, ordre, part_au_coffre=0.5, cueillette=False):
    """Jour où chaque étape est payée: la moitié du revenu net va au coffre commun (hypothèse du cahier).
    Plusieurs étapes se paient le même jour si le coffre suffit (le jeu ne l'interdit pas)."""
    coffre, jour, paye = 0.0, 0, []
    a_payer = etapes_de_la_maison(ordre)
    cuisine = False
    while a_payer and jour < 400:
        jour += 1
        periode = next(p for p in PERIODES if p['jours'][0] <= jour <= p['jours'][1])
        if cueillette:
            periode = dict(periode, cueillette=saison_du_jour(jour))
        revenu, repas, _ = journee(periode, part, cuisine)
        coffre += part_au_coffre * max(0.0, revenu - repas)
        while a_payer and jour >= a_payer[0][4] and coffre >= a_payer[0][2] + a_payer[0][3]:
            ident, _, prix, achats, _ = a_payer.pop(0)
            coffre -= prix + achats
            paye.append((ident, jour))
            cuisine = cuisine or ident == 'cuisine'
    return paye


def table_de_la_maison(ordre):
    par_profil = [dict(jours_de_la_maison(part, ordre)) for _, part in PROFILS]
    lignes = ['| Étape | Prix | Matériaux achetés | ' + ' | '.join(n for n, _ in PROFILS) + ' |', '|---|---|---|---|---|---|']
    for ident, nom, prix, achats, _ in etapes_de_la_maison(ordre):
        jours = ' | '.join('jour %d' % p[ident] if ident in p else 'au-delà de 400' for p in par_profil)
        lignes.append('| %s | %s € | %s € | %s |' % (nom, euros(prix), euros(achats), jours))
    return '\n'.join(lignes)


def controle_du_rayon_tournant():
    """Le rayon tournant (`rotating`) change chaque jour et n'est jamais garanti: le modèle n'achète que dans
    les rayons fixes (`sells`). Ce contrôle liste les lignes tournantes qui vendent, moins cher que le rayon
    fixe, un objet que le modèle achète (graines, ration des poules, pain, matériaux de la maison). Si la liste
    n'est pas vide, le modèle sous-estime l'économie possible et doit lire ces prix."""
    achetes = {POULE['food'], 'pain'} | {c['seed'] for c in CULTURES.values()}
    for piece in MAISON['rooms']:
        for etape in piece['stages']:
            achetes |= {m['item'] for m in etape['materials']}
    fixes = {}
    for c in COMMERCES.values():
        for ligne in c['sells']:
            fixes[ligne['item']] = min(fixes.get(ligne['item'], 10 ** 9), ligne['price'])
    total, moins_chers = 0, []
    for c in COMMERCES.values():
        for ligne in c.get('rotating', {}).get('lines', []):
            total += 1
            if ligne['item'] in achetes and ligne['price'] < fixes.get(ligne['item'], 10 ** 9):
                moins_chers.append('%s chez %s' % (ligne['item'], c['name']))
    return total, moins_chers


SAISONS = [('printemps', 'spring'), ('été', 'summer'), ('automne', 'autumn'), ('hiver', 'winter')]


def table_des_pommes():
    """Pommes des arbres de la carte, par saison: unités par jour et valeur au meilleur rachat.
    Hors du revenu ci-dessus (le duo n'y passe que quelques secondes), donné pour juger d'un
    changement de saison des fruits (pommes d'Aubrune en automne seulement, 2026-11-11)."""
    lignes = ['| Saison | Arbres | Pommes par jour | Valeur au rachat (€ par jour) |', '|---|---|---|---|']
    prix = prix_de_rachat('pomme', set())[0][0]
    for nom, saison in SAISONS:
        arbres, pommes = 0, 0.0
        for o in CARTE['objects']:
            meuble = MEUBLES.get(o['type'])
            for brique in (meuble or {}).get('bricks', []):
                if brique.get('brick') != 'harvest':
                    continue
                r = RESSOURCES[brique['resource']]
                lignes_butin = [l for l in r['loot'] if not l['rare'] and not l['weathers']
                                and (not l['seasons'] or saison in l['seasons'])]
                total = sum(l['weight'] for l in r['loot'] if not l['rare'] and not l['weathers'])
                par_recolte = r['rolls'] * sum(l['weight'] / total * (l['min'] + l['max']) / 2
                                               for l in lignes_butin if l['item'] == 'pomme')
                if any(l['item'] == 'pomme' for l in r['loot']):
                    arbres += 1
                    pommes += par_recolte / r['respawnDays']
        lignes.append('| %s | %d | %.1f | %s |' % (nom, arbres, pommes, euros(pommes * prix)))
    return '\n'.join(lignes)


# --- Cueillette (option --avec-cueillette): ce qui se ramasse sur la carte, compté dans les données ---

CUEILLETTE = {
    # Hypothèses, réglables en ligne de commande. Une seule tournée par jour et par point.
    'marche_par_point': 30,        # secondes réelles de marche pour chaque point visité (contrôle: tournee_mesuree)
    'ramasser_au_sol': 1.5,        # secondes par fruit tombé, après avoir secoué l'arbre
    'part_des_points': 1.0,        # part des points réellement visités chaque jour (1: tous, comme le reste du modèle)
    'pluie_minutes': 60,           # HARVEST_TUNING.rainedYesterdayMinutes (src/simulation/outils/reglages.ts)
    'palier_hache': {1: 0, 2: 0, 3: 1},  # par acte: la hache forgée (30 €) est supposée achetée à l'acte 3
}
# Déjà dans `activites`, compté par type de meuble: ne pas compter deux fois.
DEJA_COMPTES = {'chene', 'caillou', 'point-de-fouille', 'tas-de-bois'}


def saison_du_jour(jour):
    noms = [s for _, s in SAISONS]
    debut = noms.index(lire(COMMUN, 'temps.json')['firstSeason'])
    return noms[(debut + (jour - 1) // REGLAGES['clock']['seasonDays']) % len(noms)]


def acte_de(periode):
    return PERIODES.index(next(p for p in PERIODES if p['nom'] == periode['nom'])) + 1


def points_de_recolte():
    """Objets de la carte qui portent une ressource hors du modèle de base: (objet, fiche de la ressource)."""
    points = []
    for o in CARTE['objects']:
        if o['type'] in DEJA_COMPTES or o['type'] not in MEUBLES:
            continue
        for brique in MEUBLES[o['type']].get('bricks', []):
            if brique['brick'] == 'harvest':
                points.append((o, RESSOURCES[o.get('resource', brique['resource'])]))
            elif brique['brick'] == 'gather' and brique['stock'] and prix_de_rachat(brique['gives']['item'], ()):
                raise KeyError('réserve vendable non modélisée: %s' % o['id'])
    return points


def chemins():
    """Chemins du dehors: les portes et les pièces ont des coordonnées à elles, hors de la carte."""
    return [e for e in CARTE['graph']['edges'] if e['kind'] not in ('porte', 'interieur')]


def ferme(chemin, acte):
    """Le verrou de ce chemin se lève-t-il après cet acte ? (l'acte est écrit dans la note du verrou)"""
    note = chemin['lock'] and CARTE['locks'][chemin['lock']]['note']
    return bool(note) and int(re.search(r'\(acte (\d)', note).group(1)) > acte


def distances(departs, acte):
    """Mètres jusqu'à chaque nœud du graphe de la carte depuis `departs` ([(mètres, nœud)]), verrous des actes
    suivants fermés."""
    voisins = {}
    for e in chemins():
        if ferme(e, acte):
            continue
        a, b = (CARTE['graph']['nodes'][e[c]] for c in 'ab')
        d = math.hypot(a['x'] - b['x'], a['y'] - b['y'])
        voisins.setdefault(e['a'], []).append((e['b'], d))
        voisins.setdefault(e['b'], []).append((e['a'], d))
    vus, file = {}, sorted(departs)
    while file:
        d, n = heapq.heappop(file)
        if n not in vus:
            vus[n] = d
            for m, dm in voisins.get(n, []):
                heapq.heappush(file, (d + dm, m))
    return vus


def acces(o, acte):
    """Mètres de l'objet aux deux bouts du chemin le plus proche, en passant par ce chemin: [(mètres, nœud)].
    Ce chemin encore fermé: le seul bout du même côté du verrou que l'objet."""
    noeuds, mieux = CARTE['graph']['nodes'], None
    for e in chemins():
        a, b = noeuds[e['a']], noeuds[e['b']]
        dx, dy = b['x'] - a['x'], b['y'] - a['y']
        t = max(0, min(1, ((o['x'] - a['x']) * dx + (o['y'] - a['y']) * dy) / ((dx * dx + dy * dy) or 1)))
        ecart, longueur = math.hypot(a['x'] + t * dx - o['x'], a['y'] + t * dy - o['y']), math.hypot(dx, dy)
        if mieux is None or ecart < mieux[0]:
            mieux = (ecart, e, [(ecart + t * longueur, e['a']), (ecart + (1 - t) * longueur, e['b'])], t)
    _, chemin, bouts, t = mieux
    if not ferme(chemin, acte):
        return bouts
    a, b = noeuds[chemin['a']], noeuds[chemin['b']]
    dx, dy = b['x'] - a['x'], b['y'] - a['y']
    rects = CARTE['locks'][chemin['lock']]['rects']
    verrou = [((r['x'] + r['w'] / 2 - a['x']) * dx + (r['y'] + r['h'] / 2 - a['y']) * dy) / ((dx * dx + dy * dy) or 1)
              for r in rects]
    return bouts[:1] if t < min(verrou) else bouts[1:] if t > max(verrou) else []


DEPART = [(0.0, 'quai')]


def ouvert(o, acte):
    joignables = distances(DEPART, acte)
    return any(n in joignables for _, n in acces(o, acte))


def tournee_mesuree(acte):
    """Contrôle de `marche_par_point`: tour des points ouverts au plus proche voisin, depuis le quai et retour,
    par les chemins de la carte, en courant. Rend (points, mètres, secondes par point)."""
    reste = [acces(o, acte) for o, r in points_de_recolte() if r['loot'] and ouvert(o, acte)]
    ici, metres, n = DEPART, 0.0, len(reste)
    while reste:
        d = distances(ici, acte)
        trajet, prochain = min((min(d[b] + m for m, b in p if b in d), p) for p in reste)
        reste.remove(prochain)
        metres, ici = metres + trajet, prochain
    metres += distances(ici, acte)['quai']
    return n, metres, metres / REGLAGES['movement']['runSpeed'] / max(1, n)


def chance_de_pluie(saison):
    """Probabilité qu'il ait plu la veille (src/simulation/monde/meteo.ts: `rainedOn`)."""
    temps, climat = lire(COMMUN, 'temps.json'), lire(LIEU, 'climat.json')
    poids = climat['seasons'][saison]['weights']
    p = sum(poids.get(m, 0) for m in temps['wateringWeathers']) / sum(poids.values())
    debut, fin, bords = REGLAGES['clock']['dayStart'], REGLAGES['clock']['nightStart'], temps['weatherSlots']
    sec, tranches = 1.0, zip(bords, bords[1:] + [bords[0] + 1440])
    for i, (a, b) in enumerate(tranches):
        if min(b, fin) - max(a, debut) >= CUEILLETTE['pluie_minutes']:
            sec *= 1 - (p if i == 0 else climat['changeChance'] * p)
    return 1 - sec


def butin_moyen(ressource, saison):
    """{objet: unités par récolte} dans cette saison, trouvailles rares comprises, à la bonne heure de la journée."""
    pluie, total = chance_de_pluie(saison), {}
    for a_plu, chance in ((True, pluie), (False, 1 - pluie)):
        lignes = [l for l in ressource['loot'] if not l['weathers'] and (not l['seasons'] or saison in l['seasons'])
                  and l.get('rainedYesterday', a_plu) == a_plu]
        poids = sum(l['weight'] for l in lignes)
        for l in lignes:
            total[l['item']] = (total.get(l['item'], 0)
                                + chance * ressource['rolls'] * l['weight'] / poids * (l['min'] + l['max']) / 2)
    return total


def lots_de_cueillette(periode, saison, seulement=None):
    """Mêmes lignes que `activites`, une par ressource et par objet, pour les points ouverts à cet acte.
    `seulement`: une seule ressource (pour la mesurer à part)."""
    acte = acte_de(periode)
    comptes = {}
    for o, r in points_de_recolte():
        if seulement in (None, r['id']) and ouvert(o, acte):
            comptes[r['id']] = comptes.get(r['id'], 0) + 1
    lots = []
    for ident, n in comptes.items():
        r = RESSOURCES[ident]
        butin = butin_moyen(r, saison)
        if not butin or r['respawnDays'] is None:
            continue
        geste = r['seconds'] * r['work']
        if r['tool'] == 'axe':
            if r['minTier'] > CUEILLETTE['palier_hache'][acte]:
                continue
            hache = OBJETS['hache-forgee' if CUEILLETTE['palier_hache'][acte] else 'hache']['tool']
            geste = r['work'] / hache['work']['power'] * hache['gestureSeconds']
        elif r['tool'] is not None:
            raise KeyError('outil de cueillette non modélisé: %s' % r['tool'])
        unites = sum(butin.values())
        secondes = (geste + CUEILLETTE['marche_par_point']) / unites
        secondes += CUEILLETTE['ramasser_au_sol'] if r['toGround'] else 0
        for objet, par_recolte in butin.items():
            lots.append(('%s: %s' % (r['name'].lower(), OBJETS[objet]['name'].lower()), objet,
                         n * CUEILLETTE['part_des_points'] * par_recolte / r['respawnDays'], secondes, 0))
    return lots


def table_des_ressources(part=0.40):
    """Acte 3, duo médian, cuisine payée. Par ressource et par saison: valeur au meilleur rachat, puis gain réel de
    cette ressource ajoutée seule (temps et plafonds déjà pris par le reste de la journée)."""
    periode = PERIODES[-1]
    base = journee(periode, part, True)[0]
    lignes = ['| Ressource | Points | Repousse (jours) | Rachat au mieux | '
              + ' | '.join(n for n, _ in SAISONS) + ' |', '|---|---|---|---|' + '---|' * len(SAISONS)]
    comptes = {}
    for _, r in points_de_recolte():
        comptes[r['id']] = comptes.get(r['id'], 0) + 1
    for ident in sorted(comptes):
        r = RESSOURCES[ident]
        prix = []
        for objet in dict.fromkeys(l['item'] for l in r['loot']):
            offres = prix_de_rachat(objet, ())
            prix.append('%s %s' % (OBJETS[objet]['name'].lower(), euros(offres[0][0]) if offres else 'invendable'))
        cellules = []
        for _, saison in SAISONS:
            p = dict(periode, cueillette=saison, seulement=ident)
            brut = sum(l[2] * (prix_de_rachat(l[1], ()) or [(0, '')])[0][0] for l in lots_de_cueillette(p, saison, ident))
            cellules.append('%s puis %s' % (euros(brut), euros(journee(p, part, True)[0] - base)))
        lignes.append('| %s | %d | %s | %s | %s |' % (r['name'], comptes[ident], r['respawnDays'] or 'jamais',
                                                     ', '.join(prix) or 'rien', ' | '.join(cellules)))
    return '\n'.join(lignes)


def table_du_gain():
    """Revenu brut d'une journée, sans puis avec cueillette, par acte et par saison (cuisine payée si possible)."""
    lignes = ['| Période | Saison | ' + ' | '.join(n for n, _ in PROFILS) + ' |', '|---|---|---|---|---|']
    for periode in PERIODES:
        jours = range(periode['jours'][0], min(periode['jours'][1], 10 + 4 * REGLAGES['clock']['seasonDays']) + 1)
        for saison in dict.fromkeys(saison_du_jour(j) for j in jours):
            cellules = []
            for _, part in PROFILS:
                sans, avec = (journee(p, part, True)[0] for p in (periode, dict(periode, cueillette=saison)))
                cellules.append('%s puis %s (+%s)' % (euros(sans), euros(avec), euros(avec - sans)))
            lignes.append('| %s | %s | %s |' % (periode['nom'], dict((s, n) for n, s in SAISONS)[saison],
                                                ' | '.join(cellules)))
    return '\n'.join(lignes)


def table_des_jours_compares(ordre):
    lignes = ['| Étape | ' + ' | '.join('%s, sans puis avec' % n for n, _ in PROFILS) + ' |', '|---|---|---|---|']
    jours = [[dict(jours_de_la_maison(part, ordre, cueillette=c)) for c in (False, True)] for _, part in PROFILS]
    for ident, nom, _, _, _ in etapes_de_la_maison(ordre):
        cellules = ['%s puis %s' % tuple(j.get(ident, 'au-delà') for j in paire) for paire in jours]
        lignes.append('| %s | %s |' % (nom, ' | '.join(cellules)))
    return '\n'.join(lignes)


def rapport_de_cueillette():
    print('Hypothèses: %s\n' % ', '.join('%s = %s' % kv for kv in CUEILLETTE.items()))
    for acte in (1, 2, 3):
        print('Tournée de tous les points ouverts à l\'acte %d: %d points, %.0f m, %.0f s de course par point.'
              % ((acte,) + tournee_mesuree(acte)))
    print('Pluie la veille: %s.\n' % ', '.join('%s %.0f %%' % (n, 100 * chance_de_pluie(s)) for n, s in SAISONS))
    print('## Ressources oubliées (acte 3, duo médian, € par jour: valeur au meilleur rachat, puis gain réel ajoutée '
          'seule)\n\n' + table_des_ressources() + '\n')
    print('## Revenu brut d\'une journée à deux, sans puis avec cueillette\n\n' + table_du_gain() + '\n')
    for nom, ordre in ORDRES.items():
        print('## Jours pour payer la maison, ordre %s, sans puis avec cueillette\n\n%s\n'
              % (nom, table_des_jours_compares(ordre)))


def appliquer_les_essais(args):
    """Réglages d'essai, en mémoire seulement: ils servent à chiffrer une proposition sans toucher aux données."""
    for essai in args.rachat:
        cible, prix = essai.split('=')
        commerce, objet = cible.split(':')
        ligne = next((l for l in COMMERCES[commerce]['buys'] if l.get('item') == objet), None)
        if ligne is None:
            raise SystemExit('%s ne rachète pas %s' % (commerce, objet))
        ligne['price'] = int(prix)
    for essai in args.plafond:
        commerce, plafond = essai.split('=')
        COMMERCES[commerce]['dailyBuyCap'] = int(plafond)
    for essai in args.repousse:
        ressource, jours = essai.split('=')
        RESSOURCES[ressource]['respawnDays'] = int(jours)
    for essai in args.cout:
        piece, prix = essai.split('=')
        etapes = [e for p in MAISON['rooms'] if p['id'] == piece for e in p['stages'] if e['cost'] > 0]
        if len(etapes) != 1:
            raise SystemExit('pièce sans étape payante unique: %s' % piece)
        etapes[0]['cost'] = int(prix)


def arguments():
    a = argparse.ArgumentParser(description="Économie d'Aubrune (La Petite Ligne, refonte).")
    a.add_argument('--avec-cueillette', action='store_true', help='compte ce qui se ramasse sur la carte et se vend')
    a.add_argument('--jeu', help='autre dossier du jeu (contient donnees/), pour comparer une autre version de la carte')
    a.add_argument('--marche-cueillette', type=float, default=CUEILLETTE['marche_par_point'],
                   help='secondes de marche par point (défaut: %(default)s)')
    a.add_argument('--part-cueillie', type=float, default=CUEILLETTE['part_des_points'],
                   help='part des points visités chaque jour, de 0 à 1 (défaut: %(default)s)')
    a.add_argument('--rachat', action='append', default=[], metavar='COMMERCE:OBJET=CENTIMES', help='essai de prix')
    a.add_argument('--plafond', action='append', default=[], metavar='COMMERCE=CENTIMES', help='essai de plafond')
    a.add_argument('--repousse', action='append', default=[], metavar='RESSOURCE=JOURS', help='essai de repousse')
    a.add_argument('--cout', action='append', default=[], metavar='PIECE=CENTIMES', help='essai de prix de pièce')
    return a.parse_args()


def main():
    args = arguments()
    CUEILLETTE.update(marche_par_point=args.marche_cueillette, part_des_points=args.part_cueillie)
    appliquer_les_essais(args)
    if args.avec_cueillette:
        rapport_de_cueillette()
        return 0
    print('Journée de jeu: %.0f s réelles (%.1f min)\n' % (JOUR_S, JOUR_S / 60))
    print('## Prix\n\n' + table_des_prix() + '\n')
    print('## Une case de potager, culture par culture\n\n' + table_des_cultures() + '\n')
    print('## Revenu d\'une journée à deux (euros, brut puis net du pain), cuisine pas encore payée: œufs vendus crus\n\n'
          + table_des_revenus() + '\n')
    print('## Revenu d\'une journée à deux (euros, brut puis net du pain), cuisine payée: œufs cuisinés en omelettes\n\n'
          + table_des_revenus(True) + '\n')
    print('## Acte 3, duo médian, saison par saison (potager de saison)\n\n' + table_des_saisons() + '\n')
    for periode in PERIODES:
        print('## Détail, duo médian, %s, cuisine achetée si possible\n\n%s\n' % (periode['nom'], table_du_detail(periode, 0.40)))
    for nom, ordre in ORDRES.items():
        print('## Jours pour payer la maison, ordre %s (moitié du revenu net au coffre commun)\n\n%s\n'
              % (nom, table_de_la_maison(ordre)))
    total, moins_chers = controle_du_rayon_tournant()
    print('Rayons tournants: %d lignes dans %d commerces, aucune vendue moins cher que le rayon fixe pour ce que le '
          'modèle achète: %s.\n' % (total, sum(1 for c in COMMERCES.values() if 'rotating' in c),
                                    'ERREUR, à lire: ' + ', '.join(moins_chers) if moins_chers else 'vérifié'))
    print('## Pommes des arbres de la carte, par saison (hors revenu ci-dessus)\n\n' + table_des_pommes() + '\n')
    plafonds = sum(c.get('dailyBuyCap', 0) for c in COMMERCES.values())
    print('Plafond de rachat de tous les commerçants réunis: %s € par jour.' % euros(plafonds))
    return 0


if __name__ == '__main__':
    sys.exit(main())
