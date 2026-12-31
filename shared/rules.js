// Toutes les règles et tous les chiffres du jeu sont ici : c'est le fichier à modifier pour l'équilibrage.

export const PROTECT_REPS = 5;                  // 5 pompes…
export const PROTECT_MS = 20 * 60 * 1000;       // …protègent le fort pendant 20 minutes
export const NPC_TRUCE_MS = 30 * 60 * 1000;     // un fort de brigands vaincu se reconstruit
export const LOOT_SHARE = 0.25, LOOT_MAX = 40;  // part des pompes non dépensées qu'on peut piller
export const WOUNDED = { A: 0.6, D: 0.6 };     // part des soldats tombés qui sont seulement blessés et reviennent
export const MAX_GROUPS = 6;

export const START = { army: { soldat: 6, mousquetaire: 3, tambour: 1 }, defense: { rempart: { mousquetaire: 3 }, porte: { soldat: 6 }, donjon: { tambour: 1 } }, pts: 0, stock: 10 };

// La boulangerie : une armée a besoin de pain. pain = nombre de soldats nourris.
export const FOURS = [null,
  { name: 'Petit four', pain: 10, cost: 0 }, { name: 'Boulangerie du village', pain: 20, cost: 6 }, { name: 'Deux fours à pain', pain: 32, cost: 10 }, { name: 'Boulangerie et son moulin', pain: 48, cost: 16 }, { name: 'Grande boulangerie', pain: 70, cost: 24 },
  { name: 'Boulangerie du Roi', pain: 100, cost: 34 }, { name: 'Fournil de garnison', pain: 140, cost: 46 }, { name: 'Manutention royale', pain: 190, cost: 60 }, { name: 'Pains du royaume', pain: 250, cost: 75 }];
export const FOUR_MAX = FOURS.length - 1;
/** Le plus petit four qui nourrit n soldats. */
export const fourPour = n => { let l = 1; while (l < FOUR_MAX && FOURS[l].pain < n) l++; return l; };
export const MATERIAUX = .6;     // agrandir son château offre 60 % du prix en matériaux pour bâtir

// bld = efficacité contre portes et tours ; wall = contre les murs de pierre ; cav = contre les cavaliers ;
// chg = force de la charge ; arm = part des coups reçus (0,8 = 20 % de moins) ; mel = coup au corps à corps d'un tireur ; lob = tire par-dessus les murs
export const UNITS = {
  soldat:       { name: 'Soldat', plural: 'Soldats', cost: 5, hp: 100, dmg: 14, range: 2.4, cd: 1.0, speed: 3.2, bld: .55, wall: 0, cav: 1,
                  desc: 'Le fantassin de base, casque et cuirasse. Solide et pas cher.' },
  mousquetaire: { name: 'Mousquetaire', plural: 'Mousquetaires', cost: 8, hp: 70, dmg: 30, range: 24, cd: 3.6, speed: 3.0, bld: .1, wall: 0, ranged: true, shot: 'balle', acc: .85,
                  desc: 'Tire de loin. Redoutable sur les remparts, fragile au corps à corps.' },
  sapeur:       { name: 'Sapeur', plural: 'Sapeurs', cost: 10, hp: 120, dmg: 15, range: 2.3, cd: 1.1, speed: 3.1, bld: 3.4, wall: .5, cav: 1,
                  desc: 'Gros bras : près d’un bélier, il le fait frapper plus fort. Avec une masse, il troue les murs.' },
  tambour:      { name: 'Tambour', plural: 'Tambours', cost: 10, hp: 80, dmg: 7, range: 2.0, cd: 1.3, speed: 3.2, bld: .1, wall: 0, cav: 1, aura: 9,
                  desc: 'Il donne du courage à tous les soldats autour de lui.' },
  grenadier:    { name: 'Grenadier', plural: 'Grenadiers', cost: 12, hp: 110, dmg: 34, range: 11, cd: 3.8, speed: 3.0, bld: 2.6, wall: 1.6, splash: 2.4, ranged: true, shot: 'grenade',
                  desc: 'Ses grenades fauchent les défenseurs et font tomber les tours.' },
  tireur:       { name: 'Tireur d’élite', plural: 'Tireurs d’élite', cost: 14, hp: 70, dmg: 46, range: 34, cd: 5.4, speed: 3.1, bld: .1, wall: 0, ranged: true, shot: 'balle', acc: .97,
                  desc: 'Un chasseur au canon rayé. Il touche presque à coup sûr, de très loin.' },
  cavalier:     { name: 'Cavalier', plural: 'Cavaliers', cost: 15, hp: 210, dmg: 30, range: 2.6, cd: 1.0, speed: 7.5, bld: .15, wall: 0, cav: 1, chg: 2, mount: true,
                  desc: 'Vétéran à cheval, très rapide. Sa charge frappe deux fois plus fort.' },
  dragon:       { name: 'Dragon', plural: 'Dragons', cost: 18, hp: 180, dmg: 28, range: 20, cd: 3.4, speed: 7.0, bld: .1, wall: 0, ranged: true, shot: 'balle', acc: .8, mel: 16, chg: 1, mount: true,
                  desc: 'Il galope, il tire, et il est déjà ailleurs.' },
  garde:        { name: 'Garde du Roi', plural: 'Gardes du Roi', cost: 20, hp: 210, dmg: 27, range: 2.6, cd: 1.0, speed: 3.3, bld: .7, wall: 0, cav: 1.5, arm: .85,
                  desc: 'L’élite en cuirasse. Un seul vaut plusieurs soldats.' },
  canon:        { name: 'Canon', plural: 'Canons', cost: 25, hp: 170, dmg: 80, range: 46, cd: 5.5, speed: 1.6, bld: 2.6, wall: 3, splash: 2, ranged: true, shot: 'boulet', min: 6, big: true,
                  desc: 'Lent, mais il ouvre des brèches dans les murs à très longue distance.' },
  mortier:      { name: 'Mortier', plural: 'Mortiers', cost: 35, hp: 170, dmg: 85, range: 58, cd: 8.5, speed: 1.3, bld: 2, wall: 1.1, splash: 4.6, ranged: true, shot: 'bombe', min: 14, lob: true, big: true,
                  desc: 'Ses bombes passent par-dessus les murs et tombent dans la cour.' },
  belier:       { name: 'Bélier', plural: 'Béliers', cost: 15, hp: 420, dmg: 110, range: 3.6, cd: 2.4, speed: 2.7, bld: 2.2, wall: 0, arm: .7, big: true, belier: true,
                  desc: 'Un gros tronc ferré sous un toit, sur 4 roues. Lui seul casse les portes.' }
};
export const TYPES = Object.keys(UNITS);

