// Les sauvegardes : une automatique, trois emplacements, une copie dans le compte Claude quand c'est possible.
const $ = (i) => document.getElementById(i), copie = (o) => JSON.parse(JSON.stringify(o));
const CHAPITRES = [[-3, 'La cabane de Mamé'], [0, 'Le lagon'], [2, 'Le petit cri'], [4, 'Virgule'], [5, 'L’épave'], [7, 'La nuit à la cabane'], [9, 'La corniche'], [11, 'Lune'], [14, 'Le large'], [99, 'Et après']];
export const chapitre = (h) => CHAPITRES.find(([n]) => h.etape <= n)[1];
export const duree = (s = 0) => { const m = Math.round(s / 60); return m < 1 ? 'moins d’une minute' : m < 60 ? `${m} min` : `${(m / 60) | 0} h ${String(m % 60).padStart(2, '0')}`; };
export const quand = (t) => { if (!t) return ''; const d = new Date(t), n = new Date(), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), j = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return j === 0 ? `aujourd’hui à ${h}` : j === 1 ? `hier à ${h}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h}`; };

export class Parties {
  // X : save, garde() (écrit sur place), photo(), charge(h), enJeu(), pret() (note la position), dit(texte)
  constructor(X) {
    Object.assign(this, X); this.save.parties ??= [null, null, null]; this.save.auto ??= { quand: 0, vignette: '' }; this.col = null; this.vus = {}; this.occupe = {}; this.tN = 0;
    $('partiesListe').addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b) this.fait(b.dataset.a, +b.dataset.i, b); }); $('pExporter').addEventListener('click', () => this.exporte()); $('pImporter').addEventListener('click', (e) => { if (this.pleine() && e.target.dataset.sur !== '1') { this.sur(e.target, 'Remplacer les parties d’ici ?'); return; } $('pFichier').click(); }); $('pFichier').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await this.importe(f); }); this.nuage();
  }
  // Une partie est un cliché de l'histoire en cours ; il part avec sa petite image.
  cliche(photo = true) { this.pret(); return { h: copie(this.save.h), quand: Date.now(), vignette: photo ? this.photo() : '' }; }
  auto(photo = false, dire = false) { if (!this.save.h || !this.enJeu()) return; this.pret(); this.save.auto.quand = Date.now(); if (photo) this.save.auto.vignette = this.photo(); this.garde(); this.monte('auto', photo ? 0 : 40); if (dire) this.voyant(); }
  voyant(t = 'Partie enregistrée') { const e = $('voyant'); e.textContent = t; e.classList.add('la'); clearTimeout(this.tV); this.tV = setTimeout(() => e.classList.remove('la'), 1900); }
  fait(a, i, b) {
    const P = this.save.parties; if (a === 'sauver') { if (P[i] && b.dataset.sur !== '1') { this.sur(b, 'Remplacer ?'); return; } P[i] = this.cliche(); this.garde(); this.monte('e' + i); this.liste(); this.voyant(); }
    else if (a === 'charger') { const p = i < 0 ? { h: this.save.h } : P[i]; if (!p?.h) return; if (this.enJeu() && b.dataset.sur !== '1') { this.sur(b, 'Quitter la partie en cours ?'); return; } this.charge(copie(p.h)); }
    else if (a === 'effacer') { if (b.dataset.sur !== '1') { this.sur(b, 'Effacer ?'); return; } P[i] = null; this.garde(); this.monte('e' + i); this.liste(); }
  }
  sur(b, t) { const v = b.textContent; b.dataset.sur = '1'; b.textContent = t; setTimeout(() => { b.dataset.sur = ''; b.textContent = v; }, 3200); }
  liste() {
    const jeu = this.enJeu(), L = [[-1, this.save.h && this.save.h.carnet ? { h: this.save.h, ...this.save.auto } : null, 'Automatique'], ...this.save.parties.map((p, i) => [i, p, `Emplacement ${i + 1}`])];
    $('partiesListe').replaceChildren(...L.map(([i, p, nom]) => { const a = document.createElement('article'), v = document.createElement('div'), d = document.createElement('div'), b = document.createElement('div'); v.className = 'vig'; if (p?.vignette?.startsWith('data:image/')) v.style.backgroundImage = `url("${p.vignette}")`; const t = document.createElement('h3'), s = document.createElement('p'), k = document.createElement('p'); t.textContent = p ? chapitre(p.h) : nom; s.textContent = p ? `${nom}, ${quand(p.quand)}` : i < 0 ? 'Rien pour l’instant.' : 'Vide'; k.textContent = p ? `${p.h.vus.length} espèce${p.h.vus.length > 1 ? 's' : ''}, ${duree(p.h.temps)} de jeu` : ''; d.append(t, s, k); b.className = 'boutons';
      const bt = (act, txt, cl) => { const x = document.createElement('button'); x.type = 'button'; x.dataset.a = act; x.dataset.i = i; x.textContent = txt; if (cl) x.className = cl; b.append(x); }; if (i >= 0 && jeu) bt('sauver', p ? 'Remplacer' : 'Sauvegarder ici', p ? '' : 'fort'); if (p && !(i < 0 && jeu)) bt('charger', 'Charger', jeu ? '' : 'fort'); if (p && i >= 0) bt('effacer', 'Effacer', 'fin'); a.append(v, d, b); return a; }));
    $('partiesOu').textContent = this.col ? 'Rangées dans ce navigateur, avec une copie dans ton compte Claude.' : this.disque ? (matchMedia('(pointer:coarse)').matches ? 'Rangées sur ton téléphone.' : 'Rangées sur ton PC.') : 'Rangées dans ce navigateur.';
  }
  /* ---------- un fichier pour passer d'un endroit à l'autre : du navigateur au PC, ou l'inverse ---------- */
  pleine() { return !!(this.save.h?.carnet || this.save.parties.some(Boolean)); }
  async exporte() {
    if (this.enJeu()) this.auto(true); const S = this.save, d = new Date(), z = (n) => String(n).padStart(2, '0'), nom = `le-tombant-parties-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.json`, data = new Blob([JSON.stringify({ jeu: 'le-tombant', format: 1, h: S.h, auto: S.auto, parties: S.parties, vus: S.vus, notes: S.notes, traces: S.traces })], { type: 'application/json' });
    try { await this.fichier(nom, data); this.voyant('Fichier enregistré'); } catch (e) { this.voyant(e?.code === 'declined' ? 'Annulé' : 'Le fichier n’a pas été enregistré'); }
  }
  async importe(f) {
    let d; try { if (f.size > 8e6) throw 0; d = JSON.parse(await f.text()); if (d?.jeu !== 'le-tombant') throw 0; } catch { this.voyant('Ce fichier n’est pas une sauvegarde du Tombant'); return; }
    const L = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string') : []), O = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), H = (h) => (h && Array.isArray(h.vus) && Number.isFinite(h.etape) && h.mat ? this.accueille(copie(h)) : null), I = (v) => (typeof v === 'string' && v.startsWith('data:image/') ? v : ''), S = this.save;
    this.sort(); S.h = H(d.h); S.auto = { quand: +d.auto?.quand || Date.now(), vignette: I(d.auto?.vignette) }; S.parties = [0, 1, 2].map((i) => { const p = d.parties?.[i], h = H(p?.h); return h ? { h, quand: +p.quand || Date.now(), vignette: I(p.vignette) } : null; }); S.vus = L(d.vus); S.notes = O(d.notes); S.traces = L(d.traces);
    this.garde(); this.change?.(); this.liste(); for (const n of ['auto', 'e0', 'e1', 'e2']) this.monte(n); this.voyant('Parties retrouvées');
  }
  /* ---------- copie dans le compte ---------- */
  async nuage() {
    if (this.disque) return; try { const c = window.claude; if (!c?.use) return; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; const col = db.collection('data/users/' + id), s = await col.get(); let neuf = false;
      for (const d of s.docs) { const v = d.data(), i = d.id === 'auto' ? -1 : +String(d.id).slice(1); if (!v || typeof v.json !== 'string' || !(i >= -1 && i < 3)) continue; const ici = i < 0 ? this.save.auto?.quand || 0 : this.save.parties[i]?.quand || 0; this.vus[d.id] = v.quand; if (v.quand <= ici) continue; let p; try { p = JSON.parse(v.json); } catch { continue; } if (i < 0) { if (this.enJeu() || !p?.h) continue; this.save.h = this.accueille(p.h); this.save.auto = { quand: v.quand, vignette: p.vignette || '' }; } else this.save.parties[i] = p && p.h ? { h: this.accueille(p.h), quand: v.quand, vignette: p.vignette || '' } : null; neuf = true; }
      this.col = col; if (neuf) { this.garde(); this.change?.(); } for (const n of ['auto', 'e0', 'e1', 'e2']) { const p = n === 'auto' ? this.save.auto : this.save.parties[+n[1]]; if (p?.quand && p.quand > (this.vus[n] || 0)) this.monte(n); } if ($('parties').classList.contains('ouvert')) this.liste(); } catch (e) { console.warn('copie dans le compte indisponible', e?.code || e?.message); }
  }
  // Une écriture à la fois par emplacement ; l'automatique attend au moins « pause » secondes.
  async monte(n, pause = 0) {
    if (!this.col) return; if (pause && performance.now() - this.tN < pause * 1000) return; if (this.occupe[n]) { this.occupe[n] = 2; return; } this.occupe[n] = 1; if (n === 'auto') this.tN = performance.now(); const p = n === 'auto' ? { h: this.save.h, ...this.save.auto } : this.save.parties[+n[1]];
    try { await this.col.doc(n).set({ json: JSON.stringify(p), quand: p?.quand || Date.now() }); } catch (e) { console.warn('copie dans le compte refusée', e?.code || e?.message); } const encore = this.occupe[n] === 2; this.occupe[n] = 0; if (encore) this.monte(n);
  }
}
