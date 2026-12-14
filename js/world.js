// The living 3D backdrop behind every menu: a floating island at dusk with the Gate of Maaya,
// the two wardens (Soorya and Nila), orbiting crystals, fireflies, a reflective sea and bloom.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- noise ----------
function hash(x, y, z) { let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
           l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
function fbm(x, y, z, o = 5) { let a = 0, f = 1, s = 0.5; for (let i = 0; i < o; i++) { a += s * vnoise(x * f, y * f, z * f); f *= 2.03; s *= 0.5; } return a; }

// ---------- textures ----------
function waterNormals() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  const H = (x, y) => { let h = 0; for (let k = 1; k <= 6; k++) { const a = k * 1.7, f = k * 2; h += Math.sin((x * Math.cos(a) + y * Math.sin(a)) * f * Math.PI * 2 / N * 4) / k; } return h; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1);
    const n = new THREE.Vector3(-dx * 0.6, -dy * 0.6, 1).normalize(), i = (y * N + x) * 4;
    img.data[i] = (n.x * 0.5 + 0.5) * 255; img.data[i + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function glowSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function stoneTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = fbm(x / 22, y / 22, 0.5, 5), cr = Math.abs(fbm(x / 40, y / 40, 9, 3) - 0.5) < 0.02 ? 0.55 : 1;
    const v = (90 + n * 110) * cr, i = (y * N + x) * 4;
    img.data[i] = v * 0.95; img.data[i + 1] = v * 0.92; img.data[i + 2] = v * 0.88; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- portal shader ----------
const portalMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { t: { value: 0 }, c1: { value: new THREE.Color('#6fe3a0') }, c2: { value: new THREE.Color('#1f7a55') }, power: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform float t; uniform vec3 c1; uniform vec3 c2; uniform float power; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){
      vec2 p=(vUv-.5)*2.; float r=length(p); float a=atan(p.y,p.x);
      float sw = n(vec2(a*3.+r*6.-t*1.6, r*4.-t*.7))*.6 + n(vec2(a*7.-t, r*9.+t*.5))*.4;
      float core = pow(max(0.,1.-r),2.5);
      float rim = smoothstep(.75,.98,r)*smoothstep(1.,.97,r);
      vec3 col = mix(c2, c1, sw) * (.28 + sw*.7) + c1*core*1.1 + c1*rim*2.2;
      float alpha = smoothstep(1.,.94,r);
      gl_FragColor = vec4(col*alpha*power, alpha);
    }`,
});

// ---------- builders ----------
export function islandGeometry(radius, seed, detail = 48, depth = 2.4) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  const grass = new THREE.Color('#3f6b3a'), moss = new THREE.Color('#5c7f43'), rock = new THREE.Color('#5d564f'), dark = new THREE.Color('#2b2724'), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = fbm(v.x * 2.2 + seed, v.y * 2.2, v.z * 2.2, 5);
    let x = v.x * radius, z = v.z * radius, y;
    if (v.y > 0.0) {
      const edge = Math.sqrt(v.x * v.x + v.z * v.z);
      y = v.y * radius * 0.08 + (n - 0.5) * radius * 0.06 * edge;
      tmp.copy(grass).lerp(moss, n).lerp(rock, Math.max(0, edge - 0.93) * 10);
    } else {
      const sp = fbm(v.x * 5 + seed, v.z * 5, 3, 3);
      y = v.y * radius * depth * (0.6 + sp * 0.9);
      x *= 0.92 + n * 0.25; z *= 0.92 + n * 0.25;
      tmp.copy(rock).lerp(dark, Math.min(1, -v.y * 1.2 + (n - 0.5)));
    }
    p.setXYZ(i, x, y, z); col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function makeHero(color, glow) {
  const h = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05 });
  const trim = new THREE.MeshStandardMaterial({ color: '#c9a65a', roughness: 0.35, metalness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: '#8a5a3c', roughness: 0.6 });
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.9, 24, 1, true), cloth); robe.position.y = 0.95;
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.55, 6, 16), cloth); chest.position.y = 1.85;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.05, 8, 24), trim); belt.rotation.x = Math.PI / 2; belt.position.y = 1.55;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), skin); head.position.y = 2.5;
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), cloth); hood.position.set(0, 2.55, -0.04);
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1, 6, 8), cloth.clone()); cape.material.side = THREE.DoubleSide; cape.position.set(0, 1.25, -0.38); cape.rotation.x = 0.12;
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.0, 8), trim); staff.position.set(0.52, 1.5, 0.15);
  const orbMat = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 0.6, roughness: 0.2 });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 3), orbMat); orb.position.set(0.52, 3.12, 0.15);
  const light = new THREE.PointLight(glow, 0.5, 9, 2); light.position.copy(orb.position);
  for (const m of [robe, chest, head, hood, cape, staff]) { m.castShadow = true; m.receiveShadow = true; }
  h.add(robe, chest, belt, head, hood, cape, staff, orb, light);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.45, 8), new THREE.MeshStandardMaterial({ color: '#6d665d', roughness: 0.9 }));
  ped.position.y = -0.22; ped.receiveShadow = ped.castShadow = true; h.add(ped);
  const ringMat = new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.0 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.18, 48), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; h.add(ring);
  h.userData = { orbMat, light, ring, cape, active: 0, target: 0 };
  return h;
}

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.36;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = this.scene = new THREE.Scene();
    s.fog = new THREE.FogExp2(0x1d2b2a, 0.0038);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 20000);
    this.camPos = new THREE.Vector3(0, 7, 40); this.camLook = new THREE.Vector3(0, 5, 0);
    this.camPosT = this.camPos.clone(); this.camLookT = this.camLook.clone();
    this.mouse = new THREE.Vector2(); this.t = 0; this.colliders = []; this.chars = []; this.lobbyChars = []; this.play = null; this.portalOverride = null;

    this.buildSky(); this.buildSea(); this.buildIsland(); this.buildGate(); this.buildHeroes();
    this.buildDecor(); this.buildCrystals(); this.buildFireflies(); this.buildFarIslands();

    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(s, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.55, 1.05);
    this.composer.addPass(this.bloom);
    this.smaa = new SMAAPass(1, 1); this.composer.addPass(this.smaa);
    this.composer.addPass(new OutputPass());

    addEventListener('resize', () => this.resize());
    addEventListener('pointermove', (e) => { this.mouse.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); });
    this.clock = new THREE.Clock();
    this.setRealm(0, true);
    this.resize();
  }

  buildSky() {
    const sky = this.sky = new Sky(); sky.scale.setScalar(15000);
    const u = sky.material.uniforms;
    u.turbidity.value = 10; u.rayleigh.value = 3.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(89.6), THREE.MathUtils.degToRad(238));
    u.sunPosition.value.copy(this.sunDir);
    this.scene.add(sky);
    // image-based lighting from the sky itself
    const pm = new THREE.PMREMGenerator(this.renderer), envScene = new THREE.Scene(), sky2 = new Sky();
    sky2.scale.setScalar(15000); for (const k in u) sky2.material.uniforms[k].value = u[k].value;
    envScene.add(sky2);
    this.scene.environment = pm.fromScene(envScene).texture;
    this.scene.environmentIntensity = 0.8;
    // moon
    const moon = this.moon = new THREE.Mesh(new THREE.SphereGeometry(140, 48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4dc').multiplyScalar(2.2), fog: false }));
    moon.position.set(-1500, 900, -3200); this.scene.add(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: '#ffe8c0', transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(1400); halo.position.copy(moon.position); this.scene.add(halo);
    // lights
    const key = this.key = new THREE.DirectionalLight('#c6d4ff', 2.0);
    key.position.set(-22, 34, 26); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
    const sc = key.shadow.camera; sc.left = sc.bottom = -24; sc.right = sc.top = 24; sc.near = 1; sc.far = 140;
    this.scene.add(key);
    const rim = this.rim = new THREE.DirectionalLight('#ffb27a', 1.6); rim.position.copy(this.sunDir).multiplyScalar(60).setY(10); this.scene.add(rim);
    this.hemi = new THREE.HemisphereLight('#8aa0d8', '#2a1f1a', 0.35); this.scene.add(this.hemi);
  }

  buildSea() {
    const w = this.water = new Water(new THREE.PlaneGeometry(12000, 12000), {
      textureWidth: 512, textureHeight: 512, waterNormals: waterNormals(),
      sunDirection: this.sunDir.clone(), sunColor: 0xffd2a0, waterColor: 0x0c2230, distortionScale: 2.4, fog: true,
    });
    w.rotation.x = -Math.PI / 2; w.position.y = -46; w.material.uniforms.size.value = 6;
    this.scene.add(w);
  }

  buildIsland() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, map: stoneTexture() });
    m.map.repeat.set(6, 6);
    const isl = new THREE.Mesh(islandGeometry(17, 3.1, 64), m);
    isl.receiveShadow = true; isl.castShadow = true; this.scene.add(isl);
    this.island = isl;
    // grass tufts (instanced)
    const blade = new THREE.ConeGeometry(0.05, 0.55, 3); blade.translate(0, 0.27, 0);
    const gm = new THREE.MeshStandardMaterial({ color: '#5f8a45', roughness: 0.8 });
    const N = 2600, inst = new THREE.InstancedMesh(blade, gm, N), o = new THREE.Object3D(), c = new THREE.Color();
    let k = 0;
    for (let i = 0; i < N * 3 && k < N; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 15;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.abs(x) < 4.5 && z < 2 && z > -6) continue; // keep the gate plaza clear
      o.position.set(x, this.groundY(x, z) - 0.05, z); o.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * 6, (Math.random() - 0.5) * 0.4);
      o.scale.setScalar(0.6 + Math.random() * 0.9); o.updateMatrix(); inst.setMatrixAt(k, o.matrix);
      c.setHSL(0.24 + Math.random() * 0.06, 0.45, 0.22 + Math.random() * 0.15); inst.setColorAt(k, c); k++;
    }
    inst.count = k; inst.receiveShadow = true; this.scene.add(inst);
  }

  // Height of the island top at (x, z), from a grid built once from the mesh vertices.
  groundY(x, z) {
    if (!this._hg) {
      const G = 96, R = 18, hg = new Float32Array(G * G).fill(-99), p = this.island.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const gx = Math.round((p.getX(i) + R) / (2 * R) * (G - 1)), gz = Math.round((p.getZ(i) + R) / (2 * R) * (G - 1));
        if (gx < 0 || gz < 0 || gx >= G || gz >= G) continue;
        hg[gz * G + gx] = Math.max(hg[gz * G + gx], p.getY(i));
      }
      for (let k = 0; k < 4; k++) for (let i = 0; i < G * G; i++) if (hg[i] === -99) { // fill gaps from neighbours
        const n = [hg[i - 1], hg[i + 1], hg[i - G], hg[i + G]].filter((v) => v !== undefined && v !== -99);
        if (n.length) hg[i] = Math.max(...n);
      }
      this._hg = { hg, G, R };
    }
    const { hg, G, R } = this._hg;
    const fx = (x + R) / (2 * R) * (G - 1), fz = (z + R) / (2 * R) * (G - 1);
    const ix = Math.max(0, Math.min(G - 2, Math.floor(fx))), iz = Math.max(0, Math.min(G - 2, Math.floor(fz))), tx = fx - ix, tz = fz - iz;
    const h = (a, b) => { const v = hg[b * G + a]; return v === -99 ? 0 : v; };
    return (h(ix, iz) * (1 - tx) + h(ix + 1, iz) * tx) * (1 - tz) + (h(ix, iz + 1) * (1 - tx) + h(ix + 1, iz + 1) * tx) * tz;
  }

  buildGate() {
    const g = this.gate = new THREE.Group(); g.position.set(0, 0, -3); this.scene.add(g);
    const stone = new THREE.MeshStandardMaterial({ color: '#b3a894', roughness: 0.8, metalness: 0.05, map: stoneTexture() });
    // stepped platform
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(6.2 - i * 1.1, 6.5 - i * 1.1, 0.35, 10), stone);
      st.position.y = 0.1 + i * 0.35; st.castShadow = st.receiveShadow = true; g.add(st);
    }
    const base = 1.05;
    this.runeMats = [];
    const A = 3.0, B = 3.9, cy = base + B, N = 30;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
      const p0 = new THREE.Vector2(Math.cos(a0) * A, Math.sin(a0) * B), p1 = new THREE.Vector2(Math.cos(a1) * A, Math.sin(a1) * B);
      const len = p0.distanceTo(p1) * 0.96;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.75, 0.9), stone);
      const pm = new THREE.Vector2(Math.cos(am) * (A + 0.38), Math.sin(am) * (B + 0.38));
      blk.position.set(pm.x, cy + pm.y, 0); blk.rotation.z = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      if (cy + pm.y < base + 0.2) continue;
      blk.castShadow = blk.receiveShadow = true; g.add(blk);
      if (i % 2 === 0) {
        const rm = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#6fe3a0', emissiveIntensity: 2.5 });
        this.runeMats.push(rm);
        const rune = new THREE.Mesh(new THREE.BoxGeometry(len * 0.35, 0.28, 0.04), rm);
        rune.position.set(0, 0, 0.47); blk.add(rune);
        const rune2 = rune.clone(); rune2.position.z = -0.47; blk.add(rune2);
      }
    }
    // capstone
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: '#c9a65a', metalness: 1, roughness: 0.25 }));
    cap.position.set(0, cy + B + 1.2, 0); cap.scale.y = 1.6; cap.castShadow = true; g.add(cap); this.cap = cap;
    // portal surface
    this.portal = new THREE.Mesh(new THREE.PlaneGeometry(A * 2, B * 2), portalMat());
    this.portal.position.set(0, cy, 0); g.add(this.portal);
    this.portalLight = new THREE.PointLight('#6fe3a0', 30, 22, 2); this.portalLight.position.set(0, cy, 1.5); g.add(this.portalLight);
    // flanking obelisks with braziers
    this.flames = [];
    for (const sx of [-1, 1]) {
      this.colliders.push({ x: sx * 5.4, z: -1.4, r: 0.75 });
      const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 4.5, 6), stone); ob.position.set(sx * 5.4, 2.2, 1.6); ob.castShadow = ob.receiveShadow = true; g.add(ob);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.3, 0.4, 12), new THREE.MeshStandardMaterial({ color: '#3b2f25', metalness: 0.8, roughness: 0.4 }));
      bowl.position.set(sx * 5.4, 4.65, 1.6); g.add(bowl);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: new THREE.Color('#ff9a40').multiplyScalar(3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      fl.position.set(sx * 5.4, 5.15, 1.6); fl.scale.set(1.1, 1.6, 1); g.add(fl);
      const pl = new THREE.PointLight('#ff9040', 14, 14, 2); pl.position.set(sx * 5.4, 5.3, 1.9); pl.castShadow = false; g.add(pl);
      this.flames.push({ fl, pl });
    }
  }

  buildHeroes() {
    this.heroes = [makeHero('#7a3b1d', '#ffb347'), makeHero('#1e2f5c', '#8fd3ff')];
    this.heroes[0].position.set(-3.4, 1.05, 0.6); this.heroes[0].rotation.y = 0.35;
    this.heroes[1].position.set(3.4, 1.05, 0.6); this.heroes[1].rotation.y = -0.35;
    this.heroes[1].children[6].position.x = -0.52; this.heroes[1].children[7].position.x = -0.52; this.heroes[1].children[8].position.x = -0.52;
    for (const h of this.heroes) { h.position.y = 1.07; this.scene.add(h); }
  }
  setHero(i, on) { this.heroes[i].userData.target = on ? 1 : 0; }
  // Real 3D characters standing on the two title-screen pedestals
  setMenuChars(list) {
    list.forEach((ch, i) => {
      const h = this.heroes[i];
      for (let k = 0; k <= 7; k++) h.children[k].visible = false; // old placeholder body + staff + orb
      ch.root.position.set(0, 0.0, 0); ch.root.rotation.y = 0; h.add(ch.root); this.chars.push(ch);
      h.userData.ch = ch;
    });
  }
  showMenuHeroes(on) { for (const h of this.heroes) h.visible = on; }
  // Players in the lobby stand in an arc in front of the gate
  setLobbyChars(list) {
    for (const c of this.lobbyChars) { c.root.removeFromParent(); this.chars = this.chars.filter((x) => x !== c); }
    this.lobbyChars = list;
    const n = list.length;
    list.forEach((ch, i) => {
      const a = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.5;
      const x = Math.sin(a) * 5.2, z = 1.2 + Math.cos(a) * 2.2;
      ch.root.position.set(x, this.groundY(x, z) + (Math.hypot(x, z + 3) < 6.3 ? 0.275 : 0), z); ch.root.rotation.y = -a * 0.4;
      this.scene.add(ch.root); this.chars.push(ch);
    });
  }
  showLobby(on) { this.lobbyShown = on; for (const c of this.lobbyChars) c.root.visible = on; }
  setNight(on) {
    if (this.night === on) return; this.night = on;
    const u = this.sky.material.uniforms;
    const el = on ? -2.5 : 0.4, az = on ? 160 : 238;
    this.sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(az));
    u.sunPosition.value.copy(this.sunDir); u.rayleigh.value = on ? 0.6 : 3.2; u.turbidity.value = on ? 2 : 10;
    this.renderer.toneMappingExposure = on ? 0.5 : 0.36;
    this.key.color.set(on ? '#8fa8ff' : '#c6d4ff'); this.key.intensity = on ? 0.55 : 2.0;
    this.rim.intensity = on ? 0.25 : 1.6; this.hemi.intensity = on ? 0.18 : 0.35;
    this.scene.environmentIntensity = on ? 0.25 : 0.8;
    this.water.material.uniforms.sunDirection.value.copy(this.sunDir);
    this.ffMat.opacity = on ? 1 : 0.9;
  }

  buildDecor() {
    const stone = new THREE.MeshStandardMaterial({ color: '#7d756b', roughness: 0.9, map: stoneTexture() });
    // broken pillars in a ring
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 11 + Math.random() * 2.5;
      const x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 6 || (Math.abs(x) < 4.5 && z < 0)) continue;
      this.colliders.push({ x, z, r: 0.85 });
      const h = 2 + Math.random() * 4.5;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, h, 10), stone);
      p.position.set(x, this.groundY(x, z) + h / 2 - 0.2, z); p.rotation.set((Math.random() - 0.5) * 0.25, 0, (Math.random() - 0.5) * 0.25);
      p.castShadow = p.receiveShadow = true; this.scene.add(p);
      if (Math.random() > 0.4) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 1.6), stone); cap.position.set(0, h / 2 + 0.2, 0); cap.castShadow = true; p.add(cap);
      }
    }
    // ancient trees with glowing fruit
    const bark = new THREE.MeshStandardMaterial({ color: '#3d2c22', roughness: 0.95 });
    const leaf = new THREE.MeshStandardMaterial({ color: '#3e7048', roughness: 0.8, flatShading: true });
    this.fruitMat = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#6fe3a0', emissiveIntensity: 3 });
    const spots = [[-11.5, -8], [11, -9], [-13.5, 1], [-7, -13], [7.5, -13.5]];
    for (const [x, z] of spots) {
      const t = new THREE.Group(), s = 0.6 + Math.random() * 0.3;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.55, 4, 8), bark); trunk.position.y = 2; trunk.rotation.z = (Math.random() - 0.5) * 0.3; trunk.castShadow = true; t.add(trunk);
      for (let k = 0; k < 6; k++) {
        const f = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 + Math.random() * 0.9, 1), leaf);
        f.position.set((Math.random() - 0.5) * 2.6, 4 + Math.random() * 1.8, (Math.random() - 0.5) * 2.6); f.castShadow = true; t.add(f);
      }
      for (let k = 0; k < 7; k++) {
        const fr = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), this.fruitMat);
        fr.position.set((Math.random() - 0.5) * 3, 3.2 + Math.random() * 1.4, (Math.random() - 0.5) * 3); t.add(fr);
      }
      t.scale.setScalar(s); t.position.set(x, this.groundY(x, z) - 0.1, z); this.scene.add(t); this.colliders.push({ x, z, r: 0.9 });
    }
    // scattered rocks
    const rk = new THREE.MeshStandardMaterial({ color: '#6b645c', roughness: 0.95, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + Math.random() * 0.6, 0), rk);
      r.position.set(x, this.groundY(x, z), z); r.rotation.set(Math.random(), Math.random(), Math.random()); r.castShadow = r.receiveShadow = true; this.scene.add(r);
    }
  }

  buildCrystals() {
    this.crystalMat = new THREE.MeshPhysicalMaterial({ color: '#bfffe0', emissive: '#6fe3a0', emissiveIntensity: 1.6, roughness: 0.08, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.92 });
    this.crystals = [];
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.crystalMat); c.scale.y = 2.1;
      c.userData = { a: (i / 7) * Math.PI * 2, r: 7.5 + (i % 2) * 1.2, y: 6 + (i % 3) * 1.4, sp: 0.12 + (i % 3) * 0.03 };
      this.scene.add(c); this.crystals.push(c);
    }
  }

  buildFireflies() {
    const N = 420, pos = new Float32Array(N * 3); this.ffSeed = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * 22;
      this.ffSeed[i * 3] = Math.cos(a) * d; this.ffSeed[i * 3 + 1] = 0.5 + Math.random() * 12; this.ffSeed[i * 3 + 2] = Math.sin(a) * d;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.ffMat = new THREE.PointsMaterial({ size: 0.17, map: glowSprite(), color: new THREE.Color('#bfffd8').multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.ff = new THREE.Points(g, this.ffMat); this.scene.add(this.ff);
  }

  buildFarIslands() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    this.far = [];
    const spots = [[-90, 18, -160, 14], [120, 32, -220, 20], [-200, 50, -90, 16], [180, 4, -40, 10], [40, 60, -380, 26], [-60, -8, 120, 9]];
    for (const [x, y, z, r] of spots) {
      const isl = new THREE.Mesh(islandGeometry(r, x * 0.01, 20, 1.6), m); isl.position.set(x * 2.2, y * 1.6, z * 2.2);
      isl.userData = { y: y * 1.6, ph: Math.random() * 6 }; this.scene.add(isl); this.far.push(isl);
      // waterfall glow
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.15, r * 3), new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.25, depthWrite: false }));
      fall.position.set(r * 0.5, -r * 1.4, r * 0.6); isl.add(fall);
    }
  }

  setRealm(i, instant = false) {
    const R = [
      ['#6fe3a0', '#1f7a55', 0x1d2b2a], ['#4fc3ff', '#1b4f8a', 0x152436], ['#ff7a3c', '#8a2b12', 0x2e1a16],
      ['#ffd36b', '#9a6a1c', 0x2b2632], ['#a8e6ff', '#3c6f96', 0x1c2633], ['#b77cff', '#4a1f7a', 0x1a1428],
    ][i];
    this.realmT = { c1: new THREE.Color(R[0]), c2: new THREE.Color(R[1]), fog: new THREE.Color(R[2]) };
    if (instant) this.applyRealm(1);
  }
  applyRealm(k) {
    const T = this.realmT, u = this.portal.material.uniforms;
    u.c1.value.lerp(T.c1, k); u.c2.value.lerp(T.c2, k); this.scene.fog.color.lerp(T.fog, k);
    for (const m of this.runeMats) m.emissive.lerp(T.c1, k);
    this.crystalMat.emissive.lerp(T.c1, k); this.fruitMat.emissive.lerp(T.c1, k);
    this.portalLight.color.lerp(T.c1, k); this.ffMat.color.lerp(T.c1.clone().lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(3), k);
  }

  // Camera shots for each screen
  shot(name) {
    const S = {
      title: [[0, 6.5, 34], [0, 6.2, 0]],
      rooms: [[19, 8.5, 24], [-2, 5.5, -2]],
      lobby: [[0, 4.6, 15.5], [0, 2.6, -1]],
      map: [[-6, 26, 30], [0, 4, -3]],
      level: [[0, 5.2, 6.5], [0, 4.9, -3]],
      creator: innerWidth < innerHeight ? [[0, 2.6, 16.5], [0, 0.9, 9]] : [[2.2, 2.4, 15.6], [2.2, 1.9, 9]],
      settings: [[-20, 6, 20], [2, 5, -2]],
    }[name] || [[0, 6.5, 34], [0, 6.2, 0]];
    this.camPosT.set(...S[0]); this.camLookT.set(...S[1]);
  }

  setQuality(q, opts = {}) {
    const dpr = Math.min(devicePixelRatio || 1, [0.75, 1, 1.5, 2][q]);
    this.basePR = dpr; this.renderer.setPixelRatio(dpr * (this.dyn || 1));
    this.renderer.shadowMap.enabled = q > 0 && opts.shadows !== false;
    this.key.castShadow = this.renderer.shadowMap.enabled;
    this.key.shadow.mapSize.setScalar([512, 1024, 2048, 4096][q]); if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    this.bloom.enabled = opts.bloom !== false && q > 0;
    this.smaa.enabled = q >= 2;
    this.water.material.uniforms.distortionScale.value = q >= 2 ? 2.4 : 1.2;
    this.motion = opts.motion !== false;
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 62 : 48; this.camera.updateProjectionMatrix();
  }

  start() {
    let last = performance.now(), check = 0;
    this.dyn = 1; this.ftAvg = 16;
    const loop = (now) => {
      requestAnimationFrame(loop);
      const cap = this.fpsCap || 60, budget = 1000 / cap;
      if (now - last < budget - 2) return;            // frame cap (30 = battery saver)
      const ft = now - last; last = now;
      this.ftAvg += (Math.min(ft, 100) - this.ftAvg) * 0.05;
      check += ft;
      if (check > 2000) {                               // every 2 s: adapt resolution to keep frames smooth
        check = 0;
        const old = this.dyn;
        if (this.ftAvg > budget * 1.25 && this.dyn > 0.55) this.dyn = Math.max(0.55, this.dyn - 0.12);
        else if (this.ftAvg < budget * 1.05 && this.dyn < 1) this.dyn = Math.min(1, this.dyn + 0.06);
        if (old !== this.dyn) this.applyRes();
      }
      this.frame();
    };
    requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => { last = performance.now(); this.clock.getDelta(); });
  }
  applyRes() { this.renderer.setPixelRatio(this.basePR * this.dyn); this.resize(); }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05); this.t += dt; const t = this.t;
    // camera glide + breathing + mouse parallax
    const k = 1 - Math.pow(0.0015, dt);
    if (this.play) this.play.update(dt, t); else {
    this.camPos.lerp(this.camPosT, k * 0.9); this.camLook.lerp(this.camLookT, k);
    const sway = this.motion ? 1 : 0;
    this.camera.position.set(this.camPos.x + Math.sin(t * 0.15) * 1.2 * sway + this.mouse.x * 0.8 * sway, this.camPos.y + Math.sin(t * 0.21) * 0.35 * sway - this.mouse.y * 0.4 * sway, this.camPos.z);
    this.camera.lookAt(this.camLook);
    }

    this.applyRealm(1 - Math.pow(0.05, dt));
    this.portal.material.uniforms.t.value = t;
    this.portal.material.uniforms.power.value = this.portalOverride ?? 1 + (this.heroes[0].userData.active + this.heroes[1].userData.active) * 0.35;
    this.portalLight.intensity = 26 + Math.sin(t * 2.3) * 4;
    this.cap.rotation.y = t * 0.5; this.cap.position.y = 10.05 + Math.sin(t) * 0.15;
    this.water.material.uniforms.time.value = t * 0.6;
    for (const { fl, pl } of this.flames) { const f = 1 + Math.sin(t * 13 + fl.position.x) * 0.08 + Math.sin(t * 7.1) * 0.06; fl.scale.set(1.1 * f, 1.6 * f, 1); pl.intensity = 14 * f; }
    for (const c of this.crystals) {
      const u = c.userData, a = u.a + t * u.sp;
      c.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 0.8 + u.a) * 0.5, -3 + Math.sin(a) * u.r * 0.6); c.rotation.y = t * 0.6 + u.a;
    }
    for (const h of this.heroes) {
      const u = h.userData; u.active += (u.target - u.active) * Math.min(1, dt * 3);
      u.orbMat.emissiveIntensity = 0.6 + u.active * 7 + Math.sin(t * 3) * 0.3 * u.active;
      u.light.intensity = 0.5 + u.active * 9; u.ring.material.opacity = u.active * (0.6 + Math.sin(t * 2.5) * 0.25);
      u.cape.rotation.x = 0.12 + Math.sin(t * 1.3 + h.position.x) * 0.04;
    }
    if (!this.play) for (const c of this.chars) c.update(dt);
    for (const isl of this.far) isl.position.y = isl.userData.y + Math.sin(t * 0.25 + isl.userData.ph) * 1.5;
    const p = this.ff.geometry.attributes.position, s = this.ffSeed;
    for (let i = 0; i < p.count; i++) {
      const ph = i * 1.37;
      p.setXYZ(i, s[i * 3] + Math.sin(t * 0.4 + ph) * 1.2, s[i * 3 + 1] + Math.sin(t * 0.7 + ph * 2) * 0.6, s[i * 3 + 2] + Math.cos(t * 0.35 + ph) * 1.2);
    }
    p.needsUpdate = true;
    this.composer.render(dt);
  }
}
