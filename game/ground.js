/* Light that does not reach the ground. Hollows and the feet of cliffs are darker, and so is the ground where a hut, a rock or a tuft of grass meets it.
 * Worked out once, when the island is made or something is built, so it costs next to nothing to draw. (window.FrostGround) */
(function () {
  "use strict";
  // How much sky each point of the height grid can see (0 none, 1 all of it): the horizon is looked up in eight directions.
  // Worked out for every second point; the ones in between are averages.
  function hollows(hv, VW, VH, R) {
    const out = new Float32Array(VW * VH).fill(1), D = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]], S = [];
    for (const [x, z] of D) S.push([0.34, 0.8, 1.7, 3.4].map(d => { const i = Math.round(x * d * R), j = Math.round(z * d * R); return [i, j, 1 / (Math.hypot(i, j) / R)]; }));
    const M = Math.ceil(3.4 * R) + 1;
    for (let j = 0; j < VH; j += 2) for (let i = 0; i < VW; i += 2) {
      const k = j * VW + i, h = hv[k]; if (h < -0.7) continue; const edge = i < M || j < M || i >= VW - M || j >= VH - M; let s = 0;
      for (const ray of S) { let up = 0; for (const [a, b, f] of ray) { if (edge && (i + a < 0 || j + b < 0 || i + a >= VW || j + b >= VH)) continue; const t = (hv[k + b * VW + a] - h) * f; if (t > up) up = t; } s += up / Math.sqrt(1 + up * up); }
      s /= 8; out[k] = 1 - Math.min(0.85, s * 1.25);
    }
    for (let j = 0; j < VH; j += 2) for (let i = 1; i < VW - 1; i += 2) out[j * VW + i] = (out[j * VW + i - 1] + out[j * VW + i + 1]) / 2;
    for (let j = 1; j < VH - 1; j += 2) for (let i = 0; i < VW; i++) out[j * VW + i] = (out[(j - 1) * VW + i] + out[(j + 1) * VW + i]) / 2;
    return out;
  }
  // A picture of the whole island from above that says how much light things standing on the ground keep from it.
  function contacts(o) { // { W, H, groundAt, low }
    const Q = o.low ? 6 : 8, w = o.W * Q, h = o.H * Q, still = new Float32Array(w * h), px = new Uint8Array(w * h).fill(255), marks = new Map();
    const tex = new THREE.DataTexture(px, w, h, THREE.LuminanceFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], N = 3; // N: rounds of blur, one texel each
    // Draw whatever is near the ground into a small patch, darkest where it touches, then let the edge fade outwards.
    function print(obj) {
      obj.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(obj), pad = 7, x0 = Math.max(0, Math.floor(box.min.x * Q) - pad), z0 = Math.max(0, Math.floor(box.min.z * Q) - pad), x1 = Math.min(w, Math.ceil(box.max.x * Q) + pad), z1 = Math.min(h, Math.ceil(box.max.z * Q) + pad), W = x1 - x0, H = z1 - z0; if (!(W > 0 && H > 0) || W * H > 90000) return null;
      let a = new Float32Array(W * H);
      obj.traverse(m => {
        if (!m.isMesh || m.isInstancedMesh || !m.visible || !m.geometry.attributes.position) return; const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (mt.transparent || !m.castShadow) return;
        const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
        for (let t = 0; t + 2 < n; t += 3) {
          for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(t + k) : t + k).applyMatrix4(m.matrixWorld);
          const cx = (v[0].x + v[1].x + v[2].x) / 3, cz = (v[0].z + v[1].z + v[2].z) / 3, up = Math.min(v[0].y, v[1].y, v[2].y) - o.groundAt(cx, cz), k = Math.max(1 - Math.max(0, up) / 0.55, 0.34 * (1 - Math.max(0, up - 0.5) / 2.2)); if (k <= 0.03 || up < -1.5) continue; // a roof a little way up still keeps some sky away
          const ax = v[0].x * Q - x0, az = v[0].z * Q - z0, bx = v[1].x * Q - x0, bz = v[1].z * Q - z0, ex = v[2].x * Q - x0, ez = v[2].z * Q - z0, area = (bx - ax) * (ez - az) - (bz - az) * (ex - ax);
          const i0 = Math.max(0, Math.floor(Math.min(ax, bx, ex))), i1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, ex))), j0 = Math.max(0, Math.floor(Math.min(az, bz, ez))), j1 = Math.min(H - 1, Math.floor(Math.max(az, bz, ez)));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            if (i1 - i0 > 1 && j1 - j0 > 1 && Math.abs(area) > 1) { const x = i + 0.5, z = j + 0.5, s = area > 0 ? 1 : -1; if (((bx - ax) * (z - az) - (bz - az) * (x - ax)) * s < 0 || ((ex - bx) * (z - bz) - (ez - bz) * (x - bx)) * s < 0 || ((ax - ex) * (z - ez) - (az - ez) * (x - ex)) * s < 0) continue; }
            if (k > a[j * W + i]) a[j * W + i] = k;
          }
        }
      });
      const blur = () => { const b = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const y = j + q, x = i + r; if (y >= 0 && x >= 0 && y < H && x < W) s += a[y * W + x] * (q && r ? 1 : q || r ? 2 : 4); } b[j * W + i] = s / 16; } a = b; };
      blur(); const tight = a.slice(); for (let k = 0; k < N * 3; k++) blur(); for (let k = 0; k < a.length; k++) a[k] = Math.min(0.92, tight[k] * 0.5 + a[k] * 0.62);
      return { x: x0, z: z0, w: W, h: H, a };
    }
    function lay(x0, z0, W, H) { // write the picture again inside this window
      for (let j = z0; j < z0 + H; j++) for (let i = x0; i < x0 + W; i++) { let l = 1 - still[j * w + i]; for (const m of marks.values()) if (i >= m.x && j >= m.z && i < m.x + m.w && j < m.z + m.h) l *= 1 - m.a[(j - m.z) * m.w + i - m.x]; px[j * w + i] = Math.round(l * 255); }
      tex.needsUpdate = true;
    }
    const mix = (i, k) => { still[i] = 1 - (1 - still[i]) * (1 - k); };
    return {
      tex, marks,
      add(key, obj) { const m = print(obj); if (!m) return; marks.set(key, m); lay(m.x, m.z, m.w, m.h); },
      remove(key) { const m = marks.get(key); if (!m) return; marks.delete(key); lay(m.x, m.z, m.w, m.h); },
      dot(x, z, r, k) { const R = r * Q, cx = x * Q, cz = z * Q; for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(h - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(w - 1, cx + R); i++) { const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / R; if (d < 1) mix(j * w + i, k * (1 - d) * (1 - d) * (1 + 2 * d)); } },
      block(x0, z0, x1, z1, r, k) { for (let j = Math.max(0, Math.floor((z0 - r) * Q)); j < Math.min(h, (z1 + r) * Q); j++) for (let i = Math.max(0, Math.floor((x0 - r) * Q)); i < Math.min(w, (x1 + r) * Q); i++) { const x = (i + 0.5) / Q, z = (j + 0.5) / Q, d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) / r; if (d < 1) mix(j * w + i, k * (1 - d) * (1 - d)); } },
      fixed(obj) { const m = print(obj); if (m) for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) mix((j + m.z) * w + i + m.x, m.a[j * m.w + i]); },
      done() { lay(0, 0, w, h); },
    };
  }
  window.FrostGround = { hollows, contacts };
})();
