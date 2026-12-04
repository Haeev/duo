"""Sons du jeu de quilles de la Halte (Aubrune): boule lâchée, roulement sur le bois, quilles de
bois qui tombent, chef de gare, butée, rigole, sortie dans la terre, saut au joint, tronc, lot, record.

Même couleur que les lots précédents (bois, fer doux, craie, clochettes en sol majeur), même
chaîne: chaque fabrique rend un tableau mono à 48 kHz que `generer.ecrire` normalise et encode.
Fondamentales du bois au-dessus de 200 Hz (haut-parleurs de portable).

Calage sur la simulation (`src/simulation/quilles/modele.ts`, fiche `quilles-de-la-halte.json`): la
boule part à `speedMin + speedSpan * force` et ralentit de `friction` (m/s2, constante). Le roulement
dure donc jusqu'au choc, et ce temps ne dépend que de la force: le roulement est rendu en une
version par tranche de force (`TRANCHES`), de la durée exacte de la course jusqu'à la première
quille. Les chocs, eux, sont des fichiers courts que la table des sons retarde du même temps
(`delay` des règles de `evenements.json`, écrites par `quilles_donnees.py`).
"""

from __future__ import annotations

from typing import Callable

import numpy as np

import dsp
from dsp import SR, env_ar, env_exp, n_ech, modes, poser, toile
from sons_aubrune import bois, hz, tinte

# --- Calage sur la piste (fiche du jeu, m et m/s) ---------------------------------------------------
FROTTEMENT = 0.55
VITESSE_MIN, VITESSE_ECART = 1.6, 2.8
JOINT = 2.8
PREMIERE_QUILLE = 4.5 - 0.07 - 0.045  # centre de la quille 1 moins le contact
BUTEE = 5.4
LARGEUR_LATTE = 0.14  # une latte du chêne sous la boule: le grain du roulement

# Tranches de force (millièmes) des roulements: étroites quand la force est faible, car le temps
# de course y varie vite. Au-dessus de 900 la boule saute au joint (son propre fichier).
TRANCHES = [(200, 270), (270, 330), (330, 400), (400, 480), (480, 570), (570, 670), (670, 780), (780, 901)]


def vitesse0(force_milli: float) -> float:
    return VITESSE_MIN + VITESSE_ECART * force_milli / 1000.0


def temps_pour(force_milli: float, distance: float) -> float | None:
    """Secondes pour parcourir `distance` (m), ou None si la boule s'arrête avant."""
    v0 = vitesse0(force_milli)
    d = v0 * v0 - 2 * FROTTEMENT * distance
    if d < 0:
        return None
    return (v0 - d ** 0.5) / FROTTEMENT


def milieu(tranche: tuple[int, int]) -> float:
    return (tranche[0] + min(tranche[1], 900)) / 2


def impact(i: int) -> float:
    """Instant (s) du premier choc contre les quilles pour la tranche i."""
    t = temps_pour(milieu(TRANCHES[i]), PREMIERE_QUILLE)
    assert t is not None  # les tranches commencent au-dessus de la force minimale d'arrivée
    return t


def butee(i: int) -> float:
    """Instant (s) où la boule atteint la butée, un peu rallongé: les chocs sur les quilles la ralentissent."""
    t = temps_pour(milieu(TRANCHES[i]), BUTEE)
    return (t if t is not None else impact(i) + 0.6) * 1.08


# --- Briques -----------------------------------------------------------------------------------------

