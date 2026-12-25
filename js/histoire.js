// Les mots de l'histoire. Tout le texte à lire est ici, facile à retoucher.
// Phrases de la scène d'ouverture, dans l'ordre des plans.
export const INTRO = ['Mamé est partie cet hiver.', 'Elle m’a laissé sa cabane, et sa pirogue à voile rouge.', 'Et un carnet à moitié vide.', 'Elle dessinait tout ce qui vit ici. Un par un, pendant quarante ans.', 'Et puis, un soir, elle s’est arrêtée au milieu d’une page.'];
export const MOT = { titre: 'Un mot glissé dans le carnet', texte: ['La pirogue est au bout du ponton. Elle connaît le chemin, toi pas encore.', 'Commence par le lagon. Le reste viendra tout seul. Et mange quelque chose avant de partir.'] };
// Quatre pages, quatre notes. Mises bout à bout, elles forment le chant de Lune.
export const PAGES = [
  { titre: 'Première page', texte: ['J’avais neuf ans quand je l’ai entendue. Quatre notes, toujours les mêmes, et puis plus rien.', 'J’ai cru que c’était la mer qui chantait. C’était une baleine. Je l’ai appelée Lune.'] },
  { titre: 'Deuxième page', texte: ['Lune revenait chaque hiver. Elle passait au-dessus de l’épave, je descendais avec ma corde et mes cailloux, et on se regardait.', 'Je ne savais pas quoi lui dire, alors je sifflais son chant, un peu faux. Elle attendait toujours que j’aie fini.', 'Ce n’est pas une tempête qui a couché ce bateau. Une nuit, quelque chose est monté d’en bas. J’ai sifflé, et Lune est venue se mettre entre nous. Elle en a gardé des ronds sur la peau.'] },
  { titre: 'Troisième page', texte: ['Cette année, elle est venue avec un petit. Il a une tache blanche sur la queue, en forme de virgule.', 'Lune nageait lentement. Elle était très vieille, et moi aussi. Je crois qu’elle voulait me le montrer.'] },
  { titre: 'Quatrième page', texte: ['J’ai lesté cette bouteille et je l’ai laissée tomber là où Lune s’est endormie. Si tu la lis, c’est que tu l’as trouvée.', 'Ne sois pas triste trop longtemps. Une baleine qui s’endort au fond nourrit la mer pendant des dizaines d’années. Tout ce qui brille ici, c’est encore un peu elle.', 'Et si un soir tu as peur en mer, siffle.'] },
  { titre: 'Dernière page du carnet', texte: ['Un point, c’est quand l’histoire s’arrête.', 'Une virgule, c’est quand elle reprend son souffle.'] },
];
export const NUIT = ['Cette nuit-là, Virgule a dormi devant la plage.', 'De temps en temps il soufflait, comme pour vérifier que j’étais là.'];
export const FIN = ['Virgule, baleine à bosse.', 'Vu pour la dernière fois au lever du soleil, cap au large, avec les siens.'];
// Le carnet : la page que Mamé n'a pas finie, et ce qu'on écrit en face, au fil de l'histoire.
export const MAME_FIN = ['Ce soir, quelqu’un est venu jusqu’au ponton. Quelqu’un de tout petit, et tout seul.', 'Il ne tient pas en place. Je le dessine vite, avant qu’il'];
export const VIRGULE = ['Pris dans un vieux filet, dans le lagon. Le dessin que Mamé n’a jamais fini, c’était lui.', 'C’est le petit de Lune.', FIN[1]];
export const CREDIT = ['Le Tombant', 'Certains soirs, si tu siffles, on te répond.'];
// La nuit du large, quand la bête monte. Le mode Kraken garde ses propres phrases, dans kraken.js.
export const LARGE = 'Le vent nous a poussés au large.';
export const TEMPETE = {
  lieu: 'Au large du tombant', vent: 'Le vent se lève d’un coup.', perdue: 'On ne voit plus l’île. Virgule reste collé à la coque.', vol: 'Un cri. Virgule !', rendu: 'Il file se cacher sous la coque.', siffle: 'Mamé l’avait écrit : si tu as peur en mer, siffle.',
  reponse: 'Quatre notes, plus graves, de très loin. Quelqu’un d’autre connaît la chanson.', aube: 'Le jour se lève. Ils sont trois, et ils tournent autour de Virgule.',
};
export const DIRE = {
  cri: 'Un petit cri, quelque part dans le lagon.', filet: 'Un baleineau, pris dans un vieux filet.', libre: 'Il a une tache blanche sur la queue, en forme de virgule. Virgule, donc.',
  suivre: 'Il s’éloigne, puis se retourne. Il veut que tu le suives.', limite: 'Virgule ne descend pas plus bas. Il t’attend.', retour: 'Virgule t’a attendu.',
  petit: 'Lune, c’était sa mère.', lune: 'C’est elle.', repond: 'Les quatre notes descendent dans le noir. Et le noir répond.',
  ronds: 'Des ronds, partout sur les planches. Gros comme des assiettes.', eveil: 'Ce n’est pas Lune qui a répondu.', rode: 'Quelque chose remonte avec toi.', nuit: 'Le ciel est devenu noir d’un coup. Virgule ne quitte plus la pirogue.', venus: 'Ils sont venus pour lui.',
  autres: 'Quatre notes, plus graves, de très loin. Quelqu’un d’autre connaît la chanson.', hesite: 'Il les regarde. Il te regarde.', front: 'Il revient une fois. Il pose son front contre ta main.', part: 'Et puis il s’en va.',
  noyade: 'Quelque chose te pousse vers le haut.', corde: 'La corde de Mamé te ramène à la pirogue.', recif: 'Le récif. Mamé jetait toujours l’ancre ici.',
};
// Les mêmes conseils, pour qui joue au doigt.
export const DOIGT = {
  'Z Q S D pour marcher, la souris pour regarder, E pour agir.': 'Pouce gauche pour marcher, pouce droit pour regarder.',
  'Touche C pour ouvrir le carnet.': 'Le bouton Carnet l’ouvre à tout moment.',
  'Z hisse la voile, S l’affale. Q et D pour barrer. La souris tourne la tête.': 'Manche vers le haut pour hisser la voile, vers le bas pour l’affaler, sur les côtés pour barrer.',
  'En surface, maintiens Espace pour prendre une grande inspiration.': 'En surface, maintiens la flèche du haut pour prendre une grande inspiration.',
  'Appuie sur V pour manger une noix de coco, à terre ou à bord.': 'Le bouton Manger ouvre une noix de coco, à terre ou à bord.',
  'Le vieux sonar de Mamé : R envoie une onde, l’écho revient d’où vient le cri.': 'Le vieux sonar de Mamé : le bouton Sonar envoie une onde, l’écho revient d’où vient le cri.',
  'Tu connais la première note. Appuie sur G pour la siffler.': 'Tu connais la première note. Le bouton Siffler la joue.',
};
export const NOTES = [220, 261.63, 329.63, 293.66];
export const MATERIEL = {
  tenue: { nom: 'Combinaison', quoi: 'Jusqu’où tu peux descendre', niv: [{ nom: 'Combinaison de Mamé', effet: '20 m', v: 20 }, { nom: 'Combinaison épaisse', effet: '60 m', v: 60, prix: 10 }, { nom: 'Combinaison renforcée', effet: '135 m', v: 135, prix: 20 }, { nom: 'Scaphandre souple', effet: '230 m', v: 230, prix: 30 }] },
  air: { nom: 'Bouteille', quoi: 'Combien de temps tu restes sous l’eau', niv: [{ nom: 'À pleins poumons', effet: 'apnée', v: 0 }, { nom: 'Vieille bouteille', effet: '4 min', v: 240, prix: 4 }, { nom: 'Bouteille neuve', effet: '7 min', v: 420, prix: 8 }, { nom: 'Bi-bouteille', effet: '12 min', v: 720, prix: 16 }, { nom: 'Recycleur', effet: '20 min', v: 1200, prix: 26 }] },
  palmes: { nom: 'Palmes', quoi: 'Ta vitesse', niv: [{ nom: 'Palmes en caoutchouc', effet: 'normale', v: 1 }, { nom: 'Longues palmes', effet: '+20 %', v: 1.2, prix: 7 }, { nom: 'Palmes de carbone', effet: '+40 %', v: 1.4, prix: 15 }] },
  lampe: { nom: 'Lampe', quoi: 'Ce que tu vois dans le noir', niv: [{ nom: 'Lampe à pile', effet: 'faible', v: 0.6 }, { nom: 'Lampe étanche', effet: 'claire', v: 1.1, prix: 6 }, { nom: 'Phare', effet: 'puissante', v: 1.9, prix: 12 }] },
};
