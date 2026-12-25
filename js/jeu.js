// Le mode Histoire : matériel, air, coquillages, Virgule, et les étapes du récit.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, rng, smooth } from './geo.js';
import { U, seaMat, waveHeight } from './sea.js';
import { edge, height } from './terrain.js';
import { whaleMat } from './fauna.js';
import { PLACES } from './decor.js';
import { CREDIT, DIRE, FIN, INTRO, LARGE, MATERIEL, MOT, NOTES, NUIT, PAGES } from './histoire.js';
import { LIEUX, PONT } from './cabane.js';
import { Corps } from './corps.js';
import { Filet, Mains, PAR } from './filet.js';
import { Sonar } from './sonar.js';
import { Livre } from './carnet.js';

const $ = (i) => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
export const DEBUT = -5, RECIF = V(3.6, 0, -23.5); // les cinq premières étapes, à terre puis à la voile, portent des numéros négatifs
export const neuf = () => ({ v: 12, etape: DEBUT, carnet: false, bu: false, mange: false, repas: false, faim: 0.55, soif: 0.5, forme: 1, noix: 2, noixPrises: [], bateau: null, lieu: null, temps: 0, nid: (Math.random() * 3) | 0, mat: { tenue: 0, air: 0, palmes: 0, lampe: 0 }, coq: 0, pris: [], pages: 0, filet: 0, vus: [], notes: {}, traces: [], fini: false, dit: [] });

/* Un nageur qui rejoint un point avec souplesse : Virgule et la troupe de la fin. */
class Suiveur {
  constructor(scene, geos, id, scale) { this.mat = whaleMat(id); this.mesh = new THREE.Mesh(geos[0], this.mat); this.mesh.frustumCulled = false; this.mesh.scale.setScalar(scale); this.mesh.visible = false; scene.add(this.mesh); this.p = this.mesh.position; this.v = V(); this.T = V(); this.max = 5; this.yaw = 0; this.pitch = 0; this.roll = 0; this.w = 0; this.ph = Math.random() * 9; this.marge = id === 'virgule' ? 1.5 : 4; this.vis = null; this.cil = 3; this.gai = 0; }
  aller(dt, t) {
    const d = V().subVectors(this.T, this.p), D = d.length(), want = d.multiplyScalar(Math.min(this.max, D * 0.7) / (D || 1)); this.v.lerp(want, 1 - Math.exp(-dt * 1.3)); this.p.addScaledVector(this.v, dt);
    const g = Math.max(height(this.p.x, this.p.z), height(this.p.x + this.v.x, this.p.z + this.v.z)) + this.marge; if (this.p.y < g) this.p.y += (g - this.p.y) * Math.min(1, dt * 2.5); this.p.y = Math.min(this.p.y, this.haut ?? -0.75);
    const sp = this.v.length(), f = sp > 0.7 || !this.vis ? this.v : V().subVectors(this.vis, this.p); let da = Math.atan2(f.x, f.z) - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); const m = this.marge > 2 ? 0.5 : 1.5;
    this.w += (clamp(da * 1.6, -m, m) - this.w) * Math.min(1, dt * 2.5); this.yaw += this.w * dt; const pt = Math.atan2(f.y, Math.hypot(f.x, f.z) + 0.3); this.pitch += (clamp(pt, -0.9, 0.9) - this.pitch) * Math.min(1, dt * 1.8);
    this.mesh.quaternion.setFromEuler(new THREE.Euler(-this.pitch, this.yaw, -this.w * 0.45 + this.roll, 'YXZ')); this.ph += dt * (this.marge > 2 ? 0.7 + sp * 0.35 : 1.5 + sp * 1.05); this.anime(dt);
  }
  anime(dt) { const u = this.mat.uniforms; u.uPh.value = this.ph; this.gai = Math.max(0, this.gai - dt * 0.4); u.uGai.value = this.gai; this.cil -= dt; u.uCil.value = this.cil < 0.12 && this.cil > -0.06 ? 1 : 0; if (this.cil < -0.06) this.cil = 2 + Math.random() * 4; }
}

export class Jeu {
  constructor(X) { // X : scene, G, me, K, F, A, D, P (pirogue), cine, sound, save, store, tip, place, heure(i), ouvrir(id), monter(), apied(p, yaw, pitch), temps()
    Object.assign(this, X); this.actif = false; this.corps = new Corps(this.sound); this.r = rng(812); this.air = 240; this.alerte = 0; this.fondu = 0; this.inv = null; this.hold = 0; this.chant = 0; this.tCri = 3; this.file = []; this.t = 0;
    this.v = new Suiveur(this.scene, this.G.virgule, 'virgule', 1); this.v.mode = 'cache'; this.troupe = [0, 1, 2].map((i) => new Suiveur(this.scene, this.G.baleine.slice(i ? 1 : 0), 'baleine', [1, 0.88, 0.94][i]));
    this.objets(); this.coquillages(); this.interface();
  }
  get h() { return this.save.h; }
  niv(k) { return MATERIEL[k].niv[this.actif ? this.h.mat[k] : MATERIEL[k].niv.length - 1].v; }

