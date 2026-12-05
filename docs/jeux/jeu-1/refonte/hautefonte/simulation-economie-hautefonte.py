"""Ordres de grandeur de l'argent à Hautefonte (08, section 8).

Simulation grossière, graine fixe. Hypothèses (réglables ci-dessous):
- un joueur consacre 25 %, 40 % ou 55 % d'une journée de 30 minutes à gagner de l'argent
  (profils « tranquille », « médian », « appliqué » du cahier, 4.6);
- la moitié de ce temps va aux petits métiers de duo (Vitrine, Midi pile, Tournée), l'autre à la pêche du canal;
- prix des poissons du canal: ceux de la section 4 de 08, plafond de rachat de 70 euros par joueur et par jour;
- paie du lundi: 30 euros par semaine et par joueur.
Lancer: python3 -I simulation-economie-hautefonte.py

Seconde partie (« Réconciliation », ajoutée pour le cahier 0.5.1, 4.6): elle relance le modèle réparé d'Aubrune
(`docs/jeux/jeu-1/simulations/economie_aubrune.py`, qui lit les données du jeu) pour donner, dans une seule unité,
la référence d'Aubrune, le revenu actuel de Hautefonte, l'épargne réelle du duo à l'arrivée et les cibles de départ
(revenu, puits). Elle ne fixe aucun prix.
"""
import os
import random
import statistics
import sys

random.seed(512)

# (nom, poids de tirage, prix chez le poissonnier en euros), voir 08 section 4.1
POISSONS = [
    ("gardon", 30, 2.4), ("ablette", 22, 2.1), ("brème", 16, 4.2), ("carpe miroir", 10, 7.5),
    ("tanche", 8, 6.3), ("perche du port", 7, 5.4), ("sandre", 4, 9.8), ("anguille", 2, 8.3),
    ("brochet", 1, 13.5), ("silure", 0.3, 21.0),
]
POIDS_TOTAL = sum(p for _, p, _ in POISSONS)
PRISES_PAR_MINUTE = 0.75  # viser, ferrer, tenir la ligne, tout compris
PLAFOND_POISSON = 70.0
PART_METIERS = 0.5  # part du temps « argent » donnée aux métiers de duo
# (nom, minutes réelles par session, gain du duo en euros, sessions par jour au plus)
METIERS = [("Vitrine, 3 étoiles", 6.0, 20.0, 1), ("Midi pile", 4.2, 10.0, 2), ("Tournée", 5.0, 7.0, 2)]
PAIE_PAR_JOUR = 30 / 7
PROFILS = {"tranquille 25 %": 7.5, "médian 40 %": 12.0, "appliqué 55 %": 16.5}
BUTS = {"sac de voyage 250 €": 250, "1 outil fin 120 €": 120, "3 outils fins 360 €": 360,
        "sac + 3 outils 610 €": 610, "décor du cinquième 600 €": 600}


def prise():
    r = random.uniform(0, POIDS_TOTAL)
    for _, poids, prix in POISSONS:
        r -= poids
        if r <= 0:
            return prix
    return POISSONS[-1][2]


def peche(minutes):
    return min(PLAFOND_POISSON, sum(prise() for _ in range(int(minutes * PRISES_PAR_MINUTE))))


def jour(minutes_argent):
    metiers = minutes_argent * PART_METIERS
    reste = minutes_argent - metiers
    gain = 0.0
    for _, minutes, euros, maxi in sorted(METIERS, key=lambda a: -a[2] / a[1]):
        for _ in range(maxi):
            if metiers >= minutes:
                metiers -= minutes
                gain += euros / 2
    return gain + peche(metiers + reste)


# Réconciliation (cahier 4.6 et 4.13). Unité unique: euros par heure réelle de jour joué, pour le duo, revenu
# brut des ventes et des paies, avant les repas. Une journée de jeu compte ses 30 minutes de jour; la nuit
# jouable (20 minutes) n'entre dans aucun des deux modèles, ni à Aubrune ni ici.
CIBLE_RATIO = (1.2, 1.5)          # revenu de Hautefonte / revenu d'Aubrune (cahier 4.13), cible de départ
SEJOUR_JOURNEES = (28, 32)        # séjour du duo médian à Hautefonte pour la suite principale (HF/05, en-tête)
DEPARTS = (16, 17, 18)            # dernier jour de jeu passé à Aubrune avant l'autorail (cahier 6.3: 16 à 18)
PART_AU_COFFRE = 0.5              # hypothèse du cahier 4.6
PART_DES_BOURSES_DEPENSEE = 0.5   # borne basse: meubles, outils, tenues (`meubles_aubrune.py`, PART_MEUBLES)


def virgule(x):
    return ('%.2f' % x).replace('.', ',')


def aubrune():
    sys.path.insert(0, os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                     '..', '..', 'simulations')))
    import economie_aubrune as eco  # noqa: E402
    return eco


def epargne_a_l_arrivee(eco, part, dernier_jour):
    """Coffre commun, bourses et reste de maison d'Aubrune au soir du dernier jour à Aubrune (centimes).
    Même boucle que `jours_de_la_maison`: ordre conseillé, la moitié du revenu net au coffre."""
    a_payer = eco.etapes_de_la_maison(list(eco.ORDRES.values())[0])
    coffre, bourses, cuisine = 0.0, 0.0, False
    for j in range(1, dernier_jour + 1):
        periode = next(p for p in eco.PERIODES if p['jours'][0] <= j <= p['jours'][1])
        net = eco.revenu_net(periode, part, cuisine)
        coffre += PART_AU_COFFRE * net
        bourses += (1 - PART_AU_COFFRE) * net
        while a_payer and j >= a_payer[0][4] and coffre >= a_payer[0][2] + a_payer[0][3]:
            ident, _, prix, achats, _ = a_payer.pop(0)
            coffre -= prix + achats
            cuisine = cuisine or ident == 'cuisine'
    reste = sum(prix + achats for _, _, prix, achats, _ in a_payer)
    return coffre, bourses, reste, [nom for _, nom, _, _, _ in a_payer]