def roulement(g: np.random.Generator, duree: float, force_milli: float, fin_douce: float = 0.04,
              joint: bool = True) -> np.ndarray:
    """Boule de buis qui roule sur le chêne: grondement filtré qui suit la vitesse, tic des lattes
    (une par 0,14 m), petit « tac » au joint de la planche à 2,8 m."""
    n = n_ech(duree)
    t = np.arange(n) / SR
    v0 = vitesse0(force_milli)
    v = np.maximum(v0 - FROTTEMENT * t, 0.15)
    s = v0 * t - 0.5 * FROTTEMENT * t * t
    rotation = v / 0.44  # tours par seconde (boule de 14 cm)
    phase = np.cumsum(rotation) / SR
    corps = dsp.pbande(g.standard_normal(n), 220, 3200)
    corps = dsp.pb_variable(corps, lambda tt: 700 + 700 * float(np.interp(tt, t, v)))
    module = 1 + 0.28 * np.sin(2 * np.pi * phase) + 0.1 * np.sin(2 * np.pi * phase * 2.3 + 1.0)
    y = corps * module * (0.45 + 0.55 * np.clip(v / v0, 0, 1))
    # Tic des lattes: un petit clic à chaque latte franchie, plus rapide quand la boule va vite.
    franchies = np.flatnonzero(np.diff(np.floor(s / LARGEUR_LATTE)) > 0)
    tics = toile(duree)
    for k in franchies:
        poser(tics, dsp.clic(g, 900, 3800, 0.004, 0.0012) * g.uniform(0.5, 1.0), k / SR)
    y = y + tics * 0.55
    if joint and s[-1] > JOINT:
        i_j = int(np.argmax(s >= JOINT))
        poser(y, bois(g, 340, 0.12, 0.05, 0.9) * 0.9, i_j / SR)
    return dsp.fondu(y, 0.012, fin_douce)


def choc_boule(g: np.random.Generator, force: float = 1.0) -> np.ndarray:
    """La boule de buis frappe une quille: « tac » sec, dur et clair."""
    y = toile(0.22)
    poser(y, modes(n_ech(0.15), [(g.uniform(1250, 1450), 0.8, 0.045), (g.uniform(2300, 2600), 0.6, 0.03),
                                 (g.uniform(3600, 4200), 0.25, 0.02)], g, 0.0002) * force, 0.0)
    poser(y, bois(g, g.uniform(420, 480), 0.16, 0.07, 0.6) * 0.6 * force, 0.0)
    return y


def quille_au_sol(g: np.random.Generator, f: float, force: float = 1.0) -> np.ndarray:
    """Une quille de bois qui touche le plancher: « tok » creux, un peu plus grave que le choc."""
    return bois(g, f, 0.2, 0.09, 0.45) * force


def quille_qui_roule(g: np.random.Generator, duree: float) -> np.ndarray:
    """Une quille couchée qui roule en arc sur le bois: grondement irrégulier qui s'éteint."""
    n = n_ech(duree)
    y = dsp.pbande(g.standard_normal(n), 260, 1800)
    t = np.arange(n) / SR
    y *= (1 + 0.5 * np.sin(2 * np.pi * (6 - 3 * t / duree) * t + g.uniform(0, 6))) * env_exp(n, duree * 0.35, 0.02)
    return y


def tapis_de_quilles(g: np.random.Generator, nombre: int, duree: float, graves: bool = False) -> np.ndarray:
    """Quilles qui tombent les unes sur les autres: coups de bois dont la cadence ralentit et dont
    la force baisse, pour `nombre` quilles tombées."""
    y = toile(duree + 0.3)
    instants = np.sort(g.uniform(0.0, 1.0, nombre * 3) ** 1.4) * duree
    for k, t0 in enumerate(instants):
        force = (0.9 - 0.6 * t0 / duree) * g.uniform(0.6, 1.0)
        f = g.uniform(330, 620) * (0.8 if graves else 1.0)
        poser(y, quille_au_sol(g, f, force), t0)
        if k % 3 == 0:
            poser(y, quille_qui_roule(g, g.uniform(0.15, 0.35)) * 0.3 * force, t0 + 0.02)
    return y


# --- Boule lâchée ---------------------------------------------------------------------------------

def quilles_lache(g: np.random.Generator) -> np.ndarray:
    # Le lanceur pose la boule sur la planche: appui sourd du buis sur le chêne, un petit rebond,
    # puis le début du roulement (le roulement complet suit à l'événement de la boule).
    y = toile(0.5)
    poser(y, bois(g, 260, 0.2, 0.09, 0.8) * 0.9, 0.0)
    poser(y, dsp.pbande(g.standard_normal(n_ech(0.05)), 300, 2500) * env_exp(n_ech(0.05), 0.02, 0.001) * 0.3, 0.0)
    poser(y, bois(g, 300, 0.12, 0.06, 0.5) * 0.35, 0.085)
    poser(y, roulement(g, 0.28, 520, joint=False) * 0.25, 0.14)
    return y


# --- Roulements (une version par tranche de force) -------------------------------------------------

def fabrique_roulement(i: int) -> Callable[[np.random.Generator], np.ndarray]:
    def f(g: np.random.Generator) -> np.ndarray:
        return roulement(g, impact(i), milieu(TRANCHES[i]), 0.015)
    return f


