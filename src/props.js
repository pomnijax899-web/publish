import * as THREE from 'three';
import { Y } from './world.js';

/** Construye la casa, el jardín y devuelve los objetos interactivos. */
export function buildHouse(W, rng) {
  const I = []; // interactables
  const add = (id, x, y, z, text, r = 1.9) => { I.push({ id, x, y, z, text, r }); };
  const { mat } = W;
  const col = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .9 });
  const G = 0, B = Y[0], U = Y[2], A = Y[3];

  /* ===== suelos / losas ===== */
  W.slab(0, 0, 10, 13, 16);                                    // sótano
  W.slab(1, 0, 0, 26, 14); W.slab(1, 0, 14, 2.5, 16); W.slab(1, 7.5, 14, 26, 16); // planta baja (hueco escalera sótano)
  W.slab(2, 0, 0, 26, 14); W.slab(2, 0, 14, 14.4, 16); W.slab(2, 19.2, 14, 26, 16); // planta alta (hueco escalera)
  W.slab(3, 0, 0, 26, 16, { walk: false }); W.surfaces.push({ x1: 21, z1: 10, x2: 26, z2: 16, y: A, lvl: 3 }); // ático
  // exterior
  const ext = (x1, z1, x2, z2) => { const pg = new THREE.PlaneGeometry(x2 - x1, z2 - z1); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x2 - x1) / 3, uv.getY(i) * (z2 - z1) / 3); const m = new THREE.Mesh(pg, mat.grass); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, -0.02, (z1 + z2) / 2); m.receiveShadow = true; W.group.add(m); W.surfaces.push({ x1, z1, x2, z2, y: -0.02, lvl: 1 }); };
  ext(-8, -8, 34, 0); ext(-8, 16, 34, 48); ext(-8, 0, 0, 16); ext(26, 0, 34, 16);

  /* ===== MUROS ===== */
  const D = (id, at, key, w = 1.2, msg) => ({ id, at, key, w, msg });
  // Planta baja
  W.wall(1, 0, 0, 26, 0, [D('front', 12, 'llave_maestra', 1.6, 'La puerta principal está cerrada con llave.')]);
  W.wall(1, 0, 16, 26, 16, [D('back', 2, 'llave_jardin', 1.2, 'La puerta trasera tiene candado. Necesitas la llave del jardín.')]);
  W.wall(1, 0, 0, 0, 16); W.wall(1, 26, 0, 26, 16);
  W.wall(1, 8, 0, 8, 8, [D('g_liv', 4)]); W.wall(1, 16, 0, 16, 8, [D('g_din', 4)]);
  W.wall(1, 0, 8, 8, 8, [D('g_liv2', 4)]); W.wall(1, 8, 8, 16, 8, [{ at: 12, w: 3 }]); W.wall(1, 16, 8, 26, 8, [D('g_din2', 20)]);
  W.wall(1, 0, 10, 26, 10, [D('g_kit', 4.5), D('g_pan', 11, 'llave_roja', 1.2, 'La despensa tiene un candado rojo.'), D('g_sta', 16.5, 'power', 1.2, 'Puerta eléctrica sin energía. El panel de fusibles debe estar en el sótano.'), D('g_stu', 23)]);
  W.wall(1, 9, 10, 9, 16); W.wall(1, 13, 10, 13, 16); W.wall(1, 21, 10, 21, 16, [D('g_stu2', 13.5)]);
  // Sótano
  W.wall(0, 0, 10, 13, 10); W.wall(0, 0, 16, 13, 16); W.wall(0, 0, 10, 0, 16); W.wall(0, 13, 10, 13, 16);
  W.wall(0, 9, 10, 9, 16, [D('b_fus', 12.5, null, 1.2)]);
  // Planta alta
  W.wall(2, 0, 0, 26, 0); W.wall(2, 0, 16, 26, 16); W.wall(2, 0, 0, 0, 16); W.wall(2, 26, 0, 26, 16);
  W.wall(2, 8, 0, 8, 8, [D('u_bed', 4)]); W.wall(2, 16, 0, 16, 8);
  W.wall(2, 0, 8, 8, 8, [D('u_bed2', 4)]); W.wall(2, 8, 8, 16, 8, [D('u_nur', 12)]); W.wall(2, 16, 8, 26, 8, [D('u_lib', 20, 'llave_biblioteca', 1.2, 'La puerta de la biblioteca está cerrada con llave.')]);
  W.wall(2, 0, 10, 26, 10, [D('u_bath', 3), D('u_mas', 9.5), { at: 16.5, w: 3 }, D('u_sew', 23)]);
  W.wall(2, 6, 10, 6, 16); W.wall(2, 13, 10, 13, 16); W.wall(2, 21, 10, 21, 16);
  // Ático (cuarto sobre sala de costura)
  W.wall(3, 21, 10, 26, 10); W.wall(3, 21, 16, 26, 16); W.wall(3, 21, 10, 21, 16); W.wall(3, 26, 10, 26, 16);
  W.addBox(21, A + 3.3, 10, 26, A + 3.6, 16, mat.plaster, { col: false });

  /* ===== ESCALERAS ===== */
  // sótano: desciende hacia -x
  const rb = W.ramp(0, 2.5, 14, 7.5, 16, 'x', B, 0, true);
  W.rampUnder(rb, B, 0.3);
  W.addBox(2.4, B, 13.9, 7.5, 0.95, 14.1, mat.plaster, { tile: 2 });   // barandilla norte
  W.addBox(2.35, B, 14, 2.55, 0.95, 16, mat.plaster, { tile: 2 });     // barandilla oeste
  // principal: sube hacia +x
  const rm = W.ramp(1, 14.4, 14, 19.2, 16, 'x', 0, 3.6, true);
  W.rampUnder(rm, 0, 3.6);
  W.addBox(14.4, 0, 13.9, 19.2, 0.95, 14.1, mat.plaster);
  W.addBox(14.4, U, 13.9, 19.2, U + 1.0, 14.1, mat.plaster);
  W.addBox(14.3, U, 14, 14.5, U + 1.0, 16, mat.plaster);
  W.portals.push({ a: { L: 0, x: 3.25, z: 13.25 }, b: { L: 1, x: 8.25, z: 15.25 }, via: [[2.9, 15.0], [7.2, 15.0]], cost: 14 });
  W.portals.push({ a: { L: 1, x: 13.75, z: 15.25 }, b: { L: 2, x: 19.75, z: 15.25 }, via: [[18.9, 15.0]], cost: 14 });
  W.portals.push({ a: { L: 2, x: 23.75, z: 13.25 }, b: { L: 3, x: 23.75, z: 13.25 }, via: [], cost: 8 });

  /* ===== LUCES ===== */
  [[12, 2.7, 4], [4, 2.7, 4], [21, 2.7, 4], [6, 2.7, 9], [20, 2.7, 9], [4.5, 2.7, 13], [11, 2.7, 13], [17, 2.7, 13], [23.5, 2.7, 13],
   [6, B + 2.7, 13], [11, B + 2.7, 13], [4, U + 2.7, 4], [12, U + 2.7, 4], [21, U + 2.7, 4], [13, U + 2.7, 9], [3, U + 2.7, 13], [9.5, U + 2.7, 13], [17, U + 2.7, 12], [23.5, U + 2.7, 13], [23.5, A + 2.6, 13]]
    .forEach(([x, y, z], i) => W.lamp(x, y, z, false));

  /* ====================== PLANTA BAJA ====================== */
  // HALL
  W.box(12, 0, 4, 1.7, 0.8, 0.8, mat.wood); add('nota_hall', 12, 0.95, 4, 'Leer la nota de la mesa');
  const clk = W.box(8.55, 0, 1.4, 0.55, 2.3, 0.7, mat.wood); // reloj de pie
  W.decal(8.84, 1.75, 1.4, Math.PI / 2, 0.38, 0.38, 'clock'); add('reloj', 8.8, 1.7, 1.4, 'Examinar el reloj');
  W.box(14.5, 0, 6.8, 1.2, 0.5, 0.5, mat.fabric); W.box(10, 0, 7.2, 0.5, 0.9, 0.5, mat.wood);
  W.painting(12, 2.0, 0.12, 0); // retrato (frente a +z)
  W.decal(12, 1.3, 7.88, Math.PI, 2, 1.4, 'blood', 'NO LA\nENOJES', 45);
  // SALA
  W.box(3, 0, 6.9, 2.4, 0.9, 0.9, mat.fabric); W.box(6.8, 0, 6.2, 0.9, 0.9, 0.9, mat.fabric); W.box(3.5, 0, 4, 1.2, 0.45, 0.7, mat.wood);
  W.box(0.5, 0, 3, 0.6, 1.0, 1.6, mat.wood); add('cajon_sala', 0.78, 1.0, 3, 'Abrir el cajón (código de 4 dígitos)');
  W.box(4, 0, 0.35, 2.6, 2.2, 0.4, mat.wood); W.painting(0.12, 1.9, 5.5, Math.PI / 2);
  W.hide('h_sala', 7.6, 1.0, 1, '-x', 1.0, 0.6);
  W.decal(7.88, 1.3, 4.3, -Math.PI / 2, 1.8, 1.3, 'blood', 'ELLA TIENE\nHAMBRE', 70);
  // COMEDOR
  W.box(21, 0, 4, 4.2, 0.8, 1.3, mat.wood); [-1.6, 0, 1.6].forEach(o => { W.box(21 + o, 0, 2.8, .4, .5, .4, mat.wood); W.box(21 + o, 0, 5.2, .4, .5, .4, mat.wood); });
  W.box(24.6, 0, 6.6, 1.2, 0.9, 0.5, mat.wood); add('foto_comedor', 21, 2.2, 0.35, 'Examinar el retrato de familia', 2.6);
  W.painting(21, 2.1, 0.12, 0); W.painting(25.88, 2, 4, -Math.PI / 2);
  W.hide('h_com', 25.3, 1.3, 1, '-x', 1.0, 0.6);
  // COCINA
  W.box(2.3, 0, 10.55, 2.6, 0.95, 0.7, mat.metal); W.box(7, 0, 10.55, 3.1, 0.95, 0.7, mat.metal);
  W.box(5, 0, 12.7, 1.7, 0.8, 1.0, mat.wood); W.box(0.45, 0, 12.8, 0.7, 1.0, 1.4, mat.wood); add('cajon_cocina', 0.85, 1.0, 12.8, 'Abrir los cajones');
  W.box(8.5, 0, 12, 0.8, 1.9, 0.7, mat.metal); add('nevera', 8.1, 1.2, 12, 'Abrir la nevera');
  W.hide('h_coc', 0.4, 14.5, 1, '+x', 0.9, 0.6);
  W.decal(8.88, 1.4, 14, -Math.PI / 2, 1.6, 1.2, 'blood', 'DEJAME\nSALIR', 55);
  add('ramp_sotano', 8.2, 0.5, 15, '', 0);
  // DESPENSA
  W.box(9.5, 0, 12.5, 0.5, 2.0, 2.5, mat.wood); W.box(12.5, 0, 11.5, 0.5, 1.8, 1.4, mat.wood);
  [[10.2, 15.4], [11.6, 15.4], [12.2, 13.6]].forEach(([x, z], i) => { W.box(x, 0, z, 0.8, 0.55, 0.55, col(0x6b5a38)); add('saco' + i, x, 0.7, z, 'Mover el saco', 1.6); });
  W.item('leche', 0, -50, 0, 0xf2f2f2, 'bottle', 0.2);
  // ESCALERA / ESTUDIO
  W.box(22.5, 0, 12.3, 1.6, 0.8, 0.8, mat.wood); add('nota_estudio', 22.5, 0.95, 12.3, 'Leer los papeles del escritorio');
  W.box(25.5, 0, 14.2, 0.6, 0.6, 0.6, mat.metal); add('caja_fuerte', 25.2, 0.85, 14.2, 'Abrir la caja fuerte (código de 4 dígitos)');
  W.box(25.4, 0, 11, 0.5, 2, 1.6, mat.wood); W.hide('h_est', 21.7, 15.5, 1, '+x', 0.9, 0.6);
  W.item('linterna_uv', 0, -50, 0, 0xaa66ff, 'box', 0.2);

  /* ====================== SÓTANO ====================== */
  W.box(6, B, 11.2, 1.0, 0.8, 0.6, mat.wood); add('diario_sotano', 6, B + 0.95, 11.2, 'Leer el diario');
  W.box(1, B, 14.8, 1, 1, 1, col(0x5a4630)); W.box(1, B + 1, 14.8, 0.9, 0.9, 0.9, col(0x4f3d28)); add('cajas', 1.7, B + 0.8, 14.5, 'Mover las cajas', 1.7);
  W.box(8, B, 11, 1.0, 1.1, 1.0, mat.metal); W.hide('h_sot', 4.2, 10.6, 0, '+z', 0.9, 0.6);
  W.box(11.5, B, 15.2, 1.2, 1.4, 1.2, mat.metal); add('caldera', 11.5, B + 0.9, 14.5, 'Abrir la caldera');
  W.box(12.8, B, 12.6, 0.3, 1.6, 1.6, mat.metal); add('fusibles', 12.5, B + 1.2, 12.6, 'Panel de fusibles', 1.8);
  W.decal(12.88, B + 1.6, 11, -Math.PI / 2, 1.4, 1, 'blood', 'LA LUZ\nLA CALMA', 60);

  /* ====================== PLANTA ALTA ====================== */
  // DORMITORIO
  W.box(1.7, U, 6.5, 2.0, 0.6, 1.5, mat.fabric); W.box(0.5, U, 4.3, 0.5, 0.6, 0.5, mat.wood); add('nota_dorm', 0.5, U + 0.75, 4.3, 'Leer la hoja del diario');
  W.box(4.5, U, 0.5, 2.0, 1.0, 0.6, mat.wood); W.hide('h_dorm', 7.4, 1.4, 2, '-x', 1.0, 0.6);
  W.painting(0.12, U + 2, 3, Math.PI / 2);
  // HABITACIÓN INFANTIL
  W.box(9.7, U, 6.6, 1.2, 0.8, 0.7, mat.wood); W.box(14.4, U, 1.2, 1.2, 0.6, 0.6, mat.fabric); W.box(12, U, 4.5, 1.4, 0.5, 1.4, mat.fabric);
  W.hide('h_nur', 15.4, 6.0, 2, '-x', 1.0, 0.6);
  W.decal(12, U + 1.5, 0.12, 0, 1.6, 1.6, 'uv', '1  3\n5  3'); // pista UV
  add('nota_nur', 14.4, U + 0.8, 1.2, 'Registrar el baúl de juguetes');
  // BIBLIOTECA
  for (let i = 0; i < 4; i++) W.box(18.5 + i * 2, U, 0.45, 1.6, 2.3, 0.45, mat.wood);
  add('libros', 21, U + 1.4, 0.8, 'Ordenar los libros de la estantería', 2.5);
  W.box(22, U, 5, 1.0, 0.6, 1.0, mat.wood); W.hide('h_lib', 25.4, 6.5, 2, '-x', 1.0, 0.6);
  W.item('reliq_luna', 0, -50, 0, 0xcfd8ff, 'sphere', 0.25);
  W.decal(16.12, U + 1.4, 4, Math.PI / 2, 1.6, 1.2, 'blood', 'MIAU\nMIAU\nMIAU', 80);
  // BAÑO
  W.box(1.4, U, 14.6, 2.0, 0.55, 0.9, col(0x8a8a82)); W.hide('h_baño', 1.4, 14.6, 2, '-z', 1.7, 0.7, 1.9);
  W.box(0.5, U, 11.2, 0.6, 0.9, 1.0, col(0x8a8a82)); W.item('cepillo', 0.45, U + 1.05, 11.2, 0xd08a30, 'box', 0.16);
  // DORMITORIO PRINCIPAL
  W.box(9.5, U, 14.5, 2.0, 0.6, 1.6, mat.fabric); W.box(7, U, 11, 0.6, 0.6, 0.6, mat.wood); add('mesita', 7, U + 0.75, 11, 'Abrir el cajón de la mesita');
  W.hide('h_mas', 12.5, 12.5, 2, '-x', 1.0, 0.6);
  // SALA DE COSTURA
  W.box(24.2, U, 11.5, 1.6, 0.8, 0.7, mat.wood); W.box(22, U, 15.3, 0.9, 1.6, 0.9, mat.fabric);
  add('escalera_atico', 23.75, U + 1.3, 13.3, 'Subir al ático (escalera de mano)', 1.7);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.9), new THREE.MeshBasicMaterial({ color: 0x000000 })); hatch.position.set(23.75, U + WHk(), 13.3); // visual
  W.group.add(hatch);
  W.decal(12.5, U + 2.0, 15.88, Math.PI, 1.0, 1.0, 'portrait', '');

  /* ====================== ÁTICO ====================== */
  W.box(22, A, 12.3, 0.7, 0.35, 0.7, mat.wood); add('cajamusica', 22, A + 0.5, 12.3, 'Caja de música');
  W.box(25.2, A, 15.2, 1.2, 0.9, 0.8, mat.wood); add('baul', 25.2, A + 1.05, 15.2, 'Abrir el baúl');
  W.hide('h_atic', 25.0, 11.0, 3, '-x', 1.0, 0.7, 1.4);
  W.box(21.8, A, 15.3, 0.5, 1.8, 0.5, col(0x8a7a6a));   // maniquí
  W.item('pelota', 0, -50, 0, 0xd94b6a, 'sphere', 0.2); W.item('reliq_hogar', 0, -50, 0, 0xffb347, 'sphere', 0.25);
  W.decal(21.12, A + 1.5, 13, Math.PI / 2, 1.6, 1.2, 'blood', 'ESTÁ AQUÍ', 85);

  /* ====================== JARDÍN ====================== */
  const fence = (x1, z1, x2, z2) => W.addBox(x1, 0, z1, x2, 1.6, z2, mat.dark, { tile: 1 });
  fence(-8, 45.9, 34, 46.1); fence(-8, 15.9, -7.8, 46.1); fence(33.8, 15.9, 34, 46.1); fence(-8, 15.9, -0.2, 16.1); fence(26.2, 15.9, 34, 16.1);
  // árboles muertos
  for (let i = 0; i < 14; i++) {
    const x = -5 + rng() * 36, z = 19 + rng() * 25; if (x > 8 && x < 20 && z > 35) continue;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 4.5, 6), mat.dark); t.position.set(x, 2.2, z); t.castShadow = true; W.group.add(t);
    W.colliders.push({ x1: x - .35, x2: x + .35, z1: z - .35, z2: z + .35, y0: 0, y1: 4, on: true });
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 2, 4), mat.dark); b.position.set(x + (rng() - .5), 3.6 + k * .4, z + (rng() - .5)); b.rotation.set((rng() - .5) * 1.4, 0, (rng() - .5) * 1.4); W.group.add(b); }
  }
  for (let i = 0; i < 8; i++) { const x = 1 + rng() * 30, z = 20 + rng() * 14; if (Math.hypot(x - 4, z - 30) < 3) continue; W.box(x, 0, z, 0.6, 0.9 + rng() * 0.4, 0.2, mat.stone); }
  W.item('pala', 6, 0.15, 21, 0x8a8a8a, 'box', 0.3); W.item('agua_dummy', 0, -50, 0, 0x4aa0ff, 'bottle', 0.2);
  W.box(4, 0, 30, 1.6, 0.15, 2.4, mat.dark, { col: false }); add('tumba', 4, 0.4, 30, 'Cavar la tierra removida', 2.2);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 1.0, 12), mat.stone); well.position.set(22, 0.5, 26); well.castShadow = true; W.group.add(well);
  W.colliders.push({ x1: 20.9, x2: 23.1, z1: 24.9, z2: 27.1, y0: 0, y1: 1, on: true }); add('pozo', 22, 1.2, 26, 'Sacar agua del pozo', 2.4);
  W.hide('h_jar', 28, 21, 1, '-x', 1.2, 0.8);
  // CAPILLA
  W.wall(1, 10, 38, 18, 38, [{ at: 14, w: 1.8 }], mat.stone); W.wall(1, 10, 45, 18, 45, [], mat.stone); W.wall(1, 10, 38, 10, 45, [], mat.stone); W.wall(1, 18, 38, 18, 45, [], mat.stone);
  W.addBox(10, 3.3, 38, 18, 3.6, 45, mat.stone, { col: false });
  W.box(14, 0, 43.6, 2.4, 1.0, 0.9, mat.stone); add('altar', 14, 1.5, 43.2, 'Altar de Mishi', 2.2);
  W.box(12, 0, 41, 1.8, 0.5, 0.5, mat.wood); W.box(16, 0, 41, 1.8, 0.5, 0.5, mat.wood);
  W.item('llave_maestra', 12, 0.75, 41, 0xffe066, 'key', 0.3); add('llave_maestra', 12, 0.9, 41, 'Tomar la llave maestra', 1.8);
  W.lamp(14, 2.6, 41, false);
  W.decal(14, 2.2, 44.88, Math.PI, 3, 2, 'blood', 'PERDONA A\nMISHI', 0);

  // objetos recogibles (pickup directo)
  [['llave_roja', 0xff3030, 'key'], ['fusible', 0xffcc33, 'box'], ['llave_jardin', 0x66dd66, 'key'], ['manta', 0x6a5acd, 'box'], ['llave_biblioteca', 0x4ab0ff, 'key'], ['reliq_sangre', 0xaa0000, 'sphere'], ['reliq_hueso', 0xeeeeee, 'sphere']]
    .forEach(([id, c, s]) => W.item(id, 0, -50, 0, c, s, 0.22));
  add('cepillo', 0.45, U + 1.1, 11.2, 'Tomar el cepillo', 1.7);
  add('pala', 6, 0.5, 21, 'Tomar la pala', 1.7);
  for (let i = 0; i < 6; i++) { const [x, y, z] = [[5, 0.9, 9], [20, 0.9, 9], [12, B + 0.9, 13], [3, U + .9, 9], [22, U + .9, 9], [14, 0.9, 40]][i]; W.item('pila' + i, x, y, z, 0x33ff99, 'box', 0.14); add('pila' + i, x, y + .1, z, 'Tomar pilas', 1.6); }
  /* ====================== AMBIENTACIÓN ====================== */
  // ventanas (vidrio azulado: se iluminan con los relámpagos)
  [[1, 1.5, 0, 'x', 1], [1, 18.3, 0, 'x', 1], [1, 23.7, 0, 'x', 1], [1, 0, 3, 'z', 1], [1, 0, 11.4, 'z', 1], [1, 26, 6.1, 'z', -1], [1, 26, 13, 'z', -1], [1, 5, 16, 'x', -1], [1, 24.5, 16, 'x', -1],
   [2, 2, 0, 'x', 1], [2, 10, 0, 'x', 1], [2, 0, 5.8, 'z', 1], [2, 0, 12.5, 'z', 1], [2, 26, 3, 'z', -1], [2, 26, 13, 'z', -1], [2, 8.3, 16, 'x', -1], [2, 24, 16, 'x', -1], [3, 26, 13, 'z', -1, .8, .8, 1.3]]
    .forEach(([l, x, z, ax, n, w, h, y0]) => W.window(l, x, z, ax, n, w, h, y0));
  // lámpara de araña del vestíbulo
  const chand = new THREE.Mesh(new THREE.TorusGeometry(.55, .03, 6, 18), mat.knob); chand.rotation.x = Math.PI / 2; chand.position.set(12, 2.55, 4); W.group.add(chand);
  for (let i = 0; i < 3; i++) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .75, 3), mat.dark); const a = i / 3 * Math.PI * 2; ch.position.set(12 + Math.cos(a) * .27, 2.92, 4 + Math.sin(a) * .27); ch.rotation.z = Math.cos(a) * .35; ch.rotation.x = -Math.sin(a) * .35; W.group.add(ch); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; W.flame(12 + Math.cos(a) * .55, 2.56, 4 + Math.sin(a) * .55, .8); }
  // velas: capilla, ático, sótano, comedor
  [[13, 1.0, 43.6], [15, 1.0, 43.6], [13.6, 1.0, 43.9], [14.4, 1.0, 43.9], [22, A + .35, 12.6], [21.7, A + .35, 12.1], [6.3, B + .8, 11.2], [20.2, .8, 4], [21.8, .8, 4.2], [24.6, .9, 6.6]].forEach(([x, y, z]) => W.flame(x, y, z, 1));
  // alfombras
  const rug = (x, y, z, w, d) => { const r = new THREE.Mesh(boxRug(w, d), mat.rug); r.position.set(x, y + .006, z); r.receiveShadow = true; W.group.add(r); };
  rug(12, 0, 4.6, 3.2, 2.2); rug(4, 0, 4.6, 2.6, 2); rug(21, 0, 4, 5, 2.4); rug(2.6, U, 4.2, 2.2, 1.8); rug(12, U, 3, 2.4, 2.4); rug(10.5, U, 12.2, 2.4, 1.6);
  // telarañas en esquinas (planos en diagonal)
  const web = (x, y, z, ry, s = 1) => { const m = W.decal(x, y, z, ry, s, s, 'web', '', 0); m.material.opacity = .45; };
  [[.55, 2.85, .55, Math.PI / 4], [25.45, 2.85, .55, -Math.PI / 4], [.55, 2.85, 9.45, Math.PI * .75], [8.45, B + 2.85, 10.55, -Math.PI / 4], [.55, B + 2.85, 15.45, Math.PI * .75], [25.45, U + 2.85, .55, -Math.PI / 4], [21.55, A + 2.85, 10.55, Math.PI / 4], [25.45, A + 2.85, 15.45, -Math.PI * .75], [12.55, U + 2.85, 15.45, -Math.PI * .75], [10.55, 2.85, 38.55, Math.PI / 4]]
    .forEach(([x, y, z, r]) => web(x, y, z, r, 1.1));
  // zarpazos y rastros que aparecen cuando Mishi se enoja
  W.decal(7.88, 1.2, 6.2, -Math.PI / 2, 1, 1, 'scratch', '', 35); W.decal(16.12, 1.0, 2.5, Math.PI / 2, 1, 1, 'scratch', '', 50);
  W.decal(13, 1.1, 9.88, Math.PI, 1, 1, 'scratch', '', 65); W.decal(8.12, U + 1.1, 5.5, Math.PI / 2, 1, 1, 'scratch', '', 55); W.decal(20, U + 1.2, 9.88, Math.PI, 1.1, 1.1, 'scratch', '', 75);
  W.floorDecal(12, 0, 6.5, .3, .9, 2.4, 'trail', 40); W.floorDecal(16.5, 0, 11.5, 0, .8, 2.2, 'trail', 60); W.floorDecal(11, U, 9, 1.57, .8, 2.6, 'trail', 70); W.floorDecal(5, B, 13, .8, .9, 2.2, 'trail', 50); W.floorDecal(23.5, A, 13, 0, .8, 1.8, 'trail', 85);

  W.buildNav();
  W.finalize();
  return I;
}
function boxRug(w, d) { const g = new THREE.BoxGeometry(w, .012, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 1.2, uv.getY(i) * d / 1.2); return g; }
function WHk() { return 3.28; }
