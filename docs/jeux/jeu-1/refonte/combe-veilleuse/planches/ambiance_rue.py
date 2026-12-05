#!/usr/bin/env python3
"""Planche d'ambiance de Combe-Veilleuse: une même rue, quatre moments.

Source de ambiance-rue.svg (puis ambiance-rue.png par rsvg-convert).
Usage:
    python3 ambiance_rue.py                  # écrit ambiance-rue.svg à côté
    python3 ambiance_rue.py --decor DOSSIER  # écrit aussi 4 SVG « décor seul »
                                             # (pour mesurer le L* du décor)

Caméra du jeu: 50 degrés de plongée, 18 m de large. Projection oblique:
x écran = X * s ; y écran = oy + Z * s * sin(50) - H * s * cos(50).
Le « bougé » des traits est déterministe (fonction des coordonnées), donc
une même géométrie se dessine de la même façon aux quatre moments.
Aucun fichier externe; un seul dégradé radial (la vignette, 1 par vignette).
"""
import math
import os
import sys

# ---------------------------------------------------------------- caméra
PW, PH = 940, 470            # une vignette, en pixels
S = PW / 18.0                # pixels par mètre (18 m de large)
SZ = S * math.sin(math.radians(50))   # profondeur au sol
SH = S * math.cos(math.radians(50))   # hauteur
OY = 120                     # ordonnée de Z = 0

INK = "#10181A"


def P(x, z, h=0.0):
    return (PW / 2 + x * S, OY + z * SZ - h * SH)


def wob(x, y, amp):
    """Bougé déterministe de 0 à amp pixels (traits « fatigués » de Combe)."""
    a = math.sin(x * 12.9898 + y * 78.233) * 43758.5453
    b = math.sin(x * 39.346 + y * 11.135) * 24634.6345
    return ((a - math.floor(a)) - 0.5) * 2 * amp, ((b - math.floor(b)) - 0.5) * 2 * amp


def f(v):
    return f"{v:.1f}"


# ---------------------------------------------------------------- palette
def hexmix(a, b, t):
    ca = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    cb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return "#%02X%02X%02X" % tuple(round(ca[i] + (cb[i] - ca[i]) * t) for i in range(3))


# (clair, base, ombre) du nuancier-v02 pour combe_veilleuse
ABANDON = {
    "herbe": ("#8E9A72", "#6B7556", "#3E4637"),
    "pierre": ("#9AA394", "#727B6E", "#434A43"),
    "bois": ("#9A9286", "#726C63", "#45413C"),
    "ardoise": ("#6E7682", "#4E5560", "#2E333B"),
}
# Rallumé: proposition de cette planche (hors nuancier), à valider.
RALLUME = {
    "herbe": ("#8CAA66", "#6A8C4B", "#3D5A2E"),
    "pierre": ("#A89E88", "#8A8068", "#5A5242"),
    "bois": ("#6E9A9A", "#4F7C7E", "#2E4E50"),
    "ardoise": ("#7A7F8E", "#5A5F70", "#363A48"),
}
BRUME = ("#D2DCD8", "#AFC0BC", "#7E928F")
LANT = ("#FFE6B0", "#FFC264", "#D9822E")
ESPRIT = ("#EFFFF0", "#C2EFC6", "#7FBF95")
# Joueurs: écart de clarté (P1 plus sombre que P2) + signe (rond / triangle).
J1 = "#FFA877"
J2 = "#FFF0A0"

AMBIANCES = {
    "jour": dict(
        titre="1. Jour blafard", pal=ABANDON, voile=("#8C9894", 0.30), vign=0.40,
        ombre="#4A5654", sky=BRUME[1], brume=0.0, lampe=0.0, fenetres=False,
        esprits=False, abandon=True, fumee=False, sol_brume=0.0),
    "crepuscule": dict(
        titre="2. Crépuscule", pal=ABANDON, voile=("#5E5A66", 0.55), vign=0.55,
        ombre="#3A3744", sky="#8E8A96", brume=0.0, lampe=0.55, fenetres=False,
        esprits=False, abandon=True, fumee=False, sol_brume=0.5),
    "nuit": dict(
        titre="3. Nuit, avec la lanterne", pal=ABANDON, voile=("#3E4A48", 0.65),
        vign=0.65, ombre="#1C2624", sky="#2E3837", brume=0.0, lampe=1.0,
        fenetres=False, esprits=True, abandon=True, fumee=False, sol_brume=0.9),
    "rallume": dict(
        titre="4. Rallumée, fin de chapitre", pal=RALLUME, voile=("#F0D9A8", 0.10),
        vign=0.30, ombre="#5A5046", sky="#E4D8B8", brume=0.0, lampe=0.35,
        fenetres=True, esprits=False, abandon=False, fumee=True, sol_brume=0.0),
}


# ---------------------------------------------------------------- primitives
class Scene:
    def __init__(self):
        self.out = []

    def add(self, s):
        self.out.append(s)

    def poly(self, pts, fill, sw=2.0, stroke=INK, op=1.0, amp=1.0, close=True, so=1.0):
        q = []
        for x, y in pts:
            dx, dy = wob(x, y, amp)
            q.append((x + dx, y + dy))
        d = " ".join(f"{f(x)},{f(y)}" for x, y in q)
        tag = "polygon" if close else "polyline"
        fl = f'fill="{fill}"' if fill else 'fill="none"'
        fo = f' fill-opacity="{op}"' if fill and op < 1 else ""
        st = f' stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"' if stroke and sw > 0 else ""
        so_ = f' stroke-opacity="{so}"' if so < 1 else ""
        self.add(f'<{tag} points="{d}" {fl}{fo}{st}{so_}/>')

    def line(self, a, b, sw=1.6, stroke=INK, op=1.0, amp=0.8):
        (x1, y1), (x2, y2) = a, b
        d1, d2 = wob(x1, y1, amp), wob(x2, y2, amp)
        o = f' stroke-opacity="{op}"' if op < 1 else ""
        self.add(f'<line x1="{f(x1 + d1[0])}" y1="{f(y1 + d1[1])}" x2="{f(x2 + d2[0])}" y2="{f(y2 + d2[1])}" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round"{o}/>')

    def ell(self, c, rx, ry, fill, sw=0, stroke=INK, op=1.0):
        st = f' stroke="{stroke}" stroke-width="{sw}"' if sw else ""
        fo = f' fill-opacity="{op}"' if op < 1 else ""
        fl = fill if fill else "none"
        self.add(f'<ellipse cx="{f(c[0])}" cy="{f(c[1])}" rx="{f(rx)}" ry="{f(ry)}" fill="{fl}"{fo}{st}/>')

    def text(self, x, y, s, size=14, fill="#E8EEE9", weight="normal", anchor="start"):
        s = s.replace("&", "&amp;")
        self.add(f'<text x="{x}" y="{y}" font-family="DejaVu Sans, sans-serif" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{s}</text>')

    def raw(self, s):
        self.add(s)


