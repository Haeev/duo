# Combe-Veilleuse: direction sonore

Historique: 2026-12-30, sound-designer: « jamais effrayant » est levé par la maître, sur les mots du client (« Malaise, vrai chagrin, et de la peur evidement, il faut en avoir les larmes aux yeux parfois aussi »); « aucun sursaut » est gardé. Sections 1, 5 et 9 corrigées, section 5.0 neuve. 2026-12-05, game-designer: relecture d'originalité appliquée (12 R1 et R3): le son de l'esprit prêt devient `fenetre-rallumee` (sa fenêtre rallumée à deux remplace le billet); l'autorail de l'arrivée repart au sol vers le col; travelling V4a puis V4b à l'arrivée (plan, incohérence 5).

| Champ | Valeur |
|---|---|
| Statut | proposition pour validation du manager; aucun son généré, aucun outil payant appelé |
| Rédaction | sound-designer, 2026-12-05 |
| Fait foi avant ce fichier | `../son.md` (niveaux, bus, babil, régie de musique), `../son-pilote-suno.md` (leçons), `10-ressenti-lugubre.md` (piliers P2, P6, P7, critères, arrivée), `02-gameplay-exclusif.md` (la Veilleuse et le Cornet, le Murmure), `04-esprits-et-vivants.md`, `../decisions-cahier-0.5.md` section 11 (A01: les esprits restent, ton triste et tendre; « jamais effrayant » levé le 30 décembre 2026) |
| Fichiers à venir | sons: `games/la-petite-ligne-2/assets/lieux/combe-veilleuse/son/`; sources: `games/la-petite-ligne-2/assets-src/son/combe-veilleuse/` |

## 1. Intention

Combe-Veilleuse sonne comme **un lieu où quelqu'un vient de partir et où quelqu'un va revenir**. Le jour, le silence est l'instrument principal: un son vient seul, de loin, et on l'entend revenir longtemps dans la brume. La nuit, il y a des gens, mais aucun n'a de pas, et leur voix est un instrument. Quand le village se rallume, il se réchauffe **par la musique avant les mots**: de la même mélodie, il reste d'abord quelques notes, puis un accompagnement, puis la mélodie complète.

Règle de ton (30 décembre 2026, remplace « triste et tendre, jamais effrayant »): **malaise, vrai chagrin et peur, sans aucun sursaut**. La peur vient de ce qui se **retire**, jamais de ce qui surgit: ni coup de son, ni montée de tension, ni voix humaine, ni souffle. La tendresse reste celle des esprits: c'est elle qui rend le chagrin possible.

### Contraste avec Hautefonte et avec Aubrune

| Levier | Aubrune | Hautefonte | Combe-Veilleuse |
|---|---|---|---|
| Sources à l'arrivée | 1 ou 2 | 6 au moins | **une seule à la fois** |
| Fond | vent, feuillage, oiseaux: -22 dB | rumeur: -25 à -17 dB | air presque vide: -34 LUFS en sortie (soit -18 dB de jeu), sous 200 Hz, brume |
| Un son isolé tous les | 10 à 30 s environ | 8 à 20 s | **20 à 45 s** |
| Musique de jour | continue, avec silences de 50 à 100 s | continue, silences de 20 à 60 s | **phrases de 20 à 40 s toutes les 2 à 4 minutes** |
| Pas | sur herbe, terre, pavé | réflexion de rue 60 ms | réverbération de 0,6 s de pierre dans la brume: on s'entend marcher |
| Parole des esprits | | | babil d'un instrument propre, sans pas, sans souffle |
| Chaleur | constante | constante | **croît** avec le village qui se rallume (section 6) |

## 2. Silence travaillé

### 2.1 Le fond: un air presque vide

