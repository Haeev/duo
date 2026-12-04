# Combe-Veilleuse: la suite principale, « Ceux qui attendent »

Développement de `cahier-des-charges.md` 6.6 (cinq temps: le quai, les fenêtres, Émile, le terminus à remettre en service, le 5 h 12). Rien n'y contredit le cahier ni Aubrune; les ajouts sont signalés en 09. Durées: tableau unique en 0.1 (repris en 01 §4.3); environ 15 à 17 jours de jeu jusqu'à la Grande Veillée pour un duo médian (jour 30 min, nuit 20 min). Les dialogues de chaque étape sont en 07, repérés par leur identifiant `D-xx`.

## 0. Principes

**Structure.** Prologue, cinq actes, un épilogue en Grande Veillée.

| Acte | Titre | Zones ouvertes | Durée | Fait écrit à la fin |
|---|---|---|---|---|
| Prologue | Le train de nuit | le train | 6 min | `combe.arrive` |
| 1 | Le quai chaud | Terminus, bas de la Grand-Rue | 1 h 20 | `combe.acte1.fini` |
| 2 | Le dernier soir | Grand-Rue entière | 1 h 35 | `combe.acte2.fini` |
| 3 | Le chef de ligne | + Écailles, Tilleuls | 55 min | `combe.acte3.fini` |
| 4 | Le règlement | + Bains, Col; + Aubrune et Hautefonte | 1 h 26, plus les cinq suites (0.1) | `combe.acte4.fini` |
| 5 | 5 h 12 | tout | 58 min | `combe.acte5.fini` |
| Épilogue | La Grande Veillée | tout | 1 h | `combe.fin` |

