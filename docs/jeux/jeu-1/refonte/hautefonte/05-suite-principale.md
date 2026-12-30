# Hautefonte: la suite principale, « Le bureau 512 »

Auteur: game-designer, 2026-12-04. Développe la section 6.5 du cahier (« Le bureau 512 », cinq temps) sans la contredire, et se raccorde à `ecriture-actes-2-3.md` (troisième lettre « Merci pour la lanterne. Bureau 512: frappez fort. », ordre de mission, Contrôleur nommé Anatole, registre de nuit d'Émile trouvé dans la cave, Firmin qui a tenu le registre six semaines, lettres du Service des haltes). Durée visée: **9 h 14** (554 minutes, somme des étapes) pour un duo médian, soit environ 28 à 32 journées de jeu. Dialogues réplique par réplique: fichier 07. Mécaniques: fichier 02.

## 1. Règles de fond de la suite

**Identifiants proposés.** Suite `le-bureau-512` (`kind: main`), cinq chapitres regroupés en actes; chaque étape écrit le fait `hautefonte.acte<n>.<étape>` (« ouvert » puis « fait »). Les dialogues d'étape sont de priorité 60, les souvenirs de 30, les confidences de 40, comme à Aubrune.

**Tout se joue sans compte à rebours.** Aucune date ne bloque l'histoire (le conseil se tient le lendemain du dépôt du dossier). Les jours de la semaine ne servent qu'aux paies et aux fêtes, jamais aux étapes: la paie du lundi a une avance, les jeux de service ont leurs créneaux mais chaque étape a une variante hors créneau.

**Étapes dans un lieu à horaires.** Une étape qui se joue dans un lieu à horaires (le siège, les archives, un commerce) ne se déclenche qu'à l'ouverture du lieu. Hors des heures, le carnet affiche l'objectif suivi de l'heure d'ouverture (« Le siège ouvre lundi à 9 h »). Concerne notamment `convocation`, `vol`, `suspects`, `scene-du-vol`, `depot` et `repetition`. Un rendez-vous manqué (heure dite dans l'objectif) est reporté au lendemain, même heure.

**Marche et horloge (plan du 2026-12-05).** Une heure de jeu dure 125 secondes réelles: **une minute de jeu = 2,1 s réelles = 3,1 m de marche**, et 90 m par minute n'est vrai qu'en minutes réelles. Tout rendez-vous de cette suite compte donc la marche en amont: la table de référence est `hautefonte/plan/plan.md`, section 6 (porte du siège à l'arrêt « Gare » 182 m = 58 minutes de jeu; quai 9 bis à la Cité 195 m = 1 h 02; place de la Gare à l'arrêt « Port » par le halage 303 m = 1 h 37; place des Arcades à l'arrêt « Hauteurs » par les Escaliers 283 m = 1 h 31). Le tram, lui, garde son horaire et se joue en scène de voyage sautable (cahier 4.1 bis, A29: sauter raccourcit la scène, l'heure d'arrivée ne change pas). Les ponts et le tunnel du tram sont fermés aux piétons (règlement 14 bis).

**Un seul lieu.** Hautefonte est un seul lieu dont les quatre quartiers sont des zones (ADR 0022): les deux joueurs peuvent être dans deux quartiers à la fois (correspondances, filatures, rendez-vous doubles).

**Approvisionnement garanti.** Aucune étape ne demande un objet de saison. Tout objet exigé vient d'une des sources suivantes, valable en toutes saisons:

| Objet d'histoire | Où il s'obtient | Prix ou condition | Saison |
|---|---|---|---|
| Ticket de tramway | kiosque de Nanou; gratuit après l'étape `visas-complets` (badge de service) | 0,50 € | toute l'année |
| Plan de ville, Indicateur | kiosque de Nanou | 1,00 € chacun (le premier plan est offert aux gardes) | toute l'année |
| Savon parfumé | Bains du Port, herboristerie du parc | 1,50 € | toute l'année |
| Plat du jour, sandwich | brasserie du Terminus | 3,00 € et 1,50 € | toute l'année |
| Gardon, brème, carpe | canal et port (pêche) ou halle au poisson (prix au fichier 08) | | toute l'année (heures variables) |
| Loupe, tampon d'enquêteur | cadeaux de l'inspectrice Aubier | étape `ecriture-de-nuit` | |
| Badge provisoire, badge de service | guichet des badges | étapes `guichet`, `visas-complets` | |
| Registre de nuit d'Émile, lettres d'embauche, cartes de ligne, billet poinçonné, photo de Lucie | déjà dans le sac ou envoyés par Aubrune (étape `piece-photo`) | acquis à Aubrune | |

**Rattrapage commun à toutes les étapes.**

1. **Un joueur absent ou en retard**: l'étape se franchit par l'autre; la scène attend le retour des deux quand elle est marquée « à deux obligatoire ». Une ligne au bas de l'écran dit à celui qui arrive ce qu'il a manqué (cahier 4.10).
2. **Un joueur rate une mécanique** (rythme, service, tournée): après deux essais, une main amicale offre une variante simple (« Coup de pouce »: l'habitant fait le geste, la suite se déroule sans perte). Jamais d'objet rare perdu.
3. **Un joueur refuse** (« Plus tard »): chaque dialogue d'étape propose « Plus tard », qui abrège: l'habitant dit l'essentiel en une réplique et l'étape avance, sans rien perdre. Un seul comportement dans tout le jeu. Le carnet dit toujours quoi faire ensuite, en une phrase (R70).
4. **Mécanique non développée**: chaque étape marquée [M] a une **variante scène**: une scène écrite (fichier 07) qui remplace le jeu en une minute, sans perte de récompense.
5. **Seul**: toutes les étapes sont faisables par un joueur seul (CA-31), sauf **le dénouement**, marqué **[À DEUX OBLIGATOIRE]**: le conseil (`conseil`) et le classeur (`classeur`), qui comptent pour un seul dénouement. Le voyage en train garde sa règle (les deux sur le marchepied).
6. **Étapes marquées [à deux]**: scènes asymétriques où chacun voit la moitié de l'information; faisables seul, la moitié manquante est lue par un habitant ou par la scène.

**Exception, justifiée.** `conseil` et `classeur` forment le dénouement du lieu: ils se jouent à deux comme à Aubrune (cahier 2.1, un dénouement par lieu). `nuit-9bis` se joue aussi seul: le joueur présent montre les deux cartes de ligne, la seconde étant prise au coffre commun.

**Rebondissements, dans l'ordre:** (1) l'étage 5 s'arrête au 511 (acte 1); (2) le registre est volé pendant l'inventaire où l'on était (acte 2); (3) la signature de la fiche de paie est celle des lettres d'Émile (acte 1) et le talon de tram mène à un manteau gris (acte 2); (4) le directeur vend pour payer 312 retraites, le promoteur est un maquettiste (acte 3); (5) le comptable qui avait supprimé le train est celui qui le garde depuis trente ans (acte 4); (6) la Compagnie elle-même a rouvert la halte d'Aubrune par lettre (acte 3, retrouvé au conseil); (7) le conseil vote le classement; (8) derrière un classeur, le bureau 512, une machine à écrire encore tiède, quatre cent seize lettres revenues et deux billets (acte 5).

## 2. Les pièces d'enquête (documents de la suite)

Ces documents alimentent les **Rapprochements** (fichier 02, section 6). Chacun est une fiche; les « champs » sont ce qu'on souligne et rapproche.

| Id | Document | Champs principaux | Où |
|---|---|---|---|
| D01 | fiche de paie des gardes | signature « É. Lacombe », tampon « Caisse 512/D », rubrique « Divers » | acte 1 |
| D02 | lettre d'embauche d'Aubrune | signature « É. Lacombe », main de l'écriture | acte 1 (déjà dans le sac) |
| D03 | livre des sorties de salle | noms (l'entrée de 20 h 20 n'en porte pas, seulement la clé 17), heures (entrée 20 h 20, sortie 20 h 45), cotes | acte 2 |
| D04 | bons pneumatiques de la soirée | numéros de cote, heures, écriture au crayon | acte 2 |
| D05 | registre des clés | clé n° 17: trois porteurs (Corbière, Valcourt, Casimir Lebon) | acte 2 |
| D06 | plan de la salle de lecture | porte du sous-sol, tube, deux pupitres | acte 2 |
| D07 | talon de tramway poinçon 7 | heure 21 h 48, ligne A, arrêt Gare, tarif plein | acte 2 |
| D08 | procès-verbal d'inventaire | liste des cotes à détruire, signature Valcourt | acte 2 |
| D09 | annonce de recrutement (30 ans) | « La Compagnie de la Petite Ligne recrute deux gardes de ligne... », 15 mars chaque année | acte 3 (kiosque) |
| D10 | ordre permanent d'insertion | « Caisse 512/D », paraphe « A. C. » | acte 3 (Gazette) |
| D11 | lettres du Service des haltes (3): réouverture, gratification, mise à l'heure d'hiver | réouverture: « la halte figure de nouveau au tableau des arrêts »; gratification: mandat contresigné par le directeur | acte 3 |
| D12 | ordre de service 87/512 | suppression du train de nuit, dactylographié, la lettre « e » qui saute, signé « A. C. » | acte 3 (archives) |
| D13 | lettre d'Émile (3e, « Bureau 512: frappez fort ») | la même lettre « e » qui saute | acte 1 (déjà dans le sac) |
| D14 | plan de l'étage 5 | 11 bureaux, couloir de 33 m | acte 3 |
| D15 | registre des trains de nuit 1951 à 1987 (cote 17) | 6 311 lignes, « N.S.T. » (nuit sans titre), dernière page | acte 4 |
| D16 | procès-verbaux du conseil de 1987 | aucun vote de fermeture | acte 4 |
| D17 | Indicateur de 1987 (Isma) | ligne N, « 5 h 12. Hautefonte. S'il est à l'heure. » | acte 4 |
| D18 | photo de Lucie et cartes poinçonnées | traînée claire, carrés réguliers | acte 4 |

## 3. Acte 1, « Badge provisoire » (121 minutes)

*Ce qu'on apprend:* la ville, les quatre mécaniques d'accueil, le logement. *Zone ouverte à la fin:* tout Hautefonte (sauf l'étage 5 par l'ascenseur et le sous-sol des archives).

### Chapitre 1, « Terminus pour vous » (24 min)

**1. `arrivee`: Terminus pour vous** (8 min) [à deux]
- *Déclencheur:* le premier voyage d'Aubrune (l'autorail de 5 h 12 de la scène `en-voiture`) arrive à la voie 9 bis.
- *Objectif affiché:* « Porte ta valise à la consigne, au bout du quai, côté hall. »
- *Faire:* scène `terminus-pour-vous`: Anatole ouvre la porte, annonce « Terminus. Pour vous. », les deux descendent; il est **6 h 30 à l'horloge** (cahier 4.1 bis: l'autorail arrive à 6 h 30; c'est l'heure affichée qui fait foi, donc le carillon de la tour sonne **la demie** et aucun son ne dit 5 h 15, hautefonte/11-son.md); le quai (47 m) est désert, la douzième horloge est arrêtée sur 5 h 12; le Contrôleur reste sur le marchepied (« Article 3: le Contrôleur ne quitte pas son train en ville »); le train repart sans bruit. Ensuite on traverse le hall (premier plan large de la ville): de la porte de l'autorail à la place, 109 m, 1 min 13 s réelles, 35 minutes de jeu si l'horloge court pendant la scène, soit **vers 7 h 05 sur la place**, quand le tram de 7 h 00 vient de quitter l'arrêt (sa sonnette s'éloigne); premier geste de jeu: chacun porte sa valise jusqu'au guichet de la consigne et l'y dépose (le coffre commun, cahier 4.6).
- *Chaque joueur:* l'un lit l'horloge arrêtée (sa vue est la douzième horloge), l'autre voit l'horaire du quai (« Départs: néant »); ils se le disent. Faisable seul: la scène lit l'autre moitié.
- *Objets:* aucun. *Récompense:* le premier jingle de la ville.
- *Débloque:* le hall et la place. *Rattrapage:* l'étape se franchit dès que l'un est descendu.

