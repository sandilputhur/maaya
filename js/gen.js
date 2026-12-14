// Gates 3–210 are generated: each gate is 2–4 puzzles in a row (4 for the realm guardian at gate 10),
// chosen and tuned from the gate number, scaled to the number of players, and identical for everyone in the room.
// After the last puzzle the gate's portal wakes and everyone steps in together.
import * as THREE from 'three';
import { Level, V } from './level.js';
import { textTex } from './gates.js';
import { glowSprite } from './world.js';
import { REALMS } from './levels.js';

const GATE = V(0, -3);
const COLORS = ['#ffb347', '#8fd3ff', '#6fe3a0', '#ff7aa8', '#c59bff', '#ffe066', '#7ff0ff', '#ff9b6b'];
const GLYPHS = ['☾', '☀', '✦', '♆', '❖', '☘', '♛', '⚘', '✧', '♒', '⚚', '☄'];
const GNAMES = ['Moon', 'Sun', 'Star', 'Trident', 'Diamond', 'Leaf', 'Crown', 'Flower', 'Spark', 'Wave', 'Staff', 'Comet'];
export const PUZZLE_NAMES = { runes: 'Rune stones', search: 'Shard hunt', memory: 'Echo stones', scales: 'Balance scales', mirrors: 'Mirror beams', lanterns: 'Seer & lanterns', keeper: 'Keeper bridge' };

function rngFrom(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const stoneMat = () => new THREE.MeshStandardMaterial({ color: '#a89d8a', roughness: 0.85 });

// ------------------------------------------------------------------ plan
export function gatePlan(g, n) {
  const rnd = rngFrom(g * 7919 + 17);
  const idx = (g - 1) % 10, boss = idx === 9;
  const d = Math.min(5, (g - 3) / 40 + idx * 0.08);                 // difficulty 0..5
  const pool = ['runes', 'search', 'memory', 'scales'];
  if (g >= 6) pool.push('mirrors');
  if (g >= 9) pool.push('lanterns');
  if (g >= 12) pool.push('keeper');
  const count = boss ? 4 : g < 25 ? 2 : g < 120 ? (rnd() < 0.6 ? 2 : 3) : 3;
  const mods = []; let last = null;
  while (mods.length < count) {
    const m = pool[Math.floor(rnd() * pool.length)];
    if (m === last || (m === 'keeper' && mods.includes('keeper')) || (mods.length && m === mods[0] && pool.length > 2)) continue;
    mods.push(m); last = m;
  }
  const seeds = mods.map(() => Math.floor(rnd() * 1e9));
  const est = mods.reduce((a, m) => a + modTime(m, n, d), 0);
  const time = Math.round((est * (1.18 - d * 0.035) + 25) / 5) * 5;
  return { g, n, d, mods, seeds, time, boss, realm: Math.floor((g - 1) / 10) };
}
function modTime(m, n, d) {
  return { runes: 35 + 6 * n, search: 30 + 7 * (3 + n + d), memory: 35 + 7 * (3 + Math.floor(d) + Math.floor(n / 2)), scales: 45 + 4 * n,
    mirrors: 55 + 16 * (2 + Math.floor(d / 1.5)), lanterns: 40 + 12 * (2 + n + Math.floor(d / 2)), keeper: 85 }[m];
}
export const gateInfo = (g, n) => { const p = gatePlan(g, n); return { time: p.time, puzzles: p.mods.map((m) => PUZZLE_NAMES[m]) }; };

// ------------------------------------------------------------------ helpers
function plate(L, parent, x, z, color, y) {
  const grp = new THREE.Group(); grp.position.set(x, (y ?? L.groundY(x, z)) + 0.02, z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.22, 24), stoneMat()); base.receiveShadow = true; grp.add(base);
  const mat = new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.06, 8, 40), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.13; grp.add(ring);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 8, 20, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  pillar.position.y = 4; grp.add(pillar);
  parent.add(grp);
  return { grp, mat, pillar, x, z, pos: V(x, z), on: 0, target: 0, y: grp.position.y };
}
function label(parent, text, x, y, z, color = '#fff', s = 1.2) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(text, color, 160, 128, 'bold 80px "Segoe UI Symbol", Georgia, serif'), transparent: true, depthWrite: false }));
  sp.scale.set(s * 1.25, s, 1); sp.position.set(x, y, z); parent.add(sp); return sp;
}
// free spots on the island, away from the gate and spawn
function spots(rnd, k, rMin = 5, rMax = 13.5, avoid = []) {
  const out = []; let tries = 0;
  while (out.length < k && tries++ < 600) {
    const a = rnd() * Math.PI * 2, r = rMin + rnd() * (rMax - rMin), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 7 && z > -7 && z < 1) continue;           // gate plaza
    if (Math.abs(x) < 6.8 && z > 10.2) continue;                  // spawn
    if ([...out, ...avoid].some((p) => Math.hypot(p.x - x, p.y - z) < 3.4)) continue;
    out.push(V(x, z));
  }
  return out;
}
const near = (L, p, r) => L.actors.filter((a) => !a.falling && !a.left && Math.hypot(a.p.x - p.x, a.p.y - p.y) < r);

