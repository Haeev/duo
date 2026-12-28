"""Sons de Midi pile (service du midi, hautefonte/02 section 3): cloche du passe-plat, ticket,
assiette, clients, tabliers, ouverture, pourboires, plonge.

Même chaîne que les lots d'Aubrune: chaque fabrique rend un tableau mono à 48 kHz que
`generer.ecrire` normalise et encode. Rendu et mesure:
`duo-python assets-src/son/mesurer_lot.py --lot service`.

Les fichiers s'appellent `rue-service-*`: le préfixe `rue-` est celui du budget de poids des sons
d'Hautefonte (ADR 0029). Intérieur de brasserie: réflexion courte et boisée. Fondamentales au-dessus
de 200 Hz (haut-parleurs de portable); rien d'agressif, un service dure quatre minutes.
"""

from __future__ import annotations

from typing import Callable

import numpy as np

import dsp
from dsp import SR, env_ar, env_exp, n_ech, modes, poser, toile
from sons_aubrune import bois, hz, tinte


def salle(x: np.ndarray, graine: int, humide: float = 0.14) -> np.ndarray:
    ir = dsp.ir_salle(0.45, 0.008, 0.45, graine)
    return dsp.reverbe_mono(x, ir, humide, 0.6)


def porcelaine(g: np.random.Generator, f: float, t60: float) -> np.ndarray:
    """Choc de faïence: partiels hauts et brefs, petit claquement."""
    n = n_ech(t60 * 1.6)
    y = modes(n, [(f, 1.0, t60), (f * 1.71, 0.6, t60 * 0.6), (f * 2.63, 0.3, t60 * 0.4)], g, 0.0005)
    y += dsp.pbande(g.standard_normal(n), 2000, 7000) * env_exp(n, 0.004, 0.0003) * 0.4
    return y


def cloche(g: np.random.Generator) -> np.ndarray:
    # La sonnette de passe: un seul coup franc sur un dôme de laiton, partiels justes (ré 6 et sa
    # quinte haute) pour percer sans crier.
    f = hz(86)
    y = toile(1.4)
    poser(y, modes(n_ech(1.3), [(f, 1.0, 0.85), (f * 1.5, 0.22, 0.5), (f * 2.76, 0.3, 0.35), (f * 5.4, 0.07, 0.12)], g, 0.0004), 0.0)
    poser(y, dsp.clic(g, 2500, 8000, 0.006, 0.0015) * 0.5, 0.0)
    return dsp.fondu(salle(dsp.pb(y, 9000), 31, 0.18), 0.0, 0.12)


def ticket(g: np.random.Generator) -> np.ndarray:
    # La petite imprimante: quatre crans de papier puis le coup sur la pique.
    y = toile(0.6)
    for i in range(5):
        n = n_ech(0.045)
        poser(y, dsp.pbande(g.standard_normal(n), 1500, 6000) * env_ar(n, 0.004, 0.03) * g.uniform(0.55, 0.8), 0.02 + i * 0.062)
    poser(y, bois(g, 620, 0.12, 0.05, 0.7) * 0.8, 0.36)
    return dsp.fondu(salle(y, 32), 0.0, 0.05)


def assiette(g: np.random.Generator) -> np.ndarray:
    # L'assiette sur la nappe: le choc mat du bois dessous, la faïence dessus.
    y = toile(0.45)
    poser(y, bois(g, g.uniform(250, 300), 0.14, 0.05, 0.25) * 0.7, 0.0)
    poser(y, porcelaine(g, g.uniform(1500, 1800), 0.11) * 0.55, 0.004)
    poser(y, porcelaine(g, g.uniform(2100, 2400), 0.05) * 0.2, 0.07)
    return dsp.fondu(salle(y, 33), 0.0, 0.05)


def content(g: np.random.Generator) -> np.ndarray:
    # Deux notes montantes de verre, douces: « c'est ça ».
    y = toile(0.8)
    for i, midi in enumerate((79, 84)):
        poser(y, tinte(g, midi, 0.55, 0.4) * (0.8 + 0.2 * i), i * 0.11)
    return dsp.fondu(salle(y, 34), 0.0, 0.08)


def impatient(g: np.random.Generator) -> np.ndarray:
    # Des doigts qui tambourinent sur la table, puis la cuillère contre le verre, une fois.
    y = toile(1.0)
    for k, debut in enumerate((0.0, 0.085, 0.17, 0.33, 0.415, 0.5)):
        poser(y, bois(g, 300 + 25 * (k % 3), 0.08, 0.03, 0.35) * g.uniform(0.6, 0.9), debut)
    poser(y, tinte(g, 89, 0.35, 0.22) * 0.35, 0.66)
    return dsp.fondu(salle(y, 35), 0.0, 0.06)


def parti(g: np.random.Generator) -> np.ndarray:
    # La chaise qu'on repousse (frottement sourd), puis deux notes descendantes: sans reproche.
    y = toile(1.2)
    n = n_ech(0.35)
    t = np.arange(n) / SR
    racle = dsp.pbande(g.standard_normal(n), 250, 1100) * (0.6 + 0.4 * np.sin(2 * np.pi * 27 * t)) * env_ar(n, 0.05, 0.2)
    poser(y, racle * 0.5, 0.0)
    for i, midi in enumerate((74, 69)):
        poser(y, tinte(g, midi, 0.6, 0.45) * 0.7, 0.34 + i * 0.2)
    return dsp.fondu(salle(y, 36), 0.0, 0.1)


