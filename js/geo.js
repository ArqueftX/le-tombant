// Outils : hasard reproductible, bruit, construction de maillages.
import * as THREE from '../lib/three.module.min.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const T = new Float32Array(65536);
{ const r = rng(7); for (let i = 0; i < T.length; i++) T[i] = r(); }
const at = (x, y) => T[((y & 255) << 8) | (x & 255)];
// Bruit de valeur 2D, entre 0 et 1.
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, o = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < o; i++) { s += noise(x, y) * a; n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; }
  return s / n;
}
// Faux bruit 3D : trois plans croisés, suffisant pour déformer des rochers.
export const noise3 = (x, y, z) => (noise(x + z * 0.31, y + 5.2) + noise(y - x * 0.27 + 11.7, z) + noise(z + 31.1, x + y * 0.33)) / 3;

// Texture de bruit répétable, quatre canaux indépendants.
export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const per = (x, y, p, k) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const g = (i, j) => at((((i % p) + p) % p) + k * 37, (((j % p) + p) % p) + k * 91);
    const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    for (let k = 0; k < 4; k++) {
      let s = 0, a = 0.5, n = 0, p = [4, 8, 16, 32][k];
      for (let o = 0; o < 5 && p <= 128; o++) { s += per((x / size) * p, (y / size) * p, p, k + o) * a; n += a; a *= 0.55; p *= 2; }
      data[(y * size + x) * 4 + k] = clamp((s / n - 0.5) * 1.7 + 0.5) * 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// Accumulateur de maillage. Chaque sommet porte uv (motif) et aux (4 valeurs libres :
// x = nageoire ou pièce, y = souplesse, z et w = au choix de l'espèce).
// Deux longueurs en mètres rangées dans un seul nombre : le shader s'en sert pour poser une matière à la bonne échelle.
export const pack = (a, b) => Math.floor(a * 100) + clamp(b / 16, 0.01, 0.99);
export class Build {
  // mes : les tubes notent leur longueur et leur tour dans aux.z
  constructor(mes = false) { this.p = []; this.u = []; this.a = []; this.i = []; this.mes = mes; }
  get n() { return this.p.length / 3; }
  // f(u, v) renvoie [x, y, z, uvx, uvy, a0, a1, a2, a3]
  grid(nu, nv, f) {
    const b = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, q = f(u, v);
      this.p.push(q[0], q[1], q[2]);
      this.u.push(q[3] ?? u, q[4] ?? v);
      this.a.push(q[5] ?? 0, q[6] ?? 0, q[7] ?? 0, q[8] ?? 0);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = b + j * (nu + 1) + i, l = k + nu + 1;
      this.i.push(k, l, k + 1, k + 1, l, l + 1);
    }
    return this;
  }
  // Tube le long de points ; rad(t) et aux(t) selon l'abscisse 0..1.
  tube(pts, rad, sides = 6, aux = () => []) {
    const n = pts.length - 1, V = pts.map((p) => new THREE.Vector3(...p));
    const tan = V.map((_, i) => V[Math.min(n, i + 1)].clone().sub(V[Math.max(0, i - 1)]).normalize());
    let nor = new THREE.Vector3(1, 0, 0);
    if (Math.abs(tan[0].x) > 0.8) nor.set(0, 0, 1);
    const fr = tan.map((t) => { nor = nor.clone().addScaledVector(t, -nor.dot(t)).normalize(); return [nor, new THREE.Vector3().crossVectors(t, nor)]; });
    const long = this.mes ? V.reduce((s, p, i) => s + (i ? p.distanceTo(V[i - 1]) : 0), 0) : 0, pk = this.mes ? pack(long, rad(0.5, 0) * 6.2832) : 0, au = this.mes ? (v) => { const q = [...aux(v)]; q[0] ??= 0; q[1] ??= 0; q[2] = q[2] || pk; return q; } : aux;
    return this.grid(sides, n, (u, v) => {
      const i = Math.round(v * n), r = rad(v, u), c = Math.cos(u * 6.2832) * r, s = Math.sin(u * 6.2832) * r, [N, B] = fr[i], P = V[i];
      return [P.x + N.x * c + B.x * s, P.y + N.y * c + B.y * s, P.z + N.z * c + B.z * s, u, v, ...au(v)];
    });
  }
  ball(x, y, z, rx, ry, rz, nu = 8, nv = 6, aux = []) {
    return this.grid(nu, nv, (u, v) => {
      const a = u * 6.2832, b = v * 3.1416, s = Math.sin(b);
      return [x + rx * s * Math.cos(a), y + ry * Math.cos(b), z + rz * s * Math.sin(a), u, 1 - v, ...aux];
    });
  }
  // Déplace tous les sommets ajoutés depuis l'indice b.
  each(b, f) { for (let i = b; i < this.n; i++) { const q = f(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); this.p[i * 3] = q[0]; this.p[i * 3 + 1] = q[1]; this.p[i * 3 + 2] = q[2]; } return this; }
  build() {
    const P = this.p, I = this.i, N = new Float32Array(P.length), map = new Map(), id = new Int32Array(P.length / 3);
    for (let i = 0; i < id.length; i++) {
      const k = Math.round(P[i * 3] * 5e3) + ',' + Math.round(P[i * 3 + 1] * 5e3) + ',' + Math.round(P[i * 3 + 2] * 5e3);
      let g = map.get(k); if (g === undefined) map.set(k, (g = map.size)); id[i] = g;
    }
    const W = new Float32Array(map.size * 3);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { const g = id[q / 3] * 3; W[g] += x; W[g + 1] += y; W[g + 2] += z; }
    }
    for (let i = 0; i < id.length; i++) {
      const g = id[i] * 3, l = Math.hypot(W[g], W[g + 1], W[g + 2]) || 1;
      N[i * 3] = W[g] / l; N[i * 3 + 1] = W[g + 1] / l; N[i * 3 + 2] = W[g + 2] / l;
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    G.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    G.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    G.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 4));
    G.setIndex(I);
    return G;
  }
}
