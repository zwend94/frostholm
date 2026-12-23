/* Frostholm camera: renders the scene in high dynamic range, then adds ambient occlusion, bloom, light shafts, distance blur,
 * film tone and grain. Falls back to plain rendering when WebGL 2 is missing. (window.FrostPost) */
(function () {
  "use strict";
  window.FrostPost = function (renderer, low) {
    const gl2 = renderer.capabilities.isWebGL2 && renderer.extensions.get("EXT_color_buffer_float"); if (!gl2) return null;
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const quad = new THREE.Mesh(tri, null); quad.frustumCulled = false; const sc = new THREE.Scene(); sc.add(quad);
    const T = v => ({ value: v }), VS = "varying vec2 v; void main(){ v = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.0,1.0); }";
    const mat = (u, f, vs) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs || VS, fragmentShader: "varying vec2 v;\n" + f, depthTest: false, depthWrite: false });
    const rt = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), Object.assign({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, o));
    let main, ao, ao2, q1, q2, b1, b2, c1, c2, W = 1, H = 1;
    const DEPTH = `uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uP;
      float vz(vec2 uv){ float d = texture2D(tDepth, uv).r*2.0-1.0; return 2.0*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x)); }
      vec3 vp(vec2 uv){ float z = vz(uv); return vec3((uv*2.0-1.0)*uP*z, -z); }`;
    const M = {
      ao: mat({ tDepth: T(null), uNF: T(new THREE.Vector2()), uP: T(new THREE.Vector2()), uPx: T(new THREE.Vector2()) }, DEPTH + `
        uniform vec2 uPx; float h(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
        void main(){ vec3 p = vp(v); float z = -p.z; if (z > 60.0) { gl_FragColor = vec4(1.0); return; }
          vec3 r = vp(v+vec2(uPx.x,0.0))-p, l = p-vp(v-vec2(uPx.x,0.0)), t = vp(v+vec2(0.0,uPx.y))-p, b = p-vp(v-vec2(0.0,uPx.y));
          vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b));
          float a = h(gl_FragCoord.xy)*6.2832, occ = 0.0, rad = 0.32 + z*0.012;
          for (int i=0;i<${low ? 7 : 12};i++){ float f=(float(i)+0.5)/${low ? "7.0" : "12.0"}; a += 2.39996; vec2 o = vec2(cos(a),sin(a))*rad*f/(uP*z*2.0);
            vec3 q = vp(v+o)-p; float d = length(q); occ += max(0.0, dot(q,n)/(d+0.001)-0.12) * smoothstep(rad*2.2, rad*0.3, d); }
          float k = 1.0 - occ*${low ? "0.25" : "0.146"}*1.5; gl_FragColor = vec4(mix(clamp(k,0.0,1.0),1.0,smoothstep(30.0,60.0,z))); }`),
      aoBlur: mat({ t: T(null), uPx: T(new THREE.Vector2()) }, "uniform sampler2D t; uniform vec2 uPx; void main(){ float s=0.0; for(int x=-1;x<=2;x++) for(int y=-1;y<=2;y++) s+=texture2D(t, v+(vec2(float(x),float(y))-0.5)*uPx).r; gl_FragColor=vec4(s/16.0); }"),
      down: mat({ t: T(null), uPx: T(new THREE.Vector2()) }, "uniform sampler2D t; uniform vec2 uPx; void main(){ vec3 c = vec3(0.0); float n = 0.0; for(int x=0;x<2;x++) for(int y=0;y<2;y++){ vec3 q = clamp(texture2D(t, v+(vec2(float(x),float(y))-0.5)*uPx*2.0).rgb, 0.0, 16.0); float k = 1.0/(1.0+max(q.r,max(q.g,q.b))); c += q*k; n += k; } gl_FragColor=vec4(c/n,1.0); }"),
      blur: mat({ t: T(null), uD: T(new THREE.Vector2()) }, "uniform sampler2D t; uniform vec2 uD; void main(){ vec3 c=texture2D(t,v).rgb*0.227; c+=(texture2D(t,v+uD*1.385).rgb+texture2D(t,v-uD*1.385).rgb)*0.316; c+=(texture2D(t,v+uD*3.231).rgb+texture2D(t,v-uD*3.231).rgb)*0.0703; gl_FragColor=vec4(c,1.0); }"),
      bright: mat({ t: T(null), tDepth: T(null), uSun: T(new THREE.Vector3()), uE: T(1) }, `uniform sampler2D t, tDepth; uniform vec3 uSun; uniform float uE;
        void main(){ vec3 c = texture2D(t,v).rgb*uE; float l = max(c.r,max(c.g,c.b)); vec3 b = c*smoothstep(1.25,3.2,l);
          float s = 0.0; vec2 d = (uSun.xy-v)*0.055; vec2 p = v; for(int i=0;i<16;i++){ p += d; s += step(0.99999, texture2D(tDepth,p).r)*(1.0-float(i)/16.0); }
          float r = length((uSun.xy-v)*vec2(1.6,1.0)); gl_FragColor = vec4(b + vec3(1.0,0.82,0.6)*s*0.016*uSun.z*smoothstep(1.1,0.0,r), 1.0); }`),
      out: mat({ t: T(null), tDepth: T(null), tAO: T(null), tBlur: T(null), tB1: T(null), tB2: T(null), uNF: T(new THREE.Vector2()), uP: T(new THREE.Vector2()), uE: T(1), uFocus: T(3), uDof: T(0), uLens: T(0), uTime: T(0), uFx: T(0), uCold: T(0), uLamp: T(new THREE.Vector4()), uBeam: T(new THREE.Vector3()), uUp: T(new THREE.Vector3()), uHaze: T(0.4), uGlare: T(new THREE.Vector3()) }, DEPTH + `
        uniform vec3 uGlare; varying vec3 vSun;
        uniform sampler2D t, tAO, tBlur, tB1, tB2; uniform float uE, uFocus, uDof, uLens, uTime, uFx, uCold, uHaze; uniform vec4 uLamp; uniform vec3 uBeam, uUp;
        // The far light: two beams turning round a lamp (uLamp: where it is as the camera sees it, and how strong). First what they fall on, then the shafts in the air.
        vec3 lamp(vec3 c, float z){ vec3 P = vp(v); float R = length(P); vec3 d = P/R, q = P-uLamp.xyz, warm = vec3(1.0,0.8,0.52); float air = step(uNF.y*0.97, z), r = length(q), h = dot(q,uUp); vec3 fl = q-uUp*h; float fr = length(fl)+0.001;
          float ang = length(fl/fr*sign(dot(fl,uBeam))-uBeam), el = h/fr, fan = smoothstep(0.17,0.015,ang)*smoothstep(-1.15,-0.42,el)*smoothstep(0.1,-0.03,el)*smoothstep(1.2,3.0,fr);
          vec3 dx = dFdx(P), dy = dFdy(P), n = cross(dx,dy); float nl = length(n), face = nl > 0.0 ? abs(dot(n/nl, q/r)) : 0.5; c += (c*24.0+0.02)*warm*fan*(1.0-air)*(0.35+0.65*face)*uLamp.w*exp(-r*0.012*(1.0+uHaze*3.0))*2.2/(1.0+r*0.045);
          c += c*warm*uLamp.w*(1.0-air)*3.0/(1.0+r*r*0.9); // the fire itself, on the stones around it
          if (air > 0.5) R = 1.0e4; float s = 0.0; for (int i=0;i<2;i++){ vec3 b = i == 0 ? uBeam : -uBeam; float bd = dot(b,d), Ld = dot(uLamp.xyz,d), Lb = dot(uLamp.xyz,b), den = max(1.0-bd*bd, 0.004), a = max(((Ld-bd*Lb)/den)*bd-Lb, 0.0), k = clamp(Ld+a*bd, 0.0, R); a = max(k*bd-Lb, 0.0);
            float w = 0.09+a*0.042, D = length(d*k-uLamp.xyz-b*a)/w; s += exp(-D*D*1.6)*exp(-a*(0.018+uHaze*0.06))/((0.5+a*0.3)*max(sqrt(den),0.2))*smoothstep(0.25,0.8,a); }
          return c + warm*s*uLamp.w*(0.05+uHaze*0.3); }
        vec3 aces(vec3 c){ c*=uE/0.6; c = mat3(0.59719,0.076,0.0284,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*c; c = (c*(c+0.0245786)-0.000090537)/(c*(0.983729*c+0.4329510)+0.238081);
          c = mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*c; return clamp(c,0.0,1.0); }
        void main(){ float z = vz(v); vec2 k = v-0.5; vec3 c = texture2D(t,v).rgb;
          if (uFx > 0.001) { float o = dot(k,k)*0.014*uFx; c.r = texture2D(t,v+k*o).r; c.b = texture2D(t,v-k*o).b; } c = clamp(c, 0.0, 16.0); // one stray glint must not smear into its neighbours
          if (uLamp.w > 0.004) c = lamp(c, z);
          float coc = max(clamp((z-uFocus*mix(2.2,1.3,uLens))/mix(uFocus*9.0+4.0, uFocus*2.6+0.6, uLens),0.0,1.0), uLens*smoothstep(0.72,0.4,z/uFocus))*uDof*(1.0-0.75*smoothstep(300.0,420.0,z))*smoothstep(0.35,0.95,texture2D(t,v).a); c = mix(c, texture2D(tBlur,v).rgb, coc);
          float a = texture2D(tAO,v).r; c *= mix(vec3(a), vec3(a*0.75+0.25,a*0.88+0.12,1.0*a*0.5+0.5), 0.35);
          c += (texture2D(tB1,v).rgb*0.55 + texture2D(tB2,v).rgb*0.7)/uE;
          if (vSun.r > 0.001) { vec2 d = (v-uGlare.xy)*2.0*uP; float r2 = dot(d,d), r = sqrt(r2), an = atan(d.y,d.x); // the sun is too bright for any eye: light spills round it, wide and faint, with a thin star close in
            float ray = pow(abs(cos(an*3.0+0.35)),90.0)*0.55 + pow(abs(cos(an*3.0+0.35+0.5236)),140.0)*0.25; c += vSun*(0.34/(1.0+pow(r*38.0,2.4)) + 0.03*exp(-r*8.0) + 0.006*exp(-r*2.6) + 0.085*ray*exp(-r*9.0)*smoothstep(0.0,0.03,r)); }
          c = aces(c); float l = dot(c,vec3(0.2126,0.7152,0.0722)); c = mix(c, c*vec3(0.94,0.99,1.08), (1.0-l)*0.55); c = mix(vec3(l), c, 1.07-uCold*0.35); c = mix(c, c*c*(3.0-2.0*c), 0.22);
          c *= 1.0 - dot(k,k)*(0.55+uFx*0.7); vec3 s = mix(c*12.92, 1.055*pow(max(c,vec3(0.0)),vec3(0.41666))-0.055, step(0.0031308,c));
          s += (fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.0, vec2(12.9898,78.233)))*43758.5453)-0.5)*0.022; gl_FragColor = vec4(s,1.0); }`,
        // How much of the sun shows is looked up here, three times a picture instead of once for every pixel: open sky around its middle, and how bright the cloud in front of it leaves it.
        `uniform sampler2D t, tDepth; uniform vec3 uGlare; uniform vec2 uP; varying vec2 v; varying vec3 vSun;
        void main(){ v = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.0,1.0); vSun = vec3(0.0); if (uGlare.z < 0.001) return;
          for (int i=0;i<20;i++){ float f = sqrt((float(i)+0.5)/20.0)*0.0105, a = float(i)*2.39996; vec2 q = uGlare.xy+vec2(cos(a),sin(a))*f/(2.0*uP); if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue; if (texture2D(tDepth,q).r > 0.99999) vSun += clamp(texture2D(t,q).rgb, 0.0, 14.0); }
          vSun *= uGlare.z/20.0; vSun *= smoothstep(1.2, 6.0, max(vSun.r,max(vSun.g,vSun.b))); }`),
    };
    function size(w, h) {
      [main, ao, ao2, q1, q2, b1, b2, c1, c2].forEach(r => r && r.dispose()); W = w; H = h; const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      main = new THREE.WebGLMultisampleRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: depth, stencilBuffer: false }); main.samples = low ? 2 : 4;
      ao = rt(w / 2, h / 2); ao2 = rt(w / 2, h / 2); q1 = rt(w / 4, h / 4); q2 = rt(w / 4, h / 4); b1 = rt(w / 4, h / 4); b2 = rt(w / 4, h / 4); c1 = rt(w / 12, h / 12); c2 = rt(w / 12, h / 12);
    }
    const pass = (m, u, to) => { for (const k in u) { const q = m.uniforms[k].value; if (q && q.isVector2 && Array.isArray(u[k])) q.set(u[k][0], u[k][1]); else m.uniforms[k].value = u[k]; } quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); };
    const sunN = new THREE.Vector3(), lampV = new THREE.Vector4(), beamV = new THREE.Vector3(), upV = new THREE.Vector3(), glareV = new THREE.Vector3(), p3 = new THREE.Vector3();
    return {
      size, ao: true,
      render(scene, camera, o) {
        const e = renderer.toneMappingExposure, nf = [camera.near, camera.far], ty = Math.tan(camera.fov * Math.PI / 360), P = [ty * camera.aspect, ty], D = main.depthTexture, sh = renderer.shadowMap.autoUpdate;
        renderer.setRenderTarget(main); renderer.render(scene, camera); renderer.shadowMap.autoUpdate = false;
        if (this.ao) { pass(M.ao, { tDepth: D, uNF: nf, uP: P, uPx: [1 / W, 1 / H] }, ao); pass(M.aoBlur, { t: ao.texture, uPx: [2 / W, 2 / H] }, ao2); } else if (!this.white) { renderer.setRenderTarget(ao2); renderer.setClearColor(0xffffff, 1); renderer.clear(); }
        pass(M.down, { t: main.texture, uPx: [1 / W, 1 / H] }, q1);
        sunN.copy(o.sun).multiplyScalar(200).add(camera.position).project(camera); const on = sunN.z < 1 && Math.abs(sunN.x) < 1.6 && Math.abs(sunN.y) < 1.6 ? o.shafts : 0; sunN.set(sunN.x * 0.5 + 0.5, sunN.y * 0.5 + 0.5, on);
        pass(M.bright, { t: q1.texture, tDepth: D, uSun: sunN, uE: e }, b1);
        for (let i = 1; i < 3; i++) { pass(M.blur, { t: b1.texture, uD: [4 * i / W, 0] }, b2); pass(M.blur, { t: b2.texture, uD: [0, 4 * i / H] }, b1); }
        pass(M.blur, { t: b1.texture, uD: [12 / W, 0] }, c1); for (let i = 0; i < 2; i++) { pass(M.blur, { t: c1.texture, uD: [0, 12 / H] }, c2); pass(M.blur, { t: c2.texture, uD: [14 / W, 0] }, c1); }
        const l = o.lamp; if (l && l.k > 0.004) { const m = camera.matrixWorldInverse; p3.set(l.x, l.y, l.z).applyMatrix4(m); lampV.set(p3.x, p3.y, p3.z, l.k / e); beamV.set(Math.sin(l.yaw), 0, Math.cos(l.yaw)).transformDirection(m); upV.set(0, 1, 0).transformDirection(m); } else lampV.w = 0;
        if (o.dof > 0.01) { pass(M.blur, { t: q1.texture, uD: [3 / W, 0] }, q2); pass(M.blur, { t: q2.texture, uD: [0, 3 / H] }, q1); }
        pass(M.out, { t: main.texture, tDepth: D, tAO: ao2.texture, tBlur: q1.texture, tB1: b1.texture, tB2: c1.texture, uNF: nf, uP: P, uE: e, uFocus: o.focus, uDof: o.dof, uLens: o.lens || 0, uTime: o.time % 10, uFx: o.fx, uCold: o.cold, uLamp: lampV, uBeam: beamV, uUp: upV, uHaze: o.haze || 0, uGlare: glareV.set(sunN.x, sunN.y, sunN.z > 0 ? 1 : 0) }, null); renderer.shadowMap.autoUpdate = sh;
      },
    };
  };
})();