def wall(x, v, z=4.5):
    return P(x, z, v)


def tuft(sc, x, z, h, col, ink=True, n=4):
    """Touffe en V qui sort d'un joint: n brins en éventail."""
    bx, by = P(x, z, 0)
    for i in range(n):
        t = (i - (n - 1) / 2) / max(1, (n - 1) / 2)
        tip = (bx + t * h * 9, by - h * 33 * (1 - 0.25 * abs(t)))
        sc.poly([(bx - 2 + i * 1.2, by), tip, (bx + 2 + i * 1.2, by)], col, sw=1.1 if ink else 0, amp=0.5)


# ---------------------------------------------------------------- éléments
def roof_pt(x, s, zE, zR, hE, hR):
    return P(x, zE + (zR - zE) * s, hE + (hR - hE) * s)


def draw_house(sc, A, cfg, pal, t):
    """Une maison: mur de façade (z = 4.5), toit à pente avant."""
    if cfg["etat"] == "cicatrice":
        # un tiers du village reste à l'abandon même rallumé (10 §P1)
        A = dict(A, abandon=True, fenetres=False)
        pal = ABANDON
    x0, x1 = cfg["x0"], cfg["x1"]
    hw, hr = cfg["hw"], cfg["hr"]
    zE, zR = 4.15, 2.5
    herbe, pierre, bois, ard = pal["herbe"], pal["pierre"], pal["bois"], pal["ardoise"]
    ab = cfg["etat"] == "abandon" if A["abandon"] else cfg["etat"] == "cicatrice"

    # toit (pente avant)
    pts = [roof_pt(x0 - 0.3, 0, zE, zR, hw, hr), roof_pt(x1 + 0.3, 0, zE, zR, hw, hr),
           roof_pt(x1 + 0.3, 1, zE, zR, hw, hr), roof_pt(x0 - 0.3, 1, zE, zR, hw, hr)]
    sc.poly(pts, ard[1], sw=2.6)
    # ardoises en écailles: rangées de traits, décalées
    rows = 7
    for r in range(1, rows):
        s = r / rows
        a = roof_pt(x0 - 0.3, s, zE, zR, hw, hr)
        b = roof_pt(x1 + 0.3, s, zE, zR, hw, hr)
        sc.line(a, b, sw=1.2, stroke=ard[2], op=0.9)
        n = int((x1 - x0 + 0.6) / 0.45)
        for k in range(n):
            off = 0.225 if r % 2 else 0.0
            xx = x0 - 0.3 + k * 0.45 + off
            if xx > x1 + 0.3:
                continue
            p1 = roof_pt(xx, s, zE, zR, hw, hr)
            p2 = roof_pt(xx, s - 1.0 / rows, zE, zR, hw, hr)
            sc.line(p1, p2, sw=0.9, stroke=ard[2], op=0.8, amp=0.3)
            if (k * 7 + r * 3) % 5 == 0:
                sc.line((p1[0] + 3, p1[1] - 4), (p1[0] + 9, p1[1] - 4), sw=2.2, stroke=ard[0], op=0.85, amp=0.2)
    # rive et gouttière
    ea = roof_pt(x0 - 0.3, 0, zE, zR, hw, hr)
    eb = roof_pt(x1 + 0.3, 0, zE, zR, hw, hr)
    sc.line(ea, eb, sw=3.2, stroke=INK)
    # cheminée
    cx = cfg["chem"]
    c0 = roof_pt(cx, 0.55, zE, zR, hw, hr)
    c1 = roof_pt(cx + 0.6, 0.55, zE, zR, hw, hr)
    ch = 0.9 * SH
    sc.poly([(c0[0], c0[1]), (c1[0], c1[1]), (c1[0], c1[1] - ch), (c0[0], c0[1] - ch)], pierre[1], sw=2.2)
    sc.poly([(c0[0] - 3, c0[1] - ch), (c1[0] + 3, c1[1] - ch), (c1[0] + 3, c1[1] - ch - 4), (c0[0] - 3, c0[1] - ch - 4)], pierre[2], sw=2)
    cfg["_fum"] = ((c0[0] + c1[0]) / 2, c0[1] - ch - 6)
    # toit crevé: trou franc + chevrons
    if cfg.get("trou") and (A["abandon"] or cfg["etat"] == "cicatrice"):
        hx, hs = cfg["trou"]
        q = [roof_pt(hx, hs, zE, zR, hw, hr), roof_pt(hx + 1.3, hs + 0.04, zE, zR, hw, hr),
             roof_pt(hx + 1.9, hs + 0.3, zE, zR, hw, hr), roof_pt(hx + 1.0, hs + 0.6, zE, zR, hw, hr),
             roof_pt(hx - 0.2, hs + 0.45, zE, zR, hw, hr)]
        sc.poly(q, INK, sw=2, amp=1.5)
        for k in (0.25, 0.6):
            a = roof_pt(hx + 0.1 + k * 1.3, hs - 0.02, zE, zR, hw, hr)
            b = roof_pt(hx + 0.1 + k * 1.3, hs + 0.5, zE, zR, hw, hr)
            sc.line(a, b, sw=2.4, stroke=bois[1])
            sc.line((a[0] + 2.5, a[1]), (b[0] + 2.5, b[1]), sw=1.0, stroke=bois[0])
        if cfg.get("ronce"):
            c = roof_pt(hx + 1.7, hs + 0.28, zE, zR, hw, hr)
            for dx, dy, r in ((0, -8, 11), (-12, -2, 9), (12, -3, 9), (3, -19, 8), (-5, -15, 7)):
                sc.ell((c[0] + dx, c[1] + dy), r, r * 0.8, herbe[1], sw=1.6)
            for dx, dy in ((-6, -10), (7, -14), (0, -2)):
                sc.line((c[0] + dx - 3, c[1] + dy), (c[0] + dx + 3, c[1] + dy - 4), sw=1.2, stroke=herbe[0])
    if cfg.get("rapiece") and not A["abandon"]:
        hx, hs = cfg["rapiece"]
        q = [roof_pt(hx, hs, zE, zR, hw, hr), roof_pt(hx + 1.2, hs, zE, zR, hw, hr),
             roof_pt(hx + 1.2, hs + 0.35, zE, zR, hw, hr), roof_pt(hx, hs + 0.35, zE, zR, hw, hr)]
        sc.poly(q, bois[0], sw=2, amp=0.6)
        for k in range(1, 4):
            sc.line(roof_pt(hx + k * 0.3, hs, zE, zR, hw, hr), roof_pt(hx + k * 0.3, hs + 0.35, zE, zR, hw, hr), sw=1, stroke=bois[2])

    # mur de façade
    sc.poly([wall(x0, 0), wall(x1, 0), wall(x1, hw), wall(x0, hw)], pierre[1], sw=2.6, amp=1.0)
    # pierre: bande claire (brume peinte) au pied, assises
    sc.poly([wall(x0, 0), wall(x1, 0), wall(x1, 0.55), wall(x0, 0.55)], pierre[0], sw=0, op=0.7)
    for k, v in enumerate((0.55, 1.1, 1.65, 2.2, 2.75, 3.3, 3.85)):
        if v >= hw - 0.1:
            break
        sc.line(wall(x0, v), wall(x1, v), sw=1.0, stroke=pierre[2], op=0.55, amp=0.5)
        n = int((x1 - x0) / 0.8)
        for j in range(n):
            xx = x0 + 0.4 + j * 0.8 + (0.4 if k % 2 else 0)
            if xx < x1 - 0.1:
                sc.line(wall(xx, v), wall(xx, v + 0.55), sw=0.8, stroke=pierre[2], op=0.5, amp=0.4)
    # peinture écaillée: aplats clairs / sombres
    for (u, v, w_, h_, c) in cfg.get("plaques", []):
        sc.poly([wall(x0 + u, v), wall(x0 + u + w_, v + 0.1), wall(x0 + u + w_ - 0.1, v + h_), wall(x0 + u + 0.1, v + h_ - 0.1)],
                pierre[0] if c else pierre[2], sw=0, op=0.55, amp=1.0)

    # fenêtres et volets
    for (u, v, kind) in cfg["fen"]:
        wu, wv = 0.95, 1.25
        wx0, wx1 = x0 + u, x0 + u + wu
        sc.poly([wall(wx0 - 0.08, v - 0.08), wall(wx1 + 0.08, v - 0.08), wall(wx1 + 0.08, v + wv + 0.08), wall(wx0 - 0.08, v + wv + 0.08)],
                pierre[0], sw=2, amp=0.5)
        if A["fenetres"] and kind != "pas_de_lumiere":
            sc.poly([wall(wx0, v), wall(wx1, v), wall(wx1, v + wv), wall(wx0, v + wv)], LANT[1], sw=1.6, amp=0.4)
        else:
            sc.poly([wall(wx0, v), wall(wx1, v), wall(wx1, v + wv), wall(wx0, v + wv)], INK, sw=1.6, amp=0.4, op=0.88 if A["abandon"] else 1)
        if A["fenetres"] and kind != "pas_de_lumiere":
            sc.line(wall((wx0 + wx1) / 2, v), wall((wx0 + wx1) / 2, v + wv), sw=1.6)
            sc.line(wall(wx0, v + wv / 2), wall(wx1, v + wv / 2), sw=1.6)
        # état des volets
        e = kind if A["abandon"] else ("droit" if kind != "pas_de_lumiere" else "ferme_propre")
        if kind == "cassee" and A["abandon"]:
            a, b = wall(wx0 + 0.2, v + 0.2), wall(wx1 - 0.2, v + wv - 0.2)
            c, d = wall(wx1 - 0.2, v + 0.2), wall(wx0 + 0.2, v + wv - 0.2)
            sc.line(a, b, sw=1.8, stroke=pierre[0], amp=0.6)
            sc.line(c, d, sw=1.8, stroke=pierre[0], amp=0.6)
            continue
        sh = 0.45
        if e in ("ferme", "ferme_propre"):
            for sx in (wx0 - 0.02, wx0 + wu / 2 - 0.02):
                sc.poly([wall(sx, v - 0.05), wall(sx + wu / 2 + 0.04, v - 0.05), wall(sx + wu / 2 + 0.04, v + wv + 0.05), wall(sx, v + wv + 0.05)],
                        bois[1], sw=2, amp=0.7)
                for k in range(1, 4):
                    sc.line(wall(sx + 0.04, v + wv * k / 4), wall(sx + wu / 2, v + wv * k / 4), sw=0.9, stroke=bois[2], op=0.7, amp=0.3)
        elif e == "entrouvert":  # de guingois, à 20 degrés
            sc.poly([wall(wx0 - 0.02, v), wall(wx0 + sh, v - 0.06), wall(wx0 + sh, v + wv - 0.04), wall(wx0 - 0.02, v + wv)], bois[1], sw=2, amp=0.7)
            sc.poly([wall(wx1 - sh, v + 0.02), wall(wx1 + 0.22, v - 0.08), wall(wx1 + 0.3, v + wv - 0.1), wall(wx1 - sh, v + wv)], bois[1], sw=2, amp=0.7)
        elif e == "pendu":  # pendu à un gond, à 70 degrés
            sc.poly([wall(wx0 - 0.02, v), wall(wx0 + sh, v), wall(wx0 + sh, v + wv), wall(wx0 - 0.02, v + wv)], bois[1], sw=2, amp=0.7)
            sc.poly([wall(wx1 + 0.02, v + wv), wall(wx1 + 0.02 - sh * 0.35, v + wv - 0.1), wall(wx1 + 0.45, v + wv - 1.2), wall(wx1 + 0.8, v + wv - 1.0)], bois[1], sw=2, amp=0.7)
        elif e == "droit":
            for sx, sw_ in ((wx0 - 0.5, 0.45), (wx1 + 0.05, 0.45)):
                sc.poly([wall(sx, v - 0.02), wall(sx + sw_, v - 0.02), wall(sx + sw_, v + wv + 0.02), wall(sx, v + wv + 0.02)], bois[1], sw=2, amp=0.4)
    # porte
    if "porte" in cfg:
        u, kind = cfg["porte"]
        dx0, dx1 = x0 + u, x0 + u + 1.0
        sc.poly([wall(dx0 - 0.1, 0), wall(dx1 + 0.1, 0), wall(dx1 + 0.1, 2.2), wall(dx0 - 0.1, 2.2)], pierre[0], sw=2, amp=0.5)
        if kind == "ouverte":
            sc.poly([wall(dx0, 0), wall(dx1, 0), wall(dx1, 2.1), wall(dx0, 2.1)], INK, sw=1.6, amp=0.4)
            sc.poly([wall(dx1, 0), wall(dx1 + 0.55, 0.05), wall(dx1 + 0.5, 2.0), wall(dx1, 2.1)], bois[1], sw=2, amp=0.5)
        elif kind == "planches":
            sc.poly([wall(dx0, 0), wall(dx1, 0), wall(dx1, 2.1), wall(dx0, 2.1)], bois[2], sw=1.8, amp=0.4)
            sc.poly([wall(dx0 - 0.15, 0.3), wall(dx1 + 0.15, 1.7), wall(dx1 + 0.15, 1.95), wall(dx0 - 0.15, 0.55)], bois[0], sw=1.8, amp=0.6)
            sc.poly([wall(dx0 - 0.15, 1.8), wall(dx1 + 0.15, 0.35), wall(dx1 + 0.15, 0.6), wall(dx0 - 0.15, 2.05)], bois[0], sw=1.8, amp=0.6)
        else:  # fermée (ou rénovée)
            col = bois[1]
            sc.poly([wall(dx0, 0), wall(dx1, 0), wall(dx1, 2.1), wall(dx0, 2.1)], col, sw=2, amp=0.4)
            sc.line(wall((dx0 + dx1) / 2, 0), wall((dx0 + dx1) / 2, 2.1), sw=1.2, stroke=bois[2])
            if A["fenetres"]:
                sc.poly([wall(dx0 + 0.15, 1.3), wall(dx1 - 0.15, 1.3), wall(dx1 - 0.15, 1.9), wall(dx0 + 0.15, 1.9)], LANT[1], sw=1.4, amp=0.3)
        # seuil
        sc.poly([wall(dx0 - 0.2, 0, 4.5), wall(dx1 + 0.2, 0, 4.5), P(dx1 + 0.2, 4.95, 0), P(dx0 - 0.2, 4.95, 0)], pierre[0], sw=1.6, amp=0.4)
        if A["abandon"]:
            tuft(sc, dx0 - 0.1, 4.9, 0.5, herbe[1])
            tuft(sc, dx1 + 0.05, 4.95, 0.4, herbe[0], n=3)
    # enseigne délavée
    if "enseigne" in cfg:
        u, txt = cfg["enseigne"]
        a = wall(x0 + u, 3.0)
        sc.poly([wall(x0 + u, 2.75), wall(x0 + u + 2.2, 2.75), wall(x0 + u + 2.2, 3.3), wall(x0 + u, 3.3)],
                bois[0] if A["abandon"] else bois[1], sw=2, amp=0.6)
        sc.text(f(a[0] + 4), f(a[1] - 6), txt, size=15, fill=INK if A["abandon"] else "#F0E6C8", weight="bold")
    # gouttière décrochée (abandon)
    if cfg.get("gout") and A["abandon"]:
        a = roof_pt(cfg["gout"], 0, zE, zR, hw, hr)
        sc.line((a[0], a[1]), (a[0] + 4, a[1] + 38), sw=3.2, stroke=ard[2])
        sc.line((a[0] + 4, a[1] + 38), (a[0] + 18, a[1] + 60), sw=3.2, stroke=ard[2])
    # herbes au pied du mur et aux joints
    if A["abandon"] or cfg["etat"] == "cicatrice":
        for k in range(int((x1 - x0) / 1.1)):
            xx = x0 + 0.5 + k * 1.1
            if "porte" in cfg and abs(xx - (x0 + cfg["porte"][0] + 0.5)) < 0.8:
                continue
            tuft(sc, xx, 4.6, 0.5 + 0.3 * ((k * 5) % 3) / 2, herbe[1] if k % 2 else herbe[0])
    else:
        # rallumé: pots fleuris sous les fenêtres
        for k in range(int((x1 - x0) / 2.2)):
            xx = x0 + 0.9 + k * 2.2
            b = P(xx, 4.7, 0)
            sc.poly([(b[0] - 7, b[1]), (b[0] + 7, b[1]), (b[0] + 5, b[1] - 9), (b[0] - 5, b[1] - 9)], "#8C5A46", sw=1.4, amp=0.3)
            for dx, c in ((-4, "#D77A8A"), (0, "#E8C060"), (4, "#D77A8A")):
                sc.ell((b[0] + dx, b[1] - 13), 3.2, 3.2, c, sw=0.9)


