import * as THREE from 'three';

/**
 * Muebles que se abren: puertas, cajones, tapas y portezuelas de los modelos reales (se detectan por el nombre del nodo).
 * Cada parte se reengancha a un pivote propio (no se fusiona con el resto) y se anima con su propio tween.
 * Las partes se numeran en el orden en que se crean: ese número es su id de red (todos los clientes construyen la casa igual).
 * Dentro de cada parte puede haber botín (pilas, vendas, canicas, notas) o un susto, repartidos con la semilla de la partida.
 */
// [expresión del nodo, tipo, nombre, opciones]. Tipos: door (bisagra vertical), drawer, lid (bisagra trasera arriba), flap (bisagra abajo delante)
const SPECS = {
  vintage_cabinet_01: [[/door_0[134]$/, 'door', 'la vitrina'], [/door_0[2567]$/, 'door', 'el aparador']],
  GothicCabinet_01: [[/door[12]$/, 'door', 'la vitrina'], [/door[34]$/, 'door', 'el armario']],
  GothicCommode_01: [[/door0\d$/, 'drawer']],
  drawer_cabinet: [[/drawer_0\d$/, 'drawer']],
  painted_wooden_nightstand: [[/_drawer$/, 'drawer']],
  vintage_wooden_drawer_01: [[/drawer0\d$/, 'drawer']],
  painted_wooden_cabinet: [[/door_0\d$/, 'door', 'el aparador'], [/drawer_0\d$/, 'drawer']],
  painted_wooden_cabinet_02: [[/_door$/, 'door', 'el armario'], [/_drawer$/, 'drawer']],
  gallinera_table: [[/door_a$/, 'door', 'la mesilla'], [/door_b$/, 'door', 'la mesilla', { front: '-z' }]],
  electric_stove: [[/^door_top$/, 'flap', 'el horno'], [/^handle_bottom_attachment$/, 'flap', 'la portezuela']],
  treasure_chest: [[/_lid$/, 'lid', 'el baúl', { ang: 1.35 }]],
  metal_tool_chest: [[/_lid$/, 'lid', 'la caja de herramientas', { with: /hinge_lid$/, pivot: 'origin', closed: 1.56, open: -.12 }]],
  wooden_crate_01: [[/_lid$/, 'lid', 'la caja', { with: /_latch$/, ang: 1.6 }]],
  CheeseBox_01: [[/_lid$/, 'lid', 'la cajita', { ang: 1.7 }]],
  wine_barrel_01: [[/_Lid$/, 'lid', 'el barril', { fill: .16, ang: 1.5 }]],
  medical_box: [[/_lid$/, 'lid', 'el botiquín', { ang: 1.9, loot: 'venda' }]],
};
const FRONT = { '+z': [0, 1], '-z': [0, -1], '+x': [1, 0], '-x': [-1, 0] };
const V = THREE.Vector3, UP = new V(0, 1, 0);
const outBack = (t) => { const c = 1.3, t1 = t - 1; return 1 + (c + 1) * t1 * t1 * t1 + c * t1 * t1; };

// notas de ambiente que se encuentran en los cajones (van al diario)
export const NOTES = [
  ['Lista de la compra', 'Leche (MUCHA). Pilas. Velas. Vendas.\nClavos para la puerta del ático.\n\nNo olvidar: el plato de Mishi nunca vacío.'],
  ['Carta sin enviar', 'Querida hermana:\nla gata vuelve a arañar las puertas por la noche. Papá dice que es normal.\nYo he visto sus ojos en el pasillo. No son normales.'],
  ['Dibujo infantil', 'Una niña y una gata enorme de la mano. Debajo, en lápiz rojo:\n«MISHI ME CUIDA. MISHI NOS CUIDA A TODOS. SIEMPRE.»'],
  ['Diario de la cocinera', 'Si el ruido la enfada, haz MÁS ruido en otra parte.\nUn jarrón roto la distrae… dos la enfurecen. Que no te vea tirarlo.'],
  ['Recibo del veterinario (1988)', 'Paciente: Mishi. Motivo: «mordió al médico anterior».\nObservaciones: no se oye latido. Se recomienda no volver.'],
  ['Nota arrugada', 'Las vendas están en los botiquines y en los cajones.\nSi te araña, véndate rápido [H]: huele la sangre.'],
  ['Página arrancada', 'No te escondas siempre en el mismo armario.\nElla aprende. Cada vez mira más tiempo… y abre las puertas.'],
  ['Postal', 'Saludos desde la costa. Volvemos el lunes.\nQue nadie abra el ático. Que nadie le mire a los ojos.'],
  ['Notita', 'Si te persigue, no corras en línea recta.\nCierra las puertas detrás de ti: odia las puertas.'],
  ['Receta de la abuela', 'Sopa de huesos para los días malos.\nLa gata no la quiere. Quiere lo que hay dentro de los que la cocinan.'],
];
export const LOOT_NAMES = { pilas: 'Pilas (+40 % de batería)', venda: 'Una venda', lanzable: 'Canicas de vidrio', nota: 'Una nota' };

