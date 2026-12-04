"""Réécrit les animations de body.glb: compactes, sans rien changer à ce que le jeu joue.

Le jeu ne lit des clips que les rotations des os et la translation de `Hips` (`clipsFor` de
src/rendu/personnages/assemblage.ts). L'export de Blender écrit en plus, pour chaque clip, la translation et
l'échelle constantes des 24 os: une centaine de canaux par clip, surtout du JSON. Ici:

- clips d'avant (`run`, `walk`, `idle`, `sit`, `carry`): sont retirés les canaux qui valent en tout point la
  pose de repos du nœud (un lecteur glTF quelconque montre donc la même chose); les canaux qui partagent leurs
  instants perdent ensemble les images superflues (même tolérance que les gestes) et leurs rotations passent
  sur 16 bits: la respiration de `idle` (91 images) tient en une dizaine. Gain mesuré: une trentaine de Ko,
  la place des gestes d'activité (pêche, cuisine, pompe, scie, draisine, instrument);
- gestes (exportés à part par Blender, toutes images clés): images superflues retirées tant que l'écart reste
  sous la tolérance (angle, déplacement des hanches), rotations en entiers normalisés sur 16 bits (permis par
  glTF 2.0 pour les sorties d'animation, lu par GLTFLoader). Un geste lent (`steps`, boucle d'activité) ne
  garde d'abord qu'une image sur `n` avant ce tri.

Maillage, peau, squelette et cibles de morphose ne sont pas touchés (mêmes octets, réindexés).
Usage: depuis construire_catalogue.py, `rewrite(body.glb, gestes.glb, noms des gestes)`.
"""
import json
import struct

import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
REST = {"rotation": (0.0, 0.0, 0.0, 1.0), "translation": (0.0, 0.0, 0.0), "scale": (1.0, 1.0, 1.0)}
TOL_DEG, TOL_M = 0.25, 0.002


