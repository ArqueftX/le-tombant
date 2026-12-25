// Repères et matières flottantes : pirogue, île, épave, squelette de baleine, bulles, neige marine.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, noise, rng, smooth } from './geo.js';
import { MINI, U, seaMat, waveHeight } from './sea.js';
import { edge, height } from './terrain.js';
import { FOUGERES, PALMIERS, cabane } from './cabane.js';

const TAU = Math.PI * 2, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const PLACES = {};

function island(scene) {
  const r = rng(77), b = new Build(true), pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([t * t * 2.1, t * 7.6, Math.sin(t * 2) * 0.3]); }
  b.tube(pts, (t) => 0.2 - 0.09 * t + 0.09 * Math.exp(-t * 16), 12, () => [0]); const T = pts[12];
  for (let i = 0; i < 21; i++) { const sec = i > 17, a = i * 2.4 + (r() - 0.5) * 0.3, up = sec ? -1.15 - r() * 0.3 : 0.86 - (i / 18) * 1.28, L = sec ? 2.3 : 3.2 + r() * 0.8, vr = (r() - 0.5) * 0.5; b.grid(6, 14, (u, v) => { const s = (u - 0.5) * 2, w = 0.72 * Math.sin(Math.min(1, v * 0.9 + 0.1) * 3.05) ** 0.5, o = v * L * (1 - 0.18 * v) * (sec ? 0.62 : 1), y = up * v * 1.7 - v * v * (sec ? 1.0 : 2.3) - Math.abs(s) ** 1.3 * w * (0.42 + 0.35 * v), vt = vr * v * s * w; return [T[0] + Math.cos(a) * o - Math.sin(a) * s * w * 0.95, T[1] + y + vt, T[2] + Math.sin(a) * o + Math.cos(a) * s * w * 0.95, u, v, sec ? 1.2 : 1, v]; }); }
  for (let i = 0; i < 5; i++) b.ball(T[0] + Math.cos(i * 1.3) * 0.24, T[1] - 0.25, T[2] + Math.sin(i * 1.3) * 0.24, 0.15, 0.17, 0.15, 7, 6, [2]);
  const mat = seaMat({ cut: 'if(vAux.x>.5&&vAux.x<1.5&&texture2D(t_palme,vUv).a<.42) discard;', local: 'p+=vec3(.10,.03,.06)*position.y*position.y*.016*sin(uTime*.7+M[3].x)+aux.y*vec3(.05,.10,.05)*sin(uTime*2.1+position.x*3.+M[3].z);', frag: 'if(vAux.x<.5){ vec2 q=vec2(vUv.x+M_,vUv.y*7.9/1.25); alb=pose(t_ecorce,t_ecorce_r,q,1.6,N)*1.25; alb=mix(alb,alb*vec3(.72,.86,.60),smoothstep(.45,.7,texture2D(uNoise,P.xz*.21+P.y*.13).g)*.7); alb*=mix(.62,1.,smoothstep(0.,1.2,vL.y)); gAO*=mix(1.,.55,smoothstep(6.6,7.5,vL.y)); gloss=.07; } else if(vAux.x<1.5){ vec4 t=texture2D(t_palme,vUv); if(t.a<.42) discard; alb=t.rgb*t.rgb*1.55; float id=hash(floor(P.x*.31)+floor(P.z*.31)*7.); alb*=mix(vec3(.85,1.05,.80),vec3(1.22,1.02,.85),id*.6); if(vAux.x>1.1) alb=vec3(dot(alb,vec3(.5)))*vec3(1.9,1.25,.62)+.02; sss=1.; gloss=.45; gAO=.55+.45*smoothstep(.0,.35,vUv.y); if(!gl_FrontFacing) alb*=1.12; } else { alb=pose3(t_planche,t_planche_r,3.,1.,N)*vec3(.9,.62,.36); }'.replace('+M_', '') });
  const pris = (x, z, m) => (Math.abs(x + 42) < 2.6 + m && z > -153.5 - m && z < -146 + m) || (Math.abs(x + 43) < 1.4 + m * 0.5 && z > -148); // la cabane et le chemin du ponton
  const list = PALMIERS; for (let i = 0; i < 6000 && list.length < 46; i++) { const x = -38 + (r() - 0.5) * 120, z = -168 + (r() - 0.5) * 100, y = height(x, z); if (y < 1.2 || pris(x, z, 4.2)) continue; if (list.some((q) => Math.hypot(q[0] - x, q[2] - z) < 3.2)) continue; list.push([x, y, z]); }
  const m = new THREE.InstancedMesh(b.build(), mat, list.length), o = new THREE.Object3D(); list.forEach((q, i) => { o.position.set(q[0], q[1] - 0.15, q[2]); const out = Math.atan2(-(q[2] + 168), q[0] + 38); o.rotation.set(0, out + (r() - 0.5) * 1.6, 0); o.scale.setScalar(0.85 + r() * 0.75); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; scene.add(m);
  // sous-bois
  const s = new Build(); for (let i = 0; i < 24; i++) { const a = i * 2.4, e = 0.22 + (i / 24) * 0.85 + r() * 0.2, l = 0.72 + r() * 0.3; s.grid(4, 7, (u, v) => { const k = (u - 0.5) * 2, w = 0.15 * Math.sin(Math.min(1, v * 0.98 + 0.03) * 3.05) ** 0.75 * (1 + 0.12 * Math.sin(v * 26)), o2 = v * l; return [Math.cos(a) * o2 * Math.cos(e) - Math.sin(a) * w * k, Math.sin(e) * o2 * 1.1 - v * v * (0.42 - e * 0.18) + Math.abs(k) * w * 0.55, Math.sin(a) * o2 * Math.cos(e) + Math.cos(a) * w * k, u, v, i / 24, v]; }); }
  s.each(0, (x, y, z) => [x, y, z]); for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5, x = Math.cos(a) * 0.13, z = Math.sin(a) * 0.13, h = 0.46 + i * 0.09; s.tube([[x * 0.3, 0, z * 0.3], [x * 0.8, h * 0.55, z * 0.8], [x, h, z]], () => 0.008, 5, () => [0.3, 0.8]); for (let k = 0; k < 6; k++) { const q = k * 1.047; s.grid(2, 3, (u, v) => { const w = (u - 0.5) * 0.07 * Math.sin(v * 2.8 + 0.2), d = v * 0.12; return [x + Math.cos(q) * d - Math.sin(q) * w, h + 0.05 * Math.sin(v * 2.4), z + Math.sin(q) * d + Math.cos(q) * w, u, v, 2 + i * 0.3, 1]; }); } }
  const bl = FOUGERES; for (let i = 0; i < 9000 && bl.length < 240; i++) { const x = -38 + (r() - 0.5) * 120, z = -168 + (r() - 0.5) * 100, y = height(x, z); if (y > 1.75 && !pris(x, z, 1)) bl.push([x, y, z]); }
  const sm = new THREE.InstancedMesh(s.build(), seaMat({ local: 'p.xz+=vAux.y*vAux.y*.035*vec2(sin(uTime*1.3+M[3].x),cos(uTime*1.1+M[3].z));', frag: 'float id=hash(floor(vAux.x*24.+.5)); if(vAux.x>1.5){ alb=mix(vec3(.98,.80,.30),mix(vec3(.95,.22,.32),vec3(.98,.62,.20),step(2.2,vAux.x)),smoothstep(.12,.40,vUv.y)); sss=.8; } else { alb=pose(t_feuille,t_feuille_r,vec2(vUv.x,vUv.y),1.5,N)*mix(vec3(1.5,1.45,1.0),vec3(2.9,2.25,1.3),vUv.y*.45+id*.55)*1.35; alb=mix(alb,vec3(.44,.34,.10),smoothstep(.93,1.,vUv.y)*step(.6,id)*.7); alb*=.45+.55*smoothstep(.05,.7,vAux.y); sss=.85; } N=normalize(N+vec3(0.,.45,0.)); gloss=.28;' }), bl.length); bl.forEach((q, i) => { o.position.set(...q); o.rotation.set(0, r() * 6, 0); o.scale.setScalar(1 + r() * 1.5); o.updateMatrix(); sm.setMatrixAt(i, o.matrix); }); sm.frustumCulled = false; sm.userData.carte = 2; scene.add(sm);
  PLACES.ile = { nom: 'L’île de Mamé', p: v3(-43, 0, -134), r: 22 };
}

