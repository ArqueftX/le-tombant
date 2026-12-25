// Le jeu : chargement, nage, marche, barre, regard, carnet, interface.
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, smooth } from './geo.js';
import { HOURS, Sea, U, setHour, waveHeight } from './sea.js';
import { ARCH, BOUND, edge, height, solids, terrain } from './terrain.js';
import { flora } from './flora.js';
import { fauna } from './fauna.js';
import { PLACES, decor } from './decor.js';
import { BANDS, SPECIES } from './species.js';
import { Sound } from './sound.js';
import { charge } from './assets.js';
import { Jeu, neuf } from './jeu.js';
import { DOIGT } from './histoire.js';
import { DOUBLES, ONGLETS, pageDe } from './pages.js';
import { PONT, dedans, pousse, sol } from './cabane.js';
import { Pirogue } from './pirogue.js';
import { Cine } from './cine.js';
import { Parties } from './parties.js';
import { Avis } from './avis.js';
import { Kraken } from './kraken.js';
import { NOUVEAUTES, VERSION } from './version.js';

const $ = (i) => document.getElementById(i), root = document.documentElement, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const touch = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
root.classList.toggle('tactile', touch);
const KEY = 'tombant-1', APP = window.tombantApp; // APP : présent dans la version PC
const save = Object.assign({ vus: [], notes: {}, traces: [], heure: 0, vol: 80, sens: 100, inv: false, q: 'auto', son: true, repere: true, vu: '', h: null }, (() => { try { return (APP ? APP.lire() : JSON.parse(localStorage.getItem(KEY))) || {}; } catch { return {}; } })());
// Une partie écrite par une version plus ancienne garde son avancée et reçoit les nouveaux champs.
function accueille(h) { if (!h) return null; if (!h.v) { h.mat.air++; h.carnet = h.bu = h.mange = true; if (!h.etape && !h.vus.length) return null; } const n = neuf(); return { ...n, ...h, v: n.v, mat: { ...n.mat, ...h.mat } }; } // 1.0.0 : la vieille bouteille était offerte, on démarrait au récif
save.h = accueille(save.h);
const store = () => { try { if (APP) APP.ecrire(JSON.stringify(save)); else localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* stockage indisponible */ } };
let J = null, KR = null, parties = null; const vus = () => (J?.actif ? save.h.vus : save.vus);

const cv = $('mer'), startBtn = $('plonger');
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); } catch { startBtn.textContent = 'Il faut WebGL 2 pour plonger'; document.querySelector('.lead').textContent = 'Ton navigateur bloque la 3D. Active l’accélération matérielle ou ouvre cette page dans un autre navigateur.'; throw new Error('WebGL 2 indisponible'); }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // nos shaders gèrent eux-mêmes la sortie
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(54, 1, 0.1, 4200); cam.rotation.order = 'YXZ';
const sea = new Sea(renderer, scene, touch ? 2 : 4), sound = new Sound(); sea.uF.uCalm.value = calm ? 1 : 0;
// me.mode : 'nage', 'marche' (à terre) ou 'barre' (à bord de la pirogue)
const me = { p: V(-2, 0, -2), v: V(), yaw: 0.1, pitch: -0.07, under: false, torch: 0, torchOn: false, mode: 'nage', pied: 0, vy: 0, effort: 0, elan: 1, respire: true };
const cine = new Cine(), avis = new Avis(); let P;
let F, A, D, playing = false, pause = false, hour = clamp(save.heure | 0, 0, 2), time = 40, ready = false, coupe = false;

/* ---------- chargement ---------- */
const tick = async (k) => { startBtn.textContent = `Mise à l’eau ${Math.round(k * 100)} %`; await new Promise((r) => setTimeout(r)); };
async function load() {
  await tick(0.02); const G = await charge(tick), sol = await terrain(scene, (k) => tick(0.3 + k * 0.5)); await tick(0.55);
  F = flora(scene, sol, G); await tick(0.7); A = fauna(scene, F, G); await tick(0.82); D = decor(scene, F); await tick(0.86);
  A.splash = (p, k) => { for (let i = 0; i < 34 * k; i++) { const a = Math.random() * 6.28, s = 0.6 + Math.random() * 2; D.B.add(p.x, 0.05, p.z, 0.02 + Math.random() * 0.035, time, 1, Math.cos(a) * s, 2 + Math.random() * 3.2 * k, Math.sin(a) * s); } const d = p.distanceTo(me.p); if (d < 45) sound.splash(0.5 * k * (1 - d / 45)); };
  P = new Pirogue(scene); PLACES.arche = { nom: 'L’arche', p: V(ARCH.x, ARCH.y - 2, ARCH.z + 5), r: 10 }; PLACES.herbier = { nom: 'L’herbier', p: V(74, height(74, -62) + 2, -62), r: 30 }; PLACES.sable = { nom: 'La clairière de sable', p: V(F.EELS.x, height(F.EELS.x, F.EELS.z) + 2, F.EELS.z), r: 15 };
  J = new Jeu({ scene, G, me, K, F, A, D, P, cine, sound, save, store: () => { J?.range?.(); store(); }, tip, place, avis, heure: (i, net) => { pickHour(i); if (net) setHour(i, 1, sea); }, ouvrir: open, monter, apied, quitter, temps: () => time, doigt: touch, nager: (p) => { change('nage'); me.p.copy(p); me.v.set(0, 0, 0); lastCull.set(9999, 0, 0); } }); 
  KR = J.kr = new Kraken({ scene, sea, sound, P, J, me, D, A, avis, tip, place, calm, doigt: touch, appris: (k) => appris(k), temps: () => time, heure: (i, net) => { pickHour(i); if (net) setHour(i, 1, sea); }, torche: (v, muet) => { if (me.torchOn !== v) { me.torchOn = v; $('bLampe').setAttribute('aria-pressed', v); if (!muet && sound.ctx) sound.tone(1900, 0.03, 0.05, 'square', sound.master); } }, fin: () => { rends(); $('kReprendre').focus({ preventScroll: true }); } });
  J.surEtape = () => surEtape(); J.lu = (d) => lu(d); J.trouve = () => trouve(); A.ports.virgule = { geo: G.virgule[0], mat: J.v.mat, yaw: 0.62 }; parties = new Parties({ save, disque: !!APP, garde: store, pret: () => J.range(), photo: vignette, fichier: enregistre, sort: () => { if (playing) { retourMenu(); open('parties'); } }, enJeu: () => playing && J.actif, accueille, change: () => { if (!playing && ready) accueil(); }, charge: (h) => { /* on repart du menu */ if (playing) { playing = false; J.enMer = false; J.quitte(); } save.h = accueille(h); store(); open(null); accueil(); dive('histoire'); } });
  size(); setHour(hour, 1, sea); F.cull(me.p); await tick(0.9); startBtn.textContent = 'Préparation des images, plus longue la première fois'; await new Promise((r) => setTimeout(r, 60));
  KR.montre(true); try { cam.layers.enableAll(); renderer.setRenderTarget(sea.rt); const wait = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null); await wait; await sea.ombres.prepare(renderer, scene); view(0); draw(); } catch { /* on compilera au premier dessin */ } KR.montre(false);
  if (coupe) return; onglets(); count(); ready = true; view(0); draw(); root.classList.add('pret'); accueil();
}

/* ---------- image ---------- */
// Si la carte graphique lâche, on garde la partie et on propose de repartir en qualité légère.
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (coupe) return; coupe = true; auto = false; playing = false; rends(); sound.ctx?.suspend?.(); save.q = 'leger'; store(); $('coupure').hidden = false; $('relancer').focus(); });
$('relancer').addEventListener('click', () => location.reload());
let scale = touch ? 0.8 : 1, dpr = 1;
function size() {
  dpr = Math.min(devicePixelRatio || 1, touch ? 1.6 : 2); const w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr));
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  const px = w * h, cap = { leger: 0.75e6, auto: touch ? 1.1e6 : 2.6e6, max: 6e6 }[save.q]; sea.scale = Math.min(1, Math.sqrt(cap / px)) * (save.q === 'auto' && panel !== 'carnet' ? scale : 1); sea.resize(w, h);
  const k = h * sea.scale / (2 * Math.tan(cam.fov * Math.PI / 360)); if (D) { D.S.material.uniforms.uPx.value = k; D.B.mesh.material.uniforms.uPx.value = k; }
}
addEventListener('resize', () => { if (!ready) return; size(); if (panel === 'carnet') cadre(); });
// Résolution interne ajustée à la machine. Un à-coup isolé ne compte pas ; une finesse déjà trop lourde n'est retentée qu'au bout d'un moment.
let ms = 16, tAdj = 0, lourd = 9, tLourd = 0, coups = 0;
function adapt(dt) { tLourd -= dt; if (dt > 0.09 && ++coups < 4) return; if (dt <= 0.09) coups = 0; ms += (dt * 1000 - ms) * 0.08; tAdj += dt; if (save.q !== 'auto' || tAdj < 1.6 || panel === 'carnet') return; let s = scale; if (ms > (touch ? 30 : 25)) { lourd = scale; tLourd = 40; s = Math.max(touch ? 0.36 : 0.42, scale * 0.84); } else if (ms < 19 && scale < 1) { s = Math.min(1, scale * 1.1); if (tLourd > 0 && s >= lourd * 0.99) s = scale; } tAdj = 0; if (s !== scale) { scale = s; ms = Math.min(ms, 22); size(); } }
function draw() { sea.render(cam); }
function vignette() { try { draw(); const c = document.createElement('canvas'); c.width = 224; c.height = 126; const a = cv.width / cv.height, l = Math.min(cv.width, cv.height * 16 / 9), t = l * 9 / 16; c.getContext('2d').drawImage(cv, (cv.width - l) / 2, (cv.height - t) / 2, l, t, 0, 0, 224, 126); return a ? c.toDataURL('image/jpeg', 0.62) : ''; } catch { return ''; } }

