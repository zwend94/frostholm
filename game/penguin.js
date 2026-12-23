/* A gentoo penguin, modelled in code: one smooth body with the real markings, webbed feet, a two-colour bill and glossy eyes.
 * Geometry is shared between all penguins. (window.FrostPenguin) */
(function () {
  "use strict";
  const lin = h => new THREE.Color(h).convertSRGBToLinear(), ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const hs = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const C = { black: lin("#0e1014"), slate: lin("#222a35"), white: lin("#f1f0ea"), cream: lin("#dcd9cf"), grey: lin("#8b9096"), down: lin("#a4a8ab"), bill: lin("#e2521f"), foot: lin("#e8743c"), web: lin("#c95a2c"), pink: lin("#d9a79a"), eye: lin("#1a0d07"), iris: lin("#4a2412") };
  const c = new THREE.Color();
  // Give a geometry colours and a shine value per vertex.
  function dress(g, fn, shine) { const p = g.attributes.position, col = new Float32Array(p.count * 3), gl = new Float32Array(p.count), wh = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { c.w = -1; gl[i] = fn(c, p.getX(i), p.getY(i), p.getZ(i)) || shine || 0; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; wh[i] = Math.max(-1, Math.min(1, c.w)); } g.setAttribute("aW", new THREE.BufferAttribute(wh, 1)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("aShine", new THREE.BufferAttribute(gl, 1)); return g; }
  function merge(list) {
    let n = 0; const parts = list.map(g => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; }), out = new THREE.BufferGeometry();
    for (const [k, s] of [["position", 3], ["normal", 3], ["color", 3], ["aShine", 1], ["aW", 1]]) { const a = new Float32Array(n * s); let o = 0; for (const g of parts) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, s)); }
    return out;
  }
  const flat = (hex, sh) => o => { o.copy(typeof hex === "string" ? lin(hex) : hex); return sh || 0; };
  function curve(pts, n) { const s = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[1], p[0], 0)), false, "catmullrom", 0.5); return s.getPoints(n).map(v => new THREE.Vector2(Math.max(0, v.x), v.y)); }
  // Every shape comes in two versions: the full one, and a light one (lo) for penguins too far away for anyone to see the difference.
  function bodyGeo(chick, lo) {
    const prof = chick ? [[0.02, 0], [0.024, 0.08], [0.06, 0.15], [0.14, 0.19], [0.23, 0.188], [0.32, 0.155], [0.39, 0.118], [0.45, 0.092], [0.5, 0.06], [0.52, 0]] : [[0.02, 0], [0.026, 0.066], [0.055, 0.115], [0.11, 0.15], [0.19, 0.166], [0.27, 0.16], [0.34, 0.139], [0.4, 0.111], [0.45, 0.088], [0.5, 0.074], [0.535, 0.05], [0.545, 0]];
    const g = new THREE.LatheGeometry(curve(prof, lo ? 15 : 46), lo ? 20 : 52), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); let z = p.getZ(i); const belly = Math.exp(-Math.pow((y - 0.17) / 0.11, 2)); z = z * (z > 0 ? 0.98 : 0.88) + belly * 0.02 * (z > 0 ? 1 : 0.2) + (y - 0.25) * 0.04; if (z > 0) z -= 0.012 * Math.exp(-Math.pow(x / 0.02, 2)) * belly; p.setXYZ(i, x * (1 + 0.05 * belly), y, z); }
    g.computeVertexNormals();
    // LatheGeometry leaves a seam in the normals: average its two edges.
    const nr = g.attributes.normal, rows = lo ? 16 : 47; for (let j = 0; j < rows; j++) { const a = j, b = (lo ? 20 : 52) * rows + j, n = new THREE.Vector3(nr.getX(a) + nr.getX(b), nr.getY(a) + nr.getY(b), nr.getZ(a) + nr.getZ(b)).normalize(); nr.setXYZ(a, n.x, n.y, n.z); nr.setXYZ(b, n.x, n.y, n.z); }
    return dress(g, (o, x, y, z) => {
      const th = Math.abs(Math.atan2(x, z)), wob = (hs(Math.round(th * 40), Math.round(y * 90)) - 0.5) * 0.09;
      if (chick) { const f = ss(1.1, 0.8, th + wob) * ss(0.42, 0.33, y); o.copy(C.down).multiplyScalar(0.82 + hs(x * 90, y * 70) * 0.2).lerp(C.white, f * 0.85); return 0; }
      const edge = 1.24 - ss(0.22, 0.4, y) * 0.42 - ss(0.1, 0.03, y) * 0.25; o.w = Math.min((edge - th) * 2.2, (0.41 - y - Math.abs(x) * 0.35) * 9);
      o.copy(C.slate).lerp(C.black, ss(0.3, 0.5, y) * 0.9 + 0.1); return 0.05;
    });
  }
  // A macaroni's crest: long yellow plumes that start between the eyes and sweep back over each side of the head.
  function crestGeo(lo) {
    const parts = [], gold = lin("#f0a818"), rust = lin("#b8620c");
    for (const s of [-1, 1]) for (let i = 0; i < 17; i += lo ? 2 : 1) { const u = i / 16, r = hs(i, s + 3), len = 0.115 + 0.075 * r + 0.03 * u, pts = [], seg = lo ? 3 : 7, x0 = s * (0.004 + u * 0.03), z0 = 0.066 - u * 0.05, y0 = 0.05 + 0.012 * Math.sin(u * 3), fan = s * (0.022 + u * 0.05 + r * 0.018), lift = 0.034 * (1 - u * 0.6) + r * 0.012, fall = 0.05 + u * 0.05 + hs(i, 9) * 0.03;
      for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push([x0 + fan * Math.sin(t * 1.5), y0 + lift * Math.sin(t * 2.2) - fall * t * t, z0 - len * t]); }
      const P = [], N = [], w = lo ? 0.008 : 0.0042; for (let k = 0; k < seg; k++) for (let e = 0; e < 3; e++) { const a = e * 2.094, b = (e + 1) * 2.094, q = (kk, an) => { const c0 = pts[kk], rr = w * (1 - Math.pow(kk / seg, 2.2) * 0.92) * (kk === 0 ? 0.7 : 1); return [c0[0] + Math.cos(an) * rr, c0[1] + Math.sin(an) * rr * 1.5, c0[2]]; }, A = q(k, a), B = q(k, b), C1 = q(k + 1, a), D = q(k + 1, b); for (const [v, an] of [[A, a], [B, b], [C1, a], [B, b], [D, b], [C1, a]]) { P.push(...v); N.push(Math.cos(an), Math.sin(an), 0.1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); parts.push(dress(g, (o, x, y, z) => { const t = Math.max(0, Math.min(1, (z0 - z) / len)); o.copy(gold).lerp(rust, ss(0.55, 1, t) * 0.5).multiplyScalar(0.8 + r * 0.45); o.w = -1; return 0.31; })); }
    return merge(parts);
  }
  function headGeo(chick, kind, lo) {
    const mac = kind === "macaroni";
    const g = new THREE.SphereGeometry(1, lo ? 26 : 44, lo ? 18 : 32), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = Math.max(0, z), taper = 1 - f * f * 0.42; x *= 0.074 * taper; y = y * (y > 0 ? 0.068 : 0.072) * (1 - f * f * 0.34); z = z > 0 ? z * 0.092 : z * 0.08; const Y = p.getY(i); p.setXYZ(i, x, y - f * 0.012 * (Y < 0 ? 1 - ss(0, -0.6, Y) : 1), z); }
    g.computeVertexNormals();
    dress(g, (o, x, y, z) => { const ax = Math.abs(x);
      if (mac) { o.copy(C.black); o.w = -1; return 0.08; }
      if (chick) { o.copy(C.grey).multiplyScalar(0.55 + hs(x * 200, y * 160) * 0.12).lerp(C.white, ss(-0.01, -0.03, y) * 0.8); return 0; }
      const lobe = 1 - Math.hypot((y - 0.03 + Math.max(0, z - 0.02) * 0.3) / 0.017, (z - 0.012) / 0.034), band = 1 - Math.hypot((z + 0.004) / 0.013, (0.062 - y) / 0.04); // the white bonnet: a patch over each eye, joined across the crown
      o.w = ax > 0.018 || y > 0.045 ? Math.max(y > 0 ? lobe * (ax > 0.02 ? 1 : 0.2) : -1, band * 0.9) : -1; o.copy(C.black); return 0.08; });
    const parts = [g], R = Math.PI / 2;
    const up = new THREE.CylinderGeometry(0.004, 0.021, 0.088, lo ? 8 : 14, lo ? 3 : 6); up.rotateX(R); { const q = up.attributes.position; for (let i = 0; i < q.count; i++) { const t = (q.getZ(i) + 0.044) / 0.088; q.setY(i, q.getY(i) * 0.86 - t * t * 0.0085 + 0.002); } up.translate(0, -0.012, 0.114); up.computeVertexNormals(); }
    if (mac) up.scale(1.22, 1.34, 1.06); parts.push(dress(up, mac ? (o, x, y, z) => { const t = Math.max(0, (z - 0.074) / 0.093); o.copy(lin("#a2431a")).lerp(lin("#5e1f0c"), ss(0.5, 1, t) * 0.7 + ss(-0.02, 0, y) * 0.2).lerp(C.pink, ss(0.12, 0, t) * 0.9); return 0.6; } : (o, x, y, z) => { const t = (z - 0.07) / 0.088, top = ss(-0.006, 0.001, y + t * t * 0.008 - Math.abs(x) * 0.5); o.copy(chick ? C.black : C.bill).lerp(C.black, Math.max(top, ss(0.86, 0.98, t))); return 0.62; }));
    const jaw = new THREE.ConeGeometry(0.0155, 0.07, lo ? 6 : 12); jaw.rotateX(R); jaw.scale(1, 0.55, 1); jaw.translate(0, -0.024, 0.104); if (mac) jaw.scale(1.2, 1.25, 1.04); parts.push(dress(jaw, flat(chick ? C.black : mac ? lin("#8a3514") : C.bill, 0.5)));
    for (const s of [-1, 1]) { const E = [s * 0.0575, 0.012, 0.046]; const ring = new THREE.SphereGeometry(0.0134, lo ? 8 : 16, lo ? 6 : 12); ring.scale(0.55, 1, 1); ring.translate(E[0] - s * 0.003, E[1], E[2]); parts.push(dress(ring, flat(chick ? C.grey : mac ? C.black : C.white, 0.1)));
      const e = new THREE.SphereGeometry(0.0118, lo ? 8 : 18, lo ? 6 : 14); e.translate(E[0], E[1], E[2]); parts.push(dress(e, (o, x, y, z) => { const d = Math.hypot(y - E[1], z - E[2] - 0.001); o.copy(d < 0.0062 ? C.eye : mac ? lin("#3a0c06") : C.iris); if (d < 0.0062) o.multiplyScalar(0.15); return 1; }));
      const hl = new THREE.SphereGeometry(0.0026, lo ? 4 : 6, lo ? 3 : 5); hl.translate(E[0] + s * 0.0098, E[1] + 0.0045, E[2] + 0.003); parts.push(dress(hl, o => { o.setRGB(3, 3, 3); return 1; })); }
    if (mac && !chick) parts.push(crestGeo(lo)); const m = merge(parts); m.translate(0, 0.045, 0.004); return m;
  }
  function flipGeo(side, chick, lo) {
    const g = new THREE.SphereGeometry(1, lo ? 10 : 22, lo ? 12 : 30), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const Y = p.getY(i), t = (1 - Y) / 2, r = Math.sqrt(Math.max(1e-6, 1 - Y * Y)), cx = p.getX(i) / r, cz = p.getZ(i) / r; // t: 0 at the shoulder, 1 at the tip
      const wide = 0.041 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)), 0.62) * (1 - t * 0.28), thick = 0.0125 * (1 - t * 0.68) * Math.min(1, r * 2.2), e = r < 0.02 ? 0 : 1;
      p.setXYZ(i, cx * thick * e + side * (0.018 * Math.sin(t * Math.PI) - t * 0.006), 0.014 - t * 0.262, (cz * wide - 0.034 * t * t + 0.01 * Math.sin(t * 3)) * (e || 0.2)); }
    if (chick) g.scale(1, 0.72, 0.9); g.computeVertexNormals(); const n = g.attributes.normal;
    return dress(g, (o, x, y, z) => { const t = Math.max(0, (0.014 - y) / 0.262), back = -0.034 * t * t + 0.01 * Math.sin(t * 3) - 0.041 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)), 0.62) * (1 - t * 0.28) * 0.7; const mid = side * (0.018 * Math.sin(t * Math.PI) - t * 0.006), under = -(x - mid) * side * 160 - 0.45; o.copy(chick ? C.grey : C.slate).lerp(C.black, 0.35); if (under > 0) o.lerp(C.pink, 0.35); o.w = chick ? under : Math.max(under, (back - z) * 75); return 0.05; });
  }
  function footGeo(lo) {
    const parts = []; const sh = new THREE.Shape(); sh.moveTo(-0.014, -0.02); sh.lineTo(-0.047, 0.062); sh.quadraticCurveTo(-0.024, 0.058, 0, 0.082); sh.quadraticCurveTo(0.024, 0.058, 0.047, 0.062); sh.lineTo(0.014, -0.02); sh.closePath();
    const web = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: lo ? 1 : 2, curveSegments: lo ? 2 : 12 }); web.rotateX(Math.PI / 2); web.translate(0, 0.01, 0); parts.push(dress(web, flat(C.web, 0.25)));
    for (const [x, z, a] of [[-0.03, 0.022, -0.38], [0, 0.034, 0], [0.03, 0.022, 0.38]]) { const t = new THREE.CylinderGeometry(0.0075, 0.0105, 0.095, lo ? 4 : 9); t.rotateX(Math.PI / 2); t.rotateY(a); t.translate(x, 0.012, z); parts.push(dress(t, flat(C.foot, 0.25))); const k = new THREE.ConeGeometry(0.005, 0.02, lo ? 3 : 7); k.rotateX(Math.PI / 2 + 0.3); k.rotateY(a); k.translate(x + Math.sin(a) * 0.054, 0.009, z + Math.cos(a) * 0.054); parts.push(dress(k, flat(C.black, 0.5))); }
    const leg = new THREE.CylinderGeometry(0.015, 0.02, 0.05, lo ? 6 : 10); leg.translate(0, 0.03, -0.012); parts.push(dress(leg, flat(C.foot, 0.2))); return merge(parts);
  }
  function tailGeo() { const parts = []; for (let i = -3; i <= 3; i++) { const b = new THREE.BoxGeometry(0.012, 0.004, 0.13); b.translate(0, 0, -0.065); b.rotateX(-0.62 + Math.abs(i) * 0.03); b.rotateY(i * 0.085); parts.push(dress(b, flat(C.black, 0.1))); } return merge(parts); }
  function scarfGeo(lo) { const g = new THREE.TorusGeometry(0.094, 0.021, lo ? 6 : 10, lo ? 18 : 34), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + Math.sin(a * 9) * 0.02; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * (1.25 + Math.sin(a * 13) * 0.12)); } g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g; }
  function endGeo(lo) { const g = new THREE.BoxGeometry(0.045, 0.13, 0.012, lo ? 1 : 3, lo ? 3 : 8, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getY(i) * 40) * 0.005 + (0.065 - p.getY(i)) * 0.12); g.computeVertexNormals(); return g; }
  // The neck: a sleeve of skin and feathers between the shoulders and the head, bent anew whenever the head moves.
  const ROWS = 8, COLS = 22, CS = [], SN = []; for (let i = 0; i <= COLS; i++) { CS.push(Math.cos(i / COLS * Math.PI * 2)); SN.push(Math.sin(i / COLS * Math.PI * 2)); }
  function neckGeo(chick) {
    const n = ROWS * (COLS + 1), g = new THREE.BufferGeometry(), at = (k, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)), ix = []; at("position", 3); at("normal", 3); at("color", 3); at("aShine", 1); at("aW", 1); g.attributes.aW.array.fill(-1); g.attributes.aShine.array.fill(chick ? 0 : 0.06);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i <= COLS; i++) { const v = j / (ROWS - 1), k = j * (COLS + 1) + i, th = Math.atan2(CS[i], SN[i]); if (chick) c.copy(C.down).lerp(C.grey, v * 0.8).multiplyScalar(0.7).lerp(C.white, ss(1.1, 0.7, Math.abs(th)) * 0.7); else c.copy(C.black); g.attributes.color.setXYZ(k, c.r, c.g, c.b); if (j < ROWS - 1 && i < COLS) { const a = k, b = k + 1, d = k + COLS + 1; ix.push(a, d, b, b, d, d + 1); } }
    g.setIndex(ix); g.attributes.position.usage = g.attributes.normal.usage = THREE.DynamicDrawUsage; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.4); return g;
  }
  const nq = new THREE.Quaternion(), nv = new THREE.Vector3(), nt = new THREE.Vector3(), ne = new THREE.Euler();
  function bend(m) {
    const g = m.neck.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, h = m.headPiv, k = m.chick ? 1.12 : 1, r = h.rotation, W = COLS + 1;
    const Y0 = m.chick ? 0.385 : 0.425, R0 = m.chick ? 0.1205 : 0.1, S0 = m.chick ? -0.42 : -0.46, zo = (Y0 - 0.25) * 0.04, len = Math.max(0.07, h.position.y + 0.036 - Y0) * 1.05; nq.setFromEuler(ne.set(r.x, r.y, r.z)); nt.set(0, len, 0).applyQuaternion(nq);
    for (let i = 0; i <= COLS; i++) { // the ring on the head follows its nod and tilt; its turn only slides round
      const cs = CS[i], sn = SN[i], x0 = cs * R0, z0 = sn * R0 * (sn > 0 ? 0.98 : 0.88) + zo, a = Math.atan2(sn, cs) + r.y, c1 = Math.cos(a), s1 = Math.sin(a); nv.set(c1 * 0.0735 * k, 0.036 * k, (s1 * (s1 > 0 ? 0.081 : 0.079) + 0.004) * k).applyQuaternion(nq).add(h.position);
      for (let j = 0; j < ROWS; j++) { const u = j / (ROWS - 1), u2 = u * u, u3 = u2 * u, a0 = 2 * u3 - 3 * u2 + 1, a1 = u3 - 2 * u2 + u, b0 = 1 - a0, b1 = u3 - u2, q = (j * W + i) * 3; P[q] = a0 * x0 + a1 * cs * S0 * len + b0 * nv.x + b1 * nt.x; P[q + 1] = a0 * Y0 + a1 * len + b0 * nv.y + b1 * nt.y; P[q + 2] = a0 * z0 + a1 * sn * S0 * len + b0 * nv.z + b1 * nt.z; }
    }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i <= COLS; i++) { const q = (j * W + i) * 3, l = (j * W + (i + COLS - 1) % COLS) * 3, d = (j * W + (i + 1) % COLS) * 3, b = (Math.max(0, j - 1) * W + i) * 3, t = (Math.min(ROWS - 1, j + 1) * W + i) * 3, ax = P[d] - P[l], ay = P[d + 1] - P[l + 1], az = P[d + 2] - P[l + 2], bx = P[t] - P[b], by = P[t + 1] - P[b + 1], bz = P[t + 2] - P[b + 2]; let x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax; const s = 1 / (Math.hypot(x, y, z) || 1); N[q] = x * s; N[q + 1] = y * s; N[q + 2] = z * s; }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  // Feathers: fine streaks that catch the light, a soft sheen at the edges, and shine only where the model says so.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }), U = { uRim: { value: new THREE.Color(0.5, 0.6, 0.7) }, uDust: { value: 0 }, uDry: { value: new THREE.Vector4(1e4, 1e4, 1e4, 1e4) } };
  function feather(m, mirror) { m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = "#ifdef NECKS\nattribute vec3 aObj;\n#endif\nattribute float aShine, aW; varying float vShine, vWh; varying vec3 vObj, vDW, vDN;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vShine = aShine; vWh = aW; \n#ifdef NECKS\n vObj = aObj;\n#else\n vObj = position;\n#endif\n#ifdef USE_INSTANCING\n mat4 mM = modelMatrix * instanceMatrix;\n#else\n mat4 mM = modelMatrix;\n#endif\n vDW = (mM * vec4(position, 1.0)).xyz; vDN = normalize(mat3(mM) * normal);");
    if (mirror) s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); { float l = length(mvPosition.xyz); mvPosition.xyz *= max(0.3, 1.0 - 0.6 / l); } gl_Position = projectionMatrix * mvPosition;"); // the same picture, drawn just in front of the sea bed
    s.fragmentShader = "uniform vec3 uRim; uniform float uDust; uniform vec4 uDry; varying float vShine, vWh; varying vec3 vObj, vDW, vDN;\n float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); } float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); }\n" + s.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\n { vec2 q = vec2(atan(vObj.x, vObj.z)*26.0, vObj.y*105.0); float px = fwidth(vWh)*0.7+0.02, w = smoothstep(-px, px, vWh + (nn(q*1.6)-0.5)*0.12 + (nn(q*vec2(3.0,0.7))-0.5)*0.08) * step(vShine, 0.3); float dim = 0.93+0.1*nn(q*0.5); if (vShine < 0.3) diffuseColor.rgb *= 0.78+0.44*nn(q*vec2(1.0,0.6)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80,0.79,0.755)*dim, w); if (uDust > 0.01) { float dry = step(uDry.x, vDW.x)*step(vDW.x, uDry.z)*step(uDry.y, vDW.z)*step(vDW.z, uDry.w), fl = nn(q*0.9)*0.6+nn(q*2.7)*0.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66,0.7,0.76), smoothstep(0.5, 0.62, fl*0.55 + normalize(vDN).y*0.42*uDust + uDust*0.08)*smoothstep(0.1,0.45,normalize(vDN).y)*step(vShine,0.3)*(1.0-dry)*smoothstep(0.18,0.3,vDW.y)); } }")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.06, vShine);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n { float fd = (1.0 - vShine) * smoothstep(14.0, 2.0, vViewPosition.z); vec2 q = vec2(atan(vObj.x, vObj.z) * 26.0, vObj.y * 105.0); fd *= 1.0 - smoothstep(0.12, 0.5, fwidth(q.y)); if (fd > 0.01) { float b = nn(q) * 0.6 + nn(q * 2.3) * 0.4; vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); normal = normalize(normal * abs(dt) - sign(dt) * (dFdx(b) * r1 + dFdy(b) * r2) * 0.0016 * fd); } }")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n { float f = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); totalEmissiveRadiance += uRim * f * 0.2 * (1.0 - vShine) + uRim * vShine * vShine * 0.05; }");
  }; return m; }
  feather(material); const ghost = feather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, transparent: true, opacity: 0.62 }), true);
  // Shapes by name, made once and shared. A light one is made when the first penguin is seen from far away.
  const G = {}, SHAPE = { body: (a, lo) => bodyGeo(a === "c", lo), tail: () => tailGeo(), head: (a, lo) => headGeo(a[0] === "c", a.slice(1), lo), flip: (a, lo) => flipGeo(+a.slice(1), a[0] === "c", lo), foot: (a, lo) => footGeo(lo), scarf: (a, lo) => scarfGeo(lo), end: (a, lo) => endGeo(lo) };
  const shape = (name, lo) => G[name + (lo ? "~" : "")] || (G[name + (lo ? "~" : "")] = SHAPE[name.split(":")[0]](name.split(":")[1] || "", lo));
  const mk = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = m !== ghost; o.receiveShadow = m !== ghost; if (m === ghost) o.renderOrder = 1; return o; };
  const glintGeo = new THREE.SphereGeometry(0.0085, 8, 6), scarves = {};
  function make(opt) {
    const parts = [], named = (o, name, color) => { parts.push({ o, name, color }); return o; }, part = (name, m) => named(mk(shape(name), m), name), chick = !!opt.chick, K = chick ? "c" : "a", mat = opt.ghost ? ghost : material, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    body.add(part("body:" + K, mat)); let tail = null; if (!chick) { tail = new THREE.Group(); tail.position.set(0, 0.075, -0.125); tail.add(part("tail", mat)); body.add(tail); }
    const headPiv = new THREE.Group(); headPiv.position.set(0, chick ? 0.455 : 0.5, chick ? 0.012 : 0.01); body.add(headPiv); const kind = opt.kind || ""; const head = part("head:" + K + kind, mat); if (chick) head.scale.setScalar(1.12); headPiv.add(head);
    const neck = mk(neckGeo(chick), mat); body.add(neck);
    const flips = [], feet = [];
    for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(s * (chick ? 0.145 : 0.122), chick ? 0.35 : 0.385, 0.005); piv.add(part("flip:" + K + s, mat)); body.add(piv); flips.push(piv); }
    for (const s of [-1, 1]) { const f = part("foot", mat); f.position.set(s * 0.062, 0, 0.04); f.rotation.y = s * 0.2; root.add(f); feet.push(f); }
    if (opt.scarf && !opt.ghost) { const sm = scarves[opt.scarf] || (scarves[opt.scarf] = new THREE.MeshStandardMaterial({ color: lin(opt.scarf), roughness: 0.92, bumpScale: 0.004 })); const a = named(new THREE.Mesh(shape("scarf"), sm), "scarf", sm.color); a.position.set(0, chick ? 0.4 : 0.437, 0.006); if (chick) a.scale.setScalar(1.12); a.castShadow = true; body.add(a);
      const e = named(new THREE.Mesh(shape("end"), sm), "end", sm.color); e.position.set(0.05, chick ? 0.34 : 0.375, chick ? 0.13 : 0.108); e.rotation.z = 0.16; e.castShadow = true; body.add(e); }
    let glint = null; if (!opt.ghost) { glint = new THREE.Group(); for (const s of [-1, 1]) { const g = new THREE.Mesh(glintGeo, FrostPenguin.shine); g.position.set(s * 0.062, 0.057, 0.053); glint.add(g); } glint.visible = false; headPiv.add(glint); }
    const s = opt.scale || 1; root.scale.set(s, s, s);
    const model = { parts, root, body, headPiv, neck, high: headPiv.position.y, flips, feet, tail, glint, chick, phase: Math.random() * 10, pos: new THREE.Vector3(), yaw: 0, y: 0, pitch: 0 }; bend(model); return model;
  }
  window.FrostPenguin = { make, bend, shape, feather, neckGeo, glintGeo, material, ghost, rim: U.uRim.value, dust: U.uDust, dry: U.uDry.value, merge, dress, flat, shine: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 3.4, 2.4) }) };
})();
