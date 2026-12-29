"""Sons du tramway d'Hautefonte (hautefonte/11-son.md section 4.1): sonnette, freinage, départ,
courbe, portes, perche, poinçon, trajet, rendez-vous et volet du panneau d'horaire.

Synthèse seule, déterministe, mono 48 kHz. Rendu et mesure:
`duo-python assets-src/son/mesurer_lot.py --lot tram`.

Dehors, entre façades: une seule réflexion courte et discrète. Une rame passe toutes les 25 s
réelles: rien d'agressif, les grincements sont bridés au-dessus de 5 kHz. La boucle
`rue-tram-trajet` est livrée avec une amorce de chaque côté (voir `ecrire_boucle`).
"""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Callable

import numpy as np
from scipy.io import wavfile

import dsp
import generer
from dsp import SR, env_ar, env_exp, env_points, modes, n_ech, poser, toile
from sons_aubrune import bois, hz

SOL5, MI5 = 79, 76
JOINT_M = 12.0  # écart des joints de rail
ESSIEUX_M = 2.0  # entre les deux essieux d'un bogie

# Boucle de voyage: longueur et amorce (les points de boucle de sons.json en découlent).
BOUCLE_S = 7.2
AMORCE_S = 0.5


def rue(x: np.ndarray, graine: int, humide: float = 0.09) -> np.ndarray:
    ir = dsp.ir_salle(0.3, 0.045, 0.4, graine)
    return dsp.reverbe_mono(x, ir, humide)[: len(x)]


def laiton(g: np.random.Generator, midi: int, duree: float, t60: float) -> np.ndarray:
    """Clochette de laiton sur ressort: coup franc, rebond du battant, voile du ressort."""
    f = hz(midi)
    n = n_ech(duree)
    t = np.arange(n) / SR
    partiels = [(f, 1.0, t60), (f * 2.0, 0.28, t60 * 0.6), (f * 2.76, 0.26, t60 * 0.4), (f * 5.4, 0.07, t60 * 0.15)]
    y = modes(n, partiels, g, 0.0005)
    y *= 1.0 + 0.22 * np.sin(2 * np.pi * 17.0 * t) * np.exp(-t / 0.22)
    rebond = modes(n_ech(0.18), [(f, 0.3, 0.12), (f * 2.76, 0.12, 0.07)], g, 0.0008)
    poser(y, rebond, 0.042)
    poser(y, dsp.clic(g, 2500, 7000, 0.006, 0.0015) * 0.25, 0.0)
    return y


def sonnette(g: np.random.Generator) -> np.ndarray:
    y = toile(0.9)
    poser(y, laiton(g, SOL5, 0.89, 0.75), 0.01)
    poser(y, laiton(g, MI5, 0.66, 0.7) * 1.05, 0.25)
    return dsp.fondu(rue(y, 51, 0.12), 0.0, 0.12)


def joint(g: np.random.Generator) -> np.ndarray:
    """Un essieu sur un joint de rail encastré: choc mat, peu de ferraille."""
    n = n_ech(0.16)
    f = g.uniform(230, 270)
    y = modes(n, [(f, 1.0, 0.08), (f * 2.2, 0.6, 0.06), (f * 4.3, 0.25, 0.035)], g, 0.0006)
    y += dsp.pbande(g.standard_normal(n), 500, 2500) * env_exp(n, 0.008, 0.0005) * 0.55
    return y


def freinage(g: np.random.Generator) -> np.ndarray:
    y = toile(2.5)
    n = n_ech(1.7)
    t = np.arange(n) / SR
    roule = dsp.pbande(g.standard_normal(n), 160, 700) * env_points(n, [(0, 0), (0.15, 0.8), (1.2, 0.45), (1.7, 0)])
    poser(y, roule * 0.5, 0.0)
    patins = dsp.pbande(g.standard_normal(n), 1400, 3800) * env_points(n, [(0, 0), (0.3, 0.5), (1.35, 1.0), (1.55, 0)])
    patins *= 0.75 + 0.25 * np.sin(2 * np.pi * np.cumsum(23 - 9 * t) / SR)
    poser(y, patins * 0.32, 0.0)
    f = 1750 - 330 * t / 1.7
    chant = dsp.sinus_glisse(f) + 0.35 * dsp.sinus_glisse(f * 1.51)
    poser(y, chant * env_points(n, [(0, 0), (0.45, 0.02), (1.3, 0.09), (1.55, 0)]), 0.0)
    poser(y, joint(g) * 0.35, 0.35)
    poser(y, joint(g) * 0.28, 0.98)
    poser(y, bois(g, 260, 0.14, 0.07, 0.3) * 0.45, 1.55)  # l'arrêt
    m = n_ech(0.85)
    soupir = dsp.pb_variable(dsp.ph(g.standard_normal(m), 700), lambda s: 6500 - 5200 * min(s / 0.8, 1.0))
    poser(y, soupir * env_points(m, [(0, 0), (0.05, 1.0), (0.3, 0.45), (0.85, 0)]) * 0.42, 1.63)
    return dsp.fondu(rue(y, 52), 0.02, 0.05)


