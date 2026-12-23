/* Draws the whole colony in a few batches. Each penguin still has its own skeleton of joints; only its shapes are drawn together with everyone else's.
 * Those far away, or behind the camera with only a shadow or a reflection to show, get a light version of each shape. (window.FrostCrowd) */
(function () {
  "use strict";
  window.FrostCrowd = function (o) { // { scene, camera, low, blobGeo, blobMat }
    const FP = window.FrostPenguin, MAX = 64, bins = new Map(), coat = FP.feather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 })), wool = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    function bin(name, lo) {
      const k = name + (lo ? "~" : ""), had = bins.get(k); if (had) return had;
      const cloth = name === "scarf" || name === "end", plain = name === "blob" || name === "glint", g = name === "blob" ? o.blobGeo : name === "glint" ? FP.glintGeo : FP.shape(name, lo), im = new THREE.InstancedMesh(g, name === "blob" ? o.blobMat : name === "glint" ? FP.shine : cloth ? wool : coat, name === "foot" || name === "glint" ? MAX * 2 : MAX);
      im.frustumCulled = false; im.castShadow = im.receiveShadow = !plain; im.matrixAutoUpdate = false; im.instanceMatrix.usage = THREE.DynamicDrawUsage; if (cloth) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); o.scene.add(im);
      const b = { im, m: im.instanceMatrix, c: im.instanceColor, n: 0 }; bins.set(k, b); return b;
    }
    // Necks bend, so they are not copies of one shape. They are laid end to end in one mesh instead, already in place.
    function necks(chick) {
      const one = FP.neckGeo(chick), n = one.attributes.position.count, ix = one.index.array, g = new THREE.BufferGeometry(), fill = k => { const a = one.attributes[k], q = new Float32Array(a.array.length * MAX); for (let i = 0; i < MAX; i++) q.set(a.array, i * a.array.length); g.setAttribute(k, new THREE.BufferAttribute(q, a.itemSize)); };
      ["color", "aShine", "aW"].forEach(fill); for (const k of ["position", "normal"]) { const a = new THREE.BufferAttribute(new Float32Array(n * 3 * MAX), 3); a.usage = THREE.DynamicDrawUsage; g.setAttribute(k, a); }
      const I = new Uint16Array(ix.length * MAX); for (let i = 0; i < MAX; i++) for (let k = 0; k < ix.length; k++) I[i * ix.length + k] = ix[k] + i * n; g.setIndex(new THREE.BufferAttribute(I, 1)); g.setAttribute("aObj", new THREE.BufferAttribute(new Float32Array(n * 3 * MAX), 3)); one.dispose();
      const mt = FP.feather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 })); mt.defines.NECKS = 1; const mesh = new THREE.Mesh(g, mt); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; o.scene.add(mesh);
      return { mesh, g, n, len: ix.length, k: 0, rest: false };
    }
    const long = { a: necks(false), c: necks(true) };
    function neck(m) {
      const L = m.chick ? long.c : long.a, S = m.neck.geometry.attributes, p = S.position.array, q = S.normal.array, P = L.g.attributes.position.array, N = L.g.attributes.normal.array, e = m.neck.matrixWorld.elements, at = L.k * L.n * 3;
      if (!L.rest) { L.rest = true; const r = L.g.attributes.aObj; for (let i = 0; i < MAX; i++) r.array.set(p, i * L.n * 3); r.needsUpdate = true; } // the pattern of the feathers stays with the skin
      for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2], a = q[i], b = q[i + 1], c = q[i + 2], k = at + i; P[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; N[k] = e[0] * a + e[4] * b + e[8] * c; N[k + 1] = e[1] * a + e[5] * b + e[9] * c; N[k + 2] = e[2] * a + e[6] * b + e[10] * c; }
      L.k++;
    }
    function put(b, mesh, color) { const i = b.n++; b.m.array.set(mesh.matrixWorld.elements, i * 16); if (b.c && color) { b.c.array[i * 3] = color.r; b.c.array[i * 3 + 1] = color.g; b.c.array[i * 3 + 2] = color.b; } }
    const view = new THREE.Frustum(), vm = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 0.7), around = new THREE.Sphere(new THREE.Vector3(), 4.5); // around: from how far outside the picture a long shadow or a reflection still reaches in
    const api = { MAX, bins, long, fine: 0, off: false, update(models) {
      const cam = o.camera, zoom = Math.tan(cam.fov * Math.PI / 360), LIM = o.low ? 2.4 : 4.2; cam.updateMatrixWorld(); view.setFromProjectionMatrix(vm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()));
      for (const b of bins.values()) b.n = 0; long.a.k = long.c.k = 0; api.fine = 0; let count = 0;
      for (const m of models) {
        const alone = api.off || !m.root.visible || (m.twin && m.twin.root.visible) || count >= MAX; // someone looking at its own reflection is drawn by itself, so the mirror can leave it out
        if (m.alone !== alone) { m.alone = alone; for (const q of m.parts) q.o.layers.mask = alone ? 1 : 0; m.neck.layers.mask = m.blob.layers.mask = alone ? 1 : 0; if (m.glint) m.glint.children.forEach(g => { g.layers.mask = alone ? 1 : 0; }); }
        if (alone) continue; ball.center.copy(m.root.position); ball.center.y += 0.3; around.center.copy(ball.center); if (!view.intersectsSphere(around)) { m.fine = false; continue; } count++; m.root.updateMatrixWorld();
        m.fine = cam.position.distanceTo(ball.center) * zoom < LIM * (m.fine ? 1.08 : 1) && view.intersectsSphere(ball); if (m.fine) api.fine++;
        for (const q of m.parts) if (q.o.visible) put(bin(q.name, !m.fine), q.o, q.color);
        if (m.blob.visible) put(bin("blob"), m.blob); if (m.glint && m.glint.visible) for (const g of m.glint.children) put(bin("glint"), g); neck(m);
      }
      for (const b of bins.values()) { b.im.count = b.n; b.im.visible = b.n > 0; if (b.n) { b.m.updateRange.count = b.n * 16; b.m.needsUpdate = true; if (b.c) { b.c.updateRange.count = b.n * 3; b.c.needsUpdate = true; } } }
      for (const L of [long.a, long.c]) { L.mesh.visible = L.k > 0; L.g.setDrawRange(0, L.k * L.len); for (const k of ["position", "normal"]) { const a = L.g.attributes[k]; a.updateRange.count = L.k * L.n * 3; a.needsUpdate = true; } }
    } };
    return api;
  };
})();