// ------------------------------------------------------------------ puzzle base
class Puzzle {
  constructor(L, seed, d) { this.L = L; this.rnd = rngFrom(seed); this.d = d; this.n = L.n; this.g = new THREE.Group(); this.done = false; this.stones = []; }
  enter() { this.L.g.add(this.g); this.g.scale.setScalar(0.01); this.grow = 0; }
  exit() { this.L.g.remove(this.g); this.L.platforms = this.L.platforms.filter((p) => !this.stones.includes(p)); this.L.w.colliders = this.L.w.colliders.filter((c) => c.owner !== this); }
  stone(x, z, h, r = 1.05) {
    const base = this.L.w.groundY(x, z);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h + 0.6, 7), stoneMat()); m.position.set(x, base + (h - 0.6) / 2, z); m.castShadow = m.receiveShadow = true; this.g.add(m);
    const pf = { x, z, r, h: base + h }; this.L.platforms.push(pf); this.stones.push(pf); return pf;
  }
  anim(dt) { if (this.grow < 1) { this.grow = Math.min(1, this.grow + dt * 1.6); const e = 1 - Math.pow(1 - this.grow, 3); this.g.scale.set(1, e, 1); } }
  logic() {} fx() {} botGoal() { return null; } state() { return {}; } apply() {}
  get title() { return ''; } get text() { return ''; }
}
function botJump(L, b, goal, pf) { if (pf && Math.hypot(b.p.x - pf.x, b.p.y - pf.z) < pf.r + 1.4 && b.y < pf.h - 0.4 && !b.air) b.wantJump = true; }

// 1. RUNES — everyone stands on a rune at once. Later gates put runes on top of stones.
class Runes extends Puzzle {
  enter() {
    super.enter(); const pts = spots(this.rnd, this.n, 5, 12.5);
    const high = Math.min(this.n, Math.floor(this.d));
    this.plates = pts.map((p, i) => { let y, pf = null; if (i < high) { pf = this.stone(p.x, p.y, 1.3 + this.rnd() * 0.4, 1.4); y = pf.h; } const pl = plate(this.L, this.g, p.x, p.y, COLORS[i % COLORS.length], y); pl.pf = pf; return pl; });
  }
  get title() { return 'Rune stones'; }
  get text() { return `All ${this.n} wardens stand on the ${this.n} glowing runes at the same time${this.plates.some((p) => p.pf) ? ' — some are up on stones, jump!' : '.'}`; }
  logic() {
    for (const p of this.plates) { const occ = near(this.L, p.pos, 1.15).filter((a) => !a.air && Math.abs(a.y - p.y) < 0.8); occ.forEach((a) => (a.onPlate = true)); p.target = occ.length ? 1 : 0; }
    if (this.plates.every((p) => p.on > 0.9)) this.done = true;
  }
  botGoal(b, k) {
    const taken = new Set(this.L.actors.filter((a) => !a.bot).map((h) => this.plates.findIndex((p) => h.p.distanceTo(p.pos) < 3)).filter((i) => i >= 0));
    if (!taken.size) return null;
    const free = this.plates.map((_, i) => i).filter((i) => !taken.has(i)); const i = free[k]; if (i == null) return null;
    const p = this.plates[i]; botJump(this.L, b, p.pos, p.pf); return p.pos;
  }
  state() { return { t: this.plates.map((p) => p.target) }; }
  apply(s) { this.plates.forEach((p, i) => (p.target = s.t[i])); }
  fx(dt) { for (const p of this.plates) { p.on += (p.target - p.on) * Math.min(1, dt * 6); p.mat.emissiveIntensity = 0.4 + p.on * 5; p.pillar.material.opacity = p.on * 0.12; } }
}

// 2. SEARCH — find every glowing shard hidden around the island (some up high).
class Search extends Puzzle {
  enter() {
    super.enter(); const k = Math.min(12, 3 + this.n + Math.floor(this.d));
    const geo = new THREE.TetrahedronGeometry(0.35, 0);
    this.shards = spots(this.rnd, k, 4, 14).map((p, i) => {
      let y = this.L.groundY(p.x, p.y) + 1.0;
      if (i % 3 === 2) y = this.stone(p.x, p.y, 1.2 + this.rnd() * 0.4).h + 1.0;
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffd36b', emissiveIntensity: 3 })); m.position.set(p.x, y, p.y); this.g.add(m);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: '#ffd36b', transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(1.6); m.add(gl);
      return { m, x: p.x, z: p.y, y, got: 0, pf: this.stones[this.stones.length - 1] && i % 3 === 2 ? this.stones[this.stones.length - 1] : null };
    });
  }
  get title() { return 'Shard hunt'; }
  get text() { const g = this.shards.filter((s) => s.got).length; return `Find all ${this.shards.length} glowing shards hidden around the island. Split up! ${g}/${this.shards.length}`; }
  logic() {
    for (const s of this.shards) if (!s.got) for (const a of this.L.actors) if (!a.falling && Math.hypot(a.p.x - s.x, a.p.y - s.z) < 1.3 && Math.abs(a.y + 1.2 - s.y) < 1.8) { s.got = 1; this.L.hud.toast(`${a === this.L.me ? 'You' : a.name} found a shard`); this.L.objective(); break; }
    if (this.shards.every((s) => s.got)) this.done = true;
  }
  botGoal(b, k) {
    const left = this.shards.filter((s) => !s.got); if (!left.length) return null;
    const s = left[(k * 2 + 1) % left.length]; botJump(this.L, b, V(s.x, s.z), s.pf); return V(s.x, s.z);
  }
  state() { return { g: this.shards.map((s) => s.got) }; }
  apply(st) { let ch = false; this.shards.forEach((s, i) => { if (s.got !== st.g[i]) ch = true; s.got = st.g[i]; }); if (ch) this.L.objective(); }
  fx(dt, t) { for (const s of this.shards) { s.m.visible = !s.got; s.m.rotation.y = t * 2; s.m.position.y = s.y + Math.sin(t * 2 + s.x) * 0.15; } }
}

