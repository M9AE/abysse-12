// Textes du jeu.
export const NAME = 'Abysse 12';

export const CREW = [
  { k: 'toi', name: 'Toi' },
  { k: 'ondine', name: 'Ondine' },
  { k: 'bernard', name: 'Bernard' },
  { k: 'lili', name: 'Lili' },
  { k: 'nestor', name: 'Nestor' },
];

export const WHEN = { any: 'Utilisable à tout moment, même hors de ton tour.', turn: 'Utilisable pendant ton tour.', start: 'Utilisable pendant ton tour, avant de débrancher.' };

export const TOOLS = {
  1: { name: 'Balise ≠', short: 'Balise ≠', text: 'Pose la balise entre deux de tes câbles voisins de valeurs différentes. L’un des deux peut déjà être débranché. Deux jaunes comptent comme identiques.' },
  2: { name: 'Sas d’échange', short: 'Échange', text: 'Échange un de tes câbles branchés contre un câble d’un coéquipier, choisi par lui. Chacun range le nouveau à sa place, et toute l’équipe voit d’où il part et où il arrive.' },
  3: { name: 'Trident', short: 'Trident', text: 'Pendant une coupe en duo, annonce une valeur (pas le jaune) et vise trois câbles d’un même coéquipier. Un seul bon suffit.' },
  4: { name: 'Fusée éclairante', short: 'Fusée', text: 'Pose un jeton d’info devant un de tes câbles bleus.' },
  5: { name: 'Grand balayage', short: 'Balayage', text: 'Pendant une coupe en duo, annonce une valeur (pas le jaune) et vise tout le support d’un coéquipier.' },
  6: { name: 'Soupape', short: 'Soupape', text: 'Fais baisser la pression d’un cran.' },
  7: { name: 'Dynamo', short: 'Dynamo', text: 'Recharge une ou deux sondes jumelles déjà utilisées.' },
  8: { name: 'Sonar', short: 'Sonar', text: 'Annonce un numéro. Chaque joueur, toi compris, dit s’il a au moins un câble bleu branché de cette valeur.' },
  9: { name: 'Caisson étanche', short: 'Caisson', text: 'Avant une coupe en duo : pendant ce tour, une erreur ne fait pas monter la pression et le câble rouge ne détruit pas la station.' },
  10: { name: 'Double fréquence', short: '2 fréq.', text: 'Pendant une coupe en duo, annonce deux valeurs que tu possèdes, jaune compris. Se combine avec la sonde, le trident et le balayage.' },
  11: { name: 'Relais', short: 'Relais', text: 'Passe ton tour et désigne le joueur suivant. La partie continue ensuite dans l’ordre à partir de lui.' },
  12: { name: 'Balise =', short: 'Balise =', text: 'Pose la balise entre deux de tes câbles voisins de même valeur. L’un des deux peut déjà être débranché. Deux jaunes comptent comme identiques.' },
};

export const RULES = `
<h3>But</h3><p>Le réacteur de la station s’emballe. Ensemble, débranchez tous les câbles. Vous perdez si quelqu’un touche le câble rouge ou si la pression atteint la limite.</p>
<h3>Les câbles</h3><p>48 bleus (de 1 à 12, quatre de chaque), 1 rouge et 2 jaunes. Chacun range les siens du plus petit au plus grand et ne voit que son propre support.</p>
<p>Le rouge se range à sa place connue : la frise indique entre quels numéros. Pour les jaunes, la frise montre 3 emplacements possibles, mais seuls 2 sont en jeu.</p>
<h3>Mise en place</h3><p>À tour de rôle, chacun pose un jeton d’info devant un de ses câbles bleus.</p>
<h3>À ton tour</h3>
<p><b>Coupe en duo.</b> Vise un câble d’un coéquipier et annonce sa valeur. Tu dois avoir cette valeur dans ton jeu. Si c’est juste, les deux câbles sont débranchés. Sinon la pression monte d’un cran et la vraie valeur est marquée d’un jeton. Si c’était le rouge, tout est perdu.</p>
<p><b>Coupe en solo.</b> Si tu détiens tous les câbles restants d’une valeur (2 ou 4), débranche-les d’un coup.</p>
<p><b>Révéler le rouge.</b> Uniquement quand il ne te reste que lui.</p>
<h3>Le jaune</h3><p>Les jaunes ont tous la même valeur : « jaune ». Leur numéro ne sert qu’au rangement.</p>
<h3>Sonde jumelle</h3><p>Une fois par partie, vise deux câbles d’un même coéquipier au lieu d’un. Un seul bon suffit. Si l’un des deux est rouge, rien n’explose.</p>
<h3>Outils partagés</h3><p>Autant que de joueurs. L’outil n° 7 se déverrouille quand deux câbles « 7 » sont débranchés, et ainsi de suite. Chacun sert une seule fois.</p>
<h3>Pression</h3><p>À 4 joueurs, la 4<sup>e</sup> erreur est fatale. À 5 joueurs, la 5<sup>e</sup>.</p>`;
