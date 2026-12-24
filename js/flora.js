// Tout ce qui est fixé au fond : coraux, éponges, anémones, herbier, et les bêtes sédentaires.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, noise, noise3, rng, smooth } from './geo.js';
import { U, seaMat } from './sea.js';
import { ARCH, edge, height, solids } from './terrain.js';

const TAU = Math.PI * 2, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// Lot d'instances dont on ne dessine que les voisines du plongeur. geos = du plus fin au plus léger,
// cuts = distance où l'on passe au suivant.
export class Patch {
  constructor(scene, geos, mat, items, range, name, cuts = []) {
    geos = [].concat(geos); this.items = items; this.range = range; this.name = name; this.cuts = cuts; const n = items.length;
    this.lod = geos.map((g) => { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.count = 0; if (geos.length > 1) m.userData.carte = geos.length === 2 ? 2 : g === geos[0] ? 0 : g === geos[2] ? 1 : 2; if (mat.transparent) m.layers.set(1); scene.add(m); return m; });
    this.M = new Float32Array(n * 16); this.C = new Float32Array(n * 3); const o = new THREE.Object3D(), up = v3(0, 1, 0), q = new THREE.Quaternion(), c = new THREE.Color();
    items.forEach((t, i) => {
      o.position.set(t.x, t.y, t.z); q.setFromUnitVectors(up, t.n || up); o.quaternion.setFromAxisAngle(up, t.r || 0).premultiply(q); if (t.q) o.quaternion.copy(t.q);
      o.scale.set(t.s * (t.w || 1), t.s * (t.h || 1), t.s * (t.w || 1)); o.updateMatrix(); this.M.set(o.matrix.elements, i * 16); c.set(t.c || '#fff'); this.C.set([c.r, c.g, c.b], i * 3);
    });
  }
  // k : portée ; kl : finesse des détails
  cull(p, k, kl = 1) {
    const R = (this.range * k) ** 2, L = this.lod, cut = this.cuts.map((c) => (c * kl) ** 2), n = L.map(() => 0), MM = L.map((l) => l.instanceMatrix.array), CC = L.map((l) => l.instanceColor.array);
    for (let i = 0; i < this.items.length; i++) { const t = this.items[i], dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z, d = dx * dx + dy * dy + dz * dz; if (d > R * Math.min(1, 0.22 + t.s * 0.62)) continue; let w = 0; while (w < cut.length && d > cut[w] * Math.max(0.35, t.s * t.s)) w++; MM[w].set(this.M.subarray(i * 16, i * 16 + 16), n[w] * 16); CC[w].set(this.C.subarray(i * 3, i * 3 + 3), n[w] * 3); n[w]++; }
    L.forEach((l, w) => { l.count = n[w]; l.instanceMatrix.needsUpdate = l.instanceColor.needsUpdate = true; });
  }
}
// Balancement commun : houle lente, plus fort près de la surface, et remous du plongeur.
const SWAY = (amp) => `{ float k=vAux.y*${amp.toFixed(3)}*mix(.35,1.,exp(min(w.y,0.)*.03)); w.x+=k*(sin(uTime*.9+w.x*.35+w.z*.2)+.35*sin(uTime*2.1+w.z*1.7)); w.z+=k*.7*cos(uTime*.75+w.z*.31+w.x*.27);
  vec3 q=w-uPlayer; float l=length(q)+.01; w+=q/l*vAux.y*${(amp * 1.4).toFixed(3)}*smoothstep(2.2,.2,l); }`;
// Lueur fluorescente des coraux, visible la nuit.
const FLUO = 'emi+=alb*uNight*.10*smoothstep(.5,1.,vUv.y)*exp(vP.y*.02);';

