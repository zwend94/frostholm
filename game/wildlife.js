/* The other animals: leopard seals, orcas, skuas, elephant seals and fur seals.
 * Bodies are lofted from cross-sections and bend in the shader, so a neck lifts, a jaw opens and a swimmer ripples. (window.FrostWildlife) */
(function () {
  "use strict";
  const P = window.FrostPenguin, lin = h => new THREE.Color(h).convertSRGBToLinear(), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const wob = (x, y, z) => Math.sin(x * 9.1 + Math.sin(z * 7.3) * 1.7) * Math.sin(y * 11.3 + z * 3.1) * Math.cos(z * 8.7 + x * 4.1);
  // rings: [z, centre y, half width, height above, depth below], tail to nose. squash > 2 makes flatter flanks.
  function loft(rings, n, m, fn, shine) {
    const at = (k, u) => { const i = Math.min(rings.length - 2, Math.floor(u)), f = u - i, a = rings[Math.max(0, i - 1)][k], b = rings[i][k], c = rings[i + 1][k], d = rings[Math.min(rings.length - 1, i + 2)][k]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
    const pos = [], idx = []; for (let i = 0; i <= n; i++) { const u = i / n * (rings.length - 1), z = at(0, u), y = at(1, u), w = Math.max(0.001, at(2, u)), h = Math.max(0.001, at(3, u)), d = Math.max(0.001, at(4, u)); for (let j = 0; j < m; j++) { const a = j / m * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(s * w, y + c * (c > 0 ? h : d), z); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return P.dress(g, fn, shine);
  }
  const flat = P.flat, ball = (r, x, y, z, sx, sy, sz, fn, sh) => { const g = new THREE.SphereGeometry(r, 20, 16); g.scale(sx, sy, sz); g.translate(x, y, z); return P.dress(g, fn, sh); };
  // A flipper or fluke: a thin tapering blade from the root along +x, swept back, then turned into place.
  function blade(len, w0, w1, th, sweep, fn, o) {
    const g = new THREE.BoxGeometry(1, 1, 1, 14, 2, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getZ(i), e = 1 - Math.pow(Math.abs(v) * 2, 3), w = (w0 + (w1 - w0) * u) * Math.sqrt(Math.max(0.02, 1 - Math.pow(u, 6))); p.setXYZ(i, u * len, p.getY(i) * th * (0.25 + 0.75 * e) * (1 - u * 0.55), v * w - sweep * u * u + (o.wave ? Math.sin(v * 25) * 0.012 * u : 0)); }
    g.computeVertexNormals(); if (o.rz) g.rotateZ(o.rz); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); if (o.side < 0) { g.scale(-1, 1, 1); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); } g.translate(o.x * (o.side || 1), o.y, o.z); return P.dress(g, fn, o.shine || 0);
  }

  // One material per animal: skin pattern per pixel, bending per vertex, the same bend in its shadow.
  const BEND = `uniform vec4 uNeck, uJaw; uniform vec3 uSwim; uniform float uBreath;
    void bend(inout vec3 p, inout vec3 n, float jaw){ float j = step(0.5, jaw)*uJaw.w; if (j > 0.0) { float c = cos(j), s = sin(j); vec2 d = p.zy - uJaw.xy; p.zy = uJaw.xy + vec2(d.x*c + d.y*s, d.y*c - d.x*s); }
      float z = p.z; p.xy *= 1.0 + uBreath*smoothstep(1.0, 0.0, abs(z)/uNeck.z); p.y += sin(z*uSwim.y + uSwim.z)*uSwim.x*(0.2 + smoothstep(0.6, -1.0, z/uNeck.z));
      float k = clamp((z - uNeck.y)/(uNeck.z - uNeck.y), 0.0, 1.0); if (k > 0.0) { float a = uNeck.x*k, b = uNeck.w*k; vec2 d = vec2(z - uNeck.y, p.y); float c = cos(a), s = sin(a); p.z = uNeck.y + d.x*c - d.y*s; p.y = d.x*s + d.y*c; float nz = n.z*c - n.y*s; n.y = n.z*s + n.y*c; n.z = nz; float x = p.x; c = cos(b); s = sin(b); float dz = p.z - uNeck.y; p.x = x*c + dz*s; p.z = uNeck.y + dz*c - x*s; nz = n.z*c - n.x*s; n.x = n.x*c + n.z*s; n.z = nz; } }\n`;
  function hide(kind, rig) {
    const U = { uNeck: { value: new THREE.Vector4(0, rig.neck, rig.nose, 0) }, uJaw: { value: new THREE.Vector4(rig.jaw[0], rig.jaw[1], 0, 0) }, uSwim: { value: new THREE.Vector3(0, rig.wave || 2, 0) }, uBreath: { value: 0 }, uRim: { value: P.rim } };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rig.rough || 0.5 }), dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = "attribute float aShine, aW; varying float vShine, vWh; varying vec3 vObj;\n" + BEND + s.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n vec3 bp = position; bend(bp, objectNormal, aW);").replace("#include <begin_vertex>", "vec3 transformed = bp; vShine = aShine; vWh = aW; vObj = position;");
      s.fragmentShader = "uniform vec3 uRim; varying float vShine, vWh; varying vec3 vObj;\n float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); } float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }\n" + s.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n if (vShine < 0.8) { float big = n3(vObj*5.0); " + ({
          leopard: "float a = n3(vObj*vec3(17.0,17.0,12.0)), b = n3(vObj*vec3(31.0,31.0,22.0)+5.0), pale = smoothstep(0.12,0.4,max(diffuseColor.r,diffuseColor.g)); diffuseColor.rgb *= 0.85+0.3*big; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05,0.06,0.07), smoothstep(0.63,0.72,a)*pale*0.85); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.4, smoothstep(0.66,0.74,b)*pale*0.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3,0.33,0.34), smoothstep(0.76,0.82,b)*(1.0-pale)*0.35);",
          orca: "float px = fwidth(vWh)*0.7+0.01; diffuseColor.rgb *= 0.9+0.2*big; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78,0.78,0.75), smoothstep(-px, px, vWh)); ",
          elephant: "float fold = n3(vec3(vObj.x*7.0, vObj.y*9.0, vObj.z*30.0)), hair = n3(vec3(vObj.xy*70.0, vObj.z*26.0)); diffuseColor.rgb *= (0.68+0.5*big)*(0.82+0.26*fold)*(0.86+0.28*hair); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34,0.27,0.21), smoothstep(0.8,0.88,n3(vObj*vec3(34.0,34.0,14.0)))*0.35);",
          fur: "float hair = n3(vec3(vObj.xy*80.0, vObj.z*22.0)), clump = n3(vec3(vObj.xy*24.0, vObj.z*8.0)); diffuseColor.rgb *= (0.55+0.5*hair+0.42*clump)*(0.8+0.35*big);",
        })[kind] + " }")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.07, smoothstep(0.75,1.0,vShine));")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n { float f = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.5); totalEmissiveRadiance += uRim * f * " + (kind === "fur" || kind === "elephant" ? "0.16" : "0.1") + "; }");
    };
    m.customProgramCacheKey = () => "hide-" + kind;
    dm.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = "attribute float aW;\n" + BEND + s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position, bn = vec3(0.0); bend(transformed, bn, aW);"); }; dm.customProgramCacheKey = () => "hide-shadow";
    return { m, dm, U };
  }
  const cache = {}, geo = (k, f) => cache[k] || (cache[k] = P.merge(f()));
  function body(kind, g, rig) { const h = hide(kind, rig), o = new THREE.Mesh(g, h.m); o.customDepthMaterial = h.dm; o.castShadow = o.receiveShadow = true; o.frustumCulled = true; return { root: o, U: h.U }; }
  const jawed = fn => (o, x, y, z) => { const r = fn(o, x, y, z); o.w = 1; return r; }; // vertices that move with the lower jaw
  const eyes = (parts, x, y, z, r) => { for (const s of [-1, 1]) { parts.push(ball(r, s * x, y, z, 0.6, 1, 1, flat("#070606", 1))); parts.push(ball(r * 0.22, s * (x + r * 0.52), y + r * 0.42, z + r * 0.3, 1, 1, 1, o => { o.setRGB(2.4, 2.4, 2.5); return 1; })); } };

  const MAKE = {
    // Long, low, reptilian: a head too big for its neck and a mouth that seems to smile.
    leopard() {
      const back = lin("#454d53"), side = lin("#868d8f"), belly = lin("#c9cbc6"), skin = (o, x, y, z) => { const k = y + wob(x, y, z) * 0.03 - (z > 0.75 ? 0.03 : 0); o.copy(belly).lerp(side, ss(-0.12, -0.01, k)).lerp(back, ss(0.0, 0.11, k)); return 0; };
      const parts = [loft([[-1.12, 0.0, 0.05, 0.04, 0.04], [-1.0, 0, 0.1, 0.07, 0.07], [-0.7, 0, 0.19, 0.16, 0.16], [-0.25, 0, 0.27, 0.23, 0.24], [0.15, 0, 0.285, 0.245, 0.25], [0.45, 0.005, 0.22, 0.19, 0.19], [0.72, 0.01, 0.145, 0.125, 0.125], [0.88, 0.02, 0.15, 0.125, 0.11], [1.0, 0.02, 0.152, 0.115, 0.08], [1.14, 0.012, 0.115, 0.08, 0.045], [1.26, 0.004, 0.085, 0.056, 0.035], [1.325, 0, 0.045, 0.034, 0.026], [1.335, 0, 0.004, 0.004, 0.004]], 84, 40, skin),
        loft([[0.86, -0.045, 0.1, 0.02, 0.05], [1.0, -0.045, 0.13, 0.02, 0.055], [1.14, -0.04, 0.098, 0.014, 0.04], [1.25, -0.036, 0.07, 0.01, 0.03], [1.3, -0.033, 0.03, 0.006, 0.012]], 24, 24, jawed((o, x, y, z) => { o.copy(y > -0.036 ? lin("#7d3a3a") : belly); return 0.2; }))];
      for (const s of [-1, 1]) { parts.push(blade(0.5, 0.2, 0.09, 0.05, 0.12, (o, x, y) => { o.copy(back).lerp(side, 0.25); return 0; }, { side: s, x: 0.2, y: -0.1, z: 0.3, ry: 0.65, rz: -0.3 })); parts.push(blade(0.36, 0.12, 0.24, 0.035, 0.02, flat(back), { side: s, x: 0.02, y: 0, z: -1.02, ry: 1.25, wave: 1 }));
        for (let i = 0; i < 4; i++) { const c = new THREE.ConeGeometry(0.0075, 0.03, 6); c.rotateX(Math.PI); c.translate(s * (0.076 - i * 0.012), -0.034, 1.13 + i * 0.045); parts.push(P.dress(c, flat("#e8e2cf", 0.5))); parts.push(ball(0.006, s * 0.05, 0.022 - i * 0.004, 1.25 + (i % 2) * 0.02, 1, 1, 1, flat("#20201f"))); } parts.push(ball(0.011, s * 0.02, 0.028, 1.32, 1, 0.7, 0.6, flat("#0b0b0b", 0.3))); }
      eyes(parts, 0.109, 0.06, 1.06, 0.02); parts.push(ball(0.07, 0, -0.02, 1.06, 1.1, 0.25, 1.9, flat("#7d3a3a", 0.2))); return parts;
    },
    orca() {
      const blk = lin("#090b0e"), grey = lin("#7c8488"), skin = (o, x, y, z) => { const ax = Math.abs(x); o.copy(blk); const sad = 1 - ((z + 0.62) / 0.42) ** 2 - ((ax - 0.2) / 0.26) ** 2 - (y < 0.2 ? 9 : 0); o.lerp(grey, ss(-0.1, 0.5, sad) * 0.75);
        const chin = (-0.1 - y) * 9 + ss(1.3, 2.2, z) * 0.9 - (z > 0.4 && z < 1.15 && ax > 0.22 ? 1.4 : 0) - ax * 1.2, flank = 1 - ((z + 1.0 + (y + 0.2) * 1.4) / 0.5) ** 2 - ((y + 0.16) / 0.2) ** 2, eye = 1 - ((z - 1.62 - y * 0.35) / 0.27) ** 2 - ((y - 0.17) / 0.085) ** 2 - (ax < 0.15 ? 9 : 0); o.w = Math.max(-1, Math.min(1, Math.max(z < -1.7 ? -1 : chin, flank, eye))); return 0.1; };
      const parts = [loft([[-2.5, 0, 0.05, 0.07, 0.07], [-2.2, 0, 0.07, 0.13, 0.13], [-1.7, 0, 0.18, 0.25, 0.25], [-1.0, 0, 0.4, 0.44, 0.42], [-0.2, 0, 0.56, 0.56, 0.54], [0.5, 0, 0.6, 0.57, 0.56], [1.1, 0, 0.54, 0.5, 0.49], [1.65, 0.0, 0.42, 0.38, 0.37], [2.05, -0.02, 0.29, 0.25, 0.25], [2.28, -0.04, 0.17, 0.14, 0.14], [2.36, -0.05, 0.02, 0.02, 0.02]], 110, 56, skin)];
      const dark = o => { o.copy(blk); o.w = -1; return 0.1; };
      for (const s of [-1, 1]) { parts.push(blade(0.95, 0.42, 0.34, 0.09, 0.2, dark, { side: s, x: 0.4, y: -0.26, z: 1.0, ry: 0.45, rz: -0.55 })); parts.push(blade(0.82, 0.44, 0.1, 0.07, 0.36, dark, { side: s, x: 0.0, y: 0, z: -2.42, ry: 0.15 })); }
      const d = blade(1.12, 0.62, 0.1, 0.1, 0.42, dark, { side: 1, x: 0, y: 0, z: 0 }); const g = d; g.rotateZ(Math.PI / 2); g.translate(0, 0.48, 0.18); parts.push(g); eyes(parts, 0.4, 0.05, 1.83, 0.022); return parts;
    },
    // Three and a half tonnes of sleep. The bull has the nose.
    elephant(bull) {
      const top = lin(bull ? "#54453a" : "#75634f"), low = lin(bull ? "#7a6553" : "#a08c72"), skin = (o, x, y, z) => { o.copy(low).lerp(top, ss(-0.12, 0.2, y + wob(x * 0.6, y * 0.6, z * 0.5) * 0.09)); if (bull && z > 0.55 && z < 1.2 && y < 0.2) o.lerp(lin("#9a7a66"), Math.max(0, wob(x * 2.2, y * 2.2, z * 2.2)) * 0.6); return 0; };
      const N = bull ? [[1.42, 0.05, 0.19, 0.2, 0.14], [1.6, 0.06, 0.17, 0.16, 0.11], [1.76, 0.035, 0.13, 0.13, 0.13], [1.87, -0.03, 0.1, 0.09, 0.11], [1.9, -0.09, 0.05, 0.04, 0.05], [1.9, -0.1, 0.004, 0.004, 0.004]] : [[1.42, 0.05, 0.18, 0.19, 0.13], [1.58, 0.045, 0.14, 0.13, 0.09], [1.68, 0.03, 0.1, 0.08, 0.06], [1.73, 0.02, 0.05, 0.04, 0.03], [1.735, 0.02, 0.004, 0.004, 0.004]];
      const parts = [loft([[-1.7, -0.16, 0.05, 0.05, 0.04], [-1.5, -0.14, 0.15, 0.12, 0.09], [-1.05, -0.07, 0.36, 0.28, 0.2], [-0.45, 0, 0.55, 0.4, 0.27], [0.1, 0.03, 0.6, 0.44, 0.3], [0.6, 0.03, 0.5, 0.4, 0.29], [0.98, 0.03, 0.35, 0.32, 0.26], [1.2, 0.04, 0.25, 0.25, 0.2], ...N], 96, 44, skin),
        loft([[1.36, -0.07, 0.14, 0.03, 0.06], [1.5, -0.055, 0.135, 0.02, 0.06], [1.64, -0.045, 0.09, 0.015, 0.04], [1.7, -0.04, 0.03, 0.008, 0.015]], 20, 22, jawed((o, x, y) => { o.copy(y > -0.05 ? lin("#b0665f") : low); return y > -0.05 ? 0.3 : 0; }))];
      parts.push(ball(0.105, 0, -0.03, 1.5, 1.15, 0.42, 1.5, flat("#b0665f", 0.35))); eyes(parts, bull ? 0.158 : 0.148, 0.13, 1.47, bull ? 0.03 : 0.036); for (const s of [-1, 1]) { parts.push(blade(0.46, 0.2, 0.16, 0.08, 0.06, flat(top), { side: s, x: 0.4, y: -0.17, z: 0.62, ry: 0.7, rz: -0.16, wave: 1 })); parts.push(blade(0.42, 0.13, 0.27, 0.05, 0.0, flat(top), { side: s, x: 0.03, y: -0.15, z: -1.55, ry: 1.2, wave: 1 })); for (const y of [0, 0.03]) parts.push(ball(0.012, s * (bull ? 0.05 : 0.03), (bull ? -0.09 : 0.03) + y * 0.4, bull ? 1.86 : 1.7, 1, 1, 1, flat("#120d0b", 0.4))); }
      return parts;
    },
    fur() {
      const fur = lin("#4f3e2e"), dark = lin("#271d16"), pale = lin("#9a8263"), skin = (o, x, y, z) => { o.copy(fur).lerp(dark, ss(0.02, 0.2, y + wob(x, y, z) * 0.05) * 0.7).lerp(pale, ss(0.2, 0.55, z) * ss(0.12, -0.05, y) * 0.8); return 0; };
      const parts = [loft([[-0.8, -0.05, 0.03, 0.03, 0.03], [-0.68, -0.04, 0.08, 0.07, 0.06], [-0.35, 0, 0.2, 0.17, 0.13], [0.0, 0.02, 0.25, 0.21, 0.15], [0.3, 0.03, 0.225, 0.2, 0.15], [0.52, 0.035, 0.165, 0.155, 0.13], [0.68, 0.045, 0.125, 0.115, 0.1], [0.8, 0.05, 0.115, 0.105, 0.075], [0.9, 0.04, 0.085, 0.075, 0.045], [0.98, 0.03, 0.055, 0.045, 0.03], [1.015, 0.03, 0.03, 0.026, 0.02], [1.02, 0.03, 0.003, 0.003, 0.003]], 70, 34, skin),
        loft([[0.77, -0.012, 0.075, 0.015, 0.035], [0.87, -0.008, 0.06, 0.01, 0.03], [0.96, 0, 0.032, 0.008, 0.015], [0.98, 0.002, 0.01, 0.004, 0.005]], 14, 18, jawed((o, x, y) => { o.copy(y > -0.004 ? lin("#8a4a44") : pale); return 0.1; }))];
      parts.push(ball(0.045, 0, 0.012, 0.88, 1, 0.35, 1.6, flat("#8a4a44", 0.3))); parts.push(ball(0.017, 0, 0.045, 1.012, 1.35, 0.85, 0.7, flat("#0b0908", 0.8))); eyes(parts, 0.078, 0.082, 0.885, 0.019);
      for (const s of [-1, 1]) { const e = new THREE.ConeGeometry(0.014, 0.07, 8); e.rotateX(-Math.PI / 2 - 0.35); e.translate(s * 0.108, 0.07, 0.76); parts.push(P.dress(e, flat(dark))); parts.push(blade(0.4, 0.17, 0.1, 0.035, 0.12, flat("#1c1512"), { side: s, x: 0.17, y: -0.06, z: 0.3, ry: 0.55, rz: -0.14 })); parts.push(blade(0.3, 0.09, 0.13, 0.03, 0, flat("#1c1512"), { side: s, x: 0.03, y: -0.07, z: -0.7, ry: 1.2, wave: 1 }));
        for (let i = 0; i < 5; i++) { const w = new THREE.CylinderGeometry(0.0005, 0.0014, 0.085, 4); w.translate(0, 0.0425, 0); w.rotateZ(-s * (1.35 + i * 0.12)); w.rotateY(s * (0.5 - i * 0.12)); w.translate(s * 0.036, 0.018 - i * 0.005, 0.965 - i * 0.008); parts.push(P.dress(w, flat("#d9cdb8"))); } }
      return parts;
    },
  };
  const RIG = { leopard: { neck: 0.45, nose: 1.33, jaw: [0.94, -0.03], rough: 0.36, wave: 2.1 }, orca: { neck: 1.0, nose: 2.36, jaw: [9, 0], rough: 0.24, wave: 1.1 }, elephant: { neck: 0.35, nose: 1.8, jaw: [1.36, -0.04], rough: 0.78 }, fur: { neck: 0.25, nose: 1.0, jaw: [0.8, 0.0], rough: 0.8 } };

  // Skua: feathered body with wings of two joints that fold when it lands.
  function skua() {
    const br = lin("#4a3a2c"), dk = lin("#2c221a"), gold = lin("#8a6d48"), pale = lin("#e6dcc8"), root = new THREE.Group();
    const coat = (o, x, y, z) => { o.copy(br).lerp(dk, Math.max(0, wob(x * 4, y * 4, z * 3)) * 0.8).lerp(gold, ss(0.12, 0.26, z) * (0.35 + 0.4 * Math.max(0, wob(x * 9, y * 9, z * 9)))); return 0; };
    root.add(new THREE.Mesh(geo("skua", () => { const parts = [loft([[-0.42, 0.01, 0.02, 0.008, 0.008], [-0.3, 0.005, 0.045, 0.03, 0.03], [-0.16, 0, 0.09, 0.075, 0.08], [0.0, 0, 0.115, 0.095, 0.105], [0.13, 0.015, 0.1, 0.085, 0.09], [0.22, 0.04, 0.065, 0.062, 0.062], [0.29, 0.06, 0.058, 0.055, 0.05], [0.345, 0.06, 0.04, 0.036, 0.034], [0.365, 0.057, 0.006, 0.006, 0.006]], 46, 26, coat)];
      for (let i = -3; i <= 3; i++) { const f = new THREE.BoxGeometry(0.036, 0.004, 0.2, 1, 1, 6); f.translate(0, 0, -0.1); f.rotateY(i * 0.1); f.translate(0, 0.006 - Math.abs(i) * 0.003, -0.27); parts.push(P.dress(f, flat(dk))); }
      const b = loft([[0.335, 0.056, 0.022, 0.02, 0.018], [0.39, 0.055, 0.015, 0.016, 0.012], [0.42, 0.045, 0.01, 0.012, 0.012], [0.432, 0.03, 0.004, 0.006, 0.01]], 14, 12, flat("#15120f", 0.6)); parts.push(b); eyes(parts, 0.046, 0.076, 0.315, 0.009); return parts; }), P.material));
    const legs = new THREE.Mesh(geo("skuaLegs", () => { const q = []; for (const s of [-1, 1]) { const l = new THREE.CylinderGeometry(0.008, 0.009, 0.13, 7); l.translate(s * 0.045, -0.145, 0); q.push(P.dress(l, flat("#17130f", 0.2))); const f = new THREE.CylinderGeometry(0.036, 0.036, 0.006, 3); f.scale(0.85, 1, 1.15); f.rotateY(Math.PI); f.translate(s * 0.045, -0.208, 0.02); q.push(P.dress(f, flat("#17130f", 0.2))); } return q; }), P.material); root.add(legs);
    // feather rows: the trailing edge is cut into tips, the leading edge is thick
    const wing = (len, c0, c1, tips, hand) => { const g = new THREE.BoxGeometry(1, 1, 1, 72, 1, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getZ(i) + 0.5, tip = Math.pow(Math.abs(Math.sin(u * Math.PI * tips)), 0.6), lead = hand ? 0.09 - u * u * 0.17 : 0.07 + 0.02 * Math.sin(u * 3), ch = (c0 + (c1 - c0) * u) * (hand ? Math.sqrt(Math.max(0.01, 1 - Math.pow(u, 4))) : 1); p.setXYZ(i, u * len + (hand ? (1 - v) * u * 0.07 : 0), p.getY(i) * (0.003 + 0.017 * v * v * v) * (hand ? 1 - u * 0.6 : 1) + Math.sin(v * 2.4) * 0.022 - 0.01, lead - ch * (1 - v) + Math.max(0, 1 - v / 0.45) * (1 - tip) * (hand ? 0.05 : 0.025)); } g.computeVertexNormals();
      return P.dress(g, (o, x, y, z) => { const u = x / len, shaft = Math.pow(Math.abs(Math.sin(u * Math.PI * tips)), 6), row = Math.sin(z * 46) * 0.5 + 0.5; o.copy(br).lerp(dk, 0.35 + row * 0.12).lerp(gold, shaft * 0.25); if (hand) { o.lerp(dk, 0.55 * u); o.lerp(pale, ss(0.03, 0.12, u) * ss(0.52, 0.36, u + z * 0.8) * 0.9); } return 0.05; }); };
    const W = [-1, 1].map(s => { const a = new THREE.Group(), b = new THREE.Group(), i = new THREE.Mesh(geo("wi", () => [wing(0.34, 0.25, 0.23, 6, false)]), P.material), h = new THREE.Mesh(geo("wh", () => [wing(0.5, 0.22, 0.15, 7, true)]), P.material); a.position.set(s * 0.07, 0.05, 0.07); b.position.x = 0.335; b.add(h); a.add(i, b); const f = new THREE.Group(); f.scale.x = s; f.add(a); a.position.x = 0.07; root.add(f); i.castShadow = h.castShadow = true; return { a, b, s }; });
    P.material.side = THREE.FrontSide; root.children[0].castShadow = true; root.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    let fold = 0;
    return { root, legs, update(t, dt, q) { fold += ((q.down ? 1 : 0) - fold) * Math.min(1, dt * 5); const f = q.flap, k = fold; legs.rotation.x = (1 - k) * 1.45; root.children[0].rotation.x = -k * 0.3; for (const w of W) { w.a.rotation.set(k * 0.95, k * 1.46, f * (1 - k), "YXZ"); w.a.position.set(0.07 - k * 0.005, 0.05 + k * 0.05, 0.07); w.b.rotation.set(0, (1 - k) * 0.12 + k * 0.1, f * 0.7 * (1 - k)); w.a.scale.set(1 - k * 0.45, 1, 1 - k * 0.2); w.b.scale.x = 1 - k * 0.25; } root.rotation.z = q.bank * (1 - k); } };
  }

  // The orca's breath: a puff that rises and thins.
  const puffTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,0.8)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  function blow() { const g = new THREE.Group(), s = []; for (let i = 0; i < 7; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); g.add(m); s.push(m); } let age = 9; return { g, go() { if (age > 4) age = 0; }, update(dt) { age += dt; g.visible = age < 3; if (g.visible) s.forEach((m, i) => { const k = Math.max(0, age - i * 0.05), u = k / (1.6 + i * 0.18); m.position.set(Math.sin(i * 2.4) * 0.16 * (0.3 + u), 0.2 + (1 - Math.exp(-k * 2.6)) * (0.8 + i * 0.15), Math.cos(i * 2.4) * 0.16 * (0.3 + u) - k * 0.1); m.scale.setScalar(0.25 + u * 1.1); m.material.opacity = u < 1 ? 0.55 * (1 - u) * Math.min(1, k * 8) : 0; }); } }; }

  window.FrostWildlife = {
    skua, blow, puffTex,
    seal(kind, bull) { const k = kind + (bull ? "B" : ""); return body(kind, geo(k, () => MAKE[kind](bull)), RIG[kind]); },
  };
})();
