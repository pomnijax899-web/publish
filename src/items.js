import * as THREE from 'three';
import { lathe, cyl, rbox, tube, extrude, merge, canvasTex, scribble } from './decor.js';
import { Assets } from './assets.js';

/* ---------- utilidades: piezas fusionadas por material (los objetos recogibles no pasan por world.finalize) ---------- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function xf(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e); _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2])); g.applyMatrix4(_m); return g;
}
export function parts() {
  const map = new Map();
  const P = {
    add(g, m, p, r, s) { if (p || r || s) xf(g, p, r, s); if (!map.has(m)) map.set(m, []); map.get(m).push(g); return P; },
    build(group = new THREE.Group(), o = {}) {
      for (const [m, gs] of map) { const me = new THREE.Mesh(gs.length > 1 ? merge(gs) : gs[0], m); me.castShadow = o.cast !== false; me.receiveShadow = true; group.add(me); }
      return group;
    },
  };
  return P;
}
const sph = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function itemBuilders(W, D, M) {
  const pbr = W.quality >= 1;
  /** material con textura de lienzo (etiquetas, telas estampadas) */
  const tm = (map, o = {}) => {
    const m = pbr ? new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? .6, metalness: o.metal ?? 0, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, side: o.side ?? THREE.FrontSide, depthWrite: !o.transparent })
      : new THREE.MeshLambertMaterial({ map, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, side: o.side ?? THREE.FrontSide });
    return m;
  };
  const glassM = W.cm(0xdfe8ec, { rough: .03, transparent: true, opacity: .32, env: 2.2, side: THREE.DoubleSide });
  const ironKey = W.cm(0x3a3632, { rough: .55, metal: .9 });

  /* ---------- texturas ---------- */
  const T = {};
  // etiqueta de pila tamaño D (marca inventada): el texto corre a lo largo del cuerpo
  T.battery = () => T._bat || (T._bat = canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = '#101010'; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#7a3a0c'); g.addColorStop(.25, '#e09040'); g.addColorStop(.5, '#a4561a'); g.addColorStop(.75, '#e8a050'); g.addColorStop(1, '#7a3a0c');
    x.fillStyle = g; x.fillRect(0, 0, w, h * .34);
    x.fillStyle = '#d8b46a'; x.fillRect(0, h * .34, w, 4);
    for (const cx of [w * .25, w * .75]) {
      x.save(); x.translate(cx, h * .95); x.rotate(-Math.PI / 2); x.textBaseline = 'middle';
      x.fillStyle = '#f4efe4'; x.font = 'bold 54px Arial, sans-serif'; x.fillText('VOLTA', 0, 0);
      x.fillStyle = '#c8c0b0'; x.font = 'bold 20px Arial, sans-serif'; x.fillText('ALCALINA · LR20', 2, 40);
      x.fillStyle = '#1a1a1a'; x.font = 'bold 46px Arial, sans-serif'; x.fillText('1.5V  +', h * .66, 0);
      x.font = 'bold 18px Arial'; x.fillText('TIPO D', h * .68, 36);
      x.restore();
    }
    x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 1400; i++) x.fillRect(Math.random() * w, Math.random() * h, 1, 1); // rozaduras
  }));
  // serigrafía roja de la botella de leche de vidrio
  T.milk = () => T._milk || (T._milk = canvasTex(512, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#b8141a'; x.textAlign = 'center';
    for (const cx of [w * .25, w * .75]) {
      x.font = 'bold 26px Georgia, serif'; x.fillText('LECHERÍA', cx, 36);
      x.font = 'bold 30px Georgia, serif'; x.fillText('ASHGROVE', cx, 70);
      x.font = 'italic 18px Georgia, serif'; x.fillText('leche fresca · 1 litro', cx, 100);
      x.strokeStyle = '#b8141a'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 80, 112); x.lineTo(cx + 80, 112); x.stroke();
    }
  }));
  T.milkCap = () => T._cap || (T._cap = canvasTex(128, 128, (x, w) => {
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, '#e8e4dc'); g.addColorStop(1, '#a8a090'); x.fillStyle = g; x.fillRect(0, 0, w, w);
    x.fillStyle = '#9a1418'; x.beginPath(); x.arc(64, 64, 50, 0, 6.3); x.fill(); x.fillStyle = '#f2eee6'; x.font = 'bold 22px Georgia'; x.textAlign = 'center'; x.fillText('LECHE', 64, 60); x.font = '14px Georgia'; x.fillText('ENTERA', 64, 82);
  }));
  // tartán de la manta
  T.tartan = () => T._tar || (T._tar = canvasTex(256, 256, (x, w) => {
    x.fillStyle = '#2a3d2a'; x.fillRect(0, 0, w, w);
    const band = (pos, wd, c, a) => { x.globalAlpha = a; x.fillStyle = c; x.fillRect(pos, 0, wd, w); x.fillRect(0, pos, w, wd); x.globalAlpha = 1; };
    for (const o of [0, 128]) { band(o + 10, 40, '#1d2440', .7); band(o + 70, 8, '#8a2020', .8); band(o + 94, 16, '#14141c', .6); band(o + 118, 3, '#c8b070', .7); }
    x.globalAlpha = .12; for (let i = 0; i < w; i += 2) { x.fillStyle = i % 4 ? '#000' : '#fff'; x.fillRect(i, 0, 1, w); } x.globalAlpha = 1; // trama de sarga
  }, { repeat: true }));
  // etiqueta de papel atada a las llaves
  T.tag = (text, c) => canvasTex(128, 64, (x, w, h) => {
    x.fillStyle = '#d8ccb0'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(90,60,30,.15)'; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 20, 0, 6.3); x.fill(); }
    x.fillStyle = c; x.fillRect(0, 0, 10, h); x.fillStyle = '#2a1a10'; x.font = 'italic bold 20px Georgia'; x.textAlign = 'center'; x.fillText(text, w / 2 + 6, h / 2 + 7);
  });
  T.fuseTop = () => T._fz || (T._fz = canvasTex(128, 128, (x, w) => {
    x.fillStyle = '#efe9dc'; x.fillRect(0, 0, w, w); x.fillStyle = '#7a6a40'; x.beginPath(); x.arc(64, 64, 44, 0, 6.3); x.fill();
    x.fillStyle = '#c8b890'; x.beginPath(); x.arc(64, 64, 40, 0, 6.3); x.fill(); x.fillStyle = '#5a4a30'; x.fillRect(30, 60, 68, 7); // tira fusible
    x.fillStyle = '#1a1a1a'; x.font = 'bold 18px Arial'; x.textAlign = 'center'; x.fillText('15 A', 64, 46); x.fillText('250V', 64, 96);
  }));

  /* ---------- piezas reutilizables ---------- */
  /** pila tamaño D: cuerpo con etiqueta, polo + en relieve y base metálica. Eje a lo largo de Y, base en y=0 */
  const battery = (P, p, r) => {
    const R = .0168, L = .0615, lab = M._batLab || (M._batLab = tm(T.battery(), { rough: .35 })), met = M.chrome;
    const body = new THREE.CylinderGeometry(R, R, L - .004, 32, 1, true); body.translate(0, L / 2, 0);
    const top = lathe([[R, L - .002], [R * .96, L], [.006, L], [.0058, L + .0022], [.0045, L + .003], [0, L + .003]], 28);
    const bot = lathe([[0, 0], [R * .9, 0], [R, .002]], 28);
    for (const g of [body]) P.add(xf(g, [0, 0, 0]), lab, p, r);
    P.add(merge([top, bot]), met, p, r);
  };
  /** llave antigua tumbada en el plano XZ (pala hacia +x) */
  const key = (P, m, s = 1, ornate = false) => {
    const k = (v) => v * s;
    P.add(new THREE.TorusGeometry(k(.021), k(.0045), 8, 24), m, [0, k(.0045), 0], [Math.PI / 2, 0, 0]);
    if (ornate) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; P.add(new THREE.TorusGeometry(k(.008), k(.0022), 6, 14), m, [Math.cos(a) * k(.011), k(.0045), Math.sin(a) * k(.011)], [Math.PI / 2, 0, 0]); }
    else P.add(new THREE.TorusGeometry(k(.009), k(.0025), 6, 16), m, [0, k(.0045), 0], [Math.PI / 2, 0, 0]);
    P.add(new THREE.CylinderGeometry(k(.0042), k(.0042), k(.1), 10), m, [k(.071), k(.0045), 0], [0, 0, Math.PI / 2]);
    for (const x of [.028, .036, .052]) P.add(new THREE.CylinderGeometry(k(.0065), k(.0065), k(.004), 12), m, [k(x), k(.0045), 0], [0, 0, Math.PI / 2]);
    P.add(bx(k(.022), k(.006), k(.024)), m, [k(.108), k(.0045), k(.014)]);
    P.add(bx(k(.006), k(.006), k(.012)), m, [k(.101), k(.0045), k(.03)]); P.add(bx(k(.006), k(.006), k(.009)), m, [k(.113), k(.0045), k(.029)]);
    P.add(new THREE.CylinderGeometry(k(.0045), k(.0035), k(.012), 8), m, [k(.124), k(.0045), 0], [0, 0, Math.PI / 2]);
  };
  const keyTag = (P, text, color, ribbon) => {
    P.add(rbox(.07, .003, .035, .002, 1), tm(T.tag(text, color), { rough: .9 }), [-.06, .0015, .04], [0, .5, 0]);
    P.add(tube([[-.004, .006, .01], [-.02, .008, .03], [-.035, .004, .036]], .0014, 12, 4), W.cm(ribbon, { rough: .9 }));
  };

  /* ---------- objetos ---------- */
  const B = {};
  B.pila = () => { // dos pilas tumbadas y una de pie
    const P = parts();
    battery(P, [-.034, .0168, -.005], [0, 0, -Math.PI / 2]); battery(P, [-.03, .0168, .03], [0, .25, -Math.PI / 2]);
    battery(P, [.045, 0, .01], [0, 1.2, 0]);
    return P.build();
  };
  B.leche = () => {
    const P = parts();
    const shell = lathe([[0, 0], [.036, 0], [.0415, .005], [.043, .028], [.043, .14], [.041, .162], [.031, .19], [.0225, .214], [.021, .232], [.0245, .236], [.0245, .246], [.021, .249], [.018, .249]], 32);
    P.add(shell, glassM);
    P.add(lathe([[0, .004], [.038, .004], [.0405, .028], [.0405, .14], [.0385, .16], [.029, .186], [.021, .205], [0, .205]], 28), W.cm(0xf6f3ea, { rough: .35 }));
    const lab = new THREE.CylinderGeometry(.0438, .0438, .07, 32, 1, true); lab.translate(0, .085, 0);
    P.add(lab, M._milkLab || (M._milkLab = tm(T.milk(), { transparent: true, alphaTest: .3, rough: .2, side: THREE.DoubleSide })));
    const cap = new THREE.CylinderGeometry(.0255, .0255, .008, 28); cap.translate(0, .25, 0); P.add(cap, M._capM || (M._capM = [tm(T.milkCap(), { rough: .5 })][0]));
    return P.build();
  };
  B.cepillo = () => { // cepillo de pelo de madera, boca arriba, con pelos de gata enredados
    const P = parts();
    const s = new THREE.Shape(); s.absellipse(0, 0, .042, .06, 0, Math.PI * 2, false);
    const head = extrude(s, .016, .004, 24); const hdl = new THREE.Shape();
    hdl.moveTo(-.012, -.05); hdl.lineTo(-.009, -.17); hdl.quadraticCurveTo(0, -.186, .009, -.17); hdl.lineTo(.012, -.05); hdl.lineTo(-.012, -.05);
    const handle = extrude(hdl, .013, .003, 8);
    const wood = W.pm('dark_wood', { color: 0xb08868 });
    P.add(head, wood, [0, 0, 0], [-Math.PI / 2, 0, 0]); P.add(handle, wood, [0, 0, 0], [-Math.PI / 2, 0, 0]);
    const pad = new THREE.Shape(); pad.absellipse(0, 0, .035, .052, 0, Math.PI * 2, false);
    P.add(extrude(pad, .004, 0, 24), W.cm(0x1a1412, { rough: .7 }), [0, .02, 0], [-Math.PI / 2, 0, 0]);
    const bristles = [];
    for (let i = -3; i <= 3; i++) for (let j = -5; j <= 5; j++) {
      const x = i * .0095 + (j % 2 ? .0047 : 0), z = j * .0092; if ((x / .031) ** 2 + (z / .048) ** 2 > 1) continue;
      const c = new THREE.CylinderGeometry(.0011, .0013, .02, 4); c.translate(x, .034, z); bristles.push(c);
      const t = new THREE.SphereGeometry(.0018, 5, 4); t.translate(x, .044, z); bristles.push(t);
    }
    P.add(merge(bristles), W.cm(0xd8c8a4, { rough: .6 }));
    const fur = [];
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.3, r0 = Math.random() * .02; const p0 = [Math.cos(a) * r0, .04, Math.sin(a) * r0 * 1.4]; fur.push(tube([p0, [p0[0] + (Math.random() - .5) * .04, .046 + Math.random() * .006, p0[2] + (Math.random() - .5) * .05], [p0[0] + (Math.random() - .5) * .07, .041, p0[2] + (Math.random() - .5) * .08]], .0008, 10, 3)); }
    P.add(merge(fur), W.cm(0x8f8c88, { rough: 1 }));
    return P.build(new THREE.Group(), { cast: true });
  };
  B.llave_maestra = () => { const P = parts(); key(P, M.gold, 1.5, true); P.add(tube([[-.03, .006, 0], [-.05, .01, -.01], [-.075, .004, .004]], .0035, 12, 6), W.cm(0x7a0e12, { rough: .9 })); P.add(sph(.008, 10, 8), W.cm(0x7a0e12, { rough: .9 }), [-.078, .006, .006], [0, 0, 0], [1, .7, 1.4]); return P.build(); };
  B.llave_roja = () => { const P = parts(); key(P, M.oldBrass, 1.1); keyTag(P, 'despensa', '#b01818', 0xa01010); return P.build(); };
  B.llave_jardin = () => { const P = parts(); key(P, ironKey, 1.3); keyTag(P, 'jardín', '#2a7a2a', 0x2a6a2a); return P.build(); };
  B.llave_biblioteca = () => { const P = parts(); key(P, M.brass, 1.15, true); keyTag(P, 'biblioteca', '#1a4aa0', 0x1a3a8a); return P.build(); };
  B.fusible = () => { // fusible de tapón de porcelana con rosca de latón
    const P = parts(), thread = [];
    for (let i = 0; i <= 24; i++) { const y = i / 24 * .018; thread.push([.0105 + Math.sin(i / 24 * Math.PI * 10) * .0009, y]); }
    P.add(lathe([[0, 0], [.004, 0], [.006, .001], ...thread, [.012, .019]], 24), M.brass);
    P.add(new THREE.CylinderGeometry(.0175, .016, .02, 6), M.ceramic, [0, .029, 0]);
    P.add(lathe([[.0175, .039], [.0165, .041], [.0145, .042], [0, .042]], 24), M.ceramic);
    const top = new THREE.CircleGeometry(.0128, 24); P.add(top, M._fzT || (M._fzT = tm(T.fuseTop(), { rough: .2 })), [0, .0423, 0], [-Math.PI / 2, 0, 0]);
    return P.build();
  };
  B.linterna_uv = () => { // linterna de luz negra con mango moleteado
    const P = parts(), knurl = [];
    for (let i = 0; i <= 40; i++) knurl.push([.0145 + (i % 2 ? .0012 : 0), .03 + i / 40 * .09]);
    P.add(lathe([[0, 0], [.013, 0], [.0145, .004], [.0145, .03], ...knurl, [.0148, .12], [.017, .13], [.022, .155], [.0225, .175], [.021, .178], [.018, .178]], 28), W.cm(0x1c1c20, { rough: .45, metal: .6 }));
    P.add(lathe([[.0225, .172], [.0235, .174], [.0235, .182], [.019, .183]], 28), M.chrome);
    const lens = new THREE.CircleGeometry(.019, 24); P.add(lens, W.cm(0x7a30ff, { rough: .1, emissive: 0x5a18d0, ei: .7 }), [0, .179, 0], [-Math.PI / 2, 0, 0]);
    P.add(rbox(.009, .006, .014, .002, 1), W.cm(0x3a3a3e, { rough: .8 }), [0, .136, .0185]);
    P.add(new THREE.TorusGeometry(.008, .0018, 6, 14), M.chrome, [0, -.004, 0], [0, 0, 0]);
    const g = P.build(); g.children.forEach(c => { c.rotation.z = -Math.PI / 2; c.position.y = .0225; }); return g;
  };
  B.manta = () => { // manta de lana de tartán doblada, con flecos
    const P = parts(), m = M._tartan || (M._tartan = tm(T.tartan(), { rough: 1 }));
    M._tartan.map.repeat.set(2.5, 2.5);
    for (let i = 0; i < 3; i++) P.add(rbox(.42 - i * .01, .045, .3, .02, 3), m, [i * .006, .022 + i * .043, (i % 2) * .006]);
    const fr = []; for (let i = 0; i < 26; i++) { const c = new THREE.CylinderGeometry(.002, .0015, .04, 3); c.rotateZ(Math.PI / 2 + (Math.random() - .5) * .3); c.translate(.23 + Math.random() * .01, .02 + (i % 3) * .043, -.14 + i * .011); fr.push(c); }
    P.add(merge(fr), W.cm(0x2a3d2a, { rough: 1 }));
    return P.build();
  };
  B.pelota = () => { // ovillo de lana
    const P = parts(), wool = W.cm(0xb84a5c, { rough: 1 }), R = .045;
    P.add(sph(R * .97, 20, 14), wool);
    const loops = [];
    for (let i = 0; i < 26; i++) {
      const ax = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(), pts = [];
      const u = new THREE.Vector3().crossVectors(ax, Math.abs(ax.y) < .9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize(), v = new THREE.Vector3().crossVectors(ax, u);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; pts.push(u.clone().multiplyScalar(Math.cos(a) * R).add(v.clone().multiplyScalar(Math.sin(a) * R)).toArray()); }
      loops.push(tube(pts, .0032, 32, 4, true));
    }
    P.add(merge(loops), wool);
    P.add(tube([[R * .8, -R * .4, .01], [R + .03, -R + .003, .03], [R + .09, -R + .003, -.02], [R + .14, -R + .003, .03]], .0032, 24, 4), wool);
    const g = P.build(); g.children.forEach(c => { c.position.y = R; }); return g;
  };
  /* reliquias del ritual */
  B.reliq_luna = () => { // luna creciente de plata con una gema que brilla
    const P = parts(), R = .06, r = .056, d = .022, xi = (R * R - r * r + d * d) / (2 * d), yi = Math.sqrt(R * R - xi * xi);
    const t1 = Math.atan2(yi, xi), pt = Math.atan2(yi, xi - d), sh = new THREE.Shape();
    for (let i = 0; i <= 32; i++) { const a = t1 + (2 * Math.PI - 2 * t1) * i / 32; i ? sh.lineTo(Math.cos(a) * R, Math.sin(a) * R) : sh.moveTo(Math.cos(a) * R, Math.sin(a) * R); }
    for (let i = 0; i <= 32; i++) { const a = 2 * Math.PI - pt - (2 * Math.PI - 2 * pt) * i / 32; sh.lineTo(d + Math.cos(a) * r, Math.sin(a) * r); }
    const cres = extrude(sh, .012, .003, 4); cres.translate(0, 0, -.006); cres.rotateZ(Math.PI / 2);
    P.add(cres, M.silver, [0, .118, 0]);
    P.add(lathe([[0, 0], [.045, 0], [.046, .008], [.038, .014], [.034, .02], [.012, .026], [.009, .05], [.014, .056], [.006, .062], [0, .062]], 24), W.pm('dark_wood', { color: 0x3a2a24 }));
    P.add(new THREE.IcosahedronGeometry(.016, 1), W.cm(0xbcd4ff, { rough: .05, emissive: 0x6080ff, ei: .9 }), [0, .1, 0]);
    return P.build();
  };
  B.reliq_hogar = () => { // casita relicario de latón con una brasa dentro
    const P = parts(), sh = new THREE.Shape();
    sh.moveTo(-.04, 0); sh.lineTo(.04, 0); sh.lineTo(.04, .05); sh.lineTo(0, .085); sh.lineTo(-.04, .05); sh.lineTo(-.04, 0);
    const win = new THREE.Path(); win.moveTo(-.012, .018); win.lineTo(.012, .018); win.lineTo(.012, .042); win.lineTo(-.012, .042); win.lineTo(-.012, .018); sh.holes.push(win);
    const body = extrude(sh, .06, .002, 2); body.translate(0, .012, -.03); P.add(body, M.oldBrass);
    for (const s of [1, -1]) P.add(bx(.062, .005, .072), M.brass, [s * .021, .084, 0], [0, 0, s * -.72]);
    P.add(bx(.012, .03, .012), M.oldBrass, [.022, .09, .01]);
    P.add(bx(.024, .024, .05), W.cm(0xff6a1a, { emissive: 0xff4a08, ei: 1.4, rough: 1 }), [0, .042, 0]);
    P.add(rbox(.11, .012, .09, .004, 2), W.pm('dark_wood', { color: 0x3a2a24 }), [0, .006, 0]);
    return P.build();
  };
  B.reliq_sangre = () => { // ampolla de cristal con sangre, tapón de oro y soporte de filigrana
    const P = parts();
    P.add(lathe([[0, .012], [.014, .014], [.019, .03], [.019, .085], [.012, .1], [.008, .108], [.009, .114]], 24), glassM);
    P.add(lathe([[0, .015], [.013, .016], [.0175, .03], [.0175, .072], [0, .074]], 20), W.cm(0x5a0008, { rough: .08, emissive: 0x3a0004, ei: .6 }));
    P.add(lathe([[.009, .108], [.0105, .11], [.0105, .124], [.006, .13], [.004, .136], [0, .138]], 16), M.gold);
    P.add(new THREE.TorusGeometry(.024, .002, 6, 24), M.gold, [0, .05, 0], [Math.PI / 2, 0, 0]);
    P.add(new THREE.TorusGeometry(.03, .0025, 6, 24), M.gold, [0, .004, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; P.add(tube([[Math.cos(a) * .03, .004, Math.sin(a) * .03], [Math.cos(a) * .033, .03, Math.sin(a) * .033], [Math.cos(a) * .024, .05, Math.sin(a) * .024]], .0018, 10, 4), M.gold); }
    return P.build();
  };
  B.reliq_hueso = () => { // dos huesos cruzados atados con cordel rojo y un cascabel
    const P = parts(), bone = (L) => merge([new THREE.CylinderGeometry(.007, .0085, L, 10), ...[-1, 1].flatMap(s => [-1, 1].map(t => { const g = sph(.0105, 10, 8); g.translate(t * .0065, s * L / 2, 0); return g; }))]);
    P.add(bone(.15), M.bone, [0, .012, 0], [Math.PI / 2, 0, .55]); P.add(bone(.14), M.bone, [0, .03, 0], [Math.PI / 2, 0, -.55]);
    P.add(new THREE.TorusGeometry(.015, .0028, 6, 16), W.cm(0x8a1010, { rough: .9 }), [0, .02, 0], [0, 0, 0]);
    P.add(tube([[0, .02, .015], [.01, .01, .035], [.008, .004, .05]], .0016, 10, 4), W.cm(0x8a1010, { rough: .9 }));
    P.add(lathe([[0, 0], [.011, .002], [.0115, .006], [.009, .014], [.004, .018], [0, .019]], 14), M.brass, [.008, -.004, .056]);
    return P.build();
  };
  B.pala = () => { // pala oxidada clavada en la tierra
    const g = new THREE.Group();
    if (Assets.has('rusted_spade_01')) {
      const m = Assets.place('rusted_spade_01', 0, -.14, 0, .3, 1.05, .2, { fit: 'h' });
      m.traverse(c => { if (c.isMesh) c.castShadow = true; }); m.rotation.set(.12, .4, .1); g.add(m);
    } else {
      const P = parts(); P.add(new THREE.CylinderGeometry(.016, .018, .75, 10), M.wood, [0, .5, 0]); P.add(bx(.2, .25, .01), M.rust, [0, .02, 0]); P.add(new THREE.TorusGeometry(.05, .01, 6, 12, Math.PI), M.wood, [0, .9, 0]); P.build(g);
    }
    const mound = new THREE.SphereGeometry(.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); mound.scale(1.2, .35, 1); const mm = new THREE.Mesh(mound, M.dirt); mm.position.y = -.02; mm.receiveShadow = true; g.add(mm);
    return g;
  };
  B.agua = () => { // cubo de madera con agua del pozo
    const g = new THREE.Group();
    if (Assets.has('wooden_bucket_01')) g.add(Assets.place('wooden_bucket_01', 0, 0, 0, .32, .3, .32));
    else { const P = parts(); P.add(cyl(.15, .12, .26, 16, true), M.wood, [0, .13, 0]); P.build(g); }
    const w = new THREE.Mesh(new THREE.CircleGeometry(.12, 20), W.cm(0x1a2a34, { rough: .02, metal: .2, env: 2.5 })); w.rotation.x = -Math.PI / 2; w.position.y = .22; g.add(w);
    return g;
  };

  /* botín de los cajones */
  B.venda = () => { // rollo de venda de gasa con la punta suelta y un imperdible
    const P = parts(), gauze = M._gauze || (M._gauze = tm(canvasTex(128, 128, (x, w) => {
      x.fillStyle = '#ece6d8'; x.fillRect(0, 0, w, w); x.strokeStyle = 'rgba(150,140,120,.35)'; x.lineWidth = 1;
      for (let i = 0; i < w; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, w); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    }, { repeat: true }), { rough: 1 }));
    const roll = new THREE.CylinderGeometry(.03, .03, .055, 24, 1); roll.rotateZ(Math.PI / 2); roll.translate(0, .03, 0); P.add(roll, gauze);
    const core = new THREE.CylinderGeometry(.011, .011, .056, 12, 1, true); core.rotateZ(Math.PI / 2); core.translate(0, .03, 0); P.add(core, W.cm(0x8a7a60, { rough: 1, side: THREE.DoubleSide }));
    const tail = new THREE.PlaneGeometry(.054, .09); tail.rotateX(-Math.PI / 2 + .06); tail.translate(0, .002, .072); P.add(tail, gauze);
    P.add(new THREE.TorusGeometry(.008, .0012, 5, 14, Math.PI * 1.7), M.chrome, [.012, .004, .1], [Math.PI / 2, 0, 0]);
    return P.build();
  };
  B.canicas = () => { // tres canicas de vidrio con remolino de color
    const P = parts(), cols = [0x2a7ad8, 0xd83a2a, 0x3ac860];
    [[0, 0], [.028, .012], [.012, -.026]].forEach(([x, z], i) => {
      P.add(sph(.0125, 16, 12), glassM, [x, .0125, z]);
      P.add(new THREE.TorusGeometry(.006, .0022, 6, 12), W.cm(cols[i], { rough: .2, emissive: cols[i], ei: .15 }), [x, .0125, z], [i, i * .7, 0]);
    });
    return P.build();
  };
  B.nota = () => { // hoja doblada y manchada, escrita a mano
    const P = parts(), m = M._nota || (M._nota = tm(canvasTex(256, 192, (x, w, h) => {
      x.fillStyle = '#dccfae'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(110,70,30,.18)'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 8 + Math.random() * 30, 0, 6.3); x.fill(); }
      scribble(x, 16, 26, w - 32, 7, 21);
      x.fillStyle = 'rgba(120,10,10,.5)'; x.beginPath(); x.arc(w * .82, h * .8, 9, 0, 6.3); x.fill();
    }), { rough: .9, side: THREE.DoubleSide }));
    const a = new THREE.PlaneGeometry(.075, .1); a.rotateX(-Math.PI / 2); a.translate(-.0375, .004, 0);
    const b = new THREE.PlaneGeometry(.075, .1); b.rotateX(-Math.PI / 2); b.rotateZ(-.25); b.translate(.036, .013, 0);
    P.add(a, m); P.add(b, m);
    return P.build();
  };

  const MAP = { venda: B.venda, canicas: B.canicas, nota: B.nota, cepillo: B.cepillo, pala: B.pala, leche: B.leche, linterna_uv: B.linterna_uv, llave_maestra: B.llave_maestra, llave_roja: B.llave_roja, llave_jardin: B.llave_jardin, llave_biblioteca: B.llave_biblioteca,
    fusible: B.fusible, manta: B.manta, pelota: B.pelota, reliq_luna: B.reliq_luna, reliq_hogar: B.reliq_hogar, reliq_sangre: B.reliq_sangre, reliq_hueso: B.reliq_hueso, agua_dummy: B.agua, agua: B.agua };
  /** devuelve el modelo de un objeto (Group con base en y=0) */
  const item = (id) => (id.startsWith('pila') ? B.pila : MAP[id] || B.pila)();

  /* destello tenue para encontrar los objetos en la oscuridad */
  const starTex = () => D._star || (D._star = canvasTex(64, 64, (x, w) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(.15, 'rgba(255,240,200,.6)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, w); x.fillStyle = 'rgba(255,250,235,.9)'; x.fillRect(31, 2, 2, 60); x.fillRect(2, 31, 60, 2);
  }));
  let glints = [];
  const glint = (m) => {
    const box = new THREE.Box3().setFromObject(m), h = box.isEmpty() ? .05 : box.max.y - m.position.y;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.position.set(0, Math.max(.03, h * .7), 0); s.scale.setScalar(.13); s.userData.ph = Math.random() * 10; m.add(s); glints.push(s);
    if (glints.length === 1) W.anim.push((dt) => {
      const t = performance.now() / 1000;
      for (const g of glints) { const k = Math.max(0, Math.sin(t * 1.3 + g.userData.ph)); g.material.opacity = .08 + Math.pow(k, 6) * .55; g.material.rotation = t * .4 + g.userData.ph; }
    });
  };

  return { item, glint, itemParts: parts, battery };
}

