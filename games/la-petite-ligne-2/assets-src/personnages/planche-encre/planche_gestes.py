"""Planches de contact des gestes (clips de gestes.py) dans le rendu encré de l'aperçu des personnages.

  duo-python planche_gestes.py vues <vues.json> [geste,geste]
  duo-python planche_gestes.py monter <dossier des vues> <dossier de sortie> [geste,geste]

Une planche par geste: les poses clés en colonnes; en lignes, une jupe au genou et un pantalon, chacun de
trois quarts face vu d'en haut (plongée du jeu de près) et de profil. Sortie: `<geste>.webp` (moins de
300 Ko). Lancée par `planche_gestes.sh`.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

TENUES = {
    "jupe": {"shape": "adult-f-medium", "skin": 1, "pieces": [["head", "head-round", ["chatain"]], ["hair", "hair-bun", ["roux"]], ["top", "top-tee", ["perle"]],
                                                             ["bottom", "bottom-long-skirt", ["prune"]], ["shoes", "shoes-pebble", ["cuir_sombre", "semelle"]]]},
    "pantalon": {"shape": "adult-m-round", "skin": 0, "pieces": [["head", "head-round", ["chatain"]], ["hair", "hair-short", ["chatain"]], ["top", "top-sweater", ["craie"]],
                                                                 ["bottom", "bottom-trousers", ["marine"]], ["shoes", "shoes-boots", ["brique", "semelle"]]]},
}
# (étiquette, tenue, lacet, plongée): trois quarts face à la plongée du jeu de près, profils des deux côtés.
LIGNES = [
    ("jupe, 3/4 face, plongée 35", "jupe", 35, 35),
    ("jupe, profil droit", "jupe", 270, 12),
    ("pantalon, 3/4 face, plongée 35", "pantalon", -35, 35),
    ("pantalon, profil gauche", "pantalon", 90, 12),
]
W, H = 300, 380
NOMS = {"pickup": "Ramasser", "pick-low": "Cueillir au sol", "dig": "Bêcher", "chop": "Couper", "wash": "Se laver", "shake": "Secouer un arbre",
        "reach": "Tendre le bras", "reach-up": "Cueillir en haut", "sow": "Semer", "water": "Arroser", "hammer": "Marteler"}


def gestures():
    import gestes  # noqa: E402 (bpy, donc duo-python)
    return gestes.GESTES, gestes.FPS


def poses(keys):
    """Images montrées: les poses clés entre les deux repos (4 à 6), plus le repos de départ s'il en manque."""
    inner = [k["t"] for k in keys[1:-1]]
    if len(inner) < 4:
        inner = [keys[0]["t"]] + inner
    return inner[:6]


def vues(only):
    out = []
    G, fps = gestures()
    for name, keys in G.items():
        if only and name not in only:
            continue
        last = keys[-1]["t"]
        for j, t in enumerate(poses(keys)):
            for i, (_, tenue, lacet, plongee) in enumerate(LIGNES):
                # instant un poil avant la fin d'un clip bouclé: t / dernière image
                out.append({"nom": f"{name}--{i}-{j}", "largeur": W, "hauteur": H, "lacet": lacet, "plongee": plongee,
                            "look": TENUES[tenue], "clip": name, "instant": min(t / last, 0.999)})
    return out


def monter(folder, target, only):
    os.makedirs(target, exist_ok=True)
    G, fps = gestures()
    font = ImageFont.truetype(FONT, 14)
    bold = ImageFont.truetype(FONT_BOLD, 18)
    # Peu rogné sur les côtés: un outil long (bêche, hache) dépasse la silhouette.
    cw, ch, lw, top = 207, 280, 150, 58
    for name, keys in G.items():
        if only and name not in only:
            continue
        ts = poses(keys)
        sheet = Image.new("RGB", (lw + cw * len(ts), top + ch * len(LIGNES)), "#231a17")
        d = ImageDraw.Draw(sheet)
        dur = keys[-1]["t"] / fps
        d.text((10, 6), f"{NOMS.get(name, name)} (clip « {name} », {dur:.2f} s, {len(ts)} poses clés)", fill="#efe6d2", font=bold)
        for j, t in enumerate(ts):
            d.text((lw + j * cw + 8, 34), f"{t / fps:.2f} s", fill="#efe6d2", font=font)
        for i, (label, *_ ) in enumerate(LIGNES):
            y = top + i * ch
            for k, part in enumerate(label.split(", ")):
                d.text((8, y + ch // 2 - 20 + k * 18), part, fill="#efe6d2", font=font)
            for j in range(len(ts)):
                img = Image.open(os.path.join(folder, f"{name}--{i}-{j}.png")).convert("RGB")
                w, h = img.size
                img = img.crop((round(w * 0.05), round(h * 0.02), round(w * 0.95), round(h * 0.98))).resize((cw, ch), Image.LANCZOS)
                sheet.paste(img, (lw + j * cw, y))
        path = os.path.join(target, f"{name}.webp")
        sheet.save(path, "WEBP", quality=82, method=6)
        print(path, sheet.size, os.path.getsize(path))


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "vues":
        only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
        with open(sys.argv[2], "w", encoding="utf-8") as fh:
            json.dump(vues(only), fh, ensure_ascii=False, indent=1)
    else:
        only = set(sys.argv[4].split(",")) if len(sys.argv) > 4 else None
        monter(sys.argv[2], sys.argv[3], only)
