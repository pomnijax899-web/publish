import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Recursos realistas (modelos 3D y texturas PBR CC0 de Poly Haven, ver public/CREDITOS.txt).
 * Tres niveles según la calidad: lo (Baja: 256 px, solo color, mallas simplificadas), md (512 px), hi (1024 px).
 * Se precargan en el menú y se comparten entre partidas (no se liberan al salir).
 */
export const MODELS = [
  'ArmChair_01', 'sofa_03', 'ClassicConsole_01', 'gothic_coffee_table', 'gallinera_table', 'vintage_wooden_drawer_01', 'vintage_cabinet_01',
  'side_table_tall_01', 'painted_wooden_bench', 'vintage_grandfather_clock_01', 'dining_chair_02', 'wooden_table_02', 'painted_wooden_chair_02',
  'painted_wooden_cabinet', 'painted_wooden_cabinet_02', 'wooden_bookshelf_worn', 'electric_stove', 'WoodenTable_01', 'GothicBed_01', 'old_bed_frame',
  'painted_wooden_nightstand', 'Rockingchair_01', 'WoodenChair_01', 'treasure_chest', 'spinning_wheel_01',
  'Chandelier_01', 'Chandelier_03', 'vintage_oil_lamp', 'wooden_candlestick', 'brass_candleholders', 'ornate_mirror_01', 'mantel_clock_01',
  'fancy_picture_frame_01', 'hanging_picture_frame_02', 'antique_ceramic_vase_01', 'Lantern_01', 'alarm_clock_01', 'concrete_cat_statue',
  'horse_statue_01', 'rubber_duck_toy', 'book_encyclopedia_set_01', 'magnifying_glass_01',
  'pot_enamel_01', 'vintage_electric_kettle', 'metal_jug', 'wine_bottles_01', 'carved_wooden_plate', 'CheeseBox_01', 'brass_pot_01',
  'wooden_crate_01', 'cardboard_box_01', 'wine_barrel_01', 'Barrel_02', 'power_box_01', 'metal_tool_chest', 'wooden_bucket_01', 'rusted_spade_01',
  'steel_frame_shelves_02',
  // v4: muebles que se abren y objetos sueltos con física
  'GothicCabinet_01', 'GothicCommode_01', 'drawer_cabinet', 'medical_box',
  'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_03', 'ceramic_vase_04', 'brass_vase_03', 'jug_01', 'planter_pot_clay', 'painted_wooden_stool', 'ceramic_pot',
  'can_rusted', 'russian_food_cans_01', 'wooden_bowl_02',
];
/** textura → tamaño real en metros de una repetición */
export const SURFACES = {
  decrepit_wallpaper: 2.5, peeling_painted_wall: 2, wooden_panels: 1.2, worn_plaster_wall: 2.5, old_wood_floor: 2, herringbone_parquet: 1.6,
  dark_wooden_planks: 2, weathered_planks: 2, dirty_tiles: 1.6, old_mosaic_floor: 1.4, rounded_square_tiled_wall: 1.2, concrete_floor_worn_001: 3,
  castle_brick_broken_06: 2.5, weathered_plank_siding: 2, mossy_stone_wall: 2.5, monastery_stone_floor: 2.5, brown_mud_leaves_01: 2.6, forest_leaves_02: 3,
  bark_willow_02: 1.5, dark_wood: 1.5, wood_cabinet_worn_long: 1.2, rusty_metal_02: 1.5, velour_velvet: .8, hessian_230: .5, mossy_rock: 1.2,
  roof_slates_02: 2.5, fabric_pattern_07: .6, marble_01: 1.2, rustic_stone_wall: 2, worn_planks: 1.5,
};

const TIER = ['lo', 'md', 'hi'];
const base = (import.meta.env && import.meta.env.BASE_URL) || './';