// 3. MEMORY — stones flash a pattern; step on them in the same order. The Echo Stone replays it.
class Memory extends Puzzle {
  enter() {
    super.enter(); const S = Math.min(7, 4 + Math.floor(this.d / 2)); this.len = Math.min(10, 3 + Math.floor(this.d) + Math.floor(this.n / 2));
    const c = V(0, 5.6), R = 5.0;
    this.stonesP = Array.from({ length: S }, (_, i) => { const a = (i / S) * Math.PI * 2; return plate(this.L, this.g, c.x + Math.cos(a) * R, c.y + Math.sin(a) * R * 0.8, COLORS[i]); });
    this.echo = plate(this.L, this.g, 9.2, 10.2, '#ffffff'); this.echoLab = label(this.g, '↻', 9.2, this.echo.y + 3, 10.2, '#fff', 0.9);
    this.seq = Array.from({ length: this.len }, () => Math.floor(this.rnd() * S));
    for (let i = 1; i < this.seq.length; i++) if (this.seq[i] === this.seq[i - 1]) this.seq[i] = (this.seq[i] + 1) % S;
    this.prog = 0; this.showT = 1.5; this.cool = 0; this.inside = new Set();
  }
  get title() { return 'Echo stones'; }
  get text() { return `Watch the stones flash, then step on them in the same order (${this.prog}/${this.len}). Stand on the white Echo Stone to see it again.`; }
  logic(dt) {
    if (this.showT > 0) { this.showT += dt; if (this.showT > 1.5 + this.len * 0.85 + 0.5) this.showT = 0; return; }
    if (near(this.L, this.echo.pos, 1.1).length) { this.showT = 0.01; this.prog = 0; this.L.objective(); return; }
    this.cool -= dt;
    this.stonesP.forEach((p, i) => {
      const occ = near(this.L, p.pos, 1.1); const key = i;
      if (occ.length && !this.inside.has(key) && this.cool <= 0) {
        this.inside.add(key); p.flash = 0.5;
        if (i === this.seq[this.prog]) { this.prog++; this.L.objective(); if (this.prog >= this.len) this.done = true; }
        else { this.prog = 0; this.cool = 1; this.L.timeLeft = Math.max(1, this.L.timeLeft - 5); this.L.hud.toast('Wrong stone! The echo starts again (−5 s)'); this.showT = 0.01; this.L.objective(); }
      }
      if (!occ.length) this.inside.delete(key);
    });
  }
  botGoal(b, k) {
    if (this.showT > 0 || k !== 0) return null;
    b.memWait = (b.memWait || 0) + this.L.dt; if (b.memWait < 3) return null;   // give the player a chance first
    return this.stonesP[this.seq[this.prog]].pos;
  }
  state() { return { p: this.prog, s: +this.showT.toFixed(2) }; }
  apply(s) { if (s.p !== this.prog) { this.prog = s.p; this.L.objective(); } this.showT = s.s; }
  fx(dt) {
    const showIdx = this.showT > 1.5 ? Math.floor((this.showT - 1.5) / 0.85) : -1, inFlash = this.showT > 1.5 && ((this.showT - 1.5) % 0.85) < 0.55;
    this.stonesP.forEach((p, i) => {
      p.flash = Math.max(0, (p.flash || 0) - dt);
      const lit = (inFlash && this.seq[showIdx] === i) || p.flash > 0;
      p.on += ((lit ? 1 : 0.08) - p.on) * Math.min(1, dt * 12); p.mat.emissiveIntensity = 0.3 + p.on * 7; p.pillar.material.opacity = p.on * 0.2;
    });
    this.echo.mat.emissiveIntensity = 0.8 + Math.sin(performance.now() / 300) * 0.4;
  }
}

