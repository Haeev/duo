"""Ordres de grandeur de l'argent à Hautefonte (08, section 8).

Simulation grossière, graine fixe. Hypothèses (réglables ci-dessous):
- un joueur consacre 25 %, 40 % ou 55 % d'une journée de 30 minutes à gagner de l'argent
  (profils « tranquille », « médian », « appliqué » du cahier, 4.6);
- la moitié de ce temps va aux petits métiers de duo (Vitrine, Midi pile, Tournée), l'autre à la pêche du canal;
- prix des poissons du canal: ceux de la section 4 de 08, plafond de rachat de 70 euros par joueur et par jour;
- paie du lundi: 30 euros par semaine et par joueur.
Lancer: python3 simulation-economie-hautefonte.py
"""
import random
import statistics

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


if __name__ == "__main__":
    for nom, minutes in PROFILS.items():
        xs = [jour(minutes) for _ in range(5000)]
        q = statistics.quantiles(xs, n=20)
        moyenne = statistics.mean(xs)
        jours = {b: round(v / (moyenne + PAIE_PAR_JOUR), 1) for b, v in BUTS.items()}
        print(f"{nom}: {moyenne:.1f} €/jour/joueur (p5 {q[0]:.1f}, p95 {q[-1]:.1f}); jours pour atteindre {jours}")