**Règles de lecture.**
- **Jour ou nuit**: indiqué par étape. Le jour sert à trouver et à réparer; la nuit à comprendre.
- **À deux** (exception propre à Combe-Veilleuse, question au client en 09): tout ce qui demande de percevoir un esprit (scènes d'histoire avec un esprit, témoignages, Veillées, cache-cache, calque de souvenir, jour rejoué) ne se fait qu'à deux, les deux porteurs à moins de 30 m l'un de l'autre (02, section 0).
- **⚑** marque en plus les étapes où les deux agissent **ensemble, au même endroit**, chacun avec sa moitié (Veilleuse ou Cornet). Deux cas: **⚑ scène** (dialogue ou cinématique: l'horloge est figée pendant la scène, cahier 4.3) et **⚑ activité** (mini-jeu ou geste à deux: l'horloge tourne, ou le mini-jeu suit son heure propre, indiquée à l'étape). Liste en 10.
- **Seul**: tout le reste se fait seul pendant que l'autre fait autre chose (cahier 2.1): le jour, les chantiers, la cueillette, les objets de mémoire, les veilleuses de la Grand-Rue (sans leurre ni avertissement). Les mini-jeux de fête se jouent seul, plus lentement: ils sont « plus rapides à deux » (02, section 8).
- **Phrase affichée**: l'objectif exact tel qu'il s'écrit à la page « Histoire » du carnet (toujours une seule phrase, tutoiement).
- **Rattrapage**: toute étape qui peut être ratée a une sortie. Aucune étape ne se ferme. Règle générale: ce qui n'est pas fait attend, sans pénalité, jusqu'au lendemain ou plus; un joueur qui refuse une scène ⚑ peut choisir « Plus tard » (l'horloge continue, la scène est reproposée au prochain soir); un joueur déconnecté fige le monde (cahier 4.11).
- **Saison, météo, heure**: **aucune étape ne dépend d'une saison, d'une météo ni d'un objet saisonnier.** Le moment où le duo arrive à Combe dépend du rythme de jeu (une horloge commune pour les trois lieux): il peut être en plein hiver. Les ressources de l'histoire viennent donc de sources **permanentes** (voir 1). Les poissons de lac, champignons, fleurs, papillons sont des **bonus** et des collections, jamais des pièces obligatoires. Seules contraintes horaires: 20 h 30 à 6 h pour les scènes de nuit, 5 h 12 pour le passage de l'autorail.
- **Aucune étape ne dépend d'un objet que le joueur ne peut plus trouver**: tout consommable de l'histoire est **réassorti** chaque matin à l'armoire de dépannage (T4) jusqu'à 3 exemplaires.
- **Ton**: aucune mort montrée; chaque indice a sa justification; un esprit ne menace jamais.

## 1. Ressources de l'histoire: où se trouve quoi, à quel moment

| Ressource | Source permanente (indépendante de la saison, de l'heure et du temps) | Disponible dès |
|---|---|---|
| Soupe de brume, miche de la veille, thé du quai | gamelle d'Émile sur le marchepied, chaque matin (2 soupes, 1 miche); samovar du quai (thé à volonté) | acte 1 |
| Bûches, bougies, sachets de tisane, pot de graisse, corde de 5 m, cire de veilleur, bouchons de cire | armoire de dépannage (T4): stock de départ + réassort quotidien jusqu'à 3 | acte 1 |
| Planches grises, ardoises, verre, clous, serrures, ferraille, poutres | démontage des 9 ruines vides de souvenirs (03.9), quantités finies mais très larges; plus 2 caisses de la remise T6 | acte 1 (registre foncier au bureau T3) |
| Légumes de brume (ail des brumes, navet bleu, chou de combe, carotte pâle, poireau d'altitude) | potager de la gare (T11), 8 bacs; poussent toute l'année sous la brume (mûrissent en 2 à 6 jours, doublés par temps de brume) | acte 1 (graines à la consigne) |
| Tomme de trente ans, vin blanc de la cave, pain rassis | fruitière G6 (cave fraîche), cave de l'auberge G2, miche d'Émile | acte 2 |
| Herbes (thym de ruine, serpolet de mur, orties de seuil) | pousses sur les murs de ruines, **toute l'année** | acte 1 |
| Vieilles pièces, trésors, fossiles | fouilles des ruines (sols scintillants) | acte 1 |
| Objets de mémoire | dans les maisons de souvenirs (8 lieux), **ramassables de jour** | acte 2 |
| Matériaux d'ardoise | carrière (E1), tas du carreau, ou démontage | acte 3 |
| Graisse de locomotive, manivelle, contrepoids, câble, battant de bronze | remise T6 (caisses), fosse de la plaque T5, tender; épuisables, réassort par Émile (1 pot de graisse par jour) | acte 3 |
| Fil, aiguille, dé | maison des Barral (L4), armoire T4 | acte 3 |
| Flamme | braseros G9, poêle du wagon, lanterne de la Veilleuse | acte 1 |
| Poissons, champignons, fleurs, papillons | lac, sous-bois, prés: **seulement bonus et collections** | acte 4 |

**Rien d'autre n'est requis.** Les prix d'une suite principale sont de l'argent (0,50 à 12 €), des outils déjà en main, ou des objets de cette table.

## 2. Prologue: « Le train de nuit » (6 min) ⚑

- **Déclencheur**: à Hautefonte, dans le bureau 512, on découvre deux billets pour Combe-Veilleuse (fin de la suite de Hautefonte). Un panneau au quai: « Combe-Veilleuse, départ 21 h 30. Train de nuit. Arrivée assurée. »
- **Objectif affiché**: « Monte dans le train de nuit pour Combe-Veilleuse, à deux. »
- **Ce qu'on fait**: monter à deux au quai de Hautefonte (règle du voyage, cahier 4.1). Dans le compartiment, **le Contrôleur Anatole** poinçonne les billets (« Ça fait du bien de poinçonner quelque chose de neuf. ») et prévient: « Combe-Veilleuse. Terminus. Descendre à l'arrêt complet, pas avant, pas après. Là-haut, tout est en retard. Vous aussi, je crois. » On se couche chacun sur une banquette. Aucune interaction de jeu autre que la conversation.
- **Chacun**: le Contrôleur parle à chacun une fois; l'un reçoit la **Veilleuse** en cadeau symbolique (lue seulement en dialogue: « Elle est dans le wagon, ne vous en faites pas. »).
- **Récompense**: rien. **Débloque**: Combe-Veilleuse.
- **Rattrapage**: le voyage se fait quand les deux sont prêts. Le train arrive **toujours au matin** (décision du client, 2026-11-10).
- **Dialogue**: D-01.

## 3. Acte 1: « Le quai chaud » (jours 1 à 2, 1 h 20)

Objectif de l'acte: comprendre où on est et voir pour la première fois ce que la Veilleuse montre.

### A1.1 `quai-du-matin` ⚑ (jour, 6 h 30)
- **Déclencheur**: arrivée du train.
- **Objectif**: « Descends sur le quai: il y a du thé encore chaud. »
- **Ce qu'on fait**: sortir du train (le Contrôleur: « Je regrette. Le terminus ne me remercie jamais. »), découvrir le quai: douze lanternes astiquées, deux tasses, un samovar fumant, un petit mot « Servez-vous. É. ». Boire le thé (Espace): faim +10. Le village est vide, brumeux, silencieux.
- **Chacun**: chacun prend sa tasse; on décrit ce qu'on voit (« il y a du thé! »).
- **Objets**: thé du quai (permanent).
- **Récompense**: une première phrase de ligne: « Quelqu'un entretient ce quai. »
- **Débloque**: A1.2. **Rattrapage**: aucun besoin.
- **Dialogue**: D-02.

### A1.2 `wagon` (jour)
- **Objectif**: « Va voir le wagon de service sur la voie de garage: c'est ton logement. »
- **Ce qu'on fait**: monter dans le wagon (T7), trouver **la Veilleuse** allumée sur son crochet, **le Cornet** sur la table, **le mot d'Émile n° 1** (D-03), les couvertures, les bûches. Allumer le poêle. Chacun prend un des deux objets.
- **Objets**: Veilleuse, Cornet, appareil photo (mot d'Émile n° 1: « Pour les portraits. Ils n'ont jamais eu de photographe. »), bouchons de cire, couvertures, six bûches.
- **Récompense**: le **logement**; le **coffre commun** (T4, accessible). **Débloque**: A1.3, la carte du Terminus.
- **Rattrapage**: aucun.

### A1.3 `terminus-de-jour` (jour)
- **Objectif**: « Explore le Terminus: le bureau du chef de gare, la consigne, la halle et la plaque tournante. »
- **Ce qu'on fait**: visiter quatre lieux (T3, T4, T2, T5). On y trouve: **le registre foncier** (T3), **les graines de brume** (T4), **le Livre de réclamations** sur le guichet (T2, vide de jour), un panneau « Plaque tournante: hors service ». On sème le potager (T11).
- **Chacun**: partage libre: l'un cherche dans le bureau, l'autre à la consigne; ils s'annoncent leurs trouvailles.
- **Objets**: registre foncier, graines (8 espèces), plan cadastral.
- **Récompense**: onglet « Village » du carnet; l'**établi** (T6) accessible; 6 € de prime de garde (caisse d'Émile). **Débloque**: A1.4.
- **Rattrapage**: les quatre lieux peuvent se visiter à n'importe quelle heure du jour.

### A1.4 `fenetres` ⚑ (nuit, 20 h 30)
- **Déclencheur**: 20 h 30, au quai, les deux joueurs avec **la Veilleuse et le Cornet**.
- **Objectif**: « À la nuit, reste sur le quai avec la Veilleuse et le Cornet: les fenêtres vont s'allumer. »
- **Ce qu'on fait**: scène: les fenêtres de la pente s'allument une à une en vert d'eau pâle. L'un tient la Veilleuse et **voit** pour la première fois Théophile; l'autre, au Cornet, **entend** « Mesdames et messieurs, le train de 5 h 12 est annoncé avec un retard indéterminé » mais ne voit rien. Tutoriel de l'**échange**: les deux doivent passer les rôles (la scène attend). Ils vérifient: « Je vois un homme en casquette! » « Moi, je l'entends. »
- **Chacun**: les deux rôles tour à tour (obligatoire: la scène ne se termine que quand les deux ont tenu la Veilleuse au moins 15 secondes).
- **Récompense**: le premier **Portrait de veille** (photo de Théophile au viseur: appareil photo donné par Émile dans le wagon au jour 1). **Débloque**: A1.5.
- **Rattrapage**: si les deux ne sont pas au quai à 21 h, la scène se rejoue au soir suivant; sinon, on peut la déclencher à n'importe quelle heure de nuit en revenant au quai.
- **Dialogue**: D-04.

### A1.5 `theophile-accueil` (nuit)
- **Objectif**: « Parle à l'homme en casquette: il t'a dit que tu étais en retard. »
- **Ce qu'on fait**: conversation avec Théophile (chacun la sienne, une fois). Il demande les papiers; les **lettres d'embauche poinçonnées** (déjà en poche depuis Aubrune) font effet: « Des gardes? On n'attendait plus de gardes. On attendait un train. » Il indique la salle d'attente et le comité. Il parle d'un « vivant » qui laisse le thé et monte au château d'eau.
- **Chacun**: chacun lit ses répliques de `parole`; les `mime` (il tape du pied, regarde la pendule) ne sont lus que par qui tient la Veilleuse.
- **Récompense**: amitié de Théophile (+50). **Débloque**: A1.6.
- **Rattrapage**: aucun.

### A1.6 `comite` ⚑ (nuit)
- **Objectif**: « Présente-toi au comité de réclamation, dans la salle d'attente. »
- **Ce qu'on fait**: scène dans la halle T2: Aglaé préside, assistée de Zénaïde, Oscar, Anselme (silhouettes assises). Elle lit la réclamation n° 11 482. **On demande aux deux joueurs de signer le Livre** (le livre est vide de jour, plein de nuit): chacun écrit **sa** réclamation en choisissant une des quatre formulations. Fonction: tutoriel du choix de dialogue, présentation de quatre esprits.
- **Chacun**: l'un voit qui parle (mimes, qui regarde qui); l'autre entend la liste (les chuchotements d'Oscar: « Ne signe pas: elle va tout noter. »).
- **Récompense**: le **Livre de réclamations** (collection: les 12 réclamations de Combe, 08.3), amitié d'Aglaé (+50). **Débloque**: A1.7.
- **Rattrapage**: aucun.

### A1.7 `premiere-veilleuse` ⚑ (nuit, avant minuit)
- **Objectif**: « Descends à la placette de la Grand-Rue: quelqu'un y attend dans le noir. »
- **Ce qu'on fait**: Barthélemy (visible à la Veilleuse) montre la Grand-Rue sans lumière. Il explique qu'il ne peut pas tenir une flamme: il offre l'**allumoir**. On allume les **huit premières veilleuses** (tutoriel 02, mécanique 2) en gérant **un premier soupir** (l'un le voit venir, l'autre abrite).
- **Chacun**: la Veilleuse voit les soupirs et crie; le Cornet allume (ou abrite).
- **Objets**: allumoir (outil), braseros, huit veilleuses.
- **Récompense**: allumoir, amitié de Barthélemy (+50), 1,50 €. **Débloque**: A1.8.
- **Rattrapage**: l'activité se rejoue tous les soirs; la scène d'introduction se déclenche une fois.

### A1.8 `l-attente` ⚑ (nuit, 5 h)
- **Objectif**: « Retourne sur le quai avant 5 h 12: tout le terminus attend le train. »
- **Ce qu'on fait**: scène: tous les esprits se rangent sur le quai; Théophile annonce. À 5 h 12, la **voie de brume** fleurit au-delà du heurtoir; **un autorail crème passe en trombe sans s'arrêter**, le Contrôleur salue du marchepied. Un soupir général: « Il m'a salué. Il est passé. » Aglaé inscrit une réclamation.
- **Chacun**: la Veilleuse voit l'autorail, le Contrôleur et ses gestes; le Cornet entend le roulement, le sifflet et les commentaires (chuchotés par Oscar: « Il ralentit toujours à l'endroit où personne ne peut monter. »).
- **Récompense**: la photo « Le terminus à 5 h 12 » (collection), l'**onglet des voyageurs** du carnet. **Fait**: `combe.acte1.fini`. **Débloque**: l'acte 2 par le mot d'Émile n° 2 (« Maintenant, écoutez. »).
- **Rattrapage**: manqué ou dormi, la scène se rejoue la nuit suivante (tout est répété chaque nuit); l'étape se franchit dès qu'un joueur l'a vue.
- **Dialogue**: D-05.

## 4. Acte 2: « Le dernier soir » (jours 3 à 6, 1 h 50)

Objectif de l'acte: découvrir **pourquoi les vivants sont partis** (« On ne s'entendait plus dormir ») et rendre l'explication aux voyageurs.

### A2.1 `dossier-ouvert` (jour)
- **Déclencheur**: le mot d'Émile n° 2 au matin du jour 3, avec le **Dossier du dernier soir** (une page du carnet).
- **Objectif**: « Rassemble quatre pièces pour savoir pourquoi les habitants sont partis: le rapport de la docteure, le registre du facteur, le livre d'or de l'auberge, le cahier du tabac. »
- **Ce qu'on fait**: recevoir le dossier; quatre pièces à trouver (A2.2 à A2.5), en parallèle et dans n'importe quel ordre, de jour ou de nuit.
- **Chacun**: partage libre.

### A2.2 `rapport` (Ernestine, dispensaire G4)
- **Objectif**: « Trouve le rapport de salubrité de la docteure, dans l'armoire du dispensaire. »
- **Ce qu'on fait**: le jour, trouver **l'armoire** (objet de mémoire n° 1, tutoriel du fil). La nuit, Ernestine (visible à la Veilleuse) refuse de le montrer: « Je n'ai rien signé. » On lui sert une **tisane de brume** (vapeur: tournée de la tisane en miniature) pour qu'elle consente à le lire. Elle en lit trois lignes (chuchotées).
- **Objets**: tisane (armoire T4), objet de mémoire n° 1 (rapport, dispensaire).
- **Récompense**: pièce n° 1 « 31 plaintes de bruit en 1987 »; amitié d'Ernestine (+50). **Rattrapage**: sans tisane, l'armoire d'Émile en refournit; si on rate la scène de nuit, elle se reprend le soir suivant.

### A2.3 `registre` (Anselme, poste G3)
- **Objectif**: « Ouvre le casier n° 31 de la poste: le registre de réexpédition du facteur. »
- **Ce qu'on fait**: la clé est sur le crochet derrière le comptoir de la poste (jour). Le registre indique pour chaque famille l'adresse de réexpédition: **31 familles, 31 départs de 1987 à 2004**; dernière note: « Merci pour votre accueil. Désolés pour le bruit. » De nuit, Anselme parle de sa tournée. Parmi les départs: « Arnaud, Mme Josette et Lucie, 11 ans: réexpédier à Hautefonte ». Le joueur peut faire le lien avec Lucie d'Aubrune, ou pas (aucune conséquence ici).
- **Récompense**: pièce n° 2 « 31 familles, la dernière en 2004 »; amitié d'Anselme (+50); ouverture de la suite « Le facteur qui ne sait pas » (06). **Rattrapage**: aucun.

### A2.4 `livre-d-or` (Zénaïde, auberge G2)
- **Objectif**: « Descends à la cave de l'auberge chercher le livre d'or, et goûte la fondue pour Zénaïde. »
- **Ce qu'on fait**: de jour, trouver le livre d'or (objet de mémoire). De nuit, Zénaïde fait goûter sa fondue (un petit essai de la « fondue à deux » qui sera pleinement jouée dans sa suite). On lit ses mots d'or: « Nuit blanche. Cuisine divine. », « Adorable village. Impossible de dormir. »
- **Objets**: livre d'or, une cuillerée de fondue (vapeur, non consommable).
- **Récompense**: pièce n° 3 « Cuisine divine, nuit blanche »; amitié de Zénaïde (+50); ouverture de sa suite (06). **Rattrapage**: si on ne goûte pas, elle reproposera; la pièce s'obtient aussi par le livre seul.

### A2.5 `cahier-du-tabac` (Oscar, G5)
- **Objectif**: « Lis le cahier de comptes du tabac: Oscar y notait les plaintes des voisins. »
- **Ce qu'on fait**: de jour, ouvrir le **cahier de comptes** (objet de mémoire); de nuit, Oscar nie tout (« Le bruit? Quel bruit? »), puis tente de gruger. On le surprend à la table de cartes: première **partie rapide** (tutoriel de la Table de veille, 08.2) avec une manche perdue exprès pour le mettre en confiance.
- **Récompense**: pièce n° 4 « Les cartes tard le soir: onze avis d'huissier amusés »; amitié d'Oscar (+50); ouverture de sa suite (06). **Rattrapage**: aucun.

### A2.6 `toute-la-rue` ⚑ (nuit, avant minuit)
- **Objectif**: « Allume les vingt-quatre veilleuses de la Grand-Rue en une seule nuit. »
- **Ce qu'on fait**: l'activité complète (02, mécanique 2) en trois tronçons. Sans échec: au bout de la nuit, on a allumé autant qu'on a pu; **cette étape ne se franchit qu'à 24**, mais s'essaie chaque soir.
- **Chacun**: le Cornet allume (et abrite), la Veilleuse voit les soupirs et fait le leurre.
- **Objets**: allumoir, braseros.
- **Récompense**: **Éveil de la Grand-Rue** (palette chaude, fenêtres ambre), amitié de Barthélemy (+50), 6 €, une pièce de décor « veilleuse en cuivre » (posable). **Rattrapage**: Coup de pouce et Grand coup de pouce rendent la rue plus facile; on peut s'y reprendre sans limite.

### A2.7 `le-constat` ⚑ (nuit)
- **Déclencheur**: les quatre pièces du dossier (A2.2 à A2.5) rassemblées.
- **Objectif**: « Présente le dossier au comité de réclamation: ils méritent de savoir. »
- **Ce qu'on fait**: scène dans la halle: Aglaé convoque le comité; on lit les quatre pièces; le groupe comprend que **c'est leur présence qui a fait partir les vivants** (pas par peur: par insomnie). Gêne, mouchoirs, un « Pardon, on aurait dû faire moins de bruit. »; Zénaïde: « J'ai peut-être dit trop fort que mon plat était bon. »; Oscar: « Je triche *discrètement*, maintenant. » Théophile, de dos: « Quelqu'un le savait. Quelqu'un a laissé faire. » Aglaé: « Il nous a laissés dans l'ignorance. Je le consigne. »
- **Chacun**: la Veilleuse voit les mimiques (on rit des gestes); le Cornet entend ce qu'ils murmurent entre eux (la colère devient une farce).
- **Récompense**: la carte du village se complète des quatre « quartiers de bruit »; amitié de tous (+20). **Fait**: `combe.acte2.fini`.
- **Rattrapage**: aucun.
- **Dialogue**: D-06.

## 5. Acte 3: « Le chef de ligne » (jours 6 à 8, 1 h 40)

Objectif: rencontrer Émile, comprendre la règle des deux et la vérité sur les lettres.

### A3.1 `greve` ⚑ (nuit)
- **Déclencheur**: A2.7 fait; à 20 h 30, **plus personne sur le quai**.
- **Objectif**: « Les voyageurs ne bougent plus: va voir Aglaé, devant le château d'eau. »
- **Ce qu'on fait**: scène: tous les esprits sont assis au pied du château d'eau, avec des pancartes de craie (« UN RETARD, ÇA SE JUSTIFIE »). La porte du château d'eau est fermée de l'intérieur. Aglaé: « Nous resterons ici jusqu'à ce que le vivant se justifie. » Les joueurs sont chargés de lui **faire passer le message**.
- **Chacun**: l'un voit la pancarte et les visages, l'autre entend le brouhaha: ils se disent ce qu'ils perçoivent.
- **Récompense**: rien. **Débloque**: A3.2.
- **Rattrapage**: aucun.

### A3.2 `explication` ⚑ (nuit; **Veillée d'interprète n° 1**)
- **Objectif**: « Frappe à la porte du château d'eau et sers d'interprète: l'homme qui est derrière n'entend personne. »
- **Ce qu'on fait**: interprètes (02, mécanique 4) entre **Émile** (vivant, derrière la porte, qui entend les joueurs et personne d'autre) et les voyageurs (qui entendent tout). Quatre tours: « Qui est là? » (on se nomme), « Les voyageurs demandent pourquoi le train n'est pas venu » (le message d'Aglaé), « Il répond qu'il ne les a jamais vus » (le geste de Théophile: il enlève sa casquette), « Il leur demande pardon » (le dernier tour: le geste et le mot en deux moitiés). La porte s'ouvre à la fin.
- **Chacun**: la Veilleuse voit les gestes des voyageurs, le Cornet lit les mots (chuchotés par Aglaé); le premier tour est facile (une seule indication), le dernier demande de croiser deux indices.
- **Récompense**: **la porte du château d'eau**. Amitié d'Émile. **Rattrapage**: autant de tours que nécessaire; Coup de pouce, Grand coup de pouce.
- **Dialogue**: D-07.

### A3.3 `emile-descend` ⚑ (nuit)
- **Objectif**: « Monte dans le château d'eau: Émile Lacombe est là, enfin. »
- **Ce qu'on fait**: l'escalier de fonte, la guérite en haut: un vieil homme, une pipe éteinte, un lit de camp, une longue-vue, **une pile de brouillons de lettres** (les copies carbone) sur la table. Premier échange (D-08). Émile **descend sur le quai avec les joueurs**: il demande: « Lequel de vous tient le Cornet? » On lui **prête** le Cornet: il entend **les voyageurs** pour la première fois en trente ans. « Je vous entends. » Aglaé: « Trente ans, deux mois, quatre jours. » Émile prend la parole: l'**annonce du retard**.
- **Chacun**: l'un lui prête le Cornet (c'est le moment le plus fort du lieu: on retient son souffle), l'autre, à la Veilleuse, **voit** les voyageurs lui répondre.
- **Récompense**: amitié des voyageurs (+30). **Débloque**: A3.4. **Fait**: `combe.emile.descend`.
- **Rattrapage**: aucun.
- **Dialogue**: D-08, D-09.