// Les armes au choix. La première est gratuite ; les autres s'achètent une seule fois, pour tous tes soldats de ce type.
// Chaque arme remplace seulement les chiffres qu'elle indique.
export const ARMS = {
  soldat: {
    pique:      { name: 'Pique', cost: 0, range: 3, cav: 2, desc: 'Longue. Frappe deux fois plus fort les cavaliers.' },
    hallebarde: { name: 'Hallebarde', cost: 15, dmg: 17, cav: 1.4, bld: .95, desc: 'Un fer lourd : plus de dégâts à chaque coup.' },
    epee:       { name: 'Épée et rondache', cost: 20, range: 2.1, arm: .72, desc: 'Le bouclier arrête plus d’un quart des coups.' } },
  mousquetaire: {
    mousquet:   { name: 'Mousquet à mèche', cost: 0, desc: 'Lourd et sûr. L’arme de l’armée du Roi.' },
    fusil:      { name: 'Fusil à silex', cost: 25, cd: 2.9, dmg: 28, range: 25, desc: 'Tire plus vite et un peu plus loin.' },
    baionnette: { name: 'Fusil à baïonnette', cost: 30, dmg: 28, mel: 17, hp: 80, desc: 'Se défend au corps à corps au lieu de subir.' } },
  sapeur: {
    hache:      { name: 'Hache', cost: 0, desc: 'Solide et rapide, pour se battre au pied des murs.' },
    masse:      { name: 'Masse', cost: 15, dmg: 14, bld: 2.6, wall: 2, desc: 'Elle casse les murs, coup après coup.' },
    petard:     { name: 'Pétard', cost: 30, dmg: 60, range: 3.4, cd: 7.5, bld: 5, wall: 3, splash: 3, ranged: true, shot: 'petard', desc: 'Une charge de poudre posée au pied du mur. Énorme.' } },
  tambour: {
    tambour:    { name: 'Tambour', cost: 0, buf: 'atk', desc: 'Autour de lui, tes hommes frappent 12 % plus fort.' },
    etendard:   { name: 'Étendard', cost: 20, buf: 'def', desc: 'Il porte ton drapeau : 15 % de dégâts en moins autour de lui.' } },
  grenadier: {
    grenade:    { name: 'Grenades', cost: 0, desc: 'Lancées loin, elles éclatent vite.' },
    bombe_main: { name: 'Grenades lourdes', cost: 30, dmg: 54, range: 8.5, cd: 5, splash: 3.2, desc: 'Plus près, plus lent, mais quel souffle.' } },
  tireur: {
    carabine:   { name: 'Carabine rayée', cost: 0, desc: 'Légère et très précise.' },
    rempart:    { name: 'Fusil de rempart', cost: 35, dmg: 80, range: 40, cd: 8, speed: 2.5, bld: .5, desc: 'Un fusil géant. Une balle, un homme.' } },
  cavalier: {
    sabre:      { name: 'Sabre', cost: 0, desc: 'Rapide et mortel dans la mêlée.' },
    lance:      { name: 'Lance', cost: 30, range: 3.4, chg: 3.2, cd: 1.35, desc: 'Une charge terrible, puis des coups plus lents.' },
    pistolet:   { name: 'Pistolets', cost: 25, dmg: 32, range: 10, cd: 2.4, ranged: true, shot: 'balle', acc: .85, mel: 24, desc: 'Tire à bout portant sans s’arrêter au contact.' } },
  dragon: {
    mousqueton: { name: 'Mousqueton', cost: 0, desc: 'Un mousquet court, fait pour le cheval.' },
    pistolet:   { name: 'Paire de pistolets', cost: 25, range: 11, cd: 1.8, dmg: 27, mel: 20, desc: 'Moins loin, mais deux fois plus vite.' } },
  garde: {
    pertuisane: { name: 'Pertuisane', cost: 0, desc: 'Noble et longue. Bonne contre les cavaliers.' },
    espadon:    { name: 'Espadon', cost: 40, dmg: 23, cav: 1, sweep: 3, cd: 1.15, desc: 'Une épée géante qui touche trois ennemis d’un coup.' } },
  canon: {
    boulet:     { name: 'Boulets', cost: 0, desc: 'Le meilleur ami des murs qui tombent.' },
    mitraille:  { name: 'Mitraille', cost: 45, dmg: 52, range: 21, cd: 5, splash: 4.4, bld: .4, wall: .2, shot: 'mitraille', desc: 'Fauche des rangs entiers de près. Inutile sur la pierre.' } },
  mortier: {
    bombe:      { name: 'Bombes', cost: 0, desc: 'Une grosse explosion au milieu de la cour.' },
    incendiaire:{ name: 'Pots à feu', cost: 50, dmg: 32, fire: 9, desc: 'Le sol brûle pendant 7 secondes.' } },
  belier: {
    tronc:      { name: 'Tronc ferré', cost: 0, desc: 'Un chêne entier, avec une tête en fer.' },
    tete:       { name: 'Tête de bronze', cost: 25, dmg: 150, desc: 'Plus lourde : les portes tombent plus vite.' } }
};
export const armOf = (type, arm) => Object.hasOwn(ARMS[type], arm || '') ? arm : Object.keys(ARMS[type])[0];
export const freeArms = () => Object.fromEntries(TYPES.map(t => [t, armOf(t)]));
const STATS = {}, VIDE = { hp: 0, dmg: 0, range: 0, cd: 1, speed: 0, bld: 0, wall: 0, cav: undefined, ranged: false, shot: undefined, acc: undefined, mel: 0, splash: 0, chg: undefined, arm: undefined, aura: 0, buf: undefined, min: 0, lob: false, big: false, mount: false, sweep: 0, fire: 0, belier: false };
/** Les échelles : portées par les hommes à pied, on les garde d'une bataille à l'autre. */
export const ECHELLE = { cost: 4, max: 12 };
/** Les bouches à nourrir et à loger : un bélier n'est qu'une machine, il attend dans la cour. */
export const MAX_BELIERS = 5, hommes = n => count(n) - (n?.belier || 0);
/** Peut-il faire un trou dans un mur ? */
export const perceMur = d => d.wall >= 1 && d.type !== 'grenadier';
/** Peut-il monter à une échelle (et la porter) ? */
export const aPied = t => !UNITS[t].mount && !UNITS[t].big;
/** Chiffres d'un soldat avec son arme. */
export const statsOf = (type, arm) => { const a = armOf(type, arm); return STATS[type + a] ??= Object.freeze({ ...VIDE, ...UNITS[type], ...ARMS[type][a], name: UNITS[type].name, desc: UNITS[type].desc, cost: UNITS[type].cost, type, arme: a }); };
export const AURA = { atk: 1.12, def: .85 };
export const FIRE_S = 7;

