# Combe-Veilleuse: la suite principale, « Ceux qui attendent »

Historique: 2026-12-05, game-designer: relecture d'originalité appliquée (12, C13 et C14: la fenêtre rallumée remplace le billet, plus de lettre d'adieu en cérémonie; la voie de brume tracée par ses lanternes, l'autorail au sol, vide tant qu'il ne s'arrête pas); « Monte à la placette » (plan, incohérence 8); la docteure s'appelle désormais Gilberte et la fille d'Amédée Félicie (12 section 3).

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

### 0.1 Durées: le tableau unique (repris en tête de 01, découpé comme le cahier Q9)

Chaque étape porte sa durée estimée (temps de jeu de l'étape elle-même); les sommes ci-dessous sont refaites étape par étape. Doubles comptes retirés: A4.2 est l'étape `la-plaque` du Coup de sifflet (comptée dans la suite); le coup de sifflet de Théophile est compté une fois, en A5.5; les visites d'Aubrune et de Hautefonte qui sont des étapes de suite (`la-decharge`, la partie Aubrune de `la-carte-de-marthe`, `le-contre-ordre`) sont comptées dans A4.1; la première salutation d'A3.5 est comptée dans sa suite.

| Bloc | Détail, en minutes | Durée |
|---|---|---|
| Histoire (prologue, cinq actes, épilogue) | prologue 6; acte 1: 6 + 8 + 22 + 8 + 5 + 10 + 13 + 8 = 80; acte 2: 3 + 20 + 12 + 15 + 15 + 20 + 10 = 95; acte 3: 5 + 8 + 10 + 12 + 5 + 15 = 55; acte 4: 45 + 0 + 12 + 18 + 8 + 0 + 3 = 86; acte 5: 15 + 12 + 8 + 5 + 10 + 8 = 58; Grande Veillée 60 | **7 h 20** (440 min) |
| Cinq suites obligatoires (06) | Coup de sifflet 50 + Dernier bal 85 + Ordonnance 46 + une suite de la Grand-Rue (27, 42 ou 45) + une suite des Écailles (55 ou 67) | **4 h 23 à 4 h 53** |
| Trois suites facultatives (06) | les trois non choisies | **2 h 04 à 2 h 34** |
| **Total des étapes** | 440 + 417 (les huit suites) | **14 h 17** (14 h 22 avec `la-reine`, 06.1) |
| Hors total | fêtes (08 §5), veilleuses rejouées, cache-cache libre, cartes, collections, déco; les trajets entre étapes, les repas, le sommeil et l'attente de la nuit ne sont pas comptés | à mesurer au prototype |

Lecture: le total des étapes est un peu sous la cible du cahier (15 h, Q9); l'écart (43 min) devrait être couvert par les trajets et l'attente de la nuit, sans ajouter d'étape. C'est une estimation, à mesurer au prototype avant d'en conclure. L'histoire est plus courte que les 8 h 30 estimés à la relecture du 2026-12-04: les chantiers et les doubles présentations ont été raccourcis (décision f), et A4.2 et A5.5 ne sont plus comptés deux fois.

## 1. Ressources de l'histoire: où se trouve quoi, à quel moment

| Ressource | Source permanente (indépendante de la saison, de l'heure et du temps) | Disponible dès |
|---|---|---|
| Soupe de brume, miche de la veille, thé du quai | gamelle d'Émile sur le marchepied, chaque matin (2 soupes, 1 miche); samovar du quai (thé à volonté) | acte 1 |
| Bûches, bougies, sachets de tisane, pot de graisse, corde de 5 m, cire de veilleur, bouchons de cire | armoire de dépannage (T4): stock de départ + réassort quotidien jusqu'à 3 | acte 1 |
| Planches grises, ardoises, verre, clous, serrures, ferraille, poutres | démontage des 9 ruines vides de souvenirs (03.9), quantités finies mais très larges; plus 2 caisses de la remise T6 | acte 1 (registre foncier au bureau T3) |
| Légumes de brume (ail des brumes, navet bleu, chou de combe, carotte pâle, poireau d'altitude) | potager de la gare (T11), 8 bacs; poussent toute l'année sous la brume (mûrissent en 2 à 6 jours, doublés par temps de brume) | acte 1 (graines à la consigne) |
| Tomme de trente ans, vin blanc de la cave, pain rassis | fruitière G6 (cave fraîche), cave de l'auberge G2, miche d'Émile | acte 2 |
| Herbes (thym de ruine, serpolet de mur, orties de seuil) | pousses sur les murs de ruines, **toute l'année** | acte 1 |
| Ail des brumes (pour la fondue, 06.2) | potager T11 (2 à 6 jours de pousse) **et** armoire de dépannage T4 (une tête par jour, réassort jusqu'à 3): aucun semis à prévoir à l'avance | acte 1 |
| Menthe de brume | touffe vivace au bord du potager T11, qui pousse sous la brume toute l'année (2 brins par jour), et armoire T4 (réassort jusqu'à 3) | acte 1 |
| Tilleul séché | bocal de l'armoire à tisanes du dispensaire G4 (12 portions), puis armoire T4 (réassort jusqu'à 3); les tilleuls du jardin L3 n'en donnent qu'en été, en bonus | acte 2 |
| Vieilles pièces, trésors, fossiles | fouilles des ruines (sols scintillants) | acte 1 |
| Objets de mémoire | dans les maisons de souvenirs (8 lieux), **ramassables de jour** | acte 2 |
| Matériaux d'ardoise | carrière (E1), tas du carreau, ou démontage | acte 3 |
| Graisse de locomotive, manivelle, contrepoids, câble, battant de bronze | remise T6 (caisses), fosse de la plaque T5, tender; épuisables, réassort par Émile (1 pot de graisse par jour) | acte 3 |
| Fil, aiguille, dé | maison des Barral (L4), armoire T4 | acte 3 |
| Flamme | braseros G9, poêle du wagon, lanterne de la Veilleuse | acte 1 |
| Poissons, champignons, fleurs, papillons | lac, sous-bois, prés: **seulement bonus et collections** | acte 4 |

**Rien d'autre n'est requis.** Les prix d'une suite principale sont de l'argent (0,50 à 12 €), des outils déjà en main, ou des objets de cette table.

## 2. Prologue: « Le train de nuit » (6 min) ⚑

- **Déclencheur**: à Hautefonte, dans le bureau 512, on découvre deux billets pour Combe-Veilleuse (fin de la suite de Hautefonte). Un panneau au quai: « Combe-Veilleuse, voie 9 bis, 5 h 12. Train de nuit. Arrivée assurée. » (l'autorail est à 5 h 12 partout, sans durée de trajet; on descend au quai de Combe à 6 h 30, D-02).
- **Objectif affiché**: « Monte dans le train de nuit pour Combe-Veilleuse, à deux. »
- **Ce qu'on fait**: monter à deux au quai de Hautefonte (règle du voyage, cahier 4.1); les billets sont déjà poinçonnés au quai, dans la dernière étape de Hautefonte (`en-voiture-2`). Dans le compartiment, **le Contrôleur Anatole** prévient: « Combe-Veilleuse. Terminus. Descendre à l'arrêt complet, pas avant, pas après. Là-haut, tout est en retard. Vous aussi, je crois. » On se couche chacun sur une banquette. Aucune interaction de jeu autre que la conversation.
- **Chacun**: le Contrôleur parle à chacun une fois; l'un reçoit la **Veilleuse** en cadeau symbolique (lue seulement en dialogue: « Elle est dans le wagon, ne vous en faites pas. »).
- **Récompense**: rien. **Débloque**: Combe-Veilleuse.
- **Rattrapage**: le voyage se fait quand les deux sont prêts. Le train arrive **toujours au matin** (décision du client, 2026-11-10).
- **Dialogue**: D-01.

## 3. Acte 1: « Le quai chaud » (jours 1 à 2, 1 h 20)

Objectif de l'acte: comprendre où on est et voir pour la première fois ce que la Veilleuse montre.

### A1.1 `quai-du-matin` ⚑ scène (jour, 6 h 30; 6 min)
- **Déclencheur**: arrivée du train.
- **Objectif**: « Descends sur le quai: il y a du thé encore chaud. »
- **Ce qu'on fait**: sortir du train (le Contrôleur: « Je regrette. Le terminus ne me remercie jamais. »), découvrir le quai: douze lanternes astiquées, deux tasses, un samovar fumant, un petit mot « Servez-vous. É. ». Boire le thé (Espace): faim +10. Le village est vide, brumeux, silencieux.
- **Chacun**: chacun prend sa tasse; on décrit ce qu'on voit (« il y a du thé! »).
- **Objets**: thé du quai (permanent).
- **Récompense**: une première phrase de ligne: « Quelqu'un entretient ce quai. »
- **Débloque**: A1.2. **Rattrapage**: aucun besoin.
- **Dialogue**: D-02.

### A1.2 `wagon` (jour; 8 min)
- **Objectif**: « Va voir le wagon de service sur la voie de garage: c'est ton logement. »
- **Ce qu'on fait**: monter dans le wagon (T7), trouver **la Veilleuse** allumée sur son crochet, **le Cornet** sur la table, **le mot d'Émile n° 1** (D-03), les couvertures, les bûches. Allumer le poêle. Chacun prend un des deux objets.
- **Objets**: Veilleuse, Cornet, bouchons de cire, couvertures, six bûches. L'appareil photo n'est pas redonné: c'est un outil depuis Aubrune (cahier 4.5).
- **Récompense**: le **logement**; le **coffre commun** (T4, accessible). **Débloque**: A1.3, la carte du Terminus.
- **Rattrapage**: aucun.

### A1.3 `terminus-de-jour` (jour; 22 min)
- **Objectif**: « Explore le Terminus: le bureau du chef de gare, la consigne, la halle et la plaque tournante. »
- **Ce qu'on fait**: visiter quatre lieux (T3, T4, T2, T5). On y trouve: **le registre foncier** (T3), **les graines de brume** (T4), **le Livre de réclamations** sur le guichet (T2, vide de jour), un panneau « Plaque tournante: hors service ». On sème le potager (T11).
- **Chacun**: partage libre: l'un cherche dans le bureau, l'autre à la consigne; ils s'annoncent leurs trouvailles.
- **Objets**: registre foncier, graines (5 espèces, une par légume de brume), plan cadastral.
- **Récompense**: onglet « Village » du carnet; l'**établi** (T6) accessible; 6 € de prime de garde (caisse d'Émile). **Débloque**: A1.4.
- **Rattrapage**: les quatre lieux peuvent se visiter à n'importe quelle heure du jour.

### A1.4 `fenetres` ⚑ scène (nuit, dès 20 h 30; 8 min)
- **Déclencheur**: la scène se déclenche dès que les deux sont au quai avec les deux objets, à n'importe quelle heure de nuit.
- **Objectif**: « À la nuit, reste sur le quai avec la Veilleuse et le Cornet: les fenêtres vont s'allumer. »
- **Ce qu'on fait**: scène: les fenêtres de la pente s'allument une à une en vert d'eau pâle. L'un tient la Veilleuse et **voit** pour la première fois Théophile; l'autre, au Cornet, **entend** « Mesdames et messieurs, le train de 5 h 12 est annoncé avec un retard indéterminé » mais ne voit rien. Tutoriel de l'**échange**: les deux doivent passer les rôles (face à face, bulle « Échanger », un appui de chacun; la scène attend). Ils vérifient: « Je vois un homme en casquette! » « Moi, je l'entends. »
- **Chacun**: les deux rôles tour à tour (obligatoire: la scène ne se termine que quand les deux ont tenu la Veilleuse au moins 15 secondes).
- **Récompense**: le premier **Portrait de veille**: le porteur du Cornet photographie le quai (appareil photo, outil depuis Aubrune); la silhouette de Théophile n'apparaît que sur la photo prise (02, mécanique 1, règle 7). **Débloque**: A1.5.
- **Rattrapage**: manquée un soir, la scène attend le duo au quai la nuit suivante.
- **Dialogue**: D-04.

### A1.5 `theophile-accueil` (nuit; 5 min)
- **Objectif**: « Parle à l'homme en casquette: il t'a dit que tu étais en retard. »
- **Ce qu'on fait**: conversation avec Théophile (chacun la sienne, une fois). Il demande les papiers; les **lettres d'embauche poinçonnées** (déjà en poche depuis Aubrune) font effet: « Des gardes? On n'attendait plus de gardes. On attendait un train. » Il indique la salle d'attente et le comité. Il parle d'un « vivant » qui laisse le thé et monte au château d'eau.
- **Chacun**: chacun lit ses répliques de `parole`; les `mime` (il tape du pied, regarde la pendule) ne sont lus que par qui tient la Veilleuse.
- **Récompense**: amitié de Théophile (+50). **Débloque**: A1.6.
- **Rattrapage**: aucun.

### A1.6 `comite` ⚑ scène (nuit; 10 min)
- **Objectif**: « Présente-toi au comité de réclamation, dans la salle d'attente. »
- **Ce qu'on fait**: scène dans la halle T2: Aglaé préside, assistée de Zénaïde, Oscar, Aurèle (silhouettes assises). Elle lit la réclamation n° 11 482. **On demande aux deux joueurs de signer le Livre** (le livre est vide de jour, plein de nuit): chacun écrit **sa** réclamation en choisissant une des quatre formulations. Fonction: tutoriel du choix de dialogue, présentation de quatre esprits.
- **Chacun**: l'un voit qui parle (mimes, qui regarde qui); l'autre entend la liste (les chuchotements d'Oscar: « Ne signe pas: elle va tout noter. »).
- **Récompense**: le **Livre de réclamations** (collection: les 12 réclamations de Combe, 08.3), amitié d'Aglaé (+50). **Débloque**: A1.7.
- **Rattrapage**: aucun.

### A1.7 `premiere-veilleuse` ⚑ scène puis activité (nuit, avant minuit; 13 min)
- **Objectif**: « Monte à la placette de la Grand-Rue: quelqu'un y attend dans le noir. »
- **Ce qu'on fait**: Barthélemy (visible à la Veilleuse) montre la Grand-Rue sans lumière. Il explique qu'il ne peut pas tenir une flamme: il offre l'**allumoir**. On allume les **huit premières veilleuses** (tutoriel 02, mécanique 2) en gérant **un premier soupir** (l'un le voit venir, l'autre abrite).
- **Chacun**: la Veilleuse voit les soupirs et crie; le Cornet allume (ou abrite).
- **Objets**: allumoir (outil), braseros, huit veilleuses.
- **Récompense**: allumoir, amitié de Barthélemy (+50), 1,50 €. **Débloque**: A1.8.
- **Rattrapage**: l'activité se rejoue tous les soirs (horloge qui tourne: on compte à minuit); la scène d'introduction se déclenche une fois.

### Proposition: « Qui tient le feu » (scène à deux, non construite)

Idée validée par le manager le 2026-12-30; à écrire par le game-designer, sans étape ni récompense à ce stade.

- **Ce qui est vrai**: le brasero de la placette ne s'éteint jamais. Émile y met une bûche chaque soir, sans savoir pour qui: il croit entretenir un feu pour personne. Barthélemy, qui ne peut plus tenir une flamme, veille cette braise: il croit qu'elle dure toute seule. Aucun des deux ne sait que l'autre vient.
- **Où et quand**: placette, au brasero du bas, à la tombée de la nuit; après A1.7, jamais avant.
- **Chacun**: Émile, vivant, est vu et entendu des deux. Quand il pose sa bûche, qui tient la Veilleuse voit Barthélemy se lever pour lui faire place; qui tient le Cornet l'entend dire merci. Il faut les deux moitiés pour comprendre à qui s'adresse le geste.
- **Ce que les joueurs peuvent faire**: le dire à l'un, à l'autre, aux deux, ou garder le silence.
- **Déjà posé**: les bûches fendues contre le feu, un seul tabouret.

### A1.8 `l-attente` ⚑ scène (nuit, 5 h; 8 min)
- **Objectif**: « Retourne sur le quai avant 5 h 12: tout le terminus attend le train. »
- **Ce qu'on fait**: scène: tous les esprits se rangent sur le quai; Théophile annonce. À 5 h 12, les lanternes de la **voie de brume** s'allument une à une au-delà du heurtoir, jusqu'au col; **un autorail crème, vide et tout éclairé, passe en trombe sans s'arrêter**, suit la voie au sol et disparaît au col; le Contrôleur salue du marchepied. Un soupir général: « Il m'a salué. Il est passé. » Aglaé inscrit une réclamation.
- **Chacun**: la Veilleuse voit l'autorail, le Contrôleur et ses gestes; le Cornet entend le roulement, le sifflet et les commentaires (chuchotés par Oscar: « Il ralentit toujours à l'endroit où personne ne peut monter. »).
- **Récompense**: la photo « Le terminus à 5 h 12 » (collection), l'**onglet des voyageurs** du carnet. **Fait**: `combe.acte1.fini`. **Débloque**: l'acte 2 par le mot d'Émile n° 2 (« Maintenant, écoutez. »).
- **Rattrapage**: manqué ou dormi, la scène se rejoue la nuit suivante (tout est répété chaque nuit); l'étape se franchit dès que la scène a été vue à deux, au quai.
- **Dialogue**: D-05.

## 4. Acte 2: « Le dernier soir » (environ jours 3 à 5, 1 h 35)

Objectif de l'acte: découvrir **pourquoi les vivants sont partis** (« On ne s'entendait plus dormir ») et rendre l'explication aux voyageurs.

### A2.1 `dossier-ouvert` (jour; 3 min)
- **Déclencheur**: le mot d'Émile n° 2, le matin qui suit `combe.acte1.fini`, avec le **Dossier du dernier soir** (une page du carnet).
- **Objectif**: « Rassemble quatre pièces pour savoir pourquoi les habitants sont partis: le rapport de la docteure, le registre du facteur, le livre d'or de l'auberge, le cahier du tabac. »
- **Ce qu'on fait**: recevoir le dossier; quatre pièces à trouver (A2.2 à A2.5), en parallèle et dans n'importe quel ordre, de jour ou de nuit.
- **Chacun**: partage libre.

### A2.2 `rapport` (Gilberte, dispensaire G4; **frise tutorielle**, 20 min)
- **Objectif**: « Trouve le rapport de salubrité de la docteure, dans l'armoire du dispensaire. » Après la trouvaille de jour, il devient: « À la nuit, montre le rapport à la docteure: elle jure qu'elle n'a rien signé. »
- **Ce qu'on fait**: le jour, trouver dans le dispensaire les trois **objets de mémoire** de la frise (tutoriel du fil): l'enveloppe de la neuvième plainte (tiroir du bureau), la tasse du Relais restée sur le rebord de la fenêtre, et **le rapport signé** (armoire). La nuit, Gilberte (visible à la Veilleuse) refuse: « Je n'ai rien signé. » D'où la **frise tutorielle** (02, mécanique 5): « Le jour où la docteure a signé » (septembre 1991), trois moments, à la Table de veille déjà en place au dispensaire (la table de consultation). Les témoignages, tous `exacte`, se récoltent de nuit sur le canal chuchoté, auprès de trois esprits déjà rencontrés:
  - **le matin**: vu: l'enveloppe; entendu: Aurèle (« Je lui ai porté la neuvième plainte, le matin. Elle l'a lue debout. »);
  - **l'après-midi**: vu: la tasse; entendu: Zénaïde (« Elle a commandé un café noir, à deux heures. Elle n'y a pas touché. Elle écrivait. »);
  - **le soir**: vu: le rapport; entendu: Barthélemy (« À dix heures, sa lampe brûlait encore. Je l'ai réveillée deux fois, la lampe. »).
  Frise complète: le jour rejoué (90 s, aussitôt, la même nuit); geste manquant `signer`, appui de chacun dans la même seconde. Gilberte: « ... Si. J'ai signé. » On lui sert alors une **tisane de brume** (vapeur: la tournée de la tisane en miniature) pour qu'elle consente à le lire. Elle en lit trois lignes (chuchotées).
- **Chacun**: la Veilleuse place les objets (case « vu »), le Cornet les témoignages (case « entendu »); chacun lit à voix haute ce qu'il tient.
- **Objets**: les trois objets de mémoire (dispensaire), tisane (armoire T4).
- **Récompense**: pièce n° 1 « Neuf plaintes de bruit en quatre ans: le village inhabitable la nuit » (rapport signé en septembre 1991); amitié de Gilberte (+50); page « Jours retrouvés » du carnet. **Rattrapage**: sans tisane, l'armoire d'Émile en refournit; un moment qui tinte ne coûte rien; si on rate la scène de nuit, elle se reprend le soir suivant.
- **Dialogue**: D-13.

### A2.3 `registre` (Aurèle, poste G3; 12 min)
- **Objectif**: « Trouve le registre de réexpédition dans le tiroir du comptoir de la poste. »
- **Ce qu'on fait**: le registre est dans le tiroir du comptoir de la poste (jour); la clé du casier n° 31, sur le crochet derrière le comptoir, n'y sert pas encore (elle sert à la suite « Le facteur qui ne sait pas », `le-casier-31`). Le registre indique pour chaque famille l'adresse de réexpédition: **31 familles, 31 départs de 1987 à 2004**; dernière note: « Merci pour votre accueil. Désolés pour le bruit. » De 1999 à 2004, les dernières lignes sont d'une autre écriture: celle du facteur de Pied-de-Combe, qui montait deux fois par semaine (Aurèle, facteur jusqu'en 1999, est arrivé au terminus cette année-là). De nuit, Aurèle parle de sa tournée. Parmi les départs: « Arnaud, Mme Josette et Lucie, 11 ans: réexpédier à Hautefonte ». Le joueur peut faire le lien avec Lucie d'Aubrune, ou pas (aucune conséquence ici).
- **Récompense**: pièce n° 2 « 31 familles, la dernière en 2004 »; amitié d'Aurèle (+50); ouverture de la suite « Le facteur qui ne sait pas » (06). **Rattrapage**: aucun.

### A2.4 `livre-d-or` (Zénaïde, auberge G2; 15 min)
- **Objectif**: « Descends à la cave de l'auberge chercher le livre d'or, et goûte la fondue pour Zénaïde. »
- **Ce qu'on fait**: de jour, trouver le livre d'or (objet de mémoire). De nuit, Zénaïde fait goûter sa fondue (un petit essai de la « fondue à deux » qui sera pleinement jouée dans sa suite). On lit ses mots d'or: « Nuit blanche. Cuisine divine. », « Adorable village. Impossible de dormir. »
- **Objets**: livre d'or, une cuillerée de fondue (vapeur, non consommable).
- **Récompense**: pièce n° 3 « Cuisine divine, nuit blanche »; amitié de Zénaïde (+50); ouverture de sa suite (06). **Rattrapage**: si on ne goûte pas, elle reproposera; la pièce s'obtient aussi par le livre seul.

### A2.5 `cahier-du-tabac` (Oscar, G5; 15 min)
- **Objectif**: « Lis le cahier de comptes du tabac: Oscar y notait les plaintes des voisins. » Après la trouvaille de jour, il devient: « À la nuit, demande à Oscar ce que font onze avis d'huissier dans son cahier. »
- **Ce qu'on fait**: de jour, ouvrir le **cahier de comptes** (objet de mémoire); de nuit, Oscar nie tout (« Le bruit? Quel bruit? »), puis tente de gruger. On le surprend à la table de cartes: première **partie rapide** (tutoriel de la Table du Tour de voie, 08.2) avec une manche perdue exprès pour le mettre en confiance.
- **Récompense**: pièce n° 4 « Les cartes tard le soir: onze avis d'huissier amusés »; amitié d'Oscar (+50); ouverture de sa suite (06). **Rattrapage**: aucun.

### A2.6 `toute-la-rue` (nuit, avant minuit; activité, horloge qui tourne; 20 min, deux soirs compris)
- **Objectif**: « Allume la Grand-Rue avant minuit: seize veilleuses au moins, les vingt-quatre si tu peux. »
- **Ce qu'on fait**: l'activité complète (02, mécanique 2) en trois tronçons. Sans échec: à minuit, on compte; **l'étape se franchit à 16**; 24 est un bonus (palette pleine). Elle s'essaie chaque soir. Étape obligatoire de l'acte 2, sans ⚑: un joueur seul peut la tenter, sans leurre ni avertissement (plus dur, pas interdit).
- **Chacun**: le Cornet allume (et abrite), la Veilleuse voit les soupirs et fait le leurre.
- **Objets**: allumoir, braseros.
- **Récompense**: à 16, **Éveil de la Grand-Rue** (palette chaude, fenêtres ambre), amitié de Barthélemy (+50), la prime du veilleur selon le nombre allumé (02); à 24, la première fois, la palette pleine et une pièce de décor « veilleuse en cuivre » (posable). **Rattrapage**: Coup de pouce et Grand coup de pouce allongent la flamme de l'allumoir (+25 %, +50 %); on peut s'y reprendre sans limite.
- **Dialogue**: D-17.

### A2.7 `le-constat` ⚑ scène (nuit; 10 min)
- **Déclencheur**: les quatre pièces du dossier (A2.2 à A2.5) rassemblées.
- **Objectif**: « Présente le dossier au comité de réclamation: ils méritent de savoir. »
- **Ce qu'on fait**: scène dans la halle: Aglaé convoque le comité; on lit les quatre pièces; le groupe comprend que **c'est leur présence qui a fait partir les vivants** (pas par peur: par insomnie). Gêne, mouchoirs, un « Pardon, on aurait dû faire moins de bruit. »; Zénaïde: « J'ai peut-être dit trop fort que mon plat était bon. »; Oscar: « Je triche *discrètement*, maintenant. » Théophile, de dos: « Quelqu'un le savait. Quelqu'un a laissé faire. » Aglaé: « Il nous a laissés dans l'ignorance. Je le consigne. »
- **Chacun**: la Veilleuse voit les mimiques (on rit des gestes); le Cornet entend ce qu'ils murmurent entre eux (la colère devient une farce).
- **Récompense**: la carte du village se complète des quatre « quartiers de bruit »; amitié de tous (+20). **Fait**: `combe.acte2.fini`, écrit quand A2.6 et A2.7 sont franchies toutes les deux, dans n'importe quel ordre.
- **Rattrapage**: aucun.
- **Dialogue**: D-06.

## 5. Acte 3: « Le chef de ligne » (environ jours 5 à 7, 55 min)

Objectif: rencontrer Émile, comprendre la règle des deux et la vérité sur les lettres.

### A3.1 `greve` ⚑ scène (nuit; 5 min)
- **Déclencheur**: `combe.acte2.fini`; à 20 h 30, **plus personne sur le quai**.
- **Objectif**: « Les voyageurs ne bougent plus: va voir Aglaé, devant le château d'eau. »
- **Ce qu'on fait**: scène: tous les esprits sont assis au pied du château d'eau, avec des pancartes de craie (« UN RETARD, ÇA SE JUSTIFIE »). La porte du château d'eau est fermée de l'intérieur. Aglaé: « Nous resterons ici jusqu'à ce que le vivant se justifie. » Les joueurs sont chargés de lui **faire passer le message**.
- **Chacun**: l'un voit la pancarte et les visages, l'autre entend le brouhaha: ils se disent ce qu'ils perçoivent.
- **Récompense**: rien. **Débloque**: A3.2.
- **Rattrapage**: aucun.

### A3.2 `explication` ⚑ scène (nuit; **Veillée d'interprète n° 1**; 8 min)
- **Objectif**: « Frappe à la porte du château d'eau et sers d'interprète: l'homme qui est derrière n'entend personne. »
- **Ce qu'on fait**: interprètes (02, mécanique 4) entre **Émile** (vivant, derrière la porte, qui entend les joueurs et personne d'autre) et les voyageurs (qui entendent tout). Quatre tours. Les trois premiers sont des tours de **reconstitution**: trois options plausibles chacun, la bonne d'accord avec les deux indices, chacune des deux autres contredite par un seul indice (le mot caché ou le picto); comme c'est la première Veillée, un second picto confirme le premier.
  1. « Qui est là? »: le Cornet entend Aglaé (« Dites-lui que ce sont ... qui frappent »; mot caché: « les gardes »), la Veilleuse la voit balayer du bras les voyageurs assis. Options: « Les gardes, et tous les voyageurs avec nous. » (bonne); « Les gardes, seuls. » (contredite par le picto); « Le comité des voyageurs, au complet. » (contredite par le mot).
  2. « Les voyageurs demandent pourquoi le train n'est pas venu » (le message d'Aglaé; le geste: elle tapote sa montre, le pied impatient).
  3. « Il ne les a jamais vus, et il a préparé le thé quand même » (le geste de Zénaïde: elle essuie une larme).
  4. Tour **message**, sans options: ce que les voyageurs veulent qu'il entende, en deux moitiés (le mot au Cornet, le geste à la Veilleuse); on le dit ensemble à voix haute, puis chacun appuie sur « C'est dit. ». La porte s'ouvre; Émile leur demande pardon.