HOUSES = [
    dict(x0=-9.8, x1=-3.9, hw=3.4, hr=5.1, chem=-6.8, etat="cicatrice",
         fen=[(0.7, 1.0, "pendu"), (3.3, 1.0, "cassee")], porte=(2.0, "ouverte"),
         trou=(-8.6, 0.2), ronce=True, gout=-4.4,
         plaques=[(0.3, 0.7, 1.2, 0.8, 1), (3.8, 1.8, 1.0, 1.1, 0), (2.2, 2.4, 1.1, 0.6, 1)]),
    dict(x0=-3.3, x1=2.3, hw=4.2, hr=6.0, chem=-0.2, etat="ok",
         fen=[(0.6, 1.0, "ferme"), (3.8, 1.0, "entrouvert"), (0.6, 2.85, "entrouvert"), (2.2, 2.85, "ferme"), (3.8, 2.85, "pendu")],
         porte=(2.2, "ferme"), enseigne=(0.5, "FRUITI"), rapiece=(-1.6, 0.5),
         plaques=[(0.2, 0.6, 1.4, 0.9, 0), (3.0, 1.2, 1.5, 1.0, 1), (1.2, 3.0, 1.0, 0.8, 0)]),
    dict(x0=2.9, x1=9.9, hw=4.0, hr=5.7, chem=6.2, etat="ok",
         fen=[(0.7, 0.95, "ferme"), (2.3, 0.95, "ferme"), (5.2, 0.95, "entrouvert"), (0.7, 2.75, "entrouvert"), (3.0, 2.75, "ferme"), (5.2, 2.75, "ferme")],
         porte=(3.7, "planches"), trou=(7.0, 0.35),
         plaques=[(0.4, 1.9, 1.3, 0.9, 1), (4.5, 1.4, 1.2, 1.1, 0), (6.0, 2.2, 0.8, 0.7, 1)]),
]