**2. `kiosque`: Un plan de la ville** (4 min)
- *Déclencheur:* sortie du hall.
- *Objectif:* « Demande ton chemin à la kiosquière, sur la place de la Gare. »
- *Faire:* dialogue `nanou-accueil`: elle offre le premier plan (« Les gardes ne paient pas le premier plan. »), vend un ticket de tram (0,50 €); elle indique « le siège, c'est la grande bâtisse; au guichet des badges ».
- *Objets:* plan de ville (offert), toute saison. *Récompense:* plan, première entrée du carnet « Carte ».
- *Débloque:* la carte des quatre quartiers (quartiers visibles, noms inconnus), la Ceinture (ligne A, payante: 0,50 € le ticket). *Rattrapage:* aucun.

**3. `guichet`: Le guichet des badges** (6 min)
- *Déclencheur:* entrée du siège.
- *Objectif:* « Présente ton ordre de mission au guichet des badges, dans le hall du siège. »
- *Faire:* dialogue `prudence-badge`: Prudence cherche « Lacombe, Émile » à l'effectif, ne trouve rien, brandit le règlement 14 bis, délivre un **badge provisoire** (chacun le sien, marqué « 511 », elle rature « 512 »); exige **quatre visas de voisinage** pour le valider; propose de le faire en deux: un visa vaut pour les deux badges.
- *Objets:* badge provisoire (un par joueur). *Récompense:* badge.
- *Débloque:* l'entrée du siège (étages 1 à 4 et 6 à 10 par l'ascenseur). *Rattrapage:* si un joueur refuse, Prudence tamponne son badge « Sous réserve ».

**4. `escalier`: L'étage qui s'arrête** (6 min)
- *Déclencheur:* après `guichet`.
- *Objectif:* « Monte voir l'étage 5: l'ascenseur ne s'y arrête plus, prends l'escalier. »
- *Faire:* l'ascenseur saute le 5 (bouton muré, étiquette « en travaux depuis 1987 »); on monte à pied; couloir 501 à 511; tout est vide, poussiéreux; au bout, une porte entrebâillée: Corbière, qui dit « Excusez-moi, je ne vous attendais pas », offre du thé, dit qu'il est « le dernier à l'étage ». Dialogue `corbiere-premiere-visite`: il écoute l'histoire du bureau 512, pâlit à peine, promet de chercher « dans les plans ».
- *Chaque joueur:* l'un compte les portes du couloir (jusqu'à 511), l'autre lit le plan mural (jusqu'à 511): ils se le disent (indice pour `fenetre-en-trop`). Faisable seul.
- *Récompense:* amitié de Corbière (+20). La tasse de thé (objet: boisson, faim +5) vient ensuite, à deux, avec la scène du thé dans son bureau; ce n'est pas une récompense de l'étape.
- *Débloque:* l'étage 5. *Rattrapage:* aucun risque; si un joueur ne monte pas, l'autre franchit.

*La première nuit* (dortoir): le dortoir des cheminots, gare, 0 €, lits de camp, est ouvert tant que le logement n'est pas reçu (étape `appartement`). Il fait office d'abri; rien n'est perdu à y dormir plusieurs nuits.

### Chapitre 2, « Quatre visas » (62 min)

Chaque visa est un **tutoriel** d'une mécanique de la ville, dans l'ordre qu'on veut, séparés ou ensemble. Les deux badges partagent les visas: les joueurs peuvent donc se partager la ville.

**5. `visas`: Les quatre visas** (3 min)
- *Déclencheur:* après `guichet`.
- *Objectif:* « Fais viser ton badge par quatre voisins: la brasserie (Gare), les bains (Quais), le bazar (Arcades), la radio (Hauteurs). »
- *Faire:* le carnet affiche quatre lignes; chaque ligne est un visa. L'ordre est libre: la Ceinture, ouverte depuis `kiosque`, dessert les quatre quartiers (ticket payant jusqu'à `visas-complets`). *Débloque:* les quatre étapes suivantes en parallèle. *Rattrapage:* si on rate un visa, on le refait; si on le rate encore, Prudence en tamponne un « d'office, avec regrets ».

