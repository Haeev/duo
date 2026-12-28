"""Plans vus du dessus de la brasserie et du hall du siège, à l'échelle, et mesure des vides.

    python3 -I plan_interieurs.py            (avant: la source au commit AVANT; après: la source)

Le plus grand vide: le plus grand disque sans meuble, mur ni objet mural, et le plus grand
rectangle sans rien; puis, pour chaque place où un joueur peut se tenir, ce que montre le cadre de
la caméra du jeu (18 x 13,2 m au sol, cap de 45 degrés) et la distance à la première chose à faire.
Tapis et mosaïque comptent comme choses vues, pas comme obstacles. Sorties: SVG (PNG par
rsvg-convert) et mesures.json.
"""
import json
import math
import subprocess
import sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
DEPOT = next(p for p in ICI.parents if (p / "CLAUDE.md").exists())
JEU = "games/la-petite-ligne-2"
AVANT = "2e15a38"
PX = 44
PAS = 0.25


def lire(rel, commit=None):
    if commit is None:
        return json.loads((DEPOT / rel).read_text(encoding="utf8"))
    return json.loads(subprocess.run(["git", "-C", str(DEPOT), "show", f"{commit}:{rel}"], check=True, capture_output=True).stdout)


FICHES = {p.stem: json.loads(p.read_text(encoding="utf8")) for p in (DEPOT / JEU / "donnees/commun/meubles").glob("*.json")}
FAIRE = {"sit", "read", "desk", "cook", "apron", "listen", "wait", "shop", "browse", "feed", "store"}


def meubles(plan):
    for m in plan["meubles"]:
        if "on" in m:
            continue
        f = FICHES[m["type"]]
        w, h = f["size"]["w"], f["size"]["h"]
        if m["rotation"] % 2:
            w, h = h, w
        fam = f.get("placement", {}).get("family")
        sorte = "tapis" if fam == "tapis" else "suspendu" if fam == "suspendu" else "mur" if fam == "mural" or not f["solid"] else "sol"
        yield {"id": m["id"], "nom": f["name"], "type": m["type"], "sorte": sorte, "ville": f["series"] == "ville", "faire": any(b["brick"] in FAIRE for b in f["bricks"]), "r": (m["x"] - w / 2, m["y"] - h / 2, w, h), "rot": m["rotation"]}


def distance(x, y, r):
    return math.hypot(max(r[0] - x, 0, x - r[0] - r[2]), max(r[1] - y, 0, y - r[1] - r[3]))


def mesurer(plan, ms):
    L, H = plan["largeur"], plan["hauteur"]
    pleins = [m["r"] for m in ms if m["sorte"] in ("sol", "mur")] + [tuple(c[:4]) for c in plan["cloisons"]]
    disque = max((min(min(x, y, L - x, H - y), min(distance(x, y, r) for r in pleins)), x, y)
                 for x in (i * PAS for i in range(int(L / PAS) + 1)) for y in (j * PAS for j in range(int(H / PAS) + 1)))
    # Plus grand rectangle libre, à la case près (histogramme par ligne); un tapis le ferme aussi:
    # il y a quelque chose à voir.
    tout = pleins + [m["r"] for m in ms if m["sorte"] == "tapis"]
    pris = [[any(r[0] < x + 1 - 1e-6 and r[0] + r[2] > x + 1e-6 and r[1] < y + 1 - 1e-6 and r[1] + r[3] > y + 1e-6 for r in tout) for x in range(L)] for y in range(H)]
    haut, rect = [0] * L, (0, 0, 0, 0, 0)
    for y in range(H):
        haut = [0 if pris[y][x] else haut[x] + 1 for x in range(L)]
        for x in range(L):
            bas = 99
            for x1 in range(x, L):
                bas = min(bas, haut[x1])
                if bas == 0:
                    break
                rect = max(rect, (bas * (x1 - x + 1), x, y - bas + 1, x1 - x + 1, bas))
    pire = pauvre = None
    loin = 0.0
    c = math.sqrt(0.5)
    solides = [m["r"] for m in ms if m["sorte"] == "sol"] + [tuple(k[:4]) for k in plan["cloisons"]]
    for y in (j + 0.5 for j in range(H)):
        for x in (i + 0.5 for i in range(L)):
            if any(distance(x, y, r) == 0 for r in solides):
                continue
            vus = faire = 0
            for m in ms:
                dx, dy = m["r"][0] + m["r"][2] / 2 - x, m["r"][1] + m["r"][3] / 2 - y
                if abs(dx * c + dy * c) <= 9 and abs(dx * c - dy * c) <= 6.6:
                    vus += 1
                    faire += m["faire"]
            pire = min(pire or (999, 0, 0), (vus, x, y))
            pauvre = min(pauvre or (999, 0, 0), (faire, x, y))
            loin = max(loin, min(distance(x, y, m["r"]) for m in ms if m["faire"]))
    return {
        "meubles": len(ms), "a_faire": sum(m["faire"] for m in ms),
        "plus_grand_disque_vide_m": round(2 * disque[0], 2), "disque_en": disque[1:],
        "plus_grand_rectangle_vide_m2": rect[0], "rectangle": rect[1:],
        "cadre_le_moins_garni": {"choses_vues": pire[0], "en": pire[1:]},
        "cadre_ou_il_y_a_le_moins_a_faire": {"choses_a_faire": pauvre[0], "en": pauvre[1:]},
        "chose_a_faire_la_plus_lointaine_m": round(loin, 2),
    }


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;")


