# Combe-Veilleuse: l'ambiance, et ses lumières qui suivront l'Éveil

2026-12-30, directeur artistique et technical artist. La partie 1 est livrée en données. Le reste est une étude: **aucun code écrit**.

- Fiches: `combe-printemps`, `combe-ete`, `combe-automne`, `combe-hiver` dans `games/la-petite-ligne-2/src/rendu/encre/ambiances.json`.
- Climat: `games/la-petite-ligne-2/donnees-src/lieux/combe-veilleuse/climat.json`, à copier avec `lieu-du-jeu.json` quand on monte le lieu.
- Planches: `../captures/2026-12-30-combe-ambiance/`.

## 1. La direction, et la raison de chaque teinte

1. **Herbe `#7E8866`**, à 90 % et assombrie: une friche que personne ne fauche. Foin gris l'été, brune l'automne, sous une neige grise l'hiver.
2. **Lumière de midi gris bleu (0,60 / 0,67 / 0,75)**: elle annule le jaune du pavé et des murs. La pierre devient grise sans refaire un modèle.
3. **Ombre bleutée (0,35 / 0,42 / 0,58)**: le froid se lit dans l'ombre, pas dans un filtre bleu posé partout.
4. **Soleil fixe et bas (azimut 205, hauteur 30 degrés)**: la crête d'en face le retient (10, P3). Les ombres sont longues à midi, et ne tournent pas: à Combe, l'heure s'est arrêtée (section 6).
5. **Saturation de 0,60 à 0,75 le jour, contraste de 0,92 à midi**: le voile. Plus bas, les joueurs perdraient leurs couleurs avec le décor.
6. **Brume `#AFC0BC`**, dense à l'aube (celle du nuancier du lieu); 45 % des tirages au printemps et en automne, contre 25 et 30 % à Aubrune.
7. **Crépuscule gris prune, lampes ambre retenues**: l'heure la plus triste. L'ancien orange disait « belle soirée ».
8. **Nuit presque noire (0,28 / 0,35 / 0,46)**: l'image reste au-dessus de 20 de clarté moyenne, le plancher du cahier (CA-C05). Le liseré froid des joueurs est renforcé.
9. **Vitres noires à toute heure**: une fenêtre allumée voudra dire « quelqu'un ».
10. **L'ambre des flammes est la seule couleur vive.** La fiche « réveillé » a donc de la place: lumière plus claire, pierre moins froide, vitres ambre. Le village se rallume, il ne se recolore pas: saturation de 35 % au plus (12, R2).

### Clarté mesurée (L*, image entière, joueurs compris)

| Cadre     | Midi avant | Midi après | Nuit avant | Nuit après |
| --------- | ---------- | ---------- | ---------- | ---------- |
| Grand-Rue | 56         | 35         | 36         | 31         |
| Quai      | 64         | 41         | 38         | 34         |
| Placette  | 67         | 45         | 25         | 24         |

Cible du cahier: 35 à 45 de jour, 20 au moins la nuit. Écart: la placette en été est à 46,5. À midi, moins de 0,1 % de l'image dépasse 66.

### Lisibilité, cadre de la placette

|                       | Sol | Joueurs (points clairs)    | Porte                                  | Branches à ramasser                |
| --------------------- | --- | -------------------------- | -------------------------------------- | ---------------------------------- |
| Midi                  | 48  | 63 et 69                   | battant sombre sur mur clair, bien lue | trait noir sur sol gris, bien lues |
| Nuit, hors des lampes | 25  | 49 et 97 (avant: 35 et 32) | lue grâce à sa lampe                   | **faibles**: 5 à 26, comme avant   |
| Nuit et brume         | 22  | 48 et 95                   | lue grâce à sa lampe                   | **faibles**: 4 à 23                |

Les branches sont un modèle brun sombre: éclaircir la nuit pour elles effacerait la direction. Une fois visées, le jeu les souligne (non photographié ici). Décision D3: on les pose près d'une flamme.

### Ce que les planches montrent et qui ne va pas

- **Toits rouge brun et fontaine à toit de tuiles**: la fiche les éteint, elle ne peut pas en faire de l'ardoise. Il faut les modèles de Combe (`decors-abandon.md`).
- **Portes**: le poteau de `veilleuse-8` (81,5; 149,5) est contre le seuil de l'auberge (porte en 83; 149) et mord dessus à l'écran. Le défaut est général: section 9.
- **Placette vide**: entre la fontaine et le brasero, le cadre entier n'est que du pavé (règle « grandes mais jamais vides »).
- **`brasero-bas` brûle au milieu d'un déménagement abandonné, et c'est voulu**: Émile y met une bûche chaque soir et Barthélemy en veille la braise (05, après A1.7; `plan/placette-proposition.md`). Il est à 14 m de la fontaine.
- **Lampes de porte allumées sur des maisons vides**: volumes provisoires, section 2.
- **Rai de lumière en pointe dans la Grand-Rue**: le soleil passe entre deux maisons. Fixe, il ne bouge pas de la journée, et la lune le garde la nuit.
- **Aucune nappe de brume dans la Grand-Rue ni sur la placette**: le nuanceur compte sa hauteur depuis l'altitude zéro (`matiere.ts:869`) et la rue est à +8 m. Voir la section 7.

