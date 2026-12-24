// Les animaux qui bougent : bancs, poissons de récif, grands nageurs, créatures des abysses.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, noise, noise3, rng, smooth } from './geo.js';
import { U, seaMat, waveHeight } from './sea.js';
import { BOUND, edge, height } from './terrain.js';

const TAU = Math.PI * 2, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = v3(0, 1, 0);
const curve = (pts) => (t) => { let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++; const a = pts[i], b = pts[i + 1], k = clamp((t - a[0]) / (b[0] - a[0])), s = k * k * (3 - 2 * k), m = k * 0.35 + s * 0.65; return a.slice(1).map((v, j) => lerp(v, b[j + 1], m)); };

/* Corps fuselé : prof = [t, haut, bas, demi-largeur], t = 0 au museau, 1 au bout du corps. Tête vers +z. */
function fish({ L, prof, seg = 26, ring = 16, fins = [], sq = 1 }) {
  const b = new Build(), f = curve(prof), Z = (t) => L * (0.5 - t);
  b.grid(ring, seg, (u, t) => { const [h, l, w] = f(t), a = u * TAU, c = Math.cos(a), s = Math.sin(a), e = Math.sign(s) * Math.pow(Math.abs(s), sq); return [e * w, c > 0 ? c * h : c * l, Z(t), t, c, 0, t]; });
  for (const q of fins) {
    if (q.k === 'mid') { // dorsale, anale : profil de hauteurs le long du corps
      const g = curve(q.h), n = q.n || 18;
      b.grid(n, 2, (u, v) => { const t = lerp(q.t0, q.t1, u), [h, l] = f(t), s = q.under ? -1 : 1, H = g(u)[0]; return [0, s * ((q.under ? l : h) * 0.88 + H * v), Z(t) - v * H * (q.sweep || 0.5), t, s * (1 + v), 1, t + v * 0.05]; });
    } else if (q.k === 'tail') {
      const [h, l] = f(1), z = Z(1), n = q.flat;
      b.grid(seg < 10 ? 6 : 14, seg < 10 ? 2 : 5, (u, v) => { const x = (u - 0.5) * 2, a = Math.abs(x), asym = x > 0 ? q.top || 1 : 1, len = q.len * (1 - (q.fork || 0) * Math.pow(1 - a, q.pw || 1.2)) * asym, y = x * lerp((h + l) * 0.5, q.span * asym, Math.pow(v, 0.75)); return n ? [y, 0, z + 0.03 * L * (1 - v) - v * len, 1 + v * 0.2, x, 1, 1 + v * 0.25] : [0, y, z + 0.03 * L * (1 - v) - v * len, 1 + v * 0.2, x, 1, 1 + v * 0.25]; });
    } else if (q.k === 'pec') { // paires : pectorales, pelviennes
      for (const s of [-1, 1]) { const [h, l, w] = f(q.t), y = q.y ?? -l * 0.35; b.grid(4, 2, (u, v) => { const c = (u - 0.5) * q.ch * (1 - v * (q.tap ?? 0.35)), o = v * q.len; return [s * (w * 0.86 + o * Math.cos(q.dn || 0.5) * (q.out ?? 0.75)), y - o * Math.sin(q.dn || 0.5), Z(q.t) - c - o * (q.sw ?? 0.6), q.t, v, 1.5, q.t, s * v, 0]; }); }
    } else if (q.k === 'wing') { // aileron épais : requins, dauphins, baleine, tortue
      const list = q.solo ? [0] : [-1, 1];
      for (const s of list) for (const side of [1, -1]) { const [h, l, w] = f(q.t), n = q.n || 9;
        b.grid(8, n, (u, v) => { const cv = Math.pow(v, 0.9), ch = q.ch * (1 - cv * (1 - (q.tip ?? 0.12))) * (v > 0.94 ? 0.75 : 1), o = q.len * v, x = u * ch, th = side * q.th * Math.pow(Math.max(0, Math.sin(Math.pow(u, 0.62) * 3.1416)), 0.8) * (1 - v * 0.75), back = q.sw * Math.pow(v, 1.35), z = Z(q.t) - x - back + (q.wave ? Math.sin(v * 24) * q.wave * (1 - u) : 0);
          if (q.solo) { const g = q.under ? -1 : 1; return [th, g * ((q.under ? l : h) * 0.82 + o), z, q.t + v * 0.02, 1, 2, q.t]; }
          const y0 = q.y ?? -l * 0.3; return [s * (w * 0.7 + o * Math.cos(q.dn || 0)), y0 - o * Math.sin(q.dn || 0) + th, z, u, v, q.id || 3, q.t, s, o]; }); }
    }
  }
  return b.build();
}

