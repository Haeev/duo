# Hautefonte: la vie quotidienne

Auteur: game-designer, 2026-12-04. Ce qu'on fait entre deux étapes d'histoire: petits métiers, fêtes, collections, cuisine, boutiques, lettres, saisons. Toutes les valeurs sont des valeurs de départ, réglables, rangées dans des fichiers de configuration au moment du développement (cahier, principe général). Les ordres de grandeur d'argent respectent `cahier-des-charges.md` 4.6 et `economie-aubrune.md` (un œuf 0,60 à 1,40 €, un sac 35 à 250 €, un outil fin 120 €).

## 1. Activités et petits métiers

Règles communes (cahier 4.7): une touche; une prise nouvelle est fêtée; une prise connue va vite; rien ne bloque plus de 1,5 s; chaque activité s'adapte au lieu.

| Activité | Où et quand | S'ouvre quand | Règles en bref | Ce que fait chacun | Gain |
|---|---|---|---|---|---|
| **Midi pile** (service du midi) | brasserie, 12 h à 14 h; soir 19 h à 21 h en semaine | étape `visa-brasserie`, puis jeu libre | fichier 02, section 3 | salle et cuisine | 6 à 14 € par service pour un duo |
| **La Tournée** (lâcher de journaux), **mécanique à repenser** | garage des triporteurs de l'imprimerie des Quais, 6 h à 8 h (créneau unique) | fin de l'étape `tournee`; en attendant, l'étape se joue en variante scène | fichier 02, section 8 (vues et cibles à reprendre avant tout prototype) | pilote et lanceur | 5 à 9 € (valeur de départ, à confirmer avec la mécanique repensée); parcours de 395 m du garage à la boîte jaune de la place de la Gare, tenable seulement en triporteur (à trois fois la marche: 42 minutes de jeu; à pied, 2 h 06) |
| **Course de triporteurs** | Circuit des Tanneurs, samedi 16 h (et entraînement libre) | s'ouvre quand la Tournée repensée est livrée (fichier 02, section 8); en attendant, pas de course | un tour de 274 m (circuit des Tanneurs, plan), trois tours; l'un pédale en alternant Q et D en rythme (Maj pour le sprint), l'autre dirige (Q, D), freine (S) et sonne (Espace); contre le temps de Clovis | pédale et guide | 4 à 12 € selon le temps, un fanion |
| **Tir à la ficelle** | esplanade de la foire, 14 h à 22 h | `visas-complets` (les fêtes sont alors annoncées) | une baraque de lots suspendus à des ficelles: on tire avec une arbalète à bouchon pour couper la bonne ficelle; trois manches de six bouchons; **à deux**: l'un tire, l'autre manœuvre le tourniquet qui présente les lots (Z, S) et souffle la bonne ficelle | tireur et tourniquet | 1 € la partie; lots: fanions, badges, entrées de collection de cartes postales |
| **Pêche du canal et du port** | canal (écluse, pont tournant), port; la nuit surtout pour le sandre et le silure | dès l'arrivée (la canne d'Aubrune suffit) | mini-jeu d'Aubrune (`peche.md`): ombres, ferrage, tension. **À deux**: l'autre tend l'épuisette (prise de qualité supérieure) | chacun sa ligne | table 3.1 |
| **Chine aux Puces** | cour des Anciens Abattoirs, dimanche 8 h à 18 h; brocante en semaine | dès l'arrivée | fouilles sans pelle: on feuillette des caisses (même mini-jeu que les fouilles, sans la bêche); on trouve des objets de la collection des trouvailles; chaque caisse se renouvelle chaque dimanche | l'un feuillette, l'autre regarde la liste de Marcel (il sait ce qui manque) | trouvailles, 1 à 9 € |
| **Photo de rue** | partout; 12 cartes postales | dès l'arrivée | cadrer un sujet à la bonne heure, à la bonne météo | l'un cadre, l'autre guette le bon moment | 1,20 € la carte au kiosque |
| **Cabaret** | Moineau Gris, mardi à samedi 20 h à 1 h | après `ecriture-de-nuit` (lettre de Solange) | un set: 3 airs à deux instruments; l'ardoise de Zita donne les airs demandés par la salle; applaudissements mesurés | deux instruments | 12 € le set (duo) |
| **Bains** | Bains du Port | dès l'arrivée | hygiène à 100 en 3 s; **bain tonique** 1,50 €: plus **Soigné 1,3** jusqu'à ce que la jauge repasse sous 50 | | 0,80 € la douche, 1,50 € le bain |
| **Jardinières du balcon** | appartement | dès l'appartement | 4 cases; capucine 3 jours, géranium 4, pensée 2, basilic 3, ciboulette 2, fraisier 6; rien ne meurt; la pluie arrose | | graines 1 à 3 € au parc |
| **Papillons du parc** | parc de la Colline | dès l'arrivée | approche lente, coup de filet; six espèces; les pigeons bagués se **photographient** (ne s'attrapent pas) | | 1,50 à 6 € chez Cyprien |
| **Tramway** | partout | la Ceinture (0,50 €) dès `kiosque`; la Rapide et la gratuité dès `visas-complets` | rendez-vous et filatures (02, section 4); carnet des records d'Isma (chaque trajet sans attente) | | collection de tickets (3.8) |
| **La Vitrine** | commerces en déclin (Bazar) | étape `visa-bazar` | fichier 02, section 5 | accueil et réserve | part des ventes (environ 20 € pour 6 minutes) |