def depart(g: np.random.Generator) -> np.ndarray:
    duree = 4.8
    n = n_ech(duree)
    t = np.arange(n) / SR
    # Le moteur: la fondamentale monte, les harmoniques portent le son sur les petits haut-parleurs.
    f = 85 + 190 * (t / duree) ** 0.85
    phase = 2 * np.pi * np.cumsum(f) / SR
    moteur = sum(a * np.sin(k * phase + g.uniform(0, 6)) for k, a in ((1, 0.35), (2, 0.6), (3, 0.5), (4, 0.3), (6, 0.18), (9, 0.07)))
    moteur *= env_points(n, [(0, 0), (0.35, 0.75), (1.8, 1.0), (duree, 0.6)])
    roule = dsp.pbande(g.standard_normal(n), 180, 1100) * np.clip(t / 3.0, 0, 1)
    y = moteur * 0.22 + roule * 0.2
    # Joints tous les 12 m d'une rame qui accélère (x = a t² / 2): les chocs se rapprochent.
    a = 3.6
    for k in range(8):
        for essieu in (0.0, ESSIEUX_M):
            quand = np.sqrt(2 * (1.2 + k * JOINT_M + essieu) / a)
            if quand < duree - 0.2:
                poser(y, joint(g) * (0.9 if essieu == 0 else 0.7), float(quand))
    # Elle s'éloigne: le niveau tombe et les aigus se ferment.
    y *= env_points(n, [(0, 1), (2.2, 1), (3.4, 0.55), (duree, 0.03)])
    y = dsp.pb_variable(y, lambda s: 6000 if s < 2.0 else 6000 * (900 / 6000) ** ((s - 2.0) / (duree - 2.0)))
    return dsp.fondu(rue(y, 53, 0.14), 0.02, 0.4)


def courbe(g: np.random.Generator) -> np.ndarray:
    duree = 3.0
    n = n_ech(duree)
    t = np.arange(n) / SR
    f = np.interp(t, [0, 0.6, 1.4, 2.1, duree], [1180, 1420, 1360, 1560, 1250])
    f = f * (1 + 0.006 * np.sin(2 * np.pi * 6.3 * t))
    accroche = dsp.pb(g.standard_normal(n), 30)
    accroche = np.clip(0.65 + 0.35 * accroche / (np.std(accroche) + 1e-12), 0.15, 1.3)
    chant = dsp.sinus_glisse(f) + 0.45 * dsp.sinus_glisse(f * 1.593) + 0.12 * dsp.sinus_glisse(f * 2.41)
    chant *= accroche * env_points(n, [(0, 0), (0.5, 0.55), (1.1, 0.3), (1.9, 1.0), (2.45, 0.35), (duree, 0)])
    frotte = dsp.pbande(g.standard_normal(n), 900, 3200) * env_points(n, [(0, 0), (0.3, 1), (2.4, 0.8), (duree, 0)])
    roule = dsp.pbande(g.standard_normal(n), 180, 700) * env_ar(n, 0.3, 0.8)
    y = chant * 0.2 + frotte * 0.14 + roule * 0.3
    for quand in (0.25, 0.55, 2.35, 2.65):
        poser(y, joint(g) * 0.45, quand)
    return dsp.fondu(rue(dsp.pb(y, 4800), 54, 0.12), 0.05, 0.25)


def portes(g: np.random.Generator) -> np.ndarray:
    y = toile(1.1)
    n = n_ech(0.42)
    soufflet = dsp.pbande(g.standard_normal(n), 500, g.uniform(3200, 4200)) * env_points(n, [(0, 0), (0.06, 1), (0.2, 0.5), (0.42, 0)])
    poser(y, soufflet * 0.38, 0.0)
    m = n_ech(0.55)
    t = np.arange(m) / SR
    rail = dsp.pbande(g.standard_normal(m), 300, 1600) * env_ar(m, 0.1, 0.12)
    rail *= 0.65 + 0.35 * np.sin(2 * np.pi * g.uniform(24, 32) * t)
    poser(y, rail * 0.36, 0.24)
    poser(y, bois(g, g.uniform(270, 340), 0.16, 0.08, 0.35) * 0.85, 0.8)
    poser(y, modes(n_ech(0.1), [(g.uniform(2100, 2600), 0.35, 0.05), (g.uniform(3300, 3900), 0.2, 0.03)], g), 0.87)
    return dsp.fondu(rue(y, 55), 0.01, 0.06)