/* ---------- commandes ---------- */
const K = {}, joy = { x: 0, y: 0 }, lift = { up: 0, dn: 0 }; let locked = false, drag = null, mouseSwim = false, panel = null;
const MOVE = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'u', KeyE: 'e', KeyQ: 'd', KeyX: 'x', ShiftLeft: 's', ShiftRight: 's' };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') { if (panel) { tEchap = performance.now(); open(null); } else if (playing && !pause && !J.recitOuvert) enPause(true); return; }
  const typing = /INPUT|SELECT/.test(e.target.tagName) && e.target.type !== 'radio' && e.target.type !== 'checkbox'; if (!playing || typing || pause) return;
  if (panel === 'carnet') { const s = { ArrowLeft: -1, ArrowUp: -1, PageUp: -1, KeyA: -1, ArrowRight: 1, ArrowDown: 1, PageDown: 1, KeyD: 1 }[e.code], d = { Home: 0, End: DOUBLES - 1 }[e.code]; if (s) { J.livre.tourne(s); e.preventDefault(); return; } if (d !== undefined) { J.livre.va(d, d ? 1 : 0); e.preventDefault(); return; } if (/^(Space|Enter)$/.test(e.code)) return; }
  const m = MOVE[e.code]; if (m && !panel) { if (!(m === 'e' && e.repeat)) K[m] = 1; e.preventDefault(); return; }
  if (e.repeat) return; const k = e.key.toLowerCase(), act = { c: () => open(panel === 'carnet' ? null : 'carnet'), r: () => J.onde(), k: () => ouvreParties(), f: torch, n: nextHour, m: mute, g: () => (KR.actif ? KR.siffle() : J.siffle()), v: () => J.manger(), t: () => J.malle(), h: () => root.classList.toggle('sansui'), p: photo }[k]; if (act) { act(); e.preventDefault(); }
});
addEventListener('keyup', (e) => { const m = MOVE[e.code]; if (m) K[m] = 0; });
addEventListener('blur', () => { for (const k in K) K[k] = 0; mouseSwim = false; });
addEventListener('mousedown', (e) => { if (e.button === 2 && playing && !panel) K.o = 1; }); addEventListener('mouseup', (e) => { if (e.button === 2) K.o = 0; });
const look = (dx, dy, k = 1) => { const s = 0.0021 * save.sens / 100 * k; me.yaw -= dx * s; me.pitch = clamp(me.pitch - dy * s * (save.inv ? -1 : 1), -1.5, 1.5); };
// La souris reste prisonnière du jeu. Si le navigateur la rend (Échap, autre fenêtre), le jeu se met en pause au lieu de continuer sans elle.
let tEchap = 0, rendue = false, eue = false, libreS = false, demande = null; const attend = (t) => new Promise((f) => setTimeout(f, t)), tenue = () => document.pointerLockElement === cv;
async function prends() {
  for (let k = 0; k < (eue ? 6 : 3); k++) { if (tenue()) return true; try { await cv.requestPointerLock(); } catch { /* le navigateur impose une seconde d'attente après Échap */ } await attend(k ? 320 : 90); if (tenue()) return true; if (!playing || panel) return false; }
  if (!eue) { libreS = true; root.classList.add('souris-libre'); return true; } return false; // jamais obtenue : on joue avec la souris libre
}
function lock() { if (touch || libreS || tenue()) return Promise.resolve(true); return (demande ??= prends().finally(() => { demande = null; })); }
function rends() { rendue = true; if (document.pointerLockElement) document.exitPointerLock(); }
async function reprend() { if (!playing || panel) return; if (await lock()) enPause(false); else if (playing && !panel) enPause(true); }
function enPause(v) { if (pause === v) return; pause = v; tEchap = performance.now(); root.classList.toggle('pause', v); $('pause').inert = !v; for (const k in K) K[k] = 0; mouseSwim = false; if (v) { rends(); parties?.auto(true); $('pReprendre').focus({ preventScroll: true }); $('pChapitre').textContent = J.actif ? J.E.obj() : KR.actif ? 'Le kraken' : 'Balade libre'; } else { last = performance.now(); cv.focus({ preventScroll: true }); } }
document.addEventListener('pointerlockchange', () => { locked = tenue(); if (locked) { eue = true; rendue = false; libreS = false; root.classList.remove('souris-libre'); if (panel || !playing || !$('kfin').hidden) rends(); else if (pause) enPause(false); return; } mouseSwim = false; if (!rendue && playing && !panel) enPause(true); rendue = false; });
// Souris libre : elle tourne la tête sans clic, et continue de tourner quand elle arrive au bord.
const bord = { x: 0, y: 0, px: null, py: null };
document.addEventListener('mousemove', (e) => { if (locked) { look(e.movementX, e.movementY); return; } if (!libreS || !libre()) { bord.px = null; return; } if (bord.px !== null) look(e.clientX - bord.px, e.clientY - bord.py, 1.5); bord.px = e.clientX; bord.py = e.clientY; const x = e.clientX / innerWidth * 2 - 1, y = e.clientY / innerHeight * 2 - 1, f = (v, s) => (Math.abs(v) > s ? Math.sign(v) * ((Math.abs(v) - s) / (1 - s)) ** 1.5 : 0); bord.x = f(x, 0.72); bord.y = f(y, 0.78); });
document.addEventListener('mouseleave', () => { bord.x = bord.y = 0; bord.px = null; });
const auBord = (dt) => { if (libreS && (bord.x || bord.y) && libre()) { me.yaw -= bord.x * 2.4 * dt * save.sens / 100; me.pitch = clamp(me.pitch - bord.y * 1.6 * dt * save.sens / 100 * (save.inv ? -1 : 1), -1.5, 1.5); } };
document.addEventListener('contextmenu', (e) => { if (playing) e.preventDefault(); });
cv.addEventListener('pointerdown', (e) => { if (!playing) return; if (panel) { open(null); return; } if (J.recitOuvert && !cine.on) { J.suite?.(); return; } if (e.pointerType === 'mouse') { if (locked || libreS) mouseSwim = e.button === 0; else reprend(); if (libreS && !locked) { try { cv.requestPointerLock()?.catch?.(() => {}); } catch { /* toujours refusée */ } } return; } drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } });
cv.addEventListener('pointermove', (e) => { if (!drag || locked || drag.id !== e.pointerId) return; look(e.clientX - drag.x, e.clientY - drag.y, e.pointerType === 'mouse' ? 1.7 : 2.6); drag.x = e.clientX; drag.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (drag?.id === e.pointerId) drag = null; mouseSwim = false; });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
{ const j = $('manche'), i = j.firstElementChild, mv = (e) => { const r = j.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; i.style.transform = `translate(${x * 38}px,${y * 38}px)`; }, up = () => { joy.x = joy.y = 0; i.style.transform = ''; };
  j.addEventListener('pointerdown', (e) => { j.setPointerCapture(e.pointerId); mv(e); }); j.addEventListener('pointermove', (e) => j.hasPointerCapture(e.pointerId) && mv(e)); j.addEventListener('pointerup', up); j.addEventListener('pointercancel', up);
  for (const [b, k] of [['monte', 'up'], ['coule', 'dn']]) { $(b).addEventListener('pointerdown', () => (lift[k] = 1)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $(b).addEventListener(n, () => (lift[k] = 0)); } }

/* ---------- à terre et à bord ---------- */
const TAILLE = 1.62; let distPas = 0, tVoile = 0, ancienV = 0;
function change(mode) { me.mode = mode; root.dataset.mode = mode; me.under = false; roll = 0; }
function monter() { const loin = me.mode !== 'barre'; change('barre'); if (P.quai || P.mouille) P.voile = 0; me.yaw = P.yaw + Math.PI; me.pitch = -0.06; me.v.set(0, 0, 0); P.pose(time); P.oeil(me.p); if (loin) sound.pas('bois', 1.3); lastCull.set(9999, 0, 0); }
function apied(p, yaw, pitch = 0) { change('marche'); me.p.copy(p); me.pied = sol(p.x, p.z, p.y - TAILLE + 0.3); me.p.y = me.pied + TAILLE; me.v.set(0, 0, 0); me.vy = 0; me.yaw = yaw; me.pitch = pitch; lastCull.set(9999, 0, 0); }
// Quitter la pirogue : sur le ponton, dans le sable, ou d'un plongeon.
function quitter() {
  P.jeter(); J.range(); if (P.auPonton()) { const x = P.p.x > PONT.x0 ? PONT.x1 - 0.45 : PONT.x0 + 0.45; apied(V(x, PONT.y + TAILLE, clamp(P.p.z, PONT.z0 + 1, PONT.z1 - 0.8)), me.yaw, me.pitch); sound.pas('bois', 1.3); return; }
  if (P.prof() < 1.15) { let b = null; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = P.p.x + Math.cos(a) * 2.1, z = P.p.z + Math.sin(a) * 2.1, g = height(x, z); if (g > -1.2 && (!b || g > b[2])) b = [x, z, g]; } if (b) { apied(V(b[0], b[2] + TAILLE, b[1]), me.yaw, me.pitch); sound.pas('eau', 1.4); return; } }
  change('nage'); const f = V(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)), c = P.cap, cote = f.x * c.z - f.z * c.x > 0 ? 1 : -1; const loin = cote > 0 ? 3.3 : 1.25; me.p.set(P.p.x + c.z * cote * loin, waveHeight(P.p.x, P.p.z, time) + 0.6, P.p.z - c.x * cote * loin); /* cote > 0 : le côté du balancier, on saute par-dessus */ me.v.set(c.z * cote * 2.2 + f.x, -3.6, -c.x * cote * 2.2 + f.z); me.pitch = Math.min(me.pitch, -0.35); J.corps.poumon = Math.max(J.corps.poumon, 0.85); sound.inspire(0.5, 0.9);
}
const libre = () => playing && !panel && !pause && !J.recitOuvert && !(KR.actif && KR.ph === 'perdu');
function barre(dt) { me.p.copy(P.oeil(tmp)); me.v.copy(P.vit); me.yaw += P.dyaw || 0; me.under = false; me.inspirer = false; me.court = 0; tVoile -= dt; if (P.voile > 0.6 && ancienV <= 0.6) sound.toile(); ancienV = P.voile; if (tVoile < 0 && Math.abs(P.v) > 1) { tVoile = 2.5 + Math.random() * 5; sound.grince(0.6 + P.v * 0.1); } if (P.v > 2.4) { const c = P.cap; for (let i = 0; i < 2; i++) if (Math.random() < P.v * dt * 5) { const s = Math.random() < 0.5 ? 1 : -1; D.B.add(P.p.x + c.x * 3.5 + c.z * s * 0.25, 0.12, P.p.z + c.z * 3.5 - c.x * s * 0.25, 0.012 + Math.random() * 0.028, time, 1, P.vit.x * 0.7 + c.z * s * (0.8 + Math.random() * 1.4), 0.9 + Math.random() * 1.5, P.vit.z * 0.7 - c.x * s * (0.8 + Math.random() * 1.4)); } } if (P.bord && libre() && !KR.actif) { tCurrent -= dt; if (tCurrent < 0) { tCurrent = 14; tip('Au-delà, c’est le large. Le courant ramène la pirogue.', 4); } } return Math.abs(P.v); }
function marche(dt) {
  const p = me.p, v = me.v, on = libre(), f = on ? clamp((K.f || 0) + (mouseSwim ? 1 : 0) - (K.b || 0) - joy.y, -1, 1) : 0, s = on ? clamp((K.r || 0) - (K.l || 0) + joy.x, -1, 1) : 0, court = on && (K.s || Math.hypot(joy.x, joy.y) > 0.96) && f > 0;
  fw.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)); rt.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw)); const h = waveHeight(p.x, p.z, time), g0 = sol(p.x, p.z, me.pied), eau = h - me.pied;
  acc.set(0, 0, 0).addScaledVector(fw, f).addScaledVector(rt, s); if (acc.length() > 1) acc.normalize(); acc.multiplyScalar((court ? 5.4 : 3.1) * (me.elan || 1) * (1 - 0.6 * smooth(0.25, 1.4, eau))); const k = 1 - Math.exp(-dt * 9); v.x += (acc.x - v.x) * k; v.z += (acc.z - v.z) * k; v.y = 0;
  const ax = p.x, az = p.z; p.x += v.x * dt; p.z += v.z * dt; pousse(p, me.pied); let g = sol(p.x, p.z, me.pied); if (g > me.pied + 0.62) { p.x = ax; p.z = az; g = g0; }
  if (on && K.u && me.pied <= g + 0.04 && me.vy <= 0) me.vy = 3.3; me.vy -= 9.8 * dt; me.pied += me.vy * dt; const pose = me.pied <= g + 0.03 || me.vy <= 0 && me.pied < g + 0.24 && g >= g0 - 0.24 && g0 >= me.pied - 0.3; if (pose && me.vy <= 0) { me.pied += (g - me.pied) * Math.min(1, dt * 14); if (me.pied < g - 0.35) me.pied = g - 0.35; me.vy = 0; }
  const sp = Math.hypot(v.x, v.z); distPas += pose ? sp * dt : 0; if (distPas > (court ? 1.15 : 0.82)) { distPas = 0; const bois = g > height(p.x, p.z) + 0.05; sound.pas(!bois && eau > 0.06 ? 'eau' : bois ? 'bois' : 'sable', court ? 1.25 : 0.9); if (!bois && eau > 0.06) for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28; D.B.add(p.x + Math.cos(a) * 0.25, h + 0.04, p.z + Math.sin(a) * 0.25, 0.008 + Math.random() * 0.014, time, 1, Math.cos(a) * 0.8 + v.x * 0.4, 0.8 + Math.random(), Math.sin(a) * 0.8 + v.z * 0.4); } }
  p.y = me.pied + TAILLE + (calm ? 0 : Math.sin(distPas / (court ? 1.15 : 0.82) * 6.283) * 0.022 * Math.min(1, sp / 2)); me.under = false; me.inspirer = false; me.court = court; roll += ((calm ? 0 : -s * 0.012) - roll) * Math.min(1, dt * 4);
  if (h - g > 1.42 && p.y < h + 0.32) { change('nage'); v.y = me.vy * 0.6; me.vy = 0; if (v.y < -1) sound.splash(0.8); }
  return sp;
}

