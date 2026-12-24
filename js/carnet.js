// Le carnet de Mamé, qu'on tient devant soi : la couverture s'ouvre, les pages tournent, et les dessins s'y tracent au crayon.
import * as THREE from '../lib/three.module.min.js';
import { Build, clamp, lerp, smooth } from './geo.js';
import { seaMat } from './sea.js';
import { planche } from './cabane.js';
import { DOUBLES, HP, LP, dit, peint, police, sujet } from './pages.js';

const L = 0.150, H = 0.212, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, OUVERT = 3.02, QE = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
function couverture() { // cuir, queue de baleine et titre à la main
  const c = document.createElement('canvas'); c.width = 512; c.height = 724; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8;
  const peint = () => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 724); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 9; g.beginPath(); const P = [[256, 430], [244, 360], [222, 300], [160, 252], [88, 226], [74, 236], [104, 276], [170, 296], [234, 280], [256, 258], [278, 280], [342, 296], [408, 276], [438, 236], [424, 226], [352, 252], [290, 300], [268, 360], [256, 430]]; P.forEach((p, i) => { if (!i) g.moveTo(...p); else { const a = P[i - 1]; g.quadraticCurveTo(a[0], a[1], (a[0] + p[0]) / 2, (a[1] + p[1]) / 2); } }); g.stroke(); g.lineWidth = 4; g.strokeRect(28, 28, 456, 668); g.font = '300 74px Ecriture, cursive'; g.textAlign = 'center'; g.fillText('Carnet', 256, 566); t.needsUpdate = true; };
  peint(); police().then(peint); return t;
}
// X : ce que le jeu raconte au carnet. etat() (espèces vues, notes, Virgule), traces() et marque(id) (dessins déjà faits), son(nom), lu(d), leger.
export class Livre {
  constructor(scene, geoMain, matMain, X) {
    this.X = X; const g = (this.g = new THREE.Group()), gen = (this.gen = planche()), mat = (o) => seaMat({ ...o, defines: { DEVANT: 1 } }); g.visible = false; scene.add(g);
    const pose = (geo, m0, dans = g) => { const m = new THREE.Mesh(geo, m0); m.frustumCulled = false; m.userData.ombre = false; dans.add(m); return m; };
    // couvertures : une plaque arrondie ; aux.x = 1 sur la face extérieure
    const plat = (dos) => { const b = new Build(), l = L + 0.006, h = H + 0.010, e = 0.0022; for (const s of [1, -1]) b.grid(20, 20, (u, v) => { const x = u * l, y = (v - 0.5) * h, r = 0.010, ax = Math.max(0, x - (l - r)), ay = Math.max(0, Math.abs(y) - (h / 2 - r)), d = Math.hypot(ax, ay), k = d > r ? r / d : 1; return [ax > 0 && ay > 0 ? l - r + ax * k : x, ax > 0 && ay > 0 ? Math.sign(y) * (h / 2 - r + ay * k) : y, s * e / 2, dos ? 1 - u : u, 1 - v, s === (dos ? -1 : 1) ? 1 : 0]; }); b.tube([[l, -h / 2 + 0.01, 0], [l, 0, 0], [l, h / 2 - 0.01, 0]], () => e * 0.62, 6, () => [2]); for (const y of [-1, 1]) b.tube([[0.001, y * h / 2, 0], [l / 2, y * h / 2, 0], [l - 0.01, y * h / 2, 0]], () => e * 0.62, 6, () => [2]); return b.build(); };
    const cuir = mat({ uniforms: { tCouv: { value: couverture() } }, fpars: 'uniform sampler2D tCouv;', frag: 'float a; N=grain(t_peau,14.,.55,a); float n=texture2D(uNoise,vL.xy*7.).g; alb=mix(vec3(.17,.045,.028),vec3(.42,.13,.07),a*.65+n*.35); if(vAux.x>.5&&vAux.x<1.5){ float d=texture2D(tCouv,vUv).r; alb=mix(alb,vec3(.93,.72,.36),d*.9); vec2 q=min(vUv,1.-vUv); alb=mix(alb,vec3(.62,.36,.22),smoothstep(.05,.0,min(q.x,q.y))*n*.9); } else if(vAux.x<.5) alb=vec3(.80,.72,.55)*(.8+.3*n); gloss=.45; emi=alb*.05;' });
    this.dos = pose(plat(true), cuir); this.dos.position.z = -0.0165; this.plat = new THREE.Group(); g.add(this.plat); pose(plat(false), cuir, this.plat);
    const t = new Build(); t.grid(10, 1, (u, v) => { const a = (u - 0.5) * PI; return [-0.0035 * Math.cos(a) - 0.0005, (v - 0.5) * (H + 0.010), -0.0078 + Math.sin(a) * 0.0088, u, v, 0.6]; }); this.tranche = pose(t.build(), cuir);
    // Le papier rend directement sa couleur d'écran (alpha 0, voir la passe finale). uLu : 0 éclairé par le lieu, 1 toujours lisible, même au fond la nuit.
    this.uLu = { value: 0 }; const papier = (o) => mat({ ...o, uniforms: { ...o.uniforms, uLu: this.uLu }, fpars: `uniform float uLu,uExpo; ${o.fpars}`, raw: 'if(dot(N,cameraPosition-P)<0.) N=-N; vec3 pl=pow(alb,vec3(2.2)),c=shade(pl,N,P,0.,.45,pl*.07)*uExpo; c=tone(c); c=mix(c,c*c*(3.-2.*c),.42); gl_FragColor=vec4(mix(c,pl*(.74+.26*max(dot(N,normalize(cameraPosition-P)),0.)),uLu),0.);' });
    const TR = 'N=normalize(cross(dFdx(P),dFdy(P))); if(vAux.x>.5) alb=vec3(.90,.84,.70)*(.78+.24*step(.5,fract(vUv.x*22.))); else { alb=texture2D(tP,vUv).rgb*(.80+.20*smoothstep(.0,.13,vAux.y)); }';
    const bloc = (gauche) => { const b = new Build(); b.grid(12, 1, (u, v) => [u * L, (v - 0.5) * H, 1, gauche ? 1 - u : u, 1 - v, 0, u]); b.grid(1, 1, (u, v) => [L, (v - 0.5) * H, u, u, v, 1]); for (const s of [-1, 1]) b.grid(12, 1, (u, v) => [u * L, s * H / 2, v, v, u, 1]); return b.build(); };
    const page = () => { const u = { tP: { value: gen } }, m = papier({ uniforms: u, fpars: 'uniform sampler2D tP;', frag: TR }); m.userData.t = u.tP; return m; };
    this.droite = pose(bloc(false), page()); this.gauche = pose(bloc(true), page(), this.plat);
    // feuilles libres, souples : recto A, verso B
    const f = new Build(); f.grid(16, 3, (u, v) => [u * L, (v - 0.5) * H, 0, u, 1 - v, 0, u]); const fg = f.build(), q4 = () => ({ value: new THREE.Vector4(0, 0, 1, 1) });
    this.feuilles = [0, 1, 2, 3].map(() => { const u = { uT: { value: 0 }, uP: { value: 0 }, uZ: { value: 0 }, tA: { value: gen }, tB: { value: gen }, uA: q4(), uB: q4() }; const m = pose(fg, papier({ uniforms: u, vpars: 'uniform float uT,uP,uZ;', local: `{ float c=uP+.001,f=uT*${OUVERT}; float a0=f-.5*c,a=a0+c*aux.y; p=vec3((sin(a)-sin(a0))/c*${L},position.y,(cos(a0)-cos(a))/c*${L}+uZ); n=vec3(-sin(a),0.,cos(a)); }`, fpars: 'uniform sampler2D tA,tB; uniform vec4 uA,uB;', frag: 'if(!gl_FrontFacing) alb=texture2D(tA,uA.xy+vUv*uA.zw).rgb; else alb=texture2D(tB,uB.xy+vec2(1.-vUv.x,vUv.y)*uB.zw).rgb; alb*=.80+.20*smoothstep(.0,.13,vAux.y);' })); m.visible = false; return { m, u, t: 0, sens: 0, dir: 1, quand: 0, A: null, B: null, fin: null, dit: false }; });
    const r = new Build(); r.grid(3, 12, (u, v) => [0.009 + (u - 0.5) * 0.0036 + 0.0035 * Math.sin(v * 4.2) - 0.004, H / 2 + 0.004 - v * (H + 0.045), 0.0012 + 0.004 * Math.sin(v * 3), u, v, 0]); this.ruban = pose(r.build(), mat({ frag: 'float b=vUv.x*(1.-vUv.x)*4.; alb=vec3(.15,.020,.017)*(.7+.5*texture2D(uNoise,vUv*vec2(1.,8.)).a)*(.55+.45*b); sss=.4; gloss=.1; emi=alb*.05;' }));
    const gant = new THREE.ShaderMaterial({ uniforms: matMain.uniforms, defines: { ...matMain.defines, DEVANT: 1 }, side: matMain.side, vertexShader: matMain.vertexShader, fragmentShader: matMain.fragmentShader }); this.mains = [-1, 1].map((s) => { const m = pose(geoMain, gant); m.scale.x = s; return m; });
    // les pages peintes : deux posées, deux qui volent
    const e = (this.ech = X.leger ? 0.72 : 1); this.pool = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = LP * e | 0; c.height = HP * e | 0; const x = new THREE.CanvasTexture(c); x.flipY = false; x.anisotropy = 8; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; return { c, g: c.getContext('2d'), t: x, p: -1, a: 1, cle: '' }; });
    this.k = this.o = this.but = this.t = this.d = this.vL = this.cV = this.coup = this.apres = 0; this.lire = false; this.seule = false; this.cote = 1; this.vise = -1; this.file = null; this.trace = null; this.depart = null; this.G = this.D = null; this.cadre = { x: 0, y: 0, w: 0.95, h: 0.95 }; this.bord = [0, 0, 0, 0]; this.montre(0); police().then(() => { this.pool.forEach((q) => (q.p = -1)); if (!this.vole) this.montre(this.d); });
  }
  get visible() { return this.g.visible; }
  get vole() { return this.feuilles.some((f) => f.sens); }
  get mots() { const E = this.X.etat(); return `${dit(this.d * 2, E)} ${dit(this.d * 2 + 1, E)}`; }

  /* ---------- les pages ---------- */
  encre(p, a) { const pris = new Set([this.G, this.D]); for (const f of this.feuilles) if (f.sens) pris.add(f.A).add(f.B); const q = this.pool.find((x) => x.p === p && x.a === a && x.cle === this.cle) || this.pool.find((x) => !pris.has(x)) || this.pool[0]; if (q.p !== p || q.a !== a || q.cle !== this.cle) this.peins(q, p, a); return q; }
  peins(q, p, a) { q.g.setTransform(this.ech, 0, 0, this.ech, 0, 0); q.plume = peint(q.g, p, this.X.etat(), a); q.p = p; q.a = a; q.cle = this.cle; q.t.needsUpdate = true; }
  neuve(p) { const id = sujet(p), E = this.X.etat(); return !!id && (id === 'virgule' ? E.virgule > 0 : E.vus.includes(id)) && !this.X.traces().includes(id); } // vue, mais pas encore dessinée devant nous
  page(p) { return this.encre(p, this.neuve(p) ? 0 : 1); }
  mets(c, q) { this[c] = q; (c === 'G' ? this.gauche : this.droite).material.userData.t.value = q.t; }
  montre(d) { const E = this.X.etat(); this.cle = `${E.vus.length}/${E.virgule}/${E.qui}`; this.d = d; this.trace = null; this.G = this.D = null; const g = this.page(2 * d); this.mets('G', g); this.mets('D', this.page(2 * d + 1)); this.X.lu?.(d); }
  // Une feuille s'envole : sens 1 vers la gauche (on avance), -1 vers la droite.
  vol(i, sens, quand, A, B, fin = null) { const f = this.feuilles[i], w = (n, q) => { f.u['t' + n].value = q ? q.t : this.gen; f.u['u' + n].value.set(q ? 0 : 0.5 * (i & 1), q ? 0 : 0.5 * ((i >> 1) & 1), q ? 1 : 0.5, q ? 1 : 0.5); }; f.sens = f.dir = sens; f.quand = this.t + quand; f.t = sens > 0 ? 0 : 1; f.A = A; f.B = B; f.fin = fin; f.dit = false; w('A', A); w('B', B); f.m.visible = true; }
  pose_() { for (const f of this.feuilles) { f.sens = 0; f.fin = null; f.m.visible = false; } this.file = null; this.trace = null; }
  // Aller à la double page d ; si elle est loin, quelques feuilles filent d'abord.
  va(d, cote) {
    d = clamp(d, 0, DOUBLES - 1); if (this.vole) { this.file = [d, cote]; return true; } if (cote !== undefined) this.cote = cote; if (d === this.d) return false; const s = Math.sign(d - this.d), n = Math.min(3, Math.abs(d - this.d) - 1), vG = this.G, vD = this.D; this.trace = null; this.d = d;
    for (let i = 0; i < n; i++) this.vol(i, s, i * 0.075, s > 0 && !i ? vD : null, s < 0 && !i ? vG : null);
    if (s > 0) { this.vol(3, 1, n * 0.075, n ? null : vD, null); const g = this.page(2 * d); this.vol(3, 1, n * 0.075, n ? null : vD, g, () => this.mets('G', g)); this.mets('D', this.page(2 * d + 1)); }
    else { this.vol(3, -1, n * 0.075, null, n ? null : vG); const r = this.page(2 * d + 1); this.vol(3, -1, n * 0.075, r, n ? null : vG, () => this.mets('D', r)); this.mets('G', this.page(2 * d)); }
    this.X.lu?.(d); return true;
  }
  tourne(s) { if (this.seule && this.vole) return; if (this.seule && !this.vole && this.cote !== (s > 0 ? 1 : 0)) { this.cote = s > 0 ? 1 : 0; this.X.son('page'); this.X.lu?.(this.d); return; } const d = (this.file?.[0] ?? this.d) + s; if (d < 0 || d >= DOUBLES) { this.coup = s; return; } this.va(d, s > 0 ? 0 : 1); }

  /* ---------- le prendre, le ranger ---------- */
  sort(d = this.d, vise = -1, calme = false) { this.but = 1; this.t = 0; this.depart = null; this.pose_(); this.vise = vise; if (vise >= 0) this.cote = vise & 1; this.montre(d); if (!calme) [0, 1, 2, 3].forEach((i) => this.vol(i, 1, 0.30 + i * 0.10, null, i === 3 ? this.G : null)); this.X.son('sort'); }
  // Le prendre là où il est posé, ouvert à la dernière page de Mamé, et revenir au début.
  prend(objet) { this.but = 1; this.t = 0; this.pose_(); objet.updateMatrixWorld(); this.depart = { p: V(), q: new THREE.Quaternion() }; objet.matrixWorld.decompose(this.depart.p, this.depart.q, V()); this.depart.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0, 0))); this.k = 0; this.o = 1; this.g.visible = true; this.montre(DOUBLES - 1); this.apres = 0.55; this.X.son('sort'); }
  range() { if (!this.but) return; this.but = 0; this.t = 0; this.depart = null; this.apres = 0; this.pose_(); this.X.son('range'); }
  cache() { this.but = this.k = this.apres = 0; this.d = 0; this.vise = -1; this.g.visible = false; this.pose_(); }

  step(dt, cam, calme) {
    if (!this.but && this.k < 0.004) { this.g.visible = false; this.k = 0; return; } this.g.visible = true; this.t += dt; const fin = calme ? 1 : 1 - Math.exp(-dt * (this.but ? 6.2 : 9));
    this.k += (this.but - this.k) * fin; const veut = this.but ? (this.depart || this.t > 0.24 || calme ? 1 : 0) : 0; this.o += (veut - this.o) * (calme ? 1 : 1 - Math.exp(-dt * (veut ? 7 : 13)));
    if (this.apres && this.t > this.apres) { this.apres = 0; this.va(0); }
    let vole = false; for (const f of this.feuilles) { if (!f.sens) continue; if (this.t < f.quand) { vole = true; continue; } if (!f.dit) { f.dit = true; this.X.son('page'); } f.t = clamp(f.t + f.sens * dt * (calme ? 99 : 2.6)); if (f.sens > 0 ? f.t >= 1 : f.t <= 0) f.sens = 0; else vole = true; }
    if (!vole) { for (const f of this.feuilles) { f.fin?.(); f.fin = null; f.m.visible = false; } if (this.file) { const [d, c] = this.file; this.file = null; this.va(d, c); } }
    if (this.lire && this.but && this.k > 0.93 && this.o > 0.96) this.crayon(dt, calme);
    // les pièces
    this.plat.rotation.y = -this.o * OUVERT; this.droite.scale.z = 0.0145; this.droite.position.z = -0.0152; const g = 0.0135 * smooth(0.35, 1, this.o); this.gauche.visible = g > 0.0005; this.gauche.scale.z = -Math.max(0.0001, g); this.gauche.position.z = -0.0012; { const a = smooth(0.15, 1, this.o); this.plat.position.set(0, 0, lerp(0.0014, -0.0163, a)); this.tranche.scale.z = lerp(1, 0.12, a); this.tranche.position.z = lerp(0, -0.0155, a); } // le dos s'aplatit, les deux pages arrivent au même niveau
    this.feuilles.forEach((f, i) => { if (!f.m.visible) return; const e = f.t < 0.5 ? 2 * f.t * f.t : 1 - 2 * (1 - f.t) ** 2, h = (f.t < 0.5) === (f.dir > 0) ? 4 - i : i + 1; f.u.uT.value = Math.min(e, this.o * 1.02); f.u.uP.value = f.dir * 1.25 * Math.sin(f.t * PI) + 0.001; f.u.uZ.value = -0.0003 + h * 0.00035; });
    this.ruban.visible = this.o > 0.4 && this.d === DOUBLES - 1 && !vole; this.ruban.position.z = 0.0028;
    // la pose : à la main dans l'histoire ; en lecture, la double page remplit la place libre (une page à la fois sur un écran étroit)
    const q = cam.quaternion, as = cam.aspect, h = Math.tan(cam.fov * PI / 360), K = this.cadre; if (this.but) { this.vL = lerp(this.vL, this.lire ? 1 : 0, this.k < 0.02 ? 1 : fin); this.seule = this.lire && as < 1.02; } const vL = this.vL, dL = Math.max(H * 1.075 / (2 * h * K.h), (this.seule ? L * 1.08 : L * 2.12) / (2 * h * as * K.w)), D = lerp(0.47 * 0.65 / h, dL, vL);
    this.cV = lerp(this.cV, this.seule ? (this.cote ? -L / 2 : L / 2) : 0, fin * 0.8); this.coup *= Math.exp(-dt * 8); this.uLu.value = this.o * smooth(0.15, 0.7, this.k) * vL; const X = V(1, 0, 0).applyQuaternion(q), Y = V(0, 1, 0).applyQuaternion(q), Z = V(0, 0, 1).applyQuaternion(q), s = Math.sin(this.t * 1.1) * 0.0025 * (1 - vL);
    const cible = V().copy(cam.position).addScaledVector(Z, -D).addScaledVector(X, L * 0.5 * (this.o - 1) + this.cV + (K.x * h * D * as) * vL - this.coup * 0.006).addScaledVector(Y, lerp(-0.012, K.y * h * D, vL) + s), qc = q.clone().multiply(QE(lerp(-0.30, -0.045, vL) - (1 - this.k) * 0.5, lerp(0.05, -0.0608 * this.o * (this.seule ? 0 : 1), vL) + this.coup * 0.05, lerp(-0.02, 0, vL) + (1 - this.o) * 0.10));
    if (this.depart && this.but) { const a = smooth(0, 1, this.k); this.g.position.copy(this.depart.p).lerp(cible, a).addScaledVector(Y, Math.sin(a * PI) * 0.05); this.g.quaternion.copy(this.depart.q).slerp(qc, a); } else { this.g.position.copy(cible).addScaledVector(Y, -(1 - smooth(0, 1, this.k)) * 0.52); this.g.quaternion.copy(qc); }
    // deux mains qui tiennent les bords
    const m = this.depart ? smooth(0.55, 0.95, this.k) : 1; this.mains.forEach((w, i) => { const c = i ? 1 : -1, bx = i ? L + 0.004 : lerp(0.004, -L - 0.004, smooth(0.45, 1, this.o)); w.position.set(bx + c * lerp(0.012, 0.030, vL), -H * 0.36 - vL * 0.24 - (1 - m) * 0.4, -0.010); w.quaternion.copy(QE(0.62, c * 0.34, c * 0.10)); });
    this.g.updateMatrixWorld(); const a = V(this.seule ? this.cote * L : L + 0.002, H / 2, 0).applyMatrix4(this.g.matrixWorld).project(cam), b = V(this.seule ? (this.cote - 1) * L : -L, -H / 2, 0).applyMatrix4(this.g.matrixWorld).project(cam); this.bord = [a.x, a.y, b.x, b.y];
  }
  // Les dessins neufs se tracent l'un après l'autre, celui qu'on est venu voir d'abord.
  crayon(dt, calme) {
    if (!this.trace) { if (this.vole) return; const P = this.seule ? [this.d * 2 + this.cote] : [this.d * 2, this.d * 2 + 1]; if (P[1] === this.vise) P.reverse(); const p = P.find((x) => this.neuve(x)); if (p === undefined) return; this.trace = { q: p & 1 ? this.D : this.G, p, a: 0, att: 0, bruit: 0 }; this.X.marque(sujet(p)); }
    const T = this.trace; T.a = calme ? 1 : Math.min(1, T.a + dt / 2.9); if (T.a >= 1 || (T.att -= dt) < 0) { T.att = 0.03; this.peins(T.q, T.p, T.a); } if ((T.bruit -= dt) < 0 && T.a < 0.95) { T.bruit = 0.10 + Math.random() * 0.10; this.X.son('crayon'); } if (T.a >= 1) this.trace = null;
  }
}