def roulement_court(g: np.random.Generator) -> np.ndarray:
    # Force trop faible: la boule ralentit, le grondement s'éteint, un dernier « toc » quand elle
    # s'immobilise avant les quilles.
    v0 = vitesse0(150)
    duree = v0 / FROTTEMENT * 0.78
    y = roulement(g, duree, 150, 0.35, joint=True)
    return y


def quilles_rigole(g: np.random.Generator) -> np.ndarray:
    # La boule dévie, passe le bord et tombe dans la rigole: le roulement change de timbre (bois
    # creux, plus sourd), un « toc » de chute au bord, puis elle file au fond jusqu'à s'éteindre.
    avant = roulement(g, 1.2, 560, 0.02, joint=True)
    y = toile(3.2)
    poser(y, avant, 0.0)
    poser(y, bois(g, 230, 0.22, 0.1, 0.5) * 0.9, 1.2)
    n = n_ech(1.9)
    t = np.arange(n) / SR
    creux = dsp.pbande(g.standard_normal(n), 200, 1500) * (1 + 0.35 * np.sin(2 * np.pi * 7.5 * t))
    creux = dsp.pb_variable(creux, lambda tt: 1200 - 450 * tt)
    poser(y, creux * env_ar(n, 0.03, 1.1) * 0.6, 1.24)
    poser(y, modes(n_ech(0.8), [(g.uniform(250, 290), 0.8, 0.5)], g, 0.001) * 0.35, 1.25)
    return y


def quilles_hors(g: np.random.Generator) -> np.ndarray:
    # La boule frôle une quille, quitte la planche sur le côté et tombe dans la terre: un dernier
    # grondement sur le bois qui s'éteint, un « pof » sourd (terre meuble, pas de bois), puis
    # quelques graviers qui roulent. Discret: moins de 1,2 s.
    y = toile(1.2)
    poser(y, roulement(g, 0.22, 450, 0.02, joint=False) * 0.6, 0.0)
    n = n_ech(0.25)
    pof = dsp.pb(g.standard_normal(n), 420) * env_exp(n, 0.05, 0.004)
    pof += modes(n, [(g.uniform(110, 130), 0.8, 0.08)], g, 0.001) * 0.4
    poser(y, pof * 1.1, 0.22)
    n = n_ech(0.5)
    t = np.arange(n) / SR
    gravier = dsp.pbande(g.standard_normal(n), 500, 2500) * env_ar(n, 0.02, 0.35)
    gravier *= 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 14 * t * np.exp(-1.5 * t)))
    poser(y, gravier * 0.25, 0.3)
    return y


def quilles_saut(g: np.random.Generator) -> np.ndarray:
    # Trop fort: la boule bondit au joint de la planche (« clonc »), vole, retombe en rebondissant,
    # et les spectateurs murmurent. Le murmure est un bruit de voix sans paroles (formants).
    y = toile(2.6)
    poser(y, roulement(g, 0.74, 940, 0.02, joint=False), 0.0)
    poser(y, bois(g, 205, 0.3, 0.14, 1.0) * 1.0, 0.74)
    poser(y, modes(n_ech(0.2), [(g.uniform(1500, 1700), 0.6, 0.07)], g, 0.0002) * 0.5, 0.74)
    # Atterrissage à 0,34 s du joint, puis deux rebonds de plus en plus courts.
    for k, (quand, force) in enumerate([(1.08, 0.8), (1.25, 0.5), (1.34, 0.3)]):
        poser(y, bois(g, 280 - 20 * k, 0.15, 0.07, 0.6) * force, quand)
    n = n_ech(1.5)
    t = np.arange(n) / SR
    voix = np.zeros(n)
    for f1, f2 in ((520, 1400), (400, 900), (700, 1700)):
        b = dsp.pbande(g.standard_normal(n), f1 * 0.9, f1 * 1.2) + 0.6 * dsp.pbande(g.standard_normal(n), f2 * 0.9, f2 * 1.2)
        voix += b * (0.5 + 0.5 * np.sin(2 * np.pi * g.uniform(2.5, 4.5) * t + g.uniform(0, 6))) ** 1.5
    poser(y, voix * env_ar(n, 0.25, 0.7) * 0.22, 1.05)
    return y


# --- Chutes -------------------------------------------------------------------------------------------