/* ---------- nage ---------- */
const fw = V(), rt = V(), acc = V(), tmp = V(); let roll = 0, fov = 54, tBreath = 2, tOut = -1, wet = 0, stir = 0, tCurrent = 0;
function swim(dt) {
  if (me.fige) { const g = me.fige, k = 1 - Math.exp(-dt * (g.k || 4.5)); me.p.lerp(g.p, k); me.v.set(0, 0, 0); me.yaw += Math.atan2(Math.sin(g.yaw - me.yaw), Math.cos(g.yaw - me.yaw)) * k; me.pitch += (g.pitch - me.pitch) * k; me.under = me.p.y < waveHeight(me.p.x, me.p.z, time) - 0.02; me.court = 0; me.retenir = me.inspirer = false; roll *= 1 - k; return 0; }
  const p = me.p, v = me.v, cp = Math.cos(me.pitch); fw.set(-Math.sin(me.yaw) * cp, Math.sin(me.pitch), -Math.cos(me.yaw) * cp); rt.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
  const on = libre(), f = on ? clamp((K.f || 0) + (mouseSwim ? 1 : 0) - (K.b || 0) - joy.y, -1, 1) : 0, s = on ? clamp((K.r || 0) - (K.l || 0) + joy.x, -1, 1) : 0, u = on ? (K.u || 0) + lift.up - (K.d || 0) - lift.dn : 0;
  const sprint = on && (K.s || Math.hypot(joy.x, joy.y) > 0.96), h = waveHeight(p.x, p.z, time), over = p.y - h; me.court = sprint && (f || s || u); me.retenir = on && !!K.x; me.inspirer = on && u > 0;
  acc.set(0, 0, 0).addScaledVector(fw, f).addScaledVector(rt, s * 0.8); acc.y += u * 0.9; if (acc.length() > 1) acc.normalize(); const dive = acc.y < -0.28;
  acc.multiplyScalar((sprint ? 23 - 6 * smooth(0.6, 1, me.effort) : 10.5) * J.niv('palmes') * (me.elan || 1));
  if (over > -0.45) { const k = smooth(-0.45, 0.2, over); if (over > 0.34) acc.y = Math.min(acc.y, 0) - 9.8 * clamp((over - 0.34) * 2.2); else if (!dive) { acc.y = acc.y * (1 - k * 0.8) + (0.27 - over) * 26 * k; v.y *= Math.exp(-3 * dt * k); } if (over > 0.05) { const l = over > 0.5 ? 0.25 : 0.7; acc.x *= l; acc.z *= l; } }
  // au-delà de la baie, le courant ramène
  let out = 0; const bx = Math.abs(p.x) - (BOUND.x - 25); if (bx > 0) { acc.x -= Math.sign(p.x) * bx * 0.9; out = 1; } if (p.z < BOUND.z0 + 20) { acc.z += (BOUND.z0 + 20 - p.z) * 0.9; out = 1; } if (p.z > BOUND.z1 - 30) { acc.z -= (p.z - BOUND.z1 + 30) * 0.9; out = 1; }
  if (out && (tCurrent -= dt) < 0) { tCurrent = 14; tip('Le courant te ramène vers le récif.', 4); }
  v.addScaledVector(acc, dt); v.multiplyScalar(Math.exp(-(over > 0.3 ? 0.6 : 2.35) * dt)); p.addScaledVector(v, dt);
  // fond et rochers
  const R = 0.8, g = height(p.x, p.z); if (p.y < g + R) { const e = 0.35, nx = height(p.x - e, p.z) - height(p.x + e, p.z), nz = height(p.x, p.z - e) - height(p.x, p.z + e), l = Math.hypot(nx, 2 * e, nz), d = (g + R - p.y) * (2 * e / l); tmp.set(nx / l, 2 * e / l, nz / l); p.addScaledVector(tmp, d); const vn = v.dot(tmp); if (vn < 0) v.addScaledVector(tmp, -vn); const g2 = height(p.x, p.z) + 0.45; if (p.y < g2) p.y = g2; }
  for (const q of solids) { const dx = p.x - q[0], dy = p.y - q[1], dz = p.z - q[2], r = q[3] + 0.55; if (Math.abs(dx) > r || Math.abs(dz) > r || Math.abs(dy) > r) continue; const l = Math.hypot(dx, dy, dz); if (l < r && l > 0.01) { tmp.set(dx / l, dy / l, dz / l); p.addScaledVector(tmp, r - l); const vn = v.dot(tmp); if (vn < 0) v.addScaledVector(tmp, -vn); } }
  const sp = v.length(), was = me.under; me.under = p.y < waveHeight(p.x, p.z, time) - 0.02;
  if (was !== me.under && playing) { const k = clamp(Math.abs(v.y) / 5, 0.12, 1); sound.splash(k); if (!me.under) wet = 1; for (let i = 0; i < 40 * k; i++) { const a = Math.random() * 6.28, r = Math.random() * 0.8; me.under ? D.B.add(p.x + fw.x + Math.cos(a) * r, p.y - 0.3 - Math.random() * 0.7, p.z + fw.z + Math.sin(a) * r, 0.006 + Math.random() ** 2 * 0.03, time, 0, v.x * 0.4, 0, v.z * 0.4) : D.B.add(p.x + fw.x * 0.8, h + 0.05, p.z + fw.z * 0.8, 0.008 + Math.random() * 0.02, time, 1, fw.x * 2 + Math.cos(a), 1.5 + Math.random() * 2, fw.z * 2 + Math.sin(a)); } }
  // on a pied : on se redresse
  if (playing && Math.hypot(p.x + 38, p.z + 168) < 80) { const g = sol(p.x, p.z, p.y - TAILLE); if (h - g < 1.22 && p.y > h - 0.85 && !K.d) { change('marche'); me.pied = Math.max(p.y - TAILLE, g - 0.34); me.vy = 0; } }
  // souffle : avec la bouteille on respire, en apnée il n'y a que quelques bulles
  if (me.under && playing && me.respire && !J.recitOuvert) { tBreath -= dt; if (tBreath < 0) { tBreath = 5.4 - 2.9 * me.effort + Math.random() * 0.8; tOut = 1.9; sound.breath(); } } else if (me.under && playing && Math.random() < dt * 0.9) D.B.add(p.x + fw.x * 0.3, p.y - 0.36, p.z + fw.z * 0.3, 0.003 + Math.random() * 0.006, time, 0, v.x * 0.6, 0, v.z * 0.6); if (tOut > 0) { tOut -= dt; if (tOut <= 0 || (tOut < 1 && tOut + dt >= 1)) tOut = -1; }
  if (tOut === -1 && me.under) { tOut = -2; for (let i = 0; i < 24; i++) D.B.add(p.x + fw.x * 0.35 + (Math.random() - 0.5) * 0.5, p.y - 0.42 + Math.random() * 0.12, p.z + fw.z * 0.35 + (Math.random() - 0.5) * 0.5, 0.005 + Math.random() ** 2.2 * 0.026, time + Math.random() * 0.9, 0, v.x + fw.x * 0.9 + (Math.random() - 0.5), 0, v.z + fw.z * 0.9 + (Math.random() - 0.5)); }
  wet = Math.max(0, wet - dt / 3.2); stir += (clamp(sp / 7) - stir) * Math.min(1, dt * 2); roll += ((calm ? 0 : -s * 0.05 - (v.x * rt.x + v.z * rt.z) * 0.006) - roll) * Math.min(1, dt * 3);
  return sp;
}
// Un pas de déplacement, selon qu'on nage, qu'on marche ou qu'on tient la barre.
function bouge(dt) {
  const on = playing && me.mode === 'barre' && libre(); P.step(dt, time, on ? { f: K.f || joy.y < -0.4, b: K.b || joy.y > 0.4, g: K.l || joy.x < -0.3, d: K.r || joy.x > 0.3 } : null); if (!playing || cine.on) { me.v.set(0, 0, 0); if (cine.on) { me.under = false; } }
  const sp = !playing || cine.on ? 0 : me.mode === 'barre' ? barre(dt) : me.mode === 'marche' ? marche(dt) : swim(dt);
  const wf = !playing ? 54 : observe ? 46 : me.mode === 'nage' ? 66 + (calm ? 0 : clamp((sp - 5) / 6) * 9) : me.mode === 'barre' ? 68 : 64; if (!cine.on && (Math.abs(wf - fov) > 0.05 || !lis && cam.fov !== (cam.aspect < 0.8 ? fov + 12 : fov))) { fov += (wf - fov) * Math.min(1, dt * (observe ? 5 : 2.5)); cam.fov = cam.aspect < 0.8 ? fov + 12 : fov; cam.updateProjectionMatrix(); }
  return sp;
}
// Lire le carnet : le regard se resserre, le décor devient flou et sombre.
let lis = 0;
function lecture(dt) {
  const v = panel === 'carnet' ? 1 : 0; if (!v && !lis) { sea.uF.uPap.value = J.livre.visible ? 1 : 0; return; } lis += (v - lis) * (calm ? 1 : 1 - Math.exp(-dt * (v ? 6 : 9))); if (!v && lis < 0.004) lis = 0; J.livre.lire = !!v; sea.uF.uLire.value = lis; sea.uF.uFade.value = Math.max(sea.uF.uFade.value, lis); sea.uF.uPap.value = 1;
  if (!cine.on) { const b = cam.aspect < 0.8 ? fov + 12 : fov, f = b + (37 - b) * lis; if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); } }
}
let hover = V();
function view(dt) {
  if (cine.on) { cine.cadre(cam); KR.cadre(cam, time); }
  else if (playing && me.mode === 'marche') { cam.position.copy(me.p); cam.rotation.set(me.pitch, me.yaw, roll); }
  else if (playing && me.mode === 'barre') { cam.position.copy(me.p); const g = P.mesh.rotation, d = me.yaw - P.yaw - Math.PI; cam.rotation.set(me.pitch - (calm ? 0 : g.x * 0.35 * Math.cos(d)), me.yaw, calm ? 0 : -g.z * 0.6 * Math.cos(d)); KR.cadre(cam, time); }
  else if (playing) { cam.position.copy(me.p); if (!calm) { cam.position.y += Math.sin(time * 0.8) * 0.035; cam.position.addScaledVector(rt, Math.sin(time * 0.55) * 0.03); } cam.rotation.set(me.pitch, me.yaw, roll); }
  else { // accueil : à mi-eau, l'œil sur la ligne de flottaison
    const x = me.p.x, z = me.p.z; cam.position.set(x, waveHeight(x, z, time) * 0.85 + 0.035, z); cam.rotation.set(me.pitch + hover.y * 0.02 + (calm ? 0 : Math.sin(time * 0.5) * 0.008), me.yaw + hover.x * 0.05, calm ? 0 : Math.sin(time * 0.37) * 0.012); }
  U.uWaterY.value = waveHeight(cam.position.x, cam.position.z, time); U.uPlayer.value.copy(playing ? cam.position : tmp.set(0, 999, 0)); cam.updateMatrixWorld(); cam.getWorldDirection(U.uTorchDir.value); U.uOmb.value = sea.ombres.on ? 1 - 0.35 * U.uNight.value : 0;
  me.torch += ((me.torchOn ? KR?.actif ? 1.15 : J?.niv('lampe') ?? 1 : 0) - me.torch) * Math.min(1, dt * 8); U.uTorch.value = me.torch; sea.uF.uWet.value = wet; U.uTime.value = time;
}
addEventListener('pointermove', (e) => { if (!playing) hover.set(-(e.clientX / innerWidth - 0.5) * 2, -(e.clientY / innerHeight - 0.5) * 2, 0); });

