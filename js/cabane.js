// L'île habitée : la cabane de Mamé, son ponton, les noix de coco. Et de quoi marcher dessus.
import * as THREE from '../lib/three.module.min.js';
import { Build, lerp, noise, pack, rng, smooth } from './geo.js';
import { HP, LP, NB, peint, police } from './pages.js';
import { U, seaMat } from './sea.js';
import { CLAIRIERE, height } from './terrain.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const X0 = CLAIRIERE.x, Z0 = CLAIRIERE.z - 1, Y0 = CLAIRIERE.y + 0.72; // centre et plancher de la cabane
export const PONT = { x0: -44.75, x1: -43.25, z0: -139.6, z1: -128.4, y: 0.66 };
const w = (x, y, z) => V(X0 + x, Y0 + y, Z0 + z);
export const LIEUX = { carnet: w(-1.42, 0.95, 1.3), lit: w(-1.5, 0.6, -0.7), jarre: w(1.78, 0.75, 2.95), foyer: w(1.6, 0.95, -1.35), porte: w(0.75, 1.2, 1.9), reveil: w(-0.55, 1.62, -0.45), lampe: w(-0.95, 1.98, 0.35), amarre: V(-42.35, 0, -132.6), centre: w(0, 0, 0) };
export const PALMIERS = [], FOUGERES = []; // remplis par decor.js

/* ---------- marcher ---------- */
// Hauteur du sol sous un marcheur dont les pieds sont à « pied » : terrain, plancher, marches, ponton.
export function sol(x, z, pied = 99) {
  let y = height(x, z); const a = x - X0, c = z - Z0, monte = (h) => { if (h <= pied + 0.55 && h > y) y = h; };
  if (Math.abs(a) < 2.45 && c > -2.05 && c < 3.8) monte(Y0);
  if (a > 0.1 && a < 1.45 && c >= 3.75 && c < 5.2) monte(Y0 - (Math.floor((c - 3.8) / 0.36) + 1) * 0.18);
  if (x > PONT.x0 && x < PONT.x1 && z > PONT.z0 && z < PONT.z1) monte(PONT.y);
  return y;
}
// Murs et meubles en coordonnées de la cabane : [x0, x1, z0, z1, haut]
const MURS = [
  [-2.38, -2.22, -1.98, 1.98, 2.4], [2.22, 2.38, -1.98, 1.98, 2.4], [-2.38, 2.38, -2.05, -1.9, 2.4], [-2.38, 0.22, 1.86, 1.98, 2.4], [1.3, 2.38, 1.86, 1.98, 2.4],
  [-2.2, -0.98, -1.88, 0.32, 0.6], [-2.2, -0.72, 0.98, 1.84, 0.9], [1.0, 2.2, -1.88, -0.98, 1.0], [1.45, 2.12, 2.6, 3.3, 1.0],
  [-2.45, -2.3, 1.98, 3.75, 0.9], [2.3, 2.45, 1.98, 3.75, 0.9], [-2.4, 0.1, 3.62, 3.76, 0.9], [1.45, 2.4, 3.62, 3.76, 0.9],
];
export function pousse(p, pied, R = 0.27) {
  const a = p.x - X0, c = p.z - Z0;
  if (Math.abs(a) < 4 && Math.abs(c) < 6) for (const [x0, x1, z0, z1, h] of MURS) {
    if (pied > Y0 + h || pied < Y0 - 0.45) continue; const A = p.x - X0, C = p.z - Z0, nx = Math.min(x1, Math.max(x0, A)), nz = Math.min(z1, Math.max(z0, C)); let dx = A - nx, dz = C - nz, d = Math.hypot(dx, dz);
    if (d > R) continue; if (d > 1e-4) { p.x += dx / d * (R - d); p.z += dz / d * (R - d); } else { const e = [A - x0, x1 - A, C - z0, z1 - C], i = e.indexOf(Math.min(...e)); if (i < 2) p.x = X0 + (i ? x1 + R : x0 - R); else p.z = Z0 + (i === 3 ? z1 + R : z0 - R); }
  }
  for (const q of PALMIERS) { const dx = p.x - q[0], dz = p.z - q[2]; if (Math.abs(dx) > 1 || Math.abs(dz) > 1) continue; const d = Math.hypot(dx, dz), r = R + 0.24; if (d < r && d > 1e-4) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); } }
  if (pied < Y0 - 0.45 && Math.abs(p.x - X0) < 2.7 && p.z - Z0 > -2.3 && p.z - Z0 < 4.0) { const A = p.x - X0, C = p.z - Z0; if (!(A > 0.1 && A < 1.45 && C > 3.4)) { const e = [A + 2.7, 2.7 - A, C + 2.3, 4.0 - C], i = e.indexOf(Math.min(...e)); if (i === 0) p.x = X0 - 2.7; else if (i === 1) p.x = X0 + 2.7; else if (i === 2) p.z = Z0 - 2.3; else p.z = Z0 + 4.0; } }
}
export const dedans = (p) => Math.abs(p.x - X0) < 2.3 && Math.abs(p.z - Z0) < 1.95 && p.y > Y0 - 0.2 && p.y < Y0 + 3;