- **Chacun**: la Veilleuse voit les gestes des voyageurs, le Cornet lit les mots (chuchotés par Aglaé); aucun tour ne se résout seul, il faut croiser. Coup de pouce: une option grisée seulement après deux erreurs sur le même tour.
- **Récompense**: **la porte du château d'eau**. Amitié d'Émile. **Rattrapage**: autant de tours que nécessaire; Coup de pouce, Grand coup de pouce.
- **Dialogue**: D-07.

### A3.3 `emile-descend` ⚑ scène (nuit; 10 min)
- **Objectif**: « Monte dans le château d'eau: Émile Lacombe est là, enfin. »
- **Ce qu'on fait**: l'escalier de fonte, la guérite en haut: un vieil homme, une pipe éteinte, un lit de camp, une longue-vue, **une pile de brouillons de lettres** (les copies carbone) sur la table. Premier échange (D-08). Émile **descend sur le quai avec les joueurs**: il demande: « Qui de vous deux tient le Cornet? » On lui **prête** le Cornet: il entend **les voyageurs** pour la première fois en trente ans. « Je vous entends. » Aglaé: « Trente ans. Et le compte des jours, que je tiens. » Émile prend la parole: l'**annonce du retard**.
- **Chacun**: l'un lui prête le Cornet (c'est le moment le plus fort du lieu: on retient son souffle), l'autre, à la Veilleuse, **voit** les voyageurs lui répondre.
- **Récompense**: amitié des voyageurs (+30). **Débloque**: A3.4. **Fait**: `combe.emile.descend`.
- **Rattrapage**: aucun.
- **Dialogue**: D-08, D-09.

