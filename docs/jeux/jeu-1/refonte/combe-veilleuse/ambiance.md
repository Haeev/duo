# Combe-Veilleuse: l'ambiance, et ses lumières qui suivront l'Éveil

2026-12-30, directeur artistique et technical artist. La partie 1 est livrée en données. Les parties 2 à 5 sont une étude: **aucun code écrit**.

- Fiches: `combe-printemps`, `combe-ete`, `combe-automne`, `combe-hiver` dans `games/la-petite-ligne-2/src/rendu/encre/ambiances.json`.
- Climat: `games/la-petite-ligne-2/donnees-src/lieux/combe-veilleuse/climat.json`, à copier avec `lieu-du-jeu.json` quand on monte le lieu.
- Planches: `../captures/2026-12-30-combe-ambiance/`.

## 1. La direction, et la raison de chaque teinte

1. **Herbe `#7E8866`**, à 90 % et assombrie: une friche que personne ne fauche. Foin gris l'été, brune l'automne, sous une neige grise l'hiver.
2. **Lumière de midi gris bleu (0,60 / 0,67 / 0,75)**: elle annule le jaune du pavé et des murs. La pierre devient grise sans refaire un modèle.
3. **Ombre bleutée (0,35 / 0,42 / 0,58)**: le froid se lit dans l'ombre, pas dans un filtre bleu posé partout.
4. **Soleil fixe et bas (azimut 205, hauteur 30 degrés)**: la crête d'en face le retient (10, P3). Les ombres sont longues à midi, et la Grand-Rue est presque toute à l'ombre.
5. **Saturation de 0,60 à 0,75 le jour, contraste de 0,92 à midi**: le voile. Plus bas, les joueurs perdraient leurs couleurs avec le décor.
6. **Brume `#AFC0BC`**, dense à l'aube (celle du nuancier du lieu); 45 % des tirages au printemps et en automne, contre 25 et 30 % à Aubrune.
7. **Crépuscule gris prune, lampes ambre retenues**: l'heure la plus triste. L'ancien orange disait « belle soirée ».
8. **Nuit presque noire (0,28 / 0,35 / 0,46)**: l'image reste au-dessus de 20 de clarté moyenne, le plancher du cahier (CA-C05). Le liseré froid des joueurs est renforcé.
9. **Vitres noires à toute heure**: une fenêtre allumée voudra dire « quelqu'un ».
10. **L'ambre des flammes est la seule couleur vive.** La fiche « réveillé » a donc de la place: lumière plus claire, pierre moins froide, vitres ambre. Le village se rallume, il ne se recolore pas: saturation de 35 % au plus (12, R2).

### Clarté mesurée (L*, image entière, joueurs compris)

| Cadre | Midi avant | Midi après | Nuit avant | Nuit après |
|---|---|---|---|---|
| Grand-Rue | 56 | 35 | 36 | 31 |
| Quai | 64 | 41 | 38 | 34 |
| Placette | 67 | 45 | 25 | 24 |

Cible du cahier: 35 à 45 de jour, 20 au moins la nuit. Écart: la placette en été est à 46,5. À midi, moins de 0,1 % de l'image dépasse 66.

### Lisibilité, cadre de la placette

| | Sol | Joueurs (points clairs) | Porte | Branches à ramasser |
|---|---|---|---|---|
| Midi | 48 | 63 et 69 | battant sombre sur mur clair, bien lue | trait noir sur sol gris, bien lues |
| Nuit, hors des lampes | 25 | 49 et 97 (avant: 35 et 32) | lue grâce à sa lampe | **faibles**: 5 à 26, comme avant |
| Nuit et brume | 22 | 48 et 95 | lue grâce à sa lampe | **faibles**: 4 à 23 |

Les branches sont un modèle brun sombre: éclaircir la nuit pour elles effacerait la direction. Une fois visées, le jeu les souligne (non photographié ici). Voir la décision D3.

### Ce que les planches montrent et qui ne va pas

- **Toits rouge brun et fontaine à toit de tuiles**: la fiche les éteint, elle ne peut pas en faire de l'ardoise. Il faut les modèles de Combe (`decors-abandon.md`).
- **Portes**: le poteau de `veilleuse-8` (81,5; 149,5) est contre le seuil de l'auberge (porte en 83; 149) et mord dessus à l'écran. À décaler par l'équipe du contenu.
- **Placette vide**: entre la fontaine et le brasero, le cadre entier n'est que du pavé (règle « grandes mais jamais vides »).
- **Le brasero n'est pas sur la placette**: `brasero-bas` (49,5; 160,5) est au bas de la rue, à 14 m de la fontaine.
- **Lampes de porte allumées sur des maisons vides**: volumes provisoires, section 2.
- **Rai de lumière en pointe dans la Grand-Rue**: le soleil passe entre deux maisons. Fixe, il ne bouge pas de la journée, et la lune le garde la nuit.
- **Aucune nappe de brume dans la Grand-Rue ni sur la placette**: le nuanceur compte sa hauteur depuis l'altitude zéro (`matiere.ts:869`) et la rue est à +8 m. Voir D2.

## 2. Où le rendu décide aujourd'hui

Chemins depuis `games/la-petite-ligne-2/`.