## 2. Où le rendu décide aujourd'hui

Chemins depuis `games/la-petite-ligne-2/`.

| Lumière                                              | Qui décide                                                                             | Où                                                                                                                                                              |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heure d'allumage                                     | la force `lamps` de la fiche; chaque lampe a son rang, les fenêtres viennent après     | `src/rendu/encre/matiere.ts:176` (`lampPower`), `ambiances.ts:475` et `:547`                                                                                    |
| Fenêtre d'un bâtiment **livré**                      | une présence, une activité, un horaire; un état `eteint` coupe tout                    | `src/rendu/lieu/eclairage.ts:307` et `:391`; champs `eclairage`, `lumieres`, `etats.<nom>.eteint` de `src/donnees/schemas/batiment.ts` (`:197`, `:225`, `:153`) |
| Fenêtre et lampe de porte d'un volume **provisoire** | personne: toujours allumées la nuit. **C'est le cas de toutes les maisons de Combe**   | `src/rendu/lieu/grand-lieu.ts:538` et `:543`                                                                                                                    |
| Veilleuse (`reverbere`), lanterne de quai            | le modèle déclare sa lumière (`light`), sans interrupteur                              | `src/rendu/encre/lumieres.ts:124`; `assets/commun/decors/decors.json` (`street-lantern`, `platform-lantern`)                                                    |
| Lanterne vissée sur une façade                       | elle suit la part éclairée de son bâtiment                                             | `lumieres.ts:48` (`hostOf`), `src/rendu/moteur.ts:1187`                                                                                                         |
| Brasero                                              | la famille `fete` brûle aussi le jour; éteint, c'est un autre meuble, `brasero-eteint` | `src/rendu/encre/reglages.ts:763`; `donnees/commun/meubles/`                                                                                                    |

En attendant les maisons livrées, la fiche met `windowAmount` et `spill` à 0 au crépuscule, la nuit et à l'aube: les vitres du dehors sont noires **partout**, même chez un futur habitant. C'est provisoire (étape 2).

## 3. Proposition: une maison dort tant que son quartier dort

**Le mécanisme existe déjà et sert à Aubrune**: l'école, le café et le moulin y sont « endormis » par un état du plan qui lit un fait d'histoire. Rien à inventer pour les maisons, les veilleuses ni les braseros.

- **L'état**: un fait par quartier, `combe.eveil.<quartier>` (noms à fixer par le game-designer), écrit par la quête qui réveille le quartier.
- **Où il vit**: dans la mémoire des faits (`src/simulation/regles/memoire.ts`), donc déjà sauvegardé et déjà transmis à l'invité. Ni champ, ni message, ni version de sauvegarde de plus.
- **Système de lieu (ADR 0031)**: inutile pour l'Éveil. Il le devient pour le jeu des veilleuses, où une flamme s'allume et se souffle dans la nuit: l'état court appartient à ce système, seul le résultat devient un fait.

Ce qu'une fiche déclare, pour Combe comme pour le lieu suivant:

| Élément            | Déclaration                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Le quartier dort   | une condition nommée dans `plan/dehors/conditions.json`: `grand-rue-endormie` (non `remembered`), et son contraire         |
| Maison             | dans la fiche: `etats.endormi.eteint: true`; dans `plan/dehors/batiments.json`: `etats` avec `quand: "grand-rue-endormie"` |
| Veilleuse, brasero | deux meubles à la même place aux conditions contraires: l'éteint et l'allumé                                               |
| Ruine de décor     | son état éteint sans condition: elle reste noire jusqu'à la fin (10, P1)                                                   |

### Étapes

| #   | Étape                                                                                                                                                                                                               | Fichiers                                                                                                                                             | Qui y écrit aussi                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 1   | Veilleuses éteintes au départ. Modèle `street-lantern-dead` (sans `light`), meuble `reverbere-eteint`, conditions, meubles doublés                                                                                  | `assets-src/decors/`, `assets/commun/decors/`, `donnees/commun/meubles/`, `plan/dehors/conditions.json`, `plan/dehors/mobilier.json`                 | artiste 3D, contenu de Combe                  |
| 2   | Maisons livrées avec leur état `endormi`. Quand il ne reste **aucun** volume provisoire, retirer `windowAmount: 0` et `spill: 0` des fiches                                                                         | `donnees/lieux/combe-veilleuse/batiments/`, `plan/dehors/batiments.json`, `ambiances.json`                                                           | artiste 3D, contenu, relief (`grand-lieu.ts`) |
| 3   | La quête écrit le fait d'Éveil                                                                                                                                                                                      | `quetes/` du lieu                                                                                                                                    | contenu, game-designer                        |
| 4   | **Code**: ambiance réveillée par quartier. Le climat gagne une liste facultative: conditions, zone, `ambience`. Le rendu choisit la fiche d'après la zone du joueur local et fond l'une dans l'autre en 6 s environ | `src/donnees/schemas/temps.ts`, `src/donnees/valider.ts`, `src/rendu/moteur.ts:2006`, `src/rendu/encre/index.ts:641`, `src/rendu/encre/ambiances.ts` | relief (`moteur.ts`), rendu encré             |
| 5   | Fiches `combe-eveil-<saison>`, qui étendent celles de départ                                                                                                                                                        | `ambiances.json`, `climat.json`                                                                                                                      | personne d'autre                              |