### A3.4 `verite-des-lettres` ⚑ scène (nuit, au wagon; 12 min)
- **Objectif**: « Prends un thé avec Émile au wagon: il a quatre cents lettres à t'expliquer. »
- **Ce qu'on fait**: scène du thé: Émile raconte (D-10): les **417 lettres** de trente ans (aux anciens de la Compagnie, aux petites annonces; 416 sont revenues, il en tient le compte par Anatole), la règle des deux (article 1), le **wagon** préparé, **pourquoi pas Firmin** (« Il aurait dit oui, et il aurait laissé son quai »), **pourquoi vous**: il montre à l'écran les deux réponses des joueurs à la petite annonce (cahier 6.1), et l'on y lit la même ligne, écrite deux fois. Il remet **le Règlement de la halte de nuit** et **la clé de la maison du chef de gare** (la porte d'entrée; l'étage a sa propre clé, voir A5.6).
- **Chacun**: l'un tient la Veilleuse (voit Émile s'émouvoir), l'autre le Cornet (entend ses murmures, que l'autre ne peut lire).
- **Récompense**: le **Règlement** (page du carnet « Remettre la halte en service »), la clé de T10. **Fait**: `combe.reglement.remis` (prérequis des visites de Firmin, Marthe, Ambroise et Valcourt en A4.1). **Débloque**: A3.5, A3.6.
- **Rattrapage**: aucun.
- **Dialogue**: D-10.