// Entraînement d'un type de soldat : niveaux 1 à 5
export const TRAIN_COST = [0, 10, 20, 35, 55];
export const TRAIN_NAMES = ['', 'Recrues', 'Aguerris', 'Vétérans', 'Élite', 'Troupe du Roi'];
export const lvlMul = l => 1 + .15 * ((l || 1) - 1);

// s = demi-largeur du château en mètres ; cap = nombre maximum d'hommes
export const CASTLES = [null,
  { name: 'Petit château fort',  cost: 0,   s: 15, cap: 30,  gate: 1000, wall: 1500, tower: 1000, tdmg: 6,  tcd: 3.4 },
  { name: 'Château fort',        cost: 25,  s: 17, cap: 50,  gate: 1900, wall: 2300, tower: 1600, tdmg: 10, tcd: 3.0 },
  { name: 'Grand château fort',  cost: 50,  s: 20, cap: 80,  gate: 2900, wall: 3200, tower: 2300, tdmg: 15, tcd: 2.8 },
  { name: 'Forteresse',          cost: 90,  s: 23, cap: 120, gate: 4200, wall: 4300, tower: 3100, tdmg: 21, tcd: 2.5 },
  { name: 'Citadelle de Vauban', cost: 150, s: 26, cap: 160, gate: 5800, wall: 5600, tower: 4200, tdmg: 28, tcd: 2.2 },
  // Les forteresses de clan (6 à 8) : cap = renforts qu'on peut y loger, tours = tours en plus au milieu des murs, keep = taille du donjon
  { name: 'Place forte',        cost: 60,  s: 26, cap: 60,  gate: 6200, wall: 6000, tower: 4400, tdmg: 24, tcd: 2.4, keep: 6.2, tours: true },
  { name: 'Grande forteresse',  cost: 180, s: 28, cap: 90,  gate: 7600, wall: 7200, tower: 5200, tdmg: 29, tcd: 2.2, keep: 6.8, tours: true },
  { name: 'Colosse de pierre',  cost: 400, s: 30, cap: 130, gate: 9000, wall: 8600, tower: 6200, tdmg: 34, tcd: 2.0, keep: 7.4, tours: true }
];
export const CASTLE_MAX = 5, FORT_MIN = 6, FORT_MAX = 8;

