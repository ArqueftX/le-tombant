// Le vieux filet autour de Virgule : chaque brin est simulé. On le coupe maille par maille, il s'ouvre, puis coule.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, noise, rng, smooth } from './geo.js';
import { seaMat } from './sea.js';
import { height } from './terrain.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const N = 26, CORPS = 24, TRAINE = 9, M = CORPS + TRAINE; // brins autour, rangs sur le corps, rangs qui pendent jusqu'au fond
const Z0 = 1.26, Z1 = -2.5, CY = -0.05; // le visage reste dégagé
export const PAR = 8; // brins à trancher à chaque étape (trois étapes)

export class Filet {
  constructor(scene, geo) {
    this.on = false; this.carte(geo); const nn = N * M, ex = PAR * 3 * 2 + 4; this.n = nn; this.tot = nn + ex; // les nœuds en plus servent aux bouts tranchés
    this.p = new Float32Array(this.tot * 3); this.q = new Float32Array(this.tot * 3); this.a = []; this.liens();
    const c = new Build(); c.tube([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], () => 1, 6); this.maxi = this.a.length + PAR * 3 * 2 + 4; const r = rng(17), iA = (k) => { const t = new Float32Array(k * 4); for (let i = 0; i < t.length; i++) t[i] = r(); return new THREE.InstancedBufferAttribute(t, 4); };
    const frag = 'float n=texture2D(uNoise,vec2(vI.x*7.,vL.y*.6+vI.y)).g,t=.5+.5*sin(vUv.y*vI.w*90.+vUv.x*6.2832); if(vI.z<.5){ alb=mix(vec3(.05,.20,.19),vec3(.16,.44,.38),n*.7+vI.x*.4); alb=mix(alb,vec3(.20,.22,.07),smoothstep(.55,.8,n)*.7); } else alb=mix(vec3(.50,.33,.10),vec3(.80,.62,.26),n); alb*=.55+.6*t; gloss=.25; sss=.35;';
    const g = c.build(); this.uA = iA(this.maxi); for (let i = 0; i < this.maxi; i++) { this.uA.array[i * 4 + 2] = i < this.a.length && this.a[i][4] ? 1 : 0; this.uA.array[i * 4 + 3] = i < this.a.length && this.a[i][4] ? 0.35 : 0.18; } g.setAttribute('iA', this.uA);
    this.brins = new THREE.InstancedMesh(g, seaMat({ defines: { IA: 1 }, frag }), this.maxi); this.brins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const k = new Build(); k.ball(0, 0, 0, 1, 1, 1, 7, 5); const kg = k.build(); kg.setAttribute('iA', iA(nn)); this.noeuds = new THREE.InstancedMesh(kg, seaMat({ defines: { IA: 1 }, frag: 'alb=mix(vec3(.05,.20,.19),vec3(.15,.40,.34),vI.x); alb=mix(alb,vec3(.26,.24,.08),step(.7,vI.y)*.7); gloss=.2;' }), nn); this.noeuds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // flotteurs de liège et plomb : ce qui reste d'un filet abandonné
    const f = new Build(); f.ball(0, 0, 0, 0.062, 0.05, 0.062, 18, 12); this.lf = [[3, 0], [8, 0], [13, 0], [18, 0], [23, 0], [7, 5], [6, 10], [8, 15], [6, 21]]; const fg = f.build(); fg.setAttribute('iA', iA(this.lf.length)); this.flot = new THREE.InstancedMesh(fg, seaMat({ defines: { IA: 1 }, frag: 'float a; N=grain(t_eponge,1.6,.5,a); alb=mix(vec3(.80,.22,.05),vec3(.95,.45,.12),a)*(.7+.4*vI.x); alb=mix(alb,vec3(.88,.84,.74),step(abs(vL.y),.011)); alb=mix(alb,vec3(.16,.24,.10),smoothstep(.52,.72,texture2D(uNoise,vL.xz*5.+vI.xy).g)*.8); gloss=.35;' }), this.lf.length); this.flot.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // le grappin rouillé qui retient tout au fond
    const h = new Build(); h.tube([[0, 0, 0], [0, 0.5, 0.02], [0, 0.95, 0]], (t) => 0.045 - t * 0.012, 10); for (let i = 0; i < 4; i++) { const t = i * TAU / 4 + 0.4, x = Math.cos(t), z = Math.sin(t); h.tube([[0, 0.06, 0], [x * 0.2, 0.02, z * 0.2], [x * 0.38, 0.14, z * 0.38], [x * 0.43, 0.34, z * 0.43]], (u) => 0.036 * (1.1 - u * 0.75), 8); } h.tube(Array.from({ length: 15 }, (_, i) => { const t = i / 14 * TAU; return [Math.cos(t) * 0.075, 1.02 + Math.sin(t) * 0.075, 0]; }), () => 0.017, 8);
    this.grappin = new THREE.Mesh(h.build(), seaMat({ frag: 'float a; N=grain(t_roche,1.3,.9,a); alb=mix(vec3(.12,.05,.025),vec3(.46,.20,.08),a); alb=mix(alb,vec3(.42,.20,.26),smoothstep(.58,.72,texture2D(uNoise,vL.xy*1.3).g)*.6); gloss=.1;' }));
    this.tout = [this.brins, this.noeuds, this.flot, this.grappin]; for (const m of this.tout) { m.frustumCulled = false; m.visible = false; m.userData.carte = 0; scene.add(m); }
    this.mat = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.coupes = 0; this.libre = false; this.t = 0; this.reste = 0;
  }
  // Rayon du baleineau vu de son axe, par tranche et par angle : sert à poser le filet dessus et à l'empêcher de le traverser.
  carte(geo) {
    const P = geo.attributes.position, J = 56, I = 48, R = new Float32Array(J * I); for (let k = 0; k < P.count; k++) { const x = P.getX(k), y = P.getY(k) - CY, z = P.getZ(k), j = Math.round((z - 2.2) / (-2.6 - 2.2) * (J - 1)), i = ((Math.round(Math.atan2(y, x) / TAU * I) % I) + I) % I; if (j < 0 || j >= J) continue; const r = Math.hypot(x, y); if (r > R[j * I + i]) R[j * I + i] = r; }
    for (let s = 0; s < 4; s++) for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) if (!R[j * I + i]) { let a = 0, n = 0; for (const [u, v] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const jj = j + u, q = jj < 0 || jj >= J ? 0 : R[jj * I + ((i + v + I) % I)]; if (q) { a += q; n++; } } if (n) R[j * I + i] = a / n; }
    const flou = (A, d) => { const B = new Float32Array(A.length); for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) { let m = 0, s = 0, w = 0; for (let u = -d; u <= d; u++) for (let v = -d; v <= d; v++) { const q = A[clamp(j + u, 0, J - 1) * I + ((i + v + I) % I)], g = Math.exp(-(u * u + v * v) / d); m = Math.max(m, q * (0.72 + 0.28 * g)); s += q * g; w += g; } B[j * I + i] = lerp(s / w, m, 0.55); } return B; };
    this.R = R; this.H = flou(R, 3); this.I = I; this.J = J;
  }
  rayon(A, z, th) { const { I, J } = this, j = clamp((z - 2.2) / (-2.6 - 2.2) * (J - 1), 0, J - 1.001), i = ((th / TAU * I) % I + I) % I, j0 = j | 0, i0 = i | 0, i1 = (i0 + 1) % I, u = i - i0, v = j - j0; return lerp(lerp(A[j0 * I + i0], A[j0 * I + i1], u), lerp(A[(j0 + 1) * I + i0], A[(j0 + 1) * I + i1], u), v); }
  liens() { const id = (i, j) => j * N + ((i + N) % N), L = this.a; for (let j = 0; j < M - 1; j++) for (let i = 0; i < N; i++) { const o = j % 2; L.push([id(i, j), id(i, j + 1), 0, true, 0, j]); L.push([id(i, j), id(i + (o ? 1 : -1), j + 1), 0, true, 0, j]); } for (const j of [0, M - 1]) for (let i = 0; i < N; i++) L.push([id(i, j), id(i + 1, j), 0, true, 1, j]); } // [a, b, longueur, entier, corde épaisse, rang]
  // Pose le filet sur le baleineau (repère de son maillage), déjà ouvert de « n » étapes.
  pose(mesh, n = 0) {
    mesh.updateMatrixWorld(); this.mat.copy(mesh.matrixWorld); const o = V(), r = rng(5); const sol = V(-0.7, 0, -5.0).applyMatrix4(this.mat); sol.y = height(sol.x, sol.z); this.sol = sol; this.grappin.position.copy(sol); this.grappin.rotation.set(0.35, 1, 0.5); this.grappin.position.y -= 0.05; const bas = sol.clone().applyMatrix4(this.inv.copy(this.mat).invert());
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const th = (i + (j % 2) * 0.5) / N * TAU; if (j < CORPS) { const z = lerp(Z0, Z1, j / (CORPS - 1)), R = this.rayon(this.H, z, th) + 0.035 + 0.05 * noise(i * 0.7, j * 0.6) + 0.10 * Math.max(0, -Math.sin(th)) ** 2 * smooth(0, 5, j); o.set(Math.cos(th) * R, CY + Math.sin(th) * R, z); }
      else { const k = (j - CORPS + 1) / TRAINE, R = lerp(0.62, 0.10, smooth(0, 1, k)); o.set(lerp(0, bas.x, k) + Math.cos(th) * R, lerp(CY - 0.1, bas.y + 0.5, k ** 1.25) + Math.sin(th) * R * 0.75, lerp(Z1 - 0.1, bas.z, k ** 0.8)); }
      o.x += (r() - 0.5) * 0.03; o.y += (r() - 0.5) * 0.03; o.applyMatrix4(this.mat); this.p.set([o.x, o.y, o.z], (j * N + i) * 3); }
    this.q.set(this.p); for (const l of this.a) { l[3] = true; l[2] = this.dist(l[0], l[1]) * (l[4] ? 1.0 : 1.05); } this.a.length = this.a.base ?? (this.a.base = this.a.length); this.extra = this.n; this.coupes = 0; this.brin = 0; this.libre = false; this.t = 0; this.reste = 0; this.main = null; this.attaches(); this.angle = 0.25; this.couture(this.angle);
    const c = n; for (let i = 0; i < c * PAR; i++) this.tranche(false); this.coupes = c; for (let i = 0; i < 60; i++) this.pas(1 / 60, mesh); this.montre(true); this.dessine(null);
  }
  attaches() { this.fix = []; const o = V(); this.inv.copy(this.mat).invert(); for (let i = 0; i < N; i += 2) this.fix.push([i, 0.35]); for (const [i, j] of [[0, 6], [N / 2, 6], [0, 21], [N / 2, 21], [6, 14]]) this.fix.push([j * N + i, 0.25]); this.fix = this.fix.map(([k, f]) => { o.fromArray(this.p, k * 3).applyMatrix4(this.inv); return [k, f, o.x, o.y, o.z]; }); }
  dist(a, b) { const p = this.p; return Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); }
  // La couture à ouvrir : un brin par rang, du cou jusqu'à la queue, du côté où se tient le plongeur.
  couture(th) { const c = ((th / TAU * N) % N + N) % N, at = (k) => (k % N) + ((k / N | 0) % 2) * 0.5; this.file = []; const dans = (l) => { let a = at(l[0]), b = at(l[1]); if (Math.abs(a - b) > N / 2) { if (a < b) a += N; else b += N; } const lo = Math.min(a, b), hi = Math.max(a, b); return (c >= lo && c < hi) || (c + N >= lo && c + N < hi); }; for (let j = 0; j < CORPS; j++) { const l = this.a.slice(0, this.a.base).findIndex((q) => !q[4] && q[5] === j && dans(q)); if (l >= 0) this.file.push(l); } this.bord = this.a.slice(0, this.a.base).map((q, i) => [q, i]).filter(([q]) => q[4] && dans(q)).map(([, i]) => i); }
  // Tant que rien n'est tranché, la couture suit le côté où est le joueur.
  vise(p) { if (this.brin || this.libre) return; const o = p.clone().applyMatrix4(this.inv.copy(this.mat).invert()); let th = Math.atan2(clamp(o.y - CY, -0.35, 0.55), o.x); if (Math.abs(Math.atan2(Math.sin(th - this.angle), Math.cos(th - this.angle))) > 0.4) { this.angle = th; this.couture(th); } }
  // Milieu du prochain brin à trancher.
  prochain(o) { const l = this.a[this.file[Math.min(this.brin, this.file.length - 1)]], p = this.p; return o.set((p[l[0] * 3] + p[l[1] * 3]) / 2, (p[l[0] * 3 + 1] + p[l[1] * 3 + 1]) / 2, (p[l[0] * 3 + 2] + p[l[1] * 3 + 2]) / 2); }
  dehors(q, o) { this.inv.copy(this.mat).invert(); o.copy(q).applyMatrix4(this.inv); o.set(o.x, (o.y - CY) * 0.6 + 0.12, 0).normalize(); return o.transformDirection(this.mat); }
  tranche(vif = true) {
    if (this.brin >= this.file.length) return false; const casse = (i) => { const l = this.a[i]; if (!l[3]) return; l[3] = false; const p = this.p; for (const [x, y] of [[l[0], l[1]], [l[1], l[0]]]) { const e = this.extra++; if (e >= this.tot) return; for (let c = 0; c < 3; c++) { const m = p[x * 3 + c] * 0.55 + p[y * 3 + c] * 0.45; p[e * 3 + c] = m; this.q[e * 3 + c] = m - (vif ? (p[x * 3 + c] - m) * 0.10 + (Math.random() - 0.5) * 0.02 : 0); } this.a.push([x, e, l[2] * 0.45, true, l[4], l[5]]); this.uA.array[(this.a.length - 1) * 4 + 2] = l[4]; }
      if (vif) for (const x of [l[0], l[1]]) for (let c = 0; c < 3; c++) this.q[x * 3 + c] -= (p[x * 3 + c] - (p[l[0] * 3 + c] + p[l[1] * 3 + c]) / 2) * 0.10; this.uA.needsUpdate = true; };
    if (this.brin === 0) casse(this.bord[0]); casse(this.file[this.brin]); this.brin++; if (this.brin >= this.file.length && this.bord[1] !== undefined) casse(this.bord[1]); return true;
  }
  // Tout est tranché : le filet s'ouvre d'un coup et glisse.
  lache() { this.libre = true; this.fix = []; const o = V(), n = V(); for (let k = 0; k < CORPS * N; k++) { o.fromArray(this.p, k * 3); this.dehors(o, n); const f = 0.012 + 0.012 * Math.random(); this.q[k * 3] -= n.x * f; this.q[k * 3 + 1] -= n.y * f * 0.6; this.q[k * 3 + 2] -= n.z * f; } }
  pas(h, mesh) {
    const { p, q, a } = this, T = this.t, frein = Math.exp(-h * (this.libre ? 1.5 : 2.6)), g = (this.libre ? 0.62 : 0.30) * h * h, n = this.extra; this.t += h;
    for (let k = 0; k < n; k++) { const i = k * 3; for (let c = 0; c < 3; c++) { const v = (p[i + c] - q[i + c]) * frein; q[i + c] = p[i + c]; p[i + c] += clamp(v, -0.08, 0.08); } p[i + 1] -= g; const s = Math.sin(T * 0.9 + p[i] * 1.3 + p[i + 1] * 1.7) * 0.05 * h * h * 6; p[i] += s; p[i + 2] += s * 0.6; }
    for (let it = 0; it < 6; it++) { for (let L = 0; L < a.length; L++) { const l = a[it % 2 ? a.length - 1 - L : L]; if (!l[3]) continue; const i = l[0] * 3, j = l[1] * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.hypot(x, y, z) || 1e-6; if (d <= l[2]) continue; const k = (d - l[2]) / d * 0.5; p[i] += x * k; p[i + 1] += y * k; p[i + 2] += z * k; p[j] -= x * k; p[j + 1] -= y * k; p[j + 2] -= z * k; }
      if (this.main) { const m = this.main.k * 3; p[m] = this.main.p.x; p[m + 1] = this.main.p.y; p[m + 2] = this.main.p.z; } }
    // accroches au corps, ancrage au fond
    this.mat.copy(mesh.matrixWorld); const e = this.mat.elements; for (const [k, f, x, y, z] of this.fix) { const i = k * 3; p[i] += (e[0] * x + e[4] * y + e[8] * z + e[12] - p[i]) * f; p[i + 1] += (e[1] * x + e[5] * y + e[9] * z + e[13] - p[i + 1]) * f; p[i + 2] += (e[2] * x + e[6] * y + e[10] * z + e[14] - p[i + 2]) * f; }
    for (let i = 0; i < N; i += 3) { const k = ((M - 1) * N + i) * 3; p[k] += (this.sol.x - p[k]) * 0.5; p[k + 1] += (this.sol.y + 0.9 - p[k + 1]) * 0.5; p[k + 2] += (this.sol.z - p[k + 2]) * 0.5; }
    // ne pas traverser le baleineau, ni le sable
    this.inv.copy(this.mat).invert(); const v = this.inv.elements; for (let k = 0; k < n; k++) { const i = k * 3, X = p[i], Y = p[i + 1], Z = p[i + 2], z = v[2] * X + v[6] * Y + v[10] * Z + v[14]; if (z < 2.2 && z > -2.6) { const x = v[0] * X + v[4] * Y + v[8] * Z + v[12], y = v[1] * X + v[5] * Y + v[9] * Z + v[13] - CY, r = Math.hypot(x, y); if (r < 1.5 && r > 1e-3) { const R = this.rayon(this.R, z, Math.atan2(y, x)) + 0.016; if (r < R) { const f = Math.min(R / r - 1, 0.14 / r) * 0.8, nx = x * f, ny = y * f; p[i] += e[0] * nx + e[4] * ny; p[i + 1] += e[1] * nx + e[5] * ny; p[i + 2] += e[2] * nx + e[6] * ny; } } }
      if ((k + this.pair) % 3 === 0) { const s = height(p[i], p[i + 2]) + 0.03; if (p[i + 1] < s) { p[i + 1] = s; q[i] = lerp(q[i], p[i], 0.6); q[i + 2] = lerp(q[i + 2], p[i + 2], 0.6); q[i + 1] = p[i + 1]; } } } this.pair = ((this.pair || 0) + 1) % 3;
  }
  step(dt, mesh, oeil) { if (!this.on) return; const d = oeil.distanceTo(this.sol); if (d > 60) { if (this.libre) this.montre(false); return; } this.reste = Math.min(0.06, this.reste + dt); while (this.reste >= 1 / 60) { this.reste -= 1 / 60; if (!this.libre || this.t < this.repos) this.pas(1 / 60, mesh); } this.dessine(oeil); }
  montre(v) { this.on = v; for (const m of this.tout) m.visible = v; }
  dessine(oeil) {
    const { p, a } = this, A = this.brins.instanceMatrix.array, x = V(), y = V(), z = V(), u = V(0.3, 1, 0.2).normalize(), clair = this.brin;
    for (let k = 0; k < this.maxi; k++) { const l = a[k], o = k * 16; if (!l || !l[3]) { for (let c = 0; c < 15; c++) A[o + c] = 0; A[o + 15] = 1; continue; } const i = l[0] * 3, j = l[1] * 3; y.set(p[j] - p[i], p[j + 1] - p[i + 1], p[j + 2] - p[i + 2]); const L = y.length() || 1e-5, D = oeil ? Math.hypot(oeil.x - p[i], oeil.y - p[i + 1], oeil.z - p[i + 2]) : 5, r = l[4] ? Math.max(0.014, D * 0.0013) : Math.max(0.0042, D * 0.00085); x.copy(u).cross(y).normalize(); z.copy(x).cross(y).divideScalar(L); A[o] = x.x * r; A[o + 1] = x.y * r; A[o + 2] = x.z * r; A[o + 3] = 0; A[o + 4] = y.x; A[o + 5] = y.y; A[o + 6] = y.z; A[o + 7] = 0; A[o + 8] = z.x * r; A[o + 9] = z.y * r; A[o + 10] = z.z * r; A[o + 11] = 0; A[o + 12] = p[i]; A[o + 13] = p[i + 1]; A[o + 14] = p[i + 2]; A[o + 15] = 1; }
    const B = this.noeuds.instanceMatrix.array; for (let k = 0; k < this.n; k++) { const o = k * 16, i = k * 3, D = oeil ? Math.hypot(oeil.x - p[i], oeil.y - p[i + 1], oeil.z - p[i + 2]) : 5, r = Math.max(0.0088, D * 0.0012); for (let c = 0; c < 15; c++) B[o + c] = 0; B[o] = B[o + 5] = B[o + 10] = r; B[o + 12] = p[i]; B[o + 13] = p[i + 1]; B[o + 14] = p[i + 2]; B[o + 15] = 1; }
    const O = new THREE.Object3D(); this.lf.forEach(([i, j], k) => { const c = (j * N + i) * 3; O.position.set(p[c], p[c + 1] + 0.045, p[c + 2]); O.rotation.set(k * 1.1, k * 2.3, 0.4 + Math.sin(this.t * 0.8 + k) * 0.1); O.updateMatrix(); this.flot.setMatrixAt(k, O.matrix); });
    this.brins.instanceMatrix.needsUpdate = this.noeuds.instanceMatrix.needsUpdate = this.flot.instanceMatrix.needsUpdate = true; void clair;
  }
  get repos() { return 40; }
}

