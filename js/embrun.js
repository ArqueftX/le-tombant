// Les gerbes d'eau : une couronne qui monte et se déchire, et la brume qui reste en l'air.
import * as THREE from '../lib/three.module.min.js';
import { HEAD, MINI, U } from './sea.js';

const TAU = Math.PI * 2, NC = MINI ? 4 : 7;
const CLAIR = /* glsl */ `vec3 clair(vec3 P){ vec3 cam=cameraPosition,rd=normalize(P-cam); float D=length(P-cam),to=uTorch*smoothstep(.80,.985,dot(rd,uTorchDir))/(1.+D*D*.012)*TOR; vec3 l=uFeux[0].xyz-P; return uSkyHor*2.1+uAmb*.9+uSunCol*.30+vec3(1.,.94,.84)*to*.9+vec3(1.,.6,.28)*uFeux[0].w*1.4/(1.+dot(l,l)*.25); }`;
export class Embrun {
  constructor(scene) {
    const nu = MINI ? 44 : 84, nv = MINI ? 8 : 14, p = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(i / nu, j / nv, 0); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I);
    this.c = Array.from({ length: NC }, () => { const u = { uC: { value: new THREE.Vector4(0, -99, 0, 1) }, uD: { value: new THREE.Vector3(-99, 0, 1) } }; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...u }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `#define TOR .45\n${HEAD}${CLAIR} uniform vec4 uC; uniform vec3 uD; varying vec3 q; varying vec3 li; void main(){ float t=uTime-uD.x,k=uC.w,s=sqrt(k),a=position.x*${TAU.toFixed(5)},v=position.y; float n=texture2D(uNoise,vec2(position.x*2.,uD.y)).r,n2=texture2D(uNoise,vec2(position.x*7.,uD.y+.37)).g;
        float vh=(4.6+3.8*n+2.4*(n2-.5))*s*uD.z,h=max(vh*t-4.4*t*t,0.),r=k*(.62+.16*n)+t*(1.1+.9*n)*s; vec3 P=vec3(uC.x,uC.y-.25-.30*k,uC.z)+vec3(sin(a),0.,cos(a))*(r+v*v*h*.30)+vec3(0.,h*v,0.); q=vec3(position.xy,t/s); li=clair(P); gl_Position=h<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `${HEAD} varying vec3 q; varying vec3 li; uniform vec3 uD; void main(){ float n=texture2D(uNoise,vec2(q.x*11.,q.y*.42-q.z*.55+uD.y)).r,m=texture2D(uNoise,vec2(q.x*34.,q.y*.9-q.z*.9)).g,e=n*.65+m*.35+.42*(1.-q.y)-.10; float c=.34+.34*q.z+.12*q.y,a=smoothstep(c,c+.16,e)*smoothstep(1.75,.7,q.z)*smoothstep(1.,.78,q.y); float pi=smoothstep(.0,.34,q.y-.10+.22*(n-.5)); a*=pi*(.55+.45*m); if(a<.01) discard; gl_FragColor=vec4(li*(.34+.52*smoothstep(c+.05,c+.3,e)),a*.72); }` })); m.frustumCulled = false; m.renderOrder = 12; m.layers.set(1); m.visible = false; m.userData.ombre = false; m.u = u; m.fin = -1; scene.add(m); return m; }); this.i = 0;
    const N = (this.N = MINI ? 110 : 320), G = (this.G = new THREE.BufferGeometry()); this.P = new Float32Array(N * 3); this.V = new Float32Array(N * 3); this.D = new Float32Array(N * 4).fill(-99); G.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); G.setAttribute('vel', new THREE.BufferAttribute(this.V, 3)); G.setAttribute('d', new THREE.BufferAttribute(this.D, 4)); this.j = 0;
    this.px = { value: 700 }; const b = (this.brume = new THREE.Points(G, new THREE.ShaderMaterial({ uniforms: { ...U, uPx: this.px }, transparent: true, depthWrite: false,
      vertexShader: `#define TOR .13\n${HEAD}${CLAIR} uniform float uPx; attribute vec3 vel; attribute vec4 d; varying vec4 q; varying vec3 li; void main(){ float t=uTime-d.x,l=t/d.z; vec3 P=position+vel*(1.-exp(-t*1.5))/1.5+vec3(-.5,-1.15,.4)*t*t*.5; float a=(t<0.||l>1.)?0.:smoothstep(0.,.10,l)*pow(1.-l,1.4); vec4 v=viewMatrix*vec4(P,1.); a*=smoothstep(2.5,11.,-v.z); q=vec4(a,d.w,l,0.); li=clair(P); gl_Position=a<.004?vec4(2.,2.,2.,1.):projectionMatrix*v; gl_PointSize=min(d.y*(.6+1.9*sqrt(l))*uPx/max(-v.z,.5),${MINI ? '180.' : '520.'}); }`,
      fragmentShader: `${HEAD} varying vec4 q; varying vec3 li; void main(){ vec2 c=gl_PointCoord-.5; float r=length(c)*2.; if(r>1.) discard; float an=q.y*6.28; c=mat2(cos(an),sin(an),-sin(an),cos(an))*c; float n=texture2D(uNoise,c*.42+vec2(q.y*7.1,q.y*3.7)+q.z*.05).r*.6+texture2D(uNoise,c*1.3+q.y*5.).g*.4; float a=smoothstep(1.,.25,r)*smoothstep(.30,.72,n+.28*(1.-r))*q.x*.60; gl_FragColor=vec4(li*(.44+.42*n),a*.74); }` }))); b.frustumCulled = false; b.renderOrder = 13; b.layers.set(1); b.userData.ombre = false; b.visible = false; scene.add(b); this.fin = 0;
  }
  // k : ampleur, 1 = un bras, 5 = une baleine. haut : plus ou moins de hauteur.
  gerbe(x, y, z, k, t, haut = 1) {
    const m = this.c[this.i++ % NC]; m.u.uC.value.set(x, y, z, k); m.u.uD.value.set(t, Math.random(), haut); m.visible = true; m.fin = t + 1.8 * Math.sqrt(k);
    const n = Math.round((MINI ? 9 : 26) * Math.min(2.6, k * k * 0.35)); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = Math.random() * k * 0.8, s = Math.sqrt(k); this.souffle(x + Math.cos(a) * r, y + 0.3 + Math.random() * k * 0.5, z + Math.sin(a) * r, (0.5 + Math.random() * 0.9) * (0.5 + 0.42 * k), t + Math.random() * 0.25, 1.4 + Math.random() * 1.2 * s, Math.cos(a) * s * 1.6 * Math.random(), (1.5 + Math.random() * 5.5) * s * haut, Math.sin(a) * s * 1.6 * Math.random()); }
  }
  souffle(x, y, z, taille, t, vie, vx, vy, vz) { const i = this.j++ % this.N; this.P.set([x, y, z], i * 3); this.V.set([vx, vy, vz], i * 3); this.D.set([t, taille, vie, Math.random()], i * 4); this.sale = true; this.fin = Math.max(this.fin, t + vie); }
  // dehors : la caméra est au-dessus de l'eau ; d'en dessous, on ne voit pas les gerbes
  step(t, px, dehors = true) { this.px.value = px; for (const m of this.c) m.visible = dehors && t <= m.fin; this.brume.visible = dehors && t < this.fin; if (this.sale) { this.sale = false; for (const k of ['position', 'vel', 'd']) this.G.attributes[k].needsUpdate = true; } }
  montre() { return [...this.c, this.brume]; }
}