/* ---------- motifs ---------- */
const EYE = (z, y, r, iris = 'vec3(.85,.8,.6)') => `if(vAux.x<.5){ float e=length(vec2(vL.z-(${z.toFixed(4)}),vL.y-(${y.toFixed(4)}))),R=${r.toFixed(4)}; alb=mix(alb,${iris},smoothstep(R*1.05,R*.9,e)); alb=mix(alb,vec3(.008),smoothstep(R*.68,R*.55,e)); gloss=mix(gloss,2.2,step(e,R)); }`;
const TV = 'float t=vUv.x,v=vUv.y,fi=vAux.x,sc=texture2D(uNoise,vL.zy*6.).a; ';
// écailles posées sur le motif : relief fin et léger miroitement
const ECAILLE = (n, k) => `if(vAux.x<.5){ vec3 q=texture2D(t_ecaille,vec2(vUv.x*${n.toFixed(1)},asin(clamp(vUv.y,-1.,1.))*${(n * 0.16).toFixed(2)})).rgb; vec3 lz=normalize(vM[2]),ly=normalize(vM[1]); N=normalize(N+(lz*(q.g-.5)*-1.+ly*(q.b-.5))*${k.toFixed(2)}*2.); alb*=.72+.5*q.r; gloss*=.6+.9*q.r; } else { float ry=abs(sin(vUv.x*150.+vUv.y*3.)); alb*=.8+.25*ry; }`;
const PEAU = (s, k) => `{ float a; vec3 q=grain(t_peau,${s.toFixed(2)},${k.toFixed(2)},a); N=q; alb*=.72+.52*a; }`;
const band = (c, w, s = 0.012) => `smoothstep(${(w + s).toFixed(3)},${w.toFixed(3)},abs(t-(${c})))`;
const SPEC = {
  clown: { L: 0.2, ec: 1.3, eye: [0.071, 0.012, 0.0085], n: 0, amp: 0.13, k: 7,
    prof: [[0, 0.004, 0.004, 0.003], [0.08, 0.022, 0.022, 0.014], [0.25, 0.04, 0.042, 0.024], [0.5, 0.045, 0.045, 0.023], [0.78, 0.026, 0.026, 0.012], [1, 0.017, 0.017, 0.005]],
    fins: [{ k: 'mid', t0: 0.26, t1: 0.88, h: [[0, 0.008], [0.3, 0.022], [0.52, 0.014], [0.75, 0.03], [1, 0.012]], sweep: 0.4 }, { k: 'mid', under: 1, t0: 0.58, t1: 0.88, h: [[0, 0.01], [0.5, 0.028], [1, 0.012]] }, { k: 'tail', len: 0.045, span: 0.032, fork: -0.15 }, { k: 'pec', t: 0.31, len: 0.05, ch: 0.04, dn: 0.35, tap: -0.2 }],
    frag: `${TV} alb=vec3(1.,.30,.02)*(.85+.25*v+.1*sc); float b1=${band('.235+.02*v*v', 0.045)},b2=${band('.52-.045*(1.-v*v)', 0.05)},b3=${band('.90', 0.025)}; float e1=${band('.235+.02*v*v', 0.066)},e2=${band('.52-.045*(1.-v*v)', 0.071)},e3=${band('.90', 0.043)};
      if(fi<1.4){ alb=mix(alb,vec3(.02),max(e1,max(e2,e3))); alb=mix(alb,vec3(.95),max(b1,max(b2,b3))); } if(fi>.5){ float m=fi>1.4?v:(abs(v)-1.); if(t>1.) m=(t-1.)*5.; alb=mix(alb,vec3(.02),smoothstep(.78,.88,m)); } gloss=.35;` },
  bleu: { L: 0.36, ec: 2.2, eye: [0.118, 0.02, 0.0105], amp: 0.1, k: 6,
    prof: [[0, 0.006, 0.006, 0.004], [0.07, 0.035, 0.035, 0.015], [0.25, 0.075, 0.072, 0.026], [0.48, 0.085, 0.082, 0.027], [0.76, 0.055, 0.054, 0.015], [0.92, 0.02, 0.02, 0.007], [1, 0.021, 0.021, 0.005]],
    fins: [{ k: 'mid', t0: 0.2, t1: 0.9, h: [[0, 0.012], [0.3, 0.026], [0.8, 0.03], [1, 0.012]], sweep: 0.7 }, { k: 'mid', under: 1, t0: 0.42, t1: 0.9, h: [[0, 0.012], [0.5, 0.025], [1, 0.012]], sweep: 0.7 }, { k: 'tail', len: 0.075, span: 0.062, fork: 0.25 }, { k: 'pec', t: 0.3, len: 0.075, ch: 0.045, dn: 0.2 }],
    frag: `${TV} alb=vec3(.015,.10,.85)*(.8+.4*sc); float bk=smoothstep(.02,.10,v+.55*(t-.55)*(t-.55)*0.+.12*sin(t*5.))*smoothstep(.13,.17,t)*smoothstep(.93,.90,t); float ov=length(vec2((t-.50)*2.6,(v-.40)*1.25)); bk*=smoothstep(.38,.44,ov); if(fi>.5&&t<1.) bk=smoothstep(1.5,1.7,abs(v)); alb=mix(alb,vec3(.004,.004,.012),bk); float ye=smoothstep(.86,.90,t-abs(v)*.03*step(t,1.)); if(t<1.) ye*=smoothstep(.75,.2,abs(v)); if(t>1.) ye*=smoothstep(.93,.85,abs(v)); alb=mix(alb,vec3(1.,.72,.02),ye); if(fi>1.4) alb=mix(vec3(.02,.12,.8),vec3(1.,.75,.05),v); gloss=.4;` },
  idole: { L: 0.3, eye: [0.079, 0.028, 0.0095], amp: 0.07, k: 5,
    prof: [[0, 0.006, 0.006, 0.004], [0.09, 0.014, 0.016, 0.008], [0.19, 0.045, 0.045, 0.014], [0.4, 0.105, 0.1, 0.022], [0.6, 0.112, 0.105, 0.021], [0.82, 0.05, 0.05, 0.012], [0.94, 0.017, 0.017, 0.006], [1, 0.018, 0.018, 0.004]],
    fins: [{ k: 'mid', t0: 0.32, t1: 0.86, n: 22, h: [[0, 0.03], [0.06, 0.26], [0.16, 0.16], [0.3, 0.09], [0.7, 0.04], [1, 0.01]], sweep: 1.15 }, { k: 'mid', under: 1, t0: 0.5, t1: 0.86, h: [[0, 0.03], [0.25, 0.07], [1, 0.01]], sweep: 0.9 }, { k: 'tail', len: 0.05, span: 0.055, fork: 0.12 }, { k: 'pec', t: 0.4, len: 0.05, ch: 0.03, dn: 0.2 }],
    frag: `${TV} float tt=t; if(fi>.5&&t<1.) tt=t+(abs(v)-1.)*.02; alb=mix(vec3(.95,.94,.86),vec3(1.,.80,.12),smoothstep(.45,.62,tt)); float b1=smoothstep(.205,.215,tt)*smoothstep(.405,.395,tt),b2=smoothstep(.70,.71,tt)*smoothstep(.89,.88,tt); alb=mix(alb,vec3(.012),max(b1,b2)); alb=mix(alb,vec3(.95),${band('.885', 0.006, 0.004)}); if(t<.10) alb=mix(alb,vec3(1.,.42,.03),smoothstep(-.4,.4,v)); if(t>1.) alb=mix(vec3(.01),vec3(.9),smoothstep(1.16,1.18,t)); if(fi>.5&&fi<1.4&&v>1.&&t<.62) alb=mix(alb,vec3(1.),smoothstep(1.05,1.4,v)); gloss=.3;` },
  jaune: { L: 0.28, eye: [0.074, 0.022, 0.0085], amp: 0.09, k: 6,
    prof: [[0, 0.005, 0.005, 0.003], [0.08, 0.016, 0.018, 0.009], [0.25, 0.07, 0.065, 0.018], [0.5, 0.082, 0.076, 0.02], [0.8, 0.045, 0.043, 0.011], [0.93, 0.016, 0.016, 0.006], [1, 0.017, 0.017, 0.004]],
    fins: [{ k: 'mid', t0: 0.24, t1: 0.9, h: [[0, 0.015], [0.35, 0.045], [0.8, 0.045], [1, 0.01]], sweep: 0.9 }, { k: 'mid', under: 1, t0: 0.45, t1: 0.9, h: [[0, 0.015], [0.5, 0.038], [1, 0.01]], sweep: 0.9 }, { k: 'tail', len: 0.052, span: 0.045, fork: 0.12 }, { k: 'pec', t: 0.32, len: 0.055, ch: 0.032, dn: 0.2 }],
    frag: `${TV} alb=vec3(1.,.74,.01)*(.82+.22*v*step(fi,.5)+.12*sc); alb=mix(alb,vec3(1.),smoothstep(.02,.012,length(vec2(t-.925,v*.05)))*step(fi,.5)); gloss=.3;` },
  perroquet: { L: 0.62, ec: 2.6, eye: [0.222, 0.036, 0.0145], amp: 0.09, k: 6,
    prof: [[0, 0.022, 0.02, 0.012], [0.05, 0.045, 0.045, 0.028], [0.2, 0.09, 0.09, 0.05], [0.45, 0.105, 0.105, 0.052], [0.75, 0.066, 0.066, 0.03], [0.92, 0.036, 0.036, 0.013], [1, 0.038, 0.038, 0.008]],
    fins: [{ k: 'mid', t0: 0.24, t1: 0.88, h: [[0, 0.02], [0.2, 0.036], [0.9, 0.036], [1, 0.012]], sweep: 0.5 }, { k: 'mid', under: 1, t0: 0.55, t1: 0.88, h: [[0, 0.015], [0.5, 0.034], [1, 0.012]], sweep: 0.5 }, { k: 'tail', len: 0.1, span: 0.085, fork: 0.18 }, { k: 'pec', t: 0.29, len: 0.12, ch: 0.07, dn: 0.25 }],
    frag: `${TV} vec2 g=vec2(t*21.,v*4.6*step(fi,.5)); g.x+=.5*step(1.,mod(floor(g.y),2.)); vec2 q=fract(g)-.5; float s=smoothstep(.30,.5,length(q)); alb=mix(vec3(.03,.52,.50),vec3(.12,.30,.72),smoothstep(.2,-.8,v)); alb=mix(alb,vec3(.95,.36,.46),s*.75*step(fi,.5)*smoothstep(.14,.24,t)); alb=mix(alb,vec3(.98,.45,.30),smoothstep(.10,.03,abs(v-.05-.5*(.2-t)))*smoothstep(.26,.15,t)*step(fi,.5)); if(t<.035&&fi<.5) alb=vec3(.88,.92,.82); if(fi>.5&&fi<1.4){ float m=t>1.?abs(v):abs(v)-1.; alb=mix(vec3(.95,.42,.45),vec3(.03,.55,.75),smoothstep(.55,.8,m)); } if(fi>1.4) alb=mix(vec3(.1,.5,.7),vec3(.9,.5,.5),v*.6); gloss=.45;` },
  anthias: { L: 0.17, eye: [0.058, 0.008, 0.008], amp: 0.14, k: 7, seg: 8, ring: 6,
    prof: [[0, 0.005, 0.005, 0.003], [0.15, 0.022, 0.02, 0.012], [0.4, 0.029, 0.027, 0.014], [0.8, 0.014, 0.014, 0.006], [1, 0.01, 0.01, 0.003]],
    fins: [{ k: 'mid', n: 6, t0: 0.26, t1: 0.86, h: [[0, 0.008], [0.12, 0.03], [0.3, 0.016], [0.8, 0.018], [1, 0.006]], sweep: 0.7 }, { k: 'tail', len: 0.058, span: 0.036, fork: 0.62 }],
    frag: `${TV} alb=mix(vec3(1.,.36,.10),vec3(.98,.28,.42),smoothstep(-.5,.7,v+vI.y-.5)); alb=mix(alb,vec3(.85,.25,.75),step(.82,vI.x)*.8); if(t>1.) alb=mix(alb,vec3(1.,.6,.3),.4); gloss=.3; sss=.5;` },
  sardine: { L: 0.27, eye: [0.108, 0.006, 0.0095], amp: 0.12, k: 8, seg: 7, ring: 6,
    prof: [[0, 0.006, 0.007, 0.004], [0.15, 0.021, 0.024, 0.012], [0.42, 0.027, 0.033, 0.015], [0.85, 0.011, 0.011, 0.005], [1, 0.008, 0.008, 0.003]],
    fins: [{ k: 'mid', n: 3, t0: 0.42, t1: 0.58, h: [[0, 0.026], [1, 0.006]], sweep: 0.7 }, { k: 'tail', len: 0.056, span: 0.034, fork: 0.68 }],
    frag: `${TV} alb=mix(vec3(.78,.84,.88),vec3(.05,.16,.25),smoothstep(.15,.5,v)); alb=mix(alb,vec3(.75,.65,.2),.6*smoothstep(.09,.03,abs(v-.22))); alb*=.85+.3*sc; gloss=2.4; sss=.4;` },
  lanterne: { L: 0.16, eye: [0.055, 0.004, 0.0125], amp: 0.12, k: 7, seg: 7, ring: 6,
    prof: [[0, 0.012, 0.012, 0.006], [0.12, 0.022, 0.024, 0.012], [0.4, 0.022, 0.024, 0.012], [0.85, 0.009, 0.009, 0.004], [1, 0.008, 0.008, 0.003]],
    fins: [{ k: 'mid', n: 4, t0: 0.4, t1: 0.66, h: [[0, 0.018], [1, 0.005]] }, { k: 'tail', len: 0.036, span: 0.024, fork: 0.5 }],
    frag: `${TV} alb=mix(vec3(.45,.5,.55),vec3(.05,.06,.08),smoothstep(-.2,.6,v)); gloss=1.6; if(fi<.5){ float g=t*13.; float d=length(vec2(fract(g)-.5,(v+.62)*2.3)); float d2=length(vec2(fract(t*6.)-.5,(v+.15)*2.6)); float k=smoothstep(.34,.05,d)+.8*smoothstep(.22,.04,d2); emi=vec3(.10,.62,1.)*k*4.5*(.65+.35*sin(uTime*2.+vI.x*40.)); }` },
};
const swim = (S, ph) => `{ float fl=mix(.10,1.,smoothstep(.12,1.1,aux.y)); float wv=sin(${ph}-aux.y*${S.k.toFixed(1)}*.62); p.x+=wv*fl*${(S.L * S.amp).toFixed(4)}; if(aux.x>1.4&&aux.x<1.6){ float f=sin(uTime*7.+${ph}*.3)*.5; p.z+=abs(aux.z)*f*${(S.L * 0.12).toFixed(4)}; p.x-=aux.z*f*${(S.L * 0.05).toFixed(4)}; } }`;
const eyeOf = (S) => (S.eye ? EYE(...S.eye) : '');
const geos = {}; const geoOf = (id) => (geos[id] ??= fish(SPEC[id]));
const cpuMat = (id) => { const S = SPEC[id]; return seaMat({ defines: { IA: 1 }, local: swim(S, 'iA.x'), frag: S.frag + ECAILLE(S.ec || 1.6, 0.55) + eyeOf(S) }); };

/* Bancs entièrement calculés par la carte graphique : chaque poisson suit une trajectoire continue. */
const HEADING = `mat4 face(vec3 q,vec3 f,float s){ f=normalize(f); vec3 r=normalize(cross(vec3(0.,1.,0.),f)),k=cross(f,r); return mat4(vec4(r*s,0.),vec4(k*s,0.),vec4(f*s,0.),vec4(q,1.)); }
  vec3 dodge(vec3 q,float R){ R*=uGene; vec3 d=q-uPlayer; float l=length(d)+.001; return q+d/l*R*.75*smoothstep(R,.0,l); }`;
function schoolMat(id) {
  const S = SPEC[id];
  return seaMat({ defines: { IA: 1, IB: 1 }, vpars: `${HEADING}
      vec3 path(vec4 a,vec4 b,float t){ float s=.22+.3*a.y,h=a.x*6.2832; vec3 q=vec3(sin(t*s+h*3.)+.5*sin(t*s*1.7+h*5.),.55*sin(t*s*.8+h*7.)+.25*sin(t*s*2.1+h),cos(t*s*1.1+h*2.)+.5*cos(t*s*1.9+h)); return b.xyz+q*b.w*(.35+.4*a.z); }`,
    local: `{ vec3 q=path(iA,iB,uTime),f=path(iA,iB,uTime+.25)-q; f.y*=.6; q=dodge(q,2.6); q.y=max(q.y,ground(q.xz)+.35); M=face(q,f+vec3(1e-4),${id === 'lanterne' ? '1.5' : '.95'}+.5*iA.w); } ${swim(S, '(uTime*(8.+5.*iA.y)+iA.x*50.)')}`, frag: S.frag + ECAILLE(1.2, 0.4) + eyeOf(S) });
}
const ballMat = () => { const S = SPEC.sardine; return seaMat({ defines: { IA: 1 }, uniforms: { uC: { value: v3() }, uSq: { value: v3(1, 1, 1) } }, vpars: `${HEADING} uniform vec3 uC,uSq;
      vec3 path(vec4 a,float t){ float r=mix(.38,1.,sqrt(a.y)),y=(a.z-.5)*2.; float g=a.x*6.2832+t*(.42/(.35+r)); float R=5.*r*sqrt(max(0.,1.-y*y*.72))*(1.+.22*sin(g*2.+t*.31+y*2.)+.10*sin(g*3.-t*.47)); return uC+vec3(cos(g)*R*uSq.x,y*3.8*uSq.y+1.1*sin(g+t*.23+y),sin(g)*R*uSq.z)+.35*vec3(sin(t*.9+a.w*60.),sin(t*.7+a.w*90.),cos(t*.8+a.w*70.)); }`,
    local: `{ vec3 q=path(iA,uTime),f=path(iA,uTime+.18)-q; f.y*=.8; q=dodge(q,5.5); q.y=min(max(q.y,ground(q.xz)+.6),-.7); M=face(q,f,1.35+.55*iA.w); } ${swim(S, '(uTime*(11.+4.*iA.w)+iA.w*70.)')}`, frag: S.frag + ECAILLE(1.2, 0.6) + eyeOf(S) }); };