### A3.4 `verite-des-lettres` ⚑ (nuit, au wagon)
- **Objectif**: « Prends un thé avec Émile au wagon: il a quatre cents lettres à t'expliquer. »
- **Ce qu'on fait**: scène du thé: Émile raconte (D-10): les **417 lettres** de trente ans (aux anciens de la Compagnie, aux petites annonces), la règle des deux (article 1), le **wagon** préparé, **pourquoi pas Firmin** (« Il aurait dit oui, et il aurait laissé son quai »), **pourquoi vous**: « Vous avez répondu. Chacun de votre côté, avec une ligne identique: que vous ne viendriez pas sans l'autre. » (PROPOSITION: voir 09.) Il remet **le Règlement de la halte de nuit** et **la clé de la maison du chef de gare**.
- **Chacun**: l'un tient la Veilleuse (voit Émile s'émouvoir), l'autre le Cornet (entend ses murmures, que l'autre ne peut lire).
- **Récompense**: le **Règlement** (page du carnet « Remettre la halte en service »), la clé de T10. **Débloque**: A3.5, A3.6.
- **Rattrapage**: aucun.
- **Dialogue**: D-10.

### A3.5 `les-voyageurs-d-en-haut` (nuit)
- **Objectif**: « Salue les voyageurs des Écailles et des Tilleuls: sept personnes t'attendent. »
- **Ce qu'on fait**: les Écailles et les Tilleuls s'ouvrent. Cinq rencontres de cinq minutes (Gaétan, Titouan et Mélie, Clothilde, Amédée, Joseph et Léontine), chacune présentant la suite correspondante. **Cette étape ne se franchit que quand les cinq ont été saluées**.
- **Chacun**: partage libre; les deux peuvent se retrouver pour comparer.
- **Récompense**: ouverture des quatre suites des deux étages (06), les **cachettes de cache-cache** et la **crémaillère** (chantier, étape A3.6), amitié de chacun (+50). **Rattrapage**: aucun.

