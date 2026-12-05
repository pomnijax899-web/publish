import * as THREE from 'three';
import { lathe, cyl, rbox, tube, extrude, merge, canvasTex, mesh, scribble, box, uvScale, bake } from './decor.js';
import { Assets } from './assets.js';

/**
 * Muebles y objetos procedurales detallados (lo que no viene de un modelo escaneado).
 * Convención: cada constructor recibe (x, y, z, ry) con la espalda del mueble en z local = 0 (contra la pared)
 * y el frente hacia +z local. Solo construyen el aspecto: las colisiones las pone props.js.
 */
export function furnitureBuilders(W, D, M) {
  const pbr = W.quality >= 1, rnd = Math.random;
  const G = (x, y, z, ry = 0, parent = W.group) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };
  /** caja con la base en y0 */
  const bx = (p, m, x, y0, z, w, h, d, o) => mesh(box(w, h, d), m, x, y0 + h / 2, z, p, o);
  /** material con textura de lienzo, registrado para la fusión estática */
  const sm = (map, o = {}) => {
    const p = { map, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, side: o.side ?? THREE.FrontSide, depthWrite: !o.transparent };
    if (o.emissive) { p.emissive = new THREE.Color(o.emissive); p.emissiveMap = map; }
    const m = pbr ? new THREE.MeshStandardMaterial({ ...p, roughness: o.rough ?? .8, metalness: o.metal ?? 0, emissiveIntensity: o.ei ?? 1 }) : new THREE.MeshLambertMaterial(p);
    W.shared.add(m); return m;
  };
  const F = {};
  const painted = W.pm('wood_cabinet_worn_long', { color: 0xcfc4ac }), oak = M.wood, dark = M.dark, darker = M.darker;
  const soot = W.cm(0x0d0b0a, { rough: 1 }), ash = W.cm(0x3a3634, { rough: 1 }), iron = M.iron, castIron = W.cm(0x1e1d1c, { rough: .7, metal: .7 });
  const enamel = W.cm(0xe9e3d3, { rough: .28 }), porcelain = W.cm(0xf4f2ec, { rough: .12 }), chrome = M.chrome, brass = M.brass;
  const glass = W.cm(0xdfe8ec, { rough: .03, transparent: true, opacity: .3, env: 2.2, side: THREE.DoubleSide });
  F.sm = sm; F.G = G; F.bx = bx;

  /* ================= texturas ================= */
  // atlas de lomos de libros: 16 lomos (32 px) arriba y el canto de las páginas abajo
  const bookTex = canvasTex(512, 512, (x) => {
    const pal = ['#5a1a16', '#1c2a44', '#2a3a1c', '#4a3820', '#1c1a18', '#6a4426', '#3a1a34', '#70401e', '#283c3c', '#7a6a4a', '#401010', '#22302a', '#5a4a3a', '#1a1a30', '#6a2a1a', '#3a3a3a'];
    for (let i = 0; i < 16; i++) {
      const x0 = i * 32, g = x.createLinearGradient(x0, 0, x0 + 32, 0);
      g.addColorStop(0, '#000'); g.addColorStop(.18, pal[i]); g.addColorStop(.5, pal[i]); g.addColorStop(.85, pal[i]); g.addColorStop(1, '#000');
      x.fillStyle = g; x.fillRect(x0, 0, 32, 400);
      x.globalAlpha = .9; x.fillStyle = i % 3 ? '#c8a050' : '#a8a8a0';
      for (const y of [22, 30, 368, 376]) x.fillRect(x0 + 3, y, 26, 3);
      if (i % 2) { x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(x0 + 5, 110, 22, 90); x.fillStyle = '#c8a050'; for (let k = 0; k < 4; k++) x.fillRect(x0 + 8, 120 + k * 18, 6 + Math.random() * 10, 3); }
      else { x.fillStyle = '#c8a050'; for (let k = 0; k < 5; k++) x.fillRect(x0 + 12, 90 + k * 14, 8, 2 + Math.random() * 2); }
      x.globalAlpha = .25; x.fillStyle = '#000'; for (let k = 0; k < 40; k++) x.fillRect(x0 + Math.random() * 32, Math.random() * 400, 2, 2 + Math.random() * 6);
      x.globalAlpha = 1;
    }
    x.fillStyle = '#d8ccae'; x.fillRect(0, 400, 512, 112);
    for (let y = 400; y < 512; y += 2) { x.fillStyle = `rgba(120,100,70,${.08 + Math.random() * .12})`; x.fillRect(0, y, 512, 1); }
  });
  const bookMat = sm(bookTex, { rough: .75 });
  // etiquetas de latas de conserva (4 filas)
  const canTex = canvasTex(256, 256, (x) => {
    const L = [['#a81c14', '#f2e6c8', 'TOMATE'], ['#1c3a6a', '#e8e0c0', 'SARDINAS'], ['#d87a20', '#3a1a08', 'MELOCOTÓN'], ['#f0ead8', '#1c3a8a', 'LECHE COND.']];
    L.forEach(([bg, fg, t], i) => { const y = i * 64; x.fillStyle = bg; x.fillRect(0, y, 256, 64); x.fillStyle = fg; x.font = 'bold 20px Arial'; x.textAlign = 'center'; x.fillText(t, 64, y + 40); x.fillText(t, 192, y + 40); x.fillRect(0, y + 6, 256, 3); x.fillRect(0, y + 55, 256, 3); x.fillStyle = 'rgba(80,40,10,.25)'; for (let k = 0; k < 8; k++) x.fillRect(Math.random() * 256, y + Math.random() * 64, 14, 10); });
  });
  const canMat = sm(canTex, { rough: .5 });
  const paperTex = (lines = 14, title) => canvasTex(256, 340, (x, w, h) => {
    x.fillStyle = '#e2d6b8'; x.fillRect(0, 0, w, h); const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 220); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,60,20,.35)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (title) { x.fillStyle = 'rgba(30,20,15,.85)'; x.font = 'italic 22px Georgia'; x.fillText(title, 24, 40); }
    scribble(x, 22, title ? 74 : 40, w - 44, lines, 18); x.fillStyle = 'rgba(110,20,10,.25)'; x.beginPath(); x.arc(200, 280, 26, 0, 6.3); x.fill();
  });
  const paperMats = [sm(paperTex(14), { rough: .9 }), sm(paperTex(9, 'Querida Mishi:'), { rough: .9 }), sm(paperTex(12, 'Día 41'), { rough: .9 })];

  /* ================= estanterías y libros ================= */
  /** fila de libros a lo largo de +x local desde x0, lomo en z (frente) */
  F.bookRow = (p, x0, y, z, len, maxH = .28, maxD = .22) => {
    const gs = []; let x = x0;
    const book = (t, h, d, px, py, pz, rz = 0, ry = 0) => {
      const g = new THREE.BoxGeometry(t, h, d), uv = g.attributes.uv, s = Math.floor(rnd() * 16), u0 = s / 16, u1 = (s + 1) / 16;
      for (let i = 0; i < uv.count; i++) {
        const f = Math.floor(i / 4), u = uv.getX(i), v = uv.getY(i);
        if (f === 4) uv.setXY(i, u0 + u * (u1 - u0), .21875 + v * .78125);
        else if (f < 2) uv.setXY(i, u0 + (.3 + u * .4) * (u1 - u0), .4 + v * .2);
        else uv.setXY(i, u, v * .2);
      }
      g.rotateZ(rz); g.rotateY(ry); g.translate(px, py, pz); gs.push(g);
    };
    while (x < x0 + len - .02) {
      const r = rnd();
      if (r < .05) { x += .03 + rnd() * .06; continue; }
      if (r < .1 && x < x0 + len - .3) { // pila de libros tumbados
        let yy = y; for (let k = 0; k < 2 + (rnd() * 3 | 0); k++) { const hh = .025 + rnd() * .02, ww = maxH * (.7 + rnd() * .25); book(hh, ww, maxD * (.8 + rnd() * .2), x + ww / 2, yy + hh / 2, z - maxD / 2, Math.PI / 2, (rnd() - .5) * .2); yy += hh; }
        x += maxH * .95 + .01; continue;
      }
      const t = .018 + rnd() * .036, h = maxH * (.68 + rnd() * .32), d = maxD * (.72 + rnd() * .28);
      if (x + t > x0 + len) break;
      book(t, h, d, x + t / 2, y + h / 2, z - d / 2 - rnd() * .015); x += t + .001;
    }
    if (x < x0 + len - .1 && rnd() < .7) { const h = maxH * .9, t = .03; book(t, h, maxD * .9, x + Math.sin(.35) * h / 2 + t / 2, y + Math.cos(.35) * h / 2, z - maxD * .45, -.35); }
    if (gs.length) mesh(merge(gs), bookMat, 0, 0, 0, p);
  };
  /** librería clásica: zócalo, cornisa, costados, fondo y baldas llenas de libros */
  F.bookcase = (x, y, z, w, h, d, ry, o = {}) => {
    const g = G(x, y, z, ry), m = o.mat || dark, n = o.shelves || 5, t = .035;
    bx(g, m, -w / 2 + t / 2, 0, d / 2, t, h, d); bx(g, m, w / 2 - t / 2, 0, d / 2, t, h, d);
    bx(g, darker, 0, 0, .01, w - .02, h, .02);
    bx(g, m, 0, 0, d / 2 + .01, w, .1, d - .02); bx(g, m, 0, h - .04, d / 2 + .02, w + .06, .04, d + .04); bx(g, m, 0, h - .1, d / 2 + .01, w + .02, .06, d + .02);
    const sh = (h - .2) / n;
    for (let i = 0; i <= n; i++) {
      const yy = .1 + i * sh; bx(g, m, 0, yy - .012, d / 2, w - 2 * t, .025, d - .02);
      if (i < n && o.books !== false) {
        if (o.objects && i === (n >> 1)) { F.bookRow(g, -w / 2 + t + .01, yy + .013, d - .02, w * .55, sh * .85, d * .8); }
        else F.bookRow(g, -w / 2 + t + .01, yy + .013, d - .02, w - 2 * t - .03, Math.min(.34, sh * .88), d * .82);
      }
    }
    if (w > 1.2) bx(g, m, 0, .1, d / 2, .03, h - .2, d - .02); // montante central
    return g;
  };
  /** frasco de conserva de cristal con contenido y tapa */
  F.jar = (p, x, y, z, color, s = 1) => {
    mesh(lathe([[0, 0], [.04 * s, 0], [.045 * s, .01 * s], [.045 * s, .13 * s], [.038 * s, .15 * s], [.035 * s, .16 * s]], 18), glass, x, y, z, p, { cast: false });
    mesh(lathe([[0, .004], [.041 * s, .004], [.042 * s, .012 * s], [.042 * s, .11 * s * (.6 + rnd() * .4)], [0, .11 * s * .6]], 14), W.cm(color, { rough: .55 }), x, y, z, p);
    mesh(cyl(.037 * s, .037 * s, .016 * s, 16), rnd() < .5 ? M.oldBrass : M.iron, x, y + .168 * s, z, p);
    if (rnd() < .6) mesh(new THREE.CylinderGeometry(.0455 * s, .0455 * s, .05 * s, 18, 1, true, -.6, 1.2), M.linen, x, y + .07 * s, z, p);
  };
  F.can = (p, x, y, z, row = rnd() * 4 | 0) => {
    const g = new THREE.CylinderGeometry(.038, .038, .11, 18, 1, true), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1) / 4 + uv.getY(i) / 4);
    mesh(g, canMat, x, y + .055, z, p); mesh(lathe([[0, .11], [.038, .11], [.039, .113], [.035, .114], [0, .113]], 18), M.chrome, x, y, z, p);
  };
  /** estantería de despensa de madera rústica con conservas, latas, botellas y queso */
  F.pantryShelf = (x, y, z, w, h, d, ry) => {
    const g = G(x, y, z, ry), m = W.pm('worn_planks', { color: 0xa08a70 }), n = 4, sh = (h - .1) / n;
    for (const sx of [-1, 1]) for (const sz of [.03, d - .03]) bx(g, m, sx * (w / 2 - .03), 0, sz, .05, h, .05);
    for (let i = 0; i < n; i++) {
      const yy = .1 + i * sh; bx(g, m, 0, yy, d / 2, w, .022, d);
      let px = -w / 2 + .08; const top = yy + .022;
      while (px < w / 2 - .1) {
        const r = rnd(), pz = d * (.35 + rnd() * .35);
        if (r < .4) { F.jar(g, px, top, pz, [0x6a7a30, 0x6a1018, 0xc87a30, 0xe8e0d0, 0x8a5a3a][rnd() * 5 | 0]); px += .1 + rnd() * .03; }
        else if (r < .7) { F.can(g, px, top, pz); if (rnd() < .4) F.can(g, px, top + .114, pz); px += .085; }
        else if (r < .82 && Assets.has('CheeseBox_01')) { g.add(Assets.place('CheeseBox_01', px + .08, top, pz, .24, .07, .11)); px += .26; }
        else if (r < .9) { mesh(rbox(.16, .2, .1, .01, 2), M.burlap, px + .06, top + .1, pz, g, { ry: rnd() }); px += .2; }
        else px += .08;
      }
    }
    return g;
  };

  /* ================= sala: chimenea ================= */
  F.fireplace = (x, y, z, ry) => {
    const g = G(x, y, z, ry), mar = M.marble, W2 = 1.7, H = 1.22, Dp = .42;
    bx(g, mar, -.72, 0, Dp / 2, .26, 1.0, Dp); bx(g, mar, .72, 0, Dp / 2, .26, 1.0, Dp); // jambas
    for (const sx of [-1, 1]) { bx(g, mar, sx * .72, 0, Dp / 2 + .02, .3, .1, Dp + .04); bx(g, mar, sx * .72, .9, Dp / 2 + .02, .3, .06, Dp + .04); } // basas y capiteles
    bx(g, mar, 0, 1.0, Dp / 2, W2, .16, Dp); // friso
    mesh(rbox(W2 + .2, .055, Dp + .14, .02, 2), mar, 0, H + .028, Dp / 2 + .04, g); // repisa
    bx(g, mar, 0, H - .05, Dp / 2 + .02, W2 + .08, .04, Dp + .06);
    bx(g, W.pm('monastery_stone_floor', { color: 0x8a8480 }), 0, -.005, Dp + .25, W2 + .3, .04, .55); // solera
    // hogar: ladrillo ennegrecido, cenizas, morillos y troncos carbonizados
    const fb = W.pm('castle_brick_broken_06', { color: 0x3a302c });
    bx(g, fb, 0, 0, .04, 1.2, .95, .06); for (const sx of [-1, 1]) mesh(box(.05, .95, .4), fb, sx * .6, .475, .22, g, { ry: -sx * .25 });
    bx(g, soot, 0, .94, .2, 1.2, .06, .38);
    bx(g, ash, 0, 0, .23, 1.15, .03, .38);
    for (const sx of [-1, 1]) { bx(g, castIron, sx * .3, 0, .3, .04, .12, .3); mesh(new THREE.SphereGeometry(.03, 10, 8), castIron, sx * .3, .16, .43, g); }
    for (let i = 0; i < 6; i++) mesh(cyl(.006, .006, .7, 6), castIron, 0, .1, .15 + i * .04, g, { rz: Math.PI / 2 });
    const log = W.cm(0x161210, { rough: 1 });
    mesh(cyl(.055, .06, .65, 10), log, -.04, .17, .22, g, { rz: Math.PI / 2, ry: .15 }); mesh(cyl(.05, .045, .6, 10), log, .05, .24, .3, g, { rz: Math.PI / 2 - .12, ry: -.2 });
    const ember = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff3a08, emissiveIntensity: .8, roughness: 1 });
    const em = mesh(new THREE.IcosahedronGeometry(.03, 0), ember, 0, .04, .25, g); em.scale.set(6, .6, 2.5);
    W.anim.push(() => { ember.emissiveIntensity = .5 + .35 * Math.sin(performance.now() / 700) + rnd() * .15; });
    // atizadores
    const tp = G(.98, 0, .55, 0, g); mesh(cyl(.08, .09, .02, 12), castIron, 0, .01, 0, tp);
    mesh(cyl(.008, .008, .7, 6), castIron, 0, .36, 0, tp); mesh(new THREE.TorusGeometry(.06, .006, 6, 12), castIron, 0, .66, 0, tp);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; mesh(cyl(.005, .005, .62, 5), M.oldBrass, Math.cos(a) * .05, .34, Math.sin(a) * .05, tp, { rz: Math.cos(a) * .08, rx: Math.sin(a) * .08 }); }
    return g;
  };
  /** canasta de mimbre con cojín: la cama de Mishi */
  F.catBed = (x, y, z) => {
    const g = G(x, y, z);
    mesh(lathe([[0, 0], [.26, 0], [.3, .04], [.32, .16], [.3, .17], [.28, .05], [0, .04]], 24), W.pm('hessian_230', { color: 0xa08050, scale: 1.6 }), 0, 0, 0, g);
    mesh(new THREE.TorusGeometry(.31, .022, 8, 28), W.pm('hessian_230', { color: 0x806040 }), 0, .165, 0, g, { rx: Math.PI / 2 });
    const c = mesh(new THREE.SphereGeometry(.26, 18, 10), M.velvet, 0, .07, 0, g); c.scale.set(1, .2, 1);
    mesh(new THREE.SphereGeometry(.05, 8, 6), W.cm(0x8a8a86, { rough: 1 }), .1, .1, -.05, g).scale.set(1.4, .3, .6); // pelo gris
    return g;
  };
  /** cuencos de Mishi (agua y leche); devuelve la superficie de leche para mostrarla al dársela */
  F.bowls = (x, y, z, ry) => {
    const g = G(x, y, z, ry), labT = canvasTex(256, 32, (c) => { c.fillStyle = '#eae4d6'; c.fillRect(0, 0, 256, 32); c.fillStyle = '#7a1a2a'; c.font = 'bold 20px Georgia'; c.textAlign = 'center'; c.fillText('MISHI  ♥  MISHI', 128, 23); });
    const lab = sm(labT, { rough: .2 });
    for (const sx of [-.12, .12]) {
      mesh(lathe([[0, 0], [.06, 0], [.065, .005], [.085, .05], [.08, .052], [.058, .01], [0, .01]], 24), porcelain, sx, 0, 0, g);
      mesh(new THREE.CylinderGeometry(.084, .068, .03, 24, 1, true), lab, sx, .028, 0, g);
    }
    const milk = new THREE.Mesh(new THREE.CircleGeometry(.07, 20), W.cm(0xf6f2e8, { rough: .2 })); milk.rotation.x = -Math.PI / 2; milk.position.set(-.12, .04, 0); milk.visible = false; milk.userData.dynamic = true; g.add(milk);
    const water = new THREE.Mesh(new THREE.CircleGeometry(.07, 20), W.cm(0x2a3a44, { rough: .02, env: 2 })); water.rotation.x = -Math.PI / 2; water.position.set(.12, .03, 0); water.visible = false; water.userData.dynamic = true; g.add(water);
    return { g, milk, water };
  };

  /* ================= cocina ================= */
  /** fila de armarios bajos con encimera; sink = posición x local del fregadero de porcelana */
  F.counter = (x, y, z, w, ry, o = {}) => {
    const g = G(x, y, z, ry), d = .6, H = .88, top = W.pm('wood_cabinet_worn_long', { color: 0x7a5a42 });
    bx(g, darker, 0, 0, d / 2 - .04, w - .02, .1, d - .08);
    bx(g, painted, 0, .1, d / 2 - .01, w, H - .1, d - .02);
    const bays = Math.max(1, Math.round(w / .6)), bw = w / bays;
    for (let i = 0; i < bays; i++) {
      const cx = -w / 2 + bw * (i + .5); if (o.sink != null && Math.abs(cx - o.sink) < .3) continue;
      bx(g, painted, cx, .68, d + .005, bw - .03, .17, .02); mesh(rbox(.1, .018, .022, .006, 1), chrome, cx, .77, d + .03, g);
      bx(g, painted, cx, .13, d + .005, bw - .03, .52, .02); bx(g, painted, cx, .2, d + .016, bw - .15, .38, .015);
      mesh(new THREE.SphereGeometry(.014, 10, 8), brass, cx + (i % 2 ? -1 : 1) * (bw / 2 - .07), .55, d + .03, g);
    }
    const sx = o.sink;
    if (sx != null) {
      // fregadero de porcelana con faldón delantero y grifo de cuello de cisne
      const sw = .62, sd = .5, sh = .26, y0 = H + .03 - sh;
      bx(g, porcelain, sx, y0, d / 2 + .03, sw, .03, sd); for (const s of [-1, 1]) bx(g, porcelain, sx + s * (sw / 2 - .015), y0, d / 2 + .03, .03, sh, sd);
      bx(g, porcelain, sx, y0, d / 2 + .03 - sd / 2 + .015, sw, sh, .03); bx(g, porcelain, sx, y0, d / 2 + .03 + sd / 2 - .015, sw, sh, .03);
      mesh(new THREE.CircleGeometry(.025, 16), soot, sx, y0 + .032, d / 2 + .03, g, { rx: -Math.PI / 2 });
      bx(g, painted, sx, .1, d / 2 + .02, sw, y0 - .1, d - .02);
      mesh(tube([[sx, H + .05, .07], [sx, H + .32, .07], [sx, H + .4, .17], [sx, H + .3, .27]], .012, 20, 8), chrome, 0, 0, 0, g);
      for (const s of [-1, 1]) { mesh(cyl(.015, .02, .08, 10), chrome, sx + s * .12, H + .08, .07, g); for (let k = 0; k < 4; k++) mesh(box(.07, .01, .012), chrome, sx + s * .12, H + .12, .07, g, { ry: k * Math.PI / 4 }); }
      bx(g, top, (-w / 2 + sx - sw / 2) / 2, H, d / 2 + .02, sx - sw / 2 + w / 2, .04, d + .04); bx(g, top, (w / 2 + sx + sw / 2) / 2, H, d / 2 + .02, w / 2 - sx - sw / 2, .04, d + .04);
    } else bx(g, top, 0, H, d / 2 + .02, w + .02, .04, d + .04);
    return g;
  };
  /** estante de platos y tazas sobre la encimera */
  F.plateRack = (x, y, z, w, ry) => {
    const g = G(x, y, z, ry);
    for (const yy of [0, .42]) { bx(g, oak, 0, yy, .13, w, .025, .26); }
    for (const s of [-1, 1]) bx(g, oak, s * (w / 2 - .015), 0, .13, .03, .7, .26);
    bx(g, oak, 0, .66, .13, w + .04, .04, .28);
    for (let i = 0; i < Math.floor(w / .085); i++) { const px = -w / 2 + .08 + i * .085; mesh(lathe([[0, 0], [.07, .004], [.11, .018], [.112, .022], [.07, .01], [0, .006]], 20), porcelain, px, .15, .12, g, { rx: Math.PI / 2 - .25 }); }
    for (let i = 0; i < 5; i++) { const px = -w / 2 + .15 + i * (w - .3) / 4; const cup = G(px, .445, .14, rnd() * 6, g); mesh(lathe([[0, 0], [.03, 0], [.04, .05], [.042, .07], [.039, .07], [.036, .052], [.025, .006], [0, .006]], 16), porcelain, 0, 0, 0, cup); mesh(new THREE.TorusGeometry(.016, .004, 6, 10, Math.PI * 1.3), porcelain, .043, .038, 0, cup, { rz: -Math.PI * .65 }); }
    for (let i = 0; i < 3; i++) F.jar(g, w / 2 - .1 - i * .11, .445, .12, [0xc87a30, 0x6a1018, 0xe8e0d0][i], .8);
    return g;
  };
  /** nevera de los años 50: esmalte crema con esquinas redondeadas, tirador cromado y rejilla */
  F.fridge = (x, y, z, ry) => {
    const g = G(x, y, z, ry), w = .76, h = 1.78, d = .66;
    bx(g, darker, 0, 0, d / 2, w - .06, .08, d - .06);
    mesh(rbox(w, h - .08, d, .07, 4), enamel, 0, .08 + (h - .08) / 2, d / 2, g);
    bx(g, W.cm(0x2a2826, { rough: .8 }), 0, 1.3, d + .002, w - .02, .012, .01);
    bx(g, W.cm(0x2a2826, { rough: .8 }), 0, .28, d + .002, w - .02, .01, .01);
    mesh(tube([[w / 2 - .1, 1.0, d + .005], [w / 2 - .06, 1.04, d + .05], [w / 2 - .06, 1.18, d + .05], [w / 2 - .1, 1.22, d + .005]], .013, 16, 8), chrome, 0, 0, 0, g);
    mesh(tube([[w / 2 - .1, 1.42, d + .005], [w / 2 - .06, 1.45, d + .04], [w / 2 - .06, 1.52, d + .04], [w / 2 - .1, 1.55, d + .005]], .011, 12, 8), chrome, 0, 0, 0, g);
    for (let i = 0; i < 7; i++) bx(g, chrome, 0, .1 + i * .022, d + .004, w * .7, .008, .012);
    mesh(rbox(.18, .04, .01, .01, 2), chrome, 0, 1.68, d + .004, g);
    // óxido y manchas: un decal sobre la puerta
    const rust = sm(canvasTex(128, 256, (c) => { c.clearRect(0, 0, 128, 256); for (let i = 0; i < 12; i++) { const px = Math.random() * 128, py = 40 + Math.random() * 200, r = 4 + Math.random() * 14, gr = c.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, 'rgba(110,50,15,.7)'); gr.addColorStop(1, 'rgba(110,50,15,0)'); c.fillStyle = gr; c.fillRect(px - r, py - r, r * 2, r * 2); c.fillStyle = 'rgba(100,45,15,.35)'; c.fillRect(px - 1, py, 2, 10 + Math.random() * 40); } }), { transparent: true, rough: .6 });
    mesh(new THREE.PlaneGeometry(w - .1, h - .3), rust, 0, .15 + (h - .3) / 2, d + .008, g, { cast: false });
    return g;
  };

  /* ================= despensa ================= */
  /** saco de harina de arpillera, atado arriba */
  F.sack = (x, y, z, ry, s = 1) => {
    // saco de harina de arpillera: cuerpo abombado, base asentada, cuello fruncido y atado con cordel
    const g = G(x, y, z, ry), sd = rnd() * 10, W_ = .5, D_ = .4, H_ = .6;
    const geo = new THREE.BoxGeometry(1, 1, 1, 10, 12, 8), p = geo.attributes.position;
    const sst = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
    const lean = (rnd() - .5) * .12;
    for (let i = 0; i < p.count; i++) {
      let X = p.getX(i), Z = p.getZ(i); const Y = p.getY(i), v = Y + .5;
      const rr = Math.hypot(X, Z), rm = Math.max(Math.abs(X), Math.abs(Z)), kc = rr > 1e-4 ? 1 + (rm / rr - 1) * .7 : 1; X *= kc; Z *= kc; // sección casi redonda (tela llena)
      const t = sst(.74, 1, v), bul = 1 + .1 * Math.sin(Math.PI * v) + .05 * (1 - v) - (v < .03 ? .08 : 0);
      const n = 1 + .045 * Math.sin(X * 15 + sd) * Math.sin(Y * 11 + sd * 1.3) + .03 * Math.sin(Z * 19 + Y * 8 + sd) + .02 * Math.sin(Y * 31 + X * 7);
      const sag = v > .6 ? -.06 * (v - .6) * (1 + Math.cos(X * 4)) : 0; // los hombros caen por el peso
      p.setXYZ(i, (X * W_ * bul * (1 - .66 * t) * n + lean * v * v) * s, (v * H_ + sag) * s, Z * D_ * bul * (1 - .55 * t) * n * s);
    }
    geo.computeVertexNormals(); uvScale(geo, .55, .6);
    const cloth = F._sackM || (F._sackM = W.pm('hessian_230', { color: 0xd8c8a8 }));
    mesh(geo, cloth, 0, 0, 0, g);
    const cord = W.cm(0x6a5a3a, { rough: 1 });
    const tie = mesh(new THREE.TorusGeometry(.1 * s, .011 * s, 6, 18), cord, 0, .535 * s, 0, g, { rx: Math.PI / 2 }); tie.scale.set(1.15, .85, 1);
    mesh(tube([[.11 * s, .535 * s, .02 * s], [.16 * s, .47 * s, .06 * s], [.15 * s, .4 * s, .09 * s]], .007 * s, 8, 4), cord, 0, 0, 0, g); // cabo suelto
    const top = mesh(new THREE.ConeGeometry(.1 * s, .09 * s, 12, 1, true), cloth, 0, .62 * s, 0, g, { rx: Math.PI }); top.scale.set(1.2, 1, .9);
    const st = F._flour || (F._flour = sm(canvasTex(128, 96, (c) => { c.clearRect(0, 0, 128, 96); c.fillStyle = 'rgba(40,30,60,.6)'; c.font = 'bold 26px Georgia'; c.textAlign = 'center'; c.fillText('HARINA', 64, 40); c.font = '16px Georgia'; c.fillText('Molino Ashgrove', 64, 64); c.fillText('25 kg', 64, 84); }), { transparent: true, alphaTest: .05, rough: 1 }));
    const lb = mesh(new THREE.PlaneGeometry(.27 * s, .2 * s), st, 0, .26 * s, .25 * s, g, { cast: false }); lb.rotation.x = -.12;
    return bake(g);
  };

  /* ================= estudio ================= */
  /** escritorio de dos pedestales con tapete de cuero verde */
  F.desk = (x, y, z, w, h, d, ry) => {
    const g = G(x, y, z, ry), m = dark, pw = .42;
    for (const s of [-1, 1]) {
      const px = s * (w / 2 - pw / 2); bx(g, m, px, .06, d / 2, pw, h - .1, d - .04); bx(g, darker, px, 0, d / 2, pw - .04, .06, d - .08);
      for (let k = 0; k < 3; k++) { const yy = .1 + k * (h - .2) / 3; bx(g, m, px, yy + .01, d - .01, pw - .04, (h - .2) / 3 - .02, .02); mesh(new THREE.TorusGeometry(.022, .004, 6, 12, Math.PI), brass, px, yy + (h - .2) / 6 + .01, d + .008, g, { rz: Math.PI }); }
    }
    bx(g, m, 0, h - .16, d - .01, w - 2 * pw, .12, .02); bx(g, m, 0, .1, .03, w - 2 * pw, h - .2, .02);
    mesh(rbox(w + .04, .045, d + .04, .012, 2), m, 0, h - .02, d / 2, g);
    bx(g, M.velvetGreen, 0, h, d / 2, w - .2, .004, d - .16);
    return g;
  };
  /** lámpara de banquero (pantalla de cristal verde) */
  F.bankerLamp = (p, x, y, z, ry = 0) => {
    const g = G(x, y, z, ry, p);
    mesh(lathe([[0, 0], [.08, 0], [.085, .01], [.06, .02], [.02, .03], [.012, .035]], 20), brass, 0, 0, 0, g);
    mesh(cyl(.007, .007, .3, 8), brass, 0, .18, 0, g); mesh(cyl(.007, .007, .14, 8), brass, 0, .32, .05, g, { rx: Math.PI / 2 });
    const sh = new THREE.CylinderGeometry(.075, .075, .26, 20, 1, true, Math.PI / 2, Math.PI); sh.rotateZ(Math.PI / 2); sh.scale(1, 1, .9);
    mesh(sh, W.cm(0x1a5a3a, { rough: .15, side: THREE.DoubleSide, emissive: 0x0a2a18, ei: .5 }), 0, .32, .1, g);
    return g;
  };
  /** papeles sueltos con letra manuscrita */
  F.papers = (p, x, y, z, n = 3, kind = 0) => { for (let i = 0; i < n; i++) mesh(new THREE.PlaneGeometry(.21, .28), paperMats[(kind + i) % 3], x + (rnd() - .5) * .06, y + .001 + i * .0015, z + (rnd() - .5) * .06, p, { rx: -Math.PI / 2, rz: (rnd() - .5) * .8, cast: false }); };
  F.inkwell = (p, x, y, z) => {
    mesh(lathe([[0, 0], [.03, 0], [.032, .03], [.014, .045], [.014, .055], [0, .055]], 16), W.cm(0x101418, { rough: .1 }), x, y, z, p);
    mesh(tube([[x, y + .04, z], [x + .03, y + .14, z + .02], [x + .05, y + .22, z + .03]], .002, 8, 4), W.cm(0xeae4d8, { rough: 1 }), 0, 0, 0, p);
    const f = new THREE.PlaneGeometry(.025, .14); f.rotateZ(-.3); mesh(f, W.cm(0xeae4d8, { rough: 1, side: THREE.DoubleSide }), x + .035, y + .17, z + .02, p, { ry: .6 });
  };
  /** caja fuerte de acero con dial; devuelve la puerta (gira al abrirse) */
  F.safe = (x, y, z, ry) => {
    const g = G(x, y, z, ry), s = .6, body = W.cm(0x26322c, { rough: .42, metal: .65 });
    mesh(rbox(s, s - .05, s, .03, 3), body, 0, .05 + (s - .05) / 2, s / 2, g);
    for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(cyl(.025, .03, .05, 10), castIron, a * (s / 2 - .05), .025, s / 2 + b * (s / 2 - .05), g);
    bx(g, M.inside, 0, .1, s - .03, s - .1, s - .15, .02);
    const door = new THREE.Group(); door.position.set(-s / 2 + .04, .05, s + .005); door.userData.dynamic = true; g.add(door);
    const dm = mesh(rbox(s - .07, s - .12, .05, .015, 2), body, (s - .07) / 2, (s - .05) / 2, 0, door);
    const dial = G((s - .07) / 2, (s - .05) / 2 + .06, .03, 0, door);
    mesh(lathe([[0, 0], [.065, 0], [.07, .01], [.06, .025], [.03, .03], [0, .03]], 28), chrome, 0, 0, 0, dial).rotation.x = Math.PI / 2;
    const ring = sm(canvasTex(128, 128, (c) => { c.fillStyle = '#d8d4c8'; c.beginPath(); c.arc(64, 64, 64, 0, 6.3); c.fill(); c.fillStyle = '#111'; c.font = 'bold 11px Arial'; c.textAlign = 'center'; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; c.save(); c.translate(64 + Math.sin(a) * 52, 64 - Math.cos(a) * 52); c.rotate(a); c.fillText(String(i * 5), 0, 4); c.restore(); } }), { rough: .3, metal: .3 });
    mesh(new THREE.CircleGeometry(.064, 28), ring, 0, 0, .012, dial);
    const hdl = G((s - .07) / 2 + .02, (s - .05) / 2 - .12, .03, 0, door); mesh(cyl(.02, .02, .04, 12), chrome, 0, 0, 0, hdl, { rx: Math.PI / 2 }); for (let k = 0; k < 3; k++) mesh(cyl(.008, .008, .1, 6), chrome, 0, 0, .02, hdl, { rz: k * 2.09 });
    const plate = sm(canvasTex(256, 64, (c) => { c.fillStyle = '#b08d57'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#3a2a10'; c.font = 'bold 26px Georgia'; c.textAlign = 'center'; c.fillText('ASHGROVE & HIJOS', 128, 30); c.font = '16px Georgia'; c.fillText('cajas de caudales · 1921', 128, 52); }), { rough: .3, metal: .9 });
    mesh(new THREE.PlaneGeometry(.26, .065), plate, (s - .07) / 2, s - .18, .027, door);
    door.traverse(c => { if (c.isMesh) c.castShadow = true; });
    return { g, door };
  };

  /* ================= sótano ================= */
  /** banco de trabajo con tornillo de banco, herramientas y estante inferior */
  F.workbench = (x, y, z, w, h, d, ry) => {
    const g = G(x, y, z, ry), m = W.pm('worn_planks', { color: 0x9a8268 });
    for (const a of [-1, 1]) for (const b of [.05, d - .05]) bx(g, m, a * (w / 2 - .05), 0, b, .07, h - .06, .07);
    for (let i = 0; i < 4; i++) bx(g, m, 0, h - .06, d / 8 + i * d / 4, w + .06, .06, d / 4 - .005);
    bx(g, m, 0, .14, d / 2, w - .04, .025, d - .04); bx(g, m, 0, .5, .06, w - .1, .08, .025);
    // tornillo de banco
    const v = G(w / 2 - .12, h, d - .04, 0, g); bx(v, castIron, 0, 0, 0, .14, .07, .1); bx(v, castIron, 0, .07, .03, .14, .05, .04); mesh(cyl(.008, .008, .2, 8), M.chrome, 0, .04, .12, v, { rx: Math.PI / 2 }); mesh(cyl(.006, .006, .14, 6), M.chrome, 0, .04, .22, v, { rz: Math.PI / 2 });
    // martillo, serrucho, clavos
    const hm = G(-.2, h + .015, d * .6, .5, g); mesh(cyl(.012, .014, .3, 8), oak, 0, 0, 0, hm, { rz: Math.PI / 2 }); bx(hm, castIron, .16, -.015, 0, .03, .03, .1);
    const saw = G(.1, h + .003, d * .35, -.3, g); mesh(new THREE.PlaneGeometry(.45, .1), M.rust, 0, 0, 0, saw, { rx: -Math.PI / 2 }); bx(saw, oak, -.27, -.003, 0, .1, .025, .08);
    mesh(cyl(.035, .035, .08, 12, true), M.rust, -.4, h + .04, d * .3, g);
    mesh(lathe([[0, 0], [.05, 0], [.05, .1], [.02, .13], [.008, .2], [0, .2]], 14), W.cm(0x3a5a3a, { rough: .4, metal: .5 }), w / 2 - .3, h, d * .3, g);
    return g;
  };
  /** caldera de hierro fundido con mirilla, manómetro y tuberías; devuelve la puerta y el material del fuego */
  F.boiler = (x, y, z, ry) => {
    const g = G(x, y, z, ry), w = 1.0, h = 1.15, d = .9;
    for (const a of [-1, 1]) for (const b of [-1, 1]) bx(g, castIron, a * (w / 2 - .08), 0, d / 2 + b * (d / 2 - .08), .08, .12, .08);
    mesh(rbox(w, h - .12, d, .05, 3), castIron, 0, .12 + (h - .12) / 2, d / 2, g);
    for (let i = 0; i < 6; i++) bx(g, castIron, 0, .22 + i * .15, d / 2, w + .03, .035, d + .03);
    const fire = new THREE.MeshStandardMaterial({ color: 0x1a0500, emissive: 0xff5010, emissiveIntensity: 0, roughness: 1 });
    bx(g, fire, 0, .3, d + .005, .3, .26, .01);
    const door = new THREE.Group(); door.position.set(-.17, .28, d + .02); door.userData.dynamic = true; g.add(door);
    mesh(rbox(.34, .3, .03, .01, 2), castIron, .17, .15, 0, door); for (let i = 0; i < 4; i++) bx(door, soot, .17, .06 + i * .06, .016, .2, .015, .01);
    mesh(cyl(.012, .012, .08, 8), brass, .3, .15, .04, door, { rx: Math.PI / 2 });
    // manómetro
    const gauge = G(.3, h - .2, d + .02, 0, g); mesh(cyl(.07, .07, .04, 20), brass, 0, 0, 0, gauge, { rx: Math.PI / 2 });
    mesh(new THREE.CircleGeometry(.06, 20), sm(canvasTex(128, 128, (c) => { c.fillStyle = '#efe8d8'; c.beginPath(); c.arc(64, 64, 64, 0, 6.3); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 2; for (let i = 0; i <= 10; i++) { const a = -2.3 + i * .46; c.beginPath(); c.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); c.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); c.stroke(); } c.fillStyle = '#a01010'; c.fillRect(64, 61, 44, 5); c.fillStyle = '#222'; c.font = 'bold 12px Arial'; c.textAlign = 'center'; c.fillText('PRESIÓN', 64, 96); }), { rough: .2 }), 0, 0, .021, gauge);
    // tuberías hacia el techo y el muro
    const pipe = W.cm(0x3a3430, { rough: .5, metal: .8 });
    mesh(cyl(.08, .08, 2.3 - h, 14), pipe, -.25, h + (2.3 - h) / 2 + .05, d / 2, g); mesh(new THREE.TorusGeometry(.12, .08, 10, 14, Math.PI / 2), pipe, -.25 - .12, 2.35, d / 2, g, { rx: 0, rz: 0 }).rotation.set(0, 0, 0);
    mesh(cyl(.08, .08, .9, 14), pipe, -.37 - .45, 2.47, d / 2, g, { rz: Math.PI / 2 });
    mesh(tube([[.3, h, d * .3], [.3, h + .6, d * .3], [.3, 3.1, d * .3]], .03, 12, 8), pipe, 0, 0, 0, g);
    mesh(tube([[w / 2, .6, d * .7], [w / 2 + .3, .6, d * .7], [w / 2 + .35, .6, .2], [w / 2 + .35, 3.1, .2]], .025, 20, 8), pipe, 0, 0, 0, g);
    mesh(cyl(.05, .05, .02, 12), M.rust, w / 2 + .12, .6, d * .7, g, { rz: Math.PI / 2 }); for (let k = 0; k < 3; k++) mesh(box(.012, .1, .012), M.rust, w / 2 + .14, .6, d * .7, g, { rx: k * 1.05 });
    return { g, door, fire };
  };
  /** cuadro de fusibles antiguo: tablero de madera, cuatro interruptores de cuchilla y una lámpara testigo */
  F.fuseBoard = (x, y, z, ry) => {
    const g = G(x, y, z, ry);
    bx(g, W.pm('worn_planks', { color: 0x7a6650 }), 0, 0, .015, .9, .8, .03);
    const levers = [];
    for (let i = 0; i < 4; i++) {
      const px = -.3 + i * .2; bx(g, porcelain, px, .22, .045, .12, .36, .03);
      for (const yy of [.3, .48]) bx(g, M.brass, px, yy, .065, .06, .03, .015);
      const lv = new THREE.Group(); lv.position.set(px, .39, .07); lv.userData.dynamic = true; g.add(lv);
      bx(lv, W.cm(0xb06a3a, { rough: .3, metal: 1 }), 0, 0, 0, .05, .16, .008); mesh(cyl(.012, .012, .08, 8), W.cm(0x111111, { rough: .5 }), 0, .17, 0, lv, { rz: Math.PI / 2 });
      lv.rotation.x = i % 2 ? .5 : -.5; levers.push(lv);
    }
    // casquillos de fusibles (uno vacío)
    const sockets = []; for (let i = 0; i < 4; i++) { const px = -.3 + i * .2; mesh(cyl(.03, .03, .03, 16), porcelain, px, .66, .045, g, { rx: Math.PI / 2 }); sockets.push([px, .66, .07]); }
    const lamp = new THREE.MeshBasicMaterial({ color: 0x5a0a08 }); mesh(new THREE.SphereGeometry(.025, 12, 8), lamp, .36, .1, .05, g).userData.dynamic = true;
    if (Assets.has('power_box_01')) g.add(Assets.place('power_box_01', -.75, .1, .2, .46, .5, .4));
    mesh(cyl(.02, .02, 1.6, 8), W.cm(0x3a3430, { rough: .5, metal: .8 }), .3, 1.6, .04, g);
    return { g, levers, lamp, sockets };
  };
  /** tuberías bajo el techo del sótano */
  F.pipes = (x1, x2, y, z, r = .05) => { const pipe = W.cm(0x3a3430, { rough: .5, metal: .8 }); mesh(cyl(r, r, x2 - x1, 12), pipe, (x1 + x2) / 2, y, z, W.group, { rz: Math.PI / 2 }); for (let xx = x1 + .5; xx < x2; xx += 1.5) mesh(box(.04, .2, .04), M.iron, xx, y + .1, z, W.group); };

  /* ================= baño ================= */
  /** bañera de patas de león, con agua turbia; su largo va en x local */
  F.bathtub = (x, y, z, ry) => {
    const g = G(x, y, z, ry), sx = 2.1;
    const shell = lathe([[0, .14], [.3, .14], [.38, .2], [.43, .45], [.45, .6], [.47, .62], [.47, .64], [.44, .64], [.42, .6], [.4, .45], [.35, .22], [.27, .18], [0, .18]], 40);
    shell.scale(sx, 1, 1); mesh(shell, enamel, 0, 0, 0, g);
    const out = lathe([[.3, .14], [.38, .2], [.43, .45], [.45, .6]], 40); out.scale(sx, 1, 1); mesh(out, W.cm(0x3a1e1a, { rough: .5, metal: .3 }), 0, 0, 0, g); // exterior pintado
    const water = new THREE.CircleGeometry(.39, 40); water.scale(sx * .98, 1, 1); water.rotateX(-Math.PI / 2);
    mesh(water, W.cm(0x2a1c14, { rough: .04, metal: .1, env: 2, transparent: true, opacity: .88 }), 0, .5, 0, g, { cast: false });
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const f = G(a * .72, 0, b * .26, 0, g);
      mesh(lathe([[0, 0], [.05, 0], [.055, .02], [.03, .06], [.035, .11], [.05, .16], [0, .17]], 12), brass, 0, 0, 0, f);
      for (let k = 0; k < 3; k++) mesh(new THREE.SphereGeometry(.018, 8, 6), brass, a * .04 + (k - 1) * .02 * b, .012, b * .035 + (k - 1) * .02 * a, f);
    }
    const tap = G(-sx * .44, .64, 0, 0, g); mesh(tube([[0, 0, 0], [0, .18, 0], [.08, .24, 0], [.16, .18, 0]], .015, 16, 8), chrome, 0, 0, 0, tap);
    for (const b of [-1, 1]) { mesh(cyl(.012, .014, .06, 8), chrome, .02, .05, b * .08, tap); mesh(new THREE.SphereGeometry(.022, 10, 8), porcelain, .02, .09, b * .08, tap); }
    return g;
  };
  /** cortina de ducha sobre la bañera (escondite del baño) */
  D.bathtubCurtain = (g, w, d, h) => {
    const rail = new THREE.EllipseCurve(0, 0, w / 2 + .16, d / 2 + .12), pts = rail.getPoints(40).map(p => [p.x, h, p.y]);
    mesh(tube(pts, .01, 60, 6, true), chrome, 0, 0, 0, g); mesh(cyl(.008, .008, 3.3 - h, 6), chrome, 0, h + (3.3 - h) / 2, 0, g);
    const cg = new THREE.PlaneGeometry(w + .3, h - .45, 40, 8), p = cg.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w + .3) + .5; p.setZ(i, d / 2 + .12 + Math.sin(u * Math.PI * 16) * .03 * (.6 + (.5 - p.getY(i) / (h - .45)) * .4)); }
    cg.computeVertexNormals(); uvScale(cg, w, h);
    const cm = F._curt || (F._curt = sm(canvasTex(128, 128, (c) => { c.fillStyle = '#d8d0c0'; c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(60,90,110,.35)'; for (let i = 0; i < 8; i++) c.fillRect(i * 16, 0, 6, 128); c.fillStyle = 'rgba(80,60,30,.35)'; c.fillRect(0, 100, 128, 28); c.fillStyle = 'rgba(100,10,10,.4)'; c.beginPath(); c.arc(80, 110, 10, 0, 6.3); c.fill(); }, { repeat: true }), { rough: .9, side: THREE.DoubleSide }));
    mesh(cg, cm, 0, .45 + (h - .45) / 2, 0, g);
    for (let i = 0; i < 14; i++) mesh(new THREE.TorusGeometry(.018, .003, 5, 10), chrome, -w / 2 - .05 + i * (w + .1) / 13, h - .02, d / 2 + .12, g);
  };
  /** inodoro con cisterna alta de madera y cadena */
  F.toilet = (x, y, z, ry) => {
    const g = G(x, y, z, ry);
    const bowl = lathe([[0, 0], [.12, 0], [.13, .03], [.1, .1], [.12, .3], [.19, .4], [.2, .42], [0, .42]], 24); bowl.scale(1, 1, 1.3); mesh(bowl, porcelain, 0, 0, .3, g);
    const seat = new THREE.TorusGeometry(.15, .03, 8, 24); seat.scale(1, 1.3, .5); mesh(seat, oak, 0, .44, .3, g, { rx: -Math.PI / 2 });
    mesh(new THREE.CircleGeometry(.12, 20), W.cm(0x2a2416, { rough: .1, env: 2 }), 0, .33, .3, g, { rx: -Math.PI / 2, cast: false });
    mesh(cyl(.02, .02, 1.5, 8), M.oldBrass, 0, 1.15, .06, g);
    mesh(rbox(.45, .24, .2, .02, 2), dark, 0, 2.0, .12, g);
    mesh(new THREE.TorusGeometry(.03, .004, 6, 12), M.oldBrass, .15, 1.82, .2, g);
    const chain = []; for (let i = 0; i < 18; i++) { const t = new THREE.TorusGeometry(.008, .0018, 4, 8); t.rotateY(i % 2 ? Math.PI / 2 : 0); t.translate(.15, 1.82 - i * .016, .22); chain.push(t); }
    mesh(merge(chain), M.oldBrass, 0, 0, 0, g); mesh(lathe([[0, 0], [.015, .005], [.018, .06], [.01, .08], [0, .085]], 10), porcelain, .15, 1.45, .22, g);
    return g;
  };
  /** lavabo de pie */
  F.pedSink = (x, y, z, ry) => {
    const g = G(x, y, z, ry);
    mesh(lathe([[0, 0], [.14, 0], [.15, .02], [.09, .06], [.07, .4], [.1, .7], [.13, .74], [0, .74]], 24), porcelain, 0, 0, .25, g);
    const basin = lathe([[0, .7], [.18, .68], [.27, .8], [.3, .86], [.31, .88], [.28, .88], [.25, .82], [.16, .74], [0, .74]], 32); basin.scale(1.25, 1, 1); mesh(basin, porcelain, 0, 0, .3, g);
    bx(g, porcelain, 0, .76, .07, .55, .12, .06);
    for (const s of [-1, 1]) { mesh(tube([[s * .1, .88, .07], [s * .1, .98, .07], [s * .1, .98, .16], [s * .1, .93, .2]], .009, 12, 6), chrome, 0, 0, 0, g); mesh(new THREE.SphereGeometry(.02, 10, 8), porcelain, s * .1, 1.0, .07, g); }
    return g;
  };
  /** toallero con toalla sucia */
  F.towel = (x, y, z, ry) => {
    const g = G(x, y, z, ry); mesh(cyl(.01, .01, .6, 8), chrome, 0, 1.1, .08, g, { rz: Math.PI / 2 }); for (const s of [-1, 1]) mesh(cyl(.008, .008, .08, 6), chrome, s * .3, 1.1, .04, g, { rx: Math.PI / 2 });
    const t = new THREE.PlaneGeometry(.4, .7, 8, 10), p = t.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 18) * .01 + (p.getY(i) > .3 ? (p.getY(i) - .3) * .3 : 0)); t.computeVertexNormals(); uvScale(t, .4, .7);
    mesh(t, W.pm('hessian_230', { color: 0xd0c4b0, side: THREE.DoubleSide }), 0, .78, .1, g); return g;
  };

  /* ================= dormitorios / infantil ================= */
  /** colchón con almohada y colcha que cae por los lados */
  F.bedding = (x, y, z, w, l, ry, o = {}) => {
    const g = G(x, y, z, ry);
    mesh(rbox(w, .16, l, .05, 3), M.linen, 0, .08, 0, g);
    const pil = mesh(rbox(w * .7, .1, .34, .05, 3), M.linen, 0, .2, -l / 2 + .24, g); pil.rotation.x = -.15;
    F.sheet(0, 0, l * .12, w + .02, .17, l * .76, 0, g, o.color ? W.pm('velour_velvet', { color: o.color }) : M.velvet, .32);
    return g;
  };
  /** sábana o tela que cae sobre una caja de w×h×d (muebles tapados en el ático, colchas) */
  F.sheet = (x, y, z, w, h, d, ry, parent = W.group, mat = M.linen, hang = h) => {
    const g = G(x, y, z, ry, parent), ext = hang + .02, nx = 34, nz = 34;
    const geo = new THREE.PlaneGeometry(w + 2 * ext, d + 2 * ext, nx, nz); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, sd = rnd() * 9;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Z = p.getZ(i), ox = Math.max(0, Math.abs(X) - w / 2), oz = Math.max(0, Math.abs(Z) - d / 2), o = Math.max(ox, oz);
      const sag = o > 0 ? 0 : -.015 * (1 - (X / (w / 2)) ** 2) * (1 - (Z / (d / 2)) ** 2);
      const fold = o > 0 ? Math.sin((ox > oz ? Z : X) * 9 + sd) * .03 * (o / ext) : 0;
      const ex = Math.sign(X) * Math.min(Math.abs(X), w / 2) + Math.sign(X) * (ox ? ox * .12 + .01 : 0) + (oz > ox ? 0 : fold * Math.sign(X));
      const ez = Math.sign(Z) * Math.min(Math.abs(Z), d / 2) + Math.sign(Z) * (oz ? oz * .12 + .01 : 0) + (ox > oz ? 0 : fold * Math.sign(Z));
      p.setXYZ(i, o > 0 ? ex : X, h + .012 + sag - Math.min(o, hang + .01), o > 0 ? ez : Z);
    }
    geo.computeVertexNormals(); uvScale(geo, (w + 2 * ext) / 1, (d + 2 * ext) / 1);
    const m = mesh(geo, mat, 0, 0, 0, g); if (mat.side !== THREE.DoubleSide) { mat.side = THREE.DoubleSide; }
    return g;
  };
  /** caballito balancín (se mece solo); devuelve el grupo dinámico */
  F.rockingHorse = (x, y, z, ry) => {
    const g = G(x, y, z, ry); g.userData.dynamic = true;
    const wood = W.cm(0xe6dccb, { rough: .5 }), red = W.cm(0x8a1a1a, { rough: .5 }), blk = W.cm(0x111111, { rough: .3 });
    for (const s of [-1, 1]) mesh(tube(Array.from({ length: 9 }, (_, i) => { const a = -.55 + i * 1.1 / 8; return [Math.sin(a) * 1.0, 1.0 - Math.cos(a) * 1.0 + .02, s * .16]; }), .022, 24, 6), W.pm('dark_wood', { color: 0x8a5a3a }), 0, 0, 0, g);
    for (const a of [-.32, .32]) for (const s of [-1, 1]) mesh(cyl(.018, .022, .36, 8), wood, a, .23, s * .1, g, { rx: s * .25, rz: -a * .4 });
    const body = mesh(new THREE.SphereGeometry(.2, 18, 12), wood, 0, .5, 0, g); body.scale.set(1.9, .9, .75);
    const neck = mesh(cyl(.07, .1, .32, 12), wood, .32, .66, 0, g); neck.rotation.z = -.7;
    const head = mesh(rbox(.26, .12, .12, .05, 3), wood, .46, .8, 0, g); head.rotation.z = -.5;
    for (const s of [-1, 1]) { mesh(new THREE.SphereGeometry(.016, 8, 6), blk, .44, .84, s * .06, g); mesh(new THREE.ConeGeometry(.025, .07, 6), wood, .36, .93, s * .035, g); }
    const mane = []; for (let i = 0; i < 10; i++) { const t = i / 9; mane.push(tube([[.22 + t * .18, .7 + t * .2, 0], [.18 + t * .18, .74 + t * .2, (i % 2 - .5) * .05], [.14 + t * .16, .7 + t * .18, (i % 2 - .5) * .08]], .012, 6, 4)); }
    mesh(merge(mane), W.cm(0x2a1a10, { rough: 1 }), 0, 0, 0, g);
    mesh(tube([[-.36, .56, 0], [-.48, .48, .02], [-.5, .3, 0]], .03, 10, 6), W.cm(0x2a1a10, { rough: 1 }), 0, 0, 0, g);
    const sad = mesh(new THREE.SphereGeometry(.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), red, -.02, .6, 0, g); sad.scale.set(1.1, .3, 1.1);
    for (let i = 0; i < 6; i++) mesh(new THREE.CircleGeometry(.03, 10), W.cm(0x8a8a8a, { rough: .6 }), -.2 + i * .08, .45 + (i % 2) * .06, .148, g, { cast: false });
    return bake(g);
  };
  /** muñeca de porcelana sentada, con la cara agrietada */
  F.doll = (p, x, y, z, ry, s = 1) => {
    const g = G(x, y, z, ry, p); g.scale.setScalar(s);
    const face = F._dollF || (F._dollF = sm(canvasTex(256, 128, (c) => { c.fillStyle = '#efe2d6'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#e8b0a8'; c.beginPath(); c.arc(100, 70, 9, 0, 6.3); c.arc(156, 70, 9, 0, 6.3); c.fill(); c.fillStyle = '#0a0a0a'; c.beginPath(); c.arc(108, 52, 8, 0, 6.3); c.arc(148, 52, 8, 0, 6.3); c.fill(); c.fillStyle = '#7a1018'; c.fillRect(122, 78, 12, 4); c.strokeStyle = '#3a2a20'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(150, 20); c.lineTo(142, 40); c.lineTo(152, 58); c.lineTo(146, 90); c.stroke(); }), { rough: .25 }));
    mesh(new THREE.SphereGeometry(.07, 20, 14), face, 0, .3, 0, g, { ry: -Math.PI / 2 });
    const hair = mesh(new THREE.SphereGeometry(.075, 16, 10, 0, Math.PI * 2, 0, Math.PI * .55), W.cm(0x5a3418, { rough: .9 }), 0, .31, -.008, g); hair.rotation.x = -.35;
    mesh(lathe([[0, 0], [.13, 0], [.12, .04], [.06, .2], [.04, .24], [0, .24]], 16), W.cm(0x5a6a8a, { rough: .9 }), 0, 0, 0, g);
    for (const sd of [-1, 1]) { mesh(cyl(.018, .02, .16, 8), W.cm(0xefe2d6, { rough: .3 }), sd * .05, .03, .1, g, { rx: Math.PI / 2 }); mesh(cyl(.014, .016, .13, 8), W.cm(0xefe2d6, { rough: .3 }), sd * .085, .15, .03, g, { rz: sd * .4 }); }
    return g;
  };
  /** juego de té de juguete */
  F.teaSet = (p, x, y, z) => {
    const g = G(x, y, z, 0, p);
    mesh(lathe([[0, 0], [.04, 0], [.055, .04], [.05, .08], [.025, .095], [.012, .11], [0, .115]], 16), porcelain, 0, 0, 0, g);
    mesh(tube([[.045, .03, 0], [.08, .05, 0], [.095, .085, 0]], .008, 8, 5), porcelain, 0, 0, 0, g);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + .4; mesh(lathe([[0, 0], [.022, 0], [.03, .035], [.028, .036], [.02, .004], [0, .004]], 12), porcelain, Math.cos(a) * .22, 0, Math.sin(a) * .22, g); mesh(lathe([[0, 0], [.045, 0], [.05, .006], [0, .004]], 14), porcelain, Math.cos(a) * .22, -.001, Math.sin(a) * .22, g); }
    return g;
  };
  /** bloques de madera con letras */
  F.blocks = (p, x, y, z, word = 'MISHI') => {
    const g = G(x, y, z, 0, p);
    [...word].forEach((ch, i) => {
      const m = sm(canvasTex(64, 64, (c) => { c.fillStyle = ['#c84040', '#4060c0', '#40a050', '#d0a030', '#8040a0'][i % 5]; c.fillRect(0, 0, 64, 64); c.fillStyle = '#f4ecd8'; c.fillRect(6, 6, 52, 52); c.fillStyle = '#1a1a1a'; c.font = 'bold 40px Georgia'; c.textAlign = 'center'; c.fillText(ch, 32, 46); }), { rough: .6 });
      const b = new THREE.BoxGeometry(.06, .06, .06); mesh(b, m, i * .075 - (i > 2 ? .07 : 0), .03 + (i > 2 ? .06 : 0), (i > 2 ? .01 : 0), g, { ry: (rnd() - .5) * .5 });
    });
    return g;
  };
  /** escalera de mano de madera entre dos alturas, inclinada hacia +z local */
  F.ladder = (x, y0, z, y1, ry, lean = .5, w = .5) => {
    const g = G(x, y0, z, ry), L = Math.hypot(y1 - y0, lean), a = Math.atan2(lean, y1 - y0), m = W.pm('worn_planks', { color: 0x9a8268 });
    const inner = G(0, 0, 0, 0, g); inner.rotation.x = a;
    for (const s of [-1, 1]) bx(inner, m, s * w / 2, 0, 0, .05, L, .07);
    for (let yy = .25; yy < L - .1; yy += .28) mesh(cyl(.016, .016, w, 8), m, 0, yy, 0, inner, { rz: Math.PI / 2 });
    return g;
  };
  /** trampilla del techo abierta, con su hueco oscuro */
  F.hatch = (x, y, z, ry = 0) => {
    const g = G(x, y, z, ry);
    mesh(new THREE.PlaneGeometry(.86, .86), M.inside, 0, -.004, 0, g, { rx: Math.PI / 2, cast: false });
    for (const [px, pz, w, d] of [[0, -.47, 1.0, .08], [0, .47, 1.0, .08], [-.47, 0, .08, .86], [.47, 0, .08, .86]]) bx(g, M.trim, px, -.05, pz, w, .05, d);
    const lid = G(0, -.02, -.45, 0, g); lid.rotation.x = -1.75; bx(lid, W.pm('worn_planks'), 0, -.02, .43, .84, .04, .84);
    mesh(cyl(.006, .006, .9, 4), M.cord, .3, -.45, 0, g);
    return g;
  };
  /** caja de música con bailarina-gatita; devuelve tapa y figura */
  F.musicBox = (x, y, z, ry) => {
    const g = G(x, y, z, ry), w = .32, h = .13, d = .22, wood = W.pm('dark_wood', { color: 0x6a3a28 });
    bx(g, wood, 0, 0, 0, w, h, d); for (const a of [-1, 1]) for (const b of [-1, 1]) bx(g, M.gold, a * (w / 2 - .01), 0, b * (d / 2 - .01), .025, h + .002, .025);
    bx(g, M.velvet, 0, h - .012, 0, w - .03, .012, d - .03);
    const inlay = sm(canvasTex(128, 64, (c) => { c.fillStyle = '#6a3a28'; c.fillRect(0, 0, 128, 64); c.strokeStyle = '#d4a640'; c.lineWidth = 2; c.strokeRect(6, 6, 116, 52); c.beginPath(); c.ellipse(64, 32, 30, 16, 0, 0, 6.3); c.stroke(); c.fillStyle = '#d4a640'; c.font = 'italic 14px Georgia'; c.textAlign = 'center'; c.fillText('Mishi', 64, 37); }), { rough: .5 });
    mesh(new THREE.PlaneGeometry(w - .02, h - .02), inlay, 0, h / 2, d / 2 + .001, g, { cast: false });
    const lid = new THREE.Group(); lid.position.set(0, h, -d / 2); lid.userData.dynamic = true; g.add(lid);
    bx(lid, wood, 0, 0, d / 2, w, .025, d); bx(lid, chrome, 0, -.001, d / 2, w - .04, .002, d - .04);
    const fig = new THREE.Group(); fig.position.set(0, h, 0); fig.userData.dynamic = true; fig.visible = false; g.add(fig);
    mesh(cyl(.004, .004, .04, 6), M.gold, 0, .02, 0, fig); const cat = G(0, .04, 0, 0, fig);
    mesh(new THREE.SphereGeometry(.022, 12, 8), porcelain, 0, .02, 0, cat).scale.set(1, 1.2, .8); mesh(new THREE.SphereGeometry(.016, 12, 8), porcelain, 0, .05, 0, cat);
    for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(.006, .014, 5), porcelain, s * .009, .066, 0, cat);
    mesh(new THREE.TorusGeometry(.012, .003, 4, 10, Math.PI), porcelain, -.02, .02, 0, cat, { rz: Math.PI / 2 });
    const crank = G(w / 2 + .01, h / 2, 0, 0, g); mesh(cyl(.004, .004, .03, 6), M.gold, .015, 0, 0, crank, { rz: Math.PI / 2 }); bx(crank, M.gold, .03, 0, .015, .006, .03, .006);
    return { g, lid, fig };
  };
  /** máquina de coser negra con filetes dorados */
  F.sewingMachine = (p, x, y, z, ry) => {
    const g = G(x, y, z, ry, p), blk = W.cm(0x0c0c0c, { rough: .25, metal: .3 }), deco = sm(canvasTex(256, 64, (c) => { c.fillStyle = '#0c0c0c'; c.fillRect(0, 0, 256, 64); c.strokeStyle = '#c8a040'; c.lineWidth = 2; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(30 + i * 40, 32, 12, 0, 6.3); c.stroke(); } c.fillStyle = '#c8a040'; c.font = 'italic bold 20px Georgia'; c.textAlign = 'center'; c.fillText('Costurera', 128, 40); }), { rough: .25, metal: .3 });
    bx(g, W.pm('dark_wood', { color: 0x6a4a30 }), 0, 0, 0, .46, .04, .22);
    bx(g, blk, .14, .04, 0, .1, .2, .12); bx(g, blk, -.04, .2, 0, .36, .08, .1); bx(g, blk, -.2, .1, 0, .06, .14, .08);
    mesh(new THREE.PlaneGeometry(.34, .07), deco, -.04, .24, .051, g, { cast: false });
    mesh(cyl(.06, .06, .02, 20), chrome, .2, .22, 0, g, { rx: Math.PI / 2 }); mesh(cyl(.006, .006, .06, 6), chrome, -.2, .08, .01, g);
    for (let i = 0; i < 4; i++) mesh(cyl(.012, .012, .03, 10), W.cm([0xa01818, 0x1a3a8a, 0xe8e0d0, 0x2a6a2a][i], { rough: .8 }), .2 + (i % 2) * .05, .0, .14 + (i >> 1) * .04, g).position.y = .015;
    return g;
  };
  /** maniquí de costura con un vestido a medio hacer */
  F.dressForm = (x, y, z, ry, o = {}) => {
    const g = G(x, y, z, ry), H = o.h || 1.6;
    for (let i = 0; i < 3; i++) { const a = i * 2.094; mesh(cyl(.012, .016, .42, 6), dark, Math.cos(a) * .17, .08, Math.sin(a) * .17, g, { rz: Math.cos(a) * 1.15, rx: -Math.sin(a) * 1.15 }); }
    mesh(cyl(.012, .012, H * .5, 8), chrome, 0, H * .27, 0, g);
    const torso = lathe([[0, 0], [.17, 0], [.2, .1], [.19, .22], [.14, .34], [.16, .44], [.19, .56], [.16, .64], [.06, .7], [.05, .76], [0, .78]], 28); torso.scale(1, 1, .72);
    mesh(torso, W.pm('hessian_230', { color: 0xc8b898 }), 0, H * .5, 0, g);
    mesh(lathe([[0, 0], [.04, 0], [.045, .02], [.02, .04], [0, .05]], 12), dark, 0, H * .5 + .78, 0, g);
    if (o.dress !== false) { const sk = lathe([[.15, .3], [.2, .2], [.3, 0], [.36, -.32], [.37, -.36]], 32); sk.scale(1, 1, .8); mesh(sk, W.pm('velour_velvet', { color: o.color || 0x4a0a14 }), 0, H * .5, 0, g); }
    for (let i = 0; i < 6; i++) { const a = rnd() * 6.3; mesh(new THREE.SphereGeometry(.006, 6, 4), W.cm([0xc01010, 0xe0e0e0, 0x2040c0][i % 3], { rough: .3 }), Math.cos(a) * .16, H * .5 + .45 + rnd() * .15, Math.sin(a) * .12, g); }
    if (o.sheet) F.sheet(0, 0, 0, .4, H * .5 + .78, .36, 0, g, M.linen, H * .5 + .6);
    return g;
  };
  /** vela grande sobre candelero de hierro de pie (capilla) */
  F.candleStand = (x, y, z) => {
    const g = G(x, y, z);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; mesh(tube([[0, .2, 0], [Math.cos(a) * .12, .08, Math.sin(a) * .12], [Math.cos(a) * .18, 0, Math.sin(a) * .18]], .01, 10, 5), castIron, 0, 0, 0, g); }
    mesh(cyl(.012, .012, 1.0, 8), castIron, 0, .65, 0, g); mesh(lathe([[0, 0], [.08, 0], [.09, .02], [.06, .03], [0, .03]], 16), castIron, 0, 1.15, 0, g);
    D.candle(x, y + 1.18, z, 1.6);
    return g;
  };
  /** mesa: tablero con canto, faldón y patas torneadas (style 'turned') o rectas */
  F.table = (x, y, z, w, h, d, ry, o = {}) => {
    const g = G(x, y, z, ry), m = o.mat || dark, t = .045;
    mesh(rbox(w, t, d, .012, 2), m, 0, h - t / 2, 0, g);
    bx(g, m, 0, h - t - .1, d / 2 - .07, w - .16, .1, .025); bx(g, m, 0, h - t - .1, -d / 2 + .07, w - .16, .1, .025);
    bx(g, m, w / 2 - .07, h - t - .1, 0, .025, .1, d - .16); bx(g, m, -w / 2 + .07, h - t - .1, 0, .025, .1, d - .16);
    const leg = o.style === 'square' ? null : lathe([[.028, 0], [.032, .02], [.022, .05], [.024, .2], [.034, .3], [.022, .4], [.026, h * .6], [.034, h - t - .12], [.036, h - t]], 12);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const lx = a * (w / 2 - .07), lz = b * (d / 2 - .07);
      if (leg) mesh(leg.clone(), m, lx, 0, lz, g); else bx(g, m, lx, 0, lz, .055, h - t, .055);
    }
    return g;
  };
  /** mesa redonda de pie central */
  F.roundTable = (x, y, z, r, h, o = {}) => {
    const g = G(x, y, z), m = o.mat || dark;
    mesh(cyl(r, r, .04, 36), m, 0, h - .02, 0, g); mesh(cyl(r - .03, r - .02, .05, 36), m, 0, h - .065, 0, g);
    mesh(lathe([[0, 0], [.05, .02], [.04, .1], [.03, .3], [.05, h * .5], [.03, h * .7], [.05, h - .08], [0, h - .08]], 14), m, 0, 0, 0, g);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; mesh(tube([[0, .12, 0], [Math.cos(a) * .18, .05, Math.sin(a) * .18], [Math.cos(a) * .26, .01, Math.sin(a) * .26]], .022, 10, 6), m, 0, 0, 0, g); }
    return g;
  };
  /** alfombra con flecos en los extremos cortos */
  F.rug = (x, y, z, w, d, rot = 0, m = W.mat.rug) => {
    const g = G(x, y, z, rot);
    mesh(box(w, .01, d), m, 0, .005, 0, g, { cast: false });
    const fr = []; for (const s of [-1, 1]) for (let i = 0; i < Math.floor(d / .025); i++) { const c = new THREE.CylinderGeometry(.003, .003, .07, 3); c.rotateZ(Math.PI / 2 + (rnd() - .5) * .3); c.translate(s * (w / 2 + .03), .004, -d / 2 + .0125 + i * .025); fr.push(c); }
    if (fr.length) mesh(merge(fr), M.linen, 0, 0, 0, g, { cast: false });
    return g;
  };
  /** pizarra infantil: marco blanco con dibujos de tiza */
  F.chalkboard = (x, y, z, ry) => {
    const g = G(x, y, z, ry), tex = canvasTex(512, 340, (c, w, h) => {
      c.fillStyle = '#1e2420'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 30; i++) c.fillRect(Math.random() * w, Math.random() * h, 80, 20);
      c.strokeStyle = 'rgba(240,240,230,.85)'; c.fillStyle = 'rgba(240,240,230,.85)'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.ellipse(140, 220, 60, 42, 0, 0, 6.3); c.stroke(); c.beginPath(); c.arc(140, 150, 36, 0, 6.3); c.stroke();
      c.beginPath(); c.moveTo(112, 126); c.lineTo(106, 96); c.lineTo(126, 116); c.moveTo(168, 126); c.lineTo(174, 96); c.lineTo(154, 116); c.stroke();
      c.beginPath(); c.arc(128, 146, 4, 0, 6.3); c.arc(152, 146, 4, 0, 6.3); c.fill(); c.beginPath(); c.moveTo(200, 220); c.quadraticCurveTo(260, 200, 240, 150); c.stroke();
      c.font = 'bold 44px "Comic Sans MS", cursive'; c.fillText('MISHI', 280, 110); c.font = '28px "Comic Sans MS", cursive'; c.fillText('te quiero', 300, 160);
      c.strokeStyle = 'rgba(200,40,40,.8)'; c.lineWidth = 4; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(300 + i * 22, 220); c.lineTo(300 + i * 22, 290); c.stroke(); } c.beginPath(); c.moveTo(290, 270); c.lineTo(380, 240); c.stroke();
      c.fillStyle = 'rgba(200,40,40,.8)'; c.font = 'bold 26px "Comic Sans MS", cursive'; c.fillText('NO ME DEJES', 270, 325);
    });
    if (Assets.has('hanging_picture_frame_02')) {
      const fr = Assets.place('hanging_picture_frame_02', 0, -.4, 0, 1.0, .8, .05, { fit: 'w' }); g.add(fr);
      const cm = sm(tex, { rough: .95 }); let done = false;
      fr.traverse(c => { if (c.isMesh) { const ms = Array.isArray(c.material) ? c.material : [c.material]; ms.forEach(mm => W.shared.add(mm)); if (!done && ms.some(mm => mm.color && mm.color.getHex() < 0x202020 && !mm.map)) { c.material = cm; done = true; } } });
      if (!done) mesh(new THREE.PlaneGeometry(.88, .55), cm, 0, -.4 + .33, .03, g, { cast: false });
    } else { bx(g, porcelain, 0, -.4, .015, 1, .66, .03); mesh(new THREE.PlaneGeometry(.9, .58), sm(tex), 0, -.07, .031, g); }
    return g;
  };

  return F;
}
