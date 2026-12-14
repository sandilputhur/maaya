// Portal flight between gates, in three parts:
//  1. ENTER  – the wardens run into the portal on the island; it flares and pulls them in (flash).
//  2. WARP   – a deep wormhole: nebula walls with energy veins, spiral light currents, warp-speed star streaks.
//              The camera flies just ahead of the wardens, looking back at them, with speed shake.
//  3. EXIT   – a light at the end grows until it fills the screen; they drop into the next gate.
import * as THREE from 'three';
import { Character } from './chars.js';
import { glowSprite } from './world.js';

const NOISE = `
  float h3(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
    return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y), f.z); }
  float fbm(vec3 p){ float a = 0., s = .5; for (int i = 0; i < 5; i++) { a += s*n3(p); p *= 2.03; s *= .5; } return a; }`;

const wallMat = (c1, c2) => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float t; uniform vec3 c1; uniform vec3 c2; varying vec2 vUv; ${NOISE}
    void main(){
      float a = vUv.y*6.2831853;
      vec3 P = vec3(cos(a)*1.6, sin(a)*1.6, vUv.x*90. - t*6.);
      vec3 Q = vec3(cos(a + vUv.x*14. - t*.8)*2.2, sin(a + vUv.x*14. - t*.8)*2.2, vUv.x*40. - t*3.);
      float neb = fbm(P);
      float veins = pow(1. - abs(2.*n3(Q*2.1) - 1.), 10.) + .5*pow(1. - abs(2.*n3(Q*4.3 + 7.) - 1.), 14.);
      vec3 col = vec3(.008,.004,.02) + c2*pow(neb, 1.8)*1.1 + c1*veins*1.05 + vec3(1.)*pow(neb, 7.)*.5;
      col += c1*pow(max(0., n3(P*6. + vec3(0,0,-t*20.)) - .78), 2.)*30.;            // sparkles in the walls
      gl_FragColor = vec4(col, 1.);
    }`,
});
const swirlMat = (c1) => new THREE.ShaderMaterial({
  side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(c1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float t; uniform vec3 c1; varying vec2 vUv; ${NOISE}
    void main(){
      float s = fract(vUv.y*5. + vUv.x*60. - t*1.3);
      float band = smoothstep(.0, .02, s) * smoothstep(.09, .02, s);
      float m = n3(vec3(vUv.x*200. - t*30., vUv.y*8., t*.5));
      gl_FragColor = vec4(c1*band*m*1.4, 1.);
    }`,
});

