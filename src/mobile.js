/**
 * Controles táctiles y pantalla completa.
 * - Joystick dinámico: aparece donde apoyas el pulgar izquierdo; empujarlo al tope = correr.
 * - Mitad derecha: arrastra para mirar.
 * - Botones de acción con la acción disponible (interactuar muestra qué vas a hacer).
 * - Pantalla completa + orientación horizontal al jugar (en la APK lo hace Android).
 */
const $ = (id) => document.getElementById(id);
const IC = {
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V13M17 11a1.5 1.5 0 0 1 3 0v3a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.4L4 14a1.5 1.5 0 0 1 2.6-1.5L8 15"/>',
  crouch: '<path d="M6 6l6 6 6-6M6 12l6 6 6-6"/>',
  light: '<path d="M7 3h10l-2 6H9zM9 9h6v12H9zM12 13v3"/>',
  throw: '<circle cx="8" cy="16" r="4"/><path d="M12 12l7-7M14 5h5v5"/>',
  band: '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-35 12 12)"/><rect x="8.5" y="9.2" width="7" height="5.6" rx="1" transform="rotate(-35 12 12)"/><circle cx="11" cy="11.4" r=".5"/><circle cx="13" cy="12.6" r=".5"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM8 4v13a3 3 0 0 0-3 3"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  breath: '<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h8"/>',
  run: '<circle cx="14" cy="4" r="2"/><path d="M6 21l3-6 3 2v4M8 11l3-4 4 3 3 1M11 7l1 6"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

export const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

export function toggleFullscreen(force) {
  const d = document, el = d.documentElement, on = !!(d.fullscreenElement || d.webkitFullscreenElement);
  if (force === undefined ? !on : force && !on) {
    const r = el.requestFullscreen || el.webkitRequestFullscreen;
    if (r) { try { const p = r.call(el, { navigationUI: 'hide' }); if (p && p.then) p.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch (e) { } }
  } else if (force === undefined && on) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
}

/**
 * Nivel de la GPU del móvil por su nombre (WEBGL_debug_renderer_info):
 * 2 = Alta (Adreno 730+, Mali-G710+/Immortalis, Xclipse, Apple), 1 = Media (Adreno 640–72x, Mali-G57…G6xx), 0 = Baja.
 */
export function gpuTier(R) {
  let name = window.__gpuName || '';
  if (!name) try { const gl = R.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) { }
  const s = name.toLowerCase(); let tier = 0;
  const ad = /adreno\D*(\d{3})/.exec(s), ma = /mali-?\s?g(\d{2,3})/.exec(s);
  if (/immortalis|xclipse|apple|maleoon/.test(s)) tier = 2;
  else if (ad) { const n = +ad[1]; tier = n >= 730 ? 2 : n >= 640 ? 1 : 0; }
  else if (ma) { const n = +ma[1]; tier = n >= 710 ? 2 : n >= 57 ? 1 : 0; }
  return { name, tier };
}

export class Mobile {
  constructor(game) {
    this.g = game; game.touchMode = false;
    this.isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && !matchMedia('(pointer: fine)').matches;
    this.joy = { id: null, ox: 0, oy: 0 }; this.lookId = null; this.lx = 0; this.ly = 0; this.crouch = false;
    if (this.isTouch) document.body.classList.add('touch');
    // un toque en un dispositivo "de escritorio" con pantalla táctil también activa los controles
    addEventListener('touchstart', () => { if (!this.isTouch) { this.isTouch = true; document.body.classList.add('touch'); if (game.running) this.onStart(); } }, { passive: true });
    this.build();
  }
  build() {
    const root = this.root = $('touch'), g = this.g;
    root.innerHTML = `<div id="joy"><i></i></div>
      <button class="tb big" id="tInt">${svg('hand')}<small></small></button>
      <button class="tb" id="tCrouch">${svg('crouch')}</button>
      <button class="tb" id="tLight">${svg('light')}</button>
      <button class="tb uv hidden" id="tUV">UV</button>
      <button class="tb" id="tThrow">${svg('throw')}<em></em></button>
      <button class="tb band hidden" id="tBand">${svg('band')}<em></em></button>
      <button class="tb" id="tRun">${svg('run')}</button>
      <button class="tb hidden" id="tBreath">${svg('breath')}<small>Contener</small></button>
      <div id="tTop"><button class="tb sm" id="tBook">${svg('book')}</button><button class="tb sm" id="tPause">${svg('pause')}</button></div>`;
    this.joyEl = $('joy'); this.knob = this.joyEl.firstChild;
    const btn = (id, down, up) => {
      const b = $(id);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('press'); down && down(); }, { passive: false });
      const end = (e) => { e.preventDefault(); e.stopPropagation(); b.classList.remove('press'); up && up(); };
      b.addEventListener('touchend', end, { passive: false }); b.addEventListener('touchcancel', end, { passive: false });
      return b;
    };
    this.bInt = btn('tInt', () => { g.keys.KeyE = true; g.interact(); }, () => { g.keys.KeyE = false; g.P && (g.P.revT = 0); });
    this.bIntL = this.bInt.querySelector('small');
    this.bCrouch = btn('tCrouch', () => { this.crouch = !this.crouch; g.keys.KeyC = this.crouch; if (this.crouch) this.run = false; });
    this.bLight = btn('tLight', () => { if (!g.P || g.P.down) return; g.P.flashOn = !(g.P.flashOn && !g.P.uv); g.P.uv = false; g.audio.click(); });
    this.bUV = btn('tUV', () => { if (!g.P) return; g.P.uv = !g.P.uv; g.P.flashOn = true; g.audio.click(); });
    this.bThrow = btn('tThrow', () => g.qDown(), () => g.qUp()); this.bThrowN = this.bThrow.querySelector('em');
    this.bBand = btn('tBand', () => g.useBandage()); this.bBandN = this.bBand.querySelector('em');
    this.bRun = btn('tRun', () => { this.run = !this.run; if (this.run) { this.crouch = false; g.keys.KeyC = false; } });
    this.bBreath = btn('tBreath', () => { g.keys.Space = true; }, () => { g.keys.Space = false; });
    btn('tBook', () => g.toggleJournal());
    btn('tPause', () => g.setPause(true));
    // joystick y mirada
    const opt = { passive: false };
    root.addEventListener('touchstart', (e) => this.tStart(e), opt);
    root.addEventListener('touchmove', (e) => this.tMove(e), opt);
    root.addEventListener('touchend', (e) => this.tEnd(e), opt);
    root.addEventListener('touchcancel', (e) => this.tEnd(e), opt);
    // cerrar notas/diario tocando fuera o con la ✕
    $('modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.id === 'mclose') g.closeModal(); });
    $('journal').addEventListener('click', (e) => { if (g.journalOpen && (e.target.id === 'journal' || e.target.id === 'jclose')) g.toggleJournal(); });
  }
  R() { return Math.max(44, Math.min(70, innerHeight * .13)); }
  tStart(e) {
    e.preventDefault(); const g = this.g; if (!g.running || g.paused) return;
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * .42 && this.joy.id === null) {
        this.joy.id = t.identifier; this.joy.ox = t.clientX; this.joy.oy = t.clientY;
        this.joyEl.classList.add('on'); this.joyEl.style.left = t.clientX + 'px'; this.joyEl.style.top = t.clientY + 'px'; this.knob.style.transform = 'translate(-50%,-50%)';
      } else if (this.lookId === null) { this.lookId = t.identifier; this.lx = t.clientX; this.ly = t.clientY; }
    }
  }
  tMove(e) {
    e.preventDefault(); const g = this.g;
    for (const t of e.changedTouches) {
      if (t.identifier === this.joy.id) {
        const R = this.R(); let dx = t.clientX - this.joy.ox, dy = t.clientY - this.joy.oy; const m = Math.hypot(dx, dy);
        if (m > R) { // el joystick sigue al pulgar si se pasa del borde
          this.joy.ox += dx / m * (m - R); this.joy.oy += dy / m * (m - R); dx = dx / m * R; dy = dy / m * R;
          this.joyEl.style.left = this.joy.ox + 'px'; this.joyEl.style.top = this.joy.oy + 'px';
        }
        this.knob.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
        g.touch.mx = dx / R; g.touch.mz = dy / R; this.push = Math.hypot(dx, dy) / R;
      } else if (t.identifier === this.lookId) {
        const k = 2.5; g.look.dx += (t.clientX - this.lx) * k; g.look.dy += (t.clientY - this.ly) * k; this.lx = t.clientX; this.ly = t.clientY;
      }
    }
  }
  tEnd(e) {
    e.preventDefault(); const g = this.g;
    for (const t of e.changedTouches) {
      if (t.identifier === this.joy.id) { this.joy.id = null; g.touch.mx = g.touch.mz = 0; this.push = 0; this.joyEl.classList.remove('on'); this.joyEl.style.left = ''; this.joyEl.style.top = ''; this.knob.style.transform = 'translate(-50%,-50%)'; }
      else if (t.identifier === this.lookId) this.lookId = null;
    }
  }
  /** se llama al empezar una partida (desde un toque/clic del jugador) */
  onStart() {
    const g = this.g; g.touchMode = this.isTouch;
    document.body.classList.add('playing');
    this.root.style.display = this.isTouch ? 'block' : 'none';
    this.crouch = false; this.run = false; this.push = 0; this.joy.id = null; this.lookId = null; g.touch.mx = g.touch.mz = 0; g.touch.run = false;
    this.cache = {};
    if (this.isTouch && !isNative()) toggleFullscreen(true);
  }
  onStop() { document.body.classList.remove('playing'); if (this.root) this.root.style.display = 'none'; const g = this.g; g.touch.mx = g.touch.mz = 0; g.touch.run = false; }
  /** refresca el estado de los botones (solo toca el DOM si algo cambió) */
  update() {
    const g = this.g; if (!g.touchMode || !g.P) return;
    const P = g.P, c = this.cache || (this.cache = {});
    g.touch.run = this.run || this.push > .92;
    const set = (k, v, f) => { if (c[k] !== v) { c[k] = v; f(v); } };
    const held = g.ph?.held, it = P.down ? '' : P.hidden ? 'Salir' : g.ritualHold ? 'Mantén' : g.interactT ? g.interactT.text : held ? 'Soltar' : '';
    set('it', it, (v) => { this.bIntL.textContent = v; this.bInt.classList.toggle('on', !!v); });
    set('hid', !!P.hidden, (v) => { this.bBreath.classList.toggle('hidden', !v); ['bCrouch', 'bThrow', 'bRun'].forEach(b => this[b].classList.toggle('hidden', v)); });
    set('uvHas', g.S.inv.has('linterna_uv'), (v) => this.bUV.classList.toggle('hidden', !v));
    set('fl', P.flashOn && !P.uv, (v) => this.bLight.classList.toggle('on', v));
    set('uv', !!P.uv, (v) => this.bUV.classList.toggle('on', v));
    set('cr', this.crouch, (v) => this.bCrouch.classList.toggle('on', v));
    set('run', g.touch.run, (v) => this.bRun.classList.toggle('on', v));
    set('tired', !!P.tired, (v) => this.bRun.classList.toggle('tired', v));
    set('band', P.hp < 2 && g.S.vendas > 0 && !P.hidden && !P.down ? g.S.vendas : 0, (v) => { this.bBand.classList.toggle('hidden', !v); this.bBandN.textContent = v; });
    set('thr', held ? 'H' + held.i : g.S.throwables, (v) => { const h = typeof v === 'string'; this.bThrowN.textContent = h ? '' : v; this.bThrow.classList.toggle('off', !h && v <= 0); this.bThrow.classList.toggle('held', h); });
    set('chg', held && P.charge > 0 ? Math.round(P.charge * 10) : 0, (v) => this.bThrow.style.setProperty('--chg', v / 10));
  }
}
