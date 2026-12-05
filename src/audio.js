/**
 * Audio: grabaciones reales (voz de Mishi y gritos generados con ElevenLabs, en public/audio)
 * + síntesis procedural como respaldo y para el ambiente.
 */
export class AudioEngine {
  constructor() { this.ctx = null; this.clips = {}; this.fear = 0; this.muted = false; this.vol = 0.9; this._loading = null; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.master = C.createGain(); this.master.gain.value = this.vol;
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp); comp.connect(C.destination);
    // reverb
    const len = C.sampleRate * 2.8, ir = C.createBuffer(2, len, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.rev = C.createConvolver(); this.rev.buffer = ir; this.revG = C.createGain(); this.revG.gain.value = 0.55; this.rev.connect(this.revG); this.revG.connect(this.master);
    // ruido
    const nb = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // distorsión
    const k = 80, curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = ((3 + k) * x * 20 * Math.PI / 180) / (Math.PI + k * Math.abs(x)); }
    this.dist = C.createWaveShaper(); this.dist.curve = curve; this.dist.oversample = '2x';
    this.startAmbient();
  }
  /* ----- helpers ----- */
  noise(loop = false) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; return s; }
  out(pos, wet = 0.3) {
    const C = this.ctx, g = C.createGain();
    if (pos) { const p = C.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.rolloffFactor = 1.4; p.maxDistance = 60; p.positionX.value = pos.x; p.positionY.value = pos.y ?? 1; p.positionZ.value = pos.z; g.connect(p); p.connect(this.master); const w = C.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.rev); }
    else { g.connect(this.master); const w = C.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.rev); }
    return g;
  }
  env(g, t, a, d, v = 1) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  setListener(p, yaw) {
    if (!this.ctx) return; const L = this.ctx.listener, t = this.ctx.currentTime;
    if (L.positionX) { L.positionX.setTargetAtTime(p.x, t, .05); L.positionY.setTargetAtTime(p.y + 1.6, t, .05); L.positionZ.setTargetAtTime(p.z, t, .05); L.forwardX.setTargetAtTime(-Math.sin(yaw), t, .05); L.forwardZ.setTargetAtTime(-Math.cos(yaw), t, .05); L.forwardY.value = 0; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
  }
  /* ----- ambiente ----- */
  startAmbient() {
    const C = this.ctx;
    this.droneG = C.createGain(); this.droneG.gain.value = 0.07; const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
    this.drones = [41, 43.2, 61.5].map(f => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
    lp.connect(this.droneG); this.droneG.connect(this.master);
    const lfo = C.createOscillator(), lg = C.createGain(); lfo.frequency.value = .07; lg.gain.value = 30; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    const w = this.noise(true), wf = C.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 400; wf.Q.value = 1.2; this.windG = C.createGain(); this.windG.gain.value = 0.04;
    w.connect(wf); wf.connect(this.windG); this.windG.connect(this.master); w.start();
    const l2 = C.createOscillator(), l2g = C.createGain(); l2.frequency.value = .11; l2g.gain.value = 250; l2.connect(l2g); l2g.connect(wf.frequency); l2.start();
    this.wind = wf;
  }
  setFear(f) { this.fear = f; if (!this.ctx) return; const t = this.ctx.currentTime; this.droneG.gain.setTargetAtTime(0.06 + f * 0.16, t, .3); this.drones.forEach((o, i) => o.detune.setTargetAtTime(f * (i - 1) * 60, t, .5)); this.windG.gain.setTargetAtTime(0.03 + f * .03, t, .5); }
  /* ----- efectos ----- */
  step(vol = 0.3, pos = null, mat = 'wood') {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, 0.15), n = this.noise(), f = C.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = mat === 'grass' ? 600 : 380 + Math.random() * 120; n.connect(f); f.connect(g); this.env(g, t, .005, .09, vol * 0.7); n.start(t, Math.random(), .15);
    const o = C.createOscillator(); o.frequency.value = 70 + Math.random() * 15; const og = C.createGain(); o.connect(og); og.connect(g); this.env(og, t, .004, .08, vol); o.start(t); o.stop(t + .15);
  }
  beat(v = 0.5) { if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(null, 0); [0, .18].forEach((d, i) => { const o = C.createOscillator(); o.frequency.setValueAtTime(70 - i * 15, t + d); o.frequency.exponentialRampToValueAtTime(35, t + d + .15); const e = C.createGain(); o.connect(e); e.connect(g); this.env(e, t + d, .01, .16, v * (i ? .7 : 1)); o.start(t + d); o.stop(t + d + .25); }); }
  creak(pos, vol = 0.25, dur = 1.1) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .5), o = C.createOscillator(); o.type = 'sawtooth';
    const f0 = 140 + Math.random() * 160; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (1.4 + Math.random()), t + dur * .5); o.frequency.linearRampToValueAtTime(f0 * .8, t + dur);
    const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 6; o.connect(bp); bp.connect(g); this.env(g, t, .08, dur, vol); o.start(t); o.stop(t + dur + .2);
  }
  door(pos, slam = false) { if (slam && this.play('sfx/portazo', pos, { vol: 1, wet: .5 })) return; this.creak(pos, slam ? .15 : .28, slam ? .3 : .9); if (slam) this.thud(pos, 1); }
  bulb(pos) { if (!this.play('sfx/bombilla', pos, { vol: .9, wet: .3 })) this.glass(pos); }
  thud(pos, v = .8) { if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .4), o = C.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(30, t + .35); const n = this.noise(), f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; o.connect(g); n.connect(f); f.connect(g); this.env(g, t, .004, .5, v); o.start(t); o.stop(t + .6); n.start(t, 0, .3); }
  pickup() { if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(null, .4); [660, 990].forEach((f, i) => { const o = C.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const e = C.createGain(); o.connect(e); e.connect(g); this.env(e, t + i * .08, .01, .3, .18); o.start(t + i * .08); o.stop(t + .6); }); }
  click() { if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(null, .05), o = C.createOscillator(); o.type = 'square'; o.frequency.value = 220; o.connect(g); this.env(g, t, .002, .05, .08); o.start(t); o.stop(t + .1); }
  note(freq, vol = .2) { if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(null, .7), o = C.createOscillator(); o.type = 'sine'; o.frequency.value = freq; const o2 = C.createOscillator(); o2.frequency.value = freq * 4; const g2 = C.createGain(); g2.gain.value = .15; o2.connect(g2); g2.connect(g); o.connect(g); this.env(g, t, .005, 1.4, vol); o.start(t); o2.start(t); o.stop(t + 1.6); o2.stop(t + 1.6); }
  sting(v = 1) { if (this.play('sfx/susto', null, { vol: .75 * v, wet: .3 })) return; if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(null, .6); [220, 233, 311, 466].forEach(f => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 2, t); o.frequency.exponentialRampToValueAtTime(f * .9, t + 1.2); o.connect(this.dist); o.start(t); o.stop(t + 1.4); }); const m = C.createGain(); this.dist.connect(m); m.connect(g); this.env(m, t, .01, 1.4, .13 * v); }
  /** maullido: dulce / inquieto / malvado (más grave y roto) */
  meow(pos, phase = 0, vol = .3) {
    if (!this.ctx) return;
    if (phase === 0 && this.play('sfx/maullido', pos, { vol: vol * 2.4, rate: .95 + Math.random() * .15, wet: .3 })) return;
    if (phase === 1 && this.play('sfx/maullido', pos, { vol: vol * 2.4, rate: .72 + Math.random() * .08, wet: .45 })) return;
    if (phase >= 2 && this.play(Math.random() < .5 ? 'sfx/bufido' : 'sfx/grunido', pos, { vol: vol * 2.2, rate: .9 + Math.random() * .15, wet: .5 })) return;
    const C = this.ctx, t = C.currentTime, g = this.out(pos, .35 + phase * .1);
    const base = [620, 520, 300][phase] ?? 240, dur = [.7, .85, 1.3][phase] ?? 1.4;
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base * .8, t); o.frequency.linearRampToValueAtTime(base * 1.35, t + dur * .35); o.frequency.exponentialRampToValueAtTime(base * .55, t + dur);
    const f1 = C.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.setValueAtTime(900, t); f1.frequency.linearRampToValueAtTime(1800, t + dur * .4); f1.frequency.linearRampToValueAtTime(700, t + dur); f1.Q.value = 3;
    o.connect(f1); if (phase >= 1) { const d = C.createWaveShaper(); d.curve = this.dist.curve; f1.connect(d); d.connect(g); } else f1.connect(g);
    if (phase >= 2) { const o2 = C.createOscillator(); o2.type = 'square'; o2.frequency.value = base * .5; const lfo = C.createOscillator(); lfo.frequency.value = 30; const lg = C.createGain(); lg.gain.value = 60; lfo.connect(lg); lg.connect(o2.frequency); o2.connect(g); o2.start(t); lfo.start(t); o2.stop(t + dur); lfo.stop(t + dur); }
    this.env(g, t, .06, dur, vol); o.start(t); o.stop(t + dur + .1);
  }
  growl(pos, vol = .5, dur = 1.6, synth = false) { if (!this.ctx) return; if (!synth && this.play('sfx/grunido', pos, { vol: vol * 1.6, rate: .7 + Math.random() * .1, wet: .5, dur: Math.min(dur + .4, 4.5) })) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .5), o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 48; const lfo = C.createOscillator(); lfo.frequency.value = 22; const lg = C.createGain(); lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency); const d = C.createWaveShaper(); d.curve = this.dist.curve; const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; o.connect(d); d.connect(lp); lp.connect(g); this.env(g, t, .15, dur, vol); o.start(t); lfo.start(t); o.stop(t + dur + .2); lfo.stop(t + dur + .2); }
  roar(pos, vol = 1, shriek = false) {
    if (!this.ctx) return;
    if (this.play(shriek ? 'sfx/chillido' : 'sfx/rugido', pos, { vol: vol * 1.3, rate: .85 + Math.random() * .2, wet: .7 })) return;
    this.growl(pos, vol, 2.6, true); const C = this.ctx, t = C.currentTime, g = this.out(pos, .8), n = this.noise(), f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1500, t + 1); f.frequency.linearRampToValueAtTime(200, t + 2.5); f.Q.value = 2; n.connect(f); f.connect(g); this.env(g, t, .08, 2.4, vol * .6); n.start(t, 0, 2.6); const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(110, t + 2); o.connect(this.dist); const m = C.createGain(); this.dist.connect(m); m.connect(g); this.env(m, t, .05, 2.2, .1); o.start(t); o.stop(t + 2.4); }
  transform(pos) { if (!this.play('sfx/transformacion', pos, { vol: 1.4, wet: .7 })) this.growl(pos, .8, 4); }
  monsterRun(pos) { this.play('sfx/pasos', pos, { vol: 1.1, wet: .4, offset: Math.random() * 6, dur: 2.8 }); }
  whisper(pos, vol = .25) { if (!this.ctx) return; if (this.play('sfx/susurros', pos, { vol: vol * 3, wet: .8, offset: Math.random() * 11, dur: 3.2 })) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .6), n = this.noise(), f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + Math.random() * 1500; f.Q.value = 5; n.connect(f); f.connect(g); const lfo = C.createOscillator(); lfo.frequency.value = 5 + Math.random() * 4; const lg = C.createGain(); lg.gain.value = vol * .6; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); this.env(g, t, .3, 1.8, vol); n.start(t, Math.random(), 2.3); lfo.stop(t + 2.4); }
  scrape(pos, vol = .25) { if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .3), n = this.noise(), f = C.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; n.connect(f); f.connect(g); this.env(g, t, .03, .5, vol); n.start(t, 0, .6); }
  glass(pos) { if (!this.ctx) return; for (let i = 0; i < 6; i++) setTimeout(() => this.note(1800 + Math.random() * 2500, .07), i * 35); }
  /** madera que se desliza (cajón): ruido filtrado con un leve traqueteo */
  slide(pos, vol = .2, dur = .35, up = true) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .25), n = this.noise(), f = C.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(up ? 380 : 620, t); f.frequency.linearRampToValueAtTime(up ? 720 : 360, t + dur); n.connect(f);
    const am = C.createGain(), lfo = C.createOscillator(), lg = C.createGain(); lfo.frequency.value = 26 + Math.random() * 10; lg.gain.value = .45; lfo.connect(lg); lg.connect(am.gain); am.gain.value = .55;
    f.connect(am); am.connect(g); this.env(g, t, .03, dur, vol); n.start(t, Math.random(), dur + .1); lfo.start(t); lfo.stop(t + dur + .1);
  }
  /** muebles: kind = hinge | drawer | lid; what = open | close | shut (golpe al cerrar del todo) */
  furn(kind, what, pos) {
    if (!this.ctx) return; const r = .92 + Math.random() * .16;
    if (what === 'shut') { this.thud(pos, kind === 'lid' ? .32 : kind === 'drawer' ? .16 : .2); return; }
    if (kind === 'drawer') { if (this.play(what === 'open' ? 'sfx/cajon_abre' : 'sfx/cajon_cierra', pos, { vol: .8, rate: r, wet: .2 })) return; this.slide(pos, .22, what === 'open' ? .38 : .26, what === 'open'); return; }
    if (kind === 'lid') { if (what === 'open' && this.play('sfx/tapa', pos, { vol: .85, rate: r, wet: .3 })) return; this.creak(pos, .2, what === 'open' ? .75 : .4); return; }
    if (what === 'open' && this.play('sfx/bisagra', pos, { vol: .7, rate: r, wet: .3 })) return; this.creak(pos, what === 'open' ? .16 : .11, what === 'open' ? .5 : .3);
  }
  /** chillido de rata */
  squeak(pos) {
    if (!this.ctx) return; if (this.play('sfx/rata', pos, { vol: .9, wet: .3 })) return;
    const C = this.ctx, t = C.currentTime, g = this.out(pos, .3);
    for (let i = 0; i < 4; i++) { const o = C.createOscillator(), e = C.createGain(), t0 = t + i * .11 + Math.random() * .04; o.type = 'triangle'; o.frequency.setValueAtTime(2600 + Math.random() * 900, t0); o.frequency.exponentialRampToValueAtTime(3800 + Math.random() * 600, t0 + .05); o.frequency.exponentialRampToValueAtTime(2200, t0 + .09); o.connect(e); e.connect(g); this.env(e, t0, .006, .09, .22); o.start(t0); o.stop(t0 + .12); }
  }
  /* ----- FÍSICAS: golpes, roturas, tomar y lanzar ----- */
  /** Modos resonantes por material: [frecuencias, decaimiento s, filtro del ruido, nivel del ruido] */
  _mat(m) {
    return ({
      ceramic: [[880, 2140, 3520, 5150], .16, 2600, .5], glass: [[2350, 3900, 5600, 7400], .22, 5200, .35],
      metal: [[410, 1130, 1990, 3070, 4210], .9, 3000, .25], tin: [[720, 1810, 2950], .32, 3400, .6],
      wood: [[190, 420, 880], .09, 900, .8], paper: [[120], .05, 450, 1], rubber: [[260], .07, 600, .6]
    })[m] || [[300, 900], .1, 1200, .7];
  }
  /** Golpe de un objeto contra algo. vol 0..1 (según la velocidad); heavy = mueble/silla */
  impact(mat, pos, vol = .5, heavy = false) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime;
    // limita: como mucho 7 golpes cada 120 ms (una lluvia de fragmentos no satura)
    this._imp = (this._imp || []).filter(x => t - x < .12); if (this._imp.length >= 7) return; this._imp.push(t);
    const r = .9 + Math.random() * .2, v = Math.max(.05, Math.min(1, vol));
    const clip = heavy && mat === 'wood' ? 'sfx/silla_cae' : mat === 'ceramic' ? 'sfx/golpe_ceramica' : mat === 'tin' ? 'sfx/lata' : mat === 'metal' && v > .4 ? 'sfx/lata' : null;
    if (clip && this.play(clip, pos, { vol: (heavy ? .9 : .75) * (.35 + v * .75), rate: mat === 'metal' ? r * .72 : r, wet: .3, dur: heavy ? undefined : 1.4 })) return;
    if (mat === 'rubber') { this.squeakToy(pos, v); return; }
    const [modes, dec, nf, nl] = this._mat(mat), g = this.out(pos, .3), d = dec * (heavy ? 1.8 : 1) * (.7 + v * .5);
    g.gain.value = .0001; this.env(g, t, .002, d + .05, (.12 + v * .5) * (heavy ? 1.4 : 1));
    modes.forEach((f, i) => { const o = C.createOscillator(), e = C.createGain(); o.type = 'sine'; o.frequency.value = f * r * (heavy ? .55 : 1) * (1 + (Math.random() - .5) * .03); e.gain.value = 1 / (i + 1.4); o.connect(e); e.connect(g); o.start(t); o.stop(t + d * (1 - i * .12) + .1); });
    const n = this.noise(), f = C.createBiquadFilter(), ng = C.createGain(); f.type = 'bandpass'; f.frequency.value = nf * (heavy ? .5 : 1); f.Q.value = .9; ng.gain.value = nl; n.connect(f); f.connect(ng); ng.connect(g); n.start(t, Math.random() * 2, .05 + (heavy ? .12 : 0));
    if (heavy) this.thud(pos, .3 + v * .6);
  }
  /** patito de goma */
  squeakToy(pos, v = .5) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .2), o = C.createOscillator(), f = C.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(1100, t); o.frequency.linearRampToValueAtTime(1500 + v * 500, t + .07); o.frequency.linearRampToValueAtTime(900, t + .22); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 3; o.connect(f); f.connect(g); this.env(g, t, .01, .22, .12 + v * .2); o.start(t); o.stop(t + .3);
  }
  /** Algo que se rompe en pedazos (cerámica o vidrio) */
  shatter(mat, pos) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, gl = mat === 'glass';
    if (this.play(gl ? 'sfx/rompe_vidrio' : 'sfx/rompe_ceramica', pos, { vol: 1.1, rate: .94 + Math.random() * .12, wet: .45 })) return;
    if (gl && this.play('sfx/bombilla', pos, { vol: 1.1, wet: .45 })) return;
    const g = this.out(pos, .45), n = this.noise(), f = C.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = gl ? 3000 : 1500; n.connect(f); f.connect(g); this.env(g, t, .003, .5, .7); n.start(t, 0, .6);
    this.impact(gl ? 'glass' : 'ceramic', pos, 1);
    for (let i = 0; i < 9; i++) setTimeout(() => this.impact(gl ? 'glass' : 'ceramic', pos, .15 + Math.random() * .3), 40 + i * (30 + Math.random() * 50));
  }
  /** tomar un objeto con la mano */
  grab(mat) {
    if (!this.ctx) return; if (this.play('sfx/recoger', null, { vol: .7, rate: .95 + Math.random() * .1, wet: .1 })) return;
    const C = this.ctx, t = C.currentTime, g = this.out(null, .1), n = this.noise(), f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = .8; n.connect(f); f.connect(g); this.env(g, t, .01, .12, .18); n.start(t, Math.random(), .2);
    setTimeout(() => this.impact(mat, null, .12), 60);
  }
  /** silbido del lanzamiento; k = fuerza 0..1 */
  whoosh(k = .5) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(null, .15), n = this.noise(), f = C.createBiquadFilter(), d = .22 + k * .18;
    f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(1400 + k * 1600, t + d * .45); f.frequency.exponentialRampToValueAtTime(500, t + d); n.connect(f); f.connect(g); this.env(g, t, d * .4, d * .6, .1 + k * .22); n.start(t, Math.random(), d + .1);
  }
  /* ----- GRABACIONES (ElevenLabs) ----- */
  /** Carga en segundo plano todos los clips del manifiesto (voz/*, sfx/*). */
  loadAll() {
    if (this._loading || !this.ctx) return this._loading;
    this._loading = (async () => {
      let man; try { man = await (await fetch('audio/manifest.json')).json(); } catch (e) { return; }
      const keys = [...man.sfx.map(k => 'sfx/' + k), ...Object.keys(man.voz).map(k => 'voz/' + k)];
      const one = async (k) => { try { const r = await fetch(`audio/${k}.mp3`); if (!r.ok) return; const ab = await r.arrayBuffer(); this.clips[k] = await this.ctx.decodeAudioData(ab); } catch (e) { /* sin clip: síntesis */ } };
      // primero lo más importante (gritos, rugidos), luego el resto, 4 en paralelo
      const prio = ['sfx/grito_dolor_h', 'sfx/grito_dolor_m', 'sfx/grito_muerte_h', 'sfx/grito_muerte_m', 'sfx/rugido', 'sfx/maullido', 'sfx/lluvia', 'sfx/trueno'];
      const q = [...prio, ...keys.filter(k => !prio.includes(k))];
      await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await one(q.shift()); }));
      if (this.onLoaded) this.onLoaded();
    })();
    return this._loading;
  }
  has(k) { return !!this.clips[k]; }
  /** Reproduce un clip. o: { vol, rate, wet, offset, dur, lp } */
  play(k, pos = null, o = {}) {
    const b = this.clips[k]; if (!this.ctx || !b) return null;
    const C = this.ctx, t = C.currentTime, s = C.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1;
    const g = this.out(pos, o.wet ?? .35); g.gain.value = o.vol ?? 1;
    if (o.lp) { const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); f.connect(g); } else s.connect(g);
    const off = o.offset ?? 0, dur = o.dur ?? (b.duration - off);
    if (o.dur) { g.gain.setValueAtTime(o.vol ?? 1, t + dur - .25); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
    s.start(t, off, dur + .05); return s;
  }
  /** Grito de un personaje. kind: dolor | muerte | jadeo; voice 0 = hombre, 1 = mujer */
  scream(kind, pos = null, voice = 0, vol = 1) {
    const k = kind === 'jadeo' ? 'sfx/jadeo' : `sfx/grito_${kind}_${voice ? 'm' : 'h'}`;
    if (this.play(k, pos, { vol: kind === 'jadeo' ? vol * .7 : vol, wet: .4, rate: .96 + Math.random() * .08 })) return;
    // respaldo sintetizado
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = this.out(pos, .4), o = C.createOscillator(); o.type = 'sawtooth';
    const f0 = voice ? 620 : 360; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.5, t + .25); o.frequency.exponentialRampToValueAtTime(f0 * .6, t + (kind === 'muerte' ? 1.6 : .7));
    const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.4; o.connect(bp); bp.connect(g); this.env(g, t, .02, kind === 'muerte' ? 1.6 : .7, .35 * vol); o.start(t); o.stop(t + 1.8);
  }
  thunder(dist = 0.5) {
    if (this.play('sfx/trueno', null, { vol: .55 + (1 - dist) * .45, wet: .5, rate: .85 + Math.random() * .3, lp: 900 + (1 - dist) * 6000 })) return;
    this.thud(null, .5); this.growl(null, .2, 3);
  }
  /** Lluvia continua: más fuerte y brillante afuera, apagada adentro. */
  startRain() {
    if (!this.ctx || this.rainSrc || !this.clips['sfx/lluvia']) return;
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.clips['sfx/lluvia']; s.loop = true;
    this.rainF = C.createBiquadFilter(); this.rainF.type = 'lowpass'; this.rainF.frequency.value = 700; this.rainG = C.createGain(); this.rainG.gain.value = 0;
    s.connect(this.rainF); this.rainF.connect(this.rainG); this.rainG.connect(this.master); s.start(); this.rainSrc = s;
  }
  setRain(outdoor) { if (!this.rainG) return; const t = this.ctx.currentTime; this.rainG.gain.setTargetAtTime(outdoor ? .55 : .2, t, .6); this.rainF.frequency.setTargetAtTime(outdoor ? 9000 : 650, t, .6); }
  stopRain() { try { this.rainSrc?.stop(); } catch (e) { } this.rainSrc = null; this.rainG = null; }

  /* ----- VOZ GRAVE DE MISHI ----- */
  /** Habla con voz demoníaca. depth: 0 (inquieta) .. 1 (monstruo) */
  speak(text, pos, depth = 0.5, key = null) {
    if (!this.ctx) return 0; const C = this.ctx, t0 = C.currentTime + .05;
    const clip = key && this.clips['voz/' + key];
    if (clip) {
      // voz real (ElevenLabs), más grave cuanto más enojada; en fase monstruo se suma un coro una octava abajo
      const rate = 1 - depth * .2;
      const out = this.out(pos, .55 + depth * .35); out.gain.value = 1.25;
      const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200 - depth * 2200; lp.connect(out);
      const s = C.createBufferSource(); s.buffer = clip; s.playbackRate.value = rate; s.connect(lp); s.start(t0);
      if (depth > .55) {
        const s2 = C.createBufferSource(); s2.buffer = clip; s2.playbackRate.value = rate * .74; const g2 = C.createGain(); g2.gain.value = .55 * depth;
        const sh = C.createWaveShaper(); sh.curve = this.dist.curve; s2.connect(sh); sh.connect(g2); g2.connect(lp); s2.start(t0 + .03);
      }
      return clip.duration / rate;
    }
    const out = this.out(pos, .9); out.gain.value = 1;
    const sh = C.createWaveShaper(); sh.curve = this.dist.curve; const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; sh.connect(lp); lp.connect(out);
    const V = { a: [700, 1200], e: [500, 1850], i: [300, 2300], o: [450, 900], u: [325, 800], á: [700, 1200], é: [500, 1850], í: [300, 2300], ó: [450, 900], ú: [325, 800] };
    const f0b = 78 - depth * 22;
    const src = C.createOscillator(), sub = C.createOscillator(); src.type = 'sawtooth'; sub.type = 'square'; sub.frequency.value = f0b / 2;
    const vib = C.createOscillator(), vg = C.createGain(); vib.frequency.value = 5.5; vg.gain.value = 3; vib.connect(vg); vg.connect(src.frequency);
    const bands = [0, 1, 2].map(i => { const b = C.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = [7, 10, 12][i]; const bg = C.createGain(); bg.gain.value = [1, .7, .35][i]; b.connect(bg); bg.connect(sh); return b; });
    const sg = C.createGain(); sg.gain.value = 0; src.connect(sg); sub.connect(sg); bands.forEach(b => sg.connect(b));
    const step = 0.14 + (1 - depth) * .02; let t = t0; const chars = text.toLowerCase().replace(/[¿?¡!.,]/g, ' ');
    src.frequency.setValueAtTime(f0b * 1.3, t0);
    for (const ch of chars) {
      if (ch === ' ') { sg.gain.setTargetAtTime(0, t, .03); t += step * 1.1; continue; }
      const v = V[ch];
      if (v) { bands[0].frequency.setTargetAtTime(v[0] * (1 - depth * .15), t, .03); bands[1].frequency.setTargetAtTime(v[1] * (1 - depth * .15), t, .03); bands[2].frequency.setTargetAtTime(2600, t, .03); sg.gain.setTargetAtTime(.5, t, .02); sg.gain.setTargetAtTime(.2, t + step * .7, .03); t += step; }
      else { // consonante: golpe de ruido corto
        const n = this.noise(), nf = C.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 'sfzxjch'.includes(ch) ? 4200 : 900; nf.Q.value = 1.5; const ng = C.createGain(); n.connect(nf); nf.connect(ng); ng.connect(out); this.env(ng, t, .005, .05, .35); n.start(t, Math.random(), .08); sg.gain.setTargetAtTime(.05, t, .01); t += step * .45;
      }
      src.frequency.setTargetAtTime(f0b * (1.15 - (t - t0) * .035), t, .05);
    }
    sg.gain.setTargetAtTime(0, t, .06);
    src.start(t0); sub.start(t0); vib.start(t0); const end = t + .6; src.stop(end); sub.stop(end); vib.stop(end);
    // segunda voz a una octava más grave, ligeramente tardía (coro)
    if (depth > .6) setTimeout(() => this.speak(text, pos, depth - .35), 180);
    return end - t0;
  }
}
