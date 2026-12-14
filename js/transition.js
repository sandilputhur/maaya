// Portal flight between gates: the wardens fly through a twisting tunnel of light,
// then a flash, and they drop into the next gate.
import * as THREE from 'three';
import { Character } from './chars.js';
import { glowSprite } from './world.js';

export class PortalFlight {
  constructor(world, players, colors, onDone, duration = 6.5) {
    this.w = world; this.onDone = onDone; this.T = duration; this.t = 0; this.g = new THREE.Group();
    this.g.position.set(0, 3000, 0); world.scene.add(this.g);
    // twisting path
    const pts = []; for (let i = 0; i <= 14; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.9) * 18, Math.cos(i * 0.7) * 12, -i * 40));
    this.curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(this.curve, 500, 13, 40, false);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(colors[0]) }, c2: { value: new THREE.Color(colors[1]) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float t; uniform vec3 c1; uniform vec3 c2; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec2 p = vec2(vUv.x*60. - t*14., vUv.y*6.283*2. + vUv.x*8. + t*1.5);
          float a = n(p*vec2(.6,1.)) * .6 + n(p*vec2(1.7,2.3)) * .4;
          float streak = pow(n(vec2(vUv.x*240. - t*60., vUv.y*40.)), 6.) * 3.;
          vec3 col = mix(c2*.35, c1, a) * (.55 + a) + c1 * streak;
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.g.add(new THREE.Mesh(tube, this.mat));
    // sparkles
    const N = 600, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const q = this.curve.getPoint(Math.random()); pos.set([q.x + (Math.random() - 0.5) * 14, q.y + (Math.random() - 0.5) * 14, q.z], i * 3); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.g.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.6, map: glowSprite(), color: new THREE.Color(colors[0]).multiplyScalar(2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
    // the wardens, in a loose formation around the path
    this.chars = players.map((p, i) => {
      const ch = new Character(p.look); ch.play('Fly', 0); this.g.add(ch.root);
      const a = (i / players.length) * Math.PI * 2;
      return { ch, off: new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(players.length > 1 ? 2.2 : 0), ph: Math.random() * 6 };
    });
    this.light = new THREE.PointLight(colors[0], 60, 40, 2); this.g.add(this.light);
    world.play = this; world.showMenuHeroes(false);
  }
  update(dt) {
    this.t += dt; const T = this.T;
    const u = Math.min(0.98, (this.t / T) * (this.t / T) * 0.5 + (this.t / T) * 0.5); // speeds up
    this.mat.uniforms.t.value = this.t;
    const c = this.curve.getPointAt(u), tan = this.curve.getTangentAt(u);
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(tan, up).normalize(), upv = new THREE.Vector3().crossVectors(side, tan).normalize();
    const roll = this.t * 0.9;
    for (const k of this.chars) {
      const o = k.off.clone().rotateAround(new THREE.Vector2(), roll);
      const p = c.clone().addScaledVector(side, o.x).addScaledVector(upv, o.y + Math.sin(this.t * 2 + k.ph) * 0.3);
      k.ch.root.position.copy(p);
      // lie along the flight direction, head first
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), tan.clone().negate(), upv);
      k.ch.root.quaternion.setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.15));
      k.ch.update(dt);
    }
    const back = this.curve.getPointAt(Math.max(0, u - 0.035));
    const cam = this.w.camera; cam.position.copy(back).add(this.g.position).addScaledVector(upv, 1.6);
    cam.lookAt(c.clone().add(this.g.position).addScaledVector(tan, 6));
    this.light.position.copy(c);
    if (this.t > T - 0.6 && !this.flashed) { this.flashed = true; this.onFlash && this.onFlash(); }
    if (this.t >= T) this.end();
  }
  end() {
    if (this.ended) return; this.ended = true;
    this.w.scene.remove(this.g); for (const k of this.chars) k.ch.dispose(); this.w.play = null;
    this.onDone();
  }
}
