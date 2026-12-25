// L'orage : ciel bouché, grandes vagues, pluie, éclairs et tonnerre. Tout part d'une seule force, k, de 0 à 1.
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, smooth } from './geo.js';
import { HEAD, MINI, U, WAVE } from './sea.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
// Couleurs du gros temps, de nuit.
const TON = { uSunCol: V(0.05, 0.07, 0.10), uAmb: V(0.030, 0.046, 0.062), uSkyTop: V(0.0035, 0.0060, 0.0100), uSkyHor: V(0.0130, 0.0205, 0.0270), uCloud: V(0.0125, 0.0185, 0.0255), uWater: V(0.0020, 0.0170, 0.0260) };
const VENT = V(4.2, -11.5, -3.1);

export class Orage {
  constructor({ scene, sea, sound, calm }) {
    this.sea = sea; this.S = sound; this.calm = calm; this.k = 0; this.vise = 0; this.vite = 0.05; this.gros = 0; this.f = 0; this.dir = V(0.3, 0.5, 0.8).normalize(); this.tE = 6; this.coups = []; this.file = []; this.t = 0; this.auto = true; this.silence = 0; this.son = null; this.film = 0; this.dFilm = V(0, 1, 0);
    this.pluie(scene); this.foudre(scene);
  }
  pluie(scene) {
    const N = MINI ? 850 : 2600, M = MINI ? 160 : 420, g = new THREE.InstancedBufferGeometry(), s = new Float32Array((N + M) * 4), r = Math.random; for (let i = 0; i < N + M; i++) s.set([r(), r(), r(), i < N ? r() : 2 + r()], i * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('g', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N + M;
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `${HEAD}${WAVE} attribute vec4 g; varying vec4 q; varying vec2 c; void main(){ c=position.xy; float a=0.; vec3 P; vec3 cam=cameraPosition;
        if(g.w<1.5){ vec3 B=vec3(24.,15.,24.),v=vec3(${VENT.x.toFixed(1)},${VENT.y.toFixed(1)},${VENT.z.toFixed(1)})*(.85+.3*g.w); P=mod(g.xyz*B+v*uTime-cam,B)-B*.5+cam; vec3 d=normalize(v),E=cam-P; float D=length(E); vec3 l=normalize(cross(d,E)); P+=l*position.x*(.0032+D*.00075)+d*(position.y-.5)*(.45+.5*g.x);
          a=step(g.w,uOrage*1.25-.32)*smoothstep(.5,1.6,D)*smoothstep(12.,7.,D)*.55; }
        else { float per=.42,T=uTime/per+g.x*7.,i=floor(T),f=T-i; vec2 z=(vec2(hash(g.y*31.+i*.713),hash(g.z*47.+i*.391))-.5); z=normalize(z+1e-4)*pow(length(z)*1.41,1.2)*15.; vec2 w=cam.xz+z; float y=wave(w,6,0.).z; vec3 u=vec3(0.,1.,0.),E=cam-vec3(w.x,y,w.y),l=normalize(cross(u,E)); float h=sin(f*3.14159); P=vec3(w.x,y+.01,w.y)+l*position.x*(.006+.020*f)+u*position.y*h*.10; a=step(g.w-2.,uOrage*1.25-.32)*(1.-f)*.45; }
        vec3 rd=normalize(P-cam); float D=length(P-cam),to=uTorch*smoothstep(.80,.985,dot(rd,uTorchDir))/(1.+D*D*.03),fa=uFeux[0].w*2.2/(1.+dot(uFeux[0].xyz-P,uFeux[0].xyz-P)*.7);
        q=vec4(uSkyHor*2.2+uSunCol*.10+vec3(1.,.94,.84)*to*1.7+vec3(1.,.6,.28)*fa,a); gl_Position=a<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: 'precision highp float; varying vec4 q; varying vec2 c; void main(){ float e=1.-abs(c.x); gl_FragColor=vec4(q.rgb*q.a*e*smoothstep(0.,.25,c.y)*smoothstep(1.,.6,c.y),0.); }' });
    const e = (this.eau = new THREE.Mesh(g, m)); e.frustumCulled = false; e.renderOrder = 20; e.layers.set(1); e.visible = false; e.userData.ombre = false; scene.add(e);
  }
  foudre(scene) {
    const g = new THREE.BufferGeometry(); this.nB = 90; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.nB * 12), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.nB * 8), 2)); const I = []; for (let i = 0; i < this.nB; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setIndex(I);
    this.uB = { value: 0 }; const m = new THREE.ShaderMaterial({ uniforms: { k: this.uB }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'varying vec2 c; void main(){ c=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'precision highp float; uniform float k; varying vec2 c; void main(){ float e=abs(c.x); gl_FragColor=vec4((vec3(.45,.6,1.)*pow(max(1.-e,0.),3.)*1.1+vec3(9.)*smoothstep(.22,.05,e))*k*c.y,0.); }' });
    const b = (this.trait = new THREE.Mesh(g, m)); b.frustumCulled = false; b.renderOrder = 5; b.layers.set(1); b.visible = false; b.userData.ombre = false; scene.add(b);
  }
  // Un éclair : az = direction (0 = +z), loin = distance, trait = on voit la foudre tomber. Deux battements au plus, jamais de stroboscope.
  eclair(az = Math.random() * TAU, force = 1, loin = 500, trait = true, cam = null) {
    const d = V(Math.sin(az), 0, Math.cos(az)); this.dir.copy(d).setY(0.55 + Math.random() * 0.35).normalize(); const f = this.calm ? 0.45 : 1; this.coups = this.calm ? [[0, 0.5, force * f]] : [[0, 0.10, force], [0.17 + Math.random() * 0.08, 0.42, force * (0.55 + Math.random() * 0.3)]]; this.tC = 0; this.battu = false;
    if (trait && cam) this.trace(cam, d, loin); else this.trait.visible = false; this.aTrait = trait && !!cam;
    const at = loin / 700; if (this.S.ctx && this.S.on) this.S.tonnerre(clamp(1.25 - loin / 900, 0.2, 1) * (0.7 + 0.3 * force), at, loin < 260);
  }
  // Grand éclair de scène : la foudre tombe en az, la lumière vient de lum et s'attarde.
  lueur(az, lum, force, loin, cam) { this.eclair(az, force, loin, true, cam); this.dir.set(Math.sin(lum), 0.75, Math.cos(lum)).normalize(); if (!this.calm) this.coups = [[0, 0.14, force], [0.2, 1.5, force * 0.9]]; }
  // Pour les scènes filmées : un peu de lune entre les nuages, venue de az.
  lune(k, az = 0, h = 0.6) { this.film = k; this.dFilm.set(Math.sin(az), h, Math.cos(az)).normalize(); }
  trace(cam, d, loin) {
    const P = this.trait.geometry.attributes.position, T = this.trait.geometry.attributes.uv, o = cam.position, l = V(d.z, 0, -d.x); let n = 0; const seg = (a, b, w, k) => { if (n >= this.nB) return; const i = n++; [[a, -1], [a, 1], [b, 1], [b, -1]].forEach(([p, s], j) => { P.setXYZ(i * 4 + j, p.x + l.x * s * w, p.y, p.z + l.z * s * w); T.setXY(i * 4 + j, s, k); }); };
    const rec = (a, y1, w, k, dev, prof) => { let p = a.clone(); const H = a.y - y1, N = Math.max(4, Math.round(H / 13)); let vx = dev; for (let i = 0; i < N; i++) { vx = vx * 0.75 + (Math.random() - 0.5) * 11; const q = p.clone(); q.y -= H / N; q.addScaledVector(l, vx + dev * 0.4).addScaledVector(d, (Math.random() - 0.5) * 6); seg(p, q, w * (1 - 0.4 * i / N), k); if (prof < 2 && Math.random() < 0.16) rec(q, q.y * (0.25 + Math.random() * 0.4), w * 0.45, k * 0.5, (Math.random() < 0.5 ? -1 : 1) * 9, prof + 1); p = q; } };
    const a = o.clone().addScaledVector(d, loin).addScaledVector(l, (Math.random() - 0.5) * 60); a.y = loin * 0.62; rec(a, -4, loin * 0.011, 1, (Math.random() - 0.5) * 6, 0); for (let i = n; i < this.nB; i++) for (let j = 0; j < 4; j++) P.setXYZ(i * 4 + j, 0, -999, 0); P.needsUpdate = T.needsUpdate = true;
  }
  coupe() { this.k = this.vise = this.gros = this.f = this.film = 0; U.uOrage.value = U.uGros.value = 0; U.uEclair.value.w = 0; this.eau.visible = this.trait.visible = false; for (const r of U.uRemous.value) r.w = 0; this.sonne(0); }
  // À appeler juste après setHour : les couleurs du moment glissent vers celles de l'orage.
  step(dt, cam) {
    this.t += dt; this.k += clamp(this.vise - this.k, -dt * this.vite, dt * this.vite); const k = this.k; U.uNuage.value += dt * (0.0011 + 0.0085 * smooth(0, 1, k)); if (k <= 0 && this.f <= 0 && this.gros <= 0) { if (this.eau.visible) this.coupe(); return; }
    const h = smooth(0.12, 1, k) * (this.houle ?? 1.75); this.gros += (h - this.gros) * Math.min(1, dt * 0.35); if (h === 0 && this.gros < 0.02) this.gros = 0; U.uOrage.value = smooth(0, 0.75, k); U.uGros.value = this.gros; const w = U.uOrage.value; for (const n in TON) U[n].value.lerp(TON[n], w); this.sea.uF.uExp.value = U.uExpo.value = lerp(U.uExpo.value, 1.6, w);
    if (this.film > 0) { const m = this.film; U.uSunCol.value.multiplyScalar(1 + 6 * m); U.uAmb.value.multiplyScalar(1 + 1.5 * m); U.uSkyHor.value.multiplyScalar(1 + 0.7 * m); U.uWater.value.multiplyScalar(1 + 2.4 * m); U.uSunDir.value.lerp(this.dFilm, m).normalize(); const x = U.uSunDir.value.x / 1.333, z = U.uSunDir.value.z / 1.333; U.uSunRefr.value.set(x, Math.sqrt(1 - x * x - z * z), z); }
    // éclairs
    let f = 0; if (this.coups.length) { this.tC += dt; for (const [a, d, p] of this.coups) if (this.tC >= a) f = Math.max(f, p * Math.max(0, 1 - (this.tC - a) / d) ** 1.6); if (this.tC > 1.8) { this.coups = []; f = 0; } } this.f = f; U.uEclair.value.set(this.dir.x, this.dir.y, this.dir.z, f * 1.5); this.uB.value = f > 0.25 ? f * 1.3 : 0; this.trait.visible = this.aTrait && f > 0.25;
    if (f > 0.01) { U.uSunCol.value.lerp(V(1.25, 1.5, 1.95), clamp(f)); U.uAmb.value.lerp(V(0.22, 0.28, 0.37), f * 0.8); U.uSkyHor.value.lerp(V(0.17, 0.215, 0.29), f * 0.62); U.uSkyTop.value.lerp(V(0.050, 0.068, 0.105), f * 0.6); U.uCloud.value.lerp(V(0.16, 0.20, 0.28), f * 0.5); U.uSunDir.value.copy(this.dir); const x = this.dir.x / 1.333, z = this.dir.z / 1.333; U.uSunRefr.value.set(x, Math.sqrt(1 - x * x - z * z), z); }
    if (this.auto && k > 0.3 && (this.tE -= dt) < 0) { this.tE = lerp(13, 6, k) + Math.random() * 6; this.eclair(undefined, 0.45 + 0.5 * k * Math.random(), 320 + Math.random() * 520, Math.random() < 0.6, cam); }
    this.eau.visible = w > 0.28 && cam.position.y > U.uWaterY.value - 0.1; this.sea.uF.uWet.value = Math.max(this.sea.uF.uWet.value, smooth(0.5, 1, w) * 0.42 * (cam.position.y > U.uWaterY.value ? 1 : 0)); this.silence = Math.max(0, this.silence - dt); this.sonne(w * (this.silence > 0 ? 0.12 : 1));
  }
  // Pluie et vent, en boucle ; le vent monte et descend.
  sonne(w) {
    const S = this.S, A = S.ctx; if (!A) return; if (!this.son) { if (w < 0.01) return; this.son = S.tempete(); } const t = A.currentTime, b = 0.5 + 0.5 * Math.sin(this.t * 0.37) * Math.sin(this.t * 0.23 + 1); this.son.pluie.gain.setTargetAtTime(0.30 * smooth(0.3, 1, w), t, 0.4); this.son.vent.gain.setTargetAtTime(w * (0.16 + 0.20 * b), t, 0.5); this.son.ventF.frequency.setTargetAtTime(300 + 420 * b * w, t, 0.6); this.son.siffle.gain.setTargetAtTime(w * w * 0.035 * b * b, t, 0.5); this.son.siffleF.frequency.setTargetAtTime(700 + 500 * b, t, 0.7); this.son.mer.gain.setTargetAtTime(w * 0.42, t, 0.6);
  }
}
