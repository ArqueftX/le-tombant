// Le relief : île, lagon, jardin de corail, tombant en deux marches, plaine abyssale.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, fbm, lerp, noise, noise3, rng, smooth } from './geo.js';
import { U, seaMat } from './sea.js';

export const BOUND = { x: 215, z0: -205, z1: 300 };
// Bord du récif : au sud de cette ligne, le fond s'effondre.
export const edge = (x) => 42 + 16 * Math.sin(x * 0.021 + 0.6) + (noise(x * 0.045, 3.3) - 0.5) * 22;
const channel = (z) => 14 + 12 * Math.sin(z * 0.035);
const drop = (s) => 32 * smooth(0, 11, s) + 5 * smooth(11, 38, s) + 98 * smooth(38, 72, s) + 62 * smooth(72, 150, s);
export const CLAIRIERE = { x: -42, z: -149.5, y: 3.3 }; // sol aplani pour la cabane de Mamé
export function height(x, z) {
  const e = edge(x), rug = (fbm(x * 0.06, z * 0.06, 3) - 0.5) * 9 + (Math.abs(noise(x * 0.11, 8.1) - 0.5) - 0.25) * 9 * smooth(-10, 6, z - e);
  const s = z - e + rug * smooth(-22, 2, z - e);
  let y = -5.4 + (fbm(x * 0.022, z * 0.022, 4) - 0.5) * 3.6 - smooth(-78, 0, z - e) * 8.5;
  const reef = smooth(-74, -52, z - e) * (1 - smooth(-9, 3, s)), ch = Math.exp(-(((x - channel(z)) / 6.5) ** 2)) * smooth(-66, -40, z - e);
  const b = noise(x * 0.085 + 4, z * 0.085), b2 = noise(x * 0.21, z * 0.21 + 7);
  y += reef * (1 - ch) * (smooth(0.46, 0.8, b) * 6.6 + smooth(0.5, 0.86, b2) * 1.9 + (fbm(x * 0.5, z * 0.5, 2) - 0.5) * 0.9) - ch * 2.6 * (1 - smooth(0, 12, s));
  y -= drop(s) * (1 - 0);
  y += (fbm(x * 0.09, z * 0.09, 4) - 0.5) * 9 * smooth(10, 60, s) * (1 - 0.55 * smooth(110, 160, s));
  // la « patate » de corail devant laquelle on se met à l'eau
  y += 4.6 * Math.exp(-((x - 2.5) ** 2 + ((z + 13) * 0.8) ** 2) / 26) + 2.6 * Math.exp(-((x + 9) ** 2 + (z + 9) ** 2) / 14);
  const di = Math.hypot((x + 38) * 0.72, z + 168) + (noise(x * 0.06, z * 0.06) - 0.5) * 9;
  y = lerp(y, 5.2 + (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 3.5 - di * 0.06, 1 - smooth(8, 62, di));
  const dc = Math.hypot(x - CLAIRIERE.x, z - CLAIRIERE.z); if (dc < 11) y = lerp(CLAIRIERE.y, y, smooth(4.6, 11, dc));
  // Au loin, le plateau s'enfonce : le monde se perd dans le bleu au lieu de s'arrêter.
  const far = Math.max(smooth(225, 300, Math.abs(x)), smooth(-225, -290, z)); y -= far * 46;
  return y;
}
export const solids = []; // rochers, arche : sphères [x, y, z, r]

export async function terrain(scene, tick) {
  // Lignes de la grille espacées selon la pente du profil : fin sur les parois, large ailleurs.
  const rows = []; let s = -340;
  while (s < 330) { const g = (drop(s + 0.6) - drop(s - 0.6)) / 1.2, want = s > -252 && s < -166 ? 1.25 : s < -80 ? 3.4 : s < 90 ? 1.0 : s < 160 ? 1.7 : 3.6; rows.push(s); s += Math.max(0.24, want / Math.hypot(1, g)); }
  const cols = []; let x = -330; while (x < 331) { cols.push(x); x += Math.abs(x) < 115 ? 1.15 : Math.abs(x) < 200 ? 2.4 : 5; }
  const nx = cols.length, nz = rows.length, P = new Float32Array(nx * nz * 3), A = new Float32Array(nx * nz * 4), I = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let j = 0, k = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++, k++) {
      const X = cols[i], e = edge(X), Z = e + rows[j], y = height(X, Z), w = smooth(-4, 4, rows[j]) * (1 - smooth(80, 120, rows[j]));
      const cut = w * (0.4 + 3.4 * smooth(0.42, 0.72, noise3(X * 0.13, y * 0.2, Z * 0.13)) + 1.1 * noise(X * 0.5, y * 0.55));
      P[k * 3] = X; P[k * 3 + 1] = y; P[k * 3 + 2] = Z - cut; A[k * 4] = cut; A[k * 4 + 1] = smooth(-70, -50, rows[j] + (noise(X * 0.05, Z * 0.05) - 0.5) * 26) * (1 - Math.exp(-(((X - channel(Z)) / 6) ** 2))) * smooth(0.3, 0.5, noise(X * 0.085 + 4, Z * 0.085) + 0.25 * noise(X * 0.21, Z * 0.21 + 7));
    }
    if (j % 60 === 0) await tick(0.05 + (0.3 * j) / nz);
  }
  for (let j = 0, k = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx; I[k++] = a; I[k++] = b; I[k++] = a + 1; I[k++] = a + 1; I[k++] = b; I[k++] = b + 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aux', new THREE.BufferAttribute(A, 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nx * nz * 2), 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals();
  await tick(0.38);

  // Carte des hauteurs, lue par les bancs de poissons et l'écume.
  const N = 448, B = U.uHBox.value, H = new Uint16Array(N * N);
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) H[j * N + i] = THREE.DataUtils.toHalfFloat(height(B.x + ((i + 0.5) / N) * B.z, B.y + ((j + 0.5) / N) * B.w)); if (j % 90 === 0) await tick(0.38 + (0.1 * j) / N); }
  const t = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uHMap.value = t;

  const rockMat = groundMat();
  const m = new THREE.Mesh(g, rockMat); m.frustumCulled = false; scene.add(m);
  arch(scene, rockMat); return { rockMat, rocks: boulders() };
}

