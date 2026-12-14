// Playable gates. Each one scales with the number of players (2–6).
import * as THREE from 'three';
import { Level, V } from './level.js';
import { islandGeometry, glowSprite } from './world.js';

const GATE = V(0, -3);
const stoneMat = () => new THREE.MeshStandardMaterial({ color: '#a89d8a', roughness: 0.85 });

function runePlate(level, pos, color, h0) {
  const grp = new THREE.Group(); grp.position.set(pos.x, (h0 ?? level.w.groundY(pos.x, pos.y)) + 0.02, pos.y);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.22, 24), stoneMat()); base.receiveShadow = true; grp.add(base);
  const mat = new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 40), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.13; grp.add(ring);
  const glyph = new THREE.Mesh(new THREE.CircleGeometry(0.42, 6), mat); glyph.rotation.x = -Math.PI / 2; glyph.position.y = 0.12; grp.add(glyph);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 10, 20, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  pillar.position.y = 5; grp.add(pillar);
  level.g.add(grp); return { grp, mat, pillar, on: 0, pos };
}
const COLORS = ['#ffb347', '#8fd3ff', '#6fe3a0', '#ff7aa8', '#c59bff', '#ffe066'];

// Little merchant stall: the realm shop
function shopStall(level, x, z) {
  const g = new THREE.Group(); const y = level.w.groundY(x, z); g.position.set(x, y, z); g.rotation.y = Math.atan2(-x, -z);
  const wood = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.8 });
  const cloth = new THREE.MeshStandardMaterial({ color: '#b3342c', roughness: 0.9, side: THREE.DoubleSide });
  for (const [px, pz] of [[-1.3, -0.8], [1.3, -0.8], [-1.3, 0.8], [1.3, 0.8]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), wood); p.position.set(px, 1.6, pz); p.castShadow = true; g.add(p); }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.0, 4, 1, true), cloth); roof.position.y = 3.6; roof.rotation.y = Math.PI / 4; g.add(roof);
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 1.0), wood); table.position.set(0, 1.1, 0.5); g.add(table);
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: ['#d9822b', '#2a3566', '#e9c27a', '#2f7f86', '#6b2430'][i] })); c.position.set(-1 + i * 0.5, 1.33, 0.5); g.add(c); }
  const lamp = new THREE.PointLight('#ffb35a', 6, 8, 2); lamp.position.set(0, 2.6, 0.6); g.add(lamp);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('◆ SHOP', '#e9c27a'), transparent: true, depthWrite: false })); sign.scale.set(2.2, 0.7, 1); sign.position.y = 4.6; g.add(sign);
  level.g.add(g); level.w.colliders.push({ x, z, r: 1.4, tmp: true });
  return V(x, z);
}
export function textTex(text, color = '#fff', w = 256, h = 80, font = 'bold 44px Georgia') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,12,16,.7)'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 18); g.fill();
  g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function cleanupColliders(w) { w.colliders = w.colliders.filter((c) => !c.tmp); }

// gate ring / portal collision shared by gates that end in the portal
function gateBlocked(level, x, z) {
  if (Math.abs(z - GATE.y) < 0.65 && Math.abs(x) < 3.9) return !(level.portalOpen && Math.abs(x) < 2.6);
  return false;
}
function gateRoute(level, from, to) {
  const side = (z) => (z > GATE.y + 0.8 ? 1 : z < GATE.y - 0.8 ? -1 : 0);
  const into = level.portalOpen && Math.abs(to.x) < 2.5 && Math.abs(to.y - GATE.y) < 1.5;
  if (!into && side(from.y) * side(to.y) < 0 && Math.abs(from.x) < 7.6) return V((from.x + to.x >= 0 ? 1 : -1) * 8.4, GATE.y);
  return to;
}
function portalSpots(n) { return Array.from({ length: n }, (_, i) => V((i - (n - 1) / 2) * 0.9, GATE.y)); }
function inPortal(a) { return Math.abs(a.p.x) < 2.6 && Math.abs(a.p.y - GATE.y) < 1.4; }