/* ---------- grands animaux ---------- */
const BIG = {
  requin: { L: 1.7, amp: 0.075, k: 6, prof: [[0, 0.012, 0.006, 0.03], [0.06, 0.055, 0.04, 0.08], [0.22, 0.12, 0.1, 0.12], [0.42, 0.135, 0.12, 0.125], [0.7, 0.075, 0.066, 0.06], [0.9, 0.034, 0.03, 0.026], [1, 0.026, 0.022, 0.014]], seg: 26, ring: 16,
    fins: [{ k: 'wing', solo: 1, t: 0.4, len: 0.2, ch: 0.21, sw: 0.14, th: 0.014 }, { k: 'wing', solo: 1, t: 0.78, len: 0.055, ch: 0.08, sw: 0.05, th: 0.007 }, { k: 'wing', solo: 1, under: 1, t: 0.79, len: 0.05, ch: 0.07, sw: 0.05, th: 0.007 }, { k: 'wing', t: 0.28, len: 0.34, ch: 0.17, sw: 0.17, th: 0.014, dn: 0.3, y: -0.06 }, { k: 'wing', t: 0.63, len: 0.1, ch: 0.1, sw: 0.05, th: 0.009, dn: 0.4 }, { k: 'tail', len: 0.2, span: 0.15, fork: 0.72, pw: 0.75, top: 1.75 }],
    frag: `${TV} alb=mix(vec3(.86,.86,.82),vec3(.34,.30,.25),smoothstep(-.28,.12,v+.10*sin(t*9.))); if(fi>.5){ alb=vec3(.36,.32,.27); float tip=fi>2.5?v:0.; if(fi>1.9&&fi<2.1) tip=smoothstep(.0,1.,(abs(vL.y)-.17)/.13); if(fi<1.4) tip=smoothstep(1.10,1.17,t)*.9+step(.86,abs(v))*.6; alb=mix(alb,vec3(.92),smoothstep(.55,.62,tip)*smoothstep(.76,.70,tip)*.8); alb=mix(alb,vec3(.015),smoothstep(.70,.76,tip)); } float g=0.; for(int i=0;i<5;i++) g=max(g,smoothstep(.0045,.0015,abs(t-(.185+float(i)*.0125)))*step(abs(v+.05),.42)); if(fi<.5) alb*=1.-g*.75; gloss=.3;`, eye: [0.73, 0.018, 0.0145, 'vec3(.55,.55,.45)'] },
  dauphin: { L: 2.5, amp: 0.06, k: 5, dolphin: 1, prof: [[0, 0.018, 0.016, 0.022], [0.075, 0.03, 0.03, 0.04], [0.085, 0.05, 0.034, 0.055], [0.12, 0.115, 0.075, 0.105], [0.25, 0.185, 0.17, 0.18], [0.42, 0.215, 0.21, 0.2], [0.65, 0.15, 0.15, 0.125], [0.88, 0.055, 0.055, 0.035], [1, 0.03, 0.03, 0.018]], seg: 34, ring: 18,
    fins: [{ k: 'wing', solo: 1, t: 0.43, len: 0.25, ch: 0.32, sw: 0.24, th: 0.025, tip: 0.08 }, { k: 'wing', t: 0.27, len: 0.36, ch: 0.17, sw: 0.24, th: 0.025, dn: 0.75, y: -0.11 }, { k: 'tail', flat: 1, len: 0.23, span: 0.33, fork: 0.45, pw: 1.4 }],
    frag: `${TV} float s=v+.14*sin(t*7.+.6)-.06; alb=mix(vec3(.82,.84,.84),vec3(.36,.42,.47),smoothstep(-.40,-.16,s)); alb=mix(alb,vec3(.15,.19,.23),smoothstep(.10,.42,s)); if(fi>.5) alb=vec3(.15,.19,.23); if(fi<.5) alb*=1.-.6*smoothstep(.055,.02,abs(v+.12-(.09-t)*1.5))*step(t,.115); gloss=1.1; sss=.15;`, eye: [0.905, -0.012, 0.0145, 'vec3(.12)'] },
  baleine: { L: 13, amp: 0.035, k: 3.5, dolphin: 1, prof: [[0, 0.12, 0.22, 0.3], [0.05, 0.3, 0.62, 0.72], [0.16, 0.62, 1.15, 1.08], [0.3, 0.98, 1.38, 1.26], [0.45, 1.12, 1.18, 1.18], [0.68, 0.74, 0.72, 0.72], [0.88, 0.34, 0.32, 0.24], [1, 0.17, 0.17, 0.09]], seg: 44, ring: 28,
    fins: [{ k: 'wing', solo: 1, t: 0.63, len: 0.34, ch: 1.1, sw: 0.5, th: 0.12 }, { k: 'wing', t: 0.29, len: 4.1, ch: 0.98, sw: 1.7, th: 0.13, dn: 0.55, y: -0.45, tip: 0.3, wave: 0.07, n: 22, id: 4 }, { k: 'tail', flat: 1, len: 1.35, span: 2.1, fork: 0.42, pw: 1.3 }],
    frag: `${TV} float n=texture2D(uNoise,vL.zy*.11).r,m=texture2D(uNoise,vL.zx*.3).b; float s=v+(n-.5)*.7; alb=mix(vec3(.72,.75,.76),vec3(.055,.07,.085),smoothstep(-.72,-.38,s)); if(fi<.5&&v<-.12&&t<.5){ float g=abs(sin(vL.x*17.+vL.y*3.)); alb*=mix(1.,.45,smoothstep(.35,.0,g)*smoothstep(-.12,-.3,v)*smoothstep(.52,.44,t)); } if(fi>3.5) alb=mix(vec3(.75,.78,.79),vec3(.07,.085,.10),smoothstep(.50,.62,n+vUv.x*.18-.02)); if(fi>.5&&fi<3.5) alb=vec3(.06,.075,.09); vec2 q=vec2(vL.z*2.6,vL.x*2.6); float kn=smoothstep(.16,.07,length(fract(q)-.5))*step(t,.17)*step(.25,v)*step(fi,.5); alb=mix(alb,vec3(.30,.32,.32),kn); alb=mix(alb,vec3(.62),smoothstep(.70,.78,m)*.28); gloss=.5;`, eye: [4.35, -0.16, 0.075, 'vec3(.06)'] },
  baudroie: { L: 0.62, amp: 0.05, k: 5, prof: [[0, 0.13, 0.07, 0.10], [0.06, 0.165, 0.15, 0.135], [0.25, 0.2, 0.2, 0.165], [0.55, 0.17, 0.165, 0.13], [0.8, 0.075, 0.075, 0.05], [1, 0.045, 0.045, 0.018]], seg: 22, ring: 18,
    fins: [{ k: 'mid', t0: 0.72, t1: 0.96, h: [[0, 0.03], [0.5, 0.075], [1, 0.02]], sweep: 0.9 }, { k: 'mid', under: 1, t0: 0.74, t1: 0.96, h: [[0, 0.02], [0.5, 0.055], [1, 0.02]], sweep: 0.9 }, { k: 'tail', len: 0.17, span: 0.1, fork: -0.1 }, { k: 'pec', t: 0.62, len: 0.09, ch: 0.07, dn: 0.1, tap: -0.3 }],
    frag: `${TV} float n=texture2D(uNoise,vL.zy*1.6).g; alb=mix(vec3(.030,.022,.022),vec3(.10,.07,.06),n); float mo=length(vec2(vL.x*.8,(vL.y+.015+vL.x*vL.x*2.5)*1.55)); if(fi<.5&&vL.z>.255) alb=mix(vec3(.10,.012,.015),alb,smoothstep(.115,.128,mo)); if(fi>4.5&&fi<5.5) alb=vec3(.85,.88,.8); if(fi>5.5){ alb=vec3(.12,.1,.1); if(fi>6.5) emi=vec3(.25,.95,.85)*(5.5+2.*sin(uTime*2.3)); } vec3 lp=vec3(0.,.30,.46); float ld=length(vL-lp); emi+=alb*vec3(.35,1.,.9)*1.7/(.06+ld*ld*8.); gloss=.5;`, eye: [0.215, 0.085, 0.014, 'vec3(.35,.4,.4)'] },
};
function bigGeo(id) {
  if (geos[id]) return geos[id];
  if (id !== 'baudroie') return (geos[id] = fish(BIG[id]));
  // La baudroie : gueule ouverte garnie de dents, et sa canne lumineuse.
  const b = new Build(), S = BIG.baudroie, base = fish(S), pos = base.attributes.position, uv = base.attributes.uv, ax = base.attributes.aux;
  for (let i = 0; i < pos.count; i++) { let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const fi = ax.getX(i); if (fi < 0.5 && z > 0.24) { const m = Math.hypot(x * 0.8, (y + 0.015 + x * x * 2.5) * 1.55); if (m < 0.12) z -= 0.13 * (1 - (m / 0.12) ** 2); } b.p.push(x, y, z); b.u.push(uv.getX(i), uv.getY(i)); b.a.push(fi, ax.getY(i), ax.getZ(i), ax.getW(i)); }
  b.i.push(...base.index.array);
  for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, x = Math.cos(a) * 0.125, up = Math.sin(a) > 0, y = Math.sin(a) * 0.074 - 0.015 - x * x * 2.5, l = (up ? 0.045 : 0.075) * (0.6 + 0.6 * noise(i * 5.1, 2)), z = 0.292 - Math.abs(x) * 0.25; b.tube([[x, y, z], [x * 0.94, y + (up ? -l : l) * 0.6, z + 0.016], [x * 0.9, y + (up ? -l : l), z + 0.008]], (t) => 0.0065 * (1.05 - t), 4, () => [5, 0]); }
  b.tube([[0, 0.17, 0.16], [0, 0.27, 0.22], [0, 0.335, 0.33], [0, 0.325, 0.42], [0, 0.3, 0.455]], (t) => 0.007 - t * 0.003, 5, () => [6, 0]); b.ball(0, 0.298, 0.462, 0.021, 0.026, 0.021, 9, 7, [7, 0]);
  return (geos[id] = b.build());
}
const bigMat = (id) => { const S = BIG[id], ax = S.dolphin ? 'y' : 'x'; return seaMat({ uniforms: { uPh: { value: 0 } }, vpars: 'uniform float uPh;', local: `{ float fl=mix(.06,1.,smoothstep(.2,1.15,aux.y)); p.${ax}+=sin(uPh-aux.y*${S.k.toFixed(1)}*.7)*fl*${(S.L * S.amp).toFixed(4)}; ${id === 'baleine' ? 'if(aux.x>3.5){ float o=aux.w/4.1; p.y+=sin(uPh*.55-o*1.1)*o*o*.95; }' : ''} }`, frag: S.frag + PEAU(id === 'dauphin' ? 0.5 : 0.8, id === 'dauphin' ? 0.12 : 0.3) + eyeOf(S) }); };

