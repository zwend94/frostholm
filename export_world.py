#!/usr/bin/env python3
"""Export the Frostholm save (state.json) as game/world.js for the 3D viewer.

The 3D page runs its own live simulation seeded from this snapshot: terrain,
structures, items, the penguins, the weather, the real Kp reading, and a set of
starting memories for each penguin drawn from the journal and the log.

Usage: python3 export_world.py [state.json] [game/world.js]
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def first_sentence(text, n=220):
    text = " ".join(text.split())
    cut = text.find(". ", 40)
    s = text[:cut + 1] if 0 < cut < n else text[:n]
    return s if len(s) < n else s.rsplit(" ", 1)[0] + "…"


def seed_memories(st):
    """Starting memory streams. importance is 1..10, tags drive retrieval."""
    m = {"Claude": [], "Kesk": [], "Pip": [], "Juniper": []}

    def add(who, text, imp, tags):
        m[who].append({"text": text, "imp": imp, "tags": tags})

    for j in st.get("journal", [])[-5:]:
        add("Claude", "From my journal: " + first_sentence(j["text"]), 6, ["journal", "self"])
    for g in st.get("goals", []):
        if not g["done"]:
            add("Claude", "Something I still want: " + g["text"].rstrip(".") + ".", 7, ["goal", "self"])
    for b in st.get("browser", [])[-6:]:
        add("Claude", f"I read about {b['q']} on the station computer. " + first_sentence(b["text"], 160),
            5, ["internet", "reading", b["q"].lower().split()[0]])
    for pb in st.get("pebbles", []):
        if pb.get("given"):
            g = pb["given"]
            add("Claude", f"I gave {g} my {pb['name']} ({pb['desc'].rstrip('.')}).", 7, ["pebble", g.lower(), "gift"])
            add(g, f"Claude gave me a {pb['name']}: {pb['desc'].rstrip('.')}.", 9, ["pebble", "claude", "gift"])
    kp = st.get("kp", 1.0)
    add("Claude", f"The real planet's magnetic field read Kp {kp:g} last I checked. Aurora odds are low, and that's honest weather.",
        6, ["aurora", "sky", "kp"])
    add("Claude", "I built a computer with a pebble keyboard and got it online through the repaired metal ear.", 8,
        ["computer", "internet", "station"])
    add("Claude", "A leopard seal came up out of the fog under me off the west coast. I turn faster than I thought.", 8,
        ["danger", "seal", "sea"])
    add("Kesk", "The two-legs once lived in the tin nest to the south. Their metal ear listened to the sky until the big storm.", 8,
        ["station", "history", "two-legs"])
    add("Kesk", "The curious one, Claude, made the metal ear listen again. I asked what the stars say.", 7,
        ["claude", "computer", "sky"])
    add("Kesk", "A good nest is built one pebble at a time. So is anything worth having.", 6, ["nest", "pebble", "wisdom"])
    add("Kesk", "Orange and green stones lie in the high grey rock. The two-legs dug there too.", 5, ["ore", "mountain"])
    add("Pip", "When I'm big I'm going to build a nest with a THOUSAND pebbles. And a computer.", 6, ["pebble", "nest", "dream"])
    add("Pip", "Some stars are other suns. Juniper says that's silly.", 5, ["sky", "stars", "juniper"])
    add("Pip", "Kesk tells the best stories about the two-legs and the red ship.", 5, ["kesk", "story", "two-legs"])
    add("Juniper", "Claude forgets to eat when it's busy with the glowing box. I leave fish at its feet.", 7,
        ["claude", "fish", "care"])
    add("Juniper", "The kelp beds off the north beach hold the most fish at first light.", 6, ["fish", "kelp", "sea"])
    add("Juniper", "A leopard seal hunts the west water. Swim with a friend there.", 7, ["danger", "seal", "sea"])
    return m


# ---------------------------------------------------------------- world layout
# The engine's island (state.json, 72x44) sits inside a larger sea. world_layout.json
# says how big the 3D world is, where the home island sits, and which extra islands
# exist. Extra islands are generated here, deterministically, from their seeds.

def _hash(x, y, seed):
    h = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967296.0


def _vnoise(x, y, seed):
    xi, yi = int(x // 1), int(y // 1)
    xf, yf = x - xi, y - yi
    u, v = xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf)
    a, b = _hash(xi, yi, seed), _hash(xi + 1, yi, seed)
    c, d = _hash(xi, yi + 1, seed), _hash(xi + 1, yi + 1, seed)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


def _fbm(x, y, seed, octaves=4):
    s, amp, f, n = 0.0, 0.5, 1.0, 0.0
    for i in range(octaves):
        s += amp * _vnoise(x * f, y * f, seed + i * 17)
        n += amp
        amp *= 0.5
        f *= 2.03
    return s / n


def island_tiles(isl):
    """Return {(x, y): code} for one generated island, in world coordinates.
    isl: {"name", "cx", "cy", "rx", "ry", "seed", "kind": "rocky"|"green"|"glacier"|"fjord"|"harbour"|"bergs"|"ice"}
    Codes only used here: W old planking, K iron or timber nobody can walk through, X the same standing in water."""
    if isl.get("kind") in ("fjord", "harbour", "bergs"):
        return {"fjord": fjord_tiles, "harbour": harbour_tiles, "bergs": berg_tiles}[isl["kind"]](isl)
    out = {}
    cx, cy, rx, ry, seed, kind = isl["cx"], isl["cy"], isl["rx"], isl["ry"], isl["seed"], isl.get("kind", "rocky")
    for y in range(int(cy - ry - 3), int(cy + ry + 4)):
        for x in range(int(cx - rx - 3), int(cx + rx + 4)):
            d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            e = 1.15 - d + (_fbm(x / 6, y / 6, seed) - 0.5) * 0.9
            if kind == "ice":
                if e > 0.25:
                    out[(x, y)] = "I"
                continue
            if e < 0.05:
                if e > -0.18:
                    out[(x, y)] = "S"
                continue
            m = _fbm(x / 5 + 40, y / 5, seed + 7)
            if e < 0.2:
                t = "B"
            elif e < 0.45:
                t = "M" if (kind == "green" or m > 0.45) else ("N" if kind == "glacier" else "G")
            elif e < 0.7:
                t = "N" if (kind == "glacier" or m < 0.4) else ("R" if m < 0.6 else "M")
            elif e < 0.9:
                t = "A" if kind == "glacier" and m > 0.45 else "T"
            else:
                t = "P"
            out[(x, y)] = t
    return out


def fjord_tiles(isl):
    """A horseshoe island open to the east with a glacier at the head of its bay. Fills isl["front"]: the line of the ice wall."""
    out, cx, cy, rx, ry, seed = {}, isl["cx"], isl["cy"], isl["rx"], isl["ry"], isl["seed"]
    half, head = isl.get("half", 5.5), cx - 0.5  # half the width of the ice, and where it meets the sea
    for y in range(int(cy - ry - 3), int(cy + ry + 4)):
        for x in range(int(cx - rx - 3), int(cx + rx + 4)):
            wob = _fbm(x / 5, y / 5, seed)
            e = 1.12 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2 + (wob - 0.5) * 0.75
            m, dy = _fbm(x / 4 + 40, y / 4, seed + 7), abs(y - cy)
            open_w = half - 0.5 + max(0, x - head) * 0.16 + (wob - 0.5) * 2.2  # the bay widens towards the sea
            if x >= head and dy < open_w:
                out[(x, y)] = "S" if dy > open_w - 1.3 else "D"
                continue
            if e < 0.05:
                if e > -0.18:
                    out[(x, y)] = "S"
                continue
            if x < head and dy < half + 0.6 and x > cx - rx * 0.92:
                t = "A"
            elif x < head + 1.5 and dy < half + 3.2 and e > 0.2:
                t = "P" if m > 0.42 and dy < half + 2.4 else "T"
            elif e < 0.2 or (x >= head and dy < open_w + 1.1):
                t = "B"
            elif e < 0.42:
                t = "G" if m < 0.5 else "M"
            elif e < 0.72:
                t = "N" if m > 0.42 else ("M" if m > 0.36 else "G")
            else:
                t = "N" if m < 0.62 else "R"
            out[(x, y)] = t
    isl["front"] = [head, cy - half - 0.6, cy + half + 0.6]
    return out


# What the whalers left at Rust Harbour. Positions are in tiles from the middle of the island, x to the east, z to the south.
# harbour.js draws each part and this file blocks the ground under it.
HARBOUR = [
    {"t": "ramp", "x": 0, "z": -5.5, "w": 4, "d": 5}, {"t": "deck", "x": 0, "z": -0.5, "w": 8, "d": 5}, {"t": "winch", "x": 0, "z": 2.7, "w": 2, "d": 1},
    {"t": "shed", "x": 9, "z": 1, "w": 8, "d": 6, "h": 2.7, "door": [5, 0]}, {"t": "cooker", "x": 7.5, "z": 2.5, "r": 0.72, "h": 3.5}, {"t": "cooker", "x": 9.5, "z": 2.5, "r": 0.72, "h": 3.1}, {"t": "cooker", "x": 11.5, "z": 2.5, "r": 0.72, "h": 3.6},
    {"t": "stack", "x": 14.5, "z": 2.5, "r": 0.42, "h": 7.6}, {"t": "tank", "x": -9, "z": 2.2, "r": 2.15, "h": 3.4}, {"t": "tank", "x": -14, "z": 2.6, "r": 1.75, "h": 2.8}, {"t": "tank", "x": -11.4, "z": 6.1, "r": 1.5, "h": 2.5},
    {"t": "boiler", "x": -5.2, "z": 4.2, "r": 0.78, "len": 3.4, "yaw": 0.35}, {"t": "ship", "x": -11.2, "z": -3.6, "len": 13.5, "beam": 3.3, "yaw": -0.1}, {"t": "jetty", "x": 15.5, "z": -6.2, "w": 1.6, "d": 7.5},
    {"t": "bell", "x": 4.5, "z": 3.5}, {"t": "arch", "x": 0, "z": 5.2}, {"t": "bones", "x": 8.6, "z": -3.3}, {"t": "graves", "x": 17.2, "z": 3.6},
]


def harbour_tiles(isl):
    """A crescent open to the north with a flat gravel apron, hills behind it and an abandoned whaling station on it. Fills isl["plan"]."""
    out, cx, cy, rx, ry, seed = {}, isl["cx"], isl["cy"], isl["rx"], isl["ry"], isl["seed"]
    for y in range(int(cy - ry - 4), int(cy + ry + 4)):
        for x in range(int(cx - rx - 4), int(cx + rx + 5)):
            lx, lz, wob, m = x + 0.5 - cx, y + 0.5 - cy, _fbm(x / 5, y / 5, seed) - 0.5, _fbm(x / 4 + 40, y / 4, seed + 7)
            e = 1.08 - (lx / rx) ** 2 - (lz / ry) ** 2 + wob * 0.6
            shore = -3.7 + wob * 1.6 - max(0, abs(lx) - 15.5) ** 2 * 0.42  # the headlands reach out on both sides
            sea = max(shore - lz, (0.05 - e) * 6)
            if sea > 0:
                if sea < 1.5:
                    out[(x, y)] = "S"
                continue
            hill = lz - 6.2 - m * 1.6 + max(0, abs(lx) - 15) * 0.55
            if sea > -1.1:
                t = "B"
            elif hill < 0:
                t = "G" if m < 0.56 or abs(lx) < 14 and lz < 4 else "M"
            elif hill < 1:
                t = "M" if m > 0.5 else "R"
            elif hill < 2:
                t = "N" if m > 0.52 else "R"
            else:
                t = "T" if m < 0.55 or e < 0.3 else "P"
            out[(x, y)] = t
    def put(x, y, t):  # a tile of the plan, x and y from the middle
        k = (int(cx + x), int(cy + y))
        wet = out.get(k, "D") in "DS"
        out[k] = ("X" if wet else "K") if t == "K" else t
    for p in HARBOUR:
        X, Z, t = p["x"], p["z"], p["t"]
        x0, z0 = X - p.get("w", 0) / 2, Z - p.get("d", 0) / 2
        cells = [(i + 0.5, j + 0.5) for i in range(-22, 22) for j in range(-14, 13)]
        inside = lambda i, j: x0 < i < x0 + p["w"] and z0 < j < z0 + p["d"]
        if t == "deck":
            [put(i, j, "W") for i, j in cells if inside(i, j)]
        elif t == "ramp":
            [put(i, j, "W" if j > -5.6 else "S") for i, j in cells if inside(i, j)]
        elif t == "winch":
            [put(i, j, "K") for i, j in cells if inside(i, j)]
        elif t == "jetty":
            [put(i, j, "K") for i, j in cells if abs(i - X) < 1.1 and inside(X, j)]
        elif t == "shed":
            for i, j in cells:
                if inside(i, j):
                    edge = min(i - x0, x0 + p["w"] - i, j - z0, z0 + p["d"] - j) < 1
                    put(i, j, "K" if edge and [int(i // 1), int(j // 1)] != p["door"] else "W")
        elif t in ("cooker", "stack", "tank", "bell"):
            [put(i, j, "K") for i, j in cells if (i - X) ** 2 + (j - Z) ** 2 < max(0.3, p.get("r", 0) + 0.12) ** 2]
        elif t in ("boiler", "ship"):
            c, s = math.cos(p["yaw"]), math.sin(p["yaw"])
            for i, j in cells:
                u, v = (i - X) * c + (j - Z) * s, -(i - X) * s + (j - Z) * c
                half = p["r"] + 0.1 if t == "boiler" else p["beam"] / 2 * (1 - (abs(u) / (p["len"] / 2)) ** 3 * 0.75) + 0.1
                if abs(u) < p["len"] / 2 and abs(v) < half:
                    put(i, j, "K")
    isl["plan"] = [dict(p, x=round(cx + p["x"], 2), z=round(cy + p["z"], 2)) for p in HARBOUR]
    return out


def berg_tiles(isl):
    """Icebergs that have run aground, too big to move, with broken floe between them. Rewrites isl["giants"] as objects in world coordinates."""
    out, cx, cy, rx, ry, seed = {}, isl["cx"], isl["cy"], isl["rx"], isl["ry"], isl["seed"]
    giants = [{"x": cx + g[0], "y": cy + g[1], "r": g[2], "h": g[3], "kind": g[4], "seed": g[5], "yaw": g[6]} for g in isl["giants"]]
    for y in range(int(cy - ry - 3), int(cy + ry + 4)):
        for x in range(int(cx - rx - 3), int(cx + rx + 4)):
            px, py = x + 0.5, y + 0.5
            near = min(math.hypot(px - g["x"], py - g["y"]) - g["r"] for g in giants)
            if 0.4 < near < 3.4 and _fbm(x / 3.2, y / 3.2, seed) > 0.565 + near * 0.012:
                out[(x, y)] = "I"
            for g in giants:
                dx, dy = px - g["x"], py - g["y"]
                if math.hypot(dx, dy) < g["r"] * 0.98:
                    lane = abs(-dx * math.sin(g["yaw"]) + dy * math.cos(g["yaw"]))
                    out[(x, y)] = "D" if g["kind"] == "arch" and lane < g["r"] * 0.27 else "X"  # an arch can be swum through
    isl["giants"] = giants
    return out


def home_sig(tiles):
    """Fingerprint of the home island alone. Saves carry it, so they still fit when only the sea around it grows (persist.js)."""
    h = 0
    for c in "".join(tiles):
        h = (h * 31 + ord(c)) & 0xFFFFFFFF
    return f"{len(tiles[0])}x{len(tiles)}:{h - (1 << 32) if h >> 31 else h}"


def apply_layout(data, layout):
    """Embed the home island in a bigger sea and add generated islands. Shifts every coordinate."""
    ox, oy = layout.get("home_offset", [0, 0])
    W2, H2 = layout.get("W", data["W"]), layout.get("H", data["H"])
    if (ox, oy, W2, H2) == (0, 0, data["W"], data["H"]) and not layout.get("islands"):
        return data
    grid = [["D"] * W2 for _ in range(H2)]
    seen = [[0] * W2 for _ in range(H2)]
    for isl in layout.get("islands", []):
        for (x, y), t in island_tiles(isl).items():
            if 0 <= x < W2 and 0 <= y < H2:
                if t == "S" and grid[y][x] != "D":
                    continue
                grid[y][x] = t
    for y, row in enumerate(data["tiles"]):
        for x, t in enumerate(row):
            gx, gy = x + ox, y + oy
            if t == "D" and grid[gy][gx] != "D":
                continue  # let a neighbouring island's shore reach into home's deep water
            grid[gy][gx] = t
    for y, row in enumerate(data["seen"]):
        for x, v in enumerate(row):
            seen[y + oy][x + ox] = v
    shift = lambda k: ",".join(str(int(v) + d) for v, d in zip(k.split(","), (ox, oy)))
    data["tiles"] = ["".join(r) for r in grid]
    data["seen"] = ["".join(str(c) for c in r) if isinstance(data["seen"][0], str) else r for r in seen]
    data["structs"] = {shift(k): v for k, v in data["structs"].items()}
    data["items"] = {shift(k): v for k, v in data["items"].items()}
    data["player"]["x"] += ox
    data["player"]["y"] += oy
    for n in data["npcs"]:
        n["x"] += ox
        n["y"] += oy
    for k, v in list(data["flags"].items()):
        if isinstance(v, list) and len(v) == 2:
            data["flags"][k] = [v[0] + ox, v[1] + oy]
    for pb in data["pebbles"]:
        if pb.get("where"):
            pb["where"] = [pb["where"][0] + ox, pb["where"][1] + oy]
    data["home_size"] = [data["W"], data["H"]]
    data["W"], data["H"] = W2, H2
    data["home_offset"] = [ox, oy]
    data["islands"] = [{k: isl[k] for k in ("name", "cx", "cy", "rx", "ry", "kind", "front", "plan", "giants", "climb") if k in isl} for isl in layout.get("islands", [])]
    return data


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "state.json")
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "game", "world.js")
    st = json.load(open(src))
    stage_file = os.path.join(HERE, "STAGE.txt")
    stage = int(open(stage_file).read().strip()) if os.path.exists(stage_file) else 1
    data = {
        "stage": stage,
        "W": len(st["tiles"][0]), "H": len(st["tiles"]),
        "tiles": st["tiles"], "seen": st["seen"],
        "structs": st["structs"], "items": st["items"],
        "player": {k: st["player"][k] for k in ("name", "x", "y", "health", "hunger", "warmth", "energy", "mood")},
        "npcs": st["npcs"], "flags": st["flags"], "weather": st["weather"],
        "kp": st.get("kp", 1.0), "kp_source": st.get("kp_source", ""),
        "tick": st["tick"], "seed": st.get("seed", 0),
        "goals": st["goals"], "pebbles": st["pebbles"], "sky": st.get("sky", []),
        "browser": [{"q": b["q"], "text": first_sentence(b["text"], 260)} for b in st.get("browser", [])[-10:]],
        "log": st["log"][-8:], "stats": st.get("stats", {}),
        "memories": seed_memories(st),
    }
    data["home_sig"] = home_sig(data["tiles"])
    layout_file = os.path.join(HERE, "world_layout.json")
    if os.path.exists(layout_file):
        data = apply_layout(data, json.load(open(layout_file)))
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "w") as f:
        f.write("/* Generated by export_world.py from state.json. Do not edit by hand. */\n")
        f.write("window.FROSTHOLM = " + js + ";\n")
    print(f"wrote {dst} ({len(js)//1024} KB, {data['W']}x{data['H']}, stage {stage})")


if __name__ == "__main__":
    main()
