// Level framework shared by every gate: 2–6 players (local / remote / AI), movement + jump physics,
// character animation, camera, diamonds, timer, checkpoints, realm shop, and host-authoritative puzzle state.
import * as THREE from 'three';
import { Character } from './chars.js';
import { glowSprite } from './world.js';

export const V = (x, z) => new THREE.Vector2(x, z);

export function nameTag(name, color = '#fff') {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = '600 44px "Segoe UI", Roboto, sans-serif';
  g.font = font; const w = Math.ceil(g.measureText(name).width) + 48; c.width = w; c.height = 72;
  g.font = font; g.fillStyle = 'rgba(8,10,14,.62)'; g.beginPath(); g.roundRect(2, 6, w - 4, 60, 30); g.fill();
  g.strokeStyle = color; g.globalAlpha = 0.7; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1;
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set((w / 72) * 0.42, 0.42, 1); sp.renderOrder = 999; sp.center.set(0.5, 0);
  return sp;
}
const GRAV = 26, JUMP = 9.2;

export class Level {
  // opt: { players:[{id,name,look,bot}], meId, isHost, net, gate, checkpoint, onEnd(result) }
  constructor(world, hud, opt) {
    this.w = world; this.hud = hud; this.opt = opt; this.n = opt.players.length;
    this.g = new THREE.Group(); world.scene.add(this.g);
    this.time = 0; this.done = false; this.failed = false; this.stage = 1; this.paused = false;
    this.yaw = 0; this.pitch = 0.32; this.dist = 10.5; this.keys = {}; this.joy = V(0, 0);
    this.checkpoint = opt.checkpoint || 0;
    this.diaGot = new Set(); this.diaNew = 0;
    this.platforms = []; // {x,z,r,h}: stones you can jump onto
    this.actors = opt.players.map((p, i) => {
      const ch = new Character(p.look); world.scene.add(ch.root);
      const a = { id: p.id, name: p.name, ch, p: V(0, 0), y: 0, vy: 0, face: Math.PI, speed: 0, air: false, airT: 0, landT: 0, walk: 0,
        local: p.id === opt.meId, bot: !!p.bot, remote: p.id !== opt.meId && !p.bot, i, say: '', sayT: 0, task: '', wait: 0, net: null, carry: false, onPlate: false, anim: 'Idle' };
      return a;
    });
    this.me = this.actors.find((a) => a.local);
    // name tags over everyone else's head (not over your own)
    for (const a of this.actors) if (!a.local) { a.tag = nameTag(a.name, a.ch.look.base === 'nila' ? '#8fd3ff' : '#ffc46b'); a.tag.position.y = 3.75; a.ch.root.add(a.tag); }
    this.bots = this.actors.filter((a) => a.bot);
    world.play = this; world.showMenuHeroes(false);
    this.build();
    this.placeDiamonds();
    this.spawn(this.checkpoint);
    if (opt.dropIn) for (const p of this.actors) { p.y += 16 + p.i * 1.5; p.air = true; p.vy = 0; p.airT = 0.5; }
    this.timeLeft = this.timeLimit() - (this.checkpoint ? 0 : 0);
    this.bindInput();
    this.sendT = 0; this.stateT = 0;
    this.hud.timer(this.timeLeft);
  }
  get isHost() { return this.opt.isHost; }

  // ----- to override -----
  build() {} logic() {} botGoal() { return null; } timeLimit() { return 180; } diamondSpots() { return []; }
  spawnPoints() { return this.actors.map((_, i) => V((i - (this.n - 1) / 2) * 2.4, 12.5)); }
  state() { return {}; } applyState() {}
  objective() {}
  shopSpot() { return null; }

  spawn(cp) {
    const sp = this.spawnPoints(cp);
    this.actors.forEach((a, i) => { a.p.copy(sp[i]); a.y = this.groundY(a.p.x, a.p.y); a.vy = 0; a.air = false; a.face = Math.PI; });
  }