/* ---------- les mains de plongeur ---------- */
// Un poing gauche et un poing droit, le même modèle retourné ; le droit tient le couteau de Mamé.
const AX = V(0, 0.60, -0.80); // axe du manche dans le repère du poing
export class Mains {
  constructor(scene, geo) {
    const m = this.gant = seaMat({ frag: 'float a; if(vUv.y<.40){ N=grain(t_peau,7.,.35,a); alb=mix(vec3(.045,.05,.055),vec3(.13,.145,.15),a); float d=smoothstep(.02,.10,vUv.y); alb=mix(vec3(.80,.24,.07)*(.6+.6*a),alb,d); } else if(vUv.y<.70){ alb=vec3(.86,.28,.08)*(.75+.3*texture2D(uNoise,vL.xy*9.).g); } else { N=grain(t_peau,9.,.28,a); alb=mix(vec3(.03,.075,.095),vec3(.075,.16,.19),a); } gAO=vAux.w; gloss=.35; sss=.1;' });
    const lame = new Build(), P = [[0.052, -0.013, 0.0024], [0.10, -0.0145, 0.0024], [0.16, -0.0135, 0.0022], [0.205, -0.008, 0.0016], [0.232, 0.006, 0.0004]], Q = [[0.052, 0.013], [0.10, 0.0145], [0.16, 0.0145], [0.205, 0.0125], [0.232, 0.007]];
    lame.grid(6, 48, (u, v) => { const k = v * (P.length - 1), i = Math.min(P.length - 2, k | 0), f = k - i, y = lerp(P[i][0], P[i + 1][0], f), lo = lerp(P[i][1], P[i + 1][1], f), hi = lerp(Q[i][0 + 1], Q[i + 1][1], f), dent = v < 0.5 ? 0.0022 * Math.abs(((v * 26) % 1) - 0.5) * 2 : 0, w = lerp(lo - dent, hi, u); return [0.0026 * Math.sin(u * 3.14) * (1 - v * 0.5), y, w, u, v, 0]; }); lame.grid(6, 48, (u, v) => { const k = v * (P.length - 1), i = Math.min(P.length - 2, k | 0), f = k - i, y = lerp(P[i][0], P[i + 1][0], f), lo = lerp(P[i][1], P[i + 1][1], f), hi = lerp(Q[i][1], Q[i + 1][1], f), dent = v < 0.5 ? 0.0022 * Math.abs(((v * 26) % 1) - 0.5) * 2 : 0, w = lerp(lo - dent, hi, u); return [-0.0026 * Math.sin(u * 3.14) * (1 - v * 0.5), y, w, u, v, 0]; });
    lame.tube([[0, -0.064, 0], [0, -0.03, 0.001], [0, 0.01, 0], [0, 0.046, 0]], (t) => 0.0135 + 0.0016 * Math.sin(t * 40), 12, () => [1]); lame.ball(0, 0.050, 0, 0.012, 0.005, 0.024, 14, 8, [2]); lame.ball(0, -0.067, 0, 0.0155, 0.009, 0.0155, 14, 8, [2]);
    const c = seaMat({ frag: 'float n=texture2D(uNoise,vL.yz*vec2(9.,60.)).b; if(vAux.x<.5){ alb=mix(vec3(.34,.38,.40),vec3(.66,.70,.72),n); alb=mix(alb,vec3(.90,.95,.97),smoothstep(.16,.02,vUv.x)); gloss=4.; } else if(vAux.x<1.5){ alb=mix(vec3(.45,.24,.09),vec3(.68,.42,.19),n); gloss=.4; } else { alb=vec3(.60,.46,.18); gloss=2.; }' });
    const dq = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), AX); this.g = new THREE.Group(); this.d = new THREE.Group(); const main = (s) => { const q = new THREE.Mesh(geo, m); q.scale.x = s; q.frustumCulled = false; q.userData.ombre = false; return q; }; this.d.add(main(1)); this.g.add(main(-1)); const k = new THREE.Mesh(lame.build(), c); k.quaternion.copy(dq); k.position.set(0.001, -0.006, -0.006); k.userData.ombre = false; k.frustumCulled = false; this.d.add(k); scene.add(this.d, this.g); this.k = 0; this.voir(false); this.s = V(); this.t = 0; this.secousse = 0;
    this.rd = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.10, 0.52, 0.42, 'YXZ')); this.rg = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, -0.34, -0.30, 'YXZ'));
  }
  voir(v) { this.d.visible = this.g.visible = v; }
  // cible : le point que la lame touche (monde). actif : on scie.
  step(dt, cam, cible, actif) {
    this.k += ((actif ? 1 : 0) - this.k) * (1 - Math.exp(-dt * (actif ? 7 : 5))); if (this.k < 0.01 && !actif) { this.voir(false); return; } if (!this.d.visible && cible) this.s.copy(cible); this.voir(true); this.t += dt; this.secousse *= Math.exp(-dt * 9); if (cible) this.s.lerp(cible, 1 - Math.exp(-dt * 11));
    const q = cam.quaternion, X = V(1, 0, 0).applyQuaternion(q), Y = V(0, 1, 0).applyQuaternion(q), Z = V(0, 0, 1).applyQuaternion(q), bas = (1 - smooth(0, 1, this.k)) * 0.62, scie = actif ? Math.sin(this.t * 19) : 0;
    this.d.quaternion.copy(q).multiply(this.rd); const lame = AX.clone().applyQuaternion(this.d.quaternion); this.d.position.copy(this.s).addScaledVector(lame, -0.128 + scie * 0.026 + this.secousse * 0.05).addScaledVector(Y, -bas + 0.004).addScaledVector(Z, this.secousse * 0.03);
    this.g.quaternion.copy(q).multiply(this.rg); this.g.position.copy(this.s).addScaledVector(X, -0.125 - this.secousse * 0.03).addScaledVector(Y, -bas * 1.1 - 0.012 + Math.sin(this.t * 19 + 1) * 0.0025).addScaledVector(Z, 0.028 + this.secousse * 0.05);
    this.d.updateMatrixWorld(); this.g.updateMatrixWorld(); return this.g.position;
  }
}
