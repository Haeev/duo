# Combe-Veilleuse: les suites secondaires

Huit suites, plus les retardataires (post-histoire). **Cinq billets sont obligatoires pour le premier départ** (un par étage); les huit suites sont donc tour à tour obligatoires et facultatives selon le choix du joueur:

| Étage | Suites | Obligatoire |
|---|---|---|
| Terminus | 8. Le coup de sifflet | oui (la seule du Terminus) |
| Grand-Rue | 2. La recette que personne n'a goûtée; 3. Le facteur qui ne sait pas; 4. La dernière donne | **une des trois** |
| Écailles | 5. Le dernier cache-cache; 7. La dernière fente | **une des deux** |
| Tilleuls | 1. Le dernier bal | oui |
| Bains | 6. L'ordonnance du lac | oui |

**Définition de « prêt »**: un esprit est **prêt** quand son affaire est dénouée et que son billet est au carnet; un esprit prêt qui reste **compte comme prêt**. **Qui part, et quand** (règle unique, 05 A5.2): au soir du premier départ, la page « Voyageurs » du carnet propose chaque esprit qui a un billet, coché « monte » par défaut, et le duo peut en retenir autant qu'il veut; ensuite, chaque soir, elle permet de faire monter un esprit prêt au 5 h 12 suivant, sans limite par nuit. Les secrets non lus d'un esprit parti restent lisibles dans sa lettre d'adieu. Les suites non obligatoires se jouent après. Les vivants montent selon la règle unique d'arrivée (04, section 3): première visite au crépuscule qui suit le fait d'étape indiqué ci-dessous, installation quand le quartier de leur comptoir est à un murmure de 2 ou moins, veille jusqu'à la fin de la Veillée qui les attend.

**Conventions.** Chaque suite a: les habitants, son déclencheur, ses mécaniques (numéros du fichier 02), ses étapes (objectif affiché, où et quand, ce que fait chacun), les objets (**tous de sources permanentes, voir 05.1**), les récompenses, les **Veillées d'interprète**, le rattrapage, les faits écrits (`combe.<suite>.<étape>`, « ouvert » puis « fait »). Priorités de dialogue comme à Aubrune (étape 55, demande 52, merci 57, souvenir 30). Dialogues clés en 07 (D-50 à D-90). **Durée**: somme des étapes, en minutes, dans l'ordre du tableau (reprise au tableau unique de 05, 0.1); une étape jouée pendant le tour des trois gares (05 A4.1) ou en A5.5 compte 0 ici. **⚑** comme en 05 §0: les ⚑ des suites sont des **activités** (horloge qui tourne), sauf les Veillées, `le-bain` et `la-lecture`, qui sont des **scènes** (horloge figée). **Frises**: dans chacune, chaque moment a au moins un témoignage `exacte`, ou un `enjolivée` et un `à trous` qui se complètent (02, mécanique 5); les témoignages sont sur le canal chuchoté.

---

## 1. Le dernier bal (Amédée, Joseph, Léontine; Simone, Fabrice; Zita Marchetti à Hautefonte)