export function installContainers(W) {
  const D = W.decor;
  const C = W.cont = { parts: [], moving: new Set(), sfx: null };
  const _m = new THREE.Matrix4(), _b = new THREE.Box3();
  /** caja de un nodo (y su subárbol) en el marco de su padre */
  const relBox = (P) => {
    const b = new THREE.Box3();
    P.updateMatrix();
    P.traverse(o => {
      if (!o.isMesh) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      _m.identity(); for (let q = o; q && q !== P.parent; q = q.parent) { q.updateMatrix(); _m.premultiply(q.matrix); }
      b.union(_b.copy(o.geometry.boundingBox).applyMatrix4(_m));
    });
    return b;
  };
  const AX = (d) => d.x ? 'x' : 'z';
  const face = (b, d) => d.x > 0 ? b.max.x : d.x < 0 ? b.min.x : d.z > 0 ? b.max.z : b.min.z; // coordenada de la cara de b hacia d
  const ext = (b, d) => d.x ? b.max.x - b.min.x : b.max.z - b.min.z;
  const pt = (rAx, rv, fAx, fv, y) => { const v = new V(0, y, 0); v[rAx] = rv; v[fAx] = fv; return v; };

  const apply = (p) => {
    if (p.kind === 'drawer') p.node.position.copy(p.base).addScaledVector(p.f, p.dist * p.k);
    else p.node.quaternion.setFromAxisAngle(p.axis, p.a0 + (p.a1 - p.a0) * p.k);
    const lm = p.loot?.mesh; if (lm && !p.loot.taken) lm.visible = p.k > .002; // cerrado: el botín no se dibuja
  };

  /**
   * Registra las partes que se abren de un modelo colocado (g = lo que devuelve W.model).
   * o.skip: expresión de nodos que no se abren (dan contra la pared); o.story: [[expresión, id de la historia, bandera]];
   * o.noLoot: sin botín (p. ej. la caja con la caja de música encima).
   */
  W.openable = (g, name, o = {}) => {
    const spec = SPECS[name]; if (!g || !spec) return [];
    const inner = g.children[0], roots = inner.children.slice(), found = [], withs = new Set();
    for (const ch of roots) for (const [re, kind, label, opt = {}] of spec) {
      if (!re.test(ch.name)) continue;
      if (!(o.skip && o.skip.test(ch.name))) found.push({ node: ch, kind, label, opt });
      break;
    }
    for (const fd of found) if (fd.opt.with) fd.withs = roots.filter(r => fd.opt.with.test(r.name)).map(r => (withs.add(r), r));
    const body = new THREE.Box3();
    for (const r of roots) if (!found.some(f => f.node === r) && !withs.has(r) && !spec.some(([re]) => re.test(r.name))) body.union(relBox(r));
    // los cajones del modelo a veces vienen entreabiertos: se cierran al ras del más metido (o del frente del mueble)
    const fronts = new Map();
    for (const fd of found) { fd.node.quaternion.identity(); fd.box = relBox(fd.node); }
    const out = [];
    g.updateMatrixWorld(true);
    for (const fd of found) {
      const { node: P, kind, opt } = fd, b = fd.box, c = b.getCenter(new V());
      const [fx, fz] = FRONT[opt.front || '+z'], f = new V(fx, 0, fz), r = new V(fz, 0, -fx);
      const fAx = AX(f), rAx = AX(r), front = face(b, f), w = ext(b, r), dep = ext(b, f), h = b.max.y - b.min.y;
      const p = { i: C.parts.length, kind, label: fd.label || (kind === 'drawer' ? 'el cajón' : 'la puerta'), g, inner, f, open: false, k: 0, t: 1, from: 0, to: 0, dur: .5, loot: null, noLoot: !!o.noLoot, lootBias: opt.loot || null };
      let hp, lp, slot, lootParent = inner;
      if (kind === 'drawer') {
        const key = fAx + f[fAx]; if (!fronts.has(key)) fronts.set(key, Math.min(...found.filter(q => q.kind === 'drawer' && (q.opt.front || '+z') === (opt.front || '+z')).map(q => face(q.box, f) * f[fAx]), (body.isEmpty() ? 1e9 : face(body, f) * f[fAx] + .035)));
        const off = Math.min(0, fronts.get(key) - front * f[fAx]);
        p.node = P; P.userData.dynamic = true; p.base = P.position.clone().addScaledVector(f, off);
        p.dist = Math.min(.42, dep * .66);
        const p0 = P.position.clone();
        hp = pt(rAx, c[rAx], fAx, front, c.y).sub(p0); lp = pt(rAx, c[rAx], fAx, c[fAx], b.min.y + .018).sub(p0); lootParent = P;
        slot = new V(w - .07, h - .04, dep - .08);
        p.sfxKind = 'drawer';
      } else {
        let H, axis, a0 = 0, a1;
        if (kind === 'door') {
          const s = r[rAx], eP = s > 0 ? b.max[rAx] : b.min[rAx], eN = s > 0 ? b.min[rAx] : b.max[rAx], oR = P.position[rAx];
          const side = Math.abs(oR - eP) < Math.abs(oR - eN) - 1e-3 ? 1 : -1, hingeR = side > 0 ? eP : eN;
          H = pt(rAx, hingeR, fAx, front, c.y); axis = UP;
          const e = r.clone().multiplyScalar(-side * w), sg = Math.sign(e.z * f.x - e.x * f.z) || 1;
          a1 = sg * (opt.ang || 1.75);
          hp = H.clone().addScaledVector(r, -side * w * .8);
          lp = pt(rAx, c[rAx], fAx, front - f[fAx] * Math.min(.22, Math.max(.12, body.isEmpty() ? .4 : ext(body, f) * .4)), b.min.y + .02);
          slot = new V(w * .85, h - .06, .26);
          p.sfxKind = 'hinge';
        } else if (kind === 'lid') {
          H = opt.pivot === 'origin' ? P.position.clone() : pt(rAx, c[rAx], fAx, face(b, f.clone().negate()), b.max.y);
          axis = r.clone(); a0 = opt.closed ?? 0; a1 = opt.open ?? -(opt.ang || 1.3);
          const cand = [pt(rAx, c[rAx], fAx, front, b.max.y), pt(rAx, c[rAx], fAx, c[fAx], b.max.y)];
          hp = cand.sort((u, v) => v.distanceTo(H) - u.distanceTo(H))[0];
          const bb = body.isEmpty() ? b : body, bc = bb.getCenter(new V());
          const floor = opt.fill ? b.min.y - opt.fill : bb.min.y + Math.min(.06, (b.min.y - bb.min.y) * .12);
          lp = pt(rAx, bc[rAx], fAx, bc[fAx], floor);
          slot = new V(ext(bb, r) * .62, Math.max(.04, (b.min.y - floor) * .85), ext(bb, f) * .62);
          if (opt.fill) { // contenido del barril (vino espeso) para que el botín no flote
            const disc = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, dep) * .47, 24), W.cm(0x1a0a0c, { rough: .15, metal: .1 }));
            disc.rotation.x = -Math.PI / 2; disc.position.copy(lp).setY(floor - .005); disc.userData.dynamic = true; inner.add(disc);
          }
          p.sfxKind = 'lid';
        } else { // flap: portezuela con bisagra abajo (horno)
          H = pt(rAx, c[rAx], fAx, front, b.min.y); axis = r.clone(); a1 = opt.ang || 1.45;
          hp = pt(rAx, c[rAx], fAx, front, b.max.y);
          lp = pt(rAx, c[rAx], fAx, front - f[fAx] * .24, b.min.y + .03);
          slot = new V(Math.min(.4, w * .8), h - .06, .26);
          p.sfxKind = 'hinge';
        }
        const piv = new THREE.Object3D(); piv.position.copy(H); piv.userData.dynamic = true; inner.add(piv);
        for (const n of [P, ...(fd.withs || [])]) { n.position.sub(H); piv.add(n); }
        hp.sub(H); p.node = piv; p.axis = axis; p.a0 = a0; p.a1 = a1;
      }
      p.hp = hp; p.lp = lp; p.lootParent = lootParent; p.slot = slot;
      p.dur = kind === 'drawer' ? .5 : kind === 'lid' ? .75 : .6;
      for (const [re, story, flag] of o.story || []) if (re.test(P.name)) { p.story = story; p.flag = flag || story; p.noLoot = true; }
      apply(p);
      C.merged = (C.merged || 0) + W.mergeLocal(p.node); // una llamada de dibujo por material en cada cajón o puerta
      C.parts.push(p); out.push(p);
    }
    g.updateMatrixWorld(true);
    for (const p of out) {
      p.c = p.node.localToWorld(p.hp.clone()); p.lvl = W.levelOfY(g.position.y + .3);
      if (p.flag) W.watch((S) => !!S.F[p.flag], () => C.set(p.i, true, true));
    }
    return out;
  };
  /** abre / cierra una parte (todos los clientes; quiet = sin sonido) */
  C.set = (i, v, quiet) => {
    const p = C.parts[i]; if (!p || p.open === v) return;
    p.open = v; p.from = p.k; p.to = v ? 1 : 0; p.t = 0; p.curDur = p.dur * (v ? 1 : .8);
    C.moving.add(p);
    if (!quiet && C.sfx) C.sfx(p, v ? 'open' : 'close');
  };
  C.update = (dt) => {
    for (const p of C.moving) {
      p.t = Math.min(1, p.t + dt / p.curDur);
      const e = p.to > p.from ? outBack(p.t) : p.t * p.t; // abrir con un leve rebote; cerrar acelerando hasta el golpe
      p.k = p.from + (p.to - p.from) * e; apply(p);
      if (p.t >= 1) { p.k = p.to; apply(p); C.moving.delete(p); if (!p.open && C.sfx) C.sfx(p, 'shut'); }
    }
  };
  W.anim.push((dt) => C.update(dt));
  /** posición actual (mundo) del tirador de una parte */
  C.handle = (p, out = new V()) => p.node.localToWorld(out.copy(p.hp));
  C.text = (p) => (p.open ? 'Cerrar ' : 'Abrir ') + p.label;

  /* ---------- botín ---------- */
  const fit = (m, slot, f) => {
    m.rotation.y = Math.atan2(f.x, f.z);
    m.updateMatrixWorld(true); const s = new THREE.Box3().setFromObject(m).getSize(new V());
    const k = Math.min(1, slot.x / Math.max(1e-3, s.x), slot.y / Math.max(1e-3, s.y), slot.z / Math.max(1e-3, s.z));
    m.scale.multiplyScalar(k);
  };
  const MESH = {
    pilas: () => D.item('pila'), venda: () => D.item('venda'), lanzable: () => D.item('canicas'), nota: () => D.item('nota'),
    muneca: () => { const gg = new THREE.Group(); D.doll(gg, 0, 0, 0, 0, .8); return gg; },
  };
  /** reparte el botín con el generador de la partida (determinista: todos los clientes ven lo mismo) */
  C.assign = (rng) => {
    const TAB = [['vacio', .45], ['pilas', .17], ['venda', .08], ['lanzable', .14], ['nota', .08], ['susto', .08]];
    const pick = () => { let x = rng(); for (const [t, w] of TAB) { if ((x -= w) < 0) return t; } return 'vacio'; };
    const list = C.parts.filter(p => !p.noLoot && !p.story);
    const L = list.map(p => (p.lootBias && rng() < .75) ? p.lootBias : pick());
    // mínimos por partida para que siempre haya algo que encontrar
    for (const [t, n] of [['pilas', 4], ['venda', 4], ['lanzable', 3], ['nota', 3]]) {
      let have = L.filter(x => x === t).length;
      for (let guard = 0; have < n && guard < 200; guard++) { const j = Math.floor(rng() * L.length); if (L[j] === 'vacio') { L[j] = t; have++; } }
    }
    const notes = NOTES.map((_, i) => i); for (let i = notes.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [notes[i], notes[j]] = [notes[j], notes[i]]; }
    let ni = 0;
    list.forEach((p, j) => {
      const type = L[j]; if (type === 'vacio') return;
      const loot = p.loot = { type, taken: false };
      if (type === 'nota') loot.note = notes[ni++ % notes.length];
      if (type === 'susto') loot.sub = ['rata', 'muneca', 'susurro'][Math.floor(rng() * 3)];
      const mk = MESH[type === 'susto' ? loot.sub : type]; if (!mk) return;
      const m = mk(); fit(m, p.slot, p.f);
      m.position.copy(p.lp); m.userData.dynamic = true; m.traverse(c => { c.castShadow = false; }); m.visible = p.k > .002;
      p.lootParent.add(m); loot.mesh = m;
      if (type !== 'susto') D.glint(m);
    });
    C.lootCount = L.reduce((a, t) => (a[t] = (a[t] || 0) + 1, a), {});
  };
  /** posición (mundo) del botín de una parte */
  C.lootPos = (p, out = new V()) => p.loot?.mesh ? p.loot.mesh.getWorldPosition(out).add(new V(0, .04, 0)) : p.lootParent.localToWorld(out.copy(p.lp));

  /* ---------- sustos ---------- */
  /** una rata sale corriendo del mueble y se pierde por el suelo */
  C.rat = (p) => {
    const g = new THREE.Group(), fur = W.cm(0x4a4038, { rough: .95 }), pink = W.cm(0xc89088, { rough: .6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), fur); body.scale.set(.75, .62, 1.5); body.position.y = .035; g.add(body);
    const head = new THREE.Mesh(new THREE.ConeGeometry(.032, .07, 10), fur); head.rotation.x = Math.PI / 2; head.position.set(0, .04, .09); g.add(head);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.014, 8, 6), pink); e.scale.set(1, 1, .4); e.position.set(s * .02, .07, .07); g.add(e); }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(.004, .002, .16, 5), pink); tail.rotation.x = Math.PI / 2 - .25; tail.position.set(0, .025, -.14); g.add(tail);
    const start = C.lootPos(p); g.position.copy(start); W.group.add(g);
    const fw = p.f.clone().applyQuaternion(p.inner.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const side = new V(fw.z, 0, -fw.x), floor = W.groundAt(start.x, start.z, start.y), ph = Math.random() * 6;
    let t = 0; const T = 2.2;
    const f = (dt) => {
      t += dt; const k = Math.min(1, t / T), d = k * 3.2;
      const x = start.x + fw.x * d + side.x * Math.sin(k * 9 + ph) * .25, z = start.z + fw.z * d + side.z * Math.sin(k * 9 + ph) * .25;
      const gy = Math.max(floor, W.groundAt(x, z, start.y)), fall = Math.min(1, t / .25);
      g.position.set(x, start.y + (gy - start.y) * fall + Math.abs(Math.sin(t * 30)) * .012, z);
      g.rotation.y = Math.atan2(fw.x + side.x * Math.cos(k * 9 + ph) * .7, fw.z + side.z * Math.cos(k * 9 + ph) * .7);
      if (k >= 1) { W.group.remove(g); g.traverse(o => o.geometry?.dispose()); W.anim.splice(W.anim.indexOf(f), 1); }
    };
    W.anim.push(f);
  };
  /** la muñeca escondida gira la cabeza hacia quien abrió */
  C.dollLook = (p, target) => {
    const m = p.loot?.mesh; if (!m) return; const doll = m.children[0] || m;
    const lp = m.worldToLocal(target.clone()), r0 = doll.rotation.y, r1 = Math.atan2(lp.x, lp.z); // la muñeca mira hacia +z
    setTimeout(() => W.tween(.35, k => { doll.rotation.y = r0 + (r1 - r0) * k; }), 700);
  };
  return C;
}