Détails qui comptent:

- **Étape 4, le fondu est nécessaire**: aujourd'hui, changer de fiche se fait d'un coup (`index.ts:641`). `blendAmbiances` sait déjà mêler deux heures: il servirait à mêler deux fiches. L'ambiance reste celle de l'image entière: à une frontière, elle suit le joueur.
- **Étape 1, pas pour le jeu en direct**: changer un meuble refait les volumes du lieu. Bon pour un matin d'Éveil, à éviter pour une flamme soufflée.
- **Essai court**: un lieu factice, un bâtiment et deux veilleuses; éteints sans le fait, allumés avec, sans autre changement.
- **Intérieurs**: une fiche de lieu déteint aussi sur ses pièces, car l'héritage applique le dehors au dedans. Celles de Combe y coupent la brume et rendent aux pièces le soleil de l'heure, mais leurs tons restent froids. Le wagon, seule pièce chaude, aura besoin de ses réglages `piece`.

## 4. Coût sur la machine de référence

- **Fiches livrées**: aucun programme, aucune passe, aucune lecture de texture ajoutée. À midi et l'après-midi par temps clair, la brume reste nulle comme à Aubrune: ses deux lectures par point ne s'exécutent pas. Elles s'exécutent aux mêmes heures qu'à Aubrune, et par temps de brume, plus fréquent ici.
- **Ombres plus longues**: davantage de volumes peuvent entrer dans la carte d'ombre à midi. Même taille de carte; non mesuré.
- **Étapes 1 à 3**: moins de lampes allumées au départ, donc jamais plus cher. Le nuanceur garde ses six emplacements.
- **Étape 4**: quelques mélanges de nombres par image sur le processeur, rien par pixel.
- **Démarrage**: 3 947 octets pour les quatre fiches (2 611 294 avant, 2 615 241 après, plafond 2 700 000). Les fiches « réveillé » en coûteront d'autres.
- À confirmer au F9 sur le PC: rien ici ne remplace cette mesure.

## 5. Décisions de la maître (2026-12-30)

| #   | Question                               | Décision                                                                    |
| --- | -------------------------------------- | --------------------------------------------------------------------------- |
| D1  | Teinte de midi (`variantes-midi.webp`) | la fiche livrée                                                             |
| D2  | Brume absente au-dessus du Terminus    | oui sur le principe, après l'équipe du relief: section 7                    |
| D3  | Objets à ramasser faibles la nuit      | les poser près d'une flamme (transmis au contenu)                           |
| D4  | Soleil fixe et bas                     | **gardé, et c'est une intention d'histoire**: section 6                     |
| D5  | Ambiance réveillée par quartier        | oui sur le principe, après l'équipe du relief: section 8                    |
| D6  | Fenêtres vert d'eau des esprits        | plus tard: la couleur des vitres est unique pour l'image (`matiere.ts:496`) |

Suites données le même jour: le soleil repart d'un coup à l'acte 5 (section 6); Émile nourrit `brasero-bas`; les lanternes du quai sont éteintes le premier soir, exception portée par la quête (section 9).

## 6. À Combe, l'heure s'est arrêtée: les ombres ne tournent pas

**L'intention.** Le soleil reste bas, au même endroit, du matin au soir. Émile a arrêté la pendule de la halle à 5 h 11 le jour de son arrivée: tant qu'elle dit 5 h 11, le 5 h 12 n'est pas en retard (05, A4.3). Tout le village est resté suspendu avec elle. La lumière change (aube, midi, nuit), l'horloge des joueurs avance, mais aucune ombre ne bouge. Personne ne l'explique avant l'acte 5; un habitant peut s'en étonner.

**Le réveil: d'un coup, au matin qui suit le premier départ (décidé).** À l'acte 5, les joueurs retirent le cran de la pendule (A5.4), le train s'arrête et repart (A5.5, fait `combe.acte5.depart`). À l'aube suivante, les ombres s'allongent, tournent, raccourcissent à midi: l'heure est repartie.