def perche(g: np.random.Generator) -> np.ndarray:
    y = toile(0.5)
    poser(y, dsp.clic(g, 900, 7000, 0.02, 0.004) * 0.6, 0.012)
    poser(y, modes(n_ech(0.12), [(g.uniform(600, 800), 0.5, 0.07), (g.uniform(1700, 2100), 0.25, 0.04)], g), 0.012)
    n = n_ech(0.46)
    t = np.arange(n) / SR
    f = g.uniform(98, 104)
    bourdon = sum(a * np.sin(2 * np.pi * f * k * t + g.uniform(0, 6)) for k, a in ((3, 1.0), (4, 0.7), (5, 0.6), (7, 0.4), (9, 0.25)))
    gresil = dsp.pbande(g.standard_normal(n), 1500, 5000) * (np.sin(2 * np.pi * f * t) > 0.6)
    poser(y, (bourdon * 0.11 + gresil * 0.1) * env_exp(n, 0.13, 0.01), 0.025)
    return dsp.fondu(rue(y, 56), 0.004, 0.08)


def poincon(g: np.random.Generator) -> np.ndarray:
    y = toile(0.35)
    # Les mâchoires qui se ferment sur le carton, puis le ressort qui les rouvre.
    f = g.uniform(1900, 2300)
    poser(y, modes(n_ech(0.08), [(f, 0.9, 0.035), (f * 1.62, 0.5, 0.025), (620, 0.6, 0.03)], g, 0.0003), 0.012)
    poser(y, dsp.clic(g, 1500, 9000, 0.012, 0.003) * 0.7, 0.012)
    n = n_ech(0.05)
    carton = dsp.pbande(g.standard_normal(n), 700, 3500) * env_ar(n, 0.004, 0.03)
    poser(y, carton * 0.35, 0.02)
    poser(y, modes(n_ech(0.07), [(f * 1.27, 0.35, 0.03), (880, 0.25, 0.025)], g, 0.0003), g.uniform(0.085, 0.1))
    for quand in np.sort(g.uniform(0.11, 0.27, int(g.integers(5, 8)))):
        poser(y, dsp.clic(g, 3000, 8000, 0.004, 0.001) * g.uniform(0.09, 0.2), float(quand))
    return dsp.fondu(y, 0.002, 0.04)


def rendez_vous(g: np.random.Generator) -> np.ndarray:
    # Chacun sa note de la sonnette, l'une après l'autre, puis les deux ensemble.
    y = toile(1.2)
    poser(y, laiton(g, MI5, 0.4, 0.35) * 0.65, 0.01)
    poser(y, laiton(g, SOL5, 0.4, 0.35) * 0.65, 0.17)
    for midi, gain in ((MI5, 0.75), (SOL5, 0.75), (SOL5 + 12, 0.18)):
        poser(y, laiton(g, midi, 0.8, 0.75) * gain, 0.4)
    return dsp.fondu(rue(y, 57, 0.14), 0.0, 0.18)


def tableau(g: np.random.Generator) -> np.ndarray:
    # Les palettes qui défilent puis la dernière qui se cale.
    y = toile(0.4)
    quand = 0.008
    pas = 0.032
    while quand < 0.24:
        poser(y, bois(g, g.uniform(700, 900), 0.04, 0.018, 0.9) * g.uniform(0.35, 0.55), quand)
        quand += pas
        pas *= 1.12
    poser(y, bois(g, 420, 0.12, 0.06, 0.6), 0.27)
    return dsp.fondu(y, 0.002, 0.03)