def _etoffe(g: np.random.Generator, duree: float) -> np.ndarray:
    n = n_ech(duree)
    return dsp.pbande(g.standard_normal(n), 600, 3800) * env_ar(n, duree * 0.3, duree * 0.6)


def tablier_appel(g: np.random.Generator) -> np.ndarray:
    # Un coup sec de tissu et une note qui reste en l'air: la question attend sa réponse.
    y = toile(0.8)
    poser(y, _etoffe(g, 0.18) * 0.6, 0.0)
    poser(y, tinte(g, 76, 0.6, 0.45) * 0.8, 0.12)
    return dsp.fondu(salle(y, 37), 0.0, 0.08)


def tablier_fait(g: np.random.Generator) -> np.ndarray:
    # Les deux tabliers changent de mains, et la note trouve sa réponse (quinte au-dessus).
    y = toile(1.0)
    poser(y, _etoffe(g, 0.16) * 0.5, 0.0)
    poser(y, _etoffe(g, 0.2) * 0.6, 0.13)
    for i, midi in enumerate((76, 83)):
        poser(y, tinte(g, midi, 0.6, 0.4) * 0.8, 0.26 + i * 0.12)
    return dsp.fondu(salle(y, 38), 0.0, 0.08)


def tablier_annule(g: np.random.Generator) -> np.ndarray:
    # Le tablier retombe sur son crochet: souffle mou et petit toc.
    y = toile(0.6)
    poser(y, _etoffe(g, 0.28) * 0.5, 0.0)
    poser(y, bois(g, 260, 0.16, 0.06, 0.2) * 0.6, 0.22)
    return dsp.fondu(salle(y, 39), 0.0, 0.05)


def ouverture(g: np.random.Generator) -> np.ndarray:
    # La porte s'ouvre sur la salle: trois notes montantes et un tintement de couverts.
    y = toile(1.5)
    for i, midi in enumerate((72, 76, 79)):
        poser(y, tinte(g, midi, 0.8, 0.55) * 0.75, i * 0.14)
    for debut in (0.5, 0.57):
        poser(y, porcelaine(g, g.uniform(2600, 3200), 0.08) * 0.25, debut)
    return dsp.fondu(salle(y, 40, 0.2), 0.0, 0.15)


def pieces(g: np.random.Generator) -> np.ndarray:
    # Les pourboires qu'on verse et qu'on compte sur le zinc.
    y = toile(1.5)
    debut = 0.0
    for i in range(7):
        f = g.uniform(2300, 3600)
        piece = modes(n_ech(0.4), [(f, 1.0, 0.22), (f * 1.5, 0.5, 0.13), (f * 2.1, 0.25, 0.08)], g, 0.0004)
        poser(y, piece * g.uniform(0.35, 0.7), debut)
        debut += g.uniform(0.07, 0.15)
    poser(y, bois(g, 300, 0.14, 0.05, 0.3) * 0.4, debut + 0.05)
    return dsp.fondu(salle(dsp.pb(y, 9500), 41), 0.0, 0.1)


def vaisselle(g: np.random.Generator) -> np.ndarray:
    # La plonge: l'eau qui remue et deux ou trois assiettes qui se touchent.
    y = toile(1.9)
    n = n_ech(1.8)
    t = np.arange(n) / SR
    eau = dsp.pbande(g.standard_normal(n), 500, 3000) * (0.5 + 0.5 * np.sin(2 * np.pi * 2.4 * t + g.uniform(0, 6)) ** 2)
    poser(y, eau * env_ar(n, 0.2, 0.5) * 0.14, 0.0)
    for i in range(int(g.integers(10, 16))):
        poser(y, dsp.bulle(g, g.uniform(500, 1100), 0.02) * g.uniform(0.05, 0.14), g.uniform(0.05, 1.5))
    for i in range(int(g.integers(2, 4))):
        poser(y, porcelaine(g, g.uniform(1300, 2200), 0.1) * g.uniform(0.3, 0.5), 0.25 + i * g.uniform(0.35, 0.5))
    return dsp.fondu(salle(y, 42), 0.05, 0.15)


Fabrique = Callable[[np.random.Generator], np.ndarray]

# identifiant: (fabrique, nombre de variantes); une variante = un fichier `<id>-<n>.ogg`.
SONS: dict[str, tuple[Fabrique, int]] = {
    "rue-service-cloche": (cloche, 1),
    "rue-service-ticket": (ticket, 1),
    "rue-service-assiette": (assiette, 2),
    "rue-service-content": (content, 1),
    "rue-service-impatient": (impatient, 1),
    "rue-service-parti": (parti, 1),
    "rue-service-tablier-appel": (tablier_appel, 1),
    "rue-service-tablier-fait": (tablier_fait, 1),
    "rue-service-tablier-annule": (tablier_annule, 1),
    "rue-service-ouverture": (ouverture, 1),
    "rue-service-pieces": (pieces, 1),
    "rue-service-vaisselle": (vaisselle, 2),
}


def fichiers() -> list[tuple[str, Fabrique]]:
    """Noms de fichiers (sans extension) et leur fabrique, variantes dépliées."""
    sortie = []
    for nom, (fab, k) in SONS.items():
        if k == 1:
            sortie.append((nom, fab))
        else:
            sortie.extend((f"{nom}-{i}", fab) for i in range(1, k + 1))
    return sortie
