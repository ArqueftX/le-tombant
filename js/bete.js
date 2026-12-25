// Le kraken : huit bras à ventouses qui se plient le long d'une ligne de points, une tête, deux yeux.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, noise3, smooth } from './geo.js';
import { MINI, U, seaMat, waveHeight } from './sea.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, NS = 18, LONG = 22, GROS = 0.62;
const rayon = (v) => GROS * (Math.pow(1 - v, 0.85) * 0.95 + 0.05 * (1 - v)) + 0.012;

/* ---------- un bras ---------- */
// Construit droit, puis chaque sommet est rangé par rapport à la ligne centrale : x vers les ventouses, y sur le côté, z le long.
function brasGeo() {
  const b = new Build(), nu = MINI ? 11 : 16, nv = MINI ? 46 : 78; b.grid(nu, nv, (u, w) => { const v = w ** 0.92, a = -u * TAU, r = rayon(v), c = Math.cos(a); return [c * r * (c > 0 ? 0.8 : 1), Math.sin(a) * r, v * LONG, u, v, 0, v]; });
  const pro = MINI ? [[1, -0.1], [1.04, 0.24], [0.74, 0.34], [0.34, 0.08], [0, 0.03]] : [[0.96, -0.12], [1.06, 0.12], [0.98, 0.30], [0.78, 0.35], [0.56, 0.22], [0.30, 0.07], [0, 0.03]];
  for (const s of [-1, 1]) { let v = s > 0 ? 0.13 : 0.145; while (v < 0.972) { const r = rayon(v), q = r * 0.43, f = s * 0.50, C = V(Math.cos(f) * r * 0.82, Math.sin(f) * r, v * LONG), o = V(Math.cos(f), Math.sin(f), 0), e = V(-Math.sin(f), Math.cos(f), 0), vc = v;
    b.grid(MINI ? 9 : 12, pro.length - 1, (u, w) => { const [p, h] = pro[Math.round(w * (pro.length - 1))], a = -u * TAU, x = Math.cos(a) * p * q, z = Math.sin(a) * p * q; return [C.x + e.x * x + o.x * h * q, C.y + e.y * x + o.y * h * q, C.z + z, u, w, 1, vc, p]; }); v += q * 2.25 / LONG; } }
  const g = b.build(), P = g.attributes.position, A = g.attributes.aux; for (let i = 0; i < P.count; i++) { const v = A.getY(i), r = rayon(v); P.setXYZ(i, P.getX(i) / r, P.getY(i) / r, (P.getZ(i) - v * LONG) / r); } return g;
}
const PEAU = /* glsl */ `
  vec3 V=normalize(cameraPosition-P); float a; N=grain(t_peau,CX,.95,a); float b1; vec3 N2=grain(t_croute_r,CX*.33,.55,b1); N=normalize(N+N2*.8);
  float n1=texture2D(uNoise,vL.xz*CN+vL.y*CN*1.7).g,n2=texture2D(uNoise,vL.zy*CN*2.6+vL.x*CN).b;
  vec3 dos=mix(vec3(.050,.009,.014),vec3(.150,.032,.028),a*.7+b1*.4); dos=mix(dos,vec3(.018,.007,.017),smoothstep(.44,.62,n1)); dos=mix(dos,vec3(.23,.075,.050),smoothstep(.60,.70,n2)*.5);
  vec3 clair=mix(vec3(.19,.075,.075),vec3(.44,.25,.215),a); alb=mix(dos,clair,VEN); gloss=2.1; sss=.3;`;
const BRULE = /* glsl */ `
  { float lu=uTorch*smoothstep(.84,.97,dot(-V,uTorchDir)); float br=clamp(uMal*(.18+.95*min(lu,1.))*(.5+.9*n1),0.,1.); alb=mix(alb,vec3(.50,.31,.27)*(.55+.6*a),br); emi+=vec3(1.,.30,.10)*.10*br*n2; }`;
