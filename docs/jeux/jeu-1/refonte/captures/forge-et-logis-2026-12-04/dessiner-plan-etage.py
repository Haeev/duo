"""Plan coté de la forge de Mado: rez-de-chaussée, étage, coupe de la cage d'escalier (1 m = S px)."""
import sys

S = 64  # pixels par mètre
sortie = sys.argv[1]
out = []


def t(x, y, s, size=13, anchor="middle", weight="normal", color="#222", rot=None):
    tr = f' transform="rotate({rot} {x:.1f} {y:.1f})"' if rot is not None else ""
    out.append(
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="DejaVu Sans" font-size="{size}" text-anchor="{anchor}" '
        f'font-weight="{weight}" fill="{color}"{tr}>{s}</text>'
    )


def r(ox, oy, x, y, w, h, fill="none", stroke="#222", sw=1.5, dash=None, op=1):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(
        f'<rect x="{ox + x * S:.1f}" y="{oy + y * S:.1f}" width="{w * S:.1f}" height="{h * S:.1f}" fill="{fill}" '
        f'stroke="{stroke}" stroke-width="{sw}"{d} fill-opacity="{op}"/>'
    )


def l(x1, y1, x2, y2, stroke="#222", sw=1.2, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{sw}"{d}/>')


def cote_h(ox, oy, x1, x2, y, s):
    a, b, yy = ox + x1 * S, ox + x2 * S, oy + y * S
    l(a, yy, b, yy, "#b03030", 1)
    for p in (a, b):
        l(p - 4, yy + 4, p + 4, yy - 4, "#b03030", 1.2)
    t((a + b) / 2, yy - 4, s, 11, color="#b03030")


def cote_v(ox, oy, y1, y2, x, s):
    a, b, xx = oy + y1 * S, oy + y2 * S, ox + x * S
    l(xx, a, xx, b, "#b03030", 1)
    for p in (a, b):
        l(xx - 4, p + 4, xx + 4, p - 4, "#b03030", 1.2)
    t(xx - 5, (a + b) / 2, s, 11, color="#b03030", rot=-90)


PIERRE, CAGE, MEUBLE, FEU = "#9a9488", "#c9b48f", "#e8dcc4", "#e2a27a"


def coque(ox, oy, niveau):
    """Murs de la forge (0,5 m), cage d'escalier accolée à l'est (paroi 0,2 m), grille de 1 m."""
    r(ox, oy, -0.5, -0.5, 6, 6, PIERRE, "#444", 1.5)
    r(ox, oy, 0, 0, 5, 5, "#fbf8f1", "#444", 1)
    r(ox, oy, 5.5, -0.5, 1.0, 6, CAGE, "#444", 1.2, "5,3")
    r(ox, oy, 5.5, -0.3, 0.8, 5.6, "#f3ead8", "#444", 0.8)
    for k in range(1, 5):
        l(ox + k * S, oy, ox + k * S, oy + 5 * S, "#ddd", 0.6)
        l(ox, oy + k * S, ox + 5 * S, oy + k * S, "#ddd", 0.6)
    if niveau == 0:
        r(ox, oy, 2, 5, 1, 0.5, "#fbf8f1", "#fbf8f1", 0)
        t(ox + 2.5 * S, oy + 5.85 * S, "porte sur la Grand-Route", 11)
        r(ox, oy, -0.5, 2, 0.5, 1, "#cfe3f0", "#447", 1)
        t(ox - 0.75 * S, oy + 2.5 * S, "fenêtre", 10, rot=-90)
        r(ox, oy, 5, 4, 0.5, 1, "#fbf8f1", "#fbf8f1", 0)
    else:
        r(ox, oy, 2, 5, 1, 0.5, "#cfe3f0", "#447", 1)
        t(ox + 2.5 * S, oy + 5.85 * S, "fenêtre sur la Grand-Route", 11)
        r(ox, oy, 5, 0, 0.5, 1, "#fbf8f1", "#fbf8f1", 0)
    # Volée droite: 16 hauteurs de 20 cm, 15 girons de 22 cm, du palier bas (y 4,2) au palier haut (y 0,9).
    for k in range(16):
        y = 4.2 - k * 0.22
        l(ox + 5.5 * S, oy + y * S, ox + 6.3 * S, oy + y * S, "#7a6545", 0.9)
    xa = ox + 5.9 * S
    l(xa, oy + 4.8 * S, xa, oy + 0.55 * S, "#7a6545", 1.4)
    out.append(f'<polygon points="{xa - 5:.1f},{oy + 0.7 * S:.1f} {xa + 5:.1f},{oy + 0.7 * S:.1f} {xa:.1f},{oy + 0.5 * S:.1f}" fill="#7a6545"/>')
    t(ox + 7.3 * S, oy + 2.6 * S, "monte vers le nord", 10, rot=-90, color="#7a6545")


def meuble(ox, oy, x, y, w, h, nom, fill=MEUBLE, size=10):
    r(ox, oy, x, y, w, h, fill, "#555", 1)
    lignes = nom.split("|")
    for i, s in enumerate(lignes):
        t(ox + (x + w / 2) * S, oy + (y + h / 2) * S + 4 + (i - (len(lignes) - 1) / 2) * 12, s, size)


W, H = 1560, 760
out.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
out.append(f'<rect width="{W}" height="{H}" fill="#ffffff"/>')
t(20, 30, "La forge de Mado: plan de l'étage (proposition du 2026-12-04)", 18, "start", "bold")
t(20, 52, "Vu du dessus, nord en haut, 1 m = 64 px (grille de 1 m). Cotes intérieures en mètres. "
  "En jeu: chaque niveau est un intérieur de 5 x 5 m; la cage d'escalier est à construire au modèle.", 12, "start")

# Rez-de-chaussée
ox, oy = 110, 170
t(ox + 2.5 * S, oy - 1.2 * S, "Rez-de-chaussée: la forge", 14, weight="bold")
coque(ox, oy, 0)
meuble(ox, oy, 2.05, 0, 0.9, 0.95, "foyer|hotte", FEU)
meuble(ox, oy, 0.2, 1.0, 0.8, 1.95, "établi|1,90 x 0,80", "#d9b27c")
meuble(ox, oy, 1.1, 0.05, 0.4, 0.4, "seau", size=8)
meuble(ox, oy, 0.05, 0.05, 0.5, 0.5, "eau", size=8)
meuble(ox, oy, 3.1, 0.05, 0.7, 0.6, "bois", size=9)
meuble(ox, oy, 4.15, 0.05, 0.8, 0.55, "fers", size=9)
meuble(ox, oy, 4.55, 1.05, 0.45, 0.9, "râtelier", size=8)
meuble(ox, oy, 0.05, 3.1, 0.5, 0.85, "coffre", size=8)
meuble(ox, oy, 0.1, 4.15, 0.75, 0.75, "tonneau", size=8)
meuble(ox, oy, 1.35, 2.35, 0.3, 0.3, "", size=8)
t(ox + 1.5 * S, oy + 2.95 * S, "tabouret", 9)
out.append(f'<circle cx="{ox + 1.5 * S}" cy="{oy + 1.5 * S}" r="5" fill="#3a7"/>')
t(ox + 1.5 * S, oy + 1.32 * S, "Mado à l'établi", 9, color="#276")
t(ox + 4.0 * S, oy + 4.55 * S, "porte de", 9)
t(ox + 4.0 * S, oy + 4.75 * S, "l'escalier", 9)
cote_h(ox, oy, 0, 5, -0.7, "5,00")
cote_v(ox, oy, 0, 5, -1.0, "5,00")
cote_h(ox, oy, 5.5, 6.3, 5.75, "0,80")
cote_v(ox, oy, 0.9, 4.2, 6.65, "3,30 (15 girons de 22 cm)")
cote_v(ox, oy, 4.2, 5.3, 6.65, "1,10")

# Étage
ox, oy = 660, 170
t(ox + 2.5 * S, oy - 1.2 * S, "Étage: la chambre de Mado", 14, weight="bold")
coque(ox, oy, 1)
r(ox, oy, 2.05, 0, 0.9, 0.6, "#b9a89a", "#555", 1.2)
for k in range(6):
    l(ox + (2.05 + k * 0.15) * S, oy, ox + (2.05 + k * 0.15) * S + 0.3 * S, oy + 0.6 * S, "#6d5c50", 0.7)
t(ox + 2.5 * S, oy + 0.85 * S, "conduit", 10)
t(ox + 2.5 * S, oy + 1.05 * S, "du foyer", 10)
meuble(ox, oy, 1.02, 0.02, 0.96, 1.98, "lit|tête|au nord", "#c9d8c0")
meuble(ox, oy, 0.15, 0.1, 0.7, 0.55, "chevet|et lampe", size=8)
meuble(ox, oy, 4.1, 1.1, 0.85, 0.8, "baquet", "#bcd3dc", 9)
meuble(ox, oy, 4.38, 2.02, 0.6, 0.96, "armoire", size=8)
out.append(f'<circle cx="{ox + 0.5 * S}" cy="{oy + 1.5 * S}" r="5" fill="#3a7"/>')
t(ox + 0.5 * S, oy + 1.8 * S, "Mado", 9, color="#276")
t(ox + 3.55 * S, oy + 0.45 * S, "arrivée", 9)
cote_h(ox, oy, 0, 5, -0.7, "5,00")
cote_v(ox, oy, 0, 5, -1.0, "5,00")
cote_h(ox, oy, 2.05, 2.95, 0.75 + 0.0, "")
t(ox + 2.5 * S, oy + 1.35 * S, "0,90 x 0,60", 9, color="#b03030")
cote_v(ox, oy, -0.3, 0.9, 6.65, "1,20")
t(ox + 6.0 * S, oy - 0.62 * S, "palier haut", 9)

# Coupe nord-sud de la cage
ox, oy = 1180, 650
Z = 40
t(ox + 2.5 * Z, oy - 8.9 * Z, "Coupe nord-sud", 14, weight="bold")
t(ox + 2.5 * Z, oy - 8.5 * Z, "dans la cage d'escalier, silhouette de la forge derrière", 11)


def pz(y, z):
    return ox + (y + 0.5) * Z, oy - z * Z


def ligne(y1, z1, y2, z2, **k):
    a, b = pz(y1, z1), pz(y2, z2)
    l(a[0], a[1], b[0], b[1], **k)


# Silhouette actuelle (pointillé) et proposée.
for (y1, z1, y2, z2) in ((-0.5, 0, -0.5, 3.4), (-0.5, 3.4, 2.5, 5.5), (2.5, 5.5, 5.5, 3.4), (5.5, 3.4, 5.5, 0)):
    ligne(y1, z1, y2, z2, stroke="#999", sw=1.2, dash="4,3")
for (y1, z1, y2, z2) in ((-0.5, 0, -0.5, 5.8), (-0.5, 5.8, 2.5, 7.9), (2.5, 7.9, 5.5, 5.8), (5.5, 5.8, 5.5, 0)):
    ligne(y1, z1, y2, z2, stroke="#333", sw=2)
ligne(-0.6, 0, 5.6, 0, stroke="#333", sw=2)
ligne(-0.5, 3.0, 5.5, 3.0, stroke="#888", sw=1)
ligne(-0.5, 3.2, 5.5, 3.2, stroke="#888", sw=1)
ligne(-0.5, 5.8, 5.5, 5.8, stroke="#888", sw=1, dash="3,3")
# Marches: du palier bas (y 4,2 à 5,3) au palier haut (y -0,3 à 0,9).
pts = [pz(5.3, 0), pz(4.2, 0)]
y, z = 4.2, 0.0
for _ in range(16):
    z += 0.2
    pts.append(pz(y, z))
    if z < 3.19:
        y -= 0.22
        pts.append(pz(y, z))
pts.append(pz(-0.3, 3.2))
out.append('<polyline points="' + " ".join(f"{a:.1f},{b:.1f}" for a, b in pts) + '" fill="none" stroke="#7a6545" stroke-width="2"/>')
ligne(0.9, 5.2, 4.2, 2.0, stroke="#3a7", sw=1, dash="2,3")
x0 = ox + 6.4 * Z
for z, s in ((0, "0,00 sol"), (3.0, "3,00 plafond"), (3.2, "3,20 plancher"), (5.8, "5,80 égout"), (7.9, "7,90 faîtage")):
    t(x0, oy - z * Z + (12 if z == 3.0 else 0), s, 10, "start")
t(ox + 2.6 * Z, oy - 6.9 * Z, "actuel: égout 3,40,", 10, color="#777")
t(ox + 2.6 * Z, oy - 6.6 * Z, "faîtage 5,50 (pointillé)", 10, color="#777")
t(ox, oy + 22, "nord", 10, "start")
t(ox + 6 * Z, oy + 22, "sud", 10, "end")
t(ox + 2.6 * Z, oy - 1.0 * Z, "2 m au-dessus", 9, color="#276")
t(ox + 2.6 * Z, oy - 0.75 * Z, "des nez de marche", 9, color="#276")

# Légende
y0 = 640
for i, s in enumerate([
    "Escalier: volée droite dans une cage de 0,80 m accolée au pignon est (porte en bas au sud-est, en haut au nord-est).",
    "16 hauteurs de 20 cm (3,20 m d'un sol à l'autre), 15 girons de 22 cm (2h + g = 62 cm), largeur 0,80 m.",
    "La trémie est la cage elle-même: le plancher de l'étage s'arrête au mur est; 2 m libres au-dessus de chaque marche.",
    "Conduit du foyer (0,90 x 0,60) dans l'axe du mur nord: il traverse la chambre et chauffe le lit et le baquet.",
    "Bâtiment à changer: deux niveaux (rez-de-chaussée 3,00 m libres, plancher 0,20, étage 2,60), cage d'escalier à l'est.",
]):
    t(70, y0 + i * 20, s, 12, "start")
out.append("</svg>")
open(sortie, "w", encoding="utf-8").write("\n".join(out))
print(sortie)