def chute_une(g: np.random.Generator) -> np.ndarray:
    y = toile(1.0)
    poser(y, choc_boule(g), 0.0)
    poser(y, quille_au_sol(g, g.uniform(380, 520), 0.8), 0.12)
    poser(y, quille_qui_roule(g, 0.3) * 0.3, 0.14)
    poser(y, quille_au_sol(g, g.uniform(400, 560), 0.3), 0.3)
    return y


def chute_quelques(g: np.random.Generator) -> np.ndarray:
    y = toile(1.7)
    poser(y, choc_boule(g), 0.0)
    poser(y, tapis_de_quilles(g, 4, 0.8), 0.07, 0.9)
    return y


def chute_beaucoup(g: np.random.Generator) -> np.ndarray:
    y = toile(2.5)
    poser(y, choc_boule(g, 1.0), 0.0)
    poser(y, bois(g, 200, 0.4, 0.2, 0.5) * 0.5, 0.0)
    poser(y, tapis_de_quilles(g, 9, 1.4), 0.05, 1.0)
    poser(y, tapis_de_quilles(g, 5, 1.0, graves=True), 0.5, 0.6)
    return y


def quilles_touche(g: np.random.Generator) -> np.ndarray:
    # La boule frôle une quille qui ne tombe pas: « tac », et la quille branle (trois « tic »
    # de plus en plus rapprochés et faibles).
    y = toile(0.9)
    poser(y, choc_boule(g, 0.9), 0.0)
    t = 0.1
    pas_ = 0.12
    for force in (0.5, 0.35, 0.22, 0.12):
        poser(y, bois(g, g.uniform(500, 600), 0.1, 0.05, 0.4) * force, t)
        t += pas_
        pas_ *= 0.72
    return y


def quilles_chef(g: np.random.Generator) -> np.ndarray:
    # Le chef de gare est touché: un coup de sifflet bref (sol 6, souffle et trille léger) et un
    # « tic » de bois clair, drôle et sans reproche.
    # Le « tac » de la boule vient de `quilles-chute-*`, joué au même instant: ici le sifflet seul.
    y = toile(0.9)
    f = hz(91)
    duree = 0.3
    n = n_ech(duree)
    t = np.arange(n) / SR
    trille = 1 + 0.012 * np.sin(2 * np.pi * 28 * t)
    sifflet = np.sin(2 * np.pi * np.cumsum(f * trille) / SR) + 0.25 * np.sin(2 * np.pi * np.cumsum(2 * f * trille) / SR)
    souffle = dsp.pbande(g.standard_normal(n), 3000, 7000) * 0.25
    poser(y, (sifflet * 0.7 + souffle) * env_ar(n, 0.025, 0.12), 0.06)
    poser(y, bois(g, 450, 0.2, 0.08, 0.3) * 0.5, 0.0)
    return y


def quilles_butee(g: np.random.Generator) -> np.ndarray:
    # La boule vient mourir contre la butée basse: coup sourd et rond du bois plein, un petit
    # rebond, puis deux « tic » en retombant.
    y = toile(1.0)
    poser(y, bois(g, 210, 0.45, 0.22, 0.7) * 1.0, 0.0)
    poser(y, modes(n_ech(0.3), [(g.uniform(130, 160), 0.7, 0.2)], g, 0.001) * 0.3, 0.0)
    poser(y, bois(g, 240, 0.2, 0.09, 0.5) * 0.4, 0.22)
    poser(y, bois(g, 270, 0.12, 0.05, 0.4) * 0.15, 0.36)
    return y


# --- Tronc, lot, record --------------------------------------------------------------------------------

def quilles_tronc(g: np.random.Generator) -> np.ndarray:
    # Une pièce dans le tronc: elle tinte à la fente (métal accordé, ré 7 puis sol 6 en glissant),
    # tombe dans la boîte de bois creuse (« tonk » vers 280 Hz) et se couche en vibrant.
    y = toile(1.2)
    poser(y, tinte(g, 98, 0.5, 0.3) * 0.8, 0.0)
    poser(y, tinte(g, 91, 0.45, 0.25) * 0.45, 0.06)
    poser(y, dsp.clic(g, 2500, 7000, 0.003, 0.001) * 0.4, 0.0)
    poser(y, bois(g, 285, 0.35, 0.18, 0.4) * 0.85, 0.24)
    poser(y, modes(n_ech(0.4), [(g.uniform(2900, 3200), 0.5, 0.18), (g.uniform(4100, 4600), 0.25, 0.1)], g, 0.0003) * 0.45, 0.3)
    poser(y, modes(n_ech(0.25), [(g.uniform(2900, 3200), 0.35, 0.1)], g, 0.0003) * 0.3, 0.42)
    return y