function brasMat(u) {
  return seaMat({ uniforms: u, vpars: `uniform vec3 uS[${NS}],uN[${NS}]; uniform float uGr,uMal;
      vec3 cr(vec3 a,vec3 b,vec3 c,vec3 d,float t){ return .5*(2.*b+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t); }
      vec3 dr(vec3 a,vec3 b,vec3 c,vec3 d,float t){ return .5*((c-a)+2.*(2.*a-5.*b+4.*c-d)*t+3.*(3.*b-a-3.*c+d)*t*t); }`,
    local: `{ float v=aux.y,k=v*${NS - 1}.; int i=int(min(floor(k),${NS - 2}.)); float f=k-float(i); vec3 a=uS[max(i-1,0)],b=uS[i],c=uS[i+1],d=uS[min(i+2,${NS - 1})];
      vec3 C=cr(a,b,c,d,f),T=normalize(dr(a,b,c,d,f)+vec3(1e-5)),Q=mix(uN[i],uN[i+1],f); Q=normalize(Q-T*dot(Q,T)+vec3(1e-6)); vec3 B=cross(T,Q);
      float R=${GROS}*uGr*(pow(1.-v,.85)*.95+.05*(1.-v))+.012; R*=1.+.035*sin(v*46.-uTime*2.2)+.07*uMal*sin(v*120.+uTime*22.);
      M=mat4(vec4(Q,0.),vec4(B,0.),vec4(T,0.),vec4(C,1.)); p=position*R; vL=vec3(p.xy,p.z+v*${LONG}.*uGr); }`,
    fpars: 'uniform float uMal,uLueur;',
    frag: `${PEAU.replace(/CX/g, '.9').replace(/CN/g, '.085').replace(/VEN/g, 'smoothstep(-.25,.75,vNl.x)')}
      if(vAux.x>.5){ float r=vAux.z; alb=mix(vec3(.13,.035,.04),vec3(.52,.32,.275),smoothstep(.42,.86,r)); alb=mix(alb,vec3(.34,.13,.12),smoothstep(.98,1.06,r)*.7); N=normalize(vN)*(gl_FrontFacing?1.:-1.); gloss=2.6; gAO=mix(.35,1.,smoothstep(.2,.9,r)); }
      ${BRULE}
      if(uLueur>.01&&vAux.x<.5){ float z=vL.z*.62,id=floor(z),an=abs(atan(vL.y,-vL.x)); float d=length(vec2(fract(z)-.5,(an-.62)*.5)); emi+=vec3(.05,.55,1.)*smoothstep(.15,.03,d)*uLueur*(.35+.65*pow(.5+.5*sin(uTime*1.6-id*.55),3.))*4.5; }` });
}

// Chemin d'un bras qui passe par-dessus la coque et s'y enroule. Repère de la pirogue, côté x positif ; première colonne : place le long du bras.
const PRISE = [[0, 5.2, -12.5, 0], [0.34, 2.9, -4.0, 0], [0.48, 1.75, -0.55, 0.02], [0.55, 1.15, 0.62, 0.05], [0.62, 0.45, 0.72, 0.12], [0.69, -0.22, 0.56, 0.20], [0.76, -0.62, 0.12, 0.30], [0.83, -0.52, -0.42, 0.42], [0.90, 0.02, -0.62, 0.52], [0.96, 0.52, -0.25, 0.60], [1, 0.62, 0.22, 0.68]];
function prise(s, o) { let i = 1; while (i < PRISE.length - 2 && PRISE[i][0] < s) i++; i--; const a = PRISE[Math.max(0, i - 1)], b = PRISE[i], c = PRISE[i + 1], d = PRISE[Math.min(PRISE.length - 1, i + 2)], t = clamp((s - b[0]) / (c[0] - b[0])), k = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); return o.set(k(1), k(2), k(3)); }

