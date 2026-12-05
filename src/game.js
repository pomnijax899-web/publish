import * as THREE from 'three';
import { buildWorld, Y } from './world.js';
import { buildHouse } from './props.js';
import { makeCreature, makeAvatar } from './creature.js';
import { AudioEngine } from './audio.js';
import { createFx } from './fx.js';
import { Mobile } from './mobile.js';
import { mulberry32, clamp, nameSprite } from './util.js';
import { COLORS } from './net.js';
import { Assets } from './assets.js';
import { makeIcons } from './items.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { NOTES } from './containers.js';
import { createPhysics } from './physics.js';

const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;

const DIFFS = [
  { name: 'Fácil', patience: 360, angerMul: .65, chase: 3.1, hear: .8, battery: false, hideBreak: false, sight: 11 },
  { name: 'Normal', patience: 250, angerMul: 1, chase: 3.9, hear: 1, battery: true, hideBreak: false, sight: 14 },
  { name: 'Pesadilla', patience: 175, angerMul: 1.45, chase: 4.6, hear: 1.25, battery: true, hideBreak: true, sight: 17 },
  { name: 'Locura', patience: 120, angerMul: 1.9, chase: 5.3, hear: 1.5, battery: true, hideBreak: true, sight: 20 },
];
const TASKS = [
  { id: 'leche', item: 'leche', ch: 1, name: 'su leche', say: ['¿Dónde... está mi leche...?', 'Tengo hambre... mucha hambre...', 'Me dejaron sola... otra vez...'] },
  { id: 'manta', item: 'manta', ch: 2, name: 'su manta', say: ['Tengo frío... ¿dónde está mi manta?', 'Está oscuro... y tengo frío...', 'Tráeme la manta... o tomaré la tuya...'] },
  { id: 'cepillo', item: 'cepillo', ch: 3, name: 'que la cepillen', say: ['Cepíllame... despacio... despacio...', 'Mi pelo... me duele... cepíllame...', 'Si no lo haces... te arrancaré el tuyo...'] },
  { id: 'pelota', item: 'pelota', ch: 4, name: 'su pelota de lana', say: ['Quiero jugar... quiero jugar contigo...', 'Mi pelota... ¿la escondiste tú?', 'Jugaremos... para siempre...'] },
  { id: 'agua', item: 'agua', ch: 5, name: 'agua fresca', say: ['Sed... tengo sed...', 'Agua... o sangre... me da igual...', 'Tráeme algo... para beber...'] },
];
const NAMES = { llave_roja: 'Llave roja', fusible: 'Fusible', llave_jardin: 'Llave del jardín', llave_biblioteca: 'Llave de biblioteca', llave_maestra: 'Llave maestra', leche: 'Leche', manta: 'Manta', cepillo: 'Cepillo', pelota: 'Pelota de lana', agua: 'Agua', pala: 'Pala', linterna_uv: 'Luz UV', reliq_luna: 'Reliquia: Luna', reliq_hogar: 'Reliquia: Hogar', reliq_sangre: 'Reliquia: Sangre', reliq_hueso: 'Reliquia: Hueso' };
const LOOT_TXT = { pilas: 'Tomar las pilas', venda: 'Tomar la venda', lanzable: 'Tomar las canicas', nota: 'Leer la nota' };
const CHAPTERS = ['', 'La llegada', 'Sin luz', 'Planta alta', 'El ático', 'El jardín', 'El ritual'];
const POI = [[12, 4, 1], [4, 4, 1], [21, 4, 1], [12, 9, 1], [4.5, 12.5, 1], [11, 13, 1], [16, 12, 1], [23.5, 13, 1], [6, 13, 0], [11, 13, 0], [4, 4, 2], [12, 4, 2], [21, 4, 2], [13, 9, 2], [3, 13, 2], [9.5, 13, 2], [22.4, 12.6, 2], [22.6, 13.4, 3], [14, 25, 1], [14, 40, 1], [6, 30, 1], [24, 22, 1]];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.R.shadowMap.enabled = true; this.R.shadowMap.type = THREE.PCFShadowMap; this.R.shadowMap.autoUpdate = true;
    this.R.toneMapping = THREE.ACESFilmicToneMapping; this.R.toneMappingExposure = 1.15;
    this.cam = new THREE.PerspectiveCamera(72, 1, 0.05, 90);
    this.audio = new AudioEngine();
    this.settings = { sens: 1, quality: 1, reduce: false, subs: true, vol: .9, dynres: true, vibrate: true };
    this.running = false; this.paused = false; this.modalOpen = false;
    this.keys = {}; this.look = { dx: 0, dy: 0 }; this.touch = { mx: 0, mz: 0, run: false };
    this.lastT = performance.now(); this.fear = 0; this._lookDX = 0; this._lookDY = 0;
    this.pr = 1; this.ft = 1 / 60; this.drT = 0; this.fps = 60; this._fpsN = 0; this._fpsT = 0;
    addEventListener('resize', () => this.resize());
    this.bindInput();
    this.mobile = new Mobile(this);
    this.R.setAnimationLoop(() => this.frame());
  }
  /** resolución máxima por calidad; la resolución dinámica baja desde aquí para sostener 60 fps */
  prMax() { const d = devicePixelRatio || 1; return [Math.min(d, 1), Math.min(d, 1.5), Math.min(d, 2)][this.settings.quality] ?? 1; }
  resize() {
    if (!this.settings.dynres || this.pr > this.prMax()) this.pr = this.prMax();
    this.R.setPixelRatio(this.pr); this.R.setSize(innerWidth, innerHeight, false);
    this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix();
  }
  applySettings(s) {
    Object.assign(this.settings, s); this.resize(); this.audio.vol = this.settings.vol; if (this.audio.master) this.audio.master.gain.value = this.settings.vol;
    document.body.classList.toggle('hq', this.settings.quality >= 2);
    if (this.flash) { const ms = [256, 512, 1024][this.settings.quality] ?? 512; this.flash.shadow.mapSize.set(ms, ms); this.flash.shadow.map?.dispose(); this.flash.shadow.map = null; }
  }
  /** vibración háptica (móvil / APK) */
  buzz(p) { if (this.settings.vibrate && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { } }

  /* ============ INICIO ============ */
  /** carga los modelos y texturas de la calidad elegida (pantalla de carga) y luego arranca la partida */
  async start(cfg) {
    this.stop(true);
    const tok = this._tok = {}, q = this.settings.quality;
    this.loading = true; this.netQ = [];
    $('menu').classList.add('hidden'); $('mp').classList.add('hidden'); $('end').classList.add('hidden');
    const ld = $('loading'), bar = $('loadBar'), txt = $('loadTxt');
    const tips = ['Abriendo la casa…', 'Encendiendo las velas…', 'Desempolvando los muebles…', 'Mishi te está esperando…'];
    const prog = (p) => { bar.style.width = Math.round(p * 100) + '%'; txt.textContent = tips[Math.min(3, Math.floor(p * 4))] + ' ' + Math.round(p * 100) + '%'; };
    if (!Assets.ready || Assets.tier !== ['lo', 'md', 'hi'][q]) { ld.classList.remove('hidden'); prog(Assets.progress || 0); Assets.listeners.add(prog); }
    try { await Assets.load(q, this.R); } finally { Assets.listeners.delete(prog); }
    if (this._tok !== tok) return; // se canceló (salió al menú)
    txt.textContent = 'Construyendo la casa…'; bar.style.width = '100%';
    await new Promise(r => setTimeout(r, 30)); // deja pintar el mensaje antes del trabajo pesado
    if (this._tok !== tok) return;
    this.build(cfg);
    ld.classList.add('hidden'); this.loading = false;
    const qd = this.netQ; this.netQ = []; for (const m of qd) this.onNet(m);
  }
  build(cfg) {
    const { seed, diff, myIdx, isHost, net, players } = cfg;
    this.net = net; this.isHost = isHost; this.myIdx = myIdx; this.D = DIFFS[diff]; this.diff = diff; this.multi = !!net;
    this.rng = mulberry32(seed); this.scene = new THREE.Scene();
    const q = this.quality = this.settings.quality;
    this.scene.background = new THREE.Color(0x020203); this.scene.fog = new THREE.FogExp2(0x030304, 0.085);
    this.amb = new THREE.AmbientLight(0x3a3f55, q ? 0.55 : 0.7); this.scene.add(this.amb); this.hemi = new THREE.HemisphereLight(0x303850, 0x120808, 0.3); this.scene.add(this.hemi);
    // reflejos suaves para metales, vidrio y cerámica (calidad media/alta)
    if (q >= 1) { if (!this.envTex) { const pm = new THREE.PMREMGenerator(this.R); this.envTex = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); } this.scene.environment = this.envTex; this.scene.environmentIntensity = .16; }
    this.W = buildWorld(this.scene, q); this.I = buildHouse(this.W, mulberry32(seed + 7), mulberry32(seed + 13));
    this.W.cont.sfx = (p, what) => this.audio.furn(p.sfxKind, what, this.W.cont.handle(p, new V3()));
    try { this.icons = makeIcons(this.R, this.W, Object.keys(NAMES), this.envTex); } catch (e) { this.icons = {}; }
    this.scene.add(this.cam);
    // linterna (sombras solo en calidad media/alta)
    this.R.shadowMap.enabled = q >= 1;
    this.flash = new THREE.SpotLight(0xfff0cc, 120, 28, 0.5, 0.55, 1.6); this.flash.castShadow = q >= 1; this.flash.shadow.bias = -0.0008; const ms = [256, 512, 1024][q] ?? 512; this.flash.shadow.mapSize.set(ms, ms);
    this.flash.position.set(0.15, -0.1, 0); this.cam.add(this.flash); this.flashT = new THREE.Object3D(); this.flashT.position.set(0.15, -0.1, -5); this.cam.add(this.flashT); this.flash.target = this.flashT;
    this.pool = Array.from({ length: q ? 4 : 2 }, () => { const l = new THREE.PointLight(0xffc27a, 0, 15, 1.8); this.scene.add(l); return l; });
    this.cr = makeCreature(q); this.scene.add(this.cr.root);
    this.fx = createFx(this);
    this.ph = createPhysics(this); this.phyT = 0;
    // estado
    this.S = { inv: new Set(), done: {}, F: {}, taken: new Set(), anger: 4, taskT: 0, said: 0, journal: [], read: new Set(), time: 0, throwables: 3, vendas: 0, transform: 0, endT: 0, pet: 0 };
    this.S.sackIdx = Math.floor(this.rng() * 3);
    this.W.S = this.S; // los muebles reaccionan al estado (cajones, caja fuerte, reliquias en el altar…)
    this.P = { pos: new V3(12, 0, 3.2), vy: 0, yaw: 0, pitch: 0, crouch: 0, hp: 2, down: false, hidden: null, breath: 100, holding: false, flashOn: true, uv: false, bat: 100, bob: 0, stepD: 0, vel: new V3(), hurt: 0, shake: 0, revT: 0, stam: 100, tired: false, recoil: 0, jump: null, fov: 72, voice: myIdx % 2, charge: 0 };
    this.P.pos.y = 0; this.P.pos.z = 3.2;
    this.remote = new Map();
    this.players = players || [{ idx: 0, name: 'Tú', color: COLORS[0] }];
    for (const p of this.players) if (p.idx !== myIdx) { const av = makeAvatar(p.color); const sp = nameSprite(p.name, p.color); sp.position.y = 2.0; av.add(sp); this.scene.add(av); this.remote.set(p.idx, { av, tx: 12, ty: 0, tz: 3, yaw: 0, name: p.name, down: false, fl: true, hid: false, color: p.color, hp: 2, spd: 0 }); }
    // criatura
    this.K = { pos: new V3(12.8, 0, 2.6), yaw: 3, path: [], pathT: 0, state: 'follow', st: 0, speed: 0, target: null, meowT: 6, lastSeen: null, loseT: 0, mem: null, scratchCd: 0, hideCheck: 0, noiseQ: [], whisperT: 10, flicker: 0, voiceCd: 12, mood: 0, huntSight: 0, form: 0, stun: 0, uvCd: 0 };
    this.poltT = 30 + Math.random() * 20; this.hudC = {};
    this.cr.root.position.copy(this.K.pos);
    this.sendT = 0; this.catT = 0; this.stepT = 0; this.beatT = 0; this.ambT = 25; this.thrown = []; this.interactT = null;
    this.hudSet(true); this.resize(); this.setSubs('');
    $('menu').classList.add('hidden'); $('mp').classList.add('hidden'); $('end').classList.add('hidden');
    this.running = true; this.paused = false; this.lastT = performance.now(); this.pr = this.prMax(); this.resize();
    this.audio.init(); this.audio.onLoaded = () => { if (this.running) { this.audio.startRain(); this.audio.setRain(this.fx.rainOn); } }; this.audio.loadAll(); if (this.audio.has('sfx/lluvia')) this.audio.onLoaded();
    this.toast = ''; this.startT = performance.now();
    this.say('Cuidar a Mishi hasta el amanecer. Solo eso.', 'sys');
    this.mobile.onStart();
    if (!this.touchMode) this.lock();
    this.updateObjective(); window.__game = this;
  }
  stop(silent) {
    this._tok = null; this.loading = false; $('loading').classList.add('hidden');
    this.running = false; this.audio.stopRain(); if (this.fx) { this.fx.dispose(); this.fx = null; }
    // libera lo de esta partida; los modelos y texturas reales (userData.keep) se conservan para la siguiente
    if (this.scene) {
      const mats = new Set();
      this.scene.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m)); });
      for (const m of mats) { if (m.userData.keep) continue; for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'emissiveMap']) { const t = m[k]; if (t && !t.userData?.keep) t.dispose(); } m.dispose(); }
      this.scene = null;
    }
    this.mobile?.onStop();
    if (!silent) { this.hudSet(false); }
    if (document.pointerLockElement) document.exitPointerLock();
    $('hidev').style.display = 'none'; $('blackout').style.opacity = 0;
  }
  hudSet(on) { $('hud').classList.toggle('hidden', !on); }

  /* ============ INPUT ============ */
  lock() { if (this.touchMode) return; try { const r = this.canvas.requestPointerLock?.(); r?.catch?.(() => { }); } catch (e) { } } // sin gesto del usuario el navegador lo rechaza: se reintenta al hacer clic
  bindInput() {
    addEventListener('keydown', (e) => {
      if (!this.running) return;
      if (this.modalOpen) { if (e.code === 'Escape') this.closeModal(); return; }
      if (e.code === 'Tab') { e.preventDefault(); this.toggleJournal(); return; }
      if (this.journalOpen) { if (e.code === 'Escape') this.toggleJournal(); return; }
      this.keys[e.code] = true;
      if (e.code === 'KeyF' && !this.P.down) { this.P.flashOn = !this.P.flashOn; this.P.uv = false; this.audio.click(); }
      if (e.code === 'KeyU' && this.S.inv.has('linterna_uv')) { this.P.uv = !this.P.uv; this.P.flashOn = true; this.audio.click(); }
      if (e.code === 'KeyE') this.interact();
      if (e.code === 'KeyQ' && !e.repeat) this.qDown();
      if (e.code === 'KeyH') this.useBandage();
      if (e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.code === 'KeyE' && this.P) this.P.revT = 0; if (e.code === 'KeyQ' && this.running) this.qUp(); });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === this.canvas && !this.paused) { this.look.dx += e.movementX; this.look.dy += e.movementY; } });
    this.canvas.addEventListener('click', () => { if (this.running && !this.paused && !this.modalOpen) this.lock(); });
    document.addEventListener('pointerlockchange', () => { if (this.running && !document.pointerLockElement && !this.modalOpen && !this.journalOpen && !this.ended && !this.touchMode) this.setPause(true); });
  }
  setPause(on) { if (this.ended) return; this.paused = on; $('pause').classList.toggle('hidden', !on); if (!on) this.lock(); }

  /* ============ UTILIDADES ============ */
  say(text, who = 'sys', ms = 4200) {
    const el = $('subs'); if (who === 'cat' && !this.settings.subs) return;
    el.textContent = (who === 'cat' ? '🐈 ' : '') + text; el.style.color = who === 'cat' ? '#d6a0f0' : '#d8cfc4';
    clearTimeout(this._st); this._st = setTimeout(() => { el.textContent = ''; }, ms);
  }
  setSubs(t) { $('subs').textContent = t; }
  prompt(t) { if (t !== this._pt) { this._pt = t; $('prompt').innerHTML = this.touchMode ? t.replace(/<b>\[[^\]]+\]<\/b>\s?/g, '').replace(/mantén <b>E<\/b>|Mantén E/gi, 'Mantén ✋') : t; } }
  have(id) { return this.S.inv.has(id); }
  get catPos() { return this.K.pos; }
  get phase() { const a = this.S.anger; return this.S.transform > 0 || this.K.form >= 1 || a >= 99 ? 3 : a >= 60 ? 2 : a >= 30 ? 1 : 0; }
  get monster() { return this.K.form >= 1; }
  chapter() {
    const S = this.S, d = S.done; let c = 1;
    if (d.leche) c = 2; if (c === 2 && d.manta && S.F.power) c = 3; if (c === 3 && d.cepillo && this.have('reliq_luna')) c = 4;
    if (c === 4 && d.pelota && this.have('reliq_hogar')) c = 5; if (c === 5 && d.agua && this.have('reliq_sangre') && this.have('reliq_hueso')) c = 6; return c;
  }
  activeTask() { const c = this.chapter(); return TASKS.find(t => !this.S.done[t.id] && t.ch <= c) || null; }
  desp() { const t = this.activeTask(); return t ? clamp(this.S.taskT / this.D.patience, 0, 1.4) : 0; }
  level() { return this.W.levelOfY(this.P.pos.y + .5); }

  /* ============ RED / EVENTOS ============ */
  emit(ev) { this.apply(ev, true); if (this.net) this.net.send({ t: 'ev', ...ev }); }
  apply(ev, local) {
    const S = this.S;
    switch (ev.e) {
      case 'door': { const d = this.W.doors[ev.id]; if (d) { d.open = ev.open; d.slam = !!ev.slam; if (!local && !ev.slam) this.audio.door(d.pos, false); } break; }
      case 'bulb': { const l = this.W.lamps[ev.i]; if (l) { l.broken = true; l.on = false; this.lampT = 0; } break; }
      case 'flag': S.F[ev.k] = ev.v; if (ev.k === 'power') this.powerOn(); break;
      case 'take': { S.taken.add(ev.id); const m = this.W.items[ev.id]; if (m) m.visible = false; break; }
      case 'got': if (ev.id === 'pala') S.inv.add('pala'); else S.inv.add(ev.id); if (!local && NAMES[ev.id]) this.say(`Un compañero encontró: ${NAMES[ev.id]}`); this.updateInv(); break;
      case 'give': S.done[ev.id] = true; const t = TASKS.find(x => x.id === ev.id); if (t) S.inv.delete(t.item); S.taskT = 0; S.said = 0; this.updateInv();
        if (this.isHost) { S.anger = Math.max(0, S.anger - (this.monster ? 0 : 38)); } this.updateObjective(); break;
      case 'hide': { const h = this.W.hides.find(x => x.id === ev.id); if (h) { h.occ = h.occ.filter(i => i !== ev.idx); if (ev.on) h.occ.push(ev.idx); this.W.hideDoor(h, 'pulse'); } const r = this.remote.get(ev.idx); if (r) r.hid = ev.on; break; }
      case 'revive': if (ev.idx === this.myIdx) this.revive(); else { const r = this.remote.get(ev.idx); if (r) r.down = false; } break;
      case 'solve': S.F[ev.k] = true; this.updateObjective(); break;
      case 'end': this.finish(ev.kind); break;
      case 'ritual': S.F.ritual = ev.v; break;
      case 'open': { const C = this.W.cont, p = C.parts[ev.id]; if (!p) break; C.set(ev.id, ev.v); if (ev.v && p.loot?.type === 'susto' && !p.loot.done) this.scare(p, local); break; }
      case 'loot': { const p = this.W.cont.parts[ev.id]; if (p?.loot) { p.loot.taken = true; if (p.loot.mesh) p.loot.mesh.visible = false; } break; }
      case 'hdoor': { const h = this.W.hides.find(x => x.id === ev.id); if (h) this.W.hideDoor(h, ev.m); break; }
      case 'grab': this.ph?.grab(ev.id, ev.by); break;
      case 'throw': this.ph?.release(ev.id, ev.p, ev.v, ev.w, ev.by); if (this.isHost || !this.net) this.sawThrow(ev); break;
      case 'break': this.ph?.breakItem(ev.id, ev.p, ev.v); break;
    }
  }
  onNet(m) {
    if (this.loading || !this.S) { if (this.netQ) this.netQ.push(m); return; } // aún construyendo la casa
    if (m.t === 'p') { const r = this.remote.get(m.i); if (r) { r.tx = m.x; r.ty = m.y; r.tz = m.z; r.yaw = m.yaw; r.fl = m.fl; r.down = m.dn; r.hid = m.hid; r.crouch = m.cr; } }
    else if (m.t === 'ev') this.apply(m, false);
    else if (m.t === 'cat') { const K = this.K; K.net = m; this.S.anger = m.a; this.S.transform = m.tr; this.S.taskT = m.tt; }
    else if (m.t === 'noise' && this.isHost) this.hear(m.x, m.z, m.l, m.v, true, m.k);
    else if (m.t === 'phy' && !this.isHost) this.ph?.applyNet(m.b);
    else if (m.t === 'anger' && this.isHost) this.S.anger = clamp(this.S.anger + m.v, 0, 100);
    else if (m.t === 'say') { this.speakCat(m.text, m.depth, m.key); }
    else if (m.t === 'hit') { if (m.idx === this.myIdx) this.hurt(m.dmg, m.src); }
    else if (m.t === 'scr') { const r = this.remote.get(m.i); if (r) this.audio.scream(m.k, r.av.position.clone().setY(r.av.position.y + 1.5), m.v, .9); }
    else if (m.t === 'stun' && this.isHost) this.stunMonster();
    else if (m.t === 'sfx') { const p = new V3(m.x, m.y, m.z); this.sfx(m.k, p); }
    else if (m.t === 'left') { const r = this.remote.get(m.idx); if (r) { this.scene.remove(r.av); this.remote.delete(m.idx); } }
  }
  sfx(k, p) {
    const a = this.audio;
    switch (k) {
      case 'roar': a.roar(p); break; case 'shriek': a.roar(p, 1, true); break; case 'meow': a.meow(p, this.phase); break;
      case 'growl': a.growl(p); break; case 'thud': a.thud(p); break; case 'whisper': a.whisper(p); break; case 'scrape': a.scrape(p); break;
      case 'creak': a.creak(p); break; case 'sting': a.sting(); break; case 'glass': a.glass(p); break;
      case 'slam': a.door(p, true); break; case 'bulb': a.bulb(p); break; case 'transform': a.transform(p); break; case 'mrun': a.monsterRun(p); break;
      case 'lunge': if (this.cr) this.cr.lunge = 1; a.roar(p, 1, Math.random() < .5); break;
    }
  }
  bsfx(k, p) { this.sfx(k, p); if (this.net && this.isHost) this.net.send({ t: 'sfx', k, x: p.x, y: p.y, z: p.z }); }
  addAnger(v) { if (this.isHost) this.S.anger = clamp(this.S.anger + v, 0, 100); else if (this.net) this.net.send({ t: 'anger', v }); }
  /** emitir ruido (v 0..1) en una posición */
  noise(x, z, lvl, v, remote = false, kind) {
    if (!remote) { const d = kind ? Math.hypot(x - this.P.pos.x, z - this.P.pos.z) : 0; this.noiseLvl = Math.max(this.noiseLvl || 0, v * Math.max(0, 1 - d / 12)); }
    if (this.isHost || !this.net) this.hear(x, z, lvl, v, false, kind); else this.net.send({ t: 'noise', x, z, l: lvl, v, k: kind });
  }

  /* ============ INTERACCIÓN ============ */
  availIds() {
    const out = [], S = this.S, P = this.P, c = this.cam;
    const cp = c.position, dir = new V3(); c.getWorldDirection(dir);
    const push = (it) => { const d = new V3(it.x - cp.x, it.y - cp.y, it.z - cp.z); const dist = d.length(); if (dist > (it.r || 1.9) || dist < 0.01) return; d.divideScalar(dist); const dot = d.dot(dir); if (dot < 0.55) return; out.push({ it, score: dot * 2 - dist * 0.15 + (it.bonus || 0) }); };
    // muebles que se abren y el botín de dentro
    const C = this.W.cont, L = this.level(), hv = this._hv || (this._hv = new V3());
    // objetos sueltos que se pueden coger (con las manos libres)
    if (this.ph && !this.ph.held) this.ph.near(cp, L, (it, p) => push({ id: 'phys:' + it.i, x: p.x, y: p.y, z: p.z, r: 1.85, text: 'Tomar ' + it.K.n, bonus: -.05 }));
    for (const p of C.parts) {
      if (p.lvl !== L || Math.abs(p.c.x - cp.x) > 2.6 || Math.abs(p.c.z - cp.z) > 2.6 || p.t < 1) continue;
      if (p.open && p.loot && !p.loot.taken && LOOT_TXT[p.loot.type]) { C.lootPos(p, hv); push({ id: 'loot:' + p.i, x: hv.x, y: hv.y, z: hv.z, r: 2.0, text: LOOT_TXT[p.loot.type], bonus: .3 }); }
      C.handle(p, hv); push({ id: 'open:' + p.i, x: hv.x, y: hv.y, z: hv.z, r: 1.95, text: C.text(p) });
    }
    for (const it of this.I) { if (!it.r) continue; const t = this.textFor(it); if (!t) continue; push({ ...it, text: t }); }
    for (const d of Object.values(this.W.doors)) { if (d.angle > .5 && d.angle < .95) continue; push({ id: 'door:' + d.id, x: d.pos.x, y: d.pos.y, z: d.pos.z, r: 2.1, text: d.open ? 'Cerrar la puerta' : (this.doorLocked(d) ? 'Puerta cerrada con llave' : 'Abrir la puerta') }); }
    for (const h of this.W.hides) { if (this.P.hidden) break; push({ id: 'hide:' + h.id, x: h.pos.x, y: h.y + 1.1, z: h.pos.z, r: 2.2, text: h.occ.length >= 2 ? 'Escondite lleno' : 'Esconderse' }); }
    if (!this.monster || true) push({ id: 'cat', x: this.K.pos.x, y: this.K.pos.y + .4, z: this.K.pos.z, r: 2.4, text: this.catText() });
    for (const [i, r] of this.remote) if (r.down) push({ id: 'rev:' + i, x: r.av.position.x, y: r.av.position.y + .6, z: r.av.position.z, r: 2.2, text: `Mantén E: levantar a ${r.name}` });
    out.sort((a, b) => b.score - a.score); return out[0]?.it || null;
  }
  textFor(it) {
    const S = this.S, id = it.id;
    if (S.taken.has(id)) return null;
    if (id === 'ramp_sotano') return null;
    if (id === 'pala' && S.inv.has('pala')) return null;
    if (id === 'cepillo' && S.inv.has('cepillo')) return null;
    if (id === 'tumba' && S.F.tumba) return null; if (id === 'cajon_sala' && S.F.cajon_sala) return null; if (id === 'caja_fuerte' && S.F.caja_fuerte) return null;
    if (id === 'cajon_cocina' && S.F.cajon_cocina) return null; if (id === 'cajas' && S.F.cajas) return null; if (id === 'mesita' && S.F.mesita) return null;
    if (id === 'caldera' && S.F.caldera) return null; if (id === 'libros' && S.F.libros) return null; if (id === 'cajamusica' && S.F.cajamusica) return null; if (id === 'baul' && S.F.baul) return null;
    if (id === 'pozo' && S.inv.has('agua') ) return null;
    if (id.startsWith('saco') && S.F.leche_found) return null;
    if (id === 'fusibles' && S.F.power) return null;
    if (id === 'llave_maestra' && S.inv.has('llave_maestra')) return null;
    return it.text;
  }
  catText() {
    const t = this.activeTask(), P = this.phase;
    if (this.monster) return '';
    if (t && this.have(t.item)) return `Dar ${NAMES[t.item].toLowerCase()} a Mishi`;
    return P >= 2 ? '¡Cuidado!' : 'Acariciar a Mishi';
  }
  doorLocked(d) {
    if (!d.key) return false;
    if (d.key === 'power') return !this.S.F.power;
    return !this.S.F['open_' + d.id] && !this.have(d.key);
  }
  interact() {
    if (!this.running || this.paused || this.modalOpen || this.P.down) return;
    if (this.P.hidden) { this.leaveHide(); return; }
    const it = this.interactT; if (!it) { if (this.ph?.held) this.dropHeld(); return; }
    const id = it.id;
    if (id.startsWith('phys:')) return this.grabItem(+id.slice(5));
    if (id.startsWith('door:')) return this.useDoor(this.W.doors[id.slice(5)]);
    if (id.startsWith('hide:')) return this.enterHide(this.W.hides.find(h => h.id === id.slice(5)));
    if (id.startsWith('rev:')) { this.P.revT = 0.001; this.P.revTarget = +id.slice(4); return; }
    if (id === 'cat') return this.touchCat();
    if (id.startsWith('open:')) return this.usePart(+id.slice(5));
    if (id.startsWith('loot:')) return this.takeLoot(+id.slice(5));
    this.audio.click();
    this.useProp(id, it);
  }
  useDoor(d) {
    if (this.doorLocked(d)) {
      if (d.lockMsg) this.say(d.lockMsg, 'sys'); this.audio.click(); this.audio.thud(d.pos, .2);
      return;
    }
    if (d.key && d.key !== 'power' && !this.S.F['open_' + d.id]) { this.emit({ e: 'flag', k: 'open_' + d.id, v: true }); this.say('Usaste ' + (NAMES[d.key] || 'la llave') + '.'); if (d.id === 'g_pan') this.emit({ e: 'flag', k: 'pantry', v: true }); }
    const open = !d.open; this.emit({ e: 'door', id: d.id, open }); this.audio.door(d.pos, false);
    this.noise(d.pos.x, d.pos.z, this.W.levelOfY(d.pos.y), open ? .4 : .55);
    if (!open) this.addAnger(0.8);
  }
  /** abrir / cerrar un cajón, puerta de mueble o tapa (con la pista de la historia la primera vez) */
  usePart(i) {
    const p = this.W.cont.parts[i]; if (!p) return; const v = !p.open, hp = this.W.cont.handle(p, new V3());
    this.emit({ e: 'open', id: i, v }); this.noise(hp.x, hp.z, p.lvl, v ? .15 : .22);
    if (v && p.story && !this.S.F[p.flag]) setTimeout(() => { if (this.running) this.useProp(p.story, {}); }, 420);
  }
  takeLoot(i) {
    const p = this.W.cont.parts[i], L = p?.loot; if (!L || L.taken) return;
    this.emit({ e: 'loot', id: i }); const P = this.P, S = this.S;
    if (L.type === 'nota') { this.audio.pickup(); const [t, x] = NOTES[L.note]; this.readNote(t, x, 'nota' + L.note); }
    else if (L.type === 'pilas') { P.bat = Math.min(100, P.bat + 40); this.audio.pickup(); this.say('Pilas: +40 % de batería para la linterna.'); }
    else if (L.type === 'venda') { S.vendas++; this.audio.pickup(); this.say(this.touchMode ? 'Obtuviste una venda. Toca 🩹 para curarte.' : 'Obtuviste una venda. [H] para curarte.'); }
    else if (L.type === 'lanzable') { S.throwables += 2; this.audio.pickup(); this.say(this.touchMode ? 'Canicas de vidrio: +2 para lanzar.' : 'Canicas de vidrio: +2 para lanzar [Q].'); }
    this.updateInv();
  }
  /** sustos escondidos en los muebles (los ven todos; el golpe de música y la vibración solo quien abrió) */
  scare(p, local) {
    const L = p.loot; L.done = true; const C = this.W.cont, pos = C.handle(p, new V3());
    if (L.sub === 'rata') { C.rat(p); this.audio.squeak(pos); if (local) { this.audio.sting(.3); this.P.shake = Math.max(this.P.shake, .35); this.buzz(40); this.noise(pos.x, pos.z, p.lvl, .3); this.say('¡Una rata!', 'sys', 1500); } }
    else if (L.sub === 'muneca') { C.dollLook(p, this.cam.position); setTimeout(() => { if (!this.running) return; this.audio.whisper(pos, .18); if (local) { this.audio.sting(.5); this.buzz([30, 40, 30]); } }, 750); }
    else { this.audio.whisper(pos, .35); if (local) { this.K.flicker = Math.max(this.K.flicker, 1.1); this.say('…algo susurra dentro del mueble…', 'sys', 2500); } }
  }
  /** venda: cura 1 de vida */
  useBandage() {
    const P = this.P, S = this.S; if (!this.running || this.paused || this.modalOpen || P.down || !S || S.vendas <= 0) return;
    if (P.hp >= 2) { this.say('No estás herido.', 'sys', 1500); return; }
    S.vendas--; P.hp = Math.min(2, P.hp + 1); this.audio.slide(null, .12, .5, true); this.say('Te vendaste la herida.', 'sys', 2000); this.updateInv();
  }
  take(id, label) { this.emit({ e: 'take', id }); this.emit({ e: 'got', id }); this.audio.pickup(); this.say(`Obtuviste: ${label || NAMES[id]}`); this.updateObjective(); }
  give(id, msg) { this.emit({ e: 'got', id }); this.audio.pickup(); this.say(msg || `Obtuviste: ${NAMES[id]}`); this.updateObjective(); }
  readNote(title, text, tag) { if (tag && !this.S.read.has(tag)) { this.S.read.add(tag); this.S.journal.push({ title, text }); this.S.F['read_' + tag] = true; this.updateObjective(); } this.openModal(`<h4>${title}</h4><p>${text.replace(/\n/g, '<br>')}</p><p class="note-k">[Esc] cerrar · guardado en el diario [Tab]</p>`); }
  useProp(id, it) {
    const S = this.S, F = S.F;
    if (id.startsWith('pila')) { this.emit({ e: 'take', id }); this.P.bat = 100; this.audio.pickup(); this.say('Pilas nuevas. La linterna vuelve a brillar.'); return; }
    switch (id) {
      case 'nota_hall': return this.readNote('Nota sobre la mesa', 'Bienvenidos, cuidadores.\n\nMishi es la gatita de la casa. Es dulce... mientras tenga lo que necesita. Cumplan SUS encargos sin demora y sin hacer ruido. Si se enoja, la casa se lo cobra.\n\n— Familia Ashgrove\n\nP.D. La despensa tiene un candado rojo. La llave está donde el tiempo se detuvo.', 'hall');
      case 'reloj': return this.readNote('El reloj de pie', 'Las manecillas están clavadas. Las 4:15. Nunca avanzan. Hay un arañazo bajo la esfera: «cuatro quince».', 'reloj');
      case 'cajon_sala': return this.openKeypad('Cajón con cerradura numérica', '0415', () => { F.cajon_sala = true; this.emit({ e: 'flag', k: 'cajon_sala', v: true }); this.give('llave_roja', 'Dentro del cajón: Llave roja'); });
      case 'foto_comedor': return this.readNote('Retrato de familia', 'Familia Ashgrove — 1987.\n\nLas caras están tachadas con rasguños. Al dorso, con letra de niño: «El año en que llegó Mishi. Todo lo bueno y todo lo malo viene de ese año.»', 'foto');
      case 'nota_estudio': return this.readNote('Cuaderno del escritorio', 'Guardé lo que abre el jardín en la caja fuerte. La combinación es el año en que llegó Mishi.\n\nTambién dejé una luz violeta. Hay cosas escritas que no deben leerse a simple vista… y no hay que enseñárselas a ELLA.', 'estudio');
      case 'caja_fuerte': return this.openKeypad('Caja fuerte (4 dígitos)', '1987', () => { F.caja_fuerte = true; this.emit({ e: 'flag', k: 'caja_fuerte', v: true }); this.give('llave_jardin', 'Dentro de la caja fuerte: Llave del jardín'); setTimeout(() => this.give('linterna_uv', 'También: una linterna de luz UV [U]'), 500); });
      case 'cajon_cocina': F.cajon_cocina = true; this.emit({ e: 'flag', k: 'cajon_cocina', v: true }); this.noise(this.P.pos.x, this.P.pos.z, this.level(), .45); return this.give('fusible', 'Entre cubiertos: un fusible de cerámica');
      case 'nevera': return this.readNote('Nevera vacía', 'Huele a leche cortada. Una nota magnética: «La leche de Mishi la guardé donde nadie mira… entre lo que más pesa.»', 'nevera');
      case 'saco0': case 'saco1': case 'saco2': {
        this.noise(this.P.pos.x, this.P.pos.z, 1, .6); this.addAnger(1.2); this.audio.scrape(this.P.pos, .3);
        if (+id[4] === S.sackIdx) { this.emit({ e: 'flag', k: 'leche_found', v: true }); return this.give('leche', '¡Bajo el saco había una botella de leche!'); }
        return this.say('Solo harina rancia… y ruido. Mishi lo oyó.');
      }
      case 'diario_sotano': return this.readNote('Diario (sótano)', 'Día 41. La luz se fue otra vez. El panel de fusibles responde a un patrón: ARRIBA, ABAJO, ABAJO, ARRIBA. Mishi se calma con la luz cálida de las lámparas. No la ciegues con la linterna, no le mires a los ojos.\n\nDía 43. La caldera guarda lo que la familia ofrece cuando hay fuego. Con energía se abre.', 'sotano');
      case 'fusibles': if (!this.have('fusible')) return this.say('Falta un fusible. Hay uno en la cocina…'); return this.openSwitches();
      case 'cajas': this.noise(this.P.pos.x, this.P.pos.z, 0, .8); this.addAnger(2); this.audio.thud(this.P.pos, .9); F.cajas = true; this.emit({ e: 'flag', k: 'cajas', v: true }); return this.give('manta', 'Detrás de las cajas: una manta de lana (el estruendo se oyó por toda la casa)');
      case 'caldera': if (!F.power) return this.say('La caldera está fría. Sin energía no abre.'); F.caldera = true; this.emit({ e: 'flag', k: 'caldera', v: true }); return this.give('reliq_sangre', 'En la caldera: la Reliquia de Sangre');
      case 'nota_dorm': return this.readNote('Hoja del diario', 'Para que la biblioteca ceda, ordena lo que cuenta la vida:\n\nROJO nace.\nAZUL sueña.\nVERDE crece.\nAMARILLO duerme para siempre.', 'dorm');
      case 'mesita': F.mesita = true; this.emit({ e: 'flag', k: 'mesita', v: true }); return this.give('llave_biblioteca', 'En la mesita: la llave de la biblioteca');
      case 'nota_nur': this.emit({ e: 'flag', k: 'nur_chest', v: true }); return this.readNote('Baúl de juguetes', 'Vacío. Pero en la pared del fondo alguien dibujó algo con tinta que no se ve… la luz violeta [U] podría mostrarlo.', 'nursery');
      case 'cepillo': this.emit({ e: 'take', id }); S.inv.add('cepillo'); this.emit({ e: 'got', id: 'cepillo' }); this.audio.pickup(); return this.say('Obtuviste: Cepillo');
      case 'libros': return this.openBooks();
      case 'cajamusica': return this.openMusic();
      case 'baul': this.noise(this.P.pos.x, this.P.pos.z, 3, .7); this.addAnger(1); F.baul = true; this.emit({ e: 'flag', k: 'baul', v: true }); return this.give('reliq_hogar', 'En el baúl: la Reliquia del Hogar');
      case 'pala': this.emit({ e: 'take', id }); this.emit({ e: 'got', id: 'pala' }); this.audio.pickup(); return this.say('Obtuviste: una pala oxidada');
      case 'tumba': if (!this.have('pala')) return this.say('Tierra removida. Necesitas algo para cavar.'); this.noise(this.P.pos.x, this.P.pos.z, 1, .7); F.tumba = true; this.emit({ e: 'flag', k: 'tumba', v: true }); return this.give('reliq_hueso', 'Cavando… ¡la Reliquia de Hueso!');
      case 'pozo': this.noise(this.P.pos.x, this.P.pos.z, 1, .65); this.addAnger(1); this.audio.thud(this.P.pos, .3); return this.give('agua', 'Sacaste un cubo de agua fría');
      case 'llave_maestra': this.emit({ e: 'take', id }); this.emit({ e: 'got', id }); this.audio.pickup(); return this.say('Obtuviste: la llave maestra (la puerta principal)');
      case 'altar': return this.altar();
    }
  }
  altar() {
    const S = this.S, rel = ['reliq_luna', 'reliq_hogar', 'reliq_sangre', 'reliq_hueso'];
    const placed = rel.filter(r => S.F['alt_' + r]);
    const hold = rel.filter(r => this.have(r) && !S.F['alt_' + r]);
    if (hold.length) { hold.forEach(r => { S.F['alt_' + r] = true; this.emit({ e: 'flag', k: 'alt_' + r, v: true }); }); this.audio.sting(.4); this.say(`Colocaste ${hold.length} reliquia(s) en el altar.`); this.updateObjective(); return; }
    if (placed.length < 4) return this.say(`El altar espera ${4 - placed.length} reliquia(s) más…`);
    if (!S.done.agua || this.chapter() < 6) return this.say('Aún quedan encargos de Mishi por cumplir.');
    this.emit({ e: 'ritual', v: true }); S.F.ritualT = 0; this.say('Mantén E… recita el ritual de la casa…');
    this.ritualHold = true;
  }
  touchCat() {
    const t = this.activeTask(), S = this.S;
    if (this.monster) return this.say('…');
    if (t && this.have(t.item)) {
      this.emit({ e: 'give', id: t.id }); this.audio.meow(this.K.pos, 0, .25); this.say(`Mishi acepta ${t.name}. Parece más tranquila…`); return;
    }
    if (this.phase >= 2) { this.audio.growl(this.K.pos, .3); return this.say('Mishi te gruñe. No es buena idea acercarse.'); }
    if (S.pet > 0) return; S.pet = 6; this.addAnger(-6); this.audio.meow(this.K.pos, 0, .2); this.say('Mishi ronronea…');
  }
  /* ----- esconderse ----- */
  enterHide(h) {
    if (!h || h.occ.length >= 2) return; const P = this.P; if (this.ph?.held) this.dropHeld();
    P.hidden = h; P.pos.copy(h.inside); P.pos.y = h.y; P.yaw = h.yaw; P.pitch = 0; P.breath = 100;
    this.emit({ e: 'hide', id: h.id, idx: this.myIdx, on: true }); this.audio.creak(h.inside, .3, .5); this.noise(h.x, h.z, h.lvl, .25);
    $('hidev').style.display = 'block'; $('breath').style.display = 'block';
  }
  leaveHide() {
    const P = this.P, h = P.hidden; if (!h) return; P.pos.copy(h.pos); P.pos.y = h.y; P.hidden = null;
    this.emit({ e: 'hide', id: h.id, idx: this.myIdx, on: false }); this.audio.creak(h.pos, .25, .5); $('hidev').style.display = 'none'; $('breath').style.display = 'none';
  }
  /* ----- objetos sueltos: coger, soltar, lanzar (Q: mantén para más fuerza) ----- */
  grabItem(i) {
    const it = this.ph?.items[i]; if (!it || this.ph.held || it.held >= 0) return;
    this.emit({ e: 'grab', id: i, by: this.myIdx }); this.audio.grab?.(it.K.m);
    this.say(this.touchMode ? `Llevas ${it.K.n}. Mantén 🎯 y suelta para lanzarlo; ✋ lo deja.` : `Llevas ${it.K.n}. [Q] lanzar (mantén para más fuerza) · [E] soltar.`, 'sys', 3200);
  }
  heldDir() { const d = new V3(); this.cam.getWorldDirection(d); return d; }
  dropHeld() {
    const it = this.ph?.held; if (!it) return; this.P.charge = 0;
    const d = this.heldDir(), p = this.ph.spawnPoint(this.cam, d.clone().setY(Math.min(d.y, -.2)).normalize(), .5); p.y = Math.max(p.y - .25, this.P.pos.y + .25);
    this.emit({ e: 'throw', id: it.i, by: this.myIdx, p: [p.x, p.y, p.z], v: [d.x * .6 + this.P.vel.x * .8, .3, d.z * .6 + this.P.vel.z * .8], w: [0, 0, 0] });
  }
  throwHeld(k) {
    const it = this.ph?.held; if (!it) return; const P = this.P; P.charge = 0;
    const d = this.heldDir(), sp = 5.5 + 8.5 * k, p = this.ph.spawnPoint(this.cam, d, .5);
    const v = [d.x * sp + P.vel.x * .5, d.y * sp + 1.4 + 1.3 * k, d.z * sp + P.vel.z * .5];
    const r = () => (Math.random() - .5) * (4 + 8 * k);
    this.emit({ e: 'throw', id: it.i, by: this.myIdx, p: [p.x, p.y, p.z], v, w: [r(), r(), r()] });
    this.audio.whoosh?.(k); P.recoil = .5 + k * .5; this.noise(P.pos.x, P.pos.z, this.level(), .12);
  }
  qDown() {
    if (!this.running || this.paused || this.modalOpen || !this.P || this.P.down || this.P.hidden) return;
    if (this.ph?.held) this.P.charge = .001; else this.throwObj();
  }
  qUp() { const P = this.P; if (P && P.charge > 0) { const k = Math.min(1, P.charge); P.charge = 0; if (this.ph?.held && !P.down && !P.hidden) this.throwHeld(k); } }
  /** se carga el lanzamiento; si caes herido o te escondes, sueltas lo que llevas */
  updateHold(dt) {
    const P = this.P, it = this.ph?.held; if (!it) { P.charge = 0; return; }
    if (P.charge > 0) P.charge = Math.min(1, P.charge + dt / .9);
    if (P.down) this.dropHeld();
  }
  /** (anfitrión) Mishi ve quién le lanza cosas: eso sí la enoja */
  sawThrow(ev) {
    if (this.monster || Math.hypot(ev.v[0], ev.v[2]) < 3) return;
    const K = this.K, pl = this.allPlayers().find(p => p.idx === ev.by); if (!pl) return;
    const d = Math.hypot(pl.pos.x - K.pos.x, pl.pos.z - K.pos.z);
    if (d < 9 && Math.abs(pl.pos.y - K.pos.y) < 1.6 && this.W.los(K.pos.x, K.pos.z, pl.pos.x, pl.pos.z, K.pos.y)) {
      this.addAnger(2.5); K.lure = null; if (pl.local) this.say('Mishi te vio lanzarlo… y no le gustó.', 'sys', 2200);
    }
  }
  /** lo que lleva un compañero se ve en su mano */
  remoteHold(idx, it) {
    const r = this.remote.get(idx); if (!r) return;
    if (r.holdM) { r.av.remove(r.holdM); r.holdM = null; }
    if (!it) return;
    const c = it.g.clone(true); c.visible = true; c.quaternion.identity(); const s = Math.min(1, .32 / it.maxD); c.scale.setScalar(s);
    c.position.set(-.3 - it.off.x * s, .95 - it.off.y * s + it.size.y * s * .5, -.32 - it.off.z * s); c.traverse(o => o.layers.set(0));
    r.av.add(c); r.holdM = c;
  }
  throwObj() {
    if (this.S.throwables <= 0 || this.P.down || this.P.hidden || this.modalOpen) return; this.S.throwables--; this.updateInv();
    const d = new V3(); this.cam.getWorldDirection(d);
    const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 8), new THREE.MeshStandardMaterial({ color: 0x777777 })); m.position.copy(this.cam.position); this.scene.add(m);
    this.thrown.push({ m, v: d.multiplyScalar(11).add(new V3(0, 2, 0)) }); this.say('Lanzaste un objeto…', 'sys', 1500);
  }

  /* ============ MODALES ============ */
  openModal(html, dark) { this.modalOpen = true; this.keys = {}; $('mbox').className = dark ? 'dark' : ''; $('mbox').innerHTML = html; $('modal').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock(); }
  closeModal() { this.modalOpen = false; $('modal').classList.add('hidden'); if (this.running && !this.paused) this.lock(); }
  openKeypad(title, code, ok) {
    let v = ''; const draw = () => { $('disp').textContent = v.padEnd(code.length, '•').split('').join(' '); };
    this.openModal(`<h4>${title}</h4><div id="disp"></div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✔'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div><p class="note-k">[Esc] cerrar</p>`, true);
    draw();
    $('mbox').querySelectorAll('button').forEach(b => b.onclick = () => {
      this.audio.click(); const k = b.dataset.k;
      if (k === '⌫') v = v.slice(0, -1); else if (k === '✔') {
        if (v === code) { this.closeModal(); ok(); } else { v = ''; this.audio.thud(this.P.pos, .15); this.addAnger(1.5); this.noise(this.P.pos.x, this.P.pos.z, this.level(), .35); $('disp').style.color = '#f33'; setTimeout(() => $('disp').style.color = '', 400); }
      } else if (v.length < code.length) v += k; draw();
    });
  }
  openSwitches() {
    const sol = [1, 0, 0, 1], st = [0, 0, 0, 0];
    this.openModal(`<h4>Panel de fusibles</h4><p>Hay un hueco para un fusible. Lo colocas. Cuatro palancas.</p><div id="sws">${st.map((_, i) => `<div class="sw" data-i="${i}"><i></i></div>`).join('')}</div><button class="btn small" id="swok">Conectar</button><p class="note-k">[Esc] cerrar</p>`, true);
    $('mbox').querySelectorAll('.sw').forEach(s => s.onclick = () => { const i = +s.dataset.i; st[i] ^= 1; s.classList.toggle('up', !!st[i]); this.audio.click(); });
    $('swok').onclick = () => {
      if (st.every((v, i) => v === sol[i])) { this.closeModal(); S: { this.S.inv.delete('fusible'); } this.emit({ e: 'flag', k: 'power', v: true }); this.audio.sting(.8); this.say('Las luces regresan… débiles. Una puerta eléctrica se desbloqueó.'); }
      else { this.audio.thud(this.P.pos, .3); this.addAnger(3); this.noise(this.P.pos.x, this.P.pos.z, 0, .7); this.say('Chispazos. Patrón incorrecto — hizo ruido.'); this.bsfx('glass', this.P.pos); }
    };
  }
  openBooks() {
    const col = { R: '#b02020', B: '#2050b0', G: '#2a8a35', Y: '#d4b82a' }, sol = 'RBGY'; let seq = '';
    const draw = () => { $('mbox').querySelectorAll('.book').forEach(b => b.classList.toggle('used', seq.includes(b.dataset.c))); $('disp').textContent = seq.split('').map(c => '▮').join(' '); };
    this.openModal(`<h4>Estantería</h4><p>Cuatro libros destacan. Toca para sacarlos en orden.</p><div>${['G', 'Y', 'R', 'B'].map(c => `<div class="book" data-c="${c}" style="background:${col[c]}"></div>`).join('')}</div><div id="disp"></div><button class="btn small" id="bkr">Reiniciar</button><p class="note-k">[Esc] cerrar</p>`, true);
    $('mbox').querySelectorAll('.book').forEach(b => b.onclick = () => {
      if (seq.includes(b.dataset.c)) return; seq += b.dataset.c; this.audio.click(); draw();
      if (seq.length === 4) { if (seq === sol) { this.closeModal(); this.S.F.libros = true; this.emit({ e: 'flag', k: 'libros', v: true }); this.audio.thud(this.P.pos, .6); this.give('reliq_luna', 'La estantería cede: Reliquia de la Luna'); } else { seq = ''; this.addAnger(2); this.noise(this.P.pos.x, this.P.pos.z, 2, .5); this.audio.thud(this.P.pos, .3); draw(); } }
    });
    $('bkr').onclick = () => { seq = ''; draw(); }; draw();
  }
  openMusic() {
    const sol = '1353', freq = [0, 262, 294, 330, 349, 392, 440]; let seq = '';
    this.openModal(`<h4>Caja de música</h4><p>Seis notas. La melodía que Mishi oía de cachorra.</p><div>${[1, 2, 3, 4, 5, 6].map(n => `<button class="chip" data-n="${n}" style="margin:4px">${['', 'DO', 'RE', 'MI', 'FA', 'SOL', 'LA'][n]}</button>`).join('')}</div><div id="disp"></div><p class="note-k">[Esc] cerrar</p>`, true);
    $('mbox').querySelectorAll('.chip').forEach(b => b.onclick = () => {
      const n = b.dataset.n; seq += n; this.audio.note(freq[n]); $('disp').textContent = seq.split('').join(' ');
      if (seq.length === 4) { if (seq === sol) { setTimeout(() => { this.closeModal(); this.S.F.cajamusica = true; this.emit({ e: 'flag', k: 'cajamusica', v: true }); this.give('pelota', 'La caja se abre: una pelota de lana'); }, 700); } else { seq = ''; this.noise(this.P.pos.x, this.P.pos.z, 3, .5); this.addAnger(1.5); $('disp').textContent = '…'; } }
    });
    // pista: se consigue con la luz UV
    if (this.S.F.uv_seen) { const p = document.createElement('p'); p.className = 'note-k'; p.textContent = 'La pared de la habitación infantil decía: 1 3 5 3 (DO MI SOL MI)'; $('mbox').appendChild(p); }
  }
  toggleJournal() {
    this.journalOpen = !this.journalOpen; $('journal').classList.toggle('hidden', !this.journalOpen);
    if (this.journalOpen) { document.exitPointerLock?.(); $('jbox').innerHTML = '<h4>DIARIO</h4>' + (this.S.journal.length ? this.S.journal.map(j => `<p><b>${j.title}</b><br>${j.text.replace(/\n/g, '<br>')}</p>`).join('') : '<p>Aún no has leído nada.</p>') + `<p><b>Pistas conocidas</b><br>${[this.S.F.read_reloj && 'Reloj: 4:15', this.S.F.read_foto && 'Año de Mishi: 1987', this.S.F.uv_seen && 'Melodía: 1-3-5-3', this.S.F.read_sotano && 'Fusibles: ↑↓↓↑', this.S.F.read_dorm && 'Libros: R-A-V-A'].filter(Boolean).join(' · ') || '—'}</p><p class="note-k">[Tab] cerrar</p>`; }
    else if (this.running) this.lock();
  }

  /* ============ OBJETIVOS / HUD ============ */
  updateInv() { const ic = this.icons || {}; $('inv').innerHTML = [...this.S.inv].filter(i => NAMES[i]).map(i => `<span>${ic[i] ? `<img src="${ic[i]}" alt="">` : ''}${NAMES[i]}</span>`).join('') + `<span>Objetos 🪨×${this.S.throwables}</span>` + (this.S.vendas ? `<span>Vendas 🩹×${this.S.vendas}</span>` : ''); }
  updateObjective() {
    const S = this.S, F = S.F, c = this.chapter(), t = this.activeTask(); let h = '';
    const H = {
      1: !F.read_hall ? 'Lee la nota de la mesa del vestíbulo.' : !this.have('llave_roja') && !F.open_g_pan ? 'Encuentra la llave roja. (¿Qué marca el reloj? ¿Qué cajón tiene cerradura?)' : !F.open_g_pan && !F.pantry ? 'Abre la despensa (puerta con candado rojo).' : !this.have('leche') && !F.leche_found ? 'La leche está escondida en la despensa. "Entre lo que más pesa".' : 'Dale la leche a Mishi (E sobre ella).',
      2: !F.power ? (this.have('fusible') ? 'Baja al sótano (cocina) y restaura la energía del panel.' : 'Busca un fusible (cocina) y restaura la energía en el sótano.') : !S.done.manta ? (this.have('manta') ? 'Dale la manta a Mishi.' : 'Mishi tiene frío: busca su manta (¿sótano?).') : 'Explora…',
      3: !S.done.cepillo ? (this.have('cepillo') ? 'Cepilla a Mishi (E sobre ella).' : 'Sube la escalera. Busca el cepillo (baño).') : !this.have('reliq_luna') ? 'Biblioteca: necesitas la llave (mesita del dormitorio principal) y ordenar los libros.' : 'Explora…',
      4: !S.done.pelota ? (this.have('pelota') ? 'Dale su pelota a Mishi.' : 'Sala de costura → ático. Resuelve la caja de música (¿luz UV de la caja fuerte?).') : !this.have('reliq_hogar') ? 'Abre el baúl del ático.' : 'Explora…',
      5: !this.have('llave_jardin') && !F.open_back ? 'Abre la caja fuerte del estudio (el año del retrato).' : !S.done.agua ? 'Sal al jardín (puerta trasera). Mishi quiere agua: el pozo.' : (!this.have('reliq_sangre') ? 'Reliquia de Sangre: la caldera del sótano.' : !this.have('reliq_hueso') ? 'Cava la tierra removida del jardín (pala).' : 'Ve a la capilla del fondo del jardín.'),
      6: 'Capilla: coloca las 4 reliquias en el altar y mantén E para el ritual. O toma la llave maestra y huye por la puerta principal.',
    };
    h = H[c] || '';
    const reli = ['reliq_luna', 'reliq_hogar', 'reliq_sangre', 'reliq_hueso'].filter(r => this.have(r) || S.F['alt_' + r]).length;
    $('obj').innerHTML = `<div class="ch">Capítulo ${c} — ${CHAPTERS[c]}</div><div class="t">${h}</div>${t ? `<div>🐈 Mishi quiere: <b>${t.name}</b></div>` : ''}<div class="ch" style="margin-top:4px">Reliquias ${reli}/4</div>`;
    this.updateInv();
  }
  powerOn() { this.W.lamps.forEach((l, i) => { if (!(i === 19 || i === 20) && !l.broken) l.on = true; }); this.lampT = 0; this.updateObjective(); }
  /** daño: grito real del personaje (se oye en multijugador), susto con giro de cámara hacia el atacante, vibración */
  hurt(dmg, src) {
    const P = this.P; if (P.down || this.ended) return; P.hp -= dmg; P.hurt = 1; const dead = P.hp <= 0, K = this.K;
    $('redflash').style.opacity = .9; setTimeout(() => $('redflash').style.opacity = 0, dead ? 600 : 280);
    // mira a la cara de lo que te atacó
    const hp = new V3(K.pos.x, K.pos.y + (this.monster ? 2 : .45), K.pos.z); if (this.cr) { this.cr.root.updateMatrixWorld(true); (this.monster ? this.cr.monHead : this.cr.catHead).getWorldPosition(hp); if (this.monster) hp.y -= .35; }
    P.jump = { t: 0, dur: dead ? 1.2 : .75, x: hp.x, y: hp.y, z: hp.z, big: this.monster };
    this.audio.sting(.8); this.audio.thud(P.pos, 1); P.shake = this.monster ? 1.8 : 1; P.recoil = 1;
    const kind = dead ? 'muerte' : 'dolor'; this.audio.scream(kind, null, P.voice, 1);
    if (this.net) this.net.send({ t: 'scr', i: this.myIdx, k: kind, v: P.voice });
    this.buzz(dead ? [160, 60, 320] : [90, 40, 120]);
    if (dead) { P.down = true; this.leaveHide(); this.say(src === 'cat' ? 'Mishi te destrozó…' : 'Estás herido. Pide ayuda.'); this.checkAllDown(); }
  }
  revive() { const P = this.P; P.down = false; P.hp = 1; this.say('Un compañero te levantó.'); }
  checkAllDown() {
    if (this.ended) return;
    const alive = (!this.P.down ? 1 : 0) + [...this.remote.values()].filter(r => !r.down).length;
    if (alive === 0) setTimeout(() => this.emit({ e: 'end', kind: 'dead' }), 1800);
  }
  finish(kind) {
    if (this.ended) return; this.ended = true; this.running = false; document.exitPointerLock?.(); $('hud').classList.add('hidden'); $('hidev').style.display = 'none';
    const E = { dead: ['MISHI TE ENCONTRÓ', 'La casa guarda silencio. Mishi se limpia las garras mientras el reloj sigue marcando las 4:15… Nadie vio el amanecer.'], win: ['AMANECER', 'Las reliquias descansan en el altar. Mishi se acurruca y vuelve a ser la gatita dulce de siempre. La casa respira por fin. Los cuidadores salen con el sol… y un maullido suave a sus espaldas.'], escape: ['HUISTE', 'La puerta principal cede y corres hasta que la casa desaparece tras los árboles. Detrás, en una ventana, dos ojos rojos te observan. No cuidaste a Mishi. Ella no lo olvidará.'] }[kind];
    $('endT').textContent = E[0]; $('endP').textContent = E[1] + `\n\nTiempo: ${Math.round((performance.now() - this.startT) / 60000)} min · Dificultad: ${this.D.name}`; $('end').classList.remove('hidden');
    $('endT').style.color = kind === 'win' ? '#e8d44d' : '#b01818';
  }
}