function wreck(scene) {
  const b = new Build(true), L = 11, half = (t) => 2.9 * Math.pow(Math.max(0, 1 - Math.abs(t * 1.02) ** (t > 0 ? 2.1 : 5)), 0.62), sheer = (t) => 0.4 + 1.1 * t * t + (t < -0.62 ? 1.1 : 0);
  const sec = (t, a) => { const w = half(t), d = 3.1 * (0.55 + 0.45 * Math.min(1, w / 2)); return [Math.sin(a) * w * (1 + 0.1 * Math.cos(a * 2)), -Math.cos(a) * d + sheer(t) * smooth(0.7, 1.57, Math.abs(a))]; };
  b.grid(34, 60, (u, v) => { const t = v * 2 - 1, [x, y] = sec(t, (u - 0.5) * 3.3); return [x, y, t * L, u, v, 0]; });
  for (let i = 0; i < 19; i++) { const t = -0.93 + i * 0.1, p = []; for (let j = 0; j <= 14; j++) { const [x, y] = sec(t, (j / 14 - 0.5) * 3.5); p.push([x * 0.95, y + 0.06 + (j === 0 || j === 14 ? 0.35 : 0), t * L]); } b.tube(p, () => 0.12, 5, () => [1]); }
  b.tube([-1.02, -0.6, 0, 0.6, 0.95, 1.04].map((t) => [0, -3.15 + (t > 0.9 ? (t - 0.9) * 26 : 0), t * L]), () => 0.19, 6, () => [1]);
  for (let i = 0; i < 11; i++) { if (i === 4 || i === 6) continue; const t = -0.85 + i * 0.15, w = half(t) * 0.97; b.tube([[-w, 0.1 + sheer(t) * 0.35, t * L], [w, 0.1 + sheer(t) * 0.35, t * L]], () => 0.11, 5, () => [1]); }
  b.grid(8, 8, (u, v) => { const t = -0.98 + v * 0.36, w = half(t) * 0.96; return [(u - 0.5) * 2 * w, sheer(t) * 0.55 + 0.35, t * L, u, v * 0.2, 0]; });
  b.tube([[0, -2.8, 1.5], [0.4, 1.5, 1.8], [0.9, 4.6, 2.2]], (t) => 0.24 - t * 0.04, 8, () => [1]); // mât brisé
  b.tube([[5.5, -2.9, 6], [2.6, 0.9, 3.4], [-0.6, 3.1, 0.2], [-3.6, 5, -2.8]], (t) => 0.21 - t * 0.09, 8, () => [1]);
  b.tube([[0, 1.3, 10.4], [0, 2.3, 13], [0.1, 3.1, 15.2]], (t) => 0.16 - t * 0.07, 7, () => [1]);
  // bordés rongés par les tarets, couverts de croûte ; et des ronds, gros comme des assiettes, là où quelque chose a serré
  const trou = 'if(vAux.x<.5){ float id=floor(vUv.x*30.); float c=texture2D(uNoise,vec2(vL.z*.045+hash(id)*.7,id*.13)).r; if(c>mix(.80,.50,smoothstep(.35,1.,abs(vUv.x-.5)*2.))) discard; }';
  const m = new THREE.Mesh(b.build(), seaMat({ cut: trou, frag: `${trou} float n=texture2D(uNoise,vL.zy*.13).r,c=texture2D(uNoise,vL.zy*.6+vL.x*.3).g; vec2 q;
    if(vAux.x<.5){ float pl=vUv.x*30.,id=floor(pl),e=min(fract(pl),1.-fract(pl)); q=vec2(vL.z*.42+hash(id)*7.,pl*.30+hash(id*3.)*.7); alb=pose(t_planche,t_planche_r,q,1.6,N)*(.55+.55*hash(id*5.)); alb*=smoothstep(.0,.10,e); gAO*=.4+.6*smoothstep(0.,.16,e); float bt=abs(fract(vL.z*.5+hash(id)*.5)-.5); alb*=mix(.25,1.,smoothstep(.0,.008,bt)); }
    else { vec2 d=dims(); q=vec2(vUv.y*max(d.x,1.)*.45,vUv.x*max(1.,floor(d.y*.9+.5))); alb=pose(t_planche,t_planche_r,q+vL.xz*.0,1.8,N)*.62; }
    alb*=vec3(.80,.72,.62); vec3 rr; float h; { vec3 bb=pow(abs(normalize(vNl)),vec3(4.)); bb/=bb.x+bb.y+bb.z; vec3 k=vL*.55; rr=texture2D(t_croute_r,k.zy).rgb*bb.x+texture2D(t_croute_r,k.xz).rgb*bb.y+texture2D(t_croute_r,k.xy).rgb*bb.z; vec3 cc=texture2D(t_croute,k.zy).rgb*bb.x+texture2D(t_croute,k.xz).rgb*bb.y+texture2D(t_croute,k.xy).rgb*bb.z; h=smoothstep(.52,.70,c*.62+n*.34+rr.r*.20+max(N.y,0.)*.14); alb=mix(alb,cc*cc*mix(vec3(.55,.62,.42),vec3(.75),n),h); N=normalize(N+vM*vec3(rr.g-.5,0.,rr.b-.5)*1.5*h); }
    if(vAux.x<.5){ vec2 g=vec2(vL.z*.62+3.,vL.y*.62+vL.x*.1),i=floor(g); float rs=hash(i.x*7.+i.y*31.); if(rs>.34&&texture2D(uNoise,i*.071).g>.41){ float r=length(fract(g)-.5-.22*(vec2(hash(rs*9.),hash(rs*17.))-.5)),R=.20+.13*hash(rs*5.),w=smoothstep(.045,.0,abs(r-R))*(.55+.45*sin(atan(fract(g.y)-.5,fract(g.x)-.5)*26.)); alb=mix(alb,vec3(.46,.38,.28),w*.75); alb*=mix(1.,.40,smoothstep(R,R-.05,r)); N=normalize(N+vM*vec3(0.,0.,1.)*w*.2); } }
    gloss=.08;` }));
  const x = -30, z = edge(x) + 27, y = height(x, z); m.position.set(x, y + 2.35, z); m.rotation.set(0.05, 1.15, 0.27); m.frustumCulled = false; scene.add(m);
  PLACES.epave = { nom: 'L’épave', p: v3(x, y + 3, z), r: 17 };
}

