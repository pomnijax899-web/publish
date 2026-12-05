import * as THREE from 'three';

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, ...o });

/** Mishi: gatito dulce → criatura de pesadilla. */
export function makeCreature() {
  const root = new THREE.Group();
  const furMat = std(0x8a8a8a), darkMat = std(0x0b0b0b), boneMat = std(0xb9b5a0, { roughness: .6 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x66ff88 });
  const redEye = new THREE.MeshBasicMaterial({ color: 0xff1a1a });

  /* ---------- GATITO ---------- */
  const cat = new THREE.Group(); root.add(cat);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), furMat); body.scale.set(.2, .19, .36); body.position.y = .27; cat.add(body);
  const head = new THREE.Group(); head.position.set(0, .38, .34); cat.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 12), furMat); head.add(skull);
  [-1, 1].forEach(s => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(.06, .14, 4), furMat); ear.position.set(s * .1, .14, 0); ear.rotation.z = -s * .25; head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 8), eyeMat); eye.scale.set(1, 1.3, .6); eye.position.set(s * .065, .03, .13); head.add(eye);
    eye.userData.eye = true;
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.02, 6, 6), std(0xd88)); nose.position.set(0, -.02, .155); head.add(nose);
  const tail = []; let tp = cat; let ty = 0;
  for (let i = 0; i < 4; i++) { const g = new THREE.Group(); g.position.set(0, i ? 0 : .3, i ? -.1 : -.34); const m = new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, .14, 6), furMat); m.rotation.x = Math.PI / 2; m.position.z = -.06; g.add(m); tp.add(g); tail.push(g); tp = g; }
  const legsC = [];
  [[-.1, .2], [.1, .2], [-.1, -.2], [.1, -.2]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.04, .035, .26, 6), furMat); l.position.set(x, .13, z); cat.add(l); legsC.push(l); });
  cat.traverse(o => { if (o.isMesh) o.castShadow = true; });

  /* ---------- MONSTRUO: "El Hambre de Mishi" ---------- */
  const mon = new THREE.Group(); mon.visible = false; root.add(mon);
  const hide = std(0x1b1417, { roughness: .5, metalness: .1 });
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), hide); torso.scale.set(.55, .5, 1.5); torso.position.set(0, 2.3, 0); mon.add(torso);
  // costillas
  for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.5 - Math.abs(i - 3) * .05, .028, 6, 14, Math.PI), boneMat); r.position.set(0, 2.3, -1.0 + i * .33); r.rotation.set(0, 0, Math.PI); mon.add(r); }
  // cabeza colosal con mandíbula abierta
  const mh = new THREE.Group(); mh.position.set(0, 2.55, 1.6); mon.add(mh);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(.62, 20, 16), hide); cranium.scale.set(1, .8, 1.15); cranium.position.y = .2; mh.add(cranium);
  [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.ConeGeometry(.22, .8, 5), hide); e.position.set(s * .5, .85, -.1); e.rotation.z = -s * .5; mh.add(e); });
  // 6 ojos rojos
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
      const x = Math.cos(a) * rad * 1.0, z = .2 + Math.sin(a) * -rad * 1.2 + .15;
      e.set(flip ? 0 : Math.PI, 0, 0); q.setFromEuler(e); s.setScalar(.8 + Math.random() * .7);
      m.compose(new THREE.Vector3(x, (flip ? .1 : -.02) + (flip ? 1 : -1) * 0, z + r * .05), q, s); im.setMatrixAt(k++, m);
    }
    parent.add(im);
  };
  mkTeeth(mh, false, 2); mkTeeth(jaw, true, 2);
  // lengua
  const tongue = new THREE.Mesh(new THREE.CylinderGeometry(.08, .04, 1.1, 6), std(0x8a1a2a)); tongue.rotation.x = Math.PI / 2; tongue.position.set(0, -.15, .8); jaw.add(tongue);
  // patas de araña: 8
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const hip = new THREE.Group(); hip.position.set(side * .45, 2.3, -.9 + row * .75); mon.add(hip);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(.045, .07, 2.0, 6), hide); up.position.y = 1.0; up.rotation.z = 0; const upG = new THREE.Group(); upG.add(up); hip.add(upG);
    const knee = new THREE.Group(); knee.position.y = 2.0; upG.add(knee);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(.015, .045, 2.6, 6), hide); lo.position.y = -1.3; knee.add(lo);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(.04, .3, 5), boneMat); claw.position.y = -2.7; claw.rotation.x = Math.PI; knee.add(claw);
    legs.push({ hip, upG, knee, side, row, ph: i * 0.8 });
  }
  // cola con cuchillas
  const mtail = []; let mp = mon;
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(); g.position.set(0, i ? 0 : 2.3, i ? -.75 : -1.5); const seg = new THREE.Mesh(new THREE.CylinderGeometry(.09 - i * .01, .11 - i * .01, .8, 6), hide); seg.rotation.x = Math.PI / 2; seg.position.z = -.4; g.add(seg); if (i > 2) { const bl = new THREE.Mesh(new THREE.ConeGeometry(.08, .6, 4), boneMat); bl.position.set(0, .3, -.4); g.add(bl); } mp.add(g); mtail.push(g); mp = g; }
  mon.traverse(o => { if (o.isMesh) o.castShadow = true; });

  /* luz del monstruo */
  const glow = new THREE.PointLight(0xff2200, 0, 9, 2); glow.position.set(0, 2.5, 1.5); root.add(glow);
  const eyeLight = new THREE.PointLight(0x55ff77, 0.0, 3, 2); eyeLight.position.set(0, .45, .5); cat.add(eyeLight);

  const C = {
    root, form: 0, phase: 0, t: 0, jawOpen: 0,
    setPhase(p) { // 0 dulce,1 inquieta,2 malvada
      C.phase = p;
      const col = [0x66ff88, 0xffcc33, 0xff2020][p] ?? 0xff2020;
      eyeMat.color.setHex(col); eyeLight.color.setHex(col);
      furMat.color.setHex([0x8a8a8a, 0x6c6866, 0x3a3434][p] ?? 0x2a2424);
      cat.traverse(o => { if (o.userData.eye) o.scale.set(1 + p * .25, 1.3 + p * .6, .6); });
    },
    /** f: 0 gato, 1 monstruo */
    setForm(f) {
      C.form = f;
      cat.visible = f < .5; mon.visible = f >= .5;
      mon.scale.setScalar(.2 + .65 * Math.min(1, Math.max(0, (f - .5) * 2)));
    },
    update(dt, speed, mood) {
      C.t += dt; const t = C.t;
      if (cat.visible) {
        tail.forEach((g, i) => { g.rotation.x = -.3 + Math.sin(t * (2 + C.phase) + i * .6) * (.25 + C.phase * .15); g.rotation.y = Math.sin(t * 1.5 + i) * .25; });
        legsC.forEach((l, i) => { l.position.y = .13 + (speed > .1 ? Math.max(0, Math.sin(t * 10 + i * 1.6)) * .04 : 0); });
        head.rotation.y = Math.sin(t * .7) * (.15 + C.phase * .2); head.rotation.z = C.phase >= 2 ? Math.sin(t * 6) * .12 : 0;
        cat.position.y = C.phase >= 2 ? Math.sin(t * 20) * .01 : 0; eyeLight.intensity = 0.4 + C.phase * 0.5;
      }
      if (mon.visible) {
        const sp = Math.min(1, speed / 4);
        legs.forEach(L => {
          const w = Math.sin(t * (4 + sp * 8) + L.ph);
          L.hip.rotation.z = L.side * (.9 + .2 * w * (sp + .25));
          L.hip.rotation.y = L.side * ((L.row - 1.5) * .3 + w * .35 * (sp + .2));
          L.upG.rotation.z = 0; L.knee.rotation.z = -L.side * (1.55 + .2 * Math.cos(t * (4 + sp * 8) + L.ph) * (sp + .2));
        });
        mtail.forEach((g, i) => { g.rotation.y = Math.sin(t * 2 + i * .5) * .5; g.rotation.x = Math.sin(t * 1.2 + i * .4) * .15 - .05; });
        C.jawOpen += ((mood > .5 ? .7 : .25) - C.jawOpen) * dt * 3;
        jaw.rotation.x = C.jawOpen + Math.sin(t * 9) * .05; tongue.position.z = .8 + Math.sin(t * 5) * .1;
        mh.rotation.y = Math.sin(t * 1.3) * .25; mh.rotation.z = Math.sin(t * 7) * .04;
        torso.position.y = 2.3 + Math.sin(t * (6 + sp * 8)) * .04 * (sp + .3);
        eyes.forEach((e, i) => { e.scale.setScalar(.8 + .3 * Math.sin(t * 3 + i)); });
        glow.intensity = 6 + Math.sin(t * 30) * 2;
      } else glow.intensity = 0;
    },
  };
  C.setPhase(0); C.setForm(0);
  return C;
}

/** Avatar simple de otro jugador. */
export function makeAvatar(color) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: .8 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.28, .8, 4, 10), m); body.position.y = .85; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd9b89a })); head.position.y = 1.55; g.add(head);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(.12, .25, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: .55, side: THREE.DoubleSide }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(.18, 1.2, .3); g.add(beam); g.userData.beam = beam; g.userData.body = body; g.userData.head = head;
  return g;
}
