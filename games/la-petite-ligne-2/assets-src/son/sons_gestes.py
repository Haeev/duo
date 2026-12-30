"""Sons des gestes de récolte et de travail (CA-16): chaque geste a le sien.

Même famille que les autres effets d'Aubrune: bois, terre, feuilles, synthèse pure, fondamentales
au-dessus de 200 Hz pour les haut-parleurs de portable. Chaque fabrique rend un tableau mono à
48 kHz que `generer.ecrire` normalise (même sonie momentanée que tous les effets) et encode.

- geste-hache: lame qui mord le bois (claque sèche) puis tronc qui résonne (chop)
- geste-beche: lame qui s'enfonce (frottement de terre) puis motte qui retombe (dig)
- geste-cueillette-sol: brin ou caillou arraché, bref froissement bas (pick-low)
- geste-cueillette-main: petit tiré de la main sur une tige, léger claquement (reach)
- geste-cueillette-haut: bras tendu, branchage froissé, feuilles qui frottent (reach-up)
- geste-secoue: tronc ébranlé puis pluie de feuilles et de fruits (shake)
- geste-filet: filet à insectes qui fend l'air, bruit doux qui monte puis retombe (net_swung)

Une variante par geste pour l'instant: le plafond de poids du paquet (tests/poids-paquet.test.ts)
ne laisse de place qu'à sept fichiers courts, encodés à qualité réduite (`QUALITE_GESTES`, generer.py).
Pour ajouter des variantes (graines différentes, mêmes recettes), monter le nombre dans `SONS` et
ajouter les fichiers à `files` du son dans sons.json; le tirage entre variantes est déjà géré.
"""

from __future__ import annotations

from typing import Callable

import numpy as np

import dsp
from dsp import SR, env_ar, env_exp, n_ech, poser, toile
from sons_aubrune import bois


def froissement(g: np.random.Generator, duree: float, f_bas: float, f_haut: float, densite: float) -> np.ndarray:
    """Feuilles froissées: grains de bruit filtré, courts, à intervalles irréguliers."""
    def grain(r: np.random.Generator) -> np.ndarray:
        n = n_ech(r.uniform(0.004, 0.012)) + 16
        b = dsp.pbande(r.standard_normal(n), f_bas * r.uniform(0.8, 1.3), f_haut * r.uniform(0.8, 1.2))
        return b * env_exp(n, 0.003, 0.0005) * r.uniform(0.3, 1.0)

    y = dsp.grains(duree, densite, grain, g, enveloppe=lambda t: 0.35 + 0.65 * np.sin(np.pi * t / duree))
    return y[:n_ech(duree)]


def hache_bois(g: np.random.Generator) -> np.ndarray:
    y = toile(0.24)
    n = n_ech(0.012)
    poser(y, dsp.pbande(g.standard_normal(n), 1500, 6000) * env_exp(n, 0.003, 0.0003), 0.0, 0.9)
    poser(y, bois(g, g.uniform(230, 290), 0.3, 0.11, 0.8), 0.0, 1.0)
    poser(y, bois(g, g.uniform(430, 520), 0.1, 0.05, 0.2), 0.004, 0.4)
    return y


def beche_terre(g: np.random.Generator) -> np.ndarray:
    y = toile(0.3)
    n = n_ech(0.16)
    # La lame s'enfonce: bruit qui s'assourdit, puis la motte retombe, quelques grains de terre.
    frottement = dsp.pb_variable(g.standard_normal(n), lambda s: 3200 - 2400 * s, type_="low") * env_ar(n, 0.02, 0.12)
    poser(y, frottement * 0.6, 0.0)
    poser(y, dsp.pb(g.standard_normal(n_ech(0.09)), g.uniform(200, 260)) * env_exp(n_ech(0.09), 0.03, 0.002) * 2.4, 0.11)
    for t0 in np.sort(g.uniform(0.14, 0.24, 4)):
        poser(y, dsp.clic(g, 1500, 6500, 0.006, 0.002) * g.uniform(0.2, 0.6), float(t0))
    return y


def cueillette_sol(g: np.random.Generator) -> np.ndarray:
    y = toile(0.17)
    n = n_ech(0.1)
    poser(y, dsp.pbande(g.standard_normal(n), 400, 2200) * env_ar(n, 0.015, 0.07) * 0.7, 0.0)
    poser(y, dsp.clic(g, 1800, 6000, 0.005, 0.0015) * 0.7, 0.07)
    poser(y, dsp.pb(g.standard_normal(n_ech(0.06)), 260) * env_exp(n_ech(0.06), 0.02, 0.003) * 1.6, 0.075)
    return y


def cueillette_main(g: np.random.Generator) -> np.ndarray:
    y = toile(0.14)
    n = n_ech(0.07)
    poser(y, dsp.pbande(g.standard_normal(n), 1200, 4500) * env_ar(n, 0.008, 0.05) * 0.5, 0.0)
    poser(y, bois(g, g.uniform(560, 700), 0.08, 0.025, 0.7), 0.045, 0.7)  # la tige claque
    return y


def cueillette_haut(g: np.random.Generator) -> np.ndarray:
    y = toile(0.36)
    poser(y, froissement(g, 0.24, 2200, 7000, 90), 0.0, 0.9)
    poser(y, bois(g, g.uniform(500, 640), 0.08, 0.03, 0.6), 0.2, 0.6)  # la branche cède
    poser(y, froissement(g, 0.12, 1800, 6000, 60), 0.22, 0.5)
    return y


def arbre_secoue(g: np.random.Generator) -> np.ndarray:
    y = toile(0.36)
    for k, t0 in enumerate((0.0, 0.1, 0.19)):  # trois secousses du tronc
        poser(y, bois(g, g.uniform(210, 250), 0.16, 0.07, 0.3), t0, 0.9 * 0.75 ** k)
    poser(y, froissement(g, 0.3, 2000, 7500, 120), 0.04, 1.0)
    for t0 in np.sort(g.uniform(0.2, 0.3, 2)):  # un fruit ou une brindille retombe
        poser(y, bois(g, g.uniform(380, 520), 0.08, 0.03, 0.4), float(t0), 0.35)
    return y


def filet_air(g: np.random.Generator) -> np.ndarray:
    # Un manche léger et une poche de tulle: du souffle seul, sans claquement de fouet.
    n = n_ech(0.2)
    souffle = dsp.pb_variable(g.standard_normal(n), lambda s: 600 + 1900 * np.sin(np.pi * min(s / 0.2, 1.0)), type_="band")
    y = toile(0.22)
    poser(y, souffle * np.sin(np.pi * np.arange(n) / n) ** 1.5, 0.0)
    return y


Fabrique = Callable[[np.random.Generator], np.ndarray]

# identifiant: (fabrique, nombre de variantes); une variante = un fichier `<id>-<n>.ogg`.
SONS: dict[str, tuple[Fabrique, int]] = {
    "geste-hache": (hache_bois, 1),
    "geste-beche": (beche_terre, 1),
    "geste-cueillette-sol": (cueillette_sol, 1),
    "geste-cueillette-main": (cueillette_main, 1),
    "geste-cueillette-haut": (cueillette_haut, 1),
    "geste-secoue": (arbre_secoue, 1),
    "geste-filet": (filet_air, 1),
}


def fichiers() -> list[tuple[str, Fabrique]]:
    """Noms de fichiers (sans extension) et leur fabrique, variantes dépliées."""
    sortie: list[tuple[str, Fabrique]] = []
    for nom, (fab, k) in SONS.items():
        sortie.extend((f"{nom}-{i}", fab) for i in range(1, k + 1))
    return sortie