def quilles_lot(g: np.random.Generator) -> np.ndarray:
    # Le lot est gagné: une poignée de pièces versée (cadence qui s'éteint) et deux notes claires
    # qui montent (ré 6, sol 6), joyeux sans fanfare.
    y = toile(1.8)
    t = 0.0
    pas_ = 0.045
    for k in range(11):
        f = g.choice([hz(88), hz(91), hz(95), hz(98)])
        poser(y, modes(n_ech(0.22), [(f * g.uniform(0.98, 1.02), 0.8, 0.14), (f * 2.76, 0.3, 0.07)], g, 0.0003) * g.uniform(0.4, 0.9), t)
        poser(y, dsp.clic(g, 2500, 7000, 0.003, 0.001) * 0.2, t)
        t += pas_
        pas_ *= 1.1
    poser(y, tinte(g, 86, 1.0, 0.8) * 0.7, 0.55)
    poser(y, tinte(g, 91, 1.2, 1.0) * 0.8, 0.78)
    return y


def craie(g: np.random.Generator, duree: float) -> np.ndarray:
    """Craie qui écrit sur l'ardoise: souffle aigu haché par l'adhérence (stick-slip à 70 Hz environ)."""
    n = n_ech(duree)
    t = np.arange(n) / SR
    bruit = dsp.pbande(g.standard_normal(n), 2200, 7500)
    saccade = (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * g.uniform(60, 85) * t))) * (0.7 + 0.3 * np.sin(2 * np.pi * 9 * t))
    return bruit * saccade * env_ar(n, 0.02, 0.05)


def quilles_record(g: np.random.Generator) -> np.ndarray:
    # Record battu: on écrit le nouveau score à la craie (trois traits, un souligné), puis une
    # petite phrase de clochettes qui monte (ré, sol, si: l'accord de sol).
    y = toile(2.6)
    for debut, duree, gain in ((0.0, 0.2, 0.7), (0.26, 0.18, 0.6), (0.50, 0.24, 0.7), (0.82, 0.34, 0.5)):
        poser(y, craie(g, duree), debut, gain)
    poser(y, dsp.pbande(g.standard_normal(n_ech(0.03)), 2000, 6000) * env_exp(n_ech(0.03), 0.01, 0.001) * 0.4, 1.2)
    for k, (m, t0) in enumerate(((86, 1.3), (91, 1.5), (95, 1.7))):
        poser(y, tinte(g, m, 1.1, 0.9) * (0.7 + 0.1 * k), t0)
    return y


# --- Inventaire -------------------------------------------------------------------------------------------

Fabrique = Callable[[np.random.Generator], np.ndarray]

SONS: dict[str, tuple[Fabrique, int]] = {
    "quilles-lache": (quilles_lache, 2),
    "quilles-roulement-court": (roulement_court, 1),
    "quilles-rigole": (quilles_rigole, 1),
    "quilles-hors": (quilles_hors, 2),
    "quilles-saut": (quilles_saut, 1),
    "quilles-chute-une": (chute_une, 3),
    "quilles-chute-quelques": (chute_quelques, 3),
    "quilles-chute-beaucoup": (chute_beaucoup, 3),
    "quilles-touche": (quilles_touche, 2),
    "quilles-chef": (quilles_chef, 1),
    "quilles-butee": (quilles_butee, 1),
    "quilles-tronc": (quilles_tronc, 2),
    "quilles-lot": (quilles_lot, 1),
    "quilles-record": (quilles_record, 1),
}
for _i in range(len(TRANCHES)):
    SONS[f"quilles-roulement-{_i + 1}"] = (fabrique_roulement(_i), 1)


def fichiers() -> list[tuple[str, Fabrique]]:
    """Noms de fichiers (sans extension) et leur fabrique, variantes dépliées."""
    sortie = []
    for nom, (fab, k) in SONS.items():
        if k == 1:
            sortie.append((nom, fab))
        else:
            sortie.extend((f"{nom}-{i}", fab) for i in range(1, k + 1))
    return sortie
