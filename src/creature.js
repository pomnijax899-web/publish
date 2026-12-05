import * as THREE from 'three';

/**
 * Mishi: gatita dulce → criatura de pesadilla ("El Hambre de Mishi").
 * quality 0 usa Lambert y no añade luces propias (más fluido en móviles).
 */
export function makeCreature(quality = 1) {
  const PBR = quality >= 1;
  const std = (c, o = {}) => PBR ? new THREE.MeshStandardMaterial({ color: c, roughness: .85, ...o }) : new THREE.MeshLambertMaterial({ color: c, emissive: o.emissive || 0x000000, emissiveIntensity: o.emissiveIntensity ?? 1 });
  const root = new THREE.Group();
  const furMat = std(0x8a8a8a), boneMat = std(0xb9b5a0, { roughness: .6 }), pinkMat = std(0xd88a8a);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x66ff88 });
  const redEye = new THREE.MeshBasicMaterial({ color: 0xff1a1a });

  /* ---------- GATITA ---------- */
  const cat = new THREE.Group(); root.add(cat);
  const bodyG = new THREE.Group(); bodyG.position.y = .27; cat.add(bodyG);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), furMat); body.scale.set(.2, .19, .36); bodyG.add(body);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), std(0xb8b2aa)); chest.scale.set(.15, .14, .14); chest.position.set(0, -.02, .25); bodyG.add(chest);
  const head = new THREE.Group(); head.position.set(0, .4, .36); cat.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 12), furMat); skull.scale.set(1, .92, .95); head.add(skull);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(.075, 10, 8), std(0xb8b2aa)); muzzle.scale.set(1.1, .7, .8); muzzle.position.set(0, -.05, .12); head.add(muzzle);
  const ears = [], eyesC = [];
  [-1, 1].forEach(s => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(.065, .15, 4), furMat); ear.position.set(s * .1, .14, -.01); ear.rotation.z = -s * .28; head.add(ear); ears.push(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(.035, .09, 4), pinkMat); inner.position.set(0, -.01, .025); ear.add(inner);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.036, 10, 8), eyeMat); eye.scale.set(1, 1.3, .6); eye.position.set(s * .066, .03, .13); head.add(eye); eyesC.push(eye);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(.012, .05, .01), new THREE.MeshBasicMaterial({ color: 0x050505 })); pupil.position.z = .03; eye.add(pupil);
    for (let k = 0; k < 3; k++) { // bigotes
      const w = new THREE.Mesh(new THREE.CylinderGeometry(.0025, .0025, .2, 3), new THREE.MeshBasicMaterial({ color: 0xdedede })); w.rotation.z = Math.PI / 2 + s * (k - 1) * .18; w.position.set(s * .14, -.05 + (k - 1) * .015, .15); head.add(w);
    }
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.022, 6, 6), pinkMat); nose.position.set(0, -.015, .17); head.add(nose);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0x300000 })); mouth.scale.set(1.2, .1, .5); mouth.position.set(0, -.085, .15); head.add(mouth);
  const fangs = [-1, 1].map(s => { const f = new THREE.Mesh(new THREE.ConeGeometry(.008, .04, 4), boneMat); f.rotation.x = Math.PI; f.position.set(s * .02, -.09, .16); f.visible = false; head.add(f); return f; });
  const tail = []; let tp = bodyG;
  for (let i = 0; i < 5; i++) { const g = new THREE.Group(); g.position.set(0, i ? 0 : .05, i ? -.11 : -.33); const m = new THREE.Mesh(new THREE.CylinderGeometry(.028, .036, .14, 6), furMat); m.rotation.x = Math.PI / 2; m.position.z = -.06; g.add(m); tp.add(g); tail.push({ g, m }); tp = g; }
  const legsC = [];
  [[-.1, .2, 0], [.1, .2, Math.PI], [-.1, -.2, Math.PI], [.1, -.2, 0]].forEach(([x, z, ph]) => {
    const hip = new THREE.Group(); hip.position.set(x, .26, z); cat.add(hip);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(.04, .033, .26, 6), furMat); l.position.y = -.13; hip.add(l);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(.042, 8, 6), std(0xb8b2aa)); paw.scale.set(1, .6, 1.2); paw.position.set(0, -.26, .015); hip.add(paw);
    legsC.push({ hip, ph });
  });
  cat.traverse(o => { if (o.isMesh) o.castShadow = true; });

  /* ---------- MONSTRUO ---------- */
  const mon = new THREE.Group(); mon.visible = false; root.add(mon);
  const hide = std(0x1b1417, { roughness: .5, metalness: .1, emissive: 0x3a0000, emissiveIntensity: .25 });
  const veinMat = new THREE.MeshBasicMaterial({ color: 0x8a0a0a });
  const monBody = new THREE.Group(); mon.add(monBody);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), hide); torso.scale.set(.55, .5, 1.5); torso.position.set(0, 2.3, 0); monBody.add(torso);
  for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.5 - Math.abs(i - 3) * .05, .028, 6, 14, Math.PI), boneMat); r.position.set(0, 2.3, -1.0 + i * .33); r.rotation.set(0, 0, Math.PI); monBody.add(r); }
  // venas brillantes sobre el lomo
  for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .9 + Math.random() * .6, 4), veinMat); v.position.set((Math.random() - .5) * .5, 2.75, -1.2 + i * .3); v.rotation.set(Math.PI / 2 + (Math.random() - .5) * .5, 0, (Math.random() - .5) * 1.2); monBody.add(v); }
  // espinas
  for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(.06, .45 + Math.random() * .3, 5), boneMat); s.position.set(0, 2.8, -1.1 + i * .3); s.rotation.x = -.5; monBody.add(s); }
  const mh = new THREE.Group(); mh.position.set(0, 2.55, 1.6); monBody.add(mh);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(.62, 20, 16), hide); cranium.scale.set(1, .8, 1.15); cranium.position.y = .2; mh.add(cranium);
  [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.ConeGeometry(.22, .8, 5), hide); e.position.set(s * .5, .85, -.1); e.rotation.z = -s * .5; mh.add(e); });
  const eyes = [];
  [[-.3, .45, .5], [.3, .45, .5], [-.5, .25, .35], [.5, .25, .35], [-.12, .75, .35], [.12, .75, .35]].forEach(([x, y, z], i) => { const e = new THREE.Mesh(new THREE.SphereGeometry(i < 2 ? .1 : .06, 8, 8), redEye); e.position.set(x, y, z); mh.add(e); eyes.push(e); });
  const jaw = new THREE.Group(); jaw.position.set(0, -.05, .1); mh.add(jaw);
  const jawM = new THREE.Mesh(new THREE.SphereGeometry(.55, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hide); jawM.scale.set(1, .8, 1.2); jawM.position.z = .2; jaw.add(jawM);
  const mouthIn = new THREE.Mesh(new THREE.SphereGeometry(.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0x300000 })); mouthIn.scale.set(.95, .6, 1.1); mouthIn.position.set(0, .0, .25); mh.add(mouthIn);
  const toothG = new THREE.ConeGeometry(.045, .26, 5);
  const mkTeeth = (parent, flip, rows) => {
    const n = 22 * rows; const im = new THREE.InstancedMesh(toothG, boneMat, n); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1);
    let k = 0;
    for (let r = 0; r < rows; r++) for (let i = 0; i < 22; i++) {
      const a = (i / 21) * Math.PI - Math.PI, rad = .47 - r * .12;
      const x = Math.cos(a) * rad, z = .2 + Math.sin(a) * -rad * 1.2 + .15;
      e.set(flip ? 0 : Math.PI, 0, 0); q.setFromEuler(e); s.setScalar(.8 + Math.random() * .7);
      m.compose(new THREE.Vector3(x, flip ? .1 : -.02, z + r * .05), q, s); im.setMatrixAt(k++, m);
    }
    parent.add(im);
  };
  mkTeeth(mh, false, 3); mkTeeth(jaw, true, 2);
  const tongue = new THREE.Mesh(new THREE.CylinderGeometry(.08, .04, 1.1, 6), std(0x8a1a2a)); tongue.rotation.x = Math.PI / 2; tongue.position.set(0, -.15, .8); jaw.add(tongue);
  // babas que gotean
  const drool = [];
  for (let i = 0; i < 5; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.03, 5, 4), new THREE.MeshBasicMaterial({ color: 0x9a8a70, transparent: true, opacity: .7 })); d.scale.y = 2.5; d.userData = { t: Math.random(), x: (Math.random() - .5) * .6 }; mh.add(d); drool.push(d); }
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const hip = new THREE.Group(); hip.position.set(side * .45, 2.3, -.9 + row * .75); monBody.add(hip);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(.045, .07, 2.0, 6), hide); up.position.y = 1.0; const upG = new THREE.Group(); upG.add(up); hip.add(upG);
    const knee = new THREE.Group(); knee.position.y = 2.0; upG.add(knee);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(.015, .045, 2.6, 6), hide); lo.position.y = -1.3; knee.add(lo);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(.04, .3, 5), boneMat); claw.position.y = -2.7; claw.rotation.x = Math.PI; knee.add(claw);
    legs.push({ hip, upG, knee, side, row, ph: i * 0.8 });
  }
  const mtail = []; let mp = monBody;
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(); g.position.set(0, i ? 0 : 2.3, i ? -.75 : -1.5); const seg = new THREE.Mesh(new THREE.CylinderGeometry(.09 - i * .01, .11 - i * .01, .8, 6), hide); seg.rotation.x = Math.PI / 2; seg.position.z = -.4; g.add(seg); if (i > 2) { const bl = new THREE.Mesh(new THREE.ConeGeometry(.08, .6, 4), boneMat); bl.position.set(0, .3, -.4); g.add(bl); } mp.add(g); mtail.push(g); mp = g; }
  mon.traverse(o => { if (o.isMesh) o.castShadow = true; });

  /* luces (solo calidad media/alta) */
  const glow = quality >= 1 ? new THREE.PointLight(0xff2200, 0, 9, 2) : null; if (glow) { glow.position.set(0, 2.5, 1.5); root.add(glow); }

  const C = {
    root, form: 0, phase: 0, t: 0, jawOpen: 0, lunge: 0, stun: 0, morph: 0, look: null, catHead: head, monHead: mh,
    setPhase(p) { // 0 dulce, 1 inquieta, 2 malvada
      C.phase = p;
      eyeMat.color.setHex([0x66ff88, 0xffcc33, 0xff2020][p] ?? 0xff2020);
      furMat.color.setHex([0x8a8a8a, 0x6c6866, 0x3a3434][p] ?? 0x2a2424);
      eyesC.forEach(e => e.scale.set(1 + p * .25, 1.3 + p * .6, .6));
      fangs.forEach(f => f.visible = p >= 2);
    },
    /** f: 0 gato, 1 monstruo */
    setForm(f) { C.form = f; C.morph = 0; cat.visible = f < .5; mon.visible = f >= .5; cat.scale.set(1, 1, 1); mon.scale.setScalar(.85); },
    /** transformación progresiva p: 0..1 (el gato se estira y se rompe, el monstruo brota) */
    setMorph(p) {
      C.morph = p;
      if (p <= 0) { cat.scale.set(1, 1, 1); if (C.form < .5) { cat.visible = true; mon.visible = false; } return; }
      const a = Math.min(1, p / .6);
      cat.visible = p < .75; cat.scale.set(1 + a * .6, 1 + a * 1.4 + Math.sin(C.t * 40) * .08 * a, 1 + a * .9);
      mon.visible = p > .5; mon.scale.setScalar(.15 + .7 * Math.max(0, (p - .5) / .5) ** .8);
    },
    update(dt, speed, mood) {
      C.t += dt; const t = C.t;
      if (cat.visible) {
        const ph = C.phase, walk = Math.min(1, speed / 2.5), arch = ph >= 2 ? 1 : 0;
        tail.forEach(({ g, m }, i) => { g.rotation.x = (arch ? .55 : -.25) + Math.sin(t * (2 + ph * 1.5) + i * .6) * (.2 + ph * .12); g.rotation.y = Math.sin(t * 1.5 + i) * (.25 + ph * .1); m.scale.set(1 + arch * .9, 1, 1 + arch * .9); });
        legsC.forEach(L => { L.hip.rotation.x = Math.sin(t * (6 + walk * 8) + L.ph) * .55 * walk; });
        bodyG.position.y = .27 + Math.abs(Math.sin(t * (6 + walk * 8))) * .02 * walk + arch * .05;
        bodyG.scale.set(1, 1 + arch * .25, 1); body.rotation.x = arch * -.15;
        head.rotation.y = Math.sin(t * .7) * (.15 + ph * .2); head.rotation.z = ph >= 2 ? Math.sin(t * 6) * .12 : 0; head.rotation.x = arch * -.2;
        ears.forEach((e, i) => { e.rotation.x = arch * -.9; e.rotation.z = (i ? -1 : 1) * (.28 + arch * .5); });
        mouth.scale.y = arch ? .5 + Math.abs(Math.sin(t * 3)) * .4 : .1;
        cat.position.y = ph >= 2 ? Math.sin(t * 20) * .01 : 0;
        if (C.morph > 0) { cat.position.x = (Math.random() - .5) * .08 * C.morph; cat.rotation.z = (Math.random() - .5) * .3 * C.morph; } else { cat.position.x = 0; cat.rotation.z = 0; }
      }
      if (mon.visible) {
        const sp = Math.min(1, speed / 4); C.lunge = Math.max(0, C.lunge - dt * 1.8); C.stun = Math.max(0, C.stun - dt);
        const lg = Math.sin(Math.min(1, C.lunge) * Math.PI);
        legs.forEach(L => {
          const w = Math.sin(t * (4 + sp * 8) + L.ph);
          L.hip.rotation.z = L.side * (.9 + .2 * w * (sp + .25));
          L.hip.rotation.y = L.side * ((L.row - 1.5) * .3 + w * .35 * (sp + .2));
          L.knee.rotation.z = -L.side * (1.55 + .2 * Math.cos(t * (4 + sp * 8) + L.ph) * (sp + .2));
        });
        mtail.forEach((g, i) => { g.rotation.y = Math.sin(t * 2 + i * .5) * .5; g.rotation.x = Math.sin(t * 1.2 + i * .4) * .15 - .05; });
        const open = C.stun > 0 ? .9 : lg > .05 ? 1.05 : mood > .5 ? .7 : .25;
        C.jawOpen += (open - C.jawOpen) * Math.min(1, dt * (lg > .05 ? 14 : 3));
        jaw.rotation.x = C.jawOpen + Math.sin(t * 9) * .05; tongue.position.z = .8 + Math.sin(t * 5) * .1;
        // embestida: el cuerpo se lanza hacia delante y la cabeza baja
        monBody.position.z = lg * 1.4; monBody.rotation.x = lg * .25;
        // la cabeza busca a su presa
        let hy = Math.sin(t * 1.3) * .25;
        if (C.look) { const lx = C.look.x - root.position.x, lz = C.look.z - root.position.z; const a = Math.atan2(lx, lz) - root.rotation.y; hy = Math.max(-.9, Math.min(.9, Math.atan2(Math.sin(a), Math.cos(a)))); }
        mh.rotation.y += (hy - mh.rotation.y) * Math.min(1, dt * 6); mh.rotation.z = Math.sin(t * 7) * .04 + (C.stun > 0 ? Math.sin(t * 30) * .25 : 0);
        mh.rotation.x = C.stun > 0 ? .5 : 0;
        torso.position.y = 2.3 + Math.sin(t * (6 + sp * 8)) * .04 * (sp + .3);
        const blink = (Math.sin(t * .9) > .985) ? .1 : 1;
        eyes.forEach((e, i) => { e.scale.setScalar((.8 + .3 * Math.sin(t * 3 + i)) * blink * (C.stun > 0 ? .4 : 1)); });
        veinMat.color.setRGB(.45 + Math.sin(t * 4) * .2 + lg * .4, .02, .02);
        drool.forEach(d => { d.userData.t += dt * .8; const k = d.userData.t % 1; d.position.set(d.userData.x, -.35 - k * 1.6, .7); d.material.opacity = .7 * (1 - k); });
        if (glow) glow.intensity = (6 + Math.sin(t * 30) * 2) * (C.stun > 0 ? .3 : 1);
      } else if (glow) glow.intensity = C.morph > 0 ? Math.random() * 8 * C.morph : 0;
    },
  };
  C.setPhase(0); C.setForm(0);
  return C;
}

