// Room networking for 2–6 players.
//  Online: PeerJS (WebRTC, peer-to-peer). The first player to open a room claims its id and becomes the hub;
//          the others connect to the hub, which relays messages. If the hub leaves, another player takes over.
//  Offline fallback: BroadcastChannel (tabs on the same device) so the game can still be tested without internet.
// Friends: each online player also listens on a presence id so friends can send room invites.
const PREFIX = 'maaya-v1-';
export const MAX_PLAYERS = 6;

export class RoomNet {
  constructor(me) {
    this.me = me; this.on = {}; this.code = null; this.mode = 'off';
    this.peer = null; this.conns = new Map(); this.hubConn = null; this.isHub = false; this.ch = null; this.closing = false;
  }
  emit(m) { if (!m || m.from === this.me.id) return; if (m.to && m.to !== this.me.id) return; const f = this.on[m.t]; if (f) f(m); }

  async open(code) {
    this.close(); this.closing = false; this.code = code;
    if (window.peerjs && navigator.onLine !== false) {
      try { await this.openPeer(code); this.mode = 'online'; return this.mode; } catch (e) { console.warn('online rooms unavailable:', e.message); this.killPeer(); }
    }
    this.ch = new BroadcastChannel('maaya-room-' + code);
    this.ch.onmessage = (e) => this.emit(e.data);
    this.mode = 'local'; return this.mode;
  }

  openPeer(code) {
    const P = window.peerjs.Peer;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 8000);
      const asHub = () => {
        const peer = this.peer = new P(PREFIX + code.toLowerCase(), { debug: 0 });
        peer.on('open', () => { clearTimeout(timer); this.isHub = true; resolve(); });
        peer.on('connection', (c) => this.hubAccept(c));
        peer.on('error', (err) => {
          if (err.type === 'unavailable-id') { peer.destroy(); asGuest(); }
          else if (!this.isHub) { clearTimeout(timer); reject(err); }
        });
        peer.on('disconnected', () => { if (!this.closing) try { peer.reconnect(); } catch {} });
      };
      const asGuest = () => {
        const peer = this.peer = new P({ debug: 0 });
        peer.on('open', () => {
          const c = peer.connect(PREFIX + code.toLowerCase(), { reliable: true });
          c.on('open', () => { clearTimeout(timer); this.hubConn = c; this.isHub = false; resolve(); });
          c.on('data', (m) => this.emit(m));
          c.on('close', () => this.hubLost());
          c.on('error', () => this.hubLost());
        });
        peer.on('error', (err) => { if (!this.hubConn) { clearTimeout(timer); reject(err); } });
      };
      asHub();
    });
  }
  hubAccept(c) {
    c.on('data', (m) => {
      if (m.t === 'hello') {
        const ids = new Set([...this.conns.values()].map((x) => x.pid));
        if (!ids.has(m.from) && this.conns.size >= MAX_PLAYERS - 1) { c.send({ t: 'full', to: m.from }); setTimeout(() => c.close(), 300); return; }
        c.pid = m.from; this.conns.set(c.connectionId, c);
      }
      this.relay(m, c); this.emit(m);
    });
    c.on('close', () => {
      this.conns.delete(c.connectionId);
      if (c.pid && !this.closing) { const bye = { t: 'bye', from: c.pid }; this.relay(bye, null); this.emit(bye); }
    });
  }
  relay(m, except) {
    for (const c of this.conns.values()) {
      if (c === except || !c.open) continue;
      if (m.to && c.pid !== m.to) continue;
      try { c.send(m); } catch {}
    }
  }
  hubLost() {
    if (this.closing || !this.hubConn) return;
    this.hubConn = null;
    this.on.hubLost && this.on.hubLost();
    // someone else becomes hub: random delay so two players don't fight over the id
    setTimeout(() => { if (!this.closing) this.open(this.code).then(() => this.on.rejoined && this.on.rejoined()); }, 300 + Math.random() * 1200);
  }
  send(t, data = {}) {
    const m = { t, from: this.me.id, name: this.me.name || 'Player', ...data };
    if (this.mode === 'local') { this.ch && this.ch.postMessage(m); return; }
    if (this.isHub) this.relay(m, null);
    else if (this.hubConn && this.hubConn.open) { try { this.hubConn.send(m); } catch {} }
  }
  killPeer() { try { this.peer && this.peer.destroy(); } catch {} this.peer = null; this.conns.clear(); this.hubConn = null; this.isHub = false; }
  close() {
    this.closing = true;
    if (this.code) this.send('bye');
    if (this.ch) { this.ch.close(); this.ch = null; }
    this.killPeer(); this.code = null; this.mode = 'off';
  }
}

// Presence: lets friends find you to send invites while the game is open.
export class Presence {
  constructor(me, onInvite) {
    this.me = me; this.onInvite = onInvite; this.peer = null;
    this.ch = new BroadcastChannel('maaya-presence');
    this.ch.onmessage = (e) => { const m = e.data; if (m && m.to === this.me.uid && m.t === 'invite') this.onInvite(m); };
    if (window.peerjs) {
      try {
        this.peer = new window.peerjs.Peer(PREFIX + 'u-' + me.uid, { debug: 0 });
        this.peer.on('connection', (c) => c.on('data', (m) => { if (m && m.t === 'invite') this.onInvite(m); }));
        this.peer.on('error', () => {});
      } catch {}
    }
  }
  invite(friendUid, code, roomName) {
    const m = { t: 'invite', to: friendUid, code, roomName, fromName: this.me.name, fromUid: this.me.uid };
    this.ch.postMessage(m);
    if (!window.peerjs) return Promise.resolve(false);
    return new Promise((res) => {
      let p;
      try { p = new window.peerjs.Peer({ debug: 0 }); } catch { res(false); return; }
      const end = (ok) => { setTimeout(() => { try { p.destroy(); } catch {} }, 600); res(ok); };
      const t = setTimeout(() => end(false), 6000);
      p.on('open', () => {
        const c = p.connect(PREFIX + 'u-' + friendUid, { reliable: true });
        c.on('open', () => { c.send(m); clearTimeout(t); end(true); });
        c.on('error', () => { clearTimeout(t); end(false); });
      });
      p.on('error', () => { clearTimeout(t); end(false); });
    });
  }
}