// Les poses : lean de départ, courbures, enroulement du bout, ondulation, enfoncement de la base, vitesse pour y arriver.
const POSE = {
  cache: { a0: -0.1, a1: 0.3, a2: 0.2, tip: 1.2, on: 0.2, y: -27, r: 1.1 },
  dresse: { a0: -0.22, a1: 0.35, a2: 0.35, tip: 1.7, on: 0.26, y: -5.5, r: 1.5 },
  arme: { a0: -0.42, a1: -0.35, a2: 0.35, tip: 2.3, on: 0.10, y: -3.2, r: 1.9 },
  frappe: { a0: 0.86, a1: 1.22, a2: 0, tip: -0.25, on: 0.01, y: -3.0, r: 9.5 },
  porte: { a0: -0.12, a1: 0.42, a2: 0.12, tip: 4.4, on: 0.13, y: -4.5, r: 1.5 },
  fuit: { a0: -0.75, a1: -0.7, a2: -0.6, tip: 2.6, on: 0.42, y: -9, r: 3.4 },
  // bras tenus à la tête : ils partent de la jupe, vers le dehors
  pare: { a0: 1.16, a1: -1.78, a2: 0.68, tip: 2.1, on: 0.17, y: 0, r: 1.5 },
  pli: { a0: 1.62, a1: 0.12, a2: 0, tip: 0.5, on: 0.25, y: 0, r: 2.6 },
  plonge: { a0: 1.45, a1: 1.1, a2: 0, tip: 0.6, on: 0.2, y: 0, r: 3.2 },
  etale: { a0: 1.28, a1: -0.30, a2: 0.1, tip: 1.6, on: 0.24, y: 0, r: 1.8 },
  coule: { a0: 0.80, a1: -1.05, a2: 0.3, tip: 0.7, on: 0.42, y: 0, r: 1.4 },
};
export const LOBE = [0.80, -0.80, 1.32, -1.32, 1.88, -1.88, 2.60, -2.60], TENU = { pare: 1, pli: 1, plonge: 1, etale: 1, coule: 1 }; // où chaque bras s'attache, compté depuis le front
/* ---------- le volume de la tête : rien ne passe au travers ---------- */
const PROFIL = [[0, 9.9], [2.2, 9.7], [4.0, 8.7], [5.0, 7.2], [5.0, 5.7], [4.35, 4.4], [4.15, 3.2], [4.9, 1.9], [6.2, 0.6], [7.8, -0.9], [9.6, -3.2], [11, -7]], recul = (y) => -2.6 * smooth(3.6, 9, y), FOND = -18;
const large = (y) => { if (y >= 9.9) return 0; for (let i = 1; i < PROFIL.length; i++) if (y >= PROFIL[i][1]) { const a = PROFIL[i - 1], b = PROFIL[i]; return b[0] + (a[0] - b[0]) * (y - b[1]) / (a[1] - b[1]); } return 11; };
const fin = (H, y) => 1 - H.u.uNage.value * 0.7 * (1 - smooth(-4, 4.5, y)); // quand elle nage, la jupe se referme
const LP = V(), MI = new THREE.Matrix4(), PS = new Float32Array(NS);
// Écarte la ligne d'un bras hors de la tête, puis l'adoucit pour que le pli ne se voie pas.
function ecarte(S, i0, i1, H, ech, lobe) {
  if (H.y < -15) return; MI.copy(H.g.matrixWorld).invert(); PS.fill(0); const sq = 1 - 0.30 * H.ecr, un = (i) => { const P = S[i]; LP.copy(P).applyMatrix4(MI); const y = LP.y / sq, r = rayon(i / (NS - 1)) * ech + 0.40; if (y > 10.4 + r || y < -6.5) return; const zc = recul(y); let dx = LP.x, dz = LP.z - zc, l = Math.hypot(dx, dz); const R = (large(Math.min(y - r * 0.55, 9.6)) * fin(H, y) + (y > 2.6 && y < 6 ? 0.45 : 0)) * (1 + 0.2 * Math.max(0, H.ecr)) + r; if (l >= R) return; if (l < 0.6) { dx = Math.sin(lobe); dz = Math.cos(lobe); l = 1; } const k = R / l; LP.set(dx * k, LP.y, dz * k + zc).applyMatrix4(H.g.matrixWorld); P.copy(LP); PS[i] = 1; };
  for (let i = i0; i <= i1; i++) un(i); for (let n = 0; n < 3; n++) { for (let i = i0 + 1; i < Math.min(NS - 1, i1 + 1); i++) if (PS[i] || PS[i - 1] || PS[i + 1]) { const a = S[i - 1], b = S[i + 1], p = S[i]; p.x += ((a.x + b.x) / 2 - p.x) * 0.5; p.y += ((a.y + b.y) / 2 - p.y) * 0.5; p.z += ((a.z + b.z) / 2 - p.z) * 0.5; } for (let i = i0; i <= i1; i++) un(i); }
}
const P0 = V();
export class Bras {
  constructor(scene, geo, i) { this.i = i; this.u = { uS: { value: Array.from({ length: NS }, () => V(0, -99, 0)) }, uN: { value: Array.from({ length: NS }, () => V(1, 0, 0)) }, uGr: { value: 1 }, uMal: { value: 0 }, uLueur: { value: 0 } }; const m = (this.mesh = new THREE.Mesh(geo, brasMat(this.u))); m.frustumCulled = false; m.visible = false; m.userData.carte = 0; scene.add(m); this.base = V(); this.az = 0; this.q = { ...POSE.cache }; this.etat = 'cache'; this.g = 0; this.vg = 0; this.ph = i * 1.7; this.w = 1.1; this.mal = 0; this.chaud = 0; this.t = 0; this.cote = 1; this.z0 = 0; this.ech = 1; this.eau = V(); this.sorti = false; this.tenu = false; this.mont = 0; this.rac = 0; this.dev = 0; }
  dans(e) { this.etat = e; this.t = 0; }
  // Pose directe, sans transition.
  net(e) { Object.assign(this.q, POSE[e]); this.dans(e); }
  step(dt, t, bateau, H = null) {
    this.t += dt; const q = this.q, c = POSE[this.etat === 'serre' ? 'dresse' : this.etat] || POSE.cache, k = 1 - Math.exp(-dt * c.r); for (const n of ['a0', 'a1', 'a2', 'tip', 'on', 'y']) q[n] += (c[n] - q[n]) * (n === 'y' && this.etat === 'cache' ? 1 - Math.exp(-dt * 0.9) : k);
    this.vg = this.etat === 'serre' ? 1 : 0; this.g += clamp(this.vg - this.g, -dt * 1.5, dt * 0.72); this.mal += ((this.etat === 'fuit' ? 1 : clamp(this.chaud * 1.15)) - this.mal) * Math.min(1, dt * 6); if (this.etat === 'cache') this.mal *= Math.exp(-dt * 0.5); this.u.uMal.value = this.mal; this.u.uGr.value = this.ech;
    const S = this.u.uS.value, N = this.u.uN.value, L = LONG * this.ech, ds = L / (NS - 1); let x = this.base.x, y = this.base.y + q.y * this.ech, z = this.base.z; const lobe = LOBE[this.i];
    if (this.tenu && H) { const a = H.g.rotation.y + lobe, rr = 6.3 * fin(H, -3.9); this.mont = clamp(this.mont + dt * (this.etat === 'plonge' ? -0.75 : 0.6)); x = H.p.x + Math.sin(a) * rr; z = H.p.z + Math.cos(a) * rr; y = H.p.y - 3.9 - (1 - smooth(0, 1, this.mont)) * 19; this.base.set(x, y, z); this.az = a + this.dev; } const tr = 1 + this.mal * 2.4, on = q.on * (1 + this.mal * 1.6); this.sorti = false;
    for (let i = 0; i < NS; i++) {
      const s = i / (NS - 1), f = q.a0 + q.a1 * s + q.a2 * s * s + q.tip * smooth(0.58, 1, s) * (0.8 + 0.4 * Math.sin(t * 0.8 + this.ph)) + on * (0.12 + s) * Math.sin(t * this.w * tr - s * 5.2 + this.ph), a = this.az + on * 0.9 * (0.1 + s) * Math.sin(t * this.w * 0.63 * tr - s * 3.4 + this.ph * 2), sf = Math.sin(f), cf = Math.cos(f), sa = Math.sin(a), ca = Math.cos(a);
      S[i].set(x, y, z); N[i].set(cf * sa, -sf, cf * ca); x += sf * sa * ds; y += cf * ds; z += sf * ca * ds;
    }
    if (this.g > 0 && bateau) { const M = bateau.matrixWorld, P = V(), O = V(); for (let i = 0; i < NS; i++) { const s = i / (NS - 1), k2 = smooth(0, 1, this.g * 1.75 - s * 0.75); if (k2 <= 0) continue; prise(s, P); const glisse = Math.sin(t * 1.3 + this.ph - s * 4) * 0.04; P.set(P.x * this.cote, P.y, P.z + this.z0 + glisse); O.set(0, clamp(P.y, -0.3, 0.1), P.z); P.applyMatrix4(M); O.applyMatrix4(M); S[i].lerp(P, k2); N[i].lerp(O.sub(P).normalize(), k2).normalize(); } }
    // la tête est dehors : même un bras parti au loin tient à elle, sous l'eau, et aucun ne la traverse
    const lie = H && H.y > -14 && !this.tenu && this.etat !== 'cache'; this.rac += ((lie ? 1 : 0) - this.rac) * Math.min(1, dt * 2.5); if (lie && this.rac > 0.01) { const a = Math.atan2(S[5].x - H.p.x, S[5].z - H.p.z), rx = H.p.x + Math.sin(a) * 7.7, rz = H.p.z + Math.cos(a) * 7.7, ry = H.p.y - 4.2, e = S[5]; for (let i = 0; i < 5; i++) { const k2 = i / 5, w = this.rac * (1 - smooth(0.2, 1, k2)); P0.set(rx + (e.x - rx) * k2, Math.min(ry + (e.y - ry) * k2 - 4.5 * Math.sin(k2 * 3.1416), -3.2), rz + (e.z - rz) * k2); S[i].lerp(P0, w); } }
    if (H && H.g.visible && (this.tenu || lie)) ecarte(S, this.tenu ? 3 : 4, this.g > 0.05 ? 7 : NS - 1, H, this.ech, lobe);
    let m = false; for (let i = 1; i < NS; i++) { const a = S[i - 1], b = S[i], h = waveHeight(b.x, b.z, t); if (b.y > h && a.y <= h) { this.eau.copy(b); m = true; } if (b.y > h + 0.2) this.sorti = true; } this.mesh.visible = this.tenu ? this.mont > 0.03 : this.etat !== 'cache' || q.y > -26.2 || this.u.uLueur.value > 0.02; const r = U.uRemous.value[this.i], w = m && this.mesh.visible ? 1 : 0; if (m) { r.x = this.eau.x; r.y = this.eau.z; } r.z = 2.4 * this.ech; r.w += (w - r.w) * Math.min(1, dt * 3);
  }
  // Sous la bête, dans l'eau noire : les bras traînent derrière elle.
  traine(p, d, t, k) { const S = this.u.uS.value, N = this.u.uN.value, e = (this.i - 3.5) / 3.5, l = V(d.z, 0, -d.x); for (let i = 0; i < NS; i++) { const s = i / (NS - 1), r = 3.4 + s * 5 * (0.55 + 0.45 * Math.sin(t * 0.9)); S[i].copy(p).addScaledVector(d, -4 - s * 21).addScaledVector(l, e * r + Math.sin(t * 1.2 - s * 5 + this.ph) * s * 1.7); S[i].y += -1.5 + (this.i % 2 ? 1.2 : -1.2) * (1 - s) + Math.cos(t - s * 4 + this.ph) * s * 1.4; N[i].set(0, -1, 0.01); } this.u.uLueur.value = k; this.u.uGr.value = 1; this.u.uMal.value = 0; this.mesh.visible = k > 0.01; U.uRemous.value[this.i].w = 0; }
  // À quel point la lampe est braquée sur la partie sortie de l'eau (0..1).
  vise(o, d, t) { if (!this.sorti) return 0; const S = this.u.uS.value, P = V(); let m = 0; for (let i = 1; i < NS; i++) for (const f of [0, 0.5]) { P.copy(S[i]); if (f) P.lerp(S[i - 1], 0.5); if (P.y < waveHeight(P.x, P.z, t)) continue; P.sub(o); const D = P.length(); if (D > 30) continue; const c = P.dot(d) / D, r = Math.atan(rayon(i / (NS - 1)) / D); m = Math.max(m, smooth(0.30 + r, 0.17 + r, Math.acos(clamp(c, -1, 1)))); } return m; }
}