**Pourquoi un tarif modeste.** À Hautefonte, on gagne surtout en **variété**: un petit métier de duo rapporte de 6 à 20 € pour 4 à 6 minutes (Midi pile 10 € en 4,2 minutes en moyenne, la Vitrine 20 € en 6 minutes), soit 2,4 à 3,3 € la minute pour le duo; la pêche garde le plafond le plus haut (jusqu'à 70 € par joueur et par jour au poissonnier). Les petits métiers donnent surtout des objets uniques, des recettes, des amitiés.

## 2. Les quatre fêtes (dimanche 14 de chaque saison)

**Calendrier.** Une année de 56 jours. Le jour 1 est un lundi (comme à Aubrune). Les fêtes de Hautefonte tombent le **dimanche 14 de chaque saison**: jours 14, 28, 42, 56 de l'an 1, de 10 h à 22 h (le Bal des quais et les Vitrines jusqu'à 2 h). Raison: Aubrune a ses fêtes le samedi 13 (jour du train); Hautefonte a les siennes le dimanche 14, jour où les commerces ferment et où la ville sort; un duo peut enchaîner la fête d'Aubrune du samedi soir et la fête de Hautefonte du dimanche (le train est gratuit, 2 h). Les commerces sont fermés (`closes: shops`), sauf la brasserie, la friterie et les halles du matin.

**Rien à rater**: toutes reviennent chaque année; aucune étape de l'histoire ne cite une fête. Chaque fête a une **suite de fête** (une étape d'ouverture, une activité, une décision à deux qui devient tradition, une clôture) et des **dialogues de bourg** en tournante (trois répliques par habitant, une sur « ta moitié »), comme à Aubrune (`ecriture-fetes.md` 1).

### 2.1 La Grande braderie (printemps, jour 14; Arcades)

La ville vide ses greniers. Chaque commerçant sort sa table sur les arcades, les Puces envahissent la place, les prix s'écrivent à la craie. Les gardes tiennent le **stand du Bazar** (ou celui de Galtier si le Bazar n'est pas relancé).

| Moment | Ce qui se passe | Mini-jeu et rôles |
|---|---|---|
| 10 h, ouverture | scène `la-craie-et-la-foule`: Odile et Philibert tracent la première étiquette; Isma lit l'horaire des trams de la journée | l'un tient la craie, l'autre le seau et le chiffon |
| 10 h à 17 h | **La Vitrine en mode braderie**: trois coups de feu, plus de passants (60 à 120), des envies plus pressées | accueil et réserve |
| 12 h | **La Criée**: chaque commerçant crie son lot; les gardes doivent répondre à la bonne voix (Q et D choisissent entre deux annonces, Espace pour crier) | l'un répond à la rue de gauche, l'autre à celle de droite |
| Décision (Nanou) | **le premier client de la braderie**: la doyenne (Éléonore) ou un enfant (Isma) | à deux |
| 17 h à 22 h, clôture | scène `les-etiquettes-tombent`: on rend les articles invendus aux grands-mères du quartier | chacun une rue |

- **Chaque année**: une étiquette « prix d'ami » (offre une remise de 10 % chez le Bazar pendant un jour) et un lot de vieilles pièces des Puces.
- **La première fois**: la recette du **gratin du primeur** (Raymonde) et un sac de toile de la braderie (Galtier ne veut pas le reprendre).
- **Dialogues d'ambiance** (tournante, une ligne):
  - ODILE: Papa disait: une braderie, c'est quand on s'aperçoit que tout a un prix, sauf le tapis du fond.
  - HORTENSE: Ma chère, c'est divin. Tout est à moitié prix, et mes clients ne regardent que le quart.
  - LÉONCE: Ça sort ! Ça sort ! Les crêpes aussi, mais c'est un peu cher, tout à l'heure.
  - NANOU: Hein ? Cinq euros pour un chapeau ? Ce n'est pas un chapeau, c'est une idée.
  - MARCEL: Chaque objet de cette table a une histoire. Je peux vous en inventer une. C'est compris dans le prix.
  - ISMA: En fait, la braderie finit à 17 h 02, pas 17 h. Je le sais, je l'ai lu à l'envers.
  - RAYMONDE: Ma petite, un fromage en braderie, c'est un fromage qui se sent humilié. Prends-le avec respect.
  - AUBIER: Procès-verbal: cinq bagarres de chiffonniers, trois mariages, zéro vol. Je note « excellent ».

### 2.2 Le Bal des quais (été, jour 28; Quais)

Sur l'esplanade des péniches, des lampions, des tables, un orchestre. Les gardes jouent, dansent, mangent la friture du canal. Le bal dure de 10 h (déjeuner) à 2 h.

