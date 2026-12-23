#!/usr/bin/env python3
"""FROSTHOLM: a sub-Antarctic island simulation, lived in by one gentoo penguin.

  python3 penguin.py new [seed]          make a fresh world (overwrites state.json)
  python3 penguin.py <command> [args]    run one command
  python3 penguin.py do "cmd; cmd ..."   run several commands (newline or ; separated)
  python3 penguin.py help                list commands

The world is a 72x44 tile island. One tick is six in-world minutes, a day is 240 ticks.
Everything is saved to state.json; viewer.html and journal.md are rewritten after each run.
"""
import json, os, sys, random, math, re, heapq, ssl, html, time
import urllib.request, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
STATE_PATH = os.path.join(HERE, "state.json")
TEMPLATE_PATH = os.path.join(HERE, "viewer_template.html")
VIEWER_PATH = os.path.join(HERE, "viewer.html")
JOURNAL_PATH = os.path.join(HERE, "journal.md")
W, H = 72, 44
DAY = 240
START_TICK = 70
UA = "FrostholmPebbleOS/1.0 (penguin world simulation)"
CA = os.environ.get("SSL_CERT_FILE") or "/root/.ccr/ca-bundle.crt"

# code: (name, glyph, walk cost or None if solid, kind)
TILES = {
    'D': ("deep water", "≈", 1, "water"),
    'S': ("shallows", "~", 1, "water"),
    'I': ("sea ice", ":", 1, "ice"),
    'B': ("beach", ".", 2, "land"),
    'N': ("snowfield", ",", 2, "land"),
    'M': ("tussock moss", '"', 2, "land"),
    'R': ("scree", "%", 3, "land"),
    'G': ("gravel", "_", 2, "land"),
    'F': ("station floor", "=", 1, "land"),
    'T': ("stone", "#", None, "solid"),
    'P': ("peak", "^", None, "solid"),
    'A': ("glacier ice", "A", None, "solid"),
    'c': ("coal seam", "c", None, "solid"),
    'u': ("copper ore", "o", None, "solid"),
    'f': ("iron ore", "i", None, "solid"),
    'q': ("quartz vein", "q", None, "solid"),
    'H': ("station wall", "H", None, "solid"),
}
ALIASES = {
    "deep": "D", "deep_water": "D", "ocean": "D", "shallows": "S", "shallow": "S", "sea_ice": "I", "ice": "I",
    "beach": "B", "sand": "B", "snow": "N", "snowfield": "N", "moss": "M", "scree": "R", "rubble": "R",
    "gravel": "G", "floor": "F", "stone": "T", "rock": "T", "peak": "P", "glacier": "A", "glacier_ice": "A",
    "coal": "c", "coal_seam": "c", "copper": "u", "copper_ore": "u", "iron": "f", "iron_ore": "f",
    "quartz": "q", "quartz_vein": "q", "wall": "H", "station_wall": "H",
}
# code: (tool level, drops {item: (lo, hi)}, tile left behind or None, ticks)
MINE = {
    'R': (0, {"stone": (1, 2)}, 'G', 3),
    'T': (1, {"stone": (2, 2)}, 'G', 3),
    'c': (1, {"coal": (2, 3)}, 'G', 3),
    'u': (1, {"copper_ore": (2, 2)}, 'G', 3),
    'f': (2, {"iron_ore": (2, 2)}, 'G', 4),
    'q': (3, {"quartz": (1, 2)}, 'G', 4),
    'A': (1, {"ice": (2, 3)}, 'N', 3),
    'H': (1, {"scrap_metal": (2, 3)}, 'F', 4),
    'B': (0, {"sand": (2, 2)}, None, 1),
    'N': (0, {"snow": (3, 3)}, None, 1),
    'I': (0, {"ice": (1, 2)}, None, 2),
}
TOOLS = [("iron_pickaxe", 3), ("copper_pickaxe", 2), ("stone_pickaxe", 1)]
TOOL_NAME = {0: "your beak", 1: "a stone pickaxe", 2: "a copper pickaxe", 3: "an iron pickaxe"}
OVERLAY_GLYPH = {"driftwood": "/", "pebble": "*", "kelp": "k", "scrap_metal": "x"}
STRUCT_GLYPH = {
    "workbench": "W", "furnace": "F", "campfire": "&", "igloo": "n", "pebble_nest": "O",
    "electronics_bench": "E", "wind_turbine": "Y", "solar_panel": "Z", "computer": "C",
    "satellite_dish": "D", "broken_dish": "d", "crate": "X", "desk": "K", "locker": "L",
    "dead_terminal": "t", "snow_wall": "B", "ice_wall": "J",
}
PASSABLE_STRUCTS = {"igloo", "pebble_nest"}
PLACE_AS = {"snow_block": "snow_wall", "ice_block": "ice_wall"}
PLACEABLE = {"workbench", "campfire", "furnace", "igloo", "pebble_nest", "electronics_bench", "wind_turbine",
             "solar_panel", "computer", "satellite_dish", "snow_block", "ice_block"}
FOOD = {"fish": 22, "krill": 7, "squid": 32, "grilled_fish": 28, "sardine_tin": 30}

RECIPES = {
    "stone_pickaxe":     dict(need={"driftwood": 2, "stone": 3}),
    "workbench":         dict(need={"driftwood": 4, "stone": 2}),
    "campfire":          dict(need={"driftwood": 3, "stone": 3}),
    "snow_block":        dict(need={"snow": 3}),
    "ice_block":         dict(need={"ice": 2}),
    "igloo":             dict(need={"snow_block": 10}, ticks=8),
    "pebble_nest":       dict(need={"pebble": 12}, ticks=4),
    "furnace":           dict(need={"stone": 8}, at="workbench", ticks=4),
    "copper_pickaxe":    dict(need={"copper_ingot": 3, "driftwood": 2}, at="workbench"),
    "iron_pickaxe":      dict(need={"iron_ingot": 3, "driftwood": 2}, at="workbench"),
    "copper_wire":       dict(need={"copper_ingot": 1}, out=4, at="workbench"),
    "iron_plate":        dict(need={"iron_ingot": 1}, out=2, at="workbench"),
    "electronics_bench": dict(need={"iron_plate": 4, "copper_wire": 4, "glass": 2}, at="workbench", know="electronics", ticks=6),
    "circuit_board":     dict(need={"copper_wire": 3, "iron_plate": 1, "dried_kelp": 1}, at="electronics_bench", know="electronics", ticks=4),
    "battery":           dict(need={"iron_plate": 1, "copper_wire": 2, "coal": 2}, at="electronics_bench", know="electronics", ticks=3),
    "wind_turbine":      dict(need={"iron_plate": 4, "copper_wire": 4, "circuit_board": 1, "driftwood": 3}, at="workbench", know="electronics", ticks=8),
    "solar_panel":       dict(need={"glass": 2, "silicon": 1, "copper_wire": 2, "iron_plate": 1}, at="electronics_bench", know="electronics", ticks=5),
    "cpu":               dict(need={"silicon": 2, "copper_wire": 2, "circuit_board": 1}, at="electronics_bench", know="computing", ticks=6),
    "screen":            dict(need={"glass": 3, "copper_wire": 2, "circuit_board": 1}, at="electronics_bench", know="computing", ticks=5),
    "keyboard":          dict(need={"pebble": 8, "circuit_board": 1, "copper_wire": 1}, at="electronics_bench", know="computing", ticks=5),
    "computer_case":     dict(need={"iron_plate": 4}, at="workbench", know="computing", ticks=3),
    "computer":          dict(need={"computer_case": 1, "cpu": 1, "screen": 1, "keyboard": 1, "battery": 1}, at="electronics_bench", know="computing", ticks=10),
    "satellite_dish":    dict(need={"iron_plate": 6, "circuit_board": 2, "copper_wire": 4}, at="workbench", know="computing", ticks=8),
}
# input: (output, fuel units each)
SMELT = {"copper_ore": ("copper_ingot", 1), "iron_ore": ("iron_ingot", 1), "scrap_metal": ("iron_ingot", 1),
         "sand": ("glass", 1), "kelp": ("dried_kelp", 1), "quartz": ("silicon", 2), "fish": ("grilled_fish", 1)}
FUEL = {"coal": 4, "driftwood": 1}
REPAIR = {"broken_dish": ("satellite_dish", {"circuit_board": 1, "copper_wire": 4, "iron_plate": 2})}

WEATHER_NEXT = {
    "clear":    [("clear", .35), ("overcast", .33), ("fog", .1), ("snow", .22)],
    "overcast": [("clear", .3), ("overcast", .25), ("snow", .3), ("fog", .1), ("blizzard", .05)],
    "snow":     [("overcast", .35), ("snow", .25), ("blizzard", .18), ("clear", .22)],
    "blizzard": [("snow", .5), ("overcast", .3), ("blizzard", .2)],
    "fog":      [("clear", .4), ("overcast", .4), ("fog", .2)],
}
WIND = {"clear": (1, 3), "overcast": (2, 3), "snow": (2, 4), "blizzard": (5, 5), "fog": (0, 1)}
WEATHER_MSG = {
    "clear": "The clouds tear open. Clear sky over Frostholm.",
    "overcast": "A lid of grey cloud slides over the island.",
    "snow": "Snow starts to fall, soft and sideways.",
    "blizzard": "The wind screams up from the south. Blizzard!",
    "fog": "Sea fog rolls in; the world shrinks to a few metres.",
}
WILDLIFE = [
    "A wandering albatross glides past without a single wingbeat.",
    "An elephant seal belches somewhere down the beach. Charming.",
    "A sheathbill pecks hopefully at your feet, then gives up.",
    "Distant whale breath hangs over the water like smoke.",
    "Fur seals squabble on the rocks below.",
    "A storm petrel patters across the waves.",
    "Krill turn the shallows faintly pink for a moment.",
]
SKY = [
    "the Southern Cross, tilted over the peaks", "the Pointers, Alpha and Beta Centauri",
    "the Large Magellanic Cloud, a smudge of another galaxy", "the Small Magellanic Cloud",
    "Canopus, low and white", "Achernar at the end of the river Eridanus",
    "the Milky Way's bright core over the glacier", "a satellite tracking silently overhead",
    "a meteor, gone before you could point", "the Coalsack, a dark hole beside the Cross",
    "Sirius flickering in the cold air", "the Jewel Box cluster as a faint blur",
]
PEBBLES = [
    ("heart-shaped basalt", "dark, smooth, unmistakably a heart", 3),
    ("banded agate", "translucent rings of honey and grey", 3),
    ("obsidian chip", "volcanic glass, black as a winter night", 3),
    ("jade-green serpentine", "waxy, cool, the green of deep ice", 2),
    ("moonstone", "flashes blue when tilted", 1),
    ("perfect sphere", "so round it rolls off your flipper", 2),
    ("red jasper", "the colour of a good krill swarm", 3),
    ("quartz-veined greywacke", "a white lightning bolt through grey", 4),
    ("ammonite fragment", "a tiny spiral from a sea long gone", 1),
    ("green sea glass", "a gift from the two-legs, frosted by the tide", 2),
    ("striped gneiss", "black and white bands. Very penguin.", 3),
    ("pumice", "so light it floats", 2),
]
DIRS = {"n": (0, -1), "s": (0, 1), "e": (1, 0), "w": (-1, 0), "ne": (1, -1), "nw": (-1, -1), "se": (1, 1), "sw": (-1, 1)}
DIR_WORDS = {"north": "n", "south": "s", "east": "e", "west": "w", "northeast": "ne", "northwest": "nw",
             "southeast": "se", "southwest": "sw"}
