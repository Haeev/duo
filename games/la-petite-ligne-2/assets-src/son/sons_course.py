"""Sons de la course de draisine à deux: sifflet de chef de gare à roulette (départ), cloche de
quai (préparation, arrivée) et petite fanfare du record. Courts: la famille « sons » a un plafond
de poids (`tests/poids-paquet.test.ts`). Même chaîne que les lots précédents: chaque fabrique rend
un tableau mono à 48 kHz que `generer.ecrire` normalise et encode.
"""

from __future__ import annotations

from typing import Callable

import numpy as np

import dsp
from dsp import SR, env_ar, n_ech, poser, toile
from sons_aubrune import hz, tinte


def trille(g: np.random.Generator, f: float, duree: float, roulette: float = 32.0) -> np.ndarray:
    """Sifflet à roulette: souffle sur une note aiguë dont la bille hache l'amplitude et la hauteur."""
    n = n_ech(duree)
    t = np.arange(n) / SR
    bille = 0.5 + 0.5 * np.sin(2 * np.pi * roulette * t + g.uniform(0, 6.28))
    freq = f * (1 + 0.012 * (bille - 0.5))
    note = dsp.sinus_glisse(freq) + 0.3 * dsp.sinus_glisse(2 * freq)
    souffle = dsp.pbande(g.standard_normal(n), 2500, 7500) * 0.12
    return (note * (0.55 + 0.45 * bille) + souffle) * env_ar(n, 0.012, min(0.08, duree * 0.3))


def course_sifflet(g: np.random.Generator) -> np.ndarray:
    # Le départ: un seul coup de sifflet, franc et court (fa dièse 7 environ).
    return trille(g, 2800.0, 0.42)


def coup_quai(g: np.random.Generator, midi: float, duree: float) -> np.ndarray:
    """Petite cloche de quai, métal clair, sans le bourdon d'une cloche d'église."""
    f = hz(midi)
    y = dsp.modes(n_ech(duree), [(f, 1.0, duree * 0.8), (f * 2.0, 0.55, duree * 0.5), (f * 2.76, 0.3, duree * 0.35),
                                 (f * 5.4, 0.1, duree * 0.2)], g, 0.0008)
    n = n_ech(0.02)
    y[:n] += dsp.pbande(g.standard_normal(n), 1800, 6500) * dsp.env_exp(n, 0.004) * 0.35
    return y


def course_cloche_coup(g: np.random.Generator) -> np.ndarray:
    # Préparation: un seul coup de cloche, discret (sol 5).
    return coup_quai(g, 79, 0.5)


def course_cloche(g: np.random.Generator) -> np.ndarray:
    # Arrivée: deux coups de la cloche du quai, le second plus haut (sol, ré), comme un train en gare.
    y = toile(1.0)
    poser(y, coup_quai(g, 79, 0.9), 0.0)
    poser(y, coup_quai(g, 86, 0.8), 0.24, 0.8)
    return y


def course_record(g: np.random.Generator) -> np.ndarray:
    # Record battu, plus joyeux: deux coups de sifflet courts puis trois lames qui montent (ré, sol, si).
    y = toile(1.4)
    poser(y, trille(g, 2900.0, 0.16), 0.0, 0.8)
    poser(y, trille(g, 3100.0, 0.2), 0.2, 0.8)
    for k, (m, t0) in enumerate(((86, 0.5), (91, 0.66), (95, 0.82))):
        poser(y, tinte(g, m, 0.55, 0.45) * (0.8 + 0.1 * k), t0)
    return y


Fabrique = Callable[[np.random.Generator], np.ndarray]

SONS: dict[str, tuple[Fabrique, int]] = {
    "course-sifflet": (course_sifflet, 1),
    "course-cloche-coup": (course_cloche_coup, 1),
    "course-cloche": (course_cloche, 1),
    "course-record": (course_record, 1),
}


def fichiers() -> list[tuple[str, Fabrique]]:
    """Noms de fichiers (sans extension) et leur fabrique."""
    return [(nom, fab) for nom, (fab, _) in SONS.items()]