| Lumière | Qui décide | Où |
|---|---|---|
| Heure d'allumage | la force `lamps` de la fiche; chaque lampe a son rang, les fenêtres viennent après | `src/rendu/encre/matiere.ts:176` (`lampPower`), `ambiances.ts:475` et `:547` |
| Fenêtre d'un bâtiment **livré** | une présence, une activité, un horaire; un état `eteint` coupe tout | `src/rendu/lieu/eclairage.ts:307` et `:391`; champs `eclairage`, `lumieres`, `etats.<nom>.eteint` de `src/donnees/schemas/batiment.ts` (`:197`, `:225`, `:153`) |
| Fenêtre et lampe de porte d'un volume **provisoire** | personne: toujours allumées la nuit. **C'est le cas de toutes les maisons de Combe** | `src/rendu/lieu/grand-lieu.ts:538` et `:543` |
| Veilleuse (`reverbere`), lanterne de quai | le modèle déclare sa lumière (`light`), sans interrupteur | `src/rendu/encre/lumieres.ts:124`; `assets/commun/decors/decors.json` (`street-lantern`, `platform-lantern`) |
| Lanterne vissée sur une façade | elle suit la part éclairée de son bâtiment | `lumieres.ts:48` (`hostOf`), `src/rendu/moteur.ts:1187` |
| Brasero | la famille `fete` brûle aussi le jour; éteint, c'est un autre meuble, `brasero-eteint` | `src/rendu/encre/reglages.ts:763`; `donnees/commun/meubles/` |

En attendant les maisons livrées, la fiche met `windowAmount` et `spill` à 0 au crépuscule, la nuit et à l'aube: les vitres du dehors sont noires **partout**, même chez un futur habitant. C'est provisoire (étape 2).

## 3. Proposition: une maison dort tant que son quartier dort

**Le mécanisme existe déjà et sert à Aubrune**: l'école, le café et le moulin y sont « endormis » par un état du plan qui lit un fait d'histoire. Rien à inventer pour les maisons, les veilleuses ni les braseros.

- **L'état**: un fait par quartier, `combe.eveil.<quartier>` (noms à fixer par le game-designer), écrit par la quête qui réveille le quartier.
- **Où il vit**: dans la mémoire des faits (`src/simulation/regles/memoire.ts`), donc déjà sauvegardé et déjà transmis à l'invité. Ni champ, ni message, ni version de sauvegarde de plus.
- **Système de lieu (ADR 0031)**: inutile pour l'Éveil. Il le devient pour le jeu des veilleuses, où une flamme s'allume et se souffle dans la nuit: l'état court appartient à ce système, seul le résultat devient un fait.

Ce qu'une fiche déclare, pour Combe comme pour le lieu suivant:

| Élément | Déclaration |
|---|---|
| Le quartier dort | une condition nommée dans `plan/dehors/conditions.json`: `grand-rue-endormie` (non `remembered`), et son contraire |
| Maison | dans la fiche: `etats.endormi.eteint: true`; dans `plan/dehors/batiments.json`: `etats` avec `quand: "grand-rue-endormie"` |
| Veilleuse, brasero | deux meubles à la même place aux conditions contraires: l'éteint et l'allumé |
| Ruine de décor | son état éteint sans condition: elle reste noire jusqu'à la fin (10, P1) |

### Étapes

| # | Étape | Fichiers | Qui y écrit aussi |
|---|---|---|---|
| 1 | Veilleuses éteintes au départ. Modèle `street-lantern-dead` (sans `light`), meuble `reverbere-eteint`, conditions, meubles doublés | `assets-src/decors/`, `assets/commun/decors/`, `donnees/commun/meubles/`, `plan/dehors/conditions.json`, `plan/dehors/mobilier.json` | artiste 3D, contenu de Combe |
| 2 | Maisons livrées avec leur état `endormi`. Quand il ne reste **aucun** volume provisoire, retirer `windowAmount: 0` et `spill: 0` des fiches | `donnees/lieux/combe-veilleuse/batiments/`, `plan/dehors/batiments.json`, `ambiances.json` | artiste 3D, contenu, relief (`grand-lieu.ts`) |
| 3 | La quête écrit le fait d'Éveil | `quetes/` du lieu | contenu, game-designer |
| 4 | **Code**: ambiance réveillée par quartier. Le climat gagne une liste facultative: conditions, zone, `ambience`. Le rendu choisit la fiche d'après la zone du joueur local et fond l'une dans l'autre en 6 s environ | `src/donnees/schemas/temps.ts`, `src/donnees/valider.ts`, `src/rendu/moteur.ts:2006`, `src/rendu/encre/index.ts:641`, `src/rendu/encre/ambiances.ts` | relief (`moteur.ts`), rendu encré |
| 5 | Fiches `combe-eveil-<saison>`, qui étendent celles de départ | `ambiances.json`, `climat.json` | personne d'autre |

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

## 5. À décider par la maître

| # | Question | Recommandation |
|---|---|---|
| D1 | Teinte de midi: livrée, plus froide ou plus terreuse (`variantes-midi.webp`) | **La fiche livrée**: la froide ressemble à un clair de lune, la terreuse revient vers Aubrune |
| D2 | Brume absente au-dessus du Terminus | La compter depuis le sol de l'étage, avec l'équipe du relief. L'altitude doit arriver sans lecture de texture de plus: à étudier avant de promettre |
| D3 | Objets à ramasser faibles la nuit hors des lampes | Garder la nuit noire et poser les objets utiles près d'une flamme; sinon, éclaircir le modèle des branches |
| D4 | Soleil fixe: l'ombre ne dit plus l'heure | Garder: un village où le temps s'est arrêté. La fiche « réveillé » pourrait rendre sa course au soleil |
| D5 | Ambiance réveillée par quartier (étape 4, du code) ou pour tout le village à la fin (données seules, après un sélecteur minimal) | Par quartier: c'est l'arc du chapitre |
| D6 | Fenêtres vert d'eau des esprits | Plus tard: la couleur des vitres est unique pour toute l'image (`matiere.ts:496`) |