// 4. SCALES — each plate shows a number: exactly that many wardens must stand on it. 0-plates must stay empty.
class Scales extends Puzzle {
  enter() {
    super.enter(); const n = this.n; const m = Math.max(2, Math.min(n, 2 + Math.floor(this.d / 1.5)));
    const nums = Array(m).fill(1); for (let r = n - m; r > 0; r--) nums[Math.floor(this.rnd() * m)]++;
    if (this.d >= 1.5) nums.push(0); if (this.d >= 3.5) nums.push(0);
    nums.sort(() => this.rnd() - 0.5);
    const pts = spots(this.rnd, nums.length, 5, 12);
    this.plates = nums.map((k, i) => { const p = plate(this.L, this.g, pts[i].x, pts[i].y, k ? COLORS[i % COLORS.length] : '#ff4d4d'); p.need = k; p.lab = label(this.g, String(k), pts[i].x, p.y + 3.2, pts[i].y, k ? '#fff' : '#ff8a8a'); p.count = 0; return p; });
    this.hold = 0;
  }
  get title() { return 'Balance scales'; }
  get text() { return 'Each plate shows a number: exactly that many wardens must stand on it, all at once. Red 0-plates must stay empty. Hold for 2 seconds.'; }
  logic(dt) {
    let ok = true;
    for (const p of this.plates) { const occ = near(this.L, p.pos, 1.15).filter((a) => !a.air); occ.forEach((a) => (a.onPlate = true)); p.count = occ.length; if (p.count !== p.need) ok = false; }
    this.hold = ok ? this.hold + dt : 0; if (this.hold > 2) this.done = true;
  }
  botGoal(b) {
    const counts = this.plates.map((p) => this.L.actors.filter((a) => !a.bot && a.p.distanceTo(p.pos) < 1.6).length);
    const bots = this.L.bots; let slot = bots.indexOf(b);
    for (let i = 0; i < this.plates.length; i++) { const free = Math.max(0, this.plates[i].need - counts[i]); if (slot < free) { const ang = slot * 2.1; return this.plates[i].pos.clone().add(V(Math.cos(ang) * 0.45, Math.sin(ang) * 0.45)); } slot -= free; }
    return null;
  }
  state() { return { c: this.plates.map((p) => p.count), h: +this.hold.toFixed(2) }; }
  apply(s) { this.plates.forEach((p, i) => (p.count = s.c[i])); this.hold = s.h; }
  fx(dt) {
    for (const p of this.plates) {
      const good = p.count === p.need; p.on += ((p.count ? 1 : 0) - p.on) * Math.min(1, dt * 6);
      p.mat.emissive.set(good && p.need ? '#7dffb0' : p.need === 0 ? '#ff4d4d' : p.count > p.need ? '#ff8a3a' : COLORS[this.plates.indexOf(p) % COLORS.length]);
      p.mat.emissiveIntensity = 0.5 + p.on * 4 + (good ? 1.5 : 0); p.pillar.material.opacity = (good && p.need ? 0.15 : 0.03);
    }
  }
}

