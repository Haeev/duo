#!/usr/bin/env python3
"""Mesure les valeurs L* de la planche d'ambiance (Pillow + numpy).

Usage: python3 mesurer_ambiance_rue.py DOSSIER_SVG
DOSSIER_SVG: produit par `python3 ambiance_rue.py --decor DOSSIER_SVG`.
Rend chaque SVG avec rsvg-convert à l'échelle 1 puis mesure sur l'image.
"""
import os
import subprocess
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ambiance_rue as R  # noqa: E402


def lin(rgb):
    a = np.asarray(rgb, dtype=float) / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def lab(rgb):
    a = lin(rgb)
    m = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]])
    xyz = a @ m.T / np.array([0.95047, 1.0, 1.08883])
    g = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * g[..., 1] - 16, 500 * (g[..., 0] - g[..., 1]), 200 * (g[..., 1] - g[..., 2])], -1)


def lab_L(rgb):
    return lab(rgb)[..., 0]


def render(svg, png):
    subprocess.run(["rsvg-convert", svg, "-o", png], check=True)
    return np.asarray(Image.open(png).convert("RGB"))


def patch(img, x, y, r=3):
    x, y = int(round(x)), int(round(y))
    return img[y - r:y + r + 1, x - r:x + r + 1].reshape(-1, 3).mean(0)


def hexrgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def sim(rgb, kind):
    """Simulation de daltonisme (Machado 2009, sévérité 1, sRGB linéaire)."""
    m = {"deuteranopie": [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
         "protanopie": [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]]}[kind]
    b = np.clip(lin(rgb) @ np.array(m).T, 0, 1)
    b = np.where(b <= 0.0031308, b * 12.92, 1.055 * b ** (1 / 2.4) - 0.055)
    return b * 255


def main():
    d = sys.argv[1]
    cols = ["moment", "L*moy image", "décor moy/p99/max", "J1", "J2", "ecart J1-J2", "J1 vs sol", "J2 vs sol", "boite", "lanterne", "esprit", "brume", "décor>66 %"]
    print(" | ".join(cols))
    for k in ("jour", "crepuscule", "nuit", "rallume"):
        full = render(os.path.join(d, f"plein-{k}.svg"), os.path.join(d, f"plein-{k}.png"))
        dec = render(os.path.join(d, f"decor-{k}.svg"), os.path.join(d, f"decor-{k}.png"))
        mas = render(os.path.join(d, f"masque-{k}.svg"), os.path.join(d, f"masque-{k}.png"))
        sky = (mas[..., 0] > 240) & (mas[..., 1] < 20) & (mas[..., 2] > 240)
        Lf = lab_L(full)
        Ld = lab_L(dec)[~sky]
        A = R.AMBIANCES[k]

        def body(x, z):
            b = R.P(x, z, 0)
            return b[0] - 8, b[1] - 12

        def sol(x, z):
            b = R.P(x, z, 0)
            return b[0] + 3.0 * R.S * (-1 if x < 0 else 1), b[1] - 4

        p1 = patch(full, *body(-1.4, 6.0), 2)
        p2 = patch(full, *body(0.9, 6.2), 2)
        sol1 = patch(full, *sol(-1.4, 6.0), 3)
        sol2 = patch(full, *sol(0.9, 6.2), 3)
        bx, by = R.P(2.05, 4.55, 1.2)
        boite = patch(full, bx, by + 8, 2)
        b = R.P(-1.4, 6.0, 0)
        lan = patch(full, b[0] + 17, b[1] - 1.0 * R.SH + 5, 1)
        esp = None
        if A["esprits"]:
            q = R.P(-8.2, 5.2, 0)
            esp = patch(full, q[0], q[1] - 20, 2)
        br = None
        if A["sol_brume"] > 0:
            br = patch(full, 440, R.P(0, 4.9, 0)[1] - 6, 4)

        def L(c):
            return float(lab_L(c))

        row = [k, f"{Lf.mean():.1f}", f"{Ld.mean():.1f}/{np.percentile(Ld, 99):.1f}/{Ld.max():.1f}",
               f"{L(p1):.0f}", f"{L(p2):.0f}", f"{abs(L(p2) - L(p1)):.0f}", f"{L(p1) - L(sol1):+.0f}", f"{L(p2) - L(sol2):+.0f}",
               f"{L(boite):.0f}", f"{L(lan):.0f}", ("-" if esp is None else f"{L(esp):.0f}"), ("-" if br is None else f"{L(br):.0f}"),
               f"{100.0 * float((Ld > 66).mean()):.2f}"]
        print(" | ".join(row))
    print()
    j1, j2 = hexrgb(R.J1), hexrgb(R.J2)
    print("normal L* J1/J2:", f"{float(lab_L(j1)):.0f}/{float(lab_L(j2)):.0f}")
    for kind in ("deuteranopie", "protanopie"):
        a, b = sim(j1, kind), sim(j2, kind)
        print(kind, "L* J1/J2:", f"{float(lab_L(a)):.0f}/{float(lab_L(b)):.0f}", "dE76:", f"{float(np.linalg.norm(lab(a) - lab(b))):.0f}")
    for nom, c in (("lanterne", R.LANT[1]), ("brume nuit", "#5C6B6A"), ("esprit", R.ESPRIT[1])):
        print(nom, c, f"L*={float(lab_L(hexrgb(c))):.0f}")


if __name__ == "__main__":
    main()