function mantaGeo() {
  const b = new Build(), lead = curve([[0, 0.62], [0.12, 0.6], [0.3, 0.42], [0.6, 0.16], [0.85, -0.12], [1, -0.42]]), trail = curve([[0, -0.72], [0.12, -0.62], [0.3, -0.4], [0.6, -0.3], [0.85, -0.38], [1, -0.46]]), th = curve([[0, 0.17], [0.15, 0.145], [0.35, 0.07], [0.7, 0.025], [1, 0.004]]);
  for (const s of [1, -1]) b.grid(46, 14, (u, v) => { const x = (u - 0.5) * 2, a = Math.abs(x), z = lerp(lead(a)[0], trail(a)[0], v), y = s * th(a)[0] * Math.pow(Math.sin(Math.pow(v, 0.55) * Math.PI), 0.75) * (s > 0 ? 1 : 0.75); return [x * 1.75, y, z, a, v, s > 0 ? 0 : 1, a]; });
  for (const s of [-1, 1]) b.grid(6, 8, (u, v) => { const a = u * Math.PI * 1.15 - 0.3, r = 0.055 * (1 - v * 0.35); return [s * (0.25 - v * 0.05 + Math.cos(a) * r * 0.6), -0.02 - v * 0.05 + Math.sin(a) * r, 0.56 + v * 0.3, 0.1, 0, 2, 0]; });
  b.tube([[0, 0.01, -0.66], [0, 0.02, -1.1], [0, 0.03, -1.6], [0, 0.02, -2.1]], (t) => 0.024 * (1.08 - t), 6, () => [3, 0]);
  b.grid(4, 3, (u, v) => [0, 0.03 + v * 0.1, -0.52 - u * 0.17 * (1 - v * 0.5) - v * 0.12, 0, 0, 3, 0]);
  return b.build();
}
const mantaMat = () => seaMat({ uniforms: { uPh: { value: 0 } }, vpars: 'uniform float uPh;', local: 'float o=aux.x<1.5?aux.y:0.; p.y+=sin(uPh-o*1.5)*o*o*.62+sin(uPh)*-.05; p.x*=1.-.10*o*(.5+.5*sin(uPh-o*1.5+1.5)); if(aux.x>2.5) p.x+=sin(uTime*.8+p.z)*.05*(-p.z-.6);', frag: `
    float n=texture2D(uNoise,vL.xz*.35).r,m=texture2D(uNoise,vL.xz*.8+.3).b; vec3 dk=vec3(.022,.026,.032),wh=vec3(.86,.88,.87);
    if(vAux.x<.5){ float sh=smoothstep(.10,.0,abs(abs(vL.x)*.85-.36+(vL.z-.28)*.9+(n-.5)*.25))*smoothstep(-.05,.12,vL.z)*smoothstep(.95,.3,abs(vL.x)); alb=mix(dk*(.7+.8*n),wh*.75,sh*.85); }
    else if(vAux.x<1.5){ alb=wh; alb=mix(alb,dk,smoothstep(.60,.95,vUv.x+(n-.5)*.25)*.8); alb=mix(alb,dk,smoothstep(.70,.73,m)*step(vL.z,-.05)*step(abs(vL.x),.55)); float g=0.; for(int i=0;i<5;i++){ g=max(g,smoothstep(.014,.006,abs(vL.z-(.27-float(i)*.075)+abs(vL.x)*.25))*step(.09,abs(vL.x))*step(abs(vL.x),.27)); } alb=mix(alb,dk,g*.85); }
    else if(vAux.x<2.5) alb=mix(dk,wh,.25*step(0.,-vL.x*0.)); else alb=dk; if(vAux.x<1.5){ float e=length(vec2(abs(vL.x)-.335,vL.z-.44)); alb=mix(alb,vec3(.0),smoothstep(.028,.02,e)); } gloss=.35; sss=.2; ${PEAU(.45, .22)}` });

function turtleGeo() {
  const b = new Build(), rim = (a) => 1 + 0.05 * Math.cos(a * 2) - 0.1 * Math.max(0, -Math.sin(a)) ** 4;
  // carapace, plastron
  b.grid(36, 9, (u, v) => { const a = u * TAU, k = rim(a), r = Math.sin(v * 1.5708), z = Math.sin(a), nar = z < 0 ? 1 - 0.28 * z * z : 1; return [Math.cos(a) * r * 0.4 * k * nar, 0.03 + 0.19 * Math.max(0, Math.cos(v * 1.5708)) ** 0.85, z * r * 0.52 * k, u, v, 0]; });
  b.grid(36, 5, (u, v) => { const a = u * TAU, k = rim(a), r = 1 - v, z = Math.sin(a), nar = z < 0 ? 1 - 0.28 * z * z : 1; return [Math.cos(a) * r * 0.4 * k * nar, 0.03 - 0.1 * Math.sin(v * 1.5708) ** 0.6, z * r * 0.52 * k, u, v, 1]; });
  // cou et tête
  b.tube([[0, 0.02, 0.4], [0, 0.03, 0.52], [0, 0.05, 0.6], [0, 0.06, 0.67], [0, 0.055, 0.75], [0, 0.04, 0.81], [0, 0.03, 0.835]], (t) => [0.1, 0.085, 0.082, 0.092, 0.085, 0.055, 0.012][Math.round(t * 6)], 14, () => [2]);
  // nageoires : id 3 avant, 4 arrière ; z = côté, w = distance à l'épaule
  const flip = (id, x, z, len, ch, sw) => { for (const s of [-1, 1]) for (const q of [1, -1]) b.grid(7, 12, (u, v) => { const c = ch * (0.55 + 0.75 * Math.sin(Math.min(1, v * 0.8 + 0.12) * 2.4)) * (1 - v ** 5 * 0.8), th = q * 0.024 * (1 - v * 0.7) * Math.sin(Math.pow(u, 0.6) * 3.14); return [s * (x + v * len), 0.01 + th, z + (0.4 - u) * c - sw * v ** 1.6, u, v, id, 0, s, v * len]; }); };
  flip(3, 0.27, 0.3, 0.62, 0.19, 0.42); flip(4, 0.2, -0.36, 0.27, 0.15, 0.2);
  b.tube([[0, 0.0, -0.46], [0, -0.01, -0.58]], (t) => 0.03 * (1.1 - t), 6, () => [2]);
  return b.build();
}
const turtleMat = () => seaMat({ uniforms: { uPh: { value: 0 } }, vpars: 'uniform float uPh;', local: `
    if(aux.x>2.5){ float fr=step(aux.x,3.5),o=aux.w; float a=fr>.5?sin(uPh)*.62-.12:sin(uPh+1.)*.18-.15, tw=fr>.5?cos(uPh)*.55:0.; float x0=fr>.5?.27:.20, z0=fr>.5?.3:-.36;
      vec3 q=vec3((p.x-aux.z*x0)*aux.z,p.y,p.z-z0); float bend=a*(.55+.75*o/.62); float zz=q.z,yy=q.y-sin(tw)*q.z*o*1.6; q=vec3(q.x*cos(bend)-yy*sin(bend),q.x*sin(bend)+yy*cos(bend),zz-o*.12*cos(uPh)*fr); p=vec3(aux.z*(q.x+x0),q.y,q.z+z0); n=normalize(vec3(n.x-aux.z*sin(bend)*n.y,n.y,n.z)); } p.y+=sin(uPh+2.)*.02;`,
  fpars: `vec3 vor(vec2 x){ vec2 n=floor(x),f=fract(x); float a=9.,b=9.,id=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); float h=hash(n.x+g.x+(n.y+g.y)*57.); vec2 o=vec2(.5)+.22*vec2(sin(h*40.),cos(h*70.)); float d=length(g+o-f); if(d<a){ b=a; a=d; id=h; } else if(d<b) b=d; } return vec3(a,b,id); }`,
  frag: `if(vAux.x<.5){ // écailles : cinq vertébrales, quatre costales de chaque côté, bordure
      vec2 q; float line; float zz=vL.z,xx=abs(vL.x); float c1=.105+.02*cos(zz*31.); if(vUv.y>.88){ line=abs(fract(vUv.x*24.)-.5)*2.; line=min(smoothstep(1.,.86,line),smoothstep(.0,.03,vUv.y-.88)); q=vec2(vUv.x*24.,0.); }
      else { float ve=step(xx,c1); float cell=ve>.5?(zz+.5)*5.6:(zz+.42)*4.6-xx*.5; line=smoothstep(.0,.07,abs(fract(cell)-.5)<.5?min(fract(cell),1.-fract(cell)):0.); line=min(line,smoothstep(.0,.014,abs(xx-c1))); line=min(line,smoothstep(0.,.02,.88-vUv.y)); q=vec2(cell,ve); }
      float ray=texture2D(uNoise,vec2(atan(vL.x,fract(q.x)-.5)*.6,floor(q.x)*.13+q.y*.4)).b; alb=mix(vec3(.13,.075,.03),vec3(.42,.27,.10),ray); alb=mix(alb,vec3(.50,.42,.20),smoothstep(.62,.8,ray)*.6); alb=mix(vec3(.62,.54,.34),alb,.25+.75*line); alb*=.8+.35*texture2D(uNoise,vL.xz*1.1).r; gloss=.22; }
    else if(vAux.x<1.5) alb=vec3(.80,.72,.48);
    else { vec2 q=vAux.x>2.5?vec2(vAux.w*13.,vL.z*13.):vec2(atan(vL.x,vL.y-.05)*3.,vL.z*17.); vec3 o=vor(q); float l=smoothstep(.04,.16,o.y-o.x); alb=mix(vec3(.80,.74,.52),mix(vec3(.12,.10,.06),vec3(.26,.20,.10),o.z),l); if(N.y<-.1&&vAux.x>2.5) alb=mix(alb,vec3(.75,.70,.5),.55); if(vAux.x<2.5){ float e=length(vec2(vL.z-.735,vL.y-.075)); alb=mix(alb,vec3(.70,.64,.42),smoothstep(.035,.03,e)); alb=mix(alb,vec3(.01),smoothstep(.020,.015,e)); gloss=mix(.2,2.,step(e,.018)); if(vL.z>.79) alb=mix(alb,vec3(.55,.48,.28),.7); } } { float a; N=grain(t_peau,1.4,.4,a); alb*=.70+.55*a; }` });

function octopusGeo() {
  const b = new Build(), r = rng(3);
  b.grid(18, 14, (u, v) => { const a = u * TAU, k = Math.sin(v * Math.PI), y = lerp(0.62, 0.04, v), w = 0.012 * (1 - v) + 0.045 * Math.min(1, v * 8) + 0.19 * k ** 0.8 * (1 - 0.32 * Math.exp(-(((v - 0.72) / 0.1) ** 2))); return [Math.cos(a) * w, y - 0.02, Math.sin(a) * w * 1.05 - 0.24 * (1 - v) ** 1.5, u, v, 0, 0]; });
  for (const s of [-1, 1]) b.ball(s * 0.095, 0.27, 0.115, 0.038, 0.042, 0.038, 10, 8, [2, 0]);
  for (let i = 0; i < 8; i++) { const a0 = (i + 0.5) / 8 * TAU, pts = [], cu = (r() < 0.5 ? -1 : 1) * (0.9 + r() * 1.6), L = 0.75 + r() * 0.35; let x = Math.cos(a0) * 0.09, z = Math.sin(a0) * 0.09, a = a0; for (let j = 0; j <= 18; j++) { const t = j / 18; pts.push([x, 0.1 * (1 - t) ** 3 + 0.035 + 0.05 * Math.sin(t * 7 + i) * t, z]); a += cu * 0.05 * (0.3 + t * 3.4); x += Math.cos(a) * L / 18; z += Math.sin(a) * L / 18; } b.tube(pts, (t) => 0.062 * (1 - t) ** 0.8 + 0.006, 8, (t) => [1, t, i / 8]); }
  return b.build();
}
const octoMat = () => seaMat({ uniforms: { uMood: { value: 0 } }, vpars: 'uniform float uMood;', local: 'if(aux.x>.5&&aux.x<1.5){ float t=aux.y; p.x+=t*t*.09*sin(uTime*1.1+aux.z*20.-t*5.); p.z+=t*t*.09*cos(uTime*.9+aux.z*30.-t*4.); p.y+=t*t*.05*(1.+sin(uTime*1.4+aux.z*17.-t*6.)); } else if(aux.x<.5){ float k=1.+.045*sin(uTime*1.8)*(1.-uv.y); p.xz*=k; p+=n*.012*uMood*step(.5,fract(sin(dot(floor(position*30.),vec3(7.,13.,21.)))*51.)); }', fpars: 'uniform float uMood;', frag: `
    float n=texture2D(uNoise,vL.xz*1.1+vL.y).g,m=texture2D(uNoise,vL.xy*3.+vL.z*2.).a,w=texture2D(uNoise,vL.xz*.7+uTime*.03).r; vec3 calm=mix(vec3(.42,.17,.10),vec3(.62,.34,.20),n),al1=mix(vec3(.10,.03,.03),vec3(.95,.90,.78),smoothstep(.45,.62,m)); alb=mix(calm,al1,smoothstep(.35,.65,uMood+(w-.5)*.6)); alb*=.8+.4*m; if(vAux.x>.5&&vAux.x<1.5&&N.y<-.2) alb=mix(alb,vec3(.9,.78,.68),.6); if(vAux.x>1.5){ alb=vec3(.85,.72,.42); if(vL.z>.13&&abs(vL.y-.27)<.011) alb=vec3(.01); gloss=1.8; } else gloss=.55; sss=.4; if(vAux.x<1.5){ float a; N=grain(t_polype,1.1,.35+.5*uMood,a); alb*=.7+.5*a; }` });