// 5. MIRRORS — step on a mirror to flip it. Bounce the beam from the emitter into the crystal.
class Mirrors extends Puzzle {
  enter() {
    super.enter();
    const C = 6, R = 4, S = 3.0, ox = -((C - 1) * S) / 2, oz = 1.8;          // grid south of the gate
    this.cell = (c, r) => V(ox + c * S, oz + r * S);
    const turns = Math.min(5, 2 + Math.floor(this.d / 1.5));
    let path = null;
    for (let tries = 0; tries < 400 && !path; tries++) path = this.makePath(C, R, turns);
    if (!path) path = { cells: [[0, 1], [5, 1]], mirrors: [], start: [-1, 1], dir: [1, 0], end: [5, 1] };
    this.path = path; this.C = C; this.R = R;
    this.mir = path.mirrors.map((m, i) => ({ ...m, cur: this.rnd() < 0.7 ? (m.need === '/' ? '\\' : '/') : m.need }));
    // decoys
    const used = new Set(path.cells.map((c) => c.join(',')));
    for (let k = 0; k < 1 + Math.floor(this.d / 2); k++) { const c = Math.floor(this.rnd() * C), r = Math.floor(this.rnd() * R); if (!used.has(c + ',' + r)) { used.add(c + ',' + r); this.mir.push({ c, r, need: null, cur: this.rnd() < 0.5 ? '/' : '\\' }); } }
    if (this.mir.filter((m) => m.need).every((m) => m.cur === m.need)) this.mir.find((m) => m.need).cur = this.mir.find((m) => m.need).need === '/' ? '\\' : '/';
    for (const m of this.mir) {
      const p = this.cell(m.c, m.r); m.pos = p; m.plate = plate(this.L, this.g, p.x, p.y, '#c0f0ff');
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.6, 0.12), new THREE.MeshStandardMaterial({ color: '#dff6ff', metalness: 1, roughness: 0.05, emissive: '#3a6a8a', emissiveIntensity: 0.5 }));
      slab.position.set(p.x, m.plate.y + 1.0, p.y); this.g.add(slab); m.slab = slab; m.rot = m.cur === '/' ? Math.PI / 4 : -Math.PI / 4; m.inside = false;
    }
    // never start already solved (a lucky bounce through decoys counts too)
    for (let k = 0; k < 20 && this.trace().hit; k++) { const ms = this.mir.filter((m) => m.need); const m = ms[Math.floor(this.rnd() * ms.length)]; m.cur = m.cur === '/' ? '\\' : '/'; }
    const s = this.cell(path.start[0], path.start[1]), e = this.cell(path.end[0], path.end[1]);
    this.src = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.6, 8), new THREE.MeshStandardMaterial({ color: '#333', emissive: '#ffd36b', emissiveIntensity: 2 }));
    this.src.position.set(s.x, this.L.groundY(s.x, s.y) + 0.8, s.y); this.g.add(this.src);
    this.tgt = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ff7aa8', emissiveIntensity: 1 }));
    this.tgt.position.set(e.x, this.L.groundY(e.x, e.y) + 1.4, e.y); this.tgt.scale.y = 1.5; this.g.add(this.tgt);
    this.beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd36b').multiplyScalar(2.5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    this.beams = []; this.hit = false; this.hold = 0;
  }
  makePath(C, R, turns) {
    // beam enters from the west edge, turns at mirror cells, ends at a target cell (all inside the grid)
    const r0 = Math.floor(this.rnd() * R); let c = 0, r = r0, dir = [1, 0]; const cells = [], mirrors = [], seen = new Set();
    cells.push([c, r]); seen.add(c + ',' + r);
    for (let t = 0; t <= turns; t++) {
      const steps = 1 + Math.floor(this.rnd() * 2);
      for (let s = 0; s < steps; s++) { c += dir[0]; r += dir[1]; if (c < 0 || r < 0 || c >= C || r >= R || seen.has(c + ',' + r)) return null; cells.push([c, r]); seen.add(c + ',' + r); }
      if (t === turns) return { cells, mirrors, start: [-1, r0], dir: [1, 0], end: [c, r] };
      const nd = dir[0] ? [0, this.rnd() < 0.5 ? 1 : -1] : [this.rnd() < 0.5 ? 1 : -1, 0];
      const need = (nd[0] === -dir[1] && nd[1] === -dir[0]) ? '/' : '\\';
      mirrors.push({ c, r, need }); dir = nd;
    }
    return null;
  }
  trace() {
    let [c, r] = this.path.start, dir = [1, 0]; const pts = [this.cell(c, r)]; const M = new Map(this.mir.map((m) => [m.c + ',' + m.r, m]));
    for (let i = 0; i < 40; i++) {
      c += dir[0]; r += dir[1];
      if (c === this.path.end[0] && r === this.path.end[1]) { pts.push(this.cell(c, r)); return { pts, hit: true }; }
      if (c < -1 || r < -1 || c > this.C || r > this.R) { pts.push(this.cell(c, r)); return { pts, hit: false }; }
      const m = M.get(c + ',' + r);
      if (m) { pts.push(this.cell(c, r)); dir = m.cur === '/' ? [-dir[1], -dir[0]] : [dir[1], dir[0]]; }
    }
    return { pts, hit: false };
  }
  get title() { return 'Mirror beams'; }
  get text() { return 'Step onto a mirror stone to flip its mirror. Guide the golden beam from the emitter into the pink crystal.'; }
  logic(dt) {
    for (const m of this.mir) {
      const occ = near(this.L, m.pos, 1.0).length > 0;
      if (occ && !m.inside) { m.cur = m.cur === '/' ? '\\' : '/'; }
      m.inside = occ;
    }
    this.hit = this.trace().hit; this.hold = this.hit ? this.hold + dt : 0; if (this.hold > 1.2) this.done = true;
  }
  botGoal(b, k) {
    if (b.offT > 0) { b.offT -= this.L.dt; return b.offTo; }
    const wrong = this.mir.filter((m) => m.need && m.cur !== m.need);
    const m = wrong[k]; if (!m) return null;
    if (b.p.distanceTo(m.pos) < 0.8) { b.offT = 1.2; b.offTo = m.pos.clone().add(V(0, -2.2)); return b.offTo; }
    if (this.L.actors.some((a) => a !== b && a.p.distanceTo(m.pos) < 1.1)) return null; // someone else is on it
    return m.pos;
  }
  state() { return { m: this.mir.map((m) => (m.cur === '/' ? 1 : 0)), h: this.hit ? 1 : 0 }; }
  apply(s) { this.mir.forEach((m, i) => (m.cur = s.m[i] ? '/' : '\\')); this.hit = !!s.h; }
  fx(dt, t) {
    for (const m of this.mir) { const tr = m.cur === '/' ? -Math.PI / 4 : Math.PI / 4; m.rot += (tr - m.rot) * Math.min(1, dt * 10); m.slab.rotation.y = m.rot; m.plate.mat.emissiveIntensity = 0.6; }
    if ((this.beamT = (this.beamT || 0) - dt) <= 0) {
      this.beamT = 0.1;
      for (const b of this.beams) this.g.remove(b); this.beams = [];
      const { pts, hit } = this.trace();
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], c = pts[i + 1], len = a.distanceTo(c); if (len < 0.01) continue;
        const y = this.L.groundY(a.x, a.y) + 1.0;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 6), this.beamMat);
        m.position.set((a.x + c.x) / 2, Math.max(y, 1.0), (a.y + c.y) / 2); m.rotation.z = Math.PI / 2; m.rotation.y = -Math.atan2(c.y - a.y, c.x - a.x);
        this.g.add(m); this.beams.push(m);
      }
      this.hit = hit || this.hit;
    }
    this.tgt.material.emissiveIntensity = this.hit ? 6 + Math.sin(t * 10) : 1; this.tgt.rotation.y = t;
  }
}