def draw_bg(sc, A, pal):
    herbe, pierre, ard = pal["herbe"], pal["pierre"], pal["ardoise"]
    sc.raw(f'<rect x="0" y="0" width="{PW}" height="{PH}" fill="{A["sky"]}"/>')
    # crête de la combe derrière les toits, pins en traits d'encre
    top = [(0, 60), (120, 38), (260, 52), (420, 22), (560, 40), (700, 16), (840, 34), (940, 24), (940, 200), (0, 200)]
    sc.poly(top, hexmix(pal["herbe"][2], A["sky"], 0.35), sw=2, amp=1.0)
    for x in range(30, 940, 55):
        y = 70 + 10 * math.sin(x * 0.13)
        sc.line((x, y - 18), (x + 3, y + 12), sw=1.6, stroke=INK, op=0.6)
        sc.line((x - 7, y - 6), (x + 3, y - 18), sw=1.4, stroke=INK, op=0.6)
        sc.line((x + 10, y - 4), (x + 3, y - 18), sw=1.4, stroke=INK, op=0.6)
    # une seule fumée de loin en rallumé: voir cheminées


def draw_ground(sc, A, pal):
    herbe, pierre = pal["herbe"], pal["pierre"]
    yb = P(0, 4.5)[1]
    # rue (pavés) jusqu'au muret sud, puis jardin
    sc.poly([(0, yb), (PW, yb), (PW, P(0, 7.6)[1]), (0, P(0, 7.6)[1])], pierre[1], sw=0)
    # bord du caniveau au pied des murs
    sc.poly([(0, yb), (PW, yb), (PW, yb + 9), (0, yb + 9)], pierre[2], sw=0, op=0.7)
    # pavés: ellipses plates et joints
    k = 0
    for zi in range(0, 9):
        z = 4.8 + zi * 0.33
        for xi in range(-19, 19):
            x = xi * 0.5 + (0.25 if zi % 2 else 0)
            c = P(x, z)
            sc.poly([(c[0] - 10, c[1]), (c[0] - 7, c[1] - 6), (c[0] + 7, c[1] - 6), (c[0] + 10, c[1])],
                    None, sw=0.9, stroke=pierre[2], amp=0.7, close=False, so=0.55)
            k += 1
            if k % 17 == 0 and A["abandon"]:
                tuft(sc, x, z, 0.28, herbe[1], ink=False, n=3)
            elif k % 23 == 0 and not A["abandon"]:
                pass
    # herbe dans les creux au bord sud de la rue (touffes), plus fournie à l'abandon
    gy = P(0, 7.6)[1]
    # jardin / terre-plein au sud
    sc.poly([(0, gy), (PW, gy), (PW, PH), (0, PH)], herbe[1] if A["abandon"] else herbe[0], sw=0)
    for k in range(60):
        x = -9 + (k * 37 % 180) / 10
        z = 7.7 + ((k * 13) % 11) / 10
        tuft(sc, x, z, 0.5 + ((k * 7) % 5) / 10, herbe[2] if k % 3 == 0 else (herbe[0] if k % 3 == 1 else herbe[1]), ink=(k % 4 == 0), n=4)
    # ombre longue des maisons sur la rue
    sh = A["ombre"]
    zig = []
    for xi in range(-20, 21):
        x = xi * 0.5
        zz = 6.1 + 0.35 * math.sin(xi * 0.9) + (0.25 if (xi % 7) == 0 else 0)
        zig.append(P(x, zz))
    sc.poly([(0, yb)] + [(zig[0][0], zig[0][1])] + zig + [(PW, yb)], sh, sw=0, op=0.5 if A["abandon"] else 0.28, amp=0)