### A3.6 `la-maison-du-chef-de-gare` (jour)
- **Objectif**: « Remets le toit de la maison du chef de gare: il faut quatorze ardoises. »
- **Ce qu'on fait**: avec la clé d'Émile, on entre dans T10 (la ruine). **Chantier de jour** à deux (3 à 8 min): démonter une ruine vide de souvenirs, rapporter les ardoises, poser le toit (l'un tient l'échelle, l'autre pose). Au passage, on peut aussi remettre la **crémaillère** en état (chantier facultatif, 40 min).
- **Chacun**: l'un sur l'échelle, l'autre au sol; ils s'annoncent « un peu plus à droite ».
- **Objets**: 14 ardoises (ruines), 6 poutres (remise T6), marteau.
- **Récompense**: la maison est **hors d'eau**: le rez-de-chaussée devient visitable; **second logement** (réservé: se meuble à l'acte 4, suite de Théophile). **Fait**: `combe.acte3.fini`.
- **Rattrapage**: démonter plusieurs ruines si l'une est épuisée; Émile apporte 6 ardoises de plus si le duo bloque.

## 6. Acte 4: « Le règlement » (jours 8 à 13, 1 h 10 + suites)

Le **Règlement de la halte de nuit** liste ce qu'il faut pour que l'autorail s'arrête. Il se compose de huit conditions, toutes affichées au carnet:

