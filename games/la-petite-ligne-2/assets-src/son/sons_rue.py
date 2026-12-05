"""Sons d'Hautefonte, briques de rue: lire, écouter, nourrir, attendre, chiner.

Même chaîne que les lots d'Aubrune: chaque fabrique rend un tableau mono à 48 kHz que
`generer.ecrire` normalise et encode. Rendu et mesure: `duo-python assets-src/son/mesurer_lot.py --lot rue`.

Couleur de ville: les sons sont plus secs qu'à Aubrune (rue entre façades, réflexion courte).
Tout reste au-dessus de 200 Hz de fondamentale (haut-parleurs de portable).
"""

from __future__ import annotations

from typing import Callable

import numpy as np

import dsp
from dsp import SR, env_ar, env_exp, n_ech, modes, poser, toile
from sons_aubrune import bois, hz, tinte


def rue_courte(x: np.ndarray, graine: int) -> np.ndarray:
    """Réflexion courte entre deux façades (40 à 80 ms), peu de queue."""
    ir = dsp.ir_salle(0.35, 0.012, 0.5, graine)
    return dsp.reverbe_mono(x, ir, 0.18, 0.6)


# --- Lire: un papier qu'on déplie -----------------------------------------------------------------

def rue_lire(g: np.random.Generator) -> np.ndarray:
    # Deux plis qui s'ouvrent (craquements en rafale de grains de papier), un froissement qui
    # s'étale, puis la feuille qui retombe à plat (petit souffle sourd).
    duree = g.uniform(0.85, 1.0)
    y = toile(duree + 0.2)
    for debut, longueur, gain in ((0.0, g.uniform(0.22, 0.3), 0.8), (g.uniform(0.3, 0.38), g.uniform(0.28, 0.36), 1.0)):
        n = n_ech(longueur)
        t = np.arange(n) / SR
        grains = (g.random(n) < (90 + 260 * t / longueur) / SR) * g.uniform(0.3, 1.0, n)
        seq = dsp.pbande(grains * 6 + g.standard_normal(n) * 0.04, 1800, 7500) * env_ar(n, 0.01, longueur * 0.6)
        poser(y, seq * gain, debut)
    n = n_ech(0.4)
    souffle = dsp.pbande(g.standard_normal(n), 500, 3200) * env_ar(n, 0.08, 0.28) * 0.25
    poser(y, souffle, 0.5)
    poser(y, bois(g, g.uniform(260, 320), 0.1, 0.04, 0.1) * 0.12, duree - 0.12)  # le coin qui touche la table
    return rue_courte(dsp.fondu(y, 0.0, 0.05), 11)


# --- Écouter: courte phrase d'orgue de barbarie, sans paroles ---------------------------------------

def jeu_d_orgue(g: np.random.Generator, f: float, duree: float) -> np.ndarray:
    """Une anche de carton: harmoniques impairs forts, léger vibrato de soufflet, attaque douce."""
    n = n_ech(duree)
    t = np.arange(n) / SR
    fi = f * (1 + 0.004 * np.sin(2 * np.pi * 5.2 * t + g.uniform(0, 6)))
    ph = 2 * np.pi * np.cumsum(fi) / SR
    y = sum(a * np.sin(k * ph) for k, a in ((1, 1.0), (2, 0.35), (3, 0.6), (4, 0.2), (5, 0.35), (7, 0.15)))
    y = y + 0.5 * sum(a * np.sin(k * ph * 1.004) for k, a in ((1, 1.0), (3, 0.5)))  # second rang légèrement désaccordé
    return y * env_ar(n, 0.012, min(0.09, duree * 0.4))