def draw_south_wall(sc, A, pal):
    pierre, herbe, bois = pal["pierre"], pal["herbe"], pal["bois"]
    z = 7.6
    sc.poly([P(-9.2, z, 0), P(9.2, z, 0), P(9.2, z, 0.95), P(-9.2, z, 0.95)], pierre[1], sw=2.4, amp=0.9)
    sc.poly([P(-9.2, z, 0.95), P(9.2, z, 0.95), P(9.2, z + 0.4, 0.95), P(-9.2, z + 0.4, 0.95)], pierre[0], sw=2, amp=0.9)
    for k in range(-9, 9):
        sc.line(P(k + 0.5, z, 0), P(k + 0.5, z, 0.9), sw=0.8, stroke=pierre[2], op=0.5, amp=0.4)
    sc.line(P(-9.2, z, 0.5), P(9.2, z, 0.5), sw=0.8, stroke=pierre[2], op=0.5, amp=0.4)
    # brèche dans le muret (abandon) et grille/portillon pendu
    if A["abandon"]:
        sc.poly([P(-2.0, z, 0), P(-1.0, z, 0), P(-1.2, z, 0.75), P(-1.7, z, 0.95), P(-2.0, z, 0.5)], herbe[1], sw=1.8, amp=0.8)
        for x in (-2.5, -0.6, 4.6, 7.3):
            tuft(sc, x, z + 0.35, 0.55, herbe[0])
    else:
        for x in (-6.2, -3.0, 1.0, 5.6, 8.0):
            b = P(x, z + 0.3, 0.95)
            for dx, c in ((-5, "#D77A8A"), (0, "#E8C060"), (5, "#D77A8A")):
                sc.ell((b[0] + dx, b[1] - 5), 3.2, 3.2, c, sw=0.9)


