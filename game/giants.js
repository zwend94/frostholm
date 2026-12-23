/* The Standing Ice: icebergs that ran aground east of the island. Each one is a solid shape (a distance function) turned into
 * a surface, so it can have an arch you can swim through, a waterline cut by the waves and cracks that go deep.
 * The simulation owns where they stand (world_layout.json: giants); this file draws them. (window.FrostGiants) */
(function () {
  "use strict";
  const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const h1 = (x, s) => { const v = Math.sin(x * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
  const n2 = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => h1(a + b * 57.31, s); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v); };
  const n3 = (x, y, z, s) => (n2(x + z * 0.7, y - z * 0.3, s) + n2(y + 5.1, z + x * 0.4, s + 1) + n2(z - 3.3, x - y * 0.5, s + 2)) / 3;
  const LOW = -1.5; // how far below the water a giant is drawn

  // Hollows with sharp ridges where two of them meet, as ice breaks and melts. Every cell scoops out a shallow bowl, tilted its own way; the deepest wins.
  function chips(x, y, z, size, s) {
    const a = x / size, b = y / (size * 1.3), c = z / size, i0 = Math.floor(a - 0.5), j0 = Math.floor(b - 0.5), k0 = Math.floor(c - 0.5); let m = -9;
    for (let q = 0; q < 8; q++) {
      const i = i0 + (q & 1), j = j0 + (q >> 1 & 1), k = k0 + (q >> 2); let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177) ^ Math.imul(s | 0, 971215073); h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16;
      const r1 = (h & 255) / 255 - 0.5, r2 = (h >>> 8 & 255) / 255 - 0.5, r3 = (h >>> 16 & 255) / 255 - 0.5, r4 = (h >>> 24) / 255 - 0.5, u = a - i - 0.5 - r1 * 0.55, v = b - j - 0.5 - r2 * 0.55, w = c - k - 0.5 - r3 * 0.55;
      const f = r4 * 0.5 + u * r2 * 0.9 + v * r3 * 0.8 + w * r1 * 0.9 - (u * u + v * v + w * w) * 0.85; if (f > m) m = f;
    }
    return m * size;
  }

  // Distance to the ice, negative inside. Without `fine` only the big shape is worked out, which is enough far from the surface.
  function shape(g) {
    const { r, h, kind, seed } = g, k = i => h1(i * 3.7 + 1, seed), N = kind === "table" ? 11 : 9, cuts = [];
    for (let i = 0; i < N; i++) { const a = (i + k(i) * 0.75) / N * 6.283, lean = kind === "spire" ? 0.16 + k(i + 20) * 0.22 : (k(i + 20) - 0.35) * 0.2, l = Math.hypot(1, lean); cuts.push([Math.cos(a) / l, lean / l, Math.sin(a) / l, r * (0.8 + k(i + 40) * 0.17)]); }
    const tx = (k(61) - 0.5) * 0.09, tz = (k(62) - 0.5) * 0.09, side = k(63) * 6.283, sx = Math.cos(side), sz = Math.sin(side), half = r * 0.3;
    const peaks = kind === "spire" ? [[0, 0, h, r * 0.62], [r * 0.42 * sx, r * 0.42 * sz, h * 0.68, r * 0.5], [-r * 0.45 * sz, r * 0.45 * sx, h * 0.5, r * 0.5], [-r * 0.4 * sx, -r * 0.4 * sz, h * 0.36, r * 0.55]] : null;
    return (x, y, z, fine) => {
      let d = LOW - y;
      if (kind === "blue") { // rolled over: smooth, scooped by the water it lay in
        const l = Math.hypot(x / r, y / h, z / (r * 0.82)); d = (l - 0.94) * Math.min(r, h) * 0.9; if (y < 0) d = Math.max(Math.hypot(x, z / 0.82) - r * 0.92, LOW - y);
        const bay = r * 0.78 - Math.hypot(x - r * 0.5 * sx, (y - h * 1.0) * 0.9, z - r * 0.5 * sz), t = Math.max(0, 0.6 - Math.abs(d - bay)) / 0.6; d = Math.max(d, bay) + t * t * 0.12; // a bay melted out of one side, two horns left standing
        if (!fine) return d; return d + (n3(x * 0.55, y * 0.6, z * 0.55, seed) - 0.5) * 1.3 + Math.pow(Math.abs(n2(x * 0.9 + z * 0.5, y * 1.1 - z * 0.4, seed + 5) * 2 - 1), 1.5) * 0.22 + chips(x, y, z, 1.15, seed) * 0.34 + 0.16 * Math.exp(-Math.pow((y - 0.1) / 0.18, 2));
      }
      for (const c of cuts) d = Math.max(d, x * c[0] + y * c[1] + z * c[2] - c[3]);
      if (peaks) { let p = 9; for (const q of peaks) { const t = Math.max(0, 1 - y / q[2]), e = (Math.hypot(x - q[0], z - q[1]) - q[3] * Math.pow(t, 0.75)) * 0.72, m = y > q[2] ? Math.max(e, y - q[2]) : e; p = p < 9 ? Math.min(p, m) - 0.35 * Math.pow(Math.max(0, 0.7 - Math.abs(p - m)) / 0.7, 2) : m; } d = Math.max(d, p); }
      else { let top = h + x * tx + z * tz; if (kind === "step") { const u = x * sx + z * sz; top *= mix(0.46, 1, ss(-0.25, 0.25, u + r * 0.12 + (k(70) - 0.5) * 0.6)); } if (kind === "arch") top *= 0.78 + 0.22 * Math.cos(Math.min(3.1, Math.abs(z) / r * 2.6)) + 0.06 * x / r; d = Math.max(d, y - top); }
      if (kind === "arch") { const a = z / half, b = (y + 0.4) / (h * 0.68 + 0.4), l = Math.hypot(a, Math.max(0, b)), open = 1 + 0.32 * Math.pow(Math.abs(x) / r, 2); d = Math.max(d, -(l - open) * half * 0.95); }
      if (!fine) return d;
      const a = Math.atan2(z, x), wall = 1 - ss(h * 0.8, h, y) * 0.6, run = a * r * 0.95, col = Math.floor(run * 0.8 + n2(y * 0.35, run * 0.25, seed) * 1.6);
      d += (n3(x * 0.34, y * 0.26, z * 0.34, seed) - 0.5) * 1.1 * wall + chips(x, y, z, 1.9, seed) * (kind === "spire" ? 0.55 : 0.72) * wall + chips(x + 5, y, z, 0.8, seed + 3) * 0.5 * (0.3 + 0.7 * wall); // leans, then hollows with ridges between them, large and small
      d += ((h1(col, seed + 7) - 0.5) * 0.3 + (h1(col * 3 + Math.floor(y * 1.15 + h1(col, 9) * 3), seed + 8) - 0.5) * 0.18) * wall; // slabs that have split off
      d += 0.26 * Math.exp(-Math.pow((y - 0.14) / 0.2, 2)) - 0.12 * Math.exp(-Math.pow((y + 0.35) / 0.22, 2)); // a notch at the waterline and a foot under it
      const cr = Math.abs(n2(run * 0.34 + 3, y * 0.12, seed + 11) - 0.5); if (cr < 0.045) d += (0.045 - cr) * 7 * wall; // crevasses
      return d;
    };
  }

  // Surface nets: one point in every cell the surface passes through, joined to its neighbours.
  // Done a slab at a time, so it can be spread over many pictures.
  function* carving(g, cell) {
    const f = shape(g), R = g.r * (g.kind === "blue" ? 1.02 : 1.06) + cell * 2, nx = Math.ceil(R * 2 / cell), nz = nx, y0 = LOW - cell * 1.5, ny = Math.ceil((g.h * 1.22 + 0.7 - y0) / cell), sx = nx + 1, sy = ny + 1, V = new Float32Array(sx * sy * (nz + 1)), id = (i, j, k) => i + sx * (j + sy * k);
    for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) { if (j % 12 === 0) yield; for (let i = 0; i <= nx; i++) { const x = i * cell - R, y = y0 + j * cell, z = k * cell - R; let d = f(x, y, z, false); if (d > -1.5 && d < 1.35) d = f(x, y, z, true); V[id(i, j, k)] = d; } }
    const at = (x, y, z) => { const a = Math.max(0, Math.min(nx - 0.001, (x + R) / cell)), b = Math.max(0, Math.min(ny - 0.001, (y - y0) / cell)), c = Math.max(0, Math.min(nz - 0.001, (z + R) / cell)), i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, q = id(i, j, k), Y = sx, Z = sx * sy; return mix(mix(mix(V[q], V[q + 1], u), mix(V[q + Y], V[q + Y + 1], u), v), mix(mix(V[q + Z], V[q + Z + 1], u), mix(V[q + Z + Y], V[q + Z + Y + 1], u), v), w); };
    const own = new Int32Array(V.length).fill(-1), P = [], ix = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (i === 0 && j === 0 && k % 6 === 0) yield; let m = 0; for (let c = 0; c < 8; c++) { v[c] = V[id(i + C[c][0], j + C[c][1], k + C[c][2])]; if (v[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
      let x = 0, y = 0, z = 0, n = 0; for (const [a, b] of E) { if (((m >> a) & 1) === ((m >> b) & 1)) continue; const t = v[a] / (v[a] - v[b]); x += mix(C[a][0], C[b][0], t); y += mix(C[a][1], C[b][1], t); z += mix(C[a][2], C[b][2], t); n++; }
      own[id(i, j, k)] = P.length / 3; P.push((i + x / n) * cell - R, y0 + (j + y / n) * cell, (k + z / n) * cell - R);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); };
    for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) { if (i === 1 && j === 1 && k % 6 === 0) yield; const q = id(i, j, k), s = V[q] < 0;
      if (s !== V[q + 1] < 0) quad(own[id(i, j - 1, k - 1)], own[id(i, j, k - 1)], own[id(i, j - 1, k)], own[q], !s);
      if (s !== V[q + sx] < 0) quad(own[id(i - 1, j, k - 1)], own[id(i - 1, j, k)], own[id(i, j, k - 1)], own[q], !s);
      if (s !== V[q + sx * sy] < 0) quad(own[id(i - 1, j - 1, k)], own[id(i, j - 1, k)], own[id(i - 1, j, k)], own[q], !s); }
    yield; // Keep only the berg itself: a crack can cut a splinter loose, and it would hang in the air.
    const up = new Int32Array(P.length / 3).map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, size = new Map(); for (let i = 0; i < ix.length; i += 3) { const a = root(ix[i]); up[root(ix[i + 1])] = a; up[root(ix[i + 2])] = a; } for (let i = 0; i < up.length; i++) { const a = root(i); size.set(a, (size.get(a) || 0) + 1); }
    let most = -1; for (const [a, c] of size) if (most < 0 || c > size.get(most)) most = a; let kept = 0; for (let i = 0; i < ix.length; i += 3) if (root(ix[i]) === most) { ix[kept++] = ix[i]; ix[kept++] = ix[i + 1]; ix[kept++] = ix[i + 2]; } ix.length = kept;
    const n = P.length / 3, N = new Float32Array(n * 3), D = new Float32Array(n), e = cell * 0.9;
    for (let i = 0; i < n; i++) { if (i % 1200 === 0) yield; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let a = at(x + e, y, z) - at(x - e, y, z), b = at(x, y + e, z) - at(x, y - e, z), c = at(x, y, z + e) - at(x, y, z - e); const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; N.set([a, b, c], i * 3);
      const near = at(x + a * 0.55, y + b * 0.55, z + c * 0.55), wide = at(x + a * 1.3, y + b * 1.3, z + c * 1.3); // where the ice closes in on itself it is dark and blue
      D[i] = Math.max(0, Math.min(1, Math.max(0, 0.46 - near) * 1.5 + Math.max(0, 1.0 - wide) * 0.45 + (n3(x * 0.8, y * 1.2, z * 0.8, g.seed + 9) - 0.56) * 0.9 + (b < -0.2 ? 0.25 : 0))); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N, 3)); geo.setAttribute("aDeep", new THREE.BufferAttribute(D, 1)); geo.setIndex(ix); geo.computeBoundingSphere(); return geo;
  }

  function carve(g, cell) { const c = carving(g, cell); let s = c.next(); while (!s.done) s = c.next(); return s.value; }

  // Built before the sea, which wants to know where the ice stands so its waves can break on it.
  function plan(S) {
    const list = (S.giants || []).map(g => ({ g, f: shape(g), c: Math.cos(g.yaw), s: Math.sin(g.yaw), x: g.x, z: g.y, R: g.r * 1.12 }));
    const local = (q, x, z) => { const dx = x - q.x, dz = z - q.z; return [dx * q.c + dz * q.s, -dx * q.s + dz * q.c]; };
    const solid = (x, z, y) => { for (const q of list) { if (Math.abs(x - q.x) > q.R || Math.abs(z - q.z) > q.R) continue; const [a, b] = local(q, x, z); if (q.f(a, y, b, true) < 0) return true; } return false; };
    // how high the ice reaches here, on a half-tile grid, for the camera
    for (const q of list) { const n = q.n = Math.ceil(q.R * 4), H = q.H = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [a, b] = local(q, q.x - q.R + (i + 0.5) / 2, q.z - q.R + (j + 0.5) / 2); let y = q.g.h * 1.15; while (y > 0 && q.f(a, y, b, true) > 0.05) y -= 0.45; H[j * n + i] = y <= 0 || q.f(a, 0.3, b, false) > 0 && q.g.kind === "arch" ? -9 : y; } }
    const top = (x, z) => { let h = -9; for (const q of list) { const i = Math.floor((x - q.x + q.R) * 2), j = Math.floor((z - q.z + q.R) * 2); if (i >= 0 && j >= 0 && i < q.n && j < q.n) h = Math.max(h, q.H[j * q.n + i]); } return h; };
    // the pale foot of the berg under water, which makes the sea round it glow
    const foot = (x, z) => { let d = 9; for (const q of list) { const l = Math.hypot(x - q.x, z - q.z) - q.g.r * 0.95; if (l < d) d = l; } return d; };
    return { list, solid, top, foot };
  }

  function build(P, { scene, low, material }) {
    const white = material(0, false, true), old = material(1, false, true), root = new THREE.Group(); scene.add(root);
    for (const m of [white, old]) m.envMapIntensity = 0.6;
    const queue = P.list.slice(), size = g => low ? 0.36 : g.r > 4.2 ? 0.225 : 0.19; let now = null;
    function stand(q, geo) { const g = q.g, m = new THREE.Mesh(geo, g.kind === "blue" ? old : white); m.position.set(g.x, 0, g.y); m.rotation.y = -g.yaw; m.castShadow = m.receiveShadow = true; root.add(m); q.mesh = m; }
    // Carving takes a moment, so they appear one by one, nearest first, a few milliseconds of work in each picture.
    function update(cam) {
      if (!now) { if (!queue.length) return; let b = 0, bd = 1e9; queue.forEach((q, i) => { const d = Math.hypot(q.x - cam.x, q.z - cam.z); if (d < bd) { bd = d; b = i; } }); const q = queue.splice(b, 1)[0]; now = { q, c: carving(q.g, size(q.g)), ms: bd < 45 ? 12 : 5 }; }
      const end = performance.now() + now.ms; do { const s = now.c.next(); if (s.done) { stand(now.q, s.value); now = null; } } while (now && performance.now() < end);
    }
    return { root, update, all() { if (now) { let s = now.c.next(); while (!s.done) s = now.c.next(); stand(now.q, s.value); now = null; } while (queue.length) { const q = queue.pop(); stand(q, carve(q.g, size(q.g))); } }, get left() { return queue.length + (now ? 1 : 0); } };
  }
  window.FrostGiants = { plan, build, carve, shape };
})();