function groundMat() {
  return seaMat({
    fpars: `vec4 tri(vec3 p,vec3 n,float s){ vec3 b=pow(abs(n),vec3(4.)); b/=b.x+b.y+b.z; return texture2D(uNoise,p.zy*s)*b.x+texture2D(uNoise,p.xz*s)*b.y+texture2D(uNoise,p.xy*s)*b.z; }
      vec3 dPx,dPy,pB; // pas du pixel sur le sol et poids des trois plans : on ne lit que les plans qui comptent
      // Relief et couleur d'une matière tournée de R. g = pente dans le monde, rend la hauteur.
      float lit(sampler2D t,vec3 p,float s,mat2 R,out vec3 g){ float h=0.; g=vec3(0.); vec3 q=p*s,x=dPx*s,y=dPy*s,k; vec2 a;
        if(pB.x>.03){ k=textureGrad(t,R*q.zy,R*x.zy,R*y.zy).rgb; a=(k.gb-.5)*R; h+=k.r*pB.x; g+=vec3(0.,a.y,a.x)*pB.x; }
        if(pB.y>.03){ k=textureGrad(t,R*q.xz,R*x.xz,R*y.xz).rgb; a=(k.gb-.5)*R; h+=k.r*pB.y; g+=vec3(a.x,0.,a.y)*pB.y; }
        if(pB.z>.03){ k=textureGrad(t,R*q.xy,R*x.xy,R*y.xy).rgb; a=(k.gb-.5)*R; h+=k.r*pB.z; g+=vec3(a.x,a.y,0.)*pB.z; } return h; }
      vec3 teinte(sampler2D t,vec3 p,float s,mat2 R){ vec3 c=vec3(0.),q=p*s,x=dPx*s,y=dPy*s;
        if(pB.x>.03) c+=textureGrad(t,R*q.zy,R*x.zy,R*y.zy).rgb*pB.x; if(pB.y>.03) c+=textureGrad(t,R*q.xz,R*x.xz,R*y.xz).rgb*pB.y; if(pB.z>.03) c+=textureGrad(t,R*q.xy,R*x.xy,R*y.xy).rgb*pB.z; return c*c; }
      const mat2 R0=mat2(1.,0.,0.,1.),R1=mat2(.454,.891,-.891,.454),R2=mat2(-.602,.798,-.798,-.602);`,
    frag: `
      float D=length(P-cameraPosition),deep=smoothstep(-55.,-150.,P.y); bool mod_=vAux.w>.01; if(mod_) gAO=vAux.w;
      dPx=dFdx(P); dPy=dFdy(P); pB=pow(abs(N),vec3(6.)); pB/=pB.x+pB.y+pB.z; pB*=step(.03,pB); pB/=pB.x+pB.y+pB.z;
      float fo=smoothstep(46.,9.,D); vec4 a=tri(P,N,.019),b=tri(P,N,.071),c=tri(P,N,.23); vec3 g1,g2,g3,g4;
      // roche : les masses d'abord, puis la croûte vivante, tirée de deux façons pour que le motif ne se voie jamais
      float r1=lit(t_roche,P,.155,R0,g1),r2=lit(t_roche,P+7.,.041,R1,g2),loin=smoothstep(14.,34.,D),near=1.-loin;
      float ms=smoothstep(.44,.56,b.a*.6+c.r*.25+r1*.15),h=0.;
      #ifdef LEGER
      ms=step(.5,ms); // un seul tirage de la croûte à la fois
      #endif
      vec3 cr=vec3(0.); g3=vec3(0.);
      if(near>.01){ float hA=0.,hB=0.; vec3 cA=vec3(0.),cB=vec3(0.); g4=vec3(0.);
        if(ms<.99){ hA=lit(t_croute_r,P,.58,R0,g3); cA=teinte(t_croute,P,.58,R0); } if(ms>.01){ hB=lit(t_croute_r,P+3.1,.47,R2,g4); cB=teinte(t_croute,P+3.1,.47,R2); }
        float m=smoothstep(.35,.65,ms+(hB-hA)*.35*step(.01,ms)*step(ms,.99)); h=mix(hA,hB,m); cr=mix(cA,cB,m); g3=mix(g3,g4,m); }
      if(loin>.01){ float hF=lit(t_croute_r,P+1.7,.115,R1,g4); vec3 cF=teinte(t_croute,P+1.7,.115,R1); h=mix(h,hF,loin); cr=mix(cr,cF,loin); g3=mix(g3,g4*.8,loin); }
      #ifndef LEGER
      if(D<6.){ float r5=lit(t_roche,P,1.9,R2,g4),n=smoothstep(6.,1.5,D); cr*=mix(1.,.66+.68*r5,n); g3+=g4*.75*n; h=mix(h,h*.75+r5*.25,n); }
      #endif
      float up=N.y, rk=.5+(.885-(up-vAux.y*.30*(1.-deep)))*3.4+(b.r-.5)*.8+(r1-.5)*.4; if(P.y>-1.) rk*=.62;
      float rock=smoothstep(.40,.60,rk+(h-.5)*.42);
      // sable : rides, grains, et un peu de creux entre les rides
      vec3 sn=texture2D(t_sable,P.xz*.21).rgb,sn2=texture2D(t_sable,P.zx*.067+.4).rgb,sn3=texture2D(t_sable,(R1*P.xz)*.83).rgb; float pz=smoothstep(9.,2.,D),s1=sn.r*.62+sn2.r*.26+mix(.5,sn3.r,pz)*.12; vec2 sg=(sn.gb-.5)*2.1+(sn2.bg-.5)*1.1+((sn3.gb-.5)*R1)*.8*pz; float sf=smoothstep(80.,12.,D)*mix(1.,.30,smoothstep(-.7,.5,P.y));
      vec3 Ns=normalize(N+vec3(sg.x,0.,sg.y)*sf*.9);
      vec3 sand=mix(vec3(.40,.31,.19),vec3(.74,.62,.43),s1)*(.84+.26*b.g); sand*=mix(1.,.72+.56*s1,sf*.6); sand=mix(sand,vec3(.34,.33,.35)*(.55+.6*s1),deep);
      #ifndef LEGER
      if(D<9.&&rock<.99){ // tout près : les grains, et des bouts de coquilles à moitié enfouis
        float gz=smoothstep(5.,1.,D); vec3 s5=texture2D(t_sable,(R2*P.xz)*2.7).rgb; float gn=texture2D(uNoise,P.xz*5.3).a; sand*=1.+((s5.r-.5)*.55+(gn-.5)*.50)*gz; Ns=normalize(Ns+vec3(s5.g-.5,0.,s5.b-.5)*.75*gz);
        vec2 q=P.xz*3.1,i=floor(q),f=fract(q)-.5; float t=hash(i.x*3.1+i.y*17.7),u=hash(i.x*11.3+i.y*5.9); if(t>.88){ float an=u*6.28; f-=(vec2(hash(t*91.),hash(u*57.))-.5)*.5; f=mat2(cos(an),sin(an),-sin(an),cos(an))*f; float R=.06+.09*hash(t*37.); f.y*=1.35+u*.8; float l=length(f)/R,w=smoothstep(1.,.86,l)*smoothstep(9.,6.,D); if(w>.01){ float st=.5+.5*sin(atan(f.y+R*.9,f.x)*16.); vec3 co=u<.4?vec3(.80,.72,.62):u<.7?vec3(.72,.44,.36):vec3(.42,.36,.32); sand=mix(sand,co*(.70+.35*st*step(u,.7)),w); Ns=normalize(mix(Ns,normalize(N+vec3(f.x,0.,f.y)/R*.55),w)); } else sand*=1.-.35*smoothstep(1.6,1.,l)*smoothstep(9.,6.,D); } }
      #endif
      // la vie change de couleur d'un endroit à l'autre ; sans lumière, il ne reste que la roche
      float life=(1.-deep)*smoothstep(1.,-2.,P.y),gris=dot(cr,vec3(.35,.45,.2)); cr*=mix(vec3(.84,1.02,.98),vec3(1.16,.96,.92),smoothstep(.35,.65,a.g)); cr=mix(cr,cr*vec3(1.05,.90,1.12),smoothstep(.55,.75,a.b));
      vec3 r=mix(vec3(gris)*vec3(.62,.56,.48),cr,life); r=max(mix(vec3(dot(r,vec3(.33,.45,.22))),r,1.32),vec3(.01))*.74*(.74+.42*mix(.5,r1,.35+.65*fo))*(.86+.24*r2); r=mix(r,vec3(.10,.10,.13)*(.35+1.3*h),deep*.85);
      vec3 Nr=normalize(N+(g1*1.0+g2*1.3)*mix(.4,1.,fo)+g3*2.*mix(.16,1.,fo)*(1.-.45*loin));
      N=normalize(mix(Ns,Nr,rock)); alb=mix(sand,r*1.12,rock); gAO*=mix(1.,mix(1.,.46+.70*h,fo)*(.74+.32*r1),rock); alb*=mix(1.,.62,(1.-rock)*smoothstep(.20,.40,rk+(h-.5)*.3)); // le sable s'assombrit au pied de la roche
      if(P.y>-1.6){ float wet=smoothstep(.75,-.1,P.y+(b.g-.5)*.5); vec3 dry=mix(alb*1.15,alb*.72,wet); float gr=smoothstep(1.7,2.7,P.y+(b.r-.5)*2.6); if(gr>.01){ vec3 hc=texture2D(t_herbe,P.xz*.62).rgb,hr=texture2D(t_herbe_r,P.xz*.62).rgb,h2=texture2D(t_herbe,(R1*P.xz)*.23).rgb; float lo=smoothstep(4.,26.,D); hc=mix(hc,h2,.35+.4*lo); hc*=hc; vec3 he=hc*mix(vec3(2.1,1.9,1.5),vec3(3.0,2.35,1.6),b.g)*(.72+.6*c.g); float br=smoothstep(.30,.62,gr+(hr.r-.5)*.7*(1.-lo)); N=normalize(mix(N,normalize(N+vec3(hr.g-.5,0.,hr.b-.5)*1.7*(1.-lo)),br)); gAO*=mix(1.,.45+.55*hr.r,br*(1.-.6*lo)); dry=mix(dry,he,br); } alb=dry; }
      gAO*=mix(1.,.4,clamp(vAux.x*.22,0.,1.));
      gloss=mix(.04,.22*h,rock); sss=.10;`,
  });
}