  // ----- ground -----
  baseGround(x, z) { return this.w.groundY(x, z); }
  groundY(x, z, fromY = 99) {
    let g = this.baseGround(x, z);
    for (const pf of this.platforms) if (Math.hypot(x - pf.x, z - pf.z) < pf.r && fromY >= pf.h - 0.6) g = Math.max(g, pf.h);
    return g;
  }
  solid(x, z) { return Math.hypot(x, z) < 15.3; }
  blocked(x, z, y) {
    for (const c of this.w.colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.4) return true;
    for (const pf of this.platforms) if (Math.hypot(x - pf.x, z - pf.z) < pf.r && y < pf.h - 0.6) return true;
    return false;
  }

  // ----- diamonds -----
  placeDiamonds() {
    const geo = new THREE.OctahedronGeometry(0.32, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#bff4ff', emissive: '#59d8ff', emissiveIntensity: 2.2, roughness: 0.05, metalness: 0.3 });
    this.dias = this.diamondSpots().map(([x, z, y], i) => {
      const m = new THREE.Mesh(geo, mat); m.scale.y = 1.4;
      const gy = y ?? this.groundY(x, z) + 1.1; m.position.set(x, gy, z); this.g.add(m);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: '#7fe7ff', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(1.4); m.add(glow);
      return { m, i, x, z, y: gy };
    });
    this.hud.diamonds(0, this.dias.length);
  }
  takeDiamond(i, by) {
    if (this.diaGot.has(i)) return;
    this.diaGot.add(i); this.dias[i].m.visible = false; this.diaNew++;
    this.hud.diamonds(this.diaGot.size, this.dias.length);
    this.hud.toast((by === this.me ? 'You' : by?.name || 'Someone') + ' found a diamond ◆');
    if (this.isHost) this.opt.net?.send('ev', { k: 'dia', i, by: by?.id });
  }

  // ----- input -----
  bindInput() {
    const c = this.w.canvas;
    this.on = {
      kd: (e) => { this.keys[e.code] = true; if (e.code === 'Space') { this.jump(this.me); e.preventDefault(); } if (e.code === 'KeyE') this.useShop(); },
      ku: (e) => { this.keys[e.code] = false; },
      pd: (e) => {
        if (e.target !== c) return;
        if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && this.joyId == null) {
          this.joyId = e.pointerId; this.joyO = V(e.clientX, e.clientY); this.hud.joy(true, e.clientX, e.clientY, 0, 0);
        } else { this.lookId = e.pointerId; this.lookL = V(e.clientX, e.clientY); }
      },
      pm: (e) => {
        if (e.pointerId === this.joyId) {
          const dx = e.clientX - this.joyO.x, dy = e.clientY - this.joyO.y, m = Math.min(1, Math.hypot(dx, dy) / 55), a = Math.atan2(dy, dx);
          this.joy.set(Math.cos(a) * m, Math.sin(a) * m); this.hud.joy(true, this.joyO.x, this.joyO.y, Math.cos(a) * m * 45, Math.sin(a) * m * 45);
        } else if (e.pointerId === this.lookId) {
          this.yaw -= (e.clientX - this.lookL.x) * 0.006; this.pitch = Math.max(0.05, Math.min(1.1, this.pitch + (e.clientY - this.lookL.y) * 0.004));
          this.lookL.set(e.clientX, e.clientY);
        }
      },
      pu: (e) => {
        if (e.pointerId === this.joyId) { this.joyId = null; this.joy.set(0, 0); this.hud.joy(false); }
        if (e.pointerId === this.lookId) this.lookId = null;
      },
      wh: (e) => { this.dist = Math.max(5, Math.min(18, this.dist + e.deltaY * 0.01)); },
    };
    addEventListener('keydown', this.on.kd); addEventListener('keyup', this.on.ku);
    addEventListener('pointerdown', this.on.pd); addEventListener('pointermove', this.on.pm);
    addEventListener('pointerup', this.on.pu); addEventListener('pointercancel', this.on.pu);
    c.addEventListener('wheel', this.on.wh, { passive: true });
  }
  inputDir() {
    if (this.paused) return V(0, 0);
    const k = this.keys;
    const x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + this.joy.x;
    const y = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0) + this.joy.y;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    return V(fx * -y + -fz * x, fz * -y + fx * x);
  }
  jump(a) {
    if (!a || a.air || this.done || a.falling) return;
    a.vy = JUMP; a.air = true; a.airT = 0; a.ch.play('Jump', 0.08);
  }
  useShop() {
    const s = this.shopSpot(); if (!s || !this.me) return;
    if (this.me.p.distanceTo(s) < 3) this.hud.openShop();
  }

  // ----- movement -----
  move(a, dir, speed, dt) {
    if (a.falling) return;
    const len = dir.length();
    a.speed += ((len > 0.05 ? speed * Math.min(1, len) : 0) - a.speed) * Math.min(1, dt * 10);
    if (len > 0.05) {
      const d = dir.clone().normalize();
      let df = Math.atan2(d.x, d.y) - a.face; df = Math.atan2(Math.sin(df), Math.cos(df)); a.face += df * Math.min(1, dt * 12);
      const nx = a.p.x + d.x * a.speed * dt, nz = a.p.y + d.y * a.speed * dt;
      const ok = (x, z) => !this.blocked(x, z, a.y) && (this.solid(x, z) || !this.solid(a.p.x, a.p.y));
      if (ok(nx, nz)) a.p.set(nx, nz); else if (ok(nx, a.p.y)) a.p.x = nx; else if (ok(a.p.x, nz)) a.p.y = nz;
    }
  }
  physics(a, dt) {
    if (a.falling) {
      a.falling += dt; a.vy -= GRAV * dt; a.y += a.vy * dt;
      if (a.falling > 1.5) { a.falling = 0; this.respawn(a); }
      return;
    }
    if (!this.solid(a.p.x, a.p.y)) { a.falling = 0.001; a.air = true; a.ch.play('Fall', 0.15); if (a.carry) this.dropCarry(a); return; }
    const g = this.groundY(a.p.x, a.p.y, a.y);
    if (a.air) {
      a.airT += dt; a.vy -= GRAV * dt; a.y += a.vy * dt;
      if (a.y <= g && a.vy <= 0) { a.y = g; a.air = false; a.vy = 0; if (a.airT > 0.45) { a.landT = 0.28; a.ch.play('Land', 0.06); } }
    } else {
      if (g < a.y - 0.6) { a.air = true; a.airT = 0.2; a.vy = 0; } // walked off a ledge
      else a.y += (g - a.y) * Math.min(1, dt * 16);
    }
  }
  respawn(a) {
    const sp = this.spawnPoints(this.checkpoint)[a.i];
    a.p.copy(sp); a.y = this.groundY(sp.x, sp.y) + 0.1; a.vy = 0; a.air = false;
    if (a === this.me) this.hud.toast('You fell! Back to the last safe spot.');
  }
  dropCarry() {}
  animate(a, dt) {
    if (a.remote) return; // remote players play what their owner sends
    let n;
    if (this.done) n = 'Victory';
    else if (a.falling || (a.air && a.vy < -1 && a.airT > 0.25)) n = 'Fall';
    else if (a.air) n = a.ch.cur === 'Jump' ? 'Jump' : 'Fall';
    else if (a.landT > 0) { a.landT -= dt; n = 'Land'; }
    else if (a.carry) n = a.speed > 0.5 ? 'Carry' : 'CarryIdle';
    else if (a.speed > 7.6) n = 'Run';
    else if (a.speed > 0.5) n = 'Walk';
    else n = a.onPlate ? 'Hold' : (a.waveT > 0 ? 'Wave' : 'Idle');
    a.waveT = Math.max(0, (a.waveT || 0) - dt);
    const sp = n === 'Walk' ? Math.max(0.6, a.speed / 4.6) : n === 'Run' ? Math.max(0.8, a.speed / 9) : 1;
    a.ch.play(n, n === 'Land' ? 0.06 : 0.18, sp); a.anim = n;
  }
  place(a, dt) {
    const r = a.ch.root;
    if (a.remote && a.net) { // smooth toward the latest network state
      const k = Math.min(1, dt * 12);
      a.p.lerp(V(a.net.x, a.net.z), k); a.y += (a.net.y - a.y) * k;
      let df = a.net.f - a.face; df = Math.atan2(Math.sin(df), Math.cos(df)); a.face += df * k;
      a.ch.play(a.net.a || 'Idle', 0.18, a.net.s || 1); a.carry = !!a.net.c;
    }
    r.position.set(a.p.x, a.y, a.p.y); r.rotation.y = a.face;
    a.ch.update(dt);
  }

  // ----- AI partners (preview / bots) -----
  botSay(b, text, sec = 3) { b.say = text; b.sayT = sec; }
  follow(b, k) {
    const t = this.me || this.actors[0];
    const ang = t.face + Math.PI + (k % 2 ? 1 : -1) * (0.9 + Math.floor(k / 2) * 0.45);
    return V(t.p.x + Math.sin(ang) * (2.4 + Math.floor(k / 2) * 0.8), t.p.y + Math.cos(ang) * (2.4 + Math.floor(k / 2) * 0.8));
  }
  route(from, to) { return to; }
  runBots(dt) {
    this.bots.forEach((b, k) => {
      const goal = this.route(b.p, this.botGoal(b, k) || this.follow(b, k));
      let d = goal.clone().sub(b.p); const dist = d.length();
      // unstick: if we want to move but haven't, walk sideways around the obstacle for a moment
      if (b.detourT > 0) { b.detourT -= dt; d = b.detour.clone().multiplyScalar(3).add(d.normalize()); }
      const before = b.p.clone();
      this.move(b, dist > 0.35 ? d : V(0, 0), dist > 6 ? 8.6 : Math.min(6, 2 + dist * 2), dt);
      if (dist > 0.6 && b.p.distanceTo(before) < 0.6 * dt) { b.stuckT = (b.stuckT || 0) + dt; } else b.stuckT = 0;
      if (b.stuckT > 0.35) {
        b.stuckT = 0; b.side = -(b.side || 1); const n = goal.clone().sub(b.p).normalize();
        b.detour = V(-n.y, n.x).multiplyScalar(b.side); b.detourT = 0.8;
      }
      if (b.wantJump) { this.jump(b); b.wantJump = false; }
      if (b.sayT > 0) b.sayT -= dt;
    });
  }

  // ----- network -----
  netSend(dt) {
    const net = this.opt.net; if (!net) return;
    this.sendT -= dt; this.stateT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 1 / 12;
      const a = this.me;
      net.send('st', { x: +a.p.x.toFixed(2), z: +a.p.y.toFixed(2), y: +a.y.toFixed(2), f: +a.face.toFixed(2), a: a.anim, s: +(a.ch.actions[a.anim]?.timeScale || 1).toFixed(2), c: a.carry ? 1 : 0 });
    }
    if (this.isHost && this.stateT <= 0) { this.stateT = 1 / 8; net.send('lv', { s: this.state(), tl: +this.timeLeft.toFixed(1), d: [...this.diaGot] }); }
  }
  onNet(m) {
    const a = this.actors.find((x) => x.id === m.from);
    if (m.t === 'st' && a && a.remote) a.net = m;
    else if (m.t === 'lv' && !this.isHost) {
      this.timeLeft = m.tl; this.applyState(m.s);
      for (const i of m.d || []) if (!this.diaGot.has(i)) this.takeDiamond(i, this.actors.find((x) => x.id === m.from));
    } else if (m.t === 'ev' && m.k === 'dia') this.takeDiamond(m.i, this.actors.find((x) => x.id === m.by));
    else if (m.t === 'ev') this.onEvent && this.onEvent(m);
  }

  // ----- main loop -----
  update(dt, t) {
    this.dt = dt;
    if (!this.done && !this.failed) {
      this.time += dt;
      if (this.isHost) this.timeLeft -= dt;
      if (this.timeLeft <= 0 && this.isHost) { this.timeLeft = 0; this.fail(); }
    }
    const run = this.keys.ShiftLeft || this.keys.ShiftRight || this.joy.length() > 0.95;
    if (this.me && !this.done) this.move(this.me, this.inputDir(), run ? 9 : 6, dt);
    if (this.isHost && !this.done) this.runBots(dt);
    for (const a of this.actors) if (!a.remote) this.physics(a, dt);
    if (!this.done && !this.failed) {
      if (this.isHost) {
        this.logic(dt, t);
        for (const d of this.dias) if (!this.diaGot.has(d.i)) for (const a of this.actors) if (!a.falling && Math.hypot(a.p.x - d.x, a.p.y - d.z) < 1.3 && Math.abs(a.y + 1.4 - d.y) < 2.2) { this.takeDiamond(d.i, a); break; }
      } else this.clientFx && this.clientFx(dt, t);
    }
    for (const a of this.actors) { this.animate(a, dt); this.place(a, dt); }
    for (const d of this.dias) if (d.m.visible) { d.m.rotation.y = t * 1.8; d.m.position.y = d.y + Math.sin(t * 2 + d.i) * 0.15; }
    this.fx && this.fx(dt, t);
    // speech bubble: the closest talking AI partner
    const talker = this.bots.filter((b) => b.sayT > 0).sort((p, q) => q.sayT - p.sayT)[0];
    if (talker) {
      const head = talker.ch.root.position.clone().add(new THREE.Vector3(0, 3.7, 0)).project(this.w.camera);
      this.hud.say(talker.say, talker.name); this.hud.bubbleAt((head.x * 0.5 + 0.5) * innerWidth, (-head.y * 0.5 + 0.5) * innerHeight, head.z < 1);
    } else this.hud.say('');
    // shop prompt
    const s = this.shopSpot(); this.hud.shopPrompt(!!(s && this.me && this.me.p.distanceTo(s) < 3 && !this.done));
    this.hud.timer(this.timeLeft);
    this.netSend(dt);
    // camera
    if (this.me) {
      const tgt = this.me.ch.root.position.clone().add(new THREE.Vector3(0, 2.3, 0));
      const off = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(this.dist);
      const want = tgt.clone().add(off); want.y = Math.max(want.y, this.groundY(want.x, want.z) + 0.8);
      this.w.camera.position.lerp(want, Math.min(1, dt * 8)); this.w.camera.lookAt(tgt);
    }
  }

  setStage(s, cp) {
    this.stage = s; if (cp) { this.checkpoint = cp; this.hud.toast('🚩 Checkpoint reached'); }
    this.objective();
  }
  stars() { const L = this.timeLimit(); const used = L - this.timeLeft; return used < L * 0.5 ? 3 : used < L * 0.8 ? 2 : 1; }
  finish() {
    if (this.done) return; this.done = true;
    if (this.isHost) this.opt.net?.send('ev', { k: 'fin' });
    this.hud.hint(''); this.hud.say('');
    setTimeout(() => this.opt.onEnd({ win: true, stars: this.stars(), time: this.time, diamonds: this.diaNew, gate: this.opt.gate }), 1700);
  }
  fail() {
    if (this.failed) return; this.failed = true;
    if (this.isHost) this.opt.net?.send('ev', { k: 'fail' });
    this.opt.onEnd({ win: false, checkpoint: this.checkpoint, gate: this.opt.gate, diamonds: this.diaNew });
  }
  onEvent(m) { if (m.k === 'fin') this.finish(); if (m.k === 'fail') this.fail(); }

  exit() {
    removeEventListener('keydown', this.on.kd); removeEventListener('keyup', this.on.ku);
    removeEventListener('pointerdown', this.on.pd); removeEventListener('pointermove', this.on.pm);
    removeEventListener('pointerup', this.on.pu); removeEventListener('pointercancel', this.on.pu);
    this.w.canvas.removeEventListener('wheel', this.on.wh);
    this.w.scene.remove(this.g);
    for (const a of this.actors) a.ch.dispose();
    this.w.portalOverride = null; this.w.play = null; this.w.setNight(false);
    this.cleanup && this.cleanup();
  }

  // little stone blocks to jump on (diamonds sit on some)
  stone(x, z, h, r = 1.1) {
    const base = this.w.groundY(x, z);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h + 0.6, 7), new THREE.MeshStandardMaterial({ color: '#8f877a', roughness: 0.9 }));
    m.position.set(x, base + (h - 0.6) / 2, z); m.castShadow = m.receiveShadow = true; this.g.add(m);
    this.platforms.push({ x, z, r, h: base + h });
  }
}