| # | Condition | Fournie par |
|---|---|---|
| 1 | la plaque tournante en service | suite de Théophile (Célestin) |
| 2 | le contre-ordre de 1987 levé | suite de Théophile (Hautefonte) |
| 3 | la pendule du terminus retenue à 5 h 11 | A4.3 |
| 4 | la cloche des brumes remise en service | A4.4 |
| 5 | une réclamation classée (Aglaé) | A4.5 |
| 6 | **cinq voyageurs prêts**, un par étage (Terminus, Grand-Rue, Écailles, Tilleuls, Bains) | A4.6 |
| 7 | la flamme des trois gares | A4.1 (Tournée) |
| 8 | la répétition à deux | A5.3 |

### A4.1 `tournee-des-trois-gares` (jour; trois voyages)
- **Déclencheur**: A3.6 fait; le Règlement ouvert.
- **Objectif**: « Redescends la ligne: Aubrune te doit une flamme, Hautefonte une signature. »
- **Ce qu'on fait**: reprendre le train vers **Aubrune** (A4.1a), puis **Hautefonte** (A4.1b), puis retour à Combe. La page « Courses de la ligne » du carnet liste tout ce qu'on doit rapporter selon les suites déjà ouvertes (Anselme, Célestin, Théophile, Aglaé, la pendule, la cloche): le duo ne peut pas oublier une course (on peut aussi y retourner plus tard).
- **A4.1a Aubrune** (voir D-30 à D-34): **Firmin**: la **flamme d'Aubrune**, un lumignon allumé au poêle de son bureau (« Ma veilleuse de bureau n'a jamais été éteinte: c'est mon horaire. ») qu'on porte dans la coquille d'œuf des lumignons; il reçoit la nouvelle qu'Émile est vivant (D-30). **Lucie**: la **décharge du sac postal** signée et le mot du père (D-31). **Marthe**: la **réponse à Célestin** (carte postale avec le « h ») et la **méthode de la cloche des brumes** (D-32). **Ambroise**: le **cran d'arrêt** de laiton qui retient une grande pendule à l'heure qu'on veut (D-33). Chacun d'eux dit qu'il **viendra samedi** pour la Grande Veillée: ils reçoivent une invitation d'Émile.
- **A4.1b Hautefonte** (voir D-35 à D-38): **l'archiviste**: le **contre-ordre** de 1987, rédigé la veille, qu'il signe en s'excusant (PROPOSITION de pont, 09.2); **le directeur**: la **lettre de regrets** destinée à Aglaé (« La Compagnie regrette que le thé ait refroidi ») (09.2); **le bureau 512**: la **flamme de Hautefonte**, une petite lampe verte allumée sur la machine à écrire. Optionnel: Rosine (la danseuse manquante, 06, Le dernier bal).
- **Chacun**: on se partage les visites (l'un va voir Marthe, l'autre Ambroise, puis on se retrouve chez Firmin et chez Lucie); rien n'est « pour un seul ».
- **Objets**: flamme d'Aubrune, flamme de Hautefonte, décharge, carte de Marthe, cran d'arrêt, contre-ordre, lettre de regrets.
- **Récompense**: les objets; amitié des visités (+20); les **invitations** à la Grande Veillée.
- **Rattrapage**: tout objet oublié se rapporte plus tard par un nouveau voyage; Combe-Veilleuse reste intact (pas de délai); le duo peut interrompre la tournée à tout moment.

