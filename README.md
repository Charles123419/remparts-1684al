# Remparts 1684

Un jeu de stratégie en 3D : tu fais des pompes, la caméra les compte, et elles paient ton armée et ton château.
Tous les joueurs sont sur la même carte et peuvent s'attaquer.

## Jouer entre amis depuis son ordinateur

`node scripts/build-maison.mjs` fabrique `dist-maison/`, un dossier prêt à zipper pour Windows et Mac.
On double-clique sur « JOUER » : le jeu démarre sur l'ordinateur, et un tunnel Cloudflare gratuit lui donne une adresse `https://…trycloudflare.com` à envoyer aux amis.
Le jeu marche tant que la fenêtre est ouverte ; les comptes sont dans `jeu/data`. L'adresse change à chaque lancement.
Ce tunnel ne transmet pas le direct (SSE) : `public/js/api.js` bascule alors sur `/api/suite`.

## Essayer sur ton ordinateur

Il faut [Node.js](https://nodejs.org) 22.13 ou plus récent.

```bash
npm install
```

```bash
npm start
```

Ouvre ensuite http://localhost:3000. Les comptes sont gardés dans `data/jeu.db`.
La caméra marche sur `localhost`, mais sur un téléphone il faut une adresse en `https` : mets le jeu en ligne.

## Mettre en ligne pour jouer avec tes amis

Un seul compte gratuit suffit : [Netlify](https://app.netlify.com/start). Si tu es mineur, fais-le avec un parent.

1. Ouvre [app.netlify.com/start](https://app.netlify.com/start) et connecte-toi avec GitHub.
2. Choisis GitHub, puis `remparts-1684al`, puis valide sans rien changer.
3. Quand c'est en ligne, clique sur **Make public** : sinon, toi seul peux voir le jeu.
4. Envoie l'adresse en `.netlify.app` à tes amis.

`netlify.toml` et `netlify/server/index.mjs` règlent tout : les pages, le serveur du jeu et la base des sauvegardes (créée toute seule grâce au paquet `@netlify/database`).

L'offre gratuite donne 300 crédits par mois. Une mise en ligne en coûte 15, une heure de jeu environ 3 (la même chose à un ou à dix joueurs). Quand il n'y en a plus, le site s'arrête jusqu'au mois suivant. Pour les économiser, une page oubliée se déconnecte toute seule et revient au premier clic.

Le jeu tourne aussi sur tout hébergeur Node.js : `npm start`, avec une base PostgreSQL dans `DATABASE_URL`.

## Règles

| | |
|---|---|
| 1 pompe | 1 point à dépenser |
| 5 pompes | ton fort est protégé 20 minutes |
| Soldat 5, mousquetaire 8, sapeur 10, tambour 10, grenadier 12, tireur d'élite 14 | infanterie |
| Cavalier 15, dragon 18, garde du Roi 20, canon 25, mortier 35 | cavalerie, élite, artillerie |
| Échelle 4, bélier 15 | pour entrer dans un château fermé |
| Armes : de 15 à 50 | achetées une fois pour tous les soldats d'un type |
| Château : 30, 50, 80, 120 ou 160 places | selon le niveau |
| Château : 25, 50, 90, 150 | niveaux 2 à 5 : un domaine plus grand, plus de tours, et 60 % du prix rendus en matériaux |
| Victoire | tu pilles 25 % des pompes non dépensées du vaincu (40 au maximum) |
| Défaite | ton château reste debout et il est protégé 20 minutes |

### Entrer dans un château

Un château fermé ne s'ouvre pas à la main. Il faut :

- un **bélier** à 4 roues, seul à pouvoir casser une porte (un sapeur à côté le fait frapper plus fort) ;
- ou des **échelles** : les hommes à pied passent par-dessus le mur. On touche le mur où grimper, ou on ordonne « Grimper » ;
- ou une brèche : canons et mortiers trouent les murs, lentement.

Sans rien de tout cela, le soldat le plus gradé du front prévient son joueur à l'écran et l'armée recule à l'abri. L'écran de préparation avertit aussi avant le départ.
Les échelles se gardent d'une bataille à l'autre, sauf si toute l'armée tombe. Les batailles commencées avant cette règle (`setup.v < 5`) se terminent avec l'ancienne.

### La physique compte

- **Échelles** : on monte barreau par barreau. Les piquiers du rempart courent repousser une échelle peu chargée : elle bascule avec ceux qui grimpent. Avec plus de quatre hommes dessus, elle tient. Une échelle tombée se relève.
- **Chutes** : plus on tombe de haut, plus on a mal. Un homme à terre ne se bat plus tant qu'il n'est pas relevé.
- **Combat** : coups variés, parades, recul. Une charge de cavalerie ou une explosion renverse les hommes.
- **Pierres et boulets** : un boulet rebondit deux fois ; un mur ou une tour qui s'écroule blesse ceux qui sont dessous.

Ces règles sont dans `shared/sim.js` (`setup.v` 7) ; les batailles plus anciennes se rejouent avec les leurs. Les corps, les armes et les pierres qui tombent à l'écran sont dans `public/js/physique.js` : c'est seulement de l'affichage, cela ne change jamais le résultat.

### Placer ses soldats

On touche un soldat, on choisit combien partent avec lui (du même genre, les plus proches d'abord), puis on touche l'endroit où ils doivent aller.

- **En bataille** : ils quittent leur bataillon le temps d'un ordre ; tous les boutons (Entrer, Tenir, Grimper…) ne valent alors que pour eux. Pour tout le bataillon, on touche sa carte.
- **Dans son château** : la cour, le haut d'un mur, ou jusqu'à 12 m devant ses murs. Les positions sont gardées (`defense.pos`) et servent à la prochaine attaque. Un soldat placé défend : il ne part plus à l'attaque.

### Défendre son château en direct

Quand un seigneur de l'ordinateur attaque, ou un ami alors que tu es connecté, la bataille se joue en direct et tu commandes ta garnison (bandeau rouge « Commander la défense »).
On touche un soldat puis un endroit : au sol, ou un mur pour monter au rempart. « Tous au drapeau », « Sortir attaquer » et « Garder ici » valent pour la troupe choisie.
Si tu n'es pas là, ta garnison se défend toute seule.

### « Feu ! »

Tous les tireurs choisis tirent ensemble : une salve plus précise et plus forte, toutes les 25 secondes. Valable en attaque et en défense.

### Construire son château

Dans **Château**, chaque amélioration (niveau, murs, tours, taille, porte, fossé, boulangerie) tient sur une ligne : on touche, on voit le résultat en 3D avec le prix, puis on construit. Sept missions guident les nouveaux joueurs.

Pour tout placer soi-même : **Château > Ouvrir le chantier**. Tout s'y fait au doigt ou à la souris, dans la vue 3D.

- **Pousser un mur** : touche-le, attrape la flèche jaune et tire. Le château s'agrandit et les murs voisins suivent.
- **Agrandir** : « Tout élargir » gagne 3 mètres de chaque côté. Barbacane, basse-cour, bastion, faubourg, ferme et verger s'accrochent dehors, là où tu touches un « + ». La grande enceinte entoure tout.
- **Dessiner** : murs, tours, portes et décors se posent aussi un par un, dans la cour ou dehors, jusqu'à la corde qui marque ton domaine (66 mètres de large au niveau 1, 90 au niveau 5).

| | |
|---|---|
| Mur en bois | 1 pompe pour 6 mètres, vite cassé |
| Mur en pierre | 1 pompe pour 3 mètres, deux fois plus solide |
| Tourelle de garde, tour en pierre | 5 et 10 pompes ; elles tirent sur les ennemis |
| Porte en bois, grande porte | 3 et 10 pompes, 6 portes au maximum |
| Fossé | 10, 25 ou 45 pompes ; plus il est profond, plus les attaquants sont lents. Rempli d'eau, il arrête chevaux et canons (sauf sur les ponts) |
| Décors | de 1 à 12 pompes : maison d'oiseaux, moulin, chien, forge, champ de blé, moutons, taverne… Touche-les, ils réagissent tous |
| Démolir | rend des matériaux, qui servent à reconstruire (jamais des pompes) |
| Boulangerie | nourrit 10 soldats au début ; l'agrandir coûte des pompes (8 agrandissements, jusqu'à 250 soldats) |

### Entrer dans le jeu

On ouvre le lien et on crée son compte : un pseudo et un mot de passe de 6 caractères au minimum. Si le pseudo est déjà pris (majuscules et accents ne comptent pas), le jeu le dit tout de suite et en propose trois autres.
Une vidéo d'une minute explique ensuite le but et les règles ; on peut la passer, et la revoir dans Château. Puis on arrive sur la carte avec tous les autres joueurs. Un point vert montre ceux qui sont en ligne.
Le navigateur se souvient du joueur. Depuis un autre appareil : « J'ai déjà un compte », puis pseudo et mot de passe. Il n'y a pas d'adresse e-mail, donc pas de « mot de passe oublié » : on en choisit un nouveau depuis un appareil encore connecté (Château, « Mon compte »), ce qui déconnecte les autres.
Le bouton **Menu**, en haut à droite, permet de passer en grand écran (ou touche F), de couper le son, d'ouvrir son compte et de se déconnecter. Le château reste gardé. Sur iPhone, le grand écran passe par « Partager », puis « Sur l'écran d'accueil ».

Le serveur ne garde qu'une empreinte du mot de passe (scrypt). En solo, le compte reste dans le navigateur de l'appareil. Les règles sont dans `shared/comptes.js`.

### Les châteaux de l'ordinateur

La carte garde 18 places (`PLACES`), en plus des forts de brigands. Un joueur qui arrive prend la place d'un ordinateur, près du centre.
Un joueur absent depuis 3 jours (`ABSENCE`) est remplacé par un ordinateur. Son château est gardé : il le retrouve, protégé 20 minutes, dès qu'il revient.


La carte est peuplée de seigneurs joués par l'ordinateur : faciles, moyens ou redoutables.
Quand ton bouclier est baissé, l'un d'eux marche parfois sur ton château. Tu es prévenu 3 minutes avant, et il peut gagner. Tu peux commander ta défense en direct.
Pour jouer sans eux, mets la variable `BOTS=0` sur le serveur. Leurs réglages sont dans `shared/seigneurs.js`.

### Les clans

| | |
|---|---|
| Fonder un clan | 10 pompes, puis ton nom, ton sigle et ta bannière |
| Trésor | chacun donne ses pompes ; elles paient la forteresse et les savoirs |
| Forteresse | 60, 180 puis 400 pompes ; 6 membres sans forteresse, puis 10, 15 et 20 |
| Savoirs | forge, armure, médecins et greniers, 3 niveaux chacun (30, 80 et 160 pompes) |
| Renforts | tes soldats défendent un ami ou la forteresse, avec tes couleurs, et tu peux les rappeler |
| Assaut commun | jusqu'à 6 joueurs et 240 soldats, tous en même temps ; un sergent mène les soldats des absents |
| Fort conquis | votre drapeau y flotte 24 heures, et chaque fort ajoute 10 % aux dons |
| Guerre de clans | 24 heures ; le vainqueur gagne 40 pompes pour son trésor |

Dans un assaut commun, la bataille se joue en direct pour tout le monde : pas de pause ni d'accéléré.
Dans la démo solo, les compagnons et le clan rival sont joués par l'ordinateur (`shared/bots.js`). En ligne, les membres des clans sont tous de vrais joueurs.

Tous les chiffres sont dans `shared/rules.js`.

## Où est quoi

- `shared/` : règles, moteur de bataille, moteur du monde (utilisés par le serveur et par le navigateur)
- `shared/plan.js` : les châteaux dessinés (prix, vérification, déplacements) ; `public/js/build.js` : l'écran « Construire » ; `public/js/vie.js` : les décors et ce qu'ils font
- `public/art/comment-jouer.mp4` : la vidéo qui explique le jeu
- `server/` : comptes, sauvegarde, triche, messages en direct
- `public/js/` : 3D, bataille, caméra (`pushup.js` décide ce qui est une vraie pompe)
- `public/js/musique.js` et `audio.js` : la musique et tous les sons, fabriqués par le navigateur
- `public/art/` : soldats, chevaux, pierres, sols et ciel ; `atelier/` contient les programmes (Python et Blender) qui les ont fabriqués
- `test/` : `npm test`
- `public/js/image.js` : lumière et couleurs de l’image (ombres douces, nuages), qualité réglée toute seule ; `public/js/campagne.js` : chemins, villages, champs et ponts de la carte
- `scripts/build-demo.mjs` : version solo sans serveur
- `scripts/build-html.mjs` : la version solo en un seul fichier HTML, qui marche sans Internet (`dist-html/`)

## Triche

L'IA tourne dans l'appareil du joueur, pour que la vidéo n'en sorte jamais. Le serveur refuse les pompes trop
rapides ou incomplètes et rejoue chaque bataille, mais quelqu'un de très doué en informatique pourrait encore
envoyer de fausses pompes. Entre amis, ça suffit.

## Crédits

- Corps des soldats : MakeHuman (CC0). Mouvements : base de capture de l'université Carnegie Mellon, mocap.cs.cmu.edu, financée par la NSF (EIA-0196217).
- Chevaux, arbres, herbes et une partie des sols : [0 A.D.](https://play0ad.com), Wildfire Games, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Fichiers modifiés : `public/art/cheval_*`, `arbres.*`, `herbe_*`, `terre_*`, `pave_*`, `roche_c.webp` et les chevaux de `troupes.bin` restent sous cette licence.
- Pierre, bois, roche et ciel : Poly Haven et ambientCG (CC0).
- Emblèmes des drapeaux : [game-icons.net](https://game-icons.net), Lorc, Delapouite et d'autres auteurs, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Musique : Canon de Johann Pachelbel (vers 1680) et La Folia (XVIIe siècle), domaine public, joués par `public/js/musique.js`.
- three.js (MIT), MediaPipe (Apache 2.0), polices IM Fell et Alegreya Sans (OFL).
