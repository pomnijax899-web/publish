import { Game } from './game.js';
import { installLoop } from './loop.js';
import { Net, COLORS } from './net.js';
import { toggleFullscreen, isNative, gpuTier } from './mobile.js';
import { Assets } from './assets.js';

installLoop(Game);
const $ = (id) => document.getElementById(id);
const game = new Game($('c'));
window.__G = game;
let net = null;

const show = (id) => { for (const s of ['menu', 'mp', 'how', 'set', 'pause', 'end']) $(s).classList.toggle('hidden', s !== id); };
const saved = JSON.parse(localStorage.getItem('ashgrove') || '{}');
if (saved.name) $('pname').value = saved.name;
if (saved.diff != null) $('diff').value = saved.diff;
// calidad automática la primera vez: en móvil según la GPU (un POCO X7 Pro con Mali-G720 va en Alta), en PC Media.
// Los ajustes de antes (v2) se vuelven a detectar una vez; después se respeta lo que elijas.
const gpu = gpuTier(game.R);
if (saved.quality == null || (saved.v !== 3 && game.mobile.isTouch)) {
  saved.quality = game.mobile.isTouch ? gpu.tier : 1; saved.auto = true;
  if (game.mobile.isTouch) saved.dynres = true;
}
saved.v = 3;
{ const el = $('qAuto'); if (el) el.textContent = gpu.name ? `GPU: ${gpu.name.replace(/\(TM\)|ANGLE \(|\)$/g, '').slice(0, 60)}${saved.auto ? ' · calidad elegida automáticamente' : ''}` : ''; }
for (const [k, id] of [['vol', 'sVol'], ['sens', 'sSens'], ['quality', 'sQual']]) if (saved[k] != null) $(id).value = saved[k];
$('sFlash').checked = !!saved.reduce; $('sSubs').checked = saved.subs !== false;
$('sDyn').checked = saved.dynres !== false; $('sVib').checked = saved.vibrate !== false; $('sFps').checked = !!saved.fps;
function applySet() {
  const s = { vol: +$('sVol').value, sens: +$('sSens').value, quality: +$('sQual').value, reduce: $('sFlash').checked, subs: $('sSubs').checked, dynres: $('sDyn').checked, vibrate: $('sVib').checked, fps: $('sFps').checked };
  game.applySettings(s); game.showFps = s.fps; $('fps').textContent = ''; game.autoQ = !!saved.auto;
  document.body.classList.toggle('lq', s.quality === 0);
  localStorage.setItem('ashgrove', JSON.stringify({ ...saved, ...s, name: $('pname').value, diff: $('diff').value }));
  if (!game.running && !game.loading) preload(s.quality);
}
/** precarga en el menú los modelos y texturas de la calidad elegida, para que la partida empiece al instante */
function preload(q) { Assets.load(q, game.R).catch(() => {}); }
Assets.listeners.add((p) => { const el = $('preload'); if (el) el.textContent = p < 1 ? `Preparando la casa… ${Math.round(p * 100)}%` : ''; });
['sVol', 'sSens', 'sQual', 'sFlash', 'sSubs', 'sDyn', 'sVib', 'sFps'].forEach(id => $(id).addEventListener('input', applySet));
$('sQual').addEventListener('input', () => { saved.auto = false; applySet(); }); // elegida a mano: ya no se ajusta sola
applySet();
// respaldo: si con la resolución dinámica al mínimo sigue por debajo de 40 fps, baja un nivel de calidad
game.onLowFps = () => {
  const q = +$('sQual').value; if (q <= 0) return;
  $('sQual').value = q - 1; applySet(); game.say(`Calidad ajustada a ${['Baja', 'Media'][q - 1]} para que vaya más fluido.`, 'sys', 4000);
};

// grano de película: una textura de ruido generada una sola vez
{ const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), d = x.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); $('grain').style.backgroundImage = `url(${c.toDataURL()})`; }

// pantalla completa / descarga de la APK (dentro de la app Android no hacen falta)
const fsOk = !isNative() && (document.fullscreenEnabled || document.webkitFullscreenEnabled);
for (const id of ['bFs', 'bFs2']) { $(id).classList.toggle('hidden', !fsOk); $(id).onclick = () => toggleFullscreen(); }
if (isNative()) $('bApk').classList.add('hidden');