  /* ---------- décor propre à l'histoire ---------- */
  objets() {
    const s = this.scene, E = PLACES.epave.p, W = PLACES.baleine.p, sol = (x, z, dy) => V(x, height(x, z) + dy, z);
    this.boat = this.P.p; this.nids = [sol(-30, -66, 2.3), sol(-72, -54, 2.3), sol(40, -92, 2.3)]; this.nid = this.nids[0]; const lx = 12, lz = edge(12) + 60; this.corniche = sol(lx, lz, 1.2);
    this.bout = [sol(58, -58, 0.45), V(E.x + 3.2, height(E.x + 3.2, E.z + 4.5) + 0.5, E.z + 4.5), sol(lx + 5, lz - 1, 0.5), sol(W.x + 8.5, W.z + 5, 0.4)];
    const b = new Build(); b.grid(18, 14, (u, v) => { const a = u * TAU, P = [[0, 0], [0.075, 0.004], [0.082, 0.03], [0.082, 0.2], [0.07, 0.245], [0.03, 0.29], [0.026, 0.36], [0.031, 0.37], [0.031, 0.385], [0, 0.386]], k = v * (P.length - 1), i = Math.min(P.length - 2, k | 0), f = k - i, r = lerp(P[i][0], P[i + 1][0], f), y = lerp(P[i][1], P[i + 1][1], f); return [Math.cos(a) * r, y, Math.sin(a) * r, u, v, 0]; });
    b.grid(10, 1, (u, v) => { const a = u * TAU * 1.4, r = 0.03 + u * 0.018; return [Math.cos(a) * r, 0.05 + v * 0.17, Math.sin(a) * r, u, v, 1]; }); const bg = b.build();
    const bm = seaMat({ ombre: false, frag: 'vec3 V=normalize(cameraPosition-P); if(vAux.x>.5){ alb=vec3(.95,.88,.70); emi=alb*.18; } else { float fr=pow(1.-abs(dot(N,V)),2.); alb=vec3(.10,.42,.26); al=.35+.6*fr; if(fract(dot(gl_FragCoord.xy,vec2(.5,.25)))>al) discard; gloss=2.5; emi=vec3(.05,.22,.14)*(.4+fr); }' });
    this.flacons = this.bout.map((p) => { const m = new THREE.Mesh(bg, bm); m.position.copy(p); m.rotation.set(0.25, Math.random() * 6, 1.15); m.scale.setScalar(1.5); m.visible = false; s.add(m); return m; });
    this.filet = new Filet(s, this.G.virgule[0]); this.mains = new Mains(s, this.G.main[0]); this.sonar = new Sonar({ sound: this.sound }); this.livre = new Livre(s, this.G.main[0], this.mains.gant, { leger: this.doigt || this.save.q === 'leger', son: (m) => this.sound.papier(m), lu: (d) => this.lu?.(d), etat: () => { const S = this.actif ? this.save.h : this.save; return { vus: S.vus, notes: S.notes, virgule: this.nVirgule, qui: this.actif ? 1 : 0 }; }, traces: () => (this.actif ? this.save.h : this.save).traces, marque: (id) => { (this.actif ? this.save.h : this.save).traces.push(id); this.store(); } });
    // cloches à plongeur : de l'air et une lumière chaude dans le noir
    const c = new Build(true), prof = [[0, 1.55], [0.14, 1.52], [0.2, 1.42], [0.55, 1.3], [0.8, 1.05], [0.88, 0.6], [0.98, 0.05], [1.02, 0], [0.9, 0.02], [0.8, 0.55], [0.7, 0.98], [0.4, 1.2], [0, 1.25]]; c.grid(44, (prof.length - 1) * 3, (u, v) => { const k = v * (prof.length - 1), i = Math.min(prof.length - 2, k | 0), f = k - i, a = u * TAU, r = lerp(prof[i][0], prof[i + 1][0], f); return [Math.cos(a) * r, lerp(prof[i][1], prof[i + 1][1], f), Math.sin(a) * r, u, v, 0]; });
    for (const a of [0.4, 2.5, 4.6]) c.tube([[Math.cos(a) * 0.95, 0.05, Math.sin(a) * 0.95], [Math.cos(a) * 1.12, -0.85, Math.sin(a) * 1.12]], () => 0.045, 8, () => [2]); c.ball(0, 0.62, 0, 0.13, 0.18, 0.13, 14, 10, [1]); c.tube([[0, 1.5, 0], [0, 1.8, 0], [0.12, 1.95, 0], [0, 2.1, 0], [-0.12, 1.95, 0], [0, 1.8, 0]], () => 0.03, 6, () => [2]);
    const cm = seaMat({ frag: 'float a; if(vAux.x<.5||vAux.x>1.5){ float n=texture2D(uNoise,vL.xy*.45+vL.z*.3).g; alb=pose3(t_metal,t_metal_r,.62,1.5,N)*1.25; float y=vL.y,bd=min(abs(y-.62),min(abs(y-.10),abs(y-1.28))); alb*=mix(1.35,1.,smoothstep(.05,.065,bd)); alb*=mix(.35,1.,smoothstep(.0,.012,abs(bd-.058))); if(vAux.x<.5){ float an=atan(vL.z,vL.x)*5.1,rv=length(vec2((fract(an)-.5)*.2,bd)); alb*=mix(.4,1.,smoothstep(.016,.024,rv)); alb=mix(alb*1.6,alb,smoothstep(.010,.018,rv)); } alb=mix(alb,vec3(.20,.24,.15)*(.5+n),smoothstep(.55,.85,n+max(N.y,0.)*.25)*.6); gloss=.9; } else { alb=vec3(0.); emi=vec3(3.4,1.9,.75); }' });
    this.cloches = [V(E.x + 8, height(E.x + 8, E.z - 6) + 1, E.z - 6), sol(lx - 3, lz + 1, 1), sol(W.x - 8, W.z - 7, 1)].map((p) => { const m = new THREE.Mesh(c.build(), cm); m.position.copy(p); m.scale.setScalar(1.25); s.add(m); return p; });
    this.cloches.forEach((c, i) => U.uFeux.value[i].set(c.x, c.y + 0.75, c.z, 1));
    this.souffles = [...this.F.vents, ...this.cloches];
  }
  coquillages() {
    const r = this.r, L = [], put = (n, f) => { let k = 0; for (let i = 0; i < 4000 && k < n; i++) { const p = f(); if (!p || L.some((q) => q.distanceTo(p) < 5)) continue; L.push(p); k++; } }, at = (x, z, a, b) => { const y = height(x, z); return y < -a && y > -b ? V(x, y + 0.07, z) : null; };
    put(14, () => at(-2 + (r() - 0.5) * 60, -14 + (r() - 0.5) * 50, 2, 12)); put(22, () => { const x = (r() - 0.5) * 190; return at(x, edge(x) - 5 - r() * 85, 3, 18); }); put(16, () => { const x = (r() - 0.5) * 130; return at(x, edge(x) + 14 + r() * 24, 30, 58); }); put(9, () => { const x = 12 + (r() - 0.5) * 90; return at(x, edge(x) + 52 + r() * 18, 75, 132); }); put(9, () => { const x = 20 + (r() - 0.5) * 100; return at(x, edge(x) + 130 + r() * 70, 160, 225); });
    const b = new Build(); b.grid(22, 14, (u, v) => { const a = u * TAU, t = v * Math.PI, s = Math.sin(t) ** 0.8, x = Math.cos(a) * s * 0.062, y = Math.sin(a) * s * 0.052; return [x * (1 - 0.35 * Math.exp(-((a - 4.71) ** 2) * 9)), Math.max(y, -0.03) + 0.02 * Math.exp(-((a - 4.71) ** 2) * 14) * s, Math.cos(t) * 0.1, u, v]; });
    const m = (this.coqs = new THREE.InstancedMesh(b.build(), seaMat({ defines: { IA: 1 }, frag: 'float n=texture2D(uNoise,vL.xz*9.+vI.x*5.).a,d=texture2D(uNoise,vL.xz*16.+vI.x*3.).b; alb=mix(vec3(.96,.84,.68),vec3(.62,.30,.12),smoothstep(.50,.60,n)*step(-.01,vL.y)); alb=mix(alb,vec3(1.,.96,.9),smoothstep(.60,.66,d)*.8); gloss=2.4; vec3 V=normalize(cameraPosition-P); float D=length(cameraPosition-P); emi=vec3(1.,.86,.55)*(.05+.9*pow(.5+.5*sin(uTime*2.2+vI.x*30.),14.)*smoothstep(26.,3.,D));' }), L.length)); const a = new Float32Array(L.length * 4); for (let i = 0; i < a.length; i++) a[i] = r(); m.geometry.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); m.frustumCulled = false; this.scene.add(m); this.L = L; this.montre();
  }
  montre() { const o = new THREE.Object3D(); this.L.forEach((p, i) => { const caché = !this.actif || this.h.pris.includes(i); o.position.copy(p); o.rotation.set(0.15, i * 2.3, 0.1); o.scale.setScalar(caché ? 0 : 1.7); o.updateMatrix(); this.coqs.setMatrixAt(i, o.matrix); }); this.coqs.instanceMatrix.needsUpdate = true; }

  /* ---------- étapes ---------- */
  get etapes() {
    if (this._e) return this._e; const h = () => this.h, v = this.v, me = this.me, cout = (k) => { const n = MATERIEL.tenue.niv[k], m = n.prix - h().coq; return h().mat.tenue >= k ? '' : m > 0 ? `Il te manque ${m} coquillage${m > 1 ? 's' : ''} pour la ${n.nom.toLowerCase()} (${n.effet}). Dessine des espèces, ou cherche au sonar (R)` : `Ouvre la malle de Mamé, à bord de la pirogue, et prends : ${n.nom.toLowerCase()} (${n.effet})`; };
    const malle = () => (me.mode === 'barre' ? 'T' : ''), achat = (k) => ({ touche: malle, obj: () => cout(k), cible: () => (MATERIEL.tenue.niv[k].prix <= h().coq ? this.boat : null), test: () => h().mat.tenue >= k });
    const bout1 = () => { const m = MATERIEL.air.niv[1].prix - h().coq; return m > 0 ? `Il te manque ${m} coquillage${m > 1 ? 's' : ''} pour la vieille bouteille. Dessine des espèces, ou cherche au sonar (R)` : 'Ouvre la malle de Mamé, à bord de la pirogue, et prends la vieille bouteille'; };
    this.pro = [
      { obj: () => 'Prends le carnet de Mamé, sur la table', cible: () => LIEUX.carnet, test: () => h().carnet },
      { obj: () => (h().bu ? 'Mange quelque chose : le foyer est dans la cabane' : h().mange ? 'Bois à la jarre, sur la terrasse' : 'Bois et mange un peu avant de partir'), cible: () => (h().mange ? LIEUX.jarre : LIEUX.foyer), test: () => (h().bu && h().mange) || me.mode === 'barre' },
      { obj: () => 'Monte dans la pirogue, au bout du ponton', cible: () => this.boat, test: () => me.mode === 'barre' },
      { va: () => this.tip('Z hisse la voile, S l’affale. Q et D pour barrer. La souris tourne la tête.', 9), obj: () => 'Fais voile vers le récif', cible: () => RECIF, test: () => Math.hypot(this.boat.x - RECIF.x, this.boat.z - RECIF.z) < 13, fin: () => this.dire(DIRE.recif, 6) },
      { obj: () => 'Jette l’ancre et plonge', touche: 'E', cible: () => null, test: () => me.under, fin: () => { this.plus(() => this.tip('Tu es en apnée. La barre du bas, c’est ton souffle. Remonte avant qu’il soit vide.', 9), 1.2); this.plus(() => this.tip('En surface, maintiens Espace pour prendre une grande inspiration.', 7), 14); } },
    ];
    const page = (i, obj) => ({ obj, cible: () => this.bout[i], test: () => h().pages > i });
    return (this._e = [
      { obj: () => `Dessine trois espèces dans le carnet (${Math.min(3, h().vus.length)}/3)`, test: () => h().vus.length >= 3 },
      { va: () => { this.dire(DIRE.cri, 6); this.tCri = 0.5; this.plus(() => h().etape === 1 && this.tip('Le vieux sonar de Mamé : R envoie une onde, l’écho revient d’où vient le cri.', 9), 6.5); }, touche: () => 'R', sonar: () => this.nid, obj: () => 'Retrouve le petit cri au sonar', cible: () => null, test: () => me.p.distanceTo(this.nid) < 8 },
      { va: () => this.dire(DIRE.filet, 5), obj: () => `Libère le petit (${h().filet}/3)`, cible: () => null, test: () => h().filet >= 3 && !(this.tLibre < 1.7) },
      { va: () => { v.mode = 'joie'; v.tm = 7; v.gai = 1; this.plus(() => this.trouve?.(), 2.6); this.dire(DIRE.libre, 7); this.plus(() => { v.mode = 'guide'; v.but = this.bout[0]; this.dire(DIRE.suivre, 6); }, 7.5); this.sound.found(); }, reprend: () => { v.mode = 'guide'; v.but = this.bout[0]; }, obj: () => 'Suis Virgule', cible: () => v.p, test: () => h().pages > 0 },
      { va: () => { v.mode = 'suis'; }, touche: malle, obj: () => (h().mat.air < 1 ? bout1() : cout(1)), cible: () => (h().coq >= (h().mat.air < 1 ? 4 : 10) ? this.boat : null), test: () => h().mat.tenue >= 1 && h().mat.air >= 1 },
      page(1, () => 'Fouille l’épave, vers 45 mètres'),
      { va: () => { this.heure(1); this.tip('Le soir tombe.', 4); }, obj: () => 'Rentre dormir à la cabane', cible: () => LIEUX.lit, test: () => this.nuitFaite, fin: () => { this.nuitFaite = false; } },
      achat(2),
      page(2, () => 'Descends à la corniche, vers 110 mètres'),
      { va: () => this.plus(() => this.dire(DIRE.petit, 6), 1), ...achat(3) },
      page(3, () => 'Va jusqu’à la plaine, tout en bas'),
      { va: () => { this.chant = 0; this.dire(DIRE.lune, 5); }, obj: () => `Siffle le chant de Lune (${this.chant}/4)`, touche: 'G', cible: () => null, test: () => this.chant >= 4 && this.fete > 9, fin: () => { this.chant = 0; } },
      { va: () => { this.heure(1); U.uFete.value.set(PLACES.baleine.p.x, PLACES.baleine.p.y, PLACES.baleine.p.z, 90); this.kr.rT = -1; this.plus(() => h().etape === 12 && (this.dire(DIRE.eveil, 6), this.kr.grogne()), 5); }, obj: () => 'Remonte. Il t’attend', cible: () => (me.p.y < -30 ? null : v.p), test: () => me.p.y > -1.4 && !me.under },
      // La nuit du large : dès qu'on est à bord, le vent emporte la pirogue et la bête monte (kraken.js).
      { va: () => { this.chant = 0; this.tK = 0; this.heure(2); this.dire(DIRE.nuit, 6); }, obj: () => (this.kr.actif ? this.kr.butT : 'Remonte à bord de la pirogue'), cible: () => (this.kr.actif || me.mode === 'barre' ? null : this.boat), test: () => h().kraken },
      { va: () => this.adieu(), obj: () => 'Regarde sous l’eau', cible: () => (this.tA > 5 ? this.troupe[0].p : null), test: () => this.tA > 66, fin: () => this.final() },
      { va: () => { h().fini = true; this.v.mode = 'cache'; }, obj: () => '', test: () => false },
    ]);
  }
  // Où en est la page de Virgule : 0 inachevée, 1 libéré, 2 on sait qui est sa mère, 3 parti.
  get nVirgule() { const h = this.save.h; return !h ? 0 : h.fini ? 3 : h.pages >= 3 ? 2 : h.etape >= 3 ? 1 : 0; }
  get touche() { const t = this.E.touche; return typeof t === 'function' ? t() : t; }
  get E() { const e = this.etapes, n = this.h.etape; return n < 0 ? this.pro[n - DEBUT] : e[Math.min(n, e.length - 1)]; }
  avance() { const e = this.E; e.fin?.(); this.h.etape++; this.E.va?.(); this.store(); this.aff(); this.surEtape?.(); }

  commence(nouveau) {
    const l = nouveau ? null : this.h?.lieu; this.enMer = false; // tant que la pirogue n’est pas à sa place, on n’enregistre pas où elle est
    if (nouveau || !this.save.h) this.save.h = neuf(); this.actif = true; this.montre(); this.air = this.niv('air'); this.corps.libre(); this.D.C.noix.montre(this.h.noixPrises); this.D.C.carnet.visible = !this.h.carnet; this.nuitFaite = false; this.store(); const h = this.h, v = this.v;
    this.nid = this.nids[h.nid || 0]; this.tLibre = undefined; this.tScie = 0; this.me.fige = null; this.filet.montre(false); this.flacons.forEach((m, i) => (m.visible = h.pages <= i));
    v.mode = h.etape < 3 ? 'filet' : h.etape >= 15 ? 'cache' : 'suis'; v.p.copy(v.mode === 'filet' ? this.nid : V(this.boat.x - 6, -2.5, this.boat.z + 4)); this.A.whales[0].mesh.visible = h.fini; if (h.filet < 3) { this.captif(0, 0); this.filet.pose(v.mesh, h.filet); } this.tA = 0; this.fete = 0; this.chant = 0; if (h.etape === 14 && !h.kraken) h.etape = 13;
    this.heure(h.etape === 6 || h.etape === 12 || h.etape === 14 ? 1 : h.etape === 13 ? 2 : 0); this.atelier(); this.aff(); document.documentElement.classList.add('histoire');
    if (h.etape < -2) { this.P.place(LIEUX.amarre.x, LIEUX.amarre.z, 0.02); this.enMer = true; this.apied(LIEUX.reveil, -2.35, -0.1); if (h.etape === DEBUT && !l) this.ouverture(); else if (l) this.reprend(l); return; }
    const b = h.bateau || (h.etape < 0 ? [LIEUX.amarre.x, LIEUX.amarre.z, 0.02] : [RECIF.x, RECIF.z, 0.95]); this.P.place(...b); this.enMer = true; this.monter(); if (l && h.etape < 13) this.reprend(l); if (h.etape === -2) this.E.va(); else if (h.etape > 0) (this.E.reprend || this.E.va)?.();
  }
  /* ---------- scènes filmées ---------- */
  filme(plans, fin, garde = 0) { this.recitOuvert = true; this.suite = () => this.cine.passe(); this.cine.garde = garde; this.cine.joue(plans, () => { this.suite = null; this.recitOuvert = false; fin?.(); }); }
  ouverture() {
    const L = LIEUX, P = this.P, lune = this.troupe[0], bord = edge(-20); P.parade = true; this.heure(1, 1); this.sound.theme();
    this.filme([
      { d: 9, p: [[-33.6, 1.5, -142.2], [-35.4, 1.9, -140.6], [-36.6, 2.5, -139.6]], v: [[-43.5, 2.2, -132.8], [-44, 2.6, -132.2]], fov: [40, 36], noir: [3, 0.8], texte: [[2.6, 5.4, INTRO[0]]] },
      { d: 9, p: [[-49.5, 2.2, -127.5], [-46.5, 3.4, -132.5], [-45.4, 4.8, -136.4]], v: [[-43, 3.2, -146], [-42.2, 5.2, -149.5]], fov: [46, 42], texte: [[1, 7, INTRO[1]]] },
      { d: 6.5, p: [[-42.6, 5.75, -148.45], [-43.1, 5.42, -148.75]], v: [[-43.4, 4.85, -149.15], [-43.42, 4.8, -149.2]], fov: [44, 36], texte: [[0.8, 5, INTRO[2]]], va: () => { P.parade = false; P.hisse = P.voile = 0; } },
      { d: 9.5, va: () => this.heure(0, 1), p: [[-1, -4.4, 6], [-2.4, -4.9, 0], [-3.4, -5.2, -5]], v: [[-5, -6, -12], [-7, -6.6, -20]], fov: [58, 50], texte: [[1, 7.6, INTRO[3]]] },
      { d: 10.5, va: () => { lune.mesh.visible = true; lune.v.set(0, 0, 0); lune.p.set(-50, -24, bord + 35); lune.yaw = 1.6; }, p: [[-24, -9, bord - 3], [-21, -13, bord + 9], [-18, -19, bord + 14]], v: [[-26, -15, bord + 26], [-24, -21, bord + 34], [-9, -25, bord + 36]], fov: [58, 50], noir: [1, 2.4], texte: [[1.4, 7, INTRO[4]]], pas: (t, dt) => { lune.max = 4.6; lune.T.set(lune.p.x + 20, -25 - t * 0.25, bord + 36); lune.aller(dt, t); } },
      { d: 6.5, va: () => { lune.mesh.visible = false; this.heure(0, 1); this.sound.inspire(1.4, 0.8); }, p: [[-43.45, 4.78, -152.0], [-43.4, 4.95, -151.7], [-42.9, 5.4, -151.2], [L.reveil.x, L.reveil.y, L.reveil.z]], v: [[-42.6, 7.2, -149.4], [-42.6, 6.4, -149], [-42.9, 5.2, -148.6], [-43.15, 5.15, -149.4]], fov: [62, 66], roule: (k) => 0.5 * (1 - k) ** 2, voile: (t) => (t < 0.8 ? 1 : t < 1.5 ? 1 - 0.75 * Math.sin((t - 0.8) / 0.7 * 3.14) : t < 1.8 ? 1 : Math.max(0, 1 - (t - 1.8) / 1.1)) },
    ], () => { lune.mesh.visible = false; P.parade = false; P.hisse = P.voile = 0; this.apied(L.reveil, -2.35, -0.1); const d = V().subVectors(V(-43.15, 5.15, -149.4), L.reveil); this.me.yaw = Math.atan2(-d.x, -d.z); this.me.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); this.heure(0, 1); this.place('La cabane de Mamé'); this.plus(() => this.tip('Z Q S D pour marcher, la souris pour regarder, E pour agir.', 8), 2.5); }, 1);
  }
  nuit() {
    const v = this.v, L = LIEUX; v.mode = 'scene'; v.mesh.visible = true; v.p.set(-36, -2.4, -122); v.v.set(0, 0, 0); this.heure(2, 1);
    this.filme([
      { d: 8, p: [[-34.4, 1.9, -137.4], [-35.6, 2.5, -138.8]], v: [[-42, 4.6, -148.6], [-42, 4.9, -149]], fov: [46, 42], noir: [1.6, 0.9], texte: [[1.6, 5.6, NUIT[0]]] },
      { d: 9.5, p: [[-43.8, 2.3, -138.4], [-43.2, 2.1, -135.6]], v: [[-39.6, 0.6, -126], [-39.4, 0.5, -125]], fov: [48, 42], noir: [0.9, 1.8], texte: [[1.6, 6, NUIT[1]]], pas: (t, dt) => { v.haut = -0.12; v.max = 1.7; v.T.set(-39.4 + Math.sin(t * 0.3) * 1.5, 0, -126.5); v.vis = L.jarre; v.aller(dt, t); if (t > 3.2 && !this.soufflee) { this.soufflee = true; this.jet(v.p.x, v.p.z, 0.5); } } },
    ], () => { this.soufflee = false; v.mode = 'suis'; this.matin(0); this.nuitFaite = true; this.place('Le lendemain'); });
  }
  // Le réveil : reposé, les noix sont retombées, l'heure a changé.
  matin(i) { const h = this.h; h.forme = 1; h.faim = Math.max(0.12, h.faim - 0.2); h.soif = Math.max(0.12, h.soif - 0.2); h.repas = false; h.noixPrises = []; this.D.C.noix.montre([]); this.heure(i, 1); this.corps.libre(); this.air = this.niv('air'); this.apied(LIEUX.reveil, -2.6, -0.05); this.store(); }
  dormir(i) { this.ouvrir(null); this.recit([], () => this.matin(i)); }
  // Reprendre là où la partie a été enregistrée : à pied, à bord ou dans l'eau.
  reprend(l) { const m = this.me, p = V(...l.p); if (l.mode === 'marche') this.apied(p, l.yaw, l.pitch); else if (l.mode === 'nage') { this.nager(p); m.yaw = l.yaw; m.pitch = l.pitch; } else if (l.mode === 'barre') { m.yaw = l.yaw; m.pitch = l.pitch; } this.air = Math.min(this.niv('air'), l.air ?? 999); this.corps.poumon = Math.max(0.45, l.poumon ?? 0.7); }
  quitte() { this.actif = false; this.filet.montre(false); this.mains.voir(false); this.me.fige = null; this.enMer = false; this.inviter(null); this.cine.arret(); this.recitOuvert = false; this.suite = null; this.corps.libre(); this.D.C.noix.montre([]); this.D.C.carnet.visible = false; this.montre(); this.v.mode = 'cache'; this.v.mesh.visible = false; this.flacons.forEach((m) => (m.visible = false)); this.A.whales[0].mesh.visible = true; document.documentElement.classList.remove('histoire'); }
  range() { if (this.h && this.enMer && !this.cine.on) { const m = this.me; this.h.lieu = { mode: m.mode, p: m.p.toArray().map((x) => +x.toFixed(2)), yaw: +m.yaw.toFixed(3), pitch: +m.pitch.toFixed(3), air: Math.round(this.air), poumon: +this.corps.poumon.toFixed(2) }; } if (this.h && this.enMer) this.h.bateau = [+this.boat.x.toFixed(1), +this.boat.z.toFixed(1), +this.P.yaw.toFixed(2)]; } // où dort la pirogue
  espece() { this.h.coq += 2; this.store(); this.aff(); } // Mamé glissait un coquillage par bête notée… deux, les bons jours

  /* ---------- siffler ---------- */
  siffle() {
    if (this.recitOuvert || this.tSif > 0) return; const n = this.actif ? this.h.pages : 4, S = this.sound; this.tSif = 0.55; if (!S.ctx) return;
    if (!n) { S.tone(700, 0.35, 0.05, 'sine', S.rev, 900); return; }
    const spec = this.actif && this.E.touche === 'G', i = spec ? Math.min(3, this.chant) : (this.iN = ((this.iN ?? -1) + 1) % n), f = NOTES[i]; S.tone(f * 2, 1.5, 0.12, 'sine', S.rev, f * 2); S.tone(f * 4, 1.0, 0.02, 'sine', S.rev, f * 4);
    if (!this.actif) return; const d = this.v.mesh.visible ? this.v.p.distanceTo(this.me.p) : 99;
    if (spec) { if (this.h.etape === 11 && this.me.p.distanceTo(PLACES.baleine.p) > 24) { this.tip('Approche-toi de Lune.', 3, { vite: true }); return; } if (this.chant < 4) { this.chant++; if (this.h.etape === 11) { this.fete = Math.max(this.fete, 0.01); this.onde = this.chant; S.tone(f, 3.4, 0.10, 'sine', S.rev, f); if (this.chant === 4) this.dire(DIRE.repond, 7); } else setTimeout(() => S.tone(f / 2, 3.2, 0.17, 'sine', S.rev, f / 2), 1300); this.aff(); } return; }
    if (d < 45) setTimeout(() => { S.tone(f * 4 * 0.94, 0.7, 0.09 * Math.exp(-d / 40), 'sine', S.rev, f * 4 * 1.02); this.v.gai = 1; }, 650); else if (this.h.fini && this.U_nuit() && Math.random() < 0.6) setTimeout(() => NOTES.forEach((q, k) => S.tone(q, 2.4, 0.05, 'sine', S.rev, q, k * 1.1)), 2500);
  }
  U_nuit() { return U.uNight.value > 0.01; }
  cri(k = 1) { const S = this.sound; if (!S.ctx || !S.on) return; const d = this.v.p.distanceTo(this.me.p), g = 0.17 * k * Math.exp(-d / 55), f = 560 + Math.random() * 160, m = this.me, ici = S.cote(clamp(((this.v.p.x - m.p.x) * Math.cos(m.yaw) - (this.v.p.z - m.p.z) * Math.sin(m.yaw)) / (d + 0.1), -1, 1) * 0.9); S.tone(f, 0.34, g, 'sine', ici, f * 1.7); S.tone(f * 1.6, 0.5, g * 0.8, 'sine', ici, f * 0.9, 0.33); S.tone(f, 0.34, g * 0.5, 'triangle', ici, f * 1.7); }
  // R : une onde de sonar. Le petit répond ; les coquillages renvoient un point.
  onde() { if (this.recitOuvert || !this.actif) return; if (this.me.mode !== 'nage') { this.tip('Le sonar ne marche que dans l’eau.', 3, { vite: true }); return; } const h = this.h, s = this.E.sonar?.(), c = s ? [] : this.L.filter((_, i) => !h.pris.includes(i)).map((p) => ({ p, genre: 'coquillage', touche: () => this.sound.ctx && this.sound.on && this.sound.tone(2093, 0.12, 0.02, 'sine', this.sound.rev) })); if (s) c.push({ p: s, genre: 'cri', touche: (d) => { this.cri(1.5); this.v.gai = 1; this.tCri = 5; if (!h.dit.includes('echo')) { h.dit.push('echo'); this.plus(() => this.tip('L’arc rouge du cadran montre d’où vient l’écho. Le haut, c’est devant toi.', 8), 1.2); } } }); this.sonar.onde(this.me.p, c); }

  /* ---------- fin ---------- */
  // Le vent se lève : écran noir, et la pirogue est au large. Au retour, le jour se lève et les autres sont là.
  tempete() { this.tK = -99; this.enMer = false; this.recit([LARGE], () => { this.fondu = 1; this.kr.commence('leve', true); this.monter(); }); }
  apresTempete() { this.h.kraken = true; this.enMer = true; this.A.whales[0].mesh.visible = false; const v = this.v; v.mode = 'suis'; v.mesh.visible = true; if (this.h.etape === 13) this.avance(); }
  jet(x, z, k = 1) { for (let i = 0; i < 90; i++) { const a = Math.random() * TAU, s = Math.random() * 0.8; this.D.B.add(x + Math.cos(a) * 0.2, 0.15 + Math.random() * 0.4, z + Math.sin(a) * 0.2, (0.03 + Math.random() * 0.07) * k, this.temps() + Math.random() * 0.5, 1, Math.cos(a) * s, (4.5 + Math.random() * 4.5) * Math.sqrt(k), Math.sin(a) * s); } const d = Math.hypot(x - this.me.p.x, z - this.me.p.z); if (this.sound.ctx) this.sound.puff(900, 1.3, 0.5 * Math.exp(-d / 60), 0.5, 'bandpass', 500); }
  adieu() {
    this.tA = 0; const m = this.me.p, sud = V(0.15, 0, 1).normalize(); this.sud = sud; this.lieu = m.clone(); this.lieu.y = 0; const la = this.troupe[0].mesh.visible; this.troupe.forEach((w, i) => { if (la) { w.max = 4.6; w.haut = undefined; w.vis = null; return; } w.p.set(m.x + [-14, 6, 24][i], -13 - i * 2.5, Math.min(m.z + 78 + i * 9, 215)); w.v.set(0, 0, 0); w.yaw = Math.PI; w.mesh.visible = true; w.max = 4.6; w.vis = null; }); this.dire(DIRE.venus, 7); this.v.mode = 'libre'; this.dits = 0;
  }
  sceneAdieu(dt) {
    if (this.me.mode !== 'nage' && this.tA > 6) { if ((this.tT = (this.tT || 0) - dt) < 0) { this.tT = 9; this.tip('Plonge, ils sont juste dessous.', 5); } return; }
    const t = (this.tA += dt), m = this.me.p, v = this.v, L = this.lieu, dit = (k, x, d) => { if (this.dits === k) { this.dits++; this.dire(x, d); } }, G = V(L.x, 0, L.z);
    this.troupe.forEach((w, i) => { if (t < 40) w.T.set(G.x + [-13, 2, 17][i], -8.5 - i * 1.6 + Math.sin(t * 0.3 + i) * 0.8, G.z + 17 + i * 4); else { w.max = 5.2; w.T.copy(w.p).addScaledVector(this.sud, 30); w.T.y = -9 - (t - 40) * 0.12; } w.aller(dt, t); });
    if (t < 16) { v.T.copy(m).add(V(3.5, -1.2, 4)); v.vis = this.troupe[0].p; v.max = 4; } else if (t < 27) { dit(0, DIRE.hesite, 6); v.T.copy(this.troupe[1].p).add(V(-4, 1.5, -4)); v.vis = null; v.max = 5; } else if (t < 41) { if (t > 30) dit(1, DIRE.front, 7); const f = V(0, 0, -1).applyEuler(new THREE.Euler(this.me.pitch, this.me.yaw, 0, 'YXZ')); v.T.copy(m).addScaledVector(f, 4.1); v.T.y = Math.min(v.T.y, -1.1); v.vis = m.clone().add(V(Math.cos(this.me.yaw) * 2.2, 0.2, -Math.sin(this.me.yaw) * 2.2)); v.max = 6; if (t > 34) v.gai = 0.6; } else { dit(2, DIRE.part, 6); v.T.copy(this.troupe[0].p).add(V(6.5, 1.8, 1)); v.vis = null; v.max = 7.5; }
    v.haut = -0.9; v.aller(dt, t); if (this.sound.ctx) { this.tN = (this.tN ?? 6) - dt; if (this.tN < 0) { this.tN = 13; NOTES.forEach((q, k) => { const g = 0.13 * Math.exp(-this.troupe[0].p.distanceTo(m) / 90); this.sound.tone(q / 2, 2.6, g, 'sine', this.sound.rev, q / 2, k * 1.25); this.sound.tone(q, 2.6, g * 0.3, 'triangle', this.sound.rev, q, k * 1.25); }); } }
  }
  final() { this.h.fini = true; this.h.etape = 14; this.store(); const S = this.sound; [220, 261.63, 329.63, 293.66, 220].forEach((f, k) => S.ctx && S.tone(f, 4, 0.07, 'sine', S.rev, f, 1 + k * 1.3)); this.recit([], () => this.lettre(4, () => this.recit(FIN, () => this.recit(CREDIT, () => { this.troupe.forEach((w) => (w.mesh.visible = false)); this.v.mesh.visible = false; this.A.whales[0].mesh.visible = true; this.rentre(true); this.heure(0); }, 'grand')))); }

  /* ---------- interface ---------- */
  interface() {
    $('atelier').querySelector('.malle').addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; const k = b.dataset.k, h = this.h, n = MATERIEL[k].niv[h.mat[k] + 1]; if (!n || n.prix > h.coq) return; h.coq -= n.prix; h.mat[k]++; if (k === 'air') this.air = n.v; this.store(); this.sound.found(); this.atelier(); this.aff(); });
    $('repos').querySelector('.dormir').addEventListener('click', (e) => { const b = e.target.closest('button[data-h]'); if (b) this.dormir(+b.dataset.h); });
    $('atelier').querySelector('.pages').addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (b) { this.ouvrir(null); this.lettre(+b.dataset.p); } });
    const suite = () => this.suite?.(); $('recit').addEventListener('click', suite); $('lettre').addEventListener('click', suite); addEventListener('keydown', (e) => { if (this.recitOuvert && /^(Space|Enter|KeyE|Escape)$/.test(e.code) && !(this.cine.on && e.code === 'KeyE')) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) suite(); } }, true);
  }
  atelier() {
    const h = this.h; $('malleCoq').textContent = h.coq; $('atelier').querySelector('.malle').innerHTML = Object.entries(MATERIEL).map(([k, m]) => { const a = h.mat[k], n = m.niv[a + 1]; return `<article><div><h3>${m.nom}</h3><p>${m.quoi}</p></div><div class="crans">${m.niv.map((_, i) => `<i class="${i <= a ? 'ok' : ''}"></i>`).join('')}</div><p class="act">${m.niv[a].nom} <b>${m.niv[a].effet}</b></p>${n ? `<button type="button" data-k="${k}" ${n.prix > h.coq ? 'disabled' : ''}><span>${n.nom} <b>${n.effet}</b></span><em>${n.prix}</em></button>` : '<p class="max">Tu as ce qu’il y a de mieux.</p>'}</article>`; }).join('');
    $('atelier').querySelector('.pages').innerHTML = h.pages ? PAGES.slice(0, h.pages + (h.fini ? 1 : 0)).map((p, i) => `<button type="button" data-p="${i}">${p.titre}</button>`).join('') : '<p>Aucune pour l’instant.</p>';
  }
  aff() { if (!this.actif) return; $('objTexte').textContent = this.E.obj(); $('objectif').classList.toggle('vide', !this.E.obj()); $('objTouche').textContent = this.doigt ? { E: 'Plonger', T: 'Malle', G: 'Siffler', R: 'Sonar' }[this.touche] || '' : this.touche || ''; $('objTouche').hidden = !this.touche; $('nCoq').textContent = this.h.coq; $('nNoix').textContent = this.h.noix; $('besace').hidden = !this.h.carnet; const h = this.h; $('tSiffle').hidden = !h.pages; $('tSonar').hidden = h.etape < 1; $('tMalle').hidden = h.etape < 0; $('tManger').hidden = !h.carnet || !h.noix || h.faim > 0.92 && h.soif > 0.92; }
  dire(t, d = 5) { this.avis.dit('dire', t, d); }
  plus(f, d) { this.file.push([this.t + d, f]); }
  // Écran noir, une phrase après l'autre.
  recit(lignes, apres, cls = '') {
    const e = $('recit'); this.recitOuvert = true; e.className = 'la ' + cls; e.innerHTML = lignes.map((l) => `<p>${l}</p>`).join(''); const P = [...e.children]; let i = -1; const n = () => { clearTimeout(this.tR); i++; if (i < P.length) { P[i].classList.add('la'); this.tR = setTimeout(n, 2600 + P[i].textContent.length * 42); } else { this.suite = null; if (i === P.length && P.length) { /* dernière phrase lue */ } fin(); } }, fin = () => { this.recitOuvert = false; apres?.(); if (!this.recitOuvert) { e.className = ''; } }; this.suite = n; setTimeout(n, lignes.length ? 700 : 1300);
  }
  lettre(i, apres) { const p = i === 'mot' ? MOT : PAGES[i], e = $('lettre'); $('lNotes').hidden = i === 'mot'; this.recitOuvert = true; $('lTitre').textContent = p.titre; $('lTexte').innerHTML = p.texte.map((x) => `<p>${x}</p>`).join(''); $('lNotes').innerHTML = NOTES.map((_, k) => `<i class="${i > 3 || k <= i ? 'ok' : ''}" style="--y:${[0, 26, 58, 40][k]}%"></i>`).join(''); e.classList.add('la'); if (i < 4) this.sound.ctx && this.sound.on && setTimeout(() => NOTES.slice(0, i + 1).forEach((f, k) => this.sound.tone(f * 2, 1.8, 0.1, 'sine', this.sound.rev, f * 2, k * 0.55)), 700); this.suite = null; setTimeout(() => { this.suite = () => { this.suite = null; e.classList.remove('la'); this.recitOuvert = false; apres?.(); }; }, 900); }
  pres(p, d) { return Math.hypot(this.me.p.x - p.x, this.me.p.z - p.z) < d; }
  rentre(doux) { const m = this.me; this.monter(); this.corps.libre(); this.air = this.niv('air'); if (this.v.mode === 'suis' || this.v.mode === 'attend') { this.v.mode = 'suis'; this.v.p.set(this.boat.x - 5, -3, this.boat.z + 5); } this.fondu = doux ? 1 : this.fondu; }

  /* ---------- chaque image ---------- */
  step(dt, cam) {
    this.t += dt; this.dt = dt; const m = this.me; this.tSif = (this.tSif || 0) - dt; this.file = this.file.filter(([q, f]) => (q <= this.t ? (f(), false) : true)); if (!this.actif || this.kr?.actif) { const c = this.corps, r = c.step(dt, { under: m.under, court: m.court, vit: m.v.length(), prof: 0, bouteille: 1, air: 1, retenir: m.retenir, inspirer: false, gratuit: true }, { forme: 1, faim: 1, soif: 1 }); void r; m.respire = c.respire; m.effort = c.effort; $('souffle').classList.toggle('la', c.poumon < 0.985 && m.under); $('souffle').style.setProperty('--s', c.poumon); this.invitesLibres(m.p); this.fondu = Math.max(0, this.fondu - dt / 1.6); return; }
    const p = m.p, h = this.h, prof = Math.max(0, -p.y); if (!this.recitOuvert && this.E.test()) this.avance(); if (h.etape === 13 && m.mode === 'barre' && !this.recitOuvert && (this.tK += dt) > 2.4) this.tempete();
    if (h.etape === 5 && !h.dit.includes('ronds') && p.distanceTo(PLACES.epave.p) < 15) { h.dit.push('ronds'); this.dire(DIRE.ronds, 5.5); } if (h.etape === 12 || this.kr.rT > 0) this.kr.rode(dt, m);
    // air
    const max = this.niv('air'), lim = this.niv('tenue'), trop = prof > lim + 1; let bulle = 0; for (const s of this.souffles) if (s.distanceTo(p) < 3.2) bulle = 1;
    const co = this.corps, pose = this.recitOuvert, R = pose ? { use: 0 } : co.step(dt, { under: m.under, court: m.court, vit: m.mode === 'barre' ? 0 : m.v.length(), prof, bouteille: this.air, air: max, bulle, retenir: m.retenir, inspirer: m.inspirer && !m.under, gratuit: h.etape === 14 }, h); m.respire = co.respire; m.effort = co.effort; m.elan = co.vitesse(h); if (!pose && h.etape > DEBUT + 1) co.vie(dt, h);
    if (co.plein) { co.plein = false; if (!h.dit.includes('plein')) { h.dit.push('plein'); this.tip('Poumons pleins. Plonge.', 3, { vite: true }); } }
    if (!m.under) this.air = Math.min(max, this.air + dt * max / 7); else if (bulle) this.air = Math.min(max, this.air + dt * max / 11); else this.air = Math.max(0, this.air - R.use * (trop ? 5 : 1)); if (m.under && max && this.air <= 0 && !this.dejaVide) { this.dejaVide = 1; this.tip('Bouteille vide. Il te reste ton souffle : remonte !', 6, { vite: true }); } if (this.air > max * 0.2) this.dejaVide = 0;
    if (trop) { if ((this.tT = (this.tT || 0) - dt) < 0) { this.tT = 6; this.tip(`Ta combinaison ne tient que ${lim} m. Remonte.`, 4, { vite: true }); if (this.sound.ctx) this.sound.puff(240, 0.7, 0.4, 3, 'bandpass', 120); } } if (bulle && (this.air < max * 0.97 || co.poumon < 0.97)) this.tip('Tu fais le plein d’air.', 0.6, { fond: true });
    const k = max ? this.air / max : 1, bas = co.apnee ? co.poumon < 0.3 : k < 0.22; this.alerte += ((bas && m.under ? 1 : 0) * (0.65 + 0.35 * Math.sin(this.t * 4)) + (trop ? 0.7 : 0) - this.alerte) * Math.min(1, dt * 3); if (m.under && !this.dejaAir && (co.respire ? k < 0.25 : co.poumon < 0.32)) { this.dejaAir = 1; this.tip(co.respire ? 'Plus beaucoup d’air. Remonte, ou trouve des bulles.' : 'Remonte respirer.', 4, { vite: true }); } if (!m.under || k > 0.5 && co.poumon > 0.6) this.dejaAir = 0;
    if (co.poumon <= 0 && m.under && !this.evan) { this.evan = 0.01; this.dire(['suis', 'attend', 'guide'].includes(this.v.mode) ? DIRE.noyade : DIRE.corde, 5); } if (this.evan) { this.evan += dt / 1.8; this.fondu = Math.min(1, this.evan); if (this.evan >= 1.25) { this.evan = 0; this.rentre(true); } } else this.fondu = Math.max(0, this.fondu - dt / 1.6);
    // coquillages
    for (let i = 0; i < this.L.length; i++) if (!h.pris.includes(i) && this.L[i].distanceToSquared(p) < 2.9) { h.pris.push(i); h.coq++; this.store(); this.montre(); this.aff(); if (this.sound.ctx) { this.sound.tone(1318, 0.5, 0.08, 'sine', this.sound.rev); this.sound.tone(1976, 0.7, 0.06, 'sine', this.sound.rev, 1976, 0.08); } if (h.pris.length === 1) this.tip('Un coquillage. Ça s’échange dans la malle de Mamé, à bord de la pirogue.', 6); }
    this.virgule(dt, m); this.v.mesh.updateMatrixWorld(); this.filet.step(dt, this.v.mesh, p); if (h.etape === 14) this.sceneAdieu(dt); 
    if (this.fete > 0) { this.fete += dt; const w = U.uFete.value, W = PLACES.baleine.p, vise = [0, 9, 20, 34, 85][Math.min(4, this.chant || 4)]; if (h.etape === 11) w.set(W.x, W.y, W.z, w.w + (vise - w.w) * Math.min(1, dt * 0.55)); if (this.chant < 4) this.fete = Math.min(this.fete, 1); }
    if (!pose) h.temps = (h.temps || 0) + dt; this.invites(p); this.taille(dt, m, cam); this.sonar.step(dt, m, m.mode === 'nage' && !!this.E.sonar && !pose); this.repere(cam); this.besoins(h, dt); const anneau = $('souffle'); anneau.classList.toggle('la', !pose && (m.under ? max === 0 || co.poumon < 0.985 : m.mode === 'nage' && co.poumon < 0.97)); anneau.classList.toggle('bas', co.poumon < 0.32); anneau.style.setProperty('--s', co.poumon.toFixed(3)); $('air').hidden = !max; $('air').style.setProperty('--a', clamp(k)); const s = Math.max(0, Math.round(this.air / (1 + prof / 40) / (0.7 + co.effort * 1.1))); $('airT').textContent = `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; $('air').classList.toggle('bas', k < 0.25);
    if ((this.tAff = (this.tAff || 0) - dt) < 0) { this.tAff = 0.5; this.aff(); }
  }
  // Virgule prisonnier : il tire sur les cordes, plus fort quand il sent qu'elles cèdent.
  captif(dt, k) { const v = this.v, t = this.t; v.p.copy(this.nid).add(V(Math.sin(t * 1.7) * 0.05 + Math.sin(t * 9) * 0.07 * k, Math.sin(t * 1.1) * 0.08 + Math.sin(t * 7.3) * 0.06 * k, 0)); v.yaw = 0.4 + Math.sin(t * 0.9) * 0.06 + Math.sin(t * 8.1) * 0.10 * k; v.mesh.quaternion.setFromEuler(new THREE.Euler(Math.sin(t * 1.3) * 0.06 + Math.sin(t * 6.7) * 0.08 * k, v.yaw, Math.sin(t * 2.1) * 0.07 + Math.sin(t * 7.7) * 0.16 * k, 'YXZ')); v.mesh.updateMatrixWorld(); v.ph += dt * (1.6 + k * 7); if (this.tLibre !== undefined) this.tLibre += dt; }
  // E maintenu : la lame scie, un brin cède, la main passe au suivant.
  coupe(dt) {
    const h = this.h, F = this.filet, S = this.sound; if (this.tScie <= 0) this.tBrin = -0.35; this.tScie = 0.22; this.tBrin += dt; if ((this.tSon = (this.tSon || 0) - dt) < 0 && this.tBrin > 0) { this.tSon = 0.165; if (S.ctx && S.on) S.puff(2100 + Math.random() * 500, 0.10, 0.11, 1.8, 'bandpass', 1500); }
    if (this.tBrin < 0.36) return; this.tBrin = 0; const q = F.prochain(V()); F.main = null; F.tranche(); this.mains.secousse = 1; if (S.ctx && S.on) { S.puff(3200, 0.07, 0.34, 0.8, 'highpass', 5200); S.tone(170 + Math.random() * 60, 0.13, 0.07, 'triangle', S.master, 80); } for (let i = 0; i < 6; i++) this.D.B.add(q.x + (Math.random() - 0.5) * 0.12, q.y, q.z + (Math.random() - 0.5) * 0.12, 0.002 + Math.random() * 0.005, this.temps(), 0, (Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5);
    const tout = F.brin >= F.file.length; if (!tout && F.brin % PAR) return; h.filet = tout ? 3 : F.brin / PAR; this.v.gai = 1; this.cri(1.4); this.store(); this.aff(); if (S.ctx && S.on) S.tone([392, 440, 523.25][h.filet - 1], 1.6, 0.07, 'sine', S.rev); if (h.filet >= 3) { this.tLibre = 0; this.tScie = 0; this.lache = true; F.lache(); if (S.ctx && S.on) { S.puff(500, 1.1, 0.5, 0.5, 'lowpass', 180); S.breath(); } const c = this.nid; for (let i = 0; i < 60; i++) { const a = Math.random() * TAU, r = 0.5 + Math.random() * 0.6; this.D.B.add(c.x + Math.cos(a) * r, c.y - 0.3 + Math.random() * 0.9, c.z + Math.sin(a) * r * 1.8, 0.004 + Math.random() ** 2 * 0.02, this.temps() + Math.random() * 0.5, 0, Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8); } }
  }
  // Pendant la coupe, le plongeur se cale face au brin et on voit ses mains.
  taille(dt, m, cam) {
    const F = this.filet, on = (this.tScie -= dt) > 0 && this.h.etape === 2 && this.h.filet < 3; if (!on) { m.fige = null; if (this.h.etape === 2 && this.tLibre < 1.6) { const n = this.nid, d = this.recul ??= V().subVectors(m.p, n).setY(0).normalize(), o = n.clone().addScaledVector(d, 4.4).add(V(0, 0.55, 0)); o.y = Math.min(-0.6, Math.max(o.y, height(o.x, o.z) + 0.9)); m.fige = { p: o, yaw: Math.atan2(d.x, d.z), pitch: -0.14, k: 2.6 }; } else this.recul = null; F.main = null; if (this.mains.k > 0) this.mains.step(dt, cam, null, false); return; }
    const q = F.prochain(V()), n = F.dehors(q, V()), o = q.clone().addScaledVector(n, 0.66).add(V(0, 0.17, 0)); o.y = Math.max(o.y, height(o.x, o.z) + 0.75); const d = V().subVectors(q, o); d.y += 0.085; m.fige = { p: o, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
    const g = this.mains.step(dt, cam, q, true); if (g && this.mains.k > 0.7) { const l = F.a[F.file[Math.min(F.brin, F.file.length - 1)]], X = V(1, 0, 0).applyQuaternion(cam.quaternion), P = F.p, c = (k) => P[k * 3] * X.x + P[k * 3 + 1] * X.y + P[k * 3 + 2] * X.z, k = c(l[0]) < c(l[1]) ? l[0] : l[1], a = V().fromArray(P, k * 3); F.main = { k, p: a.lerp(g, 0.35) }; }
  }
  virgule(dt, m) {
    const v = this.v, p = m.p, h = this.h; v.mesh.visible = v.mode !== 'cache'; if (v.mode === 'cache' || h.etape === 14) return; const d = v.p.distanceTo(p); v.vis = p; this.tCri -= dt;
    if (v.mode === 'scene') return;
    if (v.mode === 'filet') { this.captif(dt, this.tLibre !== undefined ? 1 : this.tScie > 0 ? 0.45 : 0.16 + 0.5 * Math.max(0, Math.sin(this.t * 0.7)) ** 12); v.anime(dt); if (this.tCri < 0) { this.tCri = 4.5 + Math.random() * 3; if (h.etape >= 1) this.cri(1.2); } return; }
    if (this.tCri < 0) { this.tCri = 9 + Math.random() * 12; this.cri(0.8); v.gai = Math.max(v.gai, 0.5); } const cp = Math.cos(m.pitch), f = V(-Math.sin(m.yaw) * cp, Math.sin(m.pitch), -Math.cos(m.yaw) * cp), r = V(Math.cos(m.yaw), 0, -Math.sin(m.yaw)); v.haut = -0.8; v.roll *= Math.exp(-dt * 1.5);
    if (p.z < -114 && v.mode !== 'guide') { v.max = 4; v.T.set(clamp(p.x, -62, -8) + Math.cos(this.t * 0.3) * 6, -1.6, -115 + Math.sin(this.t * 0.3) * 4); v.aller(dt, this.t); return; } // il attend devant la plage
    if (v.mode === 'joie') { v.tm -= dt; const a = this.t * 1.25; v.max = 6.5; v.T.set(p.x + Math.cos(a) * 5.5, p.y + Math.sin(a * 1.7) * 1.4, p.z + Math.sin(a) * 5.5); if (v.tm < 0) v.mode = v.suite || 'suis'; }
    else if (v.mode === 'guide') { v.max = 4.8; const q = v.but, D = v.p.distanceTo(q); if (d > 15 && D > 6) { v.T.copy(v.p).lerp(p, 0.05); if (this.tCri > 5) this.tCri = 2.5; } else v.T.set(q.x, q.y + 2, q.z); }
    else if (p.y < -61) { if (v.mode !== 'attend') { v.mode = 'attend'; if (!h.dit.includes('limite')) { h.dit.push('limite'); this.dire(DIRE.limite, 6); } } v.max = 3; v.T.set(p.x + Math.cos(this.t * 0.25) * 7, -54, Math.min(p.z, edge(p.x) + 90) + Math.sin(this.t * 0.25) * 7); }
    else { if (v.mode === 'attend') { v.mode = 'joie'; v.tm = 5; v.gai = 1; this.cri(1.2); if (!h.dit.includes('retour')) { h.dit.push('retour'); this.dire(DIRE.retour, 4); } return; } // il reste à portée de main, joue, et monte respirer
      v.resp = (v.resp ?? 40) - dt; v.jeu = (v.jeu ?? 16) - dt; v.max = clamp(m.v.length() * 1.15 + 2.2, 3, 11); if (v.resp < 0) { v.haut = -0.15; v.max = 5; v.T.set(p.x + f.x * 7 + r.x * 5, 0.2, p.z + f.z * 7 + r.z * 5); if (v.p.y > -0.75) { v.resp = 45 + Math.random() * 25; this.jet(v.p.x + Math.sin(v.yaw) * 1.2, v.p.z + Math.cos(v.yaw) * 1.2, 0.45); } if (v.resp < -14) v.resp = 45; }
      else if (v.jeu < 0) { if (v.jeu < -6) { v.jeu = 14 + Math.random() * 16; } v.max = 6; const a = this.t * 1.1; v.T.set(p.x + Math.cos(a) * 5.6, p.y + Math.sin(a * 1.6) * 1.5, p.z + Math.sin(a) * 5.6); if (v.jeu < -2 && v.jeu > -4.2) v.roll = (-(v.jeu + 2) / 2.2) * TAU; }
      else { const s = Math.sin(this.t * 0.13) > 0 ? 1 : -1; v.T.copy(p).addScaledVector(f, 4.2).addScaledVector(r, 3.8 * s); v.T.y += 0.4 + Math.sin(this.t * 0.6) * 0.5; } }
    if (d < 2.6 && v.mode !== 'calin') { const q = V().subVectors(v.p, p).normalize(); v.p.addScaledVector(q, (2.6 - d) * Math.min(1, dt * 4)); } v.aller(dt, this.t);
  }
  invites(p) {
    let i = null; const h = this.h; if (this.recitOuvert) { this.inviter(null); return; }
    if (h.etape === 2 && h.filet < 3) { const F = this.filet; F.vise(p); if (this.tScie > 0 || F.prochain(V()).distanceTo(p) < 3) i = { t: F.brin ? 'Continuer à couper' : 'Couper le filet', b: 'Couper', tenu: (dt) => this.coupe(dt), prog: (F.brin % PAR) / PAR }; }
    this.bout.forEach((b, k) => { if (h.pages === k && this.flacons[k].visible && p.distanceTo(b) < 3 && (k || h.etape >= 3) && (k !== 1 || h.etape >= 5) && (k !== 2 || h.etape >= 8) && (k !== 3 || h.etape >= 10)) i = { t: 'Ouvrir la bouteille', b: 'Ouvrir', d: 0.5, f: () => { this.flacons[k].visible = false; this.lettre(k, () => { h.pages = k + 1; this.store(); this.atelier(); if (k === 0) this.plus(() => this.tip('Tu connais la première note. Appuie sur G pour la siffler.', 6), 1); }); } }; });
    this.inviter(i || (this.me.mode === 'marche' && this.aTerre(p)) || this.bord(p));
  }
  // Monter à bord, ou quitter la pirogue.
  bord(p) {
    const P = this.P, m = this.me; if (m.mode === 'barre') { const sec = P.auPonton() || P.prof() < 1.15; if (Math.abs(P.v) > 5.5) return null; return { t: P.auPonton() ? 'Descendre sur le ponton' : sec ? 'Descendre à terre' : Math.abs(P.v) > 1.2 ? 'Jeter l’ancre et plonger' : 'Plonger', b: sec ? 'Descendre' : 'Plonger', d: 0, f: () => this.quitter() }; }
    return Math.hypot(p.x - P.p.x, p.z - P.p.z) < (m.mode === 'marche' ? 4.6 : 4.2) && p.y > -2.6 && !this.recitOuvert ? this.actif && !this.h.carnet ? { t: 'Le carnet de Mamé est resté sur la table', non: true } : { t: 'Monter à bord', b: 'Embarquer', d: 0, f: () => { this.monter(); if (this.actif) this.store(); } } : null;
  }
  invitesLibres(p) { this.inviter(this.recitOuvert ? null : this.kr?.actif ? this.kr.invite() : this.bord(p)); }
  aTerre(p) {
    const h = this.h, S = this.sound, D = this.D.C, L = LIEUX, pres = (q, d) => Math.hypot(p.x - q.x, p.z - q.z) < d && Math.abs(p.y - q.y) < 1.7;
    if (!h.carnet && pres(L.carnet, 1.5)) return { t: 'Prendre le carnet de Mamé', b: 'Prendre', d: 0.4, f: () => { this.recitOuvert = true; this.suite = null; this.livre.prend(D.carnet); D.carnet.visible = false; this.plus(() => this.lettre('mot', () => { this.livre.range(); h.carnet = true; this.store(); this.aff(); this.plus(() => this.tip('Touche C pour ouvrir le carnet.', 8), 0.8); }), 1.75); } };
    if (!h.carnet) return null;
    if (pres(L.jarre, 1.45)) return { t: 'Boire à la jarre', b: 'Boire', d: 0.7, f: () => { h.soif = 1; h.bu = true; S.boire(); this.store(); this.tip('De l’eau de pluie, bien fraîche.', 3, { vite: true }); } };
    if (pres(L.foyer, 1.9)) return h.noix >= 2 ? { t: 'Cuisiner deux noix de coco', b: 'Cuisiner', d: 1.2, f: () => { h.noix -= 2; h.faim = 1; h.soif = Math.min(1, h.soif + 0.2); h.repas = true; h.mange = true; S.manger(); this.store(); this.aff(); this.tip('Un repas chaud. Tu tiendras ton souffle plus longtemps, jusqu’à ce que tu dormes.', 6, { vite: true }); } } : { t: 'Il faut deux noix de coco pour cuisiner. Il y en a sous les palmiers', non: true };
    if (pres(L.lit, 1.55)) return h.etape < -2 ? null : { t: 'Dormir', d: 0.6, f: () => { if (h.etape === 6) this.nuit(); else if (h.etape < 12 && h.etape >= 0) this.dormir(0); else this.ouvrir('repos'); } };
    for (let k = 0; k < D.noix.L.length; k++) if (!h.noixPrises.includes(k) && pres(D.noix.L[k], 1.5)) return { t: 'Ramasser la noix de coco', b: 'Ramasser', d: 0.25, f: () => { h.noixPrises.push(k); h.noix++; D.noix.montre(h.noixPrises); S.pas('bois', 0.7); this.store(); this.aff(); if (!h.dit.includes('noix')) { h.dit.push('noix'); this.tip('Appuie sur V pour manger une noix de coco, à terre ou à bord.', 6); } } };
    return null;
  }
  manger() { const h = this.h; if (!this.actif || this.recitOuvert) return; if (this.me.mode === 'nage') { this.tip('Pas dans l’eau. Monte à bord ou va à terre.', 3, { vite: true }); return; } if (!h.noix) { this.tip('Plus de noix de coco. Il y en a sous les palmiers de l’île.', 4, { vite: true }); return; } if (h.faim > 0.92 && h.soif > 0.92) { this.tip('Tu n’as ni faim ni soif.', 3, { vite: true }); return; } h.noix--; h.faim = Math.min(1, h.faim + 0.35); h.soif = Math.min(1, h.soif + 0.3); h.mange = true; this.sound.manger(); this.store(); this.aff(); this.tip('Une noix de coco. Moins faim, moins soif.', 3, { vite: true }); }
  malle() { if (!this.actif || this.kr?.actif) return; if (this.me.mode !== 'barre') { this.tip('La malle de Mamé est à bord de la pirogue.', 3, { vite: true }); return; } this.atelier(); this.ouvrir('atelier'); }
  besoins(h, dt) {
    for (const [k, n] of [['soif', 'bSoif'], ['faim', 'bFaim'], ['forme', 'bForme']]) { const e = $(n); e.style.setProperty('--v', h[k].toFixed(3)); e.classList.toggle('bas', h[k] < 0.22); }
    if (this.recitOuvert || (this.tBes = (this.tBes ?? 20) - dt) > 0) return; this.tBes = 1; const dit = (t) => { this.tBes = 150; this.tip(t, 7); }; if (h.soif < 0.2) dit(h.noix ? 'Tu as soif. Ouvre une noix de coco (V), ou va boire à la cabane.' : 'Tu as soif. Il y a de l’eau à la cabane.'); else if (h.faim < 0.2) dit(h.noix ? 'Tu as faim. Mange une noix de coco (V), ou rentre cuisiner.' : 'Tu as faim. Il y a des noix de coco sous les palmiers.'); else if (h.forme < 0.2) dit('Tu fatigues, ton souffle raccourcit. Le lit de la cabane t’attend.');
  }
  inviter(i) {
    const e = $('invite'); if (i?.non) { const neuf = this.nonVu !== i.t && !this.vientAgir; if (neuf) { this.nonVu = i.t; this.tNon = 5; if (this.doigt) this.tip(i.t, 4.5, { vite: true }); } this.tNon -= this.dt || 0; if (this.doigt || !neuf && (this.vientAgir || this.tNon <= 0)) i = null; this.tLoin = 1; } else if (i) { this.vientAgir = false; this.nonVu = null; } else if ((this.tLoin = (this.tLoin ?? 0) - (this.dt || 0)) < 0) { this.vientAgir = false; this.nonVu = null; }
    e.classList.toggle('la', !!i); e.classList.toggle('non', !!i?.non); e.classList.toggle('bas', this.tScie > 0); if (!i) { this.hold = 0; this.inv = null; return; } if (this.inv?.t !== i.t) { this.hold = 0; $('iTexte').textContent = i.t; } this.inv = i; const on = this.K.e && !this.lache && !i.non; if (i.tenu) { if (!this.K.e) this.lache = false; if (on) i.tenu(this.dt); this.hold = 0; e.style.setProperty('--h', i.prog); return; } if (!this.K.e) this.lache = false; this.hold = on ? this.hold + this.dt / Math.max(0.01, i.d) : Math.max(0, this.hold - this.dt * 1.8); e.style.setProperty('--h', clamp(this.hold)); if (this.hold >= 1) { this.hold = 0; this.lache = true; this.vientAgir = true; this.tLoin = 1; i.f(); }
  }
  repere(cam, but) {
    const e = $('repere'), c = this.save.repere !== false && !this.recitOuvert && (but === undefined ? this.E.cible?.() : but); if (!c) { e.classList.remove('la'); return; } const d = c.distanceTo(this.me.p); if (d < (this.me.mode === 'marche' ? 2 : 4.5)) { e.classList.remove('la'); return; } const q = c.clone().project(cam), W = innerWidth / 2, H = innerHeight / 2; let x = q.x * W, y = -q.y * H; const der = q.z > 1; if (der) { x = -x; y = -y; } const mx = W - 70, my = H - 110, k = Math.max(Math.abs(x) / mx, Math.abs(y) / my), hors = der || k > 1; if (hors) { x /= k; y /= k; } e.classList.add('la'); e.classList.toggle('hors', hors); e.style.transform = `translate(${W + x}px,${H + y}px)`; e.style.setProperty('--r', Math.atan2(y, x) + 'rad'); $('rDist').textContent = d < 1000 ? Math.round(d) + ' m' : '';
  }
}