export const POSTS = {
  rempart: { name: 'Remparts', desc: 'Tirent de haut et sont bien abrités.', ban: ['cavalier', 'dragon', 'mortier', 'belier'] },
  porte:   { name: 'Porte',    desc: 'Bloquent l’ennemi dès que la porte cède.', ban: ['belier'] },
  donjon:  { name: 'Donjon',   desc: 'Dernière ligne, autour du drapeau.', ban: ['belier'] }
};
export const POST_KEYS = Object.keys(POSTS);
export const SIDES = { sud: 'Devant la porte', ouest: 'Côté ouest', est: 'Côté est', nord: 'Derrière le château' };

// ---------- Drapeaux ----------
export const TINTS = { gueules: ['Rouge', '#a81e2a'], azur: ['Bleu', '#1f4490'], sinople: ['Vert', '#1d6b3f'], pourpre: ['Pourpre', '#6a2a74'], sable: ['Noir', '#1d1b1c'], or: ['Or', '#dba62c'], argent: ['Blanc', '#efe9da'], tenne: ['Orange', '#c25a1c'], ciel: ['Bleu ciel', '#6ea3c9'], sanguine: ['Bordeaux', '#6e1426'] };
export const PATTERNS = { plein: 'Uni', parti: 'Deux moitiés', coupe: 'Haut et bas', ecartele: 'Quatre quarts', croix: 'Croix', sautoir: 'Croix en X', bande: 'Bande', pal: 'Colonne', fasce: 'Ceinture', chevron: 'Chevron', bordure: 'Bordure', rayures: 'Rayures', losanges: 'Losanges', semis: 'Semis de lys' };
export const CHARGES = { rien: 'Rien', lys: 'Fleur de lys', lion: 'Lion', aigle: 'Aigle', soleil: 'Soleil', couronne: 'Couronne', chateau: 'Château', epees: 'Épées croisées', loup: 'Loup', dragon: 'Dragon', ours: 'Ours', crane: 'Crâne', cheval: 'Cheval', canon: 'Canon', coeur: 'Cœur', etoile: 'Étoile', bras: 'Bras fort', chene: 'Chêne' };
export const COLORS = ['#a3202c', '#1f479b', '#1f6a42', '#c08a1e', '#5f2c78', '#b8531f', '#1d6f7c', '#7e2146', '#55602a', '#3a4557', '#8f8a80', '#2a2826'];
export const flagOk = f => !!f && Object.hasOwn(PATTERNS, f.p) && Object.hasOwn(TINTS, f.a) && Object.hasOwn(TINTS, f.b) && Object.hasOwn(CHARGES, f.c) && Object.hasOwn(TINTS, f.t);
export const cleanFlag = f => flagOk(f) ? { p: f.p, a: f.a, b: f.b, c: f.c, t: f.t } : null;
/** Drapeau de départ, différent pour chacun. */
export const defaultFlag = n => { const P = ['ecartele', 'croix', 'parti', 'chevron', 'bande', 'sautoir', 'fasce', 'bordure'], A = ['gueules', 'azur', 'sinople', 'or', 'pourpre', 'tenne', 'ciel', 'sanguine'], C = ['lys', 'lion', 'couronne', 'aigle', 'soleil', 'chateau', 'epees', 'cheval']; const a = A[n % 8]; return { p: P[(n * 3 + (n >> 3)) % 8], a, b: a === 'or' ? 'sable' : 'argent', c: C[(n * 5 + (n >> 2)) % 8], t: a === 'or' ? 'gueules' : 'or' }; };