export const Assets = {
  tier: null, models: {}, tex: {}, boxes: {}, progress: 0, ready: false, promise: null, listeners: new Set(),
  /** carga (o reutiliza) el nivel de recursos de esta calidad; onProgress(0..1) */
  load(quality, renderer) {
    const tier = TIER[quality] || 'md';
    if (this.tier === tier && this.promise) return this.promise;
    if (this.tier && this.tier !== tier) this.release();
    this.tier = tier; this.ready = false; this.progress = 0;
    const gen = this.gen = (this.gen || 0) + 1, live = () => gen === this.gen; // una carga vieja (otra calidad) no escribe en la nueva
    const lambert = tier === 'lo', texDir = tier === 'hi' ? '1k' : '512';
    const total = MODELS.length + Object.keys(SURFACES).length * (lambert ? 1 : 3);
    let done = 0;
    const tick = () => { if (!live()) return; done++; this.progress = done / total; for (const f of this.listeners) f(this.progress); };
    const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
    const loadTex = (url, srgb) => new Promise((res) => tl.load(url, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; tick(); res(t); }, undefined, () => { tick(); res(null); }));
    const jobs = [];
    // texturas de superficie
    for (const name of Object.keys(SURFACES)) {
      const set = this.tex[name] = { size: SURFACES[name] };
      jobs.push(loadTex(`${base}tex/${texDir}/${name}_diff.webp`, true).then(t => { if (live()) set.map = t; else t?.dispose(); }));
      if (!lambert) {
        jobs.push(loadTex(`${base}tex/${texDir}/${name}_nor.webp`, false).then(t => { if (live()) set.normalMap = t; else t?.dispose(); }));
        jobs.push(loadTex(`${base}tex/${texDir}/${name}_arm.webp`, false).then(t => { if (live()) set.arm = t; else t?.dispose(); }));
      }
    }
    // modelos
    for (const name of MODELS) {
      jobs.push(new Promise((res) => gl.load(`${base}models/${tier}/${name}.glb`, (g) => {
        if (!live()) return res();
        const root = g.scene, conv = new Map(); // un material del GLB compartido por varias mallas se convierte una sola vez (si no: 1 draw call por malla)
        root.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = true; o.receiveShadow = true;
          o.geometry.userData.keep = true;
          const fix = (m) => {
            if (conv.has(m)) return conv.get(m);
            let r = m;
            if (lambert) { const gl = m.transmission > 0; r = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, side: m.side, transparent: m.transparent || gl, opacity: gl ? .3 : m.opacity, alphaTest: m.alphaTest, depthWrite: !gl }); m.dispose(); }
            else {
              if (m.map) m.map.anisotropy = aniso; m.envMapIntensity = .6;
              // vidrio con transmisión (lupa, despertador): sin entorno se ve negro; se vuelve vidrio translúcido normal
              if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = .28; m.depthWrite = false; m.roughness = Math.min(m.roughness, .08); m.envMapIntensity = 1.5; if (m.color) m.color.lerp(new THREE.Color(0xdfe8ec), .5); }
            }
            r.userData.keep = true; if (r.map) r.map.userData = { ...r.map.userData, keep: true };
            conv.set(m, r); return r;
          };
          o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
        });
        // el reloj de pie marca siempre las 4:15 (la pista del juego)
        if (name === 'vintage_grandfather_clock_01') {
          const hh = root.getObjectByName('vintage_grandfather_clock_01_HourHand'), mh = root.getObjectByName('vintage_grandfather_clock_01_MinuteHand');
          if (hh) hh.rotation.z = 1.655; if (mh) mh.rotation.z = -2.356;
        }
        root.updateMatrixWorld(true);
        this.models[name] = root; this.boxes[name] = new THREE.Box3().setFromObject(root);
        tick(); res();
      }, undefined, (e) => { console.warn('modelo no cargado', name, e); tick(); res(); })));
    }
    this.promise = Promise.all(jobs).then(() => { if (live()) { this.ready = true; for (const f of this.listeners) f(1); } return this; });
    return this.promise;
  },
  release() {
    for (const r of Object.values(this.models)) r.traverse(o => { if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) m[k]?.dispose(); m.dispose(); }); } });
    for (const s of Object.values(this.tex)) for (const k of ['map', 'normalMap', 'arm']) s[k]?.dispose();
    this.models = {}; this.tex = {}; this.boxes = {}; this.promise = null; this.ready = false; this.gen = (this.gen || 0) + 1;
  },
  has(name) { return !!this.models[name]; },
  /**
   * Copia de un modelo encajada en una caja: base apoyada en y, centrada en (x,z), girada rot (rad, eje Y).
   * fit: 'contain' (escala uniforme que cabe), 'stretch' (rellena la caja deformando como mucho ±25 %), 'h' (por altura).
   * node: nombre de un objeto del modelo para usar solo esa pieza.
   */
  place(name, x, y, z, w, h, d, o = {}) {
    const src = this.models[name]; if (!src) return null;
    let inner, box;
    if (o.node) {
      const n = src.getObjectByName(o.node); if (!n) return null;
      inner = n.clone(true); inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.scale.set(1, 1, 1);
      n.updateWorldMatrix(true, false); const q = new THREE.Quaternion(), sc = new THREE.Vector3(); n.matrixWorld.decompose(new THREE.Vector3(), q, sc); inner.quaternion.copy(q); inner.scale.copy(sc);
      inner.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(inner);
    } else { inner = src.clone(true); box = this.boxes[name]; }
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const rot = o.rot || 0, q90 = Math.abs(Math.round(rot / (Math.PI / 2))) % 2 === 1;
    const tx = q90 ? d : w, tz = q90 ? w : d;
    const fit = o.fit || 'contain';
    let s = Math.min(tx / size.x, h / size.y, tz / size.z);
    if (fit === 'h') s = h / size.y;
    if (fit === 'w') s = tx / size.x;
    const sv = new THREE.Vector3(s, s, s);
    if (fit === 'stretch') { const k = o.k || 1.25, cl = (v) => Math.min(s * k, Math.max(s / k, v)); sv.set(cl(tx / size.x), cl(h / size.y), cl(tz / size.z)); }
    const g = new THREE.Group();
    inner.position.set(-c.x * sv.x, -box.min.y * sv.y, -c.z * sv.z); inner.scale.multiply(sv);
    inner.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0);
    g.add(inner); g.rotation.y = rot; g.position.set(x, y, z);
    g.userData.size = new THREE.Vector3(size.x * sv.x, size.y * sv.y, size.z * sv.z);
    return g;
  },
};

/** materiales de un objeto: los marca como compartidos para que world.finalize los fusione */
export function shareMaterials(obj, set) { obj.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => set.add(m)); }); }