def rue_ecouter(g: np.random.Generator) -> np.ndarray:
    # Valse en ré mixolydien (quatre mesures de trois temps), mélodie à l'orgue, basse et accord
    # sur les temps (oompah), manivelle qui bat un tic discret.
    tempo = 0.36  # une noire
    melodie = [("A4", 1), ("D5", 1), ("F#5", 1), ("E5", 2), ("C5", 1), ("D5", 1), ("E5", 1), ("G5", 2),
               ("F#5", 1), ("E5", 1), ("D5", 1), ("B4", 2), ("C5", 1), ("A4", 1), ("B4", 1), ("D5", 3)]
    basses = [("D3", "F#4"), ("D3", "F#4"), ("G3", "B4"), ("A3", "C#5")]
    total = sum(d for _, d in melodie) * tempo
    y = toile(total + 0.8)
    t0 = 0.0
    for nom, d in melodie:
        poser(y, jeu_d_orgue(g, dsp.freq(nom), d * tempo * 0.94), t0, 0.5)
        t0 += d * tempo
    for k in range(int(round(total / tempo / 3))):
        bas, acc = basses[k % len(basses)]
        for temps in range(3):
            debut = (k * 3 + temps) * tempo
            if temps == 0:
                poser(y, jeu_d_orgue(g, dsp.freq(bas) * 2, tempo * 0.7), debut, 0.38)
            else:
                poser(y, jeu_d_orgue(g, dsp.freq(acc), tempo * 0.5), debut, 0.2)
                poser(y, jeu_d_orgue(g, dsp.freq(acc) * 1.26, tempo * 0.5), debut, 0.14)
    # La manivelle: un tic de cliquet à chaque demi-temps, très bas dans le mélange.
    for k in range(int(total / tempo * 2)):
        poser(y, dsp.clic(g, 2500, 6000, 0.003) * 0.05, k * tempo / 2)
    y = dsp.pbande(y, 220, 5200)  # l'anche de carton ne descend pas aux graves ni ne brille
    return rue_courte(dsp.fondu(y, 0.0, 0.3), 12)


# --- Nourrir: envol et roucoulement de pigeons -----------------------------------------------------

def battements(g: np.random.Generator, duree: float, cadence: tuple[float, float]) -> np.ndarray:
    """Coups d'ailes: des claquements de plumes dont la cadence ralentit (envol)."""
    n = n_ech(duree)
    t = np.arange(n) / SR
    taux = np.interp(t, [0, duree], list(cadence))
    phase = np.cumsum(taux) / SR
    coups = np.flatnonzero(np.diff(np.floor(phase)) > 0)
    y = np.zeros(n)
    for c in coups:
        m = min(n_ech(0.045), n - c)
        y[c:c + m] += dsp.pbande(g.standard_normal(m), 350, 3200) * env_exp(m, 0.012, 0.001) * g.uniform(0.5, 1.0)
    return y * np.interp(t, [0, 0.08 * duree, duree], [0.4, 1.0, 0.0])


def roucoule(g: np.random.Generator, f: float, duree: float) -> np.ndarray:
    """Un « rou » de pigeon: voix grave qui monte puis retombe, voyelle sombre (formant vers 500 Hz)."""
    n = n_ech(duree)
    t = np.arange(n) / SR
    f_t = f * (1 + 0.18 * np.sin(np.pi * t / duree) - 0.05 * t / duree)
    ph = 2 * np.pi * np.cumsum(f_t) / SR
    src = sum(np.sin(k * ph) / k for k in range(1, 12))
    y = dsp.resonateur(src, 520, 4) + 0.6 * dsp.resonateur(src, 1100, 6)
    return y / (np.max(np.abs(y)) + 1e-12) * env_ar(n, 0.04, duree * 0.5)


def rue_nourrir(g: np.random.Generator) -> np.ndarray:
    # Graines au sol (quatre picorements), puis l'envol de la bande (claquements d'ailes qui
    # s'éloignent) et enfin trois roucoulements en « rou-cou-cou ».
    y = toile(3.4)
    for i in range(4):
        poser(y, bois(g, g.uniform(520, 760), 0.05, 0.015, 0.4) * 0.12, 0.05 + 0.13 * i + g.uniform(0, 0.04))
    for _ in range(5):  # cinq oiseaux, départs étalés
        debut = 0.6 + g.uniform(0, 0.35)
        dur = g.uniform(0.9, 1.3)
        poser(y, battements(g, dur, (g.uniform(11, 14), g.uniform(5, 7))), debut, 0.5)
    for i in range(3):
        f = g.uniform(280, 340)
        debut = 1.7 + 0.55 * i + g.uniform(0, 0.08)
        poser(y, roucoule(g, f, 0.2), debut, 0.5)
        poser(y, roucoule(g, f * 1.02, 0.16), debut + 0.2, 0.42)
        poser(y, roucoule(g, f * 0.98, 0.3), debut + 0.38, 0.38)
    return rue_courte(dsp.fondu(y, 0.0, 0.25), 13)


