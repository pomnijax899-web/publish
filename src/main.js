import { Game } from './game.js';
import { installLoop } from './loop.js';
import { Net, COLORS } from './net.js';

installLoop(Game);
const $ = (id) => document.getElementById(id);
const game = new Game($('c'));
window.__G = game;
let net = null;

const show = (id) => { for (const s of ['menu', 'mp', 'how', 'set', 'pause', 'end']) $(s).classList.toggle('hidden', s !== id); };
const saved = JSON.parse(localStorage.getItem('ashgrove') || '{}');
if (saved.name) $('pname').value = saved.name;
if (saved.diff != null) $('diff').value = saved.diff;
for (const [k, id] of [['vol', 'sVol'], ['sens', 'sSens'], ['quality', 'sQual']]) if (saved[k] != null) $(id).value = saved[k];
$('sFlash').checked = !!saved.reduce; $('sSubs').checked = saved.subs !== false;
function applySet() {
  const s = { vol: +$('sVol').value, sens: +$('sSens').value, quality: +$('sQual').value, reduce: $('sFlash').checked, subs: $('sSubs').checked };
  game.applySettings(s); localStorage.setItem('ashgrove', JSON.stringify({ ...saved, ...s, name: $('pname').value, diff: $('diff').value }));
}
['sVol', 'sSens', 'sQual', 'sFlash', 'sSubs'].forEach(id => $(id).addEventListener('input', applySet)); applySet();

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
