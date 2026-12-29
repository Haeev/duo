# Hautefonte: les six suites secondaires

Auteur: game-designer, 2026-12-04 (corrigé le 2026-12-04 d'après la note de relecture). Six suites mémorables (cahier 6.5 en annonce trois: le commerce en déclin, l'inspectrice, le feuilleton; j'en ajoute trois: la danseuse du dernier bal, qui **prépare Combe-Veilleuse**; le voisin du dessous; le dernier numéro). Cinq suites durent **1 h 15** et une, celle de l'inspectrice, **1 h 30**: **7 h 45 en tout** (cahier 6.4 et Q9: 6 à 8 h de suites secondaires). Chaque étape a sa durée dans les tableaux. Dialogues clés: fichier 07, section 3.

## 0. Règles communes

- **Ouverture et indépendance.** Chaque suite a son **déclencheur** dans l'histoire principale (colonne ci-dessous), jamais l'inverse: aucune étape principale ne cite une suite, et leurs dialogues passent toujours après ceux de l'histoire (priorité 55 contre 60). Elles peuvent se jouer dans l'ordre qu'on veut, deux à la fois.
- **Chacune comporte au moins** une scène où les deux écrans ne montrent pas la même chose et une décision ou une confidence qui change la suite. Côté mécaniques de la ville (fichier 02): les Rapprochements et les correspondances sont employés par au moins deux suites, Midi pile, la Vitrine, le Poste et la Tournée par une au moins (la Vitrine et le Poste sont les plus lourds à régler, la Tournée est « à repenser »: leur donner une deuxième suite attend leur prototype).
- **Saisons.** Toute étape ne demande que des **objets disponibles en toutes saisons** (achat en boutique, pêche du canal, pierres et trouvailles des Puces, plumes de pigeon). Une étape qui voudrait une saison (une fleur, un fruit) propose un **substitut de boutique** le jour même: « la dame du primeur en a toujours une qui a fait un voyage ». Jamais d'attente d'une saison.
- **Horaires.** Chaque objectif affiché dit le lieu et la plage où se passe l'étape (le carnet n'affiche que l'objectif). Une étape dans un lieu à horaires ne se déclenche qu'à l'ouverture; le carnet affiche alors « ouvre lundi à 9 h ». Une scène de nuit qui est ratée se rejoue la nuit suivante.
- **Rattrapage.** Mêmes principes que le fichier 05 section 1: une étape se franchit seul; une mécanique non développée a une variante scène; un refus (« Plus tard ») abrège: l'habitant dit l'essentiel en une réplique et l'étape avance, sans rien perdre; un joueur qui rate deux fois reçoit une main amicale.
- **Récompenses.** Jamais de monnaie d'échange: argent (tarif d'un petit métier), objets, amitié (+50 à l'étape d'une suite où l'habitant joue), meubles, tenues, entrées de collection, recettes.
- **Photos.** Prises avec l'appareil du carnet, sans pellicule ni coût.
- **Faits.** Chaque étape écrit `hautefonte.<suite>.<étape>` (« ouvert », puis « fait »); les faits de fin de suite changent la ville (vitrine rallumée, statue immobile, kiosque qui chante).

| # | Suite | Fichier proposé | S'ouvre quand | Étapes | Durée | Mécanique principale |
|---|---|---|---|---|---|---|
| 1 | Au Bazar Pivoine | `au-bazar-pivoine` | fin de `visa-bazar` (acte 1) | 8 | 1 h 15 | La Vitrine, correspondances (un rendez-vous) |
| 2 | Les affaires de l'inspectrice Aubier | `les-affaires-de-l-inspectrice` | fin de `ecriture-de-nuit` (acte 2) | 15 (3 enquêtes) | 1 h 30 | Rapprochements, correspondances (une filature) |
| 3 | Le feuilleton de minuit | `le-feuilleton-de-minuit` | fin de `visa-radio` (acte 1) | 7 | 1 h 15 | Le Poste |
| 4 | La danseuse du dernier bal | `la-danseuse-du-dernier-bal` | lettre de Solange, après `ecriture-de-nuit` | 7 | 1 h 15 | musique à deux, fouilles, Midi pile |
| 5 | Le voisin du dessous | `le-voisin-du-dessous` | fin de `appartement` (acte 1): la concierge glisse un mot de Lazare | 6 | 1 h 15 | musique à deux, déco |
| 6 | Le dernier numéro | `le-dernier-numero` | fin de l'étape `tournee` (acte 3) | 7 | 1 h 15 | La Tournée (variante scène, mécanique « à repenser ») |

Total: 75 + 90 + 75 + 75 + 75 + 75 = **465 minutes, soit 7 h 45**.

## 1. Au Bazar Pivoine (Odile, Hortense, Philibert, Philomène)

**En une phrase.** Un vieux magasin qui périclite face à un grand magasin, une vitrine qui n'a pas changé depuis trente ans, une patronne qui dit que tout va très bien, et une sœur qui achète en cachette.

**Pourquoi cette histoire.** C'est le **repeuplement** de la ville: la clientèle du commerce aidé grossit à vue d'œil (cahier 4.9), c'est le visage de Hautefonte qui se rallume. Le « rival » n'est pas un ennemi: c'est la sœur; la rivalité tient à une promesse qu'on n'a pas tenue.

| Étape | Objectif affiché | Où et activité | Ce que fait chacun | Objets et saison | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `dix-clients` | « Fais entrer dix clients au Bazar en une journée: Odile n'y croit pas. » | `arcades-bazar`, **La Vitrine**: nouvelle vitrine (thème « Cadeau »), deux coups de feu (10 h 30 et 16 h) | l'un compose la vitrine, l'autre tient le poste fournisseur (stock et envies du jour); ils s'échangent entre les deux coups de feu | articles du Bazar (stock illimité), toute saison | variante scène (Odile compte dix visages) | 12 min |
| `philibert` | « Retrouve Philibert Moineau, le plus grand étalagiste de la ville: il chine à la brocante de Marcel (mardi au samedi, 14 h à 18 h) ou aux Puces le dimanche. » | `arcades-puces` (brocante de Marcel ou Puces selon le jour) | Philibert refuse (« j'ai juré de ne plus toucher une vitrine »); il pose un défi: faire s'arrêter trois passants avec un étal de dix objets de Marcel; l'un dispose, l'autre observe les passants et dit lesquels s'arrêtent | objets de Marcel (prêtés), toute saison | si le défi échoue deux fois, Philibert se vexe et corrige lui-même, en grommelant | 10 min |
| `fournisseurs` | « Rapporte à Odile ses rubans: la passementière des Quais livre à qui se présente avant 17 h (lundi au samedi, ouverte dès 9 h). » | un seul lieu, `quais-passementerie`; **rendez-vous** (correspondances): Odile a coupé son bon en deux moitiés, la passementière ne remet les rubans que contre les deux | chacun reçoit sa moitié du bon (couleurs, longueurs); l'un est au Bazar (Arcades) quand arrive le bon: il rejoint les Quais par la Rapide puis la Ceinture; l'autre l'attend à l'atelier; ils se présentent ensemble avant 17 h | bon d'Odile en deux moitiés (fourni), toute saison | variante scène (la passementière livre elle-même le lendemain); en retard, « demain, même heure » | 10 min |
| `rumeur` | « Odile a fait dire à trois habitués de passer ce matin (Bazar, 9 h à 12 h): Nanou, Raymonde et Léonce viennent chercher leur article. » | une seule scène, `arcades-bazar`; ils en parleront ensuite chacun chez soi (relais de rumeur) | trois **clients spéciaux**: Nanou veut une loupe à manche pour lire les petits caractères, Raymonde un tablier à carreaux, Léonce des torchons; l'un conseille, l'autre prépare le paquet | articles du Bazar | aucun risque; un conseil raté devient un autre cadeau | 8 min |
| `petite-braderie` | « Tiens la caisse du Bazar pendant la petite braderie d'Odile. » | `arcades-bazar`, le trottoir; **La Vitrine**, trois coups de feu enchaînés | caisse (l'un), rayon (l'autre), puis échange | articles, étiquettes de prix (fournies) | **variante scène**: Philomène tient la caisse; les joueurs portent des cartons | 10 min |
| `lettre-galtier` | « Odile a reçu une lettre à l'en-tête des Grands Magasins: lis-la avec elle. » | `arcades-bazar` | la lettre propose d'« acquérir » le Bazar; Philomène remarque que les achats de **« Mme Pétunia »**, la meilleure cliente de la maison depuis vingt ans, sont payés en pièces de 2 € dans une enveloppe qui sent le tilleul, comme la lettre; **Rapprochements léger**: l'un lit le livre de caisse, l'autre la lettre | livre de caisse, enveloppe, lettre | variante scène (Philomène dit tout) | 8 min |
| `les-deux-soeurs` | « Amène Odile au salon de thé de Galtier: une table y est réservée pour deux. » **[à deux]** | `arcades-galtier`, salon de thé | l'un tient Odile par le bras, l'autre parle à Hortense (elle a préparé une phrase pendant vingt ans) | thé, gâteau (offerts) | si la décision n'est pas prise, la scène attend | 9 min |
| `decision` | « Décidez à deux ce que deviennent les deux magasins. » | `arcades-galtier` | choix à deux: **« Un rayon Pivoine chez Galtier »** ou **« Deux vitrines qui se saluent »**; si un joueur ne répond pas dans 8 secondes, le jeu propose « Deux vitrines qui se saluent », réversible jusqu'à la fin de la scène | | | 8 min |

- **Rebond et fin.** Hortense est « Mme Pétunia ». Elle a bâti Galtier **en face du Bazar paternel, sur un ancien entrepôt**, pour avoir quelque chose à regarder; sa table du salon de thé est réservée pour deux depuis trente ans, le jour où les sœurs ont cessé de faire la vitrine ensemble. Odile a gardé la même vitrine pendant ces trente ans pour la même raison. Elles refont la vitrine à deux, enfin; la clientèle du Bazar devient visible à tout le quartier (file dehors, rue des Merciers rallumée).
- **Récompense.** **3 étoiles** de la Vitrine (les deux suivantes se gagnent ailleurs: un deuxième commerce en déclin, l'atelier de passementerie des Quais, que la suite rouvre à la Vitrine); la série de meubles **Pivoine** (papiers peints fleuris, vitrine à gradins, comptoir à tiroirs) à l'étage du Bazar; le mannequin **Aurore** en trophée; 40 € dans le coffre commun; amitié d'Odile, Hortense, Philibert, Philomène; l'**affiche de la grande braderie** (la Grande braderie du printemps devient celle des deux magasins).
- **Débloque.** Philomène au comptoir, la Grande braderie du Bazar (fête), les thèmes de vitrine « Voyage » et « Fête ».
- **Explication raisonnable.** Il n'y a pas de mystère: les clients partent parce que les rues sont plus vastes; ils reviennent quand la vitrine raconte quelque chose.

## 2. Les affaires de l'inspectrice Aubier (trois enquêtes absurdes et tendres)

**En une phrase.** Trois affaires que l'inspectrice classe sous « sans suite » parce qu'elles sont trop drôles pour être sérieuses: le voleur qui ne prend que les chaussures gauches, la statue qui change de pose la nuit, le perroquet qui parle trop.

**Pourquoi.** Elle donne le goût de l'enquête **sans angoisse**, avec les mêmes mécaniques que l'histoire principale (Rapprochements, correspondances), et révèle Aubier: sa neutralité stricte et son carnet des rires.

**Ouverture.** `carte-de-consultant` (5 min): « Passe voir Aubier au commissariat des Quais (8 h à 20 h): elle a trois affaires « sans suite » pour toi. » Dialogue `aubier-consultant`: elle ne remet plus rien (la carte et la loupe sont déjà au carnet depuis l'étape 19 de l'histoire), présente les trois affaires et montre son carnet fermé (« mon carnet personnel, ne l'ouvrez pas »). Les trois enquêtes sont **indépendantes**; chacune donne 6 €, une entrée de collection et une page du Tableau.

### 2.1 Enquête 1: les chaussures gauches (Éloi, Thuy, Mamadou)

| Étape | Objectif affiché | Où et activité | Chacun | Objets et saison | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `plaintes` | « Lis les sept plaintes pour chaussures gauches, chacun trois, et dis ce qu'elles ont en commun. » | commissariat (8 h à 20 h); **Rapprochements** (sept plaintes: adresse, heure, taille) | chacun lit sa pile | documents de la suite | variante scène | 7 min |
| `l-aube` | « Photographie les perrons des Quais à l'aube (4 h 30 à 6 h): l'un guette le pont, l'autre le quai aux Ormes. » | Quais; **photo** (deux postes) | chacun cadre une rive sans voir l'autre | appareil du carnet, toute saison | on peut rejouer chaque aube; la photo rate sans pénalité; on vient par le halage (1 h 31 de jeu: partir vers 3 h) ou l'on dort aux Quais (aucun lieu de sommeil n'y est prévu) | 7 min |
| `la-cache` | « Cherche ce qui brille sous la péniche d'Éloi. » | `quais-ecluse`; **fouilles** (la bêche, sans pelle) | l'un fouille, l'autre lit le plan d'Éloi et guide | la bêche (fournie) | variante scène | 6 min |
| `pirate` | « Demande à Éloi pourquoi son chat a l'air coupable. » | `quais-ecluse` | dialogue: Pirate est **gaucher** et « ne sait prendre que les gauches »; sous la *Marguerite*: dix-neuf chaussures gauches et une vieille chaussure de bal (à la droite introuvable) | | | 4 min |
| `les-rendre` | « Rends les chaussures gauches à leurs propriétaires: dix-neuf sur les Quais. » | Quais; trois petites scènes à deux (un cordonnier, une dame, un facteur) | l'un trouve la bonne personne, l'autre la bonne pointure | chaussures (fournies) | si on en oublie, Pirate les rapporte | 7 min |

- **Fin.** Aubier classe l'affaire « sans suite: gaucher ». La chaussure de bal reste dans le sac: **un indice pour la suite « La danseuse du dernier bal »** (si elle est jouée, Zita la reconnaît).
- **Récompense.** carte postale « Pirate et ses chaussures »; amitié d'Éloi (+30), d'Aubier.

### 2.2 Enquête 2: la statue qui bouge (Philibert, Jo, Cyprien)

| Étape | Objectif | Où et activité | Chacun | Objets | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `la-gantiere` | « Va voir la statue du square du Chardon: les habitants jurent qu'elle bouge. » | `arcades-square`; observation de jour | l'un regarde le visage, l'autre le dos | | variante scène | 5 min |
| `trois-poses` | « Photographie la statue à 22 h 30, à 23 h 30 et à minuit et demi: l'un du toit plat de la remise des jardiniers, au coin sud-est du square (échelle de service), l'autre du banc. » | nuit jouable (10 min réelles, avant 1 h); **photo** | chacun a sa vue; il faut se dire « elle a changé » | appareil du carnet | si on n'est pas là à ces heures, une reconstitution à toute heure; après la pose de 0 h 30, Zita laisse la porte de la cave ouverte et la lampe de la venelle allumée | 10 min |
| `la-filature` | « Un habitué jure avoir vu un homme au grand sac monter aux Quais: suis-le. L'un monte dans la Ceinture de 21 h 48 (Gare), l'autre guette l'arrêt des Arcades. » | **filature** (correspondances): l'homme monte à l'arrêt des Quais à 21 h 58 et descend aux Arcades à 22 h 08 | l'un est dans le tram, l'autre sur le quai des Arcades; ils déduisent où il va avant qu'il y arrive | | aucun échec: si l'homme s'éloigne, on reprend sa trace à l'arrêt suivant; **conclusion au carnet**: « Il traverse vers le square avec un coussin, une thermos et des plis de tissu » (la même chose que l'ancienne fouille du socle) | 8 min |
| `philibert-avoue` | « Demande à Philibert à quoi il joue la nuit (square, dès 23 h). » | square | dialogue: **la Gantière est une enseigne articulée en bois**; Philibert, étalagiste retraité, change sa pose chaque nuit pour la **dernière rame de la Ceinture** (23 h). La Gantière est au bord nord du square, dans l'axe de la rue Basse: Jo la voit 135 m plus loin en traversant la rue, juste avant le tunnel. C'est sa seule vitrine. | | si Philibert n'est pas là, Jo l'avoue | 4 min |

- **Fin.** Aubier ne classe pas: elle **inscrit la statue au registre des curiosités de la ville**, avec Philibert comme gardien; la statue ne change plus de pose en cachette: Philibert la pose ouvertement trois fois par semaine, et la radio l'annonce.
- **Récompense.** la Gantière comme meuble décoratif (articulée); amitié de Philibert (+30), de Jo; un thème de vitrine « Poses ».

### 2.3 Enquête 3: le perroquet témoin (Colonel, Raymonde, Marcel)

| Étape | Objectif | Où et activité | Chacun | Objets | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `colonel` | « Écoute ce que Colonel répète au commissariat (8 h à 20 h): Aubier y voit un code. » | commissariat; dialogue avec le perroquet, **échappé** puis récupéré par Aubier comme témoin: il nichait sur les toits des Halles et répète ce qu'il y a entendu | l'un note les phrases, l'autre note le ton | | | 4 min |
| `les-voix` | « Compare la voix de Colonel avec quatre suspects: l'un a la voix, l'autre le vocabulaire. » | **Rapprochements** (transcription et fiche de voix: grave, « diplomate », « ma Raymonde ») | l'un lit la transcription, l'autre les fiches des quatre | documents | variante scène | 8 min |
| `sous-la-fenetre` | « Écoute sous la fenêtre de Raymonde le soir (dès 21 h): quelqu'un répète. » | `arcades-halles`, 21 h; nuit jouable | l'un guette la ruelle, l'autre le toit | | | 5 min |
| `la-demande` | « Aide Marcel à dire ce qu'il répète depuis onze ans (brocante, mardi au samedi, 14 h à 18 h; Puces le dimanche). » | brocante de Marcel; **choix à deux**: lui souffler la phrase, ou lui acheter une bague à offrir | | une bague (Marcel, 4 €) ou la phrase | si on refuse, Colonel la dit tout seul | 5 min |

- **Fin.** Marcel propose à Raymonde, qui « ne comprend pas, ma petite » pendant dix secondes (Colonel répète la phrase en boucle); elle dit oui en pesant du fromage. Aubier consigne: « Affaire classée: sentiments. »
- **Récompense.** perroquet en cage à poser (meuble), amitié de Marcel, Raymonde; la **première ligne du carnet des rires** est lue: Aubier **rit** (scène de clôture, voir 07).
- **Clôture de la suite.** `le-carnet` (5 min): « Aubier veut te montrer son carnet: elle y a écrit quelque chose. » Elle ouvre le carnet des rires, écrit une ligne, et rit, un seul rire, bref. Récompense: imperméable d'enquêteur (tenue), tampon « consultant », amitié (+50).

Durées: ouverture 5, enquête 1 31, enquête 2 27, enquête 3 22, clôture 5: **90 min**.

## 3. Le feuilleton de minuit (Colombe, Édouard, Édith)

**En une phrase.** Le feuilleton radio le plus écouté de la ville, diffusé chaque nuit depuis trente ans, s'arrête à l'avant-dernier épisode: l'auteur a disparu. On le retrouve, et faute de mieux on joue la fin en direct, à deux, à minuit.

**Pourquoi.** Elle donne le sentiment que **la ville écoute**: tous les habitants suivent le feuilleton, chacun veut une fin. Elle utilise **Le Poste**.

| Étape | Objectif affiché | Où et activité | Chacun | Objets et saison | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `la-panique` | « Écoute Colombe à la radio (6 h à 1 h): le feuilleton s'arrête à l'avant-dernier épisode. » | `hauteurs-radio` | dialogue `colombe-panique`: les auditeurs écrivent, l'auteur a disparu | | | 6 min |
| `les-auditeurs` | « Demande à six habitants quelle fin ils attendent: chacun trois. » | les quatre zones de la ville | **sondage**: fin heureuse, fin drôle, fin ouverte; chacun tient sa moitié du carnet de réponses | | on peut en interroger plus de six | 12 min |
| `la-piste` | « Retrouve Édouard Lamy: il écrit chaque semaine à la radio sous un faux nom. » | **Rapprochements léger**: les lettres du courrier des auditeurs (ruban violet, papier du Bazar) mènent au cabaret | l'un lit les lettres, l'autre les factures de papeterie | | variante scène | 12 min |
| `l-auteur` | « Parle à Édouard, dans la cave du Moineau Gris (cabaret, du mardi au samedi, dès 14 h). » | `arcades-cabaret`, cave | dialogue `edouard-cave`: il est le pianiste « Monsieur Éd. » derrière le rideau; il n'ose pas finir, car **Édith**, l'ancienne voix de Mme Valentine, qu'il connaît, habite sous les glycines, à deux maisons de chez lui, et il lui écrit la nuit « pour la réentendre lire »: finir le feuilleton, c'est perdre la raison de lui écrire | | | 10 min |
| `repetition` | « Répète le feuilleton avec Colombe: l'un au micro, l'autre à la régie. » | studio A; **Le Poste** (deux répétitions) | rôles échangés à la seconde | | variante scène | 15 min |
| `le-direct` | « Joue la fin du feuilleton à minuit: tu es la voix de Mme Valentine; ta moitié fait les bruits. » **[à deux]** | studio A, 23 h 45 à 0 h 20 (installation, direct de minuit à minuit et quart; nuit jouable) | l'un au micro, l'autre à la régie | | variante scène; peut se jouer n'importe quelle nuit | 15 min |
| `le-courrier` | « Lis le courrier du lendemain: la ville a écouté. » | `hauteurs-radio` | | | | 5 min |

- **Décision à deux** (fin de `repetition`): **la fin du feuilleton**, informée par le sondage: « Mme Valentine épouse Gaston » (fin heureuse); « Les deux se trompent d'église » (fin drôle); « Le train repart » (fin ouverte). Aucune n'est mauvaise; la ville la commente chacune différemment (écho dans 12 répliques).
- **Rebond.** La dernière réplique de Mme Valentine est de la voix d'Édith. Si **« Le dernier numéro »** est jouée, Édith est dans le studio (Clovis l'amène) et dit sa ligne elle-même, qu'elle ne peut pas entendre: elle sent la vibration du poste sous la main. Sinon, Colombe la dit avec la voix d'Édith (un enregistrement ancien).
- **Récompense.** casque de régie (tenue), un poste de radio à lampes (meuble), un disque (musique), 10 € par joueur; amitié de Colombe (+50), d'Édouard, d'Édith; le **générique du feuilleton** en collection musique; Édouard et Édith se parlent enfin.
- **Débloque.** les émissions du jeu radiophonique, le journal de 19 h, le Salon de la radio (fête) pour des segments en direct.

## 4. La danseuse du dernier bal (Zita, Lazare, Marcel; prépare Combe-Veilleuse)

**En une phrase.** Une patronne de cabaret fredonne une valse qu'elle n'a jamais retrouvée; on découvre qu'elle devait la danser à seize ans, la nuit où sa famille est partie, par la route de la vallée, avant la fin du bal.

**Pourquoi.** Le cahier annonce pour Combe-Veilleuse (6.6) « Le dernier bal: ... Rebondissement: il manquait une danseuse, et elle est vivante, à Hautefonte. » Cette suite la **pose**, sans jamais dire où est ce village avant la fin de l'histoire (le nom est effacé par une tache d'encre sur le tampon des partitions).