// 6. LANTERNS — one warden on the Seer Stone sees the order; the others light the lanterns.
class Lanterns extends Puzzle {
  enter() {
    super.enter(); const K = Math.min(10, 2 + this.n + Math.floor(this.d / 2)), Lc = Math.min(12, K + 3);
    const gi = [...Array(12).keys()].sort(() => this.rnd() - 0.5).slice(0, Lc);
    this.lan = spots(this.rnd, Lc, 6, 14).map((p, i) => this.lantern(p.x, p.y, gi[i]));
    this.seq = [...this.lan.keys()].sort(() => this.rnd() - 0.5).slice(0, K);
    this.seer = plate(this.L, this.g, 0, 8.5, '#c59bff'); this.lit = 0; this.seerIds = [];
    this.tablet = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(this.seq.map((i) => GLYPHS[this.lan[i].gi]).join(' '), '#e8d8ff', 720, 120, 'bold 66px "Segoe UI Symbol", serif'), transparent: true, opacity: 0, depthWrite: false }));
    this.tablet.scale.set(7, 1.2, 1); this.tablet.position.set(0, this.seer.y + 5, 8.5); this.g.add(this.tablet);
  }
  lantern(x, z, gi) {
    const y = this.L.groundY(x, z), g = new THREE.Group(); g.position.set(x, y, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.6, 6), new THREE.MeshStandardMaterial({ color: '#3a2a1e' })); post.position.y = 1.3; g.add(post);
    const fm = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb347', emissiveIntensity: 0 });
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), fm); fl.position.y = 2.9; fl.scale.y = 1.5; g.add(fl);
    label(g, GLYPHS[gi], 0, 4.0, 0, '#e8d8ff', 0.9);
    this.g.add(g); this.L.w.colliders.push({ x, z, r: 0.35, owner: this });
    return { x, z, gi, fm, pos: V(x, z), on: 0 };
  }
  get title() { return 'Seer & lanterns'; }
  get text() { return `One warden stands on the Seer Stone and reads the symbols — only they can see them. The others light the lanterns in that order. ${this.lit}/${this.seq.length}`; }
  logic() {
    const onS = near(this.L, this.seer.pos, 1.15); onS.forEach((a) => (a.onPlate = true)); this.seerIds = onS.map((a) => a.id);
    for (let i = 0; i < this.lan.length; i++) {
      const l = this.lan[i]; if (l.on || l.cool > 0) continue; if (!near(this.L, l.pos, 1.4).length) continue;
      if (i === this.seq[this.lit]) { l.on = 1; this.lit++; this.L.objective(); if (this.lit >= this.seq.length) this.done = true; const sb = this.L.bots.find((b) => b.task === 'seer'); if (sb) this.sayOrder(sb); }
      else { this.lit = 0; this.lan.forEach((x) => { x.on = 0; x.cool = 2; }); this.L.timeLeft = Math.max(1, this.L.timeLeft - 8); this.L.hud.toast('Wrong lantern! All go dark (−8 s)'); this.L.objective(); }
    }
    for (const l of this.lan) if (l.cool > 0) l.cool -= this.L.dt;
  }
  sayOrder(b) { const left = this.seq.slice(this.lit).map((i) => `${GLYPHS[this.lan[i].gi]} ${GNAMES[this.lan[i].gi]}`); this.L.botSay(b, left.length ? 'Next: ' + left.slice(0, 3).join(' → ') : 'All lit!', 5); }
  botGoal(b, k) {
    const humanSeer = this.L.actors.some((a) => !a.bot && a.p.distanceTo(this.seer.pos) < 1.3);
    if (!humanSeer && k === 0) { if (b.p.distanceTo(this.seer.pos) < 1.2 && (b.task !== 'seer' || b.sayT <= 0.2)) { b.task = 'seer'; this.sayOrder(b); } return this.seer.pos; }
    if (humanSeer && k === 0) { const i = this.seq[this.lit]; return i != null ? this.lan[i].pos.clone().add(V(0.6, 0.6)) : null; }
    return null;
  }
  state() { return { l: this.lit, o: this.lan.map((x) => x.on), s: this.seerIds }; }
  apply(s) { if (s.l !== this.lit) { this.lit = s.l; this.L.objective(); } this.lan.forEach((x, i) => (x.on = s.o[i])); this.seerIds = s.s; }
  fx(dt, t) {
    for (const l of this.lan) { l.cur = (l.cur || 0) + ((l.on ? 1 : 0) - (l.cur || 0)) * Math.min(1, dt * 5); l.fm.emissiveIntensity = l.cur * (5 + Math.sin(t * 13 + l.x)); }
    const sees = this.L.me && this.seerIds.includes(this.L.me.id);
    this.tablet.material.opacity += ((sees ? 1 : 0) - this.tablet.material.opacity) * Math.min(1, dt * 4);
    this.seer.mat.emissiveIntensity = 0.5 + (this.seerIds.length ? 5 : 0);
  }
}

