/* Frostholm 3D: terrain, sea, sky, weather, structures and animated penguins (three.js r128). */
(function () {
  "use strict";
  const S = window.FrostSim, D = S.D, W = S.W, H = S.H;
  const STAGE = D.stage || 1;

  // ---------- noise ----------
  const SEED = (D.seed || 7) | 0;
  function hash(x, y) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(SEED, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }
  const lin = hex => new THREE.Color(hex).convertSRGBToLinear();

  // ---------- renderer ----------
  const canvas = document.getElementById("view");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const lowPower = Math.min(window.innerWidth, window.innerHeight) < 500;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMappingExposure = 1.05;
  const C = window.FrostCiv || null, FP = window.FrostPenguin, FM = window.FrostMonuments, AIR = window.FrostWeather;
  const post = window.FrostPost ? window.FrostPost(renderer, lowPower) : null; // film camera; without it the renderer tone-maps by itself
  renderer.toneMapping = post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xbfd3de, 0.012);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 900);

  // ---------- height field ----------
  const R = lowPower ? 4 : 6, VW = W * R + 1, VH = H * R + 1;
  const TH = { D: -1.7, S: -0.42, I: 0.07, B: 0.17, G: 0.3, F: 0.34, H: 0.34, M: 0.42, N: 0.55, R: 0.95, T: 1.75, c: 1.7, u: 1.75, f: 1.8, q: 1.8, A: 1.55, P: 3.3, X: -0.5 };
  // The ground as it is drawn: floors and iron at Rust Harbour stand on gravel or in shallow water, a grounded berg (X) on a pale foot of ice.
  const RG = S.grid.map((row, y) => row.map((t, x) => t === "K" || t === "W" ? "G" : t === "X" && S.harbour && Math.hypot(x - S.harbour.cx, y - S.harbour.cy) < 32 ? "S" : t));
  const floorAt = window.FrostHarbour && FrostHarbour.ground(S), giantPlan = window.FrostGiants && S.giants.length ? FrostGiants.plan(S) : null;
  const ROUGH = { D: 0.25, S: 0.08, I: 0.01, B: 0.03, G: 0.04, F: 0, H: 0, M: 0.07, N: 0.08, R: 0.22, T: 0.55, c: 0.5, u: 0.5, f: 0.5, q: 0.5, A: 0.3, P: 1.1, X: 0.05 };
  const ICE = S.bay ? S.bay.front : null, onIce = x => ICE && x < ICE[0] + 0.5; // [x of the ice wall, z from, z to]
  const t0 = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = RG[y][x]; let h = TH[t];
    if (t === "P") h += fbm(x * 0.3, y * 0.3) * 2.6 + 0.4;
    if (t === "T" || "cufq".includes(t)) h += fbm(x * 0.4 + 9, y * 0.4) * 0.8;
    if (t === "A") h += fbm(x * 0.3 + 3, y * 0.3) * 0.9;
    if (t === "A" && onIce(x)) h = 3.1 + Math.min(1.6, (ICE[0] - x) * 0.13) + fbm(x * 0.5, y * 0.5 + 7) * 0.8; // the glacier: a high shelf that ends in a wall
    t0[y * W + x] = h;
  }
  // two box-blur passes; the station pad stays flat
  let tb = t0;
  for (let pass = 0; pass < 2; pass++) {
    const nb = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = RG[y][x];
      if (t === "F" || t === "H") { nb[y * W + x] = 0.34; continue; }
      if (t === "A" && onIce(x)) { nb[y * W + x] = t0[y * W + x]; continue; }
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy)); const w = dx || dy ? 1 : 2; s += tb[yy * W + xx] * w; n += w; }
      nb[y * W + x] = s / n;
    }
    tb = nb;
  }
  function tileH(x, y) { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); return tb[y * W + x]; }
  const hv = new Float32Array(VW * VH);
  // Domain warp: tiles are looked up at slightly wobbled coordinates so coasts and boundaries aren't square.
  function warp(wx, wz) { return [wx + (fbm(wx * 0.55 + 11, wz * 0.55, 3) - 0.5) * 0.95, wz + (fbm(wx * 0.55, wz * 0.55 + 23, 3) - 0.5) * 0.95]; }
  function tileCode(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? "D" : RG[y][x]; }
  // Land and ice as soft masks, so coasts are curves instead of tile edges.
  const mask = f => { const a = new Float32Array(W * H), at = (x, y) => f(tileCode(x, y)) ? 1 : 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = (at(x, y) * 5 + at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 9; return a; };
  const landM = mask(t => S.TILE[t][2] !== "water" && t !== "I" && t !== "X"), iceM = mask(t => t === "I");
  const samp = (m, x0, y0, ax, ay) => { const g = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : m[y * W + x]; return g(x0, y0) * (1 - ax) * (1 - ay) + g(x0 + 1, y0) * ax * (1 - ay) + g(x0, y0 + 1) * (1 - ax) * ay + g(x0 + 1, y0 + 1) * ax * ay; };
  const sstep = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const vtile = new Array(VW * VH);
  // Open water with nothing but open water around it needs no thought.
  const open = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let all = 1; for (let dy = -3; dy <= 3 && all; dy++) for (let dx = -3; dx <= 3; dx++) if (tileCode(x + dx, y + dy) !== "D") { all = 0; break; } open[y * W + x] = all; }
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) {
    const wx = i / R, wz = j / R; if (open[Math.min(H - 1, wz | 0) * W + Math.min(W - 1, wx | 0)]) { hv[j * VW + i] = i === 0 || j === 0 || i === VW - 1 || j === VH - 1 ? -2.5 : -1.72 + (vnoise(wx * 0.8, wz * 0.8) - 0.5) * 0.4; vtile[j * VW + i] = "D"; continue; }
    const [ux, uz] = warp(wx, wz);
    const t = tileCode(Math.floor(ux), Math.floor(uz)), kind = S.TILE[t][2];
    const tx = Math.floor(wx), tz = Math.floor(wz), real = tileCode(Math.min(W - 1, tx), Math.min(H - 1, tz));
    const fx = ux - 0.5, fy = uz - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    let h = tileH(x0, y0) * (1 - ax) * (1 - ay) + tileH(x0 + 1, y0) * ax * (1 - ay) + tileH(x0, y0 + 1) * (1 - ax) * ay + tileH(x0 + 1, y0 + 1) * ax * ay;
    const n = fbm(wx * 0.8, wz * 0.8, 5) - 0.5;
    h += n * ROUGH[t] * 1.6;
    if (t === "P") h += Math.pow(Math.abs(fbm(wx * 0.25 + 5, wz * 0.25, 4) - 0.5) * 2, 1.5) * 1.5; // ridges
    const L = samp(landM, x0, y0, ax, ay) + (fbm(wx * 1.9 + 3, wz * 1.9, 3) - 0.5) * 0.22, I = samp(iceM, x0, y0, ax, ay); let kindAt = t;
    if (L > 0.5) h = Math.max(Math.min(h, 0.02 + (L - 0.5) * 3 + Math.max(0, h) * sstep(0.5, 0.8, L)), 0.015 + (L - 0.5) * 0.3); // a beach that rises from the water
    else h = Math.min(h, -(0.5 - L) * 1.1 - 0.02);
    if (I > 0.1 && L <= 0.5) { const v = fbm(wx * 2.1 + 7, wz * 2.1, 3) + (Math.min(1, I + L) - 1) * 0.7 - sstep(3, 0, Math.min(wx, wz, W - wx, H - wz)) * 0.45, f = sstep(0.455, 0.485, v), low = -0.2 - (1 - sstep(0.12, 0.72, I)) * 1.45, bed = Math.max(low, Math.min(h, -0.2)); h = bed + (0.07 + n * 0.03 - bed) * f; if (f > 0.4) kindAt = "I"; } // floes with leads of open water
    if (real === "A" && onIce(tx)) { // crevasses across the flow, widest where the ice is about to fall
      const near = sstep(7, 0.5, ICE[0] + 0.5 - wx), cr = Math.pow(1 - Math.abs(2 * vnoise(wx * 1.5 + fbm(wx * 0.6, wz * 0.35, 3) * 2.2, wz * 0.22 + 30) - 1), 5); h -= cr * (0.3 + near * 1.25) * sstep(0, 1.2, Math.min(wz - ICE[1], ICE[2] - wz) + 0.6); h += near * (vnoise(wx * 2.4, wz * 2.4) - 0.5) * 0.5; }
    if (ICE && wx > ICE[0] - 0.05 && wx < ICE[0] + 2.2 && wz > ICE[1] + 0.9 && wz < ICE[2] + 0.1) h = Math.min(h, -1.1 - (wx - ICE[0]) * 0.2); // the wall itself stands here (glacier.js)
    // where penguins actually walk, keep the true tile's footing
    const rk = S.TILE[real][2];
    if (rk === "land") h = Math.max(h, 0.1 - 0.5 * Math.max(0, Math.hypot(wx - tx - 0.5, wz - tz - 0.5) - 0.3));
    else if (L > 0.05 && rk === "water") { let d = 9; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && S.TILE[tileCode(tx + dx, tz + dy)][2] === "land") d = Math.min(d, Math.hypot(wx - tx - 0.5 - dx, wz - tz - 0.5 - dy)); if (d < 1.5) h = Math.max(h, 0.1 - 0.5 * Math.max(0, d - 0.3)); }
    if (real === "F" || real === "H") h = 0.34;
    if (giantPlan && L < 0.05 && kindAt !== "I" && wx > S.field.cx - S.field.rx - 8) { const f = giantPlan.foot(wx, wz); if (f < 2.2) h = Math.max(h, -0.42 - Math.max(0, f) * 0.75 - n * 0.3); }
    if (floorAt) { const f = floorAt(wx, wz); if (f !== null) h = f; }
    if (i === 0 || j === 0 || i === VW - 1 || j === VH - 1) h = -2.5;
    hv[j * VW + i] = h; vtile[j * VW + i] = real === "F" || real === "H" ? real : kindAt === "I" ? "I" : t === "I" ? "S" : t;
  }
  // The sea bed falls away in slopes, not steps: smooth whatever lies well under water, and leave the waterline as it is.
  for (let pass = 0; pass < 3; pass++) { const from = hv.slice(), d = [4, 3, 2][pass], EDGE = -0.3, v = k => from[k] > EDGE ? EDGE : from[k]; for (let j = d; j < VH - d; j++) for (let i = d; i < VW - d; i++) { const k = j * VW + i; if (from[k] >= EDGE || open[Math.min(H - 1, j / R | 0) * W + Math.min(W - 1, i / R | 0)] || (floorAt && floorAt(i / R, j / R) !== null)) continue; const e = d * VW, a = (v(k - d) + v(k + d) + v(k - e) + v(k + e) + (v(k - d - e) + v(k + d - e) + v(k - d + e) + v(k + d + e)) * 0.7 + v(k)) / 7.8, w = Math.min(1, (EDGE - from[k]) * 5); hv[k] = from[k] + (a - from[k]) * w; } }
  function groundAt(wx, wz) { // world coords
    const fi = Math.max(0, Math.min(VW - 1.001, wx * R)), fj = Math.max(0, Math.min(VH - 1.001, wz * R));
    const i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j;
    return hv[j * VW + i] * (1 - a) * (1 - b) + hv[j * VW + i + 1] * a * (1 - b) + hv[(j + 1) * VW + i] * (1 - a) * b + hv[(j + 1) * VW + i + 1] * a * b;
  }

  // ---------- terrain mesh ----------
  const COL = {
    B: lin("#6f6a64"), G: lin("#8a8379"), M: lin("#56643a"), M2: lin("#75743f"), N: lin("#e9eff3"), R: lin("#77706a"), T: lin("#5c5853"),
    P: lin("#4a4744"), A: lin("#bcdbe9"), I: lin("#dfeef5"), F: lin("#8d8a83"), H: lin("#8d8a83"), c: lin("#2e2c2b"), u: lin("#4e8c78"), f: lin("#8c4e33"), q: lin("#d8d0e2"),
    X: lin("#8fc4cf"), D: lin("#2c3a3c"), S: lin("#6c6658"), snow: lin("#f2f6f9"), wet: lin("#45423f"),
  };
  const c = new THREE.Color(), c2 = new THREE.Color();
  function tileColor(out, t, wx, wz, h) {
    const n1 = fbm(wx * 1.7, wz * 1.7, 3), n2 = fbm(wx * 0.5 + 40, wz * 0.5, 3);
    if (t === "M") out.copy(COL.M).lerp(COL.M2, n1);
    else if ("cufq".includes(t)) out.copy(COL.T).lerp(COL[t], n1 > 0.55 ? 0.8 : 0.2);
    else if (t === "N") out.copy(COL.N).lerp(lin("#cfdbe3"), n1 * 0.5).lerp(n2 < 0.5 ? COL.R : COL.M, Math.max(0, Math.min(1, (0.52 - n2) * 4)) * 0.85);
    else if (t === "T") out.copy(COL.T).lerp(lin("#7c7a62"), n2 > 0.6 ? 0.35 : 0);
    else out.copy(COL[t] || COL.T);
    if (t === "A" && onIce(wx)) { const cr = Math.max(0, Math.min(1, (tileH(Math.floor(wx), Math.floor(wz)) - h) * 1.1 - 0.05)); out.lerp(lin("#e8f1f6"), 0.45 + n2 * 0.4).lerp(lin("#2f7fae"), cr * 0.85); const mor = Math.abs(fbm(wz * 0.9 + 3, wx * 0.07, 3) - 0.52); if (mor < 0.035) out.lerp(COL.T, (0.035 - mor) * 18); } // blue in the cracks, a dark stripe of rubble down the middle
    out.multiplyScalar(0.88 + n1 * 0.24);
    if ((t === "B" || t === "G") && h < 0.16) out.lerp(COL.wet, 0.5);
    return out;
  }
  // What each spot is made of (snow, shingle, moss, rock) decides the fine detail drawn on it up close.
  const KIND = { N: 0, A: 0, I: 0, B: 1, G: 1, R: 1, S: 1, D: 1, M: 2, T: 3, P: 3, c: 3, u: 3, f: 3, q: 3, F: 3, H: 3, X: 0 }, kd = [0, 0, 0, 0];
  function groundTint(wx, wz, h, ny, vt) { // leaves the colour in c and the kinds in kd
    kd[0] = kd[2] = kd[3] = 0; kd[1] = 0;
    if (vt === "D" && h < -1.4) { c.copy(COL.D).multiplyScalar(0.88 + vnoise(wx * 1.7, wz * 1.7) * 0.24); kd[1] = 1; return; }
    const [ux, uz] = warp(wx, wz), fx = ux - 0.5, fy = uz - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0, seen = {};
    c.setRGB(0, 0, 0);
    for (const [dx, dy, w] of [[0, 0, (1 - ax) * (1 - ay)], [1, 0, ax * (1 - ay)], [0, 1, (1 - ax) * ay], [1, 1, ax * ay]]) {
      let t = tileCode(x0 + dx, y0 + dy); kd[KIND[t]] += w; if (t === "F" || t === "H") t = "G"; seen[t] = (seen[t] || 0) + w;
    }
    if (vt === "F" || vt === "H") tileColor(c, vt, wx, wz, h); else for (const t in seen) { tileColor(c2, t, wx, wz, h); const w = seen[t]; c.r += c2.r * w; c.g += c2.g * w; c.b += c2.b * w; }
    if (vt === "I" && h > 0) c.copy(COL.I).multiplyScalar(0.93 + fbm(wx * 3, wz * 3, 2) * 0.12);
    // snow caps: high, fairly flat ground
    const n3 = fbm(wx * 0.9 + 70, wz * 0.9, 3), snow = Math.max(0, Math.min(1, (h - 2.4) / 1.2 + (n3 - 0.5) * 0.8)) * Math.max(0, Math.min(1, (ny - 0.5) / 0.3)) * (vt === "A" ? 0.35 : 1);
    if (vt !== "D" && vt !== "S") c.lerp(COL.snow, snow);
    if (c.g > 0.6) kd[0] = Math.max(kd[0], (c.g - 0.6) * 4);
  }
  const GLSL_NOISE = "float hh(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); } float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); } float fb(vec2 p){ return nn(p)*0.5+nn(p*2.03+7.1)*0.25+nn(p*4.1+3.7)*0.125+nn(p*8.3)*0.0625; }\n";
  const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 }), groundU = { uTime: { value: 0 }, uWet: { value: 0 }, uSurf: { value: 0.06 }, uBlow: { value: new THREE.Vector4(1, 0, 0, 0) }, uLying: window.FrostSnow.U.uLying, uFoot: { value: null }, uIsle: { value: new THREE.Vector2() } };
  tmat.onBeforeCompile = q => {
    Object.assign(q.uniforms, groundU); q.vertexShader = "attribute vec4 aKind; varying vec4 vKind; varying vec3 vW, vNw; varying float vNy;\n" + q.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vKind = aKind; vW = position; vNy = normal.y; vNw = normal;");
    q.fragmentShader = "uniform float uTime, uWet, uLying, uSurf; uniform sampler2D uFoot; uniform vec2 uIsle; uniform vec4 uBlow; varying vec4 vKind; varying vec3 vW, vNw; varying float vNy;\n" + GLSL_NOISE + `
      vec3 cobble(vec2 p, out vec2 r){ vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0; r = vec2(0.0); for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) { vec2 g = vec2(float(x),float(y)); float a = hh(i+g), b = hh(i+g+17.3); vec2 q = g+0.1+vec2(a,b)*0.8-f; vec2 e = q*vec2(0.8+0.45*b, 1.25-0.45*b); float d = dot(e,e)*(0.75+0.7*fract(a*7.7+b*3.1)); if (d<d1) { d2 = d1; d1 = d; id = fract(a*13.7+b*5.3); r = q; } else if (d<d2) d2 = d; } return vec3(sqrt(d1), sqrt(d2)-sqrt(d1), id); }
      // Wind-carved snow: long low ridges with a gentle side to the wind and a sharp lee, rippled in between.
      float carve(vec2 p){ vec2 q = vec2(dot(p, vec2(0.89,0.46)), dot(p, vec2(-0.46,0.89))); float s = q.x*1.15 + nn(q*vec2(0.5,0.75))*1.7 + nn(q*vec2(1.3,2.4))*0.35, a = 0.5+0.5*sin(s*6.283 + 0.9*sin(s*6.283)); return a*smoothstep(0.25,0.7,nn(q*vec2(0.4,0.3)+5.0))*0.05 + (0.5+0.5*sin(q.x*26.0 + nn(q*vec2(1.6,2.6))*9.0))*0.0045; }
      // Broken rock: a coarse net of cracks, a finer one inside it, and grit.
      float hN(vec2 p, vec4 k){ return fb(p*7.0)*(k.x*0.012+k.z*0.07+k.w*0.03+k.y*0.02) + (fb(vec2(p.x*0.9,p.y*2.6))*0.08 + carve(p))*k.x + nn(p*15.0)*0.02*k.w; }
      vec3 gN = vec3(0.0); float gRough = 0.93, gSky = 1.0, gFoot = 1.0;\n` + q.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        { vec4 k = max(vKind, vec4(0.0)); float seen = dot(k, vec4(1.0)); if (seen > 0.05) k /= seen; else { k = vec4(0.0,1.0,0.0,0.0); seen = 1.0; } gSky = clamp(seen, 0.12, 1.0); /* at the edge of a tiny triangle the values can run far past those of its corners */ gFoot = mix(1.0, texture2D(uFoot, vW.xz*uIsle).r, smoothstep(-0.3, 0.0, vW.y)); float dist = vViewPosition.z; vec2 p = vW.xz; float fw = max(length(dFdx(p)), length(dFdy(p))), near = smoothstep(26.0, 5.0, dist), mid = smoothstep(90.0, 20.0, dist); float big = fb(p*0.7), fine = fb(p*7.0);
          float steep = smoothstep(0.86, 0.62, vNy)*smoothstep(-0.5, -0.08, vW.y); k.w += (k.y + k.z*0.7)*steep; k.y *= 1.0-steep; k.z *= 1.0-steep*0.7; // no shingle or moss on a cliff
          k.y *= smoothstep(-0.12, 0.12, k.y*2.0-0.75+(big-0.45)*1.2);
          vec3 col = diffuseColor.rgb * (0.8 + big*0.42);
          // fresh snow: first in the hollows and in patches, then nearly everywhere that is flat and above the tide
          float lie = smoothstep(0.0, 0.2, uLying*1.15 - 0.42 + (big-0.45)*1.5 + (fine-0.45)*0.4 - (1.0-vNy)*1.3) * smoothstep(0.1, 0.34, vW.y + (big-0.45)*0.3) * smoothstep(0.03, 0.12, uLying);
          k *= 1.0-lie; k.x += lie; col = mix(col, vec3(0.5,0.56,0.635)*(0.86+big*0.28), lie);
          if (k.y > 0.02 && near > 0.01) { vec2 ra, rb; float s1 = 1.0-smoothstep(0.2,0.75,fw*13.0), s2 = 1.0-smoothstep(0.2,0.75,fw*34.0); vec3 a = cobble(p*13.0, ra), b = cobble(p*34.0+3.0, rb); float g1 = smoothstep(0.0,0.3,a.y)*smoothstep(0.78,0.42,a.x), g2 = smoothstep(0.0,0.3,b.y)*smoothstep(0.8,0.4,b.x), sel = smoothstep(0.5,0.6,nn(p*2.3)*0.7+a.z*0.4-0.02)*smoothstep(0.8,0.6,a.x); float gap = mix(mix(1.0,g2,s2), mix(1.0,g1,s1), sel), id = mix(b.z, a.z, sel);
            vec3 tint = mix(vec3(0.66,0.66,0.7), vec3(1.28,1.25,1.2), id); tint = mix(tint, vec3(1.15,0.86,0.7), step(0.9,id)); tint = mix(tint, vec3(1.6), step(0.965, fract(id*7.3))); float speck = 0.88+0.24*nn(p*70.0); col = mix(col, col*tint*speck*(0.36+0.64*gap), k.y*near); vec2 tilt = mix(-rb*s2, -ra*s1, sel); gN += vec3(tilt.x, 0.0, tilt.y)*1.05*k.y*near; }
          col = mix(col, col*(0.72+fine*0.62), (k.z*0.9+k.w*0.7)*mid);
          if (k.w > 0.02) { // broken rock: tilted faces with cracks between them, big ones and small ones, seen from whichever side they face
            vec3 an = abs(vNw); vec2 rq; vec3 tu, tv; if (an.y > max(an.x, an.z)*0.9) { rq = p; tu = vec3(1.0,0.0,0.0); tv = vec3(0.0,0.0,1.0); } else if (an.x > an.z) { rq = vec2(p.y, vW.y*0.72); tu = vec3(0.0,0.0,1.0); tv = vec3(0.0,0.72,0.0); } else { rq = vec2(p.x, vW.y*0.72); tu = vec3(1.0,0.0,0.0); tv = vec3(0.0,0.72,0.0); }
            rq += vec2(nn(rq*1.4), nn(rq*1.4+9.0))*0.55; rq = vec2(rq.x*1.25+rq.y*0.35, rq.y*0.8); vec2 ra, rb; vec3 a = cobble(rq*1.25, ra), b = cobble(rq*4.1+7.0, rb); float s1 = 1.0-smoothstep(0.2,0.8,fw*1.6), s2 = 1.0-smoothstep(0.2,0.8,fw*5.0);
            vec2 ta = (vec2(fract(a.z*13.7), fract(a.z*31.3))-0.5)*0.95*s1, tb = (vec2(fract(b.z*17.1), fract(b.z*41.9))-0.5)*0.75*s2, tt = ta + tb; float ca = (1.0-smoothstep(0.0,0.06,a.y+(nn(rq*9.0)-0.5)*0.05))*s1*smoothstep(0.35,0.65,nn(rq*0.8+3.0)), cb = (1.0-smoothstep(0.0,0.1,b.y))*s2*smoothstep(0.4,0.6,nn(rq*2.0+8.0));
            float st = fb(vec2(vW.y*5.0+big*2.0, (p.x+p.y)*0.35)), lich = smoothstep(0.62,0.78,nn(p*5.0+2.0)*0.6+nn(p*17.0)*0.4)*smoothstep(0.6,0.85,vNy);
            vec3 rk = col*(0.74+st*0.55)*(0.84+0.3*a.z)*(0.88+0.24*b.z)*(1.0-ca*0.42)*(1.0-cb*0.25); rk = mix(rk, vec3(0.30,0.21,0.06), lich*near*0.35); col = mix(col, rk, k.w*mid); gN += (tu*tt.x + tv*tt.y)*k.w*mid; }
          if (k.z > 0.02) { float tuft = fb(p*22.0); col = mix(col, col*mix(vec3(0.62,0.7,0.55), vec3(1.2,1.15,0.9), tuft), k.z*near*0.85); }
          col = mix(col, col*vec3(0.80,0.72,0.74), k.z); col = mix(col, col*vec3(0.74,0.75,0.77), k.x*(1.0-lie)); // moss is olive, and snow keeps enough shade to show its shape
          if (k.x > 0.02) { float drift = fb(vec2(p.x*0.9, p.y*2.6)); col = mix(col, col*mix(vec3(0.82,0.89,1.0), vec3(1.02), drift*1.3), k.x*0.7); vec2 sc = floor(p*95.0); float sp = step(0.9965, hh(sc)) * near; vec3 vd = normalize(vViewPosition); col += sp*k.x*1.1*step(0.55, fract(dot(vd, vec3(17.0,31.0,13.0))*2.0+hh(sc+9.0))); }
          gN *= smoothstep(-1.1, -0.1, vW.y)*0.8+0.2; float e = 0.018 + fw, h0 = hN(p,k); gN += vec3(h0-hN(p+vec2(e,0.0),k), 0.0, h0-hN(p+vec2(0.0,e),k))/e*mid;
          // loose snow snaking over the ground in a strong wind
          if (uBlow.z > 0.01) { vec2 bq = vec2(dot(p,uBlow.xy)-uBlow.w, dot(p,vec2(-uBlow.y,uBlow.x))); bq.y += (nn(bq*vec2(0.16,0.3))-0.5)*2.2; float bs = nn(bq*vec2(0.42,3.1))*0.6 + nn(bq*vec2(1.1,8.7)+4.0)*0.4; bs = smoothstep(0.52,0.82,bs)*smoothstep(0.3,0.62,nn(bq*vec2(0.11,0.2)+9.0)); float bl = bs*uBlow.z*smoothstep(0.04,0.2,vW.y)*smoothstep(0.75,0.93,vNy); col = mix(col, vec3(0.56,0.62,0.69), bl*0.62); gN *= 1.0-bl*0.7; }
          float pud = smoothstep(0.56,0.7,fb(p*0.9+3.0)*1.15)*smoothstep(0.93,0.985,vNy)*(1.0-k.x)*uWet*smoothstep(0.5,1.0,uWet); col *= 1.0-(1.0-k.x)*uWet*0.3-pud*0.25; gN *= 1.0-pud*0.92; // standing water after rain
          float wet = smoothstep(0.17+uSurf*0.5, 0.02, vW.y + (nn(p*2.0+uTime*0.12)-0.5)*0.09) * (1.0-k.x); col *= 1.0-wet*0.48; float under = smoothstep(0.0, -0.09, vW.y); // under the surface: no gloss, less red with depth, and light webbed by the waves
          if (under > 0.0) { vec2 q1 = p*1.7 + vec2(uTime*0.21, uTime*0.13), q2 = p*2.3 - vec2(uTime*0.17, -uTime*0.19); float web = pow(1.0 - abs(nn(q1 + nn(q2)*1.3)*2.0 - 1.0), 7.0) + pow(1.0 - abs(nn(q2*1.4 + 7.0)*2.0 - 1.0), 9.0)*0.6; col *= mix(vec3(1.0), exp(vW.y*vec3(1.5, 0.5, 0.42)), under) * (1.0 + under*web*1.5*exp(vW.y*1.6)); }
          gRough = mix(mix(mix(0.93, 0.7, k.x), 0.36, max(wet, uWet*(1.0-k.x)*0.75)), 1.0, under); gRough = mix(gRough, 0.12, pud); diffuseColor.rgb = col * mix(1.0, gSky, 0.3); }`)
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= gSky*gFoot; reflectedLight.directDiffuse *= mix(1.0, gFoot, 0.45);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(gN, 0.0)).xyz);");
  };
  // The ground is cut into chunks of 16 tiles with two levels of detail: every vertex near the camera, every second one further off.
  // Skirts hang from the edges so no gap shows where the two meet. The fine version of a chunk is made when somebody first comes near it.
  const CS = 16, chunks = [], indexOf = {}, skySeen = window.FrostGround.hollows(hv, VW, VH, R), contact = window.FrostGround.contacts({ W, H, groundAt, low: lowPower }); groundU.uFoot.value = contact.tex; groundU.uIsle.value.set(1 / W, 1 / H);
  function gridIndex(nx, nz) {
    const k = nx + "," + nz; if (indexOf[k]) return indexOf[k]; const ix = [], row = nx + 1, base = row * (nz + 1), ring = [];
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const a = z * row + x, b = a + 1, e = a + row, f = e + 1; if ((x + z) & 1) ix.push(a, e, b, b, e, f); else ix.push(a, e, f, a, f, b); }
    for (let x = 0; x < nx; x++) ring.push(x); for (let z = 0; z < nz; z++) ring.push(z * row + nx); for (let x = nx; x > 0; x--) ring.push(nz * row + x); for (let z = nz; z > 0; z--) ring.push(z * row);
    for (let i = 0; i < ring.length; i++) { const n = (i + 1) % ring.length, a = ring[i], b = ring[n], e = base + i, f = base + n; ix.push(a, b, e, b, f, e); }
    const A = new (base + ring.length > 65535 ? Uint32Array : Uint16Array)(ix); return indexOf[k] = { attr: new THREE.BufferAttribute(A, 1), ring, base };
  }
  function buildChunk(q, step) {
    const nx = q.w * R / step, nz = q.h * R / step, I = gridIndex(nx, nz), n = I.base + I.ring.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3), D4 = new Float32Array(n * 4); let k = 0, hi = -9, lo = 9;
    const at = (i, j) => hv[Math.max(0, Math.min(VH - 1, j)) * VW + Math.max(0, Math.min(VW - 1, i))], i0 = q.x * R, j0 = q.z * R;
    for (let z = 0; z <= nz; z++) for (let x = 0; x <= nx; x++, k++) {
      const i = i0 + x * step, j = j0 + z * step, h = at(i, j), gx = (at(i + step, j) - at(i - step, j)) * R / (2 * step), gz = (at(i, j + step) - at(i, j - step)) * R / (2 * step), l = 1 / Math.sqrt(gx * gx + gz * gz + 1), wx = i / R, wz = j / R;
      P[k * 3] = wx; P[k * 3 + 1] = h; P[k * 3 + 2] = wz; N[k * 3] = -gx * l; N[k * 3 + 1] = l; N[k * 3 + 2] = -gz * l; hi = Math.max(hi, h); lo = Math.min(lo, h);
      groundTint(wx, wz, h, l, vtile[j * VW + i]); K[k * 3] = c.r; K[k * 3 + 1] = c.g; K[k * 3 + 2] = c.b; { const sees = skySeen[j * VW + i] / Math.max(0.001, kd[0] + kd[1] + kd[2] + kd[3]); for (let m = 0; m < 4; m++) D4[k * 4 + m] = kd[m] * sees; } // the four kinds add up to how much sky this spot sees
    }
    for (const v of I.ring) { for (let m = 0; m < 3; m++) { P[k * 3 + m] = P[v * 3 + m]; N[k * 3 + m] = N[v * 3 + m]; K[k * 3 + m] = K[v * 3 + m]; } P[k * 3 + 1] -= 0.5; for (let m = 0; m < 4; m++) D4[k * 4 + m] = D4[v * 4 + m]; k++; }
    const g = new THREE.BufferGeometry(); g.setIndex(I.attr); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("color", new THREE.BufferAttribute(K, 3)); g.setAttribute("aKind", new THREE.BufferAttribute(D4, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.x + q.w / 2, (hi + lo) / 2, q.z + q.h / 2), Math.hypot(q.w / 2, q.h / 2, (hi - lo) / 2 + 0.5));
    const o = new THREE.Mesh(g, tmat); o.receiveShadow = true; o.castShadow = hi > 0.4; o.matrixAutoUpdate = false; scene.add(o); return o;
  }
  for (let z = 0; z < H; z += CS) for (let x = 0; x < W; x += CS) { const q = { x, z, w: Math.min(CS, W - x), h: Math.min(CS, H - z), sea: true, fine: null, near: false }; for (let b = z; b < z + q.h; b++) for (let a = x; a < x + q.w; a++) if (!open[b * W + a]) q.sea = false; q.coarse = buildChunk(q, 2); chunks.push(q); }
  const NEAR = lowPower ? 15 : 22;
  function updateGround(all) { // which chunks are drawn fine; at most one new one is made per picture
    const cx = camera.position.x, cz = camera.position.z, cy = camera.position.y; let want = null, wd = 1e9;
    for (const q of chunks) { if (q.sea) continue; const d = Math.hypot(Math.max(q.x - cx, 0, cx - q.x - q.w), Math.max(q.z - cz, 0, cz - q.z - q.h), Math.max(0, cy - 6)); q.near = d < NEAR + (q.near ? 3 : 0);
      if (q.near && !q.fine) { if (all) q.fine = buildChunk(q, 1); else if (d < wd) { wd = d; want = q; } } }
    if (want) want.fine = buildChunk(want, 1);
    for (const b of bands) { const d = Math.hypot(b.x - cx, b.z - cz) - 11; b.im.visible = cam.mode === "overview" ? b.far > 60 || !lowPower : d < b.far; }
    for (const q of chunks) { const f = q.near && !!q.fine; if (q.fine) q.fine.visible = f; q.coarse.visible = !f; }
  }
  // sea floor beyond the map
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ color: lin("#0c2230") }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, -2.6, H / 2); scene.add(floor);

  // ---------- sea ----------
  const hdata = new Uint8Array(VW * VH * 4);
  for (let k = 0; k < VW * VH; k++) { const v = Math.max(0, Math.min(255, Math.round((hv[k] + 1.5) / 2 * 255))); hdata[k * 4] = v; hdata[k * 4 + 1] = v; hdata[k * 4 + 2] = v; hdata[k * 4 + 3] = 255; }
  const htex = new THREE.DataTexture(hdata, VW, VH, THREE.RGBAFormat); htex.magFilter = THREE.LinearFilter; htex.minFilter = THREE.LinearFilter; htex.needsUpdate = true;
  const waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
    uSky: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uDeep: { value: lin("#0b2a3a") }, uShallow: { value: lin("#2f7a80") },
    uHeight: { value: htex }, uSize: { value: new THREE.Vector2(W, H) }, uCells: { value: new THREE.Vector2(VW, VH) }, uChop: { value: 1 }, uLight: { value: 1 }, uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uRoar: { value: 0 },
  }]);
  const theSea = AIR.sea({ W, H, groundAt: giantPlan ? (x, z) => giantPlan.solid(x, z, 0.12) ? 1 : groundAt(x, z) : groundAt, tile: tileCode }); Object.assign(waterU, theSea.u, { uCs: { value: AIR.shade } });
  const water = new THREE.Mesh(AIR.seaSheet(lowPower), new THREE.ShaderMaterial({
    uniforms: waterU, transparent: true, fog: true, depthWrite: false,
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      ${GLSL_NOISE} ${AIR.SEA}
      void main(){ vec4 wp = modelMatrix * vec4(position,1.0); wp.y += seaY(wp.xz)*smoothstep(150.0, 40.0, length(position.xz)); vWorld = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float uTime, uChop, uLight; uniform vec3 uSunDir, uSunCol, uSky, uHorizon, uDeep, uShallow; uniform sampler2D uHeight, uMirror; uniform mat4 uMirrorM; uniform float uMirrorOn; uniform vec2 uSize, uCells;
      varying vec3 vWorld;
      uniform float uRoar;
      ${GLSL_NOISE} ${AIR.SEA} ${AIR.SHADE}
      vec2 swellG(vec2 p){ vec2 d = uSwell.xy, s = vec2(-d.y, d.x), a = d, b = d*0.944+s*0.33, c = d*0.876-s*0.482, e = d*0.664+s*0.747; float t = uSeaT; return a*0.21*cos(dot(p,a)*0.5-t*1.7) + b*0.249*cos(dot(p,b)*0.83-t*2.2+1.3) + c*0.2286*cos(dot(p,c)*1.27-t*2.75+4.0) + e*0.21*cos(dot(p,e)*2.1-t*3.5); }
      vec2 g(vec2 p, vec2 d, float f, float a, float s){ float ph = dot(p,d)*f + uTime*s; return d * (a*f*cos(ph)); }
      void main(){
        vec2 p = vWorld.xz;
        vec2 dw = vec2(uTime*0.35, uTime*0.22); float e1 = 0.06; float w0 = fb(p*1.3+dw)+fb(p*3.7-dw*1.4)*0.4; vec2 rip = vec2(fb((p+vec2(e1,0.0))*1.3+dw)+fb((p+vec2(e1,0.0))*3.7-dw*1.4)*0.4-w0, fb((p+vec2(0.0,e1))*1.3+dw)+fb((p+vec2(0.0,e1))*3.7-dw*1.4)*0.4-w0)/e1;
        vec2 gr = rip*0.16 + g(p, normalize(vec2(1.0,0.35)), 1.1, 0.05, 1.3) + g(p, normalize(vec2(-0.4,1.0)), 1.9, 0.03, 1.9)
                + g(p, normalize(vec2(0.8,-0.6)), 3.7, 0.012, 2.6) + g(p, normalize(vec2(-0.9,-0.2)), 6.1, 0.008, 3.4) + g(p, normalize(vec2(0.2,0.9)), 11.0, 0.004, 4.1);
        float far = 1.0 / (1.0 + length(cameraPosition - vWorld) * 0.05);
        vec4 sh = shoreAt(p), bk = vec4(0.0); vec2 sg = swellG(p)*uSwell.z*smoothstep(0.3,4.5,sh.x)*min(1.0, far*2.2); // the big slow shape of the water, then waves that feel the bottom
        if (sh.x < 5.5) { bk = breaker(p, sh); float e2 = 0.07; vec2 bg = (vec2(breaker(p+vec2(e2,0.0), shoreAt(p+vec2(e2,0.0))).x, breaker(p+vec2(0.0,e2), shoreAt(p+vec2(0.0,e2))).x) - bk.x)/e2; sg += clamp(bg, -2.0, 2.0)*min(1.0, far*2.0); }
        vec3 n = normalize(vec3(-gr.x*uChop*far - sg.x, 1.0, -gr.y*uChop*far - sg.y));
        vec2 uv = p / uSize;
        float h = -4.0;
        if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) h = texture2D(uHeight, (uv * (uCells - 1.0) + 0.5) / uCells).r * 2.0 - 1.5; // only the shallows need detail
        float depth = clamp(vWorld.y - h, 0.0, 4.0);
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 base = mix(uShallow, uDeep, smoothstep(0.05, 1.4, depth)) * uLight; base += vec3(0.05,0.2,0.19)*uLight*pow(max(dot(-V, uSunDir),0.0),3.0)*clamp(w0*1.6-0.6,0.0,1.0)*0.6; base += vec3(0.03,0.16,0.15)*uLight*smoothstep(0.05,0.4,bk.x)*(0.35+0.65*max(0.0,dot(-V,uSunDir))); // light comes through a wave that stands up
        float csh = csShade(p); base *= 0.6+0.4*csh;
        vec3 Rv = reflect(-V, n);
        vec3 refl = mix(uHorizon, uSky, clamp(Rv.y * 2.5, 0.0, 1.0));
        if (uMirrorOn > 0.5) { vec4 c = uMirrorM * vec4(vWorld.x, 0.0, vWorld.z, 1.0); vec2 m = c.xy/c.w + n.xz*vec2(0.10, 0.16); refl = min(texture2D(uMirror, clamp(m, 0.003, 0.997)).rgb, vec3(12.0)); }
        vec3 col = mix(base, refl, clamp(fres * 0.9 + uMirrorOn*0.05, 0.0, 1.0));
        float spec = pow(max(dot(reflect(-uSunDir, n), V), 0.0), 220.0) * 3.0 + pow(max(dot(reflect(-uSunDir, n), V), 0.0), 18.0) * 0.12;
        col += uSunCol * spec * csh;
        float shore = smoothstep(0.32, 0.0, depth);
        float swash = 0.5 + 0.5*sin(uTime*0.75 + nn(p*0.35)*7.0); float lace = fb(p*5.0 + vec2(uTime*0.12, -uTime*0.09)); float foam = smoothstep(0.5, 0.68, lace + shore*0.13*swash) * smoothstep(0.42, 0.02, depth) + smoothstep(0.09+0.05*swash, 0.0, depth)*smoothstep(0.34, 0.66, fb(p*7.0 - vec2(uTime*0.1, uTime*0.14)) + 0.16*swash)*0.85; foam += smoothstep(0.7, 0.86, w0*0.68 + (uChop-1.2)*0.1) * smoothstep(0.35,0.7,lace) * 0.4 * smoothstep(0.6, 1.4, depth);
        // white water: the lip of a breaking wave, the churn behind it, and the lace it leaves
        float brk = smoothstep(0.06, 0.2, bk.z)*smoothstep(4.2, 1.6, sh.x), wr = nn(p*2.1+vec2(uTime*0.13,0.0)), n1 = nn(p*3.1+wr*1.9), n2 = nn(p*7.3+n1*1.7+5.0), rid = (1.0-abs(n1*2.0-1.0))*0.6 + (1.0-abs(n2*2.0-1.0))*0.4;
        float dens = brk*(smoothstep(0.015,0.06,bk.y)*exp(-bk.y*4.6)*1.25*(0.7+0.6*nn(p*1.3+bk.w)) + 0.24*exp(-bk.y*1.6)) , net = smoothstep(1.02-dens, 1.22-dens*0.9, rid*0.92 + (lace-0.45)*0.35); foam = max(foam, net*1.25*smoothstep(0.02,0.12,dens));
        float cap = swellAt(p); foam += uRoar*smoothstep(0.35,0.95,cap+(nn(p*0.23+vec2(uTime*0.05))-0.5)*1.1)*smoothstep(0.44,0.66,fb(p*vec2(2.1)-uSwell.xy*uTime*0.5))*smoothstep(2.0,5.0,sh.x);
        foam *= 0.35 + 0.65*smoothstep(0.32, 0.6, fb(p*12.0 + vec2(uTime*0.15, -uTime*0.11)) + brk*0.12);
        col = mix(col, vec3(0.86, 0.9, 0.93) * uLight, clamp(foam * 0.75, 0.0, 1.0));
        float alpha = mix(0.5, 0.97, smoothstep(0.0, 0.9, depth));
        gl_FragColor = vec4(col, clamp(max(alpha, foam * 0.85) + fres*0.3, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        #include <fog_fragment>
      }`,
  }));
  water.frustumCulled = false; water.renderOrder = 2;
  scene.add(water);

  // The world a second time, seen from under the water: what the sea reflects.
  const mirror = post && !lowPower ? { rt: null, cam: new THREE.PerspectiveCamera(), on: true, n: 0, partly: [], hide: [water, floor] } : null;
  // How far each tile is from water: far from the shore the reflection is redrawn less often.
  const shoreFar = new Float32Array(W * H); for (let i = 0; i < W * H; i++) shoreFar[i] = "DSX".includes(tileCode(i % W, (i / W) | 0)) ? 0 : 99;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x) shoreFar[i] = Math.min(shoreFar[i], shoreFar[i - 1] + 1); if (y) shoreFar[i] = Math.min(shoreFar[i], shoreFar[i - W] + 1); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (x < W - 1) shoreFar[i] = Math.min(shoreFar[i], shoreFar[i + 1] + 1); if (y < H - 1) shoreFar[i] = Math.min(shoreFar[i], shoreFar[i + W] + 1); }
  const mPlane = new THREE.Plane(), mClip = new THREE.Vector4(), mQ = new THREE.Vector4(), mRot = new THREE.Matrix4(), mF = new THREE.Vector3(), MIRROR_Y = new THREE.Vector3(0, 1, 0), ORIGIN = new THREE.Vector3();
  function drawMirror() {
    const use = mirror && mirror.on && mirror.rt && cam.mode !== "overview" && camera.position.y < 14; waterU.uMirrorOn.value = use ? 1 : 0; if (!use) { if (mirror) mirror.n = 0; return false; }
    const cx = Math.floor(camera.position.x), cz = Math.floor(camera.position.z), far = cx < 0 || cz < 0 || cx >= W || cz >= H ? 0 : shoreFar[cz * W + cx]; if (mirror.n++ % (far > 9 ? 4 : far > 4 ? 2 : 1)) return false; // the last picture and its matrix still belong together
    const v = mirror.cam; camera.updateMatrixWorld(); mRot.extractRotation(camera.matrixWorld);
    v.position.copy(camera.position); v.position.y *= -1; mF.set(0, 0, -1).applyMatrix4(mRot).add(camera.position); mF.y *= -1; v.up.set(0, 1, 0).applyMatrix4(mRot); v.up.y *= -1; v.lookAt(mF); v.near = camera.near; v.far = camera.far; v.updateMatrixWorld(); v.projectionMatrix.copy(camera.projectionMatrix);
    waterU.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // Cut everything below the surface away with a slanted near plane.
    mPlane.setFromNormalAndCoplanarPoint(MIRROR_Y, ORIGIN).applyMatrix4(v.matrixWorldInverse); mClip.set(mPlane.normal.x, mPlane.normal.y, mPlane.normal.z, mPlane.constant); const P = v.projectionMatrix.elements;
    mQ.set((Math.sign(mClip.x) + P[8]) / P[0], (Math.sign(mClip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); mClip.multiplyScalar(2 / mClip.dot(mQ)); P[2] = mClip.x; P[6] = mClip.y; P[10] = mClip.z + 1 - 0.003; P[14] = mClip.w;
    const hid = mirror.hide.filter(o => o.visible); for (const [, m] of models) if (m.twin && m.twin.root.visible) hid.push(m.root, m.twin.root); // someone looking at itself already has a reflection of its own
    hid.forEach(o => { o.visible = false; }); for (const [im, near] of mirror.partly) im.count = near; const so = stars.material.opacity; stars.material.opacity = so * 0.35; renderer.setRenderTarget(mirror.rt); renderer.clear(); renderer.render(scene, v); renderer.setRenderTarget(null); for (const [im, , all] of mirror.partly) im.count = all; stars.material.opacity = so; hid.forEach(o => { o.visible = true; }); return true;
  }

  // ---------- sky, stars, aurora, clouds ----------
  const skyU = { uTime: { value: 0 }, uCover: { value: 0.3 }, uDrift: { value: new THREE.Vector2() }, uCloud: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() } };
  // Real clouds where the machine can manage them; otherwise a flat painted layer.
  const heaven = post ? AIR.clouds(renderer, lowPower) : null; Object.assign(skyU, { uAmb: { value: new THREE.Color() }, uSunK: { value: 1 }, uFlash: { value: 0 } }, heaven ? heaven.sky : {});
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, defines: heaven ? { DEEP: 1 } : {}, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uTop, uHorizon, uSunDir, uSunCol, uCloud; uniform float uTime, uCover; uniform vec2 uDrift; varying vec3 vDir;
      #ifdef DEEP
      uniform vec3 uAmb; uniform float uSunK, uFlash; ${heaven ? heaven.GLSL : ""}
      #endif
      ${GLSL_NOISE} float cl(vec2 p){ float s = 0.0, a = 0.5; for (int i=0;i<5;i++){ s += a*nn(p); p = p*2.07+vec2(uTime*0.006,1.7); a *= 0.52; } return s; }
      void main(){ vec3 d = normalize(vDir); float y = d.y;
        vec3 col = mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.5));
        if (y < 0.0) col = uHorizon * 0.92;
        float s = max(dot(d, uSunDir), 0.0);
        col = mix(col, uHorizon*1.06, exp(-max(y,0.0)*9.0)*0.7); vec3 glow = uSunCol * (smoothstep(0.99985, 0.99994, s) * 40.0 + pow(s, 2600.0) * 3.0 + pow(s, 260.0)*0.45 + pow(s, 40.0)*0.22 + pow(s, 10.0) * 0.15 + pow(s, 3.0) * 0.07);
        #ifdef DEEP
        if (y > 0.0) { vec4 m = cloudMap(d); float ph = 0.62 + 0.7*pow(s,3.0) + 1.5*pow(s,14.0) + 0.22*pow(max(-dot(d,uSunDir),0.0),2.0), thin = smoothstep(0.0, 0.07, y); vec2 wp = d.xz*2.3/(y+0.06) + uOffW; float wn = fb(wp*1.9)*0.65 + fb(wp*6.7+3.0)*0.35; // ragged wisps, finer than the map
          m.xyz *= thin*mix(1.0, smoothstep(-0.12, 0.3, m.z - wn*(1.0-m.z)*1.25), smoothstep(0.03,0.2,y)); col += glow*(1.0-m.z)*(1.0-m.z*0.5); // the side towards the sun is lit through, and the edges burn
          vec3 cc = uSunCol*uSunK*m.x*ph + uAmb*m.y*(1.0+uFlash*3.0); col = col*(1.0-m.z) + mix(uHorizon*m.z, cc, m.w); } else col += glow;
        #else
        if (y > 0.015) { vec2 p = d.xz/(y+0.16)*1.25 + uDrift; float n = cl(p), th = 0.72-uCover*0.5, a = smoothstep(th, th+0.2, n); float toSun = cl(p + normalize(uSunDir.xz+0.001)*0.16); float lit = clamp(0.55 + (n-toSun)*2.6, 0.0, 1.3); vec3 cc = uCloud*(0.5+lit*0.75) + uSunCol*pow(s,5.0)*(0.25+0.6*(1.0-a)); float thin = smoothstep(0.015, 0.16, y); col += glow*(1.0-a*0.93); col = mix(col, cc, a*thin*0.94); } else col += glow;
        #endif
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
  }));
  sky.renderOrder = -10; scene.add(sky);
  const starGeo = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 1800; i++) { const u = Math.random(), v = Math.random() * 0.95 + 0.05; const th = u * Math.PI * 2, ph = Math.acos(1 - v); sp.push(Math.sin(ph) * Math.cos(th) * 450, Math.cos(ph) * 450, Math.sin(ph) * Math.sin(th) * 450); }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  if (heaven) stars.material.onBeforeCompile = q => { Object.assign(q.uniforms, heaven.sky); q.vertexShader = "varying vec3 vD;\n" + q.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vD = position;"); q.fragmentShader = "varying vec3 vD;\n" + heaven.GLSL + q.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.a *= pow(1.0-cloudMap(normalize(vD)).z, 2.0);"); }; // stars show in the gaps
  scene.add(stars);
  const auroraU = Object.assign({ uTime: { value: 0 }, uStrength: { value: 0 } }, heaven ? heaven.sky : {});
  const aurora = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(420, 90, 120, 1), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setZ(k, Math.sin(x * 0.012 + i * 2) * 40 + Math.sin(x * 0.031 + i) * 12); }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: auroraU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `varying vec2 vUv; varying vec3 vD; void main(){ vUv = uv; vD = (modelMatrix*vec4(position,1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime, uStrength; varying vec2 vUv; varying vec3 vD; ${heaven ? heaven.GLSL : ""}
        void main(){ float x = vUv.x, y = vUv.y;
          float bands = 0.5 + 0.5 * sin(x * 60.0 + uTime * 0.6 + sin(x * 17.0 + uTime * 0.25) * 3.0);
          bands *= 0.6 + 0.4 * sin(x * 9.0 - uTime * 0.4);
          float fade = smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.3, y) * smoothstep(0.0, 0.1, x) * smoothstep(1.0, 0.9, x);
          vec3 col = mix(vec3(0.15, 1.0, 0.5), vec3(0.8, 0.3, 0.95), smoothstep(0.45, 1.0, y));
          ${heaven ? "fade *= 1.0-cloudMap(normalize(vD)).z*0.92;" : ""} gl_FragColor = vec4(col * bands * fade * uStrength, 1.0); }`,
    }));
    m.position.set(0, 110 + i * 14, 0); m.rotation.y = i * 0.3;
    aurora.add(m);
  }
  scene.add(aurora);
  // clouds: a procedural layer that thickens with the weather
  const cloudU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uCover: { value: 0.3 }, uCol: { value: new THREE.Color(1, 1, 1) }, uWind: { value: new THREE.Vector2(1, 0) } }]);
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShaderMaterial({
    uniforms: cloudU, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    vertexShader: `#include <fog_pars_vertex>
      varying vec2 vP; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vP = wp.xz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime, uCover; uniform vec3 uCol; uniform vec2 uWind; varying vec2 vP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n(p); p *= 2.02; a *= 0.5; } return s; }
      void main(){ vec2 p = vP * 0.018 + uWind * uTime * 0.004;
        float d = fbm(p) ; float a = smoothstep(1.0 - uCover, 1.15 - uCover * 0.6, d);
        float edge = length(vP - vec2(${(W / 2).toFixed(1)}, ${(H / 2).toFixed(1)})) / 450.0;
        gl_FragColor = vec4(uCol * (0.85 + 0.25 * d), a * 0.85 * smoothstep(1.0, 0.6, edge));
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        #include <fog_fragment>
      }`,
  }));
  clouds.rotation.x = Math.PI / 2; clouds.position.set(W / 2, 34, H / 2); clouds.renderOrder = 3; clouds.visible = false; // the sky dome draws the clouds now; kept for the colour math below

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0xcfe2f0, 0x4a4438, 0.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 120;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);
  // The same sun again, for its second shadow map: wide, and redrawn only every few pictures. weather.js teaches the materials to use the near map where it reaches and this one beyond.
  const wide = new THREE.DirectionalLight(0x000000, 0); wide.castShadow = true; wide.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048); wide.shadow.autoUpdate = false; wide.shadow.bias = -0.0006; scene.add(wide); scene.add(wide.target); let wideN = 0, wideAt = { x: -99, z: 0 }, wideSpan = 0; const shDir = new THREE.Vector3();
  const shX = new THREE.Vector3(), shY = new THREE.Vector3(), shUp = new THREE.Vector3(0, 1, 0);
  // Points a shadow camera at (x, z). It moves in whole texels, so the edges of shadows do not crawl when the camera does.
  function aimShadow(l, x, z, span, dir, away) {
    const c = l.shadow.camera, px = 2 * span / l.shadow.mapSize.x; if (c.right !== span || c.far !== away * 2) { c.left = -span; c.right = span; c.top = span; c.bottom = -span; c.near = 1; c.far = away * 2; c.updateProjectionMatrix(); }
    shX.crossVectors(shUp, dir).normalize(); shY.crossVectors(dir, shX); const t = l.target.position.set(x, 0, z), u = t.dot(shX), v = t.dot(shY); t.addScaledVector(shX, Math.round(u / px) * px - u).addScaledVector(shY, Math.round(v / px) * px - v);
    l.position.copy(t).addScaledVector(dir, away); l.shadow.normalBias = px * 2.4; l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }

  // ---------- shared materials ----------
  const M = {};
  const std = (k, hex, o) => (M[k] = new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.8, metalness: 0 }, o || {})));
  std("wood", "#7d5a3c"); std("darkwood", "#5a3d28"); std("metal", "#7c8580", { metalness: 0.45, roughness: 0.55 }); std("steel", "#a9b0b3", { metalness: 0.6, roughness: 0.35 });
  std("wall", "#6e7a72", { metalness: 0.3, roughness: 0.6 }); std("roof", "#8c3a2b", { roughness: 0.7, transparent: true }); std("stone", "#5f5a55", { roughness: 0.95 });
  std("darkstone", "#3e3a37", { roughness: 0.95 }); std("snowblock", "#eef4f8", { roughness: 0.6 }); std("panel", "#1b2c4a", { metalness: 0.5, roughness: 0.25 });
  std("white", "#e8ecee", { roughness: 0.5 }); std("board", "#1f6b45", { roughness: 0.5 }); std("kelp", "#3b4219", { roughness: 0.7, side: THREE.DoubleSide });
  std("rust", "#7a4a33", { metalness: 0.3 }); std("glass", "#9fd8ff", { emissive: lin("#ffcf7a"), emissiveIntensity: 0.0, roughness: 0.2 });
  M.glow = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: lin("#ff7a2a"), emissiveIntensity: 2.2 });
  M.screen = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.3 });
  M.flame = new THREE.MeshBasicMaterial({ color: lin("#ffb347"), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  // Grain for the plain materials, and snow that settles on all of them.
  const SN = window.FrostSnow, FW = window.FrostWildlife, uLying = SN.U.uLying;
  for (const [k, g] of [["wood", "wood"], ["darkwood", "wood"], ["metal", "metal"], ["steel", "metal"], ["stone", "stone"], ["darkstone", "stone"], ["panel", ""], ["white", "paint"], ["rust", "metal"], ["snowblock", ""]]) SN.wrap(M[k], g);
  if (window.FrostMonuments && FrostMonuments.stone) SN.wrap(FrostMonuments.stone, "");
  function box(w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = m.receiveShadow = true; return m; }
  function cyl(rt, rb, h, mat, x, y, z, seg) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = m.receiveShadow = true; return m; }

  // ---------- structures ----------
  const animated = []; // {obj, fn(t, dt)}
  const sunDir = new THREE.Vector3(0, 1, 0); let nightK = 0, unease = 0, cloudGo = 0, beat = 0;
  const ST = {};
  const at = (x, y) => new THREE.Vector3(x + 0.5, groundAt(x + 0.5, y + 0.5), y + 0.5);
  function addAt(g, x, y, rot) { g.position.copy(at(x, y)); if (rot) g.rotation.y = rot; scene.add(g); return g; }
  // The research station: walls, roof, what is inside, and the snow on top of it.
  const stTiles = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (S.grid[y][x] === "H" || S.grid[y][x] === "F") stTiles.push([x, y]);
  const station = stTiles.length ? FrostStation.build({ S, D, tiles: stTiles, base: 0.34, M, scene, puff: FW.puffTex, low: lowPower }) : null, stationBox = station ? station.box : { x0: 0, y0: 0, x1: 0, y1: 0 }, roof = station && station.roof;
  if (station) { FP.dry.copy(SN.U.uDry.value); const b = stationBox; for (const [x, y] of [[b.x0 + 2, b.y0], [b.x1 - 3, b.y0], [b.x0, b.y0 + 3], [b.x1 - 1, b.y0 + 3]]) if (S.grid[y] && S.grid[y][x] === "H") { const side = x === b.x0 || x === b.x1 - 1; station.group.add(box(side ? 1.03 : 0.5, 0.32, side ? 0.5 : 1.03, M.glass, x + 0.5, 1.2, y + 0.5)); station.group.add(box(side ? 1.07 : 0.62, 0.05, side ? 0.62 : 1.07, M.darkwood, x + 0.5, 1.02, y + 0.5)); station.group.add(box(side ? 1.045 : 0.03, 0.32, side ? 0.03 : 1.045, M.darkwood, x + 0.5, 1.2, y + 0.5)); } }
  if (FM) { FM.ground = groundAt; FM.plain = !post; }
  function makeStruct(type, x, y, s) {
    if (FM && FM.has(type)) return FM.make(type, x, y, s, animated);
    const g = new THREE.Group();
    switch (type) {
      case "workbench": g.add(box(0.8, 0.07, 0.5, M.wood, 0, 0.42)); for (const [a, b] of [[-0.34, -0.2], [0.34, -0.2], [-0.34, 0.2], [0.34, 0.2]]) g.add(box(0.06, 0.4, 0.06, M.darkwood, a, 0.2, b)); g.add(box(0.2, 0.06, 0.1, M.steel, 0.15, 0.48, 0)); g.add(cyl(0.02, 0.02, 0.25, M.darkwood, -0.15, 0.47, 0.05)); break;
      case "electronics_bench": g.add(box(0.8, 0.07, 0.5, M.wood, 0, 0.42)); for (const [a, b] of [[-0.34, -0.2], [0.34, -0.2], [-0.34, 0.2], [0.34, 0.2]]) g.add(box(0.06, 0.4, 0.06, M.metal, a, 0.2, b));
        g.add(box(0.36, 0.02, 0.26, M.board, -0.1, 0.47, 0)); { const led = box(0.03, 0.03, 0.03, new THREE.MeshBasicMaterial({ color: 0x55ff88 }), 0.05, 0.5, 0.05); g.add(led); animated.push({ fn: t => { led.visible = Math.sin(t * 5 + x) > 0; } }); } break;
      case "furnace": { g.add(box(0.75, 0.75, 0.7, M.darkstone, 0, 0.375)); g.add(box(0.3, 0.22, 0.05, M.glow, 0, 0.3, 0.34)); g.add(cyl(0.08, 0.1, 0.6, M.stone, 0.18, 1.0, -0.15)); animated.push({ fn: t => { M.glow.emissiveIntensity = 1.8 + Math.sin(t * 7) * 0.3 + Math.sin(t * 13) * 0.2; } }); break; }
      case "campfire": {
        for (let i = 0; i < 5; i++) { const l = cyl(0.04, 0.05, 0.5, M.darkwood, 0, 0.07, 0); l.rotation.z = Math.PI / 2; l.rotation.y = i * 1.25; g.add(l); }
        for (let i = 0; i < 8; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07), M.stone); r.position.set(Math.cos(i * 0.8) * 0.3, 0.04, Math.sin(i * 0.8) * 0.3); g.add(r); }
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 8), M.flame); flame.position.y = 0.3; g.add(flame);
        const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 8), new THREE.MeshBasicMaterial({ color: lin("#fff1a8"), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); flame2.position.y = 0.25; g.add(flame2);
        const light = new THREE.PointLight(0xff9a40, 1.4, 6, 2); light.position.y = 0.6; g.add(light);
        animated.push({ fn: t => { const f = 1 + Math.sin(t * 11) * 0.1 + Math.sin(t * 17.3) * 0.08; flame.scale.set(1, f, 1); flame2.scale.set(1, 2 - f, 1); light.intensity = 1.2 * f * (S.sunElevation(S.clock.min) < 0.2 ? 1.6 : 0.6); } });
        break;
      }
      case "igloo": {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.snowblock); dome.castShadow = dome.receiveShadow = true; g.add(dome);
        for (let r = 0.2; r < 0.85; r += 0.2) { const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(0.85 * 0.85 - r * r) + 0.005, 0.008, 4, 32), M.white); ring.rotation.x = Math.PI / 2; ring.position.y = r; g.add(ring); }
        const tun = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 12, 1, false, 0, Math.PI), M.snowblock); tun.rotation.z = Math.PI / 2; tun.rotation.y = Math.PI / 2; tun.position.set(0, 0, 0.85); tun.castShadow = true; g.add(tun);
        g.add(box(0.36, 0.3, 0.05, new THREE.MeshBasicMaterial({ color: 0x1a1f24 }), 0, 0.14, 1.12));
        break;
      }
      case "pebble_nest": { const cols = ["#6d6a66", "#8a857e", "#4f4b48", "#a39e95", "#5b6e62", "#c9b896"]; for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2 * 2, r = 0.22 + (i % 2) * 0.12; const p = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), new THREE.MeshStandardMaterial({ color: lin(cols[i % cols.length]), roughness: 0.4 })); p.scale.y = 0.6; p.position.set(Math.cos(a) * r, 0.03 + (i % 3) * 0.02, Math.sin(a) * r); p.castShadow = true; g.add(p); } break; }
      case "wind_turbine": {
        g.add(cyl(0.06, 0.1, 3.6, M.white, 0, 1.8, 0)); const nac = box(0.18, 0.18, 0.42, M.white, 0, 3.65, 0); g.add(nac);
        const hub = new THREE.Group(); hub.position.set(0, 3.65, 0.24); g.add(hub);
        for (let i = 0; i < 3; i++) { const b = box(0.07, 1.3, 0.02, M.white, 0, 0.65, 0); const piv = new THREE.Group(); piv.rotation.z = i * Math.PI * 2 / 3; piv.add(b); hub.add(piv); }
        animated.push({ fn: (t, dt) => { hub.rotation.z += dt * (0.6 + S.weather.wind * 0.9) * (S.clock.paused ? 0 : 1); g.rotation.y = S.weather.dir + Math.PI / 2; } });
        break;
      }
      case "solar_panel": { g.add(cyl(0.04, 0.04, 0.6, M.metal, 0, 0.3, 0)); const p = box(0.9, 0.04, 0.6, M.panel, 0, 0.65, 0); p.rotation.x = -0.6; g.add(p); break; }
      case "computer": {
        g.add(box(0.7, 0.06, 0.45, M.wood, 0, 0.4)); for (const [a, b] of [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.18], [0.3, 0.18]]) g.add(box(0.05, 0.38, 0.05, M.darkwood, a, 0.19, b));
        g.add(box(0.38, 0.3, 0.3, M.white, 0, 0.6, -0.05)); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), M.screen); scr.position.set(0, 0.61, 0.105); g.add(scr);
        // pebble keyboard
        for (let i = 0; i < 12; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), M.stone); p.position.set(-0.13 + (i % 6) * 0.052, 0.44, 0.13 + Math.floor(i / 6) * 0.045); g.add(p); }
        ST.screen = scr; break;
      }
      case "satellite_dish": case "broken_dish": {
        const broken = type === "broken_dish";
        g.add(cyl(0.05, 0.08, 0.9, M.metal, 0, 0.45, 0));
        const dish = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 8, 0, Math.PI * 2, 0, 0.75), new THREE.MeshStandardMaterial({ color: lin("#d9dde0"), metalness: 0.3, roughness: 0.4, side: THREE.DoubleSide }));
        dish.castShadow = true; const head = new THREE.Group(); head.position.y = 1.0; dish.rotation.x = Math.PI; dish.position.y = 0.55; head.add(dish);
        head.add(cyl(0.015, 0.015, 0.7, M.metal, 0, 0.35, 0)); head.rotation.x = broken ? 1.3 : -0.7; g.add(head);
        if (!broken) animated.push({ fn: t => { head.rotation.y = Math.sin(t * 0.05) * 0.6; } });
        break;
      }
      case "crate": g.add(box(0.6, 0.5, 0.6, M.wood, 0, 0.25)); g.add(box(0.62, 0.06, 0.62, M.darkwood, 0, 0.46)); break;
      case "desk": g.add(box(0.9, 0.06, 0.5, M.metal, 0, 0.45)); g.add(box(0.3, 0.42, 0.48, M.metal, 0.28, 0.21, 0)); break;
      case "locker": g.add(box(0.45, 1.1, 0.4, M.metal, 0, 0.55)); g.add(box(0.02, 0.12, 0.02, M.steel, 0.15, 0.6, 0.21)); break;
      case "dead_terminal": g.add(box(0.5, 0.55, 0.45, M.rust, 0, 0.5)); g.add(box(0.36, 0.25, 0.02, new THREE.MeshStandardMaterial({ color: 0x0b0f0d, roughness: 0.2 }), 0, 0.55, 0.23)); g.add(box(0.6, 0.25, 0.5, M.metal, 0, 0.12)); break;
      case "snow_wall": g.add(box(1, 0.6, 0.35, M.snowblock, 0, 0.3)); break;
      case "ice_wall": g.add(box(1, 0.7, 0.35, new THREE.MeshStandardMaterial({ color: lin("#bfe6f5"), roughness: 0.15, transparent: true, opacity: 0.85 }), 0, 0.35)); break;
      case "stone_wall": for (let i = 0; i < 16; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13 + hash(x + i, y) * 0.06), i % 3 ? M.stone : M.darkstone); r.scale.set(1.25, 0.75, 1); r.position.set(-0.38 + (i % 4) * 0.25 + (Math.floor(i / 4) % 2) * 0.06, 0.09 + Math.floor(i / 4) * 0.15, (hash(i, y) - 0.5) * 0.12); r.rotation.y = i; g.add(r); } g.rotation.y = hash(x, y) * 3; break;
      case "grave": for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05), M.stone); r.position.set(Math.cos(a) * 0.24, 0.03, Math.sin(a) * 0.24); g.add(r); } { const h = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12), M.white); h.scale.set(0.7, 1.4, 0.4); h.position.set(0, 0.13, -0.2); g.add(h); } break;
      case "cairn": {
        const n = (s && s.h) || 4;
        for (let i = 0; i < n; i++) { const r = 0.22 - i * 0.035; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.max(0.06, r)), M.stone); st.scale.y = 0.6; st.position.set((hash(x + i, y) - 0.5) * 0.06, 0.1 + i * 0.17, (hash(x, y + i) - 0.5) * 0.06); st.rotation.y = i; st.castShadow = st.receiveShadow = true; g.add(st); }
        break;
      }
      default: g.add(box(0.4, 0.4, 0.4, M.metal, 0, 0.2));
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  const structObjs = {};
  for (const k in S.structs) { const [x, y] = k.split(",").map(Number); structObjs[k] = addAt(makeStruct(S.structs[k].type, x, y, S.structs[k]), x, y, S.structs[k].type === "igloo" ? Math.PI : 0); contact.add(k, structObjs[k]); }
  if (ST.screen) {
    // the computer screen shows what Claude last read
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 192; const cx = cv.getContext("2d");
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; M.screen.emissiveMap = tex; M.screen.needsUpdate = true;
    ST.drawScreen = (title, line, on) => {
      cx.fillStyle = on ? "#0d2a1e" : "#06120d"; cx.fillRect(0, 0, 256, 192);
      cx.fillStyle = on ? "#7dffb2" : "#2e6b4c"; cx.font = "bold 18px monospace"; cx.fillText("PebbleOS", 12, 26);
      cx.font = "14px monospace"; cx.fillText((title || "").slice(0, 26), 12, 58);
      const words = (line || "").split(" "); let row = "", yy = 84;
      for (const w of words) { if ((row + w).length > 28) { cx.fillText(row, 12, yy); yy += 18; row = ""; if (yy > 180) break; } row += w + " "; }
      if (yy <= 180) cx.fillText(row, 12, yy);
      tex.needsUpdate = true;
    };
    ST.drawScreen(D.browser.length ? D.browser[D.browser.length - 1].q : "", D.browser.length ? D.browser[D.browser.length - 1].text : "", false);
  }
  S.onBuild = c => { const g = makeStruct(c.type || "cairn", c.x, c.y, c), r = g.rotation.y; g.userData.type = c.type; structObjs[c.x + "," + c.y] = addAt(g, c.x, c.y); if (c.type === "hut" && C && C.sites.village) g.rotation.y = Math.atan2(C.sites.village[0] - c.x, C.sites.village[1] - c.y); else if (r) g.rotation.y = r; contact.add(c.x + "," + c.y, g); };

  S.onUnbuild = c => { const k = c.x + "," + c.y; const o = structObjs[k]; contact.remove(k); if (o) { scene.remove(o); for (let i = animated.length; i--;) if (animated[i].g === o) animated.splice(i, 1); o.traverse(q => { if (q.isMesh && FM && FM.has(o.userData.type)) q.geometry.dispose(); }); delete structObjs[k]; } };
  // Lightning from the god powers: a jagged glowing bolt that fades, with one soft flash of light.
  const tell = (kind, x, z, a) => { const s = window.FrostSound; if (s && s.on) s.event(kind, x, z, a); }; // whatever makes a noise says so here
  const bolts = [], calmMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let flash = 0, rage = 0;
  const rageCol = new THREE.Color("#a3150c");
  S.onFx = e => {
    const p = at(e.x, e.y), pts = []; for (let i = 0; i <= 9; i++) pts.push(new THREE.Vector3(p.x + (i ? (Math.random() - 0.5) * 1.5 : 0), p.y + i * 2.6, p.z + (i ? (Math.random() - 0.5) * 1.5 : 0)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.05), 60, 0.06, 6), new THREE.MeshBasicMaterial({ color: 0xe6f0ff, transparent: true, fog: false }));
    scene.add(m); bolts.push(m); if (!calmMotion) flash = 1; tell("bolt", p.x, p.z);
  };
  function updateFx(dt) {
    for (const m of bolts.slice()) { m.material.opacity -= dt * 1.4; if (m.material.opacity <= 0) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); bolts.splice(bolts.indexOf(m), 1); } }
    flash = Math.max(0, flash - dt * 1.6); hemi.intensity += flash * 2.2;
  }

  // ---------- scatter: rocks, tussock, ores, items ----------
  function scatter(geo, mat, list, opts) {
    const shore = o => shoreFar[Math.max(0, Math.min(H - 1, Math.floor(o.z))) * W + Math.max(0, Math.min(W - 1, Math.floor(o.x)))] <= 3;
    if (list.length > 150) { // a patch of ground at a time, so what is behind the camera or far away is never drawn
      const parts = new Map(); for (const o of list) { const k = (o.x >> 4) + (o.z >> 4) * 64; (parts.get(k) || parts.set(k, []).get(k)).push(o); }
      for (const [k, part] of parts) { const g = new THREE.BufferGeometry(); if (geo.index) g.setIndex(geo.index); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); const x = (k % 64) * 16 + 8, z = Math.floor(k / 64) * 16 + 8; let lo = 99, hi = -99; for (const o of part) { lo = Math.min(lo, o.y); hi = Math.max(hi, o.y); }
        if (mirror) part.sort((a, b) => shore(b) - shore(a)); const im = strew(g, mat, part, opts); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (lo + hi) / 2, z), 12 + (hi - lo) / 2); im.frustumCulled = true; if (mirror) mirror.partly.push([im, part.filter(shore).length, part.length]); bands.push({ im, x, z, far: (opts && opts.far) || 70 }); }
      return null;
    }
    return strew(geo, mat, list, opts); }
  const bands = [];
  function strew(geo, mat, list, opts) {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    list.forEach((o, i) => { e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e); s.set(o.s, o.sy || o.s, o.s); p.set(o.x, o.y, o.z); m4.compose(p, q, s); im.setMatrixAt(i, m4); if (o.c && im.setColorAt) im.setColorAt(i, o.c); });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = opts && opts.shadow !== false; im.receiveShadow = true; scene.add(im); return im;
  }
  const rocks = [], tussock = [], crystals = [];
  const ORE = { c: lin("#1c1b1b"), u: lin("#3fa58a"), f: lin("#a0522d"), q: lin("#f0e8ff") };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = S.grid[y][x];
    const n = t === "R" ? 4 : t === "T" ? (hash(x + 5, y) < 0.35 ? 1 : 0) : t === "B" ? (hash(x, y) < 0.3 ? 1 : 0) : t === "M" ? (hash(x, y + 3) < 0.12 ? 1 : 0) : 0;
    for (let i = 0; i < n; i++) {
      const wx = x + hash(x * 3 + i, y) , wz = y + hash(x, y * 3 + i), s = t === "R" ? 0.05 + hash(x + i, y + 9) * 0.1 : t === "B" ? 0.06 : t === "M" ? 0.12 : 0.18 + hash(x, y + i) * 0.22;
      const g = lin(t === "B" ? "#55524e" : "#6a645e").multiplyScalar(0.7 + hash(i, x + y) * 0.5);
      rocks.push({ x: wx, y: groundAt(wx, wz) - s * 0.15, z: wz, s, sy: s * (0.5 + hash(x, i) * 0.4), ry: hash(y, i) * 6, rx: hash(i, y) * 0.5, c: g });
    }
    if (t === "M") for (let i = 0; i < (lowPower ? 7 : 13); i++) { const wx = x + hash(x * 7 + i, y), wz = y + hash(x, y * 7 + i), s = 0.5 + hash(i, x * y) * 0.6; tussock.push({ x: wx, y: groundAt(wx, wz) - 0.01, z: wz, s, sy: s * (0.9 + hash(y, i) * 0.6), ry: hash(x + i, y) * 6, c: lin(hash(x, y + i) < 0.5 ? "#6f7d3e" : "#9c9452").multiplyScalar(0.75 + hash(i, y) * 0.4) }); }
    if (ORE[t]) for (let i = 0; i < 5; i++) { const wx = x + 0.1 + hash(x * 5 + i, y) * 0.8, wz = y + 0.1 + hash(x, y * 5 + i) * 0.8; crystals.push({ x: wx, y: groundAt(wx, wz) + 0.05, z: wz, s: 0.08 + hash(i, x) * 0.1, sy: 0.2 + hash(x, i) * 0.2, rx: (hash(i, y) - 0.5) * 0.8, rz: (hash(y, i) - 0.5) * 0.8, c: ORE[t] }); }
  }
  const boulder = (() => { const g = new THREE.IcosahedronGeometry(1, lowPower ? 1 : 2), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); const k = 0.82 + 0.2 * Math.sin(v.x * 2.7 + 1) * Math.cos(v.y * 3.1) + 0.13 * Math.sin(v.z * 5.3 + v.x * 3) + 0.06 * Math.sin(v.y * 11 + v.z * 7); v.multiplyScalar(k); v.y = Math.max(-0.5, Math.min(0.8, v.y)); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); for (let i = 0; i < n.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize().multiplyScalar(0.9); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } return FP.dress(g, o => { o.setRGB(1, 1, 1); return 0; }); })();
  scatter(boulder, FM.stone, rocks); for (const q of rocks) if (q.s > 0.05) contact.dot(q.x, q.z, q.s * 1.9 + 0.08, 0.6);
  // tussock: a clump of thin blades fanning out from one root
  const tusGeo = (() => { const pos = [], col = [], nor = [], nb = lowPower ? 16 : 26, seg = 3;
    for (let b = 0; b < nb; b++) { const a = b * 2.399 + hash(b, 3), out = 0.02 + hash(b, 5) * 0.05, reach = 0.05 + hash(b, 7) * 0.2, hgt = 0.16 + hash(b, 9) * 0.2, droop = 0.02 + reach * 0.35, w = 0.0075, cx = Math.cos(a), cz = Math.sin(a), dry = hash(b, 13) > 0.72 ? 1 : 0;
      const at = k => { const t = k / seg; return [cx * (out + reach * t * t), hgt * t - droop * t * t * t, cz * (out + reach * t * t), w * (1 - t * 0.85), 0.32 + t * 0.95]; };
      for (let k = 0; k < seg; k++) { const p = at(k), q = at(k + 1), v = [[p, -1], [p, 1], [q, 1], [p, -1], [q, 1], [q, -1]]; for (const [u, sd] of v) { pos.push(u[0] - cz * u[3] * sd, u[1], u[2] + cx * u[3] * sd); nor.push(-cx * 0.25 - cz * sd * 0.3, 0.9, -cz * 0.25 + cx * sd * 0.3); const l = u[4]; col.push(l * (dry ? 1.5 : 1), l * (dry ? 1.18 : 1), l * (dry ? 0.95 : 0.85)); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g; })();
  const swayU = { uT: { value: 0 }, uW: { value: new THREE.Vector2() } }, tusMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  tusMat.onBeforeCompile = q => { Object.assign(q.uniforms, swayU); q.vertexShader = "uniform float uT; uniform vec2 uW;\n" + q.vertexShader.replace("#include <project_vertex>", "vec4 mvPosition = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n mvPosition = instanceMatrix * mvPosition; { float hh = max(0.0, position.y); vec2 at = instanceMatrix[3].xz; float gu = 0.55 + 0.45*sin(uT*1.7 + dot(at, normalize(uW+0.001))*0.9) + 0.25*sin(uT*5.3 + at.x*3.1 + at.y*2.3); mvPosition.xz += uW*gu*hh*0.55; mvPosition.y -= length(uW)*gu*hh*0.12; }\n#endif\n mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;"); };
  const tuftMap = new Map(), NOGRASS = []; for (const g of tussock) { const k = Math.floor(g.x) + "," + Math.floor(g.z); if (tuftMap.has(k)) tuftMap.get(k).push(g); else tuftMap.set(k, [g]); }
  for (const q of tussock) contact.dot(q.x, q.z, 0.26 * q.s + 0.05, 0.42); for (const q of crystals) contact.dot(q.x, q.z, 0.26, 0.5); if (station) contact.block(station.box.x0, station.box.y0, station.box.x1, station.box.y1, 0.75, 0.8);
  scatter(tusGeo, tusMat, tussock, { shadow: false, far: lowPower ? 34 : 56 });
  scatter(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2, emissive: lin("#302838"), flatShading: true }), crystals);
  // items from the save: kelp in the shallows, driftwood and pebbles on the beaches
  const kelp = [], drift = [], pebs = [];
  for (const k in S.items) {
    const [x, y] = k.split(",").map(Number), it = S.items[k];
    for (let i = 0; i < Math.min(6, (it.kelp || 0) * 2); i++) kelp.push({ x: x + 0.2 + hash(x + i, y) * 0.6, z: y + 0.2 + hash(x, y + i) * 0.6, ph: hash(i, x) * 6, h: 0.6 + hash(y, i) * 0.6 });
    for (let i = 0; i < Math.min(3, it.driftwood || 0); i++) { const wx = x + 0.2 + hash(x + i, y + 1) * 0.6, wz = y + 0.2 + hash(x + 1, y + i) * 0.6; drift.push({ x: wx, y: groundAt(wx, wz) + 0.04, z: wz, s: 1, rz: Math.PI / 2, ry: hash(i, y) * 6, c: lin("#a08a6e") }); }
    for (let i = 0; i < Math.min(5, it.pebble || 0); i++) { const wx = x + 0.15 + hash(x + i, y + 2) * 0.7, wz = y + 0.15 + hash(x + 2, y + i) * 0.7; pebs.push({ x: wx, y: groundAt(wx, wz) + 0.02, z: wz, s: 0.035, sy: 0.022, c: lin(["#c9b896", "#6b8f7a", "#d8d0e2", "#8c4e33", "#2f2c2a"][i % 5]) }); }
  }
  if (drift.length) { const g = new THREE.CylinderGeometry(0.026, 0.045, 0.7, 11, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.16 * Math.sin(a * 3 + y * 4) + 0.08 * Math.sin(a * 7 - y * 9); p.setXYZ(i, p.getX(i) * k + Math.sin(y * 5) * 0.035, y, p.getZ(i) * k + Math.cos(y * 3.4) * 0.025); } g.computeVertexNormals(); scatter(FP.dress(g, (o, x, y, z) => { const a = Math.atan2(z, x); o.setScalar(0.62 + 0.3 * Math.sin(a * 13 + Math.sin(y * 9) * 1.5)); return 0; }), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92 }), drift); }
  if (pebs.length) scatter(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }), pebs);
  const kelpGeo = new THREE.PlaneGeometry(0.12, 1, 1, 4); kelpGeo.translate(0, 0.5, 0);
  const kelpMesh = new THREE.InstancedMesh(kelpGeo, M.kelp, Math.max(1, kelp.length)); kelpMesh.count = kelp.length; scene.add(kelpMesh);
  function updateKelp(t) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    kelp.forEach((k, i) => { const gy = groundAt(k.x, k.z); e.set(Math.sin(t * 0.9 + k.ph) * 0.25, k.ph, Math.cos(t * 0.7 + k.ph) * 0.2); q.setFromEuler(e); s.set(1, Math.max(0.01, -gy - 0.06) * Math.min(0.92, k.h), 1); p.set(k.x, gy, k.z); m4.compose(p, q, s); kelpMesh.setMatrixAt(i, m4); });
    kelpMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- what the sky lets fall ----------
  const falling = AIR.fall({ scene, W, H, VW, VH, hv, sea: theSea, low: lowPower, noise: GLSL_NOISE }); if (mirror) for (const k of ["flakes", "sheets", "drift", "spray"]) if (falling[k]) mirror.hide.push(falling[k]);

  // ---------- penguins ----------
  const blobTex = (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,0.45)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const BLACK = lin("#17191e"), BLUEBLACK = lin("#1f2733"), WHITE = lin("#f4f4f0"), GREY = lin("#8e9399"), BEAK = lin("#f05a28"), FOOT = lin("#f27a3a");
  function paint(geo, fn) { const p = geo.attributes.position, n = geo.attributes.normal, cols = new Float32Array(p.count * 3), cc = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(cc, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); cols[i * 3] = cc.r; cols[i * 3 + 1] = cc.g; cols[i * 3 + 2] = cc.b; } geo.setAttribute("color", new THREE.BufferAttribute(cols, 3)); return geo; }
  const blobGeo = new THREE.PlaneGeometry(0.6, 0.6);
  const crowd = window.FrostCrowd({ scene, camera, low: lowPower, blobGeo, blobMat });
  function makePenguin(opt) {
    const m = FP.make(opt); m.opt = opt; if (opt.ghost) return m;
    m.blob = new THREE.Mesh(blobGeo, blobMat); m.blob.rotation.x = -Math.PI / 2; m.blob.position.y = 0.01; m.root.add(m.blob); scene.add(m.root); return m;
  }
  const models = new Map();
  const glacier = window.FrostGlacier ? FrostGlacier.build({ S, scene, groundAt, low: lowPower, puffTex: FW.puffTex, sea: theSea }) : null;
  const giants = giantPlan ? FrostGiants.build(giantPlan, { scene, low: lowPower, material: FrostGlacier.iceMaterial }) : null, harbour = window.FrostHarbour ? FrostHarbour.build({ S, scene, groundAt, low: lowPower }) : null;
  if (harbour) contact.fixed(harbour.root); contact.done();
  const modelFor = o => S.agents.includes(o) || o.dead ? makePenguin({ scarf: o.color, kind: o.kind, chick: S.isChick(o), scale: S.isChick(o) ? 0.55 + 0.1 * S.ageOf(o) : o.kind === "macaroni" ? 0.94 : 1 }) : makePenguin({ chick: o.chick, scale: o.chick ? 0.72 : 0.95 + Math.random() * 0.1 });
  function dispose(m) { scene.remove(m.root); m.neck.geometry.dispose(); if (m.twin) { scene.remove(m.twin.root); m.twin.neck.geometry.dispose(); } } // everything else is shared
  // Keep one model per living penguin: hatchlings appear, chicks grow into adults, the dead lie still for a while.
  function syncModels() {
    for (const o of [...S.agents, ...S.extras]) {
      let m = models.get(o);
      if (m && S.agents.includes(o) && m.chick !== S.isChick(o)) { const n = modelFor(o); n.pos.copy(m.pos); n.yaw = m.yaw; n.y = m.y; dispose(m); models.set(o, n); m = n; }
      if (!m) models.set(o, m = modelFor(o));
      if (m.chick && o.born) m.root.scale.setScalar(0.55 + 0.1 * S.ageOf(o));
    }
    for (const [o, m] of models) if (!S.agents.includes(o) && !S.extras.includes(o) && !(o.dead && (performance.now() - o.deadAt < 12000))) { if (o === cam.target) continue; dispose(m); models.delete(o); }
  }

  // ---------- eggs and predators ----------
  const eggGeo = new THREE.SphereGeometry(0.075, 14, 10); eggGeo.scale(1, 1.25, 1); std("egg", "#e9e6da", { roughness: 0.45 });
  const eggModels = new Map(), predModels = new Map();
  function makePredator(type) {
    let root, U = null, bird = null, puff = null; if (type === "skua") { bird = FW.skua(); root = bird.root; } else { const b = FW.seal(type === "seal" ? "leopard" : "orca"); root = b.root; U = b.U; if (type === "orca") { puff = FW.blow(); scene.add(puff.g); } }
    scene.add(root); return { root, U, bird, puff, yaw: 0, bite: 0, y: type === "skua" ? 4 : -0.5, pos: null, ph: Math.random() * 9, beat: 0 };
  }
  function updateFauna(t, dt) {
    for (const e of S.eggs) if (!eggModels.has(e)) { const g = new THREE.Group(), egg = new THREE.Mesh(eggGeo, M.egg); egg.position.y = 0.1; egg.rotation.z = 0.5; egg.castShadow = true; g.add(egg); const n = makeStruct("pebble_nest", e.x, e.y); n.scale.setScalar(0.8); g.add(n); eggModels.set(e, addAt(g, e.x, e.y)); }
    for (const [e, g] of eggModels) if (!S.eggs.includes(e)) { scene.remove(g); eggModels.delete(e); }
    for (const p of S.predators) {
      let m = predModels.get(p); if (!m) predModels.set(p, m = makePredator(p.type));
      const tx = p.x + 0.5, tz = p.y + 0.5; if (!m.pos) m.pos = new THREE.Vector3(tx, 0, tz);
      m.pos.x += (tx - m.pos.x) * Math.min(1, dt * 8); m.pos.z += (tz - m.pos.z) * Math.min(1, dt * 8);
      let d = Math.atan2(Math.cos(p.heading), Math.sin(p.heading)) - m.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; m.yaw += d * Math.min(1, dt * 3);
      const hunt = p.mode === "hunt", ph = t + m.ph; let y;
      const close = hunt && p.target ? Math.hypot(p.target.x - p.x, p.target.y - p.y) : 99;
      if (p.type === "skua") {
        const down = p.perch > S.clock.min && !hunt, near = Math.min(1, close / 6), g = Math.max(0, groundAt(m.pos.x, m.pos.z)), going = Math.hypot(tx - m.pos.x, tz - m.pos.z) > 0.02;
        y = down ? g + 0.2 : g + 0.55 + near * 2.4 + Math.sin(ph * 0.8) * 0.2; m.beat += dt * (hunt ? 11 : m.y < y - 0.3 ? 12 : 5.5); const glide = !hunt && Math.sin(ph * 0.55) > 0.1, f = glide && !down ? 0.16 + Math.sin(ph * 2) * 0.03 : Math.sin(m.beat) * (hunt ? 0.62 : 0.42); m.flap = (m.flap || 0) + (f - (m.flap || 0)) * Math.min(1, dt * 14);
        m.root.rotation.x = down ? 0 : hunt ? 0.28 : 0; m.bird.update(t, dt, { down: down && m.y < g + 0.6, flap: m.flap, bank: Math.max(-0.6, Math.min(0.6, -d * 0.7)) }); if (down && !going) m.root.rotation.x = Math.max(0, Math.sin(ph * 0.7) - 0.8) * 3;
      } else {
        const orca = p.type === "orca", cyc = Math.sin(ph * (orca ? 0.75 : 1.6)); y = orca ? -0.42 + cyc * 0.44 : (hunt ? -0.02 : -0.17) + cyc * 0.1; m.root.rotation.x = Math.cos(ph * (orca ? 0.75 : 1.6)) * -(orca ? 0.16 : 0.1);
        m.U.uSwim.value.set(orca ? 0.13 : 0.05, orca ? 1.1 : 2.2, -ph * (hunt ? 5.5 : 2.6)); m.U.uNeck.value.w += (Math.max(-0.5, Math.min(0.5, d * 0.8)) * (orca ? 0.35 : 1) - m.U.uNeck.value.w) * Math.min(1, dt * 4); m.U.uNeck.value.x = orca ? 0 : hunt ? 0.24 : 0.1; m.bite += ((close < 2.6 ? 1 : 0) - m.bite) * Math.min(1, dt * 7); m.U.uJaw.value.w = orca ? 0 : m.bite * 0.55;
        if (m.puff) { if (cyc > 0.93 && m.y > -0.25) { if (!m.blew) { m.blew = true; m.puff.g.position.set(m.pos.x + Math.sin(m.yaw) * 1.35, m.y + 0.5, m.pos.z + Math.cos(m.yaw) * 1.35); m.puff.go(); tell("blow", m.pos.x, m.pos.z); } } else if (cyc < 0) m.blew = false; m.puff.update(dt); }
      }
      m.y += (y - m.y) * Math.min(1, dt * (p.type === "skua" ? 1.8 : 4)); m.root.position.set(m.pos.x, m.y + (p.type === "skua" ? 0 : theSea.at(m.pos.x, m.pos.z) * 0.85), m.pos.z); m.root.rotation.y = m.yaw; if (p.type !== "skua" && m.y > -0.5) leaveWake(m, m.pos.x, m.pos.z, p.type === "orca" ? 3 : 1.9, t);
    }
    for (const [p, m] of predModels) if (!S.predators.includes(p)) { scene.remove(m.root); if (m.puff) scene.remove(m.puff.g); predModels.delete(p); }
  }
  // Wakes: two lines of foam that drift apart behind anything that swims, and fade.
  const WAKE_N = lowPower ? 240 : 700, wakeG = new THREE.InstancedBufferGeometry(), wakeP = new Float32Array(WAKE_N * 4), wakeB = new Float32Array(WAKE_N * 3).fill(-99); let wakeI = 0, wakeDirty = false;
  wakeG.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); wakeG.setIndex([0, 2, 1, 0, 3, 2]); wakeG.setAttribute("aP", new THREE.InstancedBufferAttribute(wakeP, 4)); wakeG.setAttribute("aB", new THREE.InstancedBufferAttribute(wakeB, 3)); wakeG.instanceCount = WAKE_N;
  const wakeU = Object.assign({ uT: { value: 0 }, uL: { value: 1 }, uF: { value: 0.01 } }, theSea.u);
  const wake = new THREE.Mesh(wakeG, new THREE.ShaderMaterial({ uniforms: wakeU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: GLSL_NOISE + AIR.SEA + "attribute vec4 aP; attribute vec3 aB; uniform float uT, uF; varying vec2 vQ; varying float vA, vS; void main(){ float age = uT - aB.x, life = 4.2, k = age/life; vec2 f = vec2(sin(aP.z), cos(aP.z)), r = vec2(f.y, -f.x); float size = aB.y; vec2 c = aP.xy + r*aP.w*(0.05 + age*0.2 + 0.05*sin(aB.z*40.0)*age)*size; vec2 e = c + (f*position.z*(0.2+age*0.05) + r*position.x*(0.045+age*0.09))*size; vQ = position.xz; vS = aB.z; vec4 mv = viewMatrix*vec4(e.x, seaY(e) + 0.025 + 0.012*aB.z, e.y, 1.0); vA = k < 0.0 || k > 1.0 ? 0.0 : (1.0-k)*smoothstep(0.0, 0.06, k)*exp(-pow(length(mv.xyz)*uF, 2.0)); gl_Position = vA > 0.0 ? projectionMatrix*mv : vec4(2.0, 2.0, 2.0, 1.0); }",
    fragmentShader: "uniform float uL, uT; varying vec2 vQ; varying float vA, vS;\n" + GLSL_NOISE + " void main(){ float d = 1.0 - dot(vQ, vQ); if (d <= 0.0) discard; float n = fb(vQ*vec2(2.0,3.5) + vS*40.0 + uT*0.2); gl_FragColor = vec4(vec3(0.86,0.92,0.95)*uL, vA*vA*smoothstep(0.0,0.9,d)*smoothstep(0.42,0.7,n+vA*0.16)*0.5); }" }));
  wake.frustumCulled = false; wake.renderOrder = 4; scene.add(wake); if (mirror) mirror.hide.push(wake);
  // Called for every swimmer each frame; drops a pair of foam strokes each time it has moved a little.
  function leaveWake(m, x, z, size, t) {
    if (m.wx === undefined || Math.hypot(x - m.wx, z - m.wz) > 3) { m.wx = x; m.wz = z; return; } const dx = x - m.wx, dz = z - m.wz, d = Math.hypot(dx, dz); const gap = 0.16 * size, n = Math.min(18, Math.floor(d / gap)); if (!n) return; const a = Math.atan2(dx, dz), x0 = m.wx, z0 = m.wz, t0 = Math.max(m.wt || 0, t - 0.6); m.wx += dx * n * gap / d; m.wz += dz * n * gap / d; m.wt = t;
    for (let j = 1; j <= n; j++) for (const s of [-1, 1]) { const u = j * gap / d; x = x0 + dx * u; z = z0 + dz * u; const i = wakeI; wakeI = (wakeI + 1) % WAKE_N; wakeP.set([x - Math.sin(a) * 0.25 * size, z - Math.cos(a) * 0.25 * size, a, s], i * 4); wakeB.set([t0 + (t - t0) * u, size, Math.random()], i * 3); } wakeDirty = true;
  }
  function updateWakes(t) { wakeU.uT.value = t; wakeU.uL.value = waterU.uLight.value; wakeU.uF.value = scene.fog.density; if (wakeDirty) { wakeDirty = false; wakeG.attributes.aP.needsUpdate = wakeG.attributes.aB.needsUpdate = true; } }

  // Seals ashore: they breathe, look round, yawn, roar and heave themselves along.
  const sealModels = (S.seals || []).map((q, i) => { const b = FW.seal(q.kind, q.bull), sc = q.kind === "fur" ? q.size * 1.05 : q.bull ? q.size : q.size * 1.15; b.root.scale.setScalar(sc); scene.add(b.root); return { q, i, g: b.root, U: b.U, sc, up: 0, jaw: 0, turn: 0, ga: 0, yaw: Math.atan2(Math.cos(q.heading), Math.sin(q.heading)), x: q.x + 0.5, z: q.y + 0.5 }; });
  const lies = new Float32Array(9), lift = { fur: 0.14, elephant: 0.27 }, beasts = sealModels.map(s => ({ get x() { return s.x; }, get z() { return s.z; }, r: s.q.kind === "fur" ? 0.35 : 0.85 * s.sc, h: s.q.kind === "fur" ? 0.55 : 0.75 * s.sc }));
  function updateSeals(t, dt) {
    for (const s of sealModels) {
      const q = s.q, fur = q.kind === "fur", mode = q.mode, call = mode === "call", px = s.x, pz = s.z; s.x += (q.x + 0.5 - s.x) * Math.min(1, dt * 6); s.z += (q.y + 0.5 - s.z) * Math.min(1, dt * 6); const went = Math.hypot(s.x - px, s.z - pz); s.ga += Math.min(went, 0.1) * (fur ? 16 : 9);
      let dy = Math.atan2(Math.cos(q.heading), Math.sin(q.heading)) - s.yaw; while (dy > Math.PI) dy -= 6.2832; while (dy < -Math.PI) dy += 6.2832; s.yaw += dy * Math.min(1, dt * 3);
      const near = mode === "sleep" ? null : S.agents.find(a => !a.dead && Math.hypot(a.x - q.x, a.y - q.y) < 4), bark = call ? 0.5 + 0.5 * Math.sin(t * (fur ? 9 : 3.4) + s.i) : 0, yawn = mode === "yawn" ? Math.max(0, Math.sin(t * 0.9 + s.i)) : 0;
      let turn = mode === "sleep" ? 0.12 * Math.sin(s.i * 3) : Math.sin(t * 0.4 + s.i) * 0.45; if (near) { let a = Math.atan2(near.x - q.x, near.y - q.y) - s.yaw; while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; turn = Math.max(-0.9, Math.min(0.9, a)); }
      const up = mode === "sleep" ? (fur ? -0.22 : -0.1) : call ? (fur ? 0.75 : q.bull ? 0.85 : 0.55) + bark * 0.1 : mode === "yawn" ? 0.3 + yawn * 0.35 : mode === "shuffle" ? 0.4 : fur ? 0.55 : 0.32;
      s.up += (up - s.up) * Math.min(1, dt * 2.2); s.turn += (turn - s.turn) * Math.min(1, dt * 2); s.jaw += ((call ? (fur ? 0.15 + bark * 0.35 : 0.2 + bark * 0.4) : yawn * 0.6) - s.jaw) * Math.min(1, dt * 9);
      s.U.uNeck.value.x = s.up; s.U.uNeck.value.w = s.turn; s.U.uJaw.value.w = s.jaw; s.U.uBreath.value = Math.sin(t * (fur ? 1.5 : 0.9) + s.i * 2) * 0.016 + (call ? bark * 0.02 : 0); const hv = went > 1e-4 ? 1 : 0; s.heave = (s.heave || 0) + (hv - (s.heave || 0)) * Math.min(1, dt * 4); s.U.uSwim.value.set(s.heave * (fur ? 0.03 : 0.06), fur ? 3.5 : 2, -s.ga * 1.5);
      // It lies along the ground both ways. Nine places under the body give the slope, and then it settles until its belly is on it.
      const L = (fur ? 0.62 : 1.25) * s.sc, Y = L * 0.36, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), at = (l, w) => Math.max(-0.03, groundAt(s.x + fx * L * l + fz * Y * w, s.z + fz * L * l - fx * Y * w)); let sum = 0, tl = 0, tw = 0, k = 0;
      for (let l = -1; l < 2; l++) for (let w = -1; w < 2; w++) { const h = at(l, w); lies[k++] = h; sum += h; tl += h * l; tw += h * w; } const mid = sum / 9, sl = Math.max(-1, Math.min(1, tl / 6 / L)), sw = Math.max(-0.9, Math.min(0.9, tw / 6 / Y)); let low = 9; k = 0; for (let l = -1; l < 2; l++) for (let w = -1; w < 2; w++) low = Math.min(low, mid + sl * l * L + sw * w * Y - lies[k++]); // the smallest gap: the point it rests on
      s.g.rotation.set(-Math.atan(sl), s.yaw, Math.atan(sw), "YXZ"); s.g.position.set(0, lift[q.kind] * s.sc, 0).applyEuler(s.g.rotation).add(fp.set(s.x, mid - (low > 0 ? low : 0) - 0.02 * s.sc, s.z)); if (s.g.position.y < lift[q.kind] * s.sc - 0.02) s.g.position.y = lift[q.kind] * s.sc - 0.02;
    }
  }
  // How they move is worked out in motion.js.
  const motion = FrostMotion.build({ S, scene, camera, renderer, groundAt, sea: theSea, SEA: AIR.SEA, NOISE: GLSL_NOISE, low: lowPower, U: { uLying }, tell: (k, x, z, a) => tell(k, x, z, a), hide: e => mirror && mirror.hide.push(e), planks: (x, z) => harbour ? harbour.lift(x, z) : 0,
    harbour: () => harbour, under: (x, z) => glacier ? glacier.under(x, z) : 0, night: () => nightK, wake: leaveWake, get cam() { return cam; } });
  const f4 = new THREE.Matrix4(), fq = new THREE.Quaternion(), fe = new THREE.Euler(), fs = new THREE.Vector3(), fp = new THREE.Vector3();
  // Words laid out in dark stones on the snowfield, large enough to read from above.
  let letM = null, letKey = "";
  function updateLetters() {
    const L = C && C.letters, k = L ? L.text + L.at + L.done : ""; if (k === letKey) return; letKey = k; if (letM) { scene.remove(letM); letM.dispose(); letM = null; } if (!L || !L.done) return;
    letM = new THREE.InstancedMesh(letGeo, letMat, L.done); for (let i = 0; i < L.done; i++) { const [x, z] = L.pts[i], r = 0.2 + hash(i, 3) * 0.05; fe.set(hash(i, 1), hash(i, 2) * 6, 0); fq.setFromEuler(fe); fs.set(r, r * 0.6, r); fp.set(x, groundAt(x, z) + 0.05, z); f4.compose(fp, fq, fs); letM.setMatrixAt(i, f4); } letM.castShadow = true; letM.receiveShadow = true; letM.frustumCulled = false; scene.add(letM);
  }
  const letGeo = new THREE.DodecahedronGeometry(1, 1), letMat = new THREE.MeshStandardMaterial({ color: lin("#1d1b1a"), roughness: 0.9, flatShading: true });

  // ---------- camera ----------
  const cam = { mode: "follow", target: S.agents[0], yaw: 0, pitch: 0.32, dist: 3.2, userYaw: 0, userPitch: 0, lastInput: -1e9, look: new THREE.Vector3(), pos: new THREE.Vector3(), cine: 0, cineT: 0 };
  const DIST = { follow: [0.9, 40], orbit: [0.9, 90], place: [3, 70] };
  function setTarget(o) { if (!models.has(o)) models.set(o, modelFor(o)); cam.target = o; window.dispatchEvent(new CustomEvent("frost:select", { detail: o })); }
  // Places to look at without following anyone: the camera circles slowly, and dragging or zooming steers it.
  const PLACES = [{ id: "colony", x: S.places.colony[0] + 0.5, z: S.places.colony[1] + 0.5, y: 0.8, dist: 15, pitch: 0.34, yaw: 0.5 }];
  for (const i of S.islands) { const k = { rocky: ["rock", 1.2, 15, 0.3, 2.6], fjord: ["bay", 1.8, 19, 0.2, 1.75], harbour: ["harbour", 1.1, 16.5, 0.2, 3.02], bergs: ["ice", 2.2, 31, 0.26, 3.9] }[i.kind]; if (k) PLACES.push({ id: k[0], name: i.name, isl: i, x: i.kind === "fjord" ? i.front[0] + 2.5 : i.cx, z: i.kind === "harbour" ? i.cy - 1.2 : i.cy, y: k[1], dist: k[2], pitch: k[3], yaw: k[4] }); }
  // What they built after the waking can be looked at too, once there is something to see. (work: whose site it is)
  for (const [id, name, up, dist, pitch, yaw, sway] of [["light", "The far light", 2.4, 15, 0.1, -1.15], ["ear", "The Great Ear", 1.5, 7, 0.16, 0.6], ["names", "The Long Memory", 0.7, 6.4, 0.14, 0.12, 0.55]]) PLACES.push({ id, name, work: id, dist, pitch, yaw, sway, get on() { return !!(C && C.sites[id]); }, get x() { return this.on ? C.sites[id][0] + 0.5 : 0; }, get z() { return this.on ? C.sites[id][1] + 0.5 : 0; }, get y() { return groundAt(this.x, this.z) + up; } });
  { const rock = PLACES.find(p => p.id === "rock"), tall = () => !!(C && C.sites.light); if (rock) Object.defineProperties(rock, { y: { get: () => tall() ? 3.6 : 1.2 }, dist: { get: () => tall() ? 20 : 15 } }); } // with a tower on it the island needs a wider view
  // How steeply the camera must look down from this side to see over the ground in between.
  function rise(p, yaw, dist) { let k = -1; for (let i = 2; i < 9; i++) { const d = dist * i / 8; k = Math.max(k, Math.atan2(solidAt(p.x + Math.sin(yaw) * d, p.z + Math.cos(yaw) * d) + 0.3 - p.y, d)); } return k; }
  function goPlace(p) { if (cam.mode !== "place") cam.wasDist = cam.dist; cam.place = p; cam.dist = p.dist * (camera.aspect < 0.8 ? 1.3 : 1); let yaw = p.yaw; if (p.work) { let best = 9; for (const o of [0, 0.3, -0.3, 0.6, -0.6]) { const k = Math.max(p.pitch, rise(p, p.yaw + o, cam.dist)) + Math.abs(o) * 0.12; if (k < best) { best = k; yaw = p.yaw + o; } } } cam.userYaw = cam.yaw = cam.front = yaw; cam.turn = 1; cam.lift = 0; cam.userPitch = 0; cam.jump = true; cam.lastInput = -1e9; setMode("place"); }
  function setMode(m) { if (m === "cinematic" && cam.mode !== m) { cam.filmDist = cam.mode === "place" ? cam.wasDist || 4 : cam.dist; } else if (cam.mode === "cinematic" && m !== "cinematic") { if (director) director.stop(); cam.film = null; cam.shot = null; lens();
      if (m === "place") cam.wasDist = cam.filmDist || 4; else { cam.dist = cam.filmDist || 4; cam.userYaw = cam.userPitch = 0; cam.jump = true;
        if (m === "orbit") { const tp = models.get(cam.target).root.position, dx = cam.pos.x - tp.x, dy = cam.pos.y - tp.y - 0.4, dz = cam.pos.z - tp.z, far = Math.hypot(dx, dy, dz); cam.userYaw = Math.atan2(dx, dz); if (far < 9) { cam.dist = Math.max(DIST.orbit[0], far * 0.8); cam.userPitch = Math.max(-0.25, Math.min(1.1, Math.asin(dy / far) - 0.32)); } } } } // taking the camera by hand: go on from where the film was
    if (cam.mode === "place" && m !== "place") { cam.dist = cam.wasDist || 4; cam.userYaw = m === "follow" ? 0 : cam.userYaw; cam.userPitch = 0; cam.jump = true; } cam.mode = m; if (m === "overview") cam.lastInput = -1e9; window.dispatchEvent(new CustomEvent("frost:mode", { detail: m })); }
  let director = null, drag = null; const pointers = new Map();
  canvas.addEventListener("pointerdown", e => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, moved: 0, woke: document.body.classList.contains("still") }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    const p = pointers.get(e.pointerId); if (!p) return;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; const d0 = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const [c2, d2] = [...pointers.values()]; const d1 = Math.hypot(c2.x - d2.x, c2.y - d2.y); if (d0 > 0) zoom(d0 / d1); drag.moved += 10; return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    cam.userYaw -= dx * 0.006; cam.userPitch = Math.max(-0.25, Math.min(1.1, cam.userPitch + dy * 0.004)); cam.lastInput = performance.now();
    if (cam.mode === "cinematic" || cam.mode === "overview") setMode("orbit");
  });
  const up = e => { pointers.delete(e.pointerId); if (drag && drag.moved < 6 && !drag.woke && e.type === "pointerup") pickAt(e.clientX, e.clientY); drag = null; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  function zoom(f) { const [lo, hi] = DIST[cam.mode === "orbit" || cam.mode === "place" ? cam.mode : "follow"]; cam.dist = Math.max(lo, Math.min(hi, cam.dist * f)); cam.lastInput = performance.now(); if (cam.mode === "overview" || cam.mode === "cinematic") setMode("orbit"); }
  canvas.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  function pickAt(px, py) {
    let best = null, bd = 40;
    const v = new THREE.Vector3();
    for (const a of S.agents) { const m = models.get(a); if (!m) continue; v.copy(m.root.position); v.y += 0.3; v.project(camera); if (v.z > 1) continue; const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight; const d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = a; } }
    if (best) { setTarget(best); if (cam.mode === "overview" || cam.mode === "cinematic" || cam.mode === "place") setMode("follow"); }
  }
  // In film mode, cut to the ice wall when it starts to groan: the piece falls a few seconds later.
  window.addEventListener("frost:ice", e => { const d = e.detail; if (cam.mode === "cinematic" && director && director.on && d.size >= 0.25 && S.clock.speed <= 2) director.ice(d); });
  // Seen from the air: the middle of everything that stands out of the water, a little towards home.
  const OV = [S.HOME[0] + S.HOME[2] / 2 + 5, S.HOME[1] + S.HOME[3] / 2 + 9];
  const overviewFar = () => 60 * (camera.aspect < 1 ? 1.75 : 1.36); // far enough that the panels do not hide the islands
  const solidAt = (x, z) => Math.max(groundAt(x, z), theSea.at(x, z), 0, glacier ? glacier.top(x, z) : 0, giants ? giantPlan.top(x, z) : 0, harbour ? harbour.top(x, z) : 0);
  // How much of the way from the penguin to the camera is free, 0 to 1.
  function clearWay(l, yaw, pitch, dist) { const x = Math.sin(yaw) * Math.cos(pitch) * dist, y = Math.sin(pitch) * dist, z = Math.cos(yaw) * Math.cos(pitch) * dist; for (let k = 0.15; k <= 1.0001; k += 0.085) if (solidAt(l.x + x * k, l.z + z * k) + 0.15 > l.y + y * k) return k - 0.085; return 1; }
  function updateCamera(dt, t) {
    // When the followed penguin dies, stay a moment, then move to family or the nearest survivor.
    if (cam.target.dead && performance.now() - cam.target.deadAt > 7000 && S.agents.length) { const d = cam.target, kin = S.agents.filter(b => b.parents.includes(d.name)), pool = kin.length ? kin : S.agents.slice(); pool.sort((x, y) => Math.hypot(x.x - d.x, x.y - d.y) - Math.hypot(y.x - d.x, y.y - d.y)); setTarget(pool[0]); }
    const a = cam.target, m = models.get(a);
    if (cam.mode !== "cinematic" || t > (cam.shotEnd || 0)) cam.shot = null;
    if (cam.mode === "cinematic" && !cam.shot) { if (!director) director = FrostDirector.build({ S, cam, camera, models, preds: predModels, solidAt, sea: theSea, sun: sunDir, box: stationBox, calm: calmMotion, places: PLACES, beasts: () => beasts, grass: (x, y) => tuftMap.get(x + "," + y) || NOGRASS, solids: [station && station.group, harbour && harbour.root].filter(Boolean), time: () => t, iceMid: () => glacier ? glacier.z : 0, aurora: () => auroraU.uStrength.value, label: g => window.FrostHud && FrostHud.label ? FrostHud.label(g) : "", select: q => { if (q !== cam.target) setTarget(q); } }); if (!director.on) director.start(); director.update(dt); return; }
    const tp = models.get(cam.target).root.position;
    let look = new THREE.Vector3(tp.x, tp.y + 0.35, tp.z), desired;
    if (cam.mode === "overview") {
      const L = C && C.letters && C.letters.done > C.letters.total * 0.25 ? C.letters : null;
      look.set(OV[0], 0, OV[1]);
      const ang = t * 0.02;
      const far = overviewFar(); desired = new THREE.Vector3(OV[0] + Math.sin(ang) * far, far * 0.8, OV[1] + Math.cos(ang) * far);
      if (L && !cam.wide) { look.set(L.x, 0, L.y); desired.set(L.x, 25 + L.text.length * 0.5, L.y + 13); } // what they wrote is meant to be read from here
    } else if (cam.mode === "place") {
      const p = cam.place; if (performance.now() - cam.lastInput > 4000 && !calmMotion) { if (p.sway && Math.abs(cam.userYaw - cam.front) > p.sway) cam.turn = cam.userYaw > cam.front ? -1 : 1; cam.userYaw += dt * 0.035 * (p.sway ? cam.turn : 1); } let d = cam.userYaw - cam.yaw; cam.yaw += d * Math.min(1, dt * 8);
      const low = p.pitch + cam.userPitch, up = p.work ? Math.max(0, rise(p, cam.yaw, cam.dist) - low) : 0; cam.lift = cam.jump ? up : cam.lift + (up - cam.lift) * Math.min(1, dt * 2); const pitch = Math.max(0.04, Math.min(1.35, low + cam.lift)); look.set(p.x, p.y, p.z); desired = new THREE.Vector3(p.x + Math.sin(cam.yaw) * Math.cos(pitch) * cam.dist, p.y + Math.sin(pitch) * cam.dist, p.z + Math.cos(cam.yaw) * Math.cos(pitch) * cam.dist);
    } else {
      const idle = performance.now() - cam.lastInput > 5000;
      if (cam.mode === "follow" && idle) { cam.userYaw *= Math.pow(0.4, dt); cam.userPitch *= Math.pow(0.5, dt); }
      const behind = cam.mode === "follow" ? m.yaw + Math.PI : 0;
      let goalYaw = behind + cam.userYaw;
      let d = goalYaw - cam.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      cam.yaw += d * Math.min(1, dt * (cam.mode === "follow" ? 2.2 : 8));
      const pitch0 = Math.max(0.05, Math.min(1.35, cam.pitch + cam.userPitch + (cam.dist > 8 ? 0.25 : 0)));
      // Against a cliff, step sideways or up to where there is room, the way a person would, and stay there until it is clearly worse.
      if (t > (cam.lookedAt || 0) + 0.25 || t < cam.lookedAt) {
        cam.lookedAt = t; let best = -9; const mine = cam.mode === "orbit" || !idle ? [0] : [0, 0.5, -0.5, 1, -1, 1.6, -1.6];
        for (const sw of mine) for (const up of [0, 0.3, 0.6, 0.9]) { const q = clearWay(look, cam.yaw + sw, Math.min(1.35, pitch0 + up), cam.dist) - Math.abs(sw) * 0.16 - up * 0.3 + (sw === cam.swing && up === cam.lift ? 0.12 : 0); if (q > best) { best = q; cam.toSwing = sw; cam.toLift = up; } }
        cam.swing = cam.toSwing; cam.lift = cam.toLift;
      }
      const ease = Math.min(1, dt * 2.5); cam.sw = (cam.sw || 0) + ((cam.swing || 0) - (cam.sw || 0)) * ease; cam.up = (cam.up || 0) + ((cam.lift || 0) - (cam.up || 0)) * ease;
      const pitch = Math.min(1.35, pitch0 + cam.up), yaw = cam.yaw + cam.sw;
      desired = new THREE.Vector3(look.x + Math.sin(yaw) * Math.cos(pitch) * cam.dist, look.y + Math.sin(pitch) * cam.dist, look.z + Math.cos(yaw) * Math.cos(pitch) * cam.dist);
    }
    if (cam.shot) { look.copy(cam.shot.look); desired.copy(cam.shot.from).lerp(cam.shot.to, 1 - (cam.shotEnd - t) / 13); }
    else if (cam.mode !== "overview" && cam.mode !== "place") {
      // inside the station: lift the camera over the walls and look down through the faded roof
      const inside = tp.x > stationBox.x0 && tp.x < stationBox.x1 && tp.z > stationBox.y0 && tp.z < stationBox.y1;
      if (inside) { const d = desired.clone().sub(look); const len = Math.max(4.5, d.length()); d.y = 0; d.normalize(); desired.set(look.x + d.x * len * 0.45, look.y + len * 0.95, look.z + d.z * len * 0.45); }
      // pull in if a ridge blocks the view of the penguin
      const dir = desired.clone().sub(look);
      for (let s = 0.15; s <= 1.0001; s += 0.08) {
        const px = look.x + dir.x * s, py = look.y + dir.y * s, pz = look.z + dir.z * s;
        if (solidAt(px, pz) + 0.15 > py) { desired.copy(look).addScaledVector(dir, Math.max(0.9 / Math.max(0.9, dir.length()), s - 0.1)); desired.y += 0.3; break; }
      }
    }
    // stay above ground and water
    const gy = solidAt(desired.x, desired.z) + 0.25; if (desired.y < gy) desired.y = gy;
    if (cam.jump || cam.pos.lengthSq() === 0) { cam.jump = false; cam.pos.copy(desired); cam.look.copy(look); }
    cam.pos.lerp(desired, Math.min(1, dt * (cam.mode === "overview" ? 1.5 : 5)));
    cam.look.lerp(look, Math.min(1, dt * 8));
    { const g = solidAt(cam.pos.x, cam.pos.z) + 0.12; if (cam.pos.y < g) cam.pos.y += (g - cam.pos.y) * Math.min(1, dt * 12); }
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    cam.up = (cam.up || 0) + ((cam.lift || 0) - (cam.up || 0)) * Math.min(1, dt * (calmMotion ? 60 : 6)); if (cam.up > 0.004) camera.rotateX(-Math.atan(cam.up * Math.tan(camera.fov * Math.PI / 360))); // a drawer covers the lower part of a phone's screen: look a little lower, so the penguin stands in what is left
  }

  // ---------- labels and speech bubbles (DOM) ----------
  const labelLayer = document.getElementById("labels");
  const labels = new Map();
  function makeLabel(a) {
    const el = document.createElement("div"); el.className = "tag";
    const bub = document.createElement("div"); bub.className = "bubble";
    const name = document.createElement("div"); name.className = "name"; name.textContent = a.name; name.style.setProperty("--scarf", a.color);
    el.appendChild(bub); el.appendChild(name); labelLayer.appendChild(el);
    el.addEventListener("click", () => { setTarget(a); if (cam.mode !== "orbit") setMode("follow"); });
    const L = { el, bub, name, last: "" }; labels.set(a, L); return L;
  }
  function updateLabels() {
    const v = new THREE.Vector3(), now = performance.now();
    for (const [a, L] of labels) if (!S.agents.includes(a)) { L.el.remove(); labels.delete(a); }
    for (const a of S.agents) {
      const L = labels.get(a) || makeLabel(a), m = models.get(a); if (!m) continue;
      v.copy(m.root.position); v.y += S.isChick(a) ? 0.5 : 0.7; v.project(camera);
      const d = camera.position.distanceTo(m.root.position);
      if (window.FrostSpaceView && (FrostSpaceView.away(a.name) || FrostSpaceView.orbiting)) { L.el.style.display = "none"; continue; }
      if (v.z > 1 || d > (S.agents.length > 10 && a !== cam.target ? 26 : 70)) { L.el.style.display = "none"; continue; }
      L.el.style.display = "";
      L.el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - v.y) / 2 * innerHeight).toFixed(1)}px)`;
      const speaking = a.speech && now < a.speechUntil;
      const text = speaking ? a.speech : (a.step && a.step.anim === "sleep" && a.step.phase === "do" ? "z z z" : "");
      if (text !== L.last) { L.bub.textContent = text; L.last = text; }
      L.bub.style.display = text && d < 30 ? "" : "none";
      L.el.classList.toggle("far", d > 22);
      L.el.classList.toggle("selected", a === cam.target);
      L.el.style.zIndex = String(1000 - Math.round(d));
    }
  }

  // ---------- day, night and weather ----------
  const SKY = {
    day: { top: lin("#5f93c4"), hor: lin("#cfe0ea"), sun: new THREE.Color(1.0, 0.95, 0.85) },
    dusk: { top: lin("#34507a"), hor: lin("#f0a774"), sun: new THREE.Color(1.0, 0.6, 0.35) },
    night: { top: lin("#060b18"), hor: lin("#1b2a40"), sun: new THREE.Color(0.35, 0.45, 0.7) },
  };
  const WX = { clear: { cover: 0.36, fog: 0.006, grey: 0 }, overcast: { cover: 0.85, fog: 0.012, grey: 0.55 }, snow: { cover: 0.9, fog: 0.03, grey: 0.6 }, blizzard: { cover: 1, fog: 0.09, grey: 0.75 }, sleet: { cover: 0.95, fog: 0.034, grey: 0.68 }, fog: { cover: 0.6, fog: 0.11, grey: 0.5 } };
  const wxNow = { cover: 0.3, fog: 0.01, grey: 0, snow: 0, sleet: 0, storm: 0, wind: null, dir: 0, gust: 1 };
  const tmpC = new THREE.Color(), top = new THREE.Color(), hor = new THREE.Color(), sunC = new THREE.Color();
  function updateSky(dt, t) {
    const min = S.clock.min, h = S.hourOf(min), el = S.sunElevation(min);
    const az = (h / 24) * Math.PI * 2 + Math.PI; // sun swings around the north at noon (southern hemisphere)
    sunDir.set(-Math.sin(az) * Math.cos(Math.asin(Math.max(-1, Math.min(1, el * 0.8)))), el * 0.8, -Math.cos(az)).normalize();
    const w = WX[S.weather.kind] || WX.clear, k = Math.min(1, dt * 0.4);
    wxNow.cover += (w.cover - wxNow.cover) * k; wxNow.fog += (w.fog - wxNow.fog) * k; wxNow.grey += (w.grey - wxNow.grey) * k;
    wxNow.snow += ((S.weather.kind === "snow" ? 1 : S.weather.kind === "blizzard" ? 2.5 : 0) - wxNow.snow) * k;
    wxNow.sleet += ((S.weather.kind === "sleet" ? 1 : 0) - wxNow.sleet) * k; wxNow.storm += ((S.weather.kind === "blizzard" ? 1 : 0) - wxNow.storm) * k;
    if (wxNow.wind === null) { wxNow.wind = S.weather.wind; wxNow.dir = S.weather.dir; } wxNow.wind += (S.weather.wind - wxNow.wind) * k; let tw = S.weather.dir - wxNow.dir; tw -= Math.round(tw / 6.28318) * 6.28318; wxNow.dir += tw * k; // the wind turns and rises, it does not jump
    wxNow.gust = AIR.gust(t, wxNow.wind); const blow = wxNow.wind * wxNow.gust, wcx = Math.cos(wxNow.dir), wcz = Math.sin(wxNow.dir); theSea.update(t, dt, wxNow.wind, wxNow.dir);
    const day = Math.max(0, Math.min(1, (el + 0.05) / 0.35)), dusk = Math.max(0, 1 - Math.abs(el - 0.02) / 0.2);
    top.copy(SKY.night.top).lerp(SKY.day.top, day); hor.copy(SKY.night.hor).lerp(SKY.day.hor, day);
    hor.lerp(SKY.dusk.hor, dusk * 0.7); top.lerp(SKY.dusk.top, dusk * 0.3);
    const grey = tmpC.setRGB(0.55, 0.6, 0.64).multiplyScalar(0.2 + day * 0.8);
    top.lerp(grey, wxNow.grey); hor.lerp(grey, wxNow.grey * 0.9);
    rage += ((S.god.madness ? 1 : 0) - rage) * Math.min(1, dt * 0.8); if (rage > 0.003) { const l = 0.35 + day * 0.65; tmpC.copy(rageCol).multiplyScalar(l); hor.lerp(tmpC, rage * 0.9); top.lerp(tmpC, rage * 0.75); }
    sunC.copy(SKY.night.sun).lerp(SKY.day.sun, day).lerp(SKY.dusk.sun, dusk * 0.6);
    skyU.uTop.value.copy(top); skyU.uHorizon.value.copy(hor); skyU.uSunDir.value.copy(sunDir); skyU.uSunCol.value.copy(sunC).multiplyScalar((1 - wxNow.grey * 0.85) * (el > -0.1 ? 1 : 0));
    scene.fog.color.copy(hor); scene.fog.density = wxNow.fog * (1 - 0.72 * Math.max(0, Math.min(1, (camera.position.y - 8) / 28))) * (cam.mode === "overview" ? 46 / overviewFar() : 1);
    const lightDir = el > -0.05 ? sunDir : new THREE.Vector3(-sunDir.x, 0.6, -sunDir.z).normalize(); // moonlight
    sun.color.copy(el > -0.05 ? sunC : SKY.night.sun);
    sun.intensity = (el > -0.05 ? 0.4 + day * 2.2 : 0.35) * (1 - wxNow.grey * 0.6);
    hemi.intensity = 0.25 + day * 0.55; hemi.color.copy(top).lerp(tmpC.setRGB(1, 1, 1), 0.4);
    renderer.toneMappingExposure = 0.85 + day * 0.25 + (1 - day) * 0.4;
    const focus = cam.film ? cam.film.at : cam.mode === "place" ? cam.place : models.get(cam.target).root.position;
    const fx = cam.mode === "overview" ? OV[0] : focus.x, fz = cam.mode === "overview" ? OV[1] : focus.z;
    const step = v => Math.pow(1.25, Math.ceil(Math.log(v) / Math.log(1.25))), span = cam.mode === "overview" ? 48 : step(Math.max(5.5, Math.min(34, (cam.film ? cam.film.dist : cam.dist) * 1.7 + 1.5)));
    shDir.copy(lightDir); shDir.y = Math.max(0.13, shDir.y); shDir.normalize(); aimShadow(sun, fx, fz, span, shDir, 60);
    { const over = cam.mode === "overview", ws = over ? 104 : Math.max(46, span * 2.2), far = Math.hypot(fx - wideAt.x, fz - wideAt.z) > 8 || ws !== wideSpan; if (far || wideN++ % (quality > 2 ? 9 : lowPower ? 5 : 3) === 0) { wideAt.x = fx; wideAt.z = fz; wideSpan = ws; camera.getWorldDirection(shY); const k = over ? 0 : ws * 0.45 / (Math.hypot(shY.x, shY.z) || 1); aimShadow(wide, over ? W / 2 : fx + shY.x * k, over ? H / 2 : fz + shY.z * k, ws, shDir, over ? 150 : 90); wide.shadow.needsUpdate = true; } }
    waterU.uSunDir.value.copy(lightDir); waterU.uSunCol.value.copy(sun.color).multiplyScalar(el > -0.05 ? Math.pow(Math.max(0, 1 - wxNow.grey * 1.1), 1.6) : 0.3 * (1 - wxNow.grey));
    waterU.uSky.value.copy(top); waterU.uHorizon.value.copy(hor); waterU.uChop.value = 0.6 + blow * 0.35; waterU.uRoar.value = Math.max(0, Math.min(1, (blow - 3) / 2.6)) * 0.7; waterU.uLight.value = 0.35 + day * 0.65; waterU.uTime.value = t; { const g = 0.4571, v = cam.mode === "overview" ? cam.look : camera.position; water.position.set(Math.round(v.x / g) * g, 0, Math.round(v.z / g) * g); } // the fine part of the sheet stays under the lens
    cloudU.uCover.value = wxNow.cover; cloudU.uTime.value = t; cloudU.uCol.value.copy(hor).lerp(tmpC.setRGB(1, 1, 1), 0.35 * day).multiplyScalar(0.5 + day * 0.6);
    cloudU.uWind.value.set(wcx, wcz).multiplyScalar(0.5 + wxNow.wind);
    skyU.uCloud.value.copy(cloudU.uCol.value); skyU.uCover.value = wxNow.cover; skyU.uTime.value = t; cloudGo += dt * (0.3 + wxNow.wind) * 0.0035; skyU.uDrift.value.set(wcx * cloudGo, wcz * cloudGo);
    if (heaven) { const q = Math.min(3, S.clock.speed || 1); if (quality < 2 || (beat++ & 1)) heaven.update(quality < 2 ? dt : dt * 2, { sun: lightDir, cover: wxNow.cover, flat: Math.max(0, Math.min(1, wxNow.grey * 1.5)), wx: wcx * (0.05 + wxNow.wind * 0.045) * q, wz: wcz * (0.05 + wxNow.wind * 0.045) * q, fast: (S.clock.speed || 1) > 2, idle: cam.mode === "overview" && heaven.sky.uMix.value > 0 });
      skyU.uAmb.value.copy(top).lerp(hor, 0.45).multiplyScalar(1.15).lerp(cloudU.uCol.value, 0.45); { const moon = Math.max(0, Math.min(1, -el / 0.1)); skyU.uSunK.value = 1.55 * (1 + dusk * 0.25); skyU.uSunCol.value.copy(sunC).multiplyScalar((1 - wxNow.grey * 0.85) * (1 - moon)).add(tmpC.copy(SKY.night.sun).multiplyScalar(0.1 * moon * (1 - wxNow.grey * 0.6))); } skyU.uFlash.value = flash; }
    AIR.shade.x += dt * wcx * (0.05 + wxNow.wind * 0.04); AIR.shade.y += dt * wcz * (0.05 + wxNow.wind * 0.04); AIR.shade.z = 0.62 * day * (1 - Math.min(1, wxNow.grey * 1.7)); AIR.shade.w = wxNow.cover;
    groundU.uTime.value = t; { const wt = S.weather.kind === "sleet" ? 1 : S.weather.kind === "fog" ? 0.45 : 0; groundU.uWet.value += (wt - groundU.uWet.value) * (wt > groundU.uWet.value ? k * 0.6 : k * 0.12); } groundU.uSurf.value = theSea.u.uSwell.value.w; swayU.uT.value = t; swayU.uW.value.set(wcx, wcz).multiplyScalar(0.12 + blow * 0.13);
    { const lit = tmpC.copy(hor).lerp(top, 0.35).lerp(sunC, 0.25 * day).multiplyScalar(0.55 + day * 0.75), dr = falling.update(t, dt, { snow: wxNow.snow, sleet: wxNow.sleet, wind: blow, dir: wxNow.dir, col: lit, fogC: hor, fogD: scene.fog.density, lying: S.weather.lying || 0, blizzard: wxNow.storm, high: cam.mode === "overview", open: !!roof && M.roof.opacity < 0.6, lean: quality > 2 }); groundU.uBlow.value.set(wcx, wcz, dr, groundU.uBlow.value.w + dt * blow * 1.25); }
    FP.rim.copy(hor).lerp(top, 0.3).multiplyScalar(0.5 + day * 0.5); if (FM) FM.night(Math.max(0, Math.min(1, (-el + 0.16) / 0.25)));
    const night = Math.max(0, Math.min(1, (-el + 0.02) / 0.25));
    stars.material.opacity = night * (1 - wxNow.cover * 0.9);
    nightK = night; const boost = C ? C.aurora : 0, aur = Math.max(S.auroraTonight(S.dayOf(min - 720)) * (1 - wxNow.cover * 0.8), boost) * night;
    auroraU.uStrength.value = aur * 1.4; auroraU.uTime.value = t; aurora.visible = aur > 0.01;
    sky.position.copy(camera.position); stars.position.copy(camera.position);
    aurora.position.set(camera.position.x, 0, camera.position.z + 160);
    M.glass.emissiveIntensity = night * 1.2; const ly = S.weather.lying || 0; uLying.value += (ly - uLying.value) * (uLying.value < 0.001 || Math.abs(ly - uLying.value) > 0.4 ? 1 : Math.min(1, dt * 0.5)); FP.dust.value += (Math.min(1, wxNow.snow) * 0.9 - FP.dust.value) * Math.min(1, dt * 0.15);
    if (station) station.update(t, night, uLying.value, [wcx * (0.2 + blow), wcz * (0.2 + blow)]);
    if (roof) { const f = models.get(cam.target).root.position, inside = cam.mode !== "overview" && cam.mode !== "place" && f.x > stationBox.x0 && f.x < stationBox.x1 && f.z > stationBox.y0 && f.z < stationBox.y1; M.roof.opacity += ((inside ? 0.05 : 1) - M.roof.opacity) * Math.min(1, dt * 4); M.roof.depthWrite = M.roof.opacity > 0.9; }
  }

  // ---------- main loop ----------
  const bufV = new THREE.Vector2();
  function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); if (post) { renderer.getDrawingBufferSize(bufV); post.size(bufV.x, bufV.y); if (mirror) { if (mirror.rt) mirror.rt.dispose(); mirror.rt = new THREE.WebGLRenderTarget(Math.max(1, bufV.x >> 1), Math.max(1, bufV.y >> 1), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); waterU.uMirror.value = mirror.rt.texture; mirror.n = 0; } } camera.aspect = w / h; lens(); }
  function lens() { camera.fov = camera.aspect < 1 ? 60 : 46; camera.updateProjectionMatrix(); }
  window.addEventListener("resize", resize); resize();
  // Keep it smooth: give up the expensive things one by one when frames are slow.
  let quality = 0, slow = 0; function tune(dt) { if (document.hidden) return; slow += dt > 0.04 ? dt : -dt * 1.5; if (slow < 0) slow = 0; if (slow > 4 && quality < 4 && !window.FROST_STILL) { slow = 0; quality++; if (quality === 1 && mirror && mirror.on) mirror.on = false; if (quality === 2 && post) post.ao = false; if (quality === 2 || quality === 4) { renderer.setPixelRatio(renderer.getPixelRatio() * 0.72); resize(); } if (quality === 3) { for (const l of [sun, wide]) { l.shadow.mapSize.set(1024, 1024); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } } wideSpan = 0; if (C) C.learnEvery = 160; } } }
  let last = performance.now(), t = 0, fpsAcc = 0, fpsN = 0, lastReading = null;
  const stats = { fps: 60 };
  let grounded = false;
  function frame(now) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; t += dt;
    fpsAcc += dt; fpsN++; if (fpsAcc > 1) { stats.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    try { S.update(dt); } catch (e) { stats.errors = (stats.errors || 0) + 1; if (stats.errors < 6) console.error("island", e); } // one bad moment must not stop the world
    syncModels(); updateFauna(t, dt); updateSeals(t, dt); updateWakes(t);
    motion.begin(t, dt, { day: waterU.uLight.value, wx: Math.cos(wxNow.dir) * wxNow.wind * 0.4, wz: Math.sin(wxNow.dir) * wxNow.wind * 0.4, fog: scene.fog.density }); for (const [o, m] of models) motion.animate(o, m, t, dt);
    for (const a of animated.slice()) a.fn(t, dt, nightK, C);
    if (!S.clock.paused) updateKelp(t);
    const claude = S.agents.find(a => a.scholar) || {};
    if (ST.drawScreen) { const on = claude.step && claude.step.id === "browse" && claude.step.phase === "do"; const key = on + ":" + (claude.reading ? claude.reading.q : ""); if (key !== lastReading) { lastReading = key; const b = claude.reading || D.browser[D.browser.length - 1]; if (b) ST.drawScreen(b.q, b.text, on); M.screen.emissiveIntensity = on ? 1.4 : 0.5; } }
    updateCamera(dt, t); if (window.FrostReveal) FrostReveal.frame(dt); const SV = window.FrostSpaceView; if (SV) SV.frame(t, dt); updateGround(!grounded); grounded = true; updateSky(dt, t); if (SV) scene.fog.density *= SV.fog; if (glacier) glacier.update(t, dt, waterU.uLight.value, sunDir, camera.position); if (giants) giants.update(camera.position); if (harbour) harbour.update(t, dt); updateFx(dt); motion.end();
    updateLetters();
    const a = cam.target, st = a && a.stareUntil > now && a.stage >= 4; unease += ((st || S.clock.hush ? 1 : 0) - unease) * Math.min(1, dt * 0.9); if (C) { C.stonePulse = (C.stonePulse || 0) + ((C.gather && C.gather.stone && S.clock.min < C.gather.until ? 0.7 : 0) + (S.clock.hush ? 0.6 : 0) - (C.stonePulse || 0)) * Math.min(1, dt * 0.6); }
    crowd.update(models.values()); const auto = renderer.shadowMap.autoUpdate; if (drawMirror()) renderer.shadowMap.autoUpdate = false; // both pictures share the shadows
    if (SV && SV.render(renderer)) {} else if (post) post.render(scene, camera, { sun: sunDir, shafts: (1 - wxNow.grey) * Math.max(0, Math.min(1, (S.sunElevation(S.clock.min) + 0.08) * 4)) * (calmMotion ? 0.5 : 1), dof: cam.mode === "overview" || quality > 2 ? 0 : cam.film ? (cam.film.dist < 9 ? 0.95 : 0) : cam.dist < 9 ? 0.85 : 0, lens: cam.film ? cam.film.lens : 0, focus: cam.film ? Math.max(0.8, cam.film.dist) : Math.max(1.5, camera.position.distanceTo(cam.look)), time: t, fx: calmMotion ? 0 : unease, cold: S.clock.hush ? unease : 0, lamp: FM && FM.lamp && t - FM.lamp.at < 0.5 ? FM.lamp : null, haze: Math.min(1, wxNow.fog * 7 + (wxNow.snow + wxNow.sleet) * 0.12) });
    else renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = auto;
    if (window.FrostSound) FrostSound.tick(dt);
    tune(dt); updateLabels();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.FrostView = { crowd, sea: theSea, air: wxNow, falling, heaven, giants, harbour, motion, get director() { return director; }, get time() { return t; }, mirror, cam, places: PLACES, goPlace, setTarget, setMode, zoom, stats, renderer, scene, camera, groundAt, models, get quality() { return quality; } };
})();
