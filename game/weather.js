/* Frostholm weather: clouds with real depth, snow, sleet and blown drift, and a sea that swells and breaks along the actual coast.
 * Everything here is drawn on the graphics card; the same sea is worked out in plain numbers for whatever floats on it. (window.FrostWeather) */
(function () {
  "use strict";
  const T = v => ({ value: v }), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const half = a => { const o = new Uint16Array(a.length), f = THREE.DataUtils.toHalfFloat; for (let i = 0; i < a.length; i++) o[i] = f(a[i]); return o; };

  // ---------- cloud shadows: every lit material on the island dims under a passing cloud ----------
  const shade = { x: 0, y: 0, z: 0, w: 0.4 }; // drift x and z, strength, cover: one object that all materials read
  const SHADE = "uniform vec4 uCs; float csH(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); } float csN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(csH(i),csH(i+vec2(1,0)),f.x), mix(csH(i+vec2(0,1)),csH(i+vec2(1,1)),f.x), f.y); }\n float csShade(vec2 p){ if (uCs.z < 0.01) return 1.0; vec2 q = p*0.042 - uCs.xy; float n = csN(q)*0.65 + csN(q*2.3+4.0)*0.25 + csN(q*5.1)*0.1; return 1.0 - uCs.z*smoothstep(0.62-uCs.w*0.4, 0.8-uCs.w*0.4, n); }\n";
  (function patch() {
    const C = THREE.ShaderChunk, hook = "getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );";
    if (!C.lights_fragment_begin.includes(hook)) return;
    C.lights_pars_begin = SHADE + C.lights_pars_begin;
    C.lights_fragment_begin = C.lights_fragment_begin.replace(hook, hook + " directLight.color *= csShade((cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz).xz);");
    // ---------- two shadow maps for one sun: light 0 is sharp and near, light 1 wide and far and gives no light of its own (render.js, "lights") ----------
    const a = C.lights_fragment_begin.indexOf("#pragma unroll_loop_start", C.lights_fragment_begin.indexOf("DirectionalLight directionalLight;")), z = C.lights_fragment_begin.indexOf("#pragma unroll_loop_end", a), loop = C.lights_fragment_begin.slice(a, z + 23), lit = loop.slice(loop.indexOf("getDirectionalDirectLightIrradiance"), loop.indexOf("#if defined( USE_SHADOWMAP )"));
    if (a > 0 && z > a) C.lights_fragment_begin = C.lights_fragment_begin.replace(loop, `#if NUM_DIR_LIGHTS == 2
	directionalLight = directionalLights[0]; ${lit}
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
	if (directLight.visible && receiveShadow) { vec3 e0 = abs(vDirectionalShadowCoord[0].xyz - 0.5)*2.0, e1 = abs(vDirectionalShadowCoord[1].xyz - 0.5)*2.0; float wide = smoothstep(0.8, 0.97, max(e0.x, max(e0.y, e0.z))), gone = smoothstep(0.85, 1.0, max(e1.x, max(e1.y, e1.z))), s = 1.0;
		if (wide < 1.0) s = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
		if (wide > 0.0 && gone < 1.0) s = mix(s, mix(getShadow(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, directionalLightShadows[1].shadowBias, directionalLightShadows[1].shadowRadius, vDirectionalShadowCoord[1]), 1.0, gone), wide); directLight.color *= s; }
	#endif
	RE_Direct( directLight, geometry, material, reflectedLight );
	#else
	${loop}
	#endif
`);
    for (const k of ["standard", "physical", "phong", "toon"]) if (THREE.ShaderLib[k]) THREE.ShaderLib[k].uniforms.uCs = { value: shade };
  })();

  // ---------- wind: it never blows evenly ----------
  const gust = (t, wind) => 1 + (0.16 + wind * 0.05) * (Math.sin(t * 0.37) * 0.5 + Math.sin(t * 0.83 + 1.7) * 0.32 + Math.sin(t * 1.9 + Math.sin(t * 0.21) * 3) * 0.18 + Math.sin(t * 0.11 + 4) * 0.4);

  // ---------- clouds ----------
  // Rays are marched through a slab of cloud into a round map of the whole sky, a strip each frame. The sky then fades from one finished map to the next.
  // The map keeps sunlight, skylight, thickness and distance apart, so sunrise or lightning can colour it at once.
  function noise3() {
    const n = 48, d = new Uint8Array(n * n * n * 2), rnd = (() => { let s = 1234567; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const lattice = p => { const a = new Float32Array(p * p * p); for (let i = 0; i < a.length; i++) a[i] = rnd(); return (x, y, z) => { x *= p / n; y *= p / n; z *= p / n; const i = x | 0, j = y | 0, k = z | 0, s = u => u * u * (3 - 2 * u), u = s(x - i), v = s(y - j), w = s(z - k), g = (q, r, t) => a[((t % p) * p + (r % p)) * p + (q % p)], m = (q, r, t) => q + (r - q) * t; return m(m(m(g(i, j, k), g(i + 1, j, k), u), m(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), m(m(g(i, j, k + 1), g(i + 1, j, k + 1), u), m(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w); }; };
    const cells = p => { const a = new Float32Array(p * p * p * 3); for (let i = 0; i < a.length; i++) a[i] = rnd(); return (x, y, z) => { x *= p / n; y *= p / n; z *= p / n; const i = x | 0, j = y | 0, k = z | 0; let m = 9; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const q = ((((k + c + p) % p) * p + ((j + b + p) % p)) * p + ((i + e + p) % p)) * 3, dx = i + e + a[q] - x, dy = j + b + a[q + 1] - y, dz = k + c + a[q + 2] - z, r = dx * dx + dy * dy + dz * dz; if (r < m) m = r; } return 1 - Math.min(1, Math.sqrt(m)); }; };
    const v1 = lattice(4), v2 = lattice(8), v3 = lattice(16), c1 = cells(4), c2 = cells(8), c3 = cells(14);
    for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 2) { const b = c1(x, y, z), f = v1(x, y, z) * 0.55 + v2(x, y, z) * 0.3 + v3(x, y, z) * 0.15; d[o] = clamp((f * 0.62 + b * 0.5) * 255, 0, 255); d[o + 1] = clamp((c2(x, y, z) * 0.6 + c3(x, y, z) * 0.4) * 255, 0, 255); }
    const t = new THREE.DataTexture3D(d, n, n, n); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.internalFormat = "RG8"; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }
  function clouds(renderer, low) {
    const N = low ? 640 : 1536, STRIPS = low ? 48 : 96, opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(N, N, opt)), rough = new THREE.WebGLRenderTarget(256, 256, opt), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const u = { tN: T(noise3()), uSun: T(new THREE.Vector3(0, 1, 0)), uOff: T(new THREE.Vector3()), uCover: T(0.3), uFlat: T(0), uSeed: T(0) };
    const q = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v = position.xy*1.06; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `precision highp sampler3D; varying vec2 v; uniform sampler3D tN; uniform vec3 uSun, uOff; uniform float uCover, uFlat, uSeed;
        const float H0 = 1.5, H1 = 5.0, RE = 320.0;
        float den(vec3 p, float h, bool fine){ vec3 q = (p + uOff)*vec3(0.056,0.062,0.056); float b = texture(tN, q).r*0.8 + texture(tN, q*0.31+0.37).r*0.45 - 0.13;
          float shape = mix(smoothstep(0.0,0.07,h)*(1.0-0.75*smoothstep(0.1,1.0,h)), smoothstep(0.0,0.04,h)*smoothstep(0.62,0.4,h), uFlat), c = 0.7 - uCover*0.52;
          float d = (b - c - (1.0-shape)*0.3); if (d <= 0.0) return 0.0; if (fine) { vec3 e = q*3.7 + d*0.5; float g = texture(tN, e).g*0.62 + texture(tN, e*2.9+0.2).g*0.38; d -= (1.0-g)*0.3*(1.0-uFlat*0.55)*smoothstep(0.42, 0.0, d); } return clamp(d*11.0, 0.0, 1.0)*(0.4+0.6*shape); }
        void main(){ float r2 = dot(v,v); if (r2 > 1.14) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; } vec3 d = normalize(vec3(2.0*v.x, max(1.0-r2, 0.004), 2.0*v.y));
          float b = RE*d.y, t0 = -b + sqrt(b*b + 2.0*RE*H0), t1 = min(-b + sqrt(b*b + 2.0*RE*H1), t0 + 22.0), n = ${low ? "16.0" : "26.0"}, dt = (t1-t0)/n;
          float t = t0 + dt*fract(52.9829*fract(dot(gl_FragCoord.xy + uSeed*17.0, vec2(0.06711,0.005837)))), tr = 1.0, si = 0.0, am = 0.0, ds = 0.0, wd = 0.0; vec3 L = normalize(vec3(uSun.x, max(uSun.y, 0.1), uSun.z));
          for (int i=0;i<${low ? 16 : 26};i++) { vec3 p = d*t; float alt = p.y + dot(p.xz,p.xz)/(2.0*RE), h = clamp((alt-H0)/(H1-H0), 0.0, 1.0), s = den(vec3(p.x, alt, p.z), h, true);
            if (s > 0.004) { float od = 0.0; for (int j=1;j<=${low ? 3 : 5};j++) { float k = float(j)*float(j)*0.075; float hh = h + L.y*k/(H1-H0); if (hh < 1.0) od += den(vec3(p.x+L.x*k, alt+L.y*k, p.z+L.z*k), hh, j < 3)*float(j)*0.15; }
              float lit = exp(-od*3.4)*0.8 + exp(-od*0.9)*0.2, e = exp(-s*dt*2.0), w = tr*(1.0-e); si += w*lit*(1.0-0.5*exp(-s*5.0)); am += w*(0.3+0.7*h)*(1.0-uFlat*0.75*smoothstep(0.35,0.75,texture(tN, (p+uOff)*vec3(0.021,0.03,0.035)+0.6).r*1.5-0.35)); ds += w*t; wd += w; tr *= e; if (tr < 0.02) break; }
            t += dt; }
          gl_FragColor = vec4(si, am, 1.0-tr, exp(-(wd > 0.0 ? ds/wd : 0.0)*0.024)); }` })), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q);
    const sunWas = new THREE.Vector3(9, 9, 9), off = new THREE.Vector3(Math.random() * 40, 0, Math.random() * 40); let strip = 0, coverWas = -1, n = 0;
    const sky = { tA: T(rough.texture), tB: T(rough.texture), uMix: T(0), uOffW: T(new THREE.Vector2()) };
    function draw(to, y, h) { const old = renderer.getRenderTarget(), ac = renderer.autoClear; to.scissorTest = true; to.scissor.set(0, y, to.width, h); renderer.autoClear = false; renderer.setRenderTarget(to); renderer.render(sc, cam); renderer.setRenderTarget(old); renderer.autoClear = ac; }
    function start(sun, cover, flat) { u.uSun.value.copy(sun); u.uCover.value = cover; u.uFlat.value = flat; u.uOff.value.copy(off); u.uSeed.value = (++n) % 8; sunWas.copy(sun); coverWas = cover; strip = 0; }
    const me = {
      sky, off, rush: 0,
      update(dt, o) { // o: sun, cover, flat, wx, wz (cloud drift), fast
        off.x -= o.wx * dt; off.z -= o.wz * dt; off.y += dt * 0.012; sky.uOffW.value.set(off.x % 640, off.z % 640); if (o.idle) return;
        if (sunWas.x > 8 || sunWas.dot(o.sun) < 0.93 || Math.abs(coverWas - o.cover) > 0.35) { start(o.sun, o.cover, o.flat); draw(rough, 0, 256); sky.tA.value = sky.tB.value = rough.texture; sky.uMix.value = 0; } // the first look, or a jump in time: a rough sky at once, the fine one follows
        const parts = me.rush || (o.fast ? 16 : STRIPS), h = Math.ceil(N / parts); draw(maps[2], strip * h, h); strip++; sky.uMix.value = strip / parts;
        if (strip >= parts) { const done = maps.pop(); maps.unshift(done); sky.tA.value = sky.tB.value; sky.tB.value = done.texture; sky.uMix.value = 0; start(o.sun, o.cover, o.flat); }
      },
      GLSL: "uniform sampler2D tA, tB; uniform float uMix; uniform vec2 uOffW; vec4 cloudMap(vec3 d){ vec2 u = d.xz/(1.0+max(d.y,0.0))/1.06*0.5+0.5; return mix(texture2D(tA,u), texture2D(tB,u), uMix); }\n",
    }; return me;
  }

  // ---------- the sea ----------
  // A map of the coast: how far it is, which way the open water lies, and how much the waves are let through.
  function shoreMap({ W, H, groundAt, tile }) {
    const K = 3, w = W * K, h = H * K, n = w * h, land = new Uint8Array(n), near = new Int32Array(n).fill(-1);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) land[j * w + i] = groundAt((i + 0.5) / K, (j + 0.5) / K) > 0.0 ? 1 : 0;
    // every cell looks for the nearest cell of the other sort, first far, then close by
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, me = land[q]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < w && y < h && land[y * w + x] !== me) { near[q] = y * w + x; break; } } }
    for (const step of [16, 8, 4, 2, 1, 1]) { const src = near.slice(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i; let best = src[q], bd = best < 0 ? 1e9 : (best % w - i) ** 2 + ((best / w | 0) - j) ** 2; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a * step, y = j + b * step; if (x < 0 || y < 0 || x >= w || y >= h) continue; const c = src[y * w + x]; if (c < 0 || land[c] === land[q]) continue; const d = (c % w - i) ** 2 + ((c / w | 0) - j) ** 2; if (d < bd) { bd = d; best = c; } } near[q] = best; } }
    const water = new Float32Array(W * H), openW = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) water[y * W + x] = "DS".includes(tile(x, y)) ? 1 : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) { const xx = x + a, yy = y + b; c++; s += xx < 0 || yy < 0 || xx >= W || yy >= H ? 1 : water[yy * W + xx]; } openW[y * W + x] = ss(0.3, 0.72, s / c); }
    const KIND = { B: 1, G: 0.9, M: 0.8, N: 0.8, F: 0.8, R: 0.7, I: 0.28, A: 0.15 }, raw = new Float32Array(n * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, c = near[q], o = q * 4; let d = 8, gx = 0, gz = 0, k = 0.7; if (c >= 0) { const dx = i - c % w, dz = j - (c / w | 0), l = Math.hypot(dx, dz) || 1; d = Math.min(8, (l - 0.5) / K); gx = dx / l; gz = dz / l; const s = land[q] ? q : c, t = tile((s % w) / K | 0, (s / w | 0) / K | 0); k = KIND[t] || 0.6; if (land[q]) { d = -d; gx = -gx; gz = -gz; } } else if (land[q]) d = -8; raw[o] = d; raw[o + 1] = gx; raw[o + 2] = gz; raw[o + 3] = k * openW[Math.min(H - 1, j / K | 0) * W + Math.min(W - 1, i / K | 0)]; }
    const f = new Float32Array(n * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 4; c++) { let s = 0, m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= w || y >= h) continue; const g = (a ? 1 : 2) * (b ? 1 : 2); s += raw[(y * w + x) * 4 + c] * g; m += g; } f[(j * w + i) * 4 + c] = s / m; }
    const tex = new THREE.DataTexture(half(f), w, h, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const at = (x, z, out) => { if (x < 0 || z < 0 || x >= W || z >= H) { out[0] = 8; out[1] = out[2] = out[3] = 0; return out; } const o = (Math.min(h - 1, z * K | 0) * w + Math.min(w - 1, x * K | 0)) * 4; out[0] = f[o]; out[1] = f[o + 1]; out[2] = f[o + 2]; out[3] = f[o + 3]; return out; };
    // places along the coast where spray can fly
    const spots = []; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const q = j * w + i; if (!land[q] && near[q] >= 0 && Math.abs(f[q * 4] - 0.45) < 0.2 && f[q * 4 + 3] > 0.3) spots.push([(i + 0.5) / K, (j + 0.5) / K, f[q * 4 + 1], f[q * 4 + 2], f[q * 4 + 3], tile((near[q] % w) / K | 0, (near[q] / w | 0) / K | 0) !== "B"]); }
    return { tex, at, spots };
  }
  const SEA = `uniform sampler2D uShore; uniform vec2 uMap; uniform vec4 uSwell; uniform float uSeaT; // uSwell: where it runs, its height offshore, its height where it breaks
    vec4 shoreAt(vec2 p){ vec2 q = p/uMap; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec4(8.0,0.0,0.0,0.0); return texture2D(uShore, q); }
    float swellAt(vec2 p){ vec2 d = uSwell.xy, s = vec2(-d.y, d.x); float t = uSeaT; return sin(dot(p,d)*0.5 - t*1.7)*0.42 + sin(dot(p, d*0.944+s*0.33)*0.83 - t*2.2 + 1.3)*0.3 + sin(dot(p, d*0.876-s*0.482)*1.27 - t*2.75 + 4.0)*0.18 + sin(dot(p, d*0.664+s*0.747)*2.1 - t*3.5)*0.1; }
    // Waves feel the bottom, crowd together, stand up and break: height, how long since the crest passed (0 to 1), power, crest number.
    vec4 breaker(vec2 p, vec4 s){ float th = (5.2*sqrt(max(s.x,-0.95)+1.0) + uSeaT*1.5 + nn(p*0.16)*4.0)/6.28318, n = floor(th), u = th-n; float A = uSwell.w*(0.3+1.2*nn(p*0.11+n*3.17))*s.w*(0.4+0.6*clamp(0.5-0.5*dot(s.yz,uSwell.xy),0.0,1.0));
      return vec4(A*smoothstep(5.5,1.3,s.x)*smoothstep(-0.8,0.7,s.x)*smoothstep(0.0,0.13,u)*exp(-4.2*u)*1.75, u, A, n); }
    float seaY(vec2 p){ vec4 s = shoreAt(p); return sin(uSeaT*0.75)*0.012 + swellAt(p)*uSwell.z*smoothstep(0.3,4.5,s.x) + (s.x < 5.5 ? breaker(p,s).x : 0.0); }\n`;
  const hh = (x, y) => { const f = v => v - Math.floor(v); let a = f(x * 0.1031), b = f(y * 0.1031), c = f(x * 0.1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return f((a + b) * c); }, nn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hh(i, j) * (1 - u) + hh(i + 1, j) * u) * (1 - v) + (hh(i, j + 1) * (1 - u) + hh(i + 1, j + 1) * u) * v; };
  function sea(o) {
    const map = shoreMap(o), u = { uShore: T(map.tex), uMap: T(new THREE.Vector2(o.W, o.H)), uSwell: T(new THREE.Vector4(1, 0, 0.03, 0.06)), uSeaT: T(0) }, s = [0, 0, 0, 0], dir = new THREE.Vector2(1, 0);
    const breaker = (x, z) => { const w = u.uSwell.value, t = u.uSeaT.value, th = (5.2 * Math.sqrt(Math.max(s[0], -0.95) + 1) + t * 1.5 + nn(x * 0.16, z * 0.16) * 4) / 6.28318, n = Math.floor(th), q = th - n, A = w.w * (0.3 + 1.2 * nn(x * 0.11 + n * 3.17, z * 0.11 + n * 3.17)) * s[3] * (0.4 + 0.6 * clamp(0.5 - 0.5 * (s[1] * w.x + s[2] * w.y), 0, 1)); return { u: q, A, y: A * ss(5.5, 1.3, s[0]) * ss(-0.8, 0.7, s[0]) * ss(0, 0.13, q) * Math.exp(-4.2 * q) * 1.75 }; };
    return {
      u, map, spots: map.spots,
      // height of the water here and now
      at(x, z) { const w = u.uSwell.value, t = u.uSeaT.value, a = w.x, b = w.y, d = (p, q) => x * p + z * q; map.at(x, z, s); return Math.sin(t * 0.75) * 0.012 + (Math.sin(d(a, b) * 0.5 - t * 1.7) * 0.42 + Math.sin(d(a * 0.944 - b * 0.33, b * 0.944 + a * 0.33) * 0.83 - t * 2.2 + 1.3) * 0.3 + Math.sin(d(a * 0.876 + b * 0.482, b * 0.876 - a * 0.482) * 1.27 - t * 2.75 + 4) * 0.18 + Math.sin(d(a * 0.664 - b * 0.747, b * 0.664 + a * 0.747) * 2.1 - t * 3.5) * 0.1) * w.z * ss(0.3, 4.5, s[0]) + (s[0] < 5.5 ? breaker(x, z).y : 0); },
      // for the ears: how far the coast is, and the wave that is breaking on it
      shore(x, z) { map.at(x, z, s); const d = s[0], b = breaker(x, z); return { d, u: b.u, A: b.A }; },
      update(t, dt, wind, wdir) { // the swell needs a while to follow the wind
        const k = Math.min(1, dt * 0.12), w = u.uSwell.value; if (w.first === undefined) { w.first = 1; dir.set(Math.cos(wdir), Math.sin(wdir)); w.z = 0.015 + wind * wind * 0.0085; w.w = 0.05 + wind * wind * 0.0125; }
        dir.x += (Math.cos(wdir) - dir.x) * k * 0.4; dir.y += (Math.sin(wdir) - dir.y) * k * 0.4; const l = Math.hypot(dir.x, dir.y) || 1; w.x = dir.x / l; w.y = dir.y / l;
        w.z += (0.015 + wind * wind * 0.0085 - w.z) * k; w.w += (0.05 + wind * wind * 0.0125 - w.w) * k; u.uSeaT.value = t;
      },
    };
  }
  // One sheet of water: fine near the middle, coarse towards the horizon.
  function seaSheet(low) {
    const n = low ? 110 : 210, p = new Float32Array((n + 1) * (n + 1) * 3), ix = [], m = q => { const a = Math.abs(q); return Math.sign(q) * 800 * (0.03 * a + 0.97 * Math.pow(a, 5)); };
    for (let j = 0, o = 0; j <= n; j++) for (let i = 0; i <= n; i++, o += 3) { p[o] = m(i / n * 2 - 1); p[o + 2] = m(j / n * 2 - 1); if (i < n && j < n) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setIndex(ix); return g;
  }

  // ---------- what falls and what blows ----------
  function fall({ scene, W, H, VW, VH, hv, sea, low, noise }) {
    const N = low ? 2600 : 9000, quad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], rows = (n, size, f) => { const a = new Float32Array(n * size); for (let i = 0; i < n; i++) { const r = f(i); for (let k = 0; k < size; k++) a[i * size + k] = r[k]; } return new THREE.InstancedBufferAttribute(a, size); };
    const inst = (n, pos, idx, attrs) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); for (const k in attrs) g.setAttribute(k, attrs[k]); g.instanceCount = n; return g; };
    const add = (g, m, order) => { m.fragmentShader = m.fragmentShader.replace(/\}\s*$/, "\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}"); Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); /* what is in the air leaves a mark in alpha, and the lens keeps it sharp */ const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = order; q.visible = false; q.userData.air = true; scene.add(q); return q; };
    const R = Math.random, common = { uCol: T(new THREE.Color(1, 1, 1)), uFogC: T(new THREE.Color()), uFogD: T(0.01), uDry: window.FrostSnow.U.uDry, uT: T(0) }, FOG = "uniform vec3 uFogC; uniform float uFogD; float fogK(float z){ return exp(-uFogD*uFogD*z*z); }\n";
    // Flakes and sleet hang in a box round the camera, but belong to the world: turn or walk and they stay where they are.
    const fU = Object.assign({ uOffS: T(new THREE.Vector3()), uOffR: T(new THREE.Vector3()), uVelS: T(new THREE.Vector3()), uVelR: T(new THREE.Vector3()), uAmt: T(0), uSleet: T(0), uSize: T(0.03), uRoof: T(2.1) }, common);
    const flakes = add(inst(N, quad, [0, 1, 2, 0, 2, 3], { aS: rows(N, 4, () => [R(), R(), R(), R()]), aR: rows(N, 1, i => [i / N]) }), new THREE.ShaderMaterial({ uniforms: fU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aS; attribute float aR; uniform vec3 uOffS, uOffR, uVelS, uVelR; uniform float uAmt, uSleet, uSize, uT, uRoof; uniform vec4 uDry; varying vec2 vQ; varying float vA, vR, vZ;
        void main(){ float wet = step(aS.w, uSleet), k = 0.75+0.5*fract(aS.w*37.0); vec3 box = vec3(24.0,15.0,24.0), vel = mix(uVelS, uVelR, wet)*k; vec3 p = aS.xyz*box + mix(uOffS, uOffR, wet)*k; p += vec3(sin(uT*1.3+aS.x*50.0), 0.0, cos(uT*1.1+aS.z*50.0))*0.22*(1.0-wet);
          p = mod(p - cameraPosition + box*0.5, box) - box*0.5; float r = length(p); vA = smoothstep(12.0, 8.0, r)*smoothstep(0.25, 1.1, r); p += cameraPosition; if (p.x > uDry.x && p.x < uDry.z && p.z > uDry.y && p.z < uDry.w && p.y < uRoof) vA = 0.0;
          if (aR > uAmt || p.y < 0.0) vA = 0.0; vec3 c = (viewMatrix*vec4(p,1.0)).xyz, v = mat3(viewMatrix)*vel*mix(0.02, 0.03, wet); float size = uSize*mix(0.65+0.7*aS.z, 0.2, wet); vec3 side = normalize(cross(v, c)+1e-5); vec3 along = v*0.5 + normalize(v+1e-5)*size; c += (along*position.y + side*size*position.x)*step(0.001, vA);
          vQ = position.xy; vR = wet; vZ = -c.z; gl_Position = vA > 0.0 ? projectionMatrix*vec4(c,1.0) : vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: FOG + `uniform vec3 uCol; varying vec2 vQ; varying float vA, vR, vZ; void main(){ float r = length(vec2(vQ.x, vQ.y*mix(1.0, 0.8, vR))), a = smoothstep(1.0, 0.15, r)*vA*mix(0.95, 0.42, vR); if (a < 0.01) discard; gl_FragColor = vec4(mix(uFogC, uCol*mix(vec3(1.0), vec3(0.8,0.88,0.95), vR), fogK(vZ)), a); }` }), 7);
    // Sheets of snow that race past in a blizzard.
    const sU = Object.assign({ uOff: T(new THREE.Vector2()), uDir: T(new THREE.Vector2(1, 0)), uAmt: T(0) }, common), SN = low ? 14 : 30;
    const sheets = add(inst(SN, quad, [0, 1, 2, 0, 2, 3], { aS: rows(SN, 4, () => [R(), R(), R(), R()]) }), new THREE.ShaderMaterial({ uniforms: sU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aS; uniform vec2 uOff, uDir; uniform vec4 uDry; varying vec2 vQ; varying float vA, vZ, vS; void main(){ vec3 box = vec3(44.0, 9.0, 44.0); vec2 o = uOff*(0.8+0.5*aS.w); vec3 p = mod(aS.xyz*box + vec3(o.x, 0.0, o.y) - vec3(cameraPosition.x, 0.0, cameraPosition.z) + box*0.5, box) - box*0.5; float r = length(p.xz); vA = smoothstep(21.0,14.0,r)*smoothstep(2.5,6.0,r); p.xz += cameraPosition.xz; p.y = aS.y*4.0+0.3;
        vec3 w = p + vec3(uDir.x, 0.05, uDir.y)*position.x*(3.5+3.0*aS.z) + vec3(0.0, position.y*(0.9+aS.x), 0.0); if (cameraPosition.x > uDry.x && cameraPosition.x < uDry.z && cameraPosition.z > uDry.y && cameraPosition.z < uDry.w) vA = 0.0; vQ = position.xy; vS = aS.w; vec4 c = viewMatrix*vec4(w,1.0); vZ = -c.z; gl_Position = projectionMatrix*c; }`,
      fragmentShader: FOG + noise + `uniform vec3 uCol; uniform float uAmt, uT; varying vec2 vQ; varying float vA, vZ, vS; void main(){ float n = nn(vec2(vQ.x*3.0-uT*2.5+vS*40.0, vQ.y*5.0+vS*9.0))*0.6+nn(vec2(vQ.x*8.0-uT*5.0, vQ.y*17.0+vS*31.0))*0.4, a = smoothstep(0.38,0.8,n)*(1.0-vQ.x*vQ.x)*(1.0-vQ.y*vQ.y)*vA*uAmt*0.42*smoothstep(2.0,6.5,vZ); if (a < 0.004) discard; gl_FragColor = vec4(mix(uFogC, uCol, 0.35+0.65*fogK(vZ)), a); }` }), 7);
    // Drift: low ribbons of loose snow that run over the ground wherever it goes.
    const ht = new THREE.DataTexture(half(hv), VW, VH, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.unpackAlignment = 1; ht.needsUpdate = true;
    const SEG = 12, rp = [], ri = []; for (let i = 0; i <= SEG; i++) { rp.push(i / SEG, 0, 0, i / SEG, 1, 0); if (i < SEG) { const a = i * 2; ri.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    const RN = low ? 40 : 150, dU = Object.assign({ uOff: T(new THREE.Vector2()), uDir: T(new THREE.Vector2(1, 0)), uAmt: T(0), uH: T(ht), uMap: T(new THREE.Vector2(W, H)), uCells: T(new THREE.Vector2(VW, VH)) }, common);
    const drift = add(inst(RN, rp, ri, { aS: rows(RN, 4, () => [R(), R(), R(), R()]) }), new THREE.ShaderMaterial({ uniforms: dU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aS; uniform vec2 uOff, uDir, uMap, uCells; uniform sampler2D uH; uniform vec4 uDry; uniform float uT; varying vec2 vQ; varying float vA, vZ, vS; float g(vec2 p){ return texture2D(uH, (p/uMap*(uCells-1.0)+0.5)/uCells).r; }
        void main(){ vec2 box = vec2(30.0), n = vec2(-uDir.y, uDir.x), o = uOff*(0.7+0.7*aS.z), p = mod(aS.xy*box + o - cameraPosition.xz + box*0.5, box) - box*0.5; float r = length(p); vA = smoothstep(14.5,9.0,r)*smoothstep(1.2,3.6,r); p += cameraPosition.xz + uDir*(position.x-0.5)*(2.2+2.6*aS.w) + n*sin(position.x*5.0+uT*1.7+aS.x*30.0)*0.16;
          float h = g(p), y = max(h, 0.0); vA *= smoothstep(0.03,0.12,h); if (p.x < 0.5 || p.y < 0.5 || p.x > uMap.x-0.5 || p.y > uMap.y-0.5 || (p.x > uDry.x && p.x < uDry.z && p.y > uDry.y && p.y < uDry.w)) vA = 0.0; float lift = (0.10+0.22*aS.z)*(0.4+0.6*position.x);
          vec3 w = vec3(p.x, y + 0.015 + position.y*lift, p.y) + vec3(n.x, 0.0, n.y)*position.y*0.28*(aS.w-0.5); vQ = position.xy; vS = aS.w; vec4 c = viewMatrix*vec4(w,1.0); vZ = -c.z; gl_Position = projectionMatrix*c; }`,
      fragmentShader: FOG + noise + `uniform vec3 uCol; uniform float uAmt, uT; varying vec2 vQ; varying float vA, vZ, vS; void main(){ float n = nn(vec2(vQ.x*5.0-uT*3.2+vS*50.0, vQ.y*3.0+vS*7.0))*0.6+nn(vec2(vQ.x*16.0-uT*7.0, vQ.y*8.0))*0.4, e = vQ.x*(1.0-vQ.x)*4.0, a = smoothstep(0.3,0.75,n)*e*(1.0-vQ.y)*(1.0-vQ.y)*vA*uAmt*0.8; if (a < 0.004) discard; gl_FragColor = vec4(mix(uFogC, uCol, fogK(vZ)), a); }` }), 7);
    // Spray: drops thrown up where a big wave meets the shore. Each knows its place on the coast and waits for its wave.
    const spots = sea.spots, PN = spots.length ? (low ? 900 : 3600) : 0, pU = Object.assign({}, sea.u, common), groups = [];
    const spray = !PN ? null : add(inst(PN, quad, [0, 1, 2, 0, 2, 3], { aP: rows(PN, 4, i => { if (i % 9 === 0) groups.push(spots[R() * spots.length | 0]); const s = groups[groups.length - 1]; return [s[0] + (R() - 0.5) * 0.5, s[1] + (R() - 0.5) * 0.5, s[2], s[3]]; }), aS: rows(PN, 4, i => [R(), R(), R(), groups[i / 9 | 0][5] ? 1.35 : 0.8]) }), new THREE.ShaderMaterial({ uniforms: pU, transparent: true, depthWrite: false,
      vertexShader: noise + SEA + `attribute vec4 aP, aS; varying vec2 vQ; varying float vA, vZ; void main(){ vec4 b = breaker(aP.xy, shoreAt(aP.xy)); float age = (b.y - 0.03 - aS.x*0.05)*4.19, f = b.z*aS.w, up = (1.2+2.2*aS.y)*sqrt(max(f,0.0))*1.5, y = up*age - 2.6*age*age; vA = step(0.0, age)*step(-0.05, y)*smoothstep(0.1, 0.24, f)*smoothstep(1.5, 0.3, age); vec3 w = vec3(aP.x, 0.05+max(y,0.0), aP.y); w.xz += (-aP.zw*(0.2+0.5*aS.z)*f*2.0 + uSwell.xy*0.45 + (aS.xz-0.5)*0.7)*age;
        vec4 c = viewMatrix*vec4(w,1.0); float d = -c.z; vA *= smoothstep(45.0, 25.0, d); c.xy += position.xy*(0.02+0.05*aS.z*aS.z)*(1.0+age*1.3); vQ = position.xy; vZ = d; gl_Position = vA > 0.0 ? projectionMatrix*c : vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: FOG + `uniform vec3 uCol; varying vec2 vQ; varying float vA, vZ; void main(){ float a = smoothstep(1.0,0.1,length(vQ))*vA*0.75; if (a < 0.01) discard; gl_FragColor = vec4(mix(uFogC, uCol, fogK(vZ)), a); }` }), 5);
    const v3 = new THREE.Vector3();
    return {
      flakes, sheets, drift, spray,
      update(t, dt, o) { // o: snow (0 to 2.5), sleet, wind (with gusts), dir, light colour, fog, lying, blizzard, view
        const c = Math.cos(o.dir), s = Math.sin(o.dir), w = o.wind; common.uT.value = t % 1000; common.uCol.value.copy(o.col); common.uFogC.value.copy(o.fogC); common.uFogD.value = o.fogD;
        const amt = Math.max(o.snow, o.sleet), high = !o.high; flakes.visible = amt > 0.02 && high;
        const drop = 0.95 + o.blizzard * 0.6; fU.uVelS.value.set(c * w * (0.55 + o.blizzard * 1.15), -drop, s * w * (0.55 + o.blizzard * 1.15)); fU.uVelR.value.set(c * w * 0.95, -7.5, s * w * 0.95); fU.uOffS.value.add(v3.copy(fU.uVelS.value).multiplyScalar(dt)); fU.uOffR.value.add(v3.copy(fU.uVelR.value).multiplyScalar(dt));
        fU.uRoof.value = o.open ? 99 : 2.1; fU.uAmt.value = Math.min(1, o.snow * 0.42 + o.sleet * 0.62) * (o.lean ? 0.45 : 1); fU.uSleet.value = o.sleet / (o.sleet + o.snow + 1e-4) * 0.86; fU.uSize.value = 0.021 + o.blizzard * 0.005;
        sheets.visible = o.blizzard > 0.04 && high && !o.lean && !o.open; sU.uAmt.value = o.blizzard; sU.uDir.value.set(c, s); sU.uOff.value.x += c * w * dt * 2; sU.uOff.value.y += s * w * dt * 2;
        const dr = ss(2.3, 4.6, w) * Math.min(1, o.lying * 1.8) * (1 - Math.min(1, o.sleet)); drift.visible = dr > 0.02 && high; dU.uAmt.value = dr; dU.uDir.value.set(c, s); dU.uOff.value.x += c * w * dt * 1.1; dU.uOff.value.y += s * w * dt * 1.1;
        if (spray) spray.visible = high && sea.u.uSwell.value.w > 0.11; return dr;
      },
    };
  }
  window.FrostWeather = { shade, SHADE, gust, clouds, sea, SEA, seaSheet, fall };
})();