### A3.5 `les-voyageurs-d-en-haut` (nuit; 5 min, les salutations comptées dans leurs suites)
- **Objectif**: « Salue les voyageurs des Écailles et des Tilleuls: sept personnes t'attendent. »
- **Ce qu'on fait**: les Écailles et les Tilleuls s'ouvrent. Chaque salutation **est** la première étape de la suite correspondante (06): Amédée (`la-baguette`, Le dernier bal; Joseph et Léontine sur leurs bancs y sont présentés), Titouan et Mélie (`on-joue`, Le dernier cache-cache; Clothilde y est présentée), Gaétan (`l-atelier`, La dernière fente). **L'étape se franchit dès la première salutation**; les autres restent proposées, sans double présentation.
- **Chacun**: partage libre; les deux peuvent se retrouver pour comparer.
- **Récompense**: ouverture de **cinq suites** (06): le bal, le cache-cache, la fente, l'ordonnance (Gilberte, au dispensaire) et le coup de sifflet (Théophile, au quai: une réplique, sans étape de présentation); les **cachettes de cache-cache**; le chantier de la **crémaillère**; amitié de chacun (+50) à sa salutation. **Rattrapage**: aucun.

### A3.6 `la-maison-du-chef-de-gare` (jour; 15 min)
- **Objectif**: « Remets le toit de la maison du chef de gare: il faut quatorze ardoises et six poutres. »
- **Ce qu'on fait**: avec la clé d'Émile, on entre dans T10 (la ruine). **Chantier de jour** à deux (environ 10 minutes de pose, plus le démontage): démonter une ruine vide de souvenirs, rapporter les ardoises et les poutres, poser le toit (l'un tient l'échelle, l'autre pose). Seul: on cale l'échelle soi-même, c'est plus long. Au passage, on peut aussi remettre la **crémaillère** en état (chantier facultatif de 15 minutes; Hugo le termine de lui-même si la suite de la fente est finie).
- **Chacun**: l'un sur l'échelle, l'autre au sol; ils s'annoncent « un peu plus à droite ».
- **Objets**: 14 ardoises (ruines), 6 poutres (ruines, 2 à 3 par ruine, ou caisses de la remise T6), marteau.
- **Récompense**: la maison est **hors d'eau**: le rez-de-chaussée devient visitable (il devient habitable en A5.6). **Fait**: `combe.acte3.fini`, écrit quand A3.5 et A3.6 sont franchies toutes les deux.
- **Rattrapage**: démonter plusieurs ruines si l'une est épuisée; Émile apporte 6 ardoises et 2 poutres de plus si le duo bloque.
- **Dialogue**: D-20.

## 6. Acte 4: « Le règlement » (environ jours 7 à 14, 1 h 26 + suites)

Le **Règlement de la halte de nuit** liste ce qu'il faut pour que l'autorail s'arrête. Il se compose de huit conditions, toutes affichées au carnet:

| # | Condition | Fournie par |
|---|---|---|
| 1 | la plaque tournante en service | suite de Théophile (Célestin) |
| 2 | le contre-ordre de 1987 rapporté | suite de Théophile (Hautefonte) |
| 3 | la pendule du terminus retenue à 5 h 11 | A4.3 |
| 4 | la cloche des brumes remise en service | A4.4 |
| 5 | une réclamation classée (Aglaé) | A4.5 |
| 6 | **cinq voyageurs prêts**, un par étage (Terminus, Grand-Rue, Écailles, Tilleuls, Bains) | A4.6 |
| 7 | la flamme des trois gares (deux flammes rapportées dans les coquilles de Firmin) | A4.1 (Le tour des trois gares) |
| 8 | la répétition à deux | A5.3 |

### A4.1 `tour-des-trois-gares`: « Le tour des trois gares » (jour; trois voyages; 45 min)
- **Déclencheur**: `combe.acte3.fini`; le Règlement remis (`combe.reglement.remis`).
- **Objectif**: « Redescends la ligne: Aubrune te doit une flamme, Hautefonte une signature. »
- **Ce qu'on fait**: reprendre le train vers **Aubrune** (A4.1a), puis **Hautefonte** (A4.1b), puis retour à Combe. La page « Courses de la ligne » du carnet liste chaque visite **avec ses prérequis** (tableau ci-dessous): une visite dont les prérequis manquent y est grisée, avec ce qui manque (« Il faut d'abord avoir rencontré Célestin »). **L'étape se clôt quand toutes les visites dont les prérequis sont remplis sont faites**; les autres restent ouvertes à la page « Courses » et se font plus tard, par un nouveau voyage.