**6. `visa-brasserie`: Midi pile** [M: Midi pile] (14 min)
- *Déclencheur:* après `visas`; actif de 12 h à 14 h (les autres heures: Léonce dit « Reviens à midi, ça tape »; l'étape se franchit en 4 minutes de jeu ou, hors créneau, par la variante).
- *Objectif:* « Fais le service du midi à la brasserie pour gagner le visa de Léonce. »
- *Faire:* premier service (3 couverts, 8 clients, 3 plats): le tutoriel de Midi pile.
- *Chaque joueur:* l'un en salle, l'autre en cuisine, avec échange à mi-service.
- *Objets et récompense:* ardoise du jour (fournie); pourboires (3 à 6 €); visa; recette du sandre meunière (si on a servi au moins 6 clients).
- *Débloque:* le service du midi (jeu libre). *Rattrapage:* **variante scène**: Léonce fait le service en trois répliques et tamponne, la recette n'est pas donnée.

**7. `visa-bains`: Isma est au dépôt** [M: les correspondances] (16 min)
- *Déclencheur:* après `visas`; se joue entre 7 h et midi (hors créneau, Mamadou donne rendez-vous le lendemain à 7 h).
- *Objectif:* « Ramène Isma aux Bains du Port avant midi: il est au dépôt des trams, côté Gare. »
- *Faire:* Mamadou ne vise que ceux qui sentent bon: il demande d'abord un **bain** (hygiène à 100, 3 secondes), puis un service: son fils Isma a séché l'école pour voir les trams. Les deux se séparent: l'un attend aux Bains, l'autre va chercher Isma au dépôt; le **premier rendez-vous**: l'un a l'adresse du dépôt, l'autre a l'horaire de la Ceinture; Isma ne descend que d'un tram précis. Si c'est le premier trajet en tram, Mamadou offre le ticket.
- *Objets:* ticket (0,50 €, toute saison), savon parfumé (offert par Mamadou). *Récompense:* visa, amitié de Mamadou (+30) et d'Isma (+30), savon, Indicateur de poche (offert par Isma).
- *Débloque:* l'Indicateur (carnet), les rendez-vous. *Rattrapage:* **variante scène**: Mamadou envoie Isma en tram, il arrive; aucune perte; le premier ticket est offert.

**8. `visa-bazar`: Une vitrine de trente ans** [M: La Vitrine] (14 min)
- *Déclencheur:* après `visas`; ouvre la suite secondaire « Au Bazar Pivoine » après la fin de l'étape.
- *Objectif:* « Aide Odile à refaire la vitrine du Bazar Pivoine (Arcades, 9 h à 18 h) pour décrocher son visa. »
- *Faire:* Odile n'a pas changé sa vitrine depuis trente ans. Les deux nettoient (balai, chiffon), puis l'un compose, l'autre sélectionne trois articles qui plaisent à des passants. Premier coup de feu de la journée (90 secondes): quelques passants entrent.
- *Objets:* articles du Bazar (fournis). *Récompense:* visa, amitié d'Odile (+30), première étoile.
- *Débloque:* la suite secondaire « Au Bazar Pivoine ». *Rattrapage:* **variante scène**: Odile refait la vitrine à l'écran; les joueurs portent un carton.

**9. `visa-radio`: Le bulletin du matin** [M: Le Poste] (12 min)
- *Déclencheur:* après `visas`; se joue au bulletin de 7 h **du lendemain**: de l'arrêt « Hauteurs » à la tour il faut 187 m de lacets, 2 min 05 s réelles, **1 h de jeu**, et la première Ceinture n'y est qu'à 6 h 30 (tour à 7 h 30). On monte donc la veille au soir (dernière rame utile: Gare 22 h 00, Hauteurs 22 h 30, tour vers 23 h 30) et l'on dort sur place, au canapé du studio (retour de nuit, 4.3), sans pénalité. Hors créneau, Colombe donne rendez-vous le lendemain à 7 h.
- *Objectif:* « Monte à la Tour hertzienne (Hauteurs) avant le bulletin de 7 h du matin: Colombe vise ceux qui savent se taire à l'antenne. »
- *Faire:* montée de la colline (arrêt « Hauteurs » puis 187 m de lacets, 1 h de jeu). Colombe a besoin de deux voix pour le bulletin météo de 7 h: l'un lit, l'autre fait la pluie et le tonnerre (5 répliques, 3 repères).
- *Objets:* aucun. *Récompense:* visa, amitié de Colombe (+30), un disque de la radio (musique du bulletin).
- *Débloque:* la Tour hertzienne, la suite « Le feuilleton de minuit » après l'étape. *Rattrapage:* **variante scène**: Colombe lit seule, les joueurs applaudissent.

**10. `visas-complets`: Quatre tampons** (3 min)
- *Déclencheur:* les quatre visas réunis.
- *Objectif:* « Rapporte ton badge visé à Prudence, au guichet des badges. »
- *Faire:* dialogue `prudence-visas`: elle compte, recompte, tamponne: « Badge de service. Libre circulation sur les lignes de la ville. »
- *Récompense:* **badge de service** (tram gratuit sur les deux lignes), clés de l'appartement de fonction, adresse « 14, rue de la Lampisterie, cinquième ». *Débloque:* la Rapide (ligne B), la gratuité du tram, l'appartement. *Rattrapage:* aucun.

### Chapitre 3, « Cinquième sans ascenseur » (35 min)

**11. `appartement`: Cinq étages à pied** (8 min) [à deux]
- *Déclencheur:* `visas-complets`.
- *Objectif:* « Monte au cinquième de la rue de la Lampisterie: c'est ton logement de fonction. »
- *Faire:* scène `le-cinquieme`: les 112 marches (la concierge, les voisins du palier, un chat), la porte, l'appartement vide, la fiche d'inventaire (« Le balai a déjà beaucoup servi »), le balcon et la vue sur les voies, l'horloge de la voie 9 bis au loin. Premier mode déco (touche B) en tutoriel.
- *Chaque joueur:* l'un ouvre la porte, l'autre ouvre la fenêtre; l'un voit la cuisine, l'autre le balcon: ils se racontent. Faisable seul.
- *Récompense:* le logement (cahier 4.2), 2 coffres, les jardinières (4 cases, 6 graines de capucine).
- *Débloque:* le logement, le coffre de la gare et celui de l'appartement, le balcon. *Rattrapage:* aucun.

**12. `premiere-nuit`: La lumière de la voie** (7 min)
- *Déclencheur:* première nuit au cinquième.
- *Objectif:* « Passe ta première nuit à Hautefonte, chez toi. »
- *Faire:* dormir (deux au lit, fondu, réveil à 6 h). À 5 h 12, la scène `la-lumiere-de-la-voie` se joue pour celui qui veille (ou en rêve pour le dormeur): du balcon (plan de scène: la voie 9 bis est à 195 m, par-dessus le hall), une lueur crème sur la voie 9 bis, la douzième horloge qui ne sonne pas, puis rien. Le lendemain, Lazare tape au plafond de 22 h 05 à 22 h 30 si on a joué de la musique.
- *Récompense:* aucune. *Rattrapage:* la scène se joue à 6 h si on dort tard (retard permis de 60 minutes, comme à Aubrune).

**13. `paie`: La paie du lundi** (6 min)
- *Déclencheur:* lundi 9 h (ou à toute heure: Prudence verse une **avance de 30 €** « règlement 22: l'avance est prévue »).
- *Objectif:* « Passe prendre ta première paie au guichet des badges. »
- *Faire:* dialogue `prudence-paie`: l'enveloppe, 30 € par joueur chaque lundi; une fiche de paie à signer.
- *Objets:* 30 € (chacun). *Récompense:* argent, **fiche de paie** (document D01). *Débloque:* l'étape suivante, la paie du lundi (tous les lundis, 30 € chacun, sans limite). *Rattrapage:* aucun.

**14. `fiche-de-paie`: La signature** [M: Rapprochements, tutoriel] (10 min) [à deux]
- *Déclencheur:* `paie`.
- *Objectif:* « Lis ta fiche de paie avec ta moitié: la signature vous est familière. »
- *Faire:* sur la table de cuisine du cinquième. L'un a la fiche de paie (D01), l'autre la lettre d'embauche d'Aubrune (D02). Le premier tutoriel de **Rapprochements**: chacun choisit sa signature, les deux se comparent. Rapprochement établi: **même main**. Le tampon « Caisse 512/D » n'existe pas au plan de comptes (Prudence le dira): un fil qui reste ouvert.
- *Chaque joueur:* l'un lit D01, l'autre D02: il faut s'accorder sur « Lacombe » (l'orthographe, la boucle du L).
- *Récompense:* le Tableau (première page « Enquête » du carnet), conclusion « La paie vient d'une caisse qui n'existe pas ».
- *Débloque:* l'onglet « Enquête ». *Rattrapage:* **variante scène**: la scène lit les deux signatures à voix haute (une minute).

**15. `convocation`: Le pneumatique** (4 min)
- *Déclencheur:* après `fiche-de-paie` ou deux jours après `paie`.
- *Objectif:* « Un pneumatique te convoque: le directeur te reçoit au neuvième. »
- *Faire:* dialogue `valcourt-accueil` (long, voir 07): Valcourt confesse qu'il ne sait pas qui est Émile Lacombe (« à l'effectif jusqu'en 1987, ensuite néant »), mais que la Compagnie a besoin de deux paires de mains: « l'inventaire des archives », avant la **vente de l'emprise**: tout papier de plus de trente ans doit être listé, gardé ou détruit. Il envoie les gardes chez Corbière.
- *Récompense:* ordre d'inventaire, laissez-passer des archives. *Débloque:* l'acte 2. *Rattrapage:* aucun.

## 4. Acte 2, « Le registre volé » (123 minutes)

*Ce qu'on apprend:* les archives et les Rapprochements, le tramway comme enquête, l'inspectrice. *Zone ouverte:* les archives (sous-sol), le commissariat, les Quais.

### Chapitre 1, « Inventaire » (36 min)

**16. `inventaire`: Les archives** [M: Rapprochements] (14 min)
- *Déclencheur:* `convocation`.
- *Objectif:* « Aide Corbière à l'inventaire des archives, au sous-sol du siège. »
- *Faire:* Corbière présente les deux salles de lecture et le tube. Chacun à son pupitre, ils classent 12 documents (garder, détruire, « à voir ») en croisant leurs listes. Au passage Corbière présente, avec une révérence, la **cote 17**: le grand registre des trains de nuit (1951 à 1987), sous clé, dans son étui. « On ne détruit pas celui-là. Valcourt l'a mis sur la liste de demain. » Il ne le laisse pas toucher.
- *Chaque joueur:* l'un a la liste des cotes, l'autre le fichier des fiches; ils s'accordent. Faisable seul.
- *Récompense:* amitié de Corbière (+20), la loupe n'est pas donnée ici. *Débloque:* l'accès aux archives. *Rattrapage:* variante scène: l'inventaire est raconté, on voit la cote 17.

**17. `vol`: Le registre n'est plus à sa cote** (8 min)
- *Déclencheur:* le lendemain d'`inventaire`, à l'ouverture des archives (9 h; le lundi si le lendemain est un dimanche, le carnet affiche « Les archives ouvrent lundi à 9 h »).
- *Objectif:* « Retourne aux archives: Corbière t'attend, bouleversé. »
- *Faire:* scène `la-cote-vide`: la cote 17 est vide, l'étui ouvert; Corbière (qu'on sait innocent... en apparence) bégaie; Valcourt arrive, furieux sans élever la voix; l'inspectrice Aubier entre, un crayon dans la bouche.
- *Récompense:* aucune. *Débloque:* l'inspectrice. *Rattrapage:* aucun.