// 7. KEEPER — a bridge to the shrine isle holds only while someone stands on the Keeper Rune.
const ISLE = V(0, -36), ISLE_R = 5.4, BR = { x: 1.25, z0: -14.2, z1: -31.2, y: 0.35 }, KEEPER = V(0, -12.2), ALTAR = V(0, 3);
class Keeper extends Puzzle {
  enter() {
    super.enter();
    const isle = new THREE.Mesh(new THREE.CylinderGeometry(ISLE_R + 0.4, ISLE_R * 0.5, 3, 16), new THREE.MeshStandardMaterial({ color: '#5d564f', roughness: 0.95 }));
    isle.position.set(ISLE.x, -1.1, ISLE.y); this.g.add(isle);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(ISLE_R + 0.4, ISLE_R + 0.4, 0.2, 24), new THREE.MeshStandardMaterial({ color: '#3f6b3a' })); top.position.set(ISLE.x, 0.35, ISLE.y); this.g.add(top);
    this.keeper = plate(this.L, this.g, KEEPER.x, KEEPER.y, '#6fe3a0');
    this.altar = plate(this.L, this.g, ALTAR.x, ALTAR.y, '#ffd36b');
    this.orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffb347', emissiveIntensity: 4 }));
    this.orb.position.set(ISLE.x, 1.6, ISLE.y); this.g.add(this.orb);
    this.bmat = new THREE.MeshStandardMaterial({ color: '#cfffe6', emissive: '#6fe3a0', emissiveIntensity: 2, transparent: true, opacity: 0 });
    this.bridge = new THREE.Mesh(new THREE.BoxGeometry(BR.x * 2, 0.12, BR.z0 - BR.z1), this.bmat); this.bridge.position.set(0, BR.y, (BR.z0 + BR.z1) / 2); this.g.add(this.bridge);
    this.bt = 0; this.carrier = null; this.delivered = false;
  }
  ground(x, z) { if (Math.abs(x) < BR.x && z < BR.z0 + 1.2 && z > BR.z1 - 1.2) return BR.y + 0.06; if (Math.hypot(x - ISLE.x, z - ISLE.y) < ISLE_R + 0.5) return 0.45; return null; }
  solid(x, z) { if (Math.hypot(x - ISLE.x, z - ISLE.y) < ISLE_R) return true; return Math.abs(x) < BR.x && z < BR.z0 + 1.2 && z > BR.z1 - 1.2 && this.bt > 0.55; }
  get title() { return 'Keeper bridge'; }
  get text() { return this.carrier ? 'Carry the Sun Orb back to the golden altar near the spawn.' : 'The light bridge holds only while someone stands on the Keeper Rune (behind the gate). Fetch the Sun Orb from the shrine isle.'; }
  drop(a) { if (this.carrier === a) { this.carrier = null; a.carry = false; } }
  logic(dt) {
    const held = near(this.L, KEEPER, 1.15); held.forEach((a) => (a.onPlate = true));
    this.bt += ((held.length ? 1 : 0) - this.bt) * Math.min(1, dt * (held.length ? 3 : 1.1));
    if (!this.carrier) for (const a of this.L.actors) if (!a.falling && a.p.distanceTo(ISLE) < 2.6) { this.carrier = a; a.carry = true; this.L.objective(); break; }
    if (this.carrier && this.carrier.p.distanceTo(ALTAR) < 1.6) { this.carrier.carry = false; this.carrier = null; this.done = true; }
  }
  botGoal(b, k) {
    const me = this.L.me;
    if (this.carrier === b) return b.p.y < BR.z0 - 0.5 ? V(0, BR.z0 + 1.5) : ALTAR;
    if (k === 0) {
      const meHold = me && me.p.distanceTo(KEEPER) < 1.2;
      if (meHold && !this.carrier) { b.wait = (b.wait || 0) + this.L.dt; if (b.wait > 1.2) return b.p.y > BR.z0 - 0.3 && Math.abs(b.p.x) > 0.5 ? V(0, BR.z0 + 0.4) : ISLE.clone().add(V(0, 2)); }
      if (me && (me.p.y < BR.z0 + 0.5 || this.carrier === me)) return KEEPER;
    }
    return null;
  }
  state() { return { b: +this.bt.toFixed(2), c: this.carrier?.id || null }; }
  apply(s) { this.bt = s.b; this.carrier = this.L.actors.find((a) => a.id === s.c) || null; if (this.carrier) this.carrier.carry = true; }
  fx(dt, t) {
    this.bmat.opacity = this.bt * 0.75; this.bridge.scale.z = Math.max(0.001, Math.min(1, this.bt * 1.3)); this.bridge.position.z = BR.z0 - (BR.z0 - BR.z1) * this.bridge.scale.z / 2;
    if (this.carrier) { const h = this.carrier.ch.root.position; this.orb.position.lerp(new THREE.Vector3(h.x, h.y + 3.9, h.z), Math.min(1, dt * 10)); }
    this.keeper.mat.emissiveIntensity = 0.5 + this.bt * 5; this.altar.mat.emissiveIntensity = 1 + Math.sin(t * 3) * 0.5; this.orb.rotation.y = t;
  }
}

const KINDS = { runes: Runes, search: Search, memory: Memory, scales: Scales, mirrors: Mirrors, lanterns: Lanterns, keeper: Keeper };