/* ---------- les dessins de Mamé : une planche peinte une fois, posée sur les murs et la table ---------- */
let _planche = null;
export const planche = () => (_planche ??= peinture());
function peinture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), r = rng(5); g.fillStyle = '#f2ead6'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,110,60,${r() * 0.05})`; g.beginPath(); g.arc(r() * 1024, r() * 1024, 4 + r() * 40, 0, 7); g.fill(); }
  g.lineCap = g.lineJoin = 'round'; const trait = (pts, l = 5, col = '#24425a', ferme) => { g.strokeStyle = col; g.lineWidth = l; g.beginPath(); pts.forEach((p, i) => { if (!i) g.moveTo(...p); else { const a = pts[i - 1]; g.quadraticCurveTo(a[0], a[1], (a[0] + p[0]) / 2, (a[1] + p[1]) / 2); } }); g.lineTo(...pts.at(-1)); if (ferme) g.closePath(); g.stroke(); };
  const lignes = (x, y, l, n, col = '#24425a') => { for (let k = 0; k < n; k++) { const pts = []; let q = x; const fin = x + l * (k === n - 1 ? 0.55 : 0.85 + r() * 0.15); while (q < fin) { pts.push([q, y + k * 30 + (r() - 0.5) * 13]); q += 7 + r() * 8; } trait(pts, 2.6, col); } };
  // 1 : la queue de Lune (haut gauche)
  trait([[256, 400], [246, 330], [226, 272], [170, 226], [84, 190], [62, 198], [96, 240], [168, 262], [236, 250], [256, 226], [276, 250], [344, 262], [416, 240], [450, 198], [428, 190], [342, 226], [286, 272], [266, 330], [256, 400]], 7); for (let i = 0; i < 26; i++) { const x = 150 + r() * 212; trait([[x, 420 + r() * 18], [x + 22, 426 + r() * 16], [x + 48, 420 + r() * 18]], 3, '#4c86a0'); } lignes(150, 466, 210, 1);
  // 2 : un poisson-ange (haut droite)
  trait([[600, 250], [650, 190], [740, 150], [840, 176], [900, 240], [968, 190], [960, 252], [972, 318], [900, 268], [840, 336], [740, 356], [650, 312], [600, 250]], 6, '#a5402e'); g.fillStyle = '#24425a'; g.beginPath(); g.arc(664, 238, 9, 0, 7); g.fill(); for (const x of [720, 770, 820]) trait([[x, 170], [x + 22, 250], [x, 334]], 5, '#d08a2c'); lignes(640, 410, 280, 2);
  // 3 : quatre notes (bas gauche)
  for (let i = 0; i < 5; i++) trait([[70, 640 + i * 30], [440, 640 + i * 30]], 2, '#7d9aa6'); [[120, 760], [210, 715], [300, 655], [390, 690]].forEach(([x, y]) => { g.save(); g.translate(x, y); g.rotate(-0.35); g.fillStyle = '#a5402e'; g.beginPath(); g.ellipse(0, 0, 20, 14, 0, 0, 7); g.fill(); g.restore(); trait([[x + 18, y - 4], [x + 18, y - 84]], 4, '#a5402e'); }); lignes(100, 850, 300, 3);
  // 4 : la page ouverte du carnet (bas droite) : des mots, et un dessin arrêté au milieu
  lignes(560, 590, 400, 5); trait([[600, 900], [640, 850], [720, 816], [810, 822], [880, 850]], 5); trait([[600, 900], [660, 930], [740, 936]], 5); g.fillStyle = '#24425a'; g.beginPath(); g.arc(660, 872, 6, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t;
}

// La dernière double page, telle que Mamé l'a laissée.
function ouvert() { const c = document.createElement('canvas'), k = 0.6; c.width = 2 * LP * k | 0; c.height = HP * k | 0; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; const va = () => { for (const i of [0, 1]) { g.setTransform(k, 0, 0, k, i * LP * k, 0); peint(g, NB - 2 + i, { vus: [], virgule: 0 }); } t.needsUpdate = true; }; va(); police().then(va); return t; }

/* ---------- construction ---------- */
// Boîte à faces plates. aux.x choisit la matière, aux.w assombrit (coins, dessous) ; aux.z reçoit les dimensions de la face.
export function boite(b, x, y, z, sx, sy, sz, aux = [], ry = 0, rx = 0, rz = 0) {
  const e = new THREE.Euler(rx, ry, rz, 'YXZ'), q = V(0, 0, 0); const T = V(sx, sy, sz), face = (o, u, v) => { const ax = [...aux]; ax[1] ??= 0; ax[2] = pack(Math.abs(u.dot(T)), Math.abs(v.dot(T))); ax[3] ??= 1; b.grid(1, 1, (s, t) => { q.set(0, 0, 0).addScaledVector(o, 1).addScaledVector(u, s * 2 - 1).addScaledVector(v, t * 2 - 1); q.set(q.x * sx / 2, q.y * sy / 2, q.z * sz / 2).applyEuler(e); return [x + q.x, y + q.y, z + q.z, s, t, ...ax]; }); };
  const A = V(1, 0, 0), B = V(0, 1, 0), C = V(0, 0, 1), n = (v) => v.clone().negate(); face(A, B, C); face(n(A), C, B); face(B, C, A); face(n(B), A, C); face(C, A, B); face(n(C), B, A); return b;
}
const tourne = (b, prof, x, y, z, n, aux) => b.grid(n, (prof.length - 1) * 3, (u, v) => { const k = v * (prof.length - 1), i = Math.min(prof.length - 2, k | 0), f = k - i, a = u * TAU, r = lerp(prof[i][0], prof[i + 1][0], f); return [x + Math.cos(a) * r, y + lerp(prof[i][1], prof[i + 1][1], f), z + Math.sin(a) * r, u, v, ...aux]; });

export function cabane(scene) {
  const r = rng(44), P = new Build(), R = new Build(true), G = -0.72; // P : faces plates, R : formes rondes ; matières : 0 planche, 1 natte tressée, 2 rondin, 3 tissu, 4 terre cuite, 5 pierre, 6 braise, 7 verre de lampe, 8 papier, 9 métal, 10 noix
  // plancher et terrasse, planche par planche
  for (let i = 0; i < 19; i++) { const z = -1.88 + i * 0.3, t = r(); boite(P, (r() - 0.5) * 0.05, -0.035 + (r() - 0.5) * 0.008, z + 0.14, 4.72 + (z > 1.9 ? r() * 0.12 : 0), 0.055, 0.285, [0, t, 0, z < 1.8 ? 0.62 : 0.95]); }
  for (let i = 0; i < 4; i++) boite(P, 0.775, -0.21 - i * 0.18, 3.98 + i * 0.36, 1.3, 0.05, 0.34, [0, r(), 0, 0.95]); for (const x of [0.16, 1.39]) boite(P, x, -0.48, 4.42, 0.05, 0.2, 1.62, [0, r(), 0, 0.8], 0, 0.46);
  // pilotis, poteaux, sablières
  const rond = (a, b, ra, id = 2, ao = 1) => R.tube([a, a.map((v, i) => lerp(v, b[i], 0.5) + (r() - 0.5) * 0.02), b], (t) => ra * (1.06 - t * 0.12), 9, () => [id, r(), 0, ao]);
  for (const x of [-2.28, 0, 2.28]) for (const z of [-1.92, 0, 1.92, 3.66]) { rond([x, G - 0.7, z], [x, -0.06, z], 0.1); }
  for (const x of [-2.3, 2.3]) for (const z of [-1.94, 1.92]) rond([x, -0.05, z], [x, 2.5, z], 0.075); for (const x of [0.16, 1.36]) rond([x, -0.05, 1.93], [x, 2.6, 1.93], 0.06); for (const x of [-2.36, 2.36]) rond([x, -0.05, 3.68], [x, 2.34, 3.68], 0.07);
  rond([-2.75, 2.34, 3.68], [2.75, 2.34, 3.68], 0.06); rond([-2.75, 2.52, 1.93], [2.75, 2.52, 1.93], 0.06, 2, 0.6); rond([-2.75, 2.42, -1.94], [2.75, 2.42, -1.94], 0.06, 2, 0.6); rond([-3.1, 3.86, 0], [3.1, 3.86, 0], 0.075, 2, 0.55);
  for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) { rond([x, 3.88, 0], [x, 2.5, 1.95], 0.045, 2, 0.45); rond([x, 2.5, 1.95], [x, 2.2, 4.15], 0.045, 2, 0.7); rond([x, 3.88, 0], [x, 1.98, -2.72], 0.045, 2, 0.45); }
  // garde-corps de la terrasse
  for (const [a, b] of [[[-2.36, 0.88, 2.0], [-2.36, 0.88, 3.68]], [[2.36, 0.88, 2.0], [2.36, 0.88, 3.68]], [[-2.36, 0.88, 3.68], [0.12, 0.88, 3.68]], [[1.43, 0.88, 3.68], [2.36, 0.88, 3.68]]]) { rond(a, b, 0.042); const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.42)); for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[2], b[2], i / n); rond([x, -0.02, z], [x, 0.9, z], i === 0 || i === n ? 0.04 : 0.022); } }
  // murs : panneaux tressés, avec leurs ouvertures
  const mur = (x, y, z, sx, sy, sz, ao = 0.72) => boite(P, x, y, z, sx, sy, sz, [1, r(), 0, ao]);
  const fen = (axe, c, a0, a1, y0, y1, l0, l1, h) => { const m = (u0, u1, v0, v1) => { if (u1 - u0 < 0.02 || v1 - v0 < 0.02) return; const u = (u0 + u1) / 2, v = (v0 + v1) / 2; axe === 'x' ? mur(c, v, u, 0.05, v1 - v0, u1 - u0) : mur(u, v, c, u1 - u0, v1 - v0, 0.05); }; m(l0, a0, 0, h); m(a1, l1, 0, h); m(a0, a1, 0, y0); m(a0, a1, y1, h);
    for (const [u, v, su, sv] of [[(a0 + a1) / 2, y0, a1 - a0 + 0.12, 0.06], [(a0 + a1) / 2, y1, a1 - a0 + 0.12, 0.06], [a0, (y0 + y1) / 2, 0.06, y1 - y0], [a1, (y0 + y1) / 2, 0.06, y1 - y0]]) axe === 'x' ? boite(P, c, v, u, 0.11, sv, su, [0, r(), 0, 0.85]) : boite(P, u, v, c, su, sv, 0.11, [0, r(), 0, 0.85]); };
  fen('x', -2.3, -0.75, 0.75, 0.95, 1.85, -1.92, 1.92, 2.5); fen('x', 2.3, -0.2, 1.0, 1.0, 1.8, -1.92, 1.92, 2.5); fen('z', -1.95, -0.5, 0.75, 1.05, 1.8, -2.28, 2.28, 2.42); fen('z', 1.93, -1.95, -0.55, 0.98, 1.85, -2.28, 0.13, 2.55); mur(1.83, 1.27, 1.93, 0.9, 2.55, 0.05); mur(0.76, 2.36, 1.93, 1.15, 0.38, 0.05);
  // pignons
  for (const x of [-2.3, 2.3]) P.grid(8, 5, (u, v) => { const z = lerp(-1.95, 1.93, u), top = z > 0 ? lerp(3.84, 2.52, z / 1.93) : lerp(3.84, 2.44, -z / 1.95); return [x, lerp(2.44, Math.max(2.45, top), v), z, u, v, 1, 0.4, pack(3.88, 1.4), 0.6]; });
  // volets relevés
  boite(P, -2.62, 1.66, 0, 0.04, 0.92, 1.5, [1, 0.8, 0, 0.95], 0, 0, 0.8); rond([-2.33, 1.2, 0.5], [-2.93, 1.36, 0.5], 0.015); boite(P, -1.25, 1.68, 2.26, 1.4, 0.88, 0.04, [1, 0.3, 0, 0.9], 0, -0.82); rond([-1.7, 1.2, 1.97], [-1.7, 1.4, 2.54], 0.015);
  // lit : cadre, matelas, couverture, oreiller
  boite(P, -1.6, 0.26, -0.78, 1.16, 0.1, 2.14, [0, 0.4, 0, 0.6]); for (const x of [-2.12, -1.08]) for (const z of [-1.8, 0.24]) boite(P, x, 0.24, z, 0.08, 0.48, 0.08, [0, 0.6, 0, 0.6]); boite(P, -1.6, 0.52, -1.84, 1.16, 0.5, 0.06, [0, 0.2, 0, 0.7]);
  R.grid(14, 20, (u, v) => { const a = (u - 0.5) * 3.3, z = lerp(-1.8, 0.26, v), e = smooth(0, 0.05, v) * smooth(1, 0.95, v); return [-1.6 + Math.sin(a) * 0.56, 0.3 + (0.2 + 0.02 * noise(u * 5, v * 8)) * Math.cos(a) ** 0.5 * e || 0.3, z, u, v, 3, 0.9, 0, 0.8]; });
  R.grid(22, 24, (u, v) => { const s = (u - 0.5) * 2, z = lerp(-1.05, 0.34, v), bord = smooth(0.82, 1.0, Math.abs(s)); return [-1.6 + s * 0.62, 0.545 + 0.02 * noise(u * 7, v * 7) + 0.012 * Math.sin(u * 17 + v * 5) - Math.max(bord * 0.2, smooth(0.93, 1, v) * 0.17), z, u, v, 3, 0, 0, 0.9]; });
  R.grid(16, 12, (u, v) => { const x = (u - 0.5) * 2, z = (v - 0.5) * 2, k = Math.max(0, 1 - Math.abs(x) ** 3.5) ** 0.5 * Math.max(0, 1 - Math.abs(z) ** 3.5) ** 0.5; return [-1.6 + x * 0.36, 0.52 + 0.13 * k, -1.5 + z * 0.2, u, v, 3, 0.8, 0, 0.9]; });
  // table, tabouret, carnet, crayon, coquillages
  boite(P, -1.46, 0.76, 1.42, 1.4, 0.05, 0.82, [0, 0.75, 0, 0.9]); for (const x of [-2.08, -0.84]) for (const z of [1.1, 1.74]) boite(P, x, 0.37, z, 0.06, 0.74, 0.06, [0, 0.5, 0, 0.6]); tourne(R, [[0, 0.46], [0.19, 0.455], [0.2, 0.43], [0.18, 0.4], [0, 0.4]], -1.3, 0, 0.72, 20, [2, 0.5, 0, 0.8]); for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; rond([-1.3 + Math.cos(a) * 0.1, 0.42, 0.72 + Math.sin(a) * 0.1], [-1.3 + Math.cos(a) * 0.2, 0, 0.72 + Math.sin(a) * 0.2], 0.022, 2, 0.7); }
  R.ball(-1.92, 0.81, 1.2, 0.05, 0.035, 0.04, 14, 10, [4, 0.9, 0, 1]); R.ball(-1.98, 0.81, 1.33, 0.035, 0.03, 0.045, 14, 10, [4, 0.7, 0, 1]); R.tube([[-1.1, 0.794, 1.18], [-0.985, 0.794, 1.3], [-0.97, 0.794, 1.316]], (t) => (t > 0.9 ? 0.001 : 0.006), 7, () => [9, 1, 0, 1]);
  // foyer : muret de pierre, marmite, braises, étagère de bocaux
  for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) { const u = i / 9; const L = [[1.05 + u * 1.1, -1.02], [1.05, -1.8 + u * 0.8]]; for (const [x, z] of L) R.ball(x + (r() - 0.5) * 0.03, 0.1 + k * 0.19, z + (r() - 0.5) * 0.03, 0.085 + r() * 0.03, 0.1, 0.085 + r() * 0.03, 9, 7, [5, r(), 0, 0.75]); }
  boite(P, 1.62, 0.32, -1.4, 1.02, 0.56, 0.74, [6, 0, 0, 0.5]); for (let i = 0; i < 6; i++) { const a = i * 1.05; rond([1.6 + Math.cos(a) * 0.3, 0.63, -1.38 + Math.sin(a) * 0.24], [1.6 + Math.cos(a) * 0.05, 0.72, -1.38 + Math.sin(a) * 0.05], 0.03, 6); }
  tourne(R, [[0, 0.72], [0.16, 0.73], [0.24, 0.82], [0.245, 0.95], [0.21, 1.03], [0.23, 1.05], [0.2, 1.05], [0.19, 0.98], [0, 0.97]], 1.6, 0, -1.38, 28, [9, 0, 0, 0.9]); rond([1.72, 0.98, -1.32], [1.98, 1.28, -1.2], 0.012, 2);
  boite(P, 1.66, 1.52, -1.8, 1.1, 0.04, 0.24, [0, 0.35, 0, 0.7]); for (let i = 0; i < 6; i++) { const x = 1.22 + i * 0.175, h = 0.14 + (i % 3) * 0.04; tourne(R, [[0, 0], [0.055, 0], [0.058, h * 0.8], [0.035, h], [0.04, h + 0.02], [0, h + 0.03]], x, 1.54, -1.8, 14, [4, i * 0.17, 0, 0.85]); }
  // jarre d'eau de pluie, sa louche et sa gouttière de bambou
  tourne(R, [[0, 0], [0.17, 0], [0.3, 0.2], [0.34, 0.45], [0.28, 0.7], [0.18, 0.8], [0.21, 0.86], [0.17, 0.86], [0.15, 0.79], [0, 0.76]], 1.78, 0, 2.95, 34, [4, 0.12, 0, 0.95]); R.tube([[2.36, 2.22, 2.6], [2.3, 1.7, 2.8], [2.05, 1.2, 2.93], [1.84, 1.02, 2.95]], () => 0.03, 9, () => [2, 0.9, 0, 1]); rond([1.72, 0.7, 2.9], [1.55, 1.1, 2.82], 0.01, 2);
  // lampe à huile, au milieu de la pièce
  rond([-0.95, 3.2, 0.35], [-0.95, 2.16, 0.35], 0.006, 9, 0.5); tourne(R, [[0, 2.17], [0.05, 2.15], [0.07, 2.1], [0.05, 2.09]], -0.95, 0, 0.35, 16, [9, 0, 0, 0.9]); tourne(R, [[0.05, 2.09], [0.075, 2.0], [0.05, 1.9]], -0.95, 0, 0.35, 18, [7, 0, 0, 1]); tourne(R, [[0.05, 1.9], [0.08, 1.88], [0.075, 1.83], [0, 1.82]], -0.95, 0, 0.35, 16, [9, 0, 0, 0.9]);
  // masque et palmes accrochés, guirlande de coquillages à la porte, régime de noix
  { const O = (n, a, b, x, f = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t); return [x, 1.55 + Math.sign(s) * Math.abs(s) ** 0.7 * b - 0.02 * Math.exp(-c * c * 18) * (s < 0 ? -2 : 0) * f, -0.72 + Math.sign(c) * Math.abs(c) ** 0.7 * a]; });
    R.tube(O(40, 0.115, 0.07, 2.17), () => 0.017, 8, () => [9, 0, 0, 0.9]); R.tube(O(40, 0.10, 0.056, 2.15, 1), () => 0.008, 6, () => [9, 1, 0, 1]); R.grid(12, 6, (u, v) => { const a = u * TAU; return [2.165, 1.55 + Math.sin(a) * 0.058 * v, -0.72 + Math.cos(a) * 0.105 * v, u, v, 11, 0, 0, 1]; }); R.tube([[2.18, 1.56, -0.84], [2.2, 1.68, -0.8], [2.21, 1.74, -0.72], [2.2, 1.68, -0.64], [2.18, 1.56, -0.6]], () => 0.007, 6, () => [9, 0, 0, 0.8]); // masque, pendu par sa sangle
    for (const z of [-0.36, -0.2]) R.grid(6, 14, (u, v) => [2.19 - 0.02 * Math.sin(v * 3), 1.86 - v * 0.62, z + (u - 0.5) * lerp(0.075, 0.17, smooth(0.25, 1, v)) + 0.004 * Math.sin(u * 19), u, v, 9, v < 0.3 ? 0 : 1, 0, 0.9]); } for (let i = 0; i < 15; i++) { const u = i / 14, x = lerp(0.2, 1.32, u), y = 2.2 - 0.24 * Math.sin(u * 3.14); R.ball(x, y, 2.0, 0.026 + r() * 0.012, 0.022, 0.03, 10, 7, [4, 0.6 + r() * 0.4, 0, 1]); }
  for (let i = 0; i < 5; i++) R.ball(-0.35 + (i % 3) * 0.2 + (i > 2 ? 0.1 : 0), 0.1 + (i > 2 ? 0.16 : 0), 2.35, 0.11, 0.105, 0.105, 16, 12, [10, r(), 0, 0.85]);
  // ponton
  for (let z = PONT.z0, i = 0; z < PONT.z1; z += 0.3, i++) boite(P, (PONT.x0 + PONT.x1) / 2 - X0 + (r() - 0.5) * 0.05, PONT.y - 0.03 - Y0 + (r() - 0.5) * 0.01, z + 0.14 - Z0, 1.5 + r() * 0.08, 0.05, 0.27, [0, r(), 0, 1], (r() - 0.5) * 0.02);
  for (let z = PONT.z0 + 0.6, i = 0; z < PONT.z1; z += 2.35, i++) for (const x of [PONT.x0 + 0.05, PONT.x1 - 0.05]) { const g = height(x, z) - 0.6 - Y0, haut = i % 2 ? PONT.y - 0.05 : PONT.y + 0.5; R.tube([[x - X0, g, z - Z0], [x - X0, haut - Y0, z - Z0]], () => 0.075, 10, () => [2, 0.3, 0, 1]); if (i % 2 === 0) R.ball(x - X0, haut - Y0, z - Z0, 0.077, 0.03, 0.077, 10, 6, [2, 0.7, 0, 1]); }
  for (const x of [PONT.x0 + 0.1, PONT.x1 - 0.1]) boite(P, x - X0, PONT.y - 0.12 - Y0, (PONT.z0 + PONT.z1) / 2 - Z0, 0.09, 0.12, PONT.z1 - PONT.z0, [0, 0.1, 0, 0.6]);
  // papiers : trois dessins au mur, le carnet ouvert sur la table
  const papier = (cx, cy, o, du, dv) => P.grid(1, 1, (u, v) => [o[0] + du[0] * (u - 0.5) + dv[0] * (v - 0.5), o[1] + du[1] * (u - 0.5) + dv[1] * (v - 0.5), o[2] + du[2] * (u - 0.5) + dv[2] * (v - 0.5), (cx + u) / 2, (cy + v) / 2, 8, 0, 0, 0.95]);
  papier(0, 0, [-1.35, 1.5, -1.905], [0.42, 0.02, 0], [0.02, -0.42, 0]); papier(1, 0, [1.05, 1.98, -1.905], [0.36, -0.02, 0], [-0.02, -0.36, 0]); papier(0, 1, [-2.265, 2.1, -1.25], [0, 0.02, -0.34], [0, -0.34, -0.02]);
  const flat = plat(P), round = R.build(), tex = planche();
  const matiere = (tex) => seaMat({ uniforms: { tDessin: { value: tex } }, fpars: 'uniform sampler2D tDessin;', frag: `
    float m=floor(vAux.x+.5),n=texture2D(uNoise,vL.xz*.7+vL.y*.4).g,a; gAO=vAux.w; gloss=.08; sss=.15; vec2 d=dims(),q=vUv*d,ha=floor(vec2(vAux.y*251.+.5)),hs=vec2(hash(ha.x*1.3),hash(ha.x*2.9+7.));
    if(m<.5){ vec2 l=d; if(d.y>d.x){ q=q.yx; l=d.yx; } vec3 c=pose(t_planche,t_planche_r,q*vec2(.8,1.7)+hs*9.,1.1,N); alb=c*mix(vec3(1.45,1.22,.98),vec3(1.02,.98,.95),vAux.y)*(.80+.45*n)*1.25;
      vec2 e=min(q,l-q); float us=smoothstep(.0,.014,e.y+(n-.5)*.012); alb*=mix(.42,1.,us); alb=mix(alb,alb*1.5+.03,smoothstep(.030,.012,e.y)*us*.5*n); // bords usés, plus clairs
      if(l.y>.12){ float cl=length(vec2(e.x-.055,min(abs(e.y-.05),9.))); alb=mix(vec3(.06,.05,.045),alb,smoothstep(.0045,.0075,cl)); alb*=mix(.6,1.,smoothstep(.006,.030,cl)); } gloss=.10; }
    else if(m<1.5){ alb=pose(t_tresse,t_tresse_r,(d.y>d.x*1.6?q.yx:q)*2.05+hs,1.5,N)*(.80+.40*n); alb=mix(vec3(dot(alb,vec3(.42,.42,.16)))*vec3(1.30,1.0,.62),alb,.40)*2.25+vec3(.052,.038,.018); sss=.45; gloss=.12; alb*=mix(1.,.72,smoothstep(.45,.0,vL.y)*step(0.,vL.y)*n*1.4); }
    else if(m<2.5){ float cir=max(1.,floor(d.y*2.1+.5)); vec2 z=vec2(vUv.y*d.x,vUv.x);
      if(d.y>.02&&d.y<.30&&d.x>.4){ // bambou : lisse, doré, un nœud tous les trente centimètres
        float k=(z.x+hs.x*.3)/.31,f=abs(fract(k)-.5)*2.,no=smoothstep(.90,.96,f); vec3 c=texture2D(t_planche,vec2(z.x*.3,z.y*.10+hs.y)).rgb; alb=mix(vec3(.40,.29,.12),vec3(.56,.44,.21),hash(floor(k)+hs.y*9.))*(.60+.70*c.r); alb*=1.-.55*smoothstep(.965,.995,f); N=bosse(N,vec2(z.x,z.y*d.y),vec3(1.,.5+.35*no*sign(fract(k)-.5),.5),1.); gloss=.55; }
      else alb=pose(t_planche,t_planche_r,vec2(z.x*.8,z.y*cir*.5+hs.y),1.4,N)*mix(vec3(1.25,1.0,.76),vec3(.95,.88,.80),vAux.y)*(.80+.5*n)*1.12; }
    else if(m<3.5){ if(vAux.y<.5){ vec2 q=vUv*vec2(3.,5.); vec2 c=floor(q),f=fract(q)-.5; float an=atan(f.y,f.x),ra=length(f); float fl=step(ra,.30+.10*cos(an*8.)); float co=step(ra,.10); alb=mod(c.x+c.y,2.)<.5?vec3(.66,.10,.07):vec3(.80,.72,.58); vec3 mo=mod(c.x+c.y,2.)<.5?vec3(.86,.78,.64):vec3(.66,.10,.07); alb=mix(alb,mo,fl); alb=mix(alb,vec3(.86,.55,.12),co); } else alb=vec3(.80,.74,.63); float t=texture2D(uNoise,vL.xz*9.).a; alb*=.82+.3*t; { vec2 w=vL.xz*3.4; vec3 to=texture2D(t_toile_r,w).rgb; N=bosse(N,w,to,1.2); alb*=.55+.5*to.r; } sss=.4; gloss=.02; }
    else if(m<4.5){ N=grain(t_roche,1.1,.22,a); vec3 t1=vAux.y<.2?vec3(.52,.24,.13):vAux.y<.5?vec3(.25,.42,.40):vAux.y<.75?vec3(.70,.50,.30):vec3(.88,.76,.64); alb=t1*(.72+.5*n+.1*a); alb*=.95+.07*sin(vL.y*160.); alb=mix(alb,alb*.75+vec3(.13,.12,.10),smoothstep(.50,.78,n)*.6); gloss=.22; }
    else if(m<5.5){ N=grain(t_roche,1.4,.7,a); alb=mix(vec3(.16,.15,.14),vec3(.44,.41,.37),a*.8+vAux.y*.3)*mix(1.,.45,smoothstep(.3,.7,vL.y)*step(.5,n)); }
    else if(m<6.5){ N=grain(t_roche,1.2,.5,a); alb=vec3(.05,.045,.04)+a*.06; float h=step(.59,vL.y)*smoothstep(.36,.08,length(vL.xz-vec2(1.6,-1.38))); emi=h*mix(vec3(.9,.10,.01),vec3(3.6,1.25,.22),pow(a,2.))*(.75+.35*sin(uTime*5.+a*20.)*sin(uTime*3.1+n*9.)); }
    else if(m<7.5){ float f=.9+.1*sin(uTime*7.)*sin(uTime*4.3); alb=vec3(.3,.2,.1); emi=vec3(3.6,1.9,.62)*f*(.25+.75*uFeux[3].w)*(1.-.55*abs(vUv.y-.5)*2.); }
    else if(m<8.5){ alb=texture2D(tDessin,vUv).rgb; alb*=alb; sss=.6; gloss=0.; }
    else if(m<9.5){ if(vAux.y>.5){ alb=vec3(.75,.16,.08); gloss=.9; } else { vec3 c=pose3(t_metal,t_metal_r,2.6,1.2,N); alb=mix(vec3(dot(c,vec3(.4,.4,.2)))*.34,c*.30,.35)+.012; gloss=1.1; } }
    else if(m>10.5){ alb=vec3(.10,.20,.24); gloss=3.; emi=uSkyHor*.10; }
    else { alb=pose3(t_planche,t_planche_r,3.4,1.2,N)*vec3(.95,.62,.36); }` });
  const mat = matiere(tex);
  for (const g of [flat, round]) { const m = new THREE.Mesh(g, mat); m.position.set(X0, Y0, Z0); m.frustumCulled = false; m.userData.carte = 2; scene.add(m); }
  // le carnet : un objet à part, il disparaît quand on le prend
  const c = new Build(); for (const s of [-1, 1]) c.grid(10, 1, (u, v) => { const x = u * 0.17, y = 0.014 * Math.sin(u * 3.0) + 0.006; return [s * x, y, (v - 0.5) * 0.25, 0.5 + s * u * 0.5, v, 8, 0, 0, 1]; }); boite(c, 0, -0.002, 0, 0.37, 0.008, 0.27, [9, 1, 0, 1]);
  const carnet = new THREE.Mesh(plat(c), matiere(ouvert())); carnet.position.set(X0 - 1.42, Y0 + 0.79, Z0 + 1.32); carnet.rotation.y = 0.14; scene.add(carnet);
  scene.add(toit()); U.uFeux.value[3].set(LIEUX.lampe.x, LIEUX.lampe.y, LIEUX.lampe.z, 0.5); plage(scene);
  return { carnet, noix: noix(scene) };
}
// Normales par face : les arêtes restent vives.
function plat(b) { const g = new THREE.BufferGeometry(), P = b.p, N = new Float32Array(P.length), I = b.i, a = V(0, 0, 0), c = V(0, 0, 0), d = V(0, 0, 0); for (let i = 0; i < I.length; i += 3) { const [p, q, s] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]; a.set(P[q] - P[p], P[q + 1] - P[p + 1], P[q + 2] - P[p + 2]); c.set(P[s] - P[p], P[s + 1] - P[p + 1], P[s + 2] - P[p + 2]); d.crossVectors(a, c); for (const k of [p, q, s]) { N[k] += d.x; N[k + 1] += d.y; N[k + 2] += d.z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('aux', new THREE.Float32BufferAttribute(b.a, 4)); g.setIndex(I); return g; }

// Toit de palmes : des rangs qui se chevauchent, au bord effiloché.
function toit() {
  const b = new Build(), r = rng(9), rang = (y0, z0, y1, z1, k, n, ep) => { for (let i = 0; i < n; i++) { const a = i / n, c = Math.min(1, (i + 1.75) / n + 0.02), s = Math.sign(z1 - z0 || 1); b.grid(44, 4, (u, v) => { const t = lerp(a, c, v), x = lerp(-3.05, 3.05, u) + (r() - 0.5) * 0.03, l = 0.05 + (1 - v) * 0.02 + ep; return [x, lerp(y0, y1, t) + l + 0.045 * noise(u * 26 + i * 7, v * 2) - v * v * 0.05 + 0.03 * (n - i) / n, lerp(z0, z1, t) + s * v * 0.05, u, v, i / n, r(), k, 1]; }); } };
  rang(3.95, 0, 2.55, 1.98, 0, 7, 0.02); rang(2.56, 1.9, 2.12, 4.3, 0, 6, 0); rang(3.95, 0, 1.92, -2.85, 1, 9, 0.02);
  b.tube([-3.1, -1.5, 0, 1.5, 3.1].map((x) => [x, 4.02, 0]), () => 0.16, 12, () => [0.9, 0.5, 2, 1]);
  const coupe = 'if(vAux.z<1.5&&vUv.y>.62&&texture2D(uNoise,vec2(vUv.x*9.+vAux.x*3.,.3)).a*.75+hash(floor(vUv.x*420.)+vAux.x*31.)*.35>1.62-vUv.y*1.02) discard;';
  const m = new THREE.Mesh(b.build(), seaMat({ cut: coupe, frag: `${coupe} vec2 q=vAux.z>1.5?vec2(vUv.y*5.,vUv.x*1.1):vec2(vUv.x*5.2+vAux.x*3.7,vUv.y*.30+floor(vAux.x*9.+.5)*.111+vAux.x*.02); float g=texture2D(uNoise,vL.xz*.3).r; alb=pose(t_chaume,t_chaume_r,q,1.6,N)*1.35; alb=mix(alb,alb*vec3(.62,.72,.46),smoothstep(.48,.72,g)*.6); alb=mix(alb,vec3(dot(alb,vec3(.4,.4,.2)))*vec3(1.05,1.03,1.),.30); alb*=mix(.62,1.12,vUv.y); if(!gl_FrontFacing||N.y<0.) alb*=.7; gloss=.06; sss=.35;` }));
  m.position.set(X0, Y0, Z0); m.frustumCulled = false; return m;
}

// Autour : touffes d'herbe, bois flotté, galets, coquilles ; tout ce qu'on voit quand on a les pieds dans le sable.
function plage(scene) {
  const r = rng(303), o = new THREE.Object3D(), pose = (geo, mat, L, carte) => { const m = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.set(q[5] || 0, q[3], q[6] || 0); o.scale.setScalar(q[4]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; m.userData.carte = carte; scene.add(m); return m; };
  const libre = (x, z) => !(Math.abs(x - X0) < 3.1 && z - Z0 > -2.6 && z - Z0 < 4.3) && !(Math.abs(x - X0 - lerp(0.8, -2, smooth(4, 13, z - Z0))) < 0.9 && z - Z0 > 3 && z < PONT.z0 + 1) && !(x > PONT.x0 - 0.3 && x < PONT.x1 + 0.3 && z > PONT.z0 - 0.5);
  const h = new Build(); for (let i = 0; i < 15; i++) { const a = r() * TAU, e = 0.35 + r() * 0.85, L = 0.28 + r() * 0.34, d = r() * 0.08; h.grid(1, 4, (u, v) => { const s = (u - 0.5) * 0.024 * (1 - v * 0.95), q = d + v * L * Math.cos(e) * (0.4 + v * 0.6); return [Math.cos(a) * q - Math.sin(a) * s, v * L * Math.sin(e) * (1 - v * 0.18), Math.sin(a) * q + Math.cos(a) * s, u, v, 0, v]; }); }
  const L = []; for (let i = 0; i < 26000 && L.length < 1500; i++) { const pres = i % 3, x = pres ? X0 + (r() - 0.5) * 34 : -38 + (r() - 0.5) * 100, z = pres ? Z0 + (r() - 0.45) * 24 : -168 + (r() - 0.5) * 66, y = height(x, z); if (y < 1.7 + (noise(x * 0.4, z * 0.4) - 0.5) * 2.2 || !libre(x, z)) continue; L.push([x, y - 0.02, z, r() * 6, 0.75 + r() * 1.1]); }
  pose(h.build(), seaMat({ local: 'p.xz+=vAux.y*vAux.y*.06*vec2(sin(uTime*1.9+M[3].x*.6+M[3].z*.3),cos(uTime*1.5+M[3].z*.5));', frag: 'alb=mix(vec3(.10,.16,.03),vec3(.42,.52,.14),vUv.y*(.55+.6*texture2D(uNoise,P.xz*.17).g)); alb=mix(alb,vec3(.62,.54,.28),step(.66,hash(floor(P.x*3.)+floor(P.z*3.)*7.))*vUv.y*.7); N=normalize(mix(N,vec3(0.,1.,0.),.65)); sss=.9; gloss=.1; gAO=.55+.45*vUv.y;' }), L, 0);
  const g = new Build(); g.ball(0, 0, 0, 0.5, 0.32, 0.42, 14, 10); g.each(0, (x, y, z) => { const n = 1 + (noise(x * 3 + 5, z * 3 + y * 2) - 0.5) * 0.5; return [x * n, y * n, z * n]; }); const Q = [], C = []; for (let i = 0; i < 9000 && Q.length < 170; i++) { const x = -38 + (r() - 0.5) * 86, z = -150 + (r() - 0.5) * 40, y = height(x, z); if (y < -0.9 || y > 2.6 || !libre(x, z)) continue; Q.push([x, y, z, r() * 6, 0.12 + r() ** 5 * 1.5]); } for (let i = 0; i < 9000 && C.length < 130; i++) { const x = X0 + (r() - 0.5) * 46, z = -140 + (r() - 0.5) * 12, y = height(x, z); if (y < 0.1 || y > 1.6 || !libre(x, z)) continue; C.push([x, y + 0.01, z, r() * 6, 0.06 + r() * 0.06]); }
  pose(g.build(), seaMat({ frag: 'float a; N=grain(t_roche,1.1,.8,a); alb=mix(vec3(.20,.18,.16),vec3(.56,.51,.44),a*.8+.3*texture2D(uNoise,P.xz*.3).r)*mix(.6,1.,smoothstep(-.1,.6,P.y)); gloss=mix(.5,.08,smoothstep(.0,.5,P.y));' }), Q, 2);
  const c = new Build(); c.grid(14, 8, (u, v) => { const a = (u - 0.5) * 2.6, k = v * (0.92 + 0.08 * Math.cos(u * 56)); return [Math.sin(a) * k, 0.42 * Math.sin(v * 2.2) * (0.9 + 0.1 * Math.cos(u * 56)), Math.cos(a) * k - 0.2, u, v]; }); pose(c.build(), seaMat({ frag: 'alb=mix(vec3(.93,.84,.74),vec3(.86,.52,.40),smoothstep(.2,.9,.5+.5*sin(vUv.y*16.+M_*0.))*hash(floor(P.x*2.)+floor(P.z*2.)*5.)); gloss=.4;'.replace('+M_*0.', '') }), C, 0);
  const t = new Build(); t.tube([[-1.3, 0.05, 0], [-1.27, 0.052, 0.004], [-1.15, 0.065, 0.02], [-0.6, 0.13, 0.12], [0.1, 0.1, 0.02], [0.8, 0.16, -0.16], [1.4, 0.3, -0.1]], (k) => (0.12 - k * 0.07) * Math.min(1, Math.sqrt(k * 9 + 0.004), Math.sqrt((1 - k) * 9 + 0.004)), 10); t.tube([[0.1, 0.1, 0.02], [0.4, 0.36, 0.24], [0.75, 0.5, 0.3]], (k) => 0.05 - k * 0.046, 8); const D = []; for (let i = 0; i < 4000 && D.length < 13; i++) { const x = -38 + (r() - 0.5) * 74, z = -142 + (r() - 0.5) * 14, y = height(x, z); if (y < 0.25 || y > 1.3 || !libre(x, z) || D.some((q) => Math.hypot(q[0] - x, q[2] - z) < 5)) continue; D.push([x, y, z, r() * 6, 0.7 + r() * 0.8]); }
  pose(t.build(), seaMat({ frag: 'float a; N=grain(t_bois,.7,.9,a); alb=mix(vec3(.30,.26,.21),vec3(.72,.66,.57),a); gloss=.05;' }), D, 2);
}

/* ---------- noix de coco : elles tombent la nuit ---------- */
function noix(scene) {
  const r = rng(61), L = []; for (const q of [...PALMIERS].sort((a, b) => Math.hypot(a[0] - X0, a[2] - Z0) - Math.hypot(b[0] - X0, b[2] - Z0))) { if (L.length >= 14) break; for (let k = 0; k < 14; k++) { const a = r() * TAU, d = 0.8 + r() * 2.4, x = q[0] + Math.cos(a) * d, z = q[2] + Math.sin(a) * d, y = height(x, z); if (y < 0.5 || FOUGERES.some((f) => Math.hypot(f[0] - x, f[2] - z) < 2.3)) continue; if (Math.abs(x - X0) < 3.2 && z - Z0 > -2.8 && z - Z0 < 5.5) continue; L.push(V(x, y + 0.08, z)); break; } }
  const b = new Build(); b.ball(0, 0, 0, 0.13, 0.12, 0.12, 20, 14); const m = new THREE.InstancedMesh(b.build(), seaMat({ frag: 'float a; N=grain(t_bois,2.6,.7,a); alb=mix(vec3(.15,.085,.04),vec3(.46,.31,.16),a); gloss=.1; float e=min(length(vL.xy-vec2(.03,.03)),length(vL.xy-vec2(-.03,.035))); if(vL.z>.09) alb*=smoothstep(.006,.014,e);' }), Math.max(1, L.length)); m.frustumCulled = false; m.userData.carte = 0; scene.add(m); const o = new THREE.Object3D();
  return { L, montre(pris) { L.forEach((p, i) => { o.position.copy(p); o.rotation.set(i * 1.3, i * 2.1, 0); o.scale.setScalar(pris.includes(i) ? 0 : 1.15); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; } };
}
