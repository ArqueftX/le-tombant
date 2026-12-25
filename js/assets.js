// Chargement des modèles sculptés et des matières.
import * as THREE from '../lib/three.module.min.js';
import { MINI, U } from './sea.js';

const base = new URL('../assets/', import.meta.url).href;
export const MAT = ['roche', 'sable', 'polype', 'meandre', 'eponge', 'ecaille', 'peau', 'bois', 'croute', 'croute_r'];
// Matières des décors, faites à part : bois, tressage, chaume… Couleur, et relief (_r). Moitié moins grandes sur téléphone.
const DECO = ['planche', 'planche_r', 'tresse', 'tresse_r', 'chaume', 'chaume_r', 'ecorce', 'ecorce_r', 'metal', 'metal_r', 'herbe', 'herbe_r', 'feuille', 'feuille_r', 'toile_r', 'palme']; MAT.push(...DECO);
for (const m of MAT) U['t_' + m] = { value: null };
async function image(n) {
  const b = await createImageBitmap(await (await fetch(base + n + '.webp')).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(MINI && DECO.includes(n) ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'medium' } : {}) });
  const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// Un modèle = plusieurs niveaux de détail. uv.y = valeur (pied 0, pointe 1), aux = (0, hauteur, 0, occlusion).
async function pack(n) {
  const { modeles: h, octets } = await (await fetch(base + n + '.json')).json(), txt = atob(octets), oc = new Uint8Array(txt.length), out = {}; for (let i = 0; i < oc.length; i++) oc[i] = txt.charCodeAt(i); const buf = oc.buffer;
  for (const [name, lods] of Object.entries(h)) out[name] = lods.map((d) => {
    const q = new Uint16Array(buf, d.o[0], d.n * 4), nr = new Int8Array(buf, d.o[1], d.n * 4), va = new Uint8Array(buf, d.o[2], d.n * 4), ix = d.big ? new Uint32Array(buf, d.o[3], d.i) : new Uint16Array(buf, d.o[3], d.i);
    const p = new Float32Array(d.n * 3), N = new Float32Array(d.n * 3), uv = new Float32Array(d.n * 2), aux = new Float32Array(d.n * 4);
    for (let i = 0; i < d.n; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = d.lo[k] + (q[i * 4 + k] / 65535) * d.sp[k]; N[i * 3 + k] = nr[i * 4 + k] / 127; } uv[i * 2 + 1] = va[i * 4] / 255; aux[i * 4 + 1] = Math.max(0, p[i * 3 + 1]); aux[i * 4 + 3] = va[i * 4 + 1] / 255; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 4)); g.setIndex(new THREE.BufferAttribute(ix.slice(), 1)); return g;
  });
  return out;
}
export async function charge(tick) {
  let k = 0; const n = MAT.length + 3, un = () => tick((++k / n) * 0.3);
  const [recif, baleines, mains] = await Promise.all([pack('recif').then((x) => (un(), x)), pack('baleines').then((x) => (un(), x)), pack('mains').then((x) => (un(), x)), ...MAT.map((m) => image(m).then((t) => { U['t_' + m].value = t; un(); }))]);
  return { ...recif, ...baleines, ...mains };
}