const mkSeed = () => (Math.random() * 1e9) | 0;
$('bSolo').onclick = () => { applySet(); game.start({ seed: mkSeed(), diff: +$('diff').value, myIdx: 0, isHost: true, net: null, players: [{ idx: 0, name: 'Tú', color: COLORS[0] }] }); };
$('bMulti').onclick = () => { show('mp'); $('mpChoose').classList.remove('hidden'); $('lobby').classList.add('hidden'); $('mpmsg').textContent = ''; };
$('bBackMp').onclick = () => { if (net) { net.close(); net = null; } show('menu'); };
$('bHow').onclick = () => show('how'); $('bHowBack').onclick = () => show('menu');
$('bSet').onclick = () => show('set'); $('bSetBack').onclick = () => { applySet(); show('menu'); };
$('bResume').onclick = () => game.setPause(false);
$('bQuit').onclick = () => quit();
$('bEnd').onclick = () => quit();
function quit() { game.ended = false; game.stop(); game.paused = false; if (net) { net.close(); net = null; } show('menu'); }

function wireNet(n) {
  n.on.lobby = (pl) => {
    $('players').innerHTML = pl.map(p => `<div style="border-color:${p.color}">${p.name}${p.idx === 0 ? ' 👑' : ''}${p.idx === n.idx ? ' (tú)' : ''}</div>`).join('');
    $('waitmsg').textContent = n.isHost ? `${pl.length}/8 jugadores. Puedes empezar cuando quieras.` : 'Esperando al anfitrión…';
  };
  n.on.msg = (m, from) => {
    if (m.t === 'start') { n.started = true; startMulti(m); }
    else game.onNet(m);
  };
  n.on.hostLeft = () => { if (game.running) game.finish('dead'); else { $('mpmsg').textContent = 'El anfitrión cerró la sala.'; } };
  n.on.leave = (idx) => { const r = game.remote?.get(idx); if (r && game.running) { game.scene.remove(r.av); game.remote.delete(idx); game.say(`${r.name} se desconectó.`); game.players = game.players.filter(p => p.idx !== idx); } };
  n.on.full = () => { $('mpmsg').textContent = 'La sala está llena o ya empezó.'; };
}
function startMulti(m) {
  applySet();
  game.start({ seed: m.seed, diff: m.diff, myIdx: net.idx, isHost: net.isHost, net, players: net.players });
}
const pname = () => ($('pname').value || 'Jugador').trim().slice(0, 14);
$('bCreate').onclick = async () => {
  net = new Net(); wireNet(net); $('mpmsg').textContent = 'Creando sala…';
  try { const code = Net.code(); await net.host(code, pname()); $('mpChoose').classList.add('hidden'); $('lobby').classList.remove('hidden'); $('code').textContent = code; $('bStart').classList.remove('hidden'); net.on.lobby(net.players); $('mpmsg').textContent = ''; }
  catch (e) { $('mpmsg').textContent = 'No se pudo crear la sala: ' + (e.type || e.message); net = null; }
};
$('bJoin').onclick = async () => {
  const code = $('jcode').value.trim().toUpperCase(); if (code.length !== 5) { $('mpmsg').textContent = 'El código tiene 5 caracteres.'; return; }
  net = new Net(); wireNet(net); $('mpmsg').textContent = 'Conectando…';
  try { await net.join(code, pname()); $('mpChoose').classList.add('hidden'); $('lobby').classList.remove('hidden'); $('code').textContent = code; $('bStart').classList.add('hidden'); $('mpmsg').textContent = ''; }
  catch (e) { $('mpmsg').textContent = 'No se pudo unir: ' + (e.type || e.message); net = null; }
};
$('bStart').onclick = () => {
  if (!net || !net.isHost) return; net.started = true;
  const m = { t: 'start', seed: mkSeed(), diff: +$('diff').value };
  net.sendAll(m); startMulti(m);
};
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !location.hostname.includes('localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
