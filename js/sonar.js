// Le vieux sonar de Mamé : une onde part, les échos reviennent sur le cadran. Flou de loin, net de près.
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, smooth } from './geo.js';
import { U } from './sea.js';

const PORTEE = 120, VITESSE = 70, $ = (i) => document.getElementById(i);
export class Sonar {
  constructor(X) { this.X = X; this.c = $('cadran'); this.g = this.c.getContext('2d'); this.echos = []; this.attente = []; this.t = 0; this.r = -1; this.repos = 0; this.vu = 0; this.o = new THREE.Vector3(); this.taille(); }
  taille() { const k = Math.min(2, devicePixelRatio || 1); this.n = 168; this.c.width = this.c.height = this.n * k; this.g.setTransform(k, 0, 0, k, 0, 0); }
  // cibles : [{ p, genre: 'cri' | 'coquillage', touche() }]
  onde(p, cibles) {
    if (this.repos > 0) return false; const S = this.X.sound; this.repos = 1.5; this.r = 0.01; this.o.copy(p); this.vu = 9;
    if (S.ctx && S.on) { S.tone(1480, 0.75, 0.10, 'sine', S.rev, 1440); S.tone(2220, 0.4, 0.03, 'sine', S.rev, 2160); S.tone(740, 0.5, 0.05, 'sine', S.master, 700); }
    for (const c of cibles) { const d = c.p.distanceTo(p); if (d > (c.genre === 'cri' ? PORTEE : 32)) continue; this.attente.push({ ...c, d, de: p.clone(), quand: this.t + d / VITESSE * 1.25 + (c.genre === 'cri' ? 0.1 : 0) }); }
    return true;
  }
  step(dt, me, montre) {
    this.t += dt; this.repos -= dt; this.vu -= dt; if (this.r > 0) { this.r += dt * VITESSE; if (this.r > PORTEE) this.r = -1; } U.uOnde.value.set(this.o.x, this.o.y, this.o.z, this.r);
    this.attente = this.attente.filter((a) => { if (a.quand > this.t) return true; const cri = a.genre === 'cri', flou = cri ? lerp(0.05, 0.52, smooth(9, 85, a.d)) : 0.06, dx = a.p.x - a.de.x, dz = a.p.z - a.de.z; this.echos.push({ cap: Math.atan2(dx, dz) + (Math.random() - 0.5) * flou * 1.3, d: a.d * (1 + (Math.random() - 0.5) * (cri ? 0.26 : 0.05)), flou, t: this.t, cri }); a.touche?.(a.d); return false; });
    this.echos = this.echos.filter((e) => this.t - e.t < (e.cri ? 5.5 : 4)); const la = montre || this.vu > 0; $('sonar').classList.toggle('la', la); if (la) this.dessine(me);
  }
  dessine(me) {
    const g = this.g, n = this.n, C = n / 2, R = C - 9, ech = (d) => R * Math.pow(clamp(d / PORTEE), 0.62); g.clearRect(0, 0, n, n); g.save(); g.translate(C, C);
    g.beginPath(); g.arc(0, 0, R + 5, 0, 7); g.fillStyle = 'rgba(3,30,40,.80)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(241,251,248,.55)'; g.stroke();
    g.lineWidth = 1; g.strokeStyle = 'rgba(241,251,248,.20)'; for (const d of [15, 45, 90]) { g.beginPath(); g.arc(0, 0, ech(d), 0, 7); g.stroke(); }
    // le devant du plongeur est en haut ; un petit cône rappelle ce qu'il voit
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62); g.closePath(); g.fillStyle = 'rgba(241,251,248,.07)'; g.fill();
    g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2.4); g.lineTo(-5, 5); g.closePath(); g.fillStyle = '#f1fbf8'; g.fill();
    if (this.r > 0) { g.beginPath(); g.arc(0, 0, ech(this.r), 0, 7); g.lineWidth = 2.5; g.strokeStyle = `rgba(120,232,240,${0.9 * (1 - this.r / PORTEE)})`; g.stroke(); }
    for (const e of this.echos) { const age = this.t - e.t, a = Math.max(0, 1 - age / (e.cri ? 5.5 : 4)), an = -(e.cap - me.yaw) + Math.PI / 2, r = ech(e.d); // cap mesuré comme atan2(x, z), le regard vise -z
      if (e.cri) { const l = e.flou * 0.75 + 0.10; g.lineCap = 'round'; for (const [w, o] of [[15, 0.18], [9, 0.35], [4, 1]]) { g.beginPath(); g.arc(0, 0, r, an - l, an + l); g.lineWidth = w; g.strokeStyle = `rgba(255,96,68,${a * o})`; g.stroke(); } if (age < 0.5) { g.beginPath(); g.arc(Math.cos(an) * r, Math.sin(an) * r, 6 + age * 46, 0, 7); g.lineWidth = 2; g.strokeStyle = `rgba(255,140,110,${(0.5 - age) * 1.6})`; g.stroke(); } }
      else { g.beginPath(); g.arc(Math.cos(an) * r, Math.sin(an) * r, 3, 0, 7); g.fillStyle = `rgba(255,224,160,${a})`; g.fill(); } }
    g.restore();
  }
}
