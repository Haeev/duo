# Combe-Veilleuse: le cahier de densité (« grandes mais jamais vides »)

| Champ | Valeur |
|---|---|
| Statut | version 1, écriture seule, à relire par le manager; aucune donnée de lieu, aucun code, aucun fichier du plan n'est modifié |
| Date | 2026-12-05 |
| Auteur | game-designer |
| Règle appliquée | CLAUDE.md, « Grandes mais jamais vides » (demande du client, 2026-12-05): à la caméra du jeu, chaque cadre montre toujours quelque chose à voir, à faire ou avec quoi interagir; chaque plan mesure ses vides; un vide voulu s'écrit avec sa raison |
| Sources lues | cahier 6.6 et CA-C01 à CA-C14; `combe-veilleuse/01` à `11`; `12-originalite.md` (corrections respectées: fenêtre rallumée au lieu du billet, aucun plat cuisiné offert aux esprits, rallumage par la lumière et jamais par une vague de couleur, autorail au sol, Gilberte et non Ernestine); `plan/plan.md`, `plan-prototype.png`, `dessiner_plan.py`; `planches/ambiance-rue.png`; gabarits `donnees/_gabarits/`, briques `src/donnees/schemas/briques.ts` et `recolte-briques.ts`, meubles de `donnees/commun/meubles/`, `plan.json` d'Aubrune (objets à condition `when`) |

Abandonné ne veut pas dire vide. Le lugubre de Combe-Veilleuse vient d'un **plein de traces**: une enseigne dont il manque la moitié des lettres, une charrette sans roue, un tableau de noms dont on a dévissé les plaques, une chèvre que personne ne garde. Chaque trace se lit, se fouille ou se répare. Le désert, lui, ne raconte rien, et un couple qui marche quarante mètres sans rien croiser ne se sent pas mélancolique: il s'ennuie.

## 1. La grille de densité d'un cadre de 18 x 13 m

### 1.1 Ce qu'on compte

Le **cadre** est l'empreinte au sol de la caméra du jeu: 18 m de large sur 13,2 m de fond (50 degrés, lacet de 45 degrés, `plan.md` section 2), soit 238 m². On le centre sur un point du réseau à pied.

| Classe | Définition | Exemples |
|---|---|---|
| **Signe d'abandon** | une marque d'abandon sur le bâti, lisible d'un coup d'œil vu d'en haut (CV/10 P1) | toit crevé, volet pendu, vitre en étoile, enseigne délavée, herbe aux joints, porte ouverte sur le noir |
| **À voir** | un élément posé qui raconte quelque chose sans bulle d'action: objet, bête, plante, lumière, nappe de brume immobile | étendoir à une pince, lanterne de jalon astiquée, chèvre qui broute, carte de brume au fond d'une vue |
| **Interaction** | toute cible qui ouvre une bulle d'action (Espace) | lire, s'asseoir, ouvrir, caresser, parler, et tout ce qui suit |
| **À faire** | une interaction qui change le monde ou donne quelque chose | fouiller, cueillir, ramasser, redresser, démonter, rallumer, réparer à deux |

« À faire » est inclus dans « interaction ». Les façades ne comptent que comme signes d'abandon; un élément n'est compté qu'une fois, dans sa classe la plus haute. Un élément caché par un volume (contrôle de caméra du plan, section 9) n'est pas compté.

### 1.2 La grille

Deux nombres par case: le **plancher** (tout cadre de ce type, sans exception hors vide voulu) et la **cible** (la médiane des cadres de ce type). Le **rayon de vide** est la distance du point de réseau le plus mal servi à l'interaction la plus proche; le trajet sans rien rencontrer vaut environ le double (à 1,5 m/s, un rayon de 8 m fait environ 11 s de marche sans rencontre).