|            | Quartier par quartier                                                        | D'un coup (**recommandé**)                                 |
| ---------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Sens       | la pendule est unique: pourquoi une rue aurait-elle son heure ?              | un seul geste, un seul effet, pour tout le village         |
| Image      | un seul soleil par image: à chaque frontière, toutes les ombres pivoteraient | le changement tombe la nuit, sans saut visible             |
| Récompense | se confond avec la chaleur, déjà donnée par quartier                         | la chaleur vient par quartier, **le temps** vient à la fin |

Règle pour les fiches: celles d'un quartier réveillé gardent le soleil fixe. Seul le fait de l'acte 5 le libère.

## 7. Fiche de tranche D2: la brume comptée depuis l'étage

Sans code. Lignes relevées sur 256a2aa8, chemins depuis `games/la-petite-ligne-2/`. **À lancer quand l'équipe du relief aura rendu `src/rendu/encre`.**

- **But**: des nappes de brume dans la Grand-Rue et sur la placette, comme au quai.
- **Moyen**: l'altitude de base du point visé est déjà calculée et transmise à chaque image (`frame.rise`, `moteur.ts:2013`, déclarée dans `encre/index.ts`): 0 dans un lieu sans étage. La hauteur de la brume devient la hauteur du point moins cette altitude.

| Fichier                      | Lignes                | Changement                                                     |
| ---------------------------- | --------------------- | -------------------------------------------------------------- |
| `src/rendu/encre/matiere.ts` | 253, 332, 642         | `uMist` passe de deux à trois nombres (force, épaisseur, base) |
| `src/rendu/encre/matiere.ts` | 499                   | la base s'écrit avec les deux autres                           |
| `src/rendu/encre/matiere.ts` | 869                   | `wp.y - uMist.z` au lieu de `wp.y`                             |
| `src/rendu/encre/index.ts`   | 706 (`applyAmbiance`) | il passe `frame.rise ?? 0`                                     |

- **Essai rouge prévu** (`tests/rendu/encre.test.ts`): avec une base de 8 m, l'uniforme porte 8 et le nuanceur retire la base; avec une base de 0, il porte 0. Rouge aujourd'hui: l'uniforme n'a pas de base.
- **Preuves**: planches de brume avant et après sur les trois cadres; Aubrune à 0 pixel d'écart, brume allumée, animations figées.
- **Coût au démarrage**: une centaine d'octets (estimé).
- **Coût par pixel sur le PC de référence**: une soustraction. Aucune lecture de plus: les deux lectures de la brume se font déjà à toute hauteur dès qu'elle est allumée, même là où elle ne se voit pas.
- **Limites à regarder**: la base suit le point visé, donc la nappe monte et descend dans l'escalier; en contrebas, la brume est pleine (un creux de vallée, voulu), en amont elle s'éclaircit. La rue monte d'environ 1,2 m d'un bord à l'autre du cadre.

## 8. Fiche de tranche D5: l'ambiance réveillée par quartier

Sans code. Mêmes conditions que la section 7.

- **But**: dans un quartier réveillé, l'image prend la fiche `combe-eveil-<saison>`; elle revient à la fiche éteinte quand on en sort.
- **Déclaration**, dans `climat.json`, facultative: une liste `eveils`, chacun avec sa `zone` de la carte, ses conditions `when` et une `ambience` par saison; plus une clé `soleil` (conditions `when`) qui libère le soleil de tout le lieu (section 6). Un lieu qui ne dit rien garde le comportement d'aujourd'hui. Les noms des champs restent à fixer par l'architecte.

