"""Le fond d'Hautefonte: `rue-rumeur`, une ville entendue de loin, en boucle de 32 s.

Direction: `docs/jeux/jeu-1/refonte/hautefonte/11-son.md`, 3.2 (`fond-ville`). Tout est synthétisé, à graine
fixe, et tout se pose en rond (`circulaire`): la fin rejoint le début sans raccord à fondre.

- le grondement: un bruit rose entre 150 et 1 400 Hz, qui respire lentement;
- deux trams qui passent très loin: une enflure de 7 à 9 s, un chant de roue à peine posé dessus;
- une charrette: des fers sur le pavé, étouffés, qui s'éloignent;
- un marteau d'atelier, trois fois quelques coups.

Aucune voix (la foule viendra à part), aucun coup qui dépasse: c'est un fond. Creux de 4 dB à 2 kHz, la bande
de la parole: les deux joueurs se parlent dans la pièce. Fondamentales au-dessus de 150 Hz (portables).

Usage: `duo-python assets-src/son/sons_ville.py` écrit le fichier et affiche ses mesures;
`--sans-rendu` mesure le fichier livré.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))

import tempfile  # noqa: E402

import numpy as np  # noqa: E402
from scipy.io import wavfile  # noqa: E402

import dsp  # noqa: E402
from dsp import SR, n_ech, poser, toile  # noqa: E402

DUREE = 32.0
QUALITE = 1.0  # un fond sans aigus: un cran sous les effets, pour tenir 0,19 Mo
SORTIE = Path(__file__).resolve().parents[2] / "assets" / "commun" / "son" / "effets" / "rue-rumeur.ogg"
CIBLE_LUFS = -16.0 + 3.01  # la boucle est mono, comme les autres ambiances (`generer.py`)
PLAFOND_DBTP = -2.0
RACCORD = 5.6  # où couper la boucle (s): 40 endroits essayés, celui où le codage laisse le moins de trace


def respiration(tours: tuple[int, ...], creux: float, g: np.random.Generator) -> np.ndarray:
    """Houle lente entre `creux` et 1, faite d'un nombre entier de tours: elle se referme sur la boucle."""
    t = np.arange(n_ech(DUREE)) / n_ech(DUREE)
    h = sum(np.sin(2 * np.pi * (k * t + g.uniform())) / k for k in tours)
    h = (h - h.min()) / (h.max() - h.min())
    return creux + (1 - creux) * h


def grondement(g: np.random.Generator) -> np.ndarray:
    n = n_ech(DUREE)
    grave = dsp.filtre_circulaire(dsp.bruit_spectral(n, g, -4.0, 40, 4000), dsp.gain_bande(150, 520))
    clair = dsp.filtre_circulaire(dsp.bruit_spectral(n, g, -3.0, 40, 6000), dsp.gain_bande(450, 1400))
    return grave * respiration((1, 2, 5), 0.6, g) + 0.35 * clair * respiration((2, 3, 7), 0.45, g)


def tram_au_loin(g: np.random.Generator, duree: float, chant: float) -> np.ndarray:
    n = n_ech(duree)
    t = np.arange(n) / SR
    enflure = np.sin(np.pi * t / duree) ** 2
    roue = dsp.pbande(g.standard_normal(n), 220, 700)
    f = chant * (1.02 - 0.04 * t / duree)  # il passe: le chant descend d'un rien
    return enflure * (roue / np.std(roue) + 0.10 * dsp.sinus_glisse(f) * enflure)


def charrette(g: np.random.Generator) -> np.ndarray:
    y = toile(9.0)
    t0 = 0.0
    while t0 < 8.4:
        for retard, force in ((0.0, 1.0), (0.21, 0.7)):
            coup = dsp.modes(n_ech(0.09), [(g.uniform(420, 520), 1.0, 0.05), (g.uniform(880, 1050), 0.4, 0.03)], g, 0.004)
            poser(y, dsp.pb(coup, 1100), t0 + retard, force * float(np.sin(np.pi * min(t0 / 8.6, 1.0))))
        t0 += g.uniform(0.50, 0.56)
    return y


def marteau(g: np.random.Generator, coups: int) -> np.ndarray:
    y = toile(coups * 0.46 + 0.4)
    for k in range(coups):
        coup = dsp.modes(n_ech(0.22), [(612, 1.0, 0.16), (1130, 0.35, 0.09)], g, 0.006)
        poser(y, dsp.pb(coup, 1300), k * 0.46 + g.uniform(0, 0.02), g.uniform(0.75, 1.0))
    return y


def creux_de_la_parole(f: np.ndarray) -> np.ndarray:
    """4 dB de moins à 2 kHz, sur une octave."""
    octaves = np.log2(np.maximum(f, 1.0) / 2000.0)
    return 10 ** (-4.0 * np.exp(-0.5 * (octaves / 0.5) ** 2) / 20.0)


def rumeur() -> np.ndarray:
    g = np.random.default_rng(512)
    y = grondement(g)
    y /= np.std(y)
    for debut, duree, chant, gain in ((3.0, 8.5, 640.0, 0.45), (21.0, 7.0, 575.0, 0.35)):
        poser(y, tram_au_loin(g, duree, chant), debut, gain, circulaire=True)
    poser(y, charrette(g), 12.0, 0.75, circulaire=True)
    for debut, coups in ((8.6, 4), (18.9, 3), (29.8, 5)):
        poser(y, marteau(g, coups), debut, 0.7, circulaire=True)
    y = np.roll(dsp.filtre_circulaire(y - np.mean(y), creux_de_la_parole), -n_ech(RACCORD))
    return dsp.limiter_circulaire(dsp.amener_integree(y, CIBLE_LUFS, circulaire=True), PLAFOND_DBTP)


def ecrire() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "x.wav"
        wavfile.write(str(wav), SR, rumeur().astype(np.float32))
        dsp.encoder_ogg(wav, SORTIE, QUALITE)


def mesurer() -> None:
    x = dsp.mono(dsp.decoder(SORTIE, 1))
    p = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    ecarts = np.abs(np.diff(x))
    courbure = np.abs(np.diff(np.concatenate([x[-4:], x[:4]]), 2))
    centile = np.percentile(np.abs(np.diff(x, 2)), 99.5)
    fenetre = n_ech(0.4)
    niveaux = [20 * np.log10(np.sqrt(np.mean(np.roll(x, -i)[:fenetre] ** 2)) + 1e-12) for i in range(0, len(x), fenetre // 2)]
    print(f"durée {len(x) / SR:.3f} s, {SORTIE.stat().st_size} octets")
    print(f"sonie intégrée {dsp.sonie_integree(dsp.stereo(x), circulaire=True) - 3.01:.1f} LUFS (mono), crête vraie {dsp.crete_vraie_db(x):.1f} dBTP")
    print(f"part sous 150 Hz {100 * p[f < 150].sum() / p.sum():.0f} %, sous 300 Hz {100 * p[f < 300].sum() / p.sum():.0f} %, au-dessus de 1,5 kHz {100 * p[f > 1500].sum() / p.sum():.1f} %")
    print(f"raccord: saut {abs(x[0] - x[-1]) / np.percentile(ecarts, 99.9):.2f} fois le centile 99,9 (1,5 au plus); courbure {courbure.max() / centile:.2f} fois le centile 99,5")
    print(f"niveau sur 0,4 s: de {min(niveaux):.1f} à {max(niveaux):.1f} dB; au raccord {niveaux[-1]:.1f} puis {niveaux[0]:.1f}")


if __name__ == "__main__":
    if "--sans-rendu" not in sys.argv:
        ecrire()
    mesurer()
