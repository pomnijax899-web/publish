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
    dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xbfae94, size: .018, transparent: true, opacity: .55, depthWrite: false, sizeAttenuation: true }));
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
  const vm = new THREE.Group(); cam.add(vm);
  const vmMats = [];
  const L = (c) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, fog: false }); m.userData.base = new THREE.Color(c); vmMats.push(m); return m; };
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.022, .026, .2, 10), L(0x26262a, .15)); body.rotation.x = Math.PI / 2; vm.add(body);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(.036, .026, .06, 12), L(0x3a3a40, .2)); head.rotation.x = Math.PI / 2; head.position.z = -.12; vm.add(head);
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff3d0, depthTest: false }); const lens = new THREE.Mesh(new THREE.CircleGeometry(.031, 14), lensMat); lens.position.z = -.151; lens.rotation.y = Math.PI; vm.add(lens);
  const hand = new THREE.Group(); hand.position.set(.008, -.012, .03); vm.add(hand);
  const skin = L(0xb08a70, .12);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(.07, .055, .09), skin); hand.add(palm);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.016, .02, .05), skin); f.position.set(-.024 + i * .016, .03, -.03); f.rotation.x = -.9; hand.add(f); }
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(.018, .018, .055), skin); thumb.position.set(-.04, .02, -.03); thumb.rotation.y = .5; hand.add(thumb);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .25, 10), L(0x2a2620, .08)); sleeve.rotation.x = Math.PI / 2 - .25; sleeve.position.set(.02, -.04, .17); vm.add(sleeve);
  vm.traverse(o => { if (o.isMesh) { o.renderOrder = 1000; o.frustumCulled = false; } });
  {
    vm.updateMatrixWorld(true); const inv = vm.matrixWorld.clone().invert(), rel = new THREE.Matrix4(), nm = new THREE.Matrix3(), n = new THREE.Vector3();
    const Ld = new THREE.Vector3(-.5, .75, .45).normalize(), Lb = new THREE.Vector3(.6, -.2, -.7).normalize();
    vm.traverse(o => {
      if (!o.isMesh || !o.material.userData.base) return; const g = o.geometry, N = g.attributes.normal, cnt = N.count, col = new Float32Array(cnt * 3), c = o.material.userData.base;
      rel.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(rel);
      for (let i = 0; i < cnt; i++) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); const k = .22 + .6 * Math.max(0, n.dot(Ld)) + .25 * Math.max(0, n.dot(Lb)); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    });
  }
  vm.scale.setScalar(.9);
  const base = new THREE.Vector3(.22, -.21, -.38); vm.position.copy(base);
  let swayX = 0, swayY = 0;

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
    lensMat.color.setHex(on ? (P.uv ? 0xb070ff : 0xfff3d0) : 0x222222);
    const lit = clamp((on ? .75 : .38) + flash * 1.4 + (game.fear || 0) * -.1, .25, 1.6); if (Math.abs(lit - (fx._lit || 0)) > .02) { fx._lit = lit; for (const m of vmMats) m.color.setScalar(lit); }
    swayX = lerp(swayX, clamp(-game._lookDX * .0009, -.04, .04), Math.min(1, dt * 8)); swayY = lerp(swayY, clamp(game._lookDY * .0009, -.04, .04), Math.min(1, dt * 8));
    const bob = P.bob, mv = Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 3);
    vm.position.set(base.x + swayX + Math.cos(bob) * .012 * mv, base.y + swayY - Math.abs(Math.sin(bob)) * .012 * mv - P.crouch * .02 - (P.recoil || 0) * .05, base.z + (P.recoil || 0) * .08);
    vm.rotation.set(swayY * 2 + (P.recoil || 0) * .6, swayX * 2, Math.sin(bob * .5) * .03 * mv);
    if (P.recoil) P.recoil = Math.max(0, P.recoil - dt * 2.5);
  };
  fx.dispose = () => { scene.remove(rain); if (dust) scene.remove(dust); if (beam) cam.remove(beam); cam.remove(vm); };
  return fx;
}