### A4.2 `plaque-tournante` ⚑ (nuit puis jour; détail dans la suite de Théophile, 06.8)
- **Objectif**: « Remets la plaque tournante en service avec Célestin, l'aiguilleur de la cabine. »
- **Ce qu'on fait**: dégripper la plaque (graisse de la remise), poser la manivelle (fosse), caler quatre contrepoids d'ardoise; Célestin chuchote les noms des leviers au Cornet pendant que la Veilleuse voit où poser les mains.
- **Récompense**: condition n° 1; amitié de Célestin (+50). **Rattrapage**: graisse réassortie chaque jour.

### A4.3 `la-pendule` ⚑ (jour et nuit)
- **Objectif**: « Remets la pendule de la halle en marche, mais garde-la à 5 h 11. »
- **Ce qu'on fait**: dans la halle T2, la pendule est arrêtée à **5 h 11**. Émile l'a arrêtée lui-même, la nuit de la fermeture: « Tant que la pendule dit 5 h 11, le 5 h 12 n'est pas en retard. » Il faut la remonter (la clé est à la consigne), poser le **cran d'arrêt d'Ambroise** pour la retenir à l'heure exacte. À 5 h 11 de la grande nuit, on retirera le cran (A5.5).
- **Chacun**: l'un tient l'échelle et lit les rouages, l'autre pose le cran (deux mains, une minute).
- **Objets**: cran d'arrêt (Tournée), clé de la pendule (T4). **Récompense**: pendule en état. **Rattrapage**: sans le cran, le Contrôleur en laisse un à la consigne après le deuxième passage de l'autorail (Anatole le glisse chaque nuit dans la boîte de la consigne: « Article 7 »).