function whalefall(scene) {
  const b = new Build(), N = 34, sp = (t) => [Math.sin(t * 2.4) * 0.8, 0.75 + 0.4 * Math.sin(t * 3.14) - 0.35 * t, 5.2 - t * 12];
  for (let i = 0; i < N; i++) { const t = i / N, [x, y, z] = sp(t), s = 0.32 * (1 - t * 0.72); b.ball(x, y, z, s, s, s * 0.62, 9, 6, [0]); b.tube([[x, y, z], [x + 0.03, y + s * 2.1, z - s * 0.8]], (k) => s * 0.3 * (1.1 - k * 0.7), 5, () => [0]); if (i > 8) b.tube([[x - s * 1.9, y, z], [x + s * 1.9, y, z]], () => s * 0.22, 5, () => [0]); }
  for (let i = 0; i < 13; i++) { const t = 0.03 + i * 0.03, [x, y, z] = sp(t), R = 1.75 * Math.sin(0.55 + i * 0.16) + 0.25; for (const s of [-1, 1]) { if ((i * 7 + (s > 0 ? 3 : 0)) % 11 === 0) continue; const p = []; for (let j = 0; j <= 9; j++) { const a = j / 9 * 2.25; p.push([x + s * Math.sin(a) * R, y + 0.55 * Math.sin(a) + (Math.cos(a) - 1) * R * 0.62, z - j * 0.05 - 0.1]); } b.tube(p, (k) => 0.075 * (1.15 - k * 0.7), 6, () => [0]); } }
  // crâne et mandibules
  b.grid(14, 16, (u, v) => { const a = u * TAU, w = lerp(1.05, 0.14, v ** 0.8) * (v < 0.12 ? 0.6 + v * 3.4 : 1), h = lerp(0.62, 0.1, v ** 0.6); return [Math.cos(a) * w, 0.62 + Math.sin(a) * h * (Math.sin(a) > 0 ? 1 : 0.5) + 0.35 * Math.sin(v * 3), 5.4 + v * 3.7, u, v, 0]; });
  for (const s of [-1, 1]) b.tube([0, 1, 2, 3, 4, 5, 6].map((i) => { const k = i / 6; return [s * (1.15 + 0.75 * Math.sin(k * 3.1)) * (1 - k * 0.45), 0.12 + 0.1 * Math.sin(k * 5), 5.3 + k * 4]; }), (k) => 0.17 * (1.1 - k * 0.6), 7, () => [0]);
  const m = new THREE.Mesh(b.build(), seaMat({ frag: 'float n=texture2D(uNoise,vL.xz*.35+vL.y*.3).g,c=texture2D(uNoise,vL.zy*1.1).b; alb=mix(vec3(.30,.27,.20),vec3(.62,.58,.47),n); alb=mix(alb,vec3(.10,.09,.07),smoothstep(.58,.78,c)*.6); { vec3 w=texture2D(t_planche_r,vL.zy*.55+vL.x*.3).rgb; gAO*=.68+.32*w.r; alb*=.84+.16*w.r; } alb=mix(alb,vec3(.55,.20,.12),smoothstep(.70,.78,n*.4+c*.6)*.7); { float a; N=grain(t_eponge,.5,.55,a); alb*=.6+.6*a; } gloss=.12;' }));
  const x = 24, z = edge(24) + 178, y = height(x, z); m.position.set(x, y + 0.1, z); m.scale.setScalar(1.35); m.rotation.y = 0.7; m.frustumCulled = false; scene.add(m);
  PLACES.baleine = { nom: 'Le squelette de baleine', p: v3(x, y + 2, z), r: 18 };
}