| Étape | Objectif affiché | Où et activité | Chacun | Objets et saison | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `lettre-de-solange` | « Porte la lettre de Solange à Zita Marchetti, au cabaret du Moineau Gris (du mardi au samedi, dès 14 h). » | lettre reçue au cinquième (voir 08, lettres); `arcades-cabaret` | dialogue `zita-accueil`: Solange et Zita étaient « au même vestiaire de théâtre » | lettre | | 8 min |
| `la-valse` | « Aide Zita à retrouver le nom de sa valse: elle ne la fredonne que le soir, au cabaret (du mardi au samedi, dès 14 h; la valse vient à 20 h). » | cabaret, 20 h à 1 h | dialogue: elle fredonne, personne ne sait | | | 11 min |
| `les-trois-pupitres` | « Retrouve trois morceaux de la partition: Zita a invité Lazare, Marcel et Nanou à sa table, au cabaret, du mardi au samedi dès 21 h 30 (après la fermeture du kiosque). » | une seule scène au cabaret; **Rapprochements léger**: trois morceaux se complètent (tampon d'imprimeur de Marcel: « Lyre de ...be-V...use, 1987 »; supplément musical de 1987 de Nanou, pris au kiosque; la main de contrebasse de Lazare: **tenir la contrebasse pendant qu'il accorde**) | chacun voit deux morceaux sur les trois et décrit l'autre à voix haute | objets de Marcel (brocante), supplément musical (kiosque, voir 08) | variante scène | 14 min |
| `la-table-du-fond` | « Sers le coup de feu de midi à la brasserie du Terminus (12 h à 14 h): Zita y vient déjeuner tard, à la table du fond de Léonce. » | `gare-brasserie`; **Midi pile**: un service, plus la table de Léonce, la « table des oubliés » (04), que Zita occupe vers 13 h 40 | l'un en Salle, l'autre en Cuisine; elle fredonne en mangeant, Léonce (qui sait tout par cœur) reconnaît le deuxième couplet | plats du jour | variante scène (Léonce chante le couplet) | 12 min |
| `le-carnet` | « Cherche le programme du dernier bal, dans la cave du cabaret. » | `arcades-cabaret`, cave; **fouilles** (caisses) | l'un cherche, l'autre lit les étiquettes | si on a trouvé la chaussure de bal (enquête 1): Zita la reconnaît | | 10 min |
| `la-generale` | « Joue la valse avec Zita et Lazare: l'un au piano, l'autre à la contrebasse. » **[à deux]** | cabaret; **musique à deux** (duo à quatre touches) | deux instruments, un air | partition reconstituée | variante scène | 12 min |
| `la-promesse` | « Écoute Zita: elle a quelque chose à dire à quelqu'un qu'elle n'a pas vu depuis trente ans. » | cabaret | dialogue de clôture: elle dit qui elle cherche, sans le nommer (« le garçon qui ne savait pas valser ») et donne le programme du bal (l'ordre des airs, « La Dernière » en dernier) | | | 8 min |

