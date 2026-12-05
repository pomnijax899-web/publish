import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/**
 * Física real (cannon-es) para los objetos sueltos de la casa: jarrones, botellas, sillas, latas, platos…
 * Ruedan, caen, se empujan y se rompen; se pueden coger y lanzar para distraer a Mishi.
 *
 * - Los muros, suelos, rampas y muebles fijos (W.colliders / W.surfaces / W.ramps) son cajas estáticas fuera del mundo:
 *   una fase ancha propia (rejilla) solo busca pares cerca de los cuerpos despiertos, así cientos de cajas no cuestan nada.
 * - Jugadores y criatura son cuerpos cinemáticos que empujan lo que tocan (el monstruo, más grande, lo derriba todo).
 * - En multijugador manda el anfitrión: sus impactos hacen ruido para la IA y decide las roturas; los demás corrigen sus
 *   objetos con el estado que envía 10 veces por segundo.
 */
const V = THREE.Vector3;
const STEP = 1 / 60;
const G_STATIC = 1, G_ITEM = 2, G_ACTOR = 4, G_SHARD = 8;

/** tipos de objeto: nombre, material (sonido, fricción), forma, masa (kg), rompible, solo empujable */
export const KINDS = {
  vase: { n: 'el jarrón', m: 'ceramic', s: 'cyl', kg: 1.4, brk: 1 },
  pot: { n: 'la maceta', m: 'ceramic', s: 'cyl', kg: 1.8, brk: 1 },
  cjug: { n: 'la jarra', m: 'ceramic', s: 'cyl', kg: 1.0, brk: 1 },
  jug: { n: 'la jarra', m: 'metal', s: 'cyl', kg: .9 },
  bvase: { n: 'el jarrón de latón', m: 'metal', s: 'cyl', kg: 1.2 },
  bottles: { n: 'las botellas', m: 'glass', s: 'box', kg: 2.2, brk: 1 },
  pan: { n: 'la olla', m: 'metal', s: 'cyl', kg: 1.3 },
  kettle: { n: 'la tetera', m: 'metal', s: 'box', kg: 1.1 },
  plate: { n: 'el plato', m: 'wood', s: 'box', kg: .4 },
  bowl: { n: 'el cuenco', m: 'wood', s: 'cyl', kg: .4 },
  candle: { n: 'el candelabro', m: 'wood', s: 'box', kg: .5 },
  brass: { n: 'el candelabro', m: 'metal', s: 'box', kg: 1.2 },
  clock: { n: 'el despertador', m: 'metal', s: 'box', kg: .5 },
  mclock: { n: 'el reloj', m: 'wood', s: 'box', kg: 2.5 },
  lamp: { n: 'la lámpara de aceite', m: 'glass', s: 'cyl', kg: 1, brk: 1 },
  duck: { n: 'el patito de goma', m: 'rubber', s: 'box', kg: .12 },
  statue: { n: 'la estatuilla', m: 'metal', s: 'box', kg: 3.5 },
  lens: { n: 'la lupa', m: 'glass', s: 'box', kg: .3 },
  books: { n: 'los libros', m: 'paper', s: 'box', kg: 3 },
  lantern: { n: 'el farol', m: 'metal', s: 'box', kg: 1.5 },
  can: { n: 'la lata', m: 'tin', s: 'cyl', kg: .35 },
  cans: { n: 'las latas', m: 'tin', s: 'box', kg: .9 },
  box: { n: 'la caja', m: 'paper', s: 'box', kg: 1.6 },
  chair: { n: 'la silla', m: 'wood', s: 'box', kg: 6, push: 1 },
  stool: { n: 'el taburete', m: 'wood', s: 'box', kg: 3, push: 1 },
};
// fricción / rebote por material
const MATS = { ceramic: [.5, .16], metal: [.4, .22], glass: [.4, .12], wood: [.55, .16], rubber: [.8, .62], paper: [.7, .05], tin: [.38, .26], static: [.8, .5], actor: [.3, 0] };

