import * as THREE from 'three';
import { lathe, cyl, rbox, tube, extrude, merge, canvasTex, mesh, box, uvScale } from './decor.js';
import { Assets } from './assets.js';

/** Exterior: tejados, verja, árboles muertos, lápidas, pozo, letrina, camino y capilla. */
export function outdoorBuilders(W, D, M) {
  const G = (x, y, z, ry = 0, parent = W.group) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };
  const bx = (p, m, x, y0, z, w, h, d, o) => mesh(box(w, h, d), m, x, y0 + h / 2, z, p, o);
  const sm = (map, o = {}) => { const m = W.quality >= 1 ? new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? .9, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, side: o.side ?? THREE.FrontSide, depthWrite: !o.transparent }) : new THREE.MeshLambertMaterial({ map, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, side: o.side ?? THREE.FrontSide }); W.shared.add(m); return m; };
  const O = {};
  const slate = W.pm('roof_slates_02', { color: 0x8a8a90 }), siding = W.mat.siding, stoneW = W.pm('rustic_stone_wall', { color: 0xa09a94 }), moss = W.pm('mossy_rock');
  const planks = W.pm('weathered_planks', { color: 0x9a9088 }), beam = W.pm('dark_wood', { color: 0x6a5a50 }), wrought = W.cm(0x1a1816, { rough: .55, metal: .8 });

  /* ---------- tejados ---------- */
  /** faldón de tejado entre la línea de alero (y0) y la cumbrera (y1), a lo largo de x; dir +1 sube hacia +z */
  O.roofPlaneX = (x1, x2, zA, yA, zB, yB, t = .14) => {
    const L = Math.hypot(zB - zA, yB - yA), a = Math.atan2(yB - yA, zB - zA);
    const m = mesh(box(x2 - x1, t, L), slate, (x1 + x2) / 2, (yA + yB) / 2 + t / 2, (zA + zB) / 2, W.group, { cast: false }); m.rotation.x = -a;
    const f = mesh(box(x2 - x1, .18, .04), W.mat.trim, (x1 + x2) / 2, yA - .06, zA - Math.sign(zB - zA) * .02, W.group, { cast: false }); // tabla de alero
    return m;
  };
  O.roofPlaneZ = (z1, z2, xA, yA, xB, yB, t = .14) => {
    const L = Math.hypot(xB - xA, yB - yA), a = Math.atan2(yB - yA, xB - xA);
    const m = mesh(box(L, t, z2 - z1), slate, (xA + xB) / 2, (yA + yB) / 2 + t / 2, (z1 + z2) / 2, W.group, { cast: false }); m.rotation.z = a;
    mesh(box(.04, .18, z2 - z1), W.mat.trim, xA - Math.sign(xB - xA) * .02, yA - .06, (z1 + z2) / 2, W.group, { cast: false });
    return m;
  };
  /** hastial triangular (polígono en el plano del muro) */
  O.gable = (pts, axis, at, m = siding, t = .2) => {
    const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))), g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
    const me = mesh(g, m, 0, 0, 0, W.group, { cast: false });
    if (axis === 'x') { me.rotation.y = -Math.PI / 2; me.position.x = at - t / 2; } else me.position.z = at - t / 2;
    return me;
  };
  /** cumbrera (caballete) */
  O.ridge = (x1, y, z1, x2, z2) => { const L = Math.hypot(x2 - x1, z2 - z1); const r = mesh(cyl(.09, .09, L, 10), slate, (x1 + x2) / 2, y + .06, (z1 + z2) / 2, W.group, { cast: false }); if (z1 === z2) r.rotation.z = Math.PI / 2; else r.rotation.x = Math.PI / 2; };
  /** tejado de la casa (cumbrera en x) + ala del ático y chimenea de ladrillo */
  O.houseRoof = () => {
    const e = 7.2, r = 10.5, ov = .45;
    O.roofPlaneX(-ov, 26 + ov, -ov, e - ov * 3.3 / 8.4, 8, r);
    O.roofPlaneX(-ov, 20.9, 16 + ov, e - ov * 3.3 / 8.4, 8, r); O.roofPlaneX(26.1, 26 + ov, 16 + ov, e - ov * 3.3 / 8.4, 8, r);
    O.roofPlaneX(20.9, 26.1, 10.05, r - 2.05 * 3.3 / 8.4, 8, r);
    O.ridge(-ov, r, 8, 26 + ov, 8);
    O.gable([[0, e], [8, r], [16, e]], 'x', 0); O.gable([[0, e], [8, r], [10, r - 2 * 3.3 / 8.4], [10, e]], 'x', 26.2);
    // ala del ático (cumbrera en z)
    const ae = 10.5, ar = 11.9;
    O.roofPlaneZ(9.9, 16.45, 20.75, ae - .25 * 1.4 / 2.7, 23.5, ar); O.roofPlaneZ(9.9, 16.45, 26.25, ae - .25 * 1.4 / 2.7, 23.5, ar);
    O.ridge(23.5, ar, 9.9, 23.5, 16.45);
    O.gable([[21, ae], [23.5, ar], [26, ae]], 'z', 16.1); O.gable([[21, ae], [23.5, ar], [26, ae]], 'z', 10.0);
    // chimenea de la sala (sobre la chimenea interior en x=0, z=5.5)
    const brick = W.pm('castle_brick_broken_06', { color: 0x9a6a58 });
    W.addBox(-.85, 0, 4.85, -.1, 11.4, 6.15, brick);
    W.addBox(-.95, 11.4, 4.75, 0, 11.6, 6.25, stoneW, { col: false });
    for (const z of [5.2, 5.8]) mesh(cyl(.1, .11, .5, 10), W.cm(0x6a3a28, { rough: .8 }), -.48, 11.85, z, W.group);
    // canalón de la fachada trasera
    mesh(cyl(.06, .06, 27, 8, true), W.cm(0x3a3a38, { rough: .4, metal: .8 }), 13, e - .3, 16.5, W.group, { rz: Math.PI / 2, cast: false });
    mesh(cyl(.04, .04, e - .2, 8), W.cm(0x3a3a38, { rough: .4, metal: .8 }), 26.5, (e - .3) / 2, 16.5, W.group, { cast: false });
  };
  /** tejadillo sobre una puerta exterior (fachada en z=fz, sale hacia dir) */
  O.canopy = (x, fz, dir, w = 2.2) => {
    const g = G(x, 0, fz, dir > 0 ? 0 : Math.PI), d = 1.1, y0 = 2.75;
    for (const s of [-1, 1]) { const r = mesh(box(w / 2 + .1, .08, d + .1), slate, s * w / 4, y0 + .35, d / 2, g, { cast: false }); r.rotation.z = -s * .5; }
    for (const s of [-1, 1]) { bx(g, beam, s * (w / 2 - .1), y0 - .5, .08, .08, .5, .08); const br = mesh(box(.07, .07, .95), beam, s * (w / 2 - .1), y0 - .2, .5, g); br.rotation.x = .6; }
    bx(g, beam, 0, y0 - .02, d, w, .12, .1);
    return g;
  };

  /* ---------- verja de hierro forjado ---------- */
  O.fence = (x1, z1, x2, z2, h = 1.6) => {
    const along = Math.abs(x2 - x1) > Math.abs(z2 - z1), L = along ? x2 - x1 : z2 - z1, c = along ? (z1 + z2) / 2 : (x1 + x2) / 2, a0 = along ? x1 : z1;
    const gs = [], at = (u, y, g) => { if (along) g.translate(a0 + u, y, c); else { g.rotateY(Math.PI / 2); g.translate(c, y, a0 + u); } gs.push(g); };
    const n = Math.floor(L / .13);
    for (let i = 0; i <= n; i++) { const u = i * L / n; at(u, h / 2 - .05, new THREE.BoxGeometry(.016, h - .1, .016)); at(u, h - .02, new THREE.ConeGeometry(.022, .1, 4)); }
    for (const y of [.18, h - .22]) at(L / 2, y, new THREE.BoxGeometry(L, .035, .02));
    for (let u = 0; u < L; u += .26) { const t = new THREE.TorusGeometry(.04, .006, 4, 10); at(u + .065, h - .32, t); }
    mesh(merge(gs), wrought, 0, 0, 0, W.group);
    for (const u of [0, L]) { const px = along ? a0 + u : c, pz = along ? c : a0 + u; W.addBox(px - .22, 0, pz - .22, px + .22, h + .25, pz + .22, stoneW, { col: false }); mesh(box(.54, .1, .54), stoneW, px, h + .3, pz, W.group); mesh(new THREE.SphereGeometry(.13, 12, 8), stoneW, px, h + .46, pz, W.group); }
  };

  /* ---------- árbol muerto ramificado ---------- */
  O.deadTree = (x, z, rng, s = 1) => {
    const geos = [], V = THREE.Vector3;
    const seg = (p, dir, len, r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, len, Math.max(4, Math.round(r0 * 40)), 1, true); uvScale(g, Math.PI * 2 * r0, len); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir)); g.translate(p.x, p.y, p.z); geos.push(g); return p.clone().addScaledVector(dir, len); };
    const grow = (p, dir, len, r, depth) => {
      let cur = p.clone(), d = dir.clone(); const n = 3;
      for (let i = 0; i < n; i++) {
        const r0 = r * (1 - i / n * .45), r1 = r * (1 - (i + 1) / n * .45);
        cur = seg(cur, d, len / n, r0, r1);
        d.add(new V((rng() - .5) * .5, (rng() - .3) * .25, (rng() - .5) * .5)).normalize();
        if (depth > 0 && i === 1 && rng() < .6) grow(cur, new V(d.x + (rng() - .5) * 1.6, d.y * .6 + .2, d.z + (rng() - .5) * 1.6).normalize(), len * .55, r1 * .6, depth - 1);
      }
      if (depth > 0) for (let k = 0; k < 2 + (rng() < .4 ? 1 : 0); k++) grow(cur, new V(d.x + (rng() - .5) * 1.8, d.y * .8 + .3, d.z + (rng() - .5) * 1.8).normalize(), len * (.55 + rng() * .2), r * .5, depth - 1);
    };
    const h = (2.6 + rng() * 1.6) * s, base = new V(x, -.1, z);
    grow(base, new V((rng() - .5) * .15, 1, (rng() - .5) * .15).normalize(), h, (.2 + rng() * .1) * s, 3);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + rng(); seg(new V(x + Math.cos(a) * .08, -.05, z + Math.sin(a) * .08), new V(Math.cos(a), .25, Math.sin(a)).normalize(), .6 * s, .12 * s, .02); } // raíces
    mesh(merge(geos), W.mat.bark, 0, 0, 0, W.group);
  };

  /* ---------- lápidas ---------- */
  const NAMES = ['MISHI\n1962 – 1975', 'MISHI II\n1975 – 1981', 'MISHI III\n1981 – 1987', 'E. ASHGROVE\n1901 – 1962', 'R.I.P.', 'AQUÍ DESCANSA\nUN BUEN AMIGO', 'A. ASHGROVE\n1930 – 1987', 'NO DESPIERTES\nA LOS GATOS'];
  O.tombstone = (x, z, rng, i = 0) => {
    const g = G(x, 0, z, (rng() - .5) * .3); g.rotation.z = (rng() - .5) * .12; g.rotation.x = (rng() - .5) * .1;
    const kind = i % 3, m = rng() < .5 ? moss : stoneW, txt = NAMES[i % NAMES.length];
    const engr = sm(canvasTex(256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.fillStyle = 'rgba(20,18,16,.75)'; c.textAlign = 'center'; const ls = txt.split('\n'); ls.forEach((l, k) => { c.font = (k ? '22px' : 'bold 30px') + ' Georgia, serif'; c.fillText(l, 128, 110 + k * 36); }); c.strokeStyle = 'rgba(20,18,16,.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(70, 70); c.lineTo(186, 70); c.stroke(); }), { transparent: true, alphaTest: .1 });
    let h = .9 + rng() * .4, w = .62;
    if (kind === 0) {
      const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
      const e = extrude(s, .1, .015, 16); e.translate(0, 0, -.05); const p = e.attributes.position, uv = e.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k), p.getY(k));
      mesh(e, m, 0, -.08, 0, g);
    } else if (kind === 1) { bx(g, m, 0, -.08, 0, .14, h + .2, .12); bx(g, m, 0, h * .62, 0, .56, .14, .12); h = h * .62 - .1; w = .3; }
    else { mesh(new THREE.CylinderGeometry(.12, .2, h + .3, 4), m, 0, (h + .3) / 2 - .08, 0, g, { ry: Math.PI / 4 }); mesh(new THREE.ConeGeometry(.15, .25, 4), m, 0, h + .3, 0, g, { ry: Math.PI / 4 }); w = .26; }
    bx(g, stoneW, 0, -.1, 0, w + .2, .16, .3);
    mesh(new THREE.PlaneGeometry(Math.max(.4, w), Math.max(.4, w)), engr, 0, kind === 1 ? h * .5 : h * .5 - .05, .07, g, { cast: false });
    const mound = new THREE.SphereGeometry(.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); mound.scale(.7, .14, 1.4); mesh(mound, W.mat.dirt, 0, -.02, .9, g, { cast: false });
    return g;
  };
  /** tumba recién removida con cruz de madera; devuelve el hoyo (aparece al cavar) */
  O.grave = (x, z) => {
    const g = G(x, 0, z);
    const mound = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), p = mound.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 + (Math.random() - .5) * .25));
    mound.scale(.75, .22, 1.2); mound.computeVertexNormals(); uvScale(mound, 2, 2);
    const mm = mesh(mound, W.pm('brown_mud_leaves_01', { color: 0x5a4a38 }), 0, -.02, 0, g);
    const cross = G(0, 0, -1.3, 0, g); bx(cross, planks, 0, -.2, 0, .07, 1.2, .05); bx(cross, planks, 0, .62, 0, .5, .07, .05);
    mesh(new THREE.PlaneGeometry(.22, .12), sm(canvasTex(128, 64, (c) => { c.fillStyle = '#c8b890'; c.fillRect(0, 0, 128, 64); c.fillStyle = '#2a1a10'; c.font = 'italic bold 30px Georgia'; c.textAlign = 'center'; c.fillText('M.', 64, 44); })), 0, .45, .03, cross, { cast: false });
    for (let k = 0; k < 5; k++) mesh(new THREE.SphereGeometry(.05 + Math.random() * .05, 6, 5), moss, (Math.random() - .5) * 1.4, .03, (Math.random() - .5) * 2.2, g);
    // hoyo excavado (oculto hasta que alguien cava)
    const pit = new THREE.Group(); pit.userData.dynamic = true; pit.visible = false; g.add(pit);
    mesh(new THREE.CircleGeometry(.55, 20), W.cm(0x050403, { rough: 1 }), 0, .02, .1, pit, { rx: -Math.PI / 2, cast: false }).scale.set(1, 1.5, 1);
    const pile = new THREE.SphereGeometry(.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); pile.scale(1, .5, 1); mesh(pile, W.mat.dirt, 1.1, -.02, .3, pit);
    return { g, mound: mm, pit };
  };

  /* ---------- pozo de piedra con tejadillo, manivela y cubo ---------- */
  O.well = (x, z) => {
    const g = G(x, 0, z), R = 1.0;
    mesh(lathe([[R * .8, .05], [R * .8, .98], [R * .78, 1.0], [R + .02, 1.0], [R + .05, .96], [R, .9], [R + .04, .1], [R + .1, 0]], 28), stoneW, 0, 0, 0, g);
    mesh(new THREE.TorusGeometry(R * .9, .12, 8, 28), moss, 0, 1.0, 0, g, { rx: Math.PI / 2 });
    mesh(new THREE.CircleGeometry(R * .8, 28), W.cm(0x020202, { rough: 1 }), 0, .06, 0, g, { rx: -Math.PI / 2, cast: false });
    for (const s of [-1, 1]) bx(g, beam, s * .95, .9, 0, .12, 1.55, .12);
    mesh(cyl(.05, .05, 2.1, 10), beam, 0, 2.1, 0, g, { rz: Math.PI / 2 });
    const crank = G(1.08, 2.1, 0, 0, g); bx(crank, wrought, .05, -.03, 0, .04, .3, .04); mesh(cyl(.02, .02, .14, 6), beam, .1, -.28, 0, crank, { rz: Math.PI / 2 });
    for (let k = 0; k < 7; k++) mesh(new THREE.TorusGeometry(.065, .012, 5, 12), W.cm(0x8a7a5a, { rough: 1 }), -.25 + k * .07, 2.1, 0, g, { ry: Math.PI / 2 });
    mesh(cyl(.01, .01, .9, 5), W.cm(0x8a7a5a, { rough: 1 }), 0, 1.6, 0, g);
    if (Assets.has('wooden_bucket_01')) g.add(Assets.place('wooden_bucket_01', .05, 1.05, 0, .34, .4, .32));
    for (const s of [-1, 1]) { const r = mesh(box(2.5, .07, 1.0), planks, 0, 2.62, s * .42, g); r.rotation.x = s * .62; }
    mesh(box(2.6, .1, .1), beam, 0, 2.86, 0, g);
    return g;
  };

  /* ---------- letrina de madera (escondite del jardín) ---------- */
  D.outhouse = (g, w, d, h) => {
    const t = .04, wood = planks;
    for (const s of [-1, 1]) bx(g, wood, s * (w / 2 - t / 2), 0, 0, t, h, d);
    bx(g, wood, 0, 0, -d / 2 + t / 2, w, h + .12, t);
    const roof = mesh(box(w + .3, .06, d + .4), W.pm('weathered_planks', { color: 0x6a6058 }), 0, h + .12, .02, g); roof.rotation.x = .12;
    for (let k = 0; k < 6; k++) bx(g, beam, 0, .02 + k * h / 6, d / 2 - t, w + .01, .015, .012);
    const door = new THREE.Shape(); door.moveTo(-w / 2 + .05, 0); door.lineTo(w / 2 - .05, 0); door.lineTo(w / 2 - .05, h - .1); door.lineTo(-w / 2 + .05, h - .1); door.lineTo(-w / 2 + .05, 0);
    const moon = new THREE.Path(); moon.absarc(0, h - .45, .1, Math.PI * .3, Math.PI * 1.7, false); moon.absarc(.05, h - .45, .085, Math.PI * 1.55, Math.PI * .45, true); door.holes.push(moon);
    const dg = extrude(door, .035, 0, 10); const p = dg.attributes.position, uv = dg.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k), p.getY(k));
    mesh(dg, wood, 0, .02, d / 2 - .02, g);
    mesh(new THREE.PlaneGeometry(w - .1, h - .1), M.inside, 0, (h - .1) / 2 + .02, d / 2 - .03, g, { cast: false });
    for (const y of [.3, h - .4]) bx(g, wrought, -w / 2 + .1, y, d / 2 + .02, .12, .03, .01);
    mesh(new THREE.SphereGeometry(.02, 8, 6), wrought, w / 2 - .12, 1.0, d / 2 + .03, g);
  };

  /* ---------- camino de losas, farolas, matas secas ---------- */
  O.path = (pts, step = .72) => {
    const geos = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx2, bz] = pts[i + 1], L = Math.hypot(bx2 - ax, bz - az), n = Math.max(1, Math.round(L / step));
      for (let k = 0; k < n; k++) { const t = k / n, px = ax + (bx2 - ax) * t + (Math.random() - .5) * .12, pz = az + (bz - az) * t + (Math.random() - .5) * .12; const g = rbox(.5 + Math.random() * .18, .06, .42 + Math.random() * .14, .03, 2); g.rotateY(Math.random() * .6); g.translate(px, -.005, pz); geos.push(g); }
    }
    mesh(merge(geos), W.pm('monastery_stone_floor', { color: 0x7a7672 }), 0, 0, 0, W.group, { cast: false });
  };
  O.lampPost = (x, z) => {
    const g = G(x, 0, z);
    mesh(lathe([[0, 0], [.12, 0], [.12, .08], [.06, .15], [.045, .5], [.035, 2.3], [.05, 2.35], [0, 2.4]], 10), wrought, 0, 0, 0, g);
    mesh(tube([[0, 2.25, 0], [.18, 2.35, 0], [.36, 2.3, 0]], .018, 10, 5), wrought, 0, 0, 0, g);
    if (Assets.has('Lantern_01')) g.add(Assets.place('Lantern_01', .36, 1.94, 0, .18, .32, .14, { fit: 'h' }));
    W.flameSprite(x + .36, 2.04, z, 1.2);
    return g;
  };
  /** matas de hierba seca: planos cruzados con textura alfa */
  O.grass = (spots) => {
    const tex = canvasTex(128, 128, (c) => { c.clearRect(0, 0, 128, 128); for (let i = 0; i < 46; i++) { const x0 = 10 + Math.random() * 108, h = 40 + Math.random() * 84; c.strokeStyle = `rgba(${90 + Math.random() * 50},${80 + Math.random() * 40},${40 + Math.random() * 20},.95)`; c.lineWidth = 1.5 + Math.random() * 2; c.beginPath(); c.moveTo(x0, 128); c.quadraticCurveTo(x0 + (Math.random() - .5) * 20, 128 - h / 2, x0 + (Math.random() - .5) * 40, 128 - h); c.stroke(); } });
    const m = sm(tex, { alphaTest: .4, side: THREE.DoubleSide, rough: 1 }), geos = [];
    for (const [x, z, s] of spots) for (let k = 0; k < 2; k++) { const p = new THREE.PlaneGeometry(.7 * s, .5 * s); p.translate(0, .25 * s - .02, 0); p.rotateY(k * Math.PI / 2 + Math.random()); p.translate(x, 0, z); geos.push(p); }
    mesh(merge(geos), m, 0, 0, 0, W.group, { cast: false });
  };
  O.bush = (x, z, rng) => { const gs = []; for (let i = 0; i < 14; i++) { const a = rng() * 6.3, l = .4 + rng() * .5; gs.push(tube([[x, 0, z], [x + Math.cos(a) * l * .4, l * .6, z + Math.sin(a) * l * .4], [x + Math.cos(a) * l * .8, l * (.8 + rng() * .4), z + Math.sin(a) * l * .8]], .012, 6, 4)); } mesh(merge(gs), W.mat.bark, 0, 0, 0, W.group); };

  /* ---------- capilla ---------- */
  O.chapelRoof = () => {
    const e = 3.6, r = 6.0;
    O.roofPlaneZ(37.6, 45.4, 9.55, e - .45 * 2.4 / 4.45, 14, r); O.roofPlaneZ(37.6, 45.4, 18.45, e - .45 * 2.4 / 4.45, 14, r);
    O.ridge(14, r, 37.6, 14, 45.4);
    O.gable([[10, e], [14, r], [18, e]], 'z', 38.1, W.mat.stone); O.gable([[10, e], [14, r], [18, e]], 'z', 45.1, W.mat.stone);
    // espadaña con campana
    const b = G(14, 5.2, 38.05); bx(b, W.mat.stone, 0, 0, 0, 1.0, 1.6, .35);
    mesh(new THREE.PlaneGeometry(.5, .7), M.inside, 0, .95, .18, b, { cast: false }); mesh(new THREE.PlaneGeometry(.5, .7), M.inside, 0, .95, -.18, b, { cast: false, ry: Math.PI });
    mesh(lathe([[0, 0], [.2, 0], [.19, .03], [.14, .12], [.11, .3], [.06, .36], [0, .37]], 16), W.cm(0x5a4a2a, { rough: .45, metal: .9 }), 0, .7, 0, b);
    const cap = new THREE.ConeGeometry(.75, .6, 4); cap.rotateY(Math.PI / 4); cap.scale(1, 1, .5); mesh(cap, slate, 0, 1.9, 0, b);
    const cr = G(0, 2.2, 0, 0, b); bx(cr, wrought, 0, 0, 0, .05, .5, .05); bx(cr, wrought, 0, .28, 0, .28, .05, .05);
    // hojas de la puerta abiertas hacia fuera
    for (const s of [-1, 1]) { const d = G(14 + s * .9, 0, 37.9, s * -1.9); bx(d, W.pm('dark_wood', { color: 0x5a4a40 }), -s * .45, 0, -.03, .88, 2.35, .06); for (const y of [.4, 1.9]) bx(d, wrought, -s * .45, y, -.07, .8, .05, .02); }
  };
  /** banco de iglesia con respaldo y costados tallados, mirando hacia +z */
  O.pew = (x, y, z, w = 1.8) => {
    const g = G(x, y, z), wood = W.pm('dark_wood', { color: 0x8a6a58 });
    const side = new THREE.Shape(); side.moveTo(-.25, 0); side.lineTo(.25, 0); side.lineTo(.25, .45); side.lineTo(-.18, .45); side.lineTo(-.22, 1.0); side.quadraticCurveTo(-.25, 1.08, -.3, 1.02); side.lineTo(-.25, 0);
    const sg = extrude(side, .05, .006, 8); const p = sg.attributes.position, uv = sg.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getZ(k) + p.getX(k), p.getY(k));
    for (const s of [-1, 1]) { const m = mesh(sg.clone(), wood, s * (w / 2) - (s > 0 ? .05 : 0), 0, 0, g); m.rotation.y = -Math.PI / 2; m.position.x = s * (w / 2 - .025) + .025; }
    bx(g, wood, 0, .42, .02, w - .05, .04, .44);
    const back = mesh(box(w - .05, .5, .03), wood, 0, .73, -.2, g); back.rotation.x = -.1;
    bx(g, wood, 0, .1, .18, w - .05, .05, .06);
    return g;
  };
  /** altar de piedra con mantel, candelabros y la gata de piedra */
  O.altar = (x, y, z, w = 2.4, h = 1.0, d = .9) => {
    const g = G(x, y, z, Math.PI);
    bx(g, W.mat.stone, 0, 0, 0, w + .1, .1, d + .1); bx(g, W.mat.stone, 0, .1, 0, w, h - .2, d); bx(g, stoneW, 0, h - .1, 0, w + .14, .1, d + .14);
    for (const s of [-1, 1]) bx(g, stoneW, s * (w / 2 - .25), .1, d / 2 + .02, .14, h - .2, .06);
    D.sheet(0, 0, 0, w + .14, h, d + .14, 0, g, W.pm('hessian_230', { color: 0xe8e2d4, scale: 2.5 }), .32);
    const runner = sm(canvasTex(64, 256, (c) => { c.fillStyle = '#6a0a10'; c.fillRect(0, 0, 64, 256); c.strokeStyle = '#d4a640'; c.lineWidth = 3; c.strokeRect(5, 5, 54, 246); c.fillStyle = '#d4a640'; c.font = 'bold 24px Georgia'; c.textAlign = 'center'; c.fillText('✦', 32, 210); c.fillText('M', 32, 120); }), { rough: .8 });
    mesh(new THREE.PlaneGeometry(.36, .55), runner, 0, h - .2, d / 2 + .09, g, { cast: false, ry: 0 });
    if (Assets.has('concrete_cat_statue')) { const c = Assets.place('concrete_cat_statue', 0, h + .015, -.2, .4, .62, .5, { fit: 'h', rot: Math.PI }); g.add(c); }
    if (Assets.has('brass_candleholders')) { for (const s of [-1, 1]) { const c = Assets.place('brass_candleholders', s * .85, h + .015, -.25, .5, .5, .2, { fit: 'h' }); g.add(c); } }
    // cuatro huecos para las reliquias
    for (let i = 0; i < 4; i++) { mesh(cyl(.07, .08, .03, 16), M.oldBrass, -.6 + i * .4, h + .03, .15, g); }
    return g;
  };
  /** rosetón con vitral: gata en el centro, iluminado por la luna */
  O.roseWindow = (x, y, z, ry, r = .6) => {
    const g = G(x, y, z, ry);
    const tex = canvasTex(256, 256, (c) => {
      const cols = ['#6a1020', '#1a2a6a', '#7a5a10', '#1a5a3a', '#4a1a5a', '#8a3010'];
      for (let i = 0; i < 12; i++) { c.fillStyle = cols[i % cols.length]; c.beginPath(); c.moveTo(128, 128); c.arc(128, 128, 126, i / 12 * 6.283, (i + 1) / 12 * 6.283); c.fill(); }
      c.strokeStyle = '#0a0a0a'; c.lineWidth = 6; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(i / 12 * 6.283) * 128, 128 + Math.sin(i / 12 * 6.283) * 128); c.stroke(); }
      c.fillStyle = '#c8b070'; c.beginPath(); c.arc(128, 128, 54, 0, 6.3); c.fill(); c.stroke();
      c.fillStyle = '#0a0808'; c.beginPath(); c.ellipse(128, 150, 26, 22, 0, 0, 6.3); c.fill(); c.beginPath(); c.arc(128, 116, 17, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(114, 108); c.lineTo(110, 88); c.lineTo(124, 102); c.moveTo(142, 108); c.lineTo(146, 88); c.lineTo(132, 102); c.fill();
      c.fillStyle = '#7aff9a'; c.fillRect(119, 113, 5, 4); c.fillRect(132, 113, 5, 4);
      c.lineWidth = 7; c.beginPath(); c.moveTo(150, 160); c.quadraticCurveTo(178, 156, 170, 126); c.stroke();
      const gr = c.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
    });
    const glassM = new THREE.MeshBasicMaterial({ map: tex, color: 0x9a9aa8 }); W.shared.add(glassM);
    mesh(new THREE.CircleGeometry(r, 40), glassM, 0, 0, .01, g, { cast: false });
    mesh(new THREE.TorusGeometry(r, .07, 8, 40), stoneW, 0, 0, .02, g);
    for (let i = 0; i < 6; i++) mesh(box(.04, r * 2, .04), stoneW, 0, 0, .03, g, { rz: i * Math.PI / 6 });
    return g;
  };

  return O;
}