export const count = a => TYPES.reduce((n, t) => n + (a?.[t] || 0), 0);
export const defenders = d => { const o = {}; for (const t of TYPES) { const n = POST_KEYS.reduce((s, p) => s + (d?.[p]?.[t] || 0), 0); if (n) o[t] = n; } return o; };
export const power = (army, train, castle) =>
  Math.round(TYPES.reduce((s, t) => s + (army[t] || 0) * UNITS[t].cost * lvlMul(train?.[t]), 0) + castle * 20);

// ---------- Clans ----------
export const CLAN = {
  cost: 10,                                   // fonder un clan
  members: [6, 10, 15, 20],                   // places selon le niveau de la forteresse (0 = pas encore bâtie)
  held: [2, 4, 6, 8],                         // forts de brigands qu'on peut tenir en même temps
  hold: 24 * 3600e3,                          // …pendant 24 heures
  tithe: .1, titheMax: .5,                    // chaque fort tenu ajoute 10 % aux pompes données au trésor
  move: 10,                                   // déménager près de son clan (le premier voyage est offert)
  guests: .5,                                 // renforts maximum chez un ami : la moitié de ses places
  truce: 2 * 3600e3, loot: .2, lootMax: 80,   // forteresse prise : pillage du trésor, puis 2 heures de paix
  call: 10 * 60e3, go: 9e3,                   // un assaut se prépare 10 minutes ; 9 secondes pour rejoindre le champ de bataille
  parts: 6, groups: 3, army: 240,             // 6 joueurs, 3 bataillons chacun, 240 soldats en tout
  war: 24 * 3600e3, defy: 24 * 3600e3, prize: 40, warGlory: 10, fortStars: 5,
  chat: 80, chatLen: 200
};
export const SAVOIR_COST = [30, 80, 160];
export const SAVOIRS = {
  forge:   { name: 'Forge du clan',  icon: 'epees',   step: .05, desc: n => `Tout le clan frappe ${n * 5} % plus fort.` },
  armure:  { name: 'Bonnes armures', icon: 'chateau', step: .05, desc: n => `Tous les soldats du clan ont ${n * 5} % de vie en plus.` },
  medecin: { name: 'Chirurgiens',    icon: 'coeur',   step: .07, desc: n => `${n * 7} % de tes soldats tombés sont sauvés en plus.` },
  greniers:{ name: 'Greniers',       icon: 'chene',   step: .1,  desc: n => `${n * 10} % de places en plus dans chaque château du clan.` }
};
export const ROLES = { chef: 'Chef', capitaine: 'Capitaine', membre: 'Membre' };
/** Phrases toutes faites pour se parler pendant un assaut. */
export const SIGNALS = ['Attaquez ici !', 'Venez m’aider !', 'Attendez-moi !', 'Attention, danger !', 'J’y vais !', 'Bien joué !'];
/** Où se place un renfort chez l'ami qu'il défend. */
export const autoPost = t => UNITS[t].ranged && !POSTS.rempart.ban.includes(t) ? 'rempart' : UNITS[t].mount || UNITS[t].big || t === 'tambour' ? 'donjon' : 'porte';
export const post = n => { const o = { rempart: {}, porte: {}, donjon: {} }; for (const t of TYPES) if (n[t]) o[autoPost(t)][t] = n[t]; return o; };