### A4.4 `la-cloche-des-brumes` ⚑ (jour)
- **Objectif**: « Monte au col et remets la cloche des brumes en service. »
- **Ce qu'on fait**: sentier du col (B6 ouvert). Le clocheton (C2): remplacer la corde (corde de la remise), poser le battant de bronze, **tirer en cadence** avec la méthode de Marthe: « un coup, trois respirations, un coup ». À deux, en alternant.
- **Chacun**: l'un tire, l'autre compte les respirations à voix haute; ils s'échangent.
- **Objets**: corde (remise), battant (remise), méthode de Marthe (Tournée). **Récompense**: la cloche sonne; **Rattrapage**: la méthode manquante est remplacée par Émile (« Je ne l'ai jamais bien su: je tire et je compte »): la fenêtre de rythme est plus large.

### A4.5 `la-reclamation-classee` (nuit)
- **Objectif**: « Lis à Aglaé la lettre de regrets de la Compagnie. »
- **Ce qu'on fait**: en comité, lecture de la **lettre du directeur** (lue à deux voix, un paragraphe chacun); Aglaé tamponne « Classée. » Elle cède son droit de président à Théophile.
- **Récompense**: billet d'Aglaé (la voyageuse de première classe); amitié (+50). **Rattrapage**: la lettre se rapporte par la Tournée.

### A4.6 `les-cinq-voyageurs` (jour et nuit; les suites)
- **Objectif** (page « Voyageurs à renseigner »): « Mets cinq voyageurs en état de partir: un par étage. »
- **Les cinq**: Terminus (Théophile: « Le coup de sifflet »), Grand-Rue (une suite au choix: Zénaïde, Anselme ou Oscar), Écailles (une suite au choix: Gaétan ou Titouan et Mélie), Tilleuls (Amédée: « Le dernier bal »), Bains (Ernestine: « L'ordonnance du lac »). Détail et récompenses: 06.
- **Récompense**: un billet par suite dénouée, le quartier passe en **Éveil**, et la **première visite d'un vivant** (un soir).
- **Rattrapage**: les suites non choisies restent ouvertes pour plus tard. Une suite entamée peut être laissée en l'état.

### A4.7 `service` (nuit)
- **Déclencheur**: les huit conditions du Règlement cochées, sauf la répétition (A5.3).
- **Objectif**: « Dis à Émile que la halte est en service: il choisira la nuit. »
- **Ce qu'on fait**: l'annoncer à Émile au quai. Il fixe: « Ce soir. » La **nuit du premier départ** commence à 20 h 30 le soir même (ou le lendemain si l'heure est passée).
- **Fait**: `combe.acte4.fini`. **Rattrapage**: aucun.

## 7. Acte 5: « 5 h 12 » (1 h 40)

### A5.1 `la-veilleuse-du-col` ⚑ (crépuscule)
- **Objectif**: « Monte au col avec Émile et rallume la Veilleuse avec les trois flammes. »
- **Ce qu'on fait**: avec Émile et **Barthélemy** (visible à la Veilleuse, entendu au Cornet), on monte à la **Veilleuse de pierre** (C1). La lanterne à trois chambres reçoit **trois flammes**: celle d'Aubrune (un joueur la porte dans sa coquille), celle de Hautefonte (l'autre), celle de Combe (Émile, d'une pipe). **Interprètes** (Veillée n° 12): Barthélemy parle à Émile par les joueurs: « Dis-lui que c'est moi qui l'ai éteinte, en 1993. »; Émile: « Elle n'était pas éteinte, elle attendait. » La Veilleuse du col s'allume: **les rails de brume** se dessinent jusqu'au col.
- **Chacun**: l'un porte la flamme d'un lieu, l'autre celle d'un autre: ils les posent **ensemble** (Espace dans la même seconde), Émile pose la troisième.
- **Récompense**: la Veilleuse du col est allumée, **Éveil du Col**, amitié de Barthélemy et d'Émile (+50), photo « La Veilleuse du col ». **Rattrapage**: si une flamme manque (on n'a pas fait la Tournée), le Contrôleur laisse à la consigne un lumignon de « secours » et le rituel se fait à deux flammes; le col reste en Brume.
- **Dialogue**: D-40.

### A5.2 `le-the-des-voyageurs` ⚑ (nuit)
- **Objectif**: « Prépare un thé pour tous les voyageurs avant le départ: ceux qui montent et ceux qui restent. »
- **Ce qu'on fait**: servir **le thé du quai** à tous (vapeur), dans la halle; chacun prend sa tasse; les mots d'adieu se disent (**adieux anticipés**): Aglaé donne la présidence, Zénaïde apporte sa fondue (à goûter pour de vrai), Oscar rend les cartes, les enfants se cachent derrière Émile.
- **Chacun**: l'un verse, l'autre porte (deux plateaux), la Veilleuse voit les cadeaux qu'on fait aux voyageurs, le Cornet entend ce qu'ils murmurent.
- **Récompense**: amitié (+20 à tous). **Rattrapage**: aucun.

### A5.3 `repetition` ⚑ (nuit, 5 h)
- **Objectif**: « Répète les gestes de la nuit avec Émile: voie ouverte, Veilleuse haute, Cornet tendu. »
- **Ce qu'on fait**: Émile explique les trois gestes: **« Voie ouverte! »** (on tourne le heurtoir mobile), **« Veilleuse haute! »** (on lève la Veilleuse, 3 secondes), **« Cornet tendu! »** (on tend l'oreille vers la voie). Ils sont dits à voix haute, en cadence, à deux. Théophile fait le métronome.
- **Chacun**: un geste chacun; on s'échange; chacun fait les trois; la répétition se valide quand chacun a fait chaque geste une fois à l'heure.
- **Récompense**: la condition n° 8. **Rattrapage**: Coup de pouce élargit la fenêtre.

### A5.4 `5h11` ⚑ (nuit, 5 h 11)
- **Objectif**: « À 5 h 11 pile, retire le cran d'arrêt de la pendule. »
- **Ce qu'on fait**: devant la pendule (T2) en présence d'Émile et de Théophile (qui lit le contre-ordre à voix haute, la voix cassée). **Retirer le cran** (Espace) précisément à 5 h 11: la pendule repart. L'autorail arrivera **à l'heure**.
- **Chacun**: un joueur retire le cran, l'autre annonce « maintenant! » en regardant le cadran à la Veilleuse (la minute exacte): le moment demande de la précision (fenêtre de 2 secondes, Coup de pouce 3 s).
- **Récompense**: la pendule marche. **Rattrapage**: ratée, on peut relever le cran avant et recommencer: l'autorail passera « à l'heure » dès que la pendule aura 5 h 12 en synchronie (le Contrôleur attend).

### A5.5 `l-autorail-s-arrete` ⚑ (nuit, 5 h 12; **scène forte**)
- **Objectif**: « À 5 h 12, lève la Veilleuse: le train va s'arrêter. »
- **Ce qu'on fait**: les trois gestes en direct. L'**autorail crème** arrive, **s'arrête dans un soupir de freins** devant le quai. Le Contrôleur descend et regarde sa montre: « À l'heure. Pour une fois, on ne dira pas que c'est ma faute. » Il lit la liste (D-41): Aglaé monte la première (première classe: elle exige le compartiment), puis Théophile (qui **donne le coup de sifflet de départ**, le geste manquant), Gaétan ou les enfants, Amédée, Joseph et Léontine, Ernestine (qui s'endort sur la banquette), les autres voyageurs en état de partir. **Barthélemy refuse son billet**: « Quelqu'un doit allumer pour les suivants. » Anatole ferme les portes et regarde Émile: « Monsieur Lacombe, vous attendrez. Il y en a un chaque nuit désormais. »
- **Chacun**: la Veilleuse voit chaque embarquement (chaque voyageur a son geste final); le Cornet entend les derniers mots (chuchotés à qui ne les entend pas).
- **Récompense**: la **photo « Le premier départ »**; la **couleur** revient dans chaque quartier dont l'esprit est monté; Éveil du Terminus; le **fait** `combe.acte5.depart`; les **vivants** commencent à revenir (un par jour, le matin); le **Mot d'Émile** change.
- **Rattrapage**: aucune scène ne se rate: si un joueur n'est pas là, la scène l'attend; si le duo n'est pas prêt à 5 h 12, l'autorail passe sans s'arrêter (« Le Contrôleur n'insiste jamais ») et la nuit suivante tout se rejoue.
- **Dialogue**: D-41, D-42.

### A5.6 `matin-apres` (jour)
- **Objectif**: « Redescends au quai: Émile veut te parler. »
- **Ce qu'on fait**: matin: les premières fumées, un premier vivant (Jacqueline, ou le premier prêt) arrive à la Porte basse avec une valise. Émile (D-43) annonce qu'il a écrit à Aubrune: **samedi**, le train des retours amènera ceux qu'on a invités.
- **Récompense**: le **buffet** de la halle rouvre (Jacqueline); un comptoir ouvre; la maison du chef de gare passe au rez-de-chaussée habitable. **Fait**: `combe.acte5.fini`.

## 8. Épilogue: « La Grande Veillée » (samedi, 45 min)