| Visite | Ce qu'on rapporte | Prérequis |
|---|---|---|
| Firmin (Aubrune) | la **flamme d'Aubrune** et **deux coquilles** d'œuf de lumignon | Règlement remis (`combe.reglement.remis`, A3.4) |
| Lucie (Aubrune) | une nouvelle de son père (suite « Le facteur », `la-decharge`; la page « Courses » n'en dit pas plus) | la carte du casier 31 lue (`combe.facteur.carte`) |
| Marthe (Aubrune) | la **méthode de la cloche** | Règlement remis (`combe.reglement.remis`) |
| Marthe (Aubrune) | la **réponse à Célestin** (carte postale avec le « h ») | Célestin rencontré (`combe.sifflet.plaque`, A4.2) |
| Ambroise (Aubrune) | le **cran d'arrêt** (à créer côté Aubrune, non bloquant; sinon le cran du Contrôleur, A4.3) | Règlement remis (`combe.reglement.remis`) |
| Alphonse Corbière (Hautefonte) | le **contre-ordre** (suite « Le coup de sifflet », `le-contre-ordre`) | le télégramme lu au bureau T3 (`combe.sifflet.bureau`) |
| Valcourt (Hautefonte) | la **lettre de regrets** pour Aglaé | Règlement remis (`combe.reglement.remis`) |
| Bureau 512 (Hautefonte) | la **flamme de Hautefonte** | une coquille libre (visite de Firmin faite) |
| Zita Marchetti (Hautefonte, Le Moineau Gris) | l'étape `la-reine` du Dernier bal (06.1) | `hautefonte.zita.promesse` et `combe.bal.deux-bancs` (le carnet de bal a nommé Zita) |

- **A4.1a Aubrune** (voir D-30 à D-34): **Firmin**: la **flamme d'Aubrune**, un lumignon allumé à la lanterne du quai, celle de son oncle Émile, que les joueurs ont rallumée à la fin de l'acte 3 d'Aubrune (fait existant `aubrune.lanterne.allumee`; « Elle tient depuis que vous l'avez levée. C'est son horaire, maintenant. »), qu'on porte dans une coquille d'œuf des lumignons; il en donne **deux**, une par joueur, la seconde pour la flamme de Hautefonte. La nouvelle qu'Émile est vivant lui **confirme ce qu'il devinait** (D-30). **Lucie**: on lui dit qui attendait la décharge; elle se souvient de la ligne du dernier sac de Combe, sans décharge, trouvée dans le registre de la Poste (année 1987) pendant « Les lettres en retard », qu'elle a signée sans savoir qu'elle était attendue, et en donne le double au carbone avec un mot de sa main (D-31, D-31b). Aucun sac de Combe n'est à la consigne d'Aubrune. **Marthe**: la **méthode de la cloche des brumes**, et la **réponse à Célestin** (carte postale avec le « h ») (D-32). **Ambroise**: le **cran d'arrêt** de laiton qui retient une grande pendule à l'heure qu'on veut (D-33; à créer côté Aubrune, non bloquant: sans ce dialogue, le cran du Contrôleur laissé à la consigne de Combe suffit, A4.3). Chacun d'eux dit qu'il **viendra samedi** pour la Grande Veillée: ils reçoivent une invitation d'Émile.
- **A4.1b Hautefonte** (voir D-35 à D-38): **Alphonse Corbière**, l'archiviste: le **contre-ordre** (« RETIREZ SUSPENSION STOP DÉPART AUTORISÉ STOP »), qui lève l'ordre de service 87/512 dont le télégramme de Théophile est la copie reçue à Combe; il le signe en renvoyant à l'aveu déjà fait à Hautefonte (PROPOSITION de pont, 09.2); **Valcourt**, le directeur: la **lettre de regrets** destinée à Aglaé (« La Compagnie regrette que le thé ait refroidi ») (09.2); **le bureau 512**: la **flamme de Hautefonte**, prise à la lampe verte que Corbière laisse allumée pour Anatole, dans la seconde coquille de Firmin. Si `hautefonte.zita.promesse`: **Zita Marchetti** au Moineau Gris (06.1, `la-reine`). Émile a confié des **invitations** pour Corbière, Clémence Aubier et, si elle a promis, Zita: ils viendront par le train de nuit de la voie 9 bis (départ 5 h 12, à l'aube du samedi), et passeront la journée au buffet de Jacqueline.
- **Chacun**: on se partage les visites (l'un va voir Marthe, l'autre Ambroise, puis on se retrouve chez Firmin et chez Lucie); rien n'est « pour un seul ».
- **Objets**: deux coquilles, flamme d'Aubrune, flamme de Hautefonte, décharge, carte de Marthe, méthode de la cloche, cran d'arrêt, contre-ordre, lettre de regrets.
- **Récompense**: les objets; amitié des visités (+20); les **invitations** à la Grande Veillée.
- **Rattrapage**: tout objet oublié se rapporte plus tard par un nouveau voyage; Combe-Veilleuse reste intact (pas de délai); le duo peut interrompre le tour à tout moment.

