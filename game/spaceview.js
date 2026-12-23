// The look of the way to space: the new pieces, the rocket going up, the view from orbit, and the small panel.
(() => {
  const V = window.FrostView, S = window.FrostSim, FM = window.FrostMonuments;
  if (!V || !S || !FM || !window.THREE) return;
  const scene = V.scene, camera = V.camera, groundAt = V.groundAt, V3 = THREE.Vector3;
  const calm = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const space = () => window.FrostSpace || null, phase = () => (space() || {}).phase || "none", since = () => +(space() || {}).t || 0;
  const flying = () => { const p = phase(); return p === "ascent" || p === "orbit" || p === "return"; };
  const snd = (kind, x, z, a) => { const s = window.FrostSound; if (s && s.on) s.event(kind, x, z, a); };
  const lin = h => new THREE.Color(h).convertSRGBToLinear();

  // ---------- materials ----------
  const mat = (hex, rough, metal, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: rough, metalness: metal || 0 }, extra));
  const M = { stone: mat("#6d747a", 0.95), dark: mat("#3b4147", 0.9), brick: mat("#8a4f39", 0.9), iron: mat("#565d66", 0.45, 0.6), steel: mat("#aab3bb", 0.35, 0.65), brass: mat("#b98a3e", 0.35, 0.6), wood: mat("#7a5a3c", 0.85),
    white: mat("#e8ebec", 0.45, 0.15), red: mat("#b4372a", 0.55, 0.1), slab: mat("#8d9296", 0.9), glass: mat("#9fd6e6", 0.08, 0.2, { transparent: true, opacity: 0.45 }),
    ember: mat("#ff8a2a", 0.6, 0, { emissive: lin("#ff6a10"), emissiveIntensity: 1.6 }), port: mat("#2a4a66", 0.15, 0.5, { emissive: lin("#ffd089"), emissiveIntensity: 0.25 }) };
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const mesh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = o.receiveShadow = true; return o; };
  const box = (w, h, d, m, x, y, z) => { const o = mesh(BOX, m, x, y, z); o.scale.set(w, h, d); return o; };
  const geos = {};
  const cyl = (rt, rb, h, m, x, y, z, n) => mesh(geos[`c${rt},${rb},${h},${n}`] || (geos[`c${rt},${rb},${h},${n}`] = new THREE.CylinderGeometry(rt, rb, h, n || 16)), m, x, y, z);
  const rot = (o, rx, ry, rz) => { o.rotation.set(rx || 0, ry || 0, rz || 0); return o; };

  // ---------- the pieces: each a list of parts, bottom first, so the thing grows as the work goes on ----------
  const PARTS = {
    furnace: () => [cyl(0.42, 0.47, 0.24, M.stone, 0, 0.12, 0, 9), cyl(0.33, 0.41, 0.34, M.brick, 0, 0.41, 0, 9), cyl(0.2, 0.32, 0.3, M.brick, 0, 0.73, 0, 9), box(0.2, 0.2, 0.1, M.dark, 0, 0.36, 0.36), box(0.13, 0.13, 0.03, M.ember, 0, 0.35, 0.415), cyl(0.09, 0.13, 0.62, M.dark, 0, 1.18, 0, 9), cyl(0.12, 0.12, 0.06, M.iron, 0, 1.51, 0, 9)],
    anvil: () => [cyl(0.2, 0.23, 0.24, M.wood, 0, 0.12, 0, 10), box(0.26, 0.08, 0.18, M.iron, 0, 0.28), box(0.14, 0.1, 0.11, M.iron, 0, 0.37), box(0.44, 0.1, 0.19, M.iron, 0, 0.47), rot(cyl(0.005, 0.07, 0.2, M.iron, 0.32, 0.48, 0, 10), 0, 0, -Math.PI / 2), rot(box(0.03, 0.34, 0.03, M.wood, -0.3, 0.17, 0.12), 0, 0, -0.35), box(0.14, 0.07, 0.07, M.iron, -0.24, 0.33, 0.12)],
    telescope: () => [cyl(0.34, 0.4, 0.16, M.stone, 0, 0.08, 0, 10), rot(cyl(0.025, 0.035, 0.7, M.wood, -0.17, 0.46, 0.1), 0.2, 0, -0.24), rot(cyl(0.025, 0.035, 0.7, M.wood, 0.17, 0.46, 0.1), 0.2, 0, 0.24), rot(cyl(0.025, 0.035, 0.7, M.wood, 0, 0.46, -0.18), -0.28, 0, 0), cyl(0.08, 0.08, 0.1, M.iron, 0, 0.82),
      rot(cyl(0.085, 0.1, 0.62, M.brass, 0, 0.98, 0.04), 0.85), rot(cyl(0.125, 0.125, 0.2, M.brass, 0, 1.22, 0.31), 0.85), rot(cyl(0.11, 0.11, 0.03, M.glass, 0, 1.29, 0.39), 0.85), rot(cyl(0.04, 0.05, 0.16, M.dark, 0, 0.72, -0.26), 0.85)],
    dome_wall: () => { const out = [box(0.98, 0.22, 0.3, M.stone, 0, 0.11)]; for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) out.push(box(0.29, 0.27, 0.06, M.glass, -0.31 + i * 0.31, 0.37 + row * 0.29, -row * row * 0.035)); for (let i = 0; i < 4; i++) out.push(rot(box(0.035, 0.92, 0.09, M.brass, -0.465 + i * 0.31, 0.66, -0.04), -0.08)); out.push(box(0.98, 0.05, 0.12, M.brass, 0, 1.12, -0.14)); return out; },
    engine_bench: () => { const out = []; for (const a of [-0.34, 0.34]) for (const b of [-0.2, 0.2]) out.push(box(0.07, 0.34, 0.07, M.iron, a, 0.17, b)); out.push(box(0.86, 0.07, 0.56, M.wood, 0, 0.37), rot(cyl(0.14, 0.14, 0.34, M.steel, -0.08, 0.56, 0), 0, 0, Math.PI / 2), rot(cyl(0.07, 0.17, 0.24, M.iron, 0.21, 0.56, 0), 0, 0, Math.PI / 2), rot(cyl(0.035, 0.035, 0.3, M.brass, -0.12, 0.72, 0), 0, 0, Math.PI / 2), cyl(0.03, 0.03, 0.14, M.brass, -0.26, 0.66), box(0.16, 0.05, 0.08, M.red, -0.28, 0.43, 0.2)); return out; },
    fuel_tank: () => [box(0.62, 0.1, 0.62, M.slab, 0, 0.05), cyl(0.03, 0.03, 0.22, M.iron, -0.22, 0.2, -0.22), cyl(0.03, 0.03, 0.22, M.iron, 0.22, 0.2, -0.22), cyl(0.03, 0.03, 0.22, M.iron, -0.22, 0.2, 0.22), cyl(0.03, 0.03, 0.22, M.iron, 0.22, 0.2, 0.22), mesh(new THREE.SphereGeometry(0.34, 18, 9, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.white, 0, 0.62), cyl(0.34, 0.34, 0.48, M.white, 0, 0.86, 0, 18), cyl(0.35, 0.35, 0.09, M.red, 0, 0.92, 0, 18), mesh(new THREE.SphereGeometry(0.34, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), M.white, 0, 1.1), cyl(0.05, 0.05, 0.16, M.brass, 0, 1.48)],
    pad_slab: () => [box(0.99, 0.06, 0.99, M.dark, 0, 0.03), box(0.95, 0.07, 0.47, M.slab, 0, 0.095, -0.24), box(0.95, 0.07, 0.47, M.slab, 0, 0.095, 0.24), box(0.95, 0.012, 0.07, M.brass, 0, 0.136, 0.44), box(0.95, 0.012, 0.07, M.brass, 0, 0.136, -0.44)],
    gantry: () => { const out = [box(0.66, 0.12, 0.66, M.slab, 0, 0.06)]; for (let i = 0; i < 6; i++) { const y = 0.12 + i * 0.75; for (const a of [-0.22, 0.22]) for (const b of [-0.22, 0.22]) out.push(box(0.05, 0.75, 0.05, M.red, a, y + 0.375, b)); out.push(rot(box(0.03, 0.85, 0.03, M.iron, 0, y + 0.375, 0.22), 0, 0, i & 1 ? 0.53 : -0.53), rot(box(0.03, 0.85, 0.03, M.iron, 0.22, y + 0.375, 0), i & 1 ? 0.53 : -0.53), box(0.52, 0.04, 0.52, M.iron, 0, y + 0.75)); } out.push(box(0.55, 0.06, 0.1, M.steel, 0.42, 4.1), cyl(0.012, 0.012, 0.5, M.iron, 0, 4.87), mesh(new THREE.SphereGeometry(0.05, 8, 6), M.ember, 0, 5.14)); return out; },
    rocket: () => rocketParts(),
  };
  function rocketParts() {
    const out = [cyl(0.2, 0.29, 0.22, M.iron, 0, 0.25)];
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5, f = box(0.05, 0.72, 0.34, M.red, Math.sin(a) * 0.52, 0.45, Math.cos(a) * 0.52); f.rotation.y = a; out.push(f); }
    for (let i = 0; i < 4; i++) out.push(cyl(0.42, 0.42, 0.62, M.white, 0, 0.67 + i * 0.62, 0, 20), cyl(0.428, 0.428, 0.035, i === 2 ? M.red : M.steel, 0, 0.98 + i * 0.62, 0, 20));
    out.push(cyl(0.32, 0.42, 0.42, M.white, 0, 3.05, 0, 20));
    for (let i = 0; i < 3; i++) { const p = mesh(new THREE.SphereGeometry(0.085, 12, 8), M.port, 0, 1.3 + i * 0.6, 0.39); p.scale.z = 0.5; out.push(p, rot(mesh(new THREE.TorusGeometry(0.092, 0.018, 8, 16), M.brass, 0, 1.3 + i * 0.6, 0.423))); }
    out.push(cyl(0.001, 0.32, 0.72, M.red, 0, 3.62, 0, 20), cyl(0.012, 0.012, 0.28, M.brass, 0, 4.08));
    return out;
  }
  const scaffold = h => { const g = new THREE.Group(); for (const a of [-0.48, 0.48]) for (const b of [-0.48, 0.48]) g.add(box(0.035, h, 0.035, M.wood, a, h / 2, b)); g.add(box(0.99, 0.03, 0.03, M.wood, 0, h, 0.48), box(0.99, 0.03, 0.03, M.wood, 0, h, -0.48)); return g; };
  const TYPES = Object.keys(PARTS), rockets = new Set();
  const HIGH = { gantry: 4.6, rocket: 3.6, telescope: 1, dome_wall: 0, furnace: 1.1, fuel_tank: 1, pad_slab: 0, anvil: 0, engine_bench: 0 };
  const has = FM.has, make = FM.make;
  FM.has = t => TYPES.includes(t) || has(t);
  FM.make = (type, x, y, s, animated) => {
    if (!TYPES.includes(type)) return make(type, x, y, s, animated);
    const g = new THREE.Group(), body = new THREE.Group(), parts = PARTS[type](), p = s && s.p != null ? s.p : 1;
    parts.forEach(o => body.add(o)); g.add(body);
    const sc = p < 1 && HIGH[type] ? scaffold(HIGH[type]) : null; if (sc) g.add(sc);
    let shown = -1;
    const grow = q => { const n = Math.max(1, Math.ceil(Math.max(0, Math.min(1, q)) * parts.length)); if (n === shown) return; shown = n; parts.forEach((o, i) => { o.visible = i < n; }); if (sc) sc.visible = q < 1; };
    grow(p);
    g.rotation.y = type === "rocket" ? 0.3 : type === "dome_wall" || type === "pad_slab" || type === "gantry" ? 0 : ((x * 7 + y * 3) % 8) * Math.PI / 4;
    const k = x + "," + y;
    if (type === "rocket") rockets.add(k);
    animated.push({ g, fn: t => { const now = S.structs[k]; if (now && now.p != null) grow(now.p); if (type === "rocket") body.visible = !flying(); if (type === "furnace") M.ember.emissiveIntensity = 1.5 + Math.sin(t * 6) * 0.3 + Math.sin(t * 17) * 0.15; } });
    return g;
  };
  // anything of ours that was already standing was built before this file loaded: build it again
  for (const k in S.structs) if (TYPES.includes(S.structs[k].type) && S.onBuild) { const [x, y] = k.split(",").map(Number); if (S.onUnbuild) S.onUnbuild({ x, y }); S.onBuild(Object.assign({ x, y }, S.structs[k])); }

  // ---------- where the pad is ----------
  const find = type => { for (const k in S.structs) if (S.structs[k].type === type) return { k, s: S.structs[k], x: +k.split(",")[0], y: +k.split(",")[1] }; return null; };
  function site() {
    const sp = space(), C = window.FrostCiv; let p = sp && sp.site;
    if (!p) { const r = find("rocket") || find("pad_slab") || find("gantry"); p = r ? [r.x, r.y] : C && C.sites && (C.sites.rocket || C.sites.pad); }
    if (!p) return null;
    const r = find("rocket"), x = (r ? r.x : p[0]) + 0.5, z = (r ? r.y : p[1]) + 0.5;
    return { x, z, y: Math.max(0, groundAt(x, z)) };
  }

  // ---------- the pad and the works, in the list of places ----------
  const place = (id, name, type, up, dist, pitch, yaw) => { const at = () => find(type); V.places.push({ id, name, work: id, dist, pitch, yaw, sway: 0.25, get on() { return !!at(); }, get x() { const a = at(); return a ? a.x + 0.5 : 0; }, get z() { const a = at(); return a ? a.y + 0.5 : 0; }, get y() { return this.on ? groundAt(this.x, this.z) + up : 0; } }); };
  place("launchpad", "The launch pad", "pad_slab", 1.8, 10, 0.16, 0.7);
  place("works", "The works", "furnace", 0.6, 5.5, 0.34, -0.5);

  // ---------- flight: the rocket, its fire and its smoke ----------
  const puffTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.55, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const ship = new THREE.Group(); rocketParts().forEach(o => ship.add(o)); ship.visible = false; scene.add(ship);
  const flame = new THREE.Group(); ship.add(flame);
  for (const [r, h, col, op] of [[0.3, 2.2, 0xff5a08, 0.8], [0.18, 1.5, 0xffa424, 0.95], [0.09, 0.8, 0xfff2c4, 1]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16, 1, true), new THREE.MeshBasicMaterial({ color: lin(col), transparent: true, opacity: op, blending: op > 0.9 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, fog: false })); m.rotation.x = Math.PI; m.position.y = 0.14 - h / 2; flame.add(m); }
  const lamp = new THREE.PointLight(0xff8a30, 0, 16, 2); scene.add(lamp);
  const chute = new THREE.Group(); { const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), mat("#d9622f", 0.8, 0, { side: THREE.DoubleSide })); canopy.position.y = 1.7; chute.add(canopy); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, l = box(0.008, 1.8, 0.008, M.dark, Math.sin(a) * 0.4, 1.25, Math.cos(a) * 0.4); l.rotation.set(Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45); chute.add(l); } chute.add(cyl(0.001, 0.3, 0.45, M.white, 0, 0.45), cyl(0.3, 0.34, 0.16, M.iron, 0, 0.15)); } chute.visible = false; scene.add(chute);
  const smoke = [];
  for (let i = 0; i < 110; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.userData = { v: new V3(), age: 0, life: 1, size: 1 }; scene.add(s); smoke.push(s); }
  let next = 0, owed = 0;
  function puff(x, y, z, vx, vy, vz, size, life) { const s = smoke[next++ % smoke.length], u = s.userData; s.position.set(x, y, z); u.v.set(vx, vy, vz); u.age = 0; u.life = life; u.size = size; s.visible = true; }
  function drift(dt, night) {
    const k = 0.74 - night * 0.48; for (const s of smoke) { if (!s.visible) continue; const u = s.userData; u.age += dt; if (u.age > u.life) { s.visible = false; continue; } u.v.multiplyScalar(Math.pow(0.5, dt)); s.position.addScaledVector(u.v, dt); const a = u.age / u.life; s.scale.setScalar(u.size * (0.5 + a * 2.2)); s.material.opacity = 0.85 * Math.min(1, u.age * 4) * (1 - a); s.material.color.setRGB(k, k, k * 1.03); }
  }
  // how high the rocket is, t seconds after it left
  const height = t => Math.min(520, 0.3 * t * t + 0.15 * t);

  // ---------- the view from orbit: a world of sea ice, with home on it ----------
  let orbit = null;
  function buildOrbit() {
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.1, 400), R = 10;
    let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
    const [c, x] = canvas(1024, 512); x.fillStyle = "#14405e"; x.fillRect(0, 0, 1024, 512);
    const blob = (cx, cy, rx, ry, col, n) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, k = 0.65 + rnd() * 0.6; x[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k); } x.fill(); };
    for (let i = 0; i < 240; i++) { const top = rnd() < 0.5, y = top ? rnd() * rnd() * 150 : 512 - rnd() * rnd() * 150; blob(rnd() * 1024, y, 8 + rnd() * 34, 4 + rnd() * 14, rnd() < 0.5 ? "#dfecf2" : "#b9d2de", 9); }
    x.fillStyle = "#e6f1f5"; x.fillRect(0, 0, 1024, 34); x.fillRect(0, 478, 1024, 34);
    for (let i = 0; i < 26; i++) { const cx = rnd() * 1024, cy = 90 + rnd() * 330; if (Math.abs(cx - 256) < 120 && Math.abs(cy - 230) < 100) continue; blob(cx, cy, 8 + rnd() * 26, 5 + rnd() * 18, "#8f9c9e", 14); blob(cx, cy, 5 + rnd() * 14, 3 + rnd() * 9, "#e4eef2", 11); }
    const tex = t => { const q = new THREE.CanvasTexture(t); q.encoding = THREE.sRGBEncoding; q.anisotropy = 4; return q; };
    const world = new THREE.Group(); sc.add(world);
    world.add(new THREE.Mesh(new THREE.SphereGeometry(R, 72, 48), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.75 })));
    // home, drawn from the ground that is really there
    const W = S.W, H = S.H, [hc, hx] = canvas(W * 3, H * 3), img = hx.createImageData(W * 3, H * 3);
    for (let j = 0; j < H * 3; j++) for (let i = 0; i < W * 3; i++) { const h = groundAt(i / 3, j / 3), o = (j * W * 3 + i) * 4, edge = Math.min(i, j, W * 3 - 1 - i, H * 3 - 1 - j) / 24; const col = h > 1.3 ? [150, 160, 166] : h > 0.02 ? [236, 243, 246] : h > -0.25 ? [70, 140, 160] : [20, 64, 94]; img.data.set(col, o); img.data[o + 3] = h > -0.25 ? 255 * Math.min(1, edge) : 0; }
    hx.putImageData(img, 0, 0);
    const span = 1.15, tall = span * H / W;
    const patch = new THREE.Mesh(new THREE.SphereGeometry(R * 1.003, 48, 32, Math.PI / 2 - span / 2, span, Math.PI / 2 - tall / 2, tall), new THREE.MeshStandardMaterial({ map: tex(hc), transparent: true, roughness: 0.85, depthWrite: false })); world.add(patch);
    const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xffa640, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); world.add(beacon);
    const air = new THREE.Mesh(new THREE.SphereGeometry(R * 1.09, 72, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); n = normalize(normalMatrix*normal); v = -p.xyz; gl_Position = projectionMatrix*p; }", fragmentShader: "varying vec3 n; varying vec3 v; void main(){ float d = max(0.0, dot(-n, normalize(v))); gl_FragColor = vec4(0.3,0.6,1.0, pow(min(1.0, d*2.4), 2.0)*0.75); }" })); sc.add(air);
    const pts = []; for (let i = 0; i < 1400; i++) { const v = new V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).setLength(150); pts.push(v.x, v.y, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); sc.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.4, sizeAttenuation: false })));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.5); sun.position.set(-6, 5, 9); sc.add(sun, new THREE.HemisphereLight(0x3a5a80, 0x05080c, 0.45));
    const capsule = new THREE.Group(); { const b = new THREE.Group(); b.add(cyl(0.16, 0.3, 0.3, M.white, 0, 0.1), cyl(0.3, 0.3, 0.06, M.iron, 0, -0.08), cyl(0.31, 0.31, 0.025, M.red, 0, -0.04), cyl(0.001, 0.16, 0.14, M.red, 0, 0.32)); for (const s of [-1, 1]) b.add(box(0.55, 0.015, 0.22, mat("#24457a", 0.3, 0.6), s * 0.56, -0.02)); const port = mesh(new THREE.SphereGeometry(0.055, 12, 8), M.port, 0, 0.1, 0.225); b.add(port); capsule.add(b); } capsule.scale.setScalar(1.25); sc.add(capsule);
    const lat = v => (v / H - 0.5) * tall, lon = u => (u / W - 0.5) * span;
    return { sc, cam, world, capsule, beacon, at(wx, wz) { const a = lon(wx), b = lat(wz); return new V3(Math.sin(a) * Math.cos(b), -Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(R * 1.006); } };
  }
  function moveOrbit(t) {
    const o = orbit, still = calm.matches, s = site() || { x: S.W / 2, z: S.H / 2 }, wide = o.cam.aspect >= 1;
    o.world.rotation.y = still ? 0 : Math.sin(t * 0.045) * 0.22; o.world.rotation.x = 0.06;
    o.beacon.position.copy(o.at(s.x, s.z)); o.beacon.scale.setScalar(0.34 + (still ? 0 : Math.sin(t * 3) * 0.05));
    o.cam.position.set(0, 9, wide ? 40 : 62); o.cam.lookAt(0, wide ? 1.2 : 0.5, 0);
    const a = still ? 0 : t * 0.11; o.capsule.position.set((wide ? 6.5 : 1.8) + Math.sin(a) * 0.5, 7.5 + Math.sin(a * 1.7) * 0.25, wide ? 22 : 38); o.capsule.rotation.set(0.25 + Math.sin(a) * 0.12, a * 1.4, -0.5 + Math.cos(a * 0.8) * 0.15);
  }

  // ---------- the panel ----------
  const $ = id => document.getElementById(id), panel = $("space"), stateEl = $("sp-state"), go = $("sp-go"), watchBtn = $("sp-watch"), fade = $("sp-fade");
  let watching = false, shut = false;
  const crew = () => ((space() || {}).crew || []).join(", ");
  const BUILDING = { furnace: "the furnace", anvil: "the anvil", telescope: "the telescope", dome_wall: "the glass wall", engine_bench: "the engine bench", fuel_tank: "a fuel tank", pad_slab: "the launch pad", gantry: "the gantry", rocket: "the rocket" };
  function words() {
    const p = phase(), who = crew(), t = Math.floor(since());
    if (p === "ready") return "The rocket stands ready" + (who ? ". Crew: " + who : "") + ".";
    if (p === "countdown") return `Counting down: ${t} s.` + (who ? " Aboard: " + who + "." : "");
    if (p === "ascent") return `Climbing: ${t} s after lift-off.`;
    if (p === "orbit") return (who ? who + (who.includes(",") ? " are" : " is") : "The crew is") + " in orbit, looking down at home.";
    if (p === "return") return "Coming home under the parachute.";
    for (const type of TYPES) for (const k in S.structs) { const s = S.structs[k]; if (s.type === type && s.p != null && s.p < 1) return `Building ${BUILDING[type]}: ${Math.floor(s.p * 100)}%.`; }
    const n = (space() || {}).launches || 0; return n ? `${n} ${n === 1 ? "flight" : "flights"} flown.` : "";
  }
  function renderPanel() {
    const text = words(), p = phase(), live = p === "countdown" || p === "ascent" || p === "orbit" || p === "return", show = !!text && !shut && (p !== "none" || text.startsWith("Building"));
    if (panel.hidden === show) panel.hidden = !show;
    if (!show) return;
    if (stateEl.textContent !== text) stateEl.textContent = text;
    go.hidden = p !== "ready"; watchBtn.hidden = !live;
    const w = watching ? "Stop watching" : "Watch"; if (watchBtn.textContent !== w) watchBtn.textContent = w;
  }
  go.addEventListener("click", () => { const sp = space(); if (sp && sp.launch && phase() === "ready") { sp.launch(); renderPanel(); } });
  watchBtn.addEventListener("click", () => setWatching(!watching));
  $("sp-close").addEventListener("click", () => { shut = true; setWatching(false); renderPanel(); });
  function setWatching(on) { if (on === watching) return; watching = on; if (!on) { V.cam.jump = true; } renderPanel(); }
  window.addEventListener("frost:select", () => { if (V.cam.mode !== "cinematic") setWatching(false); });
  window.addEventListener("frost:mode", e => { if (e.detail !== "cinematic") setWatching(false); });
  window.addEventListener("keydown", e => { if (e.key === "Escape" && watching) setWatching(false); });

  // ---------- every frame ----------
  let was = "none", clock = 0, local = 0, beat = -1, last = "", shake = 0;
  const eye = new V3(), look = new V3(), hidden = new Map(), labelsOff = new Set();
  function entered(p) {
    local = 0; shut = false; beat = -1;
    if (p === "countdown") setWatching(true);
    if (p === "ascent") { const s = site(); if (s) snd("liftoff", s.x, s.z); }
    if (p === "orbit") { snd("orbit"); if (!orbit) orbit = buildOrbit(); }
    if (p === "return") { const s = site(); if (s) snd("chute", s.x, s.z); }
    if (p === "none" || p === "ready") { if (was === "return") { const s = site(); if (s) snd("splash", s.x, s.z); } setWatching(false); }
    if (fade && !calm.matches && (p === "orbit" || was === "orbit")) { fade.classList.remove("on"); void fade.offsetWidth; fade.classList.add("on"); }
  }
  function frame(t, dt) {
    const p = phase(), s = site();
    if (p !== was) { entered(p); was = p; } else local += dt;
    const T = since() || local, night = Math.max(0, Math.min(1, -S.sunElevation(S.clock.min) * 5));
    // the crew are not on the island while they are up
    const gone = flying() ? (space() || {}).crew || [] : [];
    for (const [a, m] of V.models) { if (gone.includes(a.name)) { hidden.set(a, m); m.root.visible = false; } }
    for (const [a, m] of hidden) if (!gone.includes(a.name)) { m.root.visible = true; hidden.delete(a); }
    labelsOff.clear(); for (const n of gone) labelsOff.add(n);
    ship.visible = chute.visible = false; lamp.intensity = 0; shake = 0;
    let h = 0;
    if (s && p === "countdown") {
      const b = Math.floor(T); if (b !== beat) { beat = b; snd("count", s.x, s.z); }
      owed += dt * Math.min(16, 2 + T * 1.6); while (owed >= 1) { owed--; const a = Math.random() * 6.3; puff(s.x + Math.cos(a) * 0.3, s.y + 0.25, s.z + Math.sin(a) * 0.3, Math.cos(a) * 1.1, 0.15, Math.sin(a) * 1.1, 0.5, 3); }
      shake = Math.min(1, T / 10) * 0.35; lamp.position.set(s.x, s.y + 0.6, s.z); lamp.intensity = Math.min(1.5, T / 5);
    } else if (s && p === "ascent") {
      h = height(T); ship.visible = true; ship.position.set(s.x, s.y + h, s.z); ship.rotation.set(0, 0.3, -Math.min(0.16, h * 0.0008));
      const k = 1 + (calm.matches ? 0 : Math.sin(t * 47) * 0.09 + Math.sin(t * 29) * 0.07); flame.scale.set(k, k * (1 + Math.min(1, T / 8) * 0.5), k);
      lamp.position.set(s.x, s.y + h - 0.4, s.z); lamp.intensity = 3.5;
      owed += dt * (h < 60 ? 34 : 14); while (owed >= 1) { owed--; const a = Math.random() * 6.3, low = h < 3, out = low ? 1.6 + Math.random() * 1.4 : 0.25; puff(s.x + Math.cos(a) * 0.15, s.y + Math.max(0.2, h - 1), s.z + Math.sin(a) * 0.15, Math.cos(a) * out, low ? 0.25 : -1.4, Math.sin(a) * out, low ? 0.8 : 0.45, low ? 4.5 : 3.5); }
      shake = Math.max(0.08, 1 - T / 12);
    } else if (s && p === "return") {
      h = Math.max(0, 44 - T * 2.4); const sway = calm.matches ? 0 : Math.sin(t * 1.3) * Math.min(1, h / 6);
      chute.visible = true; chute.position.set(s.x + 2.2 + sway * 0.5, s.y + h, s.z + 1.6); chute.rotation.z = sway * 0.12;
    }
    drift(dt, night);
    if (p === "orbit" && orbit) moveOrbit(t);
    // follow it with the camera
    if (watching && s && p !== "orbit") {
      const up = p === "return" ? h : Math.min(h, 140), tx = p === "return" ? chute.position.x : s.x, tz = p === "return" ? chute.position.z : s.z;
      // back and stay low to the ground, so it goes up into the sky; rise with it a little, late
      const back = (p === "countdown" ? 11 - Math.min(2, T * 0.2) : 11 + up * 0.09) * (camera.aspect < 1 ? 1.35 : 1);
      eye.set(tx + Math.sin(0.75) * back, s.y + 2 + up * 0.55, tz + Math.cos(0.75) * back);
      look.set(tx, s.y + up + 2.7, tz);
      if (shake && !calm.matches) { const a = shake * 0.09; eye.x += (Math.random() - 0.5) * a; eye.y += (Math.random() - 0.5) * a; look.y += (Math.random() - 0.5) * a * 1.5; }
      const ground = Math.max(0, groundAt(eye.x, eye.z)) + 0.4; if (eye.y < ground) eye.y = ground;
      camera.position.copy(eye); camera.lookAt(look);
    }
    document.body.classList.toggle("in-orbit", watching && p === "orbit");
    clock += dt; if (clock > 0.25 || p !== last) { clock = 0; last = p; renderPanel(); }
  }
  function render(renderer) {
    if (!(watching && phase() === "orbit" && orbit)) return false;
    const c = renderer.domElement, a = c.clientWidth / Math.max(1, c.clientHeight);
    if (Math.abs(orbit.cam.aspect - a) > 0.001) { orbit.cam.aspect = a; orbit.cam.updateProjectionMatrix(); moveOrbit(0); }
    renderer.setRenderTarget(null); renderer.render(orbit.sc, orbit.cam); return true;
  }
  window.addEventListener("frost:space", renderPanel);
  window.FrostSpaceView = { frame, render, types: TYPES, away: n => labelsOff.has(n), get fog() { return watching && camera.position.y > 6 ? Math.max(0.12, 6 / camera.position.y) : 1; }, get watching() { return watching; }, watch: setWatching, get orbiting() { return watching && phase() === "orbit"; } };
})();