/* ---------- reconnaître ce qu'on regarde ---------- */
const eye = V(), dir = V(), q = V(); let focus = null, hold = 0, tScan = 0, observe = false;
const targets = (id) => (A.T[id] ? A.T[id]() : null);
function clear(a, b) { for (let i = 1; i < 9; i++) { const k = i / 9; if (a.y + (b.y - a.y) * k < height(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k) - 0.35) return false; } return true; }
function scan() {
  cam.getWorldPosition(eye); cam.getWorldDirection(dir); let best = null, bs = 9;
  for (const s of SPECIES) { const known = vus().includes(s.id), bias = (known ? 0.8 : 0) + (s.id === 'herbe' ? 0.5 : 0); if (bias >= bs) continue;
    const test = (x, y, z, rad) => { const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > s.range * s.range || d2 < 0.02) return; const d = Math.sqrt(d2), c = (dx * dir.x + dy * dir.y + dz * dir.z) / d; if (c < 0.7) return; const a = Math.acos(Math.min(1, c)), lim = 0.03 + Math.atan(rad / d) * 0.95; if (a > lim) return; const sc = a / lim * 0.6 + d / s.range * 0.35 + bias; if (sc < bs && clear(eye, q.set(x, y, z))) { bs = sc; best = { s, x, y, z }; } };
    const T = targets(s.id); if (T) for (const p of T) test(p.x, p.y, p.z, s.rad); else for (const P of F.P[s.id]) for (const t of P.items) test(t.x + (t.n ? t.n.x : 0) * t.s * 0.4, t.y + (t.n ? t.n.y : 1) * t.s * 0.4, t.z + (t.n ? t.n.z : 0) * t.s * 0.4, s.rad * (s.rad > 0.3 ? Math.max(0.7, t.s * 0.7) : 1)); }
  return best;
}
const vis = $('viseur'), visN = vis.querySelector('span'), visA = vis.querySelector('.av');
function gaze(dt) {
  tScan -= dt; if (tScan < 0) { tScan = 0.11; const b = !libre() || KR.actif || J.actif && !save.h.carnet || dedans(me.p) ? null : scan(); if ((b?.s.id || null) !== (focus?.s.id || null)) hold = 0; focus = b; vis.classList.toggle('vu', !!b); const nu = b && !vus().includes(b.s.id); vis.classList.toggle('nu', !!nu); if (b) { const t = J.inv ? 'Clic droit' : 'E'; visN.textContent = nu ? (touch ? '' : vus().length < 3 ? `Maintiens ${t} pour dessiner` : t) : b.s.nom; } }
  // rien ne se note tout seul : on vise, on maintient E (ou le clic droit), et le dessin se fait
  const known = focus && vus().includes(focus.s.id), veut = libre() && (K.o || K.e && !J.inv && !J.lache); observe = !!(veut && me.mode === 'nage' && (focus || observe && K.o)); if (focus && !known && veut) { hold += dt / 1.25; if (hold >= 1) { hold = 0; if (tape) { tape = ''; K.e = 0; } discover(focus.s); } } else hold = Math.max(0, hold - dt * 1.6); visA.style.strokeDashoffset = focus && !known ? 69 * (1 - Math.min(1, hold)) : 69.1;
}