/**
 * Iconos del inventario: renderiza cada objeto una vez con el renderer del juego y devuelve dataURL por id.
 */
export function makeIcons(R, W, ids, env) {
  const out = {}, S = 96;
  const rt = new THREE.WebGLRenderTarget(S, S);
  const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; lut[i] = Math.round(255 * Math.min(1, v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055)); }
  const sc = new THREE.Scene(); sc.add(new THREE.AmbientLight(0xffffff, 1.1)); if (env) { sc.environment = env; sc.environmentIntensity = 1.5; } const dl = new THREE.DirectionalLight(0xfff0dd, 2.4); dl.position.set(1, 2, 1.5); sc.add(dl);
  const rim = new THREE.DirectionalLight(0x8090ff, .9); rim.position.set(-1.5, .5, -1); sc.add(rim);
  const cam = new THREE.PerspectiveCamera(30, 1, .005, 10), px = new Uint8Array(S * S * 4);
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d'), img = cx.createImageData(S, S);
  const prev = R.getRenderTarget(), prevC = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha();
  R.setClearColor(0x000000, 0);
  for (const id of ids) {
    let o; try { o = W.decor.item(id); } catch (e) { continue; }
    sc.add(o);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2 || .05;
    const dist = r / Math.sin(THREE.MathUtils.degToRad(15)) * 1.05;
    cam.position.set(c.x + dist * .55, c.y + dist * .6, c.z + dist * .6); cam.lookAt(c); cam.near = dist / 20; cam.far = dist * 4; cam.updateProjectionMatrix();
    R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, S, S, px);
    for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = lut[img.data[i]]; img.data[i + 1] = lut[img.data[i + 1]]; img.data[i + 2] = lut[img.data[i + 2]]; } // lineal → sRGB
    cx.putImageData(img, 0, 0); out[id] = cv.toDataURL('image/png');
    sc.remove(o); o.traverse(m => { if (m.isMesh && !m.geometry.userData.keep) m.geometry.dispose(); });
  }
  R.setRenderTarget(prev); R.setClearColor(prevC, prevA); rt.dispose();
  return out;
}