function jellyGeo() {
  const b = new Build();
  b.grid(28, 9, (u, v) => { const a = u * TAU, t = v * 1.62, R = Math.sin(t) * 0.5 * (1 + 0.03 * Math.cos(a * 8) * v ** 6); return [Math.cos(a) * R, Math.cos(t) * 0.36, Math.sin(a) * R, u, v, 0, v]; });
  b.grid(28, 4, (u, v) => { const a = u * TAU, t = 1.62 - v * 1.4, R = Math.sin(t) * 0.46; return [Math.cos(a) * R, Math.cos(t) * 0.2, Math.sin(a) * R, u, 1 - v, 1, 1 - v]; });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; b.grid(2, 14, (u, v) => { const w = (u - 0.5) * 0.12 * (1 - v * 0.6), q = 0.07 + 0.04 * Math.sin(v * 21 + u * 5); return [Math.cos(a) * q - Math.sin(a) * w, 0.12 - v * 0.95, Math.sin(a) * q + Math.cos(a) * w, u, v, 2, v]; }); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; b.grid(1, 8, (u, v) => { const w = (u - 0.5) * 0.007, R = 0.49 - 0.06 * v; return [Math.cos(a) * R - Math.sin(a) * w, -0.02 - v * (0.55 + 0.25 * noise(i * 3.1, 1)), Math.sin(a) * R + Math.cos(a) * w, u, v, 3, v]; }); }
  return b.build();
}
const JBOB = (a, t) => [Math.sin(t * 0.11 + a.x * 40) * 1.6, Math.sin(t * 0.17 + a.x * 70) * 1.3, Math.cos(t * 0.09 + a.x * 55) * 1.6];
const jellyMat = (gpu) => seaMat({ defines: { IA: 1 }, transparent: true, depthWrite: false, local: `{ float ph=uTime*1.7+iA.x*60.,pu=sin(ph); ${gpu ? 'M[3].xyz+=vec3(sin(uTime*.11+iA.x*40.)*1.6,sin(uTime*.17+iA.x*70.)*1.3+.10*pu,cos(uTime*.09+iA.x*55.)*1.6);' : ''}
      if(aux.x<1.5){ float k=aux.y*aux.y; p.xz*=1.-k*(.16+.16*pu); p.y-=k*.06*(1.+pu); } else { float t=aux.y; p.xz*=1.-(.12+.12*pu)*(1.-t); p.x+=t*.16*sin(uTime*1.1-t*4.+iA.x*50.); p.z+=t*.14*cos(uTime*.9-t*3.5+iA.x*30.); p.y+=t*.05*sin(ph-t*3.); } }`,
  frag: `vec3 V=normalize(cameraPosition-P); float fr=1.-abs(dot(N,V)); vec3 tn=mix(vec3(.55,.75,1.),vec3(1.,.62,.82),step(.5,fract(vI.x*7.3))); alb=tn; sss=1.; gloss=.5;
      if(vAux.x<.5){ al=.10+.62*pow(fr,2.2)+.15*smoothstep(.93,1.,vUv.y); float g=0.; for(int i=0;i<4;i++){ float a=float(i)*1.5708+.6; vec2 c=vec2(cos(a),sin(a))*.15; g=max(g,smoothstep(.022,.0,abs(length(vL.xz-c)-.066))); } al=max(al,g*.6); alb=mix(alb,vec3(1.,.7,.9),g); }
      else if(vAux.x<1.5) al=.05+.2*fr; else if(vAux.x<2.5) al=.42*(1.-vUv.y*.8); else al=.35*(1.-vUv.y);
      emi=tn*(.025+.16*uNight+.10*smoothstep(-30.,-90.,P.y))*(.6+fr);` });

function nautilusGeo() {
  const b = new Build(), k = 0.185;
  b.grid(18, 74, (u, v) => { const th = v * TAU * 2.35, R = 0.34 * Math.exp(k * (th - TAU * 2.35) * 1.0), r = R * 0.62, a = u * TAU, c = R + Math.cos(a) * r * 0.95; return [Math.sin(a) * r * 0.86, Math.cos(th) * -c * 0.72 + 0.02, Math.sin(th) * c * 0.72, u, v, 0]; });
  b.ball(0, 0.0, 0.31, 0.11, 0.13, 0.09, 12, 9, [1]); b.ball(0, 0.13, 0.26, 0.12, 0.06, 0.13, 12, 7, [2]);
  for (const s of [-1, 1]) b.ball(s * 0.1, 0.0, 0.32, 0.026, 0.036, 0.036, 8, 7, [3]);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.085 * Math.sqrt(i / 26), l = 0.13 + 0.1 * noise(i * 2.3, 4), x = Math.cos(a) * q, y = Math.sin(a) * q - 0.02; b.tube([[x, y, 0.36], [x * 1.7, y * 1.5, 0.36 + l * 0.6], [x * 2.1, y * 1.7 - 0.02, 0.36 + l]], (t) => 0.011 * (1.1 - t * 0.7), 4, (t) => [4, t]); }
  return b.build();
}
const nautMat = () => seaMat({ local: 'if(aux.x>3.5){ p.x+=aux.y*.02*sin(uTime*1.5+position.y*70.); p.y+=aux.y*.02*cos(uTime*1.2+position.x*70.); }', frag: `alb=vec3(.93,.89,.80); if(vAux.x<.5){ float s=texture2D(uNoise,vec2(vUv.y*1.1,vUv.x*.5)).b; float st=smoothstep(.40,.60,sin(vUv.y*88.+s*7.)*.5+.5); float bk=smoothstep(.02,.24,vUv.y)*smoothstep(.965,.80,vUv.y+.10*abs(cos(vUv.x*3.1416))); float side=smoothstep(.10,.55,abs(cos(vUv.x*3.1416))); alb=mix(alb,vec3(.55,.17,.06),st*bk*side); if(vUv.y>.985) alb=vec3(.05,.03,.03); gloss=1.1; } else if(vAux.x<1.5) alb=vec3(.75,.5,.35); else if(vAux.x<2.5) alb=mix(vec3(.75,.42,.22),vec3(.95,.9,.8),step(.6,texture2D(uNoise,vL.xz*3.).b)); else if(vAux.x<3.5){ alb=vec3(.85,.75,.55); if(length(vL.yz-vec2(0.,.33))<.011) alb=vec3(.01); } else alb=mix(vec3(.85,.65,.45),vec3(.95,.85,.7),step(.5,fract(vAux.y*7.))); sss=.4;` });

function seahorseGeo() {
  const b = new Build(), pts = []; for (let i = 0; i <= 44; i++) { const t = i / 44; if (t < 0.42) { const k = t / 0.42; pts.push([0, 0.32 - k * 0.2, 0.012 * Math.sin(k * 3.1) + 0.02 * Math.sin(k * 1.6)]); } else { const k = (t - 0.42) / 0.58, a = k * 5.6, R = 0.052 * (1 - k * 0.72); pts.push([0, 0.12 - k * 0.09 - Math.sin(Math.min(a, 1.5)) * 0.03 - (1 - Math.cos(a)) * R * 0.55, 0.02 - 0.02 * k + Math.sin(a) * R]); } }
  b.tube(pts, (t) => (t < 0.05 ? 0.018 : t < 0.42 ? 0.022 + 0.022 * Math.sin((t - 0.05) / 0.37 * 3.1) : 0.02 * (1.05 - (t - 0.42) / 0.58 * 0.85)) * (1 + 0.1 * Math.sign(Math.sin(t * 150))), 8, () => [0]);
  b.tube([[0, 0.3, 0], [0, 0.335, 0.008], [0, 0.35, 0.03], [0, 0.338, 0.058], [0, 0.325, 0.085], [0, 0.316, 0.108]], (t) => [0.02, 0.028, 0.027, 0.013, 0.009, 0.011][Math.round(t * 5)], 8, () => [1]);
  b.tube([[0, 0.36, 0.005], [0, 0.385, -0.004]], (t) => 0.01 + t * 0.006, 5, () => [1]);
  b.grid(6, 3, (u, v) => [0, 0.17 + u * 0.075, -0.012 - v * 0.045 * Math.sin(u * 3.1 + 0.1), u, v, 2, v]); return b.build();
}
const seahorseMat = () => seaMat({ local: 'if(aux.x>1.5) p.x+=aux.y*.012*sin(uTime*26.+p.y*120.); p.x+=.012*sin(uTime*.8)*p.y*4.; p.z+=.02*sin(uTime*.6+1.)*p.y*2.;', frag: 'alb=mix(vec3(.95,.62,.10),vec3(.80,.38,.05),texture2D(uNoise,vL.yz*6.).b); if(vAux.x>1.5){ alb=vec3(1.,.85,.5); } if(vAux.x>.5&&vAux.x<1.5){ float e=length(vec2(vL.z-.030,vL.y-.352)); alb=mix(alb,vec3(.95,.9,.7),smoothstep(.0105,.009,e)); alb=mix(alb,vec3(.01),smoothstep(.006,.005,e)); } sss=.6; gloss=.2;' });

function morayGeo() { const b = new Build(); b.grid(14, 40, (u, t) => { const a = u * TAU, h = t < 0.1 ? lerp(0.035, 0.085, t * 10) : lerp(0.085, 0.07, t), w = h * (t < 0.12 ? 0.62 : 0.72); return [Math.sin(a) * w, Math.cos(a) * h, 0.9 - t * 1.8, t, Math.cos(a), 0, t]; }); b.grid(30, 2, (u, v) => { const t = 0.08 + u * 0.92; return [0, 0.075 + v * 0.045, 0.9 - t * 1.8, t, 1 + v, 1, t]; }); return b.build(); }
const morayMat = () => seaMat({ local: '{ float t=aux.y; p.x+=.16*sin(uTime*.9-t*5.)*smoothstep(1.,.0,t); p.y+=.06*sin(uTime*.7-t*3.)*(1.-t); if(uv.x<.075&&aux.x<.5) p.y+=(uv.y>0.?1.:-1.)*.016*(.5+.5*sin(uTime*1.6)); }', frag: `float a=texture2D(uNoise,vec2(vUv.x*2.4,vUv.y*.35)).a,b=texture2D(uNoise,vec2(vUv.x*5.,vUv.y*.7)).b; alb=mix(vec3(.30,.20,.09),vec3(.72,.58,.28),smoothstep(.5,.62,b)); alb=mix(alb,vec3(.07,.045,.02),smoothstep(.58,.66,a)); if(vUv.x<.055&&abs(vUv.y+.12)<.10) alb=vec3(.03,.01,.01); ${EYE(0.815, 0.028, 0.0105, 'vec3(.9,.85,.7)')} gloss=.6;` });