def draw_props(sc, A, pal):
    """Objets laissés en plan: charrette sans roue, chaise, étendoir, vélo."""
    bois, pierre, herbe, ard = pal["bois"], pal["pierre"], pal["herbe"], pal["ardoise"]
    # charrette à bras sans roue, penchée, contre le mur de la maison A
    cx, cz = -6.6, 5.7
    if A["abandon"]:
        sc.poly([P(cx - 0.9, cz - 0.4, 0.45), P(cx + 0.9, cz - 0.4, 0.45), P(cx + 0.9, cz + 0.4, 0.45), P(cx - 0.9, cz + 0.4, 0.45)], bois[0], sw=2, amp=0.6)
        sc.poly([P(cx - 0.9, cz + 0.4, 0.45), P(cx + 0.9, cz + 0.4, 0.45), P(cx + 0.9, cz + 0.4, 0.1), P(cx - 0.9, cz + 0.4, 0.1)], bois[1], sw=2, amp=0.6)
        sc.line(P(cx - 0.9, cz, 0.45), P(cx - 2.0, cz + 0.2, 0.0), sw=3, stroke=bois[2])  # brancards au sol
        sc.line(P(cx - 0.9, cz + 0.5, 0.45), P(cx - 2.0, cz + 0.6, 0.0), sw=3, stroke=bois[2])
        sc.ell(P(cx + 1.4, cz + 0.7, 0.0), 11, 9, None, sw=3.0, stroke=bois[2])  # la roue, couchée à côté
        sc.line(P(cx + 0.9, cz + 0.4, 0.1), P(cx + 0.9, cz + 0.55, 0.0), sw=3, stroke=INK)
    else:
        sc.poly([P(cx - 0.9, cz - 0.4, 0.55), P(cx + 0.9, cz - 0.4, 0.55), P(cx + 0.9, cz + 0.4, 0.55), P(cx - 0.9, cz + 0.4, 0.55)], bois[0], sw=2, amp=0.5)
        sc.poly([P(cx - 0.9, cz + 0.4, 0.55), P(cx + 0.9, cz + 0.4, 0.55), P(cx + 0.9, cz + 0.4, 0.15), P(cx - 0.9, cz + 0.4, 0.15)], bois[1], sw=2, amp=0.5)
        for wx in (-0.7, 0.7):
            sc.ell(P(cx + wx, cz + 0.45, 0.28), 10, 10, bois[2], sw=2)
        for k, c in ((-0.5, "#C86A6A"), (0.0, "#E8C060"), (0.5, "#8CAA66")):
            sc.ell(P(cx + k, cz, 0.7), 7, 6, c, sw=1.2)
    # chaise dehors, face à la vue (dos au mur), côté maison C
    kx, kz = 5.2, 5.6
    s0, s1 = 0.45, 0.45
    sc.poly([P(kx - 0.3, kz - 0.25, 0.45), P(kx + 0.3, kz - 0.25, 0.45), P(kx + 0.3, kz + 0.25, 0.45), P(kx - 0.3, kz + 0.25, 0.45)], bois[0], sw=2, amp=0.4)
    sc.poly([P(kx - 0.3, kz - 0.25, 0.45), P(kx + 0.3, kz - 0.25, 0.45), P(kx + 0.3, kz - 0.25, 1.05), P(kx - 0.3, kz - 0.25, 1.05)], bois[1], sw=2, amp=0.4)
    for dx, dz in ((-0.28, 0.23), (0.28, 0.23), (-0.28, -0.23), (0.28, -0.23)):
        sc.line(P(kx + dx, kz + dz, 0.45), P(kx + dx, kz + dz, 0), sw=2.2, stroke=bois[2])
    # étendoir côté jardin avec une seule pince
    ex, ez = 3.0, 8.35
    sc.line(P(ex - 1.0, ez, 0), P(ex - 1.0, ez, 1.6), sw=3, stroke=bois[2])
    sc.line(P(ex + 1.0, ez, 0), P(ex + 1.0, ez, 1.6), sw=3, stroke=bois[2])
    a, b = P(ex - 1.0, ez, 1.55), P(ex + 1.0, ez, 1.55)
    sc.line(a, (b[0], b[1] + 5), sw=1.2, stroke=INK)
    if A["abandon"]:
        sc.poly([(a[0] + 40, a[1] + 2), (a[0] + 46, a[1] + 2), (a[0] + 46, a[1] + 11), (a[0] + 40, a[1] + 11)], "#D2DCD8" if False else bois[0], sw=1.2, amp=0.2)
    else:
        for k, c in enumerate(("#E8E0C8", "#D77A8A", "#E8E0C8", "#7FA6B0")):
            x0_ = a[0] + 8 + k * 24
            sc.poly([(x0_, a[1] + 2), (x0_ + 18, a[1] + 3), (x0_ + 17, a[1] + 26), (x0_ + 1, a[1] + 25)], c, sw=1.3, amp=0.4)
    # vélo d'enfant couché dans l'herbe (premier plan, à gauche)
    vx, vz = -4.2, 8.4
    if A["abandon"]:
        sc.ell(P(vx - 0.35, vz, 0.0), 10, 7, None, sw=2.2, stroke=INK)
        sc.ell(P(vx + 0.35, vz + 0.05, 0.0), 10, 7, None, sw=2.2, stroke=INK)
        sc.line(P(vx - 0.35, vz, 0.0), P(vx + 0.05, vz - 0.1, 0.2), sw=2.4, stroke=bois[2])
        sc.line(P(vx + 0.05, vz - 0.1, 0.2), P(vx + 0.4, vz + 0.05, 0.0), sw=2.4, stroke=bois[2])
        sc.line(P(vx + 0.4, vz + 0.05, 0.0), P(vx + 0.5, vz + 0.2, 0.25), sw=2.4, stroke=bois[2])
        sc.line(P(vx + 0.38, vz + 0.2, 0.25), P(vx + 0.62, vz + 0.2, 0.25), sw=2.6, stroke=INK)
    else:
        for k in range(2):
            sc.ell(P(vx + k * 0.9, vz - 0.3, 0.0), 6, 5, "#D77A8A", sw=1.2)


def draw_atmosphere(sc, A, pal):
    """Brume peinte (aplats), jamais de dégradé; ne couvre pas les joueurs."""
    lvl = A["sol_brume"]
    if lvl <= 0:
        return
    col = BRUME[1] if A["voile"][0] != "#3E4A48" else "#5C6B6A"
    if A["titre"].startswith("2"):
        col = "#8C8E9A"
    # bandes de brume basses au pied des murs et dans le jardin (3 aplats ondulés)
    for (zz, op) in ((4.5, 0.55), (5.0, 0.40), (7.9, 0.5), (8.6, 0.4)):
        pts = []
        for xi in range(-20, 21):
            x = xi * 0.5
            pts.append(P(x, zz + 0.25 * math.sin(xi * 0.7 + zz), 0))
        top_ = [(x, y - 46 * lvl) for (x, y) in pts]
        sc.poly(top_ + pts[::-1], col, sw=0, op=min(0.85, op * lvl * 1.4), amp=0)


