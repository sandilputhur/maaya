// The two playable characters (Soorya, Nila) loaded from Blender-built GLBs.
// Each instance gets its own skeleton, materials (for colours) and animation mixer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const cache = {};
export const SCALE = 1.75; // 1.8 m character -> ~3.15 world units, matches the gate

export function loadChars(progress) {
  const loader = new GLTFLoader();
  let done = 0;
  return Promise.all(['soorya', 'nila'].map((n) => new Promise((res, rej) => loader.load(`assets/chars/${n}.glb`,
    (g) => { cache[n] = g; progress && progress(++done / 2); res(g); }, undefined, rej))));
}

export const DEFAULT_LOOK = {
  soorya: {
    base: 'soorya', hair: 1, brow: 1, nose: 1, lips: 1, top: 'top1', scarf: true, bag: true, blade: true,
    colors: { skin: '#a8714c', hair: '#1c120c', iris: '#4a2c16', lips: '#8e4a3a', shirt: '#d8cbb0', vest: '#4a2e1f', scarf: '#d9822b', pants: '#5b5a3e', boots: '#5a3a22', metal: '#e0b04a' },
  },
  nila: {
    base: 'nila', hair: 1, brow: 1, nose: 1, lips: 1, top: 'top1', cape: true, bow: true,
    colors: { skin: '#b47a56', hair: '#140d09', iris: '#3a2414', lips: '#a2463e', coat: '#2a3566', top: '#2f7f86', cape: '#1b2140', legs: '#2b2b30', boots: '#4a2f1e', trim: '#d7e4ee' },
  },
};
export const lookCopy = (l) => JSON.parse(JSON.stringify(l));

// What the creator offers. Items with a price are bought with diamonds in realm shops.
export const OPTIONS = {
  soorya: {
    hair: [['Swept', 0], ['Buzz', 0], ['Tied back', 60], ['Curly top', 80]],
    top: [['top1', 'Henley + vest', 0], ['top2', 'Henley', 0], ['top3', 'Field jacket', 120]],
    extras: [['scarf', 'Scarf'], ['bag', 'Satchel'], ['blade', 'Sun-blade']],
    colors: {
      skin: ['#a8714c', '#7d5032', '#c68e64', '#5e3a24', '#e0b090'], hair: ['#1c120c', '#3b2414', '#6b4426', '#9a9a9a'], iris: ['#4a2c16', '#2a1a0c', '#3b6b3a', '#3a5c8a'],
      lips: ['#8e4a3a', '#7a3a30', '#a05a4a'], shirt: ['#d8cbb0', '#7d8a6a', '#2f3640', '#b9483a'], vest: ['#4a2e1f', '#26323a', '#6b3a1e', '#20201f'],
      scarf: ['#d9822b', '#b3342c', '#2c6e6a', '#e9c27a'], pants: ['#5b5a3e', '#3a3f48', '#6e5a44', '#2a2a2a'], boots: ['#5a3a22', '#2e211a', '#7a5638'], metal: ['#e0b04a', '#c9c9c9', '#b87333'],
    },
  },
  nila: {
    hair: [['Braid', 0], ['High bun', 0], ['Short bob', 60], ['Loose long', 80]],
    top: [['top1', 'Long coat', 0], ['top2', 'Short jacket', 0], ['none', 'No coat', 0]],
    extras: [['cape', 'Cape'], ['bow', 'Bow']],
    colors: {
      skin: ['#b47a56', '#8a573a', '#d1a07c', '#63402a', '#e6b896'], hair: ['#140d09', '#3a2216', '#5a2d22', '#c9c4bd'], iris: ['#3a2414', '#2a1a0c', '#3b6b3a', '#3a5c8a'],
      lips: ['#a2463e', '#8a3a3a', '#c06a5a', '#6e2a3a'], coat: ['#2a3566', '#3e2a52', '#2f4a3a', '#6b2430'], top: ['#2f7f86', '#c9b98f', '#7a3b52'],
      cape: ['#1b2140', '#3b2a1e', '#5a5f6a'], legs: ['#2b2b30', '#3d3626', '#24323d'], boots: ['#4a2f1e', '#22201f', '#6e4a2e'], trim: ['#d7e4ee', '#e9c27a', '#8fd3ff'],
    },
  },
};

const ONCE = new Set(['Jump', 'Land']);

export class Character {
  constructor(look) {
    const g = cache[look.base];
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(g.scene);
    this.model.scale.setScalar(SCALE);
    this.root.add(this.model);
    this.parts = []; this.mats = {};
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        const cl = ms.map((m) => {
          if (!this.mats[m.name]) {
            const c = m.clone(); c.side = THREE.FrontSide;
            if (m.name.startsWith('hair_cards')) { c.alphaTest = 0.35; c.transparent = false; c.depthWrite = true; c.side = THREE.DoubleSide; }
            if (m.name.startsWith('hair_strand')) c.side = THREE.DoubleSide;
            this.mats[m.name] = c;
          }
          return this.mats[m.name];
        });
        o.material = Array.isArray(o.material) ? cl : cl[0];
      }
      const n = o.name || '';
      const i = n.indexOf('~');
      if (i > 0) { const [grp, variant = ''] = n.slice(0, i).split('__'); this.parts.push({ o, grp, variant }); }
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of g.animations) {
      const a = this.mixer.clipAction(clip);
      if (ONCE.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[clip.name] = a;
    }
    this.cur = null;
    this.setLook(look);
    this.play('Idle', 0);
  }

  setLook(look) {
    this.look = look;
    const m = look.base === 'soorya';
    for (const { o, grp, variant } of this.parts) {
      let show = true;
      if (grp === 'Hair' || grp === 'Brow' || grp === 'Nose' || grp === 'Lips') show = variant === String(look[grp.toLowerCase()]);
      else if (grp === 'Outfit') {
        const v = variant.split('_').join('|').split('|');
        if (v.includes('base')) show = true;
        else if (v.some((t) => t.startsWith('top'))) show = v.includes(look.top) || (m && look.top === 'top3' && v.includes('top2'));
        else show = look[v[0]] !== false;
      }
      o.visible = show;
    }
    for (const [name, hex] of Object.entries(look.colors || {})) {
      const mat = this.mats[name]; if (mat) mat.color.set(hex);
      if (name === 'hair') for (const [k, m] of Object.entries(this.mats)) if (k !== 'hair' && k.startsWith('hair')) m.color.set(hex).multiplyScalar(1.9);
      if (name === 'hair' && this.mats.hair) this.mats.hair.color.multiplyScalar(0.55); // darker roots under the strands
      if (name === 'hair' && this.mats.lash) this.mats.lash.color.set(hex).multiplyScalar(0.8);
      if (name === 'boots' && this.mats.belt) this.mats.belt.color.set(hex).multiplyScalar(0.55);
    }
  }

  play(name, fade = 0.2, speed = 1) {
    const a = this.actions[name]; if (!a) return;
    a.timeScale = speed;
    if (this.cur === name) return;
    const prev = this.actions[this.cur];
    a.reset(); a.enabled = true; a.setEffectiveWeight(1);
    if (prev && fade > 0) { a.crossFadeFrom(prev, fade, false); } else if (prev) prev.stop();
    a.play();
    this.cur = name;
  }
  update(dt) { this.mixer.update(dt); }
  dispose() { this.root.removeFromParent(); this.mixer.stopAllAction(); }
}
