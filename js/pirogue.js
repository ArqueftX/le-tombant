// La pirogue de Mamé : coque, balancier, voile rouge qu'on hisse, gouvernail et ancre.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, pack, smooth } from './geo.js';
import { U, seaMat, waveHeight } from './sea.js';
import { BOUND, height } from './terrain.js';
import { boite, PONT } from './cabane.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = 1.3; // E : échelle du bateau
const VENT = 2.2; // d'où souffle l'alizé
const VMAX = 8.2;

export class Pirogue {
  constructor(scene) {
    const b = new Build(true), forme = (t) => Math.pow(1 - Math.abs(t) ** 2.6, 0.7);
    const coque = (L, w, h, y, id) => b.grid(18, 34, (u, v) => { const t = v * 2 - 1, k = forme(t), a = (u - 0.5) * Math.PI, s = 0.24 * Math.abs(t) ** 3; return [Math.sin(a) * w * k, y - Math.cos(a) * h * (0.35 + 0.65 * k) + h + s, t * L, u, v, id]; });
    coque(3, 0.36, 0.5, -0.3, 0); coque(2.93, 0.325, 0.44, -0.245, 1);
    for (const s of [-1, 1]) b.tube(Array.from({ length: 25 }, (_, i) => { const t = i / 12 - 1, k = forme(t); return [s * 0.345 * k, 0.2 + 0.24 * Math.abs(t) ** 3, t * 2.98]; }), () => 0.024, 7, () => [2]); // plat-bord
    for (const z of [-1.55, -0.2, 1.25]) boite(b, 0, 0.112, z, 0.66 * forme(z / 3), 0.036, 0.24, [2, z + 2]); // bancs
    // ligatures : bras de balancier sur la coque et sur le flotteur, pied de mât
    const lie = (x, y, z, ax, R, n, L, r = 0.011) => { const p = []; for (let i = 0; i <= n * 10; i++) { const a = i / 10 * 6.283, d = (i / (n * 10) - 0.5) * L, c = Math.cos(a) * R, q = Math.sin(a) * R; p.push(ax === 'x' ? [x + d, y + c, z + q] : ax === 'y' ? [x + c, y + d, z + q] : [x + c, y + q, z + d]); } b.tube(p, () => r, 5, () => [4]); };
    for (const z of [-0.95, 0.95]) { lie(-0.33, 0.262, z, 'x', 0.052, 5, 0.1); lie(0.33, 0.35, z, 'x', 0.052, 5, 0.1); lie(1.7, 0.0, z, 'y', 0.075, 4, 0.09); lie(1.75, -0.05, z + 0.05, 'z', 0.115, 3, 0.08); } lie(0, 0.42, 0.745, 'y', 0.056, 7, 0.16); lie(0, 2.2, 0.68, 'y', 0.047, 4, 0.08);
    b.tube([[1.75, -0.02, -1.9], [1.75, -0.1, -1], [1.75, -0.12, 0.2], [1.75, -0.1, 1.2], [1.75, 0.02, 2]], (t) => 0.1 * Math.sin(clamp(t * 0.94 + 0.05) * 3.14) ** 0.4, 11, () => [0]);
    for (const z of [-0.95, 0.95]) b.tube([[-0.42, 0.26, z], [0.6, 0.4, z], [1.45, 0.3, z], [1.75, -0.02, z]], () => 0.035, 8, () => [2]);
    b.tube([[0, -0.1, 0.75], [0, 1.6, 0.7], [0, 3.1, 0.62]], (t) => 0.045 - t * 0.015, 9, () => [2]);
    // un rouleau de corde à l'avant, un seau, la malle de Mamé au milieu
    b.tube(Array.from({ length: 60 }, (_, i) => { const a = i * 0.42; return [Math.cos(a) * 0.12, -0.08 + i * 0.0016, 1.85 + Math.sin(a) * 0.12]; }), () => 0.013, 6, () => [4]);
    const g = [0.15, 0.13, 0.32], cz = -0.72, cy = -0.02; boite(b, 0, cy, cz, g[0] * 2, g[1] * 2, g[2] * 2, [5, 0]); b.grid(14, 6, (u, v) => { const a = (u - 0.5) * 3.14; return [Math.sin(a) * g[0] * 1.03, cy + g[1] + Math.cos(a) * 0.055, cz + (v - 0.5) * 2.05 * g[2], u, v, 5, 1, pack(0.42, 0.66)]; });
    for (const e of [-1, 1]) b.grid(8, 1, (u, v) => { const a = (u - 0.5) * 3.14; return [Math.sin(a) * g[0] * 1.03 * v, cy + g[1] + Math.cos(a) * 0.055 * v, cz + e * 1.025 * g[2], u, 0.5, 5, 2, pack(0.3, 0.05)]; });
    for (const e of [-1, 1]) { boite(b, e * g[0] * 0.99, cy + 0.02, cz, 0.012, 0.05, 0.09, [6, 0]); b.tube([[e * 0.156, cy + 0.03, cz - 0.05], [e * 0.182, cy - 0.005, cz - 0.03], [e * 0.182, cy - 0.005, cz + 0.03], [e * 0.156, cy + 0.03, cz + 0.05]], () => 0.007, 6, () => [6]); } // ferrures et poignées
    const bois = seaMat({ frag: `float n=texture2D(uNoise,vec2(vL.x*.9+vL.y*1.3,vL.z*.33)).g,n2=texture2D(uNoise,vL.zy*vec2(1.1,2.3)+vL.x).a,m=floor(vAux.x+.5); vec2 d=dims(),q; vec3 c; gloss=.12; sss=.1;
      if(m<1.5){ // bordés cousus, neuf de chaque côté
        float g=abs(vUv.x-.5)*18.,id=floor(g),e=min(fract(g),1.-fract(g)); if(vAux.z>.5){ g=vUv.x*3.; id=20.; e=1.; q=vec2(vUv.y*d.x*.8,vUv.x*1.); } else q=vec2(vL.z*.55+hash(id+m*40.)*5.,g*.24+hash(id)*.3); c=pose(t_planche,t_planche_r,q,1.1,N); float us=smoothstep(.0,.09,e),lum=dot(c,vec3(.4,.4,.2));
        if(m<.5){ float y=vL.y-.24*pow(abs(vL.z)/3.,3.),bo=.5+.5*vUv.x; vec3 w=c*vec3(1.05,.78,.58)*(.75+.5*n);
          vec3 pe=mix(vec3(.018,.20,.24),vec3(.030,.31,.34),n); float dent=abs(fract(vL.z*3.2)-.5)*2.; if(vAux.z<.5){ if(y>.155) pe=vec3(.78,.70,.52); else if(y>.07) pe=dent>(y-.07)/.085?vec3(.80,.72,.55):pe; if(y<-.10) pe=vec3(.27,.045,.025); if(abs(y+.10)<.010) pe=vec3(.80,.72,.55); }
          float ec=smoothstep(.36,.52,n2*.55+n*.35+lum*.55-.10*us+.18*smoothstep(.0,-.25,y)); alb=mix(pe*(.62+.9*lum),w,ec); N=normalize(mix(N,normalize(vN)*(gl_FrontFacing?1.:-1.),.45*(1.-ec))); gloss=mix(.17,.10,ec); }
        else { alb=c*vec3(1.05,.82,.62)*(.62+.5*n)*.95; gAO*=.45+.55*smoothstep(-.25,.2,vL.y); alb*=mix(.5,1.,smoothstep(-.28,-.12,vL.y+.05*n)); }
        alb*=mix(.28,1.,us); gAO*=mix(.5,1.,us); float cz=abs(fract(vL.z*4.5+id*.5)-.5); if(vAux.z<.5&&m>.5) alb=mix(vec3(.55,.45,.28),alb,smoothstep(.02,.035,cz+.6*step(.22,e))); }
      else if(m<2.5){ if(vAux.y>.01){ q=vUv*d; if(d.y>d.x) q=q.yx; } else q=vec2(vUv.y*d.x,vUv.x*max(1.,floor(d.y*2.5+.5))*.5); c=pose(t_planche,t_planche_r,q*vec2(.8,1.)+vAux.y*.37,1.2,N); alb=c*vec3(1.30,1.0,.72)*(.75+.5*n); gloss=.22; }
      else if(m<4.5) alb=corde(vec2(vUv.y*d.x,vUv.x),.035,N)*1.15;
      else if(m<5.5){ q=vUv*d; vec2 e=min(q,d-q); if(vAux.y>.5) e.x=q.x*0.+9.; vec2 k=q; if(d.y>d.x) k=q.yx; c=pose(t_planche,t_planche_r,k*vec2(1.1,1.9)+.3,1.1,N); float lum=dot(c,vec3(.4,.4,.2)),lg=d.y>d.x?q.y:q.x,L=max(d.x,d.y),bd=min(abs(lg-L*.22),abs(lg-L*.78));
        float ec=smoothstep(.34,.50,n2*.6+lum*.7+.25*smoothstep(.03,.0,min(e.x,e.y))); alb=mix(vec3(.022,.20,.21)*(.55+1.1*lum),c*vec3(1.1,.85,.62),ec); gloss=mix(.15,.10,ec);
        float fe=max(smoothstep(.0215,.0195,bd),vAux.y>1.5?0.:smoothstep(.0135,.0115,min(e.x,e.y))); vec2 co=max(vec2(0.),.052-e); fe=max(fe,step(.0001,min(co.x,co.y))*step(e.x+e.y,.075)); alb*=mix(.45,1.,smoothstep(.0,.008,abs(bd-.020)));
        if(fe>.01){ vec3 M=pose3(t_metal,t_metal_r,3.1,1.2,N)*vec3(1.0,.80,.52)*.62; float rv=length(vec2(bd,fract((d.y>d.x?q.x:q.y)/.07+.5)*.07-.035)); M*=mix(.45,1.,smoothstep(.0045,.0065,rv)); M=mix(M*1.7,M,smoothstep(.002,.005,rv)); alb=mix(alb,M,fe); gloss=mix(gloss,.28,fe); } }
      else { alb=pose3(t_metal,t_metal_r,3.1,1.2,N)*vec3(1.0,.80,.52)*.7; gloss=.5; }` });
    const m = (this.mesh = new THREE.Mesh(b.build(), bois)); m.rotation.order = 'YXZ'; m.scale.setScalar(E); m.frustumCulled = false; scene.add(m);
    // voile en pince de crabe ; uv.x = place entre les deux espars, elle se replie contre la vergue
    const v = new Build(true), voile = (u, w) => { const a = lerp(-0.62, 0.72, u), R = 3.5 * w * (1 - 0.17 * Math.sin(u * 3.14)); return [0.34 * Math.sin(u * 3.14) * Math.sin(w * 2.4), Math.cos(a - 0.12) * R, -Math.sin(a + 0.42) * R, u, w, 3, u]; };
    v.grid(18, 14, voile); for (const u of [0, 1]) v.tube([0, 0.25, 0.5, 0.75, 1].map((w) => voile(u, w).slice(0, 3)), (t) => 0.034 - t * 0.012, 7, () => [2, u]);
    this.uV = { value: 1 }; this.uG = { value: 1 };
    const s = (this.voileM = new THREE.Mesh(v.build(), seaMat({ uniforms: { uHisse: this.uV, uGonfle: this.uG }, vpars: 'uniform float uHisse,uGonfle;', local: `{ float th=(1.-uHisse)*1.22*aux.y, c=cos(th), s=sin(th); p=vec3(p.x*uGonfle*uHisse,p.y*c-p.z*s,p.y*s+p.z*c); if(aux.x>2.5){ float e=sin(uv.x*3.14)*sin(uv.y*3.); p.x+=e*uHisse*.05*sin(uTime*5.+uv.y*7.+uv.x*5.)+(1.-uHisse)*.06*sin(uv.x*40.)*uv.y; } }`,
      frag: `float g=texture2D(uNoise,vL.yz*.35).b,n=texture2D(uNoise,vL.yz*.12+.3).r; if(vAux.x<2.5){ vec2 d=dims(); alb=pose(t_planche,t_planche_r,vec2(vUv.y*d.x*.8,vUv.x*.5),1.2,N)*vec3(1.30,1.0,.70)*(.75+.5*g); gloss=.25; }
        else { vec2 w=vec2(vUv.x*3.4,vUv.y*3.5); vec3 to=texture2D(t_toile_r,w*1.7).rgb; alb=vec3(.74,.075,.04)*(.72+.5*g); float bl=smoothstep(.612,.618,vUv.y)*smoothstep(.708,.702,vUv.y); alb=mix(alb,vec3(.86,.78,.60)*(.8+.3*g),bl); alb=mix(alb,alb*vec3(1.05,1.25,1.3)+.015,smoothstep(.55,.8,n)*.6); // délavée par le soleil
          float lz=vUv.x*7.,s=abs(fract(lz)-.5),co=.5-s; float cr=.5-abs(fract(lz)-.5); alb*=mix(.66,1.,smoothstep(.0,.035,cr)); alb*=1.+.35*step(.045,cr)*step(cr,.060)*step(.4,fract(vUv.y*60.)); // coutures piquées
          float ri=abs(fract(vUv.y*4.)-.5); alb*=mix(.80,1.,smoothstep(.0,.02,.5-ri)); vec2 pc=(vUv-vec2(.33,.42))*vec2(.70,1.3); vec2 pa=abs(pc); if(max(pa.x,pa.y)<.075){ alb=vec3(.30,.36,.30)*(.8+.4*g); float bo=.075-max(pa.x,pa.y); alb*=mix(.6,1.,smoothstep(.0,.006,bo)); alb=mix(alb,vec3(.8,.72,.55),step(.010,bo)*step(bo,.014)*step(.5,fract((pc.x+pc.y)*60.))); } // une pièce
          alb*=mix(1.,.72,smoothstep(.18,.0,vUv.y)*n*1.4); N=bosse(N,w*1.7,to,.9); alb*=.62+.42*to.r; N=bosse(N,vUv*3.,vec3(1.,.5+.12*sin(vUv.y*46.+vUv.x*9.+g*5.)*smoothstep(.2,.0,cr),.5),1.); sss=1.; gloss=.04; }` }))); s.position.set(0, 0.45, 0.62); s.frustumCulled = false; this.greement = new THREE.Group(); this.greement.position.z = 0.73; this.greement.add(s); m.add(this.greement);
    // aviron de queue
    const r = new Build(true); r.tube([[0, 0.62, 0.55], [0, 0.1, -0.35], [0, -0.42, -1.2]], () => 0.022, 8, () => [2]); r.grid(4, 8, (u, w) => [(u - 0.5) * 0.02, lerp(-0.36, -0.72, w), lerp(-1.1, -1.7, w) + 0, u, w, 2]); r.grid(1, 8, (u, w) => [0, lerp(-0.3, -0.75, w) + (u - 0.5) * 0.3 * Math.sin(w * 2.6 + 0.4), lerp(-1.05, -1.7, w) - (u - 0.5) * 0.16 * Math.sin(w * 2.6 + 0.4), u, w, 2]); this.barre = new THREE.Mesh(r.build(), bois); this.barre.position.set(0.1, 0.3, -2.62); this.barre.frustumCulled = false; m.add(this.barre);
    this.corde = new THREE.Mesh(new Build(true).tube([[0, 0, 0], [0.1, 0.25, 0], [0.12, 0.5, 0.05], [0.05, 0.75, 0.02], [0, 1, 0]], () => 0.02, 5).build(), seaMat({ frag: 'alb=corde(vec2(vUv.y*9.,vUv.x),.09,N);' })); this.corde.frustumCulled = false; scene.add(this.corde);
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