def draw_voile_et_vignette(sc, A, uid, pal):
    c, op = A["voile"]
    sc.raw(f'<rect x="0" y="0" width="{PW}" height="{PH}" fill="{c}" fill-opacity="{op}"/>')
    draw_atmosphere(sc, A, pal)
    sc.raw(f'<defs><radialGradient id="v{uid}" cx="50%" cy="48%" r="75%"><stop offset="55%" stop-color="{INK}" stop-opacity="0"/>'
           f'<stop offset="100%" stop-color="{INK}" stop-opacity="{A["vign"]}"/></radialGradient></defs>')
    sc.raw(f'<rect x="0" y="0" width="{PW}" height="{PH}" fill="url(#v{uid})"/>')


def person(sc, x, z, col, symbol, ring_col, scale=1.0, lantern=False, outline=INK):
    """Joueur: anneau au sol (rond ou triangle), corps, tête, écusson."""
    b = P(x, z, 0)
    r = 0.62
    if symbol == "rond":
        sc.ell(b, r * S, r * SZ, None, sw=3.5, stroke=ring_col)
        sc.ell(b, r * S + 2, r * SZ + 1.5, None, sw=1.2, stroke=INK)
    else:
        pts = [P(x, z - r * 1.1, 0), P(x + r * 1.05, z + r * 0.8, 0), P(x - r * 1.05, z + r * 0.8, 0)]
        sc.poly(pts, None, sw=3.5, stroke=ring_col, amp=0)
        sc.poly(pts, None, sw=1.0, stroke=INK, amp=0)
    # ombre ou flaque propre: petite ellipse d'encre
    sc.ell((b[0], b[1] + 1), 11, 4.5, INK, op=0.45)
    bw = 13
    bh = 1.45 * SH
    head = (b[0], b[1] - bh - 8)
    sc.poly([(b[0] - bw, b[1] - 1), (b[0] + bw, b[1] - 1), (b[0] + bw - 3, b[1] - bh), (b[0] - bw + 3, b[1] - bh)], col, sw=2.4, amp=0.3)
    sc.ell(head, 8.5, 9, "#E8B896", sw=2.2)
    sc.poly([(head[0] - 9, head[1] - 2), (head[0] + 9, head[1] - 2), (head[0] + 8, head[1] - 10), (head[0] - 8, head[1] - 10)], "#5A4638", sw=1.6, amp=0.2)
    ec = (b[0], b[1] - bh * 0.6)
    sc.ell(ec, 5.5, 5.5, "#FFFFFF" if False else "#F4EFE0", sw=1.6)
    if symbol == "rond":
        sc.ell(ec, 2.2, 2.2, INK)
    else:
        sc.poly([(ec[0], ec[1] - 3.5), (ec[0] + 3.2, ec[1] + 2.5), (ec[0] - 3.2, ec[1] + 2.5)], INK, sw=0)
    return b, head, bh


def lantern_obj(sc, x, z, lit):
    b = P(x, z, 0)
    hx, hy = b[0] + 17, b[1] - 1.0 * SH
    sc.line((b[0] + 10, b[1] - 1.1 * SH), (hx, hy - 3), sw=2.4)
    sc.poly([(hx - 6, hy), (hx + 6, hy), (hx + 5, hy + 15), (hx - 5, hy + 15)], LANT[0] if lit else "#E8EEE9", sw=2.2, amp=0.2)
    sc.line((hx - 5, hy - 2), (hx + 5, hy - 2), sw=3.4)
    if lit:
        sc.ell((hx, hy + 8), 2.8, 4, LANT[1])
    return hx, hy + 8


def pool(sc, c, rx, op1, col=LANT[1], ring=True):
    """Flaque de lumière: décalque à deux anneaux nets, au sol."""
    sc.ell(c, rx, rx * math.sin(math.radians(50)), col, op=op1 * 0.45)
    sc.ell(c, rx * 0.6, rx * 0.6 * math.sin(math.radians(50)), col, op=op1 * 0.55)
    if ring:
        sc.ell(c, rx, rx * math.sin(math.radians(50)), None, sw=1.5, stroke=LANT[0], op=1)


def spirit(sc, x, z, pose):
    """Calque de souvenir: croquis d'encre pâle d'un geste habituel, immobile."""
    b = P(x, z, 0)
    fill, edge = ESPRIT[1], INK
    h = 1.6 * SH
    sc.ell((b[0], b[1] + 1), 12, 4.5, ESPRIT[2], op=0.5)
    if pose == "balai":
        sc.poly([(b[0] - 11, b[1]), (b[0] + 11, b[1]), (b[0] + 8, b[1] - h * 0.8), (b[0] - 8, b[1] - h * 0.8)], fill, sw=2.2, op=0.88)
        sc.ell((b[0], b[1] - h * 0.8 - 8), 8, 9, ESPRIT[0], sw=2.2, op=0.92)
        sc.line((b[0] + 9, b[1] - h * 0.55), (b[0] + 24, b[1] + 3), sw=2.4)
        for k in range(3):
            sc.line((b[0] + 20 + k * 3, b[1] + 3), (b[0] + 26 + k * 3, b[1] + 6), sw=1.4)
    elif pose == "assis":
        sc.poly([(b[0] - 9, b[1] - 4), (b[0] + 9, b[1] - 4), (b[0] + 7, b[1] - h * 0.55), (b[0] - 7, b[1] - h * 0.55)], fill, sw=2.2, op=0.88)
        sc.ell((b[0], b[1] - h * 0.55 - 8), 7.5, 8, ESPRIT[0], sw=2.2, op=0.92)
    elif pose == "enfant":
        sc.poly([(b[0] - 7, b[1]), (b[0] + 7, b[1]), (b[0] + 5, b[1] - h * 0.55), (b[0] - 5, b[1] - h * 0.55)], fill, sw=2.2, op=0.88)
        sc.ell((b[0], b[1] - h * 0.55 - 7), 6.5, 7, ESPRIT[0], sw=2.2, op=0.92)
        sc.line((b[0] + 6, b[1] - h * 0.4), (b[0] + 16, b[1] - h * 0.62), sw=2)  # fait coucou à la fenêtre


def smoke(sc, p, n=3):
    for k in range(n):
        sc.ell((p[0] + k * 6 + 3 * math.sin(k), p[1] - 12 - k * 15), 9 + k * 3, 7 + k * 2.4, "#D2DCD8", sw=1.4, op=0.9 - k * 0.18)


