// Profile, settings and room saves, all on this device (localStorage).
// Each room keeps its own progress, so one player can have many rooms with different friends.
// Every player in a room keeps a copy; when they meet again the copies are merged (furthest progress wins).
import { DEFAULT_LOOK, lookCopy } from './chars.js';

const params = new URLSearchParams(location.search);
// ?profile=friend lets two tabs on one PC act as two different players (for testing).
const NS = 'maaya:' + (params.get('profile') || 'main') + ':';
const read = (k, d) => { try { const v = localStorage.getItem(NS + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch {} };
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const profile = {
  get() {
    const p = read('profile', null) || {};
    if (!p.uid) { p.uid = uid(); write('profile', p); }
    if (!p.look) p.look = lookCopy(DEFAULT_LOOK.soorya);
    if (p.diamonds == null) p.diamonds = 0;
    if (!p.owned) p.owned = [];
    if (!p.friends) p.friends = [];
    return p;
  },
  set(p) { write('profile', p); },
  update(fn) { const p = this.get(); fn(p); this.set(p); return p; },
};

export const settings = {
  get() { return { quality: autoQuality(), bloom: true, shadows: true, motion: true, fps: 60, music: 70, sfx: 80, ...read('settings', {}) }; },
  set(s) { write('settings', s); },
};
// Pick a sensible default for this device: phones get Medium, weak phones Low.
function autoQuality() {
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  if (!mobile) return 2;
  return mem <= 3 || cores <= 4 ? 0 : 1;
}

export function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = ''; for (let i = 0; i < 6; i++) c += A[Math.floor(Math.random() * A.length)];
  return c;
}

export const rooms = {
  all() { return read('rooms', {}); },
  list() { return Object.values(this.all()).sort((a, b) => b.lastPlayed - a.lastPlayed); },
  get(code) { return this.all()[code] || null; },
  put(r) { const all = this.all(); r.lastPlayed = Date.now(); all[r.code] = r; write('rooms', all); return r; },
  remove(code) { const all = this.all(); delete all[code]; write('rooms', all); },
  create(name, role, code = newCode()) {
    return this.put({ code, name, role, partners: [], level: 1, done: {}, created: Date.now(), lastPlayed: Date.now() });
  },
  merge(mine, theirs) {
    if (!theirs) return mine;
    mine.level = Math.max(mine.level || 1, theirs.level || 1);
    for (const [n, s] of Object.entries(theirs.done || {})) mine.done[n] = Math.max(mine.done[n] || 0, s);
    return mine;
  },
  clear(code, n, stars) {
    const r = this.get(code); if (!r) return null;
    r.done[n] = Math.max(r.done[n] || 0, stars);
    r.level = Math.min(60, Math.max(r.level, n + 1));
    return this.put(r);
  },
};

export const friends = {
  list() { return profile.get().friends; },
  has(uid) { return this.list().some((f) => f.uid === uid); },
  add(f) { profile.update((p) => { if (!p.friends.some((x) => x.uid === f.uid)) p.friends.push({ uid: f.uid, name: f.name, base: f.base, added: Date.now(), lastRoom: f.lastRoom || null }); }); },
  touch(uid, room, name) { profile.update((p) => { const f = p.friends.find((x) => x.uid === uid); if (f) { f.lastRoom = room; f.lastPlayed = Date.now(); if (name) f.name = name; } }); },
  remove(uid) { profile.update((p) => { p.friends = p.friends.filter((x) => x.uid !== uid); }); },
};

export function starsOf(r) { return Object.values(r.done || {}).reduce((a, b) => a + b, 0); }
export function clearedOf(r) { return Object.keys(r.done || {}).length; }
export function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  return Math.floor(s / 86400) + ' days ago';
}
