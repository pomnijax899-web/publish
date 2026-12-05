import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeTex, paintTex } from './util.js';
import { Assets } from './assets.js';
import { createDecor } from './decor.js';
import { installContainers } from './containers.js';

export const Y = [-3.6, 0, 3.6, 7.2]; // sótano, planta baja, planta alta, ático
export const WH = 3.3;
const T = 0.2; // grosor muro
const CELL = 0.5, NX0 = -8, NZ0 = -8, NXN = 84, NZN = 112;

/** habitaciones (para elegir papel tapiz, zócalo y suelo de cada cara de muro) */
const ROOMS = [
  [1, 0, 0, 8, 8, 'sala'], [1, 8, 0, 16, 8, 'hall'], [1, 16, 0, 26, 8, 'comedor'], [1, 0, 8, 26, 10, 'pasillo'], [1, 0, 10, 9, 16, 'cocina'], [1, 9, 10, 13, 16, 'despensa'], [1, 13, 10, 21, 16, 'escalera'], [1, 21, 10, 26, 16, 'estudio'],
  [2, 0, 0, 8, 8, 'dormitorio'], [2, 8, 0, 16, 8, 'infantil'], [2, 16, 0, 26, 8, 'biblioteca'], [2, 0, 8, 26, 10, 'pasillo'], [2, 0, 10, 6, 16, 'baño'], [2, 6, 10, 13, 16, 'principal'], [2, 13, 10, 21, 16, 'escalera'], [2, 21, 10, 26, 16, 'costura'],
  [0, 0, 10, 13, 16, 'sotano'], [3, 21, 10, 26, 16, 'atico'],
];
export function roomAt(lvl, x, z) { for (const r of ROOMS) if (r[0] === lvl && x >= r[1] && x <= r[3] && z >= r[2] && z <= r[4]) return r[5]; return null; }