/** Avatar de otro jugador con ciclo de caminar. */
export function makeAvatar(color) {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color }), skinM = new THREE.MeshLambertMaterial({ color: 0xd9b89a }), pants = new THREE.MeshLambertMaterial({ color: 0x24201c });
  const body = new THREE.Group(); body.position.y = .85; g.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .5, 4, 10), m); torso.position.y = .25; torso.castShadow = true; body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 10), skinM); head.position.y = 1.55; g.add(head);
  const limbs = [];
  for (const [x, y, len, mat, arm] of [[-.12, 0, .8, pants, 0], [.12, 0, .8, pants, 0], [-.32, .55, .62, m, 1], [.32, .55, .62, m, 1]]) {
    const p = new THREE.Group(); p.position.set(x, y, 0); body.add(p);
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(arm ? .06 : .08, len - .16, 3, 6), mat); l.position.y = -len / 2; l.castShadow = true; p.add(l);
    limbs.push({ p, arm, side: x < 0 ? -1 : 1 });
  }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(.12, .25, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: .55, side: THREE.DoubleSide }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(.32, 1.15, .3); g.add(beam);
  g.userData = { beam, body, head, limbs, t: 0 };
  /** anima según velocidad, agachado y caído */
  g.userData.animate = (dt, speed, crouch, down) => {
    const u = g.userData; u.t += dt * (2 + speed * 3.2); const w = Math.min(1, speed / 3);
    for (const L of u.limbs) L.p.rotation.x = Math.sin(u.t + (L.side > 0 ? 0 : Math.PI) + (L.arm ? Math.PI : 0)) * .7 * w * (L.arm ? .7 : 1) - (L.arm && crouch > .5 ? .6 : 0);
    if (down) { body.rotation.z = Math.PI / 2; body.position.y = .3; head.position.set(-.75, .3, 0); }
    else { body.rotation.z = 0; body.position.y = .85 - crouch * .3 + Math.abs(Math.sin(u.t)) * .03 * w; head.position.set(0, 1.55 - crouch * .45 + Math.abs(Math.sin(u.t)) * .03 * w, 0); }
  };
  return g;
}