export class PortalFlight {
  constructor(world, players, colors, onDone, duration = 7.2) {
    this.w = world; this.onDone = onDone; this.T = duration; this.t = 0; this.colors = colors;
    this.flashEl = document.getElementById('flash');
    world.play = this; world.showMenuHeroes(false); world.showLobby(false);
    // ---- part 1: on the island, running into the portal
    this.enterT = 1.6; this.phase = 'enter';
    this.chars = players.map((p, i) => {
      const ch = new Character(p.look); world.scene.add(ch.root);
      const n = players.length, x = (i - (n - 1) / 2) * 1.3;
      ch.root.position.set(x, world.groundY(x, 3.6) + 0.6, 3.6); ch.root.rotation.y = Math.PI; ch.play('Run', 0);
      return { ch, x, ph: Math.random() * 6, off: new THREE.Vector2(Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)).multiplyScalar(n > 1 ? 1.4 + n * 0.12 : 0) };
    });
    this.camFrom = world.camera.position.clone();
    // ---- part 2: the wormhole (built now, far above the world)
    const g = this.g = new THREE.Group(); g.position.set(0, 4000, 0); g.visible = false; world.scene.add(g);
    const pts = []; for (let i = 0; i <= 12; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.55) * 7, Math.cos(i * 0.4) * 5, -i * 80));
    this.curve = new THREE.CatmullRomCurve3(pts);
    this.wall = wallMat(colors[0], colors[1]); this.swirl = swirlMat(colors[0]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(this.curve, 600, 11, 48, false), this.wall));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(this.curve, 600, 7.5, 48, false), this.swirl));
    // spiral light currents
    this.fil = new THREE.Group(); g.add(this.fil);
    const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(colors[0]).multiplyScalar(2.2), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (let k = 0; k < 5; k++) {
      const sp = []; for (let i = 0; i <= 300; i++) { const u = i / 300, p = this.curve.getPointAt(u), a = u * 40 + (k / 5) * Math.PI * 2, r = 5.5 + Math.sin(u * 30 + k) * 1.2; sp.push(p.clone().add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0))); }
      this.fil.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 900, 0.05, 5, false), fm));
    }
    // warp-speed streaks
    this.NS = 420; this.streak = []; const pos = new Float32Array(this.NS * 6), col = new Float32Array(this.NS * 6);
    const c1 = new THREE.Color(colors[0]), white = new THREE.Color('#ffffff');
    for (let i = 0; i < this.NS; i++) {
      this.streak.push({ s: Math.random() * 0.3, a: Math.random() * Math.PI * 2, r: 1.5 + Math.random() * 8.5 });
      const c = c1.clone().lerp(white, Math.random() * 0.8).multiplyScalar(1.6);
      col.set([c.r, c.g, c.b, c.r * 0.1, c.g * 0.1, c.b * 0.1], i * 6);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.lines.frustumCulled = false; g.add(this.lines);
    // the light at the end
    this.endGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: new THREE.Color(colors[0]).lerp(new THREE.Color('#fff'), 0.6).multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.endGlow.position.copy(this.curve.getPointAt(1)); this.endGlow.scale.setScalar(60); g.add(this.endGlow);
    // close the entrance with the portal they came through (so the camera never sees out of the tunnel)
    const p0 = this.curve.getPointAt(0), t0 = this.curve.getTangentAt(0);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(colors[1]).multiplyScalar(0.4), fog: false, side: THREE.DoubleSide }));
    cap.position.copy(p0).addScaledVector(t0, -2); cap.lookAt(p0.clone().add(t0)); g.add(cap);
    const back = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: new THREE.Color(colors[0]).multiplyScalar(2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    back.position.copy(p0).addScaledVector(t0, -1); back.scale.setScalar(26); g.add(back);
    this.key = new THREE.PointLight(colors[0], 70, 30, 2); g.add(this.key);
    this.fill = new THREE.PointLight('#ffffff', 25, 20, 2); g.add(this.fill);
    this.fov0 = world.camera.fov;
  }

  flash(on, ms) { if (!this.flashEl) return; this.flashEl.classList.toggle('on', on); if (ms) setTimeout(() => this.flashEl.classList.remove('on'), ms); }

  update(dt) {
    try { this.step(dt); } catch (e) { console.error(e); this.flash(false); this.end(); }
  }
  step(dt) {
    this.t += dt;
    const W = this.w, cam = W.camera;
    if (this.phase === 'enter') {
      const k = Math.min(1, this.t / this.enterT);
      W.portalOverride = 1.3 + k * k * 4;
      for (const c of this.chars) {
        const r = c.ch.root, z = 3.6 - k * 7.2;
        r.position.z = z; r.position.x = c.x * (1 - k * 0.7); r.position.y = Math.max(W.groundY(r.position.x, z), z < 3 ? 0.975 : 0.6) + Math.max(0, k - 0.65) * 3;
        r.visible = z > -2.9;
        if (k > 0.6) r.scale.setScalar(Math.max(0.05, 1 - (k - 0.6) * 1.8));
        c.ch.update(dt);
      }
      const camTo = new THREE.Vector3(0, 3.6, 4.5);
      cam.position.lerpVectors(this.camFrom, camTo, 1 - Math.pow(1 - k, 2)); cam.lookAt(0, 4.6, -3);
      cam.fov = this.fov0 + k * 10; cam.updateProjectionMatrix();
      if (this.t > this.enterT - 0.2 && !this.flashed1) { this.flashed1 = true; this.flash(true); }
      if (this.t >= this.enterT) this.startWarp();
      return;
    }
    // ---- warp
    const T = this.T, tw = this.t - this.enterT, D = T - this.enterT, x = Math.min(1, tw / D);
    const u = 0.02 + 0.93 * (x * x * 0.45 + x * 0.55);                    // accelerate
    const speed = 0.45 + x * 1.2;
    this.wall.uniforms.t.value = this.t * (1 + x); this.swirl.uniforms.t.value = this.t * (1 + x);
    const c = this.curve.getPointAt(u), tan = this.curve.getTangentAt(u);
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(tan, up).normalize(), upv = new THREE.Vector3().crossVectors(side, tan).normalize();
    const roll = this.t * 0.6;
    for (const k of this.chars) {
      const o = k.off.clone().rotateAround(new THREE.Vector2(), roll);
      const p = c.clone().addScaledVector(side, o.x).addScaledVector(upv, o.y + Math.sin(this.t * 2.2 + k.ph) * 0.25);
      k.ch.root.position.copy(p);
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), tan.clone().negate(), upv);
      k.ch.root.quaternion.setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.25));
      k.ch.root.rotateZ(Math.sin(this.t * 1.7 + k.ph) * 0.15);
      k.ch.update(dt);
    }
    this.fil.rotation.z = 0; // currents are baked as spirals; the scrolling shaders make them flow
    // streaks: flow past, recycle ahead of the wardens
    const pos = this.lines.geometry.attributes.position.array;
    for (let i = 0; i < this.NS; i++) {
      const s = this.streak[i];
      if (s.s < u - 0.01 || s.s > 0.995) { s.s = Math.min(0.99, u + 0.005 + Math.random() * 0.12); s.a = Math.random() * Math.PI * 2; s.r = 1.5 + Math.random() * 8.5; }
      const s2 = Math.min(0.999, s.s + 0.002 + speed * 0.006);
      const p1 = this.curve.getPointAt(Math.min(0.998, s.s)), p2 = this.curve.getPointAt(s2);
      const ox = Math.cos(s.a + this.t * 0.4) * s.r, oy = Math.sin(s.a + this.t * 0.4) * s.r;
      pos[i * 6] = p1.x + ox; pos[i * 6 + 1] = p1.y + oy; pos[i * 6 + 2] = p1.z;
      pos[i * 6 + 3] = p2.x + ox; pos[i * 6 + 4] = p2.y + oy; pos[i * 6 + 5] = p2.z;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
    // camera: just ahead of the wardens looking back at them, swinging behind them for the exit
    const front = Math.max(0, 1 - Math.max(0, x - 0.72) / 0.2);
    const ahead = this.curve.getPointAt(Math.min(0.999, u + 0.012));
    const behind = this.curve.getPointAt(Math.max(0, u - 0.02));
    const camFront = ahead.clone().addScaledVector(upv, 1.6).addScaledVector(side, 2.2);
    const camBack = behind.clone().addScaledVector(upv, 1.4);
    const cp = camBack.clone().lerp(camFront, front);
    const shake = 0.05 + x * 0.12;
    cp.x += (Math.sin(this.t * 31) + Math.sin(this.t * 17.3)) * shake; cp.y += Math.cos(this.t * 27.1) * shake;
    cam.position.copy(cp).add(this.g.position);
    const look = c.clone().lerp(this.curve.getPointAt(Math.min(0.999, u + 0.05)), 1 - front).add(this.g.position);
    cam.lookAt(look);
    cam.fov = this.fov0 + 18 + x * 14; cam.updateProjectionMatrix();
    this.key.position.copy(ahead); this.fill.position.copy(c).addScaledVector(upv, 3);
    this.endGlow.material.opacity = 0.3 + x * x * 0.9; this.endGlow.scale.setScalar(60 + x * x * 160);
    if (tw === dt && this.flashEl) this.flash(false);
    if (this.t > T - 0.45 && !this.flashed2) { this.flashed2 = true; this.flash(true); this.onFlash && this.onFlash(); }
    if (this.t >= T) this.end();
  }
  startWarp() {
    this.phase = 'warp'; this.g.visible = true;
    for (const c of this.chars) { c.ch.root.removeFromParent(); this.g.add(c.ch.root); c.ch.root.scale.setScalar(1); c.ch.root.visible = true; c.ch.play('Fly', 0); }
    this.w.portalOverride = null;
    setTimeout(() => this.flash(false), 120);
  }
  end() {
    if (this.ended) return; this.ended = true;
    this.w.scene.remove(this.g); for (const k of this.chars) k.ch.dispose(); this.w.play = null; this.w.portalOverride = null;
    this.w.resize(); // restores the normal field of view
    this.onDone();
  }
}