- **`air-vide`** (jour) et **`air-nuit`** (nuit): vent très bas, sous 200 Hz, avec un souffle de brume à peine perceptible (voir 3), durée 40 s et 44 s (premières entre elles, pas de répétition audible), boucle sans couture. Niveau de jeu -18 dB: **-34 LUFS en sortie**, comme demandé par le dossier 10. Source: synthèse numpy (bruit rose filtré, modulation lente d'amplitude de 0,03 à 0,07 Hz). Prod: `air-vide` P0, `air-nuit` P1.
- **`ruisseau-rue`**: l'eau qui court sous la Grand-Rue, audible seulement à moins de 15 m de la rue (gain proportionnel à la distance, 0 au-delà), boucle de 30 s, -26 dB de jeu. Placé le long du ruisseau (suit la rue de loin en loin: plusieurs points de lecture le long du tracé, un seul son à la fois). P0.
- **Aucun oiseau de jour**, sauf **un corbeau (ou choucas)**, toutes les 90 s au plus, de loin, deux cris puis rien. Aucune musique de fond continue.
- **Le Cornet de jour**: le porteur du Cornet entend le vent un peu plus (+3 dB, un léger creux de résonance à 600 Hz), puisque « le Cornet capte le vent » (02, section 1, point 2). Pas de voix.

### 2.2 Les sons isolés: tirage, lieu, niveau

Le tirage est **fait par l'hôte** avec une graine (jour de jeu, créneau de 30 s) pour que les deux joueurs entendent le même volet au même instant, chacun de son point de vue: c'est le carburant du « tu as entendu ? » (P6). Règles:

1. **Un son isolé toutes les 20 à 45 s** (tirage uniforme), et **jamais deux semblables de suite**.
2. Le son est **attaché à un objet qui existe** (un volet précis, une enseigne, une corde de cloche, la citerne), choisi parmi ceux situés **entre 8 et 35 m** de l'écouteur, jamais plus près. S'il n'y en a pas, rien ne joue. L'oreille a donc toujours de quoi regarder; ce n'est pas du son désincarné.
3. **Placé** par panoramique stéréo (`equalpower`), brouillé de plus ou moins 0,15 par la brume.
4. **Niveau de sortie sous -18 LUFS momentané** (règle P2 et critère « ensemble »): les sons isolés sont réglés **de -12 à -16 dB de jeu** (soit -28 à -32 LUFS en sortie), **attaque d'au moins 30 ms au-dessus de -24 LUFS** (les attaques plus brèves restent sous -24 LUFS en sortie).
5. Ni gémissement, ni cri, ni rire isolé d'adulte, ni battement de cœur, ni nappe dissonante qui monte, ni voix chuchotée sans sens (liste du dossier 10, P2): **aucun fichier de Combe n'en contient**. Contrôle en section 9.

| Son | Attaché à | Durée | Niveau (dB) | Prio | Variations | Source | Prod |
|---|---|---|---|---|---|---|---|
| `volet` | un volet de façade, quand il « bat » | 0,8 à 1,4 s | -14 | 3 | 3 variantes, hauteur 5 % | numpy | P0 |
| `enseigne-grince` | une enseigne délavée en fer | 1,5 à 2,5 s | -15 | 3 | 2 variantes | numpy | P0 |
| `rails-glissent` | rail qui se tasse sur le ballast, sans train (01, l.21): un frottement court de fer, une note aiguë qui s'éteint | 2 s | -15 | 3 | 2 variantes | numpy | P0 |
| `corbeau` | de loin, sur un toit crevé | 1,5 s | -15 | 3 | 2 variantes | numpy (repli: Suno, section 8) | P0 |
| `goutte-citerne` | la citerne du château d'eau (T3) | 1,2 s, résonance de 3 s | -16 | 3 | 3 variantes, hauteur 4 % | numpy | P1 |
| `corde-cloche` | une corde qui frotte contre la cloche | 2 s | -15 | 3 | 2 variantes | numpy | P1 |
| `grelot-lointain` | une chèvre perdue au-dessus du village, très loin | 2 s | -18 | 3 | 2 variantes | numpy | P1 |
| `porte-remise` | la porte d'une remise qui se referme doucement | 1,5 s | -14 | 3 | 2 variantes | numpy | P1 |
| `tuile-glisse` | une tuile d'ardoise qui glisse puis se pose | 1,8 s | -15 | 3 | 2 variantes | numpy | P1 |
| `mouche-vitre` | une mouche contre une vitre, dans une pièce vide visitée | 3 s | -20 | 3 | 1 | numpy | P1 |
| `pendule-arretee` | dans une pièce vide: **un seul** tic mécanique, au passage de la porte, puis rien | 0,3 s | -18 | 3 | 1 | numpy | P1 |
| `chouette` | la nuit, **lointaine seulement** (la chouette hulotte, deux notes graves de loin) | 2 s | -18 | 3 | 2 variantes | numpy | P1 |
| `balancoire` | le grincement long d'une balançoire qui oscille encore (P6) | 3 s | -16 | 3 | 1 | numpy | P2 |

### 2.3 Les pas, la solitude à deux

Le seul son proche et régulier est celui des joueurs. Les pas de Combe reprennent les surfaces d'Aubrune (`pas-pave`, `pas-gravier`, `pas-bois`, `pas-terre`) avec **une réverbération de 0,6 s de pierre dans la brume** (envoi de 18 %, absent à Aubrune): on s'entend marcher, et c'est ce qui rend la solitude sensible. Pas de nouveau fichier; un réglage de zone dans les données. Le `pas-gravier` du sentier et de la route est le son « pas sur gravier » demandé: pas d'écho, un peu plus lent (hauteur -5 % dans Combe). Les pas du **autre joueur** sont, comme à Aubrune, 3 dB plus bas.

**Les esprits n'ont pas de pas** (04, apparence): leur absence se remarque à peine, c'est voulu.

### 2.4 Le premier silence: 3 secondes

À l'arrivée (section 7), le fond (`air-vide`) **descend à -50 dB de jeu** pendant 3 s, puis revient en 2 s. Ce n'est **pas un silence numérique** (le joueur croirait à un bogue): il reste le souffle de la brume à -50 dB. C'est « le premier silence du jeu », que le dossier 10 demande.

## 3. La brume sonore

La brume est un **filtre commun**, réglé par heure (un fichier typé, comme la brume visuelle), qui touche tout ce qui est joué dans Combe:

- passe-bas qui descend de 12 kHz (brume nulle) à **3,2 kHz** (brume épaisse): on perd les aigus comme on perd les contours;
- envoi de réverbération court de 1,6 s, de 12 % à 28 %;
- atténuation de distance plus forte (facteur 1,6 au lieu de 1): un son à 20 m s'entend comme à 30 m;
- brouillage du panoramique de plus ou moins 0,15 au-delà de 15 m: on sait qu'un volet est « là-haut », pas où il est exactement;
- un **souffle de brume** tenu à -50 LUFS (bruit rose, bande de 400 Hz à 1,2 kHz, modulation de 0,05 Hz), qu'on entend seulement en tendant l'oreille.

Les trois premiers réglages sont en données (un tableau par heure: brume de jour, du matin, du soir, de nuit) et ne demandent aucun fichier. Le quai (T1) n'a **pas** de brume sonore: ses sons sont plus nets, comme l'image, ce qui fait de lui l'ancre chaude (P7).

## 4. Les deux regards: le Cornet et la Veilleuse

Les rôles ne sont pas symétriques à l'écoute (02, section 1).

| Situation | Qui entend quoi | Son |
|---|---|---|
| Le jour | le Cornet capte le vent (+3 dB); la Veilleuse n'a rien de particulier | filtre, pas de fichier |
| La nuit, esprit à moins de 30 m, canal `parole` | **les deux** entendent son babil | `babil-esprit` (voir 5.2) |
| La nuit, canal `chuchoté` | **seul le porteur du Cornet** | `babil-chuchote`: -8 dB, passe-bas 2,8 kHz, notes plus courtes; **se coupe en 0,5 s près de la lumière** (les chuchotements se taisent près de la Veilleuse) |
| Tendre l'oreille (Espace maintenu) | porteur du Cornet: zoom sonore | `cornet-ecoute`: le fond baisse de 6 dB, un léger creux du 800 Hz, **les voix gagnent 4 dB**, 0,4 s d'attaque; une flèche à l'écran donne la direction |
| Les deux à plus de 30 m l'un de l'autre | « Rien. Un silence qui attend. »: tout se tait | le babil d'esprits s'efface en 1 s; aucun bruit à la place |
| Le Murmure | porteur du Cornet, par étage | `murmure-<étage>`: un babil lointain et très bas, **proportionnel à la somme des bruits** du quartier (5, 4, 3, 5, 0, 0 au départ), qui baisse à chaque fenêtre rallumée |

Le Murmure est le **thermomètre sonore du village**: quand la fenêtre d'un esprit est rallumée, son babil disparaît du quartier du Cornet, et pendant ce temps le côté « vivant » (fumées, musique, lumières) monte. Tout ce qui se tait est un esprit apaisé, jamais un esprit qui a peur.

## 5. Les esprits: la peur et le chagrin, sans sursaut

### 5.0 Ce que le son fait pour la peur et le chagrin (30 décembre 2026)

Rien ici ne demande une note de musique de plus.

- **La peur, par retrait**: l'ambiance s'en va sans que rien n'arrive. Une ou deux fois par acte au plus, sinon cela s'use.
- **Le bruit qu'on attend et qui ne vient pas**: une nuit, le roulement de 5 h 12 manque; une porte qu'on ouvre ne s'entend pas se refermer, ou se referme 2 s trop tard.
- **Le chagrin, par ce qui ne répond plus**: une réplique sans babil au nom d'un mort; un babil qui s'arrête au milieu d'un mot; après l'acte 5, l'instrument de qui est parti manque à sa fenêtre.
- **Le coup de sifflet de Théophile** ne s'entend sous aucune forme avant le vrai (05, A5.5).
- **Deux joueurs, une pièce, souvent sans casque**: ce que l'un entend, l'autre l'entend aussi. Donc aucun secret porté par le seul son, aucune direction gauche ou droite utile, aucun silence sur une seule machine. Le chuchotement du Cornet dit seulement « on te parle »: le secret est dans son bandeau, et c'est le joueur qui le répète.
- **État du moteur**: un silence de l'ambiance se déclare par scène et l'hôte l'annonce aux deux machines (`games/la-petite-ligne-2/src/audio/README.md`, « donner son ambiance à un lieu »). Les couches se taisent ensemble, pas encore une par une. La brume sonore, la réverbération et le babil coupé ne sont pas faits.
- **Aujourd'hui, Combe est muette**: elle ne déclare aucune couche tant que ses fichiers n'existent pas (budget: question 79 au client).


### 5.1 La liste d'interdits (mesurable)

Gardée entière le 30 décembre 2026: elle interdit le sursaut et les effets faciles, pas la peur. Aucun fichier lié à un esprit, à une veillée ou à la nuit de Combe n'utilise:
1. **de voix humaine**, enregistrée ou synthétisée par formants (voix, souffle, chuchotement, rire d'adulte);
2. **un son inversé** (reverse), un pitch descendant de plus d'une quarte, un détuné de plus de 8 cents sur une note tenue;
3. **un trémolo ou un vibrato rapide** (au-dessus de 5 Hz) ou un battement de cœur, d'horloge ou de pas qui accélère;
4. **un intervalle de seconde mineure ou de triton** sonnant en même temps (le jeu de notes reste les sept de sol majeur, donc aucun triton harmonique avec fa dièse sur do); aucun cluster;
5. **une montée d'amplitude de plus de 6 dB en moins de 4 s**, sauf `veilleuse-col-allumee` (section 6, montée de 8 dB sur 6 s, vers la chaleur);
6. **de l'énergie sous 40 Hz** au-dessus de -50 dB (pas d'infrason: la peur vient de l'histoire, pas du corps);
7. **une attaque brusque** (sous 30 ms) au-dessus de -24 LUFS en sortie;
8. **une réverbération de plus de 3 s** sur un esprit (un écho de chapelle est un effet facile, et il brouille les mots).

### 5.2 Ce qu'est un esprit à l'écoute

- **Chaque esprit est un instrument** (04: classe de babil plus instrument propre; ex. cor de montagne pour le chef de gare, clarinette basse pour Oscar, tuba bouncy pour Zénaïde). Ses mots sont les notes du babil d'Aubrune, **mêmes tonalités** (sept notes de sol majeur), un peu plus lentes, avec l'envoi de réverbération court du lieu (0,6 s).
- **Apparaître**: quand la lanterne révèle un esprit, un seul tintement de verre doux (`esprit-revele`: deux notes, ré 6 puis sol 6, 0,9 s, en glockenspiel étouffé), -18 dB de jeu, attaque de 40 ms. C'est la cousine de `peche-touche` d'Aubrune: **une chose qui arrive, pas un danger**. Quand il s'efface, un tintement unique descendant d'une seconde (sol 6, ré 6), pas de fondu inversé.
- **Boude, mouchoir, règlement**: les gestes tendres de l'esprit fâché (04) ont chacun un petit son de bois ou de tissu, **jamais de gémissement** (`esprit-mouchoir`: un froissement et une note de clarinette qui s'arrête; `esprit-regle`: deux coups de bois sec).
- **La fenêtre d'un esprit rallumée à deux** (04 section 0): `fenetre-rallumee`: trois notes de glockenspiel qui montent (sol 5, si 5, ré 6), la quarte qui s'allume, accord de sol tenu 1 s, -12 dB: la première musique chaude de l'histoire d'un esprit.
- **Le « houuu » croissant du Soupir** (02, mini-jeu des soupirs, l. 78): le dossier écrit un « houuu » qui croît, l'un des rares sons du mini-jeu. Pour qu'il reste tendre: **une note d'ocarina ou de flûte basse (jamais une voix)**, glissando montant d'une seconde (do 4 vers mi 4) sur 2,5 s, **montée limitée à 6 dB** sur ces 2,5 s, jamais de descente grave. Prod P2; question 3.
- **Le rire d'enfant** (Titouan, chasse aux bruits, 02, 8.4): une **cellule de trois notes de marimba bouncy** (sol 4, si 4, ré 5, 0,5 s), pas un rire enregistré. L'enfant, dans le monde, est joyeux: c'est un rire en notes, jamais en souffle.

### 5.3 La foule d'esprits du 5 h 12 (acte 5)

Si le client garde l'option A (esprits visibles), la scène du 5 h 12 est une **foule d'instruments qui joue ensemble**: elle fait le pont avec Aubrune en reprenant le **motif du quai** (ré, sol, si, la, sol) en choral, comme l'air `air-sonnerie-de-5h12` de la collection d'Aubrune (« hymne de la ligne », harmonium, cor, chœur, cloche, sifflet lointain). Recommandation: **réutiliser cet air** à Combe pour la scène (déjà fait, déjà juste en sol, il clôt le fil rouge des trois lieux); sinon un morceau neuf, `combe-cinq-douze`, sur la même écriture. Sans esprits visibles (option C), la scène devient un **chœur de glockenspiel et de clarinettes**, sans les voix des esprits. Question 2.

## 6. La musique: rare, dépouillée, qui se réchauffe

### 6.1 Le réchauffement en quatre états

Un entier `chaleur` de 0 à 3, tiré de faits du monde déjà prévus (à nommer avec le game-designer: les noms ne sont pas encore dans les données):

| État | Quand | Ce qu'on entend |
|---|---|---|
| 0, froid | acte 1: aucun vivant installé, aucune fumée | **le piano seul**, des phrases de 20 à 40 s en mi éolien, séparées de 120 à 240 s de silence |
| 1, une braise | acte 2: premier vivant installé, première fumée | piano, plus une **contrebasse à l'archet** qui tient une note sous la phrase, de loin; silences de 90 à 180 s |
| 2, la maison | acte 3 et acte 4: au moins 4 vivants installés, ou le deuxième étage rallumé | `combe-braise` (voir ci-dessous): guitare nylon, contrebasse, clarinette; silences de 60 à 120 s |
| 3, rallumé | acte 5: la Veilleuse du col rallumée, la Grande Veillée | `combe-veillee`: **sol majeur**, accordéon, glockenspiel, le motif du quai en entier; silences de 50 à 100 s (comme Aubrune) |

Le passage d'un état à l'autre est **un fondu de 6 s** à la première occasion (jamais pendant une phrase), et **jamais de retour en arrière** (le village ne se rendort pas). **Le piano revient dans tous les états**: c'est la voix du village, qui ne disparaît pas quand les autres instruments arrivent.

### 6.2 Écriture

- **Jeu de notes**: les sept notes de sol majeur, comme tout le jeu (les jingles d'Aubrune jouent partout). La couleur froide est **mi éolien** (mi mineur naturel, le relatif de sol), la chaleur finale **sol majeur**: **le réchauffement est le même jeu de notes qui change de centre**, sans un seul accord étranger.
- **Motif de la combe**: le motif du quai d'Aubrune (ré, sol, si, la, sol) **dit un ton plus haut**, en mi mineur: mi, la, do, si, la. Il est reconnaissable sans être le même. Aux états 0 et 1 il est **incomplet**: il manque toujours la dernière note, qui ne vient qu'à l'état 3 (la, puis le sol qui repose, et le motif du quai entier, ré sol si la sol). On entend le village se rappeler.
- **Silence**: les silences sont le matériau. Une phrase de piano de 20 à 40 s = 4 à 8 notes ou groupes de notes séparés d'au moins 3 s de silence.
- **Tempo**: 50 à 66 à la noire, **rubato écrit** (les notes de piano bougent de 30 à 90 ms autour de la grille, tirage fixé dans la partition, pas aléatoire en jeu).
- **Dynamique**: tout entre pianissimo et mezzo-piano; **aucune montée**; l'instrument « tient » plus longtemps au fur et à mesure qu'on se réchauffe, mais jamais plus fort.
- **Niveaux**: -16 LUFS intégrés de fichier (comme le reste), niveau de jeu **-10 dB** aux états 0 à 2 (musique très en retrait), **-8 dB** à l'état 3; le plafond de sortie de -18 LUFS momentané n'est jamais approché. Opus mono 36 kbit/s.
- **Nuit**: **pas de musique de fond** la nuit aux états 0 et 1: seuls les esprits jouent (leur babil). À l'état 2 et 3, la nuit reçoit `combe-nuit-braise` / `combe-nuit-veillee` (versions dépouillées des mêmes tiges, sans accordéon, **niveau -2 dB**). Les silences voulus de nuit sont 90 à 170 s.
- **Aucun jingle de peur**: les jingles d'Aubrune (prise nouvelle, étape, quête terminée) jouent tels quels, ils sont tendres.

### 6.3 Les morceaux

| Morceau | État et moment | Mesure, tempo | Durée | Boucle | Centre | Instruments | Source | Prod |
|---|---|---|---|---|---|---|---|---|
| `combe-piano-1` à `-3` | états 0 à 3, jour et soir | 4/4, 50 à 60 | 20 à 40 s chacune | non (jouée une fois, fondu de 4 s) | mi éolien | piano seul (FluidR3 piano 0, une pédale écrite, toucher doux) | FluidSynth | P0 |
| `combe-piano-4` à `-6` | idem, alpha | 4/4 ou 3/4, 50 à 66 | 20 à 40 s | non | mi éolien, la dorien | piano seul; la 6 se termine sur la note manquante du motif | FluidSynth | P1 |
| `combe-corde` | état 1 en plus du piano, jour | 4/4, 50 | 30 s | non (une note tenue par mesure) | mi éolien | contrebasse à l'archet (GM 33), très bas | FluidSynth | P1 |
| `combe-braise` | état 2, jour et soir | 4/4, 66 | 72 s (boucle), deux tiges `fond` et `air` | oui | mi éolien vers sol majeur dans les 8 dernières mesures | guitare nylon, contrebasse à l'archet, clarinette qui tient le motif en notes longues, piano seul qui répond | FluidSynth, puis **Suno voie B** (essai C1) | P1 |
| `combe-veillee` | état 3, jour et soir | 4/4, 78 | 72 s (boucle), deux tiges | oui | sol majeur | accordéon doux, guitare nylon, contrebasse pizzicato, clarinette, glockenspiel rare, brosses à peine; le motif du quai entier au milieu | FluidSynth, puis **Suno voie B** (essai C2) | P1 |
| `combe-nuit-braise`, `combe-nuit-veillee` | états 2 et 3, de nuit | idem | 64 s | oui | idem | versions dépouillées: piano et contrebasse seuls, clarinette en tierce à l'état 3 | FluidSynth | P1 |
| `combe-arrivee` | thème d'arrivée de Combe (jingle de 5,8 s, la musique attend 5 s) | 4/4, 56 | 5,8 s | non | mi éolien | piano, **la première phrase du motif de la combe, incomplète** (il manque la dernière note) | FluidSynth | P0 |
| `veilleuse-reveil` | jingle: une veilleuse de la Grand-Rue est « réveillée » (« on ne l'allume pas, on la réveille ») | 4/4, 66 | 3 s | non | sol | un souffle de clarinette, trois notes de glockenspiel qui montent (sol, si, ré), une lueur d'accord de guitare; niveau -10 | FluidSynth | P1 |
| `veilleuse-col-allumee` | la Veilleuse du col se rallume (acte 5) | 4/4, 56 | 8 s | non | sol | accord de sol qui s'ouvre sur 6 s, cloche des brumes (sol et sa tierce), glockenspiel, **montée de 8 dB, la seule du jeu**; la musique d'état 3 attend 8 s | FluidSynth plus numpy (cloche) | P1 |
| `banc-deux-places` | banc face à la combe: les deux joueurs s'assoient (10, priorité 3) | 3/4, 60 | 4 mesures (12 s) | non | sol | une phrase de piano à deux mains, **le duo** (deux voix: une pour chaque joueur, chacune avec son canal stéréo) | FluidSynth | P2 |
| `combe-fete` | la fête de Combe (jour 7) | à fixer avec la fête | 64 s | oui | sol | sol majeur, accordéon, guitare, glockenspiel; la première fête qui sonne chaude | FluidSynth | P2 |
| airs de collection | fiches « Musiques » de Combe (cahier, section 7, tableau des collections: 6 à 8 airs selon la colonne, à confirmer) | variable | 64 s | oui | sept notes | leur thème est l'histoire: **jamais Suno** | FluidSynth | P2 |

**Poids** (4,5 Ko par seconde et par tige, mono): P0 = trois phrases de piano de 30 s (0,4 Mo) plus le thème: environ 0,45 Mo. P1 = ajout de `combe-braise` et `combe-veillee` (deux tiges de 72 s chacun, 1,3 Mo), `combe-nuit-*` (0,6 Mo), phrases 4 à 6 (0,4 Mo), jingles: environ 3,0 Mo. Complet: environ 5 Mo de musique. **Même remarque que Hautefonte: le plafond de 12 Mo de musique est déjà atteint par Aubrune** (question 4 de `hautefonte/11-son.md`).

## 7. L'arrivée: les trente premières secondes

Fait suite au voyage depuis Hautefonte: le compartiment de nuit, `trajet` (rails, -16 dB) qui continue, les lumières de la ville qui disparaissent. Table à caler avec `10-ressenti-lugubre.md`, section 3. Sources simultanées: **une seule à la fois**.

| Temps | Son | Fichier | Niveau (dB) |
|---|---|---|---|
| Avant (prologue) | le roulement seul; la rumeur de Hautefonte descend jusqu'à rien en 4 s à la dernière image | `trajet` | -16 |
| 0 à 4 s | le roulement ralentit; freins doux; **un seul** coup de sifflet, court (sol 6, 0,5 s) | `autorail-freins-doux`, `sifflet-court` | -12, -10 |
| 4 à 9 s | portière, **pas de deux personnes sur le quai** (`pas-pave` avec réverbération de pierre), la réplique du Contrôleur au babil de cor | `portiere`, `pas-pave`, `babil` | -10, -9 |
| 9 à 15 s | l'autorail repart, vide, au-delà du heurtoir et s'éloigne dans la brume en remontant vers le col; son roulement se fond dans le vent; **puis 3 s de silence** (le fond tombe à -50 dB, section 2.4) | `autorail-part` | -14 |
| 15 à 20 s | la brume se lève de deux crans pendant le travelling V4a puis V4b (10 section 3; le passe-bas passe de 3,2 kHz à 5 kHz en 5 s); le ruisseau sous la rue; un volet bat deux fois, très loin en haut; la **vapeur du samovar**, seule source de chaleur | `air-vide`, `ruisseau-rue`, `volet`, `vapeur-samovar` | -18, -26, -15, -28 |
| 20 à 30 s | les pas des joueurs, qui résonnent; **un corbeau, une fois**; le zoom revient | `pas-pave`, `corbeau` | -9, -15 |

Chaque son est choisi pour ne **jamais** dépasser -18 LUFS en sortie hors geste. `vapeur-samovar`: un sifflement très doux de bouilloire (bande de 3 à 5 kHz) et une bulle, boucle de 12 s, rayon de 10 m, placé sur le quai: c'est **le premier signe de vie**, un son plus net que tout le fond parce que le quai a sa propre netteté (P7). P0.

La musique de ces 30 s: aucune; `combe-arrivee` est jouée à 18 s, quand la main est rendue au joueur, **à -10 dB**, pour que la première phrase du motif incomplet soit la première chose qu'on retienne.

## 8. Autres sons de Combe

| Événement | Son | Durée | Boucle | Niveau (dB) | Prio | Source | Prod |
|---|---|---|---|---|---|---|---|
| quai: samovar | `vapeur-samovar` | 12 s | oui | -28 | 3 | numpy | P0 |
| quai: lanternes | `lanterne-grince`: la potence qui bouge, la flamme qui bruit à peine | 8 s | oui | -30 | 3 | numpy | P0 |
| wagon (intérieur) | `wagon`: poêle (craquements de bois, souffle), théière qui frémit, **le fond du dehors est coupé** (la vignette tombe à 25 % et le son aussi: c'est la seule pièce d'Aubrune de Combe) | 30 s | oui | -22 | 3 | numpy | P1 |
| maison vide | `interieur-vide`: un grain de silence (-50 dB), une planche qui travaille, le filtre de pièce vide | 30 s | oui | -30 | 3 | numpy | P1 |
| ouvrir une porte condamnée, fouiller une ruine | `porte-ruine`: bois gonflé, gond | 1,2 s | non | -12 | 2 | numpy | P1 |
| traces (P5): objet de mémoire ramassé | `memoire-ramasse`: une note de verre et un froissement | 1 s | non | -12 | 2 | numpy | P1 |
| lanterne qui révèle | `esprit-revele`, `esprit-efface` | 0,9 s | non | -18 | 2 | FluidSynth | P1 |
| tendre l'oreille | `cornet-ecoute` (filtre, plus `cornet-souffle`: un souffle de laiton très bas) | boucle 6 s | oui | -30 | 3 | numpy | P1 |
| chasse aux bruits (Grand silence, 3 h à 4 h) | neuf bruits, chacun un son simple, **tendre**: pas de bois (Théophile), rire de marimba (Titouan), verre qui tinte, bouilloire, loquet, plume sur le papier, page qu'on tourne, clochette, ronflement d'une clarinette basse | 1 à 3 s chacun | non | -16 | 2 | numpy et FluidSynth | P2 |
| cloche des brumes (le Col) | `cloche-brumes`: sol et sa tierce, 6 s, de très loin | 6 s | non | -18 | 2 | numpy | P2 |
| la grande foule du 5 h 12 | `air-sonnerie-de-5h12` (Aubrune) ou `combe-cinq-douze` | 64 s | oui | -8 | 1 | déjà livré ou FluidSynth | P2 |
| variantes de saison | `air-neige` (ouate, vent plus bas, pas feutrés), `air-automne` (feuilles de tilleul), `air-grillons` (nuit d'été) | 40 s | oui | -18 | 3 | numpy | P2 |

## 9. Mesures et contrôles

Rien n'est écouté ici: tout est mesuré.
- **Sonie et crêtes**: `ebur128` de ffmpeg sur les fichiers décodés. Musique -16 LUFS intégrés, crête sous -1 dBTP. Sons courts limités par la crête, comme à Aubrune (`mesures.csv`).
- **Critères du dossier 10** appliqués à un **enregistrement de 5 minutes en sortie de jeu**, jour sans scène: sonie momentanée au plus -18 LUFS; au plus un son isolé toutes les 20 s en moyenne; aucune attaque sous 30 ms au-dessus de -24 LUFS. Mesure par script (`assets-src/son/combe-veilleuse/mesurer_calme.py`, à écrire).
- **Contrôle « aucun sursaut, aucun effet facile »** (par fichier; « aucun effet de peur » jusqu'au 30 décembre 2026): énergie sous 40 Hz sous -50 dB (spectrogramme et FFT); aucun trémolo au-dessus de 5 Hz (enveloppe d'amplitude); aucun reverse (test de symétrie temporelle de l'enveloppe: attaque plus longue que la décroissance au moins une fois sur dix des sons percussifs); montée d'amplitude (RMS sur 0,5 s) sous 6 dB en 4 s (sauf `veilleuse-col-allumee`); queue de réverbération mesurée sous 3 s sur les sons d'esprits; intervalles de la partition vérifiés par `verifier_ecriture.py` (sept notes de sol majeur seulement). **Les seuils ne bougent pas pour faire passer un fichier.**
- **Boucles**: `controler.py` (deuxièmes différences sous 0,45 fois le centile 99,5) et lecture dans Chromium à 44,1 et 48 kHz, comme au troisième lot d'Aubrune.
- **Spectrogrammes et formes d'onde** (`showspectrumpic`, `showwavespic`) de chaque son lus avec Read; une planche d'écoute M4A (extraits de 10 s) pour le client, à la façon de `ecoute/airs-aubrune.m4a`.
- **Mixage**: musique en retrait sous tout son placé (priorité 2 ou 1: musique -4 dB); jingle: musique -5 à -10 dB; `veilleuse-col-allumee`: musique coupée 8 s.

## 10. Suno: consignes prêtes et budget

### 10.1 Ce qui va par Suno, ce qui n'y va pas

Le pilote d'Aubrune a montré que Suno apporte **le grain acoustique** des instruments que la banque General MIDI joue le moins bien (accordéon, clarinette, guitare nylon). À Combe, les phrases de piano seul ne le demandent pas: **le piano de FluidR3 est le plus convaincant de la banque, et c'est un instrument de silence** (à écouter chez le client avant de décider). Les ambiances, les sons isolés, les cloches et le Cornet sont de la synthèse du studio: l'outil « sons » de Suno est limité à 17 s et sans boucle, et la brume sonore est un filtre. Donc **deux morceaux seulement** passent par Suno, tous deux en **voie B** (reprise de notre rendu), plus un repli pour le corbeau.

Rappel des leçons (voir `hautefonte/11-son.md`, section 8.1): voie B uniquement; deux clips par consigne, contrôle spectral entre 300 Hz et 3 kHz; la reprise rallonge, on coupe 64 à 72 s; téléchargements rares; aucun nom d'artiste; les sept notes de sol majeur dites dans la consigne. **S'ajoute à Combe** une raison de plus pour la voie B: la brume sonore et le silence se perdent si Suno remplit; seule la reprise garde les silences écrits.

### 10.2 Essai C1: `combe-braise` (P1)

- **Source à téléverser**: `combe-braise.wav` (72 s, tiges réunies, rendu FluidSynth).
- **Style**: `Instrumental. Sparse, tender chamber piece for an abandoned mountain village slowly coming back to life, melancholic but warm, never scary. 66 BPM, 4/4, E aeolian (E natural minor), moving to G major in the last eight bars, only the seven notes of G major, diatonic. Nylon-string guitar plucking a slow pattern, upright bass played with a bow holding long notes, soft clarinet carrying a simple melody in long notes, felt piano answering with single notes, a lot of silence between phrases. Close intimate room with a short natural reverb, very quiet dynamics, no build-up, no drums, no percussion, no intro, no ending, no fade out.`
- **À exclure**: `vocals, choir, humming, whistling, lyrics, drums, percussion, synth pad, drone, tremolo strings, horror, suspense, cinematic, epic, riser, reverse, fade out`.
- **Durée**: 72 à 135 s, deux clips, on garde 72 s.
- **Oui si**: les **silences écrits sont conservés** (pas de remplissage), aucune voix, mi mineur tenu, piano plus naturel que le rendu GM, montée nulle, l'ensemble ne sonne ni « méditation » ni « bande-son de film d'horreur » ni « publicité ». **Non** au moindre doute sur le ton: **une nappe de cordes qui monte ou un souffle grave suffit à écarter la prise** (c'est exactement ce que le client ne veut pas).

### 10.3 Essai C2: `combe-veillee` (P1, après un oui sur C1)

- **Source**: `combe-veillee.wav` (72 s).
- **Style**: `Instrumental. Hopeful, tender folk chamber piece, like a lamp being lit window by window in a village that is waking up, warm and calm. 78 BPM, 4/4, G major, only the seven notes of G major, diatonic. Soft accordion, nylon-string guitar, plucked upright bass, clarinet carrying the melody, felt piano, a few glockenspiel notes, brushes barely touching the snare. Close warm room, natural dynamics, steady energy, no build-up, no intro, no ending, no fade out.`
- **À exclure**: `vocals, choir, humming, whistling, lyrics, electronic drums, synth, orchestra, string swell, epic, cinematic, uplifting build, fade out`.
- **Critères**: comme C1, et **même famille de timbres que C1** (le fondu de 6 s entre états 2 et 3 doit rester continu). Le motif du quai (ré, sol, si, la, sol) doit être **audible en entier au milieu**: sinon la raison d'être de l'état 3 disparaît, non.

### 10.4 Repli: le corbeau (outil « sons », 17 s)

À ne lancer que si la synthèse numpy du corbeau ne passe pas l'écoute (un cri d'oiseau synthétisé est vite faux, voir les oiseaux du `jour` d'Aubrune jugés pauvres).
- **Consigne**: `Sound effect, no music. A single crow (or jackdaw) calling twice from far away across a misty mountain valley, then silence. Natural outdoor reverb, distant, no other birds, no wind gusts, no voices, no music. Six seconds.` Deux clips, un téléchargement; on garde un des deux cris, normalisé comme `corbeau` (crête sous -1,2 dBFS).
- **Critère**: un seul oiseau, aucune voix, fin nette dans le silence.

### 10.5 Budget estimé (Combe)

Même hypothèse que pour Hautefonte: environ 6 crédits par consigne de deux clips, **12 par prudence**, à relever au premier lancer.

| Étape | Consignes | Crédits (au pire) | Téléchargements | Quand |
|---|---|---|---|---|
| C1 `combe-braise` | 2 | 24 | 1 | P1 (alpha), si l'écoute du piano seul valide la direction |
| C2 `combe-veillee` | 2 | 24 | 1 | P1, après un oui sur C1 |
| Corbeau (repli) | 1 | 12 | 1 | seulement si la synthèse échoue |
| **Total Combe** | **5 au plus** | **60 au plus** | **2 prévus, 3 au plus** | |

**Aucun Suno pour le prototype de Combe** (P0: piano FluidSynth, sons synthétisés). Cumul Hautefonte (3 à 4 téléchargements) plus Combe (2 à 3): **5 à 7 sur 27**, dont 2 seulement pour les prototypes (H1 et H2 d'Hautefonte). Le pilote d'Aubrune en réserve 11 au plus.

## 11. À tester chez le client (par ordre de priorité)

1. **Le premier silence** (3 s, section 2.4): sent-on la brume, ou croit-on à un bogue ?
2. **Les 30 premières secondes** (section 7): le corbeau, le volet et le ruisseau sont-ils assez rares pour « porter » ?
3. **Le piano de la combe** (phrases de 30 s, silences de 2 à 4 minutes): triste mais pas pesant ? trop long le silence ?
4. **La nuit**: le babil d'esprit, le tintement d'apparition: tendre ou troublant ?
5. **Le Cornet**: tendre l'oreille, le chuchotement qui se coupe près de la lumière: lisible ?
6. **Le passage de l'état 1 à 2 à 3**: sent-on le village se réchauffer sans avoir lu quoi que ce soit ?
7. **La reprise du motif du quai** à l'état 3 (et au 5 h 12): émotion ou répétition ?

## 12. Questions pour le manager

1. **Faits de monde pour `chaleur`**: les quatre états de la section 6 doivent venir de faits existants (vivants installés, étage rallumé, Veilleuse du col). Recommandation: demander au game-designer de nommer ces trois faits dans les données du lieu avant l'alpha.
2. **Foule du 5 h 12** (5.3): réutiliser `air-sonnerie-de-5h12` d'Aubrune ou composer `combe-cinq-douze` ? Recommandation: **réutiliser**, le motif du quai fait le lien du fil rouge, et c'est le meilleur moment du jeu pour le revoir.
3. **Le « houuu » du mini-jeu des Soupirs** (02, l. 78): il demande un son qui croît. Recommandation: une flûte basse ou un ocarina en glissando montant, 6 dB sur 2,5 s, **jamais une voix**; à confirmer avec le game-designer s'il faut un son plus bref.
4. **Plafond de poids** par lieu (voir `hautefonte/11-son.md`, question 1): recommandation 10 Mo de musique et 6 Mo d'ambiances et d'effets pour chaque lieu; Combe n'en demande que 5 plus 2 environ.
5. **Tirage des sons isolés par l'hôte** (2.2): une graine partagée et un événement `isolated_sound` envoyé aux deux machines est la brique la plus simple; sinon chaque joueur tire de son côté et le « tu as entendu ? » disparaît. Recommandation: la graine partagée, une petite brique de simulation (pas de réseau supplémentaire: la graine est le jour et l'heure de jeu).