### A4.2 `plaque-tournante` ⚑ activité (nuit puis jour; c'est l'étape `la-plaque` de la suite de Théophile, 06.8, comptée dans la suite)
- **Objectif**: « Remets la plaque tournante en service avec Célestin, l'aiguilleur de la cabine. »
- **Ce qu'on fait**: dégripper la plaque (graisse de la remise), poser la manivelle (fosse), caler quatre contrepoids d'ardoise; Célestin chuchote les noms des leviers au Cornet pendant que la Veilleuse voit où poser les mains.
- **Récompense**: condition n° 1; amitié de Célestin (+50). **Rattrapage**: graisse réassortie chaque jour.

### A4.3 `la-pendule` (jour et nuit; chantier, horloge qui tourne; 12 min)
- **Objectif**: « Remets la pendule de la halle en marche, mais garde-la à 5 h 11. »
- **Ce qu'on fait**: dans la halle T2, la pendule est arrêtée à **5 h 11**. Émile l'a arrêtée lui-même le jour de son arrivée, fin octobre 1987: « Le jour où je suis arrivé, j'ai arrêté cette pendule à 5 h 11. Tant que la pendule dit 5 h 11, le 5 h 12 n'est pas en retard. » Il faut la remonter (la clé est à la consigne), poser le **cran d'arrêt d'Ambroise** (ou celui du Contrôleur, voir Rattrapage) pour la retenir à l'heure exacte. À 5 h 11 de la grande nuit, on retirera le cran (A5.4).
- **Chacun**: l'un tient l'échelle et lit les rouages, l'autre pose le cran (deux mains, une minute). Seul: on cale l'échelle soi-même, deux fois plus long.
- **Objets**: cran d'arrêt (tour des trois gares), clé de la pendule (T4). **Récompense**: pendule en état. **Rattrapage**: sans le cran, le Contrôleur en laisse un à la consigne après le deuxième passage de l'autorail (Anatole le glisse chaque nuit dans la boîte de la consigne: « Article 7 »).
- **Dialogue**: D-21.

### A4.4 `la-cloche-des-brumes` (jour; chantier puis geste en cadence, horloge qui tourne; 18 min)
- **Objectif**: « Monte au col et remets la cloche des brumes en service. »
- **Ce qu'on fait**: sentier du col (B6 ouvert). Le clocheton (C2): remplacer la corde (corde de l'armoire T4), poser le battant de bronze, **tirer en cadence** avec la méthode de Marthe: « un coup, trois respirations, un coup ». À deux, en alternant. Seul: on tire et l'on compte soi-même, la cadence s'affiche (plus lent, aussi juste).
- **Chacun**: l'un tire, l'autre compte les respirations à voix haute; ils s'échangent. Fenêtre partagée: cran d'aide le plus généreux des deux.
- **Objets**: corde (armoire T4), battant (remise T6), méthode de Marthe (tour des trois gares). **Récompense**: la cloche sonne; **Rattrapage**: la méthode manquante est remplacée par Émile (« Je ne l'ai jamais bien su: je tire et je compte »): la fenêtre de rythme est plus large.
- **Dialogue**: D-22.

### A4.5 `la-reclamation-classee` (nuit; 8 min)
- **Objectif**: « Lis à Aglaé la lettre de regrets de la Compagnie. »
- **Ce qu'on fait**: en comité, lecture de la **lettre de Valcourt**, le directeur (lue à deux voix, un paragraphe chacun); Aglaé tamponne « Classée. » Elle cède son droit de président à Théophile.
- **Récompense**: la fenêtre d'Aglaé, rallumée à deux à l'allumoir sitôt la réclamation classée (04 section 0; elle garde en poche son ticket de première classe); la 12e réclamation de la collection (08.3); amitié (+50). La fenêtre d'Aglaé est la condition 5: il ne tient pas lieu du voyageur du Terminus (condition 6, Théophile). **Rattrapage**: la lettre se rapporte par le tour des trois gares.
- **Dialogue**: D-23.

### A4.6 `les-cinq-voyageurs` (jour et nuit; les suites, durées en 0.1)
- **Objectif** (page « Voyageurs à renseigner »): « Mets cinq voyageurs en état de partir: un par étage. »
- **Les cinq**: Terminus (Théophile: « Le coup de sifflet »; sa fenêtre se rallume à la fin de `la-lecture`), Grand-Rue (une suite au choix: Zénaïde, Aurèle ou Oscar), Écailles (une suite au choix: Gaétan ou Titouan et Mélie), Tilleuls (Amédée: « Le dernier bal »), Bains (Gilberte: « L'ordonnance du lac »). Détail et récompenses: 06.
- **Récompense**: une fenêtre rallumée par suite dénouée (le geste à deux qui clôt la suite, 04 section 0); le quartier passe en **Éveil** quand sa suite est finie; les vivants montent selon la règle unique d'arrivée (04, section 3).
- **Rattrapage**: les suites non choisies restent ouvertes pour plus tard. Une suite entamée peut être laissée en l'état.

### A4.7 `service` (jour ou nuit, au quai ou au bureau T3; 3 min)
- **Déclencheur**: les huit conditions du Règlement cochées, sauf la répétition (A5.3).
- **Objectif**: « Dis à Émile que la halte est en service: il choisira la nuit. »
- **Ce qu'on fait**: l'annoncer à Émile. Il fixe: « Ce soir. » Si l'annonce est faite avant 20 h 30, la **nuit du premier départ** commence à 20 h 30 le soir même; faite après 20 h 30, elle commence le lendemain à 20 h 30.
- **Fait**: `combe.acte4.fini`. **Rattrapage**: aucun.

## 7. Acte 5: « 5 h 12 » (une nuit et un matin, 58 min)

### A5.1 `la-veilleuse-du-col` ⚑ scène (nuit, dès 20 h 30; 15 min)
- **Objectif**: « Monte au col avec Émile et rallume la Veilleuse avec les trois flammes. »
- **Ce qu'on fait**: dès 20 h 30 (la Veilleuse ne montre rien avant), avec Émile et **Barthélemy** (visible à la Veilleuse, entendu au Cornet), on monte à la **Veilleuse de pierre** (C1). La lanterne à trois chambres reçoit **trois flammes**: celle d'Aubrune (un joueur la porte dans sa coquille), celle de Hautefonte (l'autre, dans la seconde coquille de Firmin), celle de Combe (Émile, d'une pipe). **Interprètes** (Veillée n° 12): Barthélemy parle à Émile par les joueurs: « Dites-lui que c'est moi qui l'ai éteinte, en 1993. »; Émile: « Elle n'était pas éteinte, elle attendait. » La Veilleuse du col s'allume: les **lanternes de la voie de brume** s'allument une à une, du col jusqu'au heurtoir, en bas.
- **Chacun**: l'un porte la flamme d'un lieu, l'autre celle d'un autre: ils les posent **ensemble** (Espace dans la même seconde), Émile pose la troisième.
- **Récompense**: la Veilleuse du col est allumée, **Éveil du Col**, amitié de Barthélemy et d'Émile (+50), photo « La Veilleuse du col ». **Rattrapage**: la scène attend le duo au col, chaque nuit de 20 h 30 à 5 h; les deux flammes sont acquises puisque A4.7 exige la condition 7.
- **Dialogue**: D-40.

### A5.2 `le-the-des-voyageurs` ⚑ scène (nuit; 12 min)
- **Objectif**: « Prépare un thé pour tous les voyageurs avant le départ: ceux qui montent et ceux qui restent. »
- **Ce qu'on fait**: servir **le thé du quai** à tous (vapeur), dans la halle; chacun prend sa tasse; les mots d'adieu se disent (**adieux anticipés**): Aglaé donne la présidence, Zénaïde apporte sa fondue (à goûter pour de vrai), Oscar rend les cartes, les enfants se cachent derrière Émile.
- **Qui monte** (règle de départ des esprits): pendant le thé, la page « Voyageurs » du carnet propose chaque esprit dont la fenêtre est rallumée, coché « monte » par défaut; le duo peut en retenir autant qu'il veut (un esprit n'est décoché que si les deux joueurs l'ont décoché: les deux voient la même page). Aglaé et Théophile montent par défaut comme les autres; s'ils sont retenus, la scène d'A5.5 suit sa variante (D-41). Les esprits qui ont choisi de rester ne sont pas cochés: Barthélemy (il a laissé sa fenêtre vert d'eau et garde la flamme), Titouan et Mélie (« pour plus tard »), et tout esprit attendu par une Veillée de la Grande Veillée (Aurèle, qui attend Lucie; Oscar, si Honorine est invitée). Aucune limite de départs par nuit (cahier 6.6.5). Un esprit retenu reste prêt: chaque soir ensuite, la page « Voyageurs » permet de le faire monter au 5 h 12 suivant. Les secrets non lus d'un esprit parti restent lisibles au carnet, sur sa page de la rubrique « Voyageurs », sans cérémonie; parfois une ligne de sa main au Livre de réclamations.
- **Chacun**: l'un verse, l'autre porte (deux plateaux), la Veilleuse voit les cadeaux qu'on fait aux voyageurs, le Cornet entend ce qu'ils murmurent.
- **Récompense**: amitié (+20 à tous). **Rattrapage**: aucun.
- **Dialogue**: D-24.

### A5.3 `repetition` ⚑ activité (nuit, 5 h; 8 min)
- **Objectif**: « Répète les gestes de la nuit avec Émile: voie ouverte, Veilleuse haute, Cornet tendu. »
- **Ce qu'on fait**: Émile explique les trois gestes: **« Voie ouverte! »** (on bascule le heurtoir à bascule), **« Veilleuse haute! »** (on lève la Veilleuse, 3 secondes), **« Cornet tendu! »** (on tend l'oreille vers la voie). Ils sont dits à voix haute, en cadence, à deux. Théophile fait le métronome.
- **Chacun**: un geste chacun; on s'échange; chacun fait les trois; la répétition se valide quand chacun a fait chaque geste une fois à l'heure.
- **Récompense**: la condition n° 8. **Rattrapage**: Coup de pouce et Grand coup de pouce élargissent la fenêtre de 25 et 50 % (fenêtre partagée: cran le plus généreux des deux).
- **Dialogue**: D-25.

