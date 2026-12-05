import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { boxGeo, paintTex } from './util.js';
import { Assets } from './assets.js';
import { itemBuilders } from './items.js';
import { furnitureBuilders } from './furniture.js';
import { outdoorBuilders } from './outdoor.js';

const V2 = THREE.Vector2, V3 = THREE.Vector3;

/* ---------- utilidades de geometría (UV en metros para que las texturas reales tengan su escala) ---------- */
export const uvScale = (g, su, sv = su) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; };
export const box = (w, h, d) => boxGeo(w, h, d, 1);
export function lathe(pts, seg = 24, phiLen = Math.PI * 2) {
  let len = 0, maxR = 0; for (let i = 0; i < pts.length; i++) { maxR = Math.max(maxR, pts[i][0]); if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); }
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new V2(Math.max(r, 1e-4), y)), seg, 0, phiLen);
  return uvScale(g, Math.PI * 2 * maxR * phiLen / (Math.PI * 2), len);
}
export const cyl = (rt, rb, h, seg = 16, open = false) => uvScale(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), Math.PI * 2 * Math.max(rt, rb), h);
export const rbox = (w, h, d, r, seg = 3) => boxUV(new RoundedBoxGeometry(w, h, d, seg, r));
/** UV planares en metros según la normal (como W.geo): la madera no se estira en tableros redondeados */
export function boxUV(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i), p.getY(i)); else if (ay >= az) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, p.getX(i), p.getY(i)); }
  return g;
}
export const tube = (pts, r, seg = 24, rs = 6, closed = false) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), closed); const g = new THREE.TubeGeometry(c, seg, r, rs, closed); return uvScale(g, c.getLength(), Math.PI * 2 * r); };
export function extrude(shape, depth, bevel = 0, curve = 12) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curve });
}
export const merge = (geos) => { const gs = geos.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a); return n; }); return mergeGeometries(gs, false); };
/** fusiona por material las mallas de un grupo móvil (puertas, juguetes…) en su espacio local: de decenas de piezas a 3-5 draw calls */
export function bake(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), by = new Map(), rm = [], mm = new THREE.Matrix4();
  g.traverse(o => {
    if (!o.isMesh || o === g || Array.isArray(o.material) || o.userData.dynamic) return;
    for (let q = o.parent; q && q !== g; q = q.parent) if (q.userData.dynamic) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
    if (!geo.attributes.uv || !geo.attributes.normal) { geo.dispose(); return; }
    geo.applyMatrix4(mm.multiplyMatrices(inv, o.matrixWorld));
    if (!by.has(o.material)) by.set(o.material, { geos: [], cast: false });
    const b = by.get(o.material); b.geos.push(geo); b.cast ||= o.castShadow; rm.push(o);
  });
  for (const o of rm) { o.parent.remove(o); if (!o.geometry.userData.keep) o.geometry.dispose(); }
  for (const [m, b] of by) {
    const mg = mergeGeometries(b.geos, false); b.geos.forEach(x => x.dispose()); if (!mg) continue;
    mg.computeBoundingSphere(); const me = new THREE.Mesh(mg, m); me.castShadow = b.cast; me.receiveShadow = true; g.add(me);
  }
  return g;
}
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t;
}
/** malla posicionada (y añadida a parent si se da) */
export function mesh(g, m, x = 0, y = 0, z = 0, parent, o = {}) {
  const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.castShadow = o.cast !== false; me.receiveShadow = true;
  if (o.rx) me.rotation.x = o.rx; if (o.ry) me.rotation.y = o.ry; if (o.rz) me.rotation.z = o.rz; if (parent) parent.add(me); return me;
}
/** escritura a mano (notas, diarios, etiquetas) */
export function scribble(x, x0, y0, w, lines, lh = 18, color = 'rgba(30,20,15,.85)') {
  x.strokeStyle = color; x.lineWidth = 1.4; x.lineCap = 'round';
  for (let l = 0; l < lines; l++) {
    let px = x0 + Math.random() * 6; const py = y0 + l * lh, end = x0 + w * (l === lines - 1 ? .5 + Math.random() * .3 : .85 + Math.random() * .15);
    x.beginPath(); x.moveTo(px, py);
    while (px < end) { const s = 4 + Math.random() * 9; x.bezierCurveTo(px + s * .3, py - 6 * Math.random(), px + s * .6, py + 5 * Math.random(), px + s, py + (Math.random() - .5) * 2); px += s; if (Math.random() < .15) { px += 6; x.moveTo(px, py); } }
    x.stroke();
  }
}

