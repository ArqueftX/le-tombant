// Le mode Kraken : une nuit sur la pirogue, l'orage, et ce qui vit dessous. Une suite de scènes, chacune avec ses rendez-vous.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, smooth } from './geo.js';
import { MINI, U, seaMat, waveHeight } from './sea.js';
import { Orage } from './orage.js';
import { Bete } from './bete.js';
import { LIEUX } from './cabane.js';
import { NOTES } from './histoire.js';

const $ = (i) => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, alea = (a, b) => a + Math.random() * (b - a);
// Tout le texte du mode, facile à retoucher.
const MOTS = {
  lieu: 'Au large, la nuit', debut: 'Il est tard. La lampe de la cabane est encore allumée.', dessous: 'Quelque chose passe sous la coque.', silence: 'Plus un bruit.',
  vent: 'Le vent se lève d’un coup.', perdue: 'On ne voit plus l’île.', bouge: 'Là-bas. Ça a bougé.', rien: 'Il n’y a plus rien.', choc: 'La pirogue s’arrête net.',
  derriere: 'Derrière toi.', plus: 'Il y en a d’autres.', oeil: 'Il te regarde.', parti: 'Plus rien. Juste la pluie.', lampe: 'La lampe s’éteint.', siffle: 'Mamé disait : quand tu as peur en mer, siffle.',
  reponse: 'Quatre notes, de très loin. On te répond.', aube: 'Le jour se lève. Trois souffles, tout près.', matin: 'Le matin', perdu: 'La mer s’est refermée.',
};
const BUT = { cabane: 'Rentre à la cabane', cap: 'Tiens le cap', lampe: 'Allume ta lampe', bras: 'Fais-le lâcher avec ta lampe', oeil: 'Vise l’œil', siffle: 'Siffle' };
const LOIN = V(-14, 0, 740), ICI = V(-14, 0, 205); // on part de très loin : même à pleine voile, l'orage arrive bien avant l'île