| Fichier                         | Lignes                      | Changement                                                                                                                   |
| ------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/donnees/schemas/temps.ts`  | 49 à 59                     | les deux champs facultatifs                                                                                                  |
| `src/donnees/valider.ts`        | contrôles d'un lieu         | la zone existe, les conditions se lisent                                                                                     |
| `src/simulation/monde/meteo.ts` | 138 et 139                  | le choix de la fiche: une fonction pure (climat, saison, zone, faits)                                                        |
| `src/rendu/moteur.ts`           | 2006                        | il appelle cette fonction avec la zone du joueur local (`zoneAt`, `simulation/lieux/zones.ts:244`)                           |
| `src/rendu/encre/index.ts`      | 641, 642, 716 à 724         | fondu de 6 s entre deux fiches, au lieu du changement d'un coup                                                              |
| `src/rendu/encre/ambiances.ts`  | `ambianceAt`, `weatherLook` | fiche d'avant et part du chemin, comme `weatherFrom` et `weatherShare`; les teintes d'herbe et de feuillage se fondent aussi |

- **Essais rouges prévus**:
  1. données: un lieu factice avec un éveil; fait absent, fiche éteinte; fait posé, fiche réveillée dans la zone et éteinte dehors;
  2. rendu: à mi-fondu, la lumière est entre les deux fiches, et aucune image ne saute;
  3. soleil: fait posé, `sun` imposé ignoré dehors; dedans, rien ne change;
  4. Aubrune: mêmes ambiances calculées qu'avant, à toute heure.
- **Coût au démarrage** (estimé, à mesurer): 1 à 1,5 Ko de code, et environ 2 Ko pour quatre fiches réveillées si elles étendent les éteintes.
- **Coût par pixel sur le PC de référence**: aucun. Un seul mélange de nombres par image, sur le processeur; pendant le fondu, les teintes de surface se réécrivent, comme lors d'un changement de temps.
- **Réseau et sauvegarde**: rien. Le fait existe des deux côtés; chaque écran suit son joueur.
- **Attention**: ne pas changer de fiche à chaque pas sur une frontière. Une marge de 2 à 3 m, ou l'attente d'une seconde, évite l'aller et retour.

## 9. Les veilleuses éteintes

### Fiche pour l'artiste: `street-lantern-dead`

- **Ce que c'est**: le réverbère actuel (`street-lantern`), froid depuis trente ans. Même silhouette, même taille (0,60 x 0,44 x 3,28 m), même pied: les deux se remplacent à la même place.
- **Ce qui change**: verre terni gris vert (`#727B6E`, pierre moussue du nuancier), mèche noire, un peu de suie sous le chapeau. Pas de vitre cassée: ces lampes attendent, elles ne sont pas détruites.
- **Piège**: le verre actuel est dans le matériau `flamme`, qui luit la nuit même sans lampe déclarée. Le verre éteint doit passer dans un matériau ordinaire, comme la cendre du brasero éteint est en `pierre`. Et **pas de champ `lumiere`**.
- **Où**: `assets-src/decors/recoltables-aubrune/`. Une sorte `reverbere-eteint` à côté de `reverbere` (`amenagements.py:1329`), sur le modèle de `brasero-eteint` (`fetes.py:208`); une entrée dans `recoltables.toml` (l'allumé est à la ligne 1138), puis `construire.sh`.
- **Budget**: 300 triangles, comme l'allumé (150 aujourd'hui).
- **Poids**: il rejoint `aubrune-luminaires.glb`, chargé au lancement. Quelques Ko attendus, à mesurer.

Ce que les données déclarent déjà: la condition de présence d'un meuble (`quand`), les conditions nommées (`conditions.json`, vide à Combe), le brasero éteint. Il manque la fiche `donnees/commun/meubles/reverbere-eteint.json`, copie de `reverbere.json` avec l'autre modèle.

### Qui est éteint au début

| Lumière                                                           | Au début                              | Raison d'histoire                                                                                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12 lanternes du quai                                              | **allumées** la nuit                  | Émile les entretient depuis trente ans. Selon 03 (2.1), elles ne s'allument d'elles-mêmes qu'après le premier soir: exception d'une soirée, à écrire par la quête |
| 12 veilleuses sur poteau (`veilleuse-2` à `veilleuse-24`, paires) | **éteintes**                          | A1.7: Barthélemy montre « la Grand-Rue sans lumière »; il ne peut plus tenir une flamme                                                                           |
| 12 veilleuses en niche ou à une fenêtre (impaires)                | éteintes, **pas encore posées**       | la rue en compte 24 (02, mécanique 2); le plan en données n'a que les poteaux                                                                                     |
| `brasero-bas`                                                     | **allumé**                            | l'allumoir y prend sa flamme dès l'acte 1. C'est Émile qui le nourrit (décidé)                                                                                    |
| `brasero-milieu`, `brasero-haut`                                  | **éteints** (`brasero-eteint` existe) | personne ne monte jusque-là. Ils se rallument pour A2.6, où chaque tronçon a besoin du sien                                                                       |
| Lampes de porte                                                   | **éteintes**                          | maisons vides; elles suivront l'état `endormi` une fois les modèles livrés (section 3)                                                                            |

Donc, **toutes sauf celles du quai**, plus un brasero. La Grand-Rue devient presque noire: le brasero du bas est le seul point chaud qu'on voit en arrivant.

Ensuite: à l'A1.7, huit s'allument pour la nuit et s'éteignent à l'aube (système du jeu des veilleuses). À l'Éveil de la Grand-Rue (A2.6), elles s'allument seules chaque soir. La condition `grand-rue-endormie` ne sert qu'à cet état durable.

### Les poteaux devant les portes

Le défaut vu à l'auberge est général: six poteaux sur douze sont à 50 cm ou moins de l'axe d'une porte, et deux autres à 1,5 m, ce qui suffit à mordre sur le seuil de l'auberge.