export function createPhysics(game) {
  const W = game.W, PH = { items: [], shards: [], t: 0, acc: 0, held: null, stillT: 0 };
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0), allowSleep: true });
  // matriz de colisiones por id (la de serie reserva n² casillas)
  world.collisionMatrix = new CANNON.ObjectCollisionMatrix(); world.collisionMatrixPrevious = new CANNON.ObjectCollisionMatrix();
  world.solver.iterations = 8;
  world.defaultContactMaterial.friction = .45; world.defaultContactMaterial.restitution = .12;
  const mats = {}; for (const [k, [f, r]] of Object.entries(MATS)) mats[k] = new CANNON.Material({ friction: f, restitution: r });

  /* ---------- estáticos: rejilla espacial de cajas ---------- */
  const CELL = 1.5, grid = new Map(), statics = [];
  const key = (i, j) => (i + 300) * 2048 + (j + 300);
  const cellsOf = (lx, lz, ux, uz, fn) => { for (let i = Math.floor(lx / CELL); i <= Math.floor(ux / CELL); i++) for (let j = Math.floor(lz / CELL); j <= Math.floor(uz / CELL); j++) fn(key(i, j)); };
  const addStatic = (cx, cy, cz, hx, hy, hz, col = null, quat = null) => {
    const b = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC, material: mats.static, collisionFilterGroup: G_STATIC, collisionFilterMask: G_ITEM | G_SHARD });
    b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz))); b.position.set(cx, cy, cz); if (quat) b.quaternion.copy(quat);
    b.updateAABB(); b.col = col; b._q = 0; statics.push(b);
    const a = b.aabb; cellsOf(a.lowerBound.x, a.lowerBound.z, a.upperBound.x, a.upperBound.z, (k) => { let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); });
    return b;
  };
  const box6 = (x1, y1, z1, x2, y2, z2, col) => addStatic((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, Math.max(.005, (x2 - x1) / 2), Math.max(.005, (y2 - y1) / 2), Math.max(.005, (z2 - z1) / 2), col);
  for (const c of W.colliders) if (!c.ramp) box6(c.x1, c.y0, c.z1, c.x2, c.y1, c.z2, c);
  for (const s of W.surfaces) box6(s.x1, s.y - .25, s.z1, s.x2, s.y, s.z2, null);
  for (const r of W.ramps) { // tramo inclinado: caja girada cuya cara de arriba es la rampa
    const len = r.axis === 'x' ? r.x2 - r.x1 : r.z2 - r.z1, wid = r.axis === 'x' ? r.z2 - r.z1 : r.x2 - r.x1, dy = r.yb - r.ya, L = Math.hypot(len, dy), th = .25;
    const ang = Math.atan2(dy, len), q = new CANNON.Quaternion();
    if (r.axis === 'x') q.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), ang); else q.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -ang);
    const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2, cy = (r.ya + r.yb) / 2, n = r.axis === 'x' ? new V(-Math.sin(ang), Math.cos(ang), 0) : new V(0, Math.cos(ang), -Math.sin(ang));
    addStatic(cx - n.x * th / 2, cy - n.y * th / 2, cz - n.z * th / 2, r.axis === 'x' ? L / 2 : wid / 2, th / 2, r.axis === 'x' ? wid / 2 : L / 2, null, q);
  }
  const ledges = new Map();
  const addLedge = (x1, z1, x2, z2, y) => { const k = [x1, z1, x2, z2, y].map(v => v.toFixed(2)).join(); if (!ledges.has(k)) ledges.set(k, box6(x1, y - .04, z1, x2, y, z2, null)); };
  const staticsIn = (lx, lz, ux, uz) => { const out = new Set(); cellsOf(lx, lz, ux, uz, (k) => { const l = grid.get(k); if (l) for (const b of l) out.add(b); }); return out; };

  /* ---------- fase ancha ---------- */
  let qid = 0;
  class HouseBroadphase extends CANNON.Broadphase {
    collisionPairs(w, p1, p2) {
      const bodies = w.bodies, n = bodies.length, SLEEP = CANNON.Body.SLEEPING;
      for (let i = 0; i < n; i++) {
        const a = bodies[i]; if (a.aabbNeedsUpdate) a.updateAABB();
        if (a.type !== CANNON.Body.DYNAMIC || a.sleepState === SLEEP) continue;
        const q = ++qid, ab = a.aabb, lb = ab.lowerBound, ub = ab.upperBound;
        for (let ci = Math.floor(lb.x / CELL); ci <= Math.floor(ub.x / CELL); ci++) for (let cj = Math.floor(lb.z / CELL); cj <= Math.floor(ub.z / CELL); cj++) {
          const l = grid.get(key(ci, cj)); if (!l) continue;
          for (const s of l) {
            if (s._q === q) continue; s._q = q;
            if (s.col && !s.col.on) continue; if (a.ign && a.ign.has(s.id)) continue;
            if ((a.collisionFilterMask & s.collisionFilterGroup) === 0) continue;
            if (ab.overlaps(s.aabb)) { p1.push(a); p2.push(s); }
          }
        }
      }
      for (let i = 0; i < n; i++) { // cuerpos móviles entre sí (pocos)
        const a = bodies[i];
        for (let j = i + 1; j < n; j++) {
          const b = bodies[j]; if (a.type === CANNON.Body.KINEMATIC && b.type === CANNON.Body.KINEMATIC) continue;
          if (!this.needBroadphaseCollision(a, b)) continue;
          if (a.aabb.overlaps(b.aabb)) { p1.push(a); p2.push(b); }
        }
      }
    }
  }
  world.broadphase = new HouseBroadphase(); world.broadphase.world = world;

  /* ---------- objetos dinámicos ---------- */
  const inv = new THREE.Matrix4(), mtx = new THREE.Matrix4(), bb = new THREE.Box3(), tb = new THREE.Box3();
  const localBox = (g) => { // caja del objeto en su propio marco (sin su giro)
    g.updateMatrixWorld(true); inv.copy(g.matrixWorld).invert(); bb.makeEmpty();
    g.traverse(o => { if (!o.isMesh || !o.visible) return; const geo = o.geometry; if (!geo.boundingBox) geo.computeBoundingBox(); mtx.multiplyMatrices(inv, o.matrixWorld); tb.copy(geo.boundingBox).applyMatrix4(mtx); bb.union(tb); });
    return bb.clone();
  };
  const tmpV = new V(), tmpQ = new THREE.Quaternion();
  const syncMesh = (it) => {
    const b = it.body, g = it.g;
    tmpQ.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    tmpV.copy(it.off).applyQuaternion(tmpQ);
    g.position.set(b.position.x - tmpV.x, b.position.y - tmpV.y, b.position.z - tmpV.z); g.quaternion.copy(tmpQ);
  };
  const setLayer = (it) => { const ly = W.layerAt(it.body.position); if (ly !== it.layer) { it.layer = ly; it.g.traverse(o => o.layers.set(ly)); } };

  for (const def of W.phys || []) {
    const g = def.g, K = KINDS[def.kind]; if (!g || !K) continue;
    PH.merged = (PH.merged || 0) + W.mergeLocal(g);
    const box = localBox(g); if (box.isEmpty()) continue;
    const size = box.getSize(new V()), off = box.getCenter(new V());
    const he = new CANNON.Vec3(size.x / 2 * .96, size.y / 2 * .97, size.z / 2 * .96);
    const kg = def.kg ?? K.kg, body = new CANNON.Body({ mass: kg, material: mats[K.m] || mats.wood, collisionFilterGroup: G_ITEM, collisionFilterMask: G_STATIC | G_ITEM | G_ACTOR, allowSleep: true, sleepSpeedLimit: .14, sleepTimeLimit: .5, linearDamping: .06, angularDamping: .25 });
    if (K.s === 'cyl') { const r = (he.x + he.z) / 2 * .95; body.addShape(new CANNON.Cylinder(r, r, he.y * 2, 10)); }
    else body.addShape(new CANNON.Box(he));
    const c = off.clone().applyQuaternion(g.quaternion).add(g.position);
    body.position.set(c.x, c.y, c.z); body.quaternion.set(g.quaternion.x, g.quaternion.y, g.quaternion.z, g.quaternion.w);
    body.updateAABB();
    const maxD = Math.max(size.x, size.y, size.z);
    const it = { i: PH.items.length, g, body, kind: def.kind, K, off, size, held: -1, broken: false, sndT: 0, layer: -1, thrown: false, grab: !K.push && maxD <= .7 && kg <= 4, maxD, home: c.clone(), homeQ: body.quaternion.clone() };
    body.it = it; PH.items.push(it);
    // los objetos pequeños solo proyectan sombra de la linterna en calidad Alta
    if (maxD < .45 && (game.quality ?? 1) < 2) g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  }

  /* apoyo inicial: nada debe empezar metido en un mueble (si no, salta al despertar) */
  for (const it of PH.items) {
    const b = it.body, a = b.aabb, bot = a.lowerBound.y, top = a.upperBound.y;
    const fx1 = a.lowerBound.x + .02, fz1 = a.lowerBound.z + .02, fx2 = a.upperBound.x - .02, fz2 = a.upperBound.z - .02;
    let supported = false;
    for (const s of staticsIn(fx1 - .2, fz1 - .2, fx2 + .2, fz2 + .2)) {
      if (s.col && s.col.door) continue;
      const sa = s.aabb, sl = sa.lowerBound, su = sa.upperBound;
      if (su.x <= fx1 || sl.x >= fx2 || su.z <= fz1 || sl.z >= fz2) continue;
      if (su.y <= bot + .006 && su.y >= bot - .07) { supported = true; continue; }
      if (Math.min(top, su.y) - Math.max(bot, sl.y) <= 0) continue;
      if (su.y - bot < .3 && sl.y < bot) { (b.ign ||= new Set()).add(s.id); addLedge(sl.x, sl.z, su.x, su.z, bot); supported = true; continue; } // hundido en la tapa de un mueble
      const px = Math.min(a.upperBound.x - sl.x, su.x - a.lowerBound.x), pz = Math.min(a.upperBound.z - sl.z, su.z - a.lowerBound.z);
      if (Math.min(px, pz) < .16 && su.y > bot + .3) { // roza un mueble o un muro: se aparta un poco
        if (px < pz) b.position.x += (b.position.x < (sl.x + su.x) / 2 ? -1 : 1) * (px + .01); else b.position.z += (b.position.z < (sl.z + su.z) / 2 ? -1 : 1) * (pz + .01);
        b.updateAABB();
      } else (b.ign ||= new Set()).add(s.id); // metido en una estantería: ignora esa caja
    }
    if (!supported) addLedge(fx1 - .04, fz1 - .04, fx2 + .04, fz2 + .04, bot);
    it.home.set(b.position.x, b.position.y, b.position.z);
    syncMesh(it);
    world.addBody(b); b.sleep();
    if (it.K.push) { // las sillas también frenan al jugador (caja orientada)
      it.dc = { obb: true, x: 0, z: 0, c: 1, s: 0, hx: it.size.x / 2, hz: it.size.z / 2, y0: 0, y1: 0, on: true }; W.dynCols.push(it.dc); updDc(it);
    }
    b.addEventListener('collide', (e) => onHit(it, e));
    b.addEventListener('sleep', () => onSleep(it));
  }
  function onSleep(it) { it.thrown = false; it.sp = null; setLayer(it); if (it.dc) updDc(it); PH.slept.add(it.i); }
  function updDc(it) {
    const b = it.body, d = it.dc, q = b.quaternion, yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    d.x = b.position.x; d.z = b.position.z; d.c = Math.cos(yaw); d.s = Math.sin(yaw); d.y0 = b.aabb.lowerBound.y; d.y1 = b.aabb.upperBound.y;
    d.on = !it.broken && it.held < 0 && Math.abs(q.x) + Math.abs(q.z) < .35; // volcada: ya no frena
  }
  PH.slept = new Set();

  /* ---------- actores cinemáticos ---------- */
  const actors = new Map();
  const actor = (id, spheres) => {
    let a = actors.get(id); if (a) return a;
    const b = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: mats.actor, collisionFilterGroup: G_ACTOR, collisionFilterMask: G_ITEM, allowSleep: false });
    for (const [y, r] of spheres) b.addShape(new CANNON.Sphere(r), new CANNON.Vec3(0, y, 0));
    world.addBody(b); a = { b, spheres, seen: true }; actors.set(id, a); return a;
  };
  const moveActor = (a, x, y, z, dt) => {
    const b = a.b, dx = x - b.position.x, dy = y - b.position.y, dz = z - b.position.z;
    if (dx * dx + dy * dy + dz * dz > 2.25 || dt <= 0) { b.position.set(x, y, z); b.velocity.set(0, 0, 0); }
    else b.velocity.set(dx / dt, dy / dt, dz / dt);
    a.tx = x; a.ty = y; a.tz = z; b.aabbNeedsUpdate = true;
  };

  /* ---------- impactos, ruido y roturas ---------- */
  const queue = [];
  function onHit(it, e) {
    if (it.held >= 0) return;
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v < .9) return;
    const other = e.body; if (other.type === CANNON.Body.KINEMATIC && v < 1.6) return;
    queue.push([it, v]);
  }
  const hostAI = () => game.isHost || !game.net;
  function processHits() {
    for (const [it, v] of queue) {
      if (it.broken || it.held >= 0) continue;
      const p = it.body.position, lvl = W.levelOfY(p.y + .1);
      if (PH.t - it.sndT > .1) { it.sndT = PH.t; game.audio.impact?.(it.K.m, p, Math.min(1, v / 6.5), it.K.kg >= 4); }
      if (!hostAI()) continue;
      if (it.K.brk && (v > 4.4 || (it.thrown && v > 3.3))) { game.emit({ e: 'break', id: it.i, p: [p.x, p.y, p.z], v: [it.body.velocity.x, it.body.velocity.y, it.body.velocity.z] }); continue; }
      if (v > 1.5 && PH.t - (it.noiseT || -9) > .35) { it.noiseT = PH.t; game.noise(p.x, p.z, lvl, Math.min(.75, (v / 8) * (it.K.kg >= 3 ? 1.35 : 1) + (it.thrown ? .15 : 0)), false, 'lure'); }
    }
    queue.length = 0;
  }

  /** se rompe en pedazos (lo aplican todos al recibir el evento del anfitrión) */
  const shardGeo = [0, 1, 2].map(i => { const g = new THREE.TetrahedronGeometry(1, 0); g.scale(1, .45 + i * .2, .7); g.userData.keep = true; return g; });
  PH.breakItem = (i, p, v) => {
    const it = PH.items[i]; if (!it || it.broken) return;
    if (it.held >= 0) dropHeld(it);
    it.broken = true; it.g.visible = false; world.removeBody(it.body); if (it.dc) it.dc.on = false;
    let m = null; it.g.traverse(o => { if (!m && o.isMesh) m = Array.isArray(o.material) ? o.material[0] : o.material; });
    const n = 6 + Math.floor(Math.random() * 4), sz = Math.max(.025, Math.min(.07, it.maxD * .16)), ly = W.layerAt(new V(p[0], p[1], p[2]));
    for (let k = 0; k < n; k++) {
      const s = sz * (.6 + Math.random() * .7), mesh = new THREE.Mesh(shardGeo[k % 3], m); mesh.scale.setScalar(s); mesh.castShadow = false; mesh.layers.set(ly); game.scene.add(mesh);
      const b = new CANNON.Body({ mass: .05, material: mats[it.K.m] || mats.ceramic, collisionFilterGroup: G_SHARD, collisionFilterMask: G_STATIC, allowSleep: true, sleepSpeedLimit: .2, sleepTimeLimit: .4, linearDamping: .1, angularDamping: .3 });
      b.addShape(new CANNON.Box(new CANNON.Vec3(s * .6, s * .3, s * .5)));
      b.position.set(p[0] + (Math.random() - .5) * it.size.x * .6, p[1] + (Math.random() - .3) * it.size.y * .5, p[2] + (Math.random() - .5) * it.size.z * .6);
      b.velocity.set(v[0] * .35 + (Math.random() - .5) * 3, Math.abs(v[1]) * .2 + Math.random() * 2, v[2] * .35 + (Math.random() - .5) * 3);
      b.angularVelocity.set((Math.random() - .5) * 20, (Math.random() - .5) * 20, (Math.random() - .5) * 20);
      b.quaternion.setFromEuler(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      world.addBody(b); PH.shards.push({ mesh, b, t0: PH.t });
    }
    while (PH.shards.length > 70) { const s = PH.shards.shift(); world.removeBody(s.b); game.scene.remove(s.mesh); }
    const pos = new V(p[0], p[1], p[2]); game.audio.shatter?.(it.K.m, pos);
    if (hostAI()) game.noise(p[0], p[2], W.levelOfY(p[1] + .1), 1, false, 'break');
    game.onBreak?.(it, pos);
  };

  /* ---------- coger / soltar / lanzar ---------- */
  function dropHeld(it) { // queda donde está el que lo llevaba (al caer herido o romperse)
    const who = it.held; it.held = -1;
    if (who === game.myIdx) { PH.held = null; game.fx?.hold(null); } else game.remoteHold?.(who, null);
  }
  PH.grab = (i, by) => {
    const it = PH.items[i]; if (!it || it.broken || it.held >= 0) return false;
    it.held = by; world.removeBody(it.body); it.g.visible = false; if (it.dc) it.dc.on = false;
    if (by === game.myIdx) { PH.held = it; game.fx?.hold(it); } else game.remoteHold?.(by, it);
    return true;
  };
  /** lo suelta (v ≈ 0) o lo lanza: p, v, w en el mundo */
  PH.release = (i, p, v, w, by) => {
    const it = PH.items[i]; if (!it || it.held < 0 || it.broken) return;
    if (it.held === game.myIdx) { PH.held = null; game.fx?.hold(null); } else game.remoteHold?.(it.held, null);
    it.held = -1; const b = it.body; b.ign = null;
    b.position.set(p[0], p[1], p[2]); b.velocity.set(v[0], v[1], v[2]); b.angularVelocity.set(w[0], w[1], w[2]);
    const yaw = Math.atan2(v[0], v[2]) || 0; b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    b.aabbNeedsUpdate = true; world.addBody(b); b.wakeUp(); it.g.visible = true; it.thrown = Math.hypot(v[0], v[1], v[2]) > 3; it.thrower = by;
    syncMesh(it); setLayer(it);
  };
  /** punto de salida seguro delante de la cámara (no dentro de un muro) */
  PH.spawnPoint = (cam, fwd, dist = .5) => {
    const c = cam.position, out = new V();
    for (const d of [dist, .3, .12]) {
      out.copy(c).addScaledVector(fwd, d); out.y -= .12;
      let inside = false;
      for (const s of staticsIn(out.x - .1, out.z - .1, out.x + .1, out.z + .1)) { if (s.col && !s.col.on) continue; const a = s.aabb; if (out.x > a.lowerBound.x - .08 && out.x < a.upperBound.x + .08 && out.z > a.lowerBound.z - .08 && out.z < a.upperBound.z + .08 && out.y > a.lowerBound.y - .05 && out.y < a.upperBound.y + .05) { inside = true; break; } }
      if (!inside) return out;
    }
    return out.copy(c).setY(c.y - .2);
  };

  /** objeto que se puede coger frente a la cámara (para el aviso [E]) */
  PH.near = (cp, L, fn) => {
    for (const it of PH.items) {
      if (it.broken || it.held >= 0 || !it.grab) continue;
      const p = it.body.position; if (Math.abs(p.x - cp.x) > 2.2 || Math.abs(p.z - cp.z) > 2.2 || Math.abs(p.y - cp.y) > 2.4) continue;
      fn(it, p);
    }
  };
  /** empujón (poltergeist): tira un objeto de la repisa */
  PH.knock = (it, dir, f = 2.2) => { const b = it.body; b.wakeUp(); b.velocity.set(dir.x * f, 1.2, dir.z * f); b.angularVelocity.set((Math.random() - .5) * 6, (Math.random() - .5) * 3, (Math.random() - .5) * 6); };

  /* ---------- paso ---------- */
  PH.update = (dt) => {
    PH.t += dt;
    // actores: jugador local, compañeros y criatura
    // la esfera baja es algo más ancha que el choque del jugador (0,32 m): así empuja sillas y patea lo que hay en el suelo
    const P = game.P, me = actor('me', [[.4, .4], [1.05, .3]]);
    if (P.hidden || P.down) moveActor(me, 0, -60, 0, dt); else moveActor(me, P.pos.x, P.pos.y, P.pos.z, dt);
    for (const [i, r] of game.remote) { const a = actor('r' + i, [[.4, .4], [1.05, .3]]); const av = r.av; if (r.hid || r.down) moveActor(a, 0, -60, 0, dt); else moveActor(a, av.position.x, av.position.y, av.position.z, dt); }
    const K = game.K, mon = game.monster;
    const ka = actor(mon ? 'mon' : 'cat', mon ? [[.55, .55], [1.35, .5]] : [[.16, .17]]);
    const other = actors.get(mon ? 'cat' : 'mon'); if (other) moveActor(other, 0, -80, 0, 0);
    moveActor(ka, K.pos.x, K.pos.y, K.pos.z, dt);
    // pasos fijos
    PH.acc = Math.min(PH.acc + dt, STEP * 3);
    let steps = 0;
    while (PH.acc >= STEP) { PH.acc -= STEP; world.step(STEP); steps++; }
    for (const a of actors.values()) { if (a.tx === undefined) continue; a.b.position.set(a.tx, a.ty, a.tz); a.b.aabbNeedsUpdate = true; }
    if (steps) processHits();
    // mallas de lo que se mueve
    for (const it of PH.items) {
      const b = it.body; if (it.held >= 0 || it.broken || b.sleepState === CANNON.Body.SLEEPING) continue;
      if (b.position.y < -12 || Math.abs(b.position.x - 13) > 60 || Math.abs(b.position.z - 20) > 60) { b.position.copy(it.home); b.quaternion.copy(it.homeQ); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.sleep(); }
      syncMesh(it); if (it.dc) updDc(it);
      it.lt = (it.lt || 0) - dt; if (it.lt <= 0) { it.lt = .4; setLayer(it); }
    }
    // reposo forzado: algo que tiembla sin moverse (cilindros que se mecen) se duerme igual
    PH.stillT += dt;
    if (PH.stillT >= .25) {
      PH.stillT = 0;
      for (const it of PH.items) {
        const b = it.body; if (it.held >= 0 || it.broken || b.sleepState === CANNON.Body.SLEEPING) { it.sp = null; continue; }
        const p = b.position, sp = it.sp || (it.sp = { x: p.x, y: p.y, z: p.z, n: 0 });
        if (Math.abs(p.x - sp.x) + Math.abs(p.y - sp.y) + Math.abs(p.z - sp.z) < .006 && b.velocity.lengthSquared() < .06) { if (++sp.n >= 3) { b.sleep(); syncMesh(it); onSleep(it); continue; } } else sp.n = 0;
        sp.x = p.x; sp.y = p.y; sp.z = p.z;
      }
      for (const sh of PH.shards) if (PH.t - sh.t0 > 6 && sh.b.sleepState !== CANNON.Body.SLEEPING) sh.b.sleep();
    }
    for (const s of PH.shards) { const b = s.b; if (b.sleepState === CANNON.Body.SLEEPING) continue; s.mesh.position.set(b.position.x, b.position.y, b.position.z); s.mesh.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); }
  };

  /* ---------- red: el anfitrión manda los objetos que se mueven ---------- */
  PH.netState = () => {
    const out = [];
    for (const it of PH.items) {
      if (it.held >= 0 || it.broken) continue; const b = it.body;
      if (b.sleepState === CANNON.Body.SLEEPING && !PH.slept.has(it.i)) continue;
      const r = (x) => Math.round(x * 1000) / 1000;
      out.push(it.i, r(b.position.x), r(b.position.y), r(b.position.z), r(b.quaternion.x), r(b.quaternion.y), r(b.quaternion.z), r(b.quaternion.w), r(b.velocity.x), r(b.velocity.y), r(b.velocity.z));
    }
    PH.slept.clear(); return out;
  };
  PH.applyNet = (a) => {
    for (let k = 0; k + 10 < a.length; k += 11) {
      const it = PH.items[a[k]]; if (!it || it.held >= 0 || it.broken) continue; const b = it.body;
      const dx = a[k + 1] - b.position.x, dy = a[k + 2] - b.position.y, dz = a[k + 3] - b.position.z, d2 = dx * dx + dy * dy + dz * dz;
      const still = Math.abs(a[k + 8]) + Math.abs(a[k + 9]) + Math.abs(a[k + 10]) < .02;
      if (d2 > .25 || still) { b.position.set(a[k + 1], a[k + 2], a[k + 3]); b.quaternion.set(a[k + 4], a[k + 5], a[k + 6], a[k + 7]); }
      else { b.position.x += dx * .5; b.position.y += dy * .5; b.position.z += dz * .5; b.quaternion.set(a[k + 4], a[k + 5], a[k + 6], a[k + 7]); }
      b.velocity.set(a[k + 8], a[k + 9], a[k + 10]); b.aabbNeedsUpdate = true;
      if (still) { b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); syncMesh(it); setLayer(it); if (it.dc) updDc(it); b.sleep(); } else b.wakeUp();
    }
  };
  PH.awake = () => world.bodies.filter(b => b.type === CANNON.Body.DYNAMIC && b.sleepState !== CANNON.Body.SLEEPING).length;
  PH.world = world; PH.statics = statics;
  PH.dispose = () => { for (const s of PH.shards) game.scene?.remove(s.mesh); PH.shards = []; };
  return PH;
}