### A5.4 `5h11` ⚑ activité (nuit, 5 h 11; heure propre; 5 min)
- **Objectif**: « À 5 h 11 pile, retire le cran d'arrêt de la pendule. »
- **Ce qu'on fait**: devant la pendule (T2), en présence d'Émile seul; Théophile attend déjà sur le quai. Émile affiche le contre-ordre sous la pendule (« Départ autorisé. »), puis l'on **retire le cran** (Espace) précisément à 5 h 11: la pendule repart. L'autorail arrivera **à l'heure**. Pendant l'étape, la pendule suit son heure propre: la trotteuse fait son tour en 60 secondes réelles et l'horloge du monde l'attend.
- **Chacun**: un joueur retire le cran, l'autre annonce « maintenant! » en lisant la trotteuse: fenêtre de 2 secondes, 2,5 s au Coup de pouce, 3 s au Grand coup de pouce; la fenêtre est commune aux deux, au cran le plus généreux des deux.
- **Récompense**: la pendule marche. **Rattrapage** (unique pour A5.4 et A5.5): ratée, Émile remet le cran, la trotteuse revient avant 5 h 11 et l'on recommence dans la même nuit, autant de fois qu'il faut: le Contrôleur attend. Il ne repart que si le duo quitte la scène (« Plus tard », ou un joueur qui s'éloigne du quai); la nuit suivante, la pendule est revenue à 5 h 11 et **seules A5.4 et A5.5 se rejouent** (A5.1 à A5.3 restent acquises).

### A5.5 `l-autorail-s-arrete` ⚑ scène (nuit, 5 h 12; **scène forte**; 10 min)
- **Objectif**: « À 5 h 12, lève la Veilleuse: le train va s'arrêter. »
- **Ce qu'on fait**: les trois gestes en direct. L'**autorail crème** arrive, **s'arrête dans un soupir de freins** devant le quai. Le Contrôleur descend et regarde sa montre: « À l'heure. Pour une fois, on ne dira pas que c'est ma faute. » Il lit la liste (D-41), selon la page « Voyageurs » (A5.2): Aglaé, si elle est cochée, monte la première (première classe: elle exige le compartiment), puis les autres voyageurs cochés, un à la fois dans la flaque de la Veilleuse. Théophile, sur le quai, **donne le coup de sifflet de départ**, le geste manquant (étape `le-coup-de-sifflet` de sa suite, sans autre condition), puis monte s'il est coché. Gilberte, si elle monte, s'endort sur la banquette. **Barthélemy ne monte pas** (sa fenêtre est restée vert d'eau): « Quelqu'un doit allumer pour les suivants. » Anatole ferme les portes et regarde Émile: « Monsieur Lacombe, vous attendrez. Il y en a un chaque nuit désormais. » L'autorail repart sur ses rails, remonte la pente au-delà du heurtoir et disparaît au col, derrière la Veilleuse de pierre.
- **Chacun**: la Veilleuse voit chaque embarquement (chaque voyageur a son geste final); le Cornet entend les derniers mots (chuchotés à qui ne les entend pas).
- **Récompense**: la **photo « Le premier départ »**; cette nuit-là, chaque quartier dont un esprit est monté garde ses fenêtres ambre jusqu'au matin (décor); le **fait** `combe.acte5.depart`; la musique **Sifflet de 5 h 12**; les **vivants** des suites pas encore jouées montent un par matin (A5.6); le **Mot d'Émile** change.
- **Rattrapage**: voir A5.4 (rattrapage unique); si un joueur n'est pas là, la scène l'attend.
- **Dialogue**: D-41, D-42.

### A5.6 `matin-apres` (jour; 8 min)
- **Objectif**: « Redescends au quai: Émile veut te parler. »
- **Ce qu'on fait**: matin: les premières fumées (les poêles des vivants déjà installés). **Jacqueline** arrive par la Porte basse avec une valise: installée au buffet depuis que le Terminus est à 2 ou moins, elle est redescendue la veille chercher ses affaires et reste pour de bon (D-43: « Elle est revenue. Avec une valise, cette fois. »); elle ouvre l'**étage** de la maison du chef de gare avec la clé de sa chambre d'enfant (04 3.1). Émile (D-43) annonce qu'il a écrit à Aubrune: **samedi**, le train des retours amènera ceux qu'on a invités.
- **Les matins suivants, jusqu'au samedi**: chaque matin, s'il en reste, **un vivant d'une suite pas encore jouée** monte à la Porte basse (règle 5 de 04, section 3), dans l'ordre des suites ouvertes: scène d'arrivée de 3 minutes (« On voit de la fumée depuis Pied-de-Combe. Je suis venu voir qui a rallumé. »); si sa suite se joue ensuite, l'étape d'accueil se franchit en lui parlant. Le mot d'Émile compte les jours jusqu'au samedi de la Grande Veillée (« Plus que [n] matins. Le thé sera prêt. », n recalculé chaque matin).
- **Récompense**: la maison du chef de gare passe au **rez-de-chaussée habitable** (récompense du coup de sifflet) et son étage s'ouvre. **Fait**: `combe.acte5.fini`.

## 8. Épilogue: « La Grande Veillée » (samedi, environ 1 h)