def reconciliation():
    eco = aubrune()
    par_heure = 3600 / eco.JOUR_S
    acte3 = eco.PERIODES[-1]
    print('\n## Réconciliation (cahier 0.5.1, 4.6): une seule unité, euros par heure réelle de jour joué, duo')
    print('Journée de jeu: %.0f s réelles de jour, soit %s journée par heure réelle de jour.'
          % (eco.JOUR_S, virgule(par_heure)))
    print('\n| Profil | Aubrune, acte 3, cuisine payée (€ par journée, duo) | Aubrune (€ par heure) '
          '| Hautefonte actuel (€ par journée, duo, paie comprise) | Hautefonte (€ par heure) | Rapport |')
    print('|---|---|---|---|---|---|')
    random.seed(512)
    refs = {}
    for (nom_a, part), (nom_h, minutes) in zip(eco.PROFILS, PROFILS.items()):
        brut_a = eco.journee(acte3, part, True)[0] / 100
        xs = [jour(minutes) for _ in range(5000)]
        duo_h = 2 * (statistics.mean(xs) + PAIE_PAR_JOUR)
        refs[nom_a] = brut_a
        print('| %s | %s | %.0f | %s | %.0f | %s |' % (nom_a, virgule(brut_a), brut_a * par_heure, virgule(duo_h),
                                                     duo_h * par_heure, virgule(duo_h / brut_a)))
    print('\n## Épargne réelle à l\'arrivée à Hautefonte (ordre conseillé de la maison, moitié du net au coffre)')
    print('Bourses: borne haute sans autre dépense que le pain; borne basse si %d %% des bourses vont aux meubles,'
          ' outils et tenues. Commande du samedi non comptée (environ 60 € par semaine au coffre, dès le jour 11).'
          % (PART_DES_BOURSES_DEPENSEE * 100))
    print('\n| Profil | Dernier jour à Aubrune | Coffre commun | Bourses (haute) | Bourses (basse) '
          '| Épargne (basse à haute) | Maison d\'Aubrune restant à payer |')
    print('|---|---|---|---|---|---|---|')
    epargnes = {}
    for nom, part in eco.PROFILS:
        for d in DEPARTS:
            coffre, bourses, reste, pieces = epargne_a_l_arrivee(eco, part, d)
            basse = coffre + bourses * (1 - PART_DES_BOURSES_DEPENSEE)
            haute = coffre + bourses
            epargnes[(nom, d)] = (basse, haute, reste)
            print('| %s | %d | %s | %s | %s | %s à %s | %s (%s) |' % (
                nom, d, eco.euros(coffre), eco.euros(bourses), eco.euros(bourses * (1 - PART_DES_BOURSES_DEPENSEE)),
                eco.euros(basse), eco.euros(haute), eco.euros(reste), ', '.join(pieces) or 'rien'))
    print('\n## Cibles de départ pour Hautefonte, duo médian (à simuler au jalon H0; aucun prix fixé ici)')
    ref = refs['duo médian']
    basse, haute, reste = epargnes[('duo médian', 17)]
    rmin, rmax = CIBLE_RATIO[0] * ref, CIBLE_RATIO[1] * ref
    dmin, dmax = SEJOUR_JOURNEES
    s_min, s_max = rmin * dmin + basse / 100, rmax * dmax + haute / 100
    print('Revenu cible: %.0f à %.0f € par journée pour le duo (%.0f à %.0f € par heure réelle de jour).'
          % (rmin, rmax, rmin * par_heure, rmax * par_heure))
    print('Somme à absorber pendant le séjour (revenu cible x %d à %d journées + épargne à l\'arrivée au jour 17):'
          ' %.0f à %.0f €.' % (dmin, dmax, s_min, s_max))
    print('Reste de la maison d\'Aubrune, puits concurrent hors de la ville: %.0f €.' % (reste / 100))
    print('Puits désirables de Hautefonte visés: %.0f à %.0f € (somme à absorber, moins le reste de la maison '
          'pour la borne basse).' % (s_min - reste / 100, s_max))
    print('Puits par journée de séjour: %.0f à %.0f € pour le duo.' % ((s_min - reste / 100) / dmax, s_max / dmin))
    centre = (CIBLE_RATIO[0] + CIBLE_RATIO[1]) / 2 * ref * (dmin + dmax) / 2 + (basse + haute) / 200
    print('Valeur centrale (rapport %s, %d journées, épargne au milieu de sa fourchette): %.0f € à absorber, '
          'dont %.0f € peuvent aller à la maison d\'Aubrune.' % (virgule((CIBLE_RATIO[0] + CIBLE_RATIO[1]) / 2),
                                                                (dmin + dmax) / 2, centre, reste / 100))


if __name__ == "__main__":
    for nom, minutes in PROFILS.items():
        xs = [jour(minutes) for _ in range(5000)]
        q = statistics.quantiles(xs, n=20)
        moyenne = statistics.mean(xs)
        jours = {b: round(v / (moyenne + PAIE_PAR_JOUR), 1) for b, v in BUTS.items()}
        print(f"{nom}: {moyenne:.1f} €/jour/joueur (p5 {q[0]:.1f}, p95 {q[-1]:.1f}); jours pour atteindre {jours}")
    reconciliation()