def build_panel(key, uid, decor_only=False, masque=False):
    A = dict(AMBIANCES[key])
    if decor_only:
        A["sol_brume"] = 0.0  # la brume est de l'atmosphère, pas du décor
    if masque:
        A["sky"] = "#FF00FF"  # repère du ciel pour exclure ses pixels de la mesure
    pal = A["pal"]
    sc = Scene()
    sc.raw(f'<clipPath id="c{uid}"><rect x="0" y="0" width="{PW}" height="{PH}"/></clipPath><g clip-path="url(#c{uid})">')
    draw_bg(sc, A, pal)
    for ax0, ax1 in ((-3.95, -3.25), (2.25, 2.95)):
        sc.poly([P(ax0, 4.5, 0), P(ax1, 4.5, 0), P(ax1, 2.6, 2.6), P(ax0, 2.6, 2.6)], pal["pierre"][2], sw=0)
    for i, h in enumerate(HOUSES):
        cfg = dict(h)
        if not A["abandon"] and cfg["etat"] == "ok":
            pass
        draw_house(sc, A, cfg, pal, i)
        h["_fum"] = cfg.get("_fum")
    draw_ground(sc, A, pal)
    # herbes aux joints de la rue (abandon), déjà dans le sol
    draw_south_wall(sc, A, pal)
    draw_props(sc, A, pal)
    if not masque:  # le masque est le décor brut: ni voile ni vignette
        draw_voile_et_vignette(sc, A, uid, pal)

    if not decor_only:
        # ------ couche de jeu: hors voile (valeurs hautes), au-dessus de la vignette
        p1x, p1z, p2x, p2z = -1.4, 6.0, 0.9, 6.2
        night = A["lampe"] >= 0.9
        dusk = 0.3 < A["lampe"] < 0.9
        if A["lampe"] > 0:
            op = {1.0: 0.55, 0.55: 0.32, 0.35: 0.2}.get(A["lampe"], 0.3)
            pool(sc, P(p1x, p1z), (2.0 if night else (1.4 if dusk else 1.1)) * S, op)
            sc.raw("")
        # flaque propre de P2 (chaude, plus petite)
        if A["lampe"] > 0:
            pool(sc, P(p2x, p2z), (1.1 if night else 0.9) * S, 0.35 if night else 0.22)
        # fenêtres allumées: lueur au sol devant la porte B (rallumé)
        if A["fenetres"]:
            pool(sc, P(-0.1, 5.3), 1.9 * S, 0.14, ring=False)
            pool(sc, P(6.3, 5.3), 1.9 * S, 0.14, ring=False)
        # esprits (nuit): calques de souvenir, immobiles, à plus de 4 m des joueurs
        if A["esprits"]:
            spirit(sc, -8.2, 5.2, "balai")
            spirit(sc, 5.2, 5.5, "assis")
            spirit(sc, -3.6, 5.2, "enfant")
        # objet interactif: la boîte à lettres de la maison B (cible d'action)
        bx, by = P(2.05, 4.55, 1.2)
        sc.poly([(bx - 8, by), (bx + 8, by), (bx + 8, by + 13), (bx - 8, by + 13)], ("#EDEFE6" if A["lampe"] == 0 or A["fenetres"] else LANT[0]), sw=2.2, amp=0.3)
        sc.line((bx - 5, by + 4), (bx + 5, by + 4), sw=1.4)
        # fumée (rallumé), cheminée de B et C
        if A["fumee"]:
            for h in HOUSES[1:]:
                if h.get("_fum"):
                    smoke(sc, h["_fum"])
        # joueurs
        person(sc, p2x, p2z, J2, "triangle", J2)
        person(sc, p1x, p1z, J1, "rond", J1)
        lantern_obj(sc, p1x, p1z, A["lampe"] > 0.5 or A["fenetres"])
    sc.raw("</g>")
    return "\n".join(sc.out)


LEGENDES = {
    "jour": "Jour blafard: voile gris-vert, ombres longues, aucune flaque de soleil. Les deux joueurs sont les seules taches chaudes.",
    "crepuscule": "Crépuscule: voile gris prune, brume basse qui monte. La lanterne s'allume, les flaques naissent. L'heure la plus lugubre.",
    "nuit": "Nuit: voile sombre, brume plus sombre que la lanterne. Flaque ambre, trois calques de souvenir pâles à plus de 4 m.",
    "rallume": "Rallumée: fenêtres ambrées, fumées, volets droits, pots fleuris. La maison de gauche garde son toit crevé (cicatrice).",
}


def sheet(decor_only=False, only=None):
    M = 12
    TOP = 54
    CAP = 50
    W = PW * 2 + M * 3
    H = TOP + (PH + CAP) * 2 + M * 3
    sc = Scene()
    sc.raw(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
    sc.raw(f'<rect width="{W}" height="{H}" fill="#1C2624"/>')
    sc.text(M, 34, "Combe-Veilleuse: la même rue en quatre moments (caméra du jeu, 50 degrés, 18 m de large)", size=20, weight="bold")
    keys = ["jour", "crepuscule", "nuit", "rallume"]
    for i, k in enumerate(keys):
        cx = M + (i % 2) * (PW + M)
        cy = TOP + (i // 2) * (PH + CAP + M)
        sc.raw(f'<g transform="translate({cx},{cy})">')
        sc.raw(build_panel(k, i, decor_only))
        sc.raw(f'<rect x="0" y="0" width="{PW}" height="{PH}" fill="none" stroke="{INK}" stroke-width="3"/>')
        sc.raw("</g>")
        sc.text(cx, cy + PH + 20, AMBIANCES[k]["titre"], size=15, weight="bold")
        sc.text(cx, cy + PH + 40, LEGENDES[k], size=11.5, fill="#C8D2CE")
    sc.raw("</svg>")
    return "\n".join(sc.out)


def single(key, decor_only, masque=False):
    i = ["jour", "crepuscule", "nuit", "rallume"].index(key)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{PW}" height="{PH}" viewBox="0 0 {PW} {PH}">'
            + build_panel(key, i, decor_only, masque) + "</svg>")


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "ambiance-rue.svg"), "w", encoding="utf-8") as fh:
        fh.write(sheet())
    if "--decor" in sys.argv:
        d = sys.argv[sys.argv.index("--decor") + 1]
        os.makedirs(d, exist_ok=True)
        for k in ("jour", "crepuscule", "nuit", "rallume"):
            with open(os.path.join(d, f"decor-{k}.svg"), "w", encoding="utf-8") as fh:
                fh.write(single(k, True))
            with open(os.path.join(d, f"masque-{k}.svg"), "w", encoding="utf-8") as fh:
                fh.write(single(k, True, True))
            with open(os.path.join(d, f"plein-{k}.svg"), "w", encoding="utf-8") as fh:
                fh.write(single(k, False))
