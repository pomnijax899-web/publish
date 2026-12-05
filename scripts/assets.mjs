/**
 * Descarga y optimiza los modelos 3D y texturas PBR (todos CC0 de Poly Haven) que usa el juego.
 * No forma parte del build: los resultados ya están en public/models y public/tex.
 *
 *   npm i --no-save @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp meshoptimizer
 *   node scripts/assets.mjs [carpeta-cache]
 *
 * Genera tres niveles por calidad:
 *   models/hi  texturas hasta 1024 px (calidad Alta)
 *   models/md  texturas hasta 512 px (Media)
 *   models/lo  256 px, solo color, malla simplificada (Baja / móviles)
 *   tex/1k y tex/512  texturas de superficies (color, normal, ARM)
 */
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = path.resolve(process.argv[2] || path.join(ROOT, '.asset-cache'));
const OUT_M = path.join(ROOT, 'public/models'), OUT_T = path.join(ROOT, 'public/tex');

// modelo → tamaño máximo de textura en calidad alta (los objetos pequeños no necesitan más)
export const MODELS = {
  // muebles
  ArmChair_01: 1024, sofa_03: 1024, ClassicConsole_01: 1024, gothic_coffee_table: 1024, gallinera_table: 1024,
  vintage_wooden_drawer_01: 1024, vintage_cabinet_01: 1024, side_table_tall_01: 512, painted_wooden_bench: 512,
  vintage_grandfather_clock_01: 1024, dining_chair_02: 1024, wooden_table_02: 1024, painted_wooden_chair_02: 512,
  painted_wooden_cabinet: 1024, painted_wooden_cabinet_02: 1024, wooden_bookshelf_worn: 1024, electric_stove: 512,
  WoodenTable_01: 1024, GothicBed_01: 1024, old_bed_frame: 1024, Rockingchair_01: 1024,
  WoodenChair_01: 1024, treasure_chest: 1024, spinning_wheel_01: 1024,
  // luces y decoración
  Chandelier_01: 1024, Chandelier_03: 1024, vintage_oil_lamp: 512, wooden_candlestick: 256, brass_candleholders: 512,
  ornate_mirror_01: 1024, mantel_clock_01: 512, fancy_picture_frame_01: 1024, hanging_picture_frame_02: 1024,
  antique_ceramic_vase_01: 512, Lantern_01: 512, alarm_clock_01: 512, concrete_cat_statue: 1024, horse_statue_01: 256,
  rubber_duck_toy: 256, book_encyclopedia_set_01: 512, magnifying_glass_01: 256,
  // cocina
  pot_enamel_01: 512, vintage_electric_kettle: 512, metal_jug: 512, wine_bottles_01: 512, carved_wooden_plate: 256,
  CheeseBox_01: 512, brass_pot_01: 512,
  // sótano y jardín
  wooden_crate_01: 1024, cardboard_box_01: 1024, wine_barrel_01: 1024, Barrel_02: 1024, power_box_01: 1024,
  metal_tool_chest: 512, wooden_bucket_01: 512, rusted_spade_01: 512, steel_frame_shelves_02: 512,
  // v4: muebles con puertas y cajones que se abren (botín) y objetos sueltos con física
  GothicCabinet_01: 1024, GothicCommode_01: 1024, drawer_cabinet: 1024, painted_wooden_nightstand: 512, medical_box: 512,
  ceramic_vase_01: 512, ceramic_vase_02: 512, ceramic_vase_03: 512, ceramic_vase_04: 512, brass_vase_03: 512, jug_01: 512, planter_pot_clay: 512,
  can_rusted: 256, russian_food_cans_01: 256, wooden_bowl_02: 256, painted_wooden_stool: 512, ceramic_pot: 512,
};
// triángulos máximos (por defecto 14 000)
const TRIS = {
  wooden_candlestick: 1500, treasure_chest: 16000, book_encyclopedia_set_01: 6000, brass_candleholders: 9000, wine_bottles_01: 6000,
  horse_statue_01: 4000, concrete_cat_statue: 9000, Lantern_01: 6000, spinning_wheel_01: 16000, vintage_cabinet_01: 22000, old_bed_frame: 20000,
  mantel_clock_01: 6000, power_box_01: 9000, cardboard_box_01: 4000, alarm_clock_01: 5000, dining_chair_02: 9000, gothic_coffee_table: 12000,
  Chandelier_03: 16000, Chandelier_01: 14000, rubber_duck_toy: 2500, magnifying_glass_01: 2500, vintage_electric_kettle: 7000, pot_enamel_01: 5000,
  WoodenChair_01: 9000, GothicBed_01: 16000, metal_tool_chest: 8000, wine_barrel_01: 8000, Rockingchair_01: 10000, steel_frame_shelves_02: 4000,
  drawer_cabinet: 12000, ceramic_vase_01: 2000, ceramic_vase_02: 2000, ceramic_vase_03: 2000, ceramic_vase_04: 2000, jug_01: 3000, wooden_bowl_02: 2500, can_rusted: 1500, ceramic_pot: 2500, brass_vase_03: 2000,
};
// texturas de superficies (color + normal + ARM)
export const TEXTURES = [
  'decrepit_wallpaper', 'peeling_painted_wall', 'wooden_panels', 'worn_plaster_wall', 'old_wood_floor', 'herringbone_parquet',
  'dark_wooden_planks', 'weathered_planks', 'dirty_tiles', 'old_mosaic_floor', 'rounded_square_tiled_wall', 'concrete_floor_worn_001',
  'castle_brick_broken_06', 'weathered_plank_siding', 'mossy_stone_wall', 'monastery_stone_floor', 'brown_mud_leaves_01', 'forest_leaves_02',
  'bark_willow_02', 'dark_wood', 'wood_cabinet_worn_long', 'rusty_metal_02', 'velour_velvet', 'hessian_230', 'mossy_rock',
  'roof_slates_02', 'fabric_pattern_07', 'marble_01', 'rustic_stone_wall', 'worn_planks',
];