/* ---------- portraits : chaque espèce posée devant l'objectif ---------- */
const shots = {}, pScene = new THREE.Scene(), pCam = new THREE.PerspectiveCamera(24, 1, 0.01, 500); pCam.layers.enableAll(); let pRT = null;
function portrait(id) {
  if (shots[id]) return shots[id]; const N = 256; pRT ??= new THREE.WebGLRenderTarget(N, N, { samples: 4 });
  const P = A.ports[id], S = P || F.mats[id], first = !P && (id === 'spirobranche' ? F.P[id][0].items.find((t) => t.c === '#e8332e') : F.P[id][0].items[0]); let m;
  if (P && !P.i) m = new THREE.Mesh(P.geo, P.mat); else { const g = S.geo.clone(); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array([0.35, 0.5, 0.5, 0.5]), 4)); m = new THREE.InstancedMesh(g, S.mat, 1); m.setMatrixAt(0, new THREE.Matrix4()); if (first) { m.setColorAt(0, new THREE.Color(first.c || '#fff')); } }
  m.frustumCulled = false; S.geo.computeBoundingBox(); const bb = S.geo.boundingBox, c = bb.getCenter(V()), s = bb.getSize(V()); const O = new THREE.Group(); m.position.copy(c).negate(); O.add(m); let R = Math.max(s.y, Math.hypot(s.x, s.z) * (P ? 0.98 : 0.86)) * 0.5; if (id === 'siphonophore') { R = 7.5; m.position.set(0, 0, 0); } R /= { virgule: 1.38, tortue: 1.45, manta: 1.55, baleine: 1.6, requin: 1.3, dauphin: 1.1, murene: 1.25, pieuvre: 1.2, sardine: 1.05, fleur: 0.72, spirobranche: 0.86, venus: 0.86, herbe: 0.92, lanterne: 1.05 }[id] || 1;
  O.rotation.set((P?.tilt ?? (first ? 0.38 : 0.12)), P?.yaw ?? 0.5, 0, 'XYZ'); O.position.set(0, 60, 0); pScene.add(O); pCam.position.set(0, 60, R / Math.tan(0.2094) * 1.02); pCam.lookAt(0, 60, 0); pCam.updateMatrixWorld();
  const k = ['uSunDir', 'uSunCol', 'uSkyHor', 'uSkyTop', 'uPlayer'], old = k.map((n) => U[n].value.clone()), o2 = [U.uNight.value, U.uTorch.value, U.uWaterY.value]; U.uSunDir.value.set(-0.45, 0.75, 0.48).normalize(); U.uSunCol.value.set(2.1, 2, 1.8); U.uSkyHor.value.set(0.7, 0.86, 0.95); U.uSkyTop.value.set(0.3, 0.5, 0.7); U.uPlayer.value.set(0, -9999, 0); U.uNight.value = id === 'meduse' ? 0.6 : 0; const oo = U.uOmb.value; U.uOmb.value = 0; U.uTorch.value = 0; U.uOut.value = 1;
  renderer.setRenderTarget(pRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(pScene, pCam); const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(pRT, 0, 0, N, N, px); renderer.setRenderTarget(null);
  k.forEach((n, i) => U[n].value.copy(old[i])); [U.uNight.value, U.uTorch.value, U.uWaterY.value] = o2; U.uOut.value = 0; U.uOmb.value = oo; pScene.remove(O);
  const out = new ImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = ((N - 1 - y) * N + x) * 4, b = (y * N + x) * 4, al = px[a + 3]; for (let i = 0; i < 3; i++) out.data[b + i] = al ? Math.min(255, px[a + i] * 255 / al) : 0; out.data[b + 3] = al; }
  return (shots[id] = out);
}

/* ---------- interface ---------- */
const tip = (t, d = 4, o) => avis.dit('tip', touch ? DOIGT[t] || t.replace(' (V)', '') : t, d, o), VITE = { vite: true };
const cards = []; let tCard = 0;
const notes = () => (J.actif ? save.h : save).notes;
function discover(s) { vus().push(s.id); notes()[s.id] = [Math.max(0, Math.round(-me.p.y)), hour]; if (J.actif) J.espece(); store(); sound.found(); cards.push(s); count(); if (vus().length === SPECIES.length) setTimeout(() => place('Carnet complet'), 7000); }
// Virgule a sa page à lui : elle ne compte pas dans les 38.
function trouve() { sound.found(); cards.unshift({ id: 'virgule', nom: 'Virgule', latin: 'Baleine à bosse', zone: 'surface', fact: 'Il a sa place dans le carnet, sur la page que Mamé n’avait pas finie.' }); }
// Le bouton orange du téléphone : il porte le nom de ce qu'il fait, et n'apparaît que s'il sert. Un simple appui suffit, l'action va jusqu'au bout.
const LECON = 'Le bouton orange dit ce que tu peux faire ici. Touche-le.'; let bTexte = '', tape = ''; const appris = (k) => { const a = (save.aides ??= {}); if (a[k]) return true; a[k] = 1; store(); return false; };
function bouton() {
  if (!touch) return; const i = J.inv && !J.inv.non ? J.inv : null, f = !i && libre() && focus && !vus().includes(focus.s.id), t = i ? i.b || i.t : f ? 'Dessiner' : '', b = $('tAgir');
  if (t !== bTexte) { bTexte = t; b.classList.toggle('la', !!t); if (t) { b.firstElementChild.textContent = t; if (!appris('action')) { b.classList.add('neuf'); setTimeout(() => b.classList.remove('neuf'), 9000); tip(LECON, 6, VITE); } } }
  if (tape && (tape !== t || J.lache)) { tape = ''; K.e = 0; } b.style.setProperty('--h', i ? (i.tenu ? i.prog : clamp(J.hold)) : f ? Math.min(1, hold) : 0);
}
let montre = null; // la dernière fiche affichée : C ouvre le carnet à sa page
function nextCard(dt) {
  tCard -= dt; const f = $('fiche'); if (tCard < 0.7) { f.classList.remove('la'); root.classList.remove('carte'); } if (montre && (montre.t -= dt) < 0) montre = null;
  if (tCard <= 0 && cards.length) { const s = cards.shift(); f.querySelector('h2').textContent = s.nom; f.querySelector('em').textContent = s.latin; f.querySelector('p').textContent = s.fact; f.querySelector('.vue').style.background = BANDS.find((b) => b.id === s.zone).bg; f.querySelector('canvas').getContext('2d').putImageData(portrait(s.id), 0, 0); f.classList.add('la'); root.classList.add('carte'); tCard = 8.5; montre = { id: s.id, t: 14 }; }
}
const count = () => { $('compte').textContent = `${vus().length}/${SPECIES.length}`; };

