import Peer from 'peerjs';

const PREFIX = 'ashgrove-mishi-';
export const COLORS = ['#e8d44d', '#4dc3e8', '#e84d6f', '#6fe84d', '#c04de8', '#e8964d', '#4de8c0', '#e8e8e8'];

/** Red en estrella: el anfitrión (idx 0) es autoritativo y retransmite. */
export class Net {
  constructor() { this.peer = null; this.conns = new Map(); this.isHost = false; this.hostConn = null; this.idx = 0; this.players = []; this.started = false; this.on = {}; }
  static code() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }

  host(code, name) {
    this.isHost = true; this.code = code; this.idx = 0; this.players = [{ idx: 0, name, color: COLORS[0] }];
    return new Promise((res, rej) => {
      this.peer = new Peer(PREFIX + code);
      this.peer.on('open', () => res(code));
      this.peer.on('error', (e) => rej(e));
      this.peer.on('connection', (c) => {
        c.on('data', (m) => this._hostRecv(c, m));
        c.on('close', () => this._drop(c));
        c.on('error', () => this._drop(c));
      });
    });
  }
  join(code, name) {
    this.isHost = false; this.code = code;
    return new Promise((res, rej) => {
      this.peer = new Peer();
      const to = setTimeout(() => rej(new Error('Tiempo agotado: ¿código correcto?')), 12000);
      this.peer.on('error', (e) => { clearTimeout(to); rej(e); });
      this.peer.on('open', () => {
        const c = this.peer.connect(PREFIX + code, { reliable: true }); this.hostConn = c;
        c.on('open', () => { clearTimeout(to); c.send({ t: 'hello', name }); res(); });
        c.on('data', (m) => this._clientRecv(m));
        c.on('close', () => this.on.hostLeft && this.on.hostLeft());
      });
    });
  }
  _hostRecv(c, m) {
    if (m.t === 'hello') {
      if (this.started || this.players.length >= 8) { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return; }
      let idx = 1; while (this.players.some(p => p.idx === idx)) idx++;
      c.peerIdx = idx; this.conns.set(idx, c);
      this.players.push({ idx, name: (m.name || 'Jugador').slice(0, 14), color: COLORS[idx % 8] });
      c.send({ t: 'welcome', idx }); this._lobby();
    } else {
      m.from = c.peerIdx;
      if (m.t === 'p' || m.t === 'ev') this.sendAll(m, c.peerIdx);   // retransmitir
      this.on.msg && this.on.msg(m, c.peerIdx);
    }
  }
  _clientRecv(m) {
    if (m.t === 'welcome') this.idx = m.idx;
    else if (m.t === 'lobby') { this.players = m.players; this.on.lobby && this.on.lobby(this.players); }
    else if (m.t === 'full') this.on.full && this.on.full();
    else this.on.msg && this.on.msg(m, 0);
  }
  _lobby() { this.sendAll({ t: 'lobby', players: this.players }); this.on.lobby && this.on.lobby(this.players); }
  _drop(c) {
    if (c.peerIdx == null) return; this.conns.delete(c.peerIdx);
    this.players = this.players.filter(p => p.idx !== c.peerIdx);
    this.on.leave && this.on.leave(c.peerIdx); if (!this.started) this._lobby(); else this.sendAll({ t: 'left', idx: c.peerIdx });
  }
  sendAll(m, except = -1) { for (const [i, c] of this.conns) if (i !== except && c.open) c.send(m); }
  send(m) { if (this.isHost) this.sendAll(m); else if (this.hostConn && this.hostConn.open) this.hostConn.send(m); }
  close() { try { this.peer && this.peer.destroy(); } catch (e) { /* */ } this.peer = null; this.conns.clear(); }
}