/* ---------- la tête ---------- */
const OEIL = 0.86; // angle des yeux de part et d'autre du front
function teteGeo() {
  const b = new Build(), P = PROFIL, n = P.length - 1;
  b.grid(MINI ? 44 : 76, MINI ? 40 : 66, (u, v) => { const k = v * n, i = Math.min(n - 1, k | 0), f = k - i, j = (c) => { const a = P[Math.max(0, i - 1)][c], e = P[i][c], g = P[i + 1][c], h = P[Math.min(n, i + 2)][c]; return 0.5 * (2 * e + (g - a) * f + (2 * a - 5 * e + 4 * g - h) * f * f + (3 * e - a - 3 * g + h) * f * f * f); };
    const a = u * TAU, y0 = j(1); let r = Math.max(0, j(0)), y = y0; const da = Math.min(Math.abs(Math.atan2(Math.sin(a - OEIL), Math.cos(a - OEIL))), Math.abs(Math.atan2(Math.sin(a + OEIL), Math.cos(a + OEIL)))), so = Math.exp(-((da / 0.30) ** 2) - ((y0 - 4.9) / 0.85) ** 2), cr = Math.exp(-((da / 0.27) ** 2) - ((y0 - 3.7) / 0.7) ** 2), fr = Math.exp(-((Math.sin(a / 2) / 0.22) ** 2)) * (Math.cos(a) > 0 ? 1 : 0);
    r += so * 1.25 - cr * 0.35 - fr * 0.55 * smooth(7.5, 4, y0) * smooth(0, 2.5, y0); const s = Math.sin(a), c = Math.cos(a), nx = noise3(s * r * 0.42 + 9, y * 0.42, c * r * 0.42); r *= 1 + (nx - 0.5) * 0.20 * smooth(0, 1.5, r); r += 0.16 * Math.sin(a * 11 + nx * 9) * smooth(3.8, 1, y0) + 0.10 * Math.sin(y0 * 5 + nx * 7) * smooth(4, 8, y0); y += (noise3(s * 2 + 3, c * 2, y * 0.3) - 0.5) * 0.7 * smooth(0, 2, r);
    return [s * r, y, c * r - 2.6 * smooth(3.6, 9, y0), u, v, 0, y0]; });
  // le dessous : huit côtes de ventouses qui filent vers le bec
  const Q = [[11, -7], [9.6, -7.5], [7.2, -7.1], [4.6, -6.1], [2.4, -5.2], [1.1, -4.7], [0.45, -5.5], [0, -5.9]]; b.grid(MINI ? 44 : 76, MINI ? 18 : 30, (u, v) => { const k = v * (Q.length - 1), i = Math.min(Q.length - 2, k | 0), f = k - i, a = -u * TAU, r = Q[i][0] + (Q[i + 1][0] - Q[i][0]) * f, y = Q[i][1] + (Q[i + 1][1] - Q[i][1]) * f - 0.45 * Math.max(0, Math.cos(a * 8)) * smooth(1.2, 4, r) * smooth(11, 8, r); return [Math.sin(a) * r, y, Math.cos(a) * r, u, v, 1, r]; }); return b.build();
}
export class Tete {
  constructor(scene) {
    this.u = { uMal: { value: 0 }, uLueur: { value: 0 }, uNage: { value: 0 }, uEcr: { value: 0 }, uRuis: { value: 0 } }; const g = (this.g = new THREE.Group()); g.visible = false; scene.add(g);
    const m = new THREE.Mesh(teteGeo(), seaMat({ uniforms: this.u, vpars: 'uniform float uMal,uNage,uEcr;', local: '{ float sq=smoothstep(-3.,3.,p.y); p.xz*=1.+uEcr*.24*sq*(1.-.5*smoothstep(6.,10.,p.y)); p.y*=1.-.30*uEcr*step(0.,p.y); } p.xz*=mix(1.,.30+.70*smoothstep(-4.,4.5,p.y),uNage); float so=smoothstep(3.5,8.,p.y)*(1.+.8*uMal); p.xz*=1.+.030*so*sin(uTime*1.25); p.y+=.12*so*sin(uTime*1.25+.6);', fpars: 'uniform float uMal,uLueur,uRuis;',
      frag: `${PEAU.replace(/CX/g, '.33').replace(/CN/g, '.034').replace(/VEN/g, 'smoothstep(1.2,-1.4,vL.y)*.6')} if(vAux.x>.5){ float r=length(vL.xz),an=atan(vL.x,vL.z)*8./6.2832,co=abs(fract(an+.5)-.5)*6.2832/8.*r,q=r*1.05,d=length(vec2(abs(co-.42),(fract(q)-.5)/1.05*1.)); alb=mix(vec3(.20,.085,.08),vec3(.34,.17,.15),b1); alb=mix(alb,vec3(.55,.36,.31),smoothstep(.34,.29,d)*step(1.6,r)*step(r,9.5)); alb*=mix(.35,1.,smoothstep(.10,.20,abs(d-.12))); alb=mix(vec3(.02,.014,.012),alb,smoothstep(1.0,1.9,r)); gloss=1.2; } gAO=mix(.55,1.,smoothstep(-.6,.5,vNl.y+.4)); ${BRULE}
      if(uRuis>.01){ float an=atan(vL.x,vL.z+1.),fl=texture2D(uNoise,vec2(an*6.+n1*.35,vL.y*.075+uTime*.62)).r*.55+texture2D(uNoise,vec2(an*17.,vL.y*.20+uTime*.95)).g*.45; fl=smoothstep(.60-.10*uRuis,.86-.08*uRuis,fl)*uRuis; alb=mix(alb,vec3(.26,.31,.34),fl*.60); gloss=mix(gloss,3.4,fl); } // l'eau qui lui coule dessus
      if(uLueur>.01){ vec2 q=vec2(atan(vL.x,vL.z)*3.2,vL.y*.75); vec2 i=floor(q); float d=length(fract(q)-.5-.3*(vec2(hash(i.x+i.y*7.),hash(i.y+i.x*3.))-.5)); emi+=vec3(.05,.55,1.)*smoothstep(.17,.03,d)*step(.45,hash(i.x*5.+i.y*11.))*uLueur*(.35+.65*pow(.5+.5*sin(uTime*1.6+i.y*.8),3.))*4.5; }` })); m.frustumCulled = false; m.userData.carte = 0; g.add(m);
    // yeux : pupille couchée, iris d'ambre, paupières qui se ferment
    this.uO = { uOuv: { value: 0 }, uPup: { value: 1 }, uMal: this.u.uMal }; const e = new Build().ball(0, 0, 0, 1.12, 1.12, 1.12, MINI ? 28 : 44, MINI ? 20 : 32).build(), em = seaMat({ uniforms: this.uO, fpars: 'uniform float uOuv,uPup,uMal;', frag: `vec3 d=normalize(vL),V=normalize(cameraPosition-P); float a; float bord=.86*uOuv*sqrt(max(1.-d.x*d.x*.72,0.))-abs(d.y+.05);
      if(bord<0.||d.z<.0){ N=grain(t_peau,1.1,.9,a); float n1=texture2D(uNoise,vL.xy*.4).g,n2=n1; alb=mix(vec3(.05,.010,.014),vec3(.16,.038,.032),a); alb=mix(vec3(.02,.004,.006),alb,smoothstep(.0,.16,-bord)); alb*=.8+.4*sin(d.y*26.+n1*5.)*.5; gloss=.9; ${BRULE} }
      else { vec2 q=d.xy; float r=length(q),an=atan(q.y,q.x),st=texture2D(uNoise,vec2(an*1.3,r*.35)).b; vec3 ir=mix(vec3(.98,.60,.07),vec3(.42,.10,.02),smoothstep(.12,.72,r+st*.22)); ir=mix(ir,vec3(1.,.86,.30),smoothstep(.55,.72,st)*.5); ir*=smoothstep(.92,.66,r);
        vec2 z=vec2(q.x*.92,(q.y+.05*cos(q.x*7.))/(.16+.30*(1.-uPup))*.46); float pu=smoothstep(.44,.40,length(z*vec2(1.,1.))+0.); float tr=smoothstep(.0,.10,bord);
        alb=mix(ir,vec3(.004),pu)*tr; emi=ir*(1.-pu)*tr*(.20+.28*pow(max(dot(N,V),0.),2.)); gloss=5.; sss=.6; }` });
    this.yeux = [-1, 1].map((s) => { const o = new THREE.Mesh(e, em); o.position.set(Math.sin(OEIL * s) * 4.28, 3.95, Math.cos(OEIL * s) * 4.28 - 0.1); o.rotation.order = 'YXZ'; o.userData.p = o.position.clone(); o.userData.repos = OEIL * s * 0.62; o.frustumCulled = false; o.userData.carte = 0; g.add(o); return o; });
    this.p = g.position; this.y = this.vy = FOND; this.vit = 0; this.amorti = 1; this.ecr = 0; this.vecr = 0; this.vise_e = 0; this.cli = 3; this.ruis = 0; this.ouvre = 0; this.mal = 0; this.vmal = 0; this.chaud = 0; this.yaw = 0; this.dt = 0; this.incl = 0; this.r = 1;
  }
  step(dt, t, vers) {
    // un ressort : quand elle jaillit elle dépasse, puis retombe et se cale
    const w = this.r * (this.amorti < 1 ? 1 : 2); this.vit += ((this.vy - this.y) * w * w - this.vit * 2 * this.amorti * w) * dt; this.y += this.vit * dt; const g = this.g; g.visible = this.y > FOND + 0.6 || this.u.uLueur.value > 0.02;
    this.vecr += ((this.vise_e - this.ecr) * 120 - this.vecr * 9) * dt; this.ecr += this.vecr * dt; this.u.uEcr.value = this.ecr - clamp(this.vit * 0.022, -0.12, 0.22); this.ruis = Math.max(0, this.ruis - dt * 0.22); this.u.uRuis.value = smooth(0, 0.6, this.ruis);
    if ((this.cli -= dt) < -0.16) this.cli = 2.2 + Math.random() * 3.5; const cl = this.cli < 0 ? 0.12 : 1; this.u.uMal.value += (Math.max(this.vmal, clamp(this.chaud) * 0.7) - this.u.uMal.value) * Math.min(1, dt * 5); const o = this.uO.uOuv; o.value += (this.ouvre * cl - o.value) * (1 - Math.exp(-dt * (this.ouvre * cl > o.value ? (this.ouvre * cl > 0.9 && o.value > 0.05 ? 7 : 3.2) : 22)));
    if (this.nage) return; const h = this.y > -15 ? waveHeight(g.position.x, g.position.z, t) * 0.55 : 0; g.position.y = this.y + h; g.rotation.set(Math.sin(t * 0.7) * 0.025 + this.incl, this.yaw + Math.sin(t * 0.43) * 0.05, Math.sin(t * 0.9) * 0.03, 'YXZ'); g.updateMatrixWorld();
    const ue = this.u.uEcr.value; for (const e of this.yeux) { e.position.set(e.userData.p.x * (1 + ue * 0.24), 3.95 * (1 - 0.30 * ue), e.userData.p.z * (1 + ue * 0.24)); const q = g.worldToLocal(vers.clone()).sub(e.position), r = e.userData.repos, ay = clamp(Math.atan2(q.x, q.z), r - 0.75, r + 0.75), ax = clamp(-Math.atan2(q.y, Math.hypot(q.x, q.z)), -0.5, 0.5); e.rotation.set(ax, ay, 0); }
    const r = U.uRemous.value[8]; r.x = g.position.x; r.y = g.position.z; r.z = 13; r.w = clamp((this.y + 9) / 5) * 0.95;
  }
  // Le sommet du crâne, là où l'on peut tomber.
  sommet(o = V()) { return o.set(0, 9.75 * (1 - 0.30 * this.u.uEcr.value), -2.3).applyMatrix4(this.g.matrixWorld); }
  // Un point au hasard sur la peau, entre deux hauteurs.
  peau(o, y0, y1) { const a = Math.random() * TAU, y = y0 + Math.random() * (y1 - y0), r = large(y) + 0.05; o.set(Math.sin(a) * r, y, Math.cos(a) * r + recul(y)).applyMatrix4(this.g.matrixWorld); return a + this.g.rotation.y; }
  vise(o, d) { const P = V(); let m = 0; for (const e of this.yeux) { e.getWorldPosition(P); P.sub(o); const D = P.length(), c = P.dot(d) / D; m = Math.max(m, smooth(0.27, 0.15, Math.acos(clamp(c, -1, 1)) - Math.atan(1.1 / D))); } return m; }
}
export class Bete {
  constructor(scene) { const g = brasGeo(); this.bras = Array.from({ length: 8 }, (_, i) => new Bras(scene, g, i)); this.tete = new Tete(scene); }
  cache() { for (const b of this.bras) { b.net('cache'); b.g = 0; b.chaud = b.mal = 0; b.ech = 1; b.tenu = false; b.mont = b.rac = b.dev = 0; b.ordre = null; b.u.uLueur.value = 0; b.mesh.visible = false; U.uRemous.value[b.i].w = 0; } const T = this.tete; T.y = T.vy = FOND; T.vit = T.ecr = T.vecr = T.vise_e = T.ruis = 0; T.amorti = 1; T.u.uEcr.value = T.u.uRuis.value = 0; T.nage = false; T.u.uNage.value = 0; T.ouvre = 0; T.uO.uOuv.value = 0; T.vmal = T.chaud = T.incl = 0; T.r = 1; T.u.uLueur.value = 0; T.u.uMal.value = 0; T.g.visible = false; U.uRemous.value[8].w = 0; }
  // Traversée sous la coque, de l'arrière vers l'avant, tout en lueurs bleues.
  passe(p, d, t, k) { const T = this.tete; T.nage = true; T.u.uNage.value = 1; T.u.uLueur.value = k; T.g.visible = k > 0.01; T.g.position.copy(p); T.g.rotation.set(1.35, Math.atan2(d.x, d.z), Math.sin(t * 0.6) * 0.12, 'YXZ'); T.g.scale.setScalar(0.8 + 0.05 * Math.sin(t * 1.6)); for (const b of this.bras) b.traine(p, d, t, k); if (k <= 0.01) { T.nage = false; T.u.uNage.value = 0; T.g.scale.setScalar(1); for (const b of this.bras) b.net('cache'); } }
}