| Moment | Ce qui se passe | Mini-jeu et rôles |
|---|---|---|
| 10 h, ouverture | scène `les-lampions`: on accroche les lampions de la péniche à la tour de l'écluse | l'un tient l'échelle, l'autre accroche (sans voir l'écluse) |
| Après-midi | **Tir à la ficelle de la fête**: tournoi par équipes (les gardes contre Clovis et Isma) | tireur et tourniquet |
| 18 h | **Friture du canal**: Thuy sert la grande friture; **repas spécial** si on l'a préparé à deux (voir 5.1) | cuisine à deux |
| Décision (Zita) | **la première danse**: Zita et Lazare, ou « les gardes »: le bal s'ouvre sur un air choisi (valse, polka, ou « La Dernière » si la suite 4 est faite) | à deux |
| 20 h à 2 h, clôture | **Le Bal**: musique à deux (un air de bal avec orchestre), puis danse des habitants; si Marius est invité (suite 5), il joue le dernier air | deux instruments, puis une valse (Q et D alternés) |

- **Chaque année**: un lampion à la maison (décor, s'allume la nuit), 2 tickets de bal.
- **La première fois**: la tenue **« tenue de bal »**, l'air « Chanson du pont tournant » (collection musiques), 10 €.
- **Dialogues d'ambiance:**
  - ZITA: Mes chéris ! Un bal, c'est un cabaret qui a pris l'air. On s'y trompe en public. Allez, tournez !
  - LAZARE: Trop vite. Non, pas vous: ce qui est derrière vous. L'ombre danse à contretemps.
  - THUY: Quatre euros. Sans sauce. Ce soir, la sauce est à la maison. Je vous l'offre.
  - ÉLOI: L'écluse monte. Le bal aussi. Aucun des deux ne sait où il va.
  - PHILIBERT: Lumière ! Sur les lampions ! Plus bas ! Vous êtes en lumière, mesdames, c'est un cadeau.
  - JO: Ding ! Dernière rame à 23 h ! Après, c'est à pied. Ou à valse. Ding !
  - MAMADOU: Pas de course au bord du canal ! ... Pardon. Une valse, vous dites ? Je danse très mal, mais avec sérieux.
  - COLOMBE: Mesdames, messieurs, bonsoir. Je vous parle du bal. Je suis en retard, je danse.

### 2.3 Le Salon de la radio (automne, jour 42; Hauteurs)

La radio ouvre ses studios. Dans la tour, des stands: bruiteurs, comédiens, dessinateurs de la Gazette. Les gardes sont « les voix de la ville ».

| Moment | Ce qui se passe | Mini-jeu et rôles |
|---|---|---|
| 10 h, ouverture | scène `la-visite-de-la-tour`: Colombe fait visiter, la tour chante un peu | l'un guide, l'autre écoute le vent |
| Journée | **Le Poste en direct**: émission publique de 5 minutes avec cartes d'intrigue; le public (les habitants) réagit | micro et régie |
| 14 h | **Le jeu radiophonique**: questions sur les habitants et les fêtes (Q, S, D pour répondre); les deux répondent à des questions différentes | deux séries de questions |
| Décision (Colombe) | **la voix qui ouvre le Salon chaque année**: Colombe ou un auditeur (vous) | à deux |
| 17 h à 22 h, clôture | scène `l-heure-du-feuilleton`: si le feuilleton est fini, le Salon écoute son dernier épisode une fois par an | l'un lit, l'autre bruite |

- **Chaque année**: un disque du Salon (collection musiques; une version différente), une plume de radio (tenue).
- **La première fois**: la recette des **sablés du feuilleton** (Colombe), le disque « Valse du Salon ».
- **Dialogues d'ambiance:**
  - COLOMBE: Mesdames, messieurs, bienvenue dans la tour. Parlez bas: elle écoute.
  - HECTOR: DERNIÈRE MINUTE: la radio reçoit la presse. Titre suivant.
  - ÉDOUARD (s'il est là): Je ne suis pas là. Je suis une voix qui passe. Bonne soirée.
  - NANOU: Hein ? Ça parle trop fort ou ça parle trop bas ? Les deux.
  - ISMA: En fait, la tour fait quarante-trois mètres. Elle chante en ré quand il y a du vent d'est.
  - LAZARE: Ce n'est pas un orchestre, c'est un bruit de coulisses. Je les aime tous.
  - ÉLÉONORE: Je dors. Je n'écoute pas moins. La radio est bien faite pour ça.
  - CYPRIEN: Les pigeons n'aiment pas la radio. Ils préfèrent les rumeurs.

### 2.4 Les Vitrines de fin d'année (hiver, jour 56; toute la ville)

Dernier jour de l'année: la ville allume ses vitrines. Concours des plus belles, balade à pied, **Tram des Lumières**, et à minuit un toast au belvédère des Hauteurs, au son du carillon de la tour de l'Horloge (qu'on entend sans la voir en entier). De 10 h à 2 h.

| Moment | Ce qui se passe | Mini-jeu et rôles |
|---|---|---|
| 10 h, ouverture | scène `la-tour-s-allume`: Valcourt allume la tour de l'Horloge depuis la cabine, les douze horloges sonnent à l'unisson | l'un tient la manivelle, l'autre voit l'horloge |
| Journée | **Concours des vitrines**: les gardes décorent la vitrine d'un commerce (celui qu'ils ont relancé, ou le Bazar à défaut), jugée par trois passants | La Vitrine en mode concours |
| 17 h | **Le Tram des Lumières**: Jo emmène les deux joueurs avec les habitants dans un tram illuminé; chaque arrêt, un tableau vivant (le tour de la Ceinture se joue en scène de voyage sautable: 40 minutes de jeu, 84 s réelles; sauter raccourcit la scène, l'heure ne change pas) | l'un regarde à gauche, l'autre à droite; ils se disent ce qu'ils voient |
| Décision (Valcourt) | **la devise de la Compagnie sous la tour**: « À l'heure, ou presque. » ou « On a de la place. » (la même devise qu'à Aubrune a un cousin ici) | à deux |
| 22 h à 2 h, clôture | scène `le-toast-de-minuit`: on prend la Ceinture de 22 h 00 à la Gare; au belvédère (à 143 m de l'arrêt « Hauteurs », 1 min 35 s réelles, 46 minutes de jeu), on trinque au premier coup du carillon de la tour de l'Horloge; à l'heure qui sonne, on lance des lumignons; la dernière rame est passée, on dort au studio de la radio (retour de nuit) | l'un lève le verre, l'autre tient le lumignon |

- **Chaque année**: une guirlande de lumignons (décor), un gâteau de la nouvelle année (Hortense), un billet de quai poinçonné (échangeable à Aubrune contre un souvenir).
- **La première fois**: la recette du **chocolat de Hortense**, une écharpe de lumières (tenue).
- **Dialogues d'ambiance:**
  - VALCOURT: M'enfin, pour être tout à fait transparent, la ville est belle. Je ne dis jamais ça. Notez-le.
  - HORTENSE: Divin ! Absolument divin ! Ma vitrine a gagné. Non, celle d'Odile. Non, les deux. Divin !
  - ODILE: Papa disait: une vitrine est une promesse. Cette année, je la tiens à deux.
  - JO: Ding ! Ce soir, je roule jusqu'à la dernière rame. C'est la plus belle soirée pour rouler.
  - ÉLÉONORE: Une année de plus. Je les compte en vitrines, c'est plus doux.
  - CORBIÈRE: Excusez-moi. Je voudrais vous dire merci. Je n'ai pas de formule. La fête est la mienne.
  - CLOVIS: Le dernier lâcher de l'année ! Vingt-quatre adresses ! Le douzième journal est pour vous.
  - ISMA: En fait, minuit, c'est une heure comme les autres. Mais on y fait plus attention. Je note.

### 2.5 Replis et nouveauté de l'an 2

Une fête ne dépend jamais d'une mécanique que les joueurs n'ont pas ouverte (Vitrine, Poste) ou qu'ils n'aiment pas: chaque fête a un repli sans rythme ni minuterie, et une nouveauté qui l'attend la deuxième année.

| Fête | Repli si la Vitrine ou le Poste manquent | Nouveauté de l'an 2 |
|---|---|---|
| Grande braderie | **Le stand à deux**: l'un aligne les articles sur la table, l'autre écrit les prix à la craie et rend la monnaie, sans clients pressés; mêmes récompenses | une table des enfants (jouets d'occasion à 0,50 €) et une nouvelle étiquette « prix d'ami » |
| Bal des quais | pas de repli: la friture, la danse et la musique n'utilisent ni la Vitrine ni le Poste | un air de bal choisi par la salle (la Marche de la Ceinture) |
| Salon de la radio | **Le Poste en direct** devient une visite guidée de la tour (scène); le jeu radiophonique reste sans minuterie: on répond quand on veut, chacun à ses questions | une voix invitée à l'ouverture (Édouard, s'il a rencontré Édith) et une troisième série de questions |
| Vitrines de fin d'année | **Concours sans clients**: à deux, on pose six articles dans une vitrine (l'un choisit, l'autre place), jugés sur l'harmonie par trois passants | un thème imposé par les juges (« la lumière », « le bleu ») |

## 3. Collections propres à la ville

Communes aux deux joueurs, dans le carnet seulement (R55). Chaque entrée porte **heure, météo, saison, lieu** (cahier 4.3). Une collection complète donne un **meuble trophée** unique par collection.

### 3.1 Poissons du canal et du port (10)

| # | Poisson | Saison | Heure | Météo | Lieu | Prix au poissonnier |
|---|---|---|---|---|---|---|
| 1 | Gardon | toute l'année | toute | toute | canal | 2,40 € |
| 2 | Ablette | printemps, été | jour | beau | canal | 2,10 € |
| 3 | Brème | toute l'année | soir, nuit | toute | canal | 4,20 € |
| 4 | Carpe miroir | été, automne | 5 h à 9 h | couvert, brume | canal | 7,50 € |
| 5 | Tanche | printemps | aube, soir | toute | écluse | 6,30 € |
| 6 | Perche du port | toute sauf été | jour | pluie, couvert | port | 5,40 € |
| 7 | Sandre | automne, hiver | nuit | toute | port | 9,80 € |
| 8 | Anguille | automne | nuit | pluie | port | 8,30 € |
| 9 | Brochet du canal | hiver | jour | brume, neige | écluse | 13,50 € |
| 10 | Silure du port | été | nuit | pluie, orage | port | 21,00 € |

Coup de pouce (cahier 4.3): une entrée jamais prise a un poids ×4 quand ses conditions sont réunies. Trophée: l'aquarium du Terminus.

### 3.2 Papillons du parc (6; peu d'insectes à Hautefonte)

Citron (printemps, été; jour; beau), Paon-du-jour (été; jour; beau), Tircis (printemps à automne; couvert), Azuré (été; midi; beau), Machaon (été; jour; beau; rare), Vulcain (automne; jour; couvert ou beau). Prix chez Cyprien: 1,50 à 6,00 €. Trophée: la vitrine à papillons.

### 3.3 Trouvailles des Puces (10)

Bouton d'uniforme (1,20 €), Dé à coudre argenté (2,00 €), Ticket de 1951 (2,50 €), Jeton de cabaret (1,50 €), Clé de consigne (3,00 €), Médaille de la Compagnie (4,00 €), Montre à gousset arrêtée (5,00 €), Lanterne de poche (6,00 €), Boîte à musique cassée (8,00 €), Plaque émaillée « Voie 9 bis » (9,00 €). Trouvées dans les caisses des Puces (dimanche) ou à la brocante (mardi à samedi); les jours de pluie, la chance de trouver une entrée rare est ×1,5 (peu de monde). Trophée: la vitrine des trouvailles. Prix chez Marcel.

### 3.4 Fleurs de jardinières (6)

Capucine (été), Géranium (printemps, été), Pensée (hiver, printemps), Œillet d'Inde (automne), Lavande (été), Pivoine (printemps; la fleur d'Odile). Cueillies au jardin des simples (parc) ou cultivées sur le balcon. Prix: 0,50 à 1,00 € chez Odile et Hortense. Trophée: le bouquet du balcon.

### 3.5 Recettes (14)

| # | Recette | Source | Comment on l'obtient | Poste | Remarque |
|---|---|---|---|---|---|
| 1 | Sandre meunière | Léonce (visa) | étape `visa-brasserie`, au moins 6 clients servis | plan, plaque | Midi pile |
| 2 | Croque du Terminus | Léonce | après le troisième service de midi en jeu libre | plaque | Midi pile |
| 3 | Soupe de poissons du port | Thuy | amitié 1 cœur, en lui apportant un poisson du port | marmite | |
| 4 | **Friture du canal** (repas spécial) | Thuy, 3 cœurs | amitié 3 cœurs (dialogue de 4.1) | friteuse et plan, à deux | **Beau parleur** (+10 % chez les commerçants) |
| 5 | Gratin du primeur | Raymonde (braderie) | première Grande braderie (2.1) | four | |
| 6 | Fromage chaud aux noix | Raymonde | amitié 2 cœurs | four | hiver (noix en bocal le reste de l'année) |
| 7 | Pissaladière de Marius | suite 5 | lettre de Marius, après la suite 5 | four | |
| 8 | Œufs en gelée du Terminus | Hippolyte | amitié 2 cœurs | plan | |
| 9 | Salade du jardin des simples | Cyprien | amitié 1 cœur, en lui rapportant un papillon | plan | |
| 10 | Tarte aux mirabelles | Hortense | invitation au salon de thé (lettre 9 de la section 6) | four | mirabelles en bocal hors été |
| 11 | Chocolat de Hortense | fête d'hiver | première fête des Vitrines (2.4) | plaque | |
| 12 | Sablés du feuilleton | Colombe (salon) | première fête du Salon (2.3) | four | |
| 13 | Galette de l'imprimerie | Hector | fin de la suite 6 | plaque | |
| 14 | Bouillon du Tram des Lumières | fête d'hiver | Jo la donne à bord du Tram des Lumières, la deuxième année (2.5) | marmite | |

Trophée: le livre de recettes du Terminus.

### 3.6 Cartes postales et photos (12)

Tour de l'Horloge (vue de scène depuis la place; jour, beau; en jeu libre on n'en cadre que le pied), Hall aux douze horloges (matin), Voie 9 bis (5 h à 6 h), Canal du pont tournant (soir), Péniche *Marguerite* (aube), Place des Arcades (pluie), Vitrine du Bazar (la nuit, éclairée), La Gantière (23 h), Belvédère (panorama, brume), Tour hertzienne (vent), Tram n° 7 Gisèle (matin), Balcon du cinquième (coucher de soleil). Chaque carte se vend 1,20 € au kiosque; trophée: le présentoir de cartes de Nanou. **Comment on l'obtient:** par la photo de rue, une carte par sujet cadré à son heure et par sa météo; chaque carte reçoit un **tampon** d'Aubier à la clôture de sa suite (`le-carnet` de la suite 2), si elle est déjà au carnet; chaque carte prise ensuite est tamponnée quand on la montre au commissariat des Quais (8 h à 20 h) (12 tampons pour 12 cartes, collection de 02 §6).

### 3.7 Musiques (8)

Générique du feuilleton, La Dernière, trois airs de Marius, Marche de la Ceinture, Chanson du pont tournant, Valse du Salon. Trophée: le phonographe de la tour. **Comment on l'obtient:** Générique du feuilleton (fin de la suite du feuilleton), La Dernière (suite 4), les trois airs de Marius (suite 5; leurs partitions se vendent aussi chez Marcel, 3 à 8 €), Marche de la Ceinture (dixième ticket d'époque, voir 3.8), Chanson du pont tournant (première fête du Bal), Valse du Salon (première fête du Salon).

### 3.8 Tickets d'époque (10)

Remis par Isma (et glissés dans le carnet) à chaque nouveau record du carnet des records, c'est-à-dire chaque fois qu'un trajet jamais fait sans attente est accompli sur la Ceinture ou la Rapide: les dix premiers records donnent chacun un ticket d'époque (le premier est l'Indicateur de 1951; l'Indicateur de poche d'Isma n'en fait pas partie). Un ticket se rachète 2,50 € chez Marcel si on l'a en double. Le dixième ouvre la Marche de la Ceinture.

## 4. Cuisine et plats

L'appartement a une **vraie cuisine** dès le départ (cahier 4.2): plaque, four, évier, plan de travail à deux postes. Les recettes sont celles du tableau 3.5. Les gestes sont ceux de `cuisine.md`.

### 4.1 Le repas spécial: la friture du canal

**Raison.** C'est le plat du lieu (cahier 4.4): une friture de poissons du canal, croustillante, qui se partage; le **bonus exclusif** vaut pour les deux tant que la faim de chacun reste au-dessus de 50.

| Étape | Poste | Geste | Ce qu'on fait |
|---|---|---|---|
| 1 | plan | couper en rythme | vider et fariner quatre poissons (gardon et brème toute l'année, ablette au printemps et en été, à la halle au poisson) |
| 2 | friteuse | cuire (zone dorée) | chauffer l'huile jusqu'à la zone dorée |
| 3 | friteuse | tenir et retourner | plonger, retourner, retirer à l'heure |
| 4 | plan | assaisonner, dresser | sel de Thuy, citron, serviette |

Le premier qui choisit la recette prend le poste « plan »; l'autre, la friteuse; seul, on fait les deux. Le bonus **Beau parleur**: les commerçants paient 10 % de plus tant que les deux restent bien nourris. Se mange à table (les deux assis); scène de repas de 15 secondes. Recette obtenue de Thuy à **3 cœurs** (« Vous voulez la recette ? Non. Vous voulez la faire. C'est différent. »), ingrédients tous en boutique.

### 4.2 Les plats de la brasserie (service du midi)

Ardoise typique (prix de la carte, en euros): sandre meunière 6,50, croque du Terminus 4,50, soupe du jour 3,00, œufs en gelée 3,50, salade des simples 3,00, tarte aux mirabelles 3,50. À la brasserie on mange sur place (faim +50 pour 3,00) ou on emporte.

## 5. Boutiques et prix

Tous les prix sont des multiples de 0,10 € (cahier 4.6). Chaque commerçant a un **plafond de rachat par jour** et un **besoin du jour** à la craie (+50 %).

### 5.1 Grands Magasins Galtier (Hortense)

| Rayon | Articles | Prix |
|---|---|---|
| Sacs | sac de voyage (15 cases) | 250 € (reprise du sac précédent à moitié prix) |
| Outils fins | hache, bêche, arrosoir, canne, filet, marteau (fins) | 120 € chacun |
| Tenues | chemises, gilets, robes, manteaux, chapeaux | 6 à 40 € |
| Meubles, série « Lampisterie » (atelier, fonte verte; 8) | lampe d'atelier 12, étagère de fer 18, fauteuil de cuir 55, établi décoratif 40, tabouret d'atelier 14, casier à outils 30, poêle de fonte 48, horloge d'atelier 26 | 12 à 55 € |
| Meubles, série « Arcades » (pierre blonde, laiton; 8) | console 40, miroir 35, rideau 14, tapis 20, buffet 60, lustre à pampilles 45, banquette 50, paravent 38 | 14 à 60 € |
| Meubles, série « Quais » (bois flotté, cordage, laiton marin; 7) | banc de péniche 28, table de pont 44, hublot lumineux 22, bouée suspendue 10, coffre de marin 42, hamac 24, lanterne de proue 18 | 10 à 44 € |
| Meubles, série « Hauteurs » (noyer, laiton, radio; 7) | poste à lampes 60, bureau de noyer 55, lampe de bureau 20, étagère à disques 32, fauteuil d'écoute 50, rideau de studio 18, micro de décor 24 | 18 à 60 € |
| Papiers peints et sols | rouleau 6, parquet (le m²) 4 | 4 à 8 € |
| Salon de thé | thé 2,00, gâteau 3,00, chocolat 3,50 | |

Chaque meuble existe en trois couleurs (cahier 4.2, R57). Galtier **n'achète rien aux joueurs** (c'est un magasin d'achat seulement, comme le cahier le dit pour les meubles).

**Quarante-cinq meubles en six séries** (le décor est le plaisir principal de la ville, 01): Lampisterie 8 et Arcades 8 (ici), Quais 7 et Hauteurs 7 (ici), Pivoine 8 (5.2), Terminus 7 (5.7), soit 135 variantes de couleur. Chaque meuble est une fiche à copier (gabarit: nom, série, prix, trois couleurs, brique de comportement éventuelle: s'asseoir, ranger, éclairer); ajouter un meuble ne touche pas au code.

### 5.2 Bazar Pivoine (Odile)

Quincaillerie fine, jouets (canard à roulettes 3,00), rubans, parapluies, cartes postales, loupes à manche (4,00), plumes, curiosités. Série **« Pivoine »** (8 meubles: papiers fleuris 6, vitrine à gradins 48, comptoir à tiroirs 55, tapis 20, présentoir à rubans 25, guéridon 30, lampe à franges 16, fauteuil crapaud 52) à l'étage, à la fin de la suite « Au Bazar Pivoine » (3e étoile). Odile **achète** les curiosités (plumes, coquilles, fossiles): 0,80 à 4,00 €. Plafond 25 €.

### 5.3 Halles (Raymonde)

Œufs 1,40 € (les œufs d'Aubrune sont mieux payés ici qu'à Aubrune: 1,00 maximum là-bas), œufs roux 2,00, beurre 2,50, fromages 3 à 8, légumes de saison 0,60 à 1,80, pain de sucre 1,20 (pour la commande du service des haltes, section 7). **Achète**: œufs, légumes, fruits (Aubrune: pommes 0,90), au prix le plus haut de la ville. Plafond 40 €.

### 5.4 Kiosque de Nanou

Journal 0,50, ticket de tram 0,50, plan 1,00 (le premier est offert aux gardes: « Les gardes ne paient pas le premier plan. »), Indicateur 1,00, carte postale 0,40, harmonica 8,00. **Achète** les cartes postales photographiées (1,20) et les photos du carnet. Plafond 15 €.

### 5.5 Poissonnerie du port (halle au poisson)

**Achète** tous les poissons de 3.1 aux prix de la table; plafond 70 € par joueur et par jour. Vend gardon à 3,00, ablette à 3,00 (printemps et été seulement) et brème à 5,00, toujours au-dessus du prix de rachat (2,40, 2,10 et 4,20): acheter pour revendre fait perdre de l'argent. Gardon et brème garantissent l'approvisionnement des étapes de toute saison.

### 5.6 Friterie du Pont-Tournant (Thuy)

Friture du jour 4,00 (faim +50), soupe de poissons 3,00. **Achète** les poissons de friture (gardon, ablette, goujon d'Aubrune: 3,50). Plafond 20 €.

### 5.7 Brocante de Marcel et Puces

**Achète** les trouvailles (table 3.3), les objets d'Aubrune (vieilles pièces à 3,00), les livres, disques et partitions. Plafond 30 €. **Vend** disques et partitions (3 à 8 €) et la série **« Terminus »** (gare et horloges, meubles reconditionnés, 7): banc de quai 30, horloge de hall 45, valise de cuir 15, casier de consigne 35, lampe de quai 22, tableau des départs 40, chariot à bagages 28.

### 5.8 Herboristerie du parc (Cyprien)

Graines de balcon 1 à 3 €, savon parfumé 1,50, plumes de pigeon 0,50. **Achète** les papillons et les plumes. Plafond 15 €.

### 5.9 Les œufs d'Aubrune, un bon exemple

À Aubrune, un œuf se vend 1,00 € au mieux; à Hautefonte, 1,40 € aux Halles. Les produits de la Petite Ligne sont à Hautefonte des **produits du terroir**: un voyage en train gratuit avec 18 œufs en poche rapporte 25 €. C'est l'un des deux ponts économiques (l'autre est la commande du service des haltes, section 7).

## 6. Lettres reçues

Elles arrivent à l'appartement (boîte aux lettres du palier), au plus deux par passage, quand leurs conditions sont vraies (comme à Aubrune, `economie-aubrune.md`).

| # | De | Quand | Texte |
|---|---|---|---|
| 1 | Firmin | trois jours après l'arrivée | « Ligne en service. Horaire respecté. Radis arrosés. Ambroise a regardé la minute de loin. Firmin L. » |
| 2 | Odette | après `paie` | « Je n'ai pas de nouvelles de vous. J'en invente. Elles sont bonnes. Votre soupe se garde au chaud. Odette. » |
| 3 | Solange | après `ecriture-de-nuit` | « À Hautefonte, une amie tient un cabaret: Zita Marchetti, au Moineau Gris. Allez la voir de ma part. Elle vous fera rire, puis pleurer. » |
| 4 | Lucie | après `appartement` | « Ha ! Une adresse au cinquième. Je ne monterai pas: je suis factrice, pas alpiniste. Ici, tout va. Écrivez. Lucie. » |
| 5 | Rosalie | un samedi sur deux | « Georgette a pris un caillou, elle va bien. J'ai un tournevis dans la poche et vous dans le cœur. Rosalie. » |
| 6 | Armand | après Midi pile | « Enfin... je corrige des devoirs. Léon a écrit « la ligne de 5 h 12 est en retard, comme moi ». Dix sur dix. Armand. » |
| 7 | Service des haltes | chaque lundi | « Le service informe que la commande de la semaine est jointe. Le service n'a pas d'avis. Le service est content. » |
| 8 | Aubier | après chaque enquête | « Procès-verbal: affaire classée. Montant du: six euros. Remarque: tentative louable. Aubier. » |
| 9 | Hortense | après `les-deux-soeurs` | « Ma chère, vous êtes invitée au salon de thé. Deux couverts. Un pour vous, un pour Odile. Divin. Hortense. » |
| 10 | Colombe | après le feuilleton | « Mesdames, messieurs, la ville a écouté. Le courrier est un fleuve. Je vous en remets une goutte. Colombe. » |
| 11 | Marius | après la suite 5 | « Il y a de la mer ici. Il y a de l'accordéon. Je jouerai pour vous si vous m'invitez. Marius. P.S.: la pissaladière. » |
| 12 | Hector | après la suite 6 | « DERNIÈRE MINUTE: la Gazette est hebdomadaire. Titre suivant. Hector. » |

## 7. La commande du service des haltes (équivalent de la commande du samedi, question Q8)

**Intention.** Aubrune a sa commande du train du samedi (cahier 4.1). La Q8 recommande « un équivalent par lieu ». Celui de Hautefonte est **la commande du service des haltes**, qui lie les deux lieux.

- **Quand**: chaque lundi, à la paie, Casimir remet un bon de 3 à 5 lignes: ce dont les haltes de la Petite Ligne manquent (Aubrune d'abord, puis d'autres): 2 rubans, 1 loupe à manche, 6 pains de sucre, 1 parapluie de service, 3 cartes postales. **Chaque ligne est nommée pour un habitant d'Aubrune** (« 2 rubans pour Odette », « 6 pains de sucre pour Firmin »), et celui-ci a une réplique en la recevant.
- **Où se procurer**: **uniquement dans les boutiques de Hautefonte** (toutes en stock, toute saison, voir section 5: rubans et parapluies au Bazar, pains de sucre aux Halles, cartes postales au kiosque); jamais un objet de saison.
- **Livraison**: par le train à Aubrune (gratuit), remise à Firmin qui signe; **ce qui manque est reporté sans pénalité** (la semaine suivante), comme à Aubrune.
- **Récompense**: 8 à 14 € par commande, un petit plus à chaque cinquième (un meuble de bureau pour la halte), et une ligne dans la Gazette (« La halte d'Aubrune est ravitaillée »).
- **Pourquoi**: elle donne une raison de **retourner à Aubrune** sans qu'Aubrune manque. Firmin, Odette et Solange ont des répliques du lundi. L'histoire n'en dépend jamais.

## 8. Saisons et météo

**Une horloge, une météo** pour tous les lieux (cahier 4.1). À Hautefonte, la saison change la ville; la météo change la sensation.

| Saison | Ce qu'on voit | Ce qui change |
|---|---|---|
| Printemps | marronniers en fleurs, stores relevés, la Grande braderie | tanche et ablette; pivoines au Bazar |
| Été | terrasses, canal bleu, Bal des quais, le parc plein de papillons | silure et carpe; tram bondé; glaciers sur les Escaliers (décor) |
| Automne | brouillard sur les quais, feuilles d'or sur les Hauteurs, Salon de la radio | sandre et anguille; mirabelles en fin d'été; brume |
| Hiver | neige légère, enseignes allumées dès 16 h, vitrines illuminées | brochet; chocolat; le canal gèle (pêche au trou aux Quais) |

| Météo | À Hautefonte |
|---|---|
| Beau | terrasses pleines, ablette, papillons; le tram rapide (Isma: « neuf secondes d'avance, sauf le jeudi ») |
| Couvert | tout est plus gris; carpe, perche; peu de passants aux Hauteurs |
| Pluie | trams bondés et sonnettes plus fortes; les jardinières s'arrosent seules; Puces sous bâches (rares trouvailles ×1,5); cabaret plein |
| Brume | le carillon de la tour de l'Horloge s'étouffe dans la brume (le repère est moins net, la carte reste); canal silencieux; carpe et brochet |
| Neige | le canal gèle, le dernier tram est gratuit (Jo: « Ding, pour la neige »); **pêche au trou** aux Quais (même mini-jeu, un seul poste: le trou; l'autre tend l'épuisette; brochet seulement; mêmes prix, table 3.1) |

**Objets d'histoire**: aucun ne dépend de la saison ni de la météo (fichier 05, section 1).

## 9. Ordres de grandeur d'argent (simulation par script)

Script: `docs/jeux/jeu-1/refonte/hautefonte/simulation-economie-hautefonte.py` (graine fixe 512, 5 000 jours par profil). Hypothèses: 25 %, 40 % ou 55 % de la journée à gagner de l'argent; la moitié aux petits métiers de duo (Vitrine 20 € en 6 minutes, Midi pile 10 € en 4,2 minutes, Tournée 7 € en 5 minutes, mécanique à repenser), l'autre à la pêche du canal (0,75 prise par minute, prix du tableau 3.1, plafond de 70 €); paie du lundi 30 € par semaine.

| Profil | Euros par jour et par joueur (moyenne, de 5 % à 95 %) | Jours pour un sac de voyage (250 €) | Jours pour 3 outils fins (360 €) | Jours pour 600 € de décor |
|---|---|---|---|---|
| Tranquille (25 %) | 21,1 (13 à 31) | 9,9 | 14,2 | 23,6 |
| Médian (40 %) | 26,9 (19 à 37) | 8,0 | 11,6 | 19,3 |
| Appliqué (55 %) | 39,7 (30 à 52) | 5,7 | 8,2 | 13,7 |

Lecture: les revenus sont du même ordre qu'à Aubrune (21,8 à 41,1 €), mais les prix de Hautefonte sont plus élevés: le sac et les outils fins s'obtiennent en 6 à 14 jours, la décoration complète du cinquième reste un but de plusieurs semaines. Rien n'est requis par l'histoire. Le modèle est grossier (ni fêtes, ni commandes, ni ventes des produits d'Aubrune); à recaler au jalon J4 (Métropole).

## 10. Les sept jours de la semaine

Un rendez-vous par jour, jamais une obligation (01, section 3). Valeurs de départ, réglables.

| Jour | Rendez-vous | Récompense |
|---|---|---|
| Lundi | la paie de 30 € et la commande du service des haltes (section 7) | 8 à 14 € par commande, lettre du service |
| Mardi | le cabaret rouvre et la brocante de Marcel (mardi à samedi, 14 h à 18 h) | premier set de la semaine: 12 € et un air demandé de plus à l'ardoise |
| Mercredi | arrivage à la halle au poisson: une prise rare est « besoin du jour » (+50 %) | le prix rare ×1,5 sur la première prise de la journée |
| Jeudi | l'édition du jeudi publie un article sur les gardes (tirage de 11 h) | un article sur les gardes et une carte postale d'abonné (1,20 €) |
| Vendredi | service du soir de Midi pile, 19 h à 21 h, avec une grande table | pourboires doublés sur la grande table (jusqu'à 14 €) |
| Samedi | le bain de minuit des Bains du Port, 22 h à 23 h 30 (la course de triporteurs, samedi 16 h, s'y ajoutera quand la Tournée repensée sera livrée) | un savon parfumé offert par Mamadou et l'hygiène à 100 au réveil (bonus Soigné) |
| Dimanche | les Puces, 8 h à 18 h (les fêtes tombent le dimanche 14) | une caisse neuve et ses trouvailles, 1 à 9 € |

## Corrections du 2026-12-28

Report des incohérences de `plan/quartiers/README.md` (section 7), variante la plus proche retenue par le manager.

| N° | Avant | Après |
|---|---|---|
| H2 | belvédère à 120 m, 1 min 20 s, 38 min | 143 m, 1 min 35 s, 46 min |
| H5 | aucune rame dite (celle de 23 h 30 arrive à 0 h 16) | Ceinture de 22 h 00 à la Gare |
| Tournée | 413 m, à pied 2 h 12, triporteur 44 min | 395 m, à pied 2 h 06, triporteur 42 min (calcul du graphe du plan) |