/* ---------- formes ---------- */
function brain(low) {
  const b = new Build(); b.ball(0, 0, 0, 1, 1, 1, low ? 16 : 56, low ? 11 : 36);
  b.each(0, (x, y, z) => { const k = 0.86 + 0.24 * noise3(x * 1.3 + 4, y * 1.3, z * 1.3); return [x * k, y * k * 0.78, z * k]; }); return b.build();
}
function barrel(low) {
  const b = new Build(), f = (k, y0, y1, neg) => (u, v) => { const t = y0 + (y1 - y0) * v, a = u * TAU, rib = 1 + 0.07 * Math.sin(a * 14) + 0.05 * noise(u * 9, t * 5), R = (0.34 + 0.3 * Math.sin(Math.min(1, t * 0.85 + 0.15) * 2.5)) * rib * k; return [Math.cos(a) * R, t * 1.25 - 0.08, Math.sin(a) * R, u, neg ? -v : t]; };
  b.grid(low ? 14 : 56, low ? 4 : 10, f(1, 0, 1)); b.grid(low ? 14 : 56, low ? 1 : 4, f(0.82, 1, 0.3, true)); return b.build();
}
function fanGeo() {
  const b = new Build(); b.grid(8, 8, (u, v) => { const x = (u - 0.5) * 2; return [x, v * 1.9 - 0.06, 0.22 * x * x + 0.12 * Math.sin(v * 2.6), u, v, 0, v * v * 0.9]; }); return b.build();
}
function fanTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.strokeStyle = '#fff'; g.lineCap = 'round';
  // Les rameaux poussent tous ensemble dans un même plan et s'arrêtent dès qu'ils en touchent un autre.
  const C = 7, taken = new Uint8Array(80 * 80), tips = []; for (let i = -3; i <= 3; i++) tips.push([S / 2 + i * 7, S - 26, -Math.PI / 2 + i * 0.42, 9]);
  g.lineWidth = 15; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, S - 26); g.stroke();
  for (let n = 0; n < tips.length && n < 14000; n++) {
    const [x, y, a, w] = tips[n], X = x + Math.cos(a) * 9, Y = y + Math.sin(a) * 9; if (Math.hypot(X - S / 2, Y - S * 0.49) > S * 0.482) continue;
    const k = ((Y / C) | 0) * 80 + ((X / C) | 0); if (taken[k]) continue; taken[k] = 1; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
    const out = Math.atan2(Y - S * 1.02, X - S / 2); tips.push([X, Y, a + (r() - 0.5) * 0.5 + (out - a) * 0.1, Math.max(w * 0.955, 2.1)]); if (r() < 0.5) tips.push([X, Y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.45), Math.max(w * 0.6, 2.1)]);
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
function anemone(seed, low) {
  const r = rng(seed), b = new Build();
  b.grid(14, 3, (u, v) => { const a = u * TAU, R = [0.26, 0.24, 0.33, 0.05][Math.round(v * 3)]; return [Math.cos(a) * R, [-0.12, 0.08, 0.2, 0.2][Math.round(v * 3)], Math.sin(a) * R, u, -1]; });
  const N = low ? 42 : 110, J = low ? 3 : 5; for (let i = 0; i < N; i++) {
    const k = Math.sqrt((i + 0.5) / N), a = i * 2.39996, R = 0.32 * k, L = 0.3 + r() * 0.12, out = 0.12 + k * 0.85, ph = r(), pts = [];
    for (let j = 0; j <= J; j++) { const t = j / J; pts.push([Math.cos(a) * (R + out * L * t * (0.6 + 0.4 * t)), 0.19 + L * (t - 0.42 * out * t * t), Math.sin(a) * (R + out * L * t * (0.6 + 0.4 * t))]); }
    b.tube(pts, (t) => (t > 0.95 ? 0.003 : (0.019 - 0.005 * t + (t > 0.75 ? 0.007 : 0)) * (low ? 1.5 : 1)), low ? 3 : 6, (t) => [ph, t]);
  }
  return b.build();
}
function grass(seed) {
  const r = rng(seed), b = new Build();
  for (let i = 0; i < 9; i++) { const a = r() * TAU, q = r() * 0.28, x = Math.cos(a * 3) * q, z = Math.sin(a * 3) * q, h = 0.42 + r() * 0.42, w = 0.010 + r() * 0.005, l = (r() - 0.5) * 0.4, m = (r() - 0.5) * 0.4, c = Math.cos(a) * w, s = Math.sin(a) * w; b.grid(1, 4, (u, v) => { const k = (u - 0.5) * 2 * (v > 0.95 ? 0.35 : 1); return [x + c * k + l * v * v, h * v - 0.03, z + s * k + m * v * v, u, v, 0, v * v]; }); }
  return b.build();
}
function flower() {
  const b = new Build(); b.tube([[0, 0, 0], [0.02, 0.16, 0], [0, 0.3, 0.02]], () => 0.007, 4, (t) => [0, t * 0.5]);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; b.grid(4, 5, (u, v) => { const w = 0.055 * Math.sin(Math.min(1, v * 1.15 + 0.12) * 2.9), x = (u - 0.5) * 2 * w, o = v * 0.12, y = 0.3 + 0.05 * Math.sin(v * 2.6) - 0.03 * v * v + Math.abs(u - 0.5) * 0.03; return [Math.cos(a) * o - Math.sin(a) * x, y, Math.sin(a) * o + Math.cos(a) * x + 0.02, u, v, 1, 0.5]; }); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, l = 0.04 + (i % 3) * 0.008; b.tube([[0, 0.3, 0.02], [Math.cos(a) * l, 0.36 + (i % 2) * 0.015, 0.02 + Math.sin(a) * l]], (t) => 0.003 + t * 0.005, 4, () => [2, 0.5]); }
  return b.build();
}
function clam() {
  const b = new Build(), W = (u) => 0.13 * Math.sin(u * Math.PI * 5), half = (sg) => {
    b.grid(30, 7, (u, v) => { const a = u * Math.PI, e = 0.72 + 0.28 * Math.sin(a), x = -Math.cos(a) * 0.62 * (0.25 + 0.75 * v), up = Math.sin(a) * 0.52 * v * e + W(u) * v * v * 0.5, z = sg * (0.04 + 0.33 * Math.sin(v * 1.9) * Math.sin(a) + W(u) * v * 0.25 * sg); return [x, up, z, u, v, 0, 0, sg]; });
    b.grid(30, 5, (u, v) => { const a = u * Math.PI, e = 0.72 + 0.28 * Math.sin(a), k = 1 - v * 0.75; return [-Math.cos(a) * 0.6 * (0.3 + 0.7 * (1 - v * 0.35)), Math.sin(a) * 0.5 * e * (1 - v * 0.24) + W(u) * 0.5 * (1 - v) + 0.02 * Math.sin(u * 60) * (1 - v), sg * (0.04 + 0.31 * Math.sin(a) + W(u) * 0.25 * sg) * k, u, v, 1, 0, sg]; });
  }; half(1); half(-1); return b.build();
}
function treeworm() {
  const b = new Build();
  for (const s of [-1, 1]) {
    b.tube([[s * 0.02, 0, 0], [s * 0.1, 0.05, 0], [s * 0.12, 0.36, 0]], () => 0.012, 4, () => [0]);
    b.grid(84, 3, (u, v) => { const a = u * TAU * 4.6 * s, R = 0.105 * (1 - u * 0.86), f = 0.12 + 0.88 * v; return [s * 0.12 + Math.cos(a) * R * f, 0.08 + u * 0.29 - v * v * 0.022 + 0.01 * Math.sin(u * 420) * v, Math.sin(a) * R * f, u, v, 1]; });
  }
  return b.build();
}
function starfish() {
  const b = new Build(), f = (sg) => (u, v) => { const a = u * TAU, k = Math.pow(Math.abs(Math.cos(a * 2.5)), 2.6), R = (0.09 + 0.3 * k) * v, h = 0.055 * (1 - v ** 2.4) * (0.6 + 0.4 * k) + 0.012; return [Math.cos(a) * R, sg > 0 ? h : 0, Math.sin(a) * R, u, v]; };
  b.grid(60, 6, f(1)); b.grid(60, 1, f(-1)); return b.build();
}
function urchin() {
  const b = new Build(); b.ball(0, 0.1, 0, 0.12, 0.1, 0.12, 12, 8);
  for (let i = 0; i < 120; i++) { const y = 1 - (i + 0.5) / 120 * 1.45, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), L = 0.3 + 0.14 * noise(i * 3.7, 1); b.tube([[Math.cos(a) * q * 0.11, 0.1 + y * 0.09, Math.sin(a) * q * 0.11], [Math.cos(a) * q * L, 0.1 + y * L, Math.sin(a) * q * L]], (t) => 0.007 * (1.05 - t), 3, (t) => [1, t]); }
  return b.build();
}
function whip(seed) { const r = rng(seed), b = new Build(), p = []; let a = 0; for (let i = 0; i <= 26; i++) { const t = i / 26; a += 0.42; p.push([Math.cos(a) * 0.1 * t + t * t * 0.7, t * (1 - 0.18 * t) * 1.7, Math.sin(a) * 0.1 * t + (r() - 0.5) * 0.02]); } b.tube(p, (t) => 0.022 * (1.1 - t * 0.7), 5, (t) => [0, t * t]); return b.build(); }
function venus() { const b = new Build(); b.grid(26, 18, (u, v) => { const a = u * TAU, R = 0.07 + 0.09 * Math.sin(Math.min(1, v * 0.9 + 0.1) * 2.3), l = v * v * 0.16; return [Math.cos(a) * R + l, v * 0.95, Math.sin(a) * R, u, v]; }); b.grid(26, 3, (u, v) => { const a = u * TAU, R = (0.07 + 0.09 * Math.sin(2.3)) * (1 - v); return [Math.cos(a) * R + 0.16, 0.95 + 0.05 * Math.sin(v * 1.5), Math.sin(a) * R, u, 1]; }); return b.build(); }
function eel() { const b = new Build(), p = []; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([0, t * 0.62, t > 0.8 ? (t - 0.8) * 0.5 : 0]); } b.tube(p, (t) => (t > 0.98 ? 0.004 : t > 0.86 ? 0.02 : 0.016), 6, (t) => [0, t]); return b.build(); }