export class Kraken {
  constructor(X) { // X : scene, sea, sound, P, J, me, D, A, avis, tip, place, heure(i), monter(), calm, doigt, torche(v), fin(victoire)
    Object.assign(this, X); this.actif = false; this.o = new Orage({ scene: X.scene, sea: X.sea, sound: X.sound, calm: X.calm }); this.bete = new Bete(X.scene); this.noir = 0; this.alerte = 0; this.sec = 0; this.muet = 1; this.peur = 0; this.fanal(X.scene); this.t = 0;
  }
  fanal(scene) { const b = new Build(); b.ball(0, 0, 0, 0.055, 0.075, 0.055, 12, 10, [1]); for (const y of [0.10, -0.095]) b.grid(12, 3, (u, v) => { const a = u * TAU, r = [0, 0.075, 0.08, 0.05][Math.round(v * 3)]; return [Math.cos(a) * r, y + [0.05, 0.02, 0, -0.01][Math.round(v * 3)] * Math.sign(y), Math.sin(a) * r, u, v, 0]; }); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.4; b.tube([[Math.cos(a) * 0.068, -0.09, Math.sin(a) * 0.068], [Math.cos(a) * 0.068, 0.1, Math.sin(a) * 0.068]], () => 0.005, 5, () => [0]); } b.tube([[0, 0.14, 0], [0, 0.42, 0]], () => 0.006, 5, () => [0]);
    this.uF = { value: 1 }; const m = (this.lant = new THREE.Mesh(b.build(), seaMat({ uniforms: { uF: this.uF }, fpars: 'uniform float uF;', ombre: false, frag: 'if(vAux.x>.5){ alb=vec3(.1); emi=vec3(5.,2.6,.8)*uF; } else { alb=vec3(.10,.085,.06); gloss=1.; }' }))); m.frustumCulled = false; m.visible = false; scene.add(m); this.feu = 0; this.vfeu = 1; this.tremble = 0;
    this.uL = { value: 1 }; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([LIEUX.lampe.x, LIEUX.lampe.y + 1.5, LIEUX.lampe.z], 3)); const l = (this.lueur = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { k: this.uL, uTime: U.uTime, px: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'uniform float px; void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_PointSize=px; }', fragmentShader: 'precision highp float; uniform float k,uTime; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.58,.22)*(smoothstep(.22,.0,r)*7.+pow(max(1.-r,0.),3.)*.55)*k*(.9+.1*sin(uTime*6.)),0.); }' }))); l.frustumCulled = false; l.renderOrder = 6; l.layers.set(1); l.visible = false; l.userData.ombre = false; scene.add(l); }

  /* ---------- entrée, sortie ---------- */
  commence(ph = 'calme') {
    this.actif = true; document.documentElement.classList.add('kraken'); document.documentElement.classList.remove('kfin', 'kcoque'); this.o.coupe(); this.bete.cache(); this.coque = 100; this.noir = 0; this.vnoir = 0; this.alerte = 0; this.sec = 0; this.muet = 1; this.vmuet = 1; this.peur = 0; this.lampe = true; this.vfeu = this.feu = 1; this.tremble = 0; this.touches = 0; this.file = []; this.fini = false; this.nSif = 0; this.cible = null; this.oeil = V(); this.regard = V(0, 0, -1);
    this.sauveF = U.uFeux.value[0].clone(); const P = this.P, D = ph === 'calme' ? LOIN : ICI; P.place(D.x, D.z, Math.atan2(LIEUX.amarre.x - D.x, LIEUX.amarre.z - D.z) + (ph === 'calme' ? 0.15 : 0)); P.large = ph === 'calme'; P.lever(); this.adieu = 0; this.lueur.visible = ph === 'calme'; this.uL.value = 1; P.saisie = P.penche = P.tire = 0; P.lent = 1; this.heure(2, 1); this.A.whales[0].mesh.visible = false; this.lant.visible = true; this.but(''); $('kfin').hidden = true; this.phase(ph);
    if (ph !== 'calme') { this.o.k = this.o.vise = 1; this.o.gros = 1.7; P.lent = 0.45; P.hisse = P.voile = 0; this.torche(true); }
  }
  quitte() {
    if (!this.actif) return; this.actif = false; document.documentElement.classList.remove('kraken', 'kfin', 'kcoque'); this.o.coupe(); this.o.auto = true; this.bete.cache(); const P = this.P; P.saisie = P.penche = P.tire = 0; P.lent = 1; if (P.large) { P.large = false; P.p.z = Math.min(P.p.z, 200); } this.lueur.visible = false; U.uFeux.value[0].copy(this.sauveF); this.lant.visible = false; this.noir = this.alerte = 0; this.A.whales[0].mesh.visible = true; if (!this.adieu) this.partent(); this.but(''); $('kfin').hidden = true; $('repere').classList.remove('la'); this.muet = 1; this.peur = 0; this.lampe = true;
  }
  // La nuit est passée : on rend la mer, la balade continue.
  termine() { this.fini = true; this.adieu = 26; this.quitte(); }
  partent() { this.adieu = 0; for (const w of this.J.troupe) { w.mesh.visible = false; w.haut = undefined; } }
  // Au chargement : tout montrer une fois, pour que la carte graphique ait déjà préparé la bête et l'orage. Sinon l'image se fige à leur entrée.
  montre(v) { const L = [...this.bete.bras.map((b) => b.mesh), this.bete.tete.g, this.o.eau, this.o.trait, this.lant, this.lueur, ...this.J.troupe.map((w) => w.mesh)]; if (v) { this.vis = L.map((o) => o.visible); for (const o of L) o.visible = true; } else L.forEach((o, i) => { o.visible = this.vis[i]; }); }
  phase(n) { this.ph = n; this.T = 0; this.prog = []; this['v_' + n]?.(); this.prog.sort((a, b) => a[0] - b[0]); }
  a(t, f) { this.prog.push([t, f]); }
  but(t) { $('objTexte').textContent = t; $('objTouche').hidden = true; $('objectif').classList.toggle('vide', !t); }
  dit(t, d = 4.5) { this.avis.dit('dire', t, d); }
  secoue(k) { this.sec = Math.max(this.sec, k); }
  abime(k) { this.coque = Math.max(0, this.coque - k); $('coque').classList.add('touche'); clearTimeout(this.tC); this.tC = setTimeout(() => $('coque').classList.remove('touche'), 260); }
  montreCoque(v) { document.documentElement.classList.toggle('kcoque', v); }
  // Une gerbe d'eau là où quelque chose crève la surface.
  gerbe(x, z, k = 1) { const t = this.temps(), y = waveHeight(x, z, t), n = (MINI ? 34 : 90) * Math.min(1.6, k); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = Math.random() * k * 1.6, s = 1 + Math.random() * 3; this.D.B.add(x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, (0.012 + Math.random() ** 2 * 0.045) * Math.sqrt(k), t + Math.random() * 0.15, 1, Math.cos(a) * s * k, (3 + Math.random() * 5.5) * Math.sqrt(k), Math.sin(a) * s * k); } }
  cote(p) { const m = this.me, d = Math.hypot(p.x - m.p.x, p.z - m.p.z) + 0.1; return clamp(((p.x - m.p.x) * Math.cos(m.yaw) - (p.z - m.p.z) * Math.sin(m.yaw)) / d, -1, 1) * 0.9; }
  get vue() { return Math.atan2(-Math.sin(this.me.yaw), -Math.cos(this.me.yaw)); } // azimut du regard, 0 = +z

  /* ---------- les bras à l'attaque ---------- */
  libre() { return this.bete.bras.find((b) => b.etat === 'cache' && b.q.y < -20 && b.g <= 0 && !b.garde); }
  // Il se dresse puis s'enroule autour de la coque. cote : 1 ou -1, z0 : place le long de la coque.
  lance(genre, cote, z0) { const b = this.libre(); if (!b) return null; b.genre = genre; b.cote = cote; b.z0 = z0; b.chaud = 0; b.ech = 1; b.dans('dresse'); b.net('cache'); b.q.y = -23; b.dans('dresse'); b.vie = 0; b.jailli = false; b.frappe = false; this.placeBras(b); return b; }
  placeBras(b) { const P = this.P, c = P.cap, l = V(c.z, 0, -c.x), R = b.genre === 'frappe' ? 9.2 : 6.4; b.base.copy(P.p).addScaledVector(l, b.cote * R).addScaledVector(c, b.z0 * 1.3 + (b.genre === 'frappe' ? 1.2 : 0)); b.az = Math.atan2(P.p.x + c.x * b.z0 * 1.3 - b.base.x, P.p.z + c.z * b.z0 * 1.3 - b.base.z); }
  menBras(dt, t) {
    let tient = 0, pen = 0; for (const b of this.bete.bras) {
      if (b.garde) { b.step(dt, t, null); b.mesh.visible = this.o.f > 0.02; continue; } if (b.etat === 'cache' && b.q.y < -26 && b.g <= 0) { if (b.mesh.visible && b.u.uLueur.value < 0.01) b.step(dt, t, null); continue; }
      const S = this.sound, x = this.cote(b.base); b.vie = (b.vie || 0) + dt; if (b.g > 0 || b.etat === 'serre' || b.etat === 'dresse' || b.etat === 'arme') this.placeBras(b);
      if (b.sorti && !b.jailli) { b.jailli = true; this.gerbe(b.eau.x, b.eau.z, 1.5); S.splash(0.8); S.ventouse(0.8, x); this.secoue(0.18); }
      if (b.etat === 'dresse' && b.t > (b.genre === 'frappe' ? 1.5 : 1.9)) { if (b.genre === 'frappe') { b.dans('arme'); S.craque(0.5, x); S.voix(95, 140, 1.7, 0.10, S.cote(x), [260, 700]); } else b.dans('serre'); }
      if (b.etat === 'arme' && b.t > this.delai) { b.dans('frappe'); S.puff(500, 0.4, 0.5, 0.7, 'bandpass', 1500); }
      if (b.etat === 'frappe' && b.t > 0.30 && !b.frappe) { b.frappe = true; this.abime(13); this.secoue(1); S.choc(1.2); S.craque(1, x); S.splash(1); this.P.penche += b.cote * -0.2; const p = this.P.p; this.gerbe(p.x - (p.x - b.base.x) * 0.25, p.z - (p.z - b.base.z) * 0.25, 2.2); this.alerte = 0.7; }
      if (b.etat === 'frappe' && b.t > 1.5) { b.genre = 'serre'; b.dans('serre'); }
      if (b.etat === 'serre' && b.g > 0.75) { tient++; pen -= b.cote * 0.085; if (!b.pris) { b.pris = true; S.choc(0.7); S.craque(1, x); S.ventouse(1.2, x); this.secoue(0.55); } if (!this.doux) this.coque = Math.max(0, this.coque - dt * 3.1); if (Math.random() < dt * 0.7) { S.craque(0.6, x); this.secoue(0.16); } if (Math.random() < dt * 0.9) S.ventouse(0.5, x); }
      // la lampe brûle
      if (b.etat !== 'fuit' && b.etat !== 'cache') { const L = this.me.torch > 0.3 && this.lampe ? b.vise(this.oeil, this.regard, t) : 0; b.chaud = clamp(b.chaud + dt * (L > 0.35 ? L / (b.etat === 'arme' ? 1.15 : b.etat === 'dresse' ? 4.5 : 1.6) : -0.22), 0, 1.02); if (L > 0.35 && (b.tG = (b.tG || 0) - dt) < 0) { b.tG = 0.16; const q = b.u.uS.value[8 + (Math.random() * 7 | 0)]; if (S.ctx && S.on) S.puff(5200, 0.16, 0.05 + 0.05 * b.chaud, 0.6, 'highpass', 3600); this.D.B.add(q.x, q.y + 0.2, q.z, 0.03 + Math.random() * 0.05, t, 1, alea(-0.6, 0.6), alea(1, 2.4), alea(-0.6, 0.6)); } if (b.chaud >= 1) this.lache(b); }
      if (b.etat === 'fuit' && b.t > 1.15) { b.dans('cache'); b.pris = false; this.gerbe(b.eau.x, b.eau.z, 1.6); S.splash(0.9); }
      b.step(dt, t, this.P.mesh);
    }
    const P = this.P; P.saisie = Math.max(tient ? 1 : 0, this.tenue || 0); this.pen = lerp(this.pen || 0, clamp(pen, -0.3, 0.3), Math.min(1, dt * 1.6)); P.penche += (this.pen - P.penche) * Math.min(1, dt * 3.5); this.tient = tient;
  }
  lache(b) { const x = this.cote(b.base); b.dans('fuit'); b.chaud = 0; this.sound.crie(1, x); this.secoue(0.35); this.touches++; }
  get dehors() { return this.bete.bras.some((b) => !b.garde && b.etat !== 'cache'); }

  /* ---------- les scènes ---------- */
  v_calme() {
    this.but(BUT.cabane); this.cible = LIEUX.lampe; this.a(1.4, () => this.place(MOTS.lieu)); this.a(5.4, () => this.dit(MOTS.debut, 4.2)); this.a(10.5, () => (!this.doigt || !this.appris('voile')) && this.tip(this.doigt ? 'Pouce gauche : vers le haut pour hisser la voile, sur les côtés pour barrer.' : 'Z hisse la voile, Q et D pour barrer, F pour la lampe.', 6));
    this.a(14, () => { this.pas0 = 0; }); this.a(19, () => this.dit(MOTS.dessous, 4.5)); this.a(16.5, () => { const S = this.sound; if (S.ctx && S.on) { S.tone(41, 7, 0.5, 'sine', S.master, 33); S.voix(48, 34, 5, 0.10, S.rev, [120, 260]); } }); this.a(26, () => { this.vmuet = 0; }); this.a(28, () => this.dit(MOTS.silence, 3)); this.a(32, () => this.phase('leve'));
  }
  p_calme(dt, t) { if (this.pas0 === undefined || this.pas0 < 0) return; if (this.pas0 === 0) this.route = this.P.cap; this.pas0 += dt; const k = this.pas0 / 13, P = this.P, d = this.route, e = clamp(k), p = P.p.clone().addScaledVector(d, lerp(-34, 62, e)).addScaledVector(V(d.z, 0, -d.x), lerp(-10, 3.5, e)); p.y = -9.5; this.bete.passe(p, d, t, e >= 1 ? 0 : smooth(0, 0.18, e) * smooth(1, 0.8, e)); if (e >= 1) this.pas0 = -1; }
  v_leve() {
    const o = this.o; o.vise = 1; o.vite = 0.058; o.auto = false; this.but(BUT.cabane); this.vmuet = 1; this.a(0.4, () => { o.eclair(this.vue + 0.5, 0.35, 1500, false); this.dit(MOTS.vent, 4); }); this.a(7, () => o.eclair(this.vue - 0.9, 0.5, 900, true, this.cam)); this.a(9, () => { this.P.lent = 0.5; o.auto = true; this.peur = 0.35; }); this.a(13, () => { this.cible = null; this.but(BUT.cap); this.dit(MOTS.perdue, 4); }); this.a(20, () => this.phase('ombres'));
  }
  // Trois éclairs. Au premier, des bras au loin. Au deuxième, plus près. Au troisième, rien.
  v_ombres() {
    const o = this.o, B = this.bete.bras; o.auto = false; this.peur = 0.55; const pose = (n, R, e) => { const a = this.vue; for (let i = 0; i < 8; i++) { const b = B[i]; b.garde = i < n; if (i >= n) { b.mesh.visible = false; continue; } const d = a + (i - (n - 1) / 2) * 0.30 + alea(-0.05, 0.05), r = R * alea(0.88, 1.15); b.net(i % 2 ? 'arme' : 'dresse'); b.g = 0; b.ech = e * alea(0.85, 1.15); b.base.set(this.me.p.x + Math.sin(d) * r, 0, this.me.p.z + Math.cos(d) * r); b.az = d + Math.PI + alea(-0.8, 0.8); b.mesh.visible = false; } };
    this.a(2.6, () => { pose(4, 66, 1.7); o.eclair(this.vue + 0.12, 1.15, 420, true, this.cam); }); this.a(4.3, () => { this.dit(MOTS.bouge, 3.5); this.sound.rugit(0.22); }); this.a(9, () => { pose(6, 34, 1.35); o.eclair(this.vue - 0.15, 1.2, 360, false, this.cam); this.secoue(0.15); }); this.a(9.9, () => { for (const b of B) { b.garde = false; b.net('cache'); b.q.y = -27; b.ech = 1; b.mesh.visible = false; U.uRemous.value[b.i].w = 0; } }); this.a(12.2, () => o.eclair(this.vue, 1, 520, true, this.cam)); this.a(13.4, () => this.dit(MOTS.rien, 3)); this.a(17.5, () => this.phase('choc'));
  }
  v_choc() {
    const S = this.sound, P = this.P; this.o.auto = true; this.peur = 0.75; const coup = (k) => { S.choc(1.3 * k); S.craque(k); this.secoue(k); P.tire = -0.75 * k; this.tremble = 1.6; this.gerbe(P.p.x + alea(-2, 2), P.p.z + alea(-2, 2), 1.4 * k); };
    this.a(0, () => { if (P.large) { P.large = false; const x = clamp(P.p.x, -90, 90) - P.p.x, z = ICI.z - P.p.z; P.p.x += x; P.p.z += z; this.me.p.x += x; this.me.p.z += z; P.pose(this.temps()); } this.o.eclair(this.vue + 0.4, 1, 380, true, this.cam); coup(1); this.tenue = 1; P.voile = P.hisse = 0; this.dit(MOTS.choc, 3.2); }); this.a(3.6, () => { if (!this.me.torchOn) { this.but(BUT.lampe); this.tip(this.doigt ? 'La lampe est en haut, à droite.' : 'F allume ta lampe.', 4, { vite: true }); } }); this.a(5.2, () => { coup(0.6); S.ventouse(1); }); this.a(8.4, () => { if (!this.me.torchOn) this.torche(true); this.phase('bras'); });
  }
  v_bras() { this.vague = -1; this.delai = 2.5; this.tPause = 0.6; this.tenue = 0.4; this.montreCoque(true); this.o.auto = true; this.peur = 0.8; this.but(BUT.bras); this.repere_ = 'bras'; this.lampe = true; }
  p_bras(dt) {
    if (this.dehors) { this.tPause = this.vague < 1 ? 2.6 : 2.0; if (this.vague === 0 && this.T > 26 && !this.aide) { this.aide = 1; this.tip('Garde le bras au centre de l’image, lampe allumée.', 5); } return; } if ((this.tPause -= dt) > 0) return; this.vague++; const w = this.vague, dv = Math.sin(this.vue - this.P.yaw) > 0 ? 1 : -1;
    if (w === 0) { this.lance('serre', dv, 1.35); this.plus(1.3, () => this.tip('Braque la lampe dessus et tiens bon. La lumière le brûle.', 6, { vite: true })); }
    else if (w === 1) { this.lance('serre', -dv, -2.75); this.plus(2.2, () => this.dit(MOTS.derriere, 2.6)); }
    else if (w === 2) { this.lance('frappe', dv, -0.55); this.plus(1.1, () => this.lance('serre', -dv, 1.6)); }
    else if (w === 3) { this.dit(MOTS.plus, 2.6); this.lance('frappe', -dv, 2.1); this.plus(1.6, () => this.lance('frappe', dv, -0.6)); this.plus(3.4, () => this.lance('serre', dv, -2.7)); }
    else this.phase('tete');
  }
  v_tete() { this.montreCoque(true); this.coups = 0; this.sousEau = true; this.delai = 2.3; this.but(''); this.peur = 0.9; this.tBras = 9; this.o.auto = false; this.vise0 = this.vue + 0.25; this.a(2.4, () => this.surgit(this.vise0)); this.a(4.9, () => this.dit(MOTS.oeil, 2.2)); this.a(6, () => this.but(BUT.oeil)); }
  surgit(az) { const T = this.bete.tete, p = this.P.p, R = 15.5; T.p.x = p.x + Math.sin(az) * R; T.p.z = p.z + Math.cos(az) * R; T.yaw = az + Math.PI; T.nage = false; T.y = -13.5; T.vy = 1.3; T.r = 0.85; T.ouvre = 0; T.chaud = 0; T.vmal = 0; T.incl = 0; this.sousEau = false; this.tO = -2.5; this.gerbe(T.p.x, T.p.z, 3.2); this.sound.splash(1); this.plus(1.1, () => this.o.eclair(az + 0.2, 1.1, 300, true, this.cam)); this.plus(1.7, () => { this.sound.rugit(1); this.secoue(0.7); }); }
  p_tete(dt, t) {
    const T = this.bete.tete; if (this.sousEau) return; this.tO += dt; this.tenue = 0.85; T.ouvre = this.tO > 0 && this.tO < 6.5 ? 1 : 0; if (this.tO > 9.2) this.tO = 0; if (this.tO > 0 && this.tO < dt * 1.5) this.sound.ventouse(0.7, this.cote(T.p));
    if (T.uO.uOuv.value > 0.45 && T.y > -4 && this.tO > 0.9) { const L = this.me.torch > 0.3 && this.lampe ? T.vise(this.oeil, this.regard) : 0; T.chaud = clamp(T.chaud + dt * (L > 0.35 ? L / 2.3 : -0.25), 0, 1.02); } T.uO.uPup.value += (1 - T.chaud * 0.9 - T.uO.uPup.value) * Math.min(1, dt * 6);
    if (T.chaud >= 1) { this.coups++; T.chaud = 0; T.vmal = 1; T.ouvre = 0; this.sousEau = true; this.sound.rugit(1.1); this.sound.crie(1.3, this.cote(T.p)); this.secoue(0.9); T.incl = -0.35; T.vy = -14; T.r = 1.5; this.gerbe(T.p.x, T.p.z, 3); this.o.eclair(undefined, 0.8, 600, true, this.cam); if (this.coups >= 3) { for (const b of this.bete.bras) if (b.etat !== 'cache') b.dans('fuit'); this.plus(3.2, () => this.phase('noir')); return; } const az = this.vue + [0, 2.3, -2.0][this.coups]; this.plus(3.4, () => this.surgit(az)); this.tBras = 1.5; }
    if ((this.tBras -= dt) < 0) { this.tBras = 7.5 - this.coups; const n = this.bete.bras.filter((b) => b.etat !== 'cache').length; if (n < 2) { const s = Math.random() < 0.5 ? 1 : -1; this.lance(Math.random() < 0.45 ? 'frappe' : 'serre', s, [2.0, -2.7, -0.5][Math.random() * 3 | 0]); } }
  }
  // Le silence, le noir, l'œil tout près. Il ne reste qu'à siffler.
  v_noir() {
    const o = this.o, S = this.sound, T = this.bete.tete, P = this.P; o.auto = false; o.vise = 0.72; this.but(''); this.tenue = 0.9; this.peur = 0.2; this.nSif = 0; this.coque = Math.max(this.coque, 45); this.montreCoque(false); this.doux = true; this.a(1.5, () => this.dit(MOTS.parti, 3.6));
    this.a(7, () => { this.tremble = 2.2; }); this.a(8.6, () => { this.lampe = false; this.torche(false, true); this.vfeu = 0; if (S.ctx && S.on) S.tone(1400, 0.05, 0.05, 'square', S.master, 500); this.dit(MOTS.lampe, 2.6); this.vmuet = 0.25; }); this.a(12.5, () => { if (S.ctx && S.on) { S.voix(40, 33, 4, 0.16, S.rev, [110, 240]); } });
    this.a(14, () => { const az = this.vue, c = P.cap, l = V(c.z, 0, -c.x), s = Math.sin(az) * l.x + Math.cos(az) * l.z > 0 ? 1 : -1, d = V(Math.sin(az), 0, Math.cos(az)).addScaledVector(l, s * 0.9).normalize(); T.nage = false; T.y = -13; T.vy = -3.1; T.r = 1.1; T.vmal = 0; T.chaud = 0; T.incl = 0; T.ouvre = 0; T.p.x = P.p.x + d.x * 8.6; T.p.z = P.p.z + d.z * 8.6; T.yaw = Math.atan2(-d.x, -d.z) + 0.72 * (Math.random() < 0.5 ? 1 : -1); T.uO.uPup.value = 0.55; });
    this.a(18, () => { T.ouvre = 1; S.ventouse(1.2, 0); this.secoue(0.2); }); this.a(19.6, () => { o.eclair(this.vue + 0.6, 0.75, 700, false, this.cam); S.rugit(1.25); this.secoue(0.8); this.peur = 1; this.vmuet = 1; T.vy = -1.6; }); [[21, 1, 1.5], [21.9, -1, -2.6], [22.8, -1, 0.7], [23.7, 1, -0.6], [24.8, -1, 2.1], [25.6, 1, -2.9]].forEach(([q, c, z]) => this.a(q, () => { const b = this.lance('serre', c, z); if (b) b.dans('serre'); }));
    this.a(24.5, () => { this.dit(MOTS.siffle, 5); this.but(BUT.siffle); this.montreCoque(true); this.aSiffler = true; this.tS = 0; });
  }
  p_noir(dt) { if (!this.aSiffler) return; this.tS += dt; this.coque = Math.max(0, this.coque - dt * 1.25); this.P.tire += (clamp(this.tS / 34) * 0.95 - this.P.tire) * Math.min(1, dt); }
  siffle() {
    if (!this.aSiffler || this.tSif > 0) return; this.tSif = 1.1; const S = this.sound, f = NOTES[this.nSif], n = this.nSif++; if (S.ctx && S.on) { S.tone(f * 2, 1.6, 0.16, 'sine', S.rev, f * 2); S.tone(f * 4, 1, 0.025, 'sine', S.rev, f * 4); S.tone(f / 2, 3.4, 0.05 + 0.07 * n, 'sine', S.rev, f / 2, 1.2); S.tone(f, 3.2, 0.015 + 0.02 * n, 'triangle', S.rev, f, 1.2); } this.coque = Math.min(100, this.coque + 6); if (this.nSif >= 4) { this.aSiffler = false; this.plus(1.6, () => this.phase('baleines')); }
  }
  // Elles arrivent par-dessous, et elles sautent.
  v_baleines() {
    const S = this.sound, T = this.bete.tete, W = this.J.troupe, P = this.P, o = this.o; this.but(''); this.montreCoque(false); this.tenue = 1; this.dit(MOTS.reponse, 5); if (S.ctx && S.on) NOTES.forEach((f, k) => { S.tone(f / 2, 2.8, 0.22, 'sine', S.rev, f / 2, 0.3 + k * 0.75); S.tone(f, 2.6, 0.08, 'triangle', S.rev, f, 0.3 + k * 0.75); S.tone(f * 1.5, 2.6, 0.03, 'sine', S.rev, f * 1.5, 0.3 + k * 0.75); });
    this.sauts = []; const saut = (i, t0, d, az, cible, h, choc) => { this.a(t0, () => { const w = W[i], c = cible(), v = V(Math.sin(az()), 0, Math.cos(az())); w.mesh.visible = true; this.sauts.push({ w, t: 0, d, a: c.clone().addScaledVector(v, -17), b: c.clone().addScaledVector(v, 15), h, choc, sorti: false, fait: false }); }); };
    const front = () => Math.atan2(T.p.x - P.p.x, T.p.z - P.p.z); saut(0, 3.6, 3.1, () => front() + 1.35, () => T.p.clone().setY(0), 9.5, () => { T.vmal = 1; T.ouvre = 0; T.incl = -0.5; T.vy = -5; T.r = 2; S.choc(1.6); S.rugit(1.3); this.secoue(1.1); this.gerbe(T.p.x, T.p.z, 3.5); this.lachent(3); }); this.a(4.7, () => o.eclair(front(), 1.1, 420, true, this.cam));
    saut(1, 6.4, 3.2, () => front() - 1.5, () => T.p.clone().setY(0), 8, () => { S.choc(1.5); S.crie(1.4, this.cote(T.p)); this.secoue(0.9); T.vy = -15; T.r = 0.8; this.gerbe(T.p.x, T.p.z, 3.5); this.lachent(8); }); this.a(7.4, () => o.eclair(front() - 0.5, 1, 520, true, this.cam)); saut(2, 9.4, 3.6, () => front() + 1.6, () => T.p.clone().setY(0).addScaledVector(V(Math.sin(front()), 0, Math.cos(front())), 9), 10, null); this.a(10.4, () => o.eclair(front() + 0.3, 0.9, 700, true, this.cam));
    this.a(8, () => { this.tenue = 0; this.peur = 0.15; }); this.a(10.5, () => { this.vfeu = 1; this.tremble = 0.8; this.lampe = true; this.torche(true); }); this.a(14.5, () => this.phase('aube'));
  }
  lachent(n) { for (const b of this.bete.bras) if (n > 0 && b.etat !== 'cache' && b.etat !== 'fuit') { n--; this.plus(Math.random() * 0.8, () => { b.dans('fuit'); this.sound.crie(0.6, this.cote(b.base)); }); } }
  p_baleines(dt, t) {
    this.P.tire *= Math.exp(-dt * 0.6); for (const s of this.sauts) { s.t += dt; const k = s.t / s.d, w = s.w; if (k > 1.25) { w.mesh.visible = false; continue; } const p = s.a.clone().lerp(s.b, k), y = -10 + (s.h + 10) * Math.sin(clamp(k, 0, 1.25) * 3.14159), y2 = -10 + (s.h + 10) * Math.sin(clamp(k + 0.02, 0, 1.25) * 3.14159), d = V().subVectors(s.b, s.a).multiplyScalar(0.02); w.mesh.position.set(p.x, y, p.z); const yaw = Math.atan2(d.x, d.z), pit = Math.atan2(y2 - y, Math.hypot(d.x, d.z)); w.mesh.quaternion.setFromEuler(new THREE.Euler(-pit, yaw, 0.9 * smooth(0.25, 0.8, k) * (w === this.J.troupe[1] ? -1 : 1), 'YXZ')); w.ph += dt * 3; w.anime(dt); const h = waveHeight(p.x, p.z, t); if (y > h - 1 && !s.sorti) { s.sorti = true; this.gerbe(p.x, p.z, 3.4); this.sound.splash(1); } if (s.sorti && y < h && !s.bas && k > 0.5) { s.bas = true; this.gerbe(p.x, p.z, 4.2); this.sound.splash(1); this.sound.choc(0.6); this.secoue(0.4); } if (k > 0.42 && !s.fait) { s.fait = true; s.choc?.(); } }
  }
  v_aube() {
    const o = this.o, W = this.J.troupe, P = this.P; this.doux = false; o.vise = 0; o.vite = 0.085; o.houle = 0.5; this.peur = 0; this.tenue = 0; P.lent = 1; this.heure(1); this.bete.cache(); this.a(5, () => { const c = P.cap, l = V(c.z, 0, -c.x); W.forEach((w, i) => { w.mesh.visible = true; w.p.copy(P.p).addScaledVector(c, -30 - i * 9).addScaledVector(l, [12, -11, 19][i]); w.p.y = -8; w.v.set(0, 0, 0); w.vis = null; w.max = 5; w.haut = -1.3; w.tS = 5 + i * 1.7; w.loin = [11, -10, 18][i]; }); }); this.a(8, () => this.dit(MOTS.aube, 6)); this.a(15, () => this.place(MOTS.matin)); this.a(6, () => this.torche(false)); this.a(17, () => { this.vfeu = 0; }); this.a(20, () => this.termine());
  }
  p_aube(dt, t) { this.P.tire *= Math.exp(-dt); if (this.T >= 5.1) this.escorte(dt, t, false); }
  // Les trois baleines longent la pirogue, puis s'en vont.
  escorte(dt, t, part) { const P = this.P, c = P.cap, l = V(c.z, 0, -c.x); this.J.troupe.forEach((w, i) => { w.T.copy(P.p).addScaledVector(l, w.loin * (part ? 3 : 1)).addScaledVector(c, part ? 60 : 7 + Math.sin(t * 0.2 + i) * 5); w.T.y = part ? -12 : -2.2 + Math.sin(t * 0.45 + i * 2) * 1.4; w.aller(dt, t); if ((w.tS -= dt) < 0 && !part) { w.tS = 7 + Math.random() * 3; this.J.jet(w.p.x + Math.sin(w.yaw) * 4, w.p.z + Math.cos(w.yaw) * 4, 1.5); } }); }
  v_perdu() {
    const S = this.sound, T = this.bete.tete, P = this.P; this.aSiffler = false; this.but(''); this.montreCoque(false); this.tenue = 1; this.alerte = 1; S.choc(1.5); S.craque(1.4); S.rugit(1); this.secoue(1.2); this.gerbe(P.p.x, P.p.z, 3); this.a(1.1, () => { S.splash(1); this.torche(false, true); this.vfeu = 0; });
    this.a(2.2, () => { const az = this.vue; T.nage = false; T.g.visible = true; T.p.x = P.p.x + Math.sin(az) * 7.6; T.p.z = P.p.z + Math.cos(az) * 7.6; T.yaw = az + Math.PI - 0.8; T.ouvre = 0; T.y = -15; T.vy = -9.2; T.r = 1.7; T.vmal = 0; T.chaud = 0; T.incl = 0; T.uO.uPup.value = 1; }); this.a(3.7, () => { T.ouvre = 1; S.coeur(0.4); }); this.a(4.5, () => S.coeur(0.4)); this.a(5.2, () => { S.rugit(0.8); this.vnoir = 1; }); this.a(7.2, () => { this.vmuet = 0; const e = $('kfin'); $('kfinT').textContent = MOTS.perdu; e.hidden = false; document.documentElement.classList.add('kfin'); this.fin?.(); });
  }
  p_perdu(dt) { this.P.tire = Math.min(7.5, this.P.tire + dt * (0.4 + this.T * 0.75)); this.noir = Math.max(this.noir, this.vnoir ? this.noir + dt * 1.1 : 0); this.alerte = 1; }
  plus(d, f) { this.file.push([this.t + d, f]); }

  /* ---------- chaque image ---------- */
  invite() { return this.aSiffler ? { t: `Siffler (${this.nSif}/4)`, b: 'Siffler', d: 0, f: () => this.siffle() } : null; }
  // Juste après setHour : les couleurs, la mer et le ciel de l'orage.
  ciel(dt, cam) { if (!this.actif) return; this.cam = cam; this.o.step(dt, cam); }
  step(dt, cam) {
    if (!this.actif) { if (this.adieu > 0) { this.escorte(dt, this.temps(), this.adieu < 15); if ((this.adieu -= dt) <= 0 || this.J.actif) this.partent(); } return; } this.t += dt; this.T += dt; const t = this.temps(), P = this.P; cam.getWorldPosition(this.oeil); cam.getWorldDirection(this.regard); this.tSif = (this.tSif || 0) - dt;
    while (this.prog.length && this.prog[0][0] <= this.T) { const f = this.prog.shift()[1], ph = this.ph; f(); if (this.ph !== ph || !this.actif) break; } if (!this.actif) return; this.file = this.file.filter(([q, f]) => (q <= this.t ? (f(), false) : true)); if (!this.actif) return;
    this['p_' + this.ph]?.(dt, t); if (!this.actif) return; if (this.ph !== 'calme') this.menBras(dt, t); this.bete.tete.step(dt, t, this.oeil); if (this.ph !== 'perdu' && this.ph !== 'noir' && this.ph !== 'baleines' && P.tire) P.tire *= Math.exp(-dt * 2.2);
    if (this.coque <= 0 && this.ph !== 'perdu') { this.reprise = this.ph; this.phase('perdu'); } else if (!this.tient && this.ph !== 'noir' && this.ph !== 'perdu') this.coque = Math.min(100, this.coque + dt * 2.2); $('coque').style.setProperty('--s', (this.coque / 100).toFixed(3)); $('coque').classList.toggle('bas', this.coque < 35);
    if (this.coque < 32 && this.ph !== 'perdu' && (this.tCo = (this.tCo || 0) - dt) < 0) { this.tCo = 0.95; this.sound.coeur(0.2); } this.muet += (this.vmuet - this.muet) * Math.min(1, dt * 1.4); if (this.ph !== 'perdu') { this.alerte *= Math.exp(-dt * 2); this.noir *= Math.exp(-dt * 2); }
    // le fanal se balance au mât
    this.tremble = Math.max(0, this.tremble - dt); this.feu += (this.vfeu - this.feu) * Math.min(1, dt * 4); const f = this.feu * (this.tremble > 0 ? (Math.random() < 0.45 ? 0.15 : 0.9) : 0.93 + 0.07 * Math.sin(t * 9) * Math.sin(t * 5.3)); this.uF.value = f; const L = this.lant; L.position.set(0.16, 1.62, 0.62).applyMatrix4(P.mesh.matrixWorld); L.rotation.set(-P.mesh.rotation.x * 1.6 + Math.sin(t * 1.9) * 0.10, P.yaw, -P.mesh.rotation.z * 1.6 + Math.sin(t * 1.5) * 0.12); U.uFeux.value[0].set(L.position.x, L.position.y, L.position.z, 0.36 * f);
    this.J.repere(cam, this.cible); if (this.lueur.visible) { this.uL.value = clamp(1 - this.o.k * 1.5); this.lueur.material.uniforms.px.value = (this.sea.rt?.height || 700) * 0.055; if (this.uL.value <= 0) this.lueur.visible = false; } if (this.lampe === false && this.me.torchOn) this.torche(false, true); this.sec *= Math.exp(-dt * 2.6);
  }
  // La caméra encaisse les coups.
  cadre(cam, t) { if (!this.actif || this.calm || this.sec < 0.01) return; const k = this.sec; cam.rotation.x += Math.sin(t * 47) * 0.022 * k + Math.sin(t * 31) * 0.014 * k; cam.rotation.y += Math.sin(t * 39 + 1) * 0.016 * k; cam.rotation.z += Math.sin(t * 43 + 2) * 0.030 * k; cam.position.y += Math.sin(t * 53) * 0.03 * k; }
}
