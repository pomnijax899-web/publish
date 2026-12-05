import * as THREE from 'three';
import { Y } from './world.js';
import { clamp, lerp } from './util.js';

const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const POI = [[12, 4, 1], [4, 4, 1], [21, 4, 1], [12, 9, 1], [4.5, 12.5, 1], [11, 13, 1], [16, 12, 1], [23.5, 13, 1], [6, 13, 0], [11, 13, 0], [4, 4, 2], [12, 4, 2], [21, 4, 2], [13, 9, 2], [3, 13, 2], [9.5, 13, 2], [22.4, 12.6, 2], [22.6, 13.4, 3], [14, 25, 1], [14, 40, 1], [6, 30, 1], [24, 22, 1]];
const MON_LINES = ['Sé que estás ahí…', 'Huelo tu miedo…', 'Sal… sal… sal…', 'Mi leche… dame mi leche…', 'Yo era buena… ustedes me cambiaron…', 'No corras… me gusta cuando corren…', 'Te voy a abrazar… con todos mis dientes…'];
const CAT_LINES = ['Ya no quiero ser buena…', 'Algo me duele… dentro…', 'Los veo… aunque apaguen la luz…', 'Cuídenme… o yo los cuidaré a ustedes…', 'La casa… me habla…'];

export function installLoop(Game) {
  const P = Game.prototype;

  P.allPlayers = function () {
    const out = [{ idx: this.myIdx, pos: this.P.pos, hidden: !!this.P.hidden, down: this.P.down, fl: this.P.flashOn, hb: this.P.holding, local: true, yaw: this.P.yaw }];
    for (const [i, r] of this.remote) out.push({ idx: i, pos: r.av.position, hidden: r.hid, down: r.down, fl: r.fl, hb: r.hb, local: false, yaw: r.yaw });
    return out;
  };

  /* ================= FRAME ================= */
  P.frame = function () {
    const now = performance.now(), raw = Math.min((now - this.lastT) / 1000, .25); this.lastT = now;
    if (!this.running || !this.scene) return;
    const dt = Math.min(raw, 0.05);
    // medidor de fps + resolución dinámica: baja la resolución si no llega a ~60 fps, la sube si sobra
    this.ft = this.ft * .92 + raw * .08; this._fpsN++; this._fpsT += raw;
    if (this._fpsT >= 1) { this.fps = Math.round(this._fpsN / this._fpsT); this._fpsN = 0; this._fpsT = 0; if (this.showFps) $('fps').textContent = this.fps + ' fps · ' + Math.round(this.pr * 100) + '%'; }
    if (this.settings.dynres && !this.paused) {
      this.drT += raw;
      if (this.drT > 1.2) {
        this.drT = 0; const max = this.prMax(); let pr = this.pr;
        if (this.ft > 1 / 52 && pr > .5) pr = Math.max(.5, pr - (this.ft > 1 / 35 ? .2 : .1)); else if (this.ft < 1 / 58.5 && pr < max) pr = Math.min(max, pr + .05);
        if (Math.abs(pr - this.pr) > .001) { this.pr = pr; this.R.setPixelRatio(pr); this.R.setSize(innerWidth, innerHeight, false); }
      }
      // calidad automática: en los primeros 90 s, 10 s por debajo de 40 fps con la resolución al mínimo = baja un nivel
      if (this.autoQ && this.S && this.S.time < 90 && !this.loading) {
        if (this.pr <= .501 && this.ft > 1 / 40) this.aqBad = (this.aqBad || 0) + raw; else this.aqBad = Math.max(0, (this.aqBad || 0) - raw * .5);
        if (this.aqBad > 10) { this.aqBad = 0; this.onLowFps?.(); }
      }
    }
    if (!this.paused) {
      this.S.time += dt;
      this.updatePlayer(dt);
      this.updateThrown(dt);
      if (this.isHost || !this.net) { this.updateHost(dt); this.poltergeist(dt); } else this.updateClientCat(dt);
      this.updateRemote(dt);
      this.W.updateDoors(dt);
      this.updateHold(dt); this.ph?.update(dt);
      this.updateLights(dt);
      this.updateFx(dt);
      this.netTick(dt);
      this.mobile.update();
    }
    this.cr.update(dt, this.K.speed, this.K.mood);
    if (this.fx) this.fx.update(dt);
    this.R.render(this.scene, this.cam);
  };
  /** escribe en el HUD solo cuando el valor cambia (evita relayouts) */
  P.bar = function (id, v, col) {
    const c = this.hudC, r = Math.round(v);
    if (c[id] !== r) { c[id] = r; $(id).style.width = r + '%'; }
    if (col && c[id + 'c'] !== col) { c[id + 'c'] = col; $(id).style.background = col; }
  };

  /* ================= JUGADOR ================= */
  P.updatePlayer = function (dt) {
    const p = this.P, k = this.keys, W = this.W;
    const sens = 0.0022 * this.settings.sens;
    if (!this.modalOpen && !this.journalOpen && !p.jump) { p.yaw -= this.look.dx * sens; p.pitch = clamp(p.pitch - this.look.dy * sens, -1.45, 1.45); }
    this._lookDX = this.look.dx; this._lookDY = this.look.dy; this.look.dx = this.look.dy = 0;
    if (p.hidden) { const h = p.hidden; p.yaw = h.yaw + clamp(((p.yaw - h.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI, -0.7, 0.7); p.pitch = clamp(p.pitch, -0.3, 0.3); }
    const down = p.down;
    p.crouch = lerp(p.crouch, (k.KeyC || k.ControlLeft) && !down ? 1 : 0, Math.min(1, dt * 9));
    let sprint = false;
    if (!down && !p.hidden && !this.modalOpen) {
      let mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + this.touch.mx, mz = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0) + this.touch.mz;
      const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
      // estamina: correr cansa; agotado = jadeo (hace ruido) y no puedes correr hasta recuperarte
      const wantRun = (k.ShiftLeft || k.ShiftRight || this.touch.run) && p.crouch < .3 && mz < -.3;
      sprint = wantRun && !p.tired && p.stam > 0;
      const sp = (sprint ? 4.6 : 2.5) * (1 - p.crouch * 0.55) * (p.hp < 2 ? .85 : 1) * (p.tired ? .82 : 1);
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const wx = (mx * c + mz * s) * sp, wz = (-mx * s + mz * c) * sp;
      p.vel.x = lerp(p.vel.x, wx, Math.min(1, dt * 10)); p.vel.z = lerp(p.vel.z, wz, Math.min(1, dt * 10));
      const ox = p.pos.x, oz = p.pos.z;
      p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
      W.collide(p.pos, 0.32, 1.7 - p.crouch * 0.5);
      const moved = Math.hypot(p.pos.x - ox, p.pos.z - oz);
      p.stepD += moved; const stride = sprint ? 1.25 : 1.6 - p.crouch * .4;
      if (p.stepD > stride && moved > 0.001) {
        p.stepD = 0; const v = p.crouch > .5 ? 0.08 : sprint ? 0.85 : 0.3;
        this.audio.step(0.12 + v * 0.4, null, p.pos.z > 16.5 || p.pos.z < 0 ? 'grass' : 'wood'); this.noise(p.pos.x, p.pos.z, this.level(), v);
      }
      p.bob += moved * (sprint ? 2.6 : 2.2);
      if (sprint && moved > .001) p.stam = Math.max(0, p.stam - dt * (this.diff >= 2 ? 19 : 15));
      if (p.stam <= 0 && !p.tired) { p.tired = true; this.audio.scream('jadeo', null, p.voice, .8); this.noise(p.pos.x, p.pos.z, this.level(), .35); this.say('Estás agotado…', 'sys', 1600); }
      // gravedad / suelo
      const g = W.groundAt(p.pos.x, p.pos.z, p.pos.y);
      // al bajar una escalera se sigue pegado a los peldaños (sin saltitos ni "flotar", también con pocos fps)
      const stick = p.grounded && p.vy <= 0 && g > -1e8 && p.pos.y > g && p.pos.y - g < .4 + moved * 1.2;
      if (g > -1e8 && (p.pos.y <= g + 0.06 || stick)) { p.pos.y = stick && p.pos.y > g + .06 ? g : lerp(p.pos.y, g, Math.min(1, dt * 22)); if (Math.abs(p.pos.y - g) < .01) p.pos.y = g; p.vy = 0; p.grounded = true; }
      else { p.grounded = false; p.vy -= 18 * dt; p.pos.y += p.vy * dt; if (g > -1e8 && p.pos.y < g) { p.pos.y = g; if (p.vy < -7) this.noise(p.pos.x, p.pos.z, this.level(), .7); p.vy = 0; p.grounded = true; } }
      if (p.pos.y < -15) { p.pos.set(12, 0, 4); }
    }
    if (!sprint) p.stam = Math.min(100, p.stam + dt * (p.tired ? 9 : 14) * (p.crouch > .5 || p.hidden ? 1.4 : 1));
    if (p.tired && p.stam > 45) p.tired = false;
    // respiración / escondite
    if (p.hidden) {
      p.holding = !!k.Space && p.breath > 0;
      if (p.holding) p.breath -= dt * 14; else { p.breath = Math.min(100, p.breath + dt * 22); }
      if (k.Space && p.breath <= 0 && !p._gasp) { p._gasp = true; this.noise(p.pos.x, p.pos.z, this.level(), .3); this.audio.step(.05); }
      if (p.breath > 25) p._gasp = false;
      this.bar('breathBar', p.breath);
    } else p.holding = false;
    // linterna
    const fl = this.flash; const on = p.flashOn && !p.down && !p.hidden && (p.bat > 0 || !this.D.battery);
    if (this.D.battery && on) p.bat = Math.max(0, p.bat - dt * 0.42);
    const low = this.D.battery && p.bat < 18; const fk = low ? (Math.random() < .12 ? 0 : 1) : 1;
    fl.intensity = on ? (p.uv ? 45 : 120) * fk : 0; this.R.shadowMap.autoUpdate = fl.intensity > 0; // con la linterna apagada no se recalcula su mapa de sombras (cientos de draw calls) fl.color.setHex(p.uv ? 0xb070ff : 0xfff0cc);
    this.bar('batBar', this.D.battery ? p.bat : 100, p.bat < 20 ? '#c33' : '#c9b26a');
    this.bar('stamBar', p.stam, p.tired ? '#c33' : '#7fa7c9');
    // la luz UV aturde al monstruo (2,5 s, recarga 25 s)
    if (on && p.uv && this.monster && !this.ended) {
      const K = this.K, dx = K.pos.x - p.pos.x, dz = K.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
      if (dist < 7.5 && dist > .2 && Math.abs(K.pos.y - p.pos.y) < 2.5 && (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / dist > .9 && this.W.los(p.pos.x, p.pos.z, K.pos.x, K.pos.z, p.pos.y)) {
        this._stunAsk = (this._stunAsk || 0) - dt;
        if (this._stunAsk <= 0) { this._stunAsk = 1; if (this.isHost || !this.net) this.stunMonster(); else this.net.send({ t: 'stun' }); }
      }
    }
    // cámara
    const eye = p.hidden ? 1.3 : (p.down ? 0.35 : 1.62 - p.crouch * 0.55);
    const bob = Math.sin(p.bob) * (p.down ? 0 : 0.035) * (1 - p.crouch * .4);
    // susto: la cámara gira violentamente hacia lo que te atacó y se cierra el plano
    let fovT = 72 + (sprint ? 6 : 0) - p.crouch * 2;
    if (p.jump) {
      const j = p.jump; j.t += dt;
      const dx = j.x - p.pos.x, dz = j.z - p.pos.z, dy = j.y - (p.pos.y + eye);
      const ty = Math.atan2(-dx, -dz), tp = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.2, 1.2), kk = Math.min(1, dt * 16);
      p.yaw += Math.atan2(Math.sin(ty - p.yaw), Math.cos(ty - p.yaw)) * kk; p.pitch += (tp - p.pitch) * kk;
      fovT = j.big ? 50 : 58; if (j.t >= j.dur) p.jump = null;
    }
    p.fov = lerp(p.fov, fovT, Math.min(1, dt * (p.jump ? 14 : 5)));
    if (Math.abs(this.cam.fov - p.fov) > .05) { this.cam.fov = p.fov; this.cam.updateProjectionMatrix(); }
    const sh = (p.shake > 0 ? p.shake : 0) + this.fear * 0.012; p.shake = Math.max(0, p.shake - dt * 2);
    this.cam.position.set(p.pos.x + (Math.random() - .5) * sh * .1, p.pos.y + eye + bob, p.pos.z + (Math.random() - .5) * sh * .1);
    this.cam.rotation.order = 'YXZ'; this.cam.rotation.set(p.pitch + (Math.random() - .5) * sh * .05, p.yaw, p.down ? .6 : Math.sin(p.bob * .5) * .008 + (Math.random() - .5) * sh * .04);
    this.audio.setListener(this.cam.position, p.yaw);
    // interacción
    if (!this.modalOpen) { this.interactT = p.hidden ? null : this.availIds(); }
    const hl = this.ph?.held, hint = hl ? (p.charge > 0 ? `Lanzando ${hl.K.n}… ${'▮'.repeat(1 + Math.floor(p.charge * 6))}` : `<b>[Q]</b> lanzar ${hl.K.n} (mantén = más fuerte) · <b>[E]</b> soltar`) : '';
    this.prompt(p.down ? '<b>Estás herido</b> — espera a que un compañero te levante' : p.hidden ? '<b>[E]</b> salir · <b>[Espacio]</b> contener la respiración' : this.ritualHold ? 'Recitando el ritual… mantén <b>E</b>' : this.interactT ? `<b>[E]</b> ${this.interactT.text}` : hint);
    // revivir
    if (p.revT > 0 && k.KeyE && p.revTarget != null) { p.revT += dt; this.prompt(`Levantando… ${Math.round(p.revT / 2.5 * 100)}%`); if (p.revT >= 2.5) { this.emit({ e: 'revive', idx: p.revTarget }); if (this.net) this.net.send({ t: 'ev', e: 'revive', idx: p.revTarget }); p.revT = 0; } } else if (!k.KeyE) p.revT = 0;
    // ritual
    if (this.ritualHold) {
      if (k.KeyE && this.S.F.ritual) {
        this.S.F.ritualT = (this.S.F.ritualT || 0) + dt; this.rt = (this.rt || 0) + dt; if (this.rt > 1) { this.rt = 0; this.noise(14, 43, 1, .5); }
        if (!this.monster) this.S.anger = Math.max(0, this.S.anger - dt * 4);
        this.say(['Mishi… perdónanos…', 'La casa es tuya… y nuestra…', 'Vuelve a ser la gatita…'][Math.floor(this.S.F.ritualT / 3) % 3], 'sys', 800); this.P.shake = .4;
        if (this.S.F.ritualT >= 9) { this.ritualHold = false; this.emit({ e: 'end', kind: 'win' }); }
      } else { this.ritualHold = false; this.S.F.ritualT = 0; }
    }
    // pelea con puertas del frente → fin "huir"
    const fr = this.W.doors.front; if (fr && fr.open && p.pos.z < 0.5 && !this.ended) this.emit({ e: 'end', kind: 'escape' });
    if (this.S.pet > 0) this.S.pet -= dt;
    // ruido HUD
    this.noiseLvl = (this.noiseLvl || 0) * (1 - dt * 2.2); this.bar('noiseBar', Math.min(100, this.noiseLvl * 100), this.noiseLvl > .6 ? '#d33' : '#c9b26a');
    const ph = this.phase; this.bar('angbar', this.monster ? 100 : this.S.anger, ['#4f4', '#fc3', '#f42', '#b00'][ph]);
    // atravesar puerta principal al estar abierta
  };

  P.updateThrown = function (dt) {
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const t = this.thrown[i]; t.v.y -= 12 * dt; const m = t.m;
      const tmp = m.position.clone().addScaledVector(t.v, dt); const g = this.W.groundAt(tmp.x, tmp.z, m.position.y);
      const before = tmp.clone(); this.W.collide(tmp, .1, .3); if (Math.abs(before.x - tmp.x) + Math.abs(before.z - tmp.z) > .01) { t.v.x *= -.4; t.v.z *= -.4; t.hit = true; }
      if (g > -1e8 && tmp.y < g + .1) { t.v.set(0, 0, 0); tmp.y = g + .1; t.dead = true; }
      m.position.copy(tmp);
      if (t.dead || t.hit) {
        this.bsfx('thud', m.position); this.noise(m.position.x, m.position.z, this.W.levelOfY(m.position.y), .95);
        setTimeout(() => this.scene && this.scene.remove(m), 1500); this.thrown.splice(i, 1);
      }
    }
  };

  /* ================= RED ================= */
  P.netTick = function (dt) {
    if (!this.net) return;
    this.sendT -= dt; this.catT -= dt;
    const p = this.P;
    if (this.sendT <= 0) { this.sendT = 1 / 15; this.net.send({ t: 'p', i: this.myIdx, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, fl: p.flashOn && p.bat > 0, dn: p.down, hid: !!p.hidden, cr: p.crouch, hb: p.holding }); }
    this.phyT -= dt; if (this.isHost && this.phyT <= 0 && this.ph) { this.phyT = .1; const b = this.ph.netState(); if (b.length) this.net.send({ t: 'phy', b }); }
    if (this.isHost && this.catT <= 0) { this.catT = 1 / 12; const K = this.K; this.net.send({ t: 'cat', x: K.pos.x, y: K.pos.y, z: K.pos.z, yaw: K.yaw, a: this.S.anger, tr: this.S.transform, f: K.form, tt: this.S.taskT, sp: K.speed, md: K.mood, st: K.stun }); }
  };
  P.updateClientCat = function (dt) {
    const K = this.K, n = K.net; if (!n) return;
    K.pos.x = lerp(K.pos.x, n.x, Math.min(1, dt * 10)); K.pos.y = lerp(K.pos.y, n.y, Math.min(1, dt * 10)); K.pos.z = lerp(K.pos.z, n.z, Math.min(1, dt * 10));
    let dy = n.yaw - K.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); K.yaw += dy * Math.min(1, dt * 10);
    K.speed = n.sp; K.mood = n.md; K.stun = n.st || 0; this.applyCreatureVisual(n.f);
  };
  P.applyCreatureVisual = function (f) {
    const K = this.K, cr = this.cr, S = this.S;
    if (K.form !== f) { const was = K.form; K.form = f; cr.setForm(f); if (f >= 1 && was < 1) { this.audio.roar(K.pos); this.P.shake = 1.5; this.buzz([200, 80, 200]); } }
    const ph = Math.min(2, S.anger >= 60 ? 2 : S.anger >= 30 ? 1 : 0); if (cr.phase !== ph) cr.setPhase(ph);
    // transformación progresiva (el gato se estira y se rompe, el monstruo brota)
    if (S.transform > 0 && K.form < 1) { cr.setMorph(1 - S.transform / 5.5); if (!this._trFx) { this._trFx = true; this.buzz([60, 40, 60, 40, 300]); } }
    else if (cr.morph > 0 && K.form < 1) { cr.setMorph(0); this._trFx = false; }
    cr.root.position.copy(K.pos); cr.root.rotation.y = K.yaw;
    if (S.transform > 0) { cr.root.position.x += (Math.random() - .5) * .05; cr.root.position.z += (Math.random() - .5) * .05; }
    // aturdido por la luz UV
    if (K.stun > 0 && !(cr.stun > 0)) { this.say('¡La luz violeta la quema! ¡Corre!', 'sys', 2200); this.buzz(60); }
    cr.stun = K.stun || 0;
    // la cabeza del monstruo sigue al jugador más cercano
    if (K.form >= 1) { let best = null, bd = 15; for (const p of this.allPlayers()) { if (p.down || p.hidden) continue; const d = Math.hypot(p.pos.x - K.pos.x, p.pos.z - K.pos.z); if (d < bd) { bd = d; best = p.pos; } } cr.look = best; }
  };
  P.stunMonster = function () {
    const K = this.K; if (!this.monster || K.stun > 0 || K.uvCd > 0 || this.S.transform > 0) return;
    K.stun = 2.5; K.uvCd = 25; K.path = []; this.bsfx('shriek', K.pos);
    if (K.state === 'chase') { K.state = 'search'; K.searchT = 6; K.hideQ = null; }
    if (this.D.battery) this.P.bat = Math.max(0, this.P.bat - 6);
  };
  P.updateRemote = function (dt) {
    for (const [i, r] of this.remote) {
      const av = r.av; av.position.x = lerp(av.position.x, r.tx, Math.min(1, dt * 12)); av.position.y = lerp(av.position.y, r.ty, Math.min(1, dt * 12)); av.position.z = lerp(av.position.z, r.tz, Math.min(1, dt * 12));
      let dy = r.yaw - av.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); av.rotation.y += dy * Math.min(1, dt * 12);
      const mv = Math.hypot(r.tx - av.position.x, r.tz - av.position.z); r.spd = lerp(r.spd || 0, Math.min(6, mv * 8), Math.min(1, dt * 6));
      av.visible = !r.hid; av.userData.beam.visible = r.fl && !r.down; av.userData.animate(dt, r.spd, r.crouch || 0, r.down);
    }
    this.partyT = (this.partyT || 0) - dt;
    if (this.multi && this.partyT <= 0) { this.partyT = .5; const h = this.players.map(p => { const me = p.idx === this.myIdx; const d = me ? this.P.down : this.remote.get(p.idx)?.down; return `<div style="color:${p.color}">${p.name}${me ? ' (tú)' : ''} ${d ? '☠ herido' : ''}</div>`; }).join(''); if (h !== this.hudC.party) { this.hudC.party = h; $('party').innerHTML = h; } }
  };

  /* ================= LUCES ================= */
  P.updateLights = function (dt) {
    this.lampT = (this.lampT || 0) - dt;
    const pp = this.P.pos;
    if (this.lampT <= 0) {
      this.lampT = 0.4;
      // las lámparas que el jugador ve (mismo piso, sin muro de por medio) tienen prioridad: así no se cuela luz a través de las paredes
      const W = this.W, L = W.levelOfY(pp.y + .2), base = Y[L];
      const on = W.lamps.filter(l => l.on).map(l => ({ l, d: Math.hypot(l.pos.x - pp.x, l.pos.z - pp.z) + Math.abs(l.pos.y - (pp.y + 1.5)) * 3 + (W.levelOfY(l.pos.y - 1) !== L ? 6 : W.los(l.pos.x, l.pos.z, pp.x, pp.z, base) ? 0 : 7) })).sort((a, b) => a.d - b.d).slice(0, 4);
      this.pool.forEach((pl, i) => { pl.userData.lamp = on[i]?.l || null; if (on[i]) pl.position.copy(on[i].l.pos); });
      for (const l of this.W.lamps) l.mesh.material.color.setHex(l.on ? 0xffd9a0 : 0x1a1410);
    }
    const lm = this.W.cull(pp.x, pp.y, pp.z); if (this.cam.layers.mask !== lm) { this.cam.layers.mask = lm; if (this.flash) this.flash.shadow.camera.layers.mask = lm; }
    const outF = pp.x < -.3 || pp.x > 26.3 || pp.z < -.3 || pp.z > 16.3, far = outF ? 55 : 30; if (Math.abs(this.cam.far - far) > .5) { this.cam.far = far; this.cam.updateProjectionMatrix(); } // más allá la niebla ya lo tapa todo
    const out = pp.z < -0.3 || pp.z > 16.3; this.amb.intensity = lerp(this.amb.intensity, out ? 1.5 : 0.55, Math.min(1, dt * 2)); this.scene.fog.density = lerp(this.scene.fog.density, out ? 0.05 : 0.085, Math.min(1, dt * 2));
    const flick = this.settings.reduce ? 0 : 1;
    const ph = this.phase, K = this.K;
    this.pool.forEach((pl, i) => {
      const l = pl.userData.lamp; let target = l ? 22 : 0;
      if (l) {
        const dm = Math.hypot(K.pos.x - l.pos.x, K.pos.z - l.pos.z);
        let f = 1; if (ph >= 1) f *= 0.65 + 0.35 * Math.sin(this.S.time * (7 + i * 3)) * Math.sin(this.S.time * 2.3 + i);
        if (ph >= 2 && Math.random() < .03 * flick) f = 0; if (this.monster && dm < 12 && Math.random() < .25 * flick) f *= .1; if (K.flicker > 0) f *= Math.random() < .5 ? 0 : 1;
        target *= f;
      }
      pl.intensity = lerp(pl.intensity, target, Math.min(1, dt * 18));
    });
    if (K.flicker > 0) K.flicker -= dt;
    // decals
    const a = this.S.anger;
    for (const d of this.W.decals) {
      if (d.kind === 'uv') { const vis = this.P.uv && this.P.flashOn; d.mesh.visible = vis; if (vis && d.mesh.position.distanceTo(this.cam.position) < 5) { if (!this.S.F.uv_seen) { this.S.F.uv_seen = true; this.S.journal.push({ title: 'Tinta UV', text: 'En la habitación infantil, la luz violeta revela: 1 – 3 – 5 – 3.' }); this.say('La luz violeta revela números en la pared: 1 3 5 3'); } } }
      else if (d.min > 0) d.mesh.visible = a >= d.min;
    }
  };

  /* ================= FX ================= */
  P.updateFx = function (dt) {
    const K = this.K, S = this.S, ph = this.phase;
    const d = K.pos.distanceTo(this.P.pos) + Math.abs(K.pos.y - this.P.pos.y) * 2;
    let f = (ph >= 3 ? 1 : ph === 2 ? .5 : ph === 1 ? .2 : 0) * clamp(1 - d / 16, 0, 1);
    if (K.state === 'chase' && this.monster) f = Math.max(f, .9);
    if (this.P.down) f = .6; this.fear = lerp(this.fear || 0, f, Math.min(1, dt * 2));
    this.audio.setFear(clamp(this.fear + ph * .08, 0, 1));
    this.beatT -= dt; if (this.fear > .15 && this.beatT <= 0) { this.beatT = lerp(1.1, .38, this.fear); this.audio.beat(.35 + this.fear * .5); if (this.fear > .6) this.buzz(22); }
    const vf = clamp(this.fear, 0, 1);
    if (Math.abs((this._vf ?? -1) - vf) > .04) { this._vf = vf; $('vig').style.background = `radial-gradient(ellipse at center,transparent ${38 - vf * 18}%,rgba(${Math.round(vf * 50)},0,0,${.88 + vf * .1}) 100%)`; if (this.quality >= 2) this.canvas.style.filter = `contrast(${1.12 + vf * .2}) saturate(${.85 - vf * .45})`; }
    // susurros / sustos ambientales
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = (18 + Math.random() * 22) / (1 + ph * .5);
      const pp = this.P.pos, off = new V3((Math.random() - .5) * 8, 1, (Math.random() - .5) * 8).add(pp), r = Math.random();
      if (r < .25) this.audio.whisper(off); else if (r < .45) this.audio.creak(off, .3); else if (r < .62) this.audio.thud(off, .5);
      else if (r < .75 && ph >= 1) this.audio.meow(off.clone().add(new V3(6, 0, 6)), Math.min(ph, 2), .22);
      else if (r < .9) { for (let i = 0; i < 4; i++) setTimeout(() => this.running && this.audio.step(.3, off.clone().add(new V3(0, 3.5, 0))), i * 520); }
      else if (!this.settings.reduce) K.flicker = 1.2;
    }
  };

  /* ================= LATIDO / IA (ANFITRIÓN) ================= */
  P.hear = function (x, z, lvl, v, remote, kind) {
    const K = this.K, S = this.S; if (this.ended) return;
    const Lk = this.W.levelOfY(K.pos.y + .5); let dist = Math.hypot(K.pos.x - x, K.pos.z - z) + Math.abs(Lk - lvl) * 7;
    if (this.monster) {
      const rad = v * 22 * this.D.hear * (kind === 'break' ? 1.4 : 1);
      if (dist < rad && K.state !== 'chase' && K.state !== 'transform') { K.state = 'investigate'; K.target = { x, z, L: lvl }; K.pathT = 0; K.path = []; K.invT = 0; }
      return;
    }
    if (!kind) { if (v > .5 && dist < 14) this.addAnger((v - .4) * (this.phase >= 1 ? 6 : 4) * this.D.angerMul * .5); return; }
    // objetos que caen o se rompen: señuelo. Solo la enoja si le cae encima (a menos de 2 m)
    if (S.transform > 0) return;
    if (dist < 2) { this.addAnger(kind === 'break' ? 4 : 2); this.bsfx('growl', K.pos); K.lure = null; return; }
    if (v < .35 || dist > 18) return;
    const now = S.time; K.lureLog = (K.lureLog || []).filter(t => now - t < 30);
    const n = K.lureLog.length; if (n >= 4) return; // ya no se lo cree
    K.lureLog.push(now);
    const sniff = (4 + Math.random() * 4) / (1 + n * .7) * (kind === 'break' ? 1.3 : 1);
    K.lure = { x, z, L: lvl, sniff, t: 0, until: now + 20 }; K.path = []; K.pathT = 0;
    if (Math.random() < .5) this.bsfx('meow', K.pos);
  };
  P.catSay = function (text, depth, key) { this.speakCat(text, depth, key); if (this.net) this.net.send({ t: 'say', text, depth, key }); };
  P.speakCat = function (text, depth, key) { this.audio.speak(text, this.K.pos.clone().setY(this.K.pos.y + 1), depth, key); this.say(text, 'cat', 3800); };
  P.setPath = function (K, tx, tz, tL) {
    const Lk = this.W.levelOfY(K.pos.y + .5); const p = this.W.path(K.pos.x, K.pos.z, Lk, tx, tz, tL); K.path = p || [];
  };
  P.follow = function (K, speed, dt) {
    while (K.path.length) { const n = K.path[0]; if (Math.hypot(n.x - K.pos.x, n.z - K.pos.z) < 0.28) K.path.shift(); else break; }
    if (!K.path.length) { K.speed = 0; return false; }
    const n = K.path[0], dx = n.x - K.pos.x, dz = n.z - K.pos.z, d = Math.hypot(dx, dz) || 1;
    K.pos.x += dx / d * speed * dt; K.pos.z += dz / d * speed * dt; K.speed = speed;
    const ty = Math.atan2(dx, dz); let dy = ty - K.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); K.yaw += dy * Math.min(1, dt * (this.monster ? 7 : 9));
    const g = this.W.groundAt(K.pos.x, K.pos.z, K.pos.y + .2); if (g > -1e8) K.pos.y = g < K.pos.y ? Math.max(g, K.pos.y - dt * 9) : lerp(K.pos.y, g, Math.min(1, dt * 16));
    return true;
  };
  P.openDoorsNear = function (K) {
    const Lk = this.W.levelOfY(K.pos.y + .5);
    for (const d of Object.values(this.W.doors)) {
      if (d.open || d.lvl !== Lk) continue; const dd = Math.hypot(d.pos.x - K.pos.x, d.pos.z - K.pos.z); if (dd < 1.5) { this.emit({ e: 'door', id: d.id, open: true }); this.bsfx('creak', d.pos); }
    }
  };
  P.moveTo = function (K, tx, tz, tL, speed, dt, every = .5) {
    // en mitad de una escalera (tramo 'via' de un portal) no se recalcula la ruta: si no, da media vuelta en los peldaños
    K.pathT -= dt; if (!K.path[0]?.v && (K.pathT <= 0 || (!K.path.length && K.pathT < .3))) { K.pathT = every; this.setPath(K, tx, tz, tL); }
    this.follow(K, speed, dt); this.openDoorsNear(K);
  };

  P.updateHost = function (dt) {
    const K = this.K, S = this.S, D = this.D, W = this.W; if (this.ended) return;
    K.uvCd = Math.max(0, K.uvCd - dt); if (K.stun > 0) K.stun = Math.max(0, K.stun - dt);
    const t = this.activeTask(), players = this.allPlayers();
    const alive = players.filter(p => !p.down);
    /* ---- enojo ---- */
    if (!this.monster) {
      if (t) S.taskT += dt;
      const des = this.desp(); let rate = 0.015 + (t ? 1.2 * des * des : 0);
      S.anger += rate * D.angerMul * dt; if (!t || des < 0.25) S.anger = Math.max(0, S.anger - 0.28 * dt);
      // luz en los ojos
      for (const p of players) if (p.fl && !p.down) {
        const dx = K.pos.x - p.pos.x, dz = K.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
        if (dist < 8 && dist > .3 && Math.abs(K.pos.y - p.pos.y) < 2) { const fx = p.local ? -Math.sin(this.P.yaw) : -Math.sin(p.yaw), fz = p.local ? -Math.cos(this.P.yaw) : -Math.cos(p.yaw); if ((dx * fx + dz * fz) / dist > .94) { S.anger += 1.1 * D.angerMul * dt; if (!K.glare) { K.glare = true; this.say('Mishi entrecierra los ojos: la luz la molesta.', 'sys', 1800); } } else K.glare = false; }
      }
      // desesperación: frases
      if (t) { const des2 = this.desp(), idx = des2 > .9 ? 3 : des2 > .6 ? 2 : des2 > .3 ? 1 : 0; if (idx > S.said) { S.said = idx; if (S.anger >= 20) { const depth = clamp(.15 + (S.anger - 20) / 90, .15, .75); const li = Math.min(2, idx - 1); this.catSay(t.say[li], depth, `${t.id}_${li}`); K.flicker = .8; } else if (idx > 0) { this.bsfx('meow', K.pos); this.say(`Mishi maúlla con insistencia: quiere ${t.name}.`); } } }
      S.anger = clamp(S.anger, 0, 100);
      if (S.anger >= 99 && S.transform <= 0) { S.transform = 5.5; K.state = 'transform'; this.catSay('Ya… no… soy… ¡BUENA!', 1, 'trans'); this.bsfx('transform', K.pos); }
    }
    if (S.transform > 0) {
      S.transform -= dt; K.speed = 0; K.mood = 1; K.flicker = .5; this.P.shake = Math.max(this.P.shake, .5 * (1 - S.transform / 5.5));
      if (S.transform < 1.2 && !K.roared) { K.roared = true; this.bsfx('roar', K.pos); this.bsfx('sting', K.pos); }
      if (S.transform <= 0) { S.transform = 0; K.form = 0; this.applyCreatureVisual(1); K.state = 'roam'; K.path = []; K.mood = 1; K.huntT = 0; S.anger = 100; this.say('MISHI YA NO ESTÁ. ESCÓNDETE.', 'sys', 3500); }
      this.applyCreatureVisual(K.form); return;
    }
    /* ---- comportamiento ---- */
    if (!this.monster) this.catBehaviour(dt, players, alive); else this.monsterBehaviour(dt, players, alive);
    this.applyCreatureVisual(K.form);
  };

  P.catBehaviour = function (dt, players, alive) {
    const K = this.K, ph = this.phase, S = this.S; K.mood = ph >= 2 ? 1 : 0;
    let near = null, nd = 1e9; for (const p of alive) { const d = Math.hypot(p.pos.x - K.pos.x, p.pos.z - K.pos.z) + Math.abs(p.pos.y - K.pos.y) * 3; if (d < nd) { nd = d; near = p; } }
    K.meowT -= dt; if (K.meowT <= 0) { K.meowT = (ph === 0 ? 14 : ph === 1 ? 9 : 6) + Math.random() * 10; this.bsfx('meow', K.pos); }
    if (ph >= 1) { K.whisperT -= dt; if (K.whisperT <= 0) { K.whisperT = 14 + Math.random() * 14; this.bsfx('whisper', K.pos); if (S.anger >= 45) { K.flicker = .7; } } }
    K.voiceCd -= dt;
    if (S.anger >= 45 && K.voiceCd <= 0) { K.voiceCd = 20 + Math.random() * 20 - ph * 4; const i = Math.floor(Math.random() * CAT_LINES.length); this.catSay(CAT_LINES[i], clamp(.2 + (S.anger - 45) / 100, .2, .75), 'gen_' + i); }
    // curiosa: va a ver qué hizo ruido, lo olfatea y se olvida de ti un rato
    if (K.lure) {
      const lu = K.lure, Lk = this.W.levelOfY(K.pos.y + .5), d = Math.hypot(K.pos.x - lu.x, K.pos.z - lu.z);
      if (S.time > lu.until) K.lure = null;
      else {
        K.state = 'curious';
        if (d > .9 || Lk !== lu.L) { this.moveTo(K, lu.x, lu.z, lu.L, ph >= 2 ? 2.2 : 2.6, dt, .5); if (!K.path.length && K.pathT > .3 && d > 1.5) { const fails = (lu.fail = (lu.fail || 0) + dt); if (fails > 2.5) K.lure = null; } }
        else { K.speed = 0; lu.t += dt; K.yaw += Math.sin(S.time * 3) * dt * .8; if (lu.t >= lu.sniff) { K.lure = null; K.state = 'follow'; } }
        return;
      }
    }
    if (K.state === 'curious') K.state = 'follow';
    if (!near) { K.speed = 0; return; }
    const nl = this.W.levelOfY(near.pos.y + .5);
    if (ph === 0) { // sigue con cariño
      if (nd > 3.2) this.moveTo(K, near.pos.x, near.pos.z, nl, nd > 12 ? 3.6 : 1.9, dt, .6); else { K.speed = 0; const ty = Math.atan2(near.pos.x - K.pos.x, near.pos.z - K.pos.z); K.yaw += Math.atan2(Math.sin(ty - K.yaw), Math.cos(ty - K.yaw)) * Math.min(1, dt * 5); }
    } else if (ph === 1) { // inquieta: mira, se aleja
      K.stareT = (K.stareT || 0) - dt;
      if (nd < 3.5) { const ax = K.pos.x - near.pos.x, az = K.pos.z - near.pos.z, l = Math.hypot(ax, az) || 1; this.moveTo(K, K.pos.x + ax / l * 5, K.pos.z + az / l * 5, this.W.levelOfY(K.pos.y + .5), 1.8, dt, .8); }
      else if (K.stareT <= 0 && nd > 9) { K.stareT = 10 + Math.random() * 8; const poi = POI[Math.floor(Math.random() * POI.length)]; K.tgt = poi; }
      if (K.tgt && K.path.length + (K.tgt ? 1 : 0)) { this.moveTo(K, K.tgt[0], K.tgt[1], K.tgt[2], 1.6, dt, .8); if (Math.hypot(K.pos.x - K.tgt[0], K.pos.z - K.tgt[1]) < 1 && this.W.levelOfY(K.pos.y + .5) === K.tgt[2]) K.tgt = null; }
      else { K.speed = 0; const ty = Math.atan2(near.pos.x - K.pos.x, near.pos.z - K.pos.z); K.yaw += Math.atan2(Math.sin(ty - K.yaw), Math.cos(ty - K.yaw)) * Math.min(1, dt * 4); }
    } else { // malvada: persigue lento y araña
      K.scratchCd -= dt;
      if (nd > 1.2) this.moveTo(K, near.pos.x, near.pos.z, nl, nd < 6 ? 2.4 : 1.7, dt, .4); else { K.speed = 0; }
      if (nd < 1.45 && K.scratchCd <= 0 && !near.hidden && Math.abs(near.pos.y - K.pos.y) < 1.5) { K.scratchCd = 3.2; this.bsfx('growl', K.pos); if (near.local) this.hurt(1, 'cat'); else this.net && this.net.send({ t: 'hit', idx: near.idx, dmg: 1, src: 'cat' }); }
    }
  };

  P.monsterBehaviour = function (dt, players, alive) {
    const K = this.K, D = this.D, W = this.W, S = this.S;
    K.mood = 1; K.huntT = (K.huntT || 0) + dt; K.atkCd = (K.atkCd || 0) - dt; K.voiceCd -= dt;
    if (K.stun > 0) { K.speed = 0; return; } // aturdida por la luz UV
    const Lk = W.levelOfY(K.pos.y + .5);
    // visión
    let seen = null, sd = 1e9;
    for (const p of alive) {
      if (p.hidden) continue; const dx = p.pos.x - K.pos.x, dz = p.pos.z - K.pos.z, dist = Math.hypot(dx, dz), dyv = Math.abs(p.pos.y - K.pos.y);
      if (dyv > 2.4) continue; const range = D.sight + (p.fl ? 7 : 0) - (this.P.crouch > .5 && p.local ? 4 : 0);
      if (dist > range) continue;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - K.yaw), Math.cos(Math.atan2(dx, dz) - K.yaw)));
      if (dist > 3.5 && ang > 1.25) continue; if (!W.los(K.pos.x, K.pos.z, p.pos.x, p.pos.z, K.pos.y)) continue;
      if (dist < sd) { sd = dist; seen = p; }
    }
    if (seen) {
      if (K.state !== 'chase') { this.bsfx(Math.random() < .6 ? 'roar' : 'shriek', K.pos); K.state = 'chase'; K.runT = 0; if (K.voiceCd <= 0) { K.voiceCd = 15; const i = Math.floor(Math.random() * MON_LINES.length); this.catSay(MON_LINES[i], 1, 'caza_' + i); } }
      K.loseT = 0; K.lastSeen = { x: seen.pos.x, z: seen.pos.z, L: W.levelOfY(seen.pos.y + .5) }; K.chasing = seen;
      // un jugador que se esconde a la vista: lo recuerda
    } else if (K.state === 'chase') { K.loseT += dt; if (K.loseT > 3.2) { K.state = 'search'; K.searchT = 14; K.path = []; K.hideQ = null; } }
    const spd = D.chase * (K.state === 'chase' ? 1 : 0.55);
    if (K.state === 'chase') {
      const tgt = K.lastSeen; this.moveTo(K, tgt.x, tgt.z, tgt.L, spd, dt, .3);
      if (seen && sd < 1.3 && K.atkCd <= 0) { K.atkCd = 2.5; this.bsfx('lunge', K.pos); if (seen.local) this.hurt(2, 'mon'); else this.net && this.net.send({ t: 'hit', idx: seen.idx, dmg: 2, src: 'mon' }); K.state = 'search'; K.searchT = 8; K.path = []; }
    } else if (K.state === 'investigate') {
      K.invT = (K.invT || 0) + dt; const tg = K.target; this.moveTo(K, tg.x, tg.z, tg.L, D.chase * .72, dt, .5);
      if ((Math.hypot(K.pos.x - tg.x, K.pos.z - tg.z) < 1.5 && Lk === tg.L) || K.invT > 22) { K.state = 'search'; K.searchT = 12; K.lastSeen = tg; K.path = []; K.hideQ = null; }
    } else if (K.state === 'search') {
      K.searchT -= dt;
      if (!K.hideQ) { const ls = K.lastSeen || { x: K.pos.x, z: K.pos.z }; K.hideQ = W.hides.filter(h => h.lvl === Lk && Math.hypot(h.x - ls.x, h.z - ls.z) < 9 && !(K.checked || []).includes(h.id)).sort((a, b) => Math.hypot(a.x - K.pos.x, a.z - K.pos.z) - Math.hypot(b.x - K.pos.x, b.z - K.pos.z)); K.checked = K.checked || []; }
      const h = K.hideQ[0];
      if (h) { this.moveTo(K, h.pos.x, h.pos.z, h.lvl + 0, D.chase * .6, dt, .5);
        if (Math.hypot(K.pos.x - h.pos.x, K.pos.z - h.pos.z) < 1.6 && Lk === h.lvl) {
          K.inspT = (K.inspT || 0) + dt; K.speed = 0; if (K.inspT === dt) { this.bsfx('scrape', h.pos); this.bsfx('growl', K.pos); this.emit({ e: 'hdoor', id: h.id, m: 'insp' }); }
          if (K.inspT > 2.2) { K.inspT = 0; K.hideQ.shift(); K.checked.push(h.id); h.hp++;
            for (const idx of h.occ.slice()) { const p = players.find(q => q.idx === idx); if (!p) continue; const pFind = h.hp >= 3 && D.hideBreak ? 1 : p.hb ? (D.hideBreak ? .35 : .12) : (D.hideBreak ? .9 : .6);
              if (Math.random() < pFind) { this.bsfx('lunge', K.pos); if (p.local) { this.leaveHide(); this.hurt(2, 'mon'); } else this.net && this.net.send({ t: 'hit', idx, dmg: 2, src: 'mon' }); } }
            setTimeout(() => { if (K.checked.length > 3) K.checked = []; }, 20000); }
        }
      } else { K.speed = 0; if (K.searchT <= 0) { K.state = 'roam'; K.path = []; K.checked = []; } }
      if (K.searchT <= -8) { K.state = 'roam'; K.path = []; }
    } else { // roam
      if ((!K.path.length || K.pathT < 0) && !K.path[0]?.v) { const a = alive[Math.floor(Math.random() * alive.length)]; let poi; if (a && Math.random() < .5) { const L = W.levelOfY(a.pos.y + .5); const c = POI.filter(p => p[2] === L).sort((q, w) => Math.hypot(q[0] - a.pos.x, q[1] - a.pos.z) - Math.hypot(w[0] - a.pos.x, w[1] - a.pos.z)); poi = c[Math.floor(Math.random() * Math.min(3, c.length))] || POI[0]; } else poi = POI[Math.floor(Math.random() * POI.length)]; K.pathT = 1.5; this.setPath(K, poi[0], poi[1], poi[2]); if (!K.path.length) K.pathT = .5; }
      K.pathT -= dt; this.follow(K, D.chase * .5, dt); this.openDoorsNear(K);
      if (K.huntT > 1 && K.voiceCd <= 0 && alive.some(p => Math.hypot(p.pos.x - K.pos.x, p.pos.z - K.pos.z) < 22)) { K.voiceCd = 24 + Math.random() * 16; const i = Math.floor(Math.random() * MON_LINES.length); this.catSay(MON_LINES[i], 1, 'caza_' + i); }
    }
    // gruñidos y pasos pesados
    K.stepT = (K.stepT || 0) - dt; K.runT = (K.runT || 0) - dt;
    if (K.state === 'chase' && K.speed > 2.5) { if (K.runT <= 0) { K.runT = 2.6; this.bsfx('mrun', K.pos); } }
    else if (K.speed > .5 && K.stepT <= 0) { K.stepT = .55 / (K.speed / 2); this.audio.thud(K.pos.clone(), .35 + K.speed * .05); }
    // vibración cuando te persigue de cerca
    if (K.state === 'chase' && K.chasing?.local && Math.hypot(this.P.pos.x - K.pos.x, this.P.pos.z - K.pos.z) < 6) { this._chB = (this._chB || 0) - dt; if (this._chB <= 0) { this._chB = .9; this.buzz(35); } }
  };

  /* ================= POLTERGEIST (anfitrión) ================= */
  P.poltergeist = function (dt) {
    if (this.ended || this.S.transform > 0) return;
    this.poltT -= dt * (1 + this.phase * .45); if (this.poltT > 0) return;
    this.poltT = 38 + Math.random() * 34;
    const ps = this.allPlayers().filter(p => !p.down && !p.hidden), tgt = ps[Math.floor(Math.random() * ps.length)]; if (!tgt) return;
    const W = this.W, L = W.levelOfY(tgt.pos.y + .5), tp = tgt.pos, r = Math.random(), dist = (q) => Math.hypot(q.x - tp.x, q.z - tp.z);
    if (r < .4) { // una puerta se cierra de golpe cerca de ti
      const ds = Object.values(W.doors).filter(d => d.open && d.lvl === L && !d.key && d.id !== 'front' && dist(d.pos) < 9 && dist(d.pos) > 1.8);
      if (ds.length) { const d = ds[Math.floor(Math.random() * ds.length)]; this.emit({ e: 'door', id: d.id, open: false, slam: true }); this.bsfx('slam', d.pos); this.addAnger(.5); return; }
    }
    if (r < .7 && this.phase >= 1 && W.lamps.filter(l => l.broken).length < 4) { // una bombilla revienta (máx. 4 por partida)
      const ls = W.lamps.map((l, i) => ({ l, i })).filter(o => o.l.on && !o.l.broken && W.levelOfY(o.l.pos.y - 1) === L && dist(o.l.pos) < 10);
      if (ls.length > 1) { const o = ls[Math.floor(Math.random() * ls.length)]; this.emit({ e: 'bulb', i: o.i }); this.bsfx('bulb', o.l.pos); this.K.flicker = .6; return; }
    }
    if (r >= .4 && r < .62 && this.ph) { // algo se cae solo de una repisa cerca de ti
      const its = this.ph.items.filter(it => !it.broken && it.held < 0 && it.grab && W.levelOfY(it.body.position.y + .1) === L && it.body.position.y - Y[L] > .5 && dist(it.body.position) > 2 && dist(it.body.position) < 8);
      if (its.length) { const it = its[Math.floor(Math.random() * its.length)], p = it.body.position, d = new V3(tp.x - p.x, 0, tp.z - p.z).normalize(); this.ph.knock(it, d); return; }
    }
    // susurros o golpes justo detrás de ti
    const yaw = tgt.yaw || 0, back = new V3(tp.x + Math.sin(yaw) * 2.5, tp.y + 1.4, tp.z + Math.cos(yaw) * 2.5);
    if (Math.random() < .5) this.bsfx('whisper', back); else { this.bsfx('thud', back.setY(tp.y + 4)); setTimeout(() => this.running && this.bsfx('thud', back), 600); }
  };

  /* ============ DEBUG ============ */
  P.debugApi = function () {
    return {
      tp: (x, y, z) => { this.P.pos.set(x, y, z); },
      give: (id) => this.emit({ e: 'got', id }), anger: (v) => { this.S.anger = v; }, flag: (k, v = true) => this.emit({ e: 'flag', k, v }),
      state: () => ({ anger: this.S.anger, chapter: this.chapter(), phase: this.phase, K: { x: this.K.pos.x, y: this.K.pos.y, z: this.K.pos.z, st: this.K.state, form: this.K.form }, P: { x: this.P.pos.x, y: this.P.pos.y, z: this.P.pos.z }, done: this.S.done, inv: [...this.S.inv] }),
    };
  };
}
