// Le corps du plongeur : souffle, effort, bouteille, et ce dont on a besoin à terre (manger, boire, dormir).
import { clamp } from './geo.js';
import { U } from './sea.js';

export class Corps {
  constructor(sound) { this.S = sound; this.libre(); }
  libre() { this.poumon = 0.7; this.effort = 0; this.tCoeur = 0; this.tExp = 0; this.plein = false; this.retient = false; this.lache = false; }
  // Durée d'une apnée au repos, en secondes : elle dépend du sommeil et d'un bon repas.
  cap(h) { return 46 * (0.62 + 0.38 * clamp(h.forme * 2.2)) * (h.repas ? 1.25 : 1); }
  // o : under, court (palme fort), vit, prof, bouteille (s), air (max), bulle, retenir, inspirer, gratuit
  step(dt, o, h) {
    const S = this.S, son = S.ctx && S.on, vise = o.court ? 1 : clamp((o.vit - 1.5) / 6) * 0.45, c = this.cap(h); let use = 0;
    this.effort += (vise - this.effort) * dt * (vise > this.effort ? 0.30 : 0.16 * (h.soif < 0.2 ? 0.5 : 1)); const avant = this.poumon;
    const tuyau = o.under && (o.air > 0 && o.bouteille > 0 || o.bulle || o.gratuit); if (!o.retenir) this.lache = false; this.retient = o.under && o.retenir && !this.lache;
    if (!o.under) { const lim = o.inspirer ? 1 : Math.max(0.72, this.poumon), v = o.inspirer && this.poumon > 0.7 ? 0.17 : 0.3 - this.effort * 0.1; this.poumon = Math.min(lim, this.poumon + dt * v); if (o.inspirer && avant < 0.985 && this.poumon >= 0.985) this.plein = true; if (o.inspirer && avant <= 0.74 && this.poumon > 0.74 && son) S.inspire(1.5, 1); }
    else if (tuyau && !this.retient) { this.poumon = Math.min(1, this.poumon + dt * 0.8); use = o.gratuit || o.bulle ? 0 : dt * (1 + o.prof / 40) * (0.7 + this.effort * 1.1); }
    else { this.poumon = Math.max(0, this.poumon - (dt / c) * (0.8 + this.effort * 1.7)); if (this.retient && tuyau && this.poumon < 0.06) this.lache = true; }
    const dehors = this.etait && !o.under, dedans = !this.etait && o.under; this.etait = o.under; if (dehors && avant < 0.62 && son) S.inspire(0.9, 1.5 - avant); if (this.tenait && !this.retient && o.under && tuyau && son) S.breath(); this.tenait = this.retient;
    this.apnee = o.under && (!tuyau || this.retient); this.respire = tuyau && !this.retient; U.uGene.value += ((this.apnee ? 0.4 : 1) - U.uGene.value) * Math.min(1, dt * 1.5);
    // le cœur s'entend quand l'air manque
    if (this.apnee && this.poumon < 0.42 || this.effort > 0.8) { this.tCoeur -= dt; if (this.tCoeur < 0) { this.tCoeur = 0.42 + this.poumon * 1.1; if (son) S.coeur(0.10 + 0.22 * (1 - this.poumon)); } }
    return { use, entre: dedans, sort: dehors };
  }
  // Faim, soif, sommeil : une grosse demi-heure de jeu entre deux pauses. Rien ne tue, tout ralentit.
  vie(dt, h) { const e = 1 + this.effort * 0.8; h.soif = Math.max(0, h.soif - dt * e / 1700); h.faim = Math.max(0, h.faim - dt * e / 2300); h.forme = Math.max(0, h.forme - dt * e / 2900); }
  vitesse(h) { return 0.78 + 0.22 * clamp(Math.min(h.faim, h.forme) * 5); }
}