def read_glb(path):
    data = open(path, "rb").read()
    jl = struct.unpack("<I", data[12:16])[0]
    g = json.loads(data[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack("<I", data[off:off + 4])[0]
    return g, bytearray(data[off + 8:off + 8 + bl])


def write_glb(path, g, binary):
    js = json.dumps(g, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    js += b" " * (-len(js) % 4)
    binary = bytes(binary) + b"\0" * (-len(binary) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total))
        fh.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        fh.write(struct.pack("<II", len(binary), 0x004E4942) + binary)


def accessor(g, binary, i):
    a = g["accessors"][i]
    bv = g["bufferViews"][a["bufferView"]]
    dt = CT[a["componentType"]]
    n = NC[a["type"]]
    start = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    arr = np.frombuffer(bytes(binary[start:start + a["count"] * n * np.dtype(dt).itemsize]), dtype=dt).reshape(a["count"], n)
    if a.get("normalized"):
        arr = np.maximum(arr.astype(np.float64) / np.iinfo(dt).max, -1.0)
    return arr.astype(np.float64)


def decode_animations(g, binary):
    """{nom: [(nom du nœud, chemin, instants, valeurs, interpolation)]}"""
    out = {}
    for an in g.get("animations", []):
        chans = []
        for ch in an["channels"]:
            s = an["samplers"][ch["sampler"]]
            node = g["nodes"][ch["target"]["node"]]["name"]
            chans.append((node, ch["target"]["path"], accessor(g, binary, s["input"])[:, 0], accessor(g, binary, s["output"]), s.get("interpolation", "LINEAR")))
        out[an["name"]] = chans
    return out


def node_rest(node, path):
    return np.array(node.get(path, REST[path]), dtype=np.float64)


def slerp_eval(times, values, t):
    """Valeurs interpolées (comme Three.js: slerp pour les quaternions, linéaire sinon)."""
    i = np.clip(np.searchsorted(times, t, side="right") - 1, 0, len(times) - 2)
    t0, t1 = times[i], times[i + 1]
    s = np.where(t1 > t0, (t - t0) / np.maximum(t1 - t0, 1e-12), 0.0)[:, None]
    a, b = values[i], values[i + 1]
    if values.shape[1] != 4:
        return a + (b - a) * s
    d = np.sum(a * b, axis=1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.abs(d)
    th = np.arccos(np.clip(d, -1, 1))
    sin = np.sin(th)
    small = sin < 1e-6
    wa = np.where(small, 1 - s, np.sin((1 - s) * th) / np.where(small, 1, sin))
    wb = np.where(small, s, np.sin(s * th) / np.where(small, 1, sin))
    q = wa * a + wb * b
    return q / np.linalg.norm(q, axis=1, keepdims=True)


def error(path, ref, got):
    if path == "rotation":
        d = np.abs(np.sum(ref * got, axis=1))
        return np.degrees(2 * np.arccos(np.clip(d, 0, 1))) / TOL_DEG
    return np.linalg.norm(ref - got, axis=1) / TOL_M


def reduce_keys(times, chans):
    """Instants communs à tous les canaux d'un clip: on ajoute l'image la plus fautive jusqu'à passer sous la tolérance."""
    keep = {0, len(times) - 1}
    while True:
        idx = np.array(sorted(keep))
        worst, at = 1.0, None
        for path, vals in chans:
            e = error(path, vals, slerp_eval(times[idx], vals[idx], times))
            j = int(np.argmax(e))
            if e[j] > worst:
                worst, at = e[j], j
        if at is None:
            return idx
        keep.add(at)


def reduce_studio(chans):
    """Canaux d'un clip d'avant: ceux qui partagent leurs instants (et une interpolation linéaire) perdent
    ensemble leurs images superflues. Renvoie [(nœud, chemin, instants, valeurs, interp, quantifié)]."""
    groups = {}
    for i, (node, path, t, v, interp) in enumerate(chans):
        groups.setdefault((t.tobytes(), interp), []).append(i)
    out = [None] * len(chans)
    for (_, interp), members in groups.items():
        t = chans[members[0]][2]
        if interp == "LINEAR" and len(t) > 2:
            vals = []
            for i in members:
                node, path, _, v, _ = chans[i]
                vals.append((path, v / np.linalg.norm(v, axis=1, keepdims=True) if path == "rotation" else v))
            idx = reduce_keys(t, vals)
        else:
            idx = np.arange(len(t))
        for i in members:
            node, path, _, v, _ = chans[i]
            if path == "rotation":
                v = v / np.linalg.norm(v, axis=1, keepdims=True)
            out[i] = (node, path, t[idx], v[idx], interp, path == "rotation")
    return out


def rewrite(body_path, gestes_path, gesture_names, steps=None):
    g, binary = read_glb(body_path)
    names = {n["name"]: i for i, n in enumerate(g["nodes"])}
    clips = decode_animations(g, binary)
    gg, gbin = read_glb(gestes_path)
    extra = decode_animations(gg, gbin)
    report = {"retires": 0, "images": {}}

    # 1. Canaux gardés.
    plan = []  # (nom, [(nœud, chemin, instants, valeurs, interp, quantifié)])
    for name, chans in clips.items():
        kept = []
        for node, path, t, v, interp in chans:
            if path == "rotation" or (path == "translation" and node == "Hips"):
                kept.append((node, path, t, v, interp))
                continue
            dev = np.max(np.abs(v - node_rest(g["nodes"][names[node]], path)))
            if dev > 1e-4:  # le jeu l'ignore, mais un lecteur glTF quelconque le jouerait: on le garde
                kept.append((node, path, t, v, interp))
                continue
            report["retires"] += 1
        plan.append((name, reduce_studio(kept)))
    for name in gesture_names:
        chans = [c for c in extra[name] if c[1] == "rotation" or (c[1] == "translation" and c[0] == "Hips")]
        times = chans[0][2]
        assert all(np.array_equal(c[2], times) for c in chans), name
        moving = []
        for node, path, t, v, interp in chans:
            rest = node_rest(g["nodes"][names[node]], path)
            if path == "rotation":
                v = v / np.linalg.norm(v, axis=1, keepdims=True)
                dev = np.max(np.degrees(2 * np.arccos(np.clip(np.abs(v @ rest), 0, 1))))
                if dev < TOL_DEG / 4:
                    continue
            elif np.max(np.abs(v - rest)) < TOL_M / 4:
                continue
            moving.append((node, path, v))
        # Geste lent: une image sur n d'abord (la dernière toujours), puis le tri habituel sur ce qui reste.
        n = (steps or {}).get(name, 1)
        sub = np.unique(np.append(np.arange(0, len(times), n), len(times) - 1))
        idx = sub[reduce_keys(times[sub], [(p, v[sub]) for _, p, v in moving])]
        report["images"][name] = (len(times), len(idx), len(moving))
        plan.append((name, [(node, path, times[idx], v[idx], "LINEAR", path == "rotation") for node, path, v in moving]))

    # 2. Retire les anciennes animations et compacte accesseurs et vues.
    anim_acc = {s[k] for an in g.get("animations", []) for s in an["samplers"] for k in ("input", "output")}
    live_acc = [i for i in range(len(g["accessors"])) if i not in anim_acc]
    amap = {old: new for new, old in enumerate(live_acc)}
    g["accessors"] = [g["accessors"][i] for i in live_acc]
    for mesh in g.get("meshes", []):
        for prim in mesh["primitives"]:
            prim["attributes"] = {k: amap[v] for k, v in prim["attributes"].items()}
            if "indices" in prim:
                prim["indices"] = amap[prim["indices"]]
            if "targets" in prim:
                prim["targets"] = [{k: amap[v] for k, v in t.items()} for t in prim["targets"]]
    for skin in g.get("skins", []):
        if "inverseBindMatrices" in skin:
            skin["inverseBindMatrices"] = amap[skin["inverseBindMatrices"]]
    used_bv = set()
    for a in g["accessors"]:
        if "bufferView" in a:
            used_bv.add(a["bufferView"])
        if "sparse" in a:
            used_bv.add(a["sparse"]["indices"]["bufferView"])
            used_bv.add(a["sparse"]["values"]["bufferView"])
    for im in g.get("images", []):
        if "bufferView" in im:
            used_bv.add(im["bufferView"])
    new_bin = bytearray()
    bvmap = {}
    views = []
    for old in sorted(used_bv):
        bv = dict(g["bufferViews"][old])
        start = bv.get("byteOffset", 0)
        chunk = binary[start:start + bv["byteLength"]]
        new_bin += b"\0" * (-len(new_bin) % 4)
        bv["byteOffset"] = len(new_bin)
        new_bin += chunk
        bvmap[old] = len(views)
        views.append(bv)
    for a in g["accessors"]:
        if "bufferView" in a:
            a["bufferView"] = bvmap[a["bufferView"]]
        if "sparse" in a:
            a["sparse"]["indices"]["bufferView"] = bvmap[a["sparse"]["indices"]["bufferView"]]
            a["sparse"]["values"]["bufferView"] = bvmap[a["sparse"]["values"]["bufferView"]]
    for im in g.get("images", []):
        if "bufferView" in im:
            im["bufferView"] = bvmap[im["bufferView"]]
    g["bufferViews"] = views

    # 3. Nouvelles animations: une seule vue pour toutes leurs données.
    new_bin += b"\0" * (-len(new_bin) % 4)
    view_start = len(new_bin)
    view_index = len(views)
    views.append({"buffer": 0, "byteOffset": view_start, "byteLength": 0})
    data = bytearray()

    def add(arr, ctype, typ, normalized=False, minmax=False):
        dt = CT[ctype]
        data.extend(b"\0" * (-len(data) % 4))
        acc = {"bufferView": view_index, "byteOffset": len(data), "componentType": ctype, "count": int(arr.shape[0]), "type": typ}
        if normalized:
            acc["normalized"] = True
        if minmax:
            acc["min"] = [float(x) for x in arr.min(axis=0)]
            acc["max"] = [float(x) for x in arr.max(axis=0)]
        data.extend(np.ascontiguousarray(arr, dtype=dt).tobytes())
        g["accessors"].append(acc)
        return len(g["accessors"]) - 1

    animations = []
    for name, chans in plan:
        an = {"name": name, "channels": [], "samplers": []}
        inputs = {}
        for node, path, t, v, interp, quant in chans:
            key = (t.tobytes(), interp)
            if key not in inputs:
                inputs[key] = add(t.astype(np.float32).reshape(-1, 1), 5126, "SCALAR", minmax=True)
            if quant:
                out = add(np.round(v * 32767).astype(np.int16), 5122, "VEC4", normalized=True)
            else:
                out = add(v.astype(np.float32), 5126, "VEC4" if v.shape[1] == 4 else "VEC3")
            sampler = {"input": inputs[key], "output": out}
            if interp != "LINEAR":
                sampler["interpolation"] = interp
            an["samplers"].append(sampler)
            an["channels"].append({"sampler": len(an["samplers"]) - 1, "target": {"node": names[node], "path": path}})
        animations.append(an)
    g["animations"] = animations
    views[view_index]["byteLength"] = len(data)
    new_bin += data
    g["buffers"] = [{"byteLength": len(new_bin) + (-len(new_bin) % 4)}]
    write_glb(body_path, g, new_bin)
    return report