/* Particules : neige marine et plancton qui enveloppent la caméra. */
function snow() {
  const n = 1500, r = rng(1), p = new Float32Array(n * 3), k = new Float32Array(n); for (let i = 0; i < n * 3; i++) p[i] = r(); for (let i = 0; i < n; i++) k[i] = r();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx: { value: 700 }, uStir: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `precision highp float; uniform float uTime,uPx,uNight,uStir,uWaterY; uniform vec3 uWater,uKd,uAmb; attribute float k; varying vec3 c; void main(){ const float B=26.; vec3 q=position*B+vec3(sin(uTime*.2+k*50.)*.5,-uTime*(.03+.05*k),cos(uTime*.17+k*30.)*.5); q=mod(q-cameraPosition,B)-B*.5+cameraPosition; vec4 v=viewMatrix*vec4(q,1.); float d=-v.z; float a=smoothstep(.25,1.4,d)*smoothstep(B*.5,B*.25,d)*step(q.y,uWaterY-.15); float de=max(0.,-q.y); vec3 day=(uWater*1.1+uAmb*.35)*exp(-uKd*de)*.5; float dk=max(uNight,smoothstep(70.,150.,de)); float bl=step(.62,k)*(.12+.5*pow(.5+.5*sin(uTime*(1.+k*2.)+k*200.),8.)+uStir*2.2*smoothstep(7.,1.,d)); c=(day*(.4+k)+dk*bl*vec3(.12,.75,.95)*.55)*a; gl_Position=projectionMatrix*v; gl_PointSize=clamp((.011+.017*k*k)*uPx/d,1.3,20.); }`,
    fragmentShader: 'precision highp float; varying vec3 c; void main(){ float l=length(gl_PointCoord-.5); gl_FragColor=vec4(c*smoothstep(.5,.1,l),1.); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
/* Bulles (genre 0) et éclaboussures (genre 1) dans une même réserve. */
class Bubbles {
  constructor(n = MINI ? 520 : 1500) { this.n = n; this.i = 0; this.P = new Float32Array(n * 3); this.D = new Float32Array(n * 4).fill(-99); this.V = new Float32Array(n * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('d', new THREE.BufferAttribute(this.D, 4)); g.setAttribute('vel', new THREE.BufferAttribute(this.V, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx: { value: 700 } }, transparent: true, depthWrite: false,
      vertexShader: `precision highp float; uniform float uTime,uPx,uWaterY; attribute vec4 d; attribute vec3 vel; varying float a,kind,dep; void main(){ float t=uTime-d.x; vec3 q=position; float s=d.y; kind=d.z; if(kind<.5&&cameraPosition.y>uWaterY-.05) t=-1.; if(kind<.5){ float v=.55+s*7.; q+=vel*(1.-exp(-t*2.))*.5+vec3(.05*sin(t*7.+d.w*60.)+.10*sin(t*2.3+d.w*30.),v*t,.05*cos(t*6.+d.w*40.)+.10*cos(t*1.9+d.w*70.))*min(t*2.,1.); s*=1.+t*.02; a=step(0.,t)*step(t,30.)*step(q.y,uWaterY-.02); } else { q+=vel*t+vec3(0.,-4.9,0.)*t*t; a=step(0.,t)*step(-.05,q.y)*step(t,3.); } dep=max(0.,-q.y); vec4 v4=viewMatrix*vec4(q,1.); a*=smoothstep(.12,.4,-v4.z); gl_Position=projectionMatrix*v4; gl_PointSize=clamp(s*2.*uPx/max(-v4.z,.1),0.,150.)*step(.001,a); }`,
      fragmentShader: `precision highp float; uniform vec3 uWater,uKd,uSkyHor,uAmb; uniform float uNight; varying float a,kind,dep; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float l=length(p); if(l>1.) discard; vec3 T=exp(-uKd*dep); vec3 li=(uWater*1.6+uAmb*.8)*T+uNight*vec3(.0,.03,.04); if(kind<.5){ float rim=pow(l,3.5),hi=smoothstep(.32,.0,length(p-vec2(-.32,-.42))),lo=smoothstep(.42,.05,length(p-vec2(.3,.48)))*.4; gl_FragColor=vec4(li*(.5+rim*1.3+hi*3.4+lo),a*(.07+.62*rim+hi*.9+lo*.6)*smoothstep(1.,.93,l)); } else gl_FragColor=vec4(uSkyHor*1.05+uAmb*.2,a*smoothstep(1.,.3,l)*.8); }` });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; }
  add(x, y, z, size, t, kind = 0, vx = 0, vy = 0, vz = 0) { const i = this.i++ % this.n; this.P.set([x, y, z], i * 3); this.V.set([vx, vy, vz], i * 3); this.D.set([t, size, kind, Math.random()], i * 4); for (const k of ['position', 'd', 'vel']) this.mesh.geometry.attributes[k].needsUpdate = true; }
}
export function decor(scene, F) {
  island(scene); const C = cabane(scene); wreck(scene); whalefall(scene);
  const S = snow(), B = new Bubbles(); S.layers.set(1); B.mesh.layers.set(1); scene.add(S, B.mesh); let tv = 0;
  return { S, B, C, step(dt, t, me) { B.mesh.renderOrder = me.y > U.uWaterY.value - 0.4 ? 11 : 6; tv -= dt; if (tv < 0) { tv = 0.09; const v = F.vents[(Math.random() * F.vents.length) | 0]; if (v.distanceTo(me) < 60) B.add(v.x + (Math.random() - 0.5) * 0.35, v.y, v.z + (Math.random() - 0.5) * 0.35, 0.008 + Math.random() ** 2 * 0.03, t); } } };
}
