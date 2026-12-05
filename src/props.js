import * as THREE from 'three';
import { Y } from './world.js';
import { Assets } from './assets.js';
import { mesh } from './decor.js';

/**
 * Construye la casa, el jardín y la capilla con muebles reales (modelos CC0 escaneados) y piezas procedurales
 * detalladas; devuelve los puntos interactivos. Las colisiones de los muebles se ponen aquí (W.col / W.colBox).
 */
export function buildHouse(W, rng, lootRng) {
  const I = []; // interactables
  const add = (id, x, y, z, text, r = 1.9) => { I.push({ id, x, y, z, text, r }); };
  const { mat } = W, D = W.decor, M = D.M;
  const B = Y[0], U = Y[2], A = Y[3], PI = Math.PI, H = PI / 2;
  const C = W.colBox; // colisión centrada en (x,z) con base en y
  /** modelo real a su tamaño real (s = escala); rot en radianes */
  const R = (name, x, y, z, rot = 0, s = 1, o = {}) => {
    const b = Assets.boxes[name]; if (!b) return null;
    return W.model(name, x, y, z, 1, (b.max.y - b.min.y) * s, 1, { rot, fit: 'h', ...o });
  };
  const O = (g, name, o) => { W.openable(g, name, o); return g; }; // mueble con puertas / cajones / tapas que se abren
  /** modelo real que se abre (mismo uso que R) */
  const RO = (name, x, y, z, rot = 0, s = 1, o = {}, oo = {}) => O(R(name, x, y, z, rot, s, o), name, oo);
  /** objeto suelto con física (se cae, rueda, se empuja; los pequeños se cogen y se lanzan) */
  const PHY = (g, kind, o = {}) => { if (g) { g.userData.dynamic = true; W.phys.push({ g, kind, ...o }); } return g; };
  const RP = (kind, name, x, y, z, rot = 0, s = 1, o = {}) => PHY(R(name, x, y, z, rot, s, o), kind);
  const panel = (pts, axis, at, m, t = .1) => { // muro poligonal (bajo-escalera) en el plano x-y
    const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))), g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
    const me = mesh(g, m, 0, 0, at - t / 2, W.group); return me;
  };

  /* ===== suelos / losas ===== */
  W.slab(0, 0, 10, 13, 16);                                    // sótano
  W.slab(1, 0, 0, 26, 14); W.slab(1, 0, 14, 2.5, 16); W.slab(1, 7.5, 14, 26, 16); // planta baja (hueco escalera sótano)
  W.slab(2, 0, 0, 26, 14); W.slab(2, 0, 14, 14.4, 16); W.slab(2, 19.2, 14, 26, 16); // planta alta (hueco escalera)
  // ático: el hueco de la escalera (sala de costura → ático) atraviesa la losa
  const AH = [23.25, 11.2, 24.25, 14.6];
  W.slab(3, 0, 0, 26, 16, { walk: false, holes: [AH] });
  for (const [x1, z1, x2, z2] of W.subRects([21, 10, 26, 16], [AH])) W.surfaces.push({ x1, z1, x2, z2, y: A, lvl: 3 });
  // suelo propio de cada cuarto (parquet en espiga, baldosas, mosaico…)
  const fl = (x1, z1, x2, z2, y, m) => W.floorPlane(x1, z1, x2, z2, y + .003, m);
  fl(8, 0, 26, 8, 0, mat.parquet); fl(21, 10, 26, 16, 0, mat.parquet);
  fl(0, 10, 9, 14, 0, mat.kitchenFloor); fl(0, 14, 2.5, 16, 0, mat.kitchenFloor); fl(7.5, 14, 9, 16, 0, mat.kitchenFloor);
  fl(9, 10, 13, 16, 0, mat.pantryFloor);
  fl(0, 10, 6, 16, U, mat.bathFloor); fl(16, 0, 26, 8, U, mat.parquet);
  // exterior
  const ext = (x1, z1, x2, z2) => { const pg = new THREE.PlaneGeometry(x2 - x1, z2 - z1); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x2 - x1), uv.getY(i) * (z2 - z1)); const m = new THREE.Mesh(pg, mat.grass); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, -0.02, (z1 + z2) / 2); m.receiveShadow = true; W.group.add(m); W.surfaces.push({ x1, z1, x2, z2, y: -0.02, lvl: 1 }); };
  ext(-8, -8, 34, 0); ext(-8, 16, 34, 48); ext(-8, 0, 0, 16); ext(26, 0, 34, 16);
  // umbrales de piedra en las puertas exteriores
  W.addBox(10.7, -.3, -1.25, 13.3, 0, 0, M.stone, { col: false }); W.surfaces.push({ x1: 10.7, z1: -1.25, x2: 13.3, z2: 0, y: 0, lvl: 1 });
  W.addBox(.8, -.3, 16, 3.2, 0, 17.1, M.stone, { col: false }); W.surfaces.push({ x1: .8, z1: 16, x2: 3.2, z2: 17.1, y: 0, lvl: 1 });

  /* ===== MUROS ===== */
  const Dr = (id, at, key, w = 1.2, msg) => ({ id, at, key, w, msg });
  // Planta baja
  W.wall(1, 0, 0, 26, 0, [Dr('front', 12, 'llave_maestra', 1.6, 'La puerta principal está cerrada con llave.')]);
  W.wall(1, 0, 16, 26, 16, [Dr('back', 2, 'llave_jardin', 1.2, 'La puerta trasera tiene candado. Necesitas la llave del jardín.')]);
  W.wall(1, 0, 0, 0, 16); W.wall(1, 26, 0, 26, 16);
  W.wall(1, 8, 0, 8, 8, [Dr('g_liv', 4)]); W.wall(1, 16, 0, 16, 8, [Dr('g_din', 4)]);
  W.wall(1, 0, 8, 8, 8, [Dr('g_liv2', 4)]); W.wall(1, 8, 8, 16, 8, [{ at: 12, w: 3 }]); W.wall(1, 16, 8, 26, 8, [Dr('g_din2', 20)]);
  W.wall(1, 0, 10, 26, 10, [Dr('g_kit', 4.5), Dr('g_pan', 11, 'llave_roja', 1.2, 'La despensa tiene un candado rojo.'), Dr('g_sta', 16.5, 'power', 1.2, 'Puerta eléctrica sin energía. El panel de fusibles debe estar en el sótano.'), Dr('g_stu', 23)]);
  W.wall(1, 9, 10, 9, 16); W.wall(1, 13, 10, 13, 16); W.wall(1, 21, 10, 21, 16, [Dr('g_stu2', 13.5)]);
  // Sótano
  W.wall(0, 0, 10, 13, 10); W.wall(0, 0, 16, 13, 16); W.wall(0, 0, 10, 0, 16); W.wall(0, 13, 10, 13, 16);
  W.wall(0, 9, 10, 9, 16, [Dr('b_fus', 12.5, null, 1.2)]);
  // Planta alta
  W.wall(2, 0, 0, 26, 0); W.wall(2, 0, 16, 26, 16); W.wall(2, 0, 0, 0, 16); W.wall(2, 26, 0, 26, 16);
  W.wall(2, 8, 0, 8, 8, [Dr('u_bed', 4)]); W.wall(2, 16, 0, 16, 8);
  W.wall(2, 0, 8, 8, 8, [Dr('u_bed2', 4)]); W.wall(2, 8, 8, 16, 8, [Dr('u_nur', 12)]); W.wall(2, 16, 8, 26, 8, [Dr('u_lib', 20, 'llave_biblioteca', 1.2, 'La puerta de la biblioteca está cerrada con llave.')]);
  W.wall(2, 0, 10, 26, 10, [Dr('u_bath', 3), Dr('u_mas', 9.5), { at: 16.5, w: 3 }, Dr('u_sew', 23)]);
  W.wall(2, 6, 10, 6, 16); W.wall(2, 13, 10, 13, 16); W.wall(2, 21, 10, 21, 16);
  // Ático (cuarto sobre la sala de costura) con vigas a la vista
  W.wall(3, 21, 10, 26, 10); W.wall(3, 21, 16, 26, 16); W.wall(3, 21, 10, 21, 16); W.wall(3, 26, 10, 26, 16);
  W.addBox(21, A + 3.3, 10, 26, A + 3.6, 16, mat.attic, { col: false });
  for (const z of [10.7, 11.9, 13.1, 14.3, 15.5]) W.addBox(21.1, A + 3.08, z - .08, 25.9, A + 3.3, z + .08, M.darker, { col: false });

  /* ===== ESCALERAS ===== */
  const rampY = (r, x) => r.ya + (r.yb - r.ya) * (x - r.x1) / (r.x2 - r.x1);
  // sótano: desciende hacia -x; se entra desde el sótano por el hueco x 2.4–3.6
  const rb = W.ramp(0, 2.5, 14, 7.5, 16, 'x', B, 0, true);
  W.rampUnder(rb, B, 0.3);
  W.col(2.4, 0, 13.9, 7.5, 0.95, 14.1); D.rail(2.5, 13.98, 0, 7.5, 13.98, 0);        // barandilla de la cocina (norte)
  W.col(2.35, 0, 14, 2.55, 0.95, 16); D.rail(2.45, 14.05, 0, 2.45, 15.85, 0);       // barandilla de la cocina (oeste)
  W.col(3.6, B, 13.9, 7.5, 0, 14.1);                                                  // tabique bajo la escalera (sótano)
  panel([[3.6, B], [7.5, B], [7.5, -.3], [3.6, rampY(rb, 3.6) - .3]], 'x', 14, mat.brick, .12);
  D.rail(3.6, 14.04, rampY(rb, 3.6), 6.0, 14.04, rampY(rb, 6.0));
  // principal: sube hacia +x
  const rm = W.ramp(1, 14.4, 14, 19.2, 16, 'x', 0, 3.6, true);
  W.rampUnder(rm, 0, 3.6);
  W.col(14.4, 0, 13.9, 19.2, U + 1.0, 14.1);                                          // bajo-escalera + barandilla de arriba
  W.col(14.3, U, 14, 14.5, U + 1.0, 16);
  panel([[14.8, 0], [19.2, 0], [19.2, 3.28]], 'x', 14, mat.wains, .08);
  D.rail(14.5, 14.05, rampY(rm, 14.5), 17.6, 14.05, rampY(rm, 17.6));
  D.rail(14.4, 13.95, U, 19.2, 13.95, U); D.rail(14.38, 14.05, U, 14.38, 15.85, U);
  W.portals.push({ a: { L: 0, x: 3.25, z: 13.25 }, b: { L: 1, x: 8.25, z: 15.25 }, via: [[2.9, 15.0], [7.2, 15.0]], cost: 14 });
  W.portals.push({ a: { L: 1, x: 13.75, z: 15.25 }, b: { L: 2, x: 19.75, z: 15.25 }, via: [[18.9, 15.0]], cost: 14 });
  // ático: escalera de buhardilla empinada y abierta (se sube y se baja andando; Mishi también)
  const ra = W.ramp(2, AH[0], AH[1], AH[2], AH[3], 'z', U, A, true, { open: true });
  W.rampUnder(ra, U, A);
  W.col(AH[0] - .09, U, AH[1], AH[0], A + 1, AH[3]); W.col(AH[2], U, AH[1], AH[2] + .09, A + 1, AH[3]); // laterales / barandilla del hueco
  W.col(AH[0] - .09, A, AH[1] - .09, AH[2] + .09, A + 1, AH[1]);
  D.rail(AH[0] - .045, AH[1] - .045, A, AH[0] - .045, AH[3], A, .9); D.rail(AH[2] + .045, AH[1] - .045, A, AH[2] + .045, AH[3], A, .9); D.rail(AH[0] - .045, AH[1] - .045, A, AH[2] + .045, AH[1] - .045, A, .9);
  // marco del hueco: brocal de madera en el suelo del ático y moldura en el techo de la sala de costura
  for (const [x1, z1, x2, z2] of [[AH[0], AH[1], AH[0] + .025, AH[3]], [AH[2] - .025, AH[1], AH[2], AH[3]], [AH[0], AH[1], AH[2], AH[1] + .025], [AH[0], AH[3] - .025, AH[2], AH[3]]]) W.addBox(x1, A - .3, z1, x2, A, z2, M.darker, { col: false, cast: false });
  for (const [x1, z1, x2, z2] of [[AH[0] - .08, AH[1] - .08, AH[0], AH[3] + .08], [AH[2], AH[1] - .08, AH[2] + .08, AH[3] + .08], [AH[0], AH[1] - .08, AH[2], AH[1]], [AH[0], AH[3], AH[2], AH[3] + .08]]) W.addBox(x1, A - .34, z1, x2, A - .3, z2, mat.trim, { col: false, cast: false });
  W.addBox(AH[0], A, AH[3], AH[2], A + .025, AH[3] + .1, mat.trim, { col: false, cast: false }); // umbral de llegada
  W.portals.push({ a: { L: 2, x: 23.75, z: 10.7 }, b: { L: 3, x: 23.75, z: 15.2 }, via: [[23.75, 11.0], [23.75, 14.85]], cost: 8 });

  /* ===== LUCES (el orden importa: game.powerOn deja apagadas la 19 y la 20) ===== */
  [[12, 2.7, 4, 'crystal'], [4, 2.7, 4, 'chand'], [21, 2.7, 4, 'chand'], [6, 2.7, 9, 'pendant'], [20, 2.7, 9, 'pendant'], [4.5, 2.7, 12.6, 'pendant'], [11, 2.7, 13, 'bulb'], [17, 2.7, 12.5, 'pendant'], [23.5, 2.7, 13, 'pendant'],
   [6, B + 2.7, 12.5, 'bulb'], [11, B + 2.7, 13, 'bulb'], [4, U + 2.7, 4, 'chand'], [12, U + 2.7, 4, 'pendant'], [21, U + 2.7, 4, 'chand'], [13, U + 2.7, 9, 'pendant'], [3, U + 2.7, 13, 'bulb'], [9.5, U + 2.7, 12.6, 'chand'], [17, U + 2.7, 12, 'pendant'], [22.3, U + 2.7, 12.6, 'pendant'], [23.5, A + 2.6, 12.2, 'bulb']]
    .forEach(([x, y, z, k]) => W.lamp(x, y, z, false, k));

  /* ====================== PLANTA BAJA ====================== */
  // ---- VESTÍBULO ----
  D.roundTable(12, 0, 4.3, .55, .76); C(12, 0, 4.3, 1.0, .76, 1.0);
  D.papers(W.group, 11.9, .76, 4.15, 1, 1); RP('vase', 'antique_ceramic_vase_01', 12.25, .76, 4.5, 0, .8);
  add('nota_hall', 12, .9, 4.2, 'Leer la nota de la mesa');
  R('vintage_grandfather_clock_01', 8.34, 0, 1.4, H, 1, { col: true }); add('reloj', 8.8, 1.7, 1.4, 'Examinar el reloj');
  R('painted_wooden_bench', 14.6, 0, 7.62, PI, 1, { col: true });
  R('ClassicConsole_01', 14.45, 0, .42, 0, 1, { col: true }); R('ornate_mirror_01', 14.45, 1.25, .13, 0, 1.35);
  D.candle(13.95, .95, .45, 1, 'stick'); D.candle(14.95, .95, .45, 1, 'stick'); RP('vase', 'ceramic_vase_03', 14.62, .95, .42, .4, 1);
  RP('pot', 'planter_pot_clay', 10.55, 0, .45, 0, 1);
  D.painting(9.7, 1.9, .12, 0, 'lady'); D.painting(15.88, 1.9, 1.9, -H, 'sea'); D.painting(8.12, 1.9, 6.2, H, 'house');
  D.rug(12, 0, 4.4, 3.4, 2.4);
  RO('GothicCommode_01', 15.6, 0, 2.2, -H, 1, { col: true }); D.candle(15.6, 1.212, 1.75, 1, 'stick'); RP('vase', 'antique_ceramic_vase_01', 15.62, 1.212, 2.6, 0, .55);
  W.decal(15.88, 1.45, 6.2, -H, 1.8, 1.3, 'blood', 'NO LA\nENOJES', 45);
  // ---- SALA ----
  D.fireplace(.12, 0, 5.5, H); C(.37, 0, 5.5, .5, 1.3, 1.95);
  RP('mclock', 'mantel_clock_01', .3, 1.255, 5.5, H); RP('vase', 'antique_ceramic_vase_01', .28, 1.255, 4.85, 0, .5); D.candle(.28, 1.255, 6.15, 1, 'stick');
  D.painting(.12, 2.05, 5.5, H, 'model');
  R('ClassicConsole_01', .42, 0, 2.6, H, 1, { col: true }); RP('statue', 'horse_statue_01', .4, .95, 3.0, H); RP('candle', 'wooden_candlestick', .38, .95, 2.15);
  add('cajon_sala', .85, .95, 2.6, 'Abrir el cajón (código de 4 dígitos)');
  R('sofa_03', 3.55, 0, 5.4, -H, 1, { col: true, colH: .8 });
  R('gothic_coffee_table', 2.05, 0, 5.4, 0, .75, { col: true }); D.candle(2.25, .42, 5.65, .8, 'stick'); D.papers(W.group, 1.9, .42, 5.2, 2, 1);
  R('ArmChair_01', 1.45, 0, 7.15, -2.64, 1); C(1.45, 0, 7.15, .8, .9, .75);
  D.catBed(2.65, 0, 7.35);
  const rock1 = R('Rockingchair_01', 6.2, 0, 6.55, -2.2, 1, { dynamic: true }); C(6.2, 0, 6.55, .7, .9, .7);
  D.bookcase(4.2, 0, .12, 2.0, 2.25, .38, 0); C(4.2, 0, .31, 2.0, 2.25, .38);
  R('side_table_tall_01', 2.65, 0, .35, 0, 1, { col: true }); RP('vase', 'antique_ceramic_vase_01', 2.65, .76, .35, 0, .8); RP('vase', 'ceramic_vase_02', 5.75, 0, .42, 0, 1);
  D.painting(6.2, 1.85, 7.88, PI, 'cat');
  RO('drawer_cabinet', 7.65, 0, 2.5, -H, 1, { col: true }); RP('candle', 'wooden_candlestick', 7.62, 1.88, 2.15, 0, .8);
  D.rug(2.3, 0, 5.4, 3.4, 2.4, H);
  W.hide('h_sala', 7.6, 1.0, 1, '-x', 1.0, 0.6);
  W.decal(7.88, 1.5, 6.3, -H, 1.6, 1.2, 'blood', 'ELLA TIENE\nHAMBRE', 70);
  // ---- COMEDOR ----
  D.table(21, 0, 4, 2.8, .78, 1.1, 0); C(21, 0, 4, 2.8, .78, 1.1);
  for (const x of [20.1, 21, 21.9]) { RP('chair', 'dining_chair_02', x, 0, 3.15, 0); RP('chair', 'dining_chair_02', x, 0, 4.85, PI); RP('plate', 'carved_wooden_plate', x, .78, 3.68); RP('plate', 'carved_wooden_plate', x, .78, 4.32); }
  RP('chair', 'WoodenChair_01', 22.95, 0, 4, -H); RP('chair', 'dining_chair_02', 19.1, 0, 4, H);
  RP('bottles', 'wine_bottles_01', 21.2, .78, 4.02, 0, .8); RP('pan', 'brass_pot_01', 22.05, .78, 4, 0, .7);
  D.candle(20.4, .78, 4, 1.1, 'stick'); D.candle(21.6, .78, 3.95, 1.1, 'stick');
  RO('vintage_cabinet_01', 25.55, 0, 3.6, -H, 1, { col: true });
  RO('GothicCabinet_01', 16.66, 0, 1.6, H, 1, { col: true });
  R('side_table_tall_01', 25.6, 0, 7.55, 0, 1, { col: true }); D.candle(25.6, .76, 7.55, 1.2, 'stick'); RP('bvase', 'brass_vase_03', 25.55, 0, 6.6, 0, 1);
  D.painting(21, 2.1, .12, 0, 'portrait'); add('foto_comedor', 21, 2.2, 0.35, 'Examinar el retrato de familia', 2.6);
  D.painting(16.12, 1.9, 6.3, H, 'flowers');
  D.rug(21, 0, 4, 4.0, 2.6);
  W.hide('h_com', 25.3, 1.3, 1, '-x', 1.0, 0.6);
  // ---- PASILLO ----
  D.rug(13, 0, 9, 24, .9);
  D.painting(6.2, 1.85, 8.12, 0, 'model'); D.painting(17.6, 1.85, 8.12, 0, 'cat'); D.painting(24, 1.85, 8.12, 0, 'sea');
  // ---- COCINA ----
  D.counter(1.95, 0, 10.12, 3.65, 0, { sink: -.6 }); C(1.95, 0, 10.43, 3.65, .92, .62);
  D.plateRack(1.6, 1.35, 10.12, 1.4, 0);
  RO('electric_stove', 5.55, 0, 10.45, 0, 1, { col: true }); RP('pan', 'pot_enamel_01', 5.5, .86, 10.42);
  D.counter(7.35, 0, 10.12, 3.0, 0); C(7.35, 0, 10.43, 3.0, .92, .62);
  RP('kettle', 'vintage_electric_kettle', 6.35, .92, 10.42); RO('CheeseBox_01', 7.6, .92, 10.45); RO('medical_box', 3.2, .92, 10.42); D.jar(W.group, 8.25, .92, 10.4, 0xc87a30); D.jar(W.group, 8.5, .92, 10.38, 0x6a1018, .9);
  D.fridge(8.88, 0, 12.0, -H); C(8.55, 0, 12, .66, 1.78, .76); add('nevera', 8.1, 1.2, 12, 'Abrir la nevera');
  RO('painted_wooden_cabinet', .43, 0, 12.8, H, 1, { col: true }, { story: [[/drawer_01$/, 'cajon_cocina']] });
  RP('jug', 'metal_jug', .4, 1.18, 13.25, 0, .8); RP('pan', 'brass_pot_01', .45, 1.18, 12.4, 0, .75);
  if (!R('wooden_table_02', 5.0, 0, 12.4, 0, 1, { col: true })) { D.table(5.0, 0, 12.4, 1.4, .78, .85, 0, { mat: M.oak }); C(5, 0, 12.4, 1.4, .78, .85); }
  RP('chair', 'painted_wooden_chair_02', 3.95, 0, 12.4, H); RP('chair', 'painted_wooden_chair_02', 6.05, 0, 12.4, -H); RP('stool', 'painted_wooden_stool', 7.45, 0, 11.35, .3);
  RP('plate', 'carved_wooden_plate', 4.75, .8, 12.4); RP('lamp', 'vintage_oil_lamp', 5.3, .8, 12.3, 0, .5); RP('bowl', 'wooden_bowl_02', 5.45, .8, 12.62, 0, 1);
  RP('jug', 'metal_jug', 8.55, 0, 13.1);
  const bowls = D.bowls(2.0, 0, 11.15, 0);
  W.hide('h_coc', 0.4, 14.5, 1, '+x', 0.9, 0.6, 2.1, 'cupboard');
  W.decal(8.88, 1.4, 14, -Math.PI / 2, 1.6, 1.2, 'blood', 'DEJAME\nSALIR', 55);
  add('ramp_sotano', 8.2, 0.5, 15, '', 0);
  // ---- DESPENSA ----
  D.pantryShelf(9.12, 0, 12.6, 2.6, 2.0, .45, H); C(9.35, 0, 12.6, .46, 2.0, 2.6);
  D.pantryShelf(12.88, 0, 12.2, 1.8, 1.8, .4, -H); C(12.68, 0, 12.2, .4, 1.8, 1.8);
  const sacks = [[10.2, 15.4], [11.6, 15.4], [12.2, 13.7]].map(([x, z], i) => {
    const g = D.sack(x, 0, z, (rng() - .5) * 1.2, 1.05); g.userData.dynamic = true; C(x, 0, z, .7, .6, .5);
    add('saco' + i, x, 0.7, z, 'Mover el saco', 1.6); return g;
  });
  D.sack(9.65, 0, 15.45, .4, .85); D.sack(12.45, 0, 15.3, -.5, .95); D.sack(10.9, .42, 15.55, 1.4, .7);
  W.item('leche', 0, -50, 0);
  // ---- ESCALERA ----
  D.painting(14.4, 1.85, 10.12, 0, 'lady');
  R('side_table_tall_01', 20.6, 0, 10.55, 0, 1, { col: true }); RP('vase', 'antique_ceramic_vase_01', 20.6, .76, 10.55, 0, .9);
  R('painted_wooden_bench', 13.37, 0, 12.0, H, 1, { col: true });
  // ---- ESTUDIO ----
  D.desk(23.5, 0, 15.88, 1.5, .78, .72, PI); C(23.5, 0, 15.52, 1.5, .8, .72);
  D.bankerLamp(W.group, 24.0, .785, 15.6, PI); D.papers(W.group, 23.3, .785, 15.45, 3, 2); D.inkwell(W.group, 22.95, .785, 15.65);
  RP('lens', 'magnifying_glass_01', 23.75, .785, 15.3, .4, .9);
  add('nota_estudio', 23.4, .95, 15.35, 'Leer los papeles del escritorio');
  RP('chair', 'dining_chair_02', 23.5, 0, 14.75, 0); RP('bvase', 'brass_vase_03', 25.5, 0, 15.55, .5, .9);
  const safe = D.safe(25.88, 0, 14.5, -H); C(25.58, 0, 14.5, .6, .62, .6);
  add('caja_fuerte', 25.1, 0.8, 14.5, 'Abrir la caja fuerte (código de 4 dígitos)');
  D.bookcase(25.88, 0, 11.2, 1.6, 2.25, .38, -H); C(25.69, 0, 11.2, .38, 2.25, 1.6);
  R('ArmChair_01', 21.95, 0, 11.0, .785); C(21.95, 0, 11.0, .8, .9, .8);
  RO('GothicCommode_01', 24.6, 0, 10.39, 0, 1, { col: true }); RP('lamp', 'vintage_oil_lamp', 24.2, 1.212, 10.35, 0, .5);
  D.rug(23.6, 0, 13.0, 2.6, 1.8);
  W.hide('h_est', 21.7, 15.5, 1, '+x', 0.9, 0.6);
  W.item('linterna_uv', 0, -50, 0);

  /* ====================== SÓTANO ====================== */
  D.workbench(6, B, 10.12, 1.8, .9, .7, 0); C(6, B, 10.47, 1.8, .9, .7); RP('cans', 'russian_food_cans_01', 5.45, B + .9, 10.4, .3, 1); RP('can', 'can_rusted', 6.75, B + .9, 10.55, 0, 1);
  RP('can', 'can_rusted', 4.9, B, 12.9, 1.2, 1); RP('pot', 'ceramic_pot', 8.45, B, 14.2, 0, 1);
  D.table(2.3, B, 10.5, 1.1, .76, .6, 0, { style: 'square', mat: W.pm('worn_planks', { color: 0x9a8268 }) }); C(2.3, B, 10.5, 1.1, .76, .6);
  D.papers(W.group, 2.2, B + .76, 10.5, 2, 2); D.candle(2.7, B + .76, 10.4, 1, 'stick'); RP('cjug', 'jug_01', 1.95, B + .76, 10.62, .6, 1);
  add('diario_sotano', 2.3, B + 0.9, 10.55, 'Leer el diario');
  R('steel_frame_shelves_02', .45, B, 10.4, 0, 1, { col: true });
  RO('wine_barrel_01', .52, B, 11.65, H, 1, { col: true }); RO('wine_barrel_01', .52, B, 12.5, H + .5, 1, { col: true });
  // pila de cajas (al moverlas cae la de arriba)
  R('cardboard_box_01', .45, B, 14.55, .2); R('wooden_crate_01', 1.25, B, 15.6, 0); R('cardboard_box_01', 1.3, B, 14.5, -.4, 1.1);
  const topBox = R('cardboard_box_01', .5, B + .34, 14.6, -.3, 1, { dynamic: true }); R('wooden_crate_01', 1.25, B + .35, 15.6, .15, .95);
  C(.95, B, 14.95, 1.7, 1.0, 1.6);
  add('cajas', 1.7, B + 0.8, 14.5, 'Mover las cajas', 1.7);
  W.hide('h_sot', 4.2, 10.6, 0, '+z', 0.9, 0.6, 2.1, 'cupboard');
  // cuarto de la caldera
  const boiler = D.boiler(11.5, B, 15.88, PI); C(11.5, B, 15.43, 1.05, 1.2, .95);
  add('caldera', 11.5, B + 0.6, 14.75, 'Abrir la caldera');
  const fuse = D.fuseBoard(12.88, B + 1.0, 12.6, -H); add('fusibles', 12.45, B + 1.3, 12.6, 'Panel de fusibles', 1.8);
  R('wooden_crate_01', 10.0, B, 10.6, 0, 1, { col: true }); RO('metal_tool_chest', 12.4, B, 10.47, 0, 1, { col: true });
  R('wooden_crate_01', 8.3, B, 10.45, .1, 1, { col: true }); RO('wooden_crate_01', 8.3, B + .35, 10.45, -.2, .9);
  D.pipes(.2, 8.8, B + 3.05, 10.35, .05); D.pipes(9.2, 12.8, B + 3.0, 15.75, .06);
  W.decal(12.88, B + 1.6, 11, -Math.PI / 2, 1.4, 1, 'blood', 'LA LUZ\nLA CALMA', 60);

  /* ====================== PLANTA ALTA ====================== */
  // ---- DORMITORIO ----
  R('old_bed_frame', 1.12, U, 7.0, H, 1, { col: true, colH: .6 }); D.bedding(1.12, U + .42, 7.0, .86, 1.9, H);
  RO('painted_wooden_nightstand', .36, U, 6.0, H, 1, { col: true }); D.papers(W.group, .33, U + .616, 6.05, 1, 2); D.candle(.3, U + .616, 5.82, .9, 'stick');
  RO('GothicCommode_01', .39, U, 3.0, H, 1, { col: true }); RP('brass', 'brass_candleholders', .4, U + 1.212, 3.3, H, .8);
  add('nota_dorm', 0.55, U + 0.8, 6.0, 'Leer la hoja del diario');
  RO('painted_wooden_cabinet', 4.6, U, .43, 0, 1, { col: true }); R('ornate_mirror_01', 4.6, U + 1.3, .13, 0, 1.3);
  RP('clock', 'alarm_clock_01', 4.2, U + 1.18, .45, .3); RP('vase', 'antique_ceramic_vase_01', 5.0, U + 1.18, .42, 0, .6);
  R('Rockingchair_01', 6.6, U, 6.3, -2.3); C(6.6, U, 6.3, .7, .9, .7);
  D.painting(.12, U + 1.95, 3.0, H, 'flowers');
  D.rug(3.2, U, 4.2, 2.4, 1.8);
  W.hide('h_dorm', 7.4, 1.4, 2, '-x', 1.0, 0.6);
  // ---- HABITACIÓN INFANTIL ----
  R('old_bed_frame', 8.97, U, 6.7, H, .85, { col: true, colH: .5 }); D.bedding(8.97, U + .36, 6.7, .72, 1.6, H, { color: 0x4a5a7a });
  D.doll(W.group, 8.55, U + .53, 6.55, H, 1); D.doll(W.group, 8.6, U + .53, 6.9, H + .3, .85);
  const horse = D.rockingHorse(13.6, U, 5.6, -.7); C(13.6, U, 5.6, 1.0, .9, .5);
  RO('treasure_chest', 14.4, U, .38, 0, 1, { col: true }, { story: [[/_lid$/, 'nota_nur', 'nur_chest']] }); RP('statue', 'horse_statue_01', 13.55, U, .4, .3);
  RO('painted_wooden_nightstand', 8.36, U, 5.4, H, 1, { col: true }); RP('lamp', 'vintage_oil_lamp', 8.38, U + .616, 5.3, 0, .45);
  D.roundTable(11.8, U, 4.4, .38, .45, { mat: W.cm(0xe6dccb, { rough: .5 }) }); C(11.8, U, 4.4, .8, .5, .8);
  D.teaSet(W.group, 11.8, U + .45, 4.4);
  D.doll(W.group, 11.2, U, 4.4, H, .9); D.doll(W.group, 12.4, U, 4.4, -H, .9); D.doll(W.group, 11.8, U, 5.0, PI, .9);
  D.blocks(W.group, 10.3, U, 2.8, 'MISHI'); RP('duck', 'rubber_duck_toy', 10.95, U, 3.25, -.6, .55);
  RP('chair', 'painted_wooden_chair_02', 9.9, U, 1.1, .4, .72);
  D.chalkboard(15.88, U + 1.75, 3.6, -H);
  D.rug(12, U, 3.4, 2.6, 2.6, 0, W.pm('fabric_pattern_07', { color: 0x5a6a8a }));
  W.hide('h_nur', 15.4, 6.0, 2, '-x', 1.0, 0.6);
  W.decal(12, U + 1.5, 0.12, 0, 1.6, 1.6, 'uv', '1  3\n5  3'); // pista UV
  // ---- BIBLIOTECA ----
  for (let i = 0; i < 4; i++) { D.bookcase(18.5 + i * 2, U, .12, 1.8, 2.5, .4, 0, { objects: i === 1 }); C(18.5 + i * 2, U, .32, 1.8, 2.5, .4); }
  // los cuatro libros del acertijo, de colores, sobresalen en la balda central
  const puzzle = new THREE.Group(); puzzle.userData.dynamic = true; W.group.add(puzzle);
  [0x2a8a35, 0xd4b82a, 0xb02020, 0x2050b0].forEach((c, i) => { const b = mesh(new THREE.BoxGeometry(.05, .3, .26), W.cm(c, { rough: .6 }), 20.72 + i * .062, U + 1.033 + .15, .43, puzzle); b.rotation.z = (i - 1.5) * .02; });
  add('libros', 20.8, U + 1.25, 0.85, 'Ordenar los libros de la estantería', 2.5);
  D.table(21.5, U, 5.0, 1.6, .76, .9, 0); C(21.5, U, 5, 1.6, .76, .9);
  RP('books', 'book_encyclopedia_set_01', 21.15, U + .76, 4.85, .3, .9); RP('lamp', 'vintage_oil_lamp', 22.05, U + .76, 5.15, 0, .55); D.papers(W.group, 21.85, U + .76, 4.8, 2, 0);
  RP('chair', 'dining_chair_02', 21.5, U, 5.8, PI);
  R('ArmChair_01', 17.25, U, 5.55, 2.2); C(17.25, U, 5.55, .8, .9, .8);
  R('side_table_tall_01', 17.0, U, 6.7, 0, 1, { col: true }); D.candle(17.0, U + .76, 6.7, 1, 'stick');
  D.rug(21.5, U, 5.0, 4.2, 2.8);
  W.hide('h_lib', 25.4, 6.5, 2, '-x', 1.0, 0.6);
  RO('drawer_cabinet', 25.65, U, 4.6, -H, 1, { col: true }); D.candle(25.62, U + 1.88, 4.3, 1, 'stick'); RP('vase', 'ceramic_vase_04', 25.62, U + 1.88, 4.95, 0, 1);
  W.item('reliq_luna', 0, -50, 0);
  W.decal(16.12, U + 1.4, 4, Math.PI / 2, 1.6, 1.2, 'blood', 'MIAU\nMIAU\nMIAU', 80);
  // ---- PASILLO ALTO ----
  D.rug(13, U, 9, 24, .9);
  D.painting(7.0, U + 1.85, 8.12, 0, 'model'); D.painting(16.0, U + 1.85, 8.12, 0, 'cat');
  // ---- BAÑO ----
  D.bathtub(1.3, U, 15.35, 0); RP('duck', 'rubber_duck_toy', 1.85, U + .49, 15.3, -.8, .4);
  W.hide('h_baño', 1.3, 15.35, 2, '-z', 2.0, 0.8, 1.9, 'curtain');
  D.toilet(5.1, U, 15.88, PI); C(5.1, U, 15.5, .45, .45, .7);
  D.pedSink(.12, U, 11.3, H); C(.4, U, 11.3, .5, .9, .7);
  R('ornate_mirror_01', .13, U + 1.4, 11.3, H, 1.1);
  D.towel(1.9, U, 10.12, 0);
  const brush = W.item('cepillo', .19, U + .885, 11.3); brush.rotation.y = H;
  add('cepillo', 0.45, U + 1.1, 11.3, 'Tomar el cepillo', 1.7);
  // ---- DORMITORIO PRINCIPAL ----
  R('GothicBed_01', 10.2, U, 14.86, PI, 1, { col: true, colH: .7 });
  RO('painted_wooden_nightstand', 8.6, U, 15.645, PI, 1, { col: true }, { story: [[/_drawer$/, 'mesita']] }); D.candle(8.45, U + .616, 15.7, 1, 'stick');
  RO('painted_wooden_nightstand', 11.65, U, 15.645, PI, 1, { col: true }); RP('clock', 'alarm_clock_01', 11.5, U + .616, 15.7, PI + .3); RP('lamp', 'vintage_oil_lamp', 11.8, U + .616, 15.72, 0, .5);
  RO('vintage_wooden_drawer_01', 6.63, U, 12.6, H, 1, { col: true }); R('ornate_mirror_01', 6.13, U + 1.35, 12.6, H, 1.25); RP('vase', 'antique_ceramic_vase_01', 6.5, U + 1.09, 13.15, 0, .6); RP('vase', 'ceramic_vase_01', 12.55, U, 10.5, 0, 1);
  RP('chair', 'painted_wooden_chair_02', 7.1, U, 14.6, H + .4);
  D.painting(12.1, U + 2.05, 15.88, PI, 'house');
  D.rug(10.2, U, 12.6, 2.6, 1.6);
  W.hide('h_mas', 12.5, 12.5, 2, '-x', 1.0, 0.6);
  // ---- ESCALERA ALTA ----
  D.painting(13.12, U + 1.85, 12.0, H, 'sea');
  R('side_table_tall_01', 20.6, U, 10.5, 0, 1, { col: true }); RP('vase', 'antique_ceramic_vase_01', 20.6, U + .76, 10.5, 0, .9);
  // ---- SALA DE COSTURA ----
  D.table(24.85, U, 10.48, 1.3, .76, .6, 0, { mat: M.oak }); C(24.85, U, 10.48, 1.3, .76, .6);
  D.sewingMachine(W.group, 24.85, U + .76, 10.45, 0);
  RP('chair', 'painted_wooden_chair_02', 24.85, U, 11.3, PI);
  D.dressForm(21.75, U, 15.3, 2.4); C(21.75, U, 15.3, .5, 1.6, .5);
  R('spinning_wheel_01', 25.35, U, 15.2, -H + .3, 1, { col: true });
  RP('box', 'cardboard_box_01', 21.55, U, 10.6, .3);
  RO('painted_wooden_cabinet_02', 21.36, U, 13.0, H, 1, { col: true });

  /* ====================== ÁTICO ====================== */
  R('wooden_crate_01', 22.0, A, 12.3, H, 1, { col: true }); const mbox = D.musicBox(22.0, A + .35, 12.3, H);
  D.candle(21.95, A + .35, 12.62, 1); D.candle(21.92, A + .35, 11.98, .8);
  add('cajamusica', 22.1, A + 0.5, 12.3, 'Caja de música');
  RO('treasure_chest', 25.2, A, 15.6, PI, 1, { col: true }, { story: [[/_lid$/, 'baul']] });
  W.hide('h_atic', 21.45, 13.9, 3, '+x', 1.0, 0.7, 1.4, 'cupboard');
  D.dressForm(21.7, A, 15.3, .5, { sheet: true }); C(21.7, A, 15.3, .5, 1.6, .5);
  D.sheet(25.3, A, 11.0, .85, .95, .75, .1); C(25.3, A, 11.0, .9, 1.0, .8);
  const rock2 = R('Rockingchair_01', 25.15, A, 13.3, -H, 1, { dynamic: true }); C(25.15, A, 13.3, .8, .9, .7);
  RP('box', 'cardboard_box_01', 21.5, A, 10.55, .3); RP('box', 'cardboard_box_01', 21.55, A + .345, 10.5, -.2, .9);
  RP('lantern', 'Lantern_01', 22.55, A, 15.55, .4, 1.2);
  W.item('pelota', 0, -50, 0); W.item('reliq_hogar', 0, -50, 0);
  W.decal(21.12, A + 1.6, 11.7, Math.PI / 2, 1.6, 1.2, 'blood', 'ESTÁ AQUÍ', 85);

  /* ====================== EXTERIOR ====================== */
  D.houseRoof(); D.canopy(12, 0, -1, 2.4); D.canopy(2, 16, 1, 1.8);
  // verja de hierro forjado alrededor de toda la finca (con colisión)
  const fence = (x1, z1, x2, z2) => { D.fence(x1, z1, x2, z2); if (z1 === z2) W.col(x1, 0, z1 - .12, x2, 1.6, z1 + .12); else W.col(x1 - .12, 0, z1, x1 + .12, 1.6, z2); };
  fence(-8, 46, 34, 46); fence(-8, 16, -8, 46); fence(34, 16, 34, 46); fence(-8, 16, -.2, 16); fence(26.2, 16, 34, 16);
  fence(-8, -8, 34, -8); fence(-8, -8, -8, 16); fence(34, -8, 34, 16);
  // árboles muertos ramificados
  const keepOut = [[4, 30, 3], [22, 26, 3], [28, 21, 2.2], [6, 21, 1.6], [14, 41.5, 6], [2, 18, 2.5], [9, 27, 2]];
  const free = (x, z, r = 0) => keepOut.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) > kr + r);
  for (let i = 0, n = 0; i < 40 && n < 13; i++) {
    const x = -5 + rng() * 36, z = 19 + rng() * 25; if (!free(x, z, 1)) continue; n++;
    D.deadTree(x, z, rng, .9 + rng() * .4); W.col(x - .3, 0, z - .3, x + .3, 4, z + .3);
  }
  for (const [x, z, s] of [[-4.5, -4, .9], [30.5, -5, 1.1], [-5, 9, 1], [31, 10, 1.2], [5, -6, .8]]) { D.deadTree(x, z, rng, s); W.col(x - .3, 0, z - .3, x + .3, 4, z + .3); }
  // cementerio de los gatos
  for (let i = 0, n = 0; i < 40 && n < 9; i++) {
    const x = 1 + rng() * 30, z = 20 + rng() * 15; if (!free(x, z, .8) || (x > 9 && x < 19 && z > 34)) continue;
    D.tombstone(x, z, rng, n++); W.col(x - .35, 0, z - .15, x + .35, 1.1, z + .15);
  }
  const grave = D.grave(4, 30); grave.mound.userData.dynamic = true; add('tumba', 4, 0.4, 30, 'Cavar la tierra removida', 2.2);
  W.item('pala', 6, 0, 21); add('pala', 6, 0.5, 21, 'Tomar la pala', 1.7);
  W.item('agua_dummy', 0, -50, 0);
  D.well(22, 26); W.col(20.9, 0, 24.9, 23.1, 1.0, 27.1); add('pozo', 22, 1.2, 26, 'Sacar agua del pozo', 2.4);
  W.hide('h_jar', 28, 21, 1, '-x', 1.2, 0.8, 2.2, 'shed');
  D.path([[2, 17.3], [3.2, 20], [6.5, 24.2], [10.5, 29], [13, 33], [14, 37.4]]); D.path([[8.6, 26.6], [13, 27.2], [17.5, 26.6], [20.4, 26.2]]); D.path([[12, -1.6], [12, -7.4]]);
  D.lampPost(1.2, 18.6); D.lampPost(12.6, 35.6); D.lampPost(10.6, -1.8); D.lampPost(13.4, -1.8);
  for (const [x, z] of [[1.2, 18.6], [12.6, 35.6], [10.6, -1.8], [13.4, -1.8]]) W.col(x - .12, 0, z - .12, x + .12, 2.4, z + .12);
  const spots = []; for (let i = 0; i < 170; i++) { const front = i < 40, x = -7.5 + rng() * 41, z = front ? -7.5 + rng() * 7 : 16.6 + rng() * 29; if (!front && x > 9.6 && x < 18.4 && z > 37.6 && z < 45.4) continue; spots.push([x, z, .7 + rng() * .8]); }
  D.grass(spots);
  for (const [x, z] of [[3, -.7], [7, -.8], [17, -.8], [22.5, -.7], [-7.2, 30], [33, 40], [25, 45.2], [-6.8, 20]]) D.bush(x, z, rng);
  // ---- CAPILLA ----
  W.wall(1, 10, 38, 18, 38, [{ at: 14, w: 1.8 }], mat.stone); W.wall(1, 10, 45, 18, 45, [], mat.stone); W.wall(1, 10, 38, 10, 45, [], mat.stone); W.wall(1, 18, 38, 18, 45, [], mat.stone);
  for (const [x1, z1, x2, z2] of [[9.9, 37.9, 18.1, 38.1], [9.9, 44.9, 18.1, 45.1], [9.9, 38, 10.1, 45], [17.9, 38, 18.1, 45]]) W.addBox(x1, 3.3, z1, x2, 3.62, z2, mat.stone, { col: false });
  fl(10, 38, 18, 45, 0, mat.chapelFloor);
  D.chapelRoof();
  for (const z of [39.0, 41.0, 42.9, 44.5]) { W.addBox(10.1, 3.28, z - .1, 17.9, 3.48, z + .1, M.darker, { col: false }); W.addBox(13.93, 3.48, z - .07, 14.07, 5.75, z + .07, M.darker, { col: false }); }
  W.addBox(13.9, 5.62, 38.1, 14.1, 5.85, 44.9, M.darker, { col: false });
  for (const [x, z] of [[12, 39.8], [16, 39.8], [12, 41.2], [16, 41.2]]) { D.pew(x, 0, z); C(x, 0, z + .02, 1.8, .9, .5); }
  W.item('llave_maestra', 12.2, .465, 41.25); add('llave_maestra', 12.2, 0.8, 41.25, 'Tomar la llave maestra', 1.8);
  D.altar(14, 0, 43.9); C(14, 0, 43.9, 2.6, 1.0, 1.05); add('altar', 14, 1.5, 43.2, 'Altar de Mishi', 2.2);
  D.candleStand(12.4, 0, 43.2); D.candleStand(15.6, 0, 43.2); C(12.4, 0, 43.2, .35, 1.2, .35); C(15.6, 0, 43.2, .35, 1.2, .35);
  D.candle(13.35, 1.015, 43.55, .9); D.candle(14.65, 1.015, 43.55, .9);
  D.roseWindow(14, 4.6, 44.98, PI); D.roseWindow(14, 4.6, 45.22, 0);
  W.lamp(14, 2.6, 41.0, false, 'lantern');
  W.decal(14, 2.2, 44.88, Math.PI, 3, 2, 'blood', 'PERDONA A\nMISHI', 0);
  // reliquias que aparecen en el altar al colocarlas
  const relics = ['reliq_luna', 'reliq_hogar', 'reliq_sangre', 'reliq_hueso'].map((id, i) => { const m = D.item(id); m.scale.setScalar(.75); m.position.set(14.6 - .4 * i, 1.045, 43.75); m.visible = false; m.userData.dynamic = true; W.group.add(m); return { id, m }; });

  // objetos recogibles (pickup directo)
  ['llave_roja', 'fusible', 'llave_jardin', 'manta', 'llave_biblioteca', 'reliq_sangre', 'reliq_hueso'].forEach(id => W.item(id, 0, -50, 0));
  // pilas: siempre sobre un mueble
  [['pila0', 6.3, 0, 9.67, 'side_table_tall_01', .76], ['pila1', 19.5, 0, 9.62, 'gallinera_table', .49], ['pila2', 10.0, B, 10.6, null, .35], ['pila3', 6.0, U, 9.67, 'side_table_tall_01', .76], ['pila4', 21.6, U, 9.62, 'gallinera_table', .49], ['pila5', 15.6, 0, 41.25, null, .465]]
    .forEach(([id, x, y, z, base, top]) => { if (base) { const gg = R(base, x, y, z, base === 'gallinera_table' ? PI : 0, 1, { col: true }); if (base === 'gallinera_table') O(gg, base, { skip: /door_b$/ }); } W.item(id, x, y + top, z); add(id, x, y + top + .1, z, 'Tomar pilas', 1.6); });

  /* ====================== AMBIENTACIÓN ====================== */
  // ventanas (vidrio azulado: se iluminan con los relámpagos)
  [[1, 1.5, 0, 'x', 1], [1, 18.3, 0, 'x', 1], [1, 23.7, 0, 'x', 1], [1, 0, 3, 'z', 1], [1, 0, 11.4, 'z', 1], [1, 26, 6.1, 'z', -1], [1, 26, 13, 'z', -1], [1, 5, 16, 'x', -1], [1, 24.5, 16, 'x', -1],
   [2, 2, 0, 'x', 1], [2, 10, 0, 'x', 1], [2, 0, 5.8, 'z', 1], [2, 0, 12.5, 'z', 1], [2, 26, 3, 'z', -1], [2, 26, 13, 'z', -1], [2, 8.3, 16, 'x', -1], [2, 24, 16, 'x', -1], [3, 26, 13, 'z', -1, .8, .8, 1.3]]
    .forEach(([l, x, z, ax, n, w, h, y0]) => W.window(l, x, z, ax, n, w, h, y0));
  // velas sueltas por la casa (comedor, sótano, ático)
  D.candle(6.4, B + .9, 10.3, 1, 'stick');
  // telarañas en esquinas (planos en diagonal)
  const web = (x, y, z, ry, s = 1) => { const m = W.decal(x, y, z, ry, s, s, 'web', '', 0); m.material.opacity = .45; };
  [[.55, 2.85, .55, Math.PI / 4], [25.45, 2.85, .55, -Math.PI / 4], [.55, 2.85, 9.45, Math.PI * .75], [8.45, B + 2.85, 10.55, -Math.PI / 4], [.55, B + 2.85, 15.45, Math.PI * .75], [25.45, U + 2.85, .55, -Math.PI / 4], [21.55, A + 2.85, 10.55, Math.PI / 4], [25.45, A + 2.85, 15.45, -Math.PI * .75], [12.55, U + 2.85, 15.45, -Math.PI * .75], [10.55, 3.1, 38.55, Math.PI / 4], [17.45, 3.1, 44.45, -Math.PI * .75]]
    .forEach(([x, y, z, r]) => web(x, y, z, r, 1.1));
  // zarpazos y rastros que aparecen cuando Mishi se enoja
  W.decal(7.88, 1.0, 5.0, -Math.PI / 2, 1, 1, 'scratch', '', 35); W.decal(16.12, 1.0, 5.3, Math.PI / 2, 1, 1, 'scratch', '', 50);
  W.decal(13, 1.1, 9.88, Math.PI, 1, 1, 'scratch', '', 65); W.decal(8.12, U + 1.1, 5.5, Math.PI / 2, 1, 1, 'scratch', '', 55); W.decal(20, U + 1.2, 9.88, Math.PI, 1.1, 1.1, 'scratch', '', 75);
  W.floorDecal(12, 0, 6.5, .3, .9, 2.4, 'trail', 40); W.floorDecal(16.5, 0, 11.5, 0, .8, 2.2, 'trail', 60); W.floorDecal(11, U, 9, 1.57, .8, 2.6, 'trail', 70); W.floorDecal(5, B, 13, .8, .9, 2.2, 'trail', 50); W.floorDecal(22.65, A, 13.4, 0, .8, 1.4, 'trail', 85);

  /* ====================== REACCIONES A LA PARTIDA ====================== */
  const F = (k) => (S) => !!S.F[k];
  // mecedoras y caballito que se mueven solos
  let tt = 0;
  W.anim.push((dt) => {
    tt += dt; const ang = W.S ? W.S.anger : 0;
    if (horse) horse.rotation.z = Math.sin(tt * 1.6) * (.05 + ang / 100 * .12);
    for (const [r, k] of [[rock1, .6], [rock2, 1]]) if (r) { r.rotation.order = 'YXZ'; r.rotation.x = Math.sin(tt * 1.3 + k * 2) * .06 * k * (.4 + ang / 100); }
  });
  W.watch(F('caja_fuerte'), () => W.tween(1.4, k => { safe.door.rotation.y = -1.9 * k; }));
  W.watch(F('power'), () => {
    fuse.lamp.color.setHex(0x3aff6a); [1, 0, 0, 1].forEach((u, i) => { fuse.levers[i].rotation.x = u ? -.5 : .5; });
    W.anim.push(() => { boiler.fire.emissiveIntensity = .7 + Math.sin(performance.now() / 300) * .2 + Math.random() * .15; });
  });
  W.watch(F('caldera'), () => W.tween(1.2, k => { boiler.door.rotation.y = -1.8 * k; }));
  W.watch(F('cajamusica'), () => { mbox.fig.visible = true; W.tween(1.5, k => { mbox.lid.rotation.x = -1.9 * k; }); W.anim.push((dt) => { mbox.fig.rotation.y += dt * 1.2; }); });
  W.watch(F('tumba'), () => { grave.pit.visible = true; grave.mound.visible = false; });
  W.watch(F('libros'), () => W.tween(.8, k => { puzzle.position.z = -.12 * k; }));
  W.watch(F('cajas'), () => { if (topBox) W.tween(.45, k => { topBox.position.set(.5 + .7 * k, B + .34 * (1 - k * k), 14.6 - .2 * k); topBox.rotation.z = -1.3 * k; }); });
  W.watch(F('leche_found'), () => { // el saco vuelca sobre su canto
    const s = sacks[W.S.sackIdx]; if (!s) return; const p0 = s.position.clone(), a = .3, c = Math.cos(s.rotation.y), sn = Math.sin(s.rotation.y);
    W.tween(.5, k => { const th = 1.3 * k, dx = -a + a * Math.cos(th); s.rotation.z = th; s.position.set(p0.x + dx * c, p0.y + a * Math.sin(th) * .8, p0.z - dx * sn); });
  });
  W.watch((S) => S.done.leche, () => { bowls.milk.visible = true; });
  W.watch((S) => S.done.agua, () => { bowls.water.visible = true; });
  for (const r of relics) W.watch(F('alt_' + r.id), () => { r.m.visible = true; W.tween(1.2, k => { r.m.position.y = 1.045 + .25 * (1 - k); }); });
  if (lootRng) W.cont.assign(lootRng);

  W.buildNav();
  W.finalize();
  return I;
}