def dessiner(nom, etat, plan, ms, mes, zones):
    L, H = plan["largeur"], plan["hauteur"]
    ox, oy = 50, 84
    lx = ox + L * PX + 30
    W, HH = lx + 600, max(oy + H * PX + 60, 760)
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}" font-family="DejaVu Sans, sans-serif">',
         f'<rect width="{W}" height="{HH}" fill="#f7f2e6"/>',
         f'<text x="{ox}" y="34" font-size="22" font-weight="bold" fill="#2a1f1a">{esc(plan["nom"])}: {etat}</text>',
         f'<text x="{ox}" y="58" font-size="13" fill="#2a1f1a">{L} x {H} m, nord en haut, un carreau = 1 m. Cercle rouge: le plus grand vide.</text>']

    def r(b, extra):
        return f'<rect x="{ox + b[0] * PX:.1f}" y="{oy + b[1] * PX:.1f}" width="{b[2] * PX:.1f}" height="{b[3] * PX:.1f}" {extra}/>'

    o.append(r((0, 0, L, H), 'fill="#fffdf6" stroke="#2a1f1a" stroke-width="5"'))
    for k in range(1, L):
        o.append(f'<path d="M{ox + k * PX} {oy}V{oy + H * PX}" stroke="#e4dccb"/>')
    for k in range(1, H):
        o.append(f'<path d="M{ox} {oy + k * PX}H{ox + L * PX}" stroke="#e4dccb"/>')
    if zones:
        for z in zones["circulations"]:
            o.append(r(z["rect"], 'fill="#9fc3d8" fill-opacity="0.35"'))
        for z in zones["zones"]:
            o.append(r(z["rect"], 'fill="#e7b75a" fill-opacity="0.22" stroke="#b07a1e" stroke-width="2" stroke-dasharray="7 4"'))
    for c in plan["cloisons"]:
        o.append(r(c[:4], 'fill="#8d8272"'))
    for s in ("tapis", "sol", "mur", "suspendu"):
        for m in ms:
            if m["sorte"] != s:
                continue
            b = m["r"]
            fond = {"tapis": "#d98e7a", "sol": "#c9a06a" if not m["ville"] else "#7fa68c", "mur": "#8fb0c4", "suspendu": "none"}[s]
            if s == "suspendu":
                o.append(f'<circle cx="{ox + (b[0] + b[2] / 2) * PX}" cy="{oy + (b[1] + b[3] / 2) * PX}" r="{PX * 0.35}" fill="#f3d36b" fill-opacity="0.8" stroke="#8a6a1a"/>')
                continue
            if s == "mur":
                b = {0: (b[0], b[1], b[2], 0.3), 1: (b[0], b[1], 0.3, b[3]), 2: (b[0], b[1] + b[3] - 0.3, b[2], 0.3), 3: (b[0] + b[2] - 0.3, b[1], 0.3, b[3])}[m["rot"]]
            o.append(r((b[0] + 0.04, b[1] + 0.04, b[2] - 0.08, b[3] - 0.08), f'fill="{fond}" fill-opacity="0.9" stroke="{"#a8322a" if m["faire"] else "#3a2f28"}" stroke-width="{2 if m["faire"] else 1}"'))
    p = plan["porte"]
    o.append(f'<circle cx="{ox + p["x"] * PX}" cy="{oy + p["y"] * PX}" r="9" fill="#2f5b4a"/><text x="{ox + p["x"] * PX + 12}" y="{oy + p["y"] * PX + 4}" font-size="12" fill="#2f5b4a">porte</text>')
    for e in plan.get("escaliers", []):
        o.append(r((e["x"] - 0.5, e["y"] - 0.5, 1, 1), 'fill="#2f5b4a" fill-opacity="0.7"'))
    x, y = mes["disque_en"]
    o.append(f'<circle cx="{ox + x * PX}" cy="{oy + y * PX}" r="{mes["plus_grand_disque_vide_m"] / 2 * PX}" fill="#c0392b" fill-opacity="0.08" stroke="#c0392b" stroke-width="2.5"/>')
    o.append(f'<path d="M{ox} {oy + H * PX + 26}h{5 * PX}" stroke="#2a1f1a" stroke-width="4"/><text x="{ox + 5 * PX + 8}" y="{oy + H * PX + 31}" font-size="13">5 m</text>')
    if zones:
        for k, z in enumerate(zones["zones"], 1):
            zx, zy = ox + z["rect"][0] * PX + 13, oy + z["rect"][1] * PX + 13
            o.append(f'<circle cx="{zx}" cy="{zy}" r="11" fill="#b07a1e"/><text x="{zx}" y="{zy + 4}" font-size="12" text-anchor="middle" fill="#fff">{k}</text>')
    y = oy + 6

    def ligne(t, taille=12.5, gras=False):
        nonlocal y
        o.append(f'<text x="{lx}" y="{y}" font-size="{taille}" fill="#2a1f1a"{" font-weight=\'bold\'" if gras else ""}>{esc(t)}</text>')
        y += taille + 5

    ligne(f'plus grand vide: disque de {mes["plus_grand_disque_vide_m"]} m; rectangle de {mes["plus_grand_rectangle_vide_m2"]} m²'.replace(".", ","), 14, True)
    ligne(f'cadre le moins garni: {mes["cadre_le_moins_garni"]["choses_vues"]} choses à voir; au moins {mes["cadre_ou_il_y_a_le_moins_a_faire"]["choses_a_faire"]} à faire')
    ligne(f'{mes["meubles"]} meubles, {mes["a_faire"]} avec lesquels on interagit (bord rouge)')
    ligne("vert: ville; brun: commun; bleu: au mur; rose: au sol; jaune: pendu")
    y += 8
    for k, z in enumerate((zones or {"zones": []})["zones"], 1):
        ligne(f'{k}. {z["nom"]}', 13, True)
        mots, cour = z["pourquoi"].split(), ""
        for mot in mots:
            if len(cour) + len(mot) > 74:
                ligne(cour, 12)
                cour = ""
            cour += mot + " "
        ligne(cour, 12)
    if zones:
        ligne("bleu clair: circulations gardées libres", 12)
    o.append("</svg>")
    (ICI / f"{nom}-{etat}.svg").write_text("\n".join(o), encoding="utf8")
    subprocess.run(["rsvg-convert", "-o", str(ICI / f"{nom}-{etat}.png"), str(ICI / f"{nom}-{etat}.svg")], check=True)


def main():
    zones = json.loads((ICI / "zones.json").read_text(encoding="utf8"))
    sortie = {}
    for nom in ("brasserie", "siege"):
        rel = f"{JEU}/donnees-src/lieux/hautefonte/plan/interieurs/{nom}.json"
        etats = [("avant", lire(rel, AVANT), None), ("projet", lire(rel, AVANT), zones[nom]), ("apres", lire(rel), zones[nom])]
        for etat, plan, z in etats:
            if etat in sys.argv[1:] or len(sys.argv) == 1:
                ms = list(meubles(plan))
                mes = mesurer(plan, ms)
                sortie[f"{nom}-{etat}"] = mes
                dessiner(nom, etat, plan, ms, mes, z)
                print(nom, etat, json.dumps(mes, ensure_ascii=False))
    if len(sys.argv) == 1:
        (ICI / "mesures.json").write_text(json.dumps(sortie, ensure_ascii=False, indent=1) + "\n", encoding="utf8")


main()