// =====================================================================================
// Gate 1 — The Waking Gate
// =====================================================================================
const ISLE = V(0, -36), ISLE_R = 5.4, BR = { x: 1.25, z0: -14.2, z1: -31.2, y: 0.35 }, KEEPER = V(0, -12.2), ALTAR = V(0, 1.4);

export class Gate1 extends Level {
  timeLimit() { return 150 + 15 * (this.n - 2); }
  spawnPoints(cp) {
    if (cp >= 3) return this.actors.map((_, i) => V((i - (this.n - 1) / 2) * 2.2, 3.5));
    return this.actors.map((_, i) => V((i - (this.n - 1) / 2) * 2.2, 12.5));
  }
  diamondSpots() {
    return [[-12, 7, null], [12.5, -2, null], [ISLE.x + 3.4, ISLE.y + 1.5, 1.6], [-6, -9, null], [9, 10.5, this.w.groundY(9, 10.5) + 2.9]];
  }
  shopSpot() { return this.shop; }
  build() {
    const g = this.g, n = this.n;
    this.w.setNight(false);
    const isle = new THREE.Mesh(islandGeometry(6, 7.7, 28, 2.4), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    isle.position.set(ISLE.x, 0, ISLE.y); isle.receiveShadow = isle.castShadow = true; g.add(isle);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 1.1, 8), stoneMat()); ped.position.set(ISLE.x, 0.55, ISLE.y); g.add(ped);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 2 + (i % 2), 6), stoneMat()); p.position.set(ISLE.x + Math.cos(a) * 3.6, 1, ISLE.y + Math.sin(a) * 3.6); g.add(p); }
    this.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), new THREE.MeshStandardMaterial({ color: '#fff0c0', emissive: '#ffb347', emissiveIntensity: 4, roughness: 0.1 }));
    this.crystal.scale.y = 1.6; this.crystal.position.set(ISLE.x, 1.75, ISLE.y); g.add(this.crystal);
    this.crystal.add(new THREE.PointLight('#ffb347', 10, 9, 2));
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#ffc46b', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beam.position.set(ISLE.x, 30, ISLE.y); g.add(this.beam);
    // one rune stone per player, in an arc south of the gate
    this.runes = Array.from({ length: n }, (_, i) => {
      const a = Math.PI * (0.18 + 0.64 * (n === 1 ? 0.5 : i / (n - 1)));
      return runePlate(this, V(-Math.cos(a) * 8.2, 3 + Math.sin(a) * 6.5), COLORS[i]);
    });
    this.keeper = runePlate(this, KEEPER, '#6fe3a0'); this.keeper.grp.visible = false;
    const len = BR.z0 - BR.z1;
    this.bridgeMat = new THREE.MeshStandardMaterial({ color: '#cfffe6', emissive: '#6fe3a0', emissiveIntensity: 2, transparent: true, opacity: 0, roughness: 0.2 });
    this.bridge = new THREE.Mesh(new THREE.BoxGeometry(BR.x * 2, 0.12, len), this.bridgeMat); this.bridge.position.set(0, BR.y, (BR.z0 + BR.z1) / 2); this.bridge.scale.z = 0.001; g.add(this.bridge);
    this.bridgeT = 0; this.carrier = null; this.placed = 0; this.portalOpen = false;
    this.w.portalOverride = 0.12;
    this.shop = shopStall(this, 11.5, 6);
    this.stone(-12, 7, 1.0); this.stone(9, 10.5, 1.7, 1.0); this.stone(7.4, 12.3, 0.85, 0.9);
    if (this.checkpoint >= 3) { this.stage = 3; this.keeper.grp.visible = true; this.runes.forEach((r) => (r.on = 1)); this.carrier = 'altar'; this.placed = 0; this.stage = 3.5; }
    this.objective();
  }
  objective() {
    const s = Math.floor(this.stage), n = this.n;
    const O = {
      1: ['Twin Runes', n === 2 ? 'Stand on the two rune stones at the same time.' : `All ${n} wardens must stand on the ${n} rune stones at the same time.`],
      2: ['The Keeper Rune', 'The bridge lasts only while someone holds the Keeper Rune. Bring back the Heart Crystal.'],
      3: ['Wake the Gate', 'Carry the Heart Crystal to the altar in front of the gate.'],
      4: ['Step In Together', n === 2 ? 'Both wardens step into the portal.' : `All ${n} wardens step into the portal.`],
    }[s];
    this.hud.objective(s, 4, O[0], O[1]);
  }
  baseGround(x, z) {
    if (Math.abs(x) < BR.x && z < BR.z0 + 1.2 && z > BR.z1 - 1.2) return BR.y + 0.06;
    if (Math.hypot(x - ISLE.x, z - ISLE.y) < ISLE_R + 0.5) return 0.42;
    const d = Math.hypot(x - GATE.x, z - GATE.y), st = d < 4.1 ? 0.975 : d < 5.2 ? 0.625 : d < 6.3 ? 0.275 : -9;
    return Math.max(this.w.groundY(x, z), st);
  }
  solid(x, z) {
    if (Math.hypot(x, z) < 15.3 || Math.hypot(x - ISLE.x, z - ISLE.y) < ISLE_R) return true;
    return Math.abs(x) < BR.x && z < BR.z0 + 1.2 && z > BR.z1 - 1.2 && this.bridgeT > 0.55;
  }
  blocked(x, z, y) { return super.blocked(x, z, y) || gateBlocked(this, x, z) || Math.hypot(x - ISLE.x, z - ISLE.y) < 1.1; }
  route(f, t) { return gateRoute(this, f, t); }
  dropCarry(a) { if (this.carrier === a) { this.carrier = null; a.carry = false; this.crystal.position.set(ISLE.x, 1.75, ISLE.y); } }
  respawn(a) {
    if (this.stage === 2) { a.p.copy(KEEPER).add(V((a.i - (this.n - 1) / 2) * 1.6, 2)); a.y = this.groundY(a.p.x, a.p.y); a.vy = 0; a.air = false; if (a === this.me) this.hud.toast('The bridge faded beneath you. Hold the Keeper Rune while crossing!'); }
    else super.respawn(a);
  }

  botGoal(b, k) {
    const humans = this.actors.filter((a) => !a.bot), me = this.me;
    if (this.stage === 1) {
      const claimed = new Set();
      for (const h of humans) { let bi = -1, bd = 4.5; this.runes.forEach((r, i) => { const d = h.p.distanceTo(r.pos); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) claimed.add(bi); }
      if (!claimed.size) return null; // wait for the player to pick a stone first
      const free = this.runes.map((r, i) => i).filter((i) => !claimed.has(i));
      const mine = free[k];
      if (mine == null) return null;
      if (b.task !== 'rune') { b.task = 'rune'; if (k === 0) this.botSay(b, this.n === 2 ? "You take that rune, I'll take the other one!" : 'Everyone to a rune stone!'); }
      return this.runes[mine].pos;
    }
    if (this.stage === 2) {
      if (this.carrier === b) { b.task = 'return'; return b.p.y < BR.z0 - 0.5 ? V(0, BR.z0 + 1.5) : ALTAR; }
      const meFar = me && me.p.y < BR.z0 + 0.5 && this.carrier !== me;
      const meHold = me && me.p.distanceTo(KEEPER) < 1.2;
      if (k === 0) {
        if (meHold && !this.carrier) {
          b.wait += this.dt;
          if (b.wait > 1.2 && b.task !== 'fetch') { this.botSay(b, "Hold the rune! I'll get the crystal."); b.task = 'fetch'; }
        } else b.wait = 0;
        if (b.task === 'fetch' && !this.carrier) return b.p.y > BR.z0 - 0.3 && Math.abs(b.p.x) > 0.5 ? V(0, BR.z0 + 0.4) : ISLE.clone().add(V(0, 1.9));
        if (meFar || (this.carrier === me && me.p.y < BR.z0 + 1)) { if (b.task !== 'keep') this.botSay(b, "Go! I'll hold the Keeper Rune so the bridge stays."); b.task = 'keep'; return KEEPER; }
      }
      b.task = 'follow'; return null;
    }
    if (this.stage === 3 || this.stage === 3.5) { if (this.carrier === b) return ALTAR; return null; }
    if (this.stage === 4) { if (b.task !== 'portal' && k === 0) this.botSay(b, 'The gate is awake! Step into the light together.'); b.task = 'portal'; return portalSpots(this.n)[b.i]; }
    return null;
  }

  logic(dt, t) {
    const on = (p, r = 1.15) => this.actors.filter((a) => !a.falling && !a.air && a.p.distanceTo(p) < r);
    this.actors.forEach((a) => (a.onPlate = false));
    if (this.stage === 1) {
      this.runes.forEach((r) => { const occ = on(r.pos); occ.forEach((a) => (a.onPlate = true)); r.target = occ.length ? 1 : 0; });
      if (this.runes.every((r) => r.on > 0.9)) {
        this.setStage(2); this.keeper.grp.visible = true;
        this.hud.toast('The runes answer each other… a path of light wakes to the north!', 3500);
        if (this.bots[0]) setTimeout(() => this.botSay(this.bots[0], 'Look, the Keeper Rune behind the gate! Whoever stands on it holds the bridge.', 4.5), 1200);
      }
    }
    if (this.stage >= 2) {
      const held = on(KEEPER).length > 0; on(KEEPER).forEach((a) => (a.onPlate = true));
      this.bridgeT += ((held ? 1 : 0) - this.bridgeT) * Math.min(1, dt * (held ? 3 : 1.1));
      this.keeper.target = held ? 1 : 0;
    }
    if (this.stage === 2 && !this.carrier) for (const a of this.actors) if (!a.falling && a.p.distanceTo(ISLE) < 3.2) {
      this.carrier = a; a.carry = true; this.hud.toast(a === this.me ? 'You took the Heart Crystal! Bring it back to the gate.' : `${a.name} took the Heart Crystal!`);
      if (a.bot) this.botSay(a, 'Got it! Keep holding, I am coming back.', 3);
      break;
    }
    if (this.carrier && this.carrier !== 'altar' && this.stage === 2 && this.carrier.p.y > BR.z0 + 1) this.setStage(3, 3);
    if (this.stage === 3 && this.carrier && this.carrier !== 'altar' && this.carrier.p.distanceTo(ALTAR) < 2.6) {
      this.carrier.carry = false; this.carrier = 'altar'; this.stage = 3.5; this.placed = 0; this.hud.toast('The Heart Crystal rises into the gate…', 2500);
    }
    if (this.stage === 3.5) { this.placed += dt; if (this.placed > 2.2) { this.portalOpen = true; this.setStage(4); } }
    if (this.stage === 4) {
      const inside = this.actors.filter(inPortal).length;
      this.hud.hint(inside > 0 && inside < this.n ? `${inside} of ${this.n} wardens in the portal…` : '');
      if (inside === this.n) this.finish();
    }
  }
  state() { return { st: this.stage, b: +this.bridgeT.toFixed(2), r: this.runes.map((r) => r.target ? 1 : 0), k: this.keeper.target ? 1 : 0, c: this.carrier === 'altar' ? 'altar' : this.carrier?.id || null, pl: +this.placed.toFixed(2), po: this.portalOpen ? 1 : 0 }; }
  applyState(s) {
    if (s.st !== this.stage) { this.stage = s.st; if (s.st >= 2) this.keeper.grp.visible = true; this.objective(); }
    this.bridgeT = s.b; this.runes.forEach((r, i) => (r.target = s.r[i])); this.keeper.target = s.k; this.placed = s.pl; this.portalOpen = !!s.po;
    this.carrier = s.c === 'altar' ? 'altar' : this.actors.find((a) => a.id === s.c) || null;
  }
  fx(dt, t) {
    for (const r of [...this.runes, this.keeper]) {
      r.on += ((this.stage > 1 && r !== this.keeper ? 1 : r.target || 0) - r.on) * Math.min(1, dt * 6);
      r.mat.emissiveIntensity = 0.4 + r.on * 5; r.pillar.material.opacity = this.stage === 1 ? r.on * 0.12 : r === this.keeper ? r.on * 0.1 : 0.04;
    }
    this.bridgeMat.opacity = this.bridgeT * 0.75; this.bridge.scale.z = Math.max(0.001, Math.min(1, this.bridgeT * 1.3));
    this.bridge.position.z = BR.z0 - (BR.z0 - BR.z1) * this.bridge.scale.z / 2;
    if (this.carrier && this.carrier !== 'altar') { const h = this.carrier.ch.root.position; this.crystal.position.lerp(new THREE.Vector3(h.x, h.y + 3.9, h.z), Math.min(1, dt * 10)); }
    if (this.carrier === 'altar') { this.crystal.position.lerp(new THREE.Vector3(0, 4.95, GATE.y + 0.3), Math.min(1, dt * 1.5)); this.w.portalOverride = Math.min(1.4, 0.12 + this.placed * 0.6); if (this.portalOpen) this.crystal.visible = false; }
    this.crystal.rotation.y = t * 1.5; this.beam.material.opacity = this.stage === 2 && !this.carrier ? 0.18 : 0;
  }
  cleanup() { cleanupColliders(this.w); }
}

