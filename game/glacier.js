/* The glacier at Glacier Bay: the ice wall, the pieces that fall from it, the bergs they become and the brash ice in the bay.
 * The simulation decides when and where (sim.js: ice, bergs); this file draws it. (window.FrostGlacier) */
(function () {
  "use strict";
  const lin = h => new THREE.Color(h).convertSRGBToLinear(), ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const h1 = (x, s) => { const v = Math.sin(x * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
  const n2 = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => h1(a + b * 57.31, s); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v); };
  const n3 = (x, y, z, s) => (n2(x + z * 0.7, y - z * 0.3, s) + n2(y + 5.1, z + x * 0.4, s + 1) + n2(z - 3.3, x - y * 0.5, s + 2)) / 3;
  const U = { uDay: { value: 1 }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uScar: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uLying: window.FrostSnow.U.uLying };

  // Ice: white where air is trapped in it, blue where it is old and deep, lit a little from inside.
  function iceMaterial(blue, wall, big) { // big: grounded bergs, seen from close by and carved at full size (giants.js)
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0 }), own = { uBlue: { value: blue } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, own);
      s.vertexShader = "attribute float aDeep; varying float vDeep, vScar; varying vec3 vO, vIW, vIN; uniform vec4 uScar[3];\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vDeep = aDeep; vO = position; vScar = 0.0;
        ${wall ? "for (int i=0;i<3;i++) { vec4 q = uScar[i]; float w = exp(-pow((position.z-q.x)/(0.35+q.y*0.8), 4.0)) * q.z * smoothstep(-0.2, 0.7, position.y); vScar = max(vScar, w); } transformed.x -= vScar*0.75*step(0.0, position.y);" : ""}
        #ifdef USE_INSTANCING
        vec4 iw = instanceMatrix * vec4(transformed, 1.0); vIN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
        vec4 iw = vec4(transformed, 1.0); vIN = normalize(mat3(modelMatrix) * normal);
        #endif
        vIW = (modelMatrix * iw).xyz;`);
      s.fragmentShader = "uniform float uDay, uBlue, uLying; uniform vec3 uSunD; varying float vDeep, vScar; varying vec3 vO, vIW, vIN; float gGlow; vec3 gBump;\n" + window.FrostSnow.NOISE + `
        float iceH(vec3 p){ vec2 w = vec2(sn(p.zy*1.1+p.x*0.7), sn(p.yx*1.3+p.z*0.5+4.0))*1.2, a = vec2(p.z*1.9+p.y*0.8+p.x, p.y*1.2-p.z*0.7+p.x*0.4)+w, b = vec2(p.z*4.6+p.y*2.7-p.x*3.1, p.y*3.6-p.z*2.9+p.x*1.7)+w*2.6; return sn(a)*0.12 + sn(b)*0.05 + sn(b*2.13+vec2(b.y,-b.x)*0.8)*0.02 + sn(vec2(p.y*12.0+w.x*6.0, p.x*2.0+p.z*2.0))*0.009; }
        float iceG(vec3 p, vec3 n){ float fx = sn(vec2(p.z*3.4 + sn(p.zy*0.8)*1.5, p.y*0.42)), fz = sn(vec2(p.x*3.4 + sn(p.xy*0.8)*1.5, p.y*0.42)), k = n.x*n.x/(n.x*n.x+n.z*n.z+0.001), f = mix(fz, fx, k); vec2 b = vec2(p.z*5.6+p.y*2.7-p.x*3.1, p.y*4.6-p.z*2.9+p.x*2.7); return f*0.05*(1.0-abs(n.y)) + sn(b*0.7)*0.035 + sn(b*2.1+vec2(b.y,-b.x)*0.6)*0.010 + sn(b*7.3)*0.0015 + smoothstep(0.5,0.7,sn(vec2(p.y*5.2+sn(p.xz*0.6)*1.7, 3.0)))*0.007; }\n` + s.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>
          { vec3 N = normalize(vIN); float a = sn(vO.xz*1.7+vO.y*0.8), band = sn(vec2(vO.y*7.0 + sn(vO.xz*0.9)*2.6, 4.0)), thin = smoothstep(0.62, 0.8, sn(vec2(vO.y*15.0 + sn(vO.xz*1.3)*4.0, 9.0)));
            float wet = smoothstep(0.42, 0.04, vIW.y + (a-0.5)*0.18), deep = clamp(vDeep*0.95 + uBlue*0.4 + band*0.2 + thin*0.16 - 0.16 + vScar*0.6 + wet*0.35 - max(N.y,0.0)*0.35, 0.0, 1.0);
            vec3 col = mix(vec3(0.60,0.68,0.74), vec3(0.34,0.55,0.67), smoothstep(0.0,0.4,deep)); col = mix(col, vec3(0.035,0.235,0.40), smoothstep(0.3,1.0,deep)); col *= 0.86 + 0.24*sn(vO.zy*vec2(11.0,5.0)+vO.x*4.0);
            float dirt = smoothstep(0.7,0.86, sn(vec2(vO.y*3.2+vO.x*0.5, vO.z*0.35+2.0))) * (1.0-uBlue) * ${wall ? "0.2" : "0.1"}; col = mix(col, vec3(0.21,0.24,0.26), dirt);
            float top = smoothstep(0.45, 0.8, N.y + (a-0.5)*0.35 + uLying*0.12); col = mix(col, vec3(0.55,0.61,0.68)*(0.9+0.16*a), top*(1.0-wet)); gGlow = deep*(1.0-top)*(1.0-dirt);
            float e = 0.02 + length(fwidth(vO))*0.5, fade = smoothstep(70.0, 12.0, vViewPosition.z)*(1.0-top*0.7); ${big ? `float h0 = iceG(vO,N); gBump = vec3(h0-iceG(vO+vec3(e,0.0,0.0),N), h0-iceG(vO+vec3(0.0,e,0.0),N), h0-iceG(vO+vec3(0.0,0.0,e),N))/e*1.7*fade;
              float lay = smoothstep(0.45,0.8, sn(vec2(vO.y*4.6 + sn(vO.xz*0.35)*2.4, 2.0))), hair = smoothstep(0.80,0.93, sn(vec2(vO.y*19.0 + sn(vO.xz*0.5)*5.0, 8.0))), side = 1.0-smoothstep(0.35,0.75,N.y); col *= mix(1.0, 0.70 + 0.10*a, side); col = mix(col, vec3(0.30,0.50,0.62), side*(lay*0.30+hair*0.4)*(1.0-deep)); col *= 1.0 - side*0.28*smoothstep(0.35,0.75,sn(vec2(vO.x*0.7+vO.z*0.5, vO.y*0.6)));`
              : `float h0 = iceH(vO); gBump = vec3(h0-iceH(vO+vec3(e,0.0,0.0)), h0-iceH(vO+vec3(0.0,e,0.0)), h0-iceH(vO+vec3(0.0,0.0,e)))/e*1.5*fade;`}
            roughnessFactor0 = mix(mix(0.5, 0.22, deep), 0.12, wet); roughnessFactor0 = mix(roughnessFactor0, 0.85, top); diffuseColor.rgb = col; }`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughnessFactor0;")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(gBump, 0.0)).xyz);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n { vec3 N = normalize(vIN); float through = 0.45 + 0.55*pow(max(0.0, dot(-N, uSunD)*0.5+0.5), 2.0); totalEmissiveRadiance += mix(vec3(0.03,0.10,0.13), vec3(0.008,0.13,0.23), gGlow) * (0.12+gGlow) * through * uDay; }")
        .replace("void main() {", "float roughnessFactor0;\nvoid main() { gGlow = 0.0; gBump = vec3(0.0); roughnessFactor0 = 0.5;");
    };
    m.customProgramCacheKey = () => "ice" + (wall ? "wall" : big ? "big" : "berg"); return m;
  }

  // One berg: a lump cut by random planes, with flutes down its sides. Flat-topped, peaked, rolled or double-headed.
  function bergGeo(seed, kind, lo) {
    const cuts = [], r = i => h1(i * 3.7 + 1, seed), N = kind === "rolled" ? 4 : 9; for (let i = 0; i < N; i++) { const a = (i + r(i) * 0.7) / N * 6.283, up = (r(i + 20) - 0.42) * 0.7, l = Math.hypot(1, up); cuts.push([Math.cos(a) / l, up / l, Math.sin(a) / l, 0.66 + r(i + 40) * 0.3]); }
    if (kind === "table") cuts.push([0.05 + r(61) * 0.12, 0.99, r(62) * 0.12, 0.42 + r(63) * 0.12]); if (kind === "peak") cuts.push([-0.62, 0.72, r(64) * 0.5 - 0.25, 0.44], [0.75, 0.6, 0.1, 0.66]);
    const pk = [r(70) * 0.6 - 0.3, 1, r(71) * 0.6 - 0.3], pl = Math.hypot(...pk), pb = [-pk[0] - 0.7, 0.9, -pk[2] + 0.2], bl = Math.hypot(...pb);
    const at = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let d = 1.12; for (const c of cuts) { const q = x * c[0] + y * c[1] + z * c[2]; if (q > 0.02) d = Math.min(d, c[3] / q); }
      if (kind === "peak" || kind === "twin") d *= 1 + 0.75 * Math.pow(Math.max(0, (x * pk[0] + y * pk[1] + z * pk[2]) / pl), 7); if (kind === "twin") { d *= 1 + 0.55 * Math.pow(Math.max(0, (x * pb[0] + y * pb[1] + z * pb[2]) / bl), 9); d *= 1 - 0.32 * Math.exp(-Math.pow((x + 0.25) / 0.16, 2)) * ss(0.2, 0.8, y); }
      const side = 1 - Math.abs(y), a = Math.atan2(z, x), fl = kind === "rolled" ? 0.05 * Math.sin(a * 5 + y * 3) : Math.abs(Math.sin(a * 6.5 + n2(a * 2, y * 2, seed) * 3)) * 0.055; d *= 1 + (n3(x * 3 + 9, y * 3, z * 3, seed) - 0.5) * 0.24 + (n3(x * 9, y * 9 + 4, z * 9, seed + 5) - 0.5) * 0.09 + (h1(Math.floor(a * 3.2 + y * 2) + Math.floor(y * 4.3 + x) * 31, seed + 13) - 0.5) * 0.045 * side - fl * side;
      return [x * d, y * d * (y > 0 ? 1 : 0.6), z * d, d]; };
    const g = new THREE.SphereGeometry(1, lo ? 26 : 48, lo ? 18 : 34), p = g.attributes.position, n = g.attributes.normal, D = new Float32Array(p.count), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), o = at(x, y, z), e = 0.035, t = Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0]; a.set(x, y, z).normalize(); b.set(...t).cross(a).normalize(); c.copy(a).cross(b);
      const q = at(x + b.x * e, y + b.y * e, z + b.z * e), w = at(x + c.x * e, y + c.y * e, z + c.z * e); a.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).cross(b.set(w[0] - o[0], w[1] - o[1], w[2] - o[2])).normalize(); if (a.x * x + a.y * y + a.z * z < 0) a.negate();
      p.setXYZ(i, o[0], o[1], o[2]); n.setXYZ(i, a.x, a.y, a.z); D[i] = Math.max(0, Math.min(1, (0.98 - o[3]) * 1.1 + (n3(x * 4, y * 4, z * 4, seed + 9) - 0.5) * 0.7)); }
    g.setAttribute("aDeep", new THREE.BufferAttribute(D, 1)); g.computeBoundingSphere(); return g;
  }

  // The wall: leaning columns with cracks between them, undercut where the sea eats at it, broken teeth along the top.
  function wallGeo(X, z0, z1, top, lo) {
    const nz = lo ? 130 : 280, nf = lo ? 26 : 56, nt = lo ? 6 : 11, cols = []; let z = z0 - 0.4, k = 0; while (z < z1 + 0.6) { const w = 0.3 + Math.pow(h1(k, 5), 1.5) * 1.25; cols.push([z, w, (h1(k, 8) - 0.5) * 0.62, h1(k, 11), (h1(k, 14) - 0.6) * 0.3]); z += w; k++; }
    const P = [], D = [], ix = [], row = nf + nt + 1;
    for (let j = 0; j <= nz; j++) { const zz = mix(z0, z1, j / nz), i = Math.max(0, cols.findIndex((c, n) => !cols[n + 1] || cols[n + 1][0] > zz)), c = cols[i], edge = Math.min(zz - c[0], c[0] + c[1] - zz), crack = Math.exp(-Math.pow(Math.max(0, edge) / 0.045, 2)) * (0.45 + 0.55 * h1(i, 17)), end = ss(0, 1.3, Math.min(zz - z0, z1 - zz));
      const h = (top(zz) + (c[3] - 0.35) * 1.15 + (n2(zz * 3, 1, 3) - 0.5) * 0.55) * (0.55 + 0.45 * end) - crack * 0.35 + (h1(Math.floor(zz * 5.3), 19) - 0.5) * 0.3, bulge = Math.sin(zz * 0.55 + 1) * 0.22;
      for (let q = 0; q <= nf; q++) { const t = q / nf, y = mix(-0.75, h, t), cell = n2(zz * 1.7 + i * 7, y * 1.3, 21), lv = y * 1.35 + i * 0.37 + n2(zz * 2.1, i, 23) * 0.9, ledge = (h1(Math.floor(lv) + i * 13, 25) - 0.5) * 0.3 + (h1(Math.floor(zz * 4.7 + n2(y * 1.4, i, 27) * 2) * 3 + Math.floor(lv * 2.2) * 41, 29) - 0.5) * 0.15;
        const cut = 0.2 * Math.exp(-Math.pow((y - 0.1) / 0.2, 2)), x = X + bulge + c[2] * (0.3 + 0.7 * t) + c[4] * t + (1 - t) * 0.22 + (cell - 0.5) * 0.3 + ledge - cut - crack * (0.12 + 0.34 * t) - (1 - end) * 0.9 - Math.pow(Math.max(0, t - 0.93) / 0.07, 2) * 0.08;
        P.push(x, y, zz); D.push(Math.min(1, crack * 0.95 + cut * 0.9 + Math.max(0, 0.45 - cell) * 0.9 + (h1(i, 31) > 0.72 ? 0.3 : 0))); }
      const bx = P[P.length - 3]; for (let q = 1; q <= nt; q++) { const t = q / nt, tooth = (n2(zz * 2.6 + i * 3, t * 5, 41) - 0.45) * 0.8 * (1 - t); P.push(bx - t * 2.6, h + tooth * (0.4 + crack) - t * t * 1.3, zz); D.push(Math.min(1, crack * (1 - t) + Math.max(0, -tooth) * 1.6)); } }
    for (let j = 0; j < nz; j++) for (let q = 0; q < row - 1; q++) { const a = j * row + q, b = a + 1, c = a + row, d = c + 1; ix.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aDeep", new THREE.Float32BufferAttribute(D, 1)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }

  function build({ S, scene, groundAt, low, puffTex, sea }) {
    const swell = (x, z) => sea ? sea.at(x, z) : 0;
    const bay = S.bay; if (!bay) return null; const X = bay.front[0] + 1.05, Z0 = bay.front[1] - 0.1, Z1 = bay.front[2] + 1.1, mid = (Z0 + Z1) / 2;
    const wallM = iceMaterial(0.1, true), white = iceMaterial(0.0, false), old = iceMaterial(1.0, false), root = new THREE.Group(); scene.add(root);
    const topAt = z => groundAt(X - 2.2, z) + 0.35, wall = new THREE.Mesh(wallGeo(X, Z0, Z1, z => Math.max(3, topAt(z)), low), wallM); wall.castShadow = wall.receiveShadow = true; wall.material.side = THREE.DoubleSide; root.add(wall);
    const KINDS = ["table", "peak", "twin", "rolled", "table", "peak"], shapes = KINDS.map((k, i) => bergGeo(i * 17 + 3, k, low)), bit = bergGeo(77, "lump", true);
    // the glow under a berg's waterline and the lace of foam round it
    const footM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { uT: { value: 0 }, uL: U.uDay }),
      vertexShader: "varying vec2 vP; varying float fogDepth; void main(){ vP = position.xy; vec4 mv = modelViewMatrix * vec4(position,1.0); fogDepth = -mv.z; gl_Position = projectionMatrix * mv; }",
      fragmentShader: "uniform float uT, uL, fogDensity; uniform vec3 fogColor; varying vec2 vP; varying float fogDepth;" + window.FrostSnow.NOISE + "void main(){ float a = atan(vP.y, vP.x), r = length(vP), w = (sn(vec2(a*2.0+20.0, 1.0))+sn(vec2(a*5.0+40.0,uT*0.2)))*0.09, g = smoothstep(1.62,0.85,r+w), f = smoothstep(0.1,0.0,abs(r-0.98-w*0.6-0.02*sin(uT*0.8)))*smoothstep(0.35,0.75,sn(vP*7.0+uT*0.15)); vec3 c = mix(vec3(0.02,0.30,0.34), vec3(0.62,0.72,0.76), f)*uL; float al = max(g*0.5, f*0.75); float fg = 1.0-exp(-fogDensity*fogDensity*fogDepth*fogDepth); gl_FragColor = vec4(mix(c, fogColor, fg), al); }" });
    const footG = new THREE.CircleGeometry(1.7, 40), drawn = new Map(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4();
    function syncBergs(t, dt) {
      for (const b of S.bergs) { let m = drawn.get(b); if (!m) { const g = new THREE.Group(), k = b.seed % shapes.length, body = new THREE.Mesh(shapes[k], b.seed % 4 === 0 ? old : white), foot = new THREE.Mesh(footG, footM); body.castShadow = body.receiveShadow = true; foot.rotation.x = -Math.PI / 2; foot.renderOrder = 3; g.add(body); root.add(g, foot); drawn.set(b, m = { g, body, foot, pos: new THREE.Vector3(b.x + 0.5, 0, b.y + 0.5), rise: S.clock.min - b.born < 6 ? 0 : 9, ph: (b.seed % 100) / 16 }); }
        const r = b.r * (1 - S.melt(b) * 0.6), end = ss(1, 0.93, S.melt(b)), k = Math.min(1, dt * 3); m.pos.x += (b.x + 0.5 - m.pos.x) * k; m.pos.z += (b.y + 0.5 - m.pos.z) * k; m.rise += dt;
        const wob = m.rise < 8 ? Math.exp(-m.rise * 0.55) : 0, lift = swell(m.pos.x, m.pos.z), bob = Math.sin(t * 0.55 + m.ph) * 0.03 + lift * Math.max(0.35, 1 - r * 0.3), up = m.rise < 8 ? -Math.exp(-m.rise * 1.5) * 1.9 + Math.sin(m.rise * 3) * wob * 0.35 : 0; // a new berg goes under, comes up and rocks until it finds its balance
        m.g.position.set(m.pos.x, -0.12 * r + bob + up, m.pos.z); m.g.rotation.set(Math.sin(t * 0.4 + m.ph) * 0.02 + Math.sin(m.rise * 2.6) * wob * 0.5, -b.yaw, Math.cos(t * 0.33 + m.ph) * 0.02 + Math.cos(m.rise * 2.2) * wob * 0.4); const s = Math.max(0.05, r * end); m.g.scale.set(s, s * (0.8 + b.tall * 0.7), s); m.foot.position.set(m.pos.x, 0.045 + lift, m.pos.z); m.foot.rotation.z = b.yaw; m.foot.scale.setScalar(s); }
      for (const [b, m] of drawn) if (!S.bergs.includes(b)) { root.remove(m.g, m.foot); drawn.delete(b); }
    }
    // brash: small pieces that crowd the head of the bay and thin out towards the sea
    const nB = low ? 70 : 190, brash = new THREE.InstancedMesh(bit, white, nB), bits = Array.from({ length: nB }, (_, i) => ({ x: h1(i, 51) * h1(i, 52) * 13 + 0.3, z: (h1(i, 53) - 0.5) * (Z1 - Z0 - 1.2), s: 0.05 + Math.pow(h1(i, 54), 3) * 0.24, ph: h1(i, 55) * 6, v: 0.012 + h1(i, 56) * 0.02, ry: h1(i, 57) * 6 })); brash.frustumCulled = false; brash.receiveShadow = true; root.add(brash);
    let push = 0; function drift(t, dt) { push = Math.max(0, push - dt * 0.25); bits.forEach((b, i) => { b.x += (b.v + push * 0.25) * dt; if (b.x > 13) b.x = 0.3; const wx = X + 0.5 + b.x, wz = mid + b.z * (1 + b.x * 0.02), d = groundAt(wx, wz), s = b.s * ss(0, 0.8, b.x) * ss(13, 10, b.x) * ss(-0.08, -0.3, d); e.set(Math.sin(t * 0.7 + b.ph) * 0.12, b.ry + t * 0.01, Math.cos(t * 0.6 + b.ph) * 0.12); q.setFromEuler(e); m4.compose(v.set(wx, (s > 0.001 ? swell(wx, wz) : 0) + Math.sin(t * 0.8 + b.ph) * 0.018 + push * Math.sin(t * 3 - b.x * 1.2) * 0.12, wz), q, new THREE.Vector3(s, s * 0.8, s)); brash.setMatrixAt(i, m4); }); brash.instanceMatrix.needsUpdate = true; }

    // ---------- a piece comes off ----------
    const falls = [], rings = [], mist = [], dropN = low ? 160 : 420, dp = new Float32Array(dropN * 3).fill(-50), dv = new Float32Array(dropN * 3), life = new Float32Array(dropN), dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3)); let next = 0;
    const drops = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.2, map: puffTex, color: 0xdfeaf0, transparent: true, opacity: 0.85, depthWrite: false })); drops.frustumCulled = false; drops.visible = false; root.add(drops);
    // the wave: three soft rings of broken foam running out from where it fell
    const ringG = new THREE.PlaneGeometry(26, 26), ringM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { uT: { value: 0 }, uK: { value: 1 }, uL: U.uDay }), vertexShader: footM.vertexShader,
      fragmentShader: "uniform float uT, uK, uL, fogDensity; uniform vec3 fogColor; varying vec2 vP; varying float fogDepth;" + window.FrostSnow.NOISE + "void main(){ float r = length(vP), n = sn(vP*1.7)*0.6+sn(vP*5.3)*0.4, al = 0.0, sh = 0.0; for (int i=0;i<3;i++) { float t = uT-float(i)*0.6; if (t>0.0) { float R = 0.5+t*2.2, d = r-R+(n-0.5)*0.35, w = 0.10+t*0.05, f = (1.0-smoothstep(3.0,5.6,t))*(1.0-float(i)*0.25); al += exp(-d*d/(w*w))*f*smoothstep(0.32,0.72,n+0.22*(1.0-t/5.0)); sh += exp(-pow((d+0.28)/0.3,2.0))*f*0.35; } } float churn = smoothstep(2.4,0.2,r+(n-0.5)*1.6)*(1.0-smoothstep(1.5,5.5,uT)); vec3 c = mix(vec3(0.01,0.09,0.13), vec3(0.62,0.70,0.74), clamp(al*1.6+churn, 0.0, 1.0))*uL; float a = clamp(max(al*0.75, max(churn*0.8, sh)), 0.0, 1.0)*uK; float fg = 1.0-exp(-fogDensity*fogDensity*fogDepth*fogDepth); gl_FragColor = vec4(mix(c, fogColor, fg), a); }" });
    const spray = (x, y, z, n, up, out) => { drops.visible = true; for (let i = 0; i < n; i++) { const k = next++ % dropN, a = Math.random() * 6.283, o = Math.random() * out; dp.set([x + (Math.random() - 0.5) * 0.7, y, z + (Math.random() - 0.5) * 1.2], k * 3); dv.set([Math.cos(a) * o + out * 0.25, up * (0.35 + Math.random() * 0.75), Math.sin(a) * o], k * 3); life[k] = 1.6 + Math.random(); } };
    const cloud = (x, y, z, s, up) => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xe3ecf1, transparent: true, opacity: 0.5, depthWrite: false })); p.position.set(x, y, z); p.scale.setScalar(s); root.add(p); mist.push({ p, t: 0, up, s, out: Math.random() * 0.9 + 0.2, side: (Math.random() - 0.5) * 0.8 }); };
    function splash(x, z, big) { spray(x, 0.1, z, Math.round((low ? 70 : 200) * (0.4 + big * 0.6)), 4.2 + big * 3.4, 1.6 + big * 1.6); for (let i = 0; i < (low ? 7 : 18); i++) cloud(x + (Math.random() - 0.35) * 1.3, 0.2 + Math.random() * 0.6, z + (Math.random() - 0.5) * (1.2 + big * 1.5), 0.7 + Math.random() * 0.9 * (1 + big), (0.9 + Math.random() * 2.1) * (0.7 + big * 0.7)); { const r = new THREE.Mesh(ringG, ringM.clone()); r.material.uniforms.uL = U.uDay; r.material.uniforms.uK.value = 0.6 + big * 0.4; r.rotation.x = -Math.PI / 2; r.position.set(x, 0.055, z); r.renderOrder = 4; root.add(r); rings.push({ r, t: 0 }); } push = 0.4 + big * 0.6; }
    let scars = 0;
    const heard = (k, x, z, a) => { const s = window.FrostSound; if (s && s.on) s.event(k, x, z, a); };
    S.onIce = o => { if (o.type === "shed") { heard("fall", o.x + 0.5, o.y + 0.5, o.size * 0.7); setTimeout(() => { const p = push; splash(o.x + 0.5, o.y + 0.5, o.size * 0.8); push = p; }, 900); return; } // off one of the bergs standing in the open sea
      const z = o.y + 0.5; heard(o.type === "groan" ? "groan" : "fall", X, z, o.size);
      if (o.type === "groan") { for (let i = 0; i < 4; i++) setTimeout(() => { spray(X + 0.1, 1.4 + Math.random() * 2, z + (Math.random() - 0.5), low ? 6 : 16, 0.5, 0.5); }, i * 650); window.dispatchEvent(new CustomEvent("frost:ice", { detail: { x: X, z, size: o.size, kind: "groan" } })); return; }
      const m = new THREE.Mesh(shapes[[0, 3, 4][S.ice.n % 3]], white), s = 0.6 + o.size * 0.7; m.scale.set(s * 0.5, s * 1.9, s * 0.95); m.castShadow = true; m.position.set(X + 0.15, 1.25 + o.size * 0.35, z); root.add(m); falls.push({ m, t: 0, y: 1.25 + o.size * 0.35, big: o.size, z, wet: false });
      U.uScar.value[scars++ % 3].set(z, 0.35 + o.size * 0.7, 1, 0); cloud(X + 0.4, 2.4, z, 1.6, -0.6); cloud(X + 0.5, 1.4, z + 0.4, 1.4, -0.4); };
    function update(t, dt, day, sunDir, cam) {
      U.uDay.value = day; U.uSunD.value.copy(sunDir); footM.uniforms.uT.value = t; syncBergs(t, dt); if (Math.hypot(cam.x - X, cam.z - mid) < 60) drift(t, dt);
      for (const c of U.uScar.value) c.z = Math.max(0, c.z - dt / 420);
      for (let i = falls.length - 1; i >= 0; i--) { const f = falls[i]; f.t += dt; const g = Math.max(0, f.t - 0.35); f.m.position.y = f.y - g * g * 3.1; f.m.position.x = X + 0.15 + ss(0, 1.4, f.t) * 0.95; f.m.rotation.z = -ss(0, 1.5, f.t) * 0.55; if (!f.wet && f.m.position.y < 0.45) { f.wet = true; splash(X + 1.2, f.z, f.big); } if (f.m.position.y < -3) { root.remove(f.m); falls.splice(i, 1); } }
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; r.r.material.uniforms.uT.value = r.t; if (r.t > 7) { root.remove(r.r); r.r.material.dispose(); rings.splice(i, 1); } }
      for (let i = mist.length - 1; i >= 0; i--) { const p = mist[i]; p.t += dt; const u = p.t / 3.4; p.p.position.x += dt * p.out; p.p.position.z += dt * p.side; p.p.position.y += dt * p.up * Math.max(-0.12, 1 - u * 2.4); p.p.scale.setScalar(p.s * (1 + u * 1.5)); p.p.material.opacity = 0.6 * day * (1 - u) * Math.min(1, p.t * 6); if (u >= 1) { root.remove(p.p); p.p.material.dispose(); mist.splice(i, 1); } }
      if (drops.visible) { let any = false; for (let k = 0; k < dropN; k++) if (life[k] > 0) { life[k] -= dt; dv[k * 3 + 1] -= 9 * dt; for (let a = 0; a < 3; a++) dp[k * 3 + a] += dv[k * 3 + a] * dt; if (dp[k * 3 + 1] < 0 || life[k] <= 0) { life[k] = 0; dp[k * 3 + 1] = -50; } else any = true; } dg.attributes.position.needsUpdate = true; drops.visible = any; drops.material.opacity = 0.85 * Math.max(0.15, day); }
    }
    // How deep a swimmer must dive at this spot to pass under the ice.
    const under = (x, z) => { let d = 0; for (const b of S.bergs) { const r = b.r * (1 - S.melt(b) * 0.6), l = Math.hypot(x - b.x - 0.5, z - b.y - 0.5); if (l < r + 0.5) d = Math.max(d, ss(r + 0.5, r - 0.1, l) * Math.min(1.1, r * 0.75)); } return d; };
    // How high the ice stands here, for the camera, which must not end up inside it.
    const top = (x, z) => { let h = x < X + 0.75 && x > X - 3 && z > Z0 && z < Z1 ? 5 : -9; for (const b of S.bergs) { const r = b.r * (1 - S.melt(b) * 0.6); if (Math.hypot(x - b.x - 0.5, z - b.y - 0.5) < r * 1.12 + 0.2) h = Math.max(h, r * (0.8 + b.tall * 0.7) * 1.45); } return h; };
    return { update, under, top, x: X, z: mid, root };
  }
  window.FrostGlacier = { build, bergGeo, iceMaterial };
})();
