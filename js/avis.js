// Un seul message à l'écran. Les suivants attendent leur tour ; une réponse à un geste ou une alerte passe devant.
const $ = (i) => document.getElementById(i), RANG = { dire: 2, lieu: 1, tip: 0 }, SOIF = { tip: 24, lieu: 9, dire: 60 }; // SOIF : au-delà, un message en attente n'a plus d'intérêt

export class Avis {
  constructor() { this.boite = { tip: $('astuce'), dire: $('dire'), lieu: $('lieu') }; this.file = []; this.cur = null; this.repos = 0; }
  get libre() { return !this.cur && !this.file.length; }
  // o.vite : tout de suite ; o.fond : seulement si rien d'autre n'est affiché
  dit(genre, t, d = 4, o = {}) {
    if (!t) return; const c = this.cur, deja = (x) => x.genre === genre && x.t === t; if (c && deja(c)) { c.r = Math.max(c.r, Math.min(d, 1.2)); return; }
    if (o.fond && !this.libre) return; const x = { genre, t, d, r: d, age: 0 };
    if (o.vite) { this.file = this.file.filter((y) => !deja(y)); if (c && (c.genre === 'dire' ? c.r > 1.5 : c.d - c.r < 1.6 && !c.vite)) this.file.unshift({ ...c, r: Math.max(c.r, 3), age: 0 }); x.vite = true; this.montre(x); return; }
    if (this.file.some(deja)) return; let i = this.file.findIndex((y) => RANG[y.genre] < RANG[genre]); if (i < 0) i = this.file.length; this.file.splice(i, 0, x);
  }
  montre(x) { for (const k in this.boite) if (k !== x?.genre) this.boite[k].classList.remove('la'); this.cur = x; if (x) { const e = this.boite[x.genre]; e.textContent = x.t; e.classList.add('la'); } document.documentElement.classList.toggle('titre', x?.genre === 'lieu'); }
  cache() { if (this.cur) { this.boite[this.cur.genre].classList.remove('la'); document.documentElement.classList.remove('titre'); } this.cur = null; this.repos = 0.45; }
  vide() { this.file.length = 0; this.cache(); }
  oublie(t) { this.file = this.file.filter((x) => x.t !== t); if (this.cur?.t === t) this.cache(); }
  // gele : une scène ou une lettre occupe l'écran ; attend : une fiche d'espèce est affichée, on ne lance rien de nouveau
  step(dt, gele, attend) {
    const c = this.cur; if (gele) { if (c && !this.voile) this.boite[c.genre].classList.remove('la'); this.voile = true; return; } if (this.voile) { this.voile = false; if (c) { if (c.r > 1.2) this.boite[c.genre].classList.add('la'); else this.cache(); } }
    if (this.cur) { if ((this.cur.r -= dt) <= 0) this.cache(); return; }
    this.repos -= dt; this.file = this.file.filter((x) => (x.age += dt) < SOIF[x.genre]); if (this.repos <= 0 && !attend && this.file.length) this.montre(this.file.shift());
  }
}