/* ---------- le carnet en main ---------- */
function onglets() {
  $('onglets').innerHTML = ONGLETS.map((o, i) => `<button type="button" data-d="${o.d}" style="--c:${o.bg || (o.v ? '#a5402e' : '#8a7a55')}"><span>${o.nom}</span><b></b></button>`).join('');
  $('onglets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const o = ONGLETS[[...$('onglets').children].indexOf(b)]; J.livre.va(o.d, o.p & 1); } });
}
// Page tournée : on allume le bon onglet et on dit la page aux lecteurs d'écran.
function lu(d) {
  const p = J?.livre ? d * 2 + (J.livre.seule ? J.livre.cote : 1) : 0, i = ONGLETS.findLastIndex((o) => o.p <= p), v = J?.nVirgule, V_ = vus();
  [...$('onglets').children].forEach((b, k) => { const o = ONGLETS[k], n = o.zone && SPECIES.filter((s) => s.zone === o.zone); b.setAttribute('aria-current', k === i ? 'page' : 'false'); b.querySelector('span').textContent = o.v && v ? 'Virgule' : o.nom; b.querySelector('b').textContent = n ? `${n.filter((s) => V_.includes(s.id)).length}/${n.length}` : ''; if (k === i && panel === 'carnet') $('onglets').scrollTo?.({ left: b.offsetLeft - 60, behavior: calm ? 'auto' : 'smooth' }); });
  $('cAvant').disabled = d === 0 && !(J?.livre?.seule && J.livre.cote); $('cApres').disabled = d === DOUBLES - 1 && !(J?.livre?.seule && !J.livre.cote); if (J?.livre) $('cDit').textContent = J.livre.mots;
}
// La place laissée au livre, puis les onglets collés à son bord.
function cadre() { const w = innerWidth, h = innerHeight, large = w / h >= 1.3, c = J.livre.cadre; root.classList.toggle('etroit', !large); if (large) { const o = w < 760 ? 172 : w < 1120 || h < 640 ? 206 : 216; c.w = (w - o - 28) / w; c.x = -(o - 12) / w; c.h = 0.955; c.y = 0; } else { c.w = 0.97; c.x = 0; c.h = (h - 136) / h; c.y = 0; } }
let calS = ''; function cale() { const [x, y, x2, y2] = J.livre.bord, k = [(x + 1) / 2 * innerWidth, (1 - y) / 2 * innerHeight, (x2 + 1) / 2 * innerWidth, (1 - y2) / 2 * innerHeight].map(Math.round), s = k.join(); if (s === calS) return; calS = s; ['--bx', '--by', '--bg', '--bb'].forEach((n, i) => $('carnet').style.setProperty(n, k[i] + 'px')); }
$('cAvant').addEventListener('click', () => J.livre.tourne(-1)); $('cApres').addEventListener('click', () => J.livre.tourne(1));
let tRoue = 0; $('carnet').addEventListener('wheel', (e) => { const t = performance.now(); if (t - tRoue < 240 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return; tRoue = t; J.livre.tourne(Math.sign(Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY)); }, { passive: true });
let glisse = null, glissa = false; $('carnet').addEventListener('pointerdown', (e) => { glissa = false; glisse = e.target.closest('#onglets') ? null : e.clientX; }); $('carnet').addEventListener('pointerup', (e) => { if (glisse !== null && Math.abs(e.clientX - glisse) > 44) { glissa = true; J.livre.tourne(e.clientX < glisse ? 1 : -1); } glisse = null; }); $('carnet').addEventListener('click', (e) => { if (glissa) { glissa = false; e.stopPropagation(); e.preventDefault(); } }, true);
$('fiche').addEventListener('click', () => { if (montre && panel !== 'carnet') open('carnet'); });
function open(id) { if (id === 'carnet' && playing && J.actif && !save.h.carnet) { tip('Le carnet de Mamé est sur la table.', 3, VITE); return; } const lisait = panel === 'carnet'; if (id === 'carnet' && (!playing || KR.actif)) return; panel = id;
  if (id === 'carnet' && !lisait) { cadre(); if (scale < 1) size(); const p = montre ? pageDe(montre.id) : -1; J.livre.seule = innerWidth / innerHeight < 1.02; if (montre) { tCard = Math.min(tCard, 0.6); $('fiche').classList.remove('la'); root.classList.remove('carte'); } montre = null; J.livre.sort(p >= 0 ? p >> 1 : J.livre.d, p, calm); } else if (id !== 'carnet' && playing && !J.recitOuvert) { J.livre.range(); if (lisait && scale < 1) size(); }
  root.classList.toggle('livre', id === 'carnet'); if (id === null && !document.querySelector('.volet.ouvert,#carnet.ouvert')) return; for (const n of ['carnet', 'options', 'atelier', 'neuf', 'repos', 'parties']) $(n).classList.toggle('ouvert', n === id); root.classList.toggle('volets', !!id); if (id) { rends(); for (const k in K) K[k] = 0; if (id === 'carnet') setTimeout(() => $('carnet').focus({ preventScroll: true }), 50); } else if (playing) { cv.focus({ preventScroll: true }); if (!pause) reprend(); } }
document.querySelectorAll('.fermer').forEach((b) => b.addEventListener('click', () => open(null)));
$('bCarnet').addEventListener('click', () => open(panel === 'carnet' ? null : 'carnet')); $('bOptions').addEventListener('click', () => open(panel === 'options' ? null : 'options'));
function torch() { if (KR?.actif && !KR.lampe) { if (sound.ctx) sound.tone(700, 0.03, 0.05, 'square', sound.master); return; } me.torchOn = !me.torchOn; $('bLampe').setAttribute('aria-pressed', me.torchOn); if (sound.ctx) sound.tone(1900, 0.03, 0.05, 'square', sound.master); }
$('bLampe').addEventListener('click', torch);
$('cHeure').innerHTML = HOURS.map((h, i) => `<label><input type="radio" name="h" id="h${i}" value="${i}">${h.nom}</label>`).join('');
function pickHour(i) { hour = i; $('nHeure').textContent = HOURS[i].nom; $('h' + i).checked = true; } const nextHour = () => { if (KR?.actif) return; if (J?.actif && !save.h.fini) { tip('Dans l’histoire, l’heure change en dormant à la cabane.', 3, VITE); return; } save.heure = (hour + 1) % 3; pickHour(save.heure); };
$('bHeure').addEventListener('click', nextHour); $('cHeure').addEventListener('change', (e) => { save.heure = +e.target.value; pickHour(save.heure); store(); }); pickHour(hour);
function mute() { save.son = sound.on = !sound.on; store(); sound.level(); tip(sound.on ? 'Son activé' : 'Son coupé', 1.5, VITE); }
sound.on = save.son; sound.vol = save.vol / 100; $('vol').value = save.vol; $('sens').value = save.sens; $('inv').checked = save.inv; for (const r of document.querySelectorAll('[name=q]')) { r.checked = r.value === save.q; r.addEventListener('change', () => { save.q = r.value; scale = touch ? 0.8 : 1; store(); size(); }); }
$('vol').addEventListener('input', (e) => { save.vol = +e.target.value; sound.vol = save.vol / 100; sound.on = save.son = true; sound.level(); store(); }); $('sens').addEventListener('input', (e) => { save.sens = +e.target.value; store(); }); $('inv').addEventListener('change', (e) => { save.inv = e.target.checked; store(); });
let sure = 0; $('vider').addEventListener('click', (e) => { if (!sure) { sure = 1; e.target.textContent = 'Tout effacer, vraiment ?'; setTimeout(() => { sure = 0; $('vider').textContent = 'Vider le carnet'; }, 3500); return; } { const S = J?.actif ? save.h : save; S.vus.length = S.traces.length = 0; S.notes = {}; } store(); if (J) J.livre.montre(0); count(); e.target.textContent = 'Carnet vidé'; });
$('regle').innerHTML = [0, 50, 100, 150, 200].map((m) => `<i style="top:${m / 2.15}%"></i>`).join('') + '<b></b>'; const bead = $('regle').lastElementChild;

let dl = null; (async () => { try { dl = await window.claude?.use?.('downloads'); } catch { dl = null; } if (APP) dl = { save: (o) => o.data.arrayBuffer().then((b) => APP.photo(o.filename, b)) }; else if (!window.claude) dl = { save: (o) => partage(o.filename, o.data) }; $('bPhoto').hidden = !dl; })();
// Sur le site : la feuille de partage du téléphone, sinon un téléchargement.
async function partage(nom, data) { const f = new File([data], nom, { type: data.type }); if (touch && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { throw Object.assign(new Error('partage'), { code: e?.name === 'AbortError' ? 'declined' : 'rate' }); } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
// Un fichier pour le joueur : par Claude dans l'artefact, par la fenêtre « Enregistrer sous » ailleurs.
async function enregistre(filename, data) { if (APP?.fichier) return APP.fichier(filename, data); if (dl && !APP) return dl.save({ filename, data }); return partage(filename, data); }
async function photo() { if (!dl) return; draw(); cv.toBlob(async (b) => { $('flash').animate?.([{ opacity: 0.8 }, { opacity: 0 }], { duration: 450 }); try { await dl.save({ filename: `le-tombant-${Math.round(Math.max(0, -me.p.y))}m.png`, data: b }); tip(APP ? 'Photo rangée dans Images, dossier Le Tombant' : 'Photo enregistrée', 3, VITE); } catch (e) { tip(e?.code === 'declined' ? 'Photo annulée' : 'La photo n’a pas été enregistrée.', 3, VITE); } }, 'image/png'); }
$('bPhoto').addEventListener('click', photo);

let zone = ''; const seen = new Set(), place = (n) => avis.dit('lieu', n, 4.2);
const zoneOf = (p, d) => { if (d < 0.3) return 'La surface'; const s = p.z - edge(p.x); if (d > 160) return 'Les abysses'; if (d > 62) return 'La pénombre'; if (s < -66) return 'Le lagon'; if (s < 0) return 'Le jardin de corail'; return s < 40 && d > 12 ? 'Le tombant' : 'Le grand bleu'; };
const told = new Set(), once = (k, t, d) => { if (!told.has(k)) { told.add(k); tip(t, d); } };
let tHud = 0;
function hud(dt) {
  avis.step(dt, J.recitOuvert || cine.on, touch && tCard > 0.7); nextCard(dt); bouton();
  tHud -= dt; if (tHud > 0) return; tHud = 0.1; const p = me.p, d = Math.max(0, waveHeight(p.x, p.z, time) - p.y); $('metres').firstChild.nodeValue = d.toFixed(1).replace('.', ',') + ' '; bead.style.top = Math.min(100, d / 2.15) + '%';
  if (KR.actif) return; const z = me.mode === 'marche' ? 'L’île' : me.mode === 'barre' ? 'À bord' : zoneOf(p, d); if (z !== zone) { zone = z; $('zone').textContent = z; if (!seen.has(z) && !['La surface', 'L’île', 'À bord'].includes(z)) { seen.add(z); place(z); } }
  for (const k in PLACES) { const L = PLACES[k]; if (!seen.has(k) && L.p.distanceTo(p) < L.r) { seen.add(k); place(L.nom); } }
  if (d > 34 && !me.torchOn && !J.recitOuvert) once('lampe', touch ? 'À cette profondeur, le rouge a disparu. Allume la lampe pour retrouver les couleurs.' : 'À cette profondeur, le rouge a disparu. Appuie sur F pour allumer ta lampe.', 7);
  if (d > 118 && me.torchOn) once('noir', 'Éteins la lampe un instant : ici, ce sont les animaux qui éclairent.', 7);
}

/* ---------- boucle ---------- */
const lastCull = V(9999, 0, 0); let camp = 0;
function step(dt) {
  if (KR.actif) dt *= KR.ral; // le ralenti de la scène filmée
  time += dt; auBord(dt); const sp = bouge(dt); setHour(hour, 1 - Math.exp(-dt * 0.9), sea); if (KR.actif) KR.ciel(dt, cam); else U.uNuage.value += dt * 0.0011; cine.step(dt); view(dt); { const l = U.uFeux.value[3]; l.w = (0.22 + 0.12 * smooth(0, 0.04, U.uNight.value) + 0.55 * smooth(0.05, 0.8, U.uNight.value)) * (0.93 + 0.07 * Math.sin(time * 7) * Math.sin(time * 4.3)); } const p = cam.position;
  A.step(dt, playing ? p : tmp.set(p.x, 14, p.z), time); D.step(dt, time, p); D.S.material.uniforms.uStir.value = stir;
  if (lastCull.distanceTo(p) > 3) { lastCull.copy(p); F.cull(p, ...(save.q === 'leger' ? [0.6, 0.35] : save.q === 'max' ? [1.35, 2] : scale < 0.55 ? [0.6, 0.35] : scale < 0.75 ? [0.75, 0.55] : scale < 0.95 ? [0.9, 0.75] : [1, 1])); }
  if (playing) { gaze(dt); J.step(dt, cam); KR.step(dt, cam); hud(dt); lecture(dt); J.livre.step(dt, cam, calm); sea.uF.uFade.value = Math.max(0, 1 - Math.max(J.fondu, cine.noir, KR.noir)); sea.uF.uAlerte.value = KR.actif ? KR.alerte : J.actif ? J.alerte : 0; root.classList.toggle('lecture', !!J.recitOuvert); const s = p.z - edge(p.x); sound.step(dt, { depth: Math.max(0, -p.y), under: me.under, speed: sp, whale: A.whales[0].p.distanceTo(p), reef: smooth(-85, -40, s) * smooth(25, -2, s) * smooth(-40, -14, p.y), night: hour === 2 || KR.actif, muet: KR.muet, peur: KR.actif ? KR.peur : 0, terre: me.mode === 'marche' ? (dedans(p) ? 0.35 : 0.8) : 1 }); }
}
let last = 0, auto = true, tIps = 0, nIps = 0, tAuto = 20;
// Téléphone tenu debout : le jeu attend qu'on le tourne, ou qu'on choisisse de jouer comme ça.
const droit = matchMedia('(orientation:portrait) and (max-width:600px)'); let debout = false; const penche = () => root.classList.toggle('penche', touch && droit.matches && !debout); droit.addEventListener('change', penche); $('debout').addEventListener('click', () => { debout = true; penche(); }); penche();
function loop(now) { requestAnimationFrame(loop); if (!ready || !auto || (playing && root.classList.contains('penche'))) { last = now; return; } const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; if (raw <= 0) return; adapt(Math.min(raw, 0.25)); nIps++; if (save.ips && (tIps += raw) > 0.5) { $('ips').textContent = `${Math.round(nIps / tIps)} images/s, ${sea.rt.width} × ${sea.rt.height}`; tIps = nIps = 0; } else if (!save.ips) tIps = nIps = 0; if (playing && (pause || panel)) { if (!pause || panel) { lecture(dt); J.livre.step(dt, cam, calm); if (panel === 'carnet') cale(); } draw(); return; } step(dt); draw(); if (playing && (tAuto -= dt) < 0) { tAuto = 20; parties?.auto(); } }
const surEtape = () => setTimeout(() => { if (playing && J.actif && !cine.on) parties.auto(false, true); }, 1500);
// Accueil : continuer, recommencer, ou plonger sans contrainte.
function accueil() {
  playing = false; cine.arret(); change('nage'); P.place(5, -27, 0.95, true); D.C.carnet.visible = true; D.C.noix.montre([]); root.classList.remove('jeu'); $('mBase').hidden = false; $('mChoix').hidden = true; $('accueil').classList.remove('parti'); $('accueil').inert = false; const h = save.h, b = $('histoire'); root.classList.remove('pause', 'volets'); pause = false; $('pause').inert = true; $('bParties').hidden = !(APP || save.h?.carnet || save.parties?.some(Boolean)); b.textContent = h && !h.fini && h.carnet ? 'Continuer l’histoire' : h?.fini ? 'Reprendre l’exploration' : 'Commencer l’histoire'; for (const i of ['histoire', 'plonger']) $(i).disabled = false; startBtn.textContent = 'Balade libre'; $('recommencer').hidden = !h; b.focus({ preventScroll: true }); $('version').textContent = `Version ${VERSION}`; $('version').hidden = false; $('quitter').hidden = !APP;
  if (save.vu !== VERSION) { $('version').textContent = `Nouveau : version ${VERSION}`; }
}
function dive(mode, nouveau) {
  if (!ready || playing) return; sound.start(); playing = true; seen.clear(); zone = ''; const h = mode === 'histoire'; J.fondu = 1; if (h) J.commence(nouveau); else if (mode === 'kraken') { J.quitte(); me.torchOn = false; $('bLampe').setAttribute('aria-pressed', false); KR.commence(); monter(); } else { J.quitte(); pickHour(clamp(save.heure | 0, 0, 2)); P.place(3.6, -23.5, 0.95); monter(); } J.livre.cache(); J.livre.montre(0); montre = null; cards.length = 0; count(); root.classList.add('jeu'); $('accueil').classList.add('parti'); $('accueil').inert = true; cv.focus({ preventScroll: true }); reprend();
  if (mode === 'balade') setTimeout(() => { if (touch && appris('balade')) return; tip(touch ? 'Pouce gauche pour avancer, pouce droit pour regarder.' : 'E pour plonger. Z hisse la voile, Q et D pour barrer.', 7); }, 1600);
}
startBtn.addEventListener('click', () => choix(true)); $('bCalme').addEventListener('click', () => dive('balade')); $('bKraken').addEventListener('click', () => dive('kraken')); $('bMenuR').addEventListener('click', () => choix(false));
// La balade libre se fait au calme, ou de nuit avec le kraken.
function choix(v) { $('mBase').hidden = v; $('mChoix').hidden = !v; (v ? $('bCalme') : $('histoire').disabled ? startBtn : $('histoire')).focus({ preventScroll: true }); }
$('kReprendre').addEventListener('click', () => { const r = { bras: 'bras', tete: 'tete', noir: 'noir' }[KR.reprise] || 'bras'; J.fondu = 1; KR.commence(r, KR.conte); monter(); lastCull.set(9999, 0, 0); reprend(); }); $('kMenu').addEventListener('click', () => retourMenu()); $('histoire').addEventListener('click', () => dive('histoire', !save.h || !save.h.carnet));
let sur2 = 0; $('recommencer').addEventListener('click', (e) => { if (!sur2) { sur2 = 1; e.target.textContent = 'Tout reprendre à zéro ?'; setTimeout(() => { sur2 = 0; $('recommencer').textContent = 'Recommencer l’histoire'; }, 3500); return; } dive('histoire', true); });
$('retourMenu').addEventListener('click', () => { retourMenu(); }); function retourMenu() { J.range(); J.livre.cache(); lis = 0; sea.uF.uLire.value = 0; parties.auto(true); parties.tN = 0; parties.monte('auto'); playing = false; open(null); J.enMer = false; J.inviter(null); J.quitte(); KR.adieu = 0; KR.partent(); if (KR.actif) { KR.quitte(); me.torchOn = false; $('bLampe').setAttribute('aria-pressed', false); pickHour(clamp(save.heure | 0, 0, 2)); setHour(hour, 1, sea); } rends(); store(); me.p.set(-2, 0, -2); me.yaw = 0.1; me.pitch = -0.07; me.v.set(0, 0, 0); J.v.mesh.visible = false; avis.vide(); vis.classList.remove('vu'); sea.uF.uFade.value = 1; sea.uF.uAlerte.value = 0; F.cull(me.p); accueil(); }
function ouvreParties() { if (playing && !J.actif) { tip('La balade libre n’a rien à sauvegarder, à part le carnet.', 3, VITE); return; } parties.liste(); open('parties'); }
$('pReprendre').addEventListener('click', reprend); $('pSauver').addEventListener('click', ouvreParties); $('pReglages').addEventListener('click', () => open('options')); $('pMenu').addEventListener('click', retourMenu); $('bParties').addEventListener('click', ouvreParties); $('oParties').addEventListener('click', ouvreParties);
for (const b of ['pPlein', 'plein']) { $(b).hidden = !(APP ? APP.pleinEcran : document.fullscreenEnabled); $(b).addEventListener('click', async () => { if (APP) { APP.pleinEcran(); return; } try { if (document.fullscreenElement) await document.exitFullscreen(); else await root.requestFullscreen({ navigationUI: 'hide' }); } catch { tip('Le navigateur refuse le plein écran ici.', 3, VITE); } }); }
if (touch) document.addEventListener('visibilitychange', () => { if (document.hidden) sound.ctx?.suspend?.(); else sound.ctx?.resume?.(); }); // au téléphone, plus un bruit une fois l'écran quitté
for (const e of ['pagehide', 'visibilitychange']) (e === 'pagehide' ? window : document).addEventListener(e, () => { if (playing && (e === 'pagehide' || document.hidden)) { parties?.auto(); if (document.hidden) enPause(true); } });
for (const b of ['quitter', 'pQuitter']) $(b).addEventListener('click', () => { if (playing) parties?.auto(true); store(); APP?.quitter(); }); $('pQuitter').hidden = !APP;
// Version PC : Échap met en pause, puis reprend. Il ne quitte jamais le plein écran (F11 pour ça).
if (APP) window.tombantEchap = () => { if (playing && pause && !panel && performance.now() - tEchap > 350) reprend(); };
$('neufListe').innerHTML = NOUVEAUTES.map((v) => `<section><h3>${v.version}</h3><p>${v.date}</p><ul>${v.points.map((p) => `<li>${p}</li>`).join('')}</ul></section>`).join(''); $('version').addEventListener('click', () => { save.vu = VERSION; store(); $('version').textContent = `Version ${VERSION}`; open('neuf'); });
$('ipsOn').checked = !!save.ips; $('ips').hidden = !save.ips; $('ipsOn').addEventListener('change', (e) => { save.ips = e.target.checked; $('ips').hidden = !save.ips; store(); });
$('repOn').checked = save.repere; $('repOn').addEventListener('change', (e) => { save.repere = e.target.checked; store(); });
{ const b = $('tAgir'); let t0 = 0; b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } avis.oublie(LECON); b.classList.remove('neuf'); if (tape) { tape = ''; K.e = 0; t0 = -1e9; return; } K.e = 1; t0 = performance.now(); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { if (n === 'pointerup' && performance.now() - t0 < 320 && bTexte) { tape = bTexte; K.e = 1; } else if (!tape) K.e = 0; }); } $('tSiffle').addEventListener('pointerdown', () => J.siffle()); $('tMalle').addEventListener('pointerdown', () => J.malle()); $('tSonar').addEventListener('pointerdown', () => J.onde()); $('tManger').addEventListener('pointerdown', () => J.manger()); $('besace').addEventListener('click', () => J.manger());
if (APP) { root.classList.add('app'); APP.surMaj?.((m) => { const e = $('maj'); e.hidden = false; e.textContent = m.pret ? `Version ${m.version} prête. Relancer pour l’installer` : `Téléchargement de la version ${m.version}… ${m.pct ?? 0} %`; e.disabled = !m.pret; }); $('maj').addEventListener('click', () => { store(); APP.installer(); }); }
// Version téléphone : la touche Retour ferme, met en pause ou reprend. À l'accueil, elle laisse sortir.
window.tombantRetour = () => { if (!playing && !panel) { if (!$('mChoix').hidden) { choix(false); return true; } store(); return false; } if (panel) open(null); else if (J.recitOuvert || cine.on) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); else if (pause) reprend(); else enPause(true); return true; };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ p: playing ? me.p.toArray() : null, yaw: me.yaw, pitch: me.pitch })); const resume = (d) => { if (d?.p) { me.p.fromArray(d.p); me.yaw = d.yaw; me.pitch = d.pitch; } }; hot?.ready ? hot.ready(resume) : resume(hot?.data);
window.tombant = { KR: () => KR, avis, parties: () => parties, pause: (v) => enPause(v), get gele() { return pause; }, get libreS() { return libreS; }, set libreS(v) { libreS = v; }, P: () => P, cine, monter, apied, quitter, K, me, cam, sea, step, draw, U, scene, renderer, F: () => F, A: () => A, portrait, open, discover, trouve, lu, cale, lecture, get montre() { return montre; }, get panel() { return panel; }, save, dive, J: () => J, vus, accueil, edge, height, PLACES, view, setHour: (i) => { pickHour(i); setHour(i, 1, sea); }, get auto() { return auto; }, set auto(v) { auto = v; }, set playing(v) { playing = v; }, cull: () => F.cull(me.p), set time(v) { time = v; }, get time() { return time; }, scan };
load().catch((e) => { console.error(e); startBtn.textContent = 'La plongée n’a pas pu démarrer'; document.querySelector('.lead').textContent = 'Recharge la page. Si ça recommence, essaie un autre navigateur.'; });
requestAnimationFrame(loop);
