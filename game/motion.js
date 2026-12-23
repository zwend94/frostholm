/* How the penguins move: feet that stay where they are put, hops, leaps and dives, belly slides that leave a groove, the long call with
 * the bill to the sky, and the drops, breath and snow all of it throws up. The simulation decides where everyone goes and what they do;
 * this file only decides how it looks. (window.FrostMotion) */
(function () {
  "use strict";
  const PI = Math.PI, TAU = PI * 2, R = Math.random, rr = (a, b) => a + R() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
  const turn = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
  const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  function build(o) {
    const { S, scene, camera, renderer, groundAt, sea, SEA, NOISE, low, tell, hide, U: G } = o, lin = h => new THREE.Color(h).convertSRGBToLinear();
    let T = 0; const env = { day: 1, wx: 0, wz: 0, fog: 0.01 };

    // ---------- drops, mist, breath and loose snow: thrown once, then the graphics card works out where each one is ----------
    const PN = low ? 500 : 1500, pP = new Float32Array(PN * 4).fill(-99), pV = new Float32Array(PN * 4), pK = new Float32Array(PN * 2), pg = new THREE.BufferGeometry(); let pi = 0, pDirty = false;
    pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PN * 3), 3)); pg.setAttribute("aP", new THREE.BufferAttribute(pP, 4)); pg.setAttribute("aV", new THREE.BufferAttribute(pV, 4)); pg.setAttribute("aK", new THREE.BufferAttribute(pK, 2));
    const pU = { uT: { value: 0 }, uH: { value: 800 }, uL: { value: 1 }, uF: { value: 0.01 }, uW: { value: new THREE.Vector2() } };
    const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: pU, transparent: true, depthWrite: false,
      vertexShader: "attribute vec4 aP, aV; attribute vec2 aK; uniform float uT, uH, uF; uniform vec2 uW; varying float vA, vK, vS;\n void main(){ float a = uT - aP.w, k = a/aV.w, q = aK.y; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 0.0; return; }\n float dr = q < 0.5 ? 0.15 : q < 1.5 ? 1.8 : q < 2.5 ? 2.6 : 1.5, gr = q < 0.5 ? 7.0 : q < 1.5 ? 1.3 : q < 2.5 ? -0.16 : 2.2, e = (1.0-exp(-dr*a))/dr;\n vec3 p = aP.xyz + aV.xyz*e; p.y -= gr*(a-e)/dr; p.xz += uW*(q < 0.5 ? 0.02 : 0.3)*(a-e);\n float s = aK.x*(q < 0.5 ? 1.0 : q < 1.5 ? 0.7+2.2*k : q < 2.5 ? 0.45+3.0*sqrt(k) : 0.8+1.3*k); vec4 mv = viewMatrix*vec4(p,1.0); vK = q; vS = fract(aP.w*7.31+aP.x*3.7);\n vA = (q < 0.5 ? 0.9*(1.0-k*k) : q < 1.5 ? 0.75*(1.0-k)*smoothstep(0.0,0.05,k) : q < 2.5 ? 0.3*(1.0-k)*(1.0-k)*smoothstep(0.0,0.12,k) : 0.55*(1.0-k)*smoothstep(0.0,0.05,k))*exp(-pow(length(mv.xyz)*uF,2.0))*smoothstep(0.15,0.5,-mv.z);\n gl_PointSize = min(300.0, s*uH/max(0.1,-mv.z)); if (gl_PointSize < 1.2) { vA *= gl_PointSize/1.2; gl_PointSize = 1.2; } gl_Position = projectionMatrix*mv; }",
      fragmentShader: "uniform float uL; varying float vA, vK, vS;\n" + NOISE + "\n void main(){ vec2 q = gl_PointCoord*2.0-1.0; float d = dot(q,q); if (d > 1.0) discard; float a; vec3 c = vec3(0.80,0.88,0.93);\n if (vK < 0.5) { float hi = smoothstep(0.4,0.0,length(q-vec2(-0.3,-0.35))); c = mix(vec3(0.62,0.74,0.8), vec3(1.25), 0.2+hi); a = smoothstep(1.0,0.35,d); }\n else { a = pow(1.0-d, vK > 2.5 ? 1.0 : 1.6)*(0.35+0.9*fb(q*1.3+vS*50.0)); if (vK > 2.5) c = vec3(0.88,0.92,0.97); } gl_FragColor = vec4(c*uL, a*vA); }" }));
    pts.frustumCulled = false; pts.renderOrder = 6; scene.add(pts); hide(pts);
    // kind: 0 a drop of water, 1 mist, 2 breath in cold air, 3 snow dust
    function toss(kind, x, y, z, vx, vy, vz, life, size) { pP.set([x, y, z, T], pi * 4); pV.set([vx, vy, vz, life], pi * 4); pK.set([size, kind], pi * 2); pi = (pi + 1) % PN; pDirty = true; }

    // ---------- rings on the water where someone goes in or comes out ----------
    const RN = 40, rP = new Float32Array(RN * 4).fill(-99), rg = new THREE.InstancedBufferGeometry(); let ri = 0;
    rg.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); rg.setIndex([0, 2, 1, 0, 3, 2]); rg.setAttribute("aP", new THREE.InstancedBufferAttribute(rP, 4)); rg.instanceCount = RN;
    const rings = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: Object.assign({ uT: pU.uT, uL: pU.uL, uF: pU.uF }, sea.u), transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: NOISE + SEA + "attribute vec4 aP; uniform float uT, uF; varying vec2 vQ; varying float vG, vA; void main(){ float a = uT-aP.z, k = a/2.6; vec2 e = aP.xy + position.xz*aP.w*(0.35+a*0.62); vQ = position.xz; vG = k; vec4 mv = viewMatrix*vec4(e.x, seaY(e)+0.03, e.y, 1.0); vA = k < 0.0 || k > 1.0 ? 0.0 : (1.0-k)*(1.0-k)*exp(-pow(length(mv.xyz)*uF,2.0)); gl_Position = vA > 0.0 ? projectionMatrix*mv : vec4(2.0,2.0,2.0,1.0); }",
      fragmentShader: "uniform float uL; varying vec2 vQ; varying float vG, vA;\n" + NOISE + "\n void main(){ float r = length(vQ); if (r > 1.0) discard; float n = fb(vQ*4.0+vG*2.0), w = 0.05+vG*0.05, d = r-0.82+(n-0.5)*0.08, f = exp(-d*d/(w*w)), g = exp(-pow((r-0.52)/w,2.0))*0.5, churn = smoothstep(0.75,0.1,r)*smoothstep(0.7,0.0,vG)*smoothstep(0.35,0.62,n); gl_FragColor = vec4(vec3(0.84,0.91,0.95)*uL, clamp((f+g)*smoothstep(0.2,0.6,n+0.2)*0.8+churn*0.95,0.0,1.0)*vA); }" }));
    rings.frustumCulled = false; rings.renderOrder = 4; scene.add(rings); hide(rings);
    const ring = (x, z, size) => { rP.set([x, z, T, size], ri * 4); ri = (ri + 1) % RN; rg.attributes.aP.needsUpdate = true; };
    const near = (x, z, d) => { const a = x - camera.position.x, b = z - camera.position.z; return a * a + b * b < d * d; };
    // A body meets the surface: a crown of drops leaning the way it was going, a little mist, a ring.
    function splash(x, z, vx, vz, big, s) {
      if (!near(x, z, 55)) return; const y = sea.at(x, z) + 0.02, n = Math.round((low ? 24 : 80) * big);
      for (let i = 0; i < n; i++) { const a = R() * TAU, q = Math.sqrt(R()), v = rr(0.35, 1.15) * big; toss(0, x + Math.cos(a) * 0.08 * s, y, z + Math.sin(a) * 0.08 * s, Math.cos(a) * v * q + vx * 0.3, rr(0.8, 2.5) * (0.55 + big * 0.45) * (1.15 - q * 0.5), Math.sin(a) * v * q + vz * 0.3, rr(0.4, 0.85), 0.011 + Math.pow(R(), 2.5) * 0.026); }
      for (let i = 0; i < (low ? 4 : 14) * big; i++) toss(1, x + rr(-0.16, 0.16) * s, y + rr(0, 0.12), z + rr(-0.16, 0.16) * s, vx * 0.3 + rr(-0.35, 0.35), rr(0.5, 1.9) * big, vz * 0.3 + rr(-0.35, 0.35), rr(0.45, 0.95), rr(0.14, 0.34) * s); ring(x, z, (0.35 + big * 0.35) * s); tell("splash", x, z, big);
    }

    // ---------- grooves in the snow where someone slid on their belly: seven points across, lit like the snow around them ----------
    const GN = low ? 260 : 900, ACROSS = [-1.45, -1.05, -0.72, 0, 0.72, 1.05, 1.45], HIGH = [0.002, 0.03, 0.012, 0.006, 0.012, 0.03, 0.002], SHOW = [0, 0.75, 0.85, 0.8, 0.85, 0.75, 0], K = ACROSS.length;
    const gP = new Float32Array(GN * K * 2 * 3), gN = new Float32Array(GN * K * 2 * 3), gC = new Float32Array(GN * K * 2 * 4), gI = [], gg = new THREE.BufferGeometry(); let gi = 0, gDirty = false;
    for (let i = 0; i < GN; i++) for (let j = 0; j < K - 1; j++) { const a = i * K * 2 + j, b = a + K; gI.push(a, b, a + 1, a + 1, b, b + 1); }
    gg.setAttribute("position", new THREE.BufferAttribute(gP, 3)); gg.setAttribute("normal", new THREE.BufferAttribute(gN, 3)); gg.setAttribute("color", new THREE.BufferAttribute(gC, 4)); gg.setIndex(gI);
    const groove = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30 })); groove.frustumCulled = false; groove.receiveShadow = true; groove.renderOrder = 1; scene.add(groove); hide(groove);
    const cIn = lin("#a9bccd"), cRim = lin("#eef4f9");
    function row(at, x, z, yaw, w, press) { // one line of points across the groove
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      for (let j = 0; j < K; j++) { const u = ACROSS[j] * w, px = x + rx * u, pz = z + rz * u, q = at + j; gP.set([px, groundAt(px, pz) + HIGH[j] * (0.6 + press * 0.4) + 0.008, pz], q * 3);
        const s = j === 1 ? -0.1 : j === 5 ? 0.1 : j === 2 ? 0.75 : j === 4 ? -0.75 : j === 0 ? -0.35 : j === 6 ? 0.35 : 0, e = 0.08, nx = -(groundAt(px + e, pz) - groundAt(px - e, pz)) / (2 * e) + rx * s, nz = -(groundAt(px, pz + e) - groundAt(px, pz - e)) / (2 * e) + rz * s, l = Math.hypot(nx, 1, nz); gN.set([nx / l, 1 / l, nz / l], q * 3);
        const c = j === 1 || j === 5 || j === 0 || j === 6 ? cRim : cIn; gC.set([c.r, c.g, c.b, SHOW[j] * press], q * 4); }
    }
    function trail(m, x, z, yaw, w) {
      const p = m.tr; if (!p || Math.hypot(x - p.x, z - p.z) > 1.2) { m.tr = { x, z, yaw, k: 0 }; return; } const d = Math.hypot(x - p.x, z - p.z); if (d < 0.1) return;
      const k = Math.min(1, p.k + 0.34), way = Math.atan2(x - p.x, z - p.z), at = gi * K * 2; row(at, p.x, p.z, p.yaw, w, p.k); row(at + K, x, z, way, w, k); gi = (gi + 1) % GN; gDirty = true; m.tr = { x, z, yaw: way, k };
    }
    const endTrail = m => { if (m.tr) { if (m.tr.k) { const at = ((gi + GN - 1) % GN) * K * 2 + K; for (let j = 0; j < K; j++) gC[(at + j) * 4 + 3] = 0; gDirty = true; } m.tr = null; } }; // fade out the last piece

    // ---------- footprints: webbed marks, exactly where the foot came down ----------
    const FN = low ? 400 : 1400, fG = (() => { const q = new THREE.Shape(); q.moveTo(-0.012, -0.03); q.lineTo(-0.045, 0.045); q.lineTo(-0.02, 0.03); q.lineTo(0, 0.062); q.lineTo(0.02, 0.03); q.lineTo(0.045, 0.045); q.lineTo(0.012, -0.03); const g = new THREE.ShapeGeometry(q); g.rotateX(-PI / 2); g.scale(1, 1, -1); return g; })();
    const prints = new THREE.InstancedMesh(fG, new THREE.MeshBasicMaterial({ color: lin("#48617a"), transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }), FN); prints.count = 0; prints.frustumCulled = false; scene.add(prints); hide(prints); let fi = 0;
    const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), eu = new THREE.Euler();
    const soft = (x, z) => { const k = S.tileAt(Math.floor(x), Math.floor(z)); return k === "N" || k === "I" || k === "A" || ("MGRT".includes(k) && G.uLying.value > 0.5); };
    function print(x, z, yaw, sc) {
      const k = S.tileAt(Math.floor(x), Math.floor(z)), snowy = "MGRT".includes(k) && G.uLying.value > 0.5; if (Math.abs(x - camera.position.x) + Math.abs(z - camera.position.z) < 12) tell("step", x, z, snowy ? "N" : k); if (k !== "N" && k !== "I" && k !== "A" && k !== "B" && !snowy) return;
      const h = groundAt(x, z), ex = groundAt(x + 0.1, z) - h, ez = groundAt(x, z + 0.1) - h; if (k === "B") sc *= 0.7; v1.set(-ex, 0.1, -ez).normalize(); q1.setFromUnitVectors(UP, v1).multiply(q2.setFromAxisAngle(UP, yaw)); v2.set(sc, 1, sc); v3.set(x + v1.x * 0.016, h + v1.y * 0.016, z + v1.z * 0.016); m4.compose(v3, q1, v2); prints.setMatrixAt(fi, m4); fi = (fi + 1) % FN; prints.count = Math.max(prints.count, fi); prints.instanceMatrix.needsUpdate = true;
    }

    // ---------- feet ----------
    const floorY = (x, z) => groundAt(x, z) + o.planks(x, z);
    function put(m, i, x, z, yaw, mark) { // this foot is on the ground here, and stays here until its next step
      const f = m.ft[i]; f.x = x; f.z = z; f.yaw = yaw; f.y = floorY(x, z); const a = 0.05, sx = Math.sin(yaw) * a, sz = Math.cos(yaw) * a; f.tilt = clamp(-Math.atan2(floorY(x + sx, z + sz) - floorY(x - sx, z - sz), 2 * a), -0.6, 0.6); f.u = 1; if (mark) print(x, z, yaw, m.root.scale.x);
    }
    const SIDE = [-1, 1];
    // mode: "walk" one foot after the other, "hop" both together, "stand", or "off" the ground (k: how far the legs trail behind the body)
    function legs(m, x, z, mode, dir, L, hop, dt, off, sc) {
      const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw), dx = Math.sin(dir), dz = Math.cos(dir), home = i => { const a = SIDE[i] * 0.062 * sc, b = 0.018 * sc; return [x + cy * a + sy * b, z - sy * a + cy * b]; };
      if (!m.ft) { m.ft = [{}, {}]; for (const i of [0, 1]) { const [a, b] = home(i); put(m, i, a, b, m.yaw); } }
      if (off > 0.5) m.loose = true; else if (m.loose) { m.loose = false; for (const i of [0, 1]) { const [a, b] = home(i); put(m, i, a, b, m.yaw, true); } }
      if (!m.loose) for (const i of [0, 1]) {
        const f = m.ft[i], [hx, hz] = home(i);
        if (mode === "walk" || mode === "hop") {
          const p = mode === "hop" ? (hop < 0.58 ? hop / 0.58 : -1) : ((m.gait + i * PI) % TAU) / PI, up = p >= 0 && p < 1; // each foot is in the air for half of the time
          if (up) { if (f.u === 1) { f.fx = f.x; f.fz = f.z; f.fy = f.y; } f.u = p * 0.999; const go = L * (mode === "hop" ? 0.21 + 0.58 * (1 - p) : 1.5 - p), e = ss(0, 1, p); f.gx = hx + dx * go; f.gz = hz + dz * go; f.x = mix(f.fx, f.gx, e); f.z = mix(f.fz, f.gz, e); f.lift = Math.sin(p * PI) * (mode === "hop" ? 0.02 : 0.032) * sc; f.y = mix(f.fy, floorY(f.x, f.z), e) + f.lift; f.tilt = Math.sin(p * PI) * (0.75 - p) * 0.9; f.yaw += turn(m.yaw - f.yaw) * Math.min(1, dt * 16); }
          else if (f.u < 1) put(m, i, f.gx === undefined ? hx : f.gx, f.gz === undefined ? hz : f.gz, m.yaw, true);
        } else if (f.u < 1) { f.u = Math.min(0.999, f.u + dt * 6.5); const e = ss(0, 1, f.u); f.x = mix(f.fx, hx, e); f.z = mix(f.fz, hz, e); f.y = mix(f.fy, floorY(f.x, f.z), e) + Math.sin(f.u * PI) * 0.022 * sc; f.tilt = Math.sin(f.u * PI) * 0.25; f.yaw += turn(m.yaw - f.yaw) * Math.min(1, dt * 14); if (f.u >= 0.999) put(m, i, hx, hz, m.yaw, true); } // a small step to stand straight again
        else if (m.ft[1 - i].u === 1 && (Math.hypot(f.x - hx, f.z - hz) > 0.045 * sc || Math.abs(turn(m.yaw - f.yaw)) > 0.45)) { f.fx = f.x; f.fz = f.z; f.fy = f.y; f.u = 0; }
        const far = Math.hypot(f.x - hx, f.z - hz), most = 0.17 * sc; if (far > most) { const k = most / far; f.x = hx + (f.x - hx) * k; f.z = hz + (f.z - hz) * k; if (f.u === 1) f.y = floorY(f.x, f.z); } // short legs
      }
      for (const i of [0, 1]) {
        const f = m.ft[i], g = m.feet[i], ex = f.x - x, ez = f.z - z; if (off < 0.999) { g.position.set((ex * cy - ez * sy) / sc, Math.max(-0.06, (f.y - m.root.position.y) / sc), (ex * sy + ez * cy) / sc); g.quaternion.setFromEuler(eu.set(f.tilt, turn(f.yaw - m.yaw) + SIDE[i] * 0.2, 0, "YXZ")); }
        if (off > 0.001) { const kick = m.kick ? Math.sin(m.kick + i * PI) : 0; v1.set(SIDE[i] * 0.05, mix(-0.012, 0.035, m.lay), mix(0.02, -0.015, m.lay)).applyQuaternion(m.body.quaternion).add(m.body.position); q1.setFromEuler(eu.set((PI * 0.5 + 0.25) * m.lay + 0.3 * (1 - m.lay) + kick * 0.35, SIDE[i] * 0.2 * (1 - m.lay), SIDE[i] * 0.18 * m.lay, "XYZ")); q1.premultiply(m.body.quaternion); if (off > 0.999) { g.position.copy(v1); g.quaternion.copy(q1); } else { g.position.lerp(v1, off); g.quaternion.slerp(q1, off); } }
      }
    }

    // ---------- the long call ----------
    // One bird throws its bill to the sky, spreads its flippers and pumps the sound out of its chest; now and then the ones beside it take it up.
    const CAN = { idle: 1, look: 1, gaze: 1, display: 1, huddle: 1, warm: 1, brood: 1, attend: 1 }; let callIn = 2; const later = [];
    const free = q => !q.dead && !q.swimming && !q.convo && !q.flee && !q.foe && !(q.call && q.call.end > T) && !(q.speechUntil > performance.now()) && CAN[q.anim || "idle"];
    function call(q, level) { const chick = q.chick || (q.born !== undefined && S.isChick(q)), mac = q.kind === "macaroni", n = mac ? 7 : 3 + (R() * 3 | 0), step = mac ? 0.13 : 0.6; q.call = { at: T, n, step, end: T + n * step + 0.35, last: -1, chick }; tell("call", q.x + 0.5, q.y + 0.5, { q, level: level || (q === o.cam.target ? 0.36 : 0.5), n, step }); }
    function calls(dt) {
      if (S.clock.paused || S.clock.hush) return; const cx = camera.position.x, cz = camera.position.z;
      for (let i = later.length - 1; i >= 0; i--) if (later[i].t < T) { const q = later[i].q; later.splice(i, 1); if (free(q)) call(q, 0.4); }
      if ((callIn -= dt) > 0) return; const all = S.agents.concat(S.extras).filter(q => !(q.step && q.step.anim === "sleep") && free(q) && Math.hypot(q.x + 0.5 - cx, q.y + 0.5 - cz) < 34);
      callIn = rr(1.4, 6.5) * (S.isNight(S.clock.min) ? 4 : 1) * (S.weather.kind === "blizzard" ? 2.2 : 1) / (1 + all.length * 0.06); if (!all.length) return; const q = all[R() * all.length | 0]; call(q);
      const mate = q.mate && S.agents.find(b => b.name === q.mate); for (const b of all) if (b !== q && later.length < 6 && Math.hypot(b.x - q.x, b.y - q.y) < 2.6 && R() < (b === mate ? 0.9 : 0.3)) later.push({ q: b, t: T + rr(0.5, 1.8) });
    }

    // ---------- the whole body ----------
    const snowRun = q => { let n = 0; for (const p of q.path || []) { if (!soft(p[0] + 0.5, p[1] + 0.5)) break; if (++n > 5) break; } return n; };
    const waterRun = q => { let n = 0; for (const p of q.path || []) { if (!S.isWater(p[0], p[1])) break; if (++n > 5) break; } return n; };
    function leap(m, kind, T0, y0, h, more) { m.leap = Object.assign({ kind, t: 0, T: T0, y0, h }, more); }

    function animate(q, m, t, dt) {
      const now = performance.now(), wx = q.x + 0.5, wz = q.y + 0.5, sc = m.root.scale.x, anim = q.anim || "idle", ph = t + m.phase, dead = q.dead, harbour = o.harbour(), cam = o.cam;
      const px = m.pos.x, pz = m.pos.z, jump = (px - wx) * (px - wx) + (pz - wz) * (pz - wz) > 36 || m.pos.lengthSq() === 0;
      if (jump) { m.pos.set(wx, 0, wz); m.ft = null; m.leap = null; m.tr = null; m.ahead = 0; m.wet = undefined; } else { const k = Math.min(1, dt * 10); m.pos.x += (wx - px) * k; m.pos.z += (wz - pz) * k; }
      const fishy = q.inv && q.inv.fish > 0 && q.step && (q.step.id === "stock" || q.step.id === "giveFish") && !q.swimming, held = q.relic === undefined || q.relic === null ? fishy && window.FrostMonuments ? 99 : -1 : q.relic; if ((harbour || held === 99 || m.held === 99) && (m.held === undefined ? -1 : m.held) !== held) { // something found at Rust Harbour, carried home in the bill
        if (m.thing) m.headPiv.remove(m.thing); m.thing = null; m.held = held; if (held === 99) { m.thing = window.FrostMonuments.fish(); m.thing.position.set(0, 0.03, 0.158); m.headPiv.add(m.thing); } else if (held >= 0 && harbour) { m.thing = harbour.relic(held); m.thing.scale.setScalar(0.62); m.thing.position.set(0, held === 4 ? -0.17 : held === 0 ? -0.175 : -0.062, 0.175); if (held === 2) m.thing.rotation.x = -0.5; if (held === 3 || held === 6) m.thing.rotation.y = 0.12; m.headPiv.add(m.thing); } }
      const old = m.yaw; m.yaw += turn(Math.atan2(Math.cos(q.heading || 0), Math.sin(q.heading || 0)) - m.yaw) * Math.min(1, dt * 6); const veer = dt > 0 ? turn(m.yaw - old) / dt : 0;

      let wet = !!q.swimming; // it goes in where the ground ends, which is a little before the middle of the first water tile
      if (wet || dead) m.pre = 0; else if (q.path && q.path.length && m.wet === false && m.X !== undefined) { const p0 = q.path[0], p1 = q.path[1], here = Math.round(q.x) === p0[0] && Math.round(q.y) === p0[1], n = here ? p1 : p0; if (n && S.isWater(n[0], n[1]) && floorY(m.X + Math.sin(m.yaw) * 0.22, m.Z + Math.cos(m.yaw) * 0.22) < 0.03) m.pre = t + 0.8; } if (m.pre > t) wet = true;
      const close = near(m.pos.x, m.pos.z, 45); let ahead = m.ahead || 0;
      if (m.wet === undefined) m.wet = wet;
      if (wet !== m.wet && !dead) { // from one world into the other
        m.wet = wet; m.tob = false; const quick = clamp(0.6 / Math.max(0.5, m.v), 0.2, 0.55);
        if (wet) leap(m, "in", clamp(quick, 0.25, 0.5), m.y, 0.17);
        else { const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), at = (() => { for (let d = 0.2; d < 1.8; d += 0.1) if (floorY(m.pos.x + fx * d, m.pos.z + fz * d) > 0.03) return d + 0.22; return 9; })(), k = S.tileAt(Math.floor(m.pos.x + fx * at), Math.floor(m.pos.z + fz * at)), edge = at < 2 && ("INAKRTX".includes(k) || floorY(m.pos.x + fx * (at + 0.1), m.pos.z + fz * (at + 0.1)) > 0.2), T1 = 0.6; if (edge) leap(m, "out", T1, m.y, 0.28, { fx, fz, y1: floorY(m.pos.x + fx * at, m.pos.z + fz * at), reach: Math.max(0.15, at - 0.96 * T1 * clamp(S.clock.speed, 0.3, 4)) }); else leap(m, "surf", 0.85, m.y, 0.02, { fx, fz }); splash(m.pos.x + fx * 0.15, m.pos.z + fz * 0.15, fx, fz, edge ? 0.7 : 0.4, sc); }
      }
      if (ahead > 0.0005 && !(m.leap && m.leap.fx !== undefined)) ahead *= Math.pow(0.16, dt); m.ahead = ahead;
      const X = m.pos.x + (m.ax || 0) * ahead, Z = m.pos.z + (m.az || 0) * ahead, g = floorY(X, Z);
      const gx = X - (m.X === undefined ? X : m.X), gz = Z - (m.X === undefined ? Z : m.Z), went = jump ? 0 : Math.hypot(gx, gz); m.X = X; m.Z = Z; m.v = (m.v || 0) + ((dt > 0 ? went / dt : 0) - (m.v || 0)) * Math.min(1, dt * 7); if (went > 0.0004) m.dir = Math.atan2(gx, gz); if (m.dir === undefined) m.dir = m.yaw;

      // what the body wants to do
      let y = wet ? -0.1 : g, pitch = 0, roll = 0, twist = 0, side = 0, bob = 0, sq = 1, wide = 1, headX = 0, headY = 0, headR = 0, fl = 0.15, sweep = 0, flap = 0, neck = 0, mode = "stand", off = wet ? 1 : 0, L = 0.2 * sc, hop = 0, fast = 6, prone = wet; m.kick = 0;
      const snow = !wet && soft(X, Z), rock = !wet && S.tileAt(Math.floor(X), Math.floor(Z)) === "R" && G.uLying.value < 0.8;
      if (!wet && (anim === "walk" || anim === "slide")) {
        if (!m.tob && !m.leap && snow) { const run = snowRun(q), end = q.path && q.path.length ? q.path[q.path.length - 1] : [0, 0]; if (run >= 1 && anim === "slide" || run >= 4 && held < 0 && (q.flee || m.v > 1.9 || h2(end[0] + end[1] * 7, m.phase) < 0.4)) { m.tob = true; leap(m, "flop", 0.34, m.y, 0.07); } }
        else if (m.tob && !m.leap && (!snow || !snowRun(q))) m.tob = false;
      } else if (m.tob && anim !== "slide") m.tob = false;
      if (m.tob) { // on the belly: flippers and feet push in turn, and the body rides between the strokes
        prone = true; m.push = (m.push || 0) + Math.min(went, 0.3) * 9; const s = Math.sin(m.push), c = Math.max(0, s); pitch = 1.5 + c * 0.05; y = g; fl = 0.75 - c * 0.35; sweep = -0.2 + s * 0.75; headX = -1.12; headY = clamp(veer * 0.12, -0.5, 0.5); roll = clamp(-veer * 0.1, -0.3, 0.3) + Math.sin(m.push * 0.5) * 0.05; off = 1; m.kick = m.push * 0.5; fast = 10;
        if (!m.leap) trail(m, X, Z, m.yaw, 0.115 * sc); if (close && m.v > 0.5 && R() < dt * (6 + m.v * 9)) toss(3, X + Math.sin(m.dir) * 0.2 + rr(-0.08, 0.08), g + 0.03, Z + Math.cos(m.dir) * 0.2 + rr(-0.08, 0.08), Math.sin(m.dir) * m.v * 0.5 + rr(-0.3, 0.3), rr(0.2, 0.7), Math.cos(m.dir) * m.v * 0.5 + rr(-0.3, 0.3), rr(0.4, 0.8), rr(0.05, 0.13));
      } else switch (anim) {
        case "walk": {
          if (rock) { mode = "hop"; L = 0.28 * sc; m.hop = ((m.hop || 0) + went / L) % 1; hop = m.hop; const a = hop < 0.58 ? hop / 0.58 : -1; if (a >= 0) { bob = Math.sin(a * PI) * 0.085; pitch = 0.3 - a * 0.22; fl = 0.75; sweep = 0.5 - a * 0.5; sq = 1.03; } else { const c = Math.sin((hop - 0.58) / 0.42 * PI); sq = 1 - c * 0.075; pitch = 0.1 + c * 0.14; fl = 0.5; sweep = 0.25; } headX = -pitch * 0.8; fast = 16; m.gait = 0; break; } // over rocks: both feet together
          L = 0.168 * sc * (1 + 0.4 * clamp(m.v - 1, 0, 1.6)); m.gait = ((m.gait || 0) + Math.min(went * PI / L, 1.4)) % TAU; mode = "walk"; const s = Math.sin(m.gait), c = Math.cos(m.gait); // the foot in the air swings through while the whole bird leans over the other one
          roll = -s * 0.15; side = s * 0.02; twist = -c * 0.15; bob = Math.abs(s) * 0.012; fl = 0.4 + Math.abs(c) * 0.06; sweep = 0.12; pitch = 0.05 + clamp((m.v - 1) * 0.07, 0, 0.16); headR = -roll * 0.85; headX = -pitch * 0.7 - 0.02; headY = -twist * 0.85 + clamp(veer * 0.15, -0.5, 0.5); break; }
        case "dead": roll = 1.5; prone = wet; y = wet ? -0.1 - Math.min(1, (now - q.deadAt) / 9000) * 0.7 : g + 0.1; fl = 0.3; off = 1; break;
        case "brood": pitch = 0.25; y = g - 0.05; sq = 0.86; headX = 0.35 + Math.sin(ph * 0.5) * 0.15; fl = 0.12; break;
        case "fight": { const c = (ph * 1.7) % 1, hit = c < 0.35 ? Math.sin(c / 0.35 * PI) : 0; pitch = hit * 0.75; headX = 0.2 + hit * 0.5; fl = 0.9 + Math.sin(ph * 16) * 0.6; bob = hit * 0.08; roll = Math.sin(ph * 5) * 0.08; break; }
        case "display": { const b = Math.sin(ph * 1.6); if (b > 0) { pitch = b * 0.5; headX = 0.5 * b; fl = 0.3; sweep = 0.4 * b; } else { headX = b * 1.2; neck = -b * 0.05; fl = 0.3 - b * 0.7 + Math.sin(ph * 6) * 0.1; sq = 1 - b * 0.03; } break; } // a deep bow, then up to the sky
        case "ayes": { const u = Math.min(1, Math.max(0, Math.sin(ph * 2.1)) * 2.2); headX = -0.35 - u * 0.75; neck = 0.02 + u * 0.03; fl = 0.35 + u * (1.15 + Math.sin(ph * 19) * 0.22); sweep = u * 0.3; sq = 1 + u * 0.03; break; } // bill up, flippers wide: yes
        case "sleep": headX = 0.9; headY = 0.5; neck = -0.03; sq = 0.92 + Math.sin(ph * 1.1) * 0.012; fl = 0.05; y = g - 0.02; break;
        case "peck": case "build": { const k = Math.max(0, Math.sin(ph * 4)); headX = k * 1.0; pitch = k * 0.42; sweep = k * 0.5; break; }
        case "eat": headX = -Math.abs(Math.sin(ph * 6)) * 0.6; break;
        case "gaze": headX = -0.75; neck = 0.025; headY = Math.sin(ph * 0.3) * 0.5; break;
        case "vigil": roll = Math.sin(t * 0.9) * 0.055; headX = -0.3 + Math.sin(t * 0.9) * 0.1; fl = 0.1 + Math.max(0, Math.sin(t * 0.45)) * 0.12; break; // all in time with each other
        case "mirror": pitch = 0.2; headX = 0.62; headY = Math.sin(ph * 0.55) * 0.45; headR = Math.sin(ph * 0.4) * 0.35; fl = 0.14; break;
        case "listen": pitch = 0.17 + Math.sin(ph * 0.5) * 0.02; headX = 0.42; headR = 0.32 + Math.sin(ph * 0.4) * 0.06; fl = 0.5; sweep = -0.45; break; // its head against the stone
        case "attend": headX = -0.45; headY = Math.sin(ph * 0.6) * 0.12; roll = Math.sin(ph * 0.9) * 0.05; break;
        case "look": headY = Math.sin(ph * 0.9) * 0.9; neck = 0.04; break;
        case "talk": { const say = q.speechUntil > now ? 1 : 0; m.say = (m.say || 0) + (say - (m.say || 0)) * Math.min(1, dt * 5); const b = Math.sin(ph * 7.3) * 0.6 + Math.sin(ph * 4.1) * 0.4; headX = b * 0.14 * m.say - 0.05; headY = Math.sin(ph * 0.9) * 0.12; headR = (1 - m.say) * Math.sin(ph * 0.35) * 0.3; fl = 0.2 + m.say * Math.max(0, Math.sin(ph * 2.3)) * 0.75; bob = m.say * Math.max(0, b) * 0.008; break; } // who speaks moves; who listens tilts the head
        case "type": headX = 0.25; fl = 0.5 + Math.abs(Math.sin(ph * 12)) * 0.25; sweep = -0.7 + Math.sin(ph * 12) * 0.15; break;
        case "hop": bob = Math.abs(Math.sin(ph * 6)) * 0.18; fl = 0.8 + Math.sin(ph * 12) * 0.4; off = bob > 0.03 ? 0.35 : 0; break;
        case "give": pitch = 0.45; headX = 0.35; fl = 0.6; sweep = 0.3; break;
        case "warm": case "huddle": neck = -0.028; fl = 0.05; roll = Math.sin(ph * 1.5) * 0.04; sq = 0.97; break;
        default: if (!wet) { roll = Math.sin(ph * 0.8) * 0.02; headY = (Math.floor(h2(Math.floor(ph * 0.7), m.phase * 99) * 5) - 2) * 0.3 * (Math.sin(ph * 0.21) > -0.2 ? 1 : 0); headX = (h2(Math.floor(ph * 0.45), 7) - 0.5) * 0.3; sq = 1 + Math.sin(ph * 2) * 0.012;
          const pr = Math.sin(ph * 0.17 + 2), st = Math.sin(ph * 0.11 + m.phase * 3); if (pr > 0.93) { headX = 1.05 + Math.sin(ph * 14) * 0.12; headY = 0.75; } else if (pr < -0.985) { fl = 1.5 + Math.sin(ph * 26) * 0.5; headX = -0.5; } else if (st > 0.985) { headX = -0.95; neck = 0.05; sq = 1.045; fl = 0.95; sweep = 0.55; } else if (st < -0.9) neck = 0.035; } // looks about, preens, flaps, and now and then has a long stretch
      }

      // in the water
      if (wet && !dead) {
        const run = m.v > 0.7; off = 1; prone = true; m.kick = run ? ph * 3 : ph * 5;
        if (anim === "dive") { // fishing: float and look down, tip over, fly about below, come up for air
          const c = ((ph * 0.17) % 1 + 1) % 1, was = m.cyc === undefined ? c : m.cyc; m.cyc = c; if (c < 0.3) { y = -0.08; pitch = 1.32; headX = -0.35 + Math.sin(ph * 1.3) * 0.35; fl = 0.5; flap = Math.sin(ph * 3) * 0.15; } else if (c < 0.4) { const u = (c - 0.3) / 0.1; y = -0.08 - u * 0.4; pitch = 1.5 + u * 1.0; headX = -0.6; fl = 1.1; flap = Math.sin(ph * 12) * 0.5; } else if (c < 0.8) { const u = (c - 0.4) / 0.4; y = -0.48 - Math.sin(u * PI) * 0.6; pitch = 2.3 - u * 1.4; headX = -1.0; fl = 1.25; flap = Math.sin(ph * 13) * 0.6; roll = Math.sin(ph * 1.9) * 0.5; } else { const u = (c - 0.8) / 0.2; y = mix(-0.48, -0.08, ss(0, 0.6, u)); pitch = mix(0.95, 1.3, ss(0.3, 1, u)); headX = -1.0; fl = 0.9; flap = Math.sin(ph * 9) * 0.3; }
          if (was < 0.33 && c >= 0.33) splash(X, Z, 0, 0, 0.35, sc); if (was < 0.9 && c >= 0.9) splash(X, Z, 0, 0, 0.25, sc);
        } else if (run) { // flying under the surface, and out through the air for a breath
          y = (m.air < 0.3 ? -0.2 : -0.32) + Math.sin(ph * 4.5) * 0.02; pitch = 1.52 + Math.sin(ph * 4.5 + 1) * 0.05; headX = -1.12; fl = 1.22; flap = Math.sin(ph * 13) * 0.62; sweep = Math.cos(ph * 13) * 0.15; roll = clamp(-veer * 0.22, -0.8, 0.8); fast = 8; m.air = (m.air === undefined ? rr(0.2, 1.4) : m.air) - dt;
          if (m.air <= 0 && !m.leap && !(m.under > 0.02) && m.v > 1.5 && waterRun(q) >= (m.v > 4 ? 4 : 2)) { m.air = rr(0.7, 2); leap(m, "porpoise", rr(0.58, 0.68), m.y, m.chick ? 0.36 : rr(0.42, 0.52)); }
        } else { // resting on the surface like a duck; sometimes it rolls on its side and washes
          y = -0.075 + Math.sin(ph * 1.7) * 0.012; pitch = 1.24; headX = -0.95 + Math.sin(ph * 0.7) * 0.1; headY = Math.sin(ph * 0.43) * 0.6; fl = 0.45; flap = Math.sin(ph * 2.4) * 0.2; const wash = ss(0.86, 0.93, Math.sin(ph * 0.21 + m.phase * 2)); if (wash > 0) { roll = wash * (1.25 + Math.sin(ph * 5) * 0.3); fl = mix(fl, 1.2 + Math.sin(ph * 9) * 0.5, wash); headX = mix(headX, 0.5, wash); if (close && R() < dt * 9 * wash) toss(0, X + rr(-0.15, 0.15), 0.06 + m.lift, Z + rr(-0.15, 0.15), rr(-0.6, 0.6), rr(0.6, 1.5), rr(-0.6, 0.6), 0.5, rr(0.008, 0.018)); }
        }
        const ice = o.under(X, Z); m.under = (m.under || 0) + (ice - (m.under || 0)) * Math.min(1, dt * 4); if (m.under > 0.02) { y -= m.under; pitch = Math.max(pitch, 1.4); }
      } else if (!wet) { m.under = 0; m.air = undefined; }

      // through the air
      const lp = m.leap; let flying = false;
      if (lp) {
        lp.t += dt; const u = Math.min(1, lp.t / lp.T), k = lp.kind, vh = Math.max(0.6, m.v), vy = (4 * lp.h * (1 - 2 * u)) / lp.T; flying = true; fast = 18;
        if (k === "porpoise") { const top = sea.at(X, Z); y = lp.y0 + 4 * lp.h * u * (1 - u); pitch = PI / 2 - Math.atan2(vy, vh) * 0.9; headX = -1.05; fl = 0.5; sweep = 0.35; flap = 0; m.lift = top; const out = y > 0.02; if (out !== !!lp.out) { lp.out = out; splash(X, Z, Math.sin(m.dir) * vh, Math.cos(m.dir) * vh, out ? 0.4 : 0.75, sc); } if (out && close && R() < dt * 40) toss(0, X, y + 0.1 + m.lift, Z, rr(-0.2, 0.2), rr(-0.2, 0.2), rr(-0.2, 0.2), 0.4, rr(0.007, 0.014)); } // drops run off it
        else if (k === "in") { y = mix(lp.y0, -0.24, u * u) + 4 * lp.h * u * (1 - u); pitch = mix(0.35, 2.25, ss(0.05, 0.75, u)) - ss(0.8, 1, u) * 0.5; headX = -0.7; fl = 1.1 - u * 0.6; sweep = u * 0.6; off = ss(0.05, 0.4, u); prone = true; if (!lp.hit && y < -0.02) { lp.hit = true; splash(X + Math.sin(m.yaw) * 0.15, Z + Math.cos(m.yaw) * 0.15, Math.sin(m.dir), Math.cos(m.dir), 0.8, sc); } }
        else if (k === "flop") { y = mix(lp.y0, g, u) + 4 * lp.h * u * (1 - u); pitch = 1.5 * ss(0, 0.9, u); fl = 1; if (u === 1 && close) for (let i = 0; i < 9; i++) toss(3, X + rr(-0.2, 0.2), g + 0.03, Z + rr(-0.2, 0.2), rr(-0.7, 0.7), rr(0.2, 0.8), rr(-0.7, 0.7), rr(0.4, 0.8), rr(0.06, 0.15)); }
        else { m.ax = lp.fx; m.az = lp.fz; m.ahead = k === "out" ? lp.reach * u : 0.34 * ss(0, 1, u); // it comes ashore faster than it walks, then stands there dripping while it is caught up
          if (k === "out") { y = mix(lp.y0, Math.max(g, lp.y1), u) + 4 * lp.h * u * (1 - u); pitch = mix(0.95, -0.1, ss(0.1, 0.75, u)); headX = -0.4 * (1 - u); fl = 1.15; sweep = 0.4 - u * 0.6; off = u < 0.9 ? 1 : 0; prone = u < 0.45; }
          else { y = Math.max(g, sea.at(X, Z) * 0.8 - 0.05) + 0.0; pitch = mix(1.45, 0, ss(0.62, 1, u)); headX = -1 * (1 - ss(0.6, 1, u)); fl = 0.9; sweep = Math.sin(u * 14) * 0.4; off = u < 0.85 ? 1 : 0; prone = u < 0.75; if (snow) trail(m, X, Z, m.yaw, 0.115 * sc); } }
        if (u >= 1) { m.leap = null; m.land = k === "out" ? 1 : 0; if (k === "out" || k === "surf") m.shake = t + 0.25; }
      }
      if (!m.tob && !lp && m.tr) endTrail(m);
      if (m.land > 0) { m.land = Math.max(0, m.land - dt * 4); sq *= 1 - Math.sin(m.land * PI) * 0.12; pitch += Math.sin(m.land * PI) * 0.2; } // the knees give
      if (m.shake && t > m.shake && !wet) { const u = (t - m.shake) / 1.1; if (u >= 1) m.shake = 0; else { const a = Math.sin(u * PI) * Math.sin(t * 34); twist += a * 0.42; headY -= a * 0.7; headX = mix(headX, 0.25, Math.sin(u * PI)); fl = Math.max(fl, 0.75 * Math.sin(u * PI) + Math.abs(a) * 0.35); if (close && R() < dt * 90 * Math.sin(u * PI)) { const b = R() * TAU, v = rr(0.7, 1.7); toss(0, X + Math.cos(b) * 0.1, m.y + rr(0.15, 0.5) * sc, Z + Math.sin(b) * 0.1, Math.cos(b) * v, rr(0.1, 1), Math.sin(b) * v, rr(0.3, 0.5), rr(0.006, 0.015)); } } } // shakes the sea out of its feathers

      // the long call goes over whatever it was doing
      const cl = q.call; if (cl && cl.end > T && !wet && !dead && !lp && !m.tob) { const a = T - cl.at, w = ss(0, 0.22, a) * ss(cl.end, cl.end - 0.3, T), n = Math.floor(a / cl.step), p = a / cl.step - n, pump = n < cl.n && p < 0.65 ? Math.sin(p / 0.65 * PI) : 0;
        if (cl.chick) { headX = mix(headX, -0.8, w); fl = mix(fl, 0.7 + Math.sin(ph * 20) * 0.35, w); bob += pump * 0.02 * w; } else { headX = mix(headX, -1.28 + pump * 0.08, w); neck = mix(neck, 0.055 + pump * 0.012, w); headY *= 1 - w; headR *= 1 - w; fl = mix(fl, 0.95 + pump * 0.4, w); sweep = mix(sweep, 0.25 - pump * 0.3, w); sq = mix(sq, 1.03 + pump * 0.025, w); wide = 1 + pump * 0.045 * w; pitch = mix(pitch, -0.06, w * 0.8); }
        if (n !== cl.last && n < cl.n) { cl.last = n; if (close) { m.headPiv.getWorldPosition(v1); for (let i = 0; i < 3; i++) toss(2, v1.x + rr(-0.02, 0.02), v1.y + 0.13 * sc, v1.z + rr(-0.02, 0.02), rr(-0.08, 0.08), rr(0.35, 0.7), rr(-0.08, 0.08), rr(0.7, 1.2), rr(0.05, 0.1)); } } }
      else if (cl && cl.end <= T) q.call = null;
      if (close && !wet && !dead && near(X, Z, 9) && Math.sin(ph * 1.3) > 0.995) { m.headPiv.getWorldPosition(v1); const a = m.yaw + m.headPiv.rotation.y; toss(2, v1.x + Math.sin(a) * 0.15 * sc, v1.y + 0.04 * sc, v1.z + Math.cos(a) * 0.15 * sc, Math.sin(a) * 0.3, 0.05, Math.cos(a) * 0.3, 0.9, 0.05); } // breath in cold air

      if (prone) neck = Math.max(neck, 0.02);
      if (q.scoldUntil > now && !wet && !dead) { neck = 0.05; headX = -0.75 + Math.sin(ph * 13) * 0.14; pitch = 0.22; fl = 1.35 + Math.sin(ph * 15) * 0.3; bob = Math.abs(Math.sin(ph * 6)) * 0.03; } // telling a skua to leave
      // Someone who has noticed you looks into the lens, wherever the lens is. Stopping time does not stop that.
      const seen = q.stage >= 4 && !dead && q === cam.target && S.clock.paused && !wet; m.eye = (m.eye || 0) + ((q.stareUntil > now || q.attend > now || seen ? 1 : 0) - (m.eye || 0)) * Math.min(1, dt * 2.5);
      if (m.eye > 0.02) { const hy = m.y + 0.52, dx = camera.position.x - X, dz = camera.position.z - Z, a = clamp(turn(Math.atan2(dx, dz) - m.yaw), -2, 2), e = -Math.atan2(camera.position.y - hy, Math.hypot(dx, dz)); headY += (a - headY) * m.eye; headX += (e - m.pitch - headX) * m.eye; headR += (Math.sin(t * 0.35 + m.phase) * 0.16 - headR) * m.eye; if (seen) roll *= 1 - m.eye; }
      if (m.glint) { const d = camera.position.distanceTo(m.root.position); m.glint.visible = (q.stage || 0) >= 3 && o.night() > 0.35 && (m.eye > 0.5 || (q.stage >= 5 && d < 24)) && anim !== "sleep"; }

      // put it together
      const E = r => Math.min(1, dt * r); if (flying) { m.y += (y - m.y) * E(40); } else m.y += (y + bob * sc - m.y) * E(mode === "hop" || bob ? 16 : 9); m.pitch += (pitch - m.pitch) * E(fast);
      m.tw = (m.tw || 0) + (twist - (m.tw || 0)) * E(26); m.ro = (m.ro || 0) + (roll - (m.ro || 0)) * E(mode === "walk" ? 20 : 9); m.si = (m.si || 0) + (side - (m.si || 0)) * E(20); m.fl = m.fl === undefined ? fl : m.fl + (fl - m.fl) * E(20); m.sw = (m.sw || 0) + (sweep - (m.sw || 0)) * E(16); m.fp = (m.fp || 0) + (flap - (m.fp || 0)) * E(26); m.sq = m.sq === undefined ? sq : m.sq + (sq - m.sq) * E(18);
      if (!(lp && lp.kind === "porpoise")) m.lift = wet ? sea.at(X, Z) * 0.9 : (m.lift || 0) * Math.max(0, 1 - dt * 8); // carried up and down by the waves
      m.root.position.set(X, m.y + m.lift, Z); m.root.rotation.y = m.yaw; const flat = clamp(Math.sin(clamp(m.pitch, 0, PI)), 0, 1) * (prone || m.pitch > 0.9 ? 1 : 0.15), lay = m.lay = (m.lay || 0) + (flat - (m.lay || 0)) * E(14);
      m.body.rotation.set(m.pitch, m.tw, m.ro); if (prone || m.pitch > 0.9) m.body.quaternion.setFromEuler(eu.set(m.pitch, 0, 0, "XYZ")).multiply(q1.setFromEuler(eu.set(0, -m.ro + m.tw, 0, "XYZ"))); // lying down, a bird rolls about its own length
      m.body.position.set(m.si, lay * 0.122, -lay * 0.25); m.body.scale.set(wide, m.sq, wide);
      const H = m.headPiv.rotation; H.x += (headX - H.x) * E(9); H.y += (headY - H.y) * E(m.eye > 0.1 ? 4 : m.shake ? 30 : 9); H.z += (headR - H.z) * E(7); m.nk = (m.nk || 0) + (neck - (m.nk || 0)) * E(7); m.headPiv.position.y = m.high + m.nk; { const key = H.x * 3.1 + H.y * 7.7 + H.z * 13.3 + m.nk * 40; if (Math.abs(key - (m.bent || 0)) > 0.004 && near(X, Z, 30)) { m.bent = key; FrostPenguin.bend(m); } }
      if (m.tail) { m.tail.rotation.x = -0.85 * lay + (wet || lp ? Math.sin(ph * 4.5) * 0.06 : bob * 1.5); m.tail.rotation.y = mode === "walk" ? Math.sin(m.gait) * 0.12 : lay * clamp(veer * 0.2, -0.5, 0.5); }
      for (const i of [0, 1]) { const F = m.flips[i], s = SIDE[i]; F.rotation.order = "YZX"; F.rotation.set(m.sw, -s * m.fp, s * m.fl); }
      m.off = (m.off || 0) + (off - (m.off || 0)) * E(22); if (Math.abs(off - m.off) < 0.02) m.off = off; m.feet[0].visible = m.feet[1].visible = true;
      if (near(X, Z, 40) || q === cam.target) legs(m, X, Z, dead ? "stand" : mode, m.dir, L, hop, dt, m.off, sc); else { m.ft = null; for (const i of [0, 1]) { m.feet[i].position.set(SIDE[i] * 0.062, 0, 0.04); m.feet[i].quaternion.identity(); m.feet[i].visible = !wet; } }
      m.blob.visible = !wet; m.blob.position.y = (g - m.y - m.lift) / sc + 0.015;
      if (wet && !dead && m.y > -0.35 && !(lp && lp.out)) o.wake(m, X, Z, 1, t); else m.wx = undefined;
      twin(q, m, anim, t);
    }
    // The reflection of a penguin that stands looking into the water. It copies every move. Almost.
    function twin(q, m, anim, t) {
      if (anim !== "mirror") { if (m.twin) m.twin.root.visible = false; return; }
      if (!m.twin) { m.twin = FrostPenguin.make({ chick: m.chick, kind: q.kind, ghost: true }); scene.add(m.twin.root); }
      const w = m.twin, sc = m.root.scale.x; w.root.visible = true; w.root.position.set(m.pos.x + Math.sin(m.yaw) * 0.42, -m.y + 0.02, m.pos.z + Math.cos(m.yaw) * 0.42); w.root.rotation.y = m.yaw; w.root.scale.set(sc, -sc, sc);
      w.body.quaternion.copy(m.body.quaternion); w.body.scale.copy(m.body.scale); w.headPiv.rotation.copy(m.headPiv.rotation); w.headPiv.position.copy(m.headPiv.position); w.flips.forEach((f, i) => f.rotation.copy(m.flips[i].rotation)); if (m.tail) w.tail.rotation.copy(m.tail.rotation);
      if (q.stage >= 3 && Math.sin(t * 0.5 + m.phase) > 0.55) w.headPiv.rotation.set(-0.35, clamp(turn(Math.atan2(camera.position.x - m.pos.x, camera.position.z - m.pos.z) - m.yaw), -1.9, 1.9), 0);
      FrostPenguin.bend(w);
    }

    // Called once a frame, before the penguins: the light, the wind and the clock the shaders run on.
    const buf = new THREE.Vector2();
    function begin(t, dt, e) { T = t; Object.assign(env, e); calls(dt); }
    function end() {
      pU.uT.value = T; pU.uL.value = env.day; pU.uF.value = env.fog; pU.uW.value.set(env.wx, env.wz); renderer.getDrawingBufferSize(buf); pU.uH.value = buf.y / (2 * Math.tan(camera.fov * PI / 360));
      if (pDirty) { pDirty = false; pg.attributes.aP.needsUpdate = pg.attributes.aV.needsUpdate = pg.attributes.aK.needsUpdate = true; } if (gDirty) { gDirty = false; gg.attributes.position.needsUpdate = gg.attributes.normal.needsUpdate = gg.attributes.color.needsUpdate = true; }
    }
    return { begin, end, animate, call, splash, toss, get grooves() { return gi; } };
  }
  window.FrostMotion = { build };
})();