def trajet(g: np.random.Generator) -> np.ndarray:
    """Une période exacte de la boucle: bruits périodiques, modulations à cycles entiers, coups
    posés en circulaire, réflexion calculée sur deux tours."""
    n = n_ech(BOUCLE_S)
    t = np.arange(n) / SR
    tour = 2 * np.pi * t / BOUCLE_S
    balance = 1.0 + 0.16 * np.sin(2 * tour)  # la caisse tangue, deux fois par tour
    roule = dsp.bruit_spectral(n, g, -5.0, 150, 1800)
    air = dsp.bruit_spectral(n, g, -3.0, 900, 4500)
    y = roule * 0.085 * balance + air * 0.016 * (1.0 + 0.3 * np.sin(2 * tour + 1.3))
    for k, a in ((1, 0.5), (2, 0.6), (3, 0.3), (5, 0.12)):
        f = round(112 * k * BOUCLE_S) / BOUCLE_S
        y += 0.045 * a * np.sin(2 * np.pi * f * t + g.uniform(0, 6)) * (1.0 + 0.1 * np.sin(3 * tour))
    # Un joint tous les 1,8 s (12 m à 6,7 m/s), deux essieux.
    for k in range(4):
        debut = 0.55 + k * BOUCLE_S / 4
        poser(y, joint(g) * g.uniform(0.68, 0.78), debut, circulaire=True)
        poser(y, joint(g) * g.uniform(0.5, 0.57), debut + 0.3, circulaire=True)
    # La caisse qui craque au bout du balancement.
    for debut in (1.45, 5.05):
        craque = dsp.pbande(g.standard_normal(n_ech(0.28)), 500, 1400) * env_ar(n_ech(0.28), 0.12, 0.14)
        craque *= 0.5 + 0.5 * np.sin(2 * np.pi * 31 * np.arange(len(craque)) / SR)
        poser(y, craque * 0.09, debut, circulaire=True)
    ir = dsp.ir_salle(0.25, 0.012, 0.35, 58)
    double = dsp.reverbe_mono(np.concatenate([y, y]), ir, 0.08)
    return double[n: 2 * n]


Fabrique = Callable[[np.random.Generator], np.ndarray]

# identifiant: (fabrique, nombre de variantes); une variante = un fichier `<id>-<n>.ogg`.
SONS: dict[str, tuple[Fabrique, int]] = {
    "rue-tram-sonnette": (sonnette, 1),
    "rue-tram-freinage": (freinage, 1),
    "rue-tram-depart": (depart, 1),
    "rue-tram-courbe": (courbe, 1),
    "rue-tram-portes": (portes, 2),
    "rue-tram-perche": (perche, 2),
    "rue-tram-poincon": (poincon, 2),
    "rue-tram-trajet": (trajet, 1),
    "rue-tram-rendez-vous": (rendez_vous, 1),
    "rue-tram-tableau": (tableau, 1),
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


def ecrire_boucle(nom: str, x: np.ndarray) -> None:
    """Boucle normalisée à -16 LUFS intégrés, entourée de sa fin et de son début: le bruit de
    codage reste loin des points de boucle. Les fondus ne touchent que les amorces."""
    # Deux passes: le limiteur retire un peu de sonie aux joints, la seconde la rend.
    y = generer.normaliser(generer.normaliser(x, True), True)
    a = n_ech(AMORCE_S)
    z = dsp.fondu(np.concatenate([y[-a:], y, y[:a]]), 0.12, 0.05)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "x.wav"
        wavfile.write(str(wav), SR, z.astype(np.float32))
        dsp.encoder_ogg(wav, generer.SORTIE / "effets" / f"{nom}.ogg", 2.0)


def ecrire(nom: str, fab: Fabrique) -> None:
    x = fab(generer.rng(nom))
    if fab is trajet:
        ecrire_boucle(nom, x)
    else:
        generer.ecrire("effets", nom, x)


def mesurer_boucle() -> str:
    """Sur le fichier décodé, entre les points de boucle: saut au raccord rapporté au 99,9e
    centile des sauts ordinaires, et écart de niveau des 50 ms de part et d'autre."""
    x = dsp.mono(dsp.decoder(generer.SORTIE / "effets" / "rue-tram-trajet.ogg", 1))
    debut, fin = n_ech(AMORCE_S), n_ech(AMORCE_S + BOUCLE_S)
    saut = abs(float(x[debut] - x[fin - 1])) / float(np.percentile(np.abs(np.diff(x[debut:fin])), 99.9))
    m = n_ech(0.05)
    avant, apres = (float(np.sqrt(np.mean(v ** 2))) for v in (x[fin - m: fin], x[debut: debut + m]))
    # Ce qui suit le point de fin dans le fichier doit être ce qui suit le point de début.
    suite = float(np.corrcoef(x[debut: debut + m], x[fin: fin + m])[0, 1])
    return (f"boucle {AMORCE_S:.3f} à {AMORCE_S + BOUCLE_S:.3f} s: saut {saut:.2f}, "
            f"niveau {20 * np.log10(apres / avant):+.1f} dB, continuité {suite:.3f}")