function siphonGeo() { const b = new Build(); b.grid(5, 420, (u, v) => { const a = u * TAU, r = 0.03 + 0.045 * Math.pow(Math.abs(Math.sin(v * 420 * 0.55)), 3) + (v < 0.03 ? 0.12 * Math.sin(v / 0.03 * 3.1) : 0); return [Math.cos(a) * r, Math.sin(a) * r, 0, u, v, 0, v]; }); for (let i = 0; i < 170; i++) { const s = 0.03 + i / 170 * 0.95; b.grid(1, 7, (u, v) => [(u - 0.5) * 0.012 + Math.sin(i * 2.4) * v * 0.2, -v * (0.5 + 0.9 * noise(i * 1.7, 3)), Math.cos(i * 2.4) * v * 0.2, u, v, 1, s]); } return b.build(); }
const siphonMat = () => seaMat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vpars: 'vec3 sp(float s,float t){ float a=s*8.5+t*.05; return vec3(cos(a)*(5.+2.*sin(s*5.+t*.07)),s*11.-5.5+1.2*sin(s*9.-t*.13),sin(a)*(5.+1.5*cos(s*4.+t*.09))); }', local: '{ vec3 c=sp(aux.y,uTime); vec3 f=normalize(sp(aux.y+.002,uTime)-c),r=normalize(cross(vec3(0.,1.,0.),f)),k=cross(f,r); if(aux.x<.5) p=c+r*p.x+k*p.y; else p=c+p+vec3(sin(uTime*.7+aux.y*60.+p.y*2.),0.,cos(uTime*.6+aux.y*50.+p.y*2.))*.12*uv.y; }', frag: `float pu=pow(.5+.5*sin(vAux.y*46.-uTime*2.2),5.),be=pow(abs(sin(vUv.y*231.)),4.); vec3 c1=mix(vec3(.12,.55,1.),vec3(1.,.25,.55),.5+.5*sin(vAux.y*9.+1.)); alb=vec3(0.); if(vAux.x<.5) emi=c1*(.10+be*.55+pu*1.5); else emi=c1*(.05+.4*pu)*(1.-vUv.y)*.8; al=1.; gloss=0.;` });

function combGeo() { const b = new Build(); b.grid(32, 18, (u, v) => { const a = u * TAU, t = v * Math.PI, rib = 1 + 0.05 * Math.cos(a * 8), R = Math.sin(t) * 0.2 * rib; return [Math.cos(a) * R, Math.cos(t) * 0.3 - (v > 0.8 ? 0.05 * (v - 0.8) : 0), Math.sin(a) * R * 0.82, u, v, 0, v]; }); return b.build(); }
const combMat = (gpu) => seaMat({ defines: { IA: 1 }, transparent: true, depthWrite: false, local: gpu ? 'M[3].xyz+=vec3(sin(uTime*.11+iA.x*40.)*1.6,sin(uTime*.17+iA.x*70.)*1.3,cos(uTime*.09+iA.x*55.)*1.6);' : '', frag: `vec3 V=normalize(cameraPosition-P); float fr=1.-abs(dot(N,V)); float g=abs(fract(vUv.x*8.+.5)-.5)*2.; float row=smoothstep(.20,.05,g)*smoothstep(.06,.16,vUv.y)*smoothstep(.90,.78,vUv.y); float h=vUv.y*3.5-uTime*.55+floor(vUv.x*8.+.5)*.13; vec3 rb=clamp(abs(fract(h+vec3(0.,.67,.33))*6.-3.)-1.,0.,1.); alb=vec3(.6,.75,.85); al=.06+.42*pow(fr,2.5)+row*.8; emi=rb*row*(.7+.5*sin(vUv.y*170.))*1.7+vec3(.02,.05,.08)*fr; gloss=.6; sss=1.;` });

/* ---------- comportements ---------- */
const q0 = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), f0 = v3();
class Swimmer {
  constructor(o) { Object.assign(this, { speed: 1, turn: 0.5, margin: 2, shy: 0, freq: 3, scale: 1, reach: 8, top: -1.2, roll: 1 }, o); this.mesh = new THREE.Mesh(o.geo, o.mat); this.mesh.frustumCulled = false; this.mesh.scale.setScalar(this.scale); this.p = this.mesh.position.copy(o.start || o.way()); this.g = this.way(); this.yaw = Math.random() * TAU; this.pitch = 0; this.w = 0; this.ph = Math.random() * 9; this.v = this.speed; if (o.yaw !== undefined) this.yaw = o.yaw; }
  step(dt, me) {
    let tx = this.g.x - this.p.x, ty = this.g.y - this.p.y, tz = this.g.z - this.p.z; const d = Math.hypot(tx, ty, tz);
    if (d < this.reach) this.g = this.way(me);
    let fast = 1; const dx = this.p.x - me.x, dy = this.p.y - me.y, dz = this.p.z - me.z, dm = Math.hypot(dx, dy, dz);
    if (this.shy && dm < this.shy) { const k = 1 - dm / this.shy; tx = lerp(tx / d, dx / dm, k) * 10; tz = lerp(tz / d, dz / dm, k) * 10; ty = lerp(ty / d, dy / dm * 0.5, k) * 10; fast = 1 + k * 1.3; }
    const L = this.speed * 2.2 + this.margin, sx = Math.sin(this.yaw), sz = Math.cos(this.yaw), gr = Math.max(height(this.p.x + sx * L, this.p.z + sz * L), height(this.p.x, this.p.z)) + this.margin;
    let wantP = Math.atan2(ty, Math.hypot(tx, tz)); if (this.p.y < gr) wantP = Math.max(wantP, 0.7 * clamp((gr - this.p.y) / this.margin + 0.3)); if (this.p.y > this.top) wantP = Math.min(wantP, -0.15);
    let da = Math.atan2(tx, tz) - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.w += (clamp(da * 0.9, -this.turn, this.turn) - this.w) * Math.min(1, dt * 1.4); this.yaw += this.w * dt; this.pitch += (clamp(wantP, -0.75, 0.75) - this.pitch) * Math.min(1, dt * 0.9);
    this.v += (this.speed * fast - this.v) * Math.min(1, dt); const c = Math.cos(this.pitch); this.p.x += Math.sin(this.yaw) * c * this.v * dt; this.p.z += Math.cos(this.yaw) * c * this.v * dt; this.p.y += Math.sin(this.pitch) * this.v * dt;
    const floor = height(this.p.x, this.p.z) + this.margin * 0.4; if (this.p.y < floor) this.p.y += (floor - this.p.y) * Math.min(1, dt * 3);
    eul.set(-this.pitch, this.yaw, -this.w * this.roll); this.mesh.quaternion.setFromEuler(eul); this.ph += dt * this.freq * (this.v / this.speed); if (this.mat.uniforms.uPh) this.mat.uniforms.uPh.value = this.ph; this.extra?.(dt, me);
  }
}

