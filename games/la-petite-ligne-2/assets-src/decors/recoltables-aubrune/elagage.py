"""Élagage des faces que personne ne voit (numpy seul), pour les entrées `elaguer = true`.

Le jeu n'affiche que l'endroit des faces et la caméra reste au-dessus du sol; la visionneuse du
client tourne autour du modèle, toujours au-dessus du sol. Une face que l'on ne voit sous aucun de
ces angles (dos d'une boîte collée à la caisse, verre derrière son boîtier, bout d'arbre dans un
moyeu, dessous posé sur une autre pièce) ne sert à rien et pèse dans le GLB.

Méthode: rendu à faces arrière éliminées, tampon de profondeur au pas de 2 cm, depuis 13 hauteurs
(3 à 90 degrés, dont celles du contrôle des volumes) et 24 caps. Une face est gardée si elle gagne
au moins un pixel dans une vue, ou si elle est trop petite pour qu'un pixel la touche (moins de
6 pixels projetés dans sa meilleure vue). Une face tournée vers le bas dans toutes les vues part.
Les égalités de profondeur (faces confondues) gardent les deux faces.
"""

from __future__ import annotations

import math

import numpy as np

HAUTEURS = (3, 8, 10, 18, 26, 30, 35, 45, 55, 65, 75, 85, 90)
CAPS = 24
PAS = 0.02
PETITE = 6.0
LOT = 24


def _vues():
    for h in HAUTEURS:
        caps = 1 if h >= 89 else CAPS
        for k in range(caps):
            a, e = k / caps * 2 * math.pi + 0.13, math.radians(h)
            yield -np.array((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)))


def _rendu(Q, avant, det, lo, nu, nv):
    """Pixels gagnés par chaque face dans une vue (Q: positions projetées (n, 3, 3))."""
    n = len(Q)
    zbuf = np.full(nu * nv, np.inf)
    i0 = np.floor((Q[:, :, 0].min(1) - lo[0]) / PAS).astype(np.int64)
    j0 = np.floor((Q[:, :, 1].min(1) - lo[1]) / PAS).astype(np.int64)
    i1 = np.ceil((Q[:, :, 0].max(1) - lo[0]) / PAS).astype(np.int64)
    j1 = np.ceil((Q[:, :, 1].max(1) - lo[1]) / PAS).astype(np.int64)
    utiles = np.nonzero(avant & (np.abs(det) > 1e-12))[0]
    e1 = Q[:, 1, :2] - Q[:, 0, :2]
    e2 = Q[:, 2, :2] - Q[:, 0, :2]

    def echantillons(ts, large, haut):
        gi = i0[ts, None, None] + np.arange(large)[None, :, None]
        gj = j0[ts, None, None] + np.arange(haut)[None, None, :]
        gi, gj = np.broadcast_arrays(gi, gj)
        px = lo[0] + (gi + 0.5) * PAS - Q[ts, 0, 0, None, None]
        py = lo[1] + (gj + 0.5) * PAS - Q[ts, 0, 1, None, None]
        d = det[ts, None, None]
        b1 = (px * e2[ts, 1, None, None] - py * e2[ts, 0, None, None]) / d
        b2 = (e1[ts, 0, None, None] * py - e1[ts, 1, None, None] * px) / d
        dedans = (b1 >= 0) & (b2 >= 0) & (b1 + b2 <= 1) & (gi <= i1[ts, None, None]) & (gj <= j1[ts, None, None])
        z = Q[ts, 0, 2, None, None] * (1 - b1 - b2) + Q[ts, 1, 2, None, None] * b1 + Q[ts, 2, 2, None, None] * b2
        qui = np.broadcast_to(ts[:, None, None], gi.shape)
        return (gi * nv + gj)[dedans], z[dedans], qui[dedans]

    taille = np.maximum(i1 - i0, j1 - j0) + 1
    paquets = []
    petits = utiles[taille[utiles] <= LOT]
    for k in range(0, len(petits), 400):
        paquets.append(echantillons(petits[k:k + 400], LOT, LOT))
    for t in utiles[taille[utiles] > LOT]:
        paquets.append(echantillons(np.array([t]), int(i1[t] - i0[t]) + 1, int(j1[t] - j0[t]) + 1))
    if not paquets:
        return np.zeros(n)
    idx = np.concatenate([p[0] for p in paquets])
    z = np.concatenate([p[1] for p in paquets])
    qui = np.concatenate([p[2] for p in paquets])
    np.minimum.at(zbuf, idx, z)
    gagnant = z <= zbuf[idx] + 1e-6
    return np.bincount(qui[gagnant], minlength=n)


def faces_vues(P: np.ndarray) -> np.ndarray:
    """P: positions des faces (n, 3, 3). Rend le masque des faces à garder."""
    n = len(P)
    gagne = np.zeros(n)
    aire = np.zeros(n)
    jamais_avant = np.ones(n, bool)
    N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    for d in _vues():
        u = np.cross(d, (0.0, 1.0, 0.0) if abs(d[1]) < 0.99 else (1.0, 0.0, 0.0))
        u /= np.linalg.norm(u)
        v = np.cross(u, d)
        Q = np.stack([P @ u, P @ v, P @ d], axis=2)
        avant = (N @ d) < 0
        jamais_avant &= ~avant
        lo = Q[:, :, :2].reshape(-1, 2).min(0) - PAS
        hi = Q[:, :, :2].reshape(-1, 2).max(0) + PAS
        nu, nv = int((hi[0] - lo[0]) / PAS) + 2, int((hi[1] - lo[1]) / PAS) + 2
        e1 = Q[:, 1, :2] - Q[:, 0, :2]
        e2 = Q[:, 2, :2] - Q[:, 0, :2]
        det = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
        aire = np.maximum(aire, np.where(avant, np.abs(det) / 2 / PAS / PAS, 0.0))
        gagne = np.maximum(gagne, _rendu(Q, avant, det, lo, nu, nv))
    return (gagne > 0) | ((aire < PETITE) & ~jamais_avant)


def elaguer(s) -> int:
    """Retire de l'atelier les faces que personne ne voit. Rend le nombre de faces retirées."""
    if s.noeuds:
        raise SystemExit("élagage: un modèle à parties mobiles n'est pas élagué (les faces cachées au repos se voient en mouvement)")
    P = np.array([t[1] for t in s.tris], dtype=float)
    garde = faces_vues(P)
    s.tris = [t for t, g in zip(s.tris, garde) if g]
    return int((~garde).sum())