DIR8 = list(DIRS.values())


def clamp(v, lo=0.0, hi=100.0):
    return max(lo, min(hi, v))


def hour(tick):
    return (tick % DAY) / 10.0


def fmt_time(tick):
    m = (tick % DAY) * 6
    return f"Day {tick // DAY + 1}, {m // 60:02d}:{m % 60:02d}"


def compass(dx, dy):
    if dx == 0 and dy == 0:
        return "here"
    a = math.degrees(math.atan2(-dy, dx))
    return ["east", "northeast", "north", "northwest", "west", "southwest", "south", "southeast"][round(a / 45) % 8]


def cheb(ax, ay, bx, by):
    return max(abs(ax - bx), abs(ay - by))


# ----------------------------------------------------------------- noise
def _h(ix, iy, seed):
    n = (ix * 374761393 + iy * 668265263 + seed * 362437) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    n ^= n >> 16
    return n / 0xffffffff


def vnoise(x, y, seed):
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = _h(ix, iy, seed), _h(ix + 1, iy, seed)
    c, d = _h(ix, iy + 1, seed), _h(ix + 1, iy + 1, seed)
    top = a + (b - a) * sx
    bot = c + (d - c) * sx
    return top + (bot - top) * sy


def fbm(x, y, seed, octaves=4):
    t, amp, f, norm = 0.0, 1.0, 1.0, 0.0
    for i in range(octaves):
        t += amp * vnoise(x * f, y * f, seed + i * 101)
        norm += amp
        amp *= 0.5
        f *= 2
    return t / norm


# ----------------------------------------------------------------- world generation
def generate(seed):
    for attempt in range(40):
        st = _try_generate(seed + attempt * 7919)
        if st:
            st["seed"] = seed + attempt * 7919
            return st
    raise SystemExit("could not generate a world; try another seed")


def _try_generate(seed):
    rng = random.Random(seed)
    s_el, s_m, s_ice, s_mt = (rng.randrange(1, 1 << 28) for _ in range(4))
    g = [['D'] * W for _ in range(H)]
    for y in range(H):
        for x in range(W):
            nx = (x - (W - 1) / 2) / (W / 2)
            ny = (y - (H - 1) / 2) / (H / 2)
            d = math.sqrt(nx * nx + ny * ny)
            e = fbm(x / 12.0, y / 12.0, s_el, 5) * 0.85 + 0.6 - d * 0.78
            if min(x, y, W - 1 - x, H - 1 - y) < 2:
                e = 0
            m = fbm(x / 7.0, y / 7.0, s_m, 3)
            mt = fbm(x / 8.0, y / 8.0, s_mt, 4) + (e - 0.6) * 0.25
            south = y / H
            if e < 0.33:
                t = 'D'
            elif e < 0.40:
                t = 'S'
            elif e < 0.44:
                t = 'B'
            elif mt > 0.7 and e > 0.55:
                t = 'P'
            elif mt > 0.57 and e > 0.5:
                t = 'T'
            elif mt > 0.52:
                t = 'R'
            elif south > 0.62:
                t = 'N' if m < 0.72 else 'R'
            else:
                t = 'M' if m > 0.52 else 'N'
            g[y][x] = t
    for y in range(H):
        for x in range(W):
            if g[y][x] in 'DS' and y > H * 0.74 and fbm(x / 5, y / 5, s_ice, 2) > 0.56:
                g[y][x] = 'I'
            if g[y][x] == 'T' and y > H * 0.6 and rng.random() < 0.35:
                g[y][x] = 'A'
    stone = [(x, y) for y in range(H) for x in range(W) if g[y][x] == 'T']
    if len(stone) < 120:
        return None

    def vein(code, count, size):
        for _ in range(count):
            x, y = rng.choice(stone)
            for _ in range(size):
                if g[y][x] == 'T':
                    g[y][x] = code
                dx, dy = rng.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])
                if 0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] in ('T', code):
                    x, y = x + dx, y + dy
    vein('c', 8, 6)
    vein('u', 7, 6)
    vein('f', 7, 6)
    vein('q', 4, 4)
    counts = {c: sum(row.count(c) for row in g) for c in "cufq"}
    if counts['c'] < 18 or counts['u'] < 16 or counts['f'] < 16 or counts['q'] < 6:
        return None

    land = set("BNMRG")
    items = {}

    def add_item(x, y, name, n):
        d = items.setdefault(f"{x},{y}", {})
        d[name] = d.get(name, 0) + n
    for y in range(H):
        for x in range(W):
            if g[y][x] == 'B':
                if rng.random() < 0.16:
                    add_item(x, y, "driftwood", rng.randint(1, 2))
                if rng.random() < 0.28:
                    add_item(x, y, "pebble", rng.randint(1, 3))
            elif g[y][x] == 'S' and rng.random() < 0.18:
                add_item(x, y, "kelp", rng.randint(1, 2))

    # colony: a roomy northern beach
    def roominess(x, y):
        return sum(1 for dy in range(-3, 4) for dx in range(-3, 4)
                   if 0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] in "BMN")
    beaches = [(roominess(x, y), x, y) for y in range(int(H * 0.5)) for x in range(W) if g[y][x] == 'B']
    if not beaches:
        return None
    beaches.sort(reverse=True)
    _, cx, cy = rng.choice(beaches[:6])

    # station: 9x6 block of open land 14-34 tiles from the colony
    cands = []
    for sy in range(2, H - 8):
        for sx in range(2, W - 11):
            dist = math.hypot(sx + 4 - cx, sy + 3 - cy)
            if not (14 <= dist <= 34):
                continue
            if all(g[sy + j][sx + i] in land for j in range(6) for i in range(9)):
                cands.append((sx, sy))
    if not cands:
        return None
    sx, sy = rng.choice(cands)
    # door faces the colony
    ddx, ddy = cx - (sx + 4), cy - (sy + 2.5)
    if abs(ddy) >= abs(ddx):
        door = (sx + 4, sy) if ddy < 0 else (sx + 4, sy + 5)
    else:
        door = (sx, sy + 2) if ddx < 0 else (sx + 8, sy + 2)
    for j in range(6):
        for i in range(9):
            edge = i in (0, 8) or j in (0, 5)
            g[sy + j][sx + i] = 'H' if edge else 'F'
    g[door[1]][door[0]] = 'F'
    structs = {
        f"{sx + 1},{sy + 1}": {"type": "crate", "looted": False},
        f"{sx + 7},{sy + 1}": {"type": "desk", "looted": False},
        f"{sx + 1},{sy + 4}": {"type": "locker", "looted": False},
        f"{sx + 7},{sy + 4}": {"type": "dead_terminal"},
    }
    ring = [(x, y) for y in range(sy - 4, sy + 10) for x in range(sx - 4, sx + 13)
            if 0 <= x < W and 0 <= y < H and g[y][x] in land
            and not (sx - 1 <= x <= sx + 9 and sy - 1 <= y <= sy + 6)]
    if len(ring) < 8:
        return None
    dx_, dy_ = rng.choice(ring)
    structs[f"{dx_},{dy_}"] = {"type": "broken_dish"}
    for _ in range(6):
        x, y = rng.choice(ring)
        if f"{x},{y}" not in structs:
            add_item(x, y, "scrap_metal", rng.randint(1, 2))

    # reachability: colony -> station door over anything walkable or swimmable
    seen = {(cx, cy)}
    q = [(cx, cy)]
    while q:
        x, y = q.pop()
        for ex, ey in DIR8:
            nx, ny = x + ex, y + ey
            if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and TILES[g[ny][nx]][2] is not None:
                seen.add((nx, ny))
                q.append((nx, ny))
    if door not in seen:
        return None

    spots = [(x, y) for y in range(cy - 3, cy + 4) for x in range(cx - 3, cx + 4)
             if 0 <= x < W and 0 <= y < H and g[y][x] in "BMN" and (x, y) != (cx, cy)
             and cheb(x, y, cx, cy) >= 1]
    if len(spots) < 3:
        return None
    rng.shuffle(spots)
    npcs = []
    for (x, y), (name, role) in zip(spots, [("Kesk", "elder"), ("Pip", "chick"), ("Juniper", "fisher")]):
        npcs.append({"name": name, "role": role, "x": x, "y": y, "friend": 0, "talks": 0})

    return {
        "version": 1, "tick": START_TICK, "rng_n": 0,
        "tiles": ["".join(r) for r in g], "seen": ["0" * W for _ in range(H)],
        "items": items, "structs": structs, "npcs": npcs,
        "player": {"name": "Claude", "species": "gentoo penguin", "x": cx, "y": cy,
                   "health": 100.0, "hunger": 75.0, "warmth": 90.0, "energy": 85.0, "mood": 60.0,
                   "inv": {}, "knowledge": []},
        "weather": {"kind": "clear", "wind": 2, "until": START_TICK + 60},
        "kp": 3.0, "kp_source": "colony folklore (no data yet)",
        "flags": {"colony": [cx, cy], "station": [sx, sy], "door": list(door), "dish": [dx_, dy_]},
        "fuel": 0, "journal": [], "goals": [], "log": [], "pebbles": [], "sky": [], "browser": [],
        "milestones": [], "trail": [[cx, cy]],
        "stats": {"steps": 0, "swum": 0, "mined": 0, "caught": 0, "crafted": 0, "eaten": 0},
    }