- **Cahier**: « le chef de la fanfare du kiosque veut finir le bal interrompu il y a trente ans. Retrouver les partitions, convaincre les danseurs brouillés, jouer (musique à deux). Il manquait une danseuse, et elle est vivante, à Hautefonte. »
- **S'ouvre quand**: A3.5 (Amédée saluée: sa salutation est l'étape `la-baguette`). **Durée**: 1 h 25 (5 + 20 + 5 + 20 + 15 + 10 + 10), 1 h 30 avec `la-reine` (+5). **Étage**: Tilleuls. **Billets**: Amédée, Joseph et Léontine. **Mécaniques**: 5 (frise), 6 (pièce comme avant), 4 (interprètes), musique à deux.
- **Ce qui s'est passé** (révélé par morceaux): le 14 octobre 1987, dernier bal de la saison. Joseph, doyen des valseurs, ouvrait le bal avec la « reine », **Zita Marchetti**, seize ans, la plus jeune; Léontine, vexée, a refusé de danser avec lui ensuite. Zita devait danser la dernière valse, « La Dernière », avec **Hugo Roche**, quatorze ans, le garçon qui ne savait pas valser; sa famille est partie avant la valse, par la route de la vallée. À 21 h 40, l'annonce du télégramme a interrompu l'orchestre (Amédée a levé sa baguette pour l'entendre). Joseph a écrasé le pied de Léontine en se retournant. Chacun accuse l'autre depuis. Zita a gardé de Combe ses premières leçons de solfège, données par Simone, et la valse qu'elle n'a pas dansée; elle est aujourd'hui patronne du cabaret Le Moineau Gris, à Hautefonte, où les joueurs l'ont rencontrée.

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `la-baguette` (5 min) | « Écoute Amédée: il lui manque huit partitions et une danseuse pour finir le bal. » | kiosque L1, nuit (salutation d'A3.5) | l'un voit la baguette qui tremble, l'autre entend le début de la valse (chuchoté); Joseph et Léontine, chacun sur son banc, sont présentés | amitié |
| `partitions` (20 min) | « Retrouve les huit partitions du dernier bal: elles sont dans les maisons et les ruines. » | village, **jour** | on se partage les lieux: kiosque, école, salle des Tilleuls, maison Barral, auberge, poste, forge de la carrière, cabane du contremaître | 8 objets de mémoire; si 6 trouvés, Amédée chante les deux dernières. Fait `combe.bal.partitions` |
| `simone` (5 min) | « Attends au crépuscule à la Porte basse: quelqu'un monte écouter la musique du kiosque. » | Porte basse T13, crépuscule qui suit `combe.bal.partitions` | accueil de **Simone Clairet**, la fille d'Amédée (vivante: elle parle aux deux, canal parole): « Je connais cette musique. Je ne savais pas qu'on la jouait encore. » | Simone vient chaque soir jusqu'au bal. Fait `combe.bal.simone` |
| `les-deux-bancs` (20 min) | « Écoute Joseph et Léontine: chacun jure que c'est l'autre. » | jardin L3, nuit | **jour retrouvé** à 4 moments (21 h, 21 h 20, 21 h 40, 21 h 45): l'un range les objets (le soulier abîmé, gardé par Léontine dans l'armoire de la maison Barral; le carnet de bal; un jeton; le programme), l'autre les témoignages: Oscar `enjolivée` et Zénaïde `à trous` à 21 h (l'ouverture, qu'ils ont vue avant de rejoindre la partie de cartes du tabac), Amédée `exacte` à 21 h 20, 21 h 40 et 21 h 45. Le **carnet de bal** porte les noms du dernier bal (Léopold à la clarinette, Mme Gérandine, Zélie Brunet...) et, à la dernière valse, « Zita M. et Hugo R. », jamais rayé | vérité: l'annonce du télégramme a fait tourner Joseph; personne n'a rien fait exprès; la danseuse manquante est Zita, partie avant la valse |
| `le-salon` (15 min) | « Remets le salon des Barral comme ils le voient: chacun a sa version. » | maison L4, nuit; meubles de jour | **pièce comme avant à deux calques** (vert Joseph, rose Léontine): fauteuil, table, lampe, buffet, tabouret, desserte; le fauteuil est contesté | le **plan du fauteuil à roulettes** de Joseph, qui était menuisier, est sous le buffet du salon (jour); on le fabrique à l'établi T6 (4 planches grises, 2 ferrailles, 6 clous, 1 fil) et on le pose **au milieu**: ils s'assoient côte à côte. Fait `combe.bal.salon` |
| `la-reine` (5 min, facultative; seulement si `hautefonte.zita.promesse`) | « À Hautefonte, dis à Zita Marchetti qu'on finit enfin sa valse. » | **Hautefonte**, Le Moineau Gris, jour; après `les-deux-bancs` (fait `combe.bal.deux-bancs`: le carnet de bal a nommé Zita); attend le tour des trois gares (acte 4) | **reconnaissance**: Zita, déjà rencontrée à Hautefonte, se reconnaît dans le carnet de bal; elle apprend aux joueurs **l'ouverture** (une leçon de 3 minutes) et leur confie sa partition reconstituée de « La Dernière » | l'ouverture de Zita, la partition; son invitation à la Grande Veillée (05 A4.1b) |
| `le-bal` ⚑ (10 min) | « Donne le bal du kiosque: Amédée dirige, Joseph et Léontine dansent. » | kiosque et salle des Tilleuls, nuit; Simone présente | **musique à deux**: chaque joueur tient deux touches du rondo (l'un Q et S, l'autre D et F), aux fenêtres du cahier (+25 %, +50 % avec l'aide; fenêtre partagée: cran le plus généreux); la baguette d'Amédée (visible à la Veilleuse) donne le tempo, les ralentis sont annoncés au Cornet (« rall... »); **la valse d'ouverture**: les deux joueurs dansent la mesure d'ouverture, celle de Zita si `la-reine` est faite, celle que Simone leur apprend sinon (moins précise, sans conséquence); **« La Dernière »**: la partition de Zita en donne la fin; sans elle, Simone chante les trois dernières mesures (parole: « Je l'ai entendue à vingt-deux ans, derrière la porte de la loge. ») | **« La Dernière »** (valse) et le **Rondo de la Lyre** (musiques), billets ×3 (Amédée, Joseph, Léontine). Fait `combe.bal.donne` |
| `la-baguette-baissee` (10 min) | « Aide Amédée à laisser sa baguette à sa fille. » | kiosque, nuit (la même nuit que le bal ou une suivante) | Veillée n° 5 (Amédée ↔ Simone) puis n° 6 (Joseph et Léontine ↔ Fabrice, venu au crépuscule qui suit `combe.bal.salon`) | Simone et Fabrice s'installent (Tilleuls à 1 après les trois billets); Éveil des Tilleuls |

- **Récompenses**: trois billets, deux musiques, trois airs pour l'instrument des joueurs, **la salle des Tilleuls** (Simone), la brocante (Fabrice), le **bal du kiosque** fête (08.5).
- **Aubrune**: si la fanfare de la halte est fondée (`aubrune.fanfare.fondee`), elle vient jouer au bal de la **Grande Veillée** (Armand, Solange, Barnabé, Martial).
- **Hautefonte**: si Zita est venue à la Grande Veillée et que Hugo est monté, ils dansent enfin « La Dernière » (05, section 8).
- **Rattrapage**: Coup de pouce élargit les fenêtres du rondo (+25, +50 %); une partition manquante est chantée par Amédée; sans Zita (pas de promesse à Hautefonte, ou `la-reine` pas faite), Simone apprend l'ouverture et chante la fin de « La Dernière »: la suite se finit toujours.

## 2. La recette que personne n'a goûtée (Zénaïde; Perrine)

- **Cahier**: la cuisinière mijote le même plat depuis trente ans sans pouvoir y goûter. On cuisine sous ses ordres, on mange pour elle (repas spécial à deux) et on lui décrit. « Elle n'est jamais contente. C'est le but. »
- **S'ouvre quand**: A2.4. **Durée**: 1 h. **Billet**: Zénaïde. **Mécaniques**: 5 (frise de la dernière soirée du Relais), repas spécial, 4. Cuisine à deux postes (cahier 4.4, cuisine.md).

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `le-pot` | « Aide Zénaïde: elle mijote la même fondue depuis trente ans et n'a jamais pu y goûter. » | auberge G2, nuit | l'un voit son pied qui bat, l'autre entend ses « trop de, pas assez de » | amitié |
| `les-ingredients` | « Rassemble la tomme de trente ans, le vin blanc, l'ail des brumes et le pain de la veille. » | fruitière G6, cave G2, potager T11, miche d'Émile; **jour** | l'un à la fruitière, l'autre à la cave | tomme (fruitière), vin blanc (cave), ail (potager), pain (miche) |
| `la-fondue` ⚑ | « Cuisine la fondue des veilleurs à deux postes, puis goûte pour Zénaïde. » | cuisine de l'auberge, nuit | **repas spécial** à deux postes: l'un coupe le pain et règle le feu, l'autre remue et assaisonne; puis les **deux goûtent**: l'un décrit ce qu'il **sent** (chaud, filant, vif, rond), l'autre ce qu'il **entend** de Zénaïde; ils assemblent: « il y a trop de vif et pas assez de rond ». On ajoute **un croûton de pain de la veille** (la réponse) | **Fondue des veilleurs** (plat unique, **Yeux de chat**: de nuit, les entrées rares scintillent; recette apprise) |
| `la-recette-de-perrine` | « Attends la visite du soir: quelqu'un monte voir la fumée de l'auberge. » | Porte basse, crépuscule | **Perrine** arrive; **Veillée n° 3** (Zénaïde ↔ Perrine): sa recette, jamais envoyée, contient le même croûton | la recette est **la même** |
| `l-assiette-vide` | « Sers un vrai dîner à l'auberge: Zénaïde veut voir une assiette vide. » | auberge, soir puis nuit | l'un sert aux vivants (Perrine, Jacqueline, Roland), l'autre aux voyageurs (la vapeur); à l'aube, les assiettes sont vides | billet; **Grand-Rue Habitée** (Perrine s'installe) |

- **Récompenses**: Fondue des veilleurs (repas spécial, cahier 4.4), recettes « Tomme grillée » et « Gratin de brume », billet, comptoir de Perrine (08.4), Éveil de la Grand-Rue si pas déjà.
- **Aubrune**: Odette et Colette viennent à la Grande Veillée goûter la fondue et en discutent le sel.
- **Rattrapage**: la fondue ne se rate jamais (un « simple », un « réussi », un « parfait »); les ingrédients sont permanents (tomme de trente ans: 12 portions par meule, réassort par Perrine ensuite).

## 3. Le facteur qui ne sait pas (Anselme; Lucie, d'Aubrune)

- **Cahier**: il distribue chaque nuit le même courrier à des boîtes vides; personne n'ose lui dire; il le sait très bien, il attend une lettre précise (écart: voir 09.2).
- **S'ouvre quand**: A2.3. **Durée**: 50 min + la Veillée. **Billet**: Anselme (il attend Lucie). **Mécaniques**: 5 (mini), 4.

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `la-tournee` | « Accompagne Anselme dans sa tournée: il y a trente et un plis à livrer. » | Grand-Rue, nuit | l'un voit où poser chaque pli (les boîtes brillent), l'autre entend les noms | sept boîtes spéciales (une petite histoire chacune), 24 plis « livrés » en bloc |
| `le-casier-31` | « Il ne l'a jamais ouvert: son casier à lui, le numéro 31. » | poste G3, jour puis nuit | de jour on trouve la clé (crochet derrière le comptoir); de nuit, Anselme **demande la permission** en rougissant | un seul objet: une carte postale |
| `la-carte` | « Lis la carte à Anselme: elle date de 1988. » | poste, nuit | l'un lit, l'autre voit son visage | « Papa, on est à Hautefonte. J'ai 15 en dictée. Tu viens bientôt? Lucie, 11 ans. » (**Ha!** en larmes) |
| `la-decharge` | « Va à Aubrune: la factrice a signé la décharge du dernier sac, il faut qu'elle sache. » | **Aubrune**, jour | on dit à **Lucie** (« Ha! »); elle comprend; elle donne la copie de sa **décharge** avec un post-scriptum de sa main | décharge signée (D-31) |
| `la-cloture` | « Lis à Anselme la décharge: il pourra clôturer sa tournée. » | poste, nuit | un lit le texte, l'autre voit le tampon « Distribué. » | billet d'Anselme; poste rouverte plus tard (Roland ou Lucie) |
| `la-veillee-de-lucie` | « Attends samedi: Lucie viendra parler à son père. » | Grande Veillée | **Veillée n° 10** (Lucie ↔ Anselme) | adieux; Anselme monte au 5 h 12 |

- **Explication raisonnable**: « Je n'ai pas ouvert mon casier: tant qu'on n'ouvre pas, il peut y avoir quelque chose. » (Anselme, qui a lu le courrier de tout le village sauf le sien).
- **Récompenses**: billet, carte postale « Papa, on est à Hautefonte » (collection), la poste qui rouvre, une lettre rendue par Lucie plus tard (« Un mot du facteur »).
- **Rattrapage**: Lucie est à Aubrune tous les jours; aucune urgence; si le duo ne va pas à Aubrune, la suite reste ouverte.

## 4. La dernière donne (Oscar; Théophile, Zénaïde, Anselme témoins)

- **S'ouvre quand**: A2.5. **Durée**: 55 min. **Billet**: Oscar. **Mécaniques**: 5, **la Table de veille** (08.2, cartes). Le jeu s'appelle **le Tour de voie** (règle 08.2).

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `la-main-figee` | « Oscar a quitté sa partie en 1987: sa main est encore sur le zinc. » | tabac G5, nuit | l'un voit les cinq cartes (des silhouettes), l'autre entend Oscar jurer qu'il gagnait | amitié |
| `les-temoins` | « Interroge les trois témoins de la dernière donne: Théophile, Zénaïde, Anselme. » | Terminus, auberge, poste, nuit | **frise du jour** (4 moments, 20 h 50 à 21 h 04): objets (la carte retournée sous le poêle, le jeton de la dernière mise, la tasse renversée, le télégramme) et témoignages (Théophile `exact`, Zénaïde `enjolivé`, Anselme `à trous`) | la donne reconstituée: qui tenait quoi |
| `la-donne` ⚑ | « Rejoue la dernière donne contre Oscar: vous gagnez à cinq plis. » | tabac, nuit | **Tour de voie**: l'un voit les gestes d'Oscar (il tape l'ardoise quand il a de l'ambre), l'autre entend son bluff (chuchoté: « J'ai que des petites »): on croise | **Oscar perd, de justesse**; il tourne le dos, « ça ne compte pas » |
| `l-excuse` | « Aide Oscar à perdre avec grâce: choisis-lui une excuse. » | tabac, nuit | cinq excuses à choisir (« le soleil dans l'œil » à « un courant d'air dans la botte »); la vraie, qu'on lit à ses secrets (4 cœurs), est: « Elle avait de meilleures cartes. » | billet d'Oscar; **le jeu de cartes de Gisèle** |
| `honorine` | « Attends la Grande Veillée: Honorine d'Aubrune veut jouer. » | Grande Veillée | **Veillée n° 14** comique: Honorine triche mieux (« Elle triche *mieux*! ») | une **cagnotte** de vieilles pièces |

- **Récompenses**: billet, **la Table de veille rejouable** (cartes, enjeu en vieilles pièces), le jeu de cartes, 12 vieilles pièces (cagnotte de 30 ans).
- **Rattrapage**: toute main se rejoue; le Coup de pouce montre une carte de plus.

## 5. Le dernier cache-cache (Titouan, Mélie, Clothilde; Roland, Margaux, Paul)

- **S'ouvre quand**: A3.5. **Durée**: 1 h 10. **Billets**: Titouan et Mélie (« pour plus tard »). **Mécaniques**: 3 (cache-cache à deux oreilles), 5 (mini), 4.

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `on-joue` | « Titouan et Mélie veulent jouer: cherche-les avant qu'ils n'aient fini de compter. » | kiosque, nuit | première partie (02, mécanique 3) | amitié, bille de verre |
| `trois-parties` | « Joue trois parties dans trois quartiers: ils ont une cachette secrète. » | Grand-Rue, Écailles, Tilleuls | parties de plus en plus rusées (tricheries) | billes, jeton de bal; les enfants révèlent **l'existence de la 41e cachette** |
| `la-classe` | « Clothilde sait pourquoi le jeu n'a jamais fini: aide-la à retrouver la dictée du 8 janvier. » | école L5, nuit | **frise du jour** (la classe, 4 moments): cahier d'appel, dictée inachevée, poêle, la bille | la dictée finie: « Demain, le train... » complétée avec les enfants; vérité: **le chercheur était Roland, 12 ans, qui est parti le lendemain** |
| `le-chercheur` | « Attends au crépuscule à la Porte basse: Roland monte voir les lumières. » | Porte basse, crépuscule | accueil de **Roland Gouin** (« J'étais à vingt-neuf ») | Roland vient (Veillée à venir) |
| `la-grande-cachette` ⚑ | « Emmène Roland à la 41e cachette: il doit compter jusqu'à trente. » | école, sous l'escalier, nuit | **Veillée n° 8** (enfants ↔ Roland): Roland compte, les joueurs relaient; « Trouvé! » (le geste: la main tendue); Titouan: « On joue encore! » | **billet pour plus tard**; les enfants choisissent de rester pour Paul |
| `la-craie` | « Aide Clothilde à passer sa craie: Margaux monte voir sa tante. » | école, nuit | **Veillée n° 9** (Clothilde ↔ Margaux) | **École rouverte** (Margaux), billet de Clothilde, Éveil de l'étage |

- **Récompenses**: le jeu de **cache-cache** permanent (02), billes de verre (6 couleurs), l'école, Roland et Margaux et Paul qui s'installent.
- **Rattrapage**: la 41e cachette se trouve de toute façon (indice à chaque partie); les enfants ne partent jamais contre leur gré.

## 6. L'ordonnance du lac (Ernestine; Julien; Clothilde)

- **S'ouvre quand**: A3.5. **Durée**: 55 min. **Billet**: Ernestine. **Mécaniques**: 2 (la vapeur), 4 (interprètes), lac et source chaude.

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `l-ordonnance` | « La docteure prescrit une tournée de tisane: cinq voyageurs ont besoin de calme. » | dispensaire G4, nuit | l'un voit ses mimes de prescription, l'autre entend les noms (Théophile, Aglaé, Zénaïde, Oscar, Amédée) | l'ordonnance (page du carnet), 5 sachets |
| `les-herbes` | « Cueille les herbes de l'ordonnance: thym de ruine, serpolet de mur, ortie de seuil, menthe de brume, tilleul. » | murs de ruines, potager, tilleuls; **jour** | partage libre | herbes (permanentes) |
| `la-tournee` ⚑ | « Fais infuser et sers cinq tisanes: la vapeur calme celui qui la respire. » | Terminus, Grand-Rue, Tilleuls, nuit | **tournée de la tisane**: préparer (20 s d'infusion, une jauge de vapeur) et **servir** à portée du voyageur; la Veilleuse voit son souffle qui se calme, le Cornet entend la hauteur de sa voix qui baisse | cinq esprits « calmes » pour la nuit (le murmure tombe de 1 chacun jusqu'à l'aube) |
| `la-nuit-calme` | « Attends le soir: avec la nuit calme, un vivant peut dormir ici. » | Porte basse, crépuscule | **Julien Maury** vient dormir au dispensaire; Veillée **n° 2** (Ernestine ↔ Julien): l'ordonnance de 1987: « Quitter. Dormir. Revenir. » | Julien s'installe; Éveil des Bains |
| `le-bain` ⚑ | « Accompagne Ernestine à la source chaude: elle n'y est jamais entrée. » | source B3, nuit | l'un voit Ernestine avancer dans l'eau, l'autre entend ses « brr » et lui répond; **elle s'endort dans le bain** (calme, 20 secondes): la plus douce scène du lieu | billet d'Ernestine; **Berceuse du dispensaire** (musique) |

- **Récompenses**: recette « Tisane de brume », comptoir de Julien (savons parfumés, tisane), source chaude (hygiène 100, Soigné ×1,3 avec savon), billet.
- **Rattrapage**: herbes permanentes; une tisane ratée se refait; la tournée peut s'étaler sur trois nuits.

## 7. La dernière fente (Gaétan; Hugo)

- **S'ouvre quand**: A3.5. **Durée**: 55 min. **Billet**: Gaétan. **Mécaniques**: 5 (mini), 4. **Geste**: fendre à deux.

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `la-reine` | « Gaétan t'attend à l'atelier: il lui reste une ardoise à fendre. » | E7, nuit | l'un voit la grande dalle et le ciseau planté, l'autre entend l'histoire | amitié |
| `trois-petites` | « Apprends à fendre: trois petites ardoises d'abord. » | carreau E1, nuit | **fente à deux**: la Veilleuse **voit la main de Gaétan tracer le délit** (le fil de la pierre) et place le ciseau; le Cornet **entend le compte** (« un, deux, trois! ») et frappe au maillet; on avance de trois coups | trois ardoises fendues, un **marteau de fendeur** (outil) |
| `la-forge` | « Rallume la forge de la carrière: le son attirera quelqu'un. » | forge E4, jour | chantier de jour (rallumer le foyer, 10 min) | forge en état; **Hugo** arrive au crépuscule |
| `la-reine-fendue` ⚑ | « Fends la reine à deux: elle est longue, le délit tourne. » | E7, nuit | la fente à deux sur la grande dalle (cinq stades, le délit courbe) | **la reine** fendue en deux moitiés parfaites |
| `la-porter` ⚑ | « Porte la reine au clocheton du col: Gaétan a le vertige, pas toi. » | sentier du col, nuit | **porter à deux**: les deux joueurs marchent au même pas (A et D en cadence) en portant la dalle sur le sentier en lacets; la Veilleuse voit où poser les pieds, le Cornet entend le rythme de Gaétan | la reine posée sur le toit de C2 |
| `bien-fendu` | « Fais parler Gaétan à son fils: il n'a jamais dit "bien fendu". » | clocheton, nuit | **Veillée n° 4** (Gaétan ↔ Hugo) | billet; Hugo s'installe (forge et carreau) |

- **Récompenses**: marteau de fendeur, billet, **Chant des ardoisiers** (musique), toit du clocheton refait (la cloche est à l'abri), la **crémaillère** réparable gratuitement par Hugo.
- **Rattrapage**: Coup de pouce rend le délit visible plus longtemps; porter la dalle tolère un pas manqué.

## 8. Le coup de sifflet (Théophile, Célestin; Jacqueline; l'archiviste de Hautefonte)

- **S'ouvre quand**: A3.5 (Théophile a été vu en A1.5). **Durée**: 1 h 10. **Billet**: Théophile (et Célestin plus tard). **Mécaniques**: 6 (pièce comme avant), 5 (mini), 4.

| Étape | Objectif affiché | Où et quand | Ce que fait chacun | Objets, récompense |
|---|---|---|---|---|
| `le-bureau` ⚑ | « Remets le bureau du chef de gare comme Théophile le revoit. » | bureau T3, nuit; meubles de jour | **pièce comme avant**: le calque (Veilleuse) montre six meubles (bureau, fauteuil à roulettes, armoire à registres, portemanteau, banc, horloge murale); l'autre joueur les place en déco (B) | bureau remis; le **télégramme sous verre** devient lisible: « SUSPENDRE DÉPART 5 H 12 STOP » |
| `le-sifflet` | « Trouve le sifflet de Théophile: il est tombé quelque part près de la plaque tournante. » | fosse T5, jour | fouiller la fosse (pelle: la bêche), nettoyer | le **sifflet de Théophile** (objet de mémoire) |
| `la-plaque` ⚑ | « Remets la plaque tournante en service avec Célestin. » | T5 et T12, nuit puis jour | dégripper (graisse), poser la manivelle (fosse), caler quatre contrepoids d'ardoise; l'un lit les leviers (Veilleuse: Célestin montre), l'autre entend les noms (Cornet) | plaque en service |
| `la-carte-de-marthe` | « Porte à Célestin la réponse de Marthe: elle est à Aubrune. » | Aubrune (Tournée), puis Terminus, nuit | on lit à Célestin la carte (**avec le « h »**); il rougit, sa clarinette s'aigrit | amitié, il peut rester pour la Grande Veillée |
| `le-contre-ordre` | « À Hautefonte, la Compagnie doit lever la suspension de 1987. » | **Hautefonte** (Tournée) | l'archiviste remet un contre-ordre signé (PROPOSITION 09.2); « RETIREZ SUSPENSION STOP DÉPART AUTORISÉ STOP » | contre-ordre |
| `la-lecture` ⚑ | « À 5 h 11, lis le contre-ordre à Théophile, sur le quai. » | quai T1, nuit | **Veillée n° 7** (Théophile ↔ Jacqueline): il entend enfin la levée; Jacqueline lui dit « Papa » (sa fille, qui ne l'avait jamais fait) | Théophile apaisé; **Éveil du Terminus** |
| `le-coup-de-sifflet` ⚑ | « Au premier départ, Théophile donne son coup de sifflet: sois au quai. » | quai, 5 h 12 de la grande nuit | scène A5.5: il siffle (les joueurs lèvent la Veilleuse et tendent le Cornet) | billet; **Sifflet de 5 h 12** (musique); maison du chef de gare: **rez-de-chaussée** |

- **Récompenses**: bureau, plaque, sifflet (objet décoratif), billet, musique, buffet de Jacqueline, maison.
- **Rattrapage**: les trois conditions du Règlement liées (1 et 2 + billet) se finissent dans l'ordre de votre choix; le contre-ordre est rapportable plus tard.

---

## 9. Les retardataires (la partie continue)

**Règle.** Après le premier 5 h 12 (A5.5), un **retardataire** arrive au quai à 20 h 30 tous les trois soirs: un voyageur de la ligne (pas de Combe) qui a pris du retard. Il reste trois nuits; une **affaire courte** (4 à 8 minutes) le dénoue; il part au 5 h 12 de la troisième nuit si apaisé, sinon reste jusqu'à ce qu'on le fasse. Une fiche de douze lignes: nom, âge, ancien métier, trait, affaire (type), récompense, pont. Les 12 fiches se tirent en boucle (une ajoute au carnet une page « Retardataires »). C'est la **variété sans fin** qui garde la partie ouverte.

| # | Nom, âge | Ancien métier | Trait | Affaire (type) | Récompense | Pont |
|---|---|---|---|---|---|---|
| 1 | Pétronille Vasseur, 70 | modiste | chapeaux pour tout | retrouver son chapeau perdu sur le mannequin (pose) | une tenue (chapeau) | Solange (Aubrune) |
| 2 | Sosthène Brun, 66 | colporteur | « vend » des riens | échange d'histoires (anecdotes d'un lieu) | un trésor | Hautefonte (puces) |
| 3 | Lucien Fabre, 58 | photographe de cure | veut une photo de groupe | photo d'un groupe d'esprits (viseur) | un portrait de groupe | Lucie |
| 4 | Hortense Vial, 74 | pianiste de salon | piano muet | **duo** au piano de la salle des Tilleuls (rythme) | partition | Simone |
| 5 | Narcisse Moreau, 63 | géomètre | veut relever le village | placer cinq jalons que seule la Veilleuse voit | plan ancien | Émile |
| 6 | Léopoldine Gras, 81 | bergère | cherche son troupeau d'ombres | retrouver cinq silhouettes de brebis (cache-cache bis) | laine, tenue | Aubrune (Delmas) |
| 7 | Mireille Tournier, 69 | lingère | drap à plier | plier un drap à deux (tenir deux coins en cadence) | tenue | Léontine |
| 8 | Bastien Roy, 12 | apprenti | veut remplir le château d'eau | geste: tourner la pompe à deux | un objet de pompe | Rosalie |
| 9 | Prosper Lemaire, 77 | receveur des postes | veut poster sa lettre n° 418 | **relais** avec Lucie (lettre au bon destinataire) | carte postale | Lucie, Anselme |
| 10 | Gustave Pinel, 71 | mécanicien de la Compagnie | cherche une clé de 13 | **relais** avec Rosalie (elle a la clé) | outil (clé) | Rosalie |
| 11 | Archibald Ponsard, 64 | ténor de cabaret | voix en panne | chanter à deux (rythme) | musique | Hautefonte (cabaret) |
| 12 | Eugénie Marchal, 87 | marchande de fleurs | cherche une soldanelle | trouver la fleur au col (cueillette) | fleur rare | Honorine |

**Le gabarit** « retardataire »: un schéma (id, nom, âge, métier, trait, affaire: type et paramètres, récompense, pont) et un exemplaire commenté. Ajouter un retardataire = remplir une fiche.

## 10. Ce que les suites changent chez les habitants

Lignes de planning conditionnées par les faits d'étape (comme à Aubrune): Anselme à la poste le soir de la carte; Oscar au zinc la nuit de la donne; Zénaïde à la cuisine puis en salle; Gaétan à la cabane puis à l'atelier E7; Amédée au kiosque puis au salon; les Barral au salon (côte à côte) après `le-salon`; les enfants dans la classe après `la-classe`; Ernestine à la source après `la-tournee`; Théophile au bureau après `le-bureau`.

Faits à lire par le rendu et le son: `combe.bal.donne`, `combe.recette.assiette-vide`, `combe.facteur.cloture`, `combe.donne.excuse`, `combe.cachecache.trouve`, `combe.ordonnance.bain`, `combe.fente.reine`, `combe.sifflet.donne`.

## 11. Ce que les suites ne font pas

Aucune suite ne cite une étape de la principale (comme à Aubrune); aucune ne demande un objet de saison; aucune n'est « à rater »; aucune ne repose sur le hasard sans coup de pouce. Un joueur seul peut tout faire sauf les scènes ⚑, qui attendent.