| Poteau         | x     | Porte                               | x     | Écart (m) |
| -------------- | ----- | ----------------------------------- | ----- | --------- |
| `veilleuse-2`  | 57,5  | maison de souvenirs (Zénaïde) (G8a) | 57    | 0,5       |
| `veilleuse-4`  | 65,5  | maison vide (à démonter) (G8b)      | 65,5  | 0,0       |
| `veilleuse-8`  | 81,5  | auberge du Relais (G2)              | 83    | 1,5       |
| `veilleuse-12` | 96,5  | tabac-café de la Combe (G5)         | 97    | 0,5       |
| `veilleuse-14` | 104,5 | maison effondrée (décor) (D1)       | 104,5 | 0,0       |
| `veilleuse-16` | 112,5 | la poste (G3)                       | 112   | 0,5       |
| `veilleuse-20` | 128,5 | le dispensaire (G4)                 | 129   | 0,5       |
| `veilleuse-24` | 143,5 | fruitière (cave dans la pente) (G6) | 142   | 1,5       |

Écarter chaque poteau d'au moins 2 m de l'axe de la porte, en gardant l'allure d'une lampe tous les 8 m environ. À faire par l'équipe du contenu, en même temps que le doublage éteint et allumé.

## 10. Monter le lieu, et les deux outils qui montrent l'ancienne ambiance

### Comment `climat.json` arrive dans `donnees/`

- **`pnpm lieu` ne l'écrit pas.** Il ne livre que ce qu'il fabrique depuis le plan: `plan.json`, `carte.json`, les pièces et la foule (`outils/lieu/chaine.ts`, `fabriquer` et `livrer`).
- **Aucune commande ne le fait.** Les fiches d'un lieu fermé se copient **à la main** (README de Hautefonte, étape 4): `lieu-du-jeu.json` devient `lieu.json`, les autres gardent leur nom. `climat.json` suit la même règle.
- **Qui**: celui qui monte le lieu. Pour l'ouvrir pour de bon, c'est le manager, à l'intégration.
- **Un oubli ne se voit pas à l'écran**: sans la fiche, le lieu prend le climat commun, vert et gai. Le relevé des lieux incomplets (`missingSheets`, `outils/lots-lieux.ts`) saurait le dire, mais il ne tourne que pour les lieux qui ont un `lot.json`; Combe n'en a pas.
- **Recommandation**: une option `pnpm lieu <lieu> --monter`, écrite par l'équipe de l'outillage, qui copie les fiches selon la règle de `missingSheets`; et un `lot.json` pour Combe avant son ouverture, sinon toutes ses fiches pèsent sur le démarrage.

### Demande pour l'outillage (acceptée le 2026-12-30, à coder)

1. **Commande**: `pnpm lieu <lieu> --monter` fabrique le lieu, puis copie ses fiches de `donnees-src/lieux/<lieu>/` vers `donnees/lieux/<lieu>/`, `climat.json` compris.
2. **Quoi copier**: la règle existe, celle de `missingSheets` (`outils/lots-lieux.ts`: ni `plan/`, ni `lot.json`; `lieu-du-jeu.json` devient `lieu.json`). La partager, ne pas la recopier.
3. **Foule**: `pnpm lieu` la fabrique déjà; la copie ne doit pas l'écraser.
4. **Plan fautif**: rien n'est écrit, comme aujourd'hui. `--verifier` dit ce qui changerait.
5. **Contrôle qui rougit**: un lieu **monté** (son dossier existe dans `donnees/lieux/`) dont une fiche source manque ou est périmée arrête la suite rapide, climat en tête.
6. **Tous les lieux**, avec ou sans `lot.json`: Combe n'en a pas, et passe aujourd'hui entre les mailles.
7. **Un lieu fermé reste vert**: une source sans dossier monté est l'état normal de Combe et de Hautefonte.
8. **Le message** nomme le lieu, la fiche et la commande à lancer.
9. **Essais rouges**: un lieu factice monté sans son climat; monté avec un climat périmé; puis `--monter`, et tout est vert.
10. **À mettre à jour**: l'étape 4 du README de Hautefonte, qui décrit la copie à la main.

### Les deux outils

`tests/aides-combe.ts` et `outils/planche-relief.ts` lisent le climat du lieu depuis le 2026-12-30 (planche: `outil-planche-relief.webp`). La seconde photographie parfois les personnages avant la fin de leur chargement (mannequins, ou corps sans leurs couleurs): pour juger leur lisibilité, se fier aux planches de l'Atelier.

## 11. Charger les fiches avec le lieu, et non au démarrage

- **Poids mesuré** le 2026-12-30 sur la tête 96bb18a9: 2 619 612 octets avec les quatre fiches, 2 615 665 sans. Elles pèsent donc **3 947 octets** au démarrage.
- **Aujourd'hui, ce n'est pas possible en données seules**: `src/rendu/encre/ambiances.ts:13` importe tout le fichier d'office, et le livre des ambiances est figé à la création du rendu (`encre/index.ts:349`).
- **Avec un peu de code, oui.** Le lieu porterait ses fiches dans `donnees/lieux/<lieu>/ambiances.json`, prises dans son lot comme ses autres fiches, et le livre commun les recevrait à l'arrivée.