export function createDecor(W) {
  const q = W.quality;
  const M = {
    wood: W.pm('wood_cabinet_worn_long'), dark: W.pm('dark_wood', { color: 0x8a7468 }), darker: W.pm('dark_wood', { color: 0x4a3c36 }), oak: W.pm('wood_cabinet_worn_long', { color: 0xc0a890 }),
    brass: W.cm(0xb08d57, { rough: .32, metal: 1 }), oldBrass: W.cm(0x8a6a3a, { rough: .5, metal: 1 }), iron: W.cm(0x2e2c2a, { rough: .62, metal: .85 }), chrome: W.cm(0xd8d8d8, { rough: .14, metal: 1 }),
    ceramic: W.cm(0xf2eee4, { rough: .14 }), enamel: W.cm(0xe6decc, { rough: .3 }), rust: W.pm('rusty_metal_02', { metal: 1, color: 0x9a8a80 }),
    stone: W.pm('mossy_rock'), marble: W.pm('marble_01', { rough: .35, color: 0xd8d0c4 }), burlap: W.pm('hessian_230', { color: 0xb09070 }),
    velvet: W.pm('velour_velvet', { color: 0x5a1416 }), velvetGreen: W.pm('velour_velvet', { color: 0x1e3a2a }), glass: W.cm(0xb8c8d0, { rough: .04, transparent: true, opacity: .28, env: 2 }),
    black: W.cm(0x060606, { rough: 1 }), bone: W.cm(0xe6dcc4, { rough: .55 }), wax: W.mat.wax, paintW: W.cm(0xd6cfc0, { rough: .72 }), cord: W.cm(0x141210, { rough: .9 }),
    linen: W.pm('hessian_230', { color: 0xe8e0d0, scale: 2 }), rubber: W.cm(0x1a1a1a, { rough: .85 }), gold: W.cm(0xd4a640, { rough: .22, metal: 1 }), silver: W.cm(0xc8c8cc, { rough: .2, metal: 1 }),
    bark: W.mat.bark, dirt: W.mat.dirt, plaster: W.mat.plaster, trim: W.mat.trim,
  };
  M.inside = W.cm(0x0a0806, { rough: 1 });
  const D = { M };
  const add = (o) => { W.group.add(o); return o; };
  D.add = add;

  /* ---------- puerta de cuatro cuarterones con pomo y bocallave ---------- */
  D.door = (w, h, t, o = {}) => {
    const g = new THREE.Group(), m = o.exterior ? M.darker : M.dark;
    const st = .11, rl = .12;
    // bastidor: largueros y travesaños
    mesh(box(st, h, t), m, st / 2, h / 2, 0, g); mesh(box(st, h, t), m, w - st / 2, h / 2, 0, g);
    for (const [y0, hh] of [[0, .22], [h * .45, rl], [h - rl, rl]]) mesh(box(w - 2 * st, hh, t), m, w / 2, y0 + hh / 2, 0, g);
    mesh(box(.06, h - .22 - rl, t), m, w / 2, (.22 + h - rl) / 2, 0, g); // montante central
    // cuarterones rehundidos con bisel
    const pw = (w - 2 * st - .06) / 2;
    for (const [y0, y1] of [[.22, h * .45], [h * .45 + rl, h - rl]]) for (const k of [0, 1]) {
      const cx = st + pw / 2 + k * (pw + .06), ph = y1 - y0;
      mesh(box(pw, ph, t * .55), m, cx, (y0 + y1) / 2, 0, g);
      mesh(box(pw - .07, ph - .07, t * .7), m, cx, (y0 + y1) / 2, 0, g); // panel elevado
    }
    // herrajes: placa, pomo de latón y bocallave en ambas caras
    // (todo el herraje en un solo material de latón: la puerta queda en 2 draw calls)
    for (const s of [1, -1]) {
      mesh(box(.05, .18, .008), M.oldBrass, w - .075, 1.0, s * (t / 2 + .004), g);
      const knob = mesh(new THREE.SphereGeometry(.032, 14, 10), M.oldBrass, w - .075, 1.04, s * (t / 2 + .045), g); knob.scale.set(1, 1, .8);
      mesh(cyl(.012, .016, .04, 10), M.oldBrass, w - .075, 1.04, s * (t / 2 + .02), g, { rx: Math.PI / 2 });
      mesh(cyl(.006, .006, .012, 8), M.oldBrass, w - .075, .95, s * (t / 2 + .006), g, { rx: Math.PI / 2 });
    }
    // bisagras
    for (const y of [.25, h - .3]) mesh(cyl(.012, .012, .1, 8), M.oldBrass, 0, y, t / 2, g);
    g.traverse(c => { if (c.isMesh) c.castShadow = true; });
    return bake(g);
  };

  /* ---------- ventana: marco, travesaños, alféizar, vidrio y cortinas ---------- */
  D.window = (lvl, x, z, axis, n, w, h, y0) => {
    const Yl = [-3.6, 0, 3.6, 7.2][lvl], yc = Yl + y0 + h / 2, off = .1;
    for (const s of [n, -n]) {
      const inside = s === n;
      const g = new THREE.Group();
      g.position.set(axis === 'x' ? x : x + s * off, yc, axis === 'x' ? z + s * off : z);
      g.rotation.y = axis === 'x' ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2);
      // vidrio: dentro, vista nocturna (se ilumina con relámpagos); fuera, vidrio oscuro con reflejos
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inside ? W.mat.glass : W.mat.glassOut); gl.position.z = .006; g.add(gl);
      const fm = inside ? M.paintW : M.dark, d = .05;
      mesh(box(w + .2, .1, d), fm, 0, h / 2 + .05, d / 2, g); mesh(box(w + .2, .08, d), fm, 0, -h / 2 - .04, d / 2, g);
      mesh(box(.1, h, d), fm, -w / 2 - .05, 0, d / 2, g); mesh(box(.1, h, d), fm, w / 2 + .05, 0, d / 2, g);
      mesh(box(.035, h, .03), fm, 0, 0, .02, g); for (const yy of [-h / 6, h / 6]) mesh(box(w, .03, .03), fm, 0, yy, .02, g);
      mesh(box(w + .32, .045, .16), inside ? M.dark : M.stone, 0, -h / 2 - .1, .08, g); // alféizar
      if (inside && lvl >= 1 && lvl <= 2) {
        // barra y cortinas de terciopelo con pliegues
        mesh(cyl(.014, .014, w + .7, 8), M.oldBrass, 0, h / 2 + .2, .12, g, { rz: Math.PI / 2 });
        for (const k of [-1, 1]) { mesh(new THREE.SphereGeometry(.03, 10, 8), M.oldBrass, k * (w / 2 + .35), h / 2 + .2, .12, g); D.curtain(g, k * (w / 2 + .1), h / 2 + .18, .14, .5, h + .75, lvl === 2 ? M.velvetGreen : M.velvet, k); }
      }
      g.updateMatrixWorld(true); add(g);
    }
  };
  /** cortina: tela con pliegues verticales, recogida hacia el centro con un lazo */
  D.curtain = (parent, x, top, z, w, h, m, side) => {
    const g = new THREE.PlaneGeometry(w, h, 28, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w + .5, v = (p.getY(i) + h / 2) / h; // v=1 arriba
      const tie = .38, pinch = v < tie + .05 && v > tie - .05 ? 1 : 0;
      const gather = 1 - .55 * Math.exp(-((v - tie) ** 2) / .02);
      p.setX(i, (p.getX(i) + side * w * .15 * (1 - gather)) * gather);
      p.setZ(i, Math.sin(u * Math.PI * 7) * .03 * (1 - pinch * .5) + (1 - v) * .02);
    }
    g.computeVertexNormals(); uvScale(g, w, h);
    const c = new THREE.Mesh(g, m); c.position.set(x, top - h / 2, z); c.castShadow = true; c.receiveShadow = true;
    m.side = THREE.DoubleSide; parent.add(c);
    mesh(new THREE.TorusGeometry(.06, .012, 6, 14), M.oldBrass, x + side * .02, top - h * .62, z + .03, parent);
  };

  /* ---------- lámparas de techo ---------- */
  D.lamp = (kind, x, y, z) => {
    const ceil = Math.ceil((y + .3) / 3.6) * 3.6 - .3; // techo de ese piso
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x1a1410 });
    const bulbs = [];
    if ((kind === 'chand' || kind === 'crystal') && Assets.has(kind === 'chand' ? 'Chandelier_01' : 'Chandelier_03')) {
      const name = kind === 'chand' ? 'Chandelier_01' : 'Chandelier_03', hh = kind === 'chand' ? .8 : .95;
      W.model(name, x, ceil - hh, z, 1, hh, 1, { fit: 'h' });
      const r = kind === 'chand' ? .25 : .27, by = kind === 'chand' ? ceil - hh + .37 : ceil - hh + .42, n = kind === 'chand' ? 6 : 8;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (kind === 'chand' ? .5 : 0); bulbs.push([x + Math.cos(a) * r, by, z + Math.sin(a) * r, .028]); }
    } else if (kind === 'lantern' && Assets.has('Lantern_01')) {
      W.model('Lantern_01', x, y - .1, z, .2, .32, .2, { fit: 'h' }); mesh(cyl(.004, .004, ceil - y - .2, 4), M.iron, x, (ceil + y + .2) / 2, z, add(new THREE.Group()));
      bulbs.push([x, y + .02, z, .02]);
    } else {
      const cordLen = ceil - y - .12; const g = add(new THREE.Group()); g.position.set(x, y, z);
      mesh(cyl(.004, .004, cordLen, 5), M.cord, 0, .12 + cordLen / 2, 0, g); mesh(cyl(.035, .035, .015, 12), M.iron, 0, ceil - y - .008, 0, g);
      mesh(cyl(.016, .018, .06, 10), kind === 'bulb' ? M.oldBrass : M.iron, 0, .1, 0, g);
      if (kind === 'pendant') mesh(lathe([[.02, .1], [.06, .085], [.15, .02], [.2, -.02], [.198, -.03], [.145, .01], [.055, .075], [.018, .09]], 20), W.cm(0x23362c, { rough: .4, metal: .3, side: THREE.DoubleSide }), 0, 0, 0, g);
      bulbs.push([x, y + .02, z, kind === 'bulb' ? .03 : .032]);
    }
    const bg = merge(bulbs.map(([bx, by, bz, r]) => { const s = new THREE.SphereGeometry(r, 10, 8); s.scale(1, 1.25, 1); s.translate(bx, by, bz); return s; }));
    const glow = new THREE.Mesh(bg, glowMat); glow.userData.dynamic = true; add(glow);
    return glow;
  };

  /* ---------- cuadros: marco tallado real con lienzo propio ---------- */
  /** el lienzo del marco usa UV glTF (origen arriba) y solo una parte del atlas: la textura se ajusta a ese rectángulo */
  const fitCanvas = (tex, geo) => {
    const uv = geo.attributes.uv; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const t = tex.clone(); t.flipY = false; t.repeat.set(1 / (u1 - u0), 1 / (v1 - v0)); t.offset.set(-u0 / (u1 - u0), -v0 / (v1 - v0)); t.needsUpdate = true; return t;
  };
  D.painting = (x, y, z, ry, kind = 'portrait') => {
    // 'model': conserva el óleo original del marco; 'portrait': retrato de la familia; otro: textura pintada
    const tex = kind === 'model' ? null : kind === 'portrait' ? D.portraitTex() : ['cat', 'sea', 'lady', 'house', 'flowers'].includes(kind) ? D.oilTex(kind) : paintTex(kind, '');
    const g = add(new THREE.Group()); g.position.set(x, y, z); g.rotation.y = ry;
    if (Assets.has('fancy_picture_frame_01')) {
      const fr = Assets.place('fancy_picture_frame_01', 0, -.55, .04, 1.25, 1.1, .05, { fit: 'stretch', k: 1.4 }); fr.rotation.set(0, 0, 0);
      fr.traverse(c => { if (c.isMesh) { const ms = Array.isArray(c.material) ? c.material : [c.material]; ms.forEach(mm => W.shared.add(mm)); if (tex && (/canvas/i.test(c.name) || /canvas/i.test(c.material.name))) { let cm = D._canvasM?.get(tex); if (!cm) { const t2 = fitCanvas(tex, c.geometry); cm = W.quality >= 1 ? new THREE.MeshStandardMaterial({ map: t2, roughness: .85 }) : new THREE.MeshLambertMaterial({ map: t2 }); (D._canvasM ||= new Map()).set(tex, cm); } W.shared.add(cm); c.material = cm; } } });
      g.add(fr);
    } else {
      mesh(box(1.2, 1.2, .04), M.brass, 0, 0, 0, g); const cv = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), new THREE.MeshStandardMaterial({ map: tex, roughness: .9 })); cv.position.z = .021; g.add(cv);
    }
    return g;
  };
  D.portraitTex = () => D._pt || (D._pt = canvasTex(512, 400, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h * .45, 20, w / 2, h / 2, w * .7); g.addColorStop(0, '#5a4630'); g.addColorStop(1, '#140e08'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const people = [[140, 210, 46, '#3a2a20'], [256, 180, 54, '#20181a'], [372, 214, 42, '#2a2030']];
    for (const [px, py, r, c] of people) {
      x.fillStyle = c; x.beginPath(); x.ellipse(px, py + r * 2.3, r * 1.25, r * 1.6, 0, 0, 6.3); x.fill();
      const fg = x.createRadialGradient(px - r * .3, py - r * .3, 4, px, py, r); fg.addColorStop(0, '#c8a888'); fg.addColorStop(1, '#6a5040'); x.fillStyle = fg; x.beginPath(); x.ellipse(px, py, r * .78, r, 0, 0, 6.3); x.fill();
      x.fillStyle = '#1a1210'; x.beginPath(); x.ellipse(px, py - r * .55, r * .85, r * .5, 0, Math.PI, 6.3); x.fill();
      // ojos rayados (alguien los tachó)
      x.strokeStyle = 'rgba(90,0,0,.85)'; x.lineWidth = 6; x.beginPath(); x.moveTo(px - r * .5, py - r * .15); x.lineTo(px + r * .5, py - r * .05); x.stroke();
    }
    // la gatita en brazos de la niña
    x.fillStyle = '#9a9a96'; x.beginPath(); x.ellipse(372, 300, 30, 20, 0, 0, 6.3); x.fill(); x.beginPath(); x.ellipse(392, 282, 14, 13, 0, 0, 6.3); x.fill();
    x.fillStyle = '#7aff9a'; x.fillRect(388, 279, 4, 3); x.fillRect(396, 279, 4, 3);
    x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 3000; i++) x.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    x.fillStyle = '#c9b08a'; x.font = 'italic 22px Georgia, serif'; x.textAlign = 'center'; x.fillText('Familia Ashgrove — 1987', w / 2, h - 18);
  }));

  /** óleos procedurales: composición + pinceladas que remuestrean el color + barniz amarillento, craquelado y viñeta */
  D.oilTex = (kind) => (D._oil ||= {})[kind] || (D._oil[kind] = canvasTex(512, 384, (x, w, h) => {
    let sd = [...kind].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    const grad = (x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
    const rad = (cx, cy, r0, r1, stops) => { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
    const ell = (cx, cy, rx, ry, c, a = 0) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, a, 0, 6.3); x.fill(); };
    const poly = (pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.fill(); };
    if (kind === 'cat') { // retrato de Mishi sobre un cojín de terciopelo
      x.fillStyle = rad(w * .5, h * .4, 10, w * .7, [[0, '#4a4a2e'], [.6, '#1e2216'], [1, '#0a0b08']]); x.fillRect(0, 0, w, h);
      ell(w / 2, h * .9, 170, 46, '#5a1418'); ell(w / 2, h * .86, 150, 30, '#7a2228');
      ell(w / 2, h * .66, 92, 104, '#121012'); ell(w / 2 - 40, h * .82, 26, 18, '#151214'); ell(w / 2 + 40, h * .82, 26, 18, '#151214');
      ell(w / 2, h * .36, 62, 56, '#141214');
      poly([[w / 2 - 58, h * .3], [w / 2 - 44, h * .08], [w / 2 - 14, h * .24]], '#141214'); poly([[w / 2 + 58, h * .3], [w / 2 + 44, h * .08], [w / 2 + 14, h * .24]], '#141214');
      poly([[w / 2 - 50, h * .27], [w / 2 - 43, h * .13], [w / 2 - 24, h * .24]], '#3a2224'); poly([[w / 2 + 50, h * .27], [w / 2 + 43, h * .13], [w / 2 + 24, h * .24]], '#3a2224');
      for (const s of [-1, 1]) { ell(w / 2 + s * 24, h * .35, 13, 10, '#b8c83a'); ell(w / 2 + s * 24, h * .35, 3.5, 9, '#050505'); ell(w / 2 + s * 21, h * .33, 2.5, 2, 'rgba(255,255,230,.9)'); }
      ell(w / 2, h * .42, 6, 4, '#4a2a2e'); x.strokeStyle = 'rgba(200,200,190,.5)'; x.lineWidth = 1.2; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(w / 2 + s * 12, h * .43 + i * 4); x.lineTo(w / 2 + s * 80, h * .4 + i * 10 - 6); x.stroke(); }
      x.strokeStyle = '#8a1a1a'; x.lineWidth = 9; x.beginPath(); x.ellipse(w / 2, h * .5, 46, 14, 0, .2, Math.PI - .2); x.stroke(); ell(w / 2, h * .55, 8, 8, '#c8a040');
      x.strokeStyle = '#121012'; x.lineWidth = 18; x.lineCap = 'round'; x.beginPath(); x.moveTo(w / 2 + 80, h * .82); x.quadraticCurveTo(w / 2 + 150, h * .78, w / 2 + 130, h * .55); x.stroke();
    } else if (kind === 'sea') { // tempestad con faro
      x.fillStyle = grad(0, 0, 0, h * .62, [[0, '#1a1e26'], [.5, '#3a4048'], [1, '#6a6a60']]); x.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) ell(r() * w, r() * h * .45, 60 + r() * 90, 18 + r() * 20, `rgba(${20 + r() * 30 | 0},${22 + r() * 30 | 0},${28 + r() * 30 | 0},.55)`, (r() - .5) * .3);
      x.fillStyle = grad(0, h * .58, 0, h, [[0, '#1e3a3a'], [1, '#081414']]); x.fillRect(0, h * .58, w, h);
      for (let i = 0; i < 40; i++) { const yy = h * .6 + r() * h * .4, xx = r() * w; x.strokeStyle = `rgba(200,210,200,${.15 + r() * .35})`; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(xx, yy); x.quadraticCurveTo(xx + 20, yy - 10 - r() * 12, xx + 40 + r() * 30, yy); x.stroke(); }
      poly([[w * .78, h * .62], [w * .98, h * .62], [w, h * .7], [w * .72, h * .7]], '#141210'); poly([[w * .84, h * .62], [w * .86, h * .3], [w * .9, h * .3], [w * .92, h * .62]], '#cfc4b0');
      x.fillStyle = '#8a1a1a'; x.fillRect(w * .855, h * .4, w * .06, h * .04); x.fillRect(w * .86, h * .5, w * .055, h * .04);
      ell(w * .88, h * .28, 16, 12, 'rgba(255,230,150,.95)'); x.fillStyle = 'rgba(255,230,150,.12)'; poly([[w * .88, h * .28], [0, h * .12], [0, h * .3]], 'rgba(255,230,150,.12)');
      poly([[w * .18, h * .7], [w * .34, h * .7], [w * .31, h * .76], [w * .2, h * .76]], '#120e0c'); x.fillStyle = '#120e0c'; x.fillRect(w * .255, h * .45, 4, h * .25); poly([[w * .26, h * .47], [w * .33, h * .66], [w * .26, h * .66]], '#c8c0a8');
    } else if (kind === 'lady') { // dama victoriana con los ojos tachados
      x.fillStyle = rad(w * .5, h * .35, 10, w * .6, [[0, '#4a3a2a'], [1, '#0e0a08']]); x.fillRect(0, 0, w, h);
      ell(w / 2, h * 1.02, 150, 150, '#1a1218'); poly([[w / 2 - 60, h * .66], [w / 2 + 60, h * .66], [w / 2 + 25, h * .58], [w / 2 - 25, h * .58]], '#1a1218');
      x.fillStyle = '#d8ccb8'; x.beginPath(); x.moveTo(w / 2 - 30, h * .62); x.lineTo(w / 2, h * .72); x.lineTo(w / 2 + 30, h * .62); x.fill(); ell(w / 2, h * .72, 10, 12, '#6a1a2a');
      x.fillStyle = '#c8a88a'; x.fillRect(w / 2 - 16, h * .48, 32, h * .12);
      ell(w / 2, h * .38, 46, 60, rad(w / 2 - 12, h * .34, 4, 60, [[0, '#e0c4a8'], [1, '#8a6a52']]));
      ell(w / 2, h * .24, 56, 36, '#2a1a12'); ell(w / 2, h * .14, 28, 24, '#2a1a12'); ell(w / 2 - 44, h * .36, 14, 34, '#2a1a12'); ell(w / 2 + 44, h * .36, 14, 34, '#2a1a12');
      ell(w / 2, h * .5, 12, 5, '#8a4a4a');
      x.strokeStyle = 'rgba(20,6,6,.95)'; x.lineWidth = 4; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(w / 2 - 38 + r() * 8, h * .36 + r() * 12 - 6); x.lineTo(w / 2 + 38 - r() * 8, h * .38 + r() * 12 - 6); x.stroke(); }
    } else if (kind === 'house') { // la casa Ashgrove de noche
      x.fillStyle = grad(0, 0, 0, h, [[0, '#0a0e1a'], [.6, '#1e2434'], [1, '#141410']]); x.fillRect(0, 0, w, h);
      ell(w * .78, h * .2, 28, 28, '#e8e0c0'); x.fillStyle = rad(w * .78, h * .2, 20, 120, [[0, 'rgba(230,220,180,.35)'], [1, 'rgba(230,220,180,0)']]); x.fillRect(0, 0, w, h);
      x.fillStyle = '#101210'; x.fillRect(0, h * .8, w, h * .2);
      poly([[w * .22, h * .78], [w * .22, h * .44], [w * .5, h * .24], [w * .78, h * .44], [w * .78, h * .78]], '#16141a'); x.fillStyle = '#16141a'; x.fillRect(w * .62, h * .26, 18, 50);
      for (const [wx, wy, lit] of [[.3, .5, 1], [.42, .5, 0], [.58, .5, 0], [.7, .5, 1], [.3, .64, 0], [.7, .64, 1], [.5, .36, 1]]) { x.fillStyle = lit ? '#e8b048' : '#0a0a0c'; x.fillRect(w * wx - 9, h * wy - 13, 18, 26); }
      x.fillStyle = '#0a0806'; x.fillRect(w * .47, h * .66, 30, h * .12);
      x.strokeStyle = '#0a0a0a'; x.lineCap = 'round'; const tree = (tx, ty, l, a, d) => { if (d > 6) return; x.lineWidth = Math.max(1, 9 - d * 1.5); const ex = tx + Math.sin(a) * l, ey = ty - Math.cos(a) * l; x.beginPath(); x.moveTo(tx, ty); x.lineTo(ex, ey); x.stroke(); tree(ex, ey, l * .72, a - .35 - r() * .3, d + 1); tree(ex, ey, l * .7, a + .3 + r() * .3, d + 1); };
      tree(w * .1, h * .86, 60, -.05, 0); tree(w * .92, h * .88, 54, .1, 0);
    } else { // flores marchitas
      x.fillStyle = rad(w * .45, h * .4, 10, w * .65, [[0, '#3a2e22'], [1, '#0c0907']]); x.fillRect(0, 0, w, h);
      x.fillStyle = '#2a1e14'; x.fillRect(0, h * .78, w, h * .22);
      ell(w / 2, h * .66, 50, 70, rad(w / 2 - 18, h * .6, 4, 70, [[0, '#9aa8a8'], [1, '#2a3434']])); ell(w / 2, h * .48, 26, 8, '#1a2222');
      x.strokeStyle = '#3a4a22'; x.lineWidth = 3; const heads = [];
      for (let i = 0; i < 9; i++) { const a = -1.2 + i * .3 + (r() - .5) * .2, l = 90 + r() * 60, hx = w / 2 + Math.sin(a) * l, hy = h * .48 - Math.cos(a) * l * .9 + (Math.abs(a) > .8 ? 40 : 0); x.beginPath(); x.moveTo(w / 2, h * .5); x.quadraticCurveTo(w / 2 + Math.sin(a) * l * .4, h * .3, hx, hy); x.stroke(); heads.push([hx, hy]); }
      for (const [hx, hy] of heads) { const c = ['#6a1418', '#8a2a20', '#5a3020', '#7a5a3a'][r() * 4 | 0]; for (let k = 0; k < 6; k++) ell(hx + (r() - .5) * 18, hy + (r() - .5) * 14, 8 + r() * 6, 6 + r() * 5, c, r() * 3); }
      for (let i = 0; i < 7; i++) ell(w * .3 + r() * w * .4, h * .8 + r() * 30, 7, 4, '#5a1a18', r() * 3);
    }
    // pinceladas: remuestrea la imagen y la repinta con trazos cortos orientados
    const img = x.getImageData(0, 0, w, h).data;
    for (let i = 0; i < 5200; i++) {
      const px = r() * w | 0, py = r() * h | 0, o = (py * w + px) * 4, a = r() * Math.PI, l = 3 + r() * 7;
      x.strokeStyle = `rgba(${img[o]},${img[o + 1]},${img[o + 2]},.55)`; x.lineWidth = 1.5 + r() * 2.5; x.lineCap = 'round';
      x.beginPath(); x.moveTo(px - Math.cos(a) * l, py - Math.sin(a) * l); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
    // barniz amarillento, craquelado y viñeta
    x.globalCompositeOperation = 'multiply'; x.fillStyle = '#e8d098'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    x.strokeStyle = 'rgba(10,6,2,.22)'; x.lineWidth = .7;
    for (let i = 0; i < 160; i++) { let cx = r() * w, cy = r() * h; x.beginPath(); x.moveTo(cx, cy); for (let k = 0; k < 5; k++) { cx += (r() - .5) * 26; cy += (r() - .5) * 26; x.lineTo(cx, cy); } x.stroke(); }
    x.fillStyle = rad(w / 2, h / 2, h * .35, w * .72, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.6)']]); x.fillRect(0, 0, w, h);
  }));

  /* ---------- vela de cera con goteos (+ candelero opcional) ---------- */
  D.candle = (x, y, z, s = 1, holder = 'none') => {
    const g = add(new THREE.Group()); g.position.set(x, y, z);
    let base = 0;
    if (holder === 'stick') { mesh(lathe([[.05, 0], [.052, .008], [.03, .016], [.012, .03], [.01, .1], [.018, .11], [.03, .12], [.026, .13]], 14), M.oldBrass, 0, 0, 0, g); base = .13; }
    const hgt = (.11 + Math.random() * .08) * s, r = .022 * s;
    mesh(lathe([[r, 0], [r * 1.02, hgt * .6], [r * .97, hgt], [r * .6, hgt + .004], [.002, hgt + .003]], 14), M.wax, 0, base, 0, g);
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.3, d = mesh(cyl(.004 * s, .006 * s, hgt * (.3 + Math.random() * .4), 6), M.wax, Math.cos(a) * r, base + hgt * .7, Math.sin(a) * r, g); d.position.y -= d.geometry.parameters?.height / 2 || 0; }
    mesh(cyl(.0015, .0015, .012, 4), M.black, 0, base + hgt + .008, 0, g);
    W.flameSprite(x, y + base + hgt + .045 * s, z, s);
    return g;
  };

  /* ---------- escaleras: peldaños, contrahuellas, zancas y bajo-escalera ---------- */
  D.stairs = (r, o = {}) => {
    const ax = r.axis, len = ax === 'x' ? r.x2 - r.x1 : r.z2 - r.z1, wid = ax === 'x' ? r.z2 - r.z1 : r.x2 - r.x1;
    const lowAtMin = r.ya < r.yb, y0 = Math.min(r.ya, r.yb), rise = Math.abs(r.yb - r.ya), n = Math.round(rise / (o.open ? .2 : .18)), th = rise / n, tr = len / n;
    const g = add(new THREE.Group());
    const at = (u, v, y) => ax === 'x' ? [r.x1 + u, y, r.z1 + v] : [r.x1 + v, y, r.z1 + u]; // u a lo largo, v a lo ancho
    const L = Math.hypot(len, rise), ang = Math.atan2(rise, len) * (lowAtMin ? 1 : -1);
    const tilt = (me) => { if (ax === 'x') me.rotation.z = ang; else me.rotation.x = -ang; return me; };
    const hAt = (u) => y0 + rise * (lowAtMin ? u / len : 1 - u / len);
    if (o.open) {
      // escalera de buhardilla: peldaños abiertos entre dos zancas gruesas y pasamanos a ambos lados
      const wood = W.pm('worn_planks', { color: 0x9a8268 }), dw = wid - .1;
      for (let i = 0; i < n; i++) {
        const k = lowAtMin ? i : n - 1 - i, [px, , pz] = at((k + .5) * tr, wid / 2, 0), ytop = y0 + (i + 1) * th;
        mesh(ax === 'x' ? box(.27, .045, dw) : box(dw, .045, .27), wood, px, ytop - .022, pz, g);
        const [cx, , cz] = at((k + .5) * tr + (lowAtMin ? .1 : -.1), wid / 2, 0); // listón de refuerzo bajo el peldaño
        mesh(ax === 'x' ? box(.04, .04, dw) : box(dw, .04, .04), M.dark, cx, ytop - .065, cz, g);
      }
      for (const v of [.03, wid - .03]) { const [sx, , sz] = at(len / 2, v, 0); tilt(mesh(ax === 'x' ? box(L + .12, .26, .06) : box(.06, .26, L + .12), wood, sx, y0 + rise / 2 - .02, sz, g)); }
      for (const v of [-.035, wid + .035]) {
        const p0 = at(0, v, y0 + .92), p1 = at(len, v, y0 + rise + .92);
        mesh(tube([p0, at(len * .5, v, hAt(len * .5) + .92), p1], .024, 12, 8), M.dark, 0, 0, 0, g);
        for (const u of [.12, len * .36, len * .66, len - .12]) { const hb = hAt(u), [qx, , qz] = at(u, v, 0); mesh(cyl(.018, .018, .92, 8), M.dark, qx, hb + .46, qz, g); }
      }
      return g;
    }
    for (let i = 0; i < n; i++) {
      const k = lowAtMin ? i : n - 1 - i, u = (k + .5) * tr, ytop = y0 + (i + 1) * th;
      const [px, , pz] = at(u, wid / 2, 0);
      const tread = ax === 'x' ? box(tr + .03, .045, wid) : box(wid, .045, tr + .03);
      mesh(tread, W.mat.stairs, px, ytop - .022, pz, g);
      const ru = lowAtMin ? k * tr + .01 : (k + 1) * tr - .01; const [rx, , rz] = at(ru, wid / 2, 0);
      mesh(ax === 'x' ? box(.02, th, wid - .02) : box(wid - .02, th, .02), M.paintW, rx, ytop - th / 2 - .02, rz, g);
    }
    // bajo-escalera inclinado (yeso) y zancas laterales de madera
    for (const v of [0, wid]) {
      const [sx, , sz] = at(len / 2, v === 0 ? .03 : wid - .03, 0);
      tilt(mesh(ax === 'x' ? box(L + .1, .3, .05) : box(.05, .3, L + .1), M.dark, sx, y0 + rise / 2 - .05, sz, g));
    }
    const [ux, , uz] = at(len / 2, wid / 2, 0);
    tilt(mesh(ax === 'x' ? box(L, .05, wid) : box(wid, .05, L), M.plaster, ux, y0 + rise / 2 - .32, uz, g));
    return g;
  };
  /** barandilla: pasamanos con balaustres torneados entre dos puntos (y0 a y1 = alturas del suelo en cada extremo) */
  D.rail = (x1, z1, b1, x2, z2, b2, h = .95) => {
    const g = add(new THREE.Group()), L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(2, Math.round(L / .14));
    const bal = lathe([[.022, 0], [.022, .05], [.012, .07], [.016, .2], [.01, .4], [.016, .62], [.012, .7], [.02, .72], [.02, .76]], 8);
    const geos = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, b = b1 + (b2 - b1) * t;
      const bg = bal.clone(); bg.scale(1, (h - .05) / .76, 1); bg.translate(x, b, z); geos.push(bg);
    }
    mesh(merge(geos), M.dark, 0, 0, 0, g);
    const hr = mesh(box(L + .08, .06, .08), M.dark, (x1 + x2) / 2, (b1 + b2) / 2 + h - .02, (z1 + z2) / 2, g);
    hr.rotation.order = 'YZX'; hr.rotation.y = -Math.atan2(z2 - z1, x2 - x1); hr.rotation.z = Math.atan2(b2 - b1, L);
    for (const [x, z, b] of [[x1, z1, b1], [x2, z2, b2]]) { mesh(box(.11, h + .12, .11), M.dark, x, b + (h + .12) / 2, z, g); mesh(new THREE.SphereGeometry(.06, 12, 8), M.dark, x, b + h + .15, z, g); }
    return g;
  };

  /* ---------- escondites ---------- */
  D.hide = (type, x, y, z, f, w, d, h) => {
    const g = add(new THREE.Group()); g.position.set(x, y, z); g.rotation.y = Math.atan2(f[0], f[1]);
    if (type === 'curtain') D.bathtubCurtain(g, w, d, h);
    else if (type === 'shed') D.outhouse(g, w, d, h);
    else D.wardrobe(g, w, d, h, type === 'cupboard');
    return g;
  };
  /** ropero con puertas de lamas (se ve a través al esconderse), cornisa, zócalo con patas y herrajes */
  D.wardrobe = (g, w, d, h, plain) => {
    const m = plain ? W.pm('wood_cabinet_worn_long', { color: 0xa89a8a }) : M.dark, t = .03;
    const bh = .12; // zócalo
    mesh(box(t, h - bh - .1, d), m, -w / 2 + t / 2, bh + (h - bh - .1) / 2, 0, g); mesh(box(t, h - bh - .1, d), m, w / 2 - t / 2, bh + (h - bh - .1) / 2, 0, g);
    mesh(box(w, t, d), m, 0, bh + t / 2, 0, g); mesh(box(w, .012, d), m, 0, h - .1, -.0, g); mesh(box(w - .02, h - bh - .1, .012), m, 0, bh + (h - bh - .1) / 2, -d / 2 + .006, g);
    mesh(box(w + .06, .05, d + .05), m, 0, h - .075, .01, g); mesh(box(w + .1, .05, d + .08), m, 0, h - .025, .02, g); // cornisa escalonada
    mesh(box(w - .04, bh - .02, d - .04), m, 0, bh / 2 + .01, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(lathe([[.035, 0], [.045, .03], [.03, .07], [.04, .1]], 10), m, sx * (w / 2 - .05), 0, sz * (d / 2 - .05), g);
    // interior oscuro
    mesh(box(w - .07, h - bh - .15, .01), M.inside, 0, bh + (h - bh - .1) / 2, d / 2 - .06, g);
    const dw = (w - .06) / 2, dh = h - bh - .14, dy = bh + .03 + dh / 2;
    g.userData.leaves = [];
    for (const k of [-1, 1]) {
      // cada hoja cuelga de su bisagra (canto exterior) para abrirse al entrar, salir o cuando ELLA registra el armario
      const cx = k * (dw / 2 + .005), z0 = d / 2 - .01, hx = k * (dw + .005);
      const leaf = new THREE.Group(); leaf.position.set(hx, 0, z0); g.add(leaf); leaf.userData.k = k;
      const lm = (geo, mm, x, y, z, o) => mesh(geo, mm, x - hx, y, z - z0, leaf, o);
      lm(box(.07, dh, .025), m, cx - dw / 2 + .035, dy, z0); lm(box(.07, dh, .025), m, cx + dw / 2 - .035, dy, z0);
      for (const yy of [bh + .03 + .04, dy - .02, bh + .03 + dh - .04]) lm(box(dw - .14, .08, .025), m, cx, yy, z0);
      // panel inferior elevado
      lm(box(dw - .16, dh / 2 - .14, .018), m, cx, bh + .03 + .08 + (dh / 2 - .14) / 2 + .01, z0);
      // lamas superiores inclinadas (o panel liso en la alacena)
      const ly0 = dy + .03, ly1 = bh + .03 + dh - .08;
      if (plain) lm(box(dw - .16, ly1 - ly0, .018), m, cx, (ly0 + ly1) / 2, z0);
      else for (let yy = ly0 + .025; yy < ly1 - .01; yy += .045) lm(box(dw - .15, .036, .008), m, cx, yy, z0, { rx: -.6 });
      // tirador y bocallave
      lm(lathe([[.001, 0], [.014, .004], [.016, .012], [.008, .02], [.012, .03], [.001, .034]], 10), M.brass, cx - k * (dw / 2 - .1), dy, z0 + .012, { rx: Math.PI / 2 });
      if (k < 0) lm(box(.016, .035, .004), M.oldBrass, cx + dw / 2 - .02, dy - .1, z0 + .014);
      bake(leaf); leaf.userData.dynamic = true; g.userData.leaves.push(leaf);
    }
  };

  Object.assign(D, itemBuilders(W, D, M), furnitureBuilders(W, D, M), outdoorBuilders(W, D, M));
  return D;
}
