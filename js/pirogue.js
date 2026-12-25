// La pirogue de Mamé : coque, balancier, voile rouge qu'on hisse, gouvernail et ancre.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, smooth } from './geo.js';
import { U, seaMat, waveHeight } from './sea.js';
import { BOUND, height } from './terrain.js';
import { PONT } from './cabane.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = 1.3; // E : échelle du bateau
const VENT = 2.2; // d'où souffle l'alizé
const VMAX = 8.2;

export class Pirogue {
  constructor(scene) {
    const b = new Build(), forme = (t) => Math.pow(1 - Math.abs(t) ** 2.6, 0.7);
    const coque = (L, w, h, y, id) => b.grid(18, 34, (u, v) => { const t = v * 2 - 1, k = forme(t), a = (u - 0.5) * Math.PI, s = 0.24 * Math.abs(t) ** 3; return [Math.sin(a) * w * k, y - Math.cos(a) * h * (0.35 + 0.65 * k) + h + s, t * L, u, v, id]; });
    coque(3, 0.36, 0.5, -0.3, 0); coque(2.93, 0.325, 0.44, -0.245, 1);
    for (const s of [-1, 1]) b.tube(Array.from({ length: 25 }, (_, i) => { const t = i / 12 - 1, k = forme(t); return [s * 0.345 * k, 0.2 + 0.24 * Math.abs(t) ** 3, t * 2.98]; }), () => 0.024, 7, () => [2]); // plat-bord
    for (const z of [-1.55, -0.2, 1.25]) { const w = 0.33 * forme(z / 3); b.grid(1, 1, (u, v) => [(u - 0.5) * 2 * w, 0.13, z + (v - 0.5) * 0.24, u, v * 0.3, 2]); b.grid(1, 1, (u, v) => [(u - 0.5) * 2 * w, 0.13 - v * 0.035, z + 0.12, u, v * 0.1, 2]); b.grid(1, 1, (u, v) => [(u - 0.5) * 2 * w, 0.13 - v * 0.035, z - 0.12, u, v * 0.1, 2]); } // bancs
    b.tube([[1.75, -0.02, -1.9], [1.75, -0.1, -1], [1.75, -0.12, 0.2], [1.75, -0.1, 1.2], [1.75, 0.02, 2]], (t) => 0.1 * Math.sin(clamp(t * 0.94 + 0.05) * 3.14) ** 0.4, 11, () => [0]);
    for (const z of [-0.95, 0.95]) b.tube([[-0.42, 0.26, z], [0.6, 0.4, z], [1.45, 0.3, z], [1.75, -0.02, z]], () => 0.035, 8, () => [2]);
    b.tube([[0, -0.1, 0.75], [0, 1.6, 0.7], [0, 3.1, 0.62]], (t) => 0.045 - t * 0.015, 9, () => [2]);
    // un rouleau de corde à l'avant, un seau, la malle de Mamé au milieu
    b.tube(Array.from({ length: 60 }, (_, i) => { const a = i * 0.42; return [Math.cos(a) * 0.12, -0.08 + i * 0.0016, 1.85 + Math.sin(a) * 0.12]; }), () => 0.013, 6, () => [4]);
    const g = [0.15, 0.13, 0.32], cz = -0.72, cy = -0.02; const face = (f) => b.grid(1, 1, f); for (const s of [-1, 1]) { face((u, v) => [s * g[0], cy + (v - 0.5) * 2 * g[1], cz + (u - 0.5) * 2 * g[2], u, v, 5]); face((u, v) => [(u - 0.5) * 2 * g[0], cy + (v - 0.5) * 2 * g[1], cz + s * g[2], u, v, 5]); } b.grid(10, 1, (u, v) => { const a = (u - 0.5) * 3.14; return [Math.sin(a) * g[0] * 1.03, cy + g[1] + Math.cos(a) * 0.055, cz + (v - 0.5) * 2.05 * g[2], u, v, 5, 1]; });
    const bois = seaMat({ frag: `float g=texture2D(uNoise,vec2(vL.x*1.2+vL.y*2.,vL.z*.14)).b,a; gloss=.25; N=grain(t_bois,.5,.4,a);
      if(vAux.x<.5){ alb=mix(vec3(.20,.09,.04),vec3(.42,.21,.09),g*.6+a*.4); alb=mix(alb,vec3(.92,.88,.78),smoothstep(.02,.0,abs(vL.y-.13-.2*pow(abs(vL.z)/3.,3.))-.022)); }
      else if(vAux.x<1.5){ alb=mix(vec3(.13,.075,.04),vec3(.34,.21,.115),a); gAO=.45+.55*smoothstep(-.25,.2,vL.y); } else if(vAux.x<2.5) alb=mix(vec3(.38,.25,.12),vec3(.66,.48,.26),g*.5+a*.5); else if(vAux.x<4.5) alb=vec3(.72,.63,.45)*(.6+.5*fract(vUv.y*150.+vUv.x*2.));
      else { alb=mix(vec3(.10,.23,.25),vec3(.20,.42,.44),a); vec2 q=vUv; float f=vAux.y>.5?q.y:q.x; if(abs(abs(f-.5)-.3)<.045) alb=vec3(.70,.52,.22)*(.6+.6*a); gloss=.4; } gAO*=1.;` });
    const m = (this.mesh = new THREE.Mesh(b.build(), bois)); m.rotation.order = 'YXZ'; m.scale.setScalar(E); m.frustumCulled = false; scene.add(m);
    // voile en pince de crabe ; uv.x = place entre les deux espars, elle se replie contre la vergue
    const v = new Build(), voile = (u, w) => { const a = lerp(-0.62, 0.72, u), R = 3.5 * w * (1 - 0.17 * Math.sin(u * 3.14)); return [0.34 * Math.sin(u * 3.14) * Math.sin(w * 2.4), Math.cos(a - 0.12) * R, -Math.sin(a + 0.42) * R, u, w, 3, u]; };
    v.grid(18, 14, voile); for (const u of [0, 1]) v.tube([0, 0.25, 0.5, 0.75, 1].map((w) => voile(u, w).slice(0, 3)), (t) => 0.034 - t * 0.012, 7, () => [2, u]);
    this.uV = { value: 1 }; this.uG = { value: 1 };
    const s = (this.voileM = new THREE.Mesh(v.build(), seaMat({ uniforms: { uHisse: this.uV, uGonfle: this.uG }, vpars: 'uniform float uHisse,uGonfle;', local: `{ float th=(1.-uHisse)*1.22*aux.y, c=cos(th), s=sin(th); p=vec3(p.x*uGonfle*uHisse,p.y*c-p.z*s,p.y*s+p.z*c); if(aux.x>2.5){ float e=sin(uv.x*3.14)*sin(uv.y*3.); p.x+=e*uHisse*.05*sin(uTime*5.+uv.y*7.+uv.x*5.)+(1.-uHisse)*.06*sin(uv.x*40.)*uv.y; } }`,
      frag: 'float g=texture2D(uNoise,vL.yz*.35).b,a; if(vAux.x<2.5){ N=grain(t_bois,.5,.4,a); alb=mix(vec3(.45,.30,.14),vec3(.66,.48,.24),g); } else { alb=vec3(.86,.10,.055)*(.82+.25*g); alb=mix(alb,vec3(.93,.88,.76),step(.62,vUv.y)*step(vUv.y,.70)); float s=abs(fract(vUv.x*7.)-.5); alb*=.88+.12*smoothstep(.0,.05,s); alb*=.9+.2*texture2D(uNoise,vUv*vec2(9.,30.)).a; sss=1.; } gloss=.1;' }))); s.position.set(0, 0.45, 0.62); s.frustumCulled = false; this.greement = new THREE.Group(); this.greement.position.z = 0.73; this.greement.add(s); m.add(this.greement);
    // aviron de queue
    const r = new Build(); r.tube([[0, 0.62, 0.55], [0, 0.1, -0.35], [0, -0.42, -1.2]], () => 0.022, 8, () => [2]); r.grid(4, 8, (u, w) => [(u - 0.5) * 0.02, lerp(-0.36, -0.72, w), lerp(-1.1, -1.7, w) + 0, u, w, 2]); r.grid(1, 8, (u, w) => [0, lerp(-0.3, -0.75, w) + (u - 0.5) * 0.3 * Math.sin(w * 2.6 + 0.4), lerp(-1.05, -1.7, w) - (u - 0.5) * 0.16 * Math.sin(w * 2.6 + 0.4), u, w, 2]); this.barre = new THREE.Mesh(r.build(), bois); this.barre.position.set(0.1, 0.3, -2.62); this.barre.frustumCulled = false; m.add(this.barre);
    this.corde = new THREE.Mesh(new Build().tube([[0, 0, 0], [0.1, 0.25, 0], [0.12, 0.5, 0.05], [0.05, 0.75, 0.02], [0, 1, 0]], () => 0.02, 5).build(), seaMat({ frag: 'alb=vec3(.75,.68,.5)*(.6+.5*sin(vUv.y*600.+vUv.x*6.28));' })); this.corde.frustumCulled = false; scene.add(this.corde);
    this.p = V(5, 0, -27); this.yaw = 0.95; this.v = 0; this.w = 0; this.voile = 0; this.hisse = 0; this.cote = 1; this.ancre = V(); this.mouille = true; this.dy = 0; this.vit = V(); this.t = 0; this.saisie = 0; this.penche = 0; this.tire = 0; this.lent = 1; this.large = false; this.jeter();
  }
  // parade : voile hissée à quai, pour l'accueil et les scènes filmées
  place(x, z, yaw, parade = false) { this.parade = parade; this.p.set(x, 0, z); this.yaw = yaw; this.v = this.w = 0; this.jeter(); this.voile = this.hisse = parade ? 1 : 0; }
  get cap() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  auPonton() { return this.p.x > PONT.x0 - 3.4 && this.p.x < PONT.x1 + 3.4 && this.p.z > PONT.z0 && this.p.z < PONT.z1 + 4; }
  jeter() { this.mouille = true; this.voile = 0; const c = this.cap; if (this.auPonton()) { this.ancre.set(this.p.x > PONT.x1 ? PONT.x1 - 0.05 : PONT.x0 + 0.05, PONT.y + 0.46, PONT.z1 - 1.7); this.quai = true; } else { const x = this.p.x + c.x * 7, z = this.p.z + c.z * 7; this.ancre.set(x, Math.max(-34, height(x, z)), z); this.quai = false; } }
  lever() { this.mouille = false; }
  prof() { return -height(this.p.x, this.p.z); }
  // commandes : f (hisser), b (affaler, reculer), g (gauche), d (droite)
  step(dt, t, k) {
    if (this.mouille && k?.f) this.lever(); // Z relève l'ancre
    this.t = t; const c = this.cap; let da = 0;
    if (this.mouille) { this.v *= Math.exp(-dt * 1.6); this.w *= Math.exp(-dt * 2); da = this.w * dt; this.voile = this.parade ? 1 : 0; }
    else {
      if (k) { if (k.f) this.voile = Math.min(1, this.voile + dt * 0.8); if (k.b) this.voile = Math.max(0, this.voile - dt * 1.4); }
      const pousse = this.hisse * 3.5 + (k?.f && this.hisse < 0.3 ? 0.9 : 0) - (k?.b && this.hisse < 0.1 ? 1.1 : 0); this.v += (pousse * this.lent - this.v * (3.5 / VMAX)) * dt; if (this.saisie) this.v *= Math.exp(-dt * 4 * this.saisie);
      const want = ((k?.g || 0) - (k?.d || 0)) * 0.62 * clamp(0.4 + Math.abs(this.v) / 5, 0, 1); this.w += (want - this.w) * Math.min(1, dt * 1.8); da = this.w * dt;
    }
    this.yaw += da; this.dyaw = da; this.hisse += (this.voile - this.hisse) * Math.min(1, dt * 2.2); this.p.x += Math.sin(this.yaw) * this.v * dt; this.p.z += Math.cos(this.yaw) * this.v * dt; this.touche = false;
    // hauts-fonds, plage et ponton : la coque glisse contre l'obstacle
    for (const s of [3.4, 1.2, -1.6, -3.4]) { const x = this.p.x + c.x * s, z = this.p.z + c.z * s, g = height(x, z); if (g > -0.42) { const e = 0.6, gx = height(x + e, z) - height(x - e, z), gz = height(x, z + e) - height(x, z - e), l = Math.hypot(gx, gz) || 1, r = Math.min(0.5, (g + 0.42) * 1.2) * Math.min(1, dt * 14); this.p.x -= gx / l * r; this.p.z -= gz / l * r; if (!this.mouille) { this.v *= Math.exp(-dt * 5); this.touche = true; } }
      const m = 0.75, nx = clamp(x, PONT.x0, PONT.x1), nz = clamp(z, PONT.z0, PONT.z1), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz); if (d < m) { const r = (m - d); if (d > 1e-3) { this.p.x += dx / d * r; this.p.z += dz / d * r; } else this.p.x += (x > (PONT.x0 + PONT.x1) / 2 ? 1 : -1) * 0.3; this.v *= Math.exp(-dt * 2.5); } }
    const bx = Math.abs(this.p.x) - (BOUND.x - 30); this.bord = false; if (this.large) { /* en pleine mer, rien n'arrête la pirogue */ } else { if (bx > 0) { this.p.x -= Math.sign(this.p.x) * bx * Math.min(1, dt * 1.5); this.bord = true; } if (this.p.z < BOUND.z0 + 12) { this.p.z = BOUND.z0 + 12; this.bord = true; } if (this.p.z > BOUND.z1 - 60) { this.p.z = BOUND.z1 - 60; this.bord = true; } }
    this.vit.set(Math.sin(this.yaw) * this.v, 0, Math.cos(this.yaw) * this.v); this.pose(t, dt); U.uSillage.value.set(this.p.x, this.p.z, this.yaw, Math.abs(this.v));
  }
  pose(t, dt = 0) {
    const m = this.mesh, { x, z } = this.p, h = waveHeight(x, z, t), c = this.cap, a = waveHeight(x + c.x * 2.6, z + c.z * 2.6, t), d = waveHeight(x - c.x * 2.6, z - c.z * 2.6, t), g = waveHeight(x + c.z * 1.5, z - c.x * 1.5, t);
    m.position.set(x, lerp(h, (a + d) / 2, 0.5) + 0.24, z); const tang = -Math.atan2(a - d, 5.2) * 0.75 - this.hisse * clamp(this.v / VMAX) * 0.03, cote = Math.sin(VENT - this.yaw) > 0 ? 1 : -1; this.cote += (cote - this.cote) * Math.min(1, dt * 1.2); const gite = Math.atan2(g - h, 1.5) * 0.4 - this.cote * this.hisse * 0.045 + this.w * 0.05 + this.penche; m.rotation.set(tang, this.yaw, gite); m.position.y -= this.tire; U.uCoque.value = this.tire < 0.5 ? 1 : 0;
    this.uV.value = Math.max(0.02, this.hisse); this.uG.value = this.cote * (0.6 + 0.9 * this.hisse); this.greement.rotation.y = -this.cote * 0.62 * smooth(0.1, 0.8, this.hisse) + (1 - this.hisse) * 0.02 * Math.sin(t * 0.9); this.barre.rotation.y = this.w * 1.1; m.updateMatrixWorld();
    const r = this.corde; r.visible = this.mouille; if (this.mouille) { const top = V(0, 0.4, 2.85).applyMatrix4(m.matrixWorld), L = top.distanceTo(this.ancre); r.position.copy(this.ancre); r.scale.set(1, L, 1); r.quaternion.setFromUnitVectors(V(0, 1, 0), top.sub(this.ancre).normalize()); }
  }
  oeil(o = V()) { return o.set(0, 1.04, -1.98).applyMatrix4(this.mesh.matrixWorld); }
}