**État abandonné, de jour** (Brume, avant l'Éveil du quartier):

| Type d'endroit | Signes d'abandon (plancher) | À voir (plancher / cible) | Interactions (plancher / cible) | dont à faire (plancher / cible) | Rayon de vide max | Bêtes | Pourquoi ces valeurs |
|---|---|---|---|---|---|---|---|
| **Quai** (T1, bout de quai T8) | 0 sur le quai même, 2 dans le cadre (halle, voie) | 4 / 6 | 1 / 2 | 1 / 1 | 7 m | aucune exigée | le seul lieu entretenu du village (CV/03 2.1): plein de lanternes, de bancs, de tasses, mais aucun abandon sur le quai lui-même |
| **Grand-Rue** et placette | 3 | 4 / 7 | 1 / 3 | 1 / 2 | 8 m | 1 cadre sur 3 | la rue des commerces: chaque façade a une porte, une enseigne, une veilleuse; c'est la rue qui doit être la plus pleine |
| **Ruelle** et seuils | 2 | 2 / 4 | 1 / 3 | 1 / 1 | 8 m | 1 cadre sur 3 (nuit: salamandre) | un passage étroit entre deux maisons: peu de place, une ou deux choses bien choisies |
| **Escalier** (A, B, C) | 1 | 2 / 3 | 1 / 2 | 1 par palier | 7 m | vers luisants l'été la nuit | une volée de 16 marches fait 5 m: une chose par palier suffit, l'escalier sert à monter |
| **Ruine** (abords d'une ruine à démonter ou de décor) | 3 | 3 / 5 | 2 / 3 | 2 / 2 | 6 m | 1 cadre sur 2 | la ruine est le lieu de la fouille et du démontage: c'est là que le jour se remplit |
| **Jardin en friche** | 2 | 3 / 4 | 2 / 3 | 2 / 2 | 8 m | 1 cadre sur 2 | ce que la nature a repris se cueille: ronces, rhubarbe, sureau, hérisson |
| **Berge du lac** | 1 | 2 / 3 | 1 / 2 | 1 / 1 (la pêche) | 12 m | 1 cadre sur 2 | l'eau est la vue; on pêche de partout au bord, la berge peut être plus calme |
| **Sentier du col** | 1 | 2 / 2 | 1 / 1 | 1 / 1 | 15 m | 1 cadre sur 3 (lézard, choucas) | la montée vers la Veilleuse doit rester un effort tranquille, jalonné, pas une foire |
| **Cour, route et lacets** | 1 | 1 / 2 | 1 / 2 | 0 / 1 | 10 m | aucune exigée | les liaisons charretières: une borne, un banc, un abri de cantonnier, à leur raison |
| **Vide voulu** (section 5) | sans objet | 1 / 2 | 0 | 0 | non mesuré | facultatif | le vide est le décor; il reste toujours quelque chose à regarder |

**État rallumé** (Éveil puis Habité): les mêmes planchers de « à voir », d'interactions et de « à faire » (aucune activité perdue, section 4); la cible d'interactions monte d'un cran sur la Grand-Rue, au quai et aux Tilleuls (vivants, comptoirs); les signes d'abandon sont remplacés par des **signes de vie** au même plancher (volet ouvert, fumée, linge, pot de fleurs, fenêtre ambre), et **une cicatrice** au moins (ruine de décor, toit crevé gardé) reste visible dans un cadre sur deux de la Grand-Rue et des Écailles (CV/10 P1).

**La nuit**, en plus de la grille de jour: au moins **une ancre chaude** dans le cadre ou à moins de 25 m sur le fil des lanternes de jalon et dans la Grand-Rue (CV/10 P7), et au moins **un « à voir » nocturne** dans les cadres de la Grand-Rue et du quai (fenêtre d'esprit vert d'eau, esprit dans la flaque de la Veilleuse, soupir, ver luisant). Les fouilles restent permises la nuit, mais la nuit se remplit d'abord par les veilleuses, le cache-cache et les esprits.

### 1.3 Le lugubre par le plein

- On ajoute des **traces**, jamais des **lumières**: aucun élément de ce cahier n'apporte une vraie lumière ni une flaque (budget de CV/10 5.2 inchangé). Les seules lueurs restent celles du dossier (lanternes, veilleuses, braseros, fenêtres d'esprits, wagon).
- Les éléments ajoutés vivent dans la palette du décor (L* 20 à 66, saturation sous 25 %, CV/10 P3): ils remplissent le cadre sans l'égayer. Seuls les objets interactifs gardent leur contour plus épais et leur ton clair (bible 3.7).
- Chaque élément porte sa phrase « pourquoi » au plan (CLAUDE.md, cohérence du monde). Une trace sans raison est un accessoire, pas une trace.

### 1.4 La mesure du « plus grand vide », à automatiser dans le script du plan

Proposition au level-designer, pour `dessiner_plan.py` puis `pnpm lieu --verifier`:

1. **Données**: chaque élément posé du plan reçoit trois champs: `classe` (`signe`, `voir`, `interaction`, `faire`), `etats` (`abandonne`, `rallume` ou les deux, lus de la condition `when` de l'objet) et `heures` (`jour`, `nuit` ou les deux). Chaque arête du réseau reçoit son `type_densite` (une valeur de la grille). Chaque vide voulu est un polygone avec sa `raison`.
2. **Échantillons**: le réseau à pied ouvert à l'acte, hors intérieurs, tous les 1 m.
3. **Par point**: le **rayon de vide** (distance à l'interaction la plus proche) et le **contenu du cadre** de 18 x 13,2 m centré sur le point, axes tournés de 45 degrés: largeur le long de (1, 1)/√2, fond le long de (1, -1)/√2 dans le repère du plan (x vers l'est, y vers le sud); les éléments cachés par le contrôle de caméra existant ne comptent pas.
4. **Plus grand vide**: le plus grand rayon de vide hors vides voulus, avec ses coordonnées, et le **plus long trajet sans rencontre** (mètres consécutifs d'une arête où le rayon dépasse 6 m).
5. **Sorties** (tableau marqué « généré » dans `plan.md`, comme les autres): par type d'endroit, le plancher et la cible tenus ou non, la liste des cadres en défaut avec leur centre, et par vide voulu sa surface et son nombre d'éléments « à voir ».
6. **Quatre passes**: jour et nuit, abandonné et rallumé.

**Essai sur la zone du prototype** (script de travail, hors dépôt, qui importe `dessiner_plan.py` et applique les points 2 à 4 au réseau des actes 1 et 2; éléments existants: portes, lanternes, veilleuses, braseros, bacs, samovar, fontaine, tilleul, heurtoir, plaque, banc de la trouée; éléments ajoutés: ceux de la section 3):

| Mesure (zone du prototype, 703 points de réseau) | Plan actuel | Avec la section 3 |
|---|---|---|
| plus grand vide (rien du tout) | 38,8 m, au coude de la route (136, 221) | 9,1 m, cour de la halle (49, 221) |
| plus grand vide (rien à faire), hors friche | 38,8 m | 10,2 m, placette (les deux bancs du plan ne sont pas encore des points posés) |
| plus grand vide (rien à faire), friche comprise | 38,8 m | 15,6 m, traversée de la friche du heurtoir (136, 200), vide voulu |
| réseau à plus de 8 m d'une chose à faire | 50 % | 5 % |
| cadres sans rien du tout | 236 sur 703 | 0 |
| cadres sans rien à faire | 329 sur 703 | 14, tous dans la traversée de la friche (vide voulu) |
| Grand-Rue: interactions par cadre (plancher, médiane) | 0, 1 | 1, 3 |
| quai: interactions par cadre (plancher, médiane) | 0, 0 | 1, 2 |
| cour et route: interactions par cadre (plancher, médiane) | 0, 0 | 1, 2 |

Le plan actuel n'est pas « vide » au sens du décor: ses façades portent les signes d'abandon. Il est vide **d'éléments posés**, ce qui est normal pour un plan d'implantation; la section 3 dit quoi y poser.

## 2. Le catalogue: 59 éléments

Une ligne par élément. **À deux**: « oui » si le geste demande les deux joueurs; « V/C » si la Veilleuse et le Cornet perçoivent chacun une moitié (la nuit). **Brique**: brique existante du moteur, brique de CV/02 (décrite au dossier, pas encore codée) ou brique **à créer** (signalée en fin de section). **Gabarit**: gabarit existant de `donnees/_gabarits/`, ou meuble et objet existants de `donnees/commun/`. ★: les 15 éléments du prototype (Terminus et Grand-Rue, jalon C1).

### 2.1 Traces de vie interrompue

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 01 | Horaire du quai sous verre, contre la façade est de la halle | lire | dernière ligne collée de travers: « Service suspendu le 14 octobre 1987 »; la nuit, une annotation au crayon d'Aglaé (« 5 h 12: en retard ») | V/C: la Veilleuse voit l'annotation (`mime`), le Cornet entend Aglaé la défendre (`chuchoté`) | `lire` (à créer) | `meuble` | ★ |
| 02 | Tableau des habitants à la Porte basse: 31 plaques émaillées posées par la commune pour guider les voyageurs, 27 dévissées | lire, compter | les familles ont emporté leur nom en partant, une à une, de 1987 à 2004; une plaque revient par famille retrouvée (16 à 18) et par vivant installé | non | `lire`, état par fait | `meuble` | ★ |
| 03 | Affiche « Réunion publique: le bruit de nuit » (1991), au panneau de la poste | lire | les plaintes de bruit (CV/04 section 0), sans un mot d'effroi; à l'Éveil, l'affiche du Bal du kiosque la recouvre | non | `lire` | `meuble` (`panneau-d-affichage` existant, plus un texte) | ★ |
| 04 | Banc du quai et ses deux tasses, près du samovar | s'asseoir, prendre une tasse de thé | le rituel d'Émile; la tasse est la « vapeur » qu'on peut offrir la nuit à Théophile ou à Aglaé (CV/08 9) | non | `sit`, `gather` (tasse, stock de 2 par matin) | `meuble` (`banc` existant) | ★ |
| 05 | Panneaux « À vendre » superposés, façade de G8d | lire, soulever la feuille du dessus | « Prix baissé, 2001 » par-dessus « À vendre, 1998 »: l'espoir, puis plus rien | non | `lire` | `meuble` | |
| 06 | Enseignes délavées « FRUITI », « TAB », « AUBERGE DU REL » | regarder; la nuit, lire les lettres manquantes en vert d'eau | les commerces d'avant; repeintes à l'Habité | V/C: la Veilleuse lit les lettres pâles | décor à condition `when` | `meuble` | |
| 07 | Étendoir à une seule pince, cour de G8c, une chaussette d'enfant | regarder, ramasser la pince | un départ pressé; la pince va au sac (déco); à l'Habité, le linge de Perrine | non | `pickup` | `objet`, `groundItems` | |
| 08 | Hauteurs d'enfants au chambranle de G8b: « Lou 89, Lou 90, Achille 91 » | lire; au démontage, garder le chambranle | les Bonnefoy (16); le chambranle devient un meuble posable au wagon, la maison démontée rend sa mémoire | non | `lire`, puis `ruine` (CV/02) qui le donne | `meuble-obtenable` | |
| 09 | Calendrier des Postes arrêté en mars 1998, cuisine de G8d | lire | la date du départ des Vernet (17); une seule trace par pièce (CV/10 P5) | non | `lire` | `meuble` | |
| 10 | Charrette à bras sans roue, cour de la gare | retrouver la roue (fouille dans la friche), la remonter | le dernier déménagement fait à la main; réparée, elle devient jardinière au bout de quai: 4 cases de plus au potager, l'un des pas vers 12 (CV/03 T11) | oui: l'un soulève, l'autre emboîte la roue (appui commun) | `chantier` (CV/02) | `meuble`, `ressource` (point de fouille) | ★ |
| 11 | Chaise dehors face à la vue, trouée de la Grand-Rue | s'asseoir | quelqu'un regardait la combe chaque soir | non | `sit` | `meuble` (`chaise` existante) | |
| 12 | Marelle à la craie sur la placette, cases jusqu'à « CIEL », à demi effacée | regarder; la nuit, voir Mélie y sauter | les enfants de 1991; le premier indice du cache-cache | V/C: la Veilleuse voit Mélie, le Cornet entend le caillou | décor, nuit par condition | `meuble` (décalque au sol) | |
| 13 | Initiales gravées au palier de l'escalier A: « J + L 1952 » | lire | Joseph et Léontine Barral jeunes; une piste du Dernier bal, jamais une clé | non | `lire` | `meuble` | |
| 14 | Marques de crue sur le parapet du ponceau de la rampe (1957, 1978) | lire | le ruisseau a grossi, le village a tenu; on entend l'eau sous la route | non | `lire` | `meuble` | |
| 15 | Boîte aux lettres de la gare, cour: « Dernière levée: 14 h » | lire, l'ouvrir | une carte postale de curiste de 1986, jamais levée; la porter à la poste quand Aurèle la tient de nouveau (amitié) | non | `lire`, `pickup` | `objet` | |

### 2.2 Objets qui racontent une famille

Trois familles parties vivantes vers Pied-de-Combe, une par maison vide de la Grand-Rue (G8b, G8d, G8f: « vides de souvenirs » d'esprit, pas de souvenirs de vivants). Chaque famille a une page au carnet, « Familles parties », en bonus hors des totaux de collection de CV/08 3 (comme le Livre de réclamations). **Rien n'est jamais raté**: un objet de famille pas trouvé sort tout seul au démontage de sa maison.

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 16 | **Les Bonnefoy** (G8b, partis en 1994): hochet de buis (fouille du seuil), bulletin de Lou (« bavarde, mais juste »), photo de la classe de 1990 avec l'institutrice | fouiller, ramasser | une famille de quatre; la photo montre les élèves de Clothilde (piste de La classe et du Dernier cache-cache); page complète: la plaque Bonnefoy revissée au tableau (02) | non | `harvest` (point de fouille), `pickup` | `ressource`, `objet`, `entree-de-collection` (source `item`) | ★ |
| 17 | **Les Vernet** (G8d, partis en 1998), fromagers de la fruitière: moule à tomme gravé d'un V, collier à grelot de la chèvre, carte postale de Pied-de-Combe (« Ici les volets ferment ») | fouiller, ramasser | le lait des alpages, la chèvre Cabriole (32), la vie d'après; page complète: plaque revissée | non | idem | idem | |
| 18 | **Les Rouvière** (G8f, partis en 2001): sifflet de bois du fils, lettre jamais postée à la Compagnie (« pour le bruit, plainte n° 23 »), clé étiquetée « rendre à Émile » | fouiller, ramasser, rendre la clé | une plainte lue de l'intérieur; Émile garde la clé, son mot du lendemain le dit; page complète: plaque revissée | non | idem, `talk` | idem | |

### 2.3 Mécanismes à réparer à deux

Règle commune: le jour répare **la forme**, la nuit rend **la lumière**. Ce que le duo répare se voit aussitôt (c'est la trace de son passage); fumée, fleurs et fenêtres ambre ne viennent qu'à l'Éveil, découvertes au matin (12 R2).

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 19 | Vanne du lavoir, au bord du ruisseau, à l'entrée de la cour | l'un soulève la vanne au volant (Espace maintenu), l'autre, seul à voir la grille, la dégage quand l'eau monte (« encore! ») | le lavoir du bas du village, à sec depuis des années; l'eau court de nouveau: menthe de brume au bord, épinoches au bassin, un bruit d'eau qui rassure | oui: l'un agit, l'autre voit | `chantier` (CV/02) | `meuble`, `ressource`, `prise` | ★ |
| 20 | Pont-bascule de l'ancienne cour d'ardoise et sa guérite de pesée | l'un monte sur le tablier, l'autre tire le levier dans la guérite et lit le cadran | le dernier ticket coincé: « 14/10/1987, wagon 7, ardoise, 2 140 kg », le dernier chargement (piste de l'acte 2); ensuite, chaque jour, le cadran pèse le duo « en ardoises », avec une réplique drôle tirée sans répétition | oui, obligatoire | `chantier` (CV/02), puis `lire` | `meuble` | ★ |
| 21 | Banc de fonte renversé de la trouée | le redresser (appui commun) | le banc face à la combe (CV/10 P4): s'y asseoir à deux baisse l'ambiance de 3 dB et joue quatre mesures de piano | oui | `chantier`, puis `sit` (2 places) | `meuble` (`banc` existant) | ★ |
| 22 | Enseigne de l'auberge pendue à un seul crochet | l'un tient l'échelle et guide (« un peu à droite »), l'autre raccroche | le premier geste visible sur la façade de Zénaïde; l'enseigne reste éteinte jusqu'à l'Éveil | oui | `chantier` | `meuble` | |
| 23 | Planche pourrie de la traversée planchéiée | l'un tient la planche neuve, l'autre cloue | la traversée ne grince plus sous les pas | oui | `chantier`, outil `hammer` | `meuble` | |
| 24 | Gouttière décrochée du tabac | échelle et crochets | l'eau ne coule plus sur le seuil d'Oscar; il le remarque la nuit (« Quelqu'un a de l'ordre, ici. ») | oui | `chantier` | `meuble` | |
| 25 | Portillon du jardin du chef de gare, sorti d'un gond | le soulever et le remettre | le jardin redevient un enclos où Cabriole vient dormir (32) | oui | `chantier`, puis `open` | `meuble` (`porte` existante) | |
| 26 | Lierre sur la façade de la halle, côté cour | l'un tire, l'autre coupe | dégage le nom de la gare en lettres de fonte: un sujet de photo | oui | `chantier`, puis sujet de photo | `meuble`, `sujet-photo` | |
| 27 | Vélo d'enfant couché dans l'herbe, cour de G8f | le relever contre le mur | le fils Rouvière (18); à l'Habité, Paul l'emprunte | non | `chantier` (un joueur) | `meuble` | |

### 2.4 Cachettes

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 28 | Brique descellée du mur de la placette | la retirer, prendre la boîte en fer | « Trésor de T. et M., défense d'ouvrir »: deux billes, un ticket de crémaillère, un dessin de la Veilleuse; la nuit, Titouan rouspète qu'on l'a ouverte | non le jour; V/C la nuit (le Cornet entend Titouan) | `pickup` (objet posé dans la niche) | `objet`, `groundItems` | ★ |
| 29 | Les dix cachettes du Terminus: chariot à bagages, guérite du pont-bascule, lavoir, charrette, abri du cantonnier, derrière le tender de la remise, cabine d'aiguillage (dehors), palier de l'escalier A, tas de bois d'Émile, bout de quai | cache-cache (CV/02 mécanique 3) | chaque cachette a un surnom d'enfant (« la Baleine », pour la charrette) | V/C | `cachette` (CV/02) | à créer avec la brique | |
| 30 | Les dix cachettes de la Grand-Rue: four du fournil, tonneaux de la fruitière, recoin de la ruelle, derrière la fontaine, sous l'étal du tabac, trouée, seuil de G8b, banc de l'auberge, soupirail du fournil, poteau de veilleuse le plus large | idem | idem | V/C | `cachette` (CV/02) | idem | |

### 2.5 Bêtes discrètes

Règles communes (section 5.3): jamais vers un joueur, jamais à moins de 3 m sans y avoir été invitées, départ lent et loin de la caméra, aucun cri au-dessus du fond (CV/10 P2). Elles ne sont pas des collections: elles sont la vie qui n'est pas partie.

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 31 | La chatte grise du fournil: dort dans le four froid le jour, sur le rebord de l'auberge au crépuscule | la regarder; assis sans bouger 10 s, elle approche; la caresser | une vie restée; un soir sur trois, elle suit le duo jusqu'au wagon et dort près du poêle (une ancre chaude qui marche); à l'Habité, Perrine la nourrit et elle dort sur le four chaud | non | comportement de bête (à créer) | `bete` (à créer) | ★ |
| 32 | Cabriole, la chèvre de personne: friche du heurtoir, jardin du chef | la suivre, lui tendre des ronces | explique le grelot lointain de CV/10 P2 et P6 (explication donnée avant l'acte 3); descendante de la chèvre des Vernet (17); avec le portillon remis (25), elle débroussaille une case du jardin du chef par jour | non | comportement de bête, `gather` (ronces) | `bete` (à créer) | ★ |
| 33 | Lézard des murailles, murs au soleil (étages hauts, été) | le regarder filer dans un joint | en haut, la pierre chauffe: il y a du soleil au-dessus de l'ombre de la crête d'en face | non | bête | `bete` | |
| 34 | Salamandre tachetée, ruelle du ruisseau, nuits de pluie | la voir dans la flaque de la Veilleuse, et seulement là | un jaune vif dans le gris, à se raconter | V/C: la Veilleuse voit, le Cornet entend ses pas dans l'eau | bête (`visible_par: lanterne`) | `bete` | |
| 35 | Hérisson du jardin du chef, au crépuscule | le regarder traverser | le jardin vit sans personne | non | bête | `bete` | |
| 36 | Le choucas du château d'eau, le seul oiseau du jour (CV/10 P2) | le voir se poser; un cri par 90 s au plus | la seule voix du jour; à l'Habité, ils sont deux | non | bête | `bete` | |
| 37 | Vers luisants du talus et de l'escalier A (nuits d'été) | les attraper au filet | collection des insectes (CV/08 3.2) | non | (insecte existant) | `insecte` (`ver-luisant` existe) | |
| 38 | Grillon et noctuelle des ruines (nuits d'été et d'automne) | au filet | collection des insectes | non | (insecte) | `insecte` | |
| 39 | Épinoches du lavoir remis en eau, truite du ruisseau | pêcher | collection des poissons (CV/08 3.1); le lavoir réparé ouvre une place de pêche | pêche à deux (CV/08 1) | (prise) | `prise` | |

### 2.6 Plantes qui ont repris le dessus

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 40 | Sureau poussé dans la ruine de décor D2, son houppier par le toit crevé (CV/10 P1) | cueillir les fleurs au printemps, les baies à l'automne | la nature a pris la maison; sirop de sureau, offert aux vivants | non | `harvest` | `ressource`, `meuble` | ★ |
| 41 | Ortie de seuil, aux seuils des maisons vides | cueillir (geste salissant) | là où plus personne ne passe, l'ortie s'installe; omelette aux orties (CV/08 3.5) | non | `harvest` (ressource permanente) | `ressource` | ★ |
| 42 | Joubarbe des toits, sur le mur bas de la ruine D3 | cueillir | fleur de collection (CV/08 3.4) | non | `harvest` | `ressource` | |
| 43 | Thym de ruine et serpolet, joints des murs du talus et paliers de l'escalier A | cueillir | les ardoisiers en mettaient dans la potée | non | `harvest` | `ressource` | |
| 44 | Menthe de brume, au bord de la fontaine et du lavoir | cueillir | tisane, pour Gilberte et pour les vivants | non | `harvest` | `ressource` | |
| 45 | Ronces à mûres du jardin du chef | cueillir, couper | compotée de mûres (objet existant); ce que Cabriole mange | non | `harvest` | `meuble` (`ronces` existant) | |
| 46 | Rosier grimpant ensauvagé sur la façade de la poste | prendre une bouture | à replanter au bout de quai | non | `gather` | `objet` (`bouture-de-rosier` existant) | |
| 47 | Rhubarbe ensauvagée du jardinet de l'aiguilleur, près de la cabine | cueillir | Célestin avait un jardinet entre deux nuits | non | `harvest` | `ressource` | |
| 48 | Pommier ensauvagé sous la rampe | secouer, ramasser | un ancien verger de terrasse; pommes | non | `harvest` | `meuble` (`fruitier` existant) | |

### 2.7 Pistes pour les suites

Une piste éveille la curiosité, jamais elle ne donne une clé ni ne cite une suite (règle des confidences, CV/04 section 0).

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 49 | Le 12 d'Ambre coincé entre deux pavés, devant le tabac | ramasser | une carte du Tour de voie (CV/08 2.3); la nuit, Oscar la réclame (« Elle est à moi. En principe. ») | V/C la nuit | `pickup` | `objet`, `groundItems` | ★ |
| 50 | Page du livre d'or de l'auberge, glissée sous la porte de G8a | lire, ramasser | « Les crozets de Mme Calvet, jamais les mêmes deux fois » (La recette) | non | `lire`, `pickup` | `objet` | |
| 51 | Lettre au casier n° 31, derrière la vitre de la poste | regarder; la nuit, voir son fil vert d'eau | Le facteur qui ne sait pas | V/C | décor, `objet_de_memoire` (CV/02) | `meuble` | |
| 52 | Chaîne de sifflet pendue à la fenêtre du bureau T3 | regarder | Le coup de sifflet | non | décor | `meuble` | |
| 53 | Ruban de bal pris dans le tilleul de la placette | regarder; à l'automne, il tombe et se ramasse | Le dernier bal | non | `pickup` (saison) | `objet` | |
| 54 | Flacon de tisane vide au rebord du dispensaire | regarder | L'ordonnance du lac | non | décor | `meuble` | |

### 2.8 Lumière et veille (rappel des éléments du dossier, comptés dans la densité)

| N° | Élément, où | Le joueur fait | Ce que cela raconte ou rapporte | À deux | Brique | Gabarit | ★ |
|---|---|---|---|---|---|---|---|
| 55 | Les 24 veilleuses de la Grand-Rue (niches et poteaux) | de jour, lire le surnom gravé; la nuit, allumer, abriter (CV/02 mécanique 2) | chaque veilleuse a un caractère (CV/08 6) | V/C | `veilleuse` (CV/02), `lire` | à créer avec la brique | |
| 56 | Fenêtres d'esprits, vert d'eau puis ambre | les rallumer à l'allumoir (CV/04 section 0) | l'affaire dénouée; la fenêtre reste ambre de jour comme de nuit | oui | `fenetre_esprit` (CV/02) | idem | |
| 57 | Lanternes de jalon d'Émile, une tous les 19 m | de jour, les voir astiquées; la nuit, suivre le fil | le repère de la pente (CV/03 2.1) | non | décor allumé par l'heure | `meuble` | |
| 58 | Braseros (bas, milieu, haut) | prendre la flamme | la réserve de flamme (CV/02) | non | `reserve_de_flamme` (CV/02) | idem | |
| 59 | Samovar au bout du quai | prendre le thé du matin | la seule chaleur de l'arrivée (CV/10 P7) | non | `gather` | `meuble` | |

**Briques à créer** (à remonter à l'architecte, section 7): `lire` (texte court au toucher, canal facultatif `parole` ou `mime` la nuit; aujourd'hui un panneau d'Aubrune est un décor sans brique); un comportement de **bête d'ambiance** et son gabarit `bete` (approche si l'on est immobile, fuite lente, heures, terrains, `visible_par`); un champ `joueurs: 1 | 2` pour la brique `chantier` de CV/02, pour qu'un vélo se relève seul et un banc de fonte à deux. Les briques de CV/02 (`chantier`, `ruine`, `cachette`, `veilleuse`, `reserve_de_flamme`, `fenetre_esprit`, `objet_de_memoire`) sont décrites au dossier et restent à coder. Tout le reste existe: `sit`, `gather`, `harvest`, `open`, `pickup`, `talk`, les gabarits `meuble`, `objet`, `ressource`, `entree-de-collection`, `insecte`, `prise`, `sujet-photo`, `meuble-obtenable`, et les `groundItems` de la carte.

## 3. La zone du prototype au peigne fin

Zone: x 0 à 160, y 128 à 224 (`plan-prototype.png`). Les creux sont ceux que l'essai de la section 1.4 a trouvés, du plus grand au plus petit. Les coordonnées sont celles du plan papier (mètres, coin nord-ouest); en jeu, chaque élément se posera à l'Atelier par une place dite en relation (`--contre-mur`, `--a-cote-de`, `--face-a`), jamais par coordonnées tapées.

| Creux (mesure avant) | Quoi y mettre | Où | Pourquoi là |
|---|---|---|---|
| **Coude de la route et pied de la rampe** (38,8 m sans rien, x 116 à 136, y 182 à 221) | pont-bascule et sa guérite (20); abri du cantonnier (pelle, brouette, carnet de 1987 à lire); panneau de la cure délavé « Bains de la Combe, eau à 38 degrés » (à lire); tas de cailloux du cantonnier contre le mur de soutènement | bascule dans la chaussée (128, 221), guérite (131, 216); abri (138, 216); panneau (138, 184,5); cailloux (124, 178) | la bascule pesait l'ardoise à l'entrée de l'ancienne cour de stockage, avant le quai de chargement; le cantonnier entretenait la route du col là où elle commence à monter; le panneau accueillait les curistes au pied de la montée |
| **Cour de la halle et route de la vallée** (26 m devant le quai, x 50 à 116, y 218 à 224) | charrette sans roue (10); boîte aux lettres de la gare (15); tas de bois d'Émile (bûches, `gather`); abreuvoir de la cour et sa menthe (44); borne kilométrique de fin de ligne (à lire); lampadaire de la cour éteint; abri à vélos et son vélo rouillé (à lire: la plaque du vélo de la poste); anneaux d'attache des mulets; lavoir et sa vanne (19), battoir oublié | charrette (58, 220); boîte (66, 219,5); bois (78, 219,5); abreuvoir (90, 219,5); borne (100, 219); abri à vélos (106, 219,5); anneaux (112, 222,5); lavoir (119, 214), au bord est du ruisseau | la cour est l'endroit où l'on chargeait et déchargeait à la main: charrettes, bêtes, courrier, bois du samovar d'Émile; le lavoir est au bas du village, là où le ruisseau sort avant la vallée, à deux pas des maisons de la gare |
| **Rampe de la gare** (22,5 m au pied, 15,4 m au milieu) | banc de la rampe, face au quai; pommier ensauvagé (48) côté aval; thym dans les joints du mur côté amont (43); marques de crue au parapet du ponceau (14); grille du ruisseau | banc (100, 178); pommier (112, 180); thym (84, 171,5); marques (72,5, 173) | les curistes s'arrêtaient à mi-pente pour souffler; sous la rampe, d'anciens vergers en terrasse; le mur de soutènement est en pierre sèche, le thym y pousse; le ponceau est là où le ruisseau passe sous la route |
| **Tête du quai et traversée** (20 m au milieu du quai de jour, 18 m à la traversée) | horaire du quai (01); banc du quai et ses tasses (04); second banc au milieu du quai; chariot à bagages (cachette, 29); planche pourrie de la traversée (23); lanterne de jalon n° 1 | horaire (51, 208); bancs (74 et 86, 207,5); chariot (64, 207,5); planche (54, 201,5); jalon (55,5, 190) | un quai de voyageurs a ses bancs face à la voie et son horaire près de la porte de la halle; le chariot attendait les bagages au pied du train; la traversée est le chemin vers l'escalier A |
| **Porte basse** (13 m) | tableau des habitants (02); grille tordue (T13); panneau « Pied-de-Combe 5 km » à lire | tableau (4, 219); panneau (7, 223) | c'est l'entrée du village par la route: on y guidait le visiteur, on y lit d'où l'on vient et où sont partis les autres |
| **Chemins du Terminus** (12,8 m vers l'escalier A, 9,5 m vers la cabine) | rhubarbe du jardinet de l'aiguilleur (47); thym du talus; wagonnets devant la remise; pierre plate de la grève au pied du château d'eau (s'asseoir); première lanterne de la voie de brume | rhubarbe (33, 186); thym (48, 186); wagonnets (20, 185); pierre (101, 202); lanterne (101, 204,5) | Célestin passait ses nuits à la cabine et cultivait à côté; les wagonnets attendaient à la sortie de la remise; la grève est le lieu d'A3.1 et la voie de brume commence au heurtoir |
| **Escalier A** (22,5 m sans rien) | initiales au palier (13); serpolet au palier (43); lanterne de jalon n° 2 | initiales (41, 179); serpolet (43, 172); jalon (42,5, 175) | les paliers sont les seuls endroits où l'on s'arrête dans un escalier de 47 marches: c'est là qu'on grave, que l'herbe pousse, que la Compagnie posait ses lanternes |
| **Placette** (13,4 m) | brique descellée (28); marelle (12); ruban dans le tilleul (53); les deux bancs du plan posés comme points | brique (29, 150); marelle (44, 158) | les enfants jouaient sur la placette et cachaient leurs trésors dans le mur; le tilleul était l'arbre des bals d'été |
| **Haut de la rampe, devant le fournil** (9,2 m) | soupirail du fournil (fouille: la pelle à pain de 1990); la chatte (31) | soupirail (60, 166); chatte (53, 162,5) | la cave du fournil donne sur la rampe parce que la maison descend d'un niveau sous la rue (plan, règle 2); le four froid est l'endroit le plus abrité de la rue |
| **Grand-Rue, tronçon bas et milieu** (8,2 m, et un cadre sans interaction devant G8b) | ortie de seuil (41) et hauteurs au chambranle de G8b (08); sureau de D2 (40); seau de la ruelle; banc de façade de l'auberge; enseigne pendue (22); 12 d'Ambre (49); chaise face à la vue (11) et banc renversé (21) à la trouée; panneaux « À vendre » (05); étendoir (07) | seuil (65,5, 149,6); sureau (67,5, 160,5); seau (71, 156,5); banc (78, 149,5); enseigne (83, 149,4); carte (97, 151); chaise (96, 164); banc (99, 163); panneaux (86, 161,5); étendoir (61, 156,5) | la ruelle est la prise d'eau de l'auberge sur le ruisseau; le banc sous la fenêtre de Zénaïde est celui des habitués; la carte est tombée en sortant du tabac; la trouée regarde la combe |
| **Grand-Rue, tronçon haut** (avant la barrière de brume de l'acte 1) | affiche de la poste (03); rosier de la poste (46); vélo couché (27); joubarbe de D3 (42); bidons de lait devant la fruitière; borne « Les Écailles » au départ du lacet | affiche (114, 149,5); rosier (108,6, 149,5); vélo (123, 162); joubarbe (117, 164,2); bidons (143, 150); borne (152, 151) | la poste affichait les avis de la commune; les bidons attendaient le ramassage du lait; le lacet monte aux Écailles |
| **Friche du heurtoir** (vide voulu, section 5) | rien à faire à l'intérieur; à voir: Cabriole (32), gradins d'ardoise moussus, un rail de chargement qui sort de l'herbe, un wagonnet renversé, la file des lanternes de la voie de brume, éteintes | chèvre (135, 195); gradins (140, 190); rail (130, 210); wagonnet (140, 205) | l'ancienne cour de stockage de l'ardoise, retournée à l'herbe; elle doit rester dégagée pour que la file de lanternes de la voie se lise d'un trait (plan 4.1) |

**Ce qui reste à poser par le level-designer** (hors de cette mission): les deux bancs de la placette comme points, les dix cachettes de chaque quartier, les éléments d'intérieur (une trace par pièce, CV/10 P5). Les éléments de cette section sont des propositions de game design: leur place exacte se décide à l'Atelier, planche regardée de près.

## 4. Quand le village se rallume: la densité change de nature, jamais de quantité

### 4.1 Les règles

1. **Conservation des activités.** Dans chaque cadre, le nombre de « à faire » à l'état rallumé est au moins celui de l'état abandonné. Chaque élément « à faire » porte un champ `devient`: le nom de l'élément qui prend sa place, ou `reste`.
2. **Les traces deviennent des signes de vie.** Un signe d'abandon ne disparaît pas sans être remplacé, au même endroit, par un signe de vie (volet ouvert, fumée, linge, pot de fleurs, fenêtre ambre). Le plancher de « à voir » ne baisse jamais.
3. **Les cicatrices restent.** Les ruines de décor et les toits crevés de ces ruines ne changent jamais (CV/10 P1, plan section 10); une cicatrice au moins dans un cadre sur deux de la Grand-Rue et des Écailles.
4. **Le jour répare la forme, la nuit rend la lumière.** Ce que le duo répare se voit aussitôt; fumées, fleurs et fenêtres ambre viennent avec l'Éveil et l'Habité, au matin suivant, jamais en vague depuis un esprit (12 R2).
5. **Données**: deux versions d'un même élément, chacune avec sa condition `when` sur le fait d'état du quartier (`combe.quartier.<quartier>.etat`). C'est déjà ainsi que le `plan.json` d'Aubrune montre ou cache un objet selon un fait retenu (`aubrune.decor.ecole-ouverte`): aucun code nouveau.

### 4.2 Ce que deviennent les éléments

| Élément (abandonné) | Rallumé (Éveil, puis Habité) | L'activité |
|---|---|---|
| ruine à démonter (G8b, G8d, G8f) | terrain dégagé: deux parcelles de la rue (meuble `terre-cultivable`, brique `field`) et un banc | démonter devient cultiver |
| points de fouille des ruines | ils passent aux ruines de décor, à la friche et au talus, un par démontage | même nombre de fouilles par quartier |
| ortie de seuil des maisons habitées | elle quitte les seuils balayés et reprend aux ruines de décor | même nombre de cueillettes |
| tableau des habitants, 27 plaques dévissées | une plaque revissée par famille retrouvée et par vivant installé; jamais les 31 | lire reste, compter change de sens |
| affiche « Réunion publique » | affiche du Bal du kiosque | lire reste |
| horaire du quai, « service suspendu » | à l'acte 5, une ligne neuve d'Émile: « 5 h 12: arrêt » | lire reste |
| enseignes délavées | repeintes à l'Habité (« FRUITIÈRE ») | lire reste |
| étendoir à une pince | linge étendu (Habité) | la pince est déjà au sac |
| charrette sans roue | jardinière fleurie au bout de quai | réparer devient jardiner |
| lavoir à sec | l'eau court; à l'Habité, un vivant y trempe son linge et bavarde | réparer devient pêcher et parler |
| pont-bascule et son dernier ticket | le cadran du jour, qui pèse le duo « en ardoises » | lire reste, une réplique par jour |
| banc renversé de la trouée | banc à deux places; le soir, un vivant s'y assoit | s'asseoir, parler |
| chatte du four froid | chatte du four chaud, nourrie par Perrine | caresser reste |
| Cabriole errante | Cabriole dans l'enclos du jardin du chef, un écriteau à son nom | tendre des ronces reste |
| fenêtres d'esprits vert d'eau | fenêtres ambre, de jour comme de nuit | rallumer est fait; on regarde |
| maison de souvenirs fermée (G8a, G8c, G8e) | maison relevée à la fin de sa suite, une trace gardée par pièce | fouiller devient aménager |
| Grand-Rue sans commerce | comptoirs des vivants (CV/08 4.2) | interactions en plus |

## 5. Les vides voulus, et les pièges

### 5.1 Les vides voulus

| Vide | Où, combien | Pourquoi | Ce qui reste à voir |
|---|---|---|---|
| **Friche du heurtoir** | x 112 à 160, y 182 à 218, environ 1 700 m²; la route la traverse sur 39 m | la file de lanternes de la voie de brume doit se lire d'un trait (plan 4.1, A5.3); c'est l'ancienne cour d'ardoise, retournée à l'herbe | Cabriole, gradins d'ardoise, rail, wagonnet, lanternes de la voie; au moins 1 élément par cadre, 2 en cible |
| **Trouée de la Grand-Rue** | 10 x 9 m | le seul belvédère de la rue: on y regarde la combe, le reste du cadre doit se taire | le banc, la chaise, le brasero, la vue |
| **Le silence d'avant 5 h 12** | le quai, de 4 h 50 à 5 h 12, chaque nuit | l'attente est le rituel du lieu (CV/01 3.3): rien ne doit inviter à autre chose | toutes les bulles du quai se taisent sauf « Attendre » (sur les bancs) et « Échanger »; « à voir » monte au plus haut (esprits en deux rangs, douze lanternes) |
| **L'arrivée** | de 0 à 20 s (CV/10 section 3) | le premier silence du jeu | aucune bulle avant la main rendue |
| **La brume** | jours de brume (40 % des matins, CV/08 10), creux de brume du plan | la brume ferme la vue, c'est le lugubre | la brume ne cache jamais une interaction à moins de 8 m d'un joueur; au-delà, elle cache ce qu'elle veut |
| **Hors prototype**: rang de maisons mortes des Écailles (D4, D8), replat du col, surface du lac | plan section 10 | le premier vide de chaque étage, la vue, l'eau | à écrire au cahier de densité de chaque étage avant sa production |

### 5.2 Piège du macabre

- **Interdits** (cahier 6.6, CV/10 5.4): croix, tombe, cimetière, squelette, crâne, cercueil, couronne, faire-part, vêtement noir de deuil, portrait dont le regard suit, poupée tournée vers le joueur (CV/10 P5: vers la fenêtre seulement), rouille qui coule comme du sang, cage vide, corbeaux en nombre (un seul choucas), chauve-souris, toile d'araignée, téléphone qui sonne dans une maison vide.
- Les traces parlent de **départs**, jamais de morts: une famille est « partie », un objet est « laissé », une date est celle d'un déménagement. Aucune date de mort, aucun mot d'effroi (cahier 6.6).
- Chaque trace triste a sa contrepartie tendre ou drôle quelque part (CV/10 5.4): la plainte n° 23 se lit, puis Émile sourit en gardant la clé; le pont-bascule pèse le duo en ardoises.

### 5.3 Piège du sursaut

- Aucune bête ni objet ne se déplace vers un joueur; une bête invitée (la chatte, après 10 s d'immobilité) s'arrête à 1 m.
- Une bête qui part s'éloigne à moins de 1,5 m/s, loin du joueur et de la caméra, jamais en jaillissant d'une cachette à moins de 3 m.
- Rien ne tombe, ne claque ni ne se renverse tout seul; les réparations se font, elles ne « se défont » jamais.
- Un élément qui fait un son suit le calendrier des sons isolés (CV/10 P2: un toutes les 20 à 45 s, jamais à moins de 8 m).

### 5.4 Piège de la fouille répétitive

- **Au plus 2 points de fouille par cadre**, 1 en cible; un sol fouillé revient au bout de 3 jours (CV/08 1).
- **Variété**: dans deux cadres voisins, au moins **3 verbes différents** parmi lire, s'asseoir, fouiller, cueillir, ramasser, réparer, caresser, parler. Jamais trois éléments du même modèle dans un cadre.
- **Chaque première fois est écrite**: la première fouille, la première lecture, le premier geste à deux d'un élément ont leur phrase propre; ensuite la bulle reste mais le texte se fait court.
- **Le fini se voit**: les objets de famille sont uniques et comptés (trois par famille), la page du carnet se remplit; aucune liste « trouve-en dix ».
- **Le musée**: une trace par pièce, deux au plus (CV/10 P5); dehors, une trace racontée par façade.

### 5.5 Piège des étincelles

Seuls les points de fouille scintillent (CV/08 1). Les autres éléments interactifs se distinguent par leur contour plus épais d'un pixel et leur ton clair (bible 3.7), sans halo ni clignotement: un village abandonné qui brille de partout n'est plus lugubre.

## 6. Critères d'acceptation à ajouter à CA-C

- **CA-C15**: le script du plan mesure, pour chaque acte, jour et nuit, état abandonné et rallumé, le contenu de chaque cadre de 18 x 13,2 m centré sur le réseau à pied; hors vides voulus, aucun cadre n'est sous le plancher de son type (grille de 13-densite, section 1.2) (tableau généré, zéro ligne en défaut).
- **CA-C16**: hors vides voulus, le plus grand vide (distance d'un point du réseau à l'interaction la plus proche) est d'au plus 10 m au Terminus et à la Grand-Rue, et d'au plus le rayon de la grille pour les autres types (tableau généré, avec les coordonnées du pire point).
- **CA-C17**: chaque vide voulu est déclaré au plan avec son polygone et sa raison, et chaque cadre qui y tombe contient au moins un élément « à voir » (contrôle du script).
- **CA-C18**: dans chaque cadre, le nombre d'éléments « à faire » à l'état rallumé est au moins celui de l'état abandonné, et chaque élément « à faire » porte `devient` ou `reste` (contrôle du script, et validateur de données).
- **CA-C19**: chaque élément posé porte une classe, un « pourquoi » et une brique ou la mention décor; un élément factice ajouté par un test court dans les données apparaît dans le compte de densité et en jeu sans changement de code (test de gabarit).
- **CA-C20**: aucun élément de la liste d'interdits de 13-densite 5.2 n'est posé (validateur sur les types et les modèles, puis revue visuelle de la planche).
- **CA-C21**: aucune bête ne s'approche d'un joueur à moins de 3 m sans y avoir été invitée, ne s'en approche à plus de 1 m une fois invitée, ni ne s'éloigne à plus de 1,5 m/s (test court de simulation sur les trajectoires).
- **CA-C22**: au plus 2 points de fouille par cadre, et au moins 3 verbes d'action différents dans tout couple de cadres voisins (contrôle du script).
- **CA-C23**: de 4 h 50 à 5 h 12, aucune bulle autre que « Attendre » et « Échanger » ne se propose sur le quai; un jour de brume, aucune interaction à moins de 8 m d'un joueur n'est voilée (test court à l'horloge, capture de jour de brume).
- **CA-C24**: les planches de l'Atelier du Terminus et de la Grand-Rue, de jour et de nuit, abandonnées et rallumées, sont regardées de près et chaque cadre examiné montre quelque chose à faire hors vides voulus; en séance, le relevé des positions ne montre aucune marche de plus de 20 s sans interaction hors scène et hors vide voulu (planches citées dans le compte rendu, journal de séance du client).

## 7. Questions et remontées

**Questions pour le client** (par le manager):

1. **Les familles parties.** Trois familles de la Grand-Rue (Bonnefoy, Vernet, Rouvière) racontées par des objets à trouver, une page de carnet chacune, leur nom revissé à l'entrée du village. **Recommandation: oui**, c'est ce qui fait du lugubre un plein de traces plutôt qu'un décor vide.
2. **Deux bêtes à nous**: la chatte du fournil et Cabriole, la chèvre de personne (qui explique le grelot lointain). Elles ne s'attrapent pas, elles vivent. **Recommandation: oui**, elles demandent un petit gabarit de bête d'ambiance.
3. **Quinze petits éléments dans le prototype** (marqués ★), dont trois réparations à deux (le lavoir, le pont-bascule, le banc de la trouée). **Recommandation: oui pour les quinze au jalon C1**, le reste du catalogue à l'alpha.

**Remontées au manager** (pour l'architecte et le level-designer):

- Architecte: brique `lire`; comportement et gabarit de bête d'ambiance; champ `joueurs` de la brique `chantier` (CV/02); aucune vraie lumière ajoutée par ce cahier.
- Level-designer: champs `classe`, `etats`, `heures` des éléments, `type_densite` des arêtes, polygones des vides voulus, et la mesure de la section 1.4 dans `dessiner_plan.py` (tableaux générés); la passe de la section 3 à reprendre à l'Atelier.