/** quality: 0 baja (Lambert, solo color) · 1 media (PBR 512) · 2 alta (PBR 1024) */
export function buildWorld(scene, quality = 1) {
  const W = { colliders: [], dynCols: [], phys: [], surfaces: [], ramps: [], doors: {}, hides: [], lamps: [], decals: [], portals: [], items: {}, group: new THREE.Group(), quality, anim: [], hooks: [] };
  scene.add(W.group);
  const pbr = quality >= 1;

  /* ---------- materiales ---------- */
  W.shared = new Set();
  const cache = new Map();
  const keep = (m) => { W.shared.add(m); return m; };
  /** material de color liso (metal, cerámica, cera…) */
  W.cm = (color, o = {}) => {
    const k = 'c' + JSON.stringify([color, o]); if (cache.has(k)) return cache.get(k);
    const { rough = .8, metal = 0, emissive, ei = 1, side = THREE.FrontSide, transparent = false, opacity = 1, env = 1 } = o;
    const m = pbr ? new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side, transparent, opacity, envMapIntensity: env, depthWrite: transparent ? false : true })
      : new THREE.MeshLambertMaterial({ color: metal > .5 ? new THREE.Color(color).multiplyScalar(.75) : color, side, transparent, opacity, depthWrite: transparent ? false : true });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
    cache.set(k, keep(m)); return m;
  };
  /** material PBR con una textura real (Poly Haven). Las UV de la geometría van en metros. */
  W.pm = (tex, o = {}) => {
    const k = 'p' + tex + JSON.stringify(o); if (cache.has(k)) return cache.get(k);
    const set = Assets.tex[tex];
    if (!set || !set.map) return W.cm(o.color ?? 0x6b5a48, { rough: o.rough ?? .85, metal: o.metal ? 1 : 0 });
    const rep = (o.scale || 1) / set.size;
    const cl = (t) => { if (!t) return null; const c = t.clone(); c.repeat.set(rep, rep * (o.vscale || 1)); if (o.offset) c.offset.set(o.offset[0], o.offset[1]); return c; };
    const { color = 0xffffff, rough = 1, metal = 0, side = THREE.FrontSide, ns = 1, env = 1 } = o;
    let m;
    if (!pbr) m = new THREE.MeshLambertMaterial({ map: cl(set.map), color, side });
    else {
      // matte: rugosidad fija (suelos de madera polvorientos; el mapa ARM de algunos los deja con brillo de recién encerado)
      m = new THREE.MeshStandardMaterial({ map: cl(set.map), color, roughness: o.matte ?? rough, metalness: metal, side, envMapIntensity: env });
      if (set.normalMap) { m.normalMap = cl(set.normalMap); m.normalScale.set(ns, ns); }
      if (set.arm) { const a = cl(set.arm); if (o.matte == null) m.roughnessMap = a; m.aoMap = a; m.aoMapIntensity = .8; if (metal) m.metalnessMap = a; }
    }
    cache.set(k, keep(m)); return m;
  };
  /** papel tapiz damasco: la textura real envejecida + motivo damasco dibujado encima */
  const damask = (tint, ink) => {
    const k = 'damask' + ink; if (cache.has(k)) return cache.get(k);
    const set = Assets.tex.decrepit_wallpaper, img = set?.map?.image;
    if (!img) { const m = W.cm(tint); cache.set(k, m); return m; }
    const S = img.width || 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
    x.drawImage(img, 0, 0, S, S);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = tint; x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'source-over';
    const motif = (cx, cy, s) => {
      x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = ink; x.globalAlpha = .55;
      for (const sx of [-1, 1]) {
        x.save(); x.scale(sx, 1); x.beginPath();
        x.moveTo(0, -60); x.bezierCurveTo(18, -40, 34, -30, 22, -6); x.bezierCurveTo(40, -18, 52, 4, 34, 18); x.bezierCurveTo(48, 30, 30, 52, 12, 40);
        x.bezierCurveTo(16, 56, 6, 66, 0, 72); x.lineTo(0, -60); x.fill();
        x.beginPath(); x.ellipse(30, -36, 6, 12, .6, 0, 6.3); x.fill(); x.beginPath(); x.ellipse(44, 36, 5, 10, -.5, 0, 6.3); x.fill();
        x.restore();
      }
      x.globalAlpha = .35; x.beginPath(); x.arc(0, 6, 9, 0, 6.3); x.fill(); x.restore();
    };
    const n = 4, step = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { motif((i + .5) * step, (j + .5) * step, S / 512 * .9); motif(i * step, j * step, S / 512 * .55); }
    // manchas de humedad que bajan desde el techo
    for (let i = 0; i < 6; i++) { const gx = Math.random() * S, g = x.createLinearGradient(0, 0, 0, S * .6); g.addColorStop(0, 'rgba(40,30,15,.35)'); g.addColorStop(1, 'rgba(40,30,15,0)'); x.fillStyle = g; x.fillRect(gx, 0, 20 + Math.random() * 50, S * .6); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = set.map.anisotropy;
    const rep = 1 / 1.6; t.repeat.set(rep, rep);
    let m;
    if (!pbr) m = new THREE.MeshLambertMaterial({ map: t });
    else { m = new THREE.MeshStandardMaterial({ map: t, roughness: .95 }); if (set.normalMap) { m.normalMap = set.normalMap.clone(); m.normalMap.repeat.set(1 / 2.5, 1 / 2.5); } }
    cache.set(k, keep(m)); return m;
  };
  const tex = { wood: makeTex('wood'), stone: makeTex('stone') };
  const mat = {
    wood: W.pm('wood_cabinet_worn_long'), darkwood: W.pm('dark_wood', { color: 0x9a8a80 }), stone: W.pm('mossy_stone_wall'),
    plaster: W.pm('worn_plaster_wall', { color: 0xa59d90 }), ceiling: W.pm('worn_plaster_wall', { color: 0x8c857a }),
    brick: W.pm('castle_brick_broken_06', { color: 0xb0a090 }), attic: W.pm('worn_planks', { color: 0xa09080 }), siding: W.pm('weathered_plank_siding', { color: 0x9a948c }),
    plinth: W.pm('rustic_stone_wall', { color: 0x9a9690 }),
    paperA: damask('#cdbb98', '#3b2a1e'), paperB: W.pm('peeling_painted_wall', { color: 0xb4a49c }), paperC: damask('#b9a58a', '#4a1414'),
    wains: W.pm('wooden_panels', { color: 0x9a8070 }), tiles: W.pm('rounded_square_tiled_wall', { color: 0xc8c0b0, rough: .6 }),
    trim: W.pm('dark_wood', { color: 0x7a6a60 }),
    floor1: W.pm('old_wood_floor', { matte: .8 }), floor2: W.pm('dark_wooden_planks', { color: 0xb0a090, matte: .82 }), floor0: W.pm('concrete_floor_worn_001', { color: 0x8a8a84 }), floor3: W.pm('weathered_planks'),
    parquet: W.pm('herringbone_parquet', { color: 0x8a6a50, matte: .72 }), kitchenFloor: W.pm('dirty_tiles', { color: 0xa09088 }), bathFloor: W.pm('old_mosaic_floor'), pantryFloor: W.pm('worn_planks'),
    grass: W.pm('brown_mud_leaves_01', { color: 0x8a8a7a }), chapelFloor: W.pm('monastery_stone_floor'),
    stairs: W.pm('dark_wooden_planks', { color: 0xa08878, matte: .8 }),
    metal: W.cm(0x55585c, { rough: .45, metal: 1 }), fabric: W.pm('velour_velvet', { color: 0x6a1a1a }),
    dark: W.cm(0x1a1210, { rough: 1 }), black: keep(new THREE.MeshBasicMaterial({ color: 0x000000 })),
    knob: W.cm(0x9a7b3a, { rough: .35, metal: 1 }), rug: W.pm('fabric_pattern_07', { color: 0x8a3a30 }),
    glass: keep(new THREE.MeshBasicMaterial({ color: 0x1b2a44, transparent: true, opacity: .9, map: windowView() })),
    glassOut: W.cm(0x0a0e16, { rough: .08, metal: .2, env: 2.5 }),
    wax: W.cm(0xe0d6bc, { rough: .55 }), bark: W.pm('bark_willow_02', { color: 0x8a8070 }), dirt: W.pm('brown_mud_leaves_01', { color: 0x6a5a48 }),
  };
  W.mat = mat; W.tex = tex;
  W.wainsOff = { 1: null, 2: null };
  const D = W.decor = createDecor(W);
  installContainers(W);

  /** Fusiona toda la geometría estática que comparte material: cientos de mallas → una por material. */
  /** zona de una posición: piso 0-3 (el techo pertenece al piso de abajo) u 'o' (exterior, tejado) */
  W.cellOf = (v) => (v.x < -.6 || v.x > 26.6 || v.z < -.6 || v.z > 16.6 || v.y > Y[3] + 3.2) ? 'o' : v.y < -.1 ? '0' : v.y < 3.5 ? '1' : v.y < 7.1 ? '2' : '3';
  const LAYER = (c) => c === 'o' ? 5 : 1 + (+c);
  W.layerAt = (v) => LAYER(W.cellOf(v));
  /**
   * Oculta (por capas de cámara) lo que no puede verse desde donde está el jugador: su piso, el contiguo solo cerca de la escalera
   * o trampilla que los une, y el exterior desde las plantas con ventanas. Fuera de la casa se ve todo. Devuelve la máscara de capas.
   */
  W.cull = (px, py, pz) => {
    const out = px < -.3 || px > 26.3 || pz < -.3 || pz > 16.3, L = W.levelOfY(py + .2);
    const inR = (x1, z1, x2, z2) => px >= x1 && px <= x2 && pz >= z1 && pz <= z2;
    let mask = 1; // capa 0: criaturas, jugadores, efectos, objetos añadidos durante la partida
    if (out) mask |= 0b111100; // desde fuera no se ve el sótano
    else {
      mask |= 1 << (1 + L);
      if (L >= 1) mask |= 1 << 5;
      // el piso contiguo solo se ve desde los cuartos que dan a la escalera o trampilla que los une
      if (L === 0 || (L === 1 && (inR(0, 10, 9, 16) || inR(1, 8, 8.5, 10)))) mask |= (1 << 1) | (1 << 2);          // escalera del sótano (cocina)
      if ((L === 1 || L === 2) && (inR(13, 10, 21, 16) || inR(9, 8, 24, 10))) mask |= (1 << 2) | (1 << 3);         // escalera principal
      if (L === 3 || (L === 2 && inR(21, 10, 26, 16))) mask |= (1 << 3) | (1 << 4);                                // trampilla del ático
    }
    return mask;
  };
  /**
   * Fusiona por material las mallas de un objeto que se mueve entero (un jarrón, un cajón, una puerta de vitrina),
   * en el marco local de root: muchas menos llamadas de dibujo. No toca lo que cuelga de otro nodo dinámico
   * (p. ej. el botín de un cajón) ni libera geometrías (los modelos clonados las comparten).
   */
  W.mergeLocal = (root) => {
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m4 = new THREE.Matrix4(), buckets = new Map();
    const under = (o) => { for (let q = o.parent; q && q !== root; q = q.parent) if (q.userData.dynamic) return true; return false; };
    root.traverse(o => {
      if (o === root || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.dynamic || under(o)) return;
      if (Array.isArray(o.material) || o.morphTargetInfluences || o.children.length || !o.geometry.attributes.position) return;
      let b = buckets.get(o.material.uuid); if (!b) buckets.set(o.material.uuid, b = { m: o.material, list: [] });
      b.list.push(o);
    });
    let saved = 0;
    for (const { m, list } of buckets.values()) {
      if (list.length < 2) continue;
      const geos = list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.morphAttributes = {}; g.clearGroups(); m4.multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(m4); return g; });
      const names = Object.keys(geos[0].attributes).filter(n => geos.every(g => g.attributes[n] && g.attributes[n].itemSize === geos[0].attributes[n].itemSize && g.attributes[n].array.constructor === geos[0].attributes[n].array.constructor));
      if (!names.includes('position') || !names.includes('normal')) { geos.forEach(g => g.dispose()); continue; }
      for (const g of geos) for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
      const merged = mergeGeometries(geos, false); geos.forEach(g => g.dispose()); if (!merged) continue;
      merged.computeBoundingSphere(); merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, m); mesh.castShadow = list.some(o => o.castShadow); mesh.receiveShadow = list.some(o => o.receiveShadow);
      mesh.layers.mask = list[0].layers.mask; mesh.renderOrder = list[0].renderOrder; mesh.name = 'merged';
      for (const o of list) o.parent.remove(o);
      root.add(mesh); saved += list.length - 1;
    }
    return saved;
  };
  W.finalize = () => {
    const buckets = new Map(), drop = [];
    W.group.updateMatrixWorld(true);
    // cada fusión se agrupa además por piso (o exterior) para poder ocultar los pisos que el jugador no puede ver
    const bb = new THREE.Box3(), cv = new THREE.Vector3();
    const cls = (geo) => { bb.setFromBufferAttribute(geo.attributes.position); bb.getCenter(cv); return W.cellOf(cv); };
    const take = (geo, m, cast) => { const c = cls(geo), k = m.uuid + c; if (!buckets.has(k)) buckets.set(k, { m, cast, c, geos: [] }); const b = buckets.get(k); b.cast ||= cast; b.geos.push(geo); };
    const norm = (g) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a); return n; };
    const isDyn = (o) => { for (let p = o; p; p = p.parent) if (p.userData.dynamic) return true; return false; };
    W.group.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || isDyn(o)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats.every(m => W.shared.has(m))) return;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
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
    for (const o of drop) { o.parent.remove(o); if (!o.geometry.userData.keep) o.geometry.dispose(); }
    W.cells = [];
    for (const { m, cast, c, geos } of buckets.values()) {
      const merged = mergeGeometries(geos, false); if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, m); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.userData.merged = true; mesh.userData.cls = c;
      mesh.layers.set(LAYER(c)); W.group.add(mesh); geos.forEach(g => g.dispose()); W.cells.push(mesh);
    }
    // el resto (puertas, bombillas, llamas, calcomanías, objetos sueltos) se clasifica por su posición; lo que está fuera del mapa (-50) queda en la capa 0
    const wb = new THREE.Box3();
    for (const ch of W.group.children) {
      if (ch.userData.merged) continue;
      wb.setFromObject(ch, true); if (wb.isEmpty()) continue; wb.getCenter(cv);
      if (cv.y < -10) continue;
      const ly = LAYER(W.cellOf(cv)); ch.traverse(o => o.layers.set(ly));
    }
    // grupos vacíos que quedaron tras fusionar
    const empty = []; W.group.traverse(o => { if (o !== W.group && (o.isGroup || o.type === 'Object3D') && !o.children.length && !o.userData.dynamic) empty.push(o); });
    for (const o of empty) o.parent?.remove(o);
    W.group.traverse(o => { if (!isDyn(o) && !o.isGroup) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    W.merged = { from: drop.length, to: buckets.size };
  };

  /* ---------- primitivas ---------- */
  /** caja con UV en coordenadas del mundo (metros): las texturas siguen continuas de un trozo de muro al siguiente */
  W.geo = (x1, y1, z1, x2, y2, z2) => {
    const w = x2 - x1, h = y2 - y1, d = z2 - z1, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, cz = (z1 + z2) / 2;
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i) + cx, Yv = p.getY(i) + cy, Z = p.getZ(i) + cz, nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      if (Math.abs(nx) > .5) uv.setXY(i, nx > 0 ? -Z : Z, Yv); else if (Math.abs(ny) > .5) uv.setXY(i, X, ny > 0 ? -Z : Z); else uv.setXY(i, nz > 0 ? X : -X, Yv);
    }
    g.translate(cx, cy, cz); return g;
  };
  W.addBox = (x1, y1, z1, x2, y2, z2, m, o = {}) => {
    const mesh = new THREE.Mesh(W.geo(x1, y1, z1, x2, y2, z2), m);
    mesh.castShadow = o.cast !== false; mesh.receiveShadow = true;
    W.group.add(mesh);
    if (o.col !== false) { const c = { x1, z1, x2, z2, y0: y1, y1: y2, on: true, ramp: o.ramp || null }; W.colliders.push(c); mesh.userData.col = c; }
    return mesh;
  };
  /** solo colisión (el aspecto lo pone un modelo) */
  W.col = (x1, y1, z1, x2, y2, z2) => { const c = { x1, z1, x2, z2, y0: y1, y1: y2, on: true }; W.colliders.push(c); return c; };
  W.colBox = (x, y, z, w, h, d) => W.col(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2);
  /** mueble centrado en (x,z) con base en y */
  W.box = (x, y, z, w, h, d, m, o = {}) => W.addBox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, m || mat.wood, o);
  /** coloca un modelo real; col = true añade su caja de colisión */
  W.model = (name, x, y, z, w, h, d, o = {}) => {
    const g = Assets.place(name, x, y, z, w, h, d, o); if (!g) return null;
    g.traverse(c => { if (c.isMesh) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => W.shared.add(m)); });
    if (o.dynamic) g.userData.dynamic = true;
    W.group.add(g);
    if (o.col) { const s = g.userData.size, q = Math.abs(Math.round((o.rot || 0) / (Math.PI / 2))) % 2 === 1, sx = q ? s.z : s.x, sz = q ? s.x : s.z; W.col(x - sx / 2, y, z - sz / 2, x + sx / 2, y + Math.min(s.y, o.colH || 9), z + sz / 2); }
    return g;
  };
  /** plano horizontal con UV del mundo (alfombras, suelos de cada cuarto) */
  W.floorPlane = (x1, z1, x2, z2, y, m) => {
    const g = new THREE.PlaneGeometry(x2 - x1, z2 - z1); g.rotateX(-Math.PI / 2); g.translate((x1 + x2) / 2, y, (z1 + z2) / 2);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; W.group.add(mesh); return mesh;
  };

  const floorMat = [mat.floor0, mat.floor1, mat.floor2, mat.floor3];
  /** rectángulo [x1,z1,x2,z2] menos los huecos: devuelve los trozos que quedan (huecos de escalera en losas y suelos) */
  W.subRects = (r, holes = []) => {
    let out = [r];
    for (const h of holes) {
      const nx = [];
      for (const [a, b, c, d] of out) {
        if (h[0] >= c || h[2] <= a || h[1] >= d || h[3] <= b) { nx.push([a, b, c, d]); continue; }
        if (h[1] > b) nx.push([a, b, c, h[1]]); if (h[3] < d) nx.push([a, h[3], c, d]);
        const z1 = Math.max(b, h[1]), z2 = Math.min(d, h[3]);
        if (h[0] > a) nx.push([a, z1, h[0], z2]); if (h[2] < c) nx.push([h[2], z1, c, z2]);
      }
      out = nx;
    }
    return out;
  };
  W.slab = (lvl, x1, z1, x2, z2, o = {}) => {
    const y = Y[lvl];
    const m = [mat.plaster, mat.plaster, floorMat[lvl], lvl === 1 ? mat.plaster : mat.ceiling, mat.plaster, mat.plaster];
    for (const [a, b, c, d] of W.subRects([x1, z1, x2, z2], o.holes)) {
      W.addBox(a, y - 0.3, b, c, y, d, m, { col: false, cast: false });
      if (o.walk !== false) W.surfaces.push({ x1: a, z1: b, x2: c, z2: d, y, lvl });
    }
  };

  /* ---------- muros con revestimiento por habitación ---------- */
  // estilo de cada cara: papel, zócalo (madera/azulejo) y su altura
  const STYLE = {
    sala: ['paperA', 'wains', .95], hall: ['paperA', 'wains', .95], comedor: ['paperC', 'wains', .95], pasillo: ['paperA', 'wains', .95], escalera: ['paperA', 'wains', .95], estudio: ['paperC', 'wains', .95],
    cocina: ['plaster', 'tiles', 1.3], despensa: ['plaster', null, 0], baño: ['paperB', 'tiles', 1.4],
    dormitorio: ['paperC', 'wains', .95], infantil: ['paperB', 'wains', .95], biblioteca: ['paperA', 'wains', .95], principal: ['paperC', 'wains', .95], costura: ['paperB', 'wains', .95],
    sotano: ['brick', null, 0], atico: ['attic', null, 0],
  };
  /** revestimiento de una cara de muro: ax 'x' (muro paralelo a X en z=f) o 'z'; side ±1 hacia la cara */
  function skin(lvl, ax, f, s, e, y0, y1, side, full) {
    const y = Y[lvl], len = e - s; if (len < .02) return;
    const mid = (s + e) / 2, px = ax === 'x' ? mid : f + side * .4, pz = ax === 'x' ? f + side * .4 : mid;
    const room = roomAt(lvl, px, pz);
    const face = T / 2;
    const box = (a, b, t0, t1, m) => { // a,b: alturas; t0,t1: distancia desde el eje del muro
      if (b - a < .005) return;
      const n0 = f + side * t0, n1 = f + side * t1;
      if (ax === 'x') W.addBox(s, a, Math.min(n0, n1), e, b, Math.max(n0, n1), m, { col: false, cast: false });
      else W.addBox(Math.min(n0, n1), a, s, Math.max(n0, n1), b, e, m, { col: false, cast: false });
    };
    if (!room) { // exterior de la casa
      if (lvl === 1 || lvl === 2 || lvl === 3) box(y0, y1, face, face + .012, mat.siding);
      if (lvl === 1 && y0 <= y + .01) box(-.02, .55, face, face + .07, mat.plinth);
      return;
    }
    const [paper, wains, wh] = STYLE[room] || ['plaster', null, 0];
    const top = y + wh;
    if (wains) {
      box(y0, Math.min(y1, top), face, face + .02, mat[wains]);
      if (y1 > top) { box(top - .02, top + .045, face, face + .04, mat.trim); }
    }
    box(Math.max(y0, wains ? top : y0), y1, face, face + .004, mat[paper]);
    if (full && y0 <= y + .01 && wains !== 'tiles' && lvl !== 0) box(y, y + .16, face, face + .035, mat.trim); // rodapié
    if (y1 >= y + WH - .01 && lvl >= 1 && lvl <= 2) box(y + WH - .1, y + WH, face, face + .06, mat.trim); // moldura del techo
  }
  W.skin = skin;
  function casing(lvl, ax, f, at, w) { // marco de puerta en ambas caras + forro del vano
    const y = Y[lvl], c = mat.trim;
    for (const side of [-1, 1]) {
      const room = roomAt(lvl, ax === 'x' ? at : f + side * .4, ax === 'x' ? f + side * .4 : at); if (!room && lvl !== 1) continue;
      const t0 = T / 2, t1 = T / 2 + .03, n0 = f + side * t0, n1 = f + side * t1, lo = Math.min(n0, n1), hi = Math.max(n0, n1);
      const bx = (a1, b1, a2, b2) => ax === 'x' ? W.addBox(a1, b1, lo, a2, b2, hi, c, { col: false }) : W.addBox(lo, b1, a1, hi, b2, a2, c, { col: false });
      bx(at - w / 2 - .1, y, at - w / 2, y + 2.46); bx(at + w / 2, y, at + w / 2 + .1, y + 2.46); bx(at - w / 2 - .1, y + 2.4, at + w / 2 + .1, y + 2.52);
    }
    const lo = f - T / 2 - .002, hi = f + T / 2 + .002;
    if (ax === 'x') { W.addBox(at - w / 2, y, lo, at - w / 2 + .03, y + 2.4, hi, c, { col: false }); W.addBox(at + w / 2 - .03, y, lo, at + w / 2, y + 2.4, hi, c, { col: false }); W.addBox(at - w / 2, y + 2.37, lo, at + w / 2, y + 2.4, hi, c, { col: false }); }
    else { W.addBox(lo, y, at - w / 2, hi, y + 2.4, at - w / 2 + .03, c, { col: false }); W.addBox(lo, y, at + w / 2 - .03, hi, y + 2.4, at + w / 2, c, { col: false }); W.addBox(lo, y + 2.37, at - w / 2, hi, y + 2.4, at + w / 2, c, { col: false }); }
  }

  /* ---------- puertas ---------- */
  function doorObj(lvl, ax, fx, fz, at, w, d) {
    const y = Y[lvl];
    const id = d.id;
    const pivot = new THREE.Group();
    const hx = ax === 'x' ? at - w / 2 : fx, hz = ax === 'x' ? fz : at - w / 2;
    pivot.position.set(hx, y, hz); pivot.userData.dynamic = true;
    const panel = D.door(w - 0.04, 2.38, .05, { exterior: lvl === 1 && (id === 'front' || id === 'back') });
    if (ax === 'z') panel.rotation.y = -Math.PI / 2; // el panel ya se construye desde la bisagra (x = 0 … w)
    pivot.add(panel);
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
    const y = Y[lvl], core = mAll || (lvl === 0 ? mat.brick : lvl === 3 ? mat.attic : mat.plaster);
    const horiz = z1 === z2, ax = horiz ? 'x' : 'z';
    const a1 = horiz ? x1 : z1, a2 = horiz ? x2 : z2, f = horiz ? z1 : x1;
    const gaps = doors.slice().sort((p, q) => p.at - q.at);
    let cur = a1;
    const seg = (s, e, y0, y1, col) => {
      if (e - s < 0.01) return;
      if (horiz) W.addBox(s, y0, f - T / 2, e, y1, f + T / 2, core, { col });
      else W.addBox(f - T / 2, y0, s, f + T / 2, y1, e, core, { col });
      if (!mAll) for (const side of [-1, 1]) skin(lvl, ax, f, s, e, y0, y1, side, col);
    };
    for (const g of gaps) {
      const w = g.w || 1.2, s = g.at - w / 2, e = g.at + w / 2;
      seg(cur, s, y, y + WH, true);
      seg(s, e, y + 2.4, y + WH, false); // dintel
      if (!mAll) casing(lvl, ax, f, g.at, w);
      if (g.id) doorObj(lvl, ax, horiz ? 0 : f, horiz ? f : 0, g.at, w, g);
      cur = e;
    }
    seg(cur, a2, y, y + WH, true);
  };

  /* ---------- rampas / escaleras ---------- */
  W.ramp = (lvlBottom, x1, z1, x2, z2, axis, yLow, yHigh, lowAtMin, o = {}) => {
    const r = { x1, z1, x2, z2, axis, ya: lowAtMin ? yLow : yHigh, yb: lowAtMin ? yHigh : yLow };
    W.ramps.push(r);
    D.stairs(r, o);
    return r;
  };
  const rampH = W.rampH = (r, x, z) => {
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
    // sillas y cajas con física: caja orientada que se mueve
    for (const c of W.dynCols) {
      if (!c.on || feet + 0.35 >= c.y1 || feet + h <= c.y0 || Math.abs(p.x - c.x) > 2 || Math.abs(p.z - c.z) > 2) continue;
      const rx = p.x - c.x, rz = p.z - c.z, lx = rx * c.c - rz * c.s, lz = rx * c.s + rz * c.c; // al marco de la caja
      const nx = Math.max(-c.hx, Math.min(lx, c.hx)), nz = Math.max(-c.hz, Math.min(lz, c.hz));
      let dx = lx - nx, dz = lz - nz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; dx *= k; dz *= k; }
      else { const ex = c.hx - Math.abs(lx), ez = c.hz - Math.abs(lz); if (ex < ez) dx = Math.sign(lx || 1) * (ex + r); else dz = Math.sign(lz || 1) * (ez + r); }
      p.x += dx * c.c + dz * c.s; p.z += -dx * c.s + dz * c.c; // de vuelta al mundo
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
  /** lámpara de techo: kind = 'chand' (araña), 'crystal', 'pendant', 'bulb', 'lantern' */
  W.lamp = (x, y, z, on = true, kind = 'pendant') => {
    const rec = { pos: new THREE.Vector3(x, y, z), on, intensity: 1 };
    rec.mesh = D.lamp(kind, x, y, z);
    W.lamps.push(rec);
  };
  W.decal = (x, y, z, ry, w, h, kind, text, min = 0) => {
    const key = kind + '|' + text; W._decalTex = W._decalTex || {};
    const map = (kind === 'scratch' || kind === 'trail' || kind === 'web') ? (W._decalTex[key] || (W._decalTex[key] = paintTex(kind, text))) : paintTex(kind, text);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: kind === 'uv' ? 0.95 : kind === 'blood' ? .82 : 0.9, side: kind === 'web' ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    if (kind === 'blood' || kind === 'scratch') m.material.color.setRGB(.78, .7, .7);
    m.position.set(x, y, z); m.rotation.y = ry; m.visible = min <= 0 && kind !== 'uv'; m.userData.dynamic = true; W.group.add(m);
    W.decals.push({ mesh: m, min, kind }); return m;
  };
  /** cuadro con marco tallado real; kind = textura del lienzo */
  W.painting = (x, y, z, ry, kind = 'portrait') => D.painting(x, y, z, ry, kind);
  /** decal en el suelo (rastros de sangre) que aparece con el enojo */
  W.floorDecal = (x, y, z, rot, w, h, kind, min = 0) => {
    const m = W.decal(x, y + 0.012, z, 0, w, h, kind, '', min); m.rotation.set(-Math.PI / 2, 0, rot);
    return m;
  };
  /** ventana con marco de madera, alféizar, cortinas y vidrio (brilla con los relámpagos). n = normal hacia el interior */
  W.window = (lvl, x, z, axis, n, w = 1.1, h = 1.2, y0 = 1.15) => { D.window(lvl, x, z, axis, n, w, h, y0); W.windows = (W.windows || 0) + 1; };
  /** vela con llama que parpadea (fx.js); holder: 'none' | 'stick' */
  W.flames = [];
  W.flame = (x, y, z, s = 1, holder = 'none') => D.candle(x, y, z, s, holder);
  W.flameSprite = (x, y, z, s = 1) => {
    if (!W.flameMat) W.flameMat = new THREE.SpriteMaterial({ map: paintTex('flame'), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const f = new THREE.Sprite(W.flameMat); f.position.set(x, y, z); f.scale.set(.07 * s, .14 * s, 1); f.userData.dynamic = true; f.userData.s = s; W.group.add(f); W.flames.push(f); return f;
  };
  /** objeto recogible: modelo detallado (decor.js) con un brillo tenue para encontrarlo en la oscuridad */
  W.item = (id, x, y, z) => {
    const m = D.item(id); m.position.set(x, y, z); m.userData.dynamic = true; m.userData.y0 = y; W.group.add(m); W.items[id] = m;
    m.visible = y > -10; // los objetos que se entregan directamente no existen en el mundo
    if (m.visible) D.glint(m);
    return m;
  };
  /** reacción única cuando el estado de la partida (W.S, lo asigna game.js) cumple test */
  W.watch = (test, fn) => { let done = false; W.anim.push((dt) => { if (!done && W.S && test(W.S)) { done = true; fn(); } }); };
  /** animación suave de 0 a 1 en dur segundos */
  W.tween = (dur, fn) => { let t = 0; const f = (dt) => { t = Math.min(1, t + dt / dur); const k = t * t * (3 - 2 * t); fn(k); if (t >= 1) W.anim.splice(W.anim.indexOf(f), 1); }; W.anim.push(f); };
  /** armario/escondite: face = dirección hacia donde mira la puerta */
  W.hide = (id, x, z, lvl, face, w = 1.0, d = 0.65, h = 2.1, openType = 'closet') => {
    const y = Y[lvl];
    const f = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[face];
    const sx = f[0] ? d : w, sz = f[1] ? d : w;
    const col = W.col(x - sx / 2, y, z - sz / 2, x + sx / 2, y + h, z + sz / 2);
    const body = D.hide(openType, x, y, z, f, w, d, h);
    const rec = { id, x, z, lvl, y, face: f, openType, occ: [], pos: new THREE.Vector3(x + f[0] * (d / 2 + 0.7), y + 1, z + f[1] * (d / 2 + 0.7)), inside: new THREE.Vector3(x, y, z), body, col, leaves: body.userData.leaves || [], dk: 0, dTo: 0, dHold: 0 };
    // yaw de cámara mirando hacia FUERA del armario (en dirección f)
    rec.yaw = Math.atan2(-f[0], -f[1]);
    rec.hp = 0;
    W.hides.push(rec); return rec;
  };

  /** puertas del escondite: 'pulse' (alguien entra o sale), 'insp' (ELLA lo abre de par en par y mira dentro) */
  W.hideDoor = (h, mode) => {
    if (!h.leaves.length) return;
    if (mode === 'insp') { h.dTo = 1; h.dHold = 1.9; } else { h.dTo = Math.max(h.dTo, .55); h.dHold = Math.max(h.dHold, .35); }
    if (!h.anim) { h.anim = true; W.anim.push(h.animF = (dt) => {
      if (h.dHold > 0) h.dHold -= dt; else h.dTo = 0;
      const sp = h.dTo > h.dk ? (h.dTo >= 1 ? 5 : 3.2) : 2.2; h.dk += Math.sign(h.dTo - h.dk) * Math.min(Math.abs(h.dTo - h.dk), dt * sp);
      for (const l of h.leaves) l.rotation.y = l.userData.k * h.dk * 1.55;
      if (h.dk <= 0 && h.dTo === 0) { h.anim = false; W.anim.splice(W.anim.indexOf(h.animF), 1); }
    }); }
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
      portalAt.get(a).push({ to: b, cost: p.cost, via: p.via.map(v => ({ x: v[0], z: v[1], L: p.b.L, v: 1 })).concat([{ x: p.b.x, z: p.b.z, L: p.b.L, v: 1 }]) });
      portalAt.get(b).push({ to: a, cost: p.cost, via: p.via.slice().reverse().map(v => ({ x: v[0], z: v[1], L: p.a.L, v: 1 })).concat([{ x: p.a.x, z: p.a.z, L: p.a.L, v: 1 }]) });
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
    while (n !== start) { const c = came.get(n); const [L, i, j] = dec(n); out.push({ x: cx(i), z: cz(j), L }); if (c.via) for (let k = c.via.length - 1; k >= 0; k--) out.push(c.via[k]); n = c.from; } // (se invierte: el tramo de escalera va ANTES de la celda de llegada)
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
    for (const a of W.anim.slice()) a(dt);
  };
  /** reacciones visuales a los eventos de la partida (cajones que se abren, reliquias en el altar…) */
  W.react = (kind, id, game) => { for (const h of W.hooks) h(kind, id, game); };

  return W;

  /** vista nocturna para el interior de las ventanas: cielo, árboles muertos y gotas */
  function windowView() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#4a5878'); g.addColorStop(.6, '#2a3348'); g.addColorStop(1, '#10141c'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(200,210,230,.25)'; x.beginPath(); x.arc(190, 52, 18, 0, 6.3); x.fill();
    x.strokeStyle = '#06080c'; x.lineCap = 'round';
    const branch = (px, py, a, len, w) => { if (w < .6) return; const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke(); branch(ex, ey, a - .45 + Math.random() * .2, len * .72, w * .65); branch(ex, ey, a + .4 + Math.random() * .2, len * .7, w * .62); };
    branch(60, 256, -Math.PI / 2 - .05, 70, 9); branch(200, 256, -Math.PI / 2 + .1, 50, 6);
    x.fillStyle = '#05070a'; x.fillRect(0, 226, 256, 30);
    for (let i = 0; i < 90; i++) { const px = Math.random() * 256, py = Math.random() * 256; x.strokeStyle = 'rgba(190,205,230,.22)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 1, py + 6 + Math.random() * 8); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
}