- **Déclencheur**: samedi après `combe.acte5.depart`, à 16 h: **le train des retours** (Rosalie, locomotive Georgette) arrive.
- **Objectif**: « Accueille le train du samedi: tout le monde est venu. »
- **Ce qu'on fait**: scène d'arrivée en gare: **Rosalie** (qui n'avait jamais mené un train jusqu'ici), **Firmin, Ambroise, Marthe, Honorine, Lucie, Odette, Colette, Armand, Jeanne, Léon** (Aubrune), **l'archiviste, Clémence Aubier et deux autres** (Hautefonte; PROPOSITION 09.2). Les enfants (Jeanne, Léon) **voient les esprits sans lanterne**: ils saluent Titouan et Mélie.
- **La nuit** (20 h 30 à 5 h 12): la fête. **Les Veillées d'interprète**, jouées dans l'ordre qui convient (chacune 4 à 6 minutes):
  1. **Firmin et Émile**: pas d'interprète (deux vivants), mais une scène à deux pour la **montre**: Firmin remonte celle d'Émile (D-44). Puis **Firmin et Théophile**, par les joueurs: le stagiaire de 1973 salue son vieux chef (Théophile, s'il est encore là: s'il est parti, c'est Émile qui parle à sa place: l'adieu n'attend pas).
  2. **Lucie et Anselme** (D-45), avec la décharge et le « Ha! » partagé.
  3. **Marthe et Célestin** (D-46), avec le « h ».
  4. **Ambroise et la pendule**, **Honorine contre Oscar** aux cartes (elle triche mieux), **Armand et Clothilde**, **Margaux et Clothilde** (la craie), **Roland et les enfants** (« Trouvé! », si leur suite est faite).
- **5 h 12**: **le deuxième départ**: Anselme et Célestin montent après leurs Veillées; les autres selon leurs billets. Marthe sonne la **cloche des brumes**: un coup, trois respirations, un coup. Le Contrôleur descend à Combe pour la première fois: il demande un thé. Le décor (les trois lieux): au loin, les lumières de la ligne s'allument une à une jusqu'à Aubrune (cinématique de 20 secondes).
- **Décision à deux (Émile)**: Anatole demande: « Où le chef de ligne passe-t-il sa retraite? » Les deux joueurs doivent **choisir ensemble**: **rentrer à Aubrune** avec Firmin, ou **rester chef de gare** de Combe. Aucune option n'est mauvaise.

| Choix | Ce que le lieu garde |
|---|---|
| Émile **rentre à Aubrune** | il s'installe au bureau de la halte, chaque matin le mot d'Émile arrive **par lettre** (Lucie le dépose au wagon); Jacqueline devient cheffe de gare; Firmin et Émile passent les samedis ensemble; **la Veillée du quai d'Aubrune** devient « Veillée des deux chefs » |
| Émile **reste** | il tient le bureau T3; Firmin vient chaque dimanche par le train; Jacqueline tient le buffet; **le Mot d'Émile** continue en main propre; la Grande Veillée devient la **fête du Retour**, annuelle |

- **Fait**: `combe.fin`; **la Fin** (écran: « Fin de la ligne. Début de la veille. ») puis **retour au jeu** (la nuit même, en 6 h).
- **Rattrapage**: la Grande Veillée **attend** le duo aussi longtemps qu'il faut (le samedi suivant): les invités restent « en route ». Les personnages d'Aubrune présents peuvent être limités à ceux dont les suites sont faites (liste minimale: Firmin, Lucie, Marthe, Ambroise, Rosalie).
- **Récompenses finales** (trois lieux): le **titre de gardes de la Petite Ligne** (écusson du profil), la **carte de ligne complète** (voyage libre et gratuit sur trois lieux, instantané: l'**Omnibus** du samedi: une rotation de loisir), la **lanterne dorée** (une Veilleuse décorative), le **portrait de groupe** (photo des 20 invités sur le quai) et **un mot d'Émile** pour chaque lieu.
- **Dialogue**: D-44 à D-48.

## 9. Ce que la suite débloque, en résumé

| Quoi | Quand |
|---|---|
| Établi, malle à bretelles (plan trouvé à la remise T6 après A3.6; matériaux: 4 sangles de cuir de la remise, 1 toile cirée du wagon, 6 clous, 2 planches grises), sac de 20 cases | acte 3 |
| Crémaillère (trajet rapide) | A3.6 facultatif |
| Maison du chef de gare (rez-de-chaussée, étage) | acte 3, acte 5 |
| Source chaude, pêche de nuit | acte 4 |
| Buffet, auberge, bains, brocante, salle des fêtes, école, forge | retours des vivants |
| Fêtes: Réveil du lac, Bal du kiosque, Nuit des veilleuses, Grand silence (08.5) | après A5.5 |
| Suites facultatives restantes | acte 3 en continu |
| Retardataires (06.9) | après A5.5 |
| Omnibus des trois gares | après la Grande Veillée |
| Veillées d'interprète (14) | acte 3 en continu |

## 10. Scènes à deux obligatoires (⚑)

Prologue, A1.1, A1.4, A1.6, A1.7, A1.8, A2.6, A2.7, A3.1, A3.2, A3.3, A3.4, A4.3, A4.4, A5.1, A5.2, A5.3, A5.4, A5.5, Grande Veillée. Toutes peuvent être franchies avec l'aide du réglage de chaque joueur (Coup de pouce) et **reprises sans coût**.

## 11. Les 14 Veillées d'interprète

| # | Qui parle | À qui | Étape |
|---|---|---|---|
| 1 | les voyageurs | Émile (porte) | A3.2 |
| 2 | Ernestine | Julien | suite d'Ernestine |
| 3 | Zénaïde | Perrine | suite de Zénaïde |
| 4 | Gaétan | Hugo | suite de Gaétan |
| 5 | Amédée | Simone | suite du bal |
| 6 | Joseph, Léontine | Fabrice | suite du bal |
| 7 | Théophile | Jacqueline | suite de Théophile |
| 8 | Titouan, Mélie | Roland | suite des enfants |
| 9 | Clothilde | Margaux | suite des enfants |
| 10 | Anselme | Lucie | Grande Veillée |
| 11 | Célestin | Marthe | Grande Veillée |
| 12 | Barthélemy | Émile | A5.1 |
| 13 | Théophile (ou Émile pour lui) | Firmin | Grande Veillée |
| 14 | Oscar | Honorine | Grande Veillée (à titre comique) |