const api = async (u) => { for (let i = 0; i < 4; i++) { const r = await fetch(u); if (r.ok) return r; await new Promise(s => setTimeout(s, 1500 * (i + 1))); } throw new Error('fallo al descargar ' + u); };
async function get(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await (await api(url)).arrayBuffer()));
}
async function fetchModel(name) {
  const dir = path.join(CACHE, 'models', name), gl = path.join(dir, name + '.gltf');
  if (fs.existsSync(gl)) return gl;
  const files = await (await api('https://api.polyhaven.com/files/' + name)).json();
  const g = files.gltf['1k'].gltf;
  await Promise.all(Object.entries(g.include).map(([p, f]) => get(f.url, path.join(dir, p))));
  await get(g.url, gl);
  return gl;
}
async function fetchTex(name) {
  const files = await (await api('https://api.polyhaven.com/files/' + name)).json();
  const out = {};
  for (const [k, key] of [['diff', 'Diffuse'], ['nor', 'nor_gl'], ['arm', 'arm']]) {
    const src = files[key] || (k === 'diff' && (files.col_1 || files.col_01)) || null;
    if (!src) continue; // algunas telas no traen mapa ARM: se usa rugosidad constante
    const f = path.join(CACHE, 'tex', `${name}_${k}.jpg`); await get(src['1k'].jpg.url, f); out[k] = f;
  }
  return out;
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
async function buildModel(name, max) {
  const src = await fetchModel(name);
  const tiers = { hi: max, md: Math.max(256, max / 2), lo: Math.max(128, max / 4) };
  for (const [tier, size] of Object.entries(tiers)) {
    const doc = await io.read(src);
    if (tier === 'lo') { // baja: solo color (los materiales se convierten a Lambert) y malla más ligera
      for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setOcclusionTexture(null); m.setMetallicRoughnessTexture(null); }
    }
    const steps = [dedup(), prune(), resample(), weld()];
    // límite de triángulos: algunos modelos traen detalle de escaneo innecesario para un juego (p. ej. 200 000 en una vela)
    let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
    const ratio = Math.min(1, (TRIS[name] || 14000) / tris) * (tier === 'lo' ? .45 : tier === 'md' ? .8 : 1);
    if (ratio < .97) { await MeshoptSimplifier.ready; steps.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: .01 })); }
    steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: tier === 'hi' ? 86 : 80 }));
    await doc.transform(...steps);
    const out = path.join(OUT_M, tier, name + '.glb'); fs.mkdirSync(path.dirname(out), { recursive: true });
    await io.write(out, doc);
  }
  return src;
}
async function buildTex(name) {
  const f = await fetchTex(name);
  for (const [dir, size, maps] of [['1k', 1024, ['diff', 'nor', 'arm']], ['512', 512, ['diff', 'nor', 'arm']]]) {
    fs.mkdirSync(path.join(OUT_T, dir), { recursive: true });
    for (const k of maps) if (f[k]) await sharp(f[k]).resize(size, size).webp({ quality: k === 'nor' ? 90 : 82 }).toFile(path.join(OUT_T, dir, `${name}_${k}.webp`));
  }
}

const only = process.argv.slice(3);
const credits = ['Modelos 3D y texturas: Poly Haven (https://polyhaven.com), licencia CC0 (dominio público).', ''];
for (const [name, max] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  process.stdout.write('modelo ' + name + '… '); await buildModel(name, max); console.log('ok');
  credits.push(`modelo  ${name}  https://polyhaven.com/a/${name}`);
}
for (const name of TEXTURES) {
  if (only.length && !only.includes(name)) continue;
  process.stdout.write('textura ' + name + '… '); await buildTex(name); console.log('ok');
  credits.push(`textura ${name}  https://polyhaven.com/a/${name}`);
}
if (!only.length) fs.writeFileSync(path.join(ROOT, 'public/CREDITOS.txt'), credits.join('\n') + '\n');