// ------------------------------------------------------------------ the generated gate
export class GenGate extends Level {
  timeLimit() { return (this.plan || gatePlan(this.opt.gate, this.n)).time; }
  spawnPoints() { return this.actors.map((_, i) => V((i - (this.n - 1) / 2) * 2.2, 12.5)); }
  diamondSpots() {
    const r = rngFrom(this.opt.gate * 31 + 5), pts = spots(r, 5, 4, 14);
    return pts.map((p, i) => [p.x, p.y, i === 4 ? null : null]);
  }
  shopSpot() { return this.shop; }
  build() {
    this.plan = gatePlan(this.opt.gate, this.n);
    const R = REALMS[this.plan.realm];
    this.w.setNight(!!R.night);
    this.puzzles = this.plan.mods.map((m, i) => new KINDS[m](this, this.plan.seeds[i], this.plan.d));
    this.mi = Math.min(this.checkpoint || 0, this.puzzles.length - 1);
    this.portalOpen = false; this.w.portalOverride = 0.12;
    this.puzzles[this.mi].enter();
    if (this.opt.gate % 3 === 0) this.shop = this.makeShop(11.5, 6);
    this.objective();
  }
  makeShop(x, z) {
    const g = new THREE.Group(), y = this.w.groundY(x, z); g.position.set(x, y, z); g.rotation.y = Math.atan2(-x, -z);
    const wood = new THREE.MeshStandardMaterial({ color: '#5a3a22' }), cloth = new THREE.MeshStandardMaterial({ color: '#b3342c', side: THREE.DoubleSide });
    for (const [px, pz] of [[-1.3, -0.8], [1.3, -0.8], [-1.3, 0.8], [1.3, 0.8]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), wood); p.position.set(px, 1.6, pz); g.add(p); }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.0, 4, 1, true), cloth); roof.position.y = 3.6; roof.rotation.y = Math.PI / 4; g.add(roof);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('◆ SHOP', '#e9c27a'), transparent: true, depthWrite: false })); sign.scale.set(2.2, 0.7, 1); sign.position.y = 4.6; g.add(sign);
    this.g.add(g); this.w.colliders.push({ x, z, r: 1.4, gen: true });
    return V(x, z);
  }
  get cur() { return this.puzzles[this.mi]; }
  objective() {
    if (!this.puzzles) return;
    const tot = this.puzzles.length + 1;
    if (this.portalOpen) this.hud.objective(tot, tot, 'Step In Together', `All ${this.n} wardens step into the portal.`);
    else this.hud.objective(this.mi + 1, tot, this.cur.title, this.cur.text);
  }
  baseGround(x, z) {
    const k = this.cur?.ground && this.cur.ground(x, z); if (k != null) return k;
    const d = Math.hypot(x - GATE.x, z - GATE.y), st = d < 4.1 ? 0.975 : d < 5.2 ? 0.625 : d < 6.3 ? 0.275 : -9;
    return Math.max(this.w.groundY(x, z), st);
  }
  solid(x, z) { return Math.hypot(x, z) < 15.3 || !!(this.cur?.solid && this.cur.solid(x, z)); }
  blocked(x, z, y) {
    if (super.blocked(x, z, y)) return true;
    if (Math.abs(z - GATE.y) < 0.65 && Math.abs(x) < 3.9) return !(this.portalOpen && Math.abs(x) < 2.6);
    return false;
  }
  route(from, to) {
    const side = (z) => (z > GATE.y + 0.8 ? 1 : z < GATE.y - 0.8 ? -1 : 0);
    const into = this.portalOpen && Math.abs(to.x) < 2.5 && Math.abs(to.y - GATE.y) < 1.5;
    if (!into && side(from.y) * side(to.y) < 0 && Math.abs(from.x) < 7.6) return V((from.x + to.x >= 0 ? 1 : -1) * 8.4, GATE.y);
    return to;
  }
  dropCarry(a) { this.cur?.drop && this.cur.drop(a); }
  respawn(a) {
    if (this.cur instanceof Keeper) { a.p.copy(KEEPER).add(V((a.i - (this.n - 1) / 2) * 1.6, 2.2)); a.y = this.groundY(a.p.x, a.p.y); a.vy = 0; a.air = false; if (a === this.me) this.hud.toast('The bridge faded beneath you!'); return; }
    super.respawn(a);
  }
  advance() {
    this.cur.exit(); this.mi++;
    if (this.mi >= this.puzzles.length) { this.mi = this.puzzles.length - 1; this.portalOpen = true; this.hud.toast('The gate wakes! Step into the portal together.', 3000); }
    else {
      this.puzzles[this.mi].enter(); this.hud.toast(`✓ Solved! Next: ${this.cur.title}`, 2600);
      if (this.mi === Math.ceil(this.puzzles.length / 2) && this.puzzles.length > 1) { this.checkpoint = this.mi; this.hud.toast('🚩 Checkpoint reached'); }
      for (const b of this.bots) { b.task = ''; b.wait = 0; b.memWait = 0; b.offT = 0; }
    }
    this.objective();
  }
  botGoal(b, k) {
    if (this.portalOpen) { const n = this.n; return V((b.i - (n - 1) / 2) * 0.9, GATE.y); }
    return this.cur.botGoal(b, k);
  }
  logic(dt) {
    this.actors.forEach((a) => (a.onPlate = false));
    if (!this.portalOpen) { this.cur.logic(dt); if (this.cur.done) this.advance(); }
    else {
      const inside = this.actors.filter((a) => !a.left && Math.abs(a.p.x) < 2.6 && Math.abs(a.p.y - GATE.y) < 1.4).length, need = this.actors.filter((a) => !a.left).length;
      this.hud.hint(inside > 0 && inside < need ? `${inside} of ${need} wardens in the portal…` : '');
      if (inside === need) this.finish();
    }
  }
  state() { return { mi: this.mi, po: this.portalOpen ? 1 : 0, s: this.cur.state(), cp: this.checkpoint }; }
  applyState(s) {
    while (this.mi < s.mi) { this.cur.exit(); this.mi++; this.puzzles[this.mi].enter(); }
    if (s.po && !this.portalOpen) { this.cur.exit(); this.portalOpen = true; }
    this.checkpoint = s.cp; this.cur.apply(s.s); this.objective();
  }
  fx(dt, t) {
    if (!this.portalOpen) { this.cur.anim(dt); this.cur.fx(dt, t); }
    this.w.portalOverride = this.portalOpen ? 1.3 : 0.12 + (this.mi / this.puzzles.length) * 0.5;
  }
  cleanup() { this.cur?.exit(); this.w.colliders = this.w.colliders.filter((c) => !c.gen && !c.owner); }
}