- **Déclencheur**: le premier samedi au moins deux jours après `combe.acte5.fini` (le temps que la lettre d'Émile arrive), à 16 h: **le train des retours** (Rosalie, locomotive Georgette) arrive. Les invités de Hautefonte, venus le matin par le train de nuit de la voie 9 bis (A4.1b), attendent sur le quai.
- **Objectif**: « Accueille le train du samedi: tout le monde est venu. »
- **Ce qu'on fait**: scène d'arrivée en gare, **dix-sept invités au plus** (une vingtaine de personnes sur le quai avec Émile et les vivants): **Rosalie** (qui n'avait jamais mené un train jusqu'ici), **Firmin, Ambroise, Marthe, Honorine, Lucie, Odette, Colette, Armand, Jeanne, Léon**, et si la fanfare de la halte est fondée (`aubrune.fanfare.fondee`) **Solange, Barnabé, Martial** (Aubrune); **Alphonse Corbière, Clémence Aubier** et, si elle a promis (`hautefonte.zita.promesse`), **Zita Marchetti** (Hautefonte; PROPOSITION 09.2). Les enfants (Jeanne, Léon) **voient les esprits sans lanterne**: ils saluent Titouan et Mélie.
- **La nuit** (20 h 30 à 5 h 12): la fête. **Les Veillées d'interprète**, jouées dans l'ordre qui convient (chacune 4 à 6 minutes), chacune seulement si le fait qui la porte existe:
  1. **Firmin et Émile**: pas d'interprète (deux vivants), mais une scène à deux pour la **montre**: **Firmin rend sa montre à Émile**, qu'il remonte chaque matin depuis que les gardes sont venus (D-44). Puis **Firmin et Théophile**, par les joueurs: le stagiaire des étés 1966 à 1969 salue son vieux chef (Théophile, s'il a été retenu: s'il est parti, c'est Émile qui parle à sa place, sans interprète: l'adieu n'attend pas).
  2. **Lucie et Aurèle** (D-45), avec la décharge et le « Ha! » partagé (si `combe.facteur.cloture`).
  3. **Marthe et Célestin** (D-46), avec le « h » (si la carte de Marthe a été lue à Célestin).
  4. **Honorine contre Oscar** aux cartes, Veillée n° 14 comique (elle triche mieux; si `combe.donne.excuse`).
  5. **Répliques de présence**, sans Veillée (scènes déjà jouées ou entre vivants): Ambroise devant sa pendule, Armand et Clothilde, Margaux et Clothilde (la craie), Roland et les enfants (si leur suite est faite); réplique de présence de Clothilde seulement si elle est restée (retenue à la page « Voyageurs »); si Zita est venue et que Hugo est monté, ils dansent enfin « La Dernière ».
- **5 h 12**: **le deuxième départ**: Aurèle (si sa suite est finie) et Célestin, dont la fenêtre (cabine T12) se rallume à la fin de sa Veillée, montent après leurs Veillées; les autres selon la page « Voyageurs ». Avant le départ, Corbière règle à Anatole les quatorze billets N.S.T. (« C'est réglé. Article 12. »); il n'est pas sur la liste des voyageurs. Marthe sonne la **cloche des brumes**: un coup, trois respirations, un coup. Anatole, qui descend déjà de l'autorail à Aubrune et au premier départ, **pour la première fois reste après le départ et demande un thé**. Le décor (les trois lieux): au loin, les lumières de la ligne s'allument une à une jusqu'à Aubrune, dont celle de la halte des Genêts (cinématique de 20 secondes).
- **Décision à deux (Émile)**: Anatole demande: « Où le chef de ligne passe-t-il sa retraite? » Les deux joueurs doivent **choisir ensemble**: **rentrer à Aubrune** avec Firmin, ou **rester chef de gare** de Combe. Aucune option n'est mauvaise. Chacun choisit sur son écran; le choix ne se valide que quand les deux réponses sont les mêmes; sinon Anatole attend (« Deux voix, une réponse. ») et la scène reste ouverte.

| Choix | Ce que le lieu garde |
|---|---|
| Émile **rentre à Aubrune** | il s'installe au bureau de la halte, chaque matin le mot d'Émile arrive **par lettre** (Lucie le dépose au wagon); Jacqueline devient cheffe de gare; Firmin et Émile passent les samedis ensemble; **la Veillée du quai d'Aubrune** devient « Veillée des deux chefs » |
| Émile **reste** | il tient le bureau T3; Firmin vient chaque samedi, par le train de 10 h 04; Jacqueline tient le buffet; **le Mot d'Émile** continue en main propre; la Grande Veillée devient la **fête du Retour**, annuelle |

- **Fait**: `combe.fin`; **la Fin** (écran: « Fin de la ligne. Début de la veille. ») puis **retour au jeu** (la nuit même, en 6 h).
- **Rattrapage**: la Grande Veillée **attend** le duo aussi longtemps qu'il faut (le samedi suivant): les invités restent « en route ». Les personnages d'Aubrune présents peuvent être limités à ceux dont les suites sont faites (liste minimale: Firmin, Lucie, Marthe, Ambroise, Rosalie).
- **Récompenses finales** (trois lieux): le **titre de gardes de la Petite Ligne** (écusson du profil), la **carte de ligne complète** (voyage libre et gratuit sur trois lieux, instantané: l'**Omnibus** du samedi: une rotation de loisir), la **lanterne dorée** (une Veilleuse décorative), le **portrait de groupe** (photo des invités sur le quai) et **un mot d'Émile** pour chaque lieu.
- **Dialogue**: D-44 à D-48.

## 9. Ce que la suite débloque, en résumé

| Quoi | Quand |
|---|---|
| Établi, malle à bretelles (plan trouvé à la remise T6 après A3.6; matériaux: 4 sangles de cuir de la remise, 1 toile cirée du wagon, 6 clous, 2 planches grises), sac de 20 cases | acte 3 |
| Crémaillère (trajet rapide; chantier de 15 minutes) | dès A3.5, facultatif; Hugo la finit si la fente est faite |
| Maison du chef de gare | hors d'eau en A3.6; rez-de-chaussée habitable et étage (clé de Jacqueline) en A5.6 |
| Source chaude, pêche de nuit | acte 4 |
| Buffet, auberge, bains, brocante, salle des fêtes, école, forge | à l'installation de chaque vivant (04, section 3) |
| Fêtes: Réveil du lac, Bal du kiosque, Nuit des veilleuses, Grand silence (08.5) | après A5.5 |
| Suites facultatives restantes | acte 3 en continu |
| Retardataires (06.9) | en petits arcs, sur événements, après A5.5 |
| Omnibus des trois gares | après la Grande Veillée |
| Veillées d'interprète (14) | acte 3 en continu |

## 10. Étapes à deux, ensemble (⚑)

Toutes demandent les deux joueurs au même endroit; toutes peuvent être franchies avec l'aide du réglage de chaque joueur et **reprises sans coût**. Les autres étapes de nuit avec un esprit demandent aussi les deux joueurs à moins de 30 m (0, « À deux »).

| Type | Étapes |
|---|---|
| ⚑ scène (horloge figée) | Prologue, A1.1, A1.4, A1.6, A1.7 (introduction), A1.8, A2.7, A3.1, A3.2, A3.3, A3.4, A5.1, A5.2, A5.5, Grande Veillée |
| ⚑ activité (horloge qui tourne, ou heure propre) | A1.7 (huit veilleuses), A4.2 (`la-plaque`), A5.3, A5.4 (heure propre de la pendule) |

Ne sont plus ⚑, parce qu'un joueur seul peut les faire (plus lentement): A2.6 (les veilleuses, sans leurre ni avertissement), A4.3 (la pendule), A4.4 (la cloche).

## 11. Les 14 Veillées d'interprète

| # | Qui parle | À qui | Étape (lieu, heure) |
|---|---|---|---|
| 1 | les voyageurs | Émile (porte) | A3.2 (T9, nuit) |
| 2 | Gilberte | Julien | `la-nuit-calme`, suite de Gilberte (dispensaire G4, nuit) |
| 3 | Zénaïde | Perrine | `la-recette-de-perrine`, suite de Zénaïde (auberge G2, dès 20 h 30) |
| 4 | Gaétan | Hugo | `bien-fendu`, suite de Gaétan (clocheton C2, nuit, acte 4) |
| 5 | Amédée | Félicie | `la-baguette-baissee`, suite du bal (kiosque L1, nuit) |
| 6 | Joseph, Léontine | Fabrice | `la-baguette-baissee`, suite du bal (kiosque L1, même nuit) |
| 7 | Théophile | Jacqueline | `la-lecture`, suite de Théophile (quai T1, entre 20 h 30 et 23 h, n'importe quelle nuit avant le premier départ) |
| 8 | Titouan, Mélie | Roland | `la-grande-cachette`, suite des enfants (école L5, sous l'escalier, nuit) |
| 9 | Clothilde | Margaux | `la-craie`, suite des enfants (école L5, nuit) |
| 10 | Aurèle | Lucie | Grande Veillée (poste G3) |
| 11 | Célestin | Marthe | Grande Veillée (cabine T12) |
| 12 | Barthélemy | Émile | A5.1 (col C1, dès 20 h 30) |
| 13 | Théophile, s'il a été retenu au premier départ (sinon Émile parle à sa place, sans interprète) | Firmin | Grande Veillée (quai T1) |
| 14 | Oscar | Honorine | Grande Veillée (tabac G5, à titre comique) |