# --- Attendre: horloge de gare qui bat -------------------------------------------------------------

def tic(g: np.random.Generator, f: float, fort: float) -> np.ndarray:
    """Un battement d'échappement: claquement sec de laiton sur une caisse de bois."""
    n = n_ech(0.1)
    y = modes(n, [(f, 1.0, 0.03), (f * 2.4, 0.5, 0.02), (f * 4.1, 0.2, 0.012)], g, 0.0003)
    y = y + dsp.pbande(g.standard_normal(n), 2000, 6000) * env_exp(n, 0.004, 0.0003) * 0.6
    return y * fort


def rue_attendre(g: np.random.Generator) -> np.ndarray:
    # Quatre secondes de grande horloge de hall: tic (aigu) et tac (plus grave) à la seconde,
    # dans une salle qui répond (queue longue). Chaque coup varie un peu.
    y = toile(5.6)
    for k in range(5):
        aigu = k % 2 == 0
        f = (2300 if aigu else 1750) * g.uniform(0.98, 1.02)
        poser(y, tic(g, f, 1.0 if aigu else 0.8), 0.15 + 0.8 * k)
    y = y + dsp.pbande(g.standard_normal(y.size), 250, 700) * 0.01  # remontoir lointain
    ir = dsp.ir_salle(1.8, 0.03, 0.4, 14)
    return dsp.fondu(dsp.reverbe_mono(y, ir, 0.3, 1.2)[:n_ech(4.8)], 0.0, 0.6)


# --- Chiner: pièces et bois d'un étal ----------------------------------------------------------------

def rue_chiner(g: np.random.Generator) -> np.ndarray:
    # On fouille: des objets de bois qui glissent et s'entrechoquent, une petite cloche de cuivre
    # qu'on soulève, puis le tintement de deux pièces posées sur le comptoir.
    y = toile(1.7)
    for i in range(int(g.integers(3, 5))):
        poser(y, bois(g, g.uniform(230, 480), 0.14, g.uniform(0.04, 0.08), 0.4) * g.uniform(0.4, 0.8), 0.05 + i * g.uniform(0.1, 0.17))
    n = n_ech(0.5)
    poser(y, dsp.pbande(g.standard_normal(n), 900, 4500) * env_ar(n, 0.1, 0.3) * 0.12, 0.05)  # le glissement
    poser(y, tinte(g, g.uniform(88, 94), 0.5, 0.35) * 0.3, 0.7)  # la clochette
    for i, debut in enumerate((1.0, 1.12)):
        f = g.uniform(2300, 3100) * (1.12 if i else 1.0)
        piece = modes(n_ech(0.45), [(f, 1.0, 0.28), (f * 1.5, 0.55, 0.16), (f * 2.1, 0.25, 0.09)], g, 0.0003)
        poser(y, piece * 0.7, debut)
    return rue_courte(dsp.pb(y, 9500), 15)


# --- Inventaire -----------------------------------------------------------------------------------

Fabrique = Callable[[np.random.Generator], np.ndarray]

# identifiant: (fabrique, nombre de variantes); une variante = un fichier `<id>-<n>.ogg`.
SONS: dict[str, tuple[Fabrique, int]] = {
    "rue-lire": (rue_lire, 3),
    "rue-ecouter": (rue_ecouter, 1),
    "rue-nourrir": (rue_nourrir, 2),
    "rue-attendre": (rue_attendre, 1),
    "rue-chiner": (rue_chiner, 3),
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