// Baleines sculptées : ondulation verticale, nageoires qui battent, yeux qui clignent (Virgule).
export const BAL = { baleine: { L: 13, amp: 0.42, o: 3.4, x0: 0.95 }, virgule: { L: 4.2, amp: 0.16, o: 1.05, x0: 0.36 } };
export function whaleMat(id) {
  const B = BAL[id], v = id === 'virgule', f = (x) => x.toFixed(4);
  return seaMat({ uniforms: { uPh: { value: 0 }, uCil: { value: 0 }, uGai: { value: 0 } }, vpars: 'uniform float uPh,uGai;', fpars: 'uniform float uCil;', local: `{ float t=.5-p.z/${f(B.L)}; float fl=mix(.05,1.,smoothstep(.2,1.1,t)); float o=max(abs(p.x)-${f(B.x0)},0.)*step(t,.62); float a=sin(uPh*.5+.6)*(.28+.25*uGai)*o/${f(B.o)}; p.y+=o*sin(a)*1.1; p.z-=o*.10*cos(uPh*.5); vL=position; float bt=sin(uPh-t*2.6)*fl*${f(B.amp)}; p.y+=bt; n=normalize(n-vec3(0.,0.,cos(uPh-t*2.6)*fl*.22)); }`,
    frag: `float t=.5-vL.z/${f(B.L)},ao=vAux.w; gAO=ao; float a; N=grain(t_peau,${f(v ? 0.55 : 0.2)},.28,a); float n=texture2D(uNoise,vL.zy*${f(v ? 0.34 : 0.11)}).r,m=texture2D(uNoise,vL.zx*${f(v ? 0.9 : 0.3)}).b;
      float yb=vL.y+(n-.5)*${f(B.L * 0.045)}+${f(B.L * 0.026)}*smoothstep(.55,.1,t); float ven=smoothstep(${f(-B.L * 0.012)},${f(-B.L * 0.034)},yb)*smoothstep(.85,.55,t);
      vec3 dk=${v ? 'vec3(.12,.185,.25)' : 'vec3(.055,.072,.09)'},cl=${v ? 'vec3(.78,.84,.86)' : 'vec3(.70,.74,.75)'}; float nag=step(${f(B.x0 * 1.46)},abs(vL.x))*step(vL.z,${f(B.L * 0.215)})*step(t,.62);
      alb=mix(dk,cl,ven); alb=mix(alb,mix(dk,cl,smoothstep(.42,.62,n+(vL.y<0.?.1:0.))),nag); alb*=.62+.75*a;
      ${v ? `// la tache en virgule, sur le dessus de la nageoire caudale
      { vec2 q=vec2(vL.x-.33,-vL.z-2.17)/.27; float vg=length(q-vec2(0.,-.18))-.40; for(int i=0;i<9;i++){ float k=float(i)/8.; vec2 c=vec2(.26,-.10)+vec2(-.62*k*k-.02*k,.92*k); vg=min(vg,length(q-c)-mix(.27,.02,k)); } alb=mix(alb,vec3(.95,.97,.97),smoothstep(.05,-.03,vg)*step(.9,t)); }` : `vec2 q=vec2(vL.z*2.6,vL.x*2.6); float kn=smoothstep(.16,.07,length(fract(q)-.5))*step(t,.17)*step(.3,vL.y); alb=mix(alb,vec3(.28,.30,.31),kn); alb=mix(alb,vec3(.60),smoothstep(.70,.78,m)*.3);`}
      alb*=mix(vec3(.45,.48,.55),vec3(1.),ao); gloss=${v ? '.55' : '.4'}; sss=.2;
      if(vUv.y>.9){ vec3 V=normalize(cameraPosition-P); alb=vec3(.018,.014,.016); gloss=3.; N=normalize(vN); float c=max(dot(N,V),0.); alb+=vec3(.10,.055,.03)*smoothstep(.75,.35,c)*step(.3,c); float yy=(vL.y-${v ? '(-.02)' : '(-.32)'})/${v ? '.058' : '.08'}; if(yy>1.15-uCil*2.4||yy<-1.2+uCil*.5){ alb=dk*1.15; gloss=.3; } else { emi+=vec3(.75)*smoothstep(.955,.975,dot(N,normalize(V*1.1+vec3(-.25,.75,.15))))+vec3(.22)*smoothstep(.93,.96,dot(N,normalize(V*1.2+vec3(.35,-.45,-.1)))); } }` });
}
export function fauna(scene, F, G) {
  const r = rng(404), T = {}, ups = [], ports = {}, rnd = (a, b) => a + r() * (b - a);
  const one = (id, geo, mat, o = {}) => { ports[id] = { geo, mat, ...o }; };
  const inst = (geo, mat, n, data, dyn) => { const m = new THREE.InstancedMesh(geo.clone(), mat, n); m.geometry.setAttribute('iA', new THREE.InstancedBufferAttribute(data, 4)); m.frustumCulled = false; m.userData.carte = 0; if (dyn) m.geometry.attributes.iA.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };

  /* poissons de récif, un par un : ils flânent, évitent le fond et s'écartent du plongeur */
  const reefSpots = []; for (let i = 0; i < 4000 && reefSpots.length < 220; i++) { const x = (r() + r() - 1) * 80, z = edge(x) - r() * 58, y = height(x, z); if (y < -2.6 && noise(x * 0.085 + 4, z * 0.085) > 0.55) reefSpots.push(v3(x, y, z)); }
  const groups = [['bleu', 170, 6, 0.75], ['idole', 110, 5, 0.6], ['jaune', 230, 6, 0.7], ['perroquet', 48, 12, 0.9]].map(([id, n, R, sp]) => {
    const L = []; let home; for (let i = 0; i < n; i++) { if (i % (id === 'jaune' ? 12 : id === 'perroquet' ? 1 : id === 'bleu' ? 7 : 3) === 0) home = i < n * 0.16 ? v3(rnd(-10, 8), -4.4, rnd(-16, -5)) : reefSpots[(r() * reefSpots.length) | 0]; L.push({ h: home.clone().add(v3(rnd(-2, 2), rnd(1, 2.6), rnd(-2, 2))), R, sp, s: rnd(1.05, 1.6) }); } return { id, L };
  });
  let tickN = 0; const clowns = []; for (const a of F.anem) for (let i = 0; i < 4; i++) clowns.push({ h: v3(a.x, a.y + 0.55 * a.s, a.z), R: 0.42 * a.s, sp: 0.32, s: i ? rnd(0.75, 1.1) : 1.35, tight: 1 }); groups.push({ id: 'clown', L: clowns });
  const M = new THREE.Matrix4(), bx = v3(), by = v3(), bz = v3();
  for (const g of groups) {
    const n = g.L.length, data = new Float32Array(n * 4); g.L.forEach((f, i) => { f.ph = r() * 90; f.id = r(); f.p = f.h.clone().add(v3(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(f.R * 0.6)); f.v = v3(rnd(-1, 1), 0, rnd(-1, 1)).normalize().multiplyScalar(f.sp); f.q = r() * 99; });
    const m = inst(geoOf(g.id), cpuMat(g.id), n, data, true); T[g.id] = () => g.L.map((f) => f.p); one(g.id, geoOf(g.id), cpuMat(g.id), { i: 1, yaw: 1.2 });
    ups.push((dt0, me, t) => {
      tickN++; let j = 0; for (let i = 0; i < n; i++) { const f = g.L[i], p = f.p, v = f.v, ex = p.x - me.x, ey = p.y - me.y, ez = p.z - me.z, dm = Math.hypot(ex, ey, ez); if (dm > 52) continue; const dt = dm > 34 ? dt0 * 3 : dt0;
        if (dm > 34 && (i + tickN) % 3) { m.instanceMatrix.array.set(f.m || M.elements, j * 16); data[j * 4] = f.ph; data[j++ * 4 + 3] = f.id; continue; }
        const a = Math.sin(t * 0.37 + f.q) * 3 + Math.sin(t * 0.83 + f.q * 2.3) * 1.6, kx = (f.h.x - p.x) / f.R, ky = (f.h.y - p.y) / f.R, kz = (f.h.z - p.z) / f.R, kl = Math.hypot(kx, ky, kz), pull = Math.max(0, kl - (f.tight ? 0.35 : 0.55)) * 2.2;
        let ax = Math.cos(a) + kx * pull, ay = Math.sin(t * 0.5 + f.q * 3) * 0.3 + ky * (f.tight ? 1.5 : 0.8), az = Math.sin(a) + kz * pull, fast = 1; const R = f.tight ? 1.1 : 2.4;
        if (dm < R) { const k = (1 - dm / R) * (f.tight ? 2 : 7); ax += ex / dm * k; ay += ey / dm * k * 0.5; az += ez / dm * k; fast += k * 0.45; }
        if (!f.tight) { const gy = height(p.x + v.x, p.z + v.z) + 0.7; if (p.y < gy) ay += (gy - p.y) * 3; }
        const al = Math.hypot(ax, ay, az) || 1, s = f.sp * fast, k = Math.min(1, dt * (f.tight ? 3 : 1.8 * fast)); v.x += (ax / al * s - v.x) * k; v.y += (ay / al * s * 0.6 - v.y) * k; v.z += (az / al * s - v.z) * k; p.addScaledVector(v, dt);
        bz.copy(v); const vl = bz.length(); bz.divideScalar(vl || 1); bz.y *= 0.7; bz.normalize(); bx.crossVectors(UP, bz).normalize(); by.crossVectors(bz, bx); M.makeBasis(bx, by, bz); M.scale(f0.set(f.s, f.s, f.s)); M.setPosition(p); (f.m ??= new Float32Array(16)).set(M.elements); m.setMatrixAt(j, M);
        f.ph += dt * (4 + 11 * (Math.hypot(v.x, v.y, v.z) / f.sp)); data[j * 4] = f.ph; data[j++ * 4 + 3] = f.id; }
      m.count = j;
      m.instanceMatrix.needsUpdate = true; m.geometry.attributes.iA.needsUpdate = true;
    });
  }

  /* bancs */
  const school = (id, homes, per, R) => { const n = homes.length * per, a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a.set([r(), r(), r(), r()], i * 4); const h = homes[(i / per) | 0]; b.set([h.x, h.y, h.z, R], i * 4); } const m = inst(geoOf(id), schoolMat(id), n, a); m.geometry.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); 
    // seuls les groupes proches sont envoyés à la carte graphique
    const A0 = a.slice(), B0 = b.slice(), old = v3(1e9), at = m.geometry.attributes; ups.push((dt, me) => { if (old.distanceToSquared(me) < 16) return; old.copy(me); let k = 0; homes.forEach((h, i) => { if (h.distanceToSquared(me) > 3400) return; at.iA.array.set(A0.subarray(i * per * 4, (i + 1) * per * 4), k * 4); at.iB.array.set(B0.subarray(i * per * 4, (i + 1) * per * 4), k * 4); k += per; }); m.count = k; at.iA.needsUpdate = at.iB.needsUpdate = true; }); T[id] = () => homes; one(id, geoOf(id), cpuMat(id), { i: 1, yaw: 1.2 }); };
  const heads = reefSpots.filter((p) => p.y > -12).slice(0, 34).map((p) => v3(p.x, p.y + 1.7, p.z)); for (let i = 0; i < 14; i++) { const x = rnd(-80, 80), z = edge(x) + 5; heads.push(v3(x, height(x, z) + 3, z + 3)); }
  heads.push(v3(2.5, -2.6, -11), v3(-9, -4, -9)); school('anthias', heads, 40, 2.4);
  const lant = []; for (let i = 0; i < 7; i++) { const x = rnd(-110, 110), z = edge(x) + rnd(95, 210); lant.push(v3(x, Math.max(height(x, z) + 8, rnd(-195, -130)), z)); } { const x = 24, z = edge(24) + 178; lant.push(v3(x + 5, height(x, z) + 7, z - 4), v3(x - 9, height(x, z) + 9, z + 6)); } school('lanterne', lant, 150, 5);

  { const n = 2300, a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = r(); const mat = ballMat(), ball = inst(geoOf('sardine'), mat, n, a); one('sardine', geoOf('sardine'), cpuMat('sardine'), { i: 1, yaw: 1.2 }); const c = mat.uniforms.uC.value; T.sardine = () => [c]; ups.push((dt, me, t) => { const x = 18 * Math.sin(t * 0.021 + 0.4) - 6; c.set(x, -10.5 + 2.5 * Math.sin(t * 0.05), edge(x) + 17 + 6 * Math.sin(t * 0.033)); ball.visible = c.distanceToSquared(me) < 11000; mat.uniforms.uSq.value.set(1 + 0.3 * Math.sin(t * 0.17), 1 + 0.22 * Math.sin(t * 0.13 + 1), 1 + 0.3 * Math.cos(t * 0.15)); }); }

  /* grands nageurs */
  const big = (id, n, o, geo = bigGeo(id), mk = () => bigMat(id)) => { const L = []; for (let i = 0; i < n; i++) { const s = new Swimmer({ geo, mat: mk(), ...o(i) }); scene.add(s.mesh); L.push(s); ups.push((dt, me) => s.step(dt, me)); } T[id] = () => L.filter((s) => s.mesh.visible).map((s) => s.p); one(id, geo, mk(), o(0).port); return L; };
  const along = (a, b, y0, y1, w = 100) => () => { const x = rnd(-w, w), z = edge(x) + rnd(a, b); return v3(x, clamp(rnd(y0, y1), height(x, z) + 1.5, -1.5), z); };
  big('requin', 4, (i) => ({ way: along(-26, 16, -20, -7), speed: 1.5, turn: 0.45, shy: 7, freq: 4.2, margin: 1.6, scale: rnd(0.9, 1.15), roll: 0.7, start: [v3(-24, -9, edge(-24) - 8), v3(50, -11, edge(50) - 4), v3(-70, -12, edge(-70) + 5), v3(20, -14, edge(20) + 12)][i], port: { yaw: 1.05 } }));
  big('manta', 2, (i) => ({ way: along(2, 26, -19, -6, 75), speed: 1.7, turn: 0.35, shy: 3.5, freq: 1.5, margin: 2.6, scale: 1.35, roll: 1.5, start: v3(i ? 40 : -14, -9, edge(0) + 10), port: { yaw: 0.6, tilt: 0.75 } }), mantaGeo(), mantaMat);
  const graze = () => { const a = r() * TAU, q = Math.sqrt(r()) * 26, x = F.meadow.x + Math.cos(a) * q, z = F.meadow.z + Math.sin(a) * q * 0.7; return v3(x, height(x, z) + rnd(0.8, 2.2), z); };
  const turtles = big('tortue', 4, (i) => ({ way: i < 2 ? graze : along(-52, -4, -8, -3, 70), speed: 0.75, turn: 0.4, shy: 2.2, freq: 1.9, margin: 1.1, scale: 1.15, roll: 0.9, start: [graze(), graze(), v3(-6.5, -1.5, -9.5), v3(-40, -4, 6)][i], yaw: i === 2 ? 1.9 : undefined, port: { yaw: 0.7, tilt: 0.55 } }), turtleGeo(), turtleMat);
  // Baleine : longe le tombant, au large.
  const whales = big('baleine', 1, () => ({ way: along(34, 78, -34, -11, 130), speed: 2.3, turn: 0.13, shy: 9, freq: 1.0, margin: 9, reach: 22, top: -4, roll: 1.6, start: v3(-60, -20, edge(-60) + 48), yaw: 1.4, port: { yaw: 0.95 } }), G.baleine[0], () => whaleMat('baleine'));
  // Dauphins : une petite troupe qui vient voir le plongeur, repart, saute.
  const pod = { p: v3(-16, -2.4, 34), g: v3(20, -3, 10), yaw: 1.2, w: 0, t: 0 }; const dol = [];
  for (let i = 0; i < 5; i++) { const mat = bigMat('dauphin'), m = new THREE.Mesh(bigGeo('dauphin'), mat); m.frustumCulled = false; m.scale.setScalar(rnd(0.85, 1.05)); scene.add(m); dol.push({ m, mat, o: v3([0, -1.9, 2, -3.6, 3.7][i], [0, -0.5, -0.7, -1.2, -0.3][i], [0, -2.2, -2.6, -4.6, -5.3][i]), ph: i * 1.7, c: 6 + i * 3.1, prev: v3(), leap: 0 }); }
  T.dauphin = () => dol.map((d) => d.m.position); one('dauphin', bigGeo('dauphin'), bigMat('dauphin'), { yaw: 1.05 });
  let onSplash = null;
  ups.push((dt, me, t) => {
    pod.t -= dt; const dx = pod.g.x - pod.p.x, dz = pod.g.z - pod.p.z; if (pod.t < 0 || Math.hypot(dx, dz) < 9) { pod.t = rnd(9, 20); const near = r() < 0.55 && me.y > -22 && me.z > -95; const a = r() * TAU, q = near ? rnd(6, 16) : rnd(30, 80); pod.g.set(clamp((near ? me.x : 0) + Math.cos(a) * q, -140, 140), near ? clamp(me.y + rnd(-1, 2.5), -14, -2) : rnd(-7, -2), clamp((near ? me.z : 22) + Math.sin(a) * q, -70, 130)); }
    let da = Math.atan2(dx, dz) - pod.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); pod.w += (clamp(da * 0.9, -0.75, 0.75) - pod.w) * Math.min(1, dt * 1.6); pod.yaw += pod.w * dt; const s = Math.sin(pod.yaw), c = Math.cos(pod.yaw), sp = 5; pod.p.x += s * sp * dt; pod.p.z += c * sp * dt; pod.p.y += clamp(pod.g.y - pod.p.y, -1.2, 1.2) * dt; const g = height(pod.p.x + s * 8, pod.p.z + c * 8) + 2.4; if (pod.p.y < g) pod.p.y += (g - pod.p.y) * Math.min(1, dt * 2); pod.p.y = Math.min(pod.p.y, -1.3);
    for (const d of dol) { d.c -= dt; if (d.c < 0 && pod.p.y > -5) { d.leap = 1e-4; d.c = rnd(9, 24); }
      let x = pod.p.x + d.o.x * c + d.o.z * s + Math.sin(t * 0.5 + d.ph) * 0.7, z = pod.p.z - d.o.x * s + d.o.z * c, y = Math.max(pod.p.y + d.o.y + Math.sin(t * 0.7 + d.ph * 2) * 0.5, height(x, z) + 1), pit = 0; y = Math.min(y, -0.9);
      if (d.leap) { const b = d.leap; d.leap += dt / 2.1; if (d.leap >= 1) d.leap = 0; const k = d.leap, H = 2.2 - y; y += Math.sin(k * Math.PI) ** 1.15 * H; pit = Math.cos(k * Math.PI) * 0.85; if ((b < 0.25 && k >= 0.25) || (b < 0.78 && k >= 0.78)) onSplash?.(v3(x, 0, z), k > 0.5 ? 1 : 0.5); }
      d.m.position.set(x, y, z); eul.set(-pit, pod.yaw, -pod.w * 0.8); d.m.quaternion.slerp(q0.setFromEuler(eul), Math.min(1, dt * 7)); d.ph += dt * 5.5; d.mat.uniforms.uPh.value = d.ph; }
  });

  /* pieuvre, murènes, hippocampes : il faut les chercher */
  const flatSpot = (f) => { for (let i = 0; i < 900; i++) { const p = f(); if (p) return p; } return v3(0, -8, 0); };
  const octo = []; for (let i = 0; i < 3; i++) { const p = flatSpot(() => { const x = [-22, 30, 70][i] + rnd(-14, 14), z = edge(x) - rnd(6, 45), y = height(x, z), n = Math.abs(height(x + 0.5, z) - y) + Math.abs(height(x, z + 0.5) - y); return y > -13 && y < -4 && n < 0.3 ? v3(x, y + 0.02, z) : null; }); const mat = octoMat(), m = new THREE.Mesh(octopusGeo(), mat); m.position.copy(p); m.rotation.y = r() * TAU; m.scale.setScalar(1.15); scene.add(m); octo.push(p); ups.push((dt, me) => { const k = smooth(5, 1.8, p.distanceTo(me)); mat.uniforms.uMood.value += (k - mat.uniforms.uMood.value) * Math.min(1, dt * 2.5); }); }
  T.pieuvre = () => octo; one('pieuvre', octopusGeo(), octoMat(), { yaw: 0.5, tilt: 0.45 });
  const mor = []; const mg = morayGeo(), mm = morayMat(); for (let i = 0; i < 6; i++) { const p = flatSpot(() => { const x = rnd(-95, 95), z = edge(x) - rnd(0, 40), y = height(x, z), sx = height(x + 0.8, z) - y, sz = height(x, z + 0.8) - y; if (Math.hypot(sx, sz) < 0.9 || y < -15 || y > -3) return null; const q = v3(x, y + 0.12, z); q.d = Math.atan2(-sx, -sz); return q; }); const m = new THREE.Mesh(mg, mm); m.rotation.set(-0.12, p.d ?? 0, 0, 'YXZ'); m.position.set(p.x - Math.sin(p.d ?? 0) * 0.5, p.y + 0.02, p.z - Math.cos(p.d ?? 0) * 0.5); m.scale.setScalar(1.1); scene.add(m); mor.push(v3(Math.sin(m.rotation.y) * 0.95, 0.15, Math.cos(m.rotation.y) * 0.95).add(m.position)); }
  T.murene = () => mor; one('murene', mg, morayMat(), { yaw: 0.9 });
  const sea = []; const hg = seahorseGeo(), hm = seahorseMat(); for (let i = 0; i < 8; i++) { const p = flatSpot(() => { const a = r() * TAU, q = Math.sqrt(r()) * 24, x = F.meadow.x + Math.cos(a) * q, z = F.meadow.z + Math.sin(a) * q * 0.7, y = height(x, z); return y < -2 && y > -9 ? v3(x, y + 0.32, z) : null; }); const m = new THREE.Mesh(hg, hm); m.position.copy(p); m.rotation.y = r() * TAU; m.scale.setScalar(1.25); scene.add(m); sea.push(v3(p.x, p.y + 0.25, p.z)); }
  T.hippocampe = () => sea; one('hippocampe', hg, seahorseMat(), { yaw: 1.35 });

  /* grand bleu */
  const drift = (id, geo, mk, list, scale, T2 = 1) => { const n = list.length, a = new Float32Array(n * 4), m = inst(geo, mk(true), n, a), o = new THREE.Object3D(); list.forEach((p, i) => { a.set([r(), r(), r(), r()], i * 4); o.position.copy(p); o.rotation.set(rnd(-0.3, 0.3), r() * TAU, rnd(-0.3, 0.3)); o.scale.setScalar(rnd(...scale)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); const out = list.map((p) => p.clone()); let last = 0; T[id] = () => { const t = U.uTime.value; if (t !== last) { last = t; list.forEach((p, i) => { const [x, y, z] = JBOB({ x: a[i * 4] }, t); out[i].set(p.x + x, p.y + y, p.z + z); }); } return out; }; one(id, geo, mk(false), { i: 1, yaw: 0.4 }); m.renderOrder = 3; m.layers.set(1); ups.push((dt, me) => { m.visible = list.some((p) => p.distanceToSquared(me) < 7000); }); };
  const jel = []; for (let i = 0; i < 74; i++) { const x = i < 50 ? 62 + rnd(-30, 30) : rnd(-110, 110), z = edge(x) + rnd(16, 58); jel.push(v3(x, rnd(-40, -7), z)); } drift('meduse', jellyGeo(), jellyMat, jel, [0.6, 1.5]);
  const comb = []; for (let i = 0; i < 40; i++) { const x = rnd(-100, 100), z = edge(x) + rnd(60, 140); comb.push(v3(x, rnd(-140, -75), z)); } drift('ctenaire', combGeo(), combMat, comb, [0.8, 1.6]);

  /* pénombre et abysses */
  const naut = []; const ng = nautilusGeo(), nm = nautMat(); for (let i = 0; i < 6; i++) { const x = rnd(-80, 80), z = edge(x) + rnd(66, 82), h = v3(x, rnd(-128, -92), z); h.y = Math.max(h.y, height(x, z) + 4); const m = new THREE.Mesh(ng, nm); m.scale.setScalar(1.2); scene.add(m); naut.push(m.position); const k = i * 2.1; ups.push((dt, me, t) => { m.position.set(h.x + Math.sin(t * 0.06 + k) * 6, h.y + Math.sin(t * 0.11 + k) * 2 + 0.12 * Math.sin(t * 1.9 + k), h.z + Math.cos(t * 0.05 + k) * 5); m.rotation.set(0.14 * Math.sin(t * 1.9 + k), t * 0.05 + k, 0); }); }
  T.nautile = () => naut; one('nautile', ng, nautMat(), { yaw: 1.25 });
  big('baudroie', 5, (i) => ({ way: () => { const x = rnd(-100, 100), z = edge(x) + rnd(135, 235); return v3(x, height(x, z) + rnd(2.5, 9), z); }, speed: 0.35, turn: 0.3, freq: 2, margin: 1.6, scale: 1.35, port: { yaw: 0.75 }, roll: 0.5 }));
  { const L = []; for (let i = 0; i < 3; i++) { const x = [-55, 25, 85][i], z = edge(x) + 105 + i * 12, m = new THREE.Mesh(siphonGeo(), siphonMat()); m.position.set(x, [-122, -150, -135][i], z); m.frustumCulled = false; m.renderOrder = 3; m.layers.set(1); scene.add(m); L.push(m.position); } T.siphonophore = () => L; one('siphonophore', siphonGeo(), siphonMat(), { yaw: 0.3 }); }

  const birds = birdsMesh(); scene.add(birds);
  return { T, ports, whales, turtles, dol, pod, set splash(f) { onSplash = f; }, step: (dt, me, t) => ups.forEach((f) => f(dt, me, t)) };
}

function birdsMesh() {
  const b = new Build(); b.grid(12, 3, (u, v) => { const x = (u - 0.5) * 2, a = Math.abs(x); return [x * 0.62, 0, 0.1 - v * 0.17 * (1 - a * 0.75) - a * a * 0.16, u, v, a]; }); b.ball(0, 0, -0.02, 0.05, 0.045, 0.22, 8, 6, [0]);
  const m = new THREE.InstancedMesh(b.build(), seaMat({ defines: { IA: 1 }, local: '{ float t=uTime*.16*(.7+iA.y*.5)+iA.x*6.28,R=16.+22.*iA.z; float gl=smoothstep(-.2,.5,sin(uTime*.5+iA.x*30.)); p.y+=aux.x*(.10+.26*gl*sin(uTime*7.+iA.x*40.)); vec3 c=vec3(-22.+iA.w*14.,13.+9.*iA.y,-78.+iA.z*30.); vec3 q=c+vec3(cos(t)*R,sin(t*2.)*1.5,sin(t)*R),f=vec3(-sin(t),0.,cos(t)),r=normalize(cross(vec3(0.,1.,0.),f)); vec3 k=normalize(vec3(0.,1.,0.)-r*.35); r=cross(k,f); M=mat4(vec4(r,0.),vec4(k,0.),vec4(f,0.),vec4(q,1.)); }', frag: 'alb=mix(vec3(.95),vec3(.16,.17,.19),smoothstep(.62,.8,vAux.x)); alb=mix(alb,vec3(.55,.58,.62),step(.0,N.y)*.5); sss=.7;' }), 14);
  const a = new Float32Array(56); for (let i = 0; i < 56; i++) a[i] = Math.random(); m.geometry.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); m.frustumCulled = false; return m;
}