**18. `interrogatoire`: Le commissariat des Quais** [à deux] (10 min)
- *Déclencheur:* `vol`.
- *Objectif:* « Suis l'inspectrice Aubier au commissariat des Quais. »
- *Faire:* arrivée au commissariat (par le tram: du siège à l'arrêt « Gare » 182 m, 58 minutes de jeu, puis 10 minutes de Ceinture; ou à pied par le chemin de halage, 408 m, 4 min 32 s réelles, 2 h 11 de jeu: la promenade, pas le raccourci). Interrogatoire à deux **dans deux pièces séparées**: Aubier pose aux deux les mêmes questions dans un ordre différent; chaque joueur répond avec ses mots; les contradictions comiques (« tu étais où à 18 h ? ») amusent. Colonel le perroquet répète tout.
- *Chaque joueur:* chacun répond seul; Aubier compare. Faisable seul (Aubier prend l'autre version dans le brouillon).
- *Récompense:* amitié d'Aubier (+20). *Rattrapage:* aucun.

**19. `ecriture-de-nuit`: L'écriture de nuit** (4 min)
- *Déclencheur:* `interrogatoire`.
- *Objectif:* « Montre à l'inspectrice comment on lit l'écriture de nuit. »
- *Faire:* Aubier a une photographie d'une page du registre (prise par l'inventaire): illisible pour elle (« N.S.T., 5.12, V.9b »). Les joueurs savent la lire, car c'est la même écriture que le **registre de nuit d'Émile** trouvé à Aubrune (cave): N.S.T. = nuit sans titre; 5.12 = l'heure; V.9b = voie 9 bis. Aubier les engage comme **consultants**: 6 € par affaire résolue.
- *Objets:* la **loupe** (cadeau), la **carte de consultant**. *Récompense:* ouverture de la suite « Les affaires de l'inspectrice Aubier ». *Débloque:* l'enquête. *Rattrapage:* si on n'a pas le registre d'Émile (impossible: fait d'Aubrune), Firmin l'a écrit en copie dans la scène.

### Chapitre 2, « La salle de lecture » (48 min)

**20. `scene-du-vol`: La nuit du vol** [M: Rapprochements] (16 min) [à deux]
- *Déclencheur:* `ecriture-de-nuit`.
- *Objectif:* « Examine la salle de lecture avec Aubier: deux pupitres, un tube, un livre de sorties. »
- *Faire:* **Rapprochements, affaire 2** (« À quelle heure et par où le registre est-il sorti ? »). Documents D03 (sorties de salle), D04 (bons pneumatiques), D06 (plan). Deux rapprochements: les deux heures concordent (entrée à 20 h 20, dernière sortie à 20 h 45); le plan montre que le registre n'a pu sortir que par le sous-sol (le tube est trop étroit). Conclusion: « Il est entré à 20 h 20 par la porte de service, avec une clé, et ressorti à 20 h 45. » (Heures recalées sur la marche: du siège à l'arrêt « Gare », 58 minutes de jeu; sorti à 20 h 45, le porteur du talon de 21 h 48 arrive à 21 h 43, à cinq minutes près.)
- *Chaque joueur:* l'un lit les sorties de salle (noms et heures), l'autre les bons du tube et le plan.
- *Objets:* D03, D04, D06. *Récompense:* 6 € (consultant), conclusion au Tableau. *Débloque:* `suspects`. *Rattrapage:* **variante scène**: Aubier dicte la conclusion; indices relus.

**21. `suspects`: La clé 17 et trois alibis** (22 min)
- *Déclencheur:* `scene-du-vol`.
- *Objectif:* « Demande à Prudence, au guichet des badges, qui avait la clé 17, puis interroge ses trois porteurs au siège: Corbière, Valcourt, Casimir Lebon. »
- *Faire:* d'abord le registre des clés (D05, dialogue `prudence-cles`): trois porteurs, Corbière (archiviste, c'est normal), Valcourt (inventaire), Casimir (le Service des haltes, pour une halte). Puis trois courts interrogatoires (dialogues `corbiere-alibi`, `valcourt-alibi`, `casimir-alibi`). Corbière dit: « Je suis parti vers 20 h 10. J'ai pris la Ceinture de 21 h 12, descendu aux Hauteurs à 21 h 42, et j'étais chez moi avant 22 h 30. » Valcourt: « Je suis parti vers 20 h 15, j'ai pris la Rapide de 21 h 20, puis la Ceinture, et j'étais chez moi avant 22 h. » Casimir: « Le service était au bureau. Puis le service est parti vers 20 h 10 et a pris la Ceinture de 21 h 12, comme chaque soir. » (Recalé sur la marche: de la porte du siège à l'arrêt « Gare », 182 m, 58 minutes de jeu, donc on part du siège environ une heure avant la rame. Chez lui: de l'arrêt « Hauteurs », Valcourt est à 13 m, 4 minutes; Corbière à 151 m, 48 minutes.) Les trois alibis dépendent d'un tramway: il faut les vérifier à l'étape `alibis`. Le veilleur de nuit n'en tranche aucun: il faisait sa ronde quand Valcourt est parti et ne l'a pas vu; il a vu la lampe de Casimir allumée au 3e jusqu'à huit heures et demie passées, donc après l'heure où il dit être parti, et le croit monté là-haut, sans l'avoir vu sortir.
- *Chaque joueur:* l'un interroge l'un, l'autre un autre: ils se partagent.
- *Récompense:* D05, amitié de Casimir (+20). *Rattrapage:* si on rate un interrogatoire, Aubier le refait.

**22. `talon`: Le talon du tram** [M: Rapprochements] (10 min)
- *Déclencheur:* `suspects`.
- *Objectif:* « Étudie le talon de tramway que l'inspectrice a trouvé sous le tube. »
- *Faire:* **Rapprochements, affaire 3**. Document D07 (talon: poinçon 7, 21 h 48, ligne A, Gare, plein tarif). Un rapprochement: le poinçon 7 est le seul de la Ceinture le soir du vol. Conclusion: « Le voleur a pris la Ceinture à 21 h 48. »
- *Récompense:* D07, conclusion. *Débloque:* le chapitre suivant. *Rattrapage:* **variante scène**.

### Chapitre 3, « Les correspondances » (39 min)