// =====================================================================================
// Gate 2 — Lanterns of the Lost (night). One warden reads the order on the Seer Stone,
// the others light the lanterns in that order. Wrong lantern: all go dark, -10 s.
// =====================================================================================
const GLYPHS = ['☾', '☀', '✦', '♆', '❖', '☘', '♛', '⚘', '✧', '♒', '⚚', '☄'];
const GNAMES = ['Moon', 'Sun', 'Star', 'Trident', 'Diamond', 'Leaf', 'Crown', 'Flower', 'Spark', 'Wave', 'Staff', 'Comet'];
const SEER = V(0, 11.5);

export class Gate2 extends Level {
  timeLimit() { return 180 + 15 * (this.n - 2); }
  spawnPoints(cp) { return this.actors.map((_, i) => V((i - (this.n - 1) / 2) * 2.2, cp >= 1 ? 6 : 13.5)); }
  diamondSpots() { return [[-13, -4, null], [12.8, 3, null], [0, 15, null], [-8.5, 10.5, this.w.groundY(-8.5, 10.5) + 3.0], [8.2, -10.5, null], [-4, -13.5, null]]; }
  build() {
    const n = this.n;
    this.w.setNight(true);
    // seed from the room code + gate so all players get the same puzzle
    let seed = 0; for (const ch of String(this.opt.seed || 'maaya')) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const L = Math.min(12, 6 + n), K = Math.min(L, 3 + n);
    const order = [...Array(12).keys()].sort(() => rnd() - 0.5).slice(0, L);
    this.lanterns = order.map((gi, i) => {
      const a = -Math.PI * 0.08 + (Math.PI * 2 * i) / L, r = 11 + (i % 2) * 1.2;
      let x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 1;
      if (Math.abs(x) < 4.5 && z > 8) z = 7.2;
      return this.makeLantern(x, z, gi);
    });
    this.seq = [...this.lanterns.keys()].sort(() => rnd() - 0.5).slice(0, K);
    this.lit = 0; this.portalOpen = false; this.seerOn = false;
    this.seer = runePlate(this, SEER, '#c59bff');
    this.tablet = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(this.seq.map((i) => GLYPHS[this.lanterns[i].gi]).join(' '), '#e8d8ff', 640, 120, 'bold 70px "Segoe UI Symbol", serif'), transparent: true, opacity: 0, depthWrite: false }));
    this.tablet.scale.set(6.5, 1.2, 1); this.tablet.position.set(SEER.x, this.w.groundY(SEER.x, SEER.y) + 5.2, SEER.y); this.g.add(this.tablet);
    this.w.portalOverride = 0.1;
    this.stone(-8.5, 10.5, 1.6, 1.0); this.stone(-10.2, 12.2, 0.8, 0.9);
    if (this.checkpoint >= 1) { this.lit = Math.floor(K / 2); this.lanterns.forEach((l, i) => (l.on = this.seq.slice(0, this.lit).includes(i) ? 1 : 0)); }
    this.objective();
  }
  makeLantern(x, z, gi) {
    const y = this.w.groundY(x, z), g = new THREE.Group(); g.position.set(x, y, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.6, 6), new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.8 })); post.position.y = 1.3; post.castShadow = true; g.add(post);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.7, 6, 1, true), new THREE.MeshStandardMaterial({ color: '#2a2016', metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide, wireframe: false })); cage.position.y = 2.95; g.add(cage);
    const flameMat = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb347', emissiveIntensity: 0 });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), flameMat); flame.position.y = 2.95; flame.scale.y = 1.5; g.add(flame);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: '#ffb347', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(3); halo.position.y = 2.95; g.add(halo);
    const plaque = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(GLYPHS[gi], '#e8d8ff', 128, 128, 'bold 84px "Segoe UI Symbol", serif'), transparent: true, depthWrite: false })); plaque.scale.setScalar(1.1); plaque.position.y = 4.1; g.add(plaque);
    this.g.add(g); this.w.colliders.push({ x, z, r: 0.35, tmp: true });
    return { g, x, z, gi, flameMat, halo, on: 0, pos: V(x, z), light: null };
  }
  objective() {
    const K = this.seq?.length || 0;
    if (!this.portalOpen) this.hud.objective(Math.min(3, 1 + (this.lit > 0 ? 1 : 0) + (this.lit >= Math.ceil(K / 2) ? 1 : 0)), 4, 'Lanterns of the Lost',
      `One warden stands on the Seer Stone (south) and reads the symbols in the sky. The others light the lanterns in that order. ${this.lit}/${K} lit.`);
    else this.hud.objective(4, 4, 'Step In Together', `All ${this.n} wardens step into the portal.`);
  }
  blocked(x, z, y) { return super.blocked(x, z, y) || gateBlocked(this, x, z); }
  route(f, t) { return gateRoute(this, f, t); }
  botGoal(b, k) {
    const humans = this.actors.filter((a) => !a.bot), me = this.me;
    if (this.portalOpen) return portalSpots(this.n)[b.i];
    const humanSeer = humans.some((h) => h.p.distanceTo(SEER) < 1.3);
    const nextIdx = this.seq[this.lit];
    if (!humanSeer && k === 0) { // first AI reads the stone and calls out the order
      if (b.p.distanceTo(SEER) < 1.2 && b.task !== 'seer') { b.task = 'seer'; this.sayOrder(b); }
      if (b.p.distanceTo(SEER) < 1.2 && b.sayT <= 0.2) this.sayOrder(b);
      return SEER;
    }
    if (humanSeer) { // you read it; the AIs light the lanterns in order
      if (k === 0 && b.task !== 'light') { b.task = 'light'; this.botSay(b, 'Tell us the order — we will light them!', 3); }
      return nextIdx != null && k === 0 ? this.lanterns[nextIdx].pos.clone().add(V(0, 0.8)) : null;
    }
    return null;
  }
  sayOrder(b) {
    const left = this.seq.slice(this.lit).map((i) => `${GLYPHS[this.lanterns[i].gi]} ${GNAMES[this.lanterns[i].gi]}`);
    this.botSay(b, left.length ? 'Next: ' + left.slice(0, 3).join(' → ') + (left.length > 3 ? ' …' : '') : 'All lit! To the portal!', 5);
  }
  logic(dt) {
    const near = (p, r) => this.actors.filter((a) => !a.falling && a.p.distanceTo(p) < r);
    this.actors.forEach((a) => (a.onPlate = false));
    const onSeer = near(SEER, 1.15); onSeer.forEach((a) => (a.onPlate = true));
    this.seerOn = onSeer.length > 0;
    this.seerIds = onSeer.map((a) => a.id);
    if (!this.portalOpen) {
      for (let i = 0; i < this.lanterns.length; i++) {
        const l = this.lanterns[i]; if (l.on) continue;
        const who = near(l.pos, 1.5)[0]; if (!who) continue;
        if (i === this.seq[this.lit]) {
          l.on = 1; this.lit++; this.hud.toast(`${GLYPHS[l.gi]} lit (${this.lit}/${this.seq.length})`);
          const bot0 = this.bots.find((b) => b.task === 'seer'); if (bot0) this.sayOrder(bot0);
          if (this.lit === Math.ceil(this.seq.length / 2)) this.setStage(2, 1);
          if (this.lit === this.seq.length) { this.portalOpen = true; this.hud.toast('All lanterns burn… the gate wakes!', 3000); }
          this.objective();
        } else if (!this.lanterns.some((x, j) => j === i && x.wrongT > 0)) {
          l.wrongT = 2; this.lit = 0; this.lanterns.forEach((x) => (x.on = 0));
          this.timeLeft = Math.max(1, this.timeLeft - 10);
          this.hud.toast('Wrong lantern! They all go dark (−10 s)'); this.opt.net?.send('ev', { k: 'wrong' }); this.objective();
        }
      }
      for (const l of this.lanterns) if (l.wrongT > 0) l.wrongT -= dt;
    } else {
      const inside = this.actors.filter(inPortal).length;
      this.hud.hint(inside > 0 && inside < this.n ? `${inside} of ${this.n} wardens in the portal…` : '');
      if (inside === this.n) this.finish();
    }
  }
  state() { return { lit: this.lit, on: this.lanterns.map((l) => l.on), po: this.portalOpen ? 1 : 0, se: this.seerIds || [] }; }
  applyState(s) {
    const ch = s.lit !== this.lit || !!s.po !== this.portalOpen;
    this.lit = s.lit; this.portalOpen = !!s.po; this.lanterns.forEach((l, i) => (l.on = s.on[i])); this.seerIds = s.se;
    if (ch) this.objective();
  }
  onEvent(m) { super.onEvent(m); if (m.k === 'wrong') this.hud.toast('Wrong lantern! They all go dark (−10 s)'); }
  fx(dt, t) {
    let lights = 0;
    for (const l of this.lanterns) {
      const k = l.on ? 1 : 0; l.cur = (l.cur || 0) + (k - (l.cur || 0)) * Math.min(1, dt * 5);
      l.flameMat.emissiveIntensity = l.cur * (5 + Math.sin(t * 13 + l.x) * 0.8); l.halo.material.opacity = l.cur * 0.7;
      if (l.on && lights < 4) { if (!l.light) { l.light = new THREE.PointLight('#ffb35a', 0, 12, 2); l.light.position.set(l.x, l.g.position.y + 3, l.z); this.g.add(l.light); } l.light.intensity = 14 * l.cur; lights++; }
      else if (l.light) l.light.intensity = 0;
    }
    // only the warden(s) on the Seer Stone see the symbols (in multiplayer). In AI preview you see them while you stand there.
    const meSees = this.me && (this.seerIds || []).includes(this.me.id);
    this.tablet.material.opacity += ((meSees ? 1 : 0) - this.tablet.material.opacity) * Math.min(1, dt * 4);
    this.seer.on += ((this.seerOn || (this.seerIds || []).length ? 1 : 0) - this.seer.on) * Math.min(1, dt * 6);
    this.seer.mat.emissiveIntensity = 0.5 + this.seer.on * 5; this.seer.pillar.material.opacity = this.seer.on * 0.12;
    this.w.portalOverride = this.portalOpen ? 1.3 : 0.1 + (this.lit / this.seq.length) * 0.4;
  }
  clientFx() { this.seerOn = (this.seerIds || []).length > 0; }
  cleanup() { cleanupColliders(this.w); }
}

import { GenGate, gateInfo } from './gen.js';
import { GATE_COUNT } from './levels.js';
// Gates 1–2 are hand-built; 3–210 come from the generator.
export function gateClass(n) { return n === 1 ? Gate1 : n === 2 ? Gate2 : n >= 3 && n <= GATE_COUNT ? GenGate : null; }
export function gateMeta(n, players) {
  if (n === 1) return { time: 150 + 15 * (players - 2), puzzles: ['Rune stones', 'Keeper bridge', 'Heart Crystal'] };
  if (n === 2) return { time: 180 + 15 * (players - 2), puzzles: ['Seer & lanterns'] };
  return gateInfo(n, players);
}
