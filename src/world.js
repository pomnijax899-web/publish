import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeTex, boxGeo, paintTex } from './util.js';

export const Y = [-3.6, 0, 3.6, 7.2]; // sótano, planta baja, planta alta, ático
export const WH = 3.3;
const T = 0.2; // grosor muro
const CELL = 0.5, NX0 = -8, NZ0 = -8, NXN = 84, NZN = 112;

/** quality: 0 baja (Lambert, sin relieve) · 1 media · 2 alta (PBR + relieve) */
export function buildWorld(scene, quality = 1) {
  const W = { colliders: [], surfaces: [], ramps: [], doors: {}, hides: [], lamps: [], decals: [], portals: [], items: {}, group: new THREE.Group(), quality };
  scene.add(W.group);

  /* ---------- materiales ---------- */
  const tex = { wood: makeTex('wood'), paper: makeTex('paper'), plaster: makeTex('plaster'), stone: makeTex('stone'), grass: makeTex('grass'), stairs: makeTex('stairs'), fabric: makeTex('fabric'), metal: makeTex('metal') };
  const pbr = quality >= 1;
  const M = (map, o = {}) => {
    const { metalness = 0.02, roughness = 0.92, bump = .02, ...rest } = o;
    if (!pbr) return new THREE.MeshLambertMaterial({ map, ...rest });
    const m = new THREE.MeshStandardMaterial({ map, roughness, metalness, ...rest });
    if (quality >= 2 && map) { m.bumpMap = map; m.bumpScale = bump * 60; }
    return m;
  };
  const mat = {
    wood: M(tex.wood), paper: M(tex.paper), plaster: M(tex.plaster, { bump: .03 }), stone: M(tex.stone, { bump: .05 }), grass: M(tex.grass), stairs: M(tex.stairs),
    fabric: M(tex.fabric, { bump: .01 }), metal: M(tex.metal, { metalness: .5, roughness: .6 }),
    dark: M(null, { color: 0x1a1210, roughness: 1 }),
    door: M(tex.wood, { color: 0x8a7060, roughness: .9 }),
    black: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    knob: M(null, { color: 0x9a7b3a, metalness: .8, roughness: .4 }),
    rug: M(tex.fabric, { color: 0x9a6a5a }),
    glass: new THREE.MeshBasicMaterial({ color: 0x1b2a44, transparent: true, opacity: .85 }),
    wax: new THREE.MeshBasicMaterial({ color: 0xd8cfb0 }),
  };
  W.mat = mat; W.tex = tex;
  W.shared = new Set(Object.values(mat));

  /** Fusiona toda la geometría estática que comparte material: cientos de mallas → una por material. */
  W.finalize = () => {
    const buckets = new Map(), drop = [];
    W.group.updateMatrixWorld(true);
    const take = (geo, m, cast) => { const k = m.uuid + (cast ? 'c' : ''); if (!buckets.has(k)) buckets.set(k, { m, cast, geos: [] }); buckets.get(k).geos.push(geo); };
    const norm = (g) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a); return n; };
    W.group.traverse(o => {
      if (!o.isMesh || o.userData.dynamic || o.isInstancedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats.every(m => W.shared.has(m))) return;
      const g = norm(o.geometry); g.applyMatrix4(o.matrixWorld);
      if (!g.attributes.uv) return;
      if (Array.isArray(o.material)) {
        for (const gr of g.groups) { // los grupos sobreviven a toNonIndexed (en vértices)
          const sub = new THREE.BufferGeometry();
          for (const a of ['position', 'normal', 'uv']) { const at = g.attributes[a]; sub.setAttribute(a, new THREE.BufferAttribute(at.array.slice(gr.start * at.itemSize, (gr.start + gr.count) * at.itemSize), at.itemSize)); }
          take(sub, o.material[gr.materialIndex], o.castShadow);
        }
      } else take(g, o.material, o.castShadow);
      drop.push(o);
    });
    for (const o of drop) { o.parent.remove(o); o.geometry.dispose(); }
    for (const { m, cast, geos } of buckets.values()) {
      const merged = mergeGeometries(geos, false); if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, m); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.userData.merged = true;
      W.group.add(mesh); geos.forEach(g => g.dispose());
    }
    W.group.traverse(o => { if (!o.userData.dynamic && !o.isGroup) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    W.merged = { from: drop.length, to: buckets.size };
  };
  const wallMat = [mat.stone, mat.paper, mat.plaster, mat.plaster];

  /* ---------- primitivas ---------- */
  W.addBox = (x1, y1, z1, x2, y2, z2, m, o = {}) => {
    const w = x2 - x1, h = y2 - y1, d = z2 - z1;
    const mesh = new THREE.Mesh(boxGeo(w, h, d, o.tile || 2), m);
    mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    mesh.castShadow = o.cast !== false; mesh.receiveShadow = true;
    W.group.add(mesh);
    if (o.col !== false) { const c = { x1, z1, x2, z2, y0: y1, y1: y2, on: true, ramp: o.ramp || null }; W.colliders.push(c); mesh.userData.col = c; }
    return mesh;
  };
  /** mueble centrado en (x,z) con base en y */
  W.box = (x, y, z, w, h, d, m, o = {}) => W.addBox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, m || mat.wood, { tile: 1, ...o });

  W.slab = (lvl, x1, z1, x2, z2, o = {}) => {
    const y = Y[lvl];
    const m = [mat.plaster, mat.plaster, lvl === 0 ? mat.stone : mat.wood, mat.plaster, mat.plaster, mat.plaster];
    W.addBox(x1, y - 0.3, z1, x2, y, z2, m, { col: false, cast: false });
    if (o.walk !== false) W.surfaces.push({ x1, z1, x2, z2, y, lvl });
  };

  /* ---------- muros con puertas ---------- */
  function doorObj(lvl, ax, fx, fz, at, w, d) {
    const y = Y[lvl];
    const id = d.id;
    const pivot = new THREE.Group();
    const hx = ax === 'x' ? at - w / 2 : fx, hz = ax === 'x' ? fz : at - w / 2;
    pivot.position.set(hx, y, hz);
    const panel = new THREE.Mesh(ax === 'x' ? new THREE.BoxGeometry(w - 0.04, 2.4, 0.07) : new THREE.BoxGeometry(0.07, 2.4, w - 0.04), mat.door);
    panel.position.set(ax === 'x' ? w / 2 : 0, 1.2, ax === 'x' ? 0 : w / 2);
    panel.castShadow = true; panel.userData.dynamic = true; pivot.add(panel);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat.knob); knob.userData.dynamic = true;
    knob.position.set(ax === 'x' ? w - 0.2 : 0.05, 1.05, ax === 'x' ? 0.05 : w - 0.2); pivot.add(knob);
    W.group.add(pivot);
    const col = ax === 'x'
      ? { x1: at - w / 2, x2: at + w / 2, z1: fz - 0.1, z2: fz + 0.1, y0: y, y1: y + 2.4, on: true, door: id }
      : { x1: fx - 0.1, x2: fx + 0.1, z1: at - w / 2, z2: at + w / 2, y0: y, y1: y + 2.4, on: true, door: id };
    W.colliders.push(col);
    const rec = { id, key: d.key || null, open: !!d.open, angle: 0, target: 0, pivot, col, ax, lvl, sign: d.sign || -1, w,
      pos: new THREE.Vector3(ax === 'x' ? at : fx, y + 1.1, ax === 'x' ? fz : at), locked: !!d.key, lockMsg: d.msg || '' };
    W.doors[id] = rec;
    return rec;
  }
  /** wall(lvl, x1,z1,x2,z2, doors[{at,w,key,id}]) alineado a ejes */
  W.wall = (lvl, x1, z1, x2, z2, doors = [], mAll) => {
    const y = Y[lvl], m = mAll || wallMat[lvl];
    const horiz = z1 === z2;
    const a1 = horiz ? x1 : z1, a2 = horiz ? x2 : z2, f = horiz ? z1 : x1;
    const gaps = doors.slice().sort((p, q) => p.at - q.at);
    let cur = a1;
    const seg = (s, e, y0, y1) => {
      if (e - s < 0.01) return;
      if (horiz) W.addBox(s, y0, f - T / 2, e, y1, f + T / 2, m, { tile: 2.5 });
      else W.addBox(f - T / 2, y0, s, f + T / 2, y1, e, m, { tile: 2.5 });
    };
    for (const g of gaps) {
      const w = g.w || 1.2, s = g.at - w / 2, e = g.at + w / 2;
      seg(cur, s, y, y + WH);
      // dintel
      if (horiz) W.addBox(s, y + 2.4, f - T / 2, e, y + WH, f + T / 2, m, { col: false });
      else W.addBox(f - T / 2, y + 2.4, s, f + T / 2, y + WH, e, m, { col: false });
      if (g.id) doorObj(lvl, horiz ? 'x' : 'z', horiz ? 0 : f, horiz ? f : 0, g.at, w, g);
      cur = e;
    }
    seg(cur, a2, y, y + WH);
  };

  /* ---------- rampas / escaleras ---------- */
  W.ramp = (lvlBottom, x1, z1, x2, z2, axis, yLow, yHigh, lowAtMin) => {
    const r = { x1, z1, x2, z2, axis, ya: lowAtMin ? yLow : yHigh, yb: lowAtMin ? yHigh : yLow };
    W.ramps.push(r);
    // malla inclinada
    const len = axis === 'x' ? x2 - x1 : z2 - z1, wid = axis === 'x' ? z2 - z1 : x2 - x1, dy = r.yb - r.ya;
    const L = Math.hypot(len, dy);
    const m = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? L : wid, 0.25, axis === 'x' ? wid : L), mat.stairs);
    m.material.map.repeat.set(1, 1);
    const ang = Math.atan2(dy, len);
    m.position.set((x1 + x2) / 2, (r.ya + r.yb) / 2 - 0.125, (z1 + z2) / 2);
    if (axis === 'x') m.rotation.z = ang; else m.rotation.x = -ang;
    m.castShadow = m.receiveShadow = true; W.group.add(m);
    return r;
  };
  const rampH = (r, x, z) => {
    const t = r.axis === 'x' ? (x - r.x1) / (r.x2 - r.x1) : (z - r.z1) / (r.z2 - r.z1);
    return r.ya + (r.yb - r.ya) * t;
  };
  /** colisión bajo la rampa (se ignora si el jugador está sobre ella) */
  W.rampUnder = (r, y0, y1) => {
    const c = { x1: r.x1, z1: r.z1, x2: r.x2, z2: r.z2, y0, y1, on: true, ramp: r };
    W.colliders.push(c);
  };

  /* ---------- física ---------- */
  W.groundAt = (x, z, feet) => {
    let best = -1e9; const lim = feet + 0.5;
    for (const s of W.surfaces) if (x >= s.x1 && x <= s.x2 && z >= s.z1 && z <= s.z2 && s.y <= lim && s.y > best) best = s.y;
    for (const r of W.ramps) if (x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) { const h = rampH(r, x, z); if (h <= lim && h > best) best = h; }
    return best;
  };
  W.levelOfY = (y) => (y < -1.8 ? 0 : y < 1.8 ? 1 : y < 5.4 ? 2 : 3);
  /* rejilla espacial (celdas de 2 m) para no recorrer todos los colisionadores en cada frame */
  const CG = 2, cgKey = (i, j) => (i + 64) * 4096 + (j + 64);
  W.cellsNear = (x, z, r) => {
    if (!W._cg) {
      W._cg = new Map();
      for (const c of W.colliders) for (let i = Math.floor(c.x1 / CG); i <= Math.floor(c.x2 / CG); i++) for (let j = Math.floor(c.z1 / CG); j <= Math.floor(c.z2 / CG); j++) { const k = cgKey(i, j); let a = W._cg.get(k); if (!a) W._cg.set(k, a = []); a.push(c); }
    }
    const out = W._near || (W._near = new Set()); out.clear();
    for (let i = Math.floor((x - r) / CG); i <= Math.floor((x + r) / CG); i++) for (let j = Math.floor((z - r) / CG); j <= Math.floor((z + r) / CG); j++) { const a = W._cg.get(cgKey(i, j)); if (a) for (const c of a) out.add(c); }
    return out;
  };
  W.collide = (p, r, h = 1.7) => {
    const feet = p.y, near = [...W.cellsNear(p.x, p.z, r + .1)];
    for (let it = 0; it < 2; it++) for (const c of near) {
      if (!c.on) continue;
      if (feet + 0.35 >= c.y1 || feet + h <= c.y0) continue;
      if (c.ramp && feet >= rampH(c.ramp, Math.min(Math.max(p.x, c.ramp.x1), c.ramp.x2), Math.min(Math.max(p.z, c.ramp.z1), c.ramp.z2)) - 0.3) continue;
      const nx = Math.max(c.x1, Math.min(p.x, c.x2)), nz = Math.max(c.z1, Math.min(p.z, c.z2));
      let dx = p.x - nx, dz = p.z - nz; const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
        else { // dentro de la caja: empujar por el eje más corto
          const l = p.x - c.x1, rr = c.x2 - p.x, t = p.z - c.z1, b = c.z2 - p.z, m = Math.min(l, rr, t, b);
          if (m === l) p.x = c.x1 - r; else if (m === rr) p.x = c.x2 + r; else if (m === t) p.z = c.z1 - r; else p.z = c.z2 + r;
        }
      }
    }
  };
  /** línea de visión 2D contra muros/puertas cerradas (se ignoran muebles bajos) */
  W.los = (ax, az, bx, bz, y) => {
    for (const c of W.colliders) {
      if (!c.on || c.ramp) continue;
      if (c.y1 - c.y0 < 1.5 || y + 1.2 < c.y0 || y + 1.2 > c.y1) continue;
      let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
      for (let ax2 = 0; ax2 < 2; ax2++) {
        const p = ax2 ? dz : dx, q = ax2 ? az : ax, lo = ax2 ? c.z1 : c.x1, hi = ax2 ? c.z2 : c.x2;
        if (Math.abs(p) < 1e-9) { if (q < lo || q > hi) { t0 = 2; break; } }
        else { let a = (lo - q) / p, b = (hi - q) / p; if (a > b) { const tt = a; a = b; b = tt; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) { t0 = 2; break; } }
      }
      if (t0 <= t1) return false;
    }
    return true;
  };

  /* ---------- luces / decals / items / hide ---------- */
  W.lamp = (x, y, z, on = true) => { W.lamps.push({ pos: new THREE.Vector3(x, y, z), on, intensity: 1 }); const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); m.position.set(x, y, z); W.group.add(m); W.lamps[W.lamps.length - 1].mesh = m; };
  W.decal = (x, y, z, ry, w, h, kind, text, min = 0) => {
    const key = kind + '|' + text; W._decalTex = W._decalTex || {};
    const map = (kind === 'scratch' || kind === 'trail' || kind === 'web') ? (W._decalTex[key] || (W._decalTex[key] = paintTex(kind, text))) : paintTex(kind, text);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: kind === 'uv' ? 0.95 : 0.9, side: kind === 'web' ? THREE.DoubleSide : THREE.FrontSide }));
    m.position.set(x, y, z); m.rotation.y = ry; m.visible = min <= 0 && kind !== 'uv'; m.userData.dynamic = true; W.group.add(m);
    W.decals.push({ mesh: m, min, kind }); return m;
  };
  W.painting = (x, y, z, ry, kind = 'portrait') => W.decal(x, y, z, ry, 1.1, 1.1, kind, '', 0);
  /** decal en el suelo (rastros de sangre) que aparece con el enojo */
  W.floorDecal = (x, y, z, rot, w, h, kind, min = 0) => {
    const m = W.decal(x, y + 0.012, z, 0, w, h, kind, '', min); m.rotation.set(-Math.PI / 2, 0, rot);
    m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; return m;
  };
  /** ventana con vidrio azulado (brilla con los relámpagos) en un muro exterior. n = normal hacia el interior */
  W.window = (lvl, x, z, axis, n, w = 1.1, h = 1.2, y0 = 1.15) => {
    const y = Y[lvl] + y0 + h / 2, off = 0.106;
    for (const s of [n, -n]) { // cara interior y exterior
      const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat.glass);
      if (axis === 'x') { g.position.set(x, y, z + s * off); g.rotation.y = s > 0 ? 0 : Math.PI; } else { g.position.set(x + s * off, y, z); g.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; }
      W.group.add(g);
      const bars = [[0, 0, w + .12, .07], [0, h / 2 + .03, w + .12, .07], [0, -h / 2 - .03, w + .16, .1], [0, 0, .06, h], [-w / 2 - .03, 0, .07, h + .1], [w / 2 + .03, 0, .07, h + .1]];
      for (const [bx, by, bw, bh] of bars) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? bw : .05, bh, axis === 'x' ? .05 : bw), mat.dark);
        if (axis === 'x') b.position.set(x + bx, y + by, z + s * (off + .02)); else b.position.set(x + s * (off + .02), y + by, z + bx);
        W.group.add(b);
      }
    }
    W.windows = (W.windows || 0) + 1;
  };
  /** llama de vela (parpadea en fx.js) */
  W.flames = [];
  W.flame = (x, y, z, s = 1) => {
    if (!W.flameMat) W.flameMat = new THREE.SpriteMaterial({ map: paintTex('flame'), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.025 * s, .03 * s, .16 * s, 6), mat.wax); c.position.set(x, y + .08 * s, z); W.group.add(c);
    const f = new THREE.Sprite(W.flameMat); f.position.set(x, y + .2 * s, z); f.scale.set(.07 * s, .14 * s, 1); f.userData.dynamic = true; f.userData.s = s; W.group.add(f); W.flames.push(f);
  };
  W.item = (id, x, y, z, color, shape = 'box', size = 0.18) => {
    const g = shape === 'sphere' ? new THREE.SphereGeometry(size / 1.6, 12, 12) : shape === 'bottle' ? new THREE.CylinderGeometry(size / 3, size / 2.4, size * 1.6, 10) : shape === 'key' ? new THREE.TorusGeometry(size / 2, size / 6, 6, 12) : new THREE.BoxGeometry(size * 1.4, size, size);
    const m = new THREE.Mesh(g, W.quality ? new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .35, roughness: .5, metalness: .3 }) : new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: .4 }));
    m.position.set(x, y, z); m.castShadow = true; m.userData.dynamic = true; m.userData.spin = shape !== 'bottle'; m.userData.y0 = y; W.group.add(m); W.items[id] = m; return m;
  };
  /** armario/escondite: face = dirección hacia donde mira la puerta */
  W.hide = (id, x, z, lvl, face, w = 1.0, d = 0.65, h = 2.1, openType = 'closet') => {
    const y = Y[lvl];
    const f = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[face];
    const sx = f[0] ? d : w, sz = f[1] ? d : w;
    const body = W.box(x, y, z, sx, h, sz, mat.wood, { tile: 1 });
    // hoja frontal oscura
    const door = new THREE.Mesh(new THREE.BoxGeometry(f[0] ? 0.03 : w - 0.1, h - 0.15, f[1] ? 0.03 : w - 0.1), mat.dark);
    door.position.set(x + f[0] * (d / 2 + 0.012), y + h / 2, z + f[1] * (d / 2 + 0.012)); W.group.add(door);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(f[0] ? 0.035 : w * .6, 0.05, f[1] ? 0.035 : w * .6), mat.black);
    slit.position.set(x + f[0] * (d / 2 + 0.02), y + 1.5, z + f[1] * (d / 2 + 0.02)); W.group.add(slit);
    const rec = { id, x, z, lvl, y, yaw: Math.atan2(-f[0], -f[1]) + Math.PI, face: f, openType, occ: [], pos: new THREE.Vector3(x + f[0] * (d / 2 + 0.7), y + 1, z + f[1] * (d / 2 + 0.7)), inside: new THREE.Vector3(x, y, z), body };
    // yaw de cámara mirando hacia FUERA del armario (en dirección f)
    rec.yaw = Math.atan2(-f[0], -f[1]);
    rec.hp = 0;
    W.hides.push(rec); return rec;
  };

  /* ---------- NAV ---------- */
  const NXc = NXN, NZc = NZN, tot = NXc * NZc;
  const walk = [0, 1, 2, 3].map(() => new Uint8Array(tot));
  const cx = (i) => NX0 + (i + .5) * CELL, cz = (j) => NZ0 + (j + .5) * CELL;
  W.buildNav = () => {
    for (let L = 0; L < 4; L++) {
      for (const s of W.surfaces) if (s.lvl === L) {
        for (let j = 0; j < NZc; j++) { const z = cz(j); if (z < s.z1 || z > s.z2) continue; for (let i = 0; i < NXc; i++) { const x = cx(i); if (x >= s.x1 && x <= s.x2) walk[L][j * NXc + i] = 1; } }
      }
      const base = Y[L];
      for (const c of W.colliders) {
        if (c.door || !c.on) continue;
        if (c.y0 > base + 1.4 || c.y1 < base + 0.35) continue;
        const i0 = Math.max(0, Math.floor((c.x1 - 0.38 - NX0) / CELL)), i1 = Math.min(NXc - 1, Math.floor((c.x2 + 0.38 - NX0) / CELL));
        const j0 = Math.max(0, Math.floor((c.z1 - 0.38 - NZ0) / CELL)), j1 = Math.min(NZc - 1, Math.floor((c.z2 + 0.38 - NZ0) / CELL));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = cx(i), z = cz(j);
          const nx = Math.max(c.x1, Math.min(x, c.x2)), nz = Math.max(c.z1, Math.min(z, c.z2));
          if ((x - nx) ** 2 + (z - nz) ** 2 < 0.38 * 0.38) walk[L][j * NXc + i] = 0;
        }
      }
    }
  };
  const ix = (x) => Math.floor((x - NX0) / CELL), iz = (z) => Math.floor((z - NZ0) / CELL);
  const nid = (L, i, j) => (L * NZc + j) * NXc + i;
  W.portals.push = function (...a) { return Array.prototype.push.apply(this, a); };
  const snap = (L, x, z) => {
    let i = ix(x), j = iz(z);
    if (i >= 0 && j >= 0 && i < NXc && j < NZc && walk[L][j * NXc + i]) return [i, j];
    for (let r = 1; r <= 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NXc || b >= NZc) continue;
      if (walk[L][b * NXc + a]) return [a, b];
    }
    return null;
  };
  W.isWalkable = (L, x, z) => { const i = ix(x), j = iz(z); return i >= 0 && j >= 0 && i < NXc && j < NZc && !!walk[L][j * NXc + i]; };
  W.path = (sx, sz, sL, gx, gz, gL) => {
    const s = snap(sL, sx, sz), g = snap(gL, gx, gz); if (!s || !g) return null;
    const portalAt = W._portalAt || (W._portalAt = new Map());
    if (!portalAt.size) for (const p of W.portals) {
      const a = nid(p.a.L, ix(p.a.x), iz(p.a.z)), b = nid(p.b.L, ix(p.b.x), iz(p.b.z));
      if (!portalAt.has(a)) portalAt.set(a, []); if (!portalAt.has(b)) portalAt.set(b, []);
      portalAt.get(a).push({ to: b, cost: p.cost, via: p.via.map(v => ({ x: v[0], z: v[1], L: p.b.L })).concat([{ x: p.b.x, z: p.b.z, L: p.b.L }]) });
      portalAt.get(b).push({ to: a, cost: p.cost, via: p.via.slice().reverse().map(v => ({ x: v[0], z: v[1], L: p.a.L })).concat([{ x: p.a.x, z: p.a.z, L: p.a.L }]) });
    }
    const start = nid(sL, s[0], s[1]), goal = nid(gL, g[0], g[1]);
    const gScore = new Map([[start, 0]]), came = new Map(), closed = new Set();
    const gxw = cx(g[0]), gzw = cz(g[1]);
    const dec = (n) => { const L = Math.floor(n / (NZc * NXc)); const r = n - L * NZc * NXc; return [L, r % NXc, Math.floor(r / NXc)]; };
    const hh = (n) => { const [L, i, j] = dec(n); return (Math.abs(cx(i) - gxw) + Math.abs(cz(j) - gzw)) + Math.abs(L - gL) * 6; };
    const open = [[hh(start), start]];
    const push = (it) => { open.push(it); let k = open.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (open[p][0] <= open[k][0]) break; [open[p], open[k]] = [open[k], open[p]]; k = p; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let k = 0; for (;;) { let l = 2 * k + 1, r = l + 1, m = k; if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === k) break; [open[m], open[k]] = [open[k], open[m]]; k = m; } } return top; };
    let guard = 0;
    while (open.length && guard++ < 40000) {
      const [, cur] = pop(); if (closed.has(cur)) continue; closed.add(cur);
      if (cur === goal) break;
      const [L, i, j] = dec(cur), gc = gScore.get(cur);
      const tryN = (n, cost, via) => { if (closed.has(n)) return; const ng = gc + cost; if (ng < (gScore.get(n) ?? 1e9)) { gScore.set(n, ng); came.set(n, { from: cur, via }); push([ng + hh(n), n]); } };
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NXc || b >= NZc) continue;
        if (!walk[L][b * NXc + a]) continue;
        if (di && dj && (!walk[L][j * NXc + a] || !walk[L][b * NXc + i])) continue;
        tryN(nid(L, a, b), (di && dj ? 0.707 : 0.5) * 1.0);
      }
      const pe = portalAt.get(cur); if (pe) for (const e of pe) tryN(e.to, e.cost, e.via);
    }
    if (!came.has(goal) && start !== goal) return null;
    const out = []; let n = goal;
    while (n !== start) { const c = came.get(n); if (c.via) for (let k = c.via.length - 1; k >= 0; k--) out.push(c.via[k]); const [L, i, j] = dec(n); out.push({ x: cx(i), z: cz(j), L }); n = c.from; }
    return out.reverse();
  };

  /* ---------- puertas: actualizar animación ---------- */
  W.updateDoors = (dt) => {
    for (const d of Object.values(W.doors)) {
      d.target = d.open ? 1 : 0;
      if (Math.abs(d.angle - d.target) > 0.001) {
        d.angle += Math.sign(d.target - d.angle) * Math.min(Math.abs(d.target - d.angle), dt * (d.slam ? 10 : 2.2));
        d.pivot.rotation.y = d.sign * d.angle * Math.PI * 0.5 * (d.ax === 'x' ? 1 : -1);
      }
      else d.slam = false;
      d.col.on = d.angle < 0.55;
    }
  };

  return W;
}