**23. `indicateur`: Lire l'Indicateur** [M: les correspondances] (8 min)
- *Déclencheur:* `talon`.
- *Objectif:* « Isma t'attend aux Bains à midi ou au dépôt des trams à 16 h: demande-lui de t'apprendre à lire l'Indicateur, les deux lignes. »
- *Faire:* dialogue `isma-indicateur`: Isma explique la Ceinture à sens unique, la Rapide, les correspondances aux Arcades, et montre la ligne imprimée en petit au bas de l'Indicateur: « La Ceinture de 21 h 12 est supprimée jusqu'à nouvel ordre (le pont tournant s'ouvre à 21 h 20 pour la péniche de nuit). » Un petit quiz à deux (qui arrive le premier ?). Isma est fier.
- *Récompense:* amitié d'Isma (+20), l'Indicateur complet (page « Carte » du carnet). *Rattrapage:* variante scène.

**24. `alibis`: Qui était dans quel tram ?** [M: les correspondances] (17 min)
- *Déclencheur:* `indicateur`.
- *Objectif:* « Vérifie les alibis: l'un refait le trajet de Valcourt, l'autre lit le tableau de service au dépôt des trams. »
- *Faire:* **rendez-vous séparés**: l'un refait le trajet de Valcourt: départ du siège vers 20 h 15, 182 m à pied jusqu'à l'arrêt « Gare » (58 minutes de jeu, arrivée vers 21 h 13), la Rapide de 21 h 20 à la Gare, arrivée aux Arcades à 21 h 28; la Ceinture de 21 h 32 ne passe pas (c'est celle de 21 h 12 au départ de la Gare); il prend la Ceinture de 21 h 44 aux Arcades, arrivée aux Hauteurs à 21 h 54: le trajet tient, avec 16 minutes d'attente aux Arcades. L'autre va au dépôt et lit le tableau de service: **la Ceinture de 21 h 12 est supprimée jusqu'à nouvel ordre (le pont tournant s'ouvre à 21 h 20 pour la péniche de nuit)**, comme l'imprime le bas de l'Indicateur qu'Isma avait montré. Ils se le disent: le trajet de Valcourt tient, sans témoin; deux des trois alibis citent la rame supprimée, celui de Corbière et celui de Casimir. Aubier ne nomme personne: « Une erreur d'horaire ou un mensonge, peut-être les deux. Je garde mes trois noms. » (Note pour l'écriture: Casimir s'est trompé de bonne foi; il prend depuis des semaines la rame de 21 h 24 sans avoir lu le bas de l'Indicateur. Rien ne le dit avant le dénouement.) (La reconstitution se joue à n'importe quelle heure: Isma la simule avec l'horaire du soir.)
- *Chaque joueur:* l'un voit le tram et ses voyageurs, l'autre voit l'arrêt et ses horaires.
- *Récompense:* 6 €, conclusion « Deux des trois alibis citent un tram qui n'existe pas ». *Rattrapage:* **variante scène**: Jo raconte le trajet.

**25. `poincon-7`: Le monsieur poli** [M: les correspondances] (14 min)
- *Déclencheur:* `alibis`.
- *Objectif:* « Jo, conductrice de la Ceinture, mange à la brasserie à 14 h, avant son service: elle se souvient peut-être d'un voyageur du 21 h 48. »
- *Faire:* **filature à rebours**: Jo se souvient d'« un monsieur très poli, un carton à dessin sous le bras, descendu aux Hauteurs à 22 h 18, qui a dit merci trois fois ». À l'arrêt des Hauteurs, Cyprien a vu « un manteau gris » monter la rue des Glycines. Un détail: « Le monsieur avait des lunettes à une seule branche. » Fin de l'acte: la piste mène à la boîte aux lettres jaune du coin de la rue des Glycines, où l'homme a posté une lettre ce soir-là.
- *Récompense:* amitié de Jo (+30), de Cyprien (+20). *Débloque:* l'acte 3. *Rattrapage:* variante scène.

## 5. Acte 3, « Les bonnes raisons » (126 minutes)

*Ce qu'on apprend:* pourquoi Valcourt vend, ce que veut Tarride, ce que la Compagnie a écrit à Aubrune, qui paie l'annonce. *Zone ouverte:* Gazette, Hauteurs, rue des Glycines.

### Chapitre 1, « Le conseil approche » (54 min)

**26. `valcourt-raison`: Trois cent douze retraites** (18 min)
- *Déclencheur:* `poincon-7`.
- *Objectif:* « Valcourt déjeune à la brasserie de 12 h à 13 h 30, avec son acheteur: il veut te parler. »
- *Faire:* dialogue `valcourt-retraites` (07). Valcourt explique sans détour que la Compagnie est à sec, que le fonds des retraites est vide, que l'emprise de la Petite Ligne (la bande de terrain) est la seule chose vendable, et que le **conseil** votera la fermeture « régulière » de la ligne dès que l'inventaire sera complet. Il demande de l'aide pour retrouver le registre, qu'il pensait simplement mal rangé. Puis son invité, Bastien Tarride (dialogue `tarride-maquette`), ouvre sur la nappe une boîte où il a apporté un coin de sa maquette des *Terrasses du Rail* (40 logements, un parking, un rond-point; le reste est à son bureau de Belair Promotion, aux Arcades, 9 h à 17 h); une locomotive minuscule y est restée. Il n'est pas méchant. Rebond: il avoue regarder la petite locomotive tous les jours.
- *Choix:* à Valcourt, « Je comprends. » / « Il y a une autre solution. » (même suite: il note la phrase); à Tarride, choix à deux, « Elle est belle, la maquette. » / « Qu'est-ce que vous comptez faire de la locomotive ? » (Tarride s'attendrit dans les deux cas).
- *Récompense:* amitié de Valcourt (+30) et de Tarride (+20). *Débloque:* `trois-guichets`. *Rattrapage:* aucun.

