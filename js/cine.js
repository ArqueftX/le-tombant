// Petites scènes filmées : la caméra suit des points, le texte passe en bas de l'image.
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, smooth } from './geo.js';

const $ = (i) => document.getElementById(i), V = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(...a));
export class Cine {
  constructor() { this.on = false; this.noir = 0; this.fov = 50; this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.m = new THREE.Matrix4(); }
  // plan : d (durée), p et v (points de passage de l'œil et du regard), fov [de, à], noir [ouverture, fermeture] en secondes, texte [[début, durée, phrase]], va(), pas(t, dt)
  joue(plans, fin) { this.plans = plans.map((x) => ({ fov: [48, 48], noir: [0.9, 0.9], texte: [], ...x, P: x.p && new THREE.CatmullRomCurve3(x.p.map(V), false, 'centripetal'), R: x.v && new THREE.CatmullRomCurve3(x.v.map(V), false, 'centripetal') })); this.i = -1; this.fin = fin; this.on = true; this.demande = 0; document.documentElement.classList.add('cine'); this.suivant(); }
  suivant() { this.i++; this.t = 0; const x = this.plans[this.i]; if (!x) { this.arret(); this.fin?.(); return; } x.va?.(); }
  arret() { this.on = false; this.noir = 0; document.documentElement.classList.remove('cine'); $('cineTexte').classList.remove('la'); $('cinePasse').classList.remove('la'); }
  passe() { if (!this.on) return; if (this.demande > 0) { this.demande = 0; this.i = Math.max(this.i, this.plans.length - 1 - (this.garde || 0)); this.suivant(); return; } this.demande = 3; $('cinePasse').classList.add('la'); }
  step(dt) {
    if (!this.on) return; const x = this.plans[this.i]; this.t += dt; this.demande -= dt; if (this.demande <= 0) $('cinePasse').classList.remove('la'); const t = this.t, k = clamp(t / x.d), e = x.lin ? k : lerp(k, smooth(0, 1, k), 0.75); x.pas?.(t, dt);
    // oeil(t, position, regard) : la caméra suit ce qui bouge ; sinon elle glisse le long de ses deux courbes
    const R = (this.r ??= new THREE.Vector3()); if (x.oeil) x.oeil(t, this.o.position, R); else { this.o.position.copy(x.P.getPoint(e)); R.copy(x.R.getPoint(e)); } this.m.lookAt(this.o.position, R, this.o.up); this.o.quaternion.setFromRotationMatrix(this.m); if (x.roule) this.o.rotateZ(x.roule(k)); this.fov = lerp(x.fov[0], x.fov[1], e);
    this.noir = x.voile ? x.voile(t) : Math.max(1 - smooth(0, x.noir[0], t), smooth(x.d - x.noir[1], x.d, t)); const l = x.texte.find(([a, d]) => t >= a && t < a + d), T = $('cineTexte'); if (l && T.textContent !== l[2]) T.textContent = l[2]; T.classList.toggle('la', !!l);
    if (t >= x.d) this.suivant();
  }
  cadre(cam) { cam.position.copy(this.o.position); cam.quaternion.copy(this.o.quaternion); const f = cam.aspect < 0.8 ? this.fov + 14 : this.fov; if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); } }
}