| Fichier                                          | Changement                                                                                                  |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `src/rendu/encre/ambiances.ts`                   | ajouter à un livre les fiches d'un lieu, mêmes contrôles; une fiche ne peut pas remplacer une fiche commune |
| `src/donnees/lieux-a-la-demande.ts` et son appel | à `onLoaded`, donner ces fiches au rendu avant la première image du lieu                                    |
| `src/atelier/`, page d'essai du relief           | les charger aussi, sinon elles montrent la fiche `defaut`                                                   |
| `tests/rendu/saisons.test.ts`                    | chercher la fiche d'un climat dans le livre commun et dans celui du lieu                                    |
| `donnees-src/lieux/combe-veilleuse/lot.json`     | à créer: sans lui, les fiches du lieu monté restent au démarrage                                            |

- **Essai rouge prévu**: un lieu factice à lots apporte sa fiche; avant son arrivée elle est absente du livre, après elle s'applique; une fiche du même nom qu'une fiche commune est refusée.
- **Gain**: un peu moins de 4 Ko, moins le code ajouté (quelques centaines d'octets, estimé), et tout ce que pèseront les fiches réveillées (environ 2 Ko, estimé). Chaque lieu suivant ne coûterait plus rien au démarrage.
- **Recommandation**: oui, **dans la même tranche que D5** (section 8), qui touche déjà ces fichiers et ajoute des fiches. Pas avant: il reste 80 388 octets, et l'équipe du relief a `src/rendu/encre` ouvert.

## 12. Lampes de porte éteintes, et la nuit qui en résulte (2026-12-30)

**Fait.** Les maisons provisoires n'allument plus leur lampe de porte: ni flaque, ni globe (il reste au mur, en verre terni). C'est une donnée du lieu, pas un cas « Combe ».

| Où                           | Ce qui se déclare                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| `plan/lieu.json`             | `lampes_de_porte`: `allumees` et `pourquoi`. Absent: allumées, comme à Aubrune et à Hautefonte           |
| `plan/dehors/batiments.json` | `lampe_de_porte` d'un bâtiment: `allumee` et `pourquoi`. Elle l'emporte sur le lieu (une maison habitée) |

Refusée sur un bâtiment à fiche: ses lumières suivent sa fiche. Rendu: `src/rendu/lieu/lampes-de-porte.ts`, appelé par `grand-lieu.ts`. Essai: `tests/rendu/lampes-de-porte.test.ts`.

**Planche**: `lampes-de-porte.webp`, à 18 h 30 et 23 h, avec les veilleuses éteintes de l'équipe du contenu. Leur lot (44ce2f928) n'était pas encore fusionné le 2026-12-30: ses données ont été empruntées pour la photo. Sans lui, les veilleuses brûlent et la Grand-Rue reste à 26 à 23 h.

| Clarté moyenne (L*) | 18 h 30 avant | 18 h 30 après | 23 h avant | 23 h après |
| ------------------- | ------------- | ------------- | ---------- | ---------- |
| Grand-Rue           | 26            | 23            | 23         | **13**     |
| Placette            | 33            | 32            | 23         | 21         |

**Les joueurs voient-ils où ils marchent ?**

- Les **personnages**: oui, à l'arrêt comme en pleine foulée, grâce au liseré clair et aux couleurs du corps.
- Les **murs, les portes et les gros meubles**: oui.
- Le **sol de la Grand-Rue**: non. Branches et cailloux s'y perdent, et l'image tombe sous le plancher de 20 du cahier (CA-C05).
- La **placette**: oui, le brasero et la lune suffisent.

### Dette datée: CA-C05 en Grand-Rue

- **Ouverte le 2026-12-30.** À 23 h, veilleuses éteintes, la clarté moyenne de la Grand-Rue est de 13, pour un plancher de 20. Acceptée par la maître tant que Combe n'est pas ouverte dans le jeu livré.
- **Ce n'est pas une exception**: CA-C05 ne bouge pas.
- **À solder avant l'ouverture du lieu**, par le falot (section 13) et par une décision sur la mesure elle-même.

## 13. Le falot des gardes (tranche 1 codée le 2026-12-30, déclarée nulle part)

**La raison.** Les deux joueurs sont gardes de la ligne: chacun porte un **falot**, une lanterne à main. Il éclaire court, la nuit seulement, et seulement dans un lieu qui le déclare. À ne pas confondre avec la **Veilleuse** d'Émile, objet unique de l'histoire, qui éclaire à 6 m.

**État.** La lumière est codée et prouvée sur un lieu factice. **Combe ne la déclare pas encore**: sans la lanterne visible à la ceinture, ce serait un halo sans cause.

**La déclaration**: champ facultatif `lantern` de `lieu.json` (rayon, force, couleur, et `dims`: la part qui reste quand un fait est vrai, pour une scène; aucune n'est branchée). Absent: aucun falot, comme à Aubrune et à Hautefonte. Recette: `donnees/README.md`; exemple commenté: `donnees/_gabarits/lieu/lieu.jsonc`. Code: `src/rendu/falots.ts`; essai: `tests/rendu/falots.test.ts`.

**Valeurs à déclarer à Combe avec le modèle**: `{ "radius": 2, "gain": 0.33 }` avec la teinte de lampe actuelle, ou 0,45 si la teinte est baissée (section 14).

### Mesures (planche `falots.webp`, 23 h, veilleuses éteintes)

Planche prise avec la teinte de lampe baissée et une force de 0,45. Avec la teinte actuelle et 0,33, le sol de la Grand-Rue est à 24,5, soit le même résultat.

| Clarté L* | Grand-Rue sans | Grand-Rue avec | Placette sans | Placette avec |
|---|---|---|---|---|
| Sol à 1,5 m autour du joueur | 12,6 | **24,1** | 21,3 | 30,7 |
| Image entière | 13,0 | 13,7 | 20,8 | 21,3 |

- Le reste de la rue reste noir; deux joueurs côte à côte font une seule flaque, sans tache brûlée.
- **Le corps ne se détache pas du sol par sa clarté moyenne**: 19 de médiane sur un sol à 24. C'est le liseré clair (98) qui le détache, à 74 points du sol.
- **Au quai**, les falots prennent deux des six places de lumière: les deux lanternes au bord de l'image perdent leur flaque. À régler avant de déclarer le falot, par exemple en ne demandant pas de place quand une lampe plus forte éclaire déjà le joueur.
- **Coût**: aucune lecture de texture de plus par pixel, deux tours de plus dans la boucle des lampes au pire. Pas de mesure sur le PC (F9).

### Proposition datée pour le cahier (2026-12-30, décidée par la maître, non inscrite)

« Nuit noire » et « moyenne de 20 » se contredisent: une rue noire ne peut pas avoir une image moyenne à 20. Proposition: dans un lieu déclaré noir, **le sol à 1,5 m autour de chaque joueur est à 20 au moins, et le liseré du joueur s'en détache d'au moins 20 points**; ailleurs, la moyenne de 20 reste. La maître l'inscrira au cahier une fois le falot mesuré en place. D'ici là, CA-C05 reste en dette (section 12).

Précision apportée par la mesure: l'écart se compte sur **les points clairs du joueur** (98e centile), car son corps reste plus sombre que le sol éclairé.

### Tranche 2: la lanterne visible

- Fichiers: `src/rendu/personnages/couche.ts` et `outils-en-main.ts`, qui ne savent montrer qu'un objet, dans une main.
- **Pour l'artiste**: un nœud `held-lantern` dans `en-main.glb`, d'un seul maillage, en mètres, échelle 1. Origine au crochet, en haut de l'anse: le corps pend dessous. +Y vers le haut, +Z vers l'avant du personnage.
- Couleurs portées par les sommets: les matériaux du fichier ne sont pas lus sur ce chemin. Le verre est donc **un morceau séparé, d'un seul tenant, à la teinte `verre_lampe`**, que la tranche 2 fera luire.

### À la reprise, dans cet ordre

1. Teinte des lampes de nuit de Combe: valeurs et effet en section 14, une ligne à changer dans `ambiances.json`.
2. Au quai, empêcher les falots de prendre la place de deux lanternes (`places-de-lampes.ts` ou `falots.ts`).
3. Le modèle `held-lantern` livré, coder la tranche 2: la lanterne à la ceinture, son verre qui luit.
4. Déclarer `lantern` dans `lieu-du-jeu.json` de Combe, refaire la planche et la mesure, puis demander l'inscription au cahier et solder la dette CA-C05.
5. Avec les quêtes de l'acte 1: lanternes du quai éteintes le premier soir. Ensuite seulement, les tranches D2 et D5 (sections 7, 8 et 11).

## 14. Les lanternes du quai, dont le verre paraît éteint

Le verre est allumé (L* 87). Vu d'en haut, l'abat-jour d'émail le cache presque tout, et la dalle éclairée derrière était presque aussi claire (81).

- **Essayé, non livré**: baisser de 28 % environ la teinte des lampes de nuit de Combe (`[0.72, 0.45, 0.13]` au lieu de `[1, 0.64, 0.2]`). La dalle s'assombrit, le verre ressort un peu mieux; toutes les veilleuses en profitent, les braseros gardent leur couleur. À reprendre.
- **Reste**: l'abat-jour gris. Il faut une variante du modèle, plus sombre et plus courte (`platform-lantern` sert aussi à Aubrune).
- **« Éteintes le premier soir » n'est pas branché**: les douze lanternes n'ont aucune condition, et Combe n'a pas encore de quête. Il manque un fait, une condition et un modèle de lanterne de quai éteinte.