- **Fin.** La valse s'appelle **« La Dernière »**. Zita sait enfin le nom de ce qu'elle chantonnait: c'est le dernier air joué au kiosque d'un village « là-haut, dans la montagne ». Elle ne sait pas si le garçon est vivant. Elle ne peut pas partir (le cabaret, les clients), mais elle confie aux gardes le **programme du bal** (l'ordre des airs, « La Dernière » en dernier) et un message: « Dites au chef de la fanfare que j'ai trente ans de retard. Dites-lui que je viendrai. »
- **Récompense.** le programme du bal (objet), la partition « La Dernière » (collection musiques), une robe de bal (tenue), amitié de Zita (+50), de Lazare; le fait `hautefonte.zita.promesse` lu par Combe-Veilleuse.
- **Ce que la suite annonce à Combe-Veilleuse** (détail au fichier 09): le tampon délavé des partitions, le programme du bal, la valse, la promesse.
- **Explication raisonnable.** Une valse se retient mal quand on l'a entendue enfant; on l'invente à moitié.

## 5. Le voisin du dessous (Lazare, Marius)

**En une phrase.** Chaque soir après 22 h, le voisin du dessous tape au plafond; on croit qu'il proteste, il bat la mesure.

**Pourquoi.** C'est une suite du **foyer**: on ne quitte pas l'appartement, la décoration et la musique deviennent le sujet, et un voisin devient un ami. Elle utilise le **mode déco** et la **musique à deux**.

| Étape | Objectif affiché | Où et activité | Chacun | Objets et saison | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `coup-au-plafond` | « Joue un air ce soir au cinquième, après 22 h (balcon, 22 h à 23 h), et écoute ce qui répond. » La concierge a glissé un mot de Lazare après `appartement`: « Jouez donc un soir, après dix heures. » | balcon, 22 h à 23 h; **musique** (3 airs au moins) | l'un joue, l'autre écoute en bas de l'escalier | un harmonica (8 €, kiosque) | si la nuit est ratée, le soir suivant | 14 min |
| `chez-lazare` | « Descends voir ton voisin: il ne proteste peut-être pas. » | `gare-cite`, 4e; scène `le-salon-de-lazare` | dialogue: la contrebasse sous un drap, la place vide de l'accordéoniste; « Marius jouait là. Il est parti. Je tape pour qu'il joue plus longtemps. » | | | 8 min |
| `les-airs-de-marius` | « Retrouve les trois airs de Marius sur les disques de Marcel (brocante, mardi au samedi, 14 h à 18 h; Puces le dimanche). » | un seul lieu, la brocante de Marcel (disques mêlés à d'autres); **Rapprochements léger**: l'air entendu contre le titre de l'étiquette | l'un écoute à la platine, l'autre tient la liste des étiquettes | disques (prêtés), toute saison | variante scène (Marcel les met de côté) | 12 min |
| `trio-au-cinquieme` | « Joue les trois airs avec Lazare, qui monte avec sa contrebasse. » **[à deux]** | appartement; musique à deux, trio | l'un joue la mélodie, l'autre l'accompagnement, Lazare la basse | | | 15 min |
| `concert-sur-le-balcon` | « Donne un concert sur le balcon: les voisins de la cour écoutent. » **[à deux]** | balcon; la cour (concierge, voisins) | | | | 18 min |
| `la-carte-postale` | « Écris à Marius avec Lazare: il habite au bord de la mer. » | table du séjour; lettre | l'un écrit, l'autre dessine | | | 8 min |

- **Fin.** Marius répond le lendemain d'une carte postale, avec sa recette de pissaladière (recette de la ville) et la promesse de venir au **Bal des quais** si on l'invite (fait `hautefonte.marius.invite`); s'il vient, il joue (un accordéoniste).
- **Récompense.** la contrebasse de Lazare en meuble (il la prête), un air de Marius par air (trois entrées de la collection musiques), une plaque « Étage des musiciens » pour la cage d'escalier, amitié de Lazare (+50).
- **Explication.** Rien de mystérieux: on bat la mesure pour un ami qui n'est pas mort, simplement parti, et l'on joue mieux quand on se sait écouté.

## 6. Le dernier numéro (Hector, Clovis, Édith)

**En une phrase.** Le plus vieux journal de la ville va fermer faute de lecteurs; avant de s'arrêter, les gardes composent le dernier numéro avec ce qu'ils ont vécu, le portent à toutes les portes, et la ville s'aperçoit qu'elle y tenait.

**Pourquoi.** Elle fait de **vos propres aventures** la matière d'une suite: le journal imprime les six « unes » que vous avez choisies parmi ce que vous avez fait. Elle emploie **La Tournée**, jouée ici en **variante scène** (la mécanique est marquée « à repenser », voir 02 et 09): l'histoire ne dépend pas d'elle.

| Étape | Objectif affiché | Où et activité | Chacun | Objets et saison | Rattrapage | Durée |
|---|---|---|---|---|---|---|
| `l-imprimerie` | « Passe à l'imprimerie avant 6 h: Hector veut te dire quelque chose. » | `quais-imprimerie` | dialogue `hector-fermeture`: le dernier numéro, « quand la dernière bobine sera usée » (aucune date) | | | 6 min |
| `la-tournee` | « Fais la tournée du matin avec Clovis (6 h à 8 h, départ du garage des triporteurs de l'imprimerie): douze adresses, une histoire chacune. » Hors créneau, Clovis: « Demain, six heures, au garage des triporteurs. » | Quais et Gare (chemin de halage); **La Tournée**, variante scène (mécanique à repenser) | Clovis pédale, l'un regarde à droite, l'autre à gauche, en scène; chaque adresse a une micro-histoire (une dame qui lit la dernière page d'abord, un facteur qui aime le sport) | journaux (fournis) | c'est déjà la variante scène | 12 min |
| `edith` | « Après sa tournée, Clovis monte par la Ceinture de 8 h 10 au Port porter la Gazette à une abonnée qui n'est pas abonnée: rejoins-le chez Édith Sauvage, sous les glycines (Hauteurs, vers 9 h; Édith reçoit de 8 h à 20 h). » | `hauteurs-maison-edith` | scène `edith`: elle est sourde, lit à voix haute, a été la voix de Mme Valentine | | | 8 min |
| `la-une` | « Compose la une du dernier numéro: chacun choisit trois titres parmi ce qu'il a vécu. » **[à deux]** | imprimerie, table de composition | l'un compose le texte, l'autre choisit les photos | les « faits » du duo: photos prises, enquêtes closes, fêtes vécues, suites finies | un seul titre minimal (« La Gazette: dernier jour ») si rien n'est joué | 14 min |
| `la-presse` | « Fais marcher la vieille presse: l'un encre, l'autre feuille. » **[à deux]** | imprimerie | rythme à deux (encre, feuille) | | variante scène | 10 min |
| `la-tournee-speciale` | « Porte le dernier numéro à toutes les portes: chaque adresse va réagir à tes titres (6 h à 8 h, départ du garage des triporteurs; puis Ceinture de 8 h 10 au Port pour les Arcades et les Hauteurs). » | Quais et Gare au triporteur (chemin de halage); les paquets des Arcades et des Hauteurs montent avec Clovis et les gardes dans la Ceinture de 8 h 10 au Port (scène de tram: la conductrice du matin attend à chaque arrêt le temps d'un paquet); **La Tournée**, variante scène (mécanique à repenser) | Clovis pédale, l'un regarde à droite, l'autre à gauche; dans le tram, l'un tient les paquets, l'autre lit les adresses | | c'est déjà la variante scène | 15 min |
| `les-abonnes` | « Retourne à l'imprimerie: Hector a un chiffre à te dire. » | imprimerie | dialogue: le numéro est épuisé en une heure; la Gazette devient **hebdomadaire**: « Un dernier numéro est toujours le premier d'une série. » | | | 10 min |

- **Rebond.** Édith reçoit son exemplaire et lit à voix haute, seule, la phrase des gardes: « Merci d'avoir écouté. » Clovis reste à la porte, la casquette à la main.
- **Récompense.** votre **une** encadrée (décor personnalisé, avec les titres choisis), la casquette de porteur (tenue), un triporteur à poser, 25 € dans le coffre commun; amitié d'Hector (+50), de Clovis, d'Édith, de Nanou.
- **Débloque.** le journal hebdomadaire (lettre chaque semaine); la tournée du samedi et la course de triporteurs restent suspendues à la mécanique repensée de La Tournée (02, 08).
- **Explication.** Un journal ne meurt pas quand personne ne l'achète, mais quand personne ne se sait lu.

## 7. Liens entre les suites (clins d'œil, jamais obligations)

| Si... | Alors... |
|---|---|
| l'enquête 1 (chaussures) est faite avant « La danseuse » | Zita reconnaît la chaussure de bal trouvée sous la péniche |
| l'enquête 2 (statue) est faite avant « Au Bazar » | Philibert est déjà un peu moins fier, Odile glisse « on m'a dit pour la statue » |
| « Le feuilleton » et « Le dernier numéro » sont faits | Édith dit sa ligne elle-même, et la Gazette parle du feuilleton |
| « Le voisin » et « La danseuse » sont faits | Lazare joue la valse de Zita à la contrebasse au Bal des quais |
| l'enquête 3 (perroquet) est faite | Colonel dit la demande de Marcel au conseil, une fois, en galerie |
| « Au Bazar » est faite | les deux sœurs sont côte à côte au conseil |
| tout est fait | la galerie du conseil est pleine: chaque suite a mis une figure |

## Corrections du 2026-12-28

Report des incohérences de `plan/quartiers/README.md` (section 7), variante la plus proche retenue par le manager.

| N° | Avant | Après |
|---|---|---|
| A1 | toit plat des Halles | toit plat de la remise des jardiniers (3 m), à 25 m de la statue |
| A2 | Jo ralentit pour la voir (le tram ne passe pas au square) | Gantière dans l'axe de la rue Basse, vue à 135 m |
| A3 | cabaret fermé avant l'arrivée des joueurs | porte de la cave ouverte, lampe allumée |
| H4 | chez Édith vers 8 h 30 | vers 9 h |
| Q2 | aube de 4 h 30 à 6 h, première Ceinture au Port à 6 h 10 | venir par le halage, partir vers 3 h |
