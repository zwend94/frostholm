/* Snow that settles: one number says how deep it lies, and every material wrapped here turns white from the top down.
 * The same wrapper gives plain colours some grain. Inside the station stays dry. (window.FrostSnow) */
(function () {
  "use strict";
  const U = { uLying: { value: 0.2 }, uDry: { value: new THREE.Vector4(1e4, 1e4, 1e4, 1e4) } }, NOISE = "float sh(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); } float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(sh(i),sh(i+vec2(1,0)),f.x), mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x), f.y); }\n";
  const GRAIN = { // q: position on the face, vSO/vSL: object space
    wood: "float g1 = sn(q*vec2(5.0,70.0)+3.0), g2 = sn(q*vec2(1.5,14.0)); diffuseColor.rgb *= 0.55 + g1*0.45 + g2*0.4; roughnessFactor = 0.6 + g1*0.3;",
    metal: "float g1 = sn(q*vec2(60.0,9.0)), g2 = sn(q*4.0+7.0)*0.65 + sn(q*17.0)*0.35; diffuseColor.rgb *= 0.8 + g1*0.18 + g2*0.2; float ru = smoothstep(0.62,0.78,g2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17,0.066,0.026)*(0.6+g1*0.8), ru*0.8); roughnessFactor = mix(roughnessFactor*(0.8+g1*0.4), 0.95, ru); metalnessFactor *= 1.0-ru;",
    stone: "float g1 = sn(q*9.0), g2 = sn(q*38.0); diffuseColor.rgb *= 0.62 + g1*0.45 + g2*0.35;",
    paint: "float g1 = sn(q*6.0), g2 = sn(q*vec2(45.0,3.0)); diffuseColor.rgb *= 0.86 + g1*0.16 + g2*0.06;",
    none: "",
  };
  function wrap(mat, grain, extra) {
    const prev = mat.onBeforeCompile, tag = (mat.customProgramCacheKey ? mat.customProgramCacheKey() : "").length, code = extra || GRAIN[grain || "none"];
    mat.onBeforeCompile = (s, r) => {
      if (prev) prev.call(mat, s, r); Object.assign(s.uniforms, U);
      s.vertexShader = "varying vec3 vSW, vSN, vSO, vSL;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n { vec4 sw = vec4(transformed, 1.0); vec3 nn0 = objectNormal; vSO = transformed; vSL = objectNormal;\n#ifdef USE_INSTANCING\n sw = instanceMatrix * sw; nn0 = mat3(instanceMatrix) * nn0;\n#endif\n vSW = (modelMatrix * sw).xyz; vSN = normalize(mat3(modelMatrix) * nn0); }");
      s.fragmentShader = "uniform float uLying; uniform vec4 uDry; varying vec3 vSW, vSN, vSO, vSL;\n" + NOISE + s.fragmentShader.replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n { vec3 al = abs(vSL); vec2 q = al.y > 0.6 ? vSO.xz : al.x > al.z ? vSO.yz : vSO.yx; vec3 sT = vec3(0.0); " + code + "\n vec2 sp = vSW.xz + vSW.y*0.35; float n = sn(sp*5.0)*0.6 + sn(sp*19.0)*0.4, dry = step(uDry.x, vSW.x)*step(vSW.x, uDry.z)*step(uDry.y, vSW.z)*step(vSW.z, uDry.w)*step(vSW.y, 1.7); float sk = smoothstep(0.0, 0.3, normalize(vSN).y - mix(1.12, 0.42, uLying) + (n-0.5)*0.45) * smoothstep(0.02, 0.12, uLying) * (1.0-dry); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52,0.58,0.655)*(0.9+0.16*n), sk); roughnessFactor = mix(roughnessFactor, 0.82, sk); metalnessFactor *= 1.0-sk; vST = sT*(1.0-sk); }")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(vST, 0.0)).xyz);").replace("void main() {", "vec3 vST;\nvoid main() { vST = vec3(0.0);");
    };
    mat.customProgramCacheKey = () => "snow-" + (grain || "none") + "-" + tag + "-" + code.length; mat.needsUpdate = true; return mat;
  }
  window.FrostSnow = { wrap, U, NOISE };
})();
