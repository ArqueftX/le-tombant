// Le site : jouer hors connexion et poser le jeu sur l'écran d'accueil.
const $ = (i) => document.getElementById(i), pose = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), doigt = matchMedia('(pointer:coarse)').matches;
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => { /* le jeu marche aussi sans */ }));
document.addEventListener('gesturestart', (e) => e.preventDefault()); // pas de zoom à deux doigts dans Safari
if (!pose && doigt) {
  const b = document.createElement('button'), v = document.createElement('aside'); b.textContent = 'Installer le jeu'; b.id = 'poser'; $('bas').querySelector('.liens').prepend(b); let invite = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; }); addEventListener('appinstalled', () => { b.hidden = true; ferme(); });
  v.id = 'aide'; v.className = 'volet'; v.setAttribute('aria-label', 'Installer le jeu'); v.innerHTML = `<header><h2>Installer</h2><button type="button" class="fin">Fermer</button></header><div class="corps"><p>Le jeu se pose sur ton écran d’accueil comme une application. Il s’ouvre en plein écran et marche sans connexion.</p><ol>${iOS
    ? '<li>Ouvre cette page dans <b>Safari</b>.</li><li>Touche <b>Partager</b>, le carré avec une flèche vers le haut. Si tu ne le vois pas, touche d’abord les <b>trois points</b> à côté de l’adresse.</li><li>Descends jusqu’à <b>Sur l’écran d’accueil</b>, puis touche <b>Ajouter</b>.</li>'
    : '<li>Ouvre le menu du navigateur, les trois points.</li><li>Choisis <b>Ajouter à l’écran d’accueil</b> ou <b>Installer l’application</b>.</li>'}</ol><p>Installe-le avant de commencer l’histoire : sur iPhone, une partie commencée ici ne suit pas dans l’application.</p></div>`;
  document.body.append(v); const ferme = () => { v.classList.remove('ouvert'); v.inert = true; }; v.inert = true; v.querySelector('.fin').addEventListener('click', ferme);
  b.addEventListener('click', async () => { if (invite) { const i = invite; invite = null; i.prompt(); return; } v.inert = false; v.classList.add('ouvert'); });
}