function boulders() {
  const r = rng(21), list = [[], [], [], []];
  for (let i = 0; i < 420; i++) {
    const x = (r() - 0.5) * 300, d = r(), e = edge(x), z = d < 0.55 ? e - 60 + r() * 60 : d < 0.8 ? e + 14 + r() * 22 : e + 75 + r() * 110;
    const S = 0.5 + r() ** 3 * (d < 0.55 ? 2.4 : 3.6), y = height(x, z);
    if (d < 0.55 && Math.abs(x - channel(z)) < 6) continue;
    list[i % 4].push({ x, y: y - S * 0.15, z, s: S, r: r() * 6.28 }); if (S > 1) solids.push([x, y - S * 0.1, z, S * 0.85]);
  }
  return list;
}
export const ARCH = { x: 62, y: -19, z: 0 };
function arch(scene, mat) {
  ARCH.z = edge(ARCH.x) + 3; const base = height(ARCH.x, ARCH.z - 6), pts = [];
  ARCH.y = -15;
  for (let i = 0; i <= 80; i++) { const a = (i / 80) * Math.PI; pts.push([ARCH.x + Math.cos(a) * 8.5, base - 9 + Math.sin(a) * 15.5, ARCH.z + 5 + Math.sin(a) * 1.5]); }
  const b = new Build(); b.tube(pts, (t) => 2.5 + 1.6 * Math.abs(t - 0.5) * 2, 40, () => [0, 1]);
  b.each(0, (x, y, z) => { const n = (noise3(x * 0.32, y * 0.32, z * 0.32) - 0.5) * 3.2 + (noise3(x * 1.1, y * 1.1, z * 1.1) - 0.5) * 1.3 + (noise3(x * 3, y * 3, z * 3) - 0.5) * 0.45; return [x + n, y + n * 0.6, z + n]; });
  const m = new THREE.Mesh(b.build(), mat); scene.add(m);
  for (const p of pts.filter((_, i) => i % 6 === 0)) solids.push([...p, 2.9]);
  ARCH.y = base + 1.5;
}