/* ---------- plantation ---------- */
export function flora(scene, ground, G) {
  const r = rng(99), P = {}, mats = {}, pick = (a) => a[(r() * a.length) | 0];
  const nrm = (x, z) => { const e = 0.5; return v3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); };
  const spot = (n, f) => { const out = []; for (let i = 0; i < n * 14 && out.length < n; i++) { const t = f(); if (t) out.push(t); } return out; };
  const chan = (x, z) => Math.abs(x - (14 + 12 * Math.sin(z * 0.035)));
  const onReef = (o) => () => { const x = (r() + r() - 1) * (o.spread || 112), z = edge(x) - r() * (o.deep || 62) + (o.off || 1), y = height(x, z), n = nrm(x, z); if (y > (o.top ?? -1.7) || chan(x, z) < 4.5 || n.y < (o.flat ?? 0.6) || noise(x * 0.13 + (o.k || 0) * 9, z * 0.13) < (o.den ?? 0.4)) return; const s = o.s[0] + r() ** 1.7 * (o.s[1] - o.s[0]); return { x, y: y + (o.dy || 0) * s, z, s, r: r() * TAU, n: n.lerp(v3(0, 1, 0), o.upr ?? 0.6).normalize(), c: pick(o.c), h: 0.85 + r() * 0.3 }; };
  const onWall = (o) => () => { const x = (r() + r() - 1) * (o.spread || 100), lo = r() < (o.low || 0.3), z = edge(x) + (lo ? 34 + r() * 30 : -2 + r() * 14), y = height(x, z), n = nrm(x, z); if (n.y > 0.85 || y < (o.min || -120)) return; const s = o.s[0] + r() ** 1.5 * (o.s[1] - o.s[0]), out = v3(n.x, 0, n.z).normalize(); return { x: x - out.x * 1.1, y, z: z - out.z * 1.1, s, r: r() * TAU, n: out.clone().lerp(v3(0, 1, 0), o.upr ?? 0.45).normalize(), out, c: pick(o.c) }; };
  const deepAt = (n, s, c, z0 = 165) => spot(n, () => { const x = (r() - 0.5) * 240, z = edge(x) + 95 + r() * z0, y = height(x, z); return { x, y, z, s: s[0] + r() * (s[1] - s[0]), r: r() * TAU, c: pick(c) }; });
  // Jardin serré autour de la mise à l'eau.
  const near = (n, s, c, o = {}) => spot(n, () => { const x = -2 + (r() - 0.5) * 34, z = -9 + (r() - 0.5) * 26, y = height(x, z), nn = nrm(x, z); if (y > -1.5 || nn.y < 0.45 || (y < -6.6 && r() < 0.6)) return; const k = s[0] + r() ** 1.6 * (s[1] - s[0]); return { x, y: y + (o.dy || 0) * k, z, s: k, r: r() * TAU, n: nn.lerp(v3(0, 1, 0), o.upr ?? 0.5).normalize(), c: pick(c), h: 0.85 + r() * 0.3 }; });
  const add = (id, geos, mat, items, range, ...cuts) => { P[id] = [...(P[id] || []), new Patch(scene, geos, mat, items, range, id, cuts)]; mats[id] ??= { geo: [].concat(geos)[0], mat }; return items; };

  // Corail dur : polypes en relief, creux sombres (occlusion sculptée), pointes claires et vives.
  const coralMat = (ech, k) => seaMat({ frag: `float a; N=grain(t_polype,${ech.toFixed(2)},${k.toFixed(2)},a); float t=vUv.y,ao=vAux.w; gAO=ao; alb=vTint*mix(.55,1.05,smoothstep(0.,.75,t))*(.45+.95*a); alb=mix(alb,mix(vTint,vec3(1.,.97,.92),.6)*(.6+.6*a),smoothstep(.72,1.,t)*.8); alb*=mix(vec3(.62,.50,.60),vec3(1.),ao); gloss=.22; sss=.42; ${FLUO}` });
  const cm = coralMat(2.1, 0.9);
  const HARD = ['#f0ac3a', '#ee7a3a', '#f06a92', '#b47cf0', '#f6cc92', '#e0506e', '#b4c84a', '#6aa8f0', '#f2a08a'];
  [G.acropore0, G.acropore1, G.acropore2, G.doigts].forEach((g, i) => add('acropore', g, cm, [...near(40, [0.5, 1.7], HARD), ...spot(330, onReef({ s: [0.9, 2.6], c: HARD, k: i, den: 0.47, dy: 0.02 })), ...spot(680, onReef({ s: [0.4, 1.1], c: HARD, k: i + 3, flat: 0.45, den: 0.3, dy: 0.02 }))], 72, 11, 27));
  const PLAT = ['#e0a060', '#b8b058', '#c48ae0', '#7fb8d8', '#eec070', '#e88a78'];
  [G.table0, G.table1].forEach((g, i) => add('tabulaire', g, cm, [...near(8, [0.5, 1.15], PLAT, { upr: 0.85 }), ...spot(170, onReef({ s: [0.5, 1.9], c: PLAT, k: 4 + i, den: 0.48, top: -2.4, upr: 0.85 }))], 100, 12, 34));
  [G.laitue0, G.laitue1].forEach((g, i) => add('laitue', g, coralMat(1.5, 0.55), [...near(9, [0.6, 1.2], ['#e8b84a', '#c98ad0', '#8fc06a']), ...spot(120, onReef({ s: [0.7, 2.1], c: ['#e8b84a', '#d9903c', '#c98ad0', '#8fc06a', '#e07a8a'], k: 14 + i, den: 0.46, flat: 0.45 })), ...spot(60, onWall({ s: [0.8, 2], c: ['#e8b84a', '#c98ad0', '#e07a8a'], upr: 0.65, low: 0.15 }))], 90, 11, 30));
  const brains = add('cerveau', [brain(), brain(true)], seaMat({ frag: `float a; N=grain(t_meandre,.85,1.25,a); float g=smoothstep(.25,.8,a); alb=mix(vTint*.30,vTint*1.12,g); alb*=.62+.5*smoothstep(-.1,.75,vL.y); gAO=.45+.55*smoothstep(-.25,.45,vL.y); gloss=.25; sss=.3; emi+=vTint*.07*uNight*(1.-g)*exp(P.y*.02);` }),
  [...near(24, [0.3, 0.9], ['#d0bc4a', '#e09a50', '#e07a70'], { dy: 0.12 }), ...spot(330, onReef({ s: [0.3, 1.5], c: ['#d0bc4a', '#a0b858', '#e09a50', '#c08a60', '#e07a70'], k: 7, den: 0.4, dy: 0.12 }))], 90, 30);
  const spongeMat = seaMat({ frag: `float a; N=grain(t_eponge,1.5,1.1,a); gAO=vAux.w; alb=vTint*(.38+.95*a)*mix(.7,1.05,clamp(vUv.y,0.,1.))*mix(vec3(.55,.45,.6),vec3(1.),gAO); gloss=.08; sss=.4;` });
  const barrelMat = seaMat({ frag: `float a; N=grain(t_eponge,.9,1.2,a); float in_=step(vUv.y,-.001); alb=vTint*(.38+.95*a)*mix(.55+.5*clamp(vUv.y,0.,1.),.16,in_); alb+=vTint*.3*smoothstep(.93,1.,vUv.y); gloss=.06; sss=.3;` });
  add('tube', G.tuyaux, spongeMat, [...spot(130, onReef({ s: [0.6, 1.4], c: ['#8a4fc9', '#e0b32e', '#d9642c', '#c94f8c'], k: 9 })), ...spot(170, onWall({ s: [0.8, 1.9], c: ['#8a4fc9', '#e8b92e', '#d9542c'], upr: 0.7 }))], 85, 12, 32);
  add('barrique', [barrel(), barrel(true)], barrelMat, [...spot(26, onReef({ s: [0.9, 1.7], c: ['#a8553f', '#b56a4a'], k: 11, deep: 30, den: 0.35 })), ...spot(26, onWall({ s: [1, 2.1], c: ['#a8553f', '#9a5f6f'], upr: 0.85, low: 0.4 }))], 100, 34);

  const fanTex = fanTexture();
  const fanMat = seaMat({ uniforms: { tFan: { value: fanTex } }, alphaToCoverage: true, world: SWAY(0.16), fpars: 'uniform sampler2D tFan;', cut: 'if(texture2D(tFan,vUv).r<.36) discard;', frag: `float a=texture2D(tFan,vUv).r; float cut=.38; al=clamp((a-cut)/max(fwidth(a),.02)+.5,0.,1.); if(al<.25) discard; if(uOut>.5) al=1.; alb=vTint*(.6+.6*a); sss=.85; gloss=.05;` });
  const fans = [...spot(400, onWall({ s: [0.8, 2.8], c: ['#d6455a', '#e07a2e', '#b04fb5', '#e2b13c', '#c73a6b'], upr: 0.72, low: 0.35 })), ...spot(90, onReef({ s: [0.6, 1.5], c: ['#8f5fc0', '#d99a3a', '#c9507a'], k: 13, deep: 34 }))];
  for (let i = 0; i < 26; i++) { const a = 0.45 + (i / 26) * 2.3, sg = i % 2 ? 1 : -1, n = v3(Math.cos(a) * 0.8, Math.sin(a), 0).normalize().multiplyScalar(sg), k = sg > 0 ? 2.5 : 2.1; fans.push({ x: ARCH.x + Math.cos(a) * 8.5 + n.x * k, y: ARCH.y - 10.5 + Math.sin(a) * 15.5 + n.y * k, z: ARCH.z + 5 + Math.sin(a) * 1.5 + (r() - 0.5) * 2.4, s: 0.9 + r() * 1.1, r: r() * 0.7, n, c: pick(['#d6455a', '#e07a2e', '#c73a6b']) }); }
  add('gorgone', fanGeo(), fanMat, fans, 95);

  const softMat = seaMat({ world: SWAY(0.1), frag: `float a; N=grain(t_polype,2.6,.7,a); float bl=smoothstep(.3,.75,vUv.y); gAO=vAux.w; alb=mix(mix(vTint,vec3(1.,.95,.98),.72),vTint*1.08,bl)*(.55+.7*a)*mix(vec3(.6,.4,.6),vec3(1.),gAO); sss=.85; gloss=.2; emi+=alb*.05*uNight;` });
  const SOFT = ['#e8467c', '#f2703a', '#b04fd0', '#f0a03c', '#e03a55'];
  [G.mou0, G.mou1].forEach((g, s) => add('mou', g, softMat, [...spot(230, onWall({ s: [0.6, 1.7], c: SOFT, upr: 0.35, low: 0.3 })), ...spot(60, onReef({ s: [0.4, 1], c: SOFT, k: 41 + s, deep: 34 })), ...near(8, [0.4, 0.9], SOFT)], 68, 10, 26));
  add('fouet', whip(4), seaMat({ world: SWAY(0.2), frag: 'alb=vTint*(.7+.5*texture2D(uNoise,vL.xy*2.).b); sss=.6;' }), spot(170, onWall({ s: [1, 2.6], c: ['#d9c24a', '#c9603a', '#e8e0c0'], upr: 0.1, low: 0.5 })), 75);

  const anem = add('anemone', [anemone(6), anemone(6, true)], seaMat({ world: `{ float k=vAux.y*vAux.y*.11, h=vAux.x*6.28; w.x+=k*(sin(uTime*1.1+h+w.x*2.)+.5*sin(uTime*.55+w.z)); w.z+=k*cos(uTime*.9+h*1.7+w.z*2.); }`, frag: `float t=vUv.y; if(t<0.){ alb=mix(vTint,vec3(.8,.3,.45),.5)*.7; } else { alb=mix(vTint*.55,vTint*1.05,t); alb=mix(alb,mix(vTint,vec3(1.,.95,.9),.45),smoothstep(.62,.95,t)); } sss=.9; gloss=.25; emi+=alb*(.03+.14*uNight)*max(t,0.)*exp(P.y*.03);` }),
    [...near(7, [1.1, 1.6], ['#c9a27a', '#c98aa8'], { upr: 0.8 }), ...spot(46, onReef({ s: [1.1, 1.9], c: ['#c9a27a', '#a8b86a', '#c98aa8', '#8fb8a0'], k: 17, top: -2.6, deep: 50, den: 0.42, spread: 95 }))], 75, 20);

  const inMeadow = (x, z) => ((x - 74) / 41) ** 2 + ((z + 62) / 28) ** 2 + (noise(x * 0.09, z * 0.09) - 0.5) * 1.3;
  const mead = (n, s, c, max = 1) => spot(n, () => { const x = 74 + (r() - 0.5) * 120, z = -62 + (r() - 0.5) * 86, y = height(x, z); if (inMeadow(x, z) > max || y > -1.6 || y < -10) return; return { x, y, z, s: s[0] + r() * (s[1] - s[0]), r: r() * TAU, c: pick(c) }; });
  const grassMat = seaMat({ world: SWAY(0.3), frag: 'float t=vUv.y; alb=mix(vec3(.05,.12,.03),vTint,t); alb=mix(alb,vec3(.42,.36,.18),smoothstep(.88,1.,t)*.7); alb*=.8+.4*texture2D(uNoise,P.xz*.2).r; sss=.85; gloss=.25;' });
  add('herbe', grass(8), grassMat, mead(9500, [0.9, 1.7], ['#4f8a34', '#6fa03f', '#3f7a3a', '#87a84a']), 40);
  const flowers = add('fleur', flower(), seaMat({ world: SWAY(0.12), frag: 'if(vAux.x<.5) alb=vec3(.3,.42,.2); else if(vAux.x<1.5){ alb=mix(vec3(.95,.72,.78),vec3(1.,.96,.94),vUv.y); alb*=.88+.12*sin(vUv.x*26.); } else alb=vec3(1.,.82,.3); sss=.95; emi+=alb*.05*uNight;' }), mead(420, [1, 1.7], ['#fff'], 0.95), 40);

  const clamMat = seaMat({ local: '{ vec3 c=vec3(M[3]); float o=smoothstep(1.6,3.4,distance(uPlayer,c)); float a=vAux.z*(.10+.30*o); float cs=cos(a),sn=sin(a); p=vec3(p.x,p.y*cs-p.z*sn,p.y*sn+p.z*cs); }', frag: `if(vAux.x<.5){ float g=sin(vUv.x*94.)*.5+.5; alb=mix(vec3(.62,.58,.50),vec3(.85,.82,.72),g)*(.6+.5*texture2D(uNoise,vL.xy).g); } else { float n=texture2D(uNoise,vUv*vec2(3.,.8)).b, f=sin(vUv.x*70.+n*9.)*.5+.5; alb=mix(vTint*.25,vTint*1.2,smoothstep(.35,.7,n)); alb=mix(alb,vec3(.9,.95,.7),smoothstep(.72,.8,texture2D(uNoise,vUv*vec2(9.,2.)).a)*.8); alb*=.8+.4*f; gloss=.7; emi+=vTint*.09*(1.-vUv.y); } sss=.5;` });
  const clams = add('benitier', clam(), clamMat, spot(26, onReef({ s: [0.7, 1.5], c: ['#1f6fd9', '#17a08f', '#6a3fd0', '#2f8fe0'], k: 19, top: -2.2, den: 0.3, deep: 60, dy: 0.02 })), 75);

  // Les spirobranches vivent plantés dans les coraux cerveaux.
  const worms = []; for (const q of brains.filter((q, i) => i % 3 === 0 && q.s > 0.5).slice(0, 80)) for (let i = 0; i < 4; i++) { const a = r() * TAU, e = 0.25 + r() * 0.65, n = v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); worms.push({ x: q.x + n.x * q.s * 0.93, y: q.y + n.y * q.s * 0.74, z: q.z + n.z * q.s * 0.93, s: 0.75 + r() * 0.5, n, r: r() * TAU, c: pick(['#e8332e', '#f0b52a', '#2a62e0', '#f2f2ea', '#e0602a', '#8a2fc0']) }); }
  add('spirobranche', treeworm(), seaMat({ local: '{ vec3 c=vec3(M[3]); float o=smoothstep(.9,1.9,distance(uPlayer,c)); p*=vec3(mix(.25,1.,o),mix(.02,1.,o),mix(.25,1.,o)); }', frag: 'if(vAux.x<.5) alb=vec3(.7,.6,.45); else { alb=mix(vTint*.6,vTint,vUv.y); alb=mix(alb,vec3(1.),smoothstep(.75,1.,vUv.y)*.45*(.5+.5*sin(vUv.x*420.))); } sss=.8; gloss=.2; emi+=alb*.06;' }), worms, 34);
  const stars = add('etoile', starfish(), seaMat({ frag: 'alb=vTint*(.7+.5*texture2D(uNoise,vL.xz*3.).a); alb=mix(alb,vTint*1.6,step(.72,texture2D(uNoise,vL.xz*7.).b)*.5); gloss=.15; sss=.3;' }), [...spot(46, () => { const x = (r() - 0.5) * 190, z = edge(x) - 95 + r() * 60, y = height(x, z), n = nrm(x, z); if (y > -2 || n.y < 0.9) return; return { x, y: y + 0.01, z, s: 0.8 + r() * 0.7, r: r() * TAU, n, c: pick(['#2458e0', '#2f6cf0', '#1f4fd0']) }; }), ...spot(26, onReef({ s: [0.7, 1.1], c: ['#2458e0'], k: 23, dy: 0.03 }))], 45);
  add('oursin', urchin(), seaMat({ local: '{ vec3 c=vec3(M[3]); vec3 t=uPlayer-c; float l=length(t); vec3 d=(vec4(t/max(l,.01),0.)*M).xyz; p+=d*vAux.y*.16*smoothstep(5.,1.2,l)/max(length(vec3(M[0])),.1); }', frag: 'alb=vec3(.022,.018,.03); if(vAux.x<.5&&vL.y>.17) alb=mix(alb,vec3(.9,.35,.08),smoothstep(.035,.025,length(vL.xz))); alb+=vec3(.05,.04,.09)*vAux.y; gloss=.5;' }), spot(80, onReef({ s: [0.8, 1.4], c: ['#fff'], k: 29, den: 0.35 })), 50);

  // Colonie d'hétérocongres dans une clairière de sable.
  const EELS = { x: -58, z: -34 }; const eels = [];
  for (let i = 0; i < 900 && eels.length < 260; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 13, x = EELS.x + Math.cos(a) * q * 1.4, z = EELS.z + Math.sin(a) * q, y = height(x, z); if (nrm(x, z).y < 0.93 || y > -2) continue; eels.push({ x, y: y - 0.04, z, s: 1.3 + r() * 0.9, r: 0.6 + (r() - 0.5) * 0.7 }); }
  add('heterocongre', eel(), seaMat({ world: '{ vec3 c=vec3(M[3]); float o=smoothstep(3.2,7.,distance(uPlayer,c)+sin(c.x*7.)*.8); w.y-=(1.-o)*1.15; float t=vAux.y; w.x+=t*t*.13*sin(uTime*1.3+c.x*2.+c.z-t*3.); w.z+=t*t*.10*cos(uTime*1.1+c.z*2.-t*2.); }', frag: 'float s=texture2D(uNoise,vec2(vUv.x*.12,vUv.y*.9)).a; alb=mix(vec3(.88,.86,.78),vec3(.16,.12,.08),smoothstep(.60,.67,s)); float e=length(vec2(vUv.y-.92,(fract(vUv.x*2.)-.5)*.16)); alb=mix(alb,vec3(.02),smoothstep(.022,.016,e)); sss=.4;' }), eels, 55);

  add('venus', venus(), seaMat({ transparent: true, depthWrite: true, frag: 'float a=abs(sin(vUv.x*3.1416*13.+vUv.y*20.)),b=abs(sin(vUv.x*3.1416*13.-vUv.y*20.)),c=abs(sin(vUv.y*60.)); float m=max(max(smoothstep(.86,.97,a),smoothstep(.86,.97,b)),smoothstep(.9,.98,c)); if(m<.12) discard; alb=vec3(.85,.93,1.); al=.35+.65*m; gloss=1.; sss=.9; emi=vec3(.02,.05,.07)*m;' }), deepAt(80, [1, 2.2], ['#fff']), 60);
  add('bambou', G.acropore1, seaMat({ local: '{ vec3 c=vec3(M[3]); vI.x=smoothstep(7.,1.5,distance(uPlayer,c)); vI.y=distance(uPlayer,c); }', frag: 'float j=step(.78,fract(vL.y*9.+vL.x*3.)); alb=mix(vec3(.78,.76,.70),vec3(.05,.04,.04),j); float pl=pow(.5+.5*sin(vL.y*7.-uTime*5.+vL.x*4.),6.); emi=vec3(.04,.42,1.)*(vI.x*pl*2.2+.03); gloss=.3;' }), deepAt(95, [1.4, 3], ['#fff']), 70);

  // Remous de bulles qui sortent du fond.
  const vents = [[-20, edge(-20) - 24], [38, edge(38) - 34], [-70, edge(-70) - 40]].map(([x, z]) => v3(x, height(x, z), z));
  const all = Object.values(P).flat(); ground.rocks.forEach((items, i) => all.push(new Patch(scene, G['roche' + i], ground.rockMat, items, 140, 'roche', [22, 60])));
  return { P, mats, anem, clams, stars, flowers, vents, EELS, meadow: { x: 74, z: -62 }, cull: (p, k = 1, kl = 1) => all.forEach((q) => q.cull(p, k, kl)) };
}