**27. `trois-guichets`: Trois guichets, une matinée** [M: Rapprochements, puis les correspondances: rendez-vous double] (36 min) [à deux]
- *Déclencheur:* `valcourt-raison`.
- *Objectif:* « Demande à Nanou, au kiosque de la place de la Gare, l'annonce à laquelle vous avez répondu. Puis, à 11 h précises, l'un chez Casimir Lebon (3e étage du siège), l'autre chez Hector Brunet (imprimerie des Quais). »
- *Faire:* (1) **au kiosque, à deux**: Nanou sort sa collection, la même annonce, le 15 mars, trente ans (D09). **Rapprochement**: la formule de l'annonce est celle de votre lettre d'embauche (D02). Un deuxième: un tampon minuscule sous l'annonce (« Insertion payée »). Nanou sait qui paie et préfère ne pas le dire: « Allez voir Hector. » (2) **Rendez-vous double**: Casimir ne reçoit qu'à 11 h (« le service reçoit une heure par jour, et commence à l'heure »), et Hector ne sort ses ordres du coffre qu'au tirage de 11 h. Les joueurs se partagent la ville (Gare et Quais: du kiosque à l'imprimerie, 403 m par le chemin de halage, 4 min 28 s réelles, **2 h 09 de jeu**, donc partir du kiosque avant 8 h 50; en tram, environ 1 h 20 avec l'attente, donc avant 9 h 35; du kiosque à la porte du siège: 121 m, 39 minutes de jeu). Au 3e, dialogue `casimir-haltes`: Casimir sort ses trois lettres (réouverture, gratification, mise à l'heure d'hiver), « le service a **rouvert** la halte d'Aubrune: le tableau des arrêts le prouve », et remet trois copies certifiées. À l'imprimerie, dialogue `hector-annonce`: « DERNIÈRE MINUTE: personne n'a lu cette annonce depuis trente ans. » Il montre l'ordre permanent d'insertion (D10): « Caisse 512/D », paraphe « A. C. »; l'ordre arrive chaque mars par la poste, et la tournée de Clovis passe chaque matin devant la boîte jaune de la place de la Gare. (3) Chacun lit sa pièce à voix haute: « Caisse 512/D » est le tampon de vos fiches de paie (D01).
- *Chaque joueur:* l'un lit l'annonce, l'autre la lettre; puis chacun son guichet, à la même heure.
- *Récompense:* D09, D10, D11 et les trois copies certifiées; conclusion « La caisse 512/D paie l'annonce et vos salaires ». *Débloque:* `tournee`. *Rattrapage:* seul, un guichet à 11 h, l'autre le lendemain à 11 h; **variante scène**: Nanou, Casimir et Hector se succèdent en trois répliques chacun.

### Chapitre 2, « La boîte jaune » (41 min)

**28. `tournee`: La boîte jaune** [M: La Tournée, mécanique à repenser: l'étape se joue en variante scène tant qu'elle n'est pas reprise] (20 min) [à deux]
- *Déclencheur:* `trois-guichets`; se joue entre 6 h et 8 h (hors créneau, Clovis dit « Demain, six heures, au garage des triporteurs »).
- *Objectif:* « Fais la tournée du matin avec Clovis, au départ de l'imprimerie des Quais (6 h à 8 h): elle passe par le chemin de halage et la boîte jaune de la place de la Gare. » (395 m du garage à la boîte; à pied 2 h 06 de jeu, impossible dans le créneau; en triporteur à trois fois la marche, 88 s réelles, 42 minutes de jeu: départ du garage vers 6 h 13 pour être à la boîte à 6 h 55.)
- *Faire:* **La Tournée**: l'un pilote le triporteur, l'autre lit les adresses et lance les journaux, sur la tournée de la Gare qui part des Quais par le chemin de halage. À 6 h 55, la boîte jaune de la place de la Gare (levée de 8 h): un homme en manteau gris y glisse une enveloppe et repart à pied. C'est le lanceur qui le voit (il tourne le regard), le pilote voit la route: ils doivent se le dire. L'homme porte des lunettes à une branche. Il ne les voit pas.
- *Objets:* les journaux sont fournis. *Récompense:* 6 € de la Gazette, amitié de Clovis (+30), conclusion « Un homme poste des lettres chaque matin ». *Débloque:* la suite secondaire « Le dernier numéro » (fichier 06).
- *Rattrapage:* **variante scène** (la version jouée pour l'instant): Clovis emmène les deux sur le triporteur; l'un regarde à droite, l'autre à gauche, et seul celui qui regarde du côté de la boîte voit l'homme poster: il doit le dire.

**29. `defaut-du-e`: La lettre qui saute** [M: Rapprochements] (21 min)
- *Déclencheur:* `tournee`.
- *Objectif:* « Dis à Aubier, au commissariat des Quais, ce que tu as vu à la boîte jaune; puis regarde avec elle les lettres tapées à la machine: l'une d'elles saute. »
- *Faire:* d'abord le dialogue `aubier-manteau`: Aubier a quinze manteaux gris dans ses dossiers. Impossible de trancher: « Ceux qui l'ont vu ont tous vu un homme poli. » Elle propose de comparer des **écritures**. Puis **Rapprochements, affaire 5**. Documents: D12 (ordre de service 87/512, dactylographié, signé « A. C. », que Corbière a laissé dans le dossier d'inventaire), D13 (la troisième lettre d'Émile, « Merci pour la lanterne. Bureau 512: frappez fort. »). Un rapprochement: **la lettre « e » saute** (se relève d'un demi-millimètre) sur les deux. Un deuxième: la machine à écrire qui a tapé l'ordre de 1987 a tapé les lettres d'Émile. Conclusion: « La même machine a supprimé le train et écrit au nom d'Émile. »
- *Chaque joueur:* l'un a D12 (cote d'inventaire), l'autre D13 (sa poche).
- *Récompense:* 6 €, conclusion. *Rattrapage:* **variante scène**.

### Chapitre 3, « Cinq fenêtres, quatre portes » (31 min)

**30. `fenetre-en-trop`: Cinq fenêtres, quatre portes** [M: Rapprochements, mesure] (16 min) [à deux]
- *Déclencheur:* `defaut-du-e`.
- *Objectif:* « Compte les portes du couloir du 5e et les fenêtres de la façade: l'un dedans, l'autre dehors. »
- *Faire:* **mesure à deux**: l'un, dans le couloir du 5e, compte ses pas entre 501 et 511 (33 m); l'autre, dans la cour du siège, compte ses pas le long de la façade (37 m, cinq fenêtres alors que le couloir n'en a que quatre). **Quatre mètres manquent.** L'en-tête de D12 dit: « Compagnie de la Petite Ligne, Bureau 512, Service de nuit. » Conclusion: **le bureau 512 existe, derrière le 511**.
- *Chaque joueur:* l'un dedans, l'autre dehors; ils se rappellent mutuellement leurs chiffres.
- *Récompense:* conclusion, la page « Étage 5 » (D14). *Rattrapage:* faisable seul (on compte les deux côtés l'un après l'autre).

**31. `bureau-511`: « Rendez-vous à 5 h 12 »** (15 min)
- *Déclencheur:* `fenetre-en-trop`.
- *Objectif:* « Va voir Corbière au bureau 511 (17 h à 19 h): il y a une fenêtre en trop. »
- *Faire:* dialogue `corbiere-fenetre` (07): Corbière devine, ne nie rien, écoute l'argument de la lettre « e », et dit enfin: « Je dois vous montrer quelque chose, et vous présenter quelqu'un. Voie 9 bis, cette nuit, à 5 h 12. Il y a une règle: je ne peux pas vous le dire ici. » Il est serein et terrifié. Aubier, prévenue, accepte de ne pas l'arrêter.
- *Récompense:* amitié de Corbière (+30). *Débloque:* l'acte 4. *Rattrapage:* si un joueur ne veut pas y aller, l'autre y va; la scène de nuit se joue aussi seul (voir `nuit-9bis`).

## 6. Acte 4, « Le comptable » (89 minutes)

*Ce qu'on apprend:* la vérité sur le registre, sur la suppression du train, sur les lettres; ce qu'il faut au conseil. *Zone ouverte:* la voie 9 bis de nuit, la villa de Saint-Vallier.

### Chapitre 1, « La nuit de la voie 9 bis » (40 min)

**32. `rendez-vous-de-nuit`: La nuit avant** (6 min)
- *Déclencheur:* `bureau-511`.
- *Objectif:* « Sois à la voie 9 bis à 5 h 12: Corbière t'y attend. »
- *Faire:* le temps de préparer la nuit: dormir tôt, ou veiller sur le balcon. On peut jouer de la musique; Lazare tape deux coups (la mesure). Si les deux se couchent pendant l'étape, le sommeil s'arrête à **3 h 45** (un mot de Corbière glissé sous la porte: « Je vous réveille, excusez-moi »); vers 3 h 50, les deux descendent les 112 marches (une dizaine de minutes de jeu) puis à pied à la gare par la rue de la Lampisterie: de la Cité au marchepied, 195 m, 2 min 10 s réelles, **1 h 02 de jeu**, donc le quai vers 5 h 02, dix minutes avant l'autorail (le plan du 2026-12-05 a montré que « à 4 h 50 pour 5 h 12 » était impossible).
- *Rattrapage:* se coucher ne fait jamais manquer 5 h 12 pendant cette étape. Si le duo n'est pas à la voie 9 bis à 5 h 12 (resté ailleurs en ville), l'étape est rattrapée la nuit suivante: Corbière écrit « Je vous attendrai tous les soirs ». Aucune perte.

**33. `nuit-9bis`: Voie gardée** (20 min) [à deux]
- *Déclencheur:* arrivée à la voie 9 bis à 5 h 12.
- *Objectif:* « Retrouve Corbière sur le quai de la voie 9 bis: il a quelqu'un à te présenter. »
- *Faire:* scène `la-nuit-de-la-voie`. Corbière avoue en trois temps: (1) il a écrit l'ordre de 1987 (D12) à 33 ans, parce que « un train sans billets, ça ne se justifie pas »: les voyageurs ne payaient pas, il les a rayés sans demander où ils allaient; (2) la nuit même, à Aubrune, Émile est parti à pied sur la voie; le Contrôleur a rapporté sa dernière page, que Corbière a reliée au registre (d'où la cote 17); (3) depuis, chaque nuit, il entre au bureau 512 par sa fenêtre sur la voie 9 bis, tape et poste les lettres manuscrites que le Contrôleur lui fait passer par cette fenêtre, les lettres revenues restent en pile au bureau 512; il ne sait pas qui les écrit et reconnaît seulement l'écriture du chef de ligne. Il a volé le registre pour le sauver de l'inventaire et l'a confié au Contrôleur. L'autorail arrive (deux coups de sonnette à la voie 9 bis, les douze horloges se taisent); Anatole reste sur le marchepied (article 3). Article 41: « Les documents de bord ne sont remis qu'aux titulaires d'une carte de ligne. » Il remet le registre aux deux gardes, qui montrent leur carte; il compte « Complet ». Anatole à Corbière: « Vous avez payé. » Corbière: « Pas encore. »
- *Chaque joueur:* l'un tient sa carte de ligne et la lanterne, l'autre garde le registre; chacun répond à son tour au Contrôleur.
- *Seul:* le joueur présent montre les deux cartes de ligne (la seconde est prise au coffre commun, à la consigne ou à l'appartement); Anatole les poinçonne toutes deux, « Article 7 », et compte « Complet ». Celui qui arrive ensuite lit la ligne de rattrapage (cahier 4.10).
- *Objets:* **le registre de nuit 1951 à 1987** (document D15). *Récompense:* amitié d'Anatole (+30). *Débloque:* `lecture`. *Rattrapage:* si personne n'est à l'heure, le Contrôleur « repassera demain, article 7 »; Corbière attend chaque nuit.

**34. `lecture`: Le registre** [M: Rapprochements] (14 min)
- *Déclencheur:* `nuit-9bis`.
- *Objectif:* « Lis le registre avec ta moitié: cherche la dernière page. »
- *Faire:* **Rapprochements, affaire 7**: 6 311 lignes, une seule page utile (la 211: « Suppression ordonnée, non votée »). Le rapprochement avec les procès-verbaux du conseil de 1987 (D16, portés par Corbière) démontre que **la suppression de 1987 n'a jamais été votée**: l'ordre du comptable n'a jamais été entériné. Une autre page, la dernière: un mot d'Émile en lettres de nuit: « Je pars à pied. Que quelqu'un tienne la lanterne. »
- *Chaque joueur:* l'un lit le registre, l'autre les procès-verbaux.
- *Récompense:* conclusion « La ligne n'a jamais été fermée régulièrement ». *Rattrapage:* **variante scène**: Corbière lit les deux pages à voix haute.

### Chapitre 2, « Ce qu'il faut au conseil » (49 min)

**35. `dossier`: Les trois pièces** (8 min)
- *Déclencheur:* `lecture`.
- *Objectif:* « Demande à Aubier et à Prudence ce que le conseil exige pour classer une ligne. »
- *Faire:* dialogue `aubier-pieces`: pour s'opposer à la fermeture, il faut prouver trois choses: (1) qu'elle n'a jamais été **fermée régulièrement** (le registre), (2) qu'elle **circule encore** (une photo, des cartes poinçonnées, l'Indicateur), (3) que **la Compagnie l'a rouverte elle-même** (les lettres du service). Prudence: « Règlement 31: un dossier, trois pièces, une signature. »
- *Débloque:* `piece-photo`, `piece-indicateur`. *Rattrapage:* aucun.

**36. `piece-photo`: La photo de Lucie** (14 min)
- *Déclencheur:* `dossier`.
- *Objectif:* « Écris à Lucie, à Aubrune: il te faut sa photo de la lueur. Remets ta lettre à Corbière, au bureau 511 (17 h à 19 h): elle part dans le sac du 5 h 12. »
- *Faire:* deux voies au choix. **Par le sac du 5 h 12**: la lettre part la nuit suivante par la fenêtre du 512; l'autorail passe à 5 h 12 à Hautefonte comme à Aubrune. Le jour même, Firmin répond par **télégramme** (texte au fichier 07); le carnet affiche alors « La photo arrive demain par le 5 h 12 ». Firmin renvoie par l'autorail de 5 h 12 suivant la **photo de Lucie** (la traînée claire, les carrés réguliers, D18) et un mot de Lucie (« Je ris, mais bon. »), que Corbière remonte par la fenêtre du 512 et remet au bureau 511. **Par le train**: l'autorail de 5 h 12, départ de la voie 9 bis, les deux sur le marchepied (règle du train); même règle de sommeil qu'à l'étape `rendez-vous-de-nuit` (si les deux se couchent, réveil à 4 h 45 par le mot de Corbière, descente à pied à 4 h 50: se coucher ne fait jamais manquer 5 h 12); Lucie remet la photo sur le quai d'Aubrune (scène rapide); retour par le 5 h 12 suivant. Le dépôt du dossier (`depot`) attend la photo dans les deux cas; `piece-indicateur` se joue pendant l'attente.
- *Objets:* photo (D18), télégramme de Firmin (un seul, lu au conseil). *Récompense:* amitié de Lucie (+20). *Rattrapage:* aucun.

**37. `piece-indicateur`: L'Indicateur et le banc** (16 min)
- *Déclencheur:* `dossier` (Isma s'est proposé, caché, pendant le dialogue `aubier-pieces`).
- *Objectif:* « Isma t'attend aux Bains à midi ou au dépôt des trams à 16 h, avec sa malle. Et Éléonore de Saint-Vallier, la présidente honoraire, dort dans son jardin, rue des Glycines, de 10 h à 12 h. »
- *Faire:* deux visites, dans l'ordre qu'on veut. **La malle** (dialogue `isma-malle`): Isma a retrouvé dans la malle de son grand-père cheminot l'**Indicateur de 1987**: une ligne N, « 5 h 12. Hautefonte. S'il est à l'heure. » Il avoue qu'il le savait depuis l'âge de huit ans. Il le prête: « Prêté. Je le veux après le conseil. » **Le banc** (dialogue `eleonore-banc`): villa de Saint-Vallier, jardin. Éléonore dort sur un banc. Quand les joueurs s'asseyent à côté d'elle, elle se réveille et demande leurs cartes de ligne. Elle les regarde longtemps: « Mon mari ne payait pas son billet. Il disait: je suis attendu. » Elle ne promet rien: « Déposez votre dossier. Je dormirai. » Un ton très doux, pas un mot de plus.
- *Objets:* D17. *Récompense:* amitié d'Isma (+30) et d'Éléonore (+30). *Rattrapage:* l'étape est faite dès qu'Isma a prêté l'Indicateur; si on n'a pas vu Éléonore, la scène du banc se joue au matin du conseil (étape `matin-du-conseil`) et compte comme faite.

**38. `decision-corbiere`: Qui parlera pour lui ?** (6 min) [à deux]
- *Déclencheur:* `piece-photo` et `piece-indicateur` faits.
- *Objectif:* « Décidez à deux: Corbière parlera lui-même au conseil, ou vous parlerez pour lui. »
- *Faire:* **décision à deux** (cahier 4.10: aucune option n'est mauvaise). Corbière, avec ses lunettes à une branche, dit qu'il accepte les deux. L'un des deux dit son choix, l'autre le sien; ils doivent concorder.
- *Options:* **« Il parle lui-même »** (son aveu devant le conseil, une longue scène) ou **« On parle pour lui »** (il reste dans la salle, la voix de ses amis). Le lieu en garde la trace: `hautefonte.corbiere.parle` (`soi` / `nous`).
- *Rattrapage:* si un joueur ne répond pas dans 8 secondes, le jeu propose « Il parle lui-même », réversible jusqu'au conseil.

**39. `depot`: Déposer le dossier** (5 min)
- *Déclencheur:* `decision-corbiere`; au guichet, aux heures du siège.
- *Objectif:* « Dépose ton dossier de trois pièces au guichet des badges, chez Prudence. »
- *Faire:* dialogue `prudence-depot`: tampon, numéro d'enregistrement (« 512 », par pure fantaisie, elle gomme et écrit 513); le conseil se réunit le lendemain à 10 h (ou le lundi si c'est un dimanche).
- *Récompense:* récépissé. *Débloque:* l'acte 5. *Rattrapage:* aucun.

## 7. Acte 5, « Le conseil » (95 minutes)

*Ce qui se passe:* la préparation, le vote, le classeur, le bureau 512, les deux billets. *Zone:* la salle du conseil (dixième étage), l'étage 5, le bureau 512.

**Les deux dossiers d'audience** (les mêmes à la répétition et au conseil). Dossier de `{joueur}`: le registre (D15, page 211), la photo de Lucie (D18), la lettre de réouverture du Service des haltes (D11). Dossier de `{moitié}`: les procès-verbaux de 1987 (D16), les deux cartes de ligne poinçonnées et l'Indicateur de 1987 (D17), la lettre de gratification contresignée par le directeur (D11). Les autres pièces (lettre « e », mise à l'heure d'hiver, télégramme de Firmin) viennent en appui.

### Chapitre 1, « La veille » (25 min)

**40. `repetition`: La répétition générale** [M: Rapprochements en audience] (12 min) [à deux]
- *Déclencheur:* `depot`; aux heures du siège. Elle peut se jouer le matin du conseil, avant la séance (9 h à 10 h).
- *Objectif:* « Répète avec Aubier ce que tu diras au conseil, dans la salle des pas perdus du siège: chacun a la moitié des pièces. »
- *Faire:* dans la salle des pas perdus du siège, Aubier joue le conseil: elle pose les trois questions et joue ses propres objections (pas celles de Tarride, qui restent une surprise du conseil). Chaque réponse est un **rapprochement en audience** entre une pièce de chacun (règle 4 de 02 §6), qu'on lit ensuite à voix haute.
- *Chaque joueur:* chacun voit son dossier. *Récompense:* amitié d'Aubier (+30). *Rattrapage:* variante scène (Aubier dit « bon, vous êtes prêts »).

**41. `nuit-d-avant`: La veille au balcon** (6 min)
- *Déclencheur:* la nuit qui précède le conseil (après `depot`).
- *Objectif:* « Passe ta dernière nuit avant le conseil au cinquième. »
- *Faire:* scène `la-veille`: sur le balcon, la ville, un air de contrebasse qui monte d'en dessous, les douze horloges. Lazare tape deux coups: « Bonne chance. » Le balcon est plein de sourires.
- *Rattrapage:* optionnel (peut se sauter par un appui).

**42. `matin-du-conseil`: Dix étages** (7 min)
- *Déclencheur:* matin du conseil, 9 h (de la Cité à la porte du siège: 191 m, 2 min 07 s réelles, 1 h 01 de jeu, donc partir de chez soi avant 8 h).
- *Objectif:* « Monte au dixième étage du siège: le conseil siège à 10 h. »
- *Faire:* l'ascenseur en bois, les étages qu'on monte en les saluant (Prudence, Casimir, Corbière, les gens qu'on a croisés). Au dixième, une grande salle ronde, une table en fer à cheval, sept conseillers, Valcourt à la présidence provisoire, Éléonore endormie au bout. Les amis sont dans la galerie. Si la scène du banc n'a pas été jouée (`piece-indicateur`), elle se joue ici, sur le banc du palier du dixième, avant la séance.
- *Récompense:* aucune. *Rattrapage:* aucun.

### Chapitre 2, « Le conseil » (50 min)

**43. `conseil`: La séance** [M: Rapprochements en audience] (45 min) [à deux] [À DEUX OBLIGATOIRE]
- *Déclencheur:* arrivée dans la salle du conseil.
- *Objectif:* « Présente tes trois pièces au conseil, avec ta moitié: la séance est ouverte. »
- *Faire:* scène `le-conseil`, en trois manches. **Chaque manche est un rapprochement en audience** (règle 4 de 02 §6): le conseil pose la question, Tarride objecte, chacun choisit une pièce de son dossier et un champ, les deux valident ensemble; le rapprochement juste réfute l'objection, puis chacun lit sa pièce.
  1. **« La ligne a-t-elle été fermée régulièrement ? »** Tarride objecte: « Un registre, ce n'est pas un vote. » Rapprochement: le registre (D15, page 211, « Suppression ordonnée, non votée ») et les procès-verbaux de 1987 (D16, aucun vote): concorde.
  2. **« La ligne circule-t-elle encore ? »** Tarride: « Un reflet sur l'objectif. » Rapprochement: la photo (D18, la traînée claire à 5 h 12) et l'Indicateur de 1987 (D17, « 5 h 12. Hautefonte. S'il est à l'heure. »): concorde sur l'heure; les cartes poinçonnées et le dernier mot d'Émile en appui. Isma, dans la galerie: « En fait, c'est l'horaire. » Silence.
  3. **« La Compagnie l'a-t-elle rouverte ? »** Tarride: « Un service peut se tromper. » Rapprochement: la lettre de réouverture (« la halte figure de nouveau au tableau des arrêts ») et la lettre de gratification, contresignée par le directeur (D11): concorde, la Compagnie a signé jusqu'à sa direction; la troisième lettre en appui. Valcourt les relit à voix haute, change de couleur. Casimir se lève: « Le service n'a pas d'avis. Le service a signé. »
  Entre deux manches: le **témoignage de Corbière** (selon `decision-corbiere`: sa voix ou la vôtre); les amis dans la galerie réagissent (voir ci-dessous). À la fin: **Valcourt demande la parole** (« Je me suis trompé de ligne »), vote contre la fermeture, puis le conseil vote le **classement de la Petite Ligne comme ligne en service**. Éléonore se réveille: « Classée. »
- *Chaque joueur:* chacun tient son dossier d'audience (voir plus haut) et lit ses pièces. Un rapprochement faux ne fait rien perdre: la présidente se rendort, un conseiller tousse, on ressaie.
- *Dans la galerie* (si les suites secondaires ont été jouées): Odile et Hortense côte à côte (« Au Bazar »), Colombe qui diffuse la séance en direct (« Le feuilleton de minuit »), Lazare à la porte (« Le voisin du dessous »), Zita (« La danseuse du dernier bal »), Clovis et Hector (« Le dernier numéro »), Aubier qui prend des notes (« Les affaires »). Si une suite n'est pas jouée, la place reste vide, sans manque. Le télégramme de Firmin (le seul, reçu à `piece-photo`) est lu par Casimir.
- *Récompense:* amitié de Valcourt, d'Éléonore, d'Aubier (+30); le **classement** est un fait de lieu (`hautefonte.ligne.classee`). *Débloque:* `apres-vote`. *Rattrapage:* **ne se rate pas** et ne se joue qu'à deux (cahier 2.1, le dénouement du lieu); les deux présents; sinon la séance attend. **Variante scène** (mécanique non développée): les manches se jouent en scène, chaque joueur lit sa pièce quand la scène le lui demande; même vote, aucune perte.

**44. `apres-vote`: Le couloir** (5 min)
- *Déclencheur:* fin de `conseil`.
- *Objectif:* « Suis Corbière au cinquième: il a une porte à t'ouvrir. »
- *Faire:* dans le couloir du 10e, poignées de main, Tarride ôte sa cravate, Valcourt avoue pour son père et règle les 312 retraites (« Une ligne en service a des recettes »). Tarride invite les gardes à son bureau de Belair Promotion voir la maquette entière. Corbière chuchote: « Venez. »
- *Récompense:* aucune. *Débloque:* la scène facultative `tarride-locomotive` (07), au bureau de Belair Promotion (Arcades, lundi au vendredi, 9 h à 17 h): Tarride montre la maquette entière, sans rond-point, et offre aux gardes la jumelle de sa petite locomotive (meuble « locomotive miniature »).

### Chapitre 3, « Derrière le classeur » (20 min)

**45. `classeur`: Un classeur lourd** (10 min) [à deux] [À DEUX OBLIGATOIRE]
- *Déclencheur:* arrivée au bureau 511.
- *Objectif:* « Poussez le classeur du bureau 511, un de chaque côté. »
- *Faire:* scène `le-classeur`: un grand classeur à roulettes, deux poignées. Corbière entre chaque nuit au 512 par la fenêtre sur la voie 9 bis; ce qu'il n'a jamais pu faire seul, c'est ouvrir la vraie porte, en plein jour. Chacun pousse de son côté: le classeur glisse d'un demi-mètre, puis se bloque; il faut se parler: « tire ! pousse ! » (poussée alternée, trois fois). Derrière: une porte de bois patiné, avec la plaque « 512 », gonflée par trente ans. Les deux joueurs frappent trois coups, fort, chacun son tour (la troisième lettre: « Bureau 512: frappez fort. »); la porte cède au troisième.
- *Chaque joueur:* l'un pousse, l'autre tire, en alternance; puis chacun frappe; un rythme à deux.
- *Rattrapage:* **ne se rate pas** et se joue à deux.

**46. `bureau-512`: Le bureau qui n'existait pas** (8 min)
- *Déclencheur:* `classeur`.
- *Objectif:* « Entre dans le bureau 512. »
- *Faire:* scène `le-bureau-512`: une petite pièce de 4 m par 4, un bureau, une **machine à écrire encore tiède**, une lampe verte, une fenêtre sur la voie 9 bis (dessous, l'escalier de secours en fonte par lequel Corbière entrait la nuit), un tableau de bord avec une pendule arrêtée sur 5 h 12, **quatre cent seize lettres** revenues de l'adresse (« n'habite pas à l'adresse indiquée »), rangées par année, et sur le bureau, deux **billets** nominatifs: « Combe-Veilleuse, aller simple, voyageurs: [prénom]. Valable la nuit, au prochain 5 h 12. » Corbière: « Je ne sais pas qui écrit. Je reconnais l'écriture du chef de ligne, c'est tout. » Par la fenêtre, la voie 9 bis vide en plein soleil; la douzième horloge, arrêtée.
- *Objets:* deux **billets pour Combe-Veilleuse**; l'accès libre au bureau 512 (une pièce à décorer, proposition P3). *Récompense:* amitié de Corbière (+50); le fait `hautefonte.bureau-512.ouvert`.
- *Débloque:* le voyage pour Combe-Veilleuse (au prochain 5 h 12), le bureau 512 comme pièce, la collection « Lettres de la ligne » (56 des 416 lettres, écrites en entier, une à lire par jour de l'année du jeu). *Rattrapage:* aucun.

**47. `billets`: Voie 9 bis, 5 h 12** (2 min, scène finale)
- *Déclencheur:* après `bureau-512`.
- *Objectif:* « Passe la nuit suivante à la voie 9 bis: l'autorail de 5 h 12 t'attend. »
- *Faire:* même règle de sommeil qu'à l'étape `rendez-vous-de-nuit`: si les deux se couchent, le sommeil s'arrête à 3 h 45 (le mot de Corbière glissé sous la porte), vers 3 h 50 ils descendent à pied à la gare par la rue de la Lampisterie (195 m, 1 h 02 de jeu, plus l'escalier: le quai vers 5 h 02); se coucher ne fait jamais manquer 5 h 12. Scène `en-voiture-2`: l'autorail, Anatole qui lève sa casquette depuis le marchepied, le poinçon sur les billets: « Combe-Veilleuse. Complet. » Les deux montent; la ville s'éteint dans la vitre; les douze horloges sonnent à l'unisson, y compris la douzième. Fin de l'histoire de Hautefonte: le voyage est un choix, on peut rester dans la ville et finir les suites avant (comme à Aubrune: « quand on veut »).
- *Récompense:* la carte de la ligne complétée. *Rattrapage:* départ possible à toute nuit.

## 8. Ce que débloque la suite

| Quoi | Débloqué par |
|---|---|
| Le hall, la place, le plan, la carte | `arrivee`, `kiosque` |
| La Ceinture (ligne A, payante) | `kiosque` |
| Le siège (étages courants), l'étage 5 | `guichet`, `escalier` |
| Les quatre mécaniques (Midi pile, correspondances, Vitrine, Poste) | les quatre visas |
| La Rapide (ligne B), le tram gratuit | `visas-complets` |
| Le logement, le balcon, les coffres, le mode déco | `appartement` |
| La paie du lundi | `paie` |
| Les archives et l'inspectrice | `inventaire`, `ecriture-de-nuit` |
| Les suites secondaires: Bazar (après `visa-bazar`), Aubier (`ecriture-de-nuit`), feuilleton (`visa-radio`), voisin (fin d'`appartement`, mot de Lazare), danseuse (lettre de Solange après `ecriture-de-nuit`), Gazette (fin de `tournee`) | voir fichier 06 |
| La Tournée (mécanique à repenser) | `tournee` |
| La voie 9 bis de nuit | `rendez-vous-de-nuit` |
| Le conseil, le classement | `conseil` |
| Le bureau 512, les 56 lettres de la collection | `bureau-512` |
| Combe-Veilleuse | `billets` |
| Quatre fêtes (dimanche 14 de chaque saison) | dès `visas-complets` (annoncées par Nanou) |

## 9. Décisions à deux de la suite

| Décision | Étape | Options | Trace |
|---|---|---|---|
| Qui parlera pour Corbière | `decision-corbiere` | il parle lui-même / on parle pour lui | `hautefonte.corbiere.parle` |
| Que dire à Tarride | `valcourt-raison` | « elle est belle » / « et la locomotive ? » | `hautefonte.tarride.mot` (une réplique d'écho au conseil) |
| Un mot à Valcourt | `valcourt-raison` | « je comprends » / « il y a une autre solution » | `hautefonte.valcourt.mot` |

Aucune n'a de mauvaise réponse; chacune se retrouve en réplique d'écho au conseil, aux fêtes ou dans les lettres.

## 10. Ce qui est écrit, ce qui reste (pour le développement)

- Écrit ici: tout le déroulé, les phrases d'objectif, les documents, les rattrapages. Écrit au fichier 07: les dialogues d'étape, les scènes clés.
- Reste: les petites répliques de souvenirs (douze par habitant, dont quatre sur l'autre joueur, cahier 4.9), les bonjours en tournante, les scènes secondaires de tram, à écrire en données selon les gabarits d'Aubrune (`ecriture-habitants.md` 1): non écrites ici faute de place, mais leur conception est fixée en 04 et 08.

## Corrections du 2026-12-28

La Tournée de Clovis alignée sur le plan (section 6.3).

| Objet | Avant | Après |
|---|---|---|
| Tournée | 413 m, à pied 2 h 12, triporteur 44 min (92 s), départ vers 6 h 10 | 395 m, à pied 2 h 06, triporteur 42 min (88 s), départ vers 6 h 13 (calcul du graphe du plan) |

## Corrections du 2026-12-30

Étape 4 (`escalier`, section 3): la tasse vient avec la scène du thé, ce n'est pas une récompense de l'étape.

Étape 3 (`guichet`, section 3), l'attente avant l'ouverture (GM03): sur la place vers 7 h 05, le guichet ouvre à 8 h 30, soit près de 3 minutes réelles. Du lundi au vendredi, jusqu'à 8 h 30, l'objectif propose le journal, le pain d'Eustache ou le café de la Lampisterie, et Nanou dit l'heure. Assis tous les deux au café entre 7 h et 8 h 15, les joueurs font les mots croisés de Suzon (scène `en-attendant-la-demie`, une fois par partie, un thé chacun). Aucune étape ne l'attend. *Limite:* l'horloge s'arrête pendant une scène; elle remplit l'attente, elle ne la raccourcit pas. Le samedi (ouverture à 9 h) et le dimanche (fermé), rien de tout cela.