# ----------------------------------------------------------------- the world
class World:
    def __init__(self, st):
        self.st = st
        self.g = [list(r) for r in st["tiles"]]
        self.seen = [list(r) for r in st["seen"]]
        self.p = st["player"]
        self.out = []
        st["rng_n"] = st.get("rng_n", 0) + 1
        self.rnd = random.Random(st["seed"] * 1000003 + st["rng_n"])

    # ---- persistence
    def save(self):
        self.st["tiles"] = ["".join(r) for r in self.g]
        self.st["seen"] = ["".join(r) for r in self.seen]
        tmp = STATE_PATH + ".tmp"
        with open(tmp, "w") as f:
            json.dump(self.st, f, separators=(",", ":"))
        os.replace(tmp, STATE_PATH)

    # ---- small helpers
    def say(self, *lines):
        self.out.extend(lines)

    def event(self, text, quiet=False):
        self.st["log"].append({"t": self.st["tick"], "text": text})
        del self.st["log"][:-300]
        if not quiet:
            self.say(text)

    def milestone(self, key, text):
        if key not in [m["key"] for m in self.st["milestones"]]:
            self.st["milestones"].append({"key": key, "t": self.st["tick"], "text": text})
            self.say(f"★ Milestone: {text}")

    def inb(self, x, y):
        return 0 <= x < W and 0 <= y < H

    def key(self, x, y):
        return f"{x},{y}"

    def struct_at(self, x, y):
        return self.st["structs"].get(f"{x},{y}")

    def npc_at(self, x, y):
        for n in self.st["npcs"]:
            if n["x"] == x and n["y"] == y:
                return n
        return None

    def items_at(self, x, y):
        return self.st["items"].get(f"{x},{y}", {})

    def structs_near(self, x, y, r):
        res = []
        for k, s in self.st["structs"].items():
            sx, sy = map(int, k.split(","))
            if cheb(x, y, sx, sy) <= r:
                res.append((sx, sy, s))
        return res

    def inv(self, name):
        return self.p["inv"].get(name, 0)

    def give_item(self, name, n=1):
        self.p["inv"][name] = self.p["inv"].get(name, 0) + n

    def take_item(self, name, n=1):
        have = self.p["inv"].get(name, 0)
        if have < n:
            return False
        if have == n:
            del self.p["inv"][name]
        else:
            self.p["inv"][name] = have - n
        return True

    def tool_level(self):
        for name, lvl in TOOLS:
            if self.inv(name):
                return lvl
        return 0

    def passable_cost(self, x, y):
        if not self.inb(x, y):
            return None
        s = self.struct_at(x, y)
        if s and s["type"] not in PASSABLE_STRUCTS:
            return None
        if self.npc_at(x, y):
            return None
        return TILES[self.g[y][x]][2]

    def describe(self, x, y):
        if not self.inb(x, y):
            return "The edge of the world"
        s = self.struct_at(x, y)
        if s:
            return s["type"].replace("_", " ").capitalize()
        n = self.npc_at(x, y)
        if n:
            return n["name"]
        return TILES[self.g[y][x]][0].capitalize()

    def glyph(self, x, y):
        if not self.inb(x, y) or self.seen[y][x] != '1':
            return " "
        if (x, y) == (self.p["x"], self.p["y"]):
            return "@"
        s = self.struct_at(x, y)
        if s:
            return STRUCT_GLYPH.get(s["type"], "?")
        if self.npc_at(x, y):
            return "P"
        it = self.items_at(x, y)
        for name in ("driftwood", "scrap_metal", "pebble", "kelp"):
            if it.get(name):
                return OVERLAY_GLYPH[name]
        return TILES[self.g[y][x]][1]

    # ---- time and the body
    def is_night(self):
        h = hour(self.st["tick"])
        return h >= 21 or h < 5

    def vision(self):
        k = self.st["weather"]["kind"]
        if k in ("blizzard", "fog"):
            return 2
        if self.is_night():
            return 4 if k == "clear" else 3
        return 4 if k == "snow" else 6

    def reveal(self):
        r = self.vision()
        px, py = self.p["x"], self.p["y"]
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if dx * dx + dy * dy <= r * r + 1 and self.inb(px + dx, py + dy):
                    self.seen[py + dy][px + dx] = '1'

    def shelter(self):
        x, y = self.p["x"], self.p["y"]
        s = self.struct_at(x, y)
        if s and s["type"] == "igloo":
            return "igloo"
        for _, _, s in self.structs_near(x, y, 2):
            if s["type"] in ("campfire", "furnace"):
                return s["type"]
        if self.g[y][x] == 'F':
            return "station"
        if sum(1 for n in self.st["npcs"] if cheb(n["x"], n["y"], x, y) <= 2) >= 2:
            return "huddle"
        return None

    def warmth_delta(self):
        if self.shelter():
            return 1.5
        k = self.st["weather"]["kind"]
        d = {"blizzard": -0.7, "snow": -0.2, "fog": -0.05, "overcast": 0.0, "clear": 0.25}[k]
        if self.is_night():
            d -= 0.1
        if TILES[self.g[self.p["y"]][self.p["x"]]][3] == "water":
            d = max(d, -0.1)
        if d < 0 and self.inv("knitted_scarf"):
            d *= 0.5
        return d

    def advance(self, n, sleeping=False):
        st, p = self.st, self.p
        for _ in range(max(0, int(round(n)))):
            st["tick"] += 1
            p["hunger"] = clamp(p["hunger"] - (0.12 if sleeping else 0.25))
            if sleeping:
                s = self.struct_at(p["x"], p["y"])
                p["energy"] = clamp(p["energy"] + (1.5 if s and s["type"] in ("igloo", "pebble_nest") else 1.0))
            else:
                p["energy"] = clamp(p["energy"] - 0.12)
            p["warmth"] = clamp(p["warmth"] + self.warmth_delta())
            if p["hunger"] <= 0:
                p["health"] -= 0.5
            if p["warmth"] <= 10:
                p["health"] -= 0.5
            if p["energy"] <= 0:
                p["health"] -= 0.2
            if p["hunger"] > 40 and p["warmth"] > 30 and p["energy"] > 10:
                p["health"] += 0.4 if sleeping else 0.15
            p["health"] = clamp(p["health"])
            p["mood"] = clamp(p["mood"] - 0.02)
            self.weather_tick()
            if st["tick"] % DAY == 50:
                self.dawn()
            self.power_tick()
            if not sleeping and self.g[p["y"]][p["x"]] == 'D' and self.rnd.random() < 0.012:
                p["health"] = clamp(p["health"] - 12)
                self.event("A leopard seal lunges out of the dark water! You twist away, nicked and shaken. (-12 health)")
            if p["health"] <= 0:
                self.faint()
                break

    def weather_tick(self):
        w = self.st["weather"]
        if self.st["tick"] < w["until"]:
            return
        r, acc, nxt = self.rnd.random(), 0.0, w["kind"]
        for kind, pr in WEATHER_NEXT[w["kind"]]:
            acc += pr
            if r <= acc:
                nxt = kind
                break
        dur = self.rnd.randint(20, 50) if nxt == "blizzard" else self.rnd.randint(30, 90)
        if nxt != w["kind"]:
            self.event(WEATHER_MSG[nxt])
        w.update(kind=nxt, wind=self.rnd.randint(*WIND[nxt]), until=self.st["tick"] + dur)

    def dawn(self):
        beaches = [(x, y) for y in range(H) for x in range(W) if self.g[y][x] == 'B']
        shallows = [(x, y) for y in range(H) for x in range(W) if self.g[y][x] == 'S']
        items = self.st["items"]
        for name, spots, k, hi in (("driftwood", beaches, 6, 2), ("pebble", beaches, 5, 3), ("kelp", shallows, 6, 2)):
            for x, y in self.rnd.sample(spots, min(k, len(spots))):
                d = items.setdefault(f"{x},{y}", {})
                d[name] = d.get(name, 0) + self.rnd.randint(1, hi)
        for n in self.st["npcs"]:
            n.pop("gift_today", None)
        self.event(f"Dawn of day {self.st['tick'] // DAY + 1}. The tide has left fresh driftwood and pebbles along the beaches.")

    def faint(self):
        cx, cy = self.st["flags"]["colony"]
        p = self.p
        p.update(x=cx, y=cy, health=40.0, hunger=max(p["hunger"], 40.0), warmth=60.0, energy=max(p["energy"], 40.0))
        self.event("Everything goes dark... You wake up in the middle of the colony. Juniper must have dragged you home.")
        self.reveal()

    def power_gen(self, x, y):
        w = self.st["weather"]
        gen, parts = 0.0, []
        for sx, sy, s in self.structs_near(x, y, 8):
            if s["type"] == "wind_turbine":
                g = 2.0 if w["kind"] == "blizzard" else float(min(w["wind"], 4))
                gen += g
                parts.append(f"turbine {g:.0f}")
            elif s["type"] == "solar_panel":
                g = 0 if self.is_night() else {"clear": 3, "overcast": 1, "fog": 1, "snow": 1, "blizzard": 0}[w["kind"]]
                gen += g
                parts.append(f"solar {g}")
        return gen, parts

    def power_tick(self):
        for k, s in self.st["structs"].items():
            if s["type"] == "computer":
                x, y = map(int, k.split(","))
                gen, _ = self.power_gen(x, y)
                s["charge"] = min(100.0, s.get("charge", 0.0) + gen * 0.25)

    # ---- movement
    def step(self, dx, dy, quiet=False):
        x, y = self.p["x"] + dx, self.p["y"] + dy
        if not self.inb(x, y):
            self.say("Beyond here is open Southern Ocean. You turn back.")
            return False
        c = self.passable_cost(x, y)
        if c is None:
            if not quiet:
                self.say(f"{self.describe(x, y)} blocks the way {compass(dx, dy)}.")
            return False
        was_water = TILES[self.g[self.p["y"]][self.p["x"]]][3] == "water"
        self.p["x"], self.p["y"] = x, y
        kind = TILES[self.g[y][x]][3]
        if kind == "water":
            self.st["stats"]["swum"] += 1
            if not was_water and not quiet:
                self.say("Splash! You dive in and porpoise through the waves.")
        else:
            self.st["stats"]["steps"] += 1
        if self.p["energy"] < 5:
            c *= 2
        self.st["trail"].append([x, y])
        del self.st["trail"][:-400]
        self.advance(c)
        self.reveal()
        return True

    def plan(self, goal_fn, allow_unknown=False):
        sx, sy = self.p["x"], self.p["y"]
        dist, prev = {(sx, sy): 0}, {}
        pq = [(0, sx, sy)]
        while pq:
            d, x, y = heapq.heappop(pq)
            if d > dist.get((x, y), 1e9):
                continue
            if goal_fn(x, y):
                path = []
                while (x, y) != (sx, sy):
                    path.append((x, y))
                    x, y = prev[(x, y)]
                return path[::-1]
            for dx, dy in DIR8:
                nx, ny = x + dx, y + dy
                if not self.inb(nx, ny):
                    continue
                if self.seen[ny][nx] == '1':
                    c = self.passable_cost(nx, ny)
                    if c is None:
                        continue
                elif allow_unknown:
                    c = 3
                else:
                    continue
                nd = d + c
                if nd < dist.get((nx, ny), 1e9):
                    dist[(nx, ny)] = nd
                    prev[(nx, ny)] = (x, y)
                    heapq.heappush(pq, (nd, nx, ny))
        return None

    def walk(self, goal_fn, label, allow_unknown=False, max_steps=400):
        start = (self.p["x"], self.p["y"])
        t0, steps = self.st["tick"], 0
        for _ in range(12):
            path = self.plan(goal_fn, allow_unknown)
            if path is None:
                self.say(f"You can't find a way to {label} from what you've explored.")
                return False
            if not path:
                break
            blocked = False
            for x, y in path:
                if not self.step(x - self.p["x"], y - self.p["y"], quiet=True):
                    blocked = True
                    break
                steps += 1
                if steps >= max_steps or self.p["health"] < 12:
                    self.say("You stop to rest; that's far enough for one go.")
                    return False
            if not blocked:
                break
        if steps:
            self.say(f"You travel {steps} tiles to {label} ({compass(self.p['x'] - start[0], self.p['y'] - start[1])}), "
                     f"taking {(self.st['tick'] - t0) * 6} minutes. Now at ({self.p['x']},{self.p['y']}).")
        return goal_fn(self.p["x"], self.p["y"])

    def resolve(self, name):
        """Return (on_set, adj_set, label) of seen places matching a name."""
        n = name.lower().strip().replace(" ", "_").rstrip("s") if name.lower() not in ("glass",) else name
        n = {"pebble": "pebble", "dish": "dish", "bench": "workbench", "ebench": "electronics_bench",
             "turbine": "wind_turbine", "terminal": "dead_terminal", "nest": "pebble_nest", "fire": "campfire",
             "scrap": "scrap_metal", "kelp": "kelp", "copper_ore": "copper_ore", "iron_ore": "iron_ore"}.get(n, n)
        on, adj = set(), set()
        seen = lambda x, y: self.seen[y][x] == '1'
        if n in ("home",):
            h = self.st["flags"].get("home")
            if h:
                on.add(tuple(h))
            return on, adj, "home"
        if n == "colony":
            for c in self.st["npcs"]:
                adj.add((c["x"], c["y"]))
            return on, adj, "the colony"
        if n == "station":
            dx, dy = self.st["flags"]["door"]
            on.add((dx, dy))
            return on, adj, "the station door"
        if n == "water":
            on = {(x, y) for y in range(H) for x in range(W) if self.g[y][x] in "SD" and seen(x, y)}
            return on, adj, "the water"
        for c in self.st["npcs"]:
            if c["name"].lower() == n:
                adj.add((c["x"], c["y"]))
                return on, adj, c["name"]
        code = ALIASES.get(n)
        if code:
            pts = {(x, y) for y in range(H) for x in range(W) if self.g[y][x] == code and seen(x, y)}
            if TILES[code][2] is None:
                adj = pts
            else:
                on = pts
            return on, adj, TILES[code][0]
        if n in OVERLAY_GLYPH:
            for k, it in self.st["items"].items():
                x, y = map(int, k.split(","))
                if it.get(n) and seen(x, y):
                    on.add((x, y))
            return on, adj, n.replace("_", " ")
        types = {"dish": ("satellite_dish", "broken_dish")}.get(n, (n,))
        for k, s in self.st["structs"].items():
            x, y = map(int, k.split(","))
            if s["type"] in types and seen(x, y):
                (on if s["type"] in PASSABLE_STRUCTS else adj).add((x, y))
        return on, adj, n.replace("_", " ")

    def goto(self, args):
        if len(args) == 2 and all(re.fullmatch(r"-?\d+", a) for a in args):
            tx, ty = int(args[0]), int(args[1])
            if not self.inb(tx, ty):
                return self.say("Those coordinates are off the map.")
            solid = self.seen[ty][tx] == '1' and self.passable_cost(tx, ty) is None
            fn = (lambda x, y: cheb(x, y, tx, ty) <= 1) if solid else (lambda x, y: (x, y) == (tx, ty))
            return self.walk(fn, f"({tx},{ty})", allow_unknown=True)
        on, adj, label = self.resolve(" ".join(args))
        if not on and not adj:
            return self.say(f"You don't know of any {' '.join(args)} yet. Explore more.")
        return self.walk(lambda x, y: (x, y) in on or any((x + dx, y + dy) in adj for dx, dy in DIR8), label)

    def move(self, args):
        if not args:
            return self.say("Move where? (n/s/e/w/ne/nw/se/sw) [steps]")
        d = DIR_WORDS.get(args[0].lower(), args[0].lower())
        if d not in DIRS:
            return self.say(f"Unknown direction '{args[0]}'.")
        n = int(args[1]) if len(args) > 1 else 1
        done = 0
        for _ in range(n):
            if not self.step(*DIRS[d]):
                break
            done += 1
        self.say(f"You move {done} tile{'s' if done != 1 else ''} {compass(*DIRS[d])}. Now at ({self.p['x']},{self.p['y']}), "
                 f"on {TILES[self.g[self.p['y']][self.p['x']]][0]}.")

    # ---- gathering
    def adjacent_target(self, arg):
        """Find a tile to mine: a direction, 'here', or a tile type next to us."""
        px, py = self.p["x"], self.p["y"]
        a = arg.lower()
        a = DIR_WORDS.get(a, a)
        if a in ("here", "down", "under"):
            return px, py
        if a in DIRS:
            return px + DIRS[a][0], py + DIRS[a][1]
        code = ALIASES.get(a.rstrip("s")) or ALIASES.get(a)
        if not code:
            return None
        if self.g[py][px] == code:
            return px, py
        for dx, dy in DIR8:
            x, y = px + dx, py + dy
            if self.inb(x, y) and self.g[y][x] == code and not self.struct_at(x, y):
                return x, y
        return None

    def mine_at(self, x, y):
        if not self.inb(x, y):
            self.say("Nothing to mine there.")
            return False
        if self.struct_at(x, y) and (x, y) != (self.p["x"], self.p["y"]):
            self.say(f"That's a {self.struct_at(x, y)['type'].replace('_', ' ')}; use pickup instead.")
            return False
        t = self.g[y][x]
        if t not in MINE:
            self.say(f"You can't mine {TILES[t][0]}.")
            return False
        need, drops, after, ticks = MINE[t]
        lvl = self.tool_level()
        if lvl < need:
            self.say(f"{TILES[t][0].capitalize()} is too hard for {TOOL_NAME[lvl]}. You need {TOOL_NAME[need]}.")
            return False
        if self.p["energy"] < 8:
            self.say("You're too tired to swing a pickaxe. Sleep first.")
            return False
        got = []
        for item, (lo, hi) in drops.items():
            n = self.rnd.randint(lo, hi)
            if n:
                self.give_item(item, n)
                got.append(f"{item}×{n}")
        if after:
            self.g[y][x] = after
            self.st["stats"]["mined"] += 1
        self.advance(max(1, ticks - (lvl - need)))
        self.p["energy"] = clamp(self.p["energy"] - 0.5)
        self.say(f"You {'chip at' if after else 'scoop up'} the {TILES[t][0]}: {', '.join(got) or 'nothing useful'}.")
        if t == 'u':
            self.milestone("copper", "Found copper. The island has metal in its bones.")
        if t == 'f':
            self.milestone("iron", "Mined iron ore.")
        if t == 'q':
            self.milestone("quartz", "Cut quartz from the mountain: future silicon.")
        return True

    def mine(self, args):
        if not args:
            return self.say("Mine what? A direction (n/s/e/w/ne...), 'here', or a type like copper.")
        times = int(args[1]) if len(args) > 1 and args[1].isdigit() else 1
        for _ in range(times):
            pos = self.adjacent_target(args[0])
            if not pos:
                self.say(f"No {args[0]} within reach.")
                return
            if not self.mine_at(*pos):
                return

    def tunnel(self, args):
        d = DIR_WORDS.get(args[0].lower(), args[0].lower()) if args else ""
        if d not in DIRS:
            return self.say("Tunnel which way? e.g. tunnel n 4")
        n = int(args[1]) if len(args) > 1 else 3
        for _ in range(n):
            x, y = self.p["x"] + DIRS[d][0], self.p["y"] + DIRS[d][1]
            if self.inb(x, y) and TILES[self.g[y][x]][2] is None:
                if not self.mine_at(x, y):
                    return
            if not self.step(*DIRS[d]):
                return
        self.say(f"Tunnel done. Now at ({self.p['x']},{self.p['y']}).")

    def collect(self, args):
        only = args[0].lower().rstrip("s") if args else None
        only = {"scrap": "scrap_metal"}.get(only, only)
        px, py = self.p["x"], self.p["y"]
        got, stacks = {}, 0
        for x, y in [(px, py)] + [(px + dx, py + dy) for dx, dy in DIR8]:
            k = self.key(x, y)
            it = self.st["items"].get(k)
            if not it:
                continue
            for name in list(it):
                if only and name != only:
                    continue
                n = it.pop(name)
                stacks += 1
                self.give_item(name, n)
                got[name] = got.get(name, 0) + n
                if name == "pebble":
                    for _ in range(n):
                        if self.rnd.random() < 0.12:
                            self.special_pebble(x, y)
            if not it:
                del self.st["items"][k]
        if not got:
            return self.say(f"Nothing {'like that ' if only else ''}to pick up within beak's reach.")
        self.advance(stacks)
        self.say("You pick up " + ", ".join(f"{k}×{v}" for k, v in got.items()) + ".")
        return sum(got.values())

    def special_pebble(self, x, y):
        name, desc, _ = self.rnd.choices(PEBBLES, weights=[w for _, _, w in PEBBLES])[0]
        num = len(self.st["pebbles"]) + 1
        self.st["pebbles"].append({"n": num, "name": name, "desc": desc, "t": self.st["tick"], "where": [x, y], "given": None})
        self.p["mood"] = clamp(self.p["mood"] + 8)
        self.event(f"Among the ordinary pebbles: a {name}! {desc[0].upper() + desc[1:].rstrip('.')}. (pebble#{num} joins your collection)")
        self.milestone("pebble1", "First special pebble for the collection.")
        if num == 10:
            self.milestone("pebble10", "Ten special pebbles collected.")

    def dive(self, args):
        t = self.g[self.p["y"]][self.p["x"]]
        if TILES[t][3] != "water":
            return self.say("You need to be in the water to dive. Try: goto water")
        n = int(args[0]) if args and args[0].isdigit() else 1
        caught = {}
        for _ in range(n):
            if self.p["energy"] < 5:
                self.say("Too tired to dive any more.")
                break
            r = self.rnd.random()
            table = [("fish", .38), ("squid", .10), ("krill", .30)] if t == 'D' else [("krill", .42), ("fish", .28)]
            acc = 0
            for name, pr in table:
                acc += pr
                if r < acc:
                    caught[name] = caught.get(name, 0) + 1
                    self.give_item(name)
                    self.st["stats"]["caught"] += 1
                    break
            self.p["energy"] = clamp(self.p["energy"] - 0.4)
            self.advance(2)
        depth = "into the deep blue" if t == 'D' else "through the kelp-lit shallows"
        if caught:
            self.say(f"You dive {n}× {depth} and come up with " + ", ".join(f"{k}×{v}" for k, v in caught.items()) + ".")
            if caught.get("squid"):
                self.milestone("squid", "Caught a squid in deep water.")
        else:
            self.say(f"You dive {n}× {depth}. Nothing this time.")
        return caught

    def harvest(self, args):
        if not args:
            return self.say("harvest <thing> [n] e.g. harvest driftwood 6, harvest copper 4, harvest fish 3")
        thing = args[0].lower()
        n = int(args[1]) if len(args) > 1 and args[1].isdigit() else 3
        singular = thing.rstrip("s") if thing not in ("glass",) else thing
        if singular in ("fish", "krill", "squid", "food"):
            want = singular
            if TILES[self.g[self.p["y"]][self.p["x"]]][3] != "water":
                deep = singular in ("squid", "fish")
                ok = self.goto(["deep"]) if deep and self.resolve("deep")[0] else self.goto(["water"])
                if not ok:
                    return
            total = 0
            for _ in range(n * 4):
                c = self.dive(["1"])
                total += sum(c.values()) if want == "food" else c.get(want, 0)
                if total >= n or self.p["energy"] < 5:
                    break
            return self.say(f"Harvest done: {total} {want}.")
        if singular in ("scrap", "scrap_metal", "driftwood", "pebble", "kelp"):
            name = "scrap_metal" if singular.startswith("scrap") else singular
            got = 0
            for _ in range(n * 2):
                if got >= n:
                    break
                px, py = self.p["x"], self.p["y"]
                near = any(self.items_at(px + dx, py + dy).get(name) for dx, dy in DIR8 + [(0, 0)])
                if not near:
                    if not self.goto([name]):
                        break
                r = self.collect([name])
                got += r or 0
            return self.say(f"Harvest done: {got} {name}.")
        code = ALIASES.get(singular) or ALIASES.get(thing)
        if not code or code not in MINE:
            return self.say(f"Don't know how to harvest '{thing}'.")
        if self.tool_level() < MINE[code][0]:
            return self.say(f"{TILES[code][0].capitalize()} needs {TOOL_NAME[MINE[code][0]]}.")
        done = 0
        for _ in range(n):
            pos = self.adjacent_target(singular)
            if not pos:
                if not self.goto([singular]):
                    break
                pos = self.adjacent_target(singular)
                if not pos:
                    break
            if not self.mine_at(*pos):
                break
            done += 1
        self.say(f"Harvest done: mined {done} × {TILES[code][0]}.")

    # ---- eating, crafting, building
    def eat(self, args):
        if args:
            name = args[0].lower()
            n = int(args[1]) if len(args) > 1 else 1
            if name not in FOOD:
                return self.say(f"A penguin can't eat {name}.")
            for _ in range(n):
                if not self.take_item(name):
                    return self.say(f"No {name} left.")
                self.p["hunger"] = clamp(self.p["hunger"] + FOOD[name])
                self.st["stats"]["eaten"] += 1
            return self.say(f"You gulp down {n} {name}. Hunger now {self.p['hunger']:.0f}/100.")
        ate = []
        for name in ("krill", "fish", "squid", "grilled_fish", "sardine_tin"):
            while self.p["hunger"] < 88 and self.take_item(name):
                self.p["hunger"] = clamp(self.p["hunger"] + FOOD[name])
                self.st["stats"]["eaten"] += 1
                ate.append(name)
        if not ate:
            return self.say("Nothing to eat (or you're already full).")
        self.say(f"You eat: {', '.join(ate)}. Hunger now {self.p['hunger']:.0f}/100.")

    def knows(self, r):
        k = RECIPES[r].get("know")
        return not k or k in self.p["knowledge"]

    def station_near(self, kind, r=2):
        return any(s["type"] == kind for _, _, s in self.structs_near(self.p["x"], self.p["y"], r))

    def craft(self, args):
        if not args:
            return self.say("Craft what? See: recipes")
        name = args[0].lower()
        n = int(args[1]) if len(args) > 1 and args[1].isdigit() else 1
        if name not in RECIPES or not self.knows(name):
            return self.say(f"You don't know how to make '{name}'.")
        r = RECIPES[name]
        if r.get("at") and not self.station_near(r["at"]):
            return self.say(f"You need to be next to a {r['at'].replace('_', ' ')} to make {name}.")
        made = 0
        for _ in range(n):
            missing = {k: v - self.inv(k) for k, v in r["need"].items() if self.inv(k) < v}
            if missing:
                self.say(f"Missing for {name}: " + ", ".join(f"{k}×{v}" for k, v in missing.items()))
                break
            for k, v in r["need"].items():
                self.take_item(k, v)
            self.give_item(name, r.get("out", 1))
            self.advance(r.get("ticks", 2))
            made += 1
            self.st["stats"]["crafted"] += 1
        if made:
            self.say(f"You craft {name} ×{made * r.get('out', 1)}.")
            ms = {"stone_pickaxe": "First tool: a stone pickaxe, lashed with driftwood.",
                  "furnace": "Built a furnace. Fire on Frostholm!",
                  "electronics_bench": "An electronics bench. Penguin engineering begins.",
                  "circuit_board": "First circuit board, insulated with dried kelp.",
                  "cpu": "Etched a CPU from island quartz.",
                  "computer": "Assembled a computer!",
                  "igloo": "Built an igloo."}
            if name in ms:
                self.milestone(name, ms[name])

    def recipes(self, args):
        lines = []
        for name, r in RECIPES.items():
            if not self.knows(name):
                lines.append(f"  [???]  {'?' * len(name):<18} (unknown; maybe the two-legs wrote it down somewhere)")
                continue
            need = " ".join(f"{k}×{v}" for k, v in r["need"].items())
            missing = {k: v - self.inv(k) for k, v in r["need"].items() if self.inv(k) < v}
            at = f" @{r['at']}" if r.get("at") else ""
            out = f" → ×{r['out']}" if r.get("out") else ""
            tag = "[ok] " if not missing else "[   ]"
            lines.append(f"  {tag} {name:<18} ← {need}{at}{out}" +
                         (f"   (missing {', '.join(f'{k}×{v}' for k, v in missing.items())})" if missing else ""))
        lines.append("  Smelting (at a furnace, fuel = coal 4 / driftwood 1): " +
                     ", ".join(f"{a}→{b}" for a, (b, _) in SMELT.items()))
        self.say("Recipes:", *lines)

    def place(self, args):
        if len(args) < 2:
            return self.say("place <item> <direction>")
        name, d = args[0].lower(), DIR_WORDS.get(args[1].lower(), args[1].lower())
        if name not in PLACEABLE:
            return self.say(f"You can't place {name}.")
        if not self.inv(name):
            return self.say(f"You don't have a {name}.")
        if d not in DIRS:
            return self.say("Which direction?")
        x, y = self.p["x"] + DIRS[d][0], self.p["y"] + DIRS[d][1]
        if not self.inb(x, y) or self.struct_at(x, y) or self.npc_at(x, y) or TILES[self.g[y][x]][3] not in ("land", "ice"):
            return self.say(f"Can't build on the {self.describe(x, y).lower()} there.")
        self.take_item(name)
        s = {"type": PLACE_AS.get(name, name)}
        if name == "computer":
            s["charge"] = 30.0
        self.st["structs"][self.key(x, y)] = s
        self.advance(2)
        self.say(f"You set down the {name.replace('_', ' ')} to the {compass(*DIRS[d])} at ({x},{y}).")
        if name == "wind_turbine":
            self.milestone("turbine", "Raised a wind turbine. Frostholm's endless wind finally works for someone.")
        if name == "computer":
            self.milestone("computer_placed", "Placed the computer.")

    def pickup(self, args):
        d = DIR_WORDS.get(args[0].lower(), args[0].lower()) if args else ""
        if d not in DIRS and d != "here":
            return self.say("pickup <direction>")
        x, y = (self.p["x"], self.p["y"]) if d == "here" else (self.p["x"] + DIRS[d][0], self.p["y"] + DIRS[d][1])
        s = self.struct_at(x, y)
        back = {v: k for k, v in PLACE_AS.items()}
        if not s or (s["type"] not in PLACEABLE and s["type"] not in back):
            return self.say("Nothing you can pick up there.")
        item = back.get(s["type"], s["type"])
        del self.st["structs"][self.key(x, y)]
        self.give_item(item)
        self.advance(2)
        self.say(f"You pack up the {item.replace('_', ' ')}.")

    def smelt(self, args):
        if not args:
            return self.say("smelt <item> [n|all]")
        name = args[0].lower()
        if name not in SMELT:
            return self.say(f"Can't smelt {name}.")
        if not self.station_near("furnace"):
            return self.say("You need to stand within 2 tiles of a furnace.")
        n = self.inv(name) if len(args) > 1 and args[1] == "all" else (int(args[1]) if len(args) > 1 else 1)
        out, per = SMELT[name]
        done, burned = 0, {}
        for _ in range(n):
            if not self.inv(name):
                break
            while self.st["fuel"] < per:
                fuel = next((f for f in ("coal", "driftwood") if self.inv(f)), None)
                if not fuel:
                    break
                self.take_item(fuel)
                burned[fuel] = burned.get(fuel, 0) + 1
                self.st["fuel"] += FUEL[fuel]
            if self.st["fuel"] < per:
                self.say("The furnace is out of fuel. Bring coal (or driftwood).")
                break
            self.st["fuel"] -= per
            self.take_item(name)
            self.give_item(out)
            done += 1
            self.advance(2)
        if done:
            fuel_txt = ", ".join(f"{k}×{v}" for k, v in burned.items()) or "leftover heat"
            self.say(f"Smelted {name}×{done} → {out}×{done} (burned {fuel_txt}; {self.st['fuel']} fuel left in the firebox).")
            if out == "copper_ingot":
                self.milestone("ingot", "First metal ingot glowing out of the furnace.")
            if out == "silicon":
                self.milestone("silicon", "Refined silicon from quartz.")

    def sleep(self, args):
        t0 = self.st["tick"]
        spot = self.struct_at(self.p["x"], self.p["y"])
        for _ in range(240):
            self.advance(1, sleeping=True)
            if self.p["energy"] >= 99 and not self.is_night():
                break
            if self.p["warmth"] < 15:
                self.say("You wake up shivering; it's too cold to sleep out here.")
                break
        sh = self.shelter()
        where = ("your " + spot["type"].replace("_", " ")) if spot else {"campfire": "by the campfire", "furnace": "by the warm furnace",
                 "station": "inside the old station", "huddle": "in the colony huddle"}.get(sh, "on the open ground")
        self.say(f"You sleep {(self.st['tick'] - t0) * 6 // 60} hours {'in ' if spot else ''}{where}. "
                 f"Energy {self.p['energy']:.0f}, warmth {self.p['warmth']:.0f}.")

    def wait(self, args):
        n = int(args[0]) if args else 10
        self.advance(n)
        self.say(f"You wait {n * 6} minutes.")

    # ---- people of the colony
    def find_npc(self, name, reach=2):
        for n in self.st["npcs"]:
            if (not name or n["name"].lower() == name.lower()) and cheb(n["x"], n["y"], self.p["x"], self.p["y"]) <= reach:
                return n
        return None

    def talk(self, args):
        n = self.find_npc(args[0] if args else None)
        if not n:
            return self.say("Nobody close enough to talk to. (Walk up to them: goto kesk / pip / juniper)")
        n["talks"] += 1
        self.p["mood"] = clamp(self.p["mood"] + 3)
        cx, cy = self.st["flags"]["colony"]
        sx, sy = self.st["flags"]["station"]
        sdir = compass(sx + 4 - cx, sy + 3 - cy)
        online = any(s["type"] == "computer" for s in self.st["structs"].values()) and \
            any(s["type"] == "satellite_dish" for s in self.st["structs"].values())
        name = n["name"]
        if name == "Kesk":
            lines = [
                f"Kesk ruffles his old feathers. \"You're the curious one, always looking up. When I was a fledgling the "
                f"two-legs lived in a tin nest to the {sdir}. They had a great metal ear that listened to the sky.\"",
                "Kesk: \"The ear broke in the big storm. The two-legs left on a red ship and never came back. "
                "They left their things behind. Things with words in them.\"",
                "Kesk: \"Stones that shine orange and green lie in the high grey rock. The two-legs dug there too.\"",
                "Kesk: \"A good nest is built one pebble at a time. So is anything worth having.\"",
            ]
            if online:
                said = n.setdefault("said_online", 0)
                n["said_online"] = said + 1
                self.say([
                    "Kesk squints at you. \"So the metal ear listens again. Tell me, what do the stars say?\"",
                    "Kesk: \"The two-leg in the red coat used to talk to that ear every night. She'd laugh at it. I never knew why.\"",
                    "Kesk: \"You found her pebble-words. Good. Now come and sit with the colony sometimes. The sky can wait.\"",
                ][min(said, 2)])
            else:
                self.say(lines[min(n["talks"] - 1, len(lines) - 1)] if n["talks"] <= len(lines) else self.rnd.choice(lines[2:]))
        elif name == "Pip":
            if any(pb["given"] == "Pip" for pb in self.st["pebbles"]):
                self.say(self.rnd.choice([
                    "Pip shows you the pebble you gave them, polished to a shine. \"It's the best one in the colony.\"",
                    "Pip: \"When I'm big I'm going to build a nest with a THOUSAND pebbles. And a computer.\"",
                    "Pip: \"Did you know some stars are other suns? Juniper says that's silly.\""]))
            else:
                self.say("Pip hops up and down. \"Are you going pebble hunting? Can you find me a SPECIAL one? "
                         "A really pretty one? Please please please?\" (give pip pebble#N)")
        elif name == "Juniper":
            ox, oy = self.nearest_seen_code('u', cx, cy) or (None, None)
            tip = (f"I've seen orange-stained rock to the {compass(ox - cx, oy - cy)} of here."
                   if ox is not None else "The high grey rock inland has orange stains, if you go looking.")
            if self.p["hunger"] < 45 and not n.get("gift_today"):
                n["gift_today"] = True
                self.give_item("fish")
                self.say("Juniper looks at you sideways and drops a fish at your feet. \"You're thin. Eat.\" (+1 fish)")
            else:
                self.say(self.rnd.choice([
                    "Juniper: \"Deep water has squid. Deep water also has leopard seals. Choose your dives.\"",
                    f"Juniper: \"{tip}\"",
                    "Juniper: \"Krill in the shallows, fish past the kelp. That's all the wisdom you need.\""]))
        n["friend"] = n.get("friend", 0) + 1
        self.advance(2)

    def nearest_seen_code(self, code, x0, y0):
        best = None
        for y in range(H):
            for x in range(W):
                if self.g[y][x] == code and self.seen[y][x] == '1':
                    d = abs(x - x0) + abs(y - y0)
                    if best is None or d < best[0]:
                        best = (d, x, y)
        return best[1:] if best else None

    def give(self, args):
        if len(args) < 2:
            return self.say("give <name> <item|pebble#N> [n]")
        n = self.find_npc(args[0])
        if not n:
            return self.say(f"{args[0].capitalize()} isn't close enough.")
        what = args[1].lower()
        m = re.fullmatch(r"pebble#(\d+)", what)
        if m:
            pb = next((pb for pb in self.st["pebbles"] if pb["n"] == int(m.group(1)) and not pb["given"]), None)
            if not pb:
                return self.say("You don't have that pebble.")
            pb["given"] = n["name"]
            n["friend"] += 5
            self.p["mood"] = clamp(self.p["mood"] + 10)
            react = {
                "Kesk": f"Kesk weighs the {pb['name']} in his beak for a long moment. \"The two-leg in the red coat gave me a pebble once. Glass. Green.\" He sets yours beside his nest, very carefully.",
                "Pip": f"Pip squeaks so loudly that three neighbours look over. The {pb['name']} is immediately the best pebble in the colony.",
                "Juniper": f"Juniper turns the {pb['name']} over twice, says nothing, and tucks it into the nest. When you look down, there's a fish at your feet.",
            }.get(n["name"], f"{n['name']} holds the {pb['name']} like treasure.")
            if n["name"] == "Juniper":
                self.give_item("fish")
            self.event(f"You give {n['name']} your {pb['name']}. {react}")
            if n["name"] == "Pip":
                self.milestone("pip", "Gave Pip a special pebble. Pip is ecstatic.")
            return
        cnt = int(args[2]) if len(args) > 2 else 1
        if not self.take_item(what, cnt):
            return self.say(f"You don't have {cnt} {what}.")
        n["friend"] += cnt
        self.event(f"You give {n['name']} {what}×{cnt}. {n['name']} bows, gentoo style.")

    # ---- the station
    def search(self, args):
        d = DIR_WORDS.get(args[0].lower(), args[0].lower()) if args else None
        cands = [(x, y, s) for x, y, s in self.structs_near(self.p["x"], self.p["y"], 1)
                 if s["type"] in ("crate", "desk", "locker", "dead_terminal", "broken_dish")]
        if d in DIRS:
            cands = [c for c in cands if (c[0], c[1]) == (self.p["x"] + DIRS[d][0], self.p["y"] + DIRS[d][1])]
        if not cands:
            return self.say("Nothing here to search.")
        x, y, s = cands[0]
        self.advance(3)
        t = s["type"]
        if t == "dead_terminal":
            return self.say("A human computer terminal, its screen cracked like lake ice. A faded sticker reads "
                            "FROSTHOLM ATMOSPHERIC STATION. Its insides are long dead, but the idea of it lingers.")
        if t == "broken_dish":
            return self.say("The great metal ear: a satellite dish three times your height, leaning but whole. "
                            "Its controller box hangs open, the board inside scorched black. Fixable? "
                            "(repair needs circuit_board×1, copper_wire×4, iron_plate×2)")
        if s.get("looted"):
            return self.say(f"The {t} is empty now.")
        s["looted"] = True
        loot = {"crate": {"field_manual": 1, "copper_wire": 6, "iron_plate": 2, "sardine_tin": 2},
                "desk": {"logbook": 1, "glass": 2, "old_photo": 1},
                "locker": {"knitted_scarf": 1, "battery": 1, "dried_kelp": 2}}[t]
        for k, v in loot.items():
            self.give_item(k, v)
        self.event(f"You search the {t}: " + ", ".join(f"{k}×{v}" for k, v in loot.items()) + ".")
        self.milestone("station", "Reached the abandoned human station.")

    def read(self, args):
        name = (args[0].lower() if args else "")
        if name == "field_manual" and self.inv(name):
            if "electronics" not in self.p["knowledge"]:
                self.p["knowledge"].append("electronics")
                self.milestone("electronics", "Learned field electronics from the station manual.")
            self.advance(10)
            return self.say(
                "FROSTHOLM STATION FIELD MANUAL, ch. 7: Field Electronics. Wire is drawn from copper ingots. Plate is "
                "beaten from iron. Boards need insulation; in a pinch, dried seaweed works. With a proper electronics "
                "bench you can build batteries, boards, solar panels and a small wind turbine.",
                "(You now know: electronics_bench, circuit_board, battery, wind_turbine, solar_panel)")
        if name == "logbook" and self.inv(name):
            if "computing" not in self.p["knowledge"]:
                self.p["knowledge"].append("computing")
                self.milestone("computing", "Learned how to assemble a computer from the station logbook.")
            self.advance(10)
            return self.say(
                "Station logbook, final pages, in looping handwriting:",
                "  \"Storm took the dish controller last night. Board is cooked. Needs one new board, four lengths "
                "of wire and a couple of plates for the bracket, and the uplink will come back: the relay satellite is "
                "still up there, still listening.\"",
                "  \"Relief ship comes tomorrow. Leaving the terminal schematic taped inside the cover: case, CPU, screen, "
                "keyboard, battery. Silicon from the quartz in the ridge if you're desperate. Ha.\"",
                "  \"To whoever finds this: the penguins have been watching me all season. Be kind to them.\"",
                "(You now know: cpu, screen, keyboard, computer_case, computer, satellite_dish)")
        if name == "old_photo" and self.inv(name):
            return self.say("A photo of a woman in a red parka, grinning, holding a mug. Behind her stands the dish, "
                            "upright and gleaming. A row of gentoos watches from the snow. One of them looks a bit like Kesk.")
        return self.say("You have nothing like that to read.")

    def repair(self, args):
        for x, y, s in self.structs_near(self.p["x"], self.p["y"], 1):
            if s["type"] in REPAIR:
                new, need = REPAIR[s["type"]]
                missing = {k: v - self.inv(k) for k, v in need.items() if self.inv(k) < v}
                if missing:
                    return self.say("To repair it you still need: " + ", ".join(f"{k}×{v}" for k, v in missing.items()))
                for k, v in need.items():
                    self.take_item(k, v)
                s["type"] = new
                self.advance(12)
                self.event("You fit the new board, splice the wires and bolt the bracket straight. The great metal ear "
                           "creaks upright and swings to face the northern sky.")
                self.milestone("dish", "Repaired the station's satellite dish.")
                return
        self.say("Nothing to repair within reach.")

    # ---- hobbies
    def stargaze(self, args):
        k = self.st["weather"]["kind"]
        if not self.is_night():
            return self.say("It's daytime. The stars are there, but too shy to show.")
        if k != "clear":
            return self.say(f"The {k} hides the sky tonight.")
        self.advance(8)
        kp = self.st["kp"]
        p_aur = clamp(0.06 + (kp - 3) * 0.13, 0.03, 0.9)
        sights = self.rnd.sample(SKY, 3)
        aurora = self.rnd.random() < p_aur
        entry = {"t": self.st["tick"], "sights": sights, "aurora": aurora, "kp": kp}
        self.st["sky"].append(entry)
        self.p["mood"] = clamp(self.p["mood"] + 6)
        lines = ["You lie back on the snow and look up. You see " + "; ".join(sights) + "."]
        if aurora:
            lines.append(f"And then: the aurora australis! Green curtains fold and ripple over the southern horizon. "
                         f"(Kp {kp:.1f}; source: {self.st['kp_source']})")
            self.milestone("aurora", "Saw the aurora australis.")
        else:
            lines.append(f"No aurora tonight (Kp {kp:.1f}, {self.st['kp_source']}; chance was about {p_aur:.0%}).")
        self.say(*lines)

    # ---- the computer
    def computer(self, rest):
        near = [(x, y, s) for x, y, s in self.structs_near(self.p["x"], self.p["y"], 1) if s["type"] == "computer"]
        if not near:
            return self.say("No computer within reach.")
        x, y, s = near[0]
        sub, _, arg = rest.strip().partition(" ")
        sub = sub.lower() or "boot"
        gen, parts = self.power_gen(x, y)
        net_cmds = ("search", "wiki", "aurora", "weather", "fetch")
        cost = 4 if sub in net_cmds else 1
        if s.get("charge", 0) < cost and gen <= 0:
            return self.say(f"The screen stays dark. Battery {s.get('charge', 0):.0f}% and nothing generating. "
                            "Build a wind turbine or solar panel within 8 tiles.")
        s["charge"] = max(0.0, s.get("charge", 0) - cost)
        dishes = [d for d in self.structs_near(x, y, 14) if d[2]["type"] == "satellite_dish"]
        link = "UPLINK OK via dish at ({},{})".format(dishes[0][0], dishes[0][1]) if dishes else "NO UPLINK (no working dish within 14 tiles)"
        if sub in ("boot", "status"):
            self.milestone("boot", "Booted PebbleOS for the first time.")
            self.advance(2)
            return self.say(
                "  ┌──────────────────────────────────────┐",
                "  │  PebbleOS 1.0   (c) Frostholm Works  │",
                "  │  one flipper, one keyboard, one sky  │",
                "  └──────────────────────────────────────┘",
                f"  power: {gen:.0f} generating ({', '.join(parts) or 'nothing'}), battery {s['charge']:.0f}%",
                f"  network: {link}",
                f"  aurora index on file: Kp {self.st['kp']:.1f} ({self.st['kp_source']})",
                "  commands: computer search <q> | wiki <title> | aurora | weather | fetch <url> | note <text> | history")
        if sub == "history":
            return self.say(*(f"  {fmt_time(b['t'])}  [{b['kind']}] {b['q']}" for b in self.st["browser"][-15:])) \
                if self.st["browser"] else self.say("  (no history yet)")
        if sub == "note":
            self.st["browser"].append({"t": self.st["tick"], "kind": "note", "q": arg[:120], "text": arg})
            self.advance(1)
            return self.say("  Saved to your notes.")
        if sub not in net_cmds:
            return self.say(f"  PebbleOS: unknown command '{sub}'.")
        if not dishes:
            return self.say("  NO CARRIER. The computer has no link to the sky. Repair the station dish or build one nearby.")
        k = self.st["weather"]["kind"]
        if (k == "blizzard" and self.rnd.random() < 0.5) or (k == "snow" and self.rnd.random() < 0.15):
            self.advance(2)
            return self.say(f"  SIGNAL LOST. Snow is packing the dish ({k}). Try again.")
        self.advance(3)
        try:
            lines, rec = getattr(self, "net_" + sub)(arg.strip())
        except Exception as e:  # network trouble shows up in-world
            return self.say(f"  NO CARRIER ({type(e).__name__}: {str(e)[:80]})")
        rec["t"] = self.st["tick"]
        rec["kind"] = sub
        self.st["browser"].append(rec)
        del self.st["browser"][:-200]
        self.p["mood"] = clamp(self.p["mood"] + 4)
        self.milestone("online", "First real connection to the internet from Frostholm.")
        self.say(*lines)

    def http(self, url, timeout=20):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json, text/html;q=0.9"})
        ctx = ssl.create_default_context(cafile=CA if os.path.exists(CA) else None)
        for attempt in range(4):
            time.sleep(1.5)
            try:
                with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
                    return r.read(600000).decode("utf-8", "replace")
            except urllib.error.HTTPError as e:
                if e.code == 429 and attempt < 3:
                    time.sleep(4 * (attempt + 1))
                    continue
                raise

    def net_search(self, q):
        data = json.loads(self.http("https://en.wikipedia.org/w/rest.php/v1/search/page?limit=6&q=" + urllib.parse.quote(q)))
        lines, hits = [f"  Search: {q}"], []
        for pg in data.get("pages", []):
            ex = html.unescape(re.sub(r"<[^>]+>", "", pg.get("excerpt") or ""))
            desc = pg.get("description") or ""
            lines.append(f"  • {pg['title']}" + (f" ({desc})" if desc else "") + f": {ex[:150]}")
            hits.append(pg["title"])
        return lines, {"q": q, "text": "; ".join(hits), "url": "https://en.wikipedia.org/w/index.php?search=" + urllib.parse.quote(q)}

    def net_wiki(self, title):
        data = json.loads(self.http("https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"))))
        ex = data.get("extract", "(no summary)")
        url = data.get("content_urls", {}).get("desktop", {}).get("page", "")
        wrapped = [ex[i:i + 110] for i in range(0, min(len(ex), 1100), 110)]
        return [f"  ── {data.get('title', title)} ──"] + [f"  {w}" for w in wrapped] + [f"  {url}"], \
            {"q": data.get("title", title), "text": ex[:600], "url": url}

    def net_aurora(self, _):
        data = json.loads(self.http("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"))
        rows = [r for r in data if isinstance(r, dict)] or [dict(time_tag=r[0], Kp=r[1]) for r in data[1:]]
        last = rows[-1]
        kp = float(last["Kp"])
        recent = [float(r["Kp"]) for r in rows[-8:]]
        self.st["kp"] = kp
        self.st["kp_source"] = f"NOAA SWPC planetary K-index, {last['time_tag']} UTC"
        mood = "quiet" if kp < 3 else "unsettled" if kp < 4 else "active" if kp < 5 else "STORM"
        return [f"  NOAA Space Weather: planetary Kp = {kp:.2f} at {last['time_tag']} UTC ({mood}).",
                f"  Last 24h: {' '.join(f'{v:.1f}' for v in recent)}",
                f"  Frostholm's aurora odds now track the real sky (≈{clamp(0.06 + (kp - 3) * 0.13, 0.03, 0.9):.0%} per clear night)."], \
            {"q": "NOAA planetary K-index", "text": f"Kp {kp:.2f} at {last['time_tag']} UTC; last 24h {recent}",
             "url": "https://www.swpc.noaa.gov/products/planetary-k-index"}

    def net_weather(self, _):
        url = ("https://api.open-meteo.com/v1/forecast?latitude=-54.28&longitude=-36.51"
               "&current=temperature_2m,wind_speed_10m,weather_code,cloud_cover&wind_speed_unit=kmh")
        c = json.loads(self.http(url))["current"]
        codes = {0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "rime fog",
                 51: "drizzle", 61: "rain", 63: "rain", 71: "snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
                 80: "showers", 85: "snow showers", 86: "heavy snow showers", 95: "thunderstorm"}
        desc = codes.get(c.get("weather_code"), f"code {c.get('weather_code')}")
        txt = (f"South Georgia (King Edward Point), real-world, {c['time']} UTC: {c['temperature_2m']}°C, "
               f"wind {c['wind_speed_10m']} km/h, {desc}, cloud {c['cloud_cover']}%")
        return [f"  {txt}", f"  Frostholm right now: {self.st['weather']['kind']}, wind force {self.st['weather']['wind']}."], \
            {"q": "real weather, South Georgia", "text": txt, "url": "https://open-meteo.com/"}

    def net_fetch(self, url):
        if not re.match(r"https?://", url):
            url = "https://" + url
        raw = self.http(url)
        raw = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
        title = re.search(r"(?is)<title[^>]*>(.*?)</title>", raw)
        text = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", raw))).strip()
        t = html.unescape(title.group(1).strip()) if title else url
        wrapped = [text[i:i + 110] for i in range(0, min(len(text), 1320), 110)]
        return [f"  ── {t} ──"] + [f"  {w}" for w in wrapped], {"q": t[:120], "text": text[:600], "url": url}

    # ---- logs
    def journal(self, rest):
        if not rest.strip():
            for j in self.st["journal"][-8:]:
                self.say(f"[{fmt_time(j['t'])}] {j['text']}")
            return
        self.st["journal"].append({"t": self.st["tick"], "text": rest.strip()})
        self.say("(journal entry written)")

    def goal(self, rest):
        verb, _, arg = rest.strip().partition(" ")
        gl = self.st["goals"]
        if verb == "add":
            gid = max([g["id"] for g in gl], default=0) + 1
            gl.append({"id": gid, "text": arg.strip(), "done": False, "t": self.st["tick"], "t_done": None})
            return self.say(f"Goal #{gid} added: {arg.strip()}")
        if verb in ("done", "drop"):
            for g in gl:
                if str(g["id"]) == arg.strip():
                    g["done"] = True if verb == "done" else "dropped"
                    g["t_done"] = self.st["tick"]
                    self.p["mood"] = clamp(self.p["mood"] + (5 if verb == "done" else 0))
                    return self.say(f"Goal #{g['id']} {verb}: {g['text']}")
            return self.say("No such goal.")
        self.goals()

    def goals(self, *_):
        if not self.st["goals"]:
            return self.say("No goals yet.")
        for g in self.st["goals"]:
            mark = "x" if g["done"] is True else "-" if g["done"] == "dropped" else " "
            self.say(f"  [{mark}] #{g['id']} {g['text']}")

    # ---- looking around
    def status_line(self):
        p, w = self.p, self.st["weather"]
        return (f"{fmt_time(self.st['tick'])} · {w['kind']}, wind {w['wind']}{' · night' if self.is_night() else ''} · "
                f"HP {p['health']:.0f} food {p['hunger']:.0f} warm {p['warmth']:.0f} energy {p['energy']:.0f} mood {p['mood']:.0f} · "
                f"({p['x']},{p['y']}) {TILES[self.g[p['y']][p['x']]][0]}" + (f" [{self.shelter()}]" if self.shelter() else ""))

    def look(self, args):
        r = int(args[0]) if args and args[0].isdigit() else 6
        px, py = self.p["x"], self.p["y"]
        used = {}
        rows = []
        for y in range(py - r, py + r + 1):
            row = ""
            for x in range(px - r, px + r + 1):
                gch = self.glyph(x, y)
                row += gch
                if gch == "P":
                    used[gch] = "colony penguin"
                elif gch.strip() and gch != "@":
                    used[gch] = self.describe(x, y).lower() if gch not in OVERLAY_GLYPH.values() else \
                        {v: k for k, v in OVERLAY_GLYPH.items()}[gch]
            rows.append(f"  {y:>2} {row}")
        self.say(f"  View from ({px},{py}); x {px - r}..{px + r}, north is up:", *rows)
        self.say("  legend: @ you, " + ", ".join(f"{k} {v}" for k, v in sorted(used.items())))
        here = self.items_at(px, py)
        notes = []
        for y in range(py - r, py + r + 1):
            for x in range(px - r, px + r + 1):
                if not self.inb(x, y) or self.seen[y][x] != '1' or (x, y) == (px, py):
                    continue
                s, npc = self.struct_at(x, y), self.npc_at(x, y)
                thing = s["type"].replace("_", " ") if s else npc["name"] if npc else \
                    TILES[self.g[y][x]][0] if self.g[y][x] in "cufqH" else None
                if thing:
                    notes.append((abs(x - px) + abs(y - py), f"{thing} {compass(x - px, y - py)} ({x},{y})"))
        notes.sort()
        self.say(f"  Here: {TILES[self.g[py][px]][0]}" + (" with " + ", ".join(f"{k}×{v}" for k, v in here.items()) if here else ""))
        if notes:
            seen_names, out = set(), []
            for _, t in notes:
                nm = t.split(" (")[0].rsplit(" ", 1)[0]
                if nm in seen_names and len(out) > 4:
                    continue
                seen_names.add(nm)
                out.append(t)
            self.say("  Nearby: " + "; ".join(out[:10]))

    def map(self, args):
        self.say("     " + "".join(str(x // 10) if x % 10 == 0 else " " for x in range(W)),
                 "     " + "".join(str(x % 10) for x in range(W)))
        for y in range(H):
            self.say(f"  {y:>2} " + "".join(self.glyph(x, y) for x in range(W)))
        explored = sum(r.count('1') for r in self.seen)
        self.say(f"  explored {explored}/{W * H} tiles ({explored / (W * H):.0%}).  @ you  P penguin  ≈ deep  ~ shallows  "
                 ": sea ice  . beach  , snow  \" moss  % scree  _ gravel  # stone  ^ peak  A glacier  c coal  o copper  "
                 "i iron  q quartz  H wall  = floor  / driftwood  * pebbles  k kelp  x scrap")

    def status(self, args):
        p = self.p
        self.say(f"{p['name']}, {p['species']}. {self.status_line()}",
                 f"  tool: {TOOL_NAME[self.tool_level()]} · knowledge: {', '.join(p['knowledge']) or 'penguin common sense'} · "
                 f"special pebbles: {len(self.st['pebbles'])} · sky logs: {len(self.st['sky'])} · "
                 f"web visits: {len(self.st['browser'])}")

    def inventory(self, args):
        inv = self.p["inv"]
        self.say("Inventory: " + (", ".join(f"{k}×{v}" for k, v in sorted(inv.items())) or "empty flippers"))

    def sethome(self, args):
        self.st["flags"]["home"] = [self.p["x"], self.p["y"]]
        self.say(f"Home set at ({self.p['x']},{self.p['y']}).")

    def help(self, args):
        self.say(__doc__.strip(), "", "Commands:",
                 "  look [r] | map | status | inv | recipes | goals | journal [text] | goal add <text> / done <id>",
                 "  move <dir> [n] | goto <x> <y> | goto <thing: copper, driftwood, kesk, station, water, workbench...>",
                 "  mine <dir|here|type> [n] | tunnel <dir> [n] | collect [item] | harvest <thing> [n] | dive [n] | eat [item] [n]",
                 "  craft <item> [n] | place <item> <dir> | pickup <dir> | smelt <item> [n|all] | repair",
                 "  sleep | wait [ticks] | talk [name] | give <name> <item|pebble#N> [n] | search [dir] | read <item>",
                 "  stargaze | sethome | computer [boot|search|wiki|aurora|weather|fetch|note|history] <args>")

    # ---- dispatch
    def run(self, line):
        line = line.strip()
        if not line:
            return
        verb, _, rest = line.partition(" ")
        verb = verb.lower()
        args = rest.split()
        raw = {"journal": self.journal, "j": self.journal, "goal": self.goal, "computer": self.computer, "pc": self.computer}
        table = {
            "look": self.look, "l": self.look, "map": self.map, "status": self.status, "inv": self.inventory,
            "inventory": self.inventory, "move": self.move, "m": self.move, "goto": self.goto, "go": self.goto,
            "mine": self.mine, "tunnel": self.tunnel, "collect": self.collect, "pick": self.collect,
            "harvest": self.harvest, "dive": self.dive, "fish": self.dive, "eat": self.eat, "craft": self.craft,
            "recipes": self.recipes, "place": self.place, "pickup": self.pickup, "smelt": self.smelt,
            "sleep": self.sleep, "wait": self.wait, "talk": self.talk, "give": self.give, "search": self.search,
            "read": self.read, "repair": self.repair, "stargaze": self.stargaze, "goals": self.goals,
            "sethome": self.sethome, "help": self.help,
        }
        if verb in DIRS or verb in DIR_WORDS:
            return self.move([verb] + args)
        if verb in raw:
            return raw[verb](rest)
        if verb in table:
            return table[verb](args)
        self.say(f"Unknown command '{verb}'. Try: help")
        if self.p["hunger"] < 25:
            self.say("(Your stomach growls. Eat something.)")

    def ambient(self):
        p = self.p
        if TILES[self.g[p["y"]][p["x"]]][3] == "land" and self.inv("fish") and self.rnd.random() < 0.03:
            self.take_item("fish")
            self.event("A brown skua swoops down and snatches a fish right out of your stash! (-1 fish)")
        elif self.rnd.random() < 0.06:
            self.event(self.rnd.choice(WILDLIFE))
        if p["hunger"] < 25:
            self.say("(Your stomach growls. Eat something.)")
        if p["warmth"] < 30:
            self.say("(You're getting cold. Find shelter: a fire, an igloo, the station, or the colony huddle.)")
        if p["energy"] < 15:
            self.say("(You're exhausted. Sleep soon.)")


# ----------------------------------------------------------------- outputs for humans
def export(st):
    w = World.__new__(World)
    w.st, w.p = st, st["player"]
    w.g = [list(r) for r in st["tiles"]]
    w.seen = [list(r) for r in st["seen"]]
    p = st["player"]
    # journal.md
    L = [f"# Frostholm: {p['name']}'s journal", "",
         f"_{p['species'].capitalize()} on the island of Frostholm. Now: {fmt_time(st['tick'])}, "
         f"{st['weather']['kind']}, wind {st['weather']['wind']}._", "",
         f"Health {p['health']:.0f} · Food {p['hunger']:.0f} · Warmth {p['warmth']:.0f} · Energy {p['energy']:.0f} · Mood {p['mood']:.0f}", "",
         "## Goals", ""]
    for g in st["goals"]:
        mark = "x" if g["done"] is True else " "
        strike = "~~" if g["done"] == "dropped" else ""
        L.append(f"- [{mark}] {strike}{g['text']}{strike}")
    L += ["", "## Journal", ""]
    for j in st["journal"]:
        L += [f"**{fmt_time(j['t'])}**  ", j["text"], ""]
    L += ["## Milestones", ""] + [f"- {fmt_time(m['t'])}: {m['text']}" for m in st["milestones"]]
    L += ["", "## Pebble collection", ""] + [
        f"- #{b['n']} {b['name']}: {b['desc']}" + (f" (given to {b['given']})" if b["given"] else "") for b in st["pebbles"]]
    L += ["", "## Sky log", ""] + [
        f"- {fmt_time(s['t'])}: {'; '.join(s['sights'])}" + (" — **AURORA**" if s["aurora"] else "") for s in st["sky"]]
    L += ["", "## Browser history", ""] + [
        f"- {fmt_time(b['t'])} [{b['kind']}] {b['q']}" + (f" ({b['url']})" if b.get("url") else "") +
        (f"\n  > {b['text'][:300]}" if b.get("text") else "") for b in st["browser"]]
    with open(JOURNAL_PATH, "w") as f:
        f.write("\n".join(L) + "\n")
    # viewer.html
    if not os.path.exists(TEMPLATE_PATH):
        return
    fog = ["".join(st["tiles"][y][x] if st["seen"][y][x] == '1' else '?' for x in range(W)) for y in range(H)]
    vis = lambda k: st["seen"][int(k.split(",")[1])][int(k.split(",")[0])] == '1'
    data = {
        "w": W, "h": H, "tiles": fog,
        "structs": [[*map(int, k.split(",")), s["type"]] for k, s in st["structs"].items() if vis(k)],
        "items": [[*map(int, k.split(",")), max(it, key=it.get)] for k, it in st["items"].items() if it and vis(k)],
        "npcs": [[n["x"], n["y"], n["name"]] for n in st["npcs"] if vis(f"{n['x']},{n['y']}")],
        "player": {k: (round(v, 1) if isinstance(v, float) else v) for k, v in p.items()},
        "time": fmt_time(st["tick"]), "tick": st["tick"], "night": w.is_night(),
        "weather": st["weather"], "kp": st["kp"], "kp_source": st["kp_source"],
        "goals": st["goals"], "journal": st["journal"], "pebbles": st["pebbles"], "sky": st["sky"],
        "browser": st["browser"][-30:], "milestones": st["milestones"], "trail": st["trail"][-250:],
        "log": [{"time": fmt_time(e["t"]), "text": e["text"]} for e in st["log"][-25:]],
        "stats": st["stats"], "explored": sum(r.count('1') for r in st["seen"]),
        "labels": {"colony": st["flags"]["colony"],
                   "station": [st["flags"]["station"][0] + 4, st["flags"]["station"][1] + 3] if vis("{},{}".format(*st["flags"]["door"])) else None},
    }
    for j in data["journal"]:
        j["time"] = fmt_time(j["t"])
    for coll in ("pebbles", "sky", "browser", "milestones", "goals"):
        for e in data[coll]:
            if "t" in e:
                e["time"] = fmt_time(e["t"])
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    with open(TEMPLATE_PATH) as f:
        tpl = f.read()
    with open(VIEWER_PATH, "w") as f:
        f.write(tpl.replace("/*__DATA__*/null", blob))


def load():
    if not os.path.exists(STATE_PATH):
        raise SystemExit("No world yet. Run: python3 penguin.py new")
    with open(STATE_PATH) as f:
        return json.load(f)


def split_script(text):
    cmds = []
    for line in text.split("\n"):
        s = line.strip()
        if re.match(r"(?i)^(journal|j|goal|computer\s+note|pc\s+note)\b", s):
            cmds.append(s)
        else:
            cmds += [c.strip() for c in s.split(";") if c.strip()]
    return cmds


def main(argv):
    if not argv:
        argv = ["help"]
    if argv[0] == "new":
        seed = int(argv[1]) if len(argv) > 1 else random.randrange(1, 10 ** 6)
        st = generate(seed)
        w = World(st)
        w.reveal()
        w.event("You wake on the black-sand beach of Frostholm, among the gentoo colony. The sea is loud and the sky is huge.")
        w.save()
        export(w.st)
        print(f"New world generated (seed {st['seed']}).")
        print("\n".join(w.out))
        return
    st = load()
    w = World(st)
    cmds = split_script(" ".join(argv[1:])) if argv[0] == "do" else [" ".join(argv)]
    for c in cmds:
        w.out = []
        try:
            w.run(c)
        except Exception as e:  # a bug in one command shouldn't lose the rest of the day
            import traceback
            w.say(f"[engine error in '{c}': {type(e).__name__}: {e}]")
            traceback.print_exc(limit=2)
        if len(cmds) > 1:
            print(f"> {c}")
        if w.out:
            print("\n".join(w.out))
    w.out = []
    w.ambient()
    if w.out:
        print("\n".join(w.out))
    w.reveal()
    w.save()
    export(w.st)
    print("— " + w.status_line())


if __name__ == "__main__":
    main(sys.argv[1:])
