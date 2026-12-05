import * as THREE from 'three';
import { paintTex, clamp, lerp } from './util.js';

/**
 * Efectos visuales: tormenta (relámpagos + lluvia), polvo en el aire, velas,
 * haz de la linterna y la mano con la linterna en primera persona.
 */
export function createFx(game) {
  const { scene, cam, W } = game, q = game.quality;
  const fx = { t: 0, nextBolt: 6 + Math.random() * 8, bolt: 0, boltI: 0, thunderAt: -1, rainOn: false };

  /* ---------- lluvia (solo cuando estás afuera) ---------- */
  const N = [260, 600, 1100][q] ?? 600, AREA = 26, H = 14;
  const rp = new Float32Array(N * 6), rs = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = (Math.random() - .5) * AREA, y = Math.random() * H, z = (Math.random() - .5) * AREA; rp.set([x, y, z, x + .03, y - .45, z + .02], i * 6); rs[i] = 13 + Math.random() * 5; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x8fa3c0, transparent: true, opacity: .32, depthWrite: false }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);

  /* ---------- polvo flotante (calidad media/alta) ---------- */
  let dust = null;
  if (q >= 1) {
    const DN = q >= 2 ? 420 : 220, dp = new Float32Array(DN * 3);
    for (let i = 0; i < DN * 3; i++) dp[i] = (Math.random() - .5) * 8;
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    // mota redonda y difusa (sin textura, los puntos se ven como cuadrados duros)
    const mc = document.createElement('canvas'); mc.width = mc.height = 32; const mx = mc.getContext('2d'), mg = mx.createRadialGradient(16, 16, 0, 16, 16, 16);
    mg.addColorStop(0, 'rgba(255,255,255,1)'); mg.addColorStop(.4, 'rgba(255,255,255,.45)'); mg.addColorStop(1, 'rgba(255,255,255,0)'); mx.fillStyle = mg; mx.fillRect(0, 0, 32, 32);
    const mt = new THREE.CanvasTexture(mc);
    dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xbfae94, map: mt, size: .02, transparent: true, opacity: .5, depthWrite: false, sizeAttenuation: true }));
    dust.frustumCulled = false; scene.add(dust);
  }

  /* ---------- haz volumétrico de la linterna ---------- */
  let beam = null;
  if (q >= 1) {
    const bt = paintTex('beam'); const cg = new THREE.ConeGeometry(2.2, 8, 24, 1, true); cg.translate(0, -4, 0); cg.rotateX(Math.PI / 2);
    beam = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: bt, color: 0xfff0cc, transparent: true, opacity: .04, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.set(.12, -.1, -.25); beam.renderOrder = 2; cam.add(beam);
  }

  /* ---------- mano + linterna (vista en primera persona) ---------- */
  // sombreado "horneado" en colores de vértice: la linterna (pegada a la cámara) no quema la mano
  // Se dibuja al final de la lista transparente tras limpiar la profundidad: nunca atraviesa paredes
  // y sus piezas se ocultan bien entre sí (dedos delante/detrás de la linterna).
  const vm = new THREE.Group(); cam.add(vm);
  let tgt = vm; // grupo al que se añaden las piezas (mano derecha / izquierda)
  const vmMats = [];
  const L = (c) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false }); m.userData.base = new THREE.Color(c); vmMats.push(m); return m; };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), UPV = V3(0, 1, 0);
  const metal = L(0x2a2c32), dark = L(0x18191c), chrome = L(0x8e9197), rubber = L(0x131313), skin = L(0xc29178), nail = L(0xd9ae9c), cloth = L(0x2b2722), cuffM = L(0x3a342c);
  // cilindro a lo largo del eje de la linterna (-z = delante)
  const cyl = (rF, rB, zF, zB, m, rs = 28) => { const me = new THREE.Mesh(new THREE.CylinderGeometry(rF, rB, zB - zF, rs), m); me.rotation.x = -Math.PI / 2; me.position.z = (zF + zB) / 2; tgt.add(me); return me; };
  // cápsula entre dos puntos (falanges, antebrazo)
  const seg = (a, b, r, m, rb = r) => { const d = b.clone().sub(a), len = d.length(), g = new THREE.CapsuleGeometry(r, len, 5, 14);
    if (rb !== r) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getY(i) / len + .5, s = 1 + (rb / r - 1) * Math.min(1, Math.max(0, t)); P.setX(i, P.getX(i) * s); P.setZ(i, P.getZ(i) * s); } g.computeVertexNormals(); }
    const me = new THREE.Mesh(g, m); me.position.copy(a).add(b).multiplyScalar(.5); me.quaternion.setFromUnitVectors(UPV, d.normalize()); tgt.add(me); return me; };
  const blob = (p, r, m, sc = [1, 1, 1], rot = [0, 0, 0]) => { const me = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m); me.position.copy(p); me.scale.set(...sc); me.rotation.set(...rot); tgt.add(me); return me; };
  /* linterna metálica: tapa trasera, cuerpo con anillos de agarre, interruptor de goma, cabezal y bisel cromado */
  cyl(.0262, .0262, .088, .113, metal); cyl(.0262, .0215, .113, .119, metal);
  { const ring = new THREE.Mesh(new THREE.TorusGeometry(.0075, .0017, 8, 18), chrome); ring.position.set(0, -.006, .124); ring.rotation.y = Math.PI / 2; vm.add(ring); }
  cyl(.0236, .0236, -.071, .088, metal);
  for (const z of [-.064, -.057, .05, .057, .064, .071, .078]) cyl(.0247, .0247, z, z + .0035, dark, 24);
  cyl(.0256, .0256, -.079, -.071, chrome);
  cyl(.0348, .0256, -.137, -.079, metal, 32);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, f = new THREE.Mesh(new THREE.BoxGeometry(.0035, .004, .036), dark); f.position.set(Math.cos(a) * .0292, Math.sin(a) * .0292, -.105); f.rotation.z = a; f.rotation.x = Math.atan2(.0092, .058) * -1; vm.add(f); }
  cyl(.0364, .0356, -.148, -.136, chrome, 36);
  blob(V3(0, .0232, -.087), .0075, rubber, [1, .5, 1.35]);
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff3d0, transparent: true }); const lens = new THREE.Mesh(new THREE.CircleGeometry(.031, 24), lensMat); lens.position.z = -.1485; lens.rotation.y = Math.PI; vm.add(lens);
  /* mano derecha en puño: palma a la derecha del cuerpo, dedos sobre el lomo y bajando por la izquierda, pulgar cruzado por fuera */
  const pol = (a, r, z) => V3(Math.cos(a * Math.PI / 180) * r, Math.sin(a * Math.PI / 180) * r, z);
  const fingers = [ // z, grosor, ángulos de articulaciones, radios
    [-.034, .0094, [28, 98, 158, 204], [.037, .0338, .0335, .031]],
    [-.0125, .0098, [30, 100, 160, 207], [.0375, .034, .0338, .0315]],
    [.0085, .0093, [29, 97, 155, 199], [.037, .0336, .0334, .031]],
    [.0285, .0082, [26, 90, 145, 186], [.0355, .0328, .0326, .0305]],
  ];
  for (const [z, r, A, R] of fingers) {
    const J = A.map((a, i) => pol(a, R[i], z + (i ? 0 : z * .08)));
    seg(J[0], J[1], r * 1.05, skin, r); seg(J[1], J[2], r * .98, skin, r * .93); seg(J[2], J[3], r * .92, skin, r * .82);
    blob(J[0], r * 1.22, skin, [1.1, 1, 1]);                         // nudillo
    const tip = J[3].clone().lerp(J[2], .32), out = tip.clone().setZ(0).normalize();
    blob(tip.add(out.multiplyScalar(r * .78)), r * .62, nail, [1, .38, 1.15], [0, 0, Math.atan2(tip.y, tip.x) + Math.PI / 2]);
  }
  // dorso y palma (placa redondeada a la derecha) + eminencia tenar
  blob(V3(.043, -.006, -.002), .05, skin, [.3, .82, 1.05], [0, 0, -.18]);
  blob(V3(.03, -.036, -.032), .022, skin, [.85, .9, 1.1]);
  // tendones del dorso: leves relieves hacia cada nudillo
  for (const [z] of fingers) seg(V3(.0565, -.03, z * .5), pol(28, .045, z), .0042, skin);
  // pulgar: base bajo la linterna, cruza por fuera sobre índice y corazón
  const T = [V3(.026, -.04, -.04), V3(-.006, -.052, -.046), V3(-.042, -.036, -.04), V3(-.056, -.004, -.03)];
  seg(T[0], T[1], .0125, skin, .0115); seg(T[1], T[2], .0112, skin, .0105); seg(T[2], T[3], .0102, skin, .0094);
  { const tp = T[3].clone().lerp(T[2], .25); blob(tp.add(V3(-.0085, .002, 0)), .0068, nail, [.38, 1, 1.2]); }
  // muñeca, antebrazo y manga con puño
  seg(V3(.046, -.05, .004), V3(.07, -.1, .055), .0215, skin, .025);
  seg(V3(.072, -.104, .06), V3(.12, -.22, .25), .045, cloth, .056);
  { const c = seg(V3(.066, -.092, .05), V3(.075, -.112, .07), .049, cuffM); c.scale.set(1, .5, 1); }
  /* mano izquierda (aparece al llevar un objeto): palma arriba, dedos que rodean la base, pulgar por fuera */
  const lh = new THREE.Group(); cam.add(lh); lh.visible = false; tgt = lh;
  blob(V3(0, 0, 0), .046, skin, [1, .34, 1.12]);
  blob(V3(-.03, -.004, .02), .02, skin, [.9, .7, 1.2]); // eminencia del pulgar
  [[-.027, .0088], [-.009, .0094], [.009, .0091], [.026, .008]].forEach(([x, r], i) => {
    const z0 = -.046 + Math.abs(i - 1.5) * .004, J = [V3(x, .004, z0), V3(x * 1.05, .02, z0 - .026), V3(x * 1.08, .045, z0 - .036), V3(x * 1.1, .066, z0 - .032)];
    seg(J[0], J[1], r * 1.04, skin, r); seg(J[1], J[2], r * .97, skin, r * .92); seg(J[2], J[3], r * .9, skin, r * .8); blob(J[0], r * 1.2, skin);
    const tip = J[3].clone().lerp(J[2], .3); blob(tip.add(V3(0, 0, r * .75)), r * .6, nail, [1, 1.15, .38]);
  });
  { const T = [V3(-.04, .002, -.004), V3(-.06, .022, -.028), V3(-.062, .044, -.044)]; seg(T[0], T[1], .0118, skin, .011); seg(T[1], T[2], .0105, skin, .0095); blob(T[2].clone().add(V3(.004, .004, .006)), .0066, nail, [1, 1.1, .4]); }
  seg(V3(.004, -.008, .04), V3(.02, -.055, .16), .021, skin, .025);
  seg(V3(.022, -.06, .17), V3(.06, -.14, .4), .046, cloth, .056);
  { const c = seg(V3(.016, -.045, .14), V3(.026, -.065, .175), .05, cuffM); c.scale.set(1, .5, 1); }
  tgt = vm;
  for (const g of [vm, lh]) g.traverse(o => { if (o.isMesh) { o.renderOrder = 1000; o.frustumCulled = false; } });
  for (const grp of [vm, lh]) {
    grp.updateMatrixWorld(true); const inv = grp.matrixWorld.clone().invert(), rel = new THREE.Matrix4(), nm = new THREE.Matrix3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    const Ld = new THREE.Vector3(-.5, .75, .45).normalize(), Lb = new THREE.Vector3(.6, -.2, -.7).normalize(), Lr = new THREE.Vector3(-.2, .1, 1).normalize();
    const parts = new Map();
    for (const o of [...grp.children]) {
      if (!o.isMesh || !o.material.userData.base) continue; let g = o.geometry; const c = o.material.userData.base, isSkin = o.material === skin || o.material === nail;
      rel.multiplyMatrices(inv, o.matrixWorld); g = g.index ? g.toNonIndexed() : g.clone(); g.applyMatrix4(rel);
      const N = g.attributes.normal, P = g.attributes.position, cnt = N.count, col = new Float32Array(cnt * 3);
      for (let i = 0; i < cnt; i++) {
        n.fromBufferAttribute(N, i).normalize(); p.fromBufferAttribute(P, i);
        let k = .2 + .62 * Math.max(0, n.dot(Ld)) + .22 * Math.max(0, n.dot(Lb)) + .12 * Math.pow(1 - Math.abs(n.dot(Lr)), 3);
        if (isSkin) { const ax = Math.hypot(p.x, p.y); if (ax < .036 && p.z > -.06 && p.z < .045) k *= .55 + .45 * Math.max(0, (ax - .024) / .012); } // oclusión junto al cuerpo
        const warm = isSkin ? 1 + .12 * Math.max(0, -n.dot(Ld)) : 1; // sombras de la piel algo más rojizas
        col[i * 3] = c.r * k * warm; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k / warm;
      }
      const list = parts.get(o.material) || parts.set(o.material, []).get(o.material); list.push([P.array, col]);
      grp.remove(o); o.geometry.dispose();
    }
    for (const [m, list] of parts) { // una malla por material
      let n3 = 0; for (const [a] of list) n3 += a.length; const pos = new Float32Array(n3), col = new Float32Array(n3); let off = 0;
      for (const [a, c] of list) { pos.set(a, off); col.set(c, off); off += a.length; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const me = new THREE.Mesh(g, m); me.renderOrder = 1000; me.frustumCulled = false; grp.add(me);
    }
  }
  { // limpia la profundidad justo antes de la mano (después de toda la escena, incluidos los transparentes)
    const clr = new THREE.Mesh(new THREE.PlaneGeometry(.001, .001), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    clr.renderOrder = 999; clr.frustumCulled = false; clr.position.z = -.2; clr.onBeforeRender = (r) => r.clearDepth(); vm.add(clr);
  }
  lens.renderOrder = 1001; fx.vm = vm;
  vm.scale.setScalar(.9);
  const base = new THREE.Vector3(.22, -.21, -.38); vm.position.copy(base);
  let swayX = 0, swayY = 0;
  const lBase = new THREE.Vector3(-.2, -.25, -.4); lh.position.copy(lBase); lh.scale.setScalar(.9);
  let held = null, heldG = null, lUp = 0;
  const heldMats = [];
  /** objeto en la mano izquierda: copia de sus mallas que se dibuja con la mano (encima de todo, sin sombra) */
  fx.holding = () => held;
  fx.hold = (it) => {
    if (heldG) { lh.remove(heldG); heldG = null; heldMats.forEach(m => m.dispose()); heldMats.length = 0; }
    held = it; if (!it) return;
    const g = new THREE.Group(), src = it.g; src.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(src.matrixWorld).invert();
    src.traverse(o => {
      if (!o.isMesh) return;
      const mm = (Array.isArray(o.material) ? o.material : [o.material]).map(m => { const c = m.clone(); c.transparent = true; c.depthWrite = true; c.fog = false; if (c.emissive) { c.emissive.setRGB(.2, .18, .15); c.emissiveMap = c.map || null; } heldMats.push(c); return c; });
      const me = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? mm : mm[0]); me.matrixAutoUpdate = false; me.matrix.multiplyMatrices(inv, o.matrixWorld); me.renderOrder = 1001; me.frustumCulled = false; me.castShadow = false; me.receiveShadow = false; g.add(me);
    });
    const s = Math.min(1, .2 / it.maxD); g.scale.setScalar(s);
    g.position.set(-it.off.x * s, .012 + (it.size.y / 2 - it.off.y) * s, -.018 - it.off.z * s); g.rotation.y = .4;
    lh.add(g); heldG = g; lUp = 0;
  };

  /* ---------- material de las ventanas (relámpagos) ---------- */
  const glass = W.mat.glass, glassBase = new THREE.Color(0x1b2a44), glassHot = new THREE.Color(0xdde8ff);

  fx.update = (dt) => {
    fx.t += dt; const P = game.P, S = game.S, pp = P.pos;
    const outdoor = pp.z < -0.3 || pp.z > 16.3 || pp.x < -0.3 || pp.x > 26.3;
    const reduce = game.settings.reduce;

    /* relámpagos */
    fx.nextBolt -= dt;
    if (fx.nextBolt <= 0) {
      fx.nextBolt = (reduce ? 25 : 9) + Math.random() * 18 - game.phase * 2;
      fx.bolt = .55; fx.boltI = .6 + Math.random() * .4; fx.thunderAt = fx.t + .25 + Math.random() * 1.8;
      fx.boltDist = Math.random();
    }
    let flash = 0;
    if (fx.bolt > 0) {
      fx.bolt -= dt; const k = fx.bolt;
      // doble destello: fuerte, apagón, segundo más débil
      flash = (k > .45 ? 1 : k > .38 ? .1 : k > .25 ? .7 : k > 0 ? k / .25 * .3 : 0) * fx.boltI * (reduce ? .35 : 1);
    }
    if (fx.thunderAt > 0 && fx.t >= fx.thunderAt) { fx.thunderAt = -1; game.audio.thunder(fx.boltDist); }
    game.hemi.intensity = .3 + flash * (outdoor ? 3.2 : 1.1);
    game.hemi.color.setRGB(.19 + flash * .6, .22 + flash * .65, .31 + flash * .7);
    glass.color.copy(glassBase).lerp(glassHot, clamp(flash, 0, 1));
    scene.background.setRGB(.008 + flash * .12, .008 + flash * .13, .012 + flash * .17);

    /* lluvia */
    if (outdoor !== fx.rainOn) { fx.rainOn = outdoor; rain.visible = outdoor; game.audio.setRain(outdoor); }
    if (rain.visible) {
      rain.position.set(pp.x, pp.y, pp.z);
      for (let i = 0; i < N; i++) { const o = i * 6; let y = rp[o + 1] - rs[i] * dt; if (y < 0) y += H; rp[o + 1] = y; rp[o + 4] = y - .45; }
      rg.attributes.position.needsUpdate = true;
    }

    /* polvo: se mantiene alrededor de la cámara */
    if (dust) {
      const a = dust.geometry.attributes.position, d = a.array, c = cam.position;
      dust.position.set(0, 0, 0);
      for (let i = 0; i < d.length; i += 3) {
        d[i] += Math.sin(fx.t * .3 + i) * .002; d[i + 1] -= .0015; d[i + 2] += Math.cos(fx.t * .27 + i) * .002;
        if (d[i] - c.x > 4) d[i] -= 8; else if (d[i] - c.x < -4) d[i] += 8;
        if (d[i + 1] - c.y > 2.5) d[i + 1] -= 5; else if (d[i + 1] - c.y < -2.5) d[i + 1] += 5;
        if (d[i + 2] - c.z > 4) d[i + 2] -= 8; else if (d[i + 2] - c.z < -4) d[i + 2] += 8;
      }
      a.needsUpdate = true; dust.visible = !outdoor;
    }

    /* velas */
    for (const f of W.flames) { const s = f.userData.s, k = .85 + Math.random() * .3; f.scale.set(.07 * s * k, .14 * s * (.9 + Math.random() * .25), 1); }

    /* haz + mano */
    const on = game.flash.intensity > 0;
    if (beam) { beam.visible = on && !P.hidden; beam.material.color.setHex(P.uv ? 0x9955ff : 0xfff0cc); beam.material.opacity = (P.uv ? .06 : .045) * (game.flash.intensity / 120 + .2); }
    vm.visible = !P.hidden && !P.down && !game.ended;
    // mano izquierda con el objeto: sube al cogerlo y se echa atrás al cargar el lanzamiento
    lh.visible = !!held && vm.visible; if (lh.visible) {
      lUp = Math.min(1, lUp + dt * 5); const ch = P.charge || 0, mv2 = Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 3), e = 1 - Math.pow(1 - lUp, 3);
      lh.position.set(lBase.x + swayX - ch * .04 + Math.cos(P.bob + 1) * .01 * mv2, lBase.y - (1 - e) * .25 + ch * .07 + swayY - Math.abs(Math.sin(P.bob)) * .01 * mv2, lBase.z + ch * .13);
      lh.rotation.set(-.15 + swayY * 2 - ch * .7, .25 + swayX * 2, -.08 + ch * .2);
      const lit2 = fx._lit || 1; for (const m of heldMats) if (m.emissive) m.emissive.setRGB(.2 * lit2, .18 * lit2, .15 * lit2);
    }
    lensMat.color.setHex(on ? (P.uv ? 0xb070ff : 0xfff3d0) : 0x222222);
    const lit = clamp((on ? .75 : .38) + flash * 1.4 + (game.fear || 0) * -.1, .25, 1.6); if (Math.abs(lit - (fx._lit || 0)) > .02) { fx._lit = lit; for (const m of vmMats) m.color.setScalar(lit); }
    swayX = lerp(swayX, clamp(-game._lookDX * .0009, -.04, .04), Math.min(1, dt * 8)); swayY = lerp(swayY, clamp(game._lookDY * .0009, -.04, .04), Math.min(1, dt * 8));
    const bob = P.bob, mv = Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 3);
    vm.position.set(base.x + swayX + Math.cos(bob) * .012 * mv, base.y + swayY - Math.abs(Math.sin(bob)) * .012 * mv - P.crouch * .02 - (P.recoil || 0) * .05, base.z + (P.recoil || 0) * .08);
    vm.rotation.set(swayY * 2 + (P.recoil || 0) * .6, swayX * 2, Math.sin(bob * .5) * .03 * mv);
    if (P.recoil) P.recoil = Math.max(0, P.recoil - dt * 2.5);
  };
  fx.dispose = () => { scene.remove(rain); if (dust) scene.remove(dust); if (beam) cam.remove(beam); cam.remove(vm); fx.hold(null); cam.remove(lh); };
  return fx;
}
