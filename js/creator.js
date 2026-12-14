// Character creator + realm shop. Two base characters (Soorya / Nila); change hair style and colour,
// skin, eyes, brows, nose, lips, outfit style, outfit colours and extras. Premium items cost diamonds
// and can only be bought at a realm shop (inside gates).
import * as THREE from 'three';
import { Character, DEFAULT_LOOK, OPTIONS, lookCopy } from './chars.js';
import { profile } from './saves.js';

const COLOR_PRICE = 30;
const LABEL = { skin: 'Skin', hair: 'Hair colour', iris: 'Eyes', lips: 'Lip colour', shirt: 'Shirt', vest: 'Vest / jacket', scarf: 'Scarf', pants: 'Trousers', boots: 'Boots', metal: 'Metal',
  coat: 'Coat', top: 'Top', cape: 'Cape', legs: 'Leggings', trim: 'Trim' };
const TABS = { Face: ['skin', 'iris', 'lips'], Hair: ['hair'], Outfit: null };

export class Creator {
  constructor(world, el, onClose) {
    this.w = world; this.el = el; this.onClose = onClose; this.ch = null; this.tab = 'Hair'; this.shop = false;
    this.drag = null;
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('.cr-panel')) return; this.drag = e.clientX; });
    addEventListener('pointermove', (e) => { if (this.drag != null && this.ch) { this.ch.root.rotation.y += (e.clientX - this.drag) * 0.01; this.drag = e.clientX; } });
    addEventListener('pointerup', () => (this.drag = null));
  }
  open(shop = false, look = null, target = null) {
    this.shop = shop; this.target = target;
    const p = profile.get();
    this.look = lookCopy(look || p.look);
    this.makeChar();
    this.render();
  }
  makeChar() {
    if (this.target) { this.ch = this.target; return; }
    if (this.ch) this.ch.dispose();
    this.ch = new Character(this.look);
    this.ch.root.position.set(0, this.w.groundY(0, 9) , 9);
    this.w.scene.add(this.ch.root); this.w.chars.push(this.ch);
    this.ch.play('Idle', 0);
    if (!this.lamp) { this.lamp = new THREE.PointLight('#ffe2c4', 60, 14, 2); this.lamp.position.set(1.5, 4.2, 13.5); }
    this.w.scene.add(this.lamp);
  }
  close(save) {
    if (save) profile.update((p) => { p.look = this.look; });
    if (this.ch && !this.target) { this.w.chars = this.w.chars.filter((c) => c !== this.ch); this.ch.dispose(); }
    if (this.target && !save) this.target.setLook(profile.get().look);
    this.ch = null; if (this.lamp) this.lamp.removeFromParent();
    this.onClose(save ? this.look : null);
  }
  owned(key) { return profile.get().owned.includes(key); }
  price(kind, i, base) {
    if (kind === 'hair') return OPTIONS[base].hair[i - 1][1];
    if (kind === 'top') return OPTIONS[base].top.find((t) => t[0] === i)?.[2] || 0;
    if (kind === 'color') return i >= 3 ? COLOR_PRICE : 0;
    return 0;
  }
  // try to use an item: free, owned, or buy in a shop
  want(key, price, apply) {
    if (!price || this.owned(key)) { apply(); this.update(); return; }
    if (!this.shop) { this.toast(`◆ ${price} — buy it at a realm shop inside a gate`); return; }
    const p = profile.get();
    if (p.diamonds < price) { this.toast(`Not enough diamonds (you have ◆ ${p.diamonds}, need ${price})`); return; }
    profile.update((q) => { q.diamonds -= price; q.owned.push(key); });
    this.toast(`Bought! ◆ ${price}`); apply(); this.update();
  }
  toast(t) { const el = this.el.querySelector('.cr-toast'); el.textContent = t; el.classList.add('show'); clearTimeout(this.tt); this.tt = setTimeout(() => el.classList.remove('show'), 2200); }
  update() { this.ch.setLook(this.look); this.render(); }

  render() {
    const b = this.look.base, O = OPTIONS[b], p = profile.get();
    const lock = (key, price) => (price && !this.owned(key) ? `<i class="lk">◆${price}</i>` : '');
    let body = '';
    if (this.tab === 'Hair') {
      body += `<div class="cr-row"><span>Style</span><div class="cr-chips">${O.hair.map(([n, pr], i) => `<button class="chip2 ${this.look.hair === i + 1 ? 'on' : ''}" data-hair="${i + 1}">${n}${lock(`${b}:hair:${i + 1}`, pr)}</button>`).join('')}</div></div>`;
      body += `<div class="cr-row"><span>Brows</span><div class="cr-chips">${['Soft arch', 'Straight', 'High arch'].map((n, i) => `<button class="chip2 ${this.look.brow === i + 1 ? 'on' : ''}" data-brow="${i + 1}">${n}</button>`).join('')}</div></div>`;
    }
    if (this.tab === 'Face') {
      body += `<div class="cr-row"><span>Nose</span><div class="cr-chips">${['Classic', 'Small', 'Broad'].map((n, i) => `<button class="chip2 ${this.look.nose === i + 1 ? 'on' : ''}" data-nose="${i + 1}">${n}</button>`).join('')}</div></div>`;
      body += `<div class="cr-row"><span>Lips</span><div class="cr-chips">${['Classic', 'Thin', 'Full'].map((n, i) => `<button class="chip2 ${this.look.lips === i + 1 ? 'on' : ''}" data-lips="${i + 1}">${n}</button>`).join('')}</div></div>`;
    }
    if (this.tab === 'Outfit') {
      body += `<div class="cr-row"><span>Style</span><div class="cr-chips">${O.top.map(([id, n, pr]) => `<button class="chip2 ${this.look.top === id ? 'on' : ''}" data-top="${id}">${n}${lock(`${b}:top:${id}`, pr)}</button>`).join('')}</div></div>`;
      body += `<div class="cr-row"><span>Extras</span><div class="cr-chips">${O.extras.map(([k, n]) => `<button class="chip2 ${this.look[k] !== false ? 'on' : ''}" data-extra="${k}">${n}</button>`).join('')}</div></div>`;
    }
    const colorKeys = this.tab === 'Outfit' ? Object.keys(O.colors).filter((k) => !['skin', 'hair', 'iris', 'lips'].includes(k)) : TABS[this.tab];
    for (const k of colorKeys) {
      body += `<div class="cr-row"><span>${LABEL[k]}</span><div class="cr-sw">${O.colors[k].map((c, i) => {
        const key = `${b}:color:${k}:${c}`, pr = this.price('color', i);
        return `<button class="sw ${this.look.colors[k] === c ? 'on' : ''} ${pr && !this.owned(key) ? 'lock' : ''}" style="background:${c}" data-ck="${k}" data-c="${c}" data-i="${i}" title="${pr && !this.owned(key) ? '◆ ' + pr : ''}"></button>`;
      }).join('')}</div></div>`;
    }
    this.el.innerHTML = `
      <div class="cr-panel panel">
        <div class="cr-head"><b>${this.shop ? '◆ Realm Shop' : 'Your Character'}</b><span class="wallet">◆ ${p.diamonds}</span></div>
        <div class="cr-base" style="">
          <button class="base ${b === 'soorya' ? 'on' : ''}" data-base="soorya">☀ Soorya</button>
          <button class="base ${b === 'nila' ? 'on' : ''}" data-base="nila">☾ Nila</button>
        </div>
        <div class="cr-tabs">${Object.keys(TABS).map((t) => `<button class="${t === this.tab ? 'on' : ''}" data-tab="${t}">${t}</button>`).join('')}</div>
        <div class="cr-body">${body}</div>
        <div class="row"><button class="btn ghost" data-act="reset">Default look</button><button class="btn gold" data-act="done">${this.shop ? 'Done shopping' : 'Save'}</button></div>
        <p class="hint" style="margin:10px 0 0">${this.shop ? 'Items with ◆ cost diamonds you found in the gates.' : 'Drag the character to turn around. ◆ items are sold at realm shops inside gates.'}</p>
      </div>
      <div class="cr-toast"></div>`;
    const q = (s) => this.el.querySelectorAll(s);
    q('[data-base]').forEach((x) => (x.onclick = () => { if (x.dataset.base === b) return; this.look = lookCopy(DEFAULT_LOOK[x.dataset.base]); this.makeChar(); this.render(); }));
    q('[data-tab]').forEach((x) => (x.onclick = () => { this.tab = x.dataset.tab; this.render(); }));
    q('[data-hair]').forEach((x) => (x.onclick = () => { const i = +x.dataset.hair; this.want(`${b}:hair:${i}`, this.price('hair', i, b), () => (this.look.hair = i)); }));
    q('[data-brow]').forEach((x) => (x.onclick = () => { this.look.brow = +x.dataset.brow; this.update(); }));
    q('[data-nose]').forEach((x) => (x.onclick = () => { this.look.nose = +x.dataset.nose; this.update(); }));
    q('[data-lips]').forEach((x) => (x.onclick = () => { this.look.lips = +x.dataset.lips; this.update(); }));
    q('[data-top]').forEach((x) => (x.onclick = () => { const id = x.dataset.top; this.want(`${b}:top:${id}`, this.price('top', id, b), () => (this.look.top = id)); }));
    q('[data-extra]').forEach((x) => (x.onclick = () => { const k = x.dataset.extra; this.look[k] = this.look[k] === false; this.update(); }));
    q('[data-ck]').forEach((x) => (x.onclick = () => { const k = x.dataset.ck, c = x.dataset.c, i = +x.dataset.i; this.want(`${b}:color:${k}:${c}`, this.price('color', i), () => (this.look.colors[k] = c)); }));
    q('[data-act]').forEach((x) => (x.onclick = () => {
      if (x.dataset.act === 'reset') { this.look = lookCopy(DEFAULT_LOOK[b]); this.update(); }
      else this.close(true);
    }));
  }
}
