# Hautefonte: les habitants

Auteur: game-designer, 2026-12-04. Vingt-cinq habitants écrits en fiche complète (le cahier vise 20 écrits par lieu, 4.9; la décision du 10 novembre est « 20 habitants écrits par lieu »: j'en propose 25 parce que Hautefonte est une métropole et que six suites et six mécaniques en réclament chacune deux ou trois; voir la proposition P2 du fichier 09), quatre habitants secondaires (moins de texte) et une foule composée.

## 0. Conventions d'écriture

- Chaque habitant a une **voix** (catégorie de `voix.json` et instrument de babil, comme à Aubrune: `low`, `bouncy`, `grumpy`, `soft`, `medium`, `shy`, `bright`, `high`), un registre, un tic, un sujet favori et une mauvaise foi.
- **Répliques de la fiche**: pages de 150 caractères au plus (trois lignes), tutoiement d'un joueur, « vous » aux deux. `{joueur}` est le prénom de celui qui parle, `{moitié}` celui de l'autre. Les accords se font par la balise `[[f|m]]`, rarement.
- **Journée**: heures de jeu, lundi au samedi puis dimanche. Un habitant « part se coucher » dans son logement (intérieur à écrire par le level-designer); ceux qui veillent la nuit sont signalés.
- **Cadeaux** (cahier 4.9): adoré (30 points), aimé (15), détesté (rien, une réplique). Les goûts sont des **objets existants ou prévus** (fichier 08).
- **Secret**: première confidence à 2 cœurs, seconde à 4 cœurs, comme à Aubrune (`ecriture-habitants.md` 1 et 10); jamais une monnaie d'échange.
- **Secret et histoire.** Un secret qui touche à l'histoire attend l'étape qui le révèle: le palier de cœurs ne suffit pas, la confidence porte une condition de fait (`hautefonte.acte<n>.<étape>` fait). Avant cela, l'habitant dit une réplique d'esquive, dans sa voix, et la confidence vient à la première rencontre une fois l'étape faite. Conditions de ce fichier: Corbière (2 et 4 cœurs) et Cyprien (2 cœurs) après `nuit-9bis`; Nanou (4 cœurs) après `trois-guichets`; Éléonore (4 cœurs) après `lecture`.
- **Arc sur les saisons**: ce que fait l'habitant à chaque saison, en une ligne; il devient visible aux fêtes (fichier 08).
- Les **liens avec Aubrune** sont indiqués quand ils existent déjà dans les données (lettres, répliques) ou quand je les propose.

## 1. Tableau général

| # | Habitant | Âge | Métier | Quartier | Voix (babil) | Rôle dans l'histoire |
|---|---|---|---|---|---|---|
| 1 | Maurice Valcourt | 58 | directeur général de la Compagnie | Gare | `medium` (clarinette) | veut vendre la ligne |
| 2 | Alphonse Corbière | 63 | archiviste en chef | Gare | `shy` (flûte à bec) | le voleur, le comptable |
| 3 | Prudence Lagrange | 49 | chef du personnel, guichet des badges | Gare | `bright` (xylophone) | donne le badge, les visas |
| 4 | Casimir Lebon | 52 | Service des haltes | Gare | `soft` (célesta) | les lettres d'Aubrune |
| 5 | Léonce Bardet | 56 | patron de la brasserie du Terminus | Gare | `grumpy` (tuba) | Midi pile, la table des oubliés |
| 6 | Nanou Quinton | 78 | kiosquière | Gare | `bouncy` (accordéon) | les annonces, les plans |
| 7 | Lazare Pinsard | 71 | voisin du dessous, contrebassiste | Gare | `low` (contrebasse) | le voisin |
| 8 | Joséphine « Jo » Adjovi | 45 | conductrice de la Ceinture | Gare | `bright` (cloche à deux notes) | les correspondances |
| 9 | Ismaël « Isma » Keïta | 11 | élève et fan d'horaires | Gare | `high` (ocarina) | l'Indicateur, la preuve de 1987 |
| 10 | Clémence Aubier | 44 | inspectrice du commissariat des Quais | Quais | `medium` (hautbois) | l'enquête |
| 11 | Éloi Baratier | 67 | éclusier, secrétaire des pêcheurs | Quais | `low` (cor) | la pêche, le chat |
| 12 | Thuy Trần | 60 | friterie du Pont-Tournant | Quais | `soft` (cithare) | la friture du canal |
| 13 | Mamadou Keïta | 51 | directeur des Bains du Port | Quais | `bouncy` (trompette bouchée) | l'hygiène, le visa |
| 14 | Clovis Delbecque | 26 | chef des porteurs de la Gazette | Quais | `high` (sifflet) | la Tournée |
| 15 | Hector Brunet | 59 | rédacteur en chef et imprimeur | Quais | `grumpy` (trombone) | la Gazette |
| 16 | Odile Pivoine | 63 | patronne du Bazar | Arcades | `soft` (harpe) | le commerce en déclin |
| 17 | Hortense Galtier | 60 | présidente des Grands Magasins | Arcades | `bright` (célesta) | la sœur |
| 18 | Philibert Moineau | 72 | étalagiste retraité | Arcades | `medium` (violoncelle) | la Vitrine, la statue |
| 19 | Raymonde Fauvel | 55 | crémière-primeur des Halles | Arcades | `bouncy` (cornemuse) | les Halles, le perroquet |
| 20 | Marcel Abitbol | 66 | brocanteur | Arcades | `bouncy` (harmonica) | les Puces |
| 21 | Zita Marchetti | 46 | patronne du cabaret du Moineau Gris | Arcades | `bright` (saxophone) | la danseuse |
| 22 | Bastien Tarride | 41 | promoteur (Belair Promotion) | Arcades | `soft` (vibraphone) | le projet de vente |
| 23 | Colombe Ferrasse | 47 | directrice de Radio Hautefonte | Hauteurs | `low` (hautbois grave) | la radio |
| 24 | Éléonore de Saint-Vallier | 87 | présidente honoraire du conseil | Hauteurs | `shy` (clavecin) | la voix décisive |
| 25 | Cyprien Aubépin | 58 | jardinier du parc et colombophile | Hauteurs | `soft` (pipeau grave) | le parc, les pigeons |

Habitants secondaires: Philomène Rousselot (19, apprentie du Bazar), Hippolyte Lacaze (61, maître d'hôtel de la brasserie), Édith Sauvage (80, comédienne retraitée), Édouard Lamy (69, auteur du feuilleton). Voir la section 3.

## 2. Les 25 habitants

### 2.1 La Gare

**1. Maurice Valcourt, 58 ans, directeur général de la Compagnie** (bureau du 9e, `gare-siege`).
- **Caractère.** Courtois, harassé, honnête. Il ne veut pas détruire la Petite Ligne: il veut payer les retraites de 312 cheminots dont le fonds est vide. Parle en « perspectives » et en « transparence », dit « m'enfin » quand il est dépassé. Ne ment jamais, ne sait pas s'excuser.
- **Répliques types.** « Pour être tout à fait transparent, je n'ai aucune idée de qui vous êtes. Cela dit, vous avez l'air gentils. » / « Une ligne qui ne rapporte rien est une jolie phrase. Moi, j'ai trois cent douze retraites. » / « M'enfin ! Un directeur ne devrait jamais être surpris. J'en suis à ma quatrième fois ce matin. »
- **Journée.** 7 h 30 arrive au siège par la Ceinture (il habite aux Hauteurs, près du parc, à l'autre bout du quartier de la rue des Glycines); 8 h à 12 h au 9e; 12 h à 13 h 30 brasserie, table du fond, soupe du jour, avec Tarride (qui apporte un coin de sa maquette); 14 h à 17 h réunions (conseil, Tarride); 17 h 30 tour de l'Horloge (il monte regarder les voies, seul); 19 h rentre; samedi matin au siège; dimanche: parc des Hauteurs.
- **Adore:** le pain d'Aubrune; aime: soupe aux herbes, tarte aux pommes; déteste: le sandwich.
- **Secret.** (2 cœurs) Son père était garde-barrière sur la Petite Ligne, dans une halte « que la Compagnie a rayée de ses cartes ». (4 cœurs) Chaque soir il pose un lumignon à sa fenêtre: « Mon père en laissait un. Je ne sais pas pour qui. »
- **Liens.** Voisin de loin de Corbière (même quartier des Hauteurs, pas la même rue: ils se saluent sans se parler); le promoteur le met mal à l'aise; Éléonore de Saint-Vallier l'impressionne. **Avec Aubrune:** il a contresigné, sans le lire, le mandat de gratification du Service des haltes.
- **Arc.** Printemps: déterminé. Été: ébranlé. Automne: il écoute. Hiver: il devient le protecteur discret de la ligne et monte la déco de la tour de l'Horloge aux Vitrines.

**2. Alphonse Corbière, 63 ans, archiviste en chef** (bureau 511, archives).
- **Caractère.** Obligeant jusqu'à la gêne, effacé, il s'excuse avant de parler, griffonne des marginales drôles sur chaque document. Il a l'air de n'avoir jamais rien fait de mal et passe sa vie à réparer. Il est le meilleur ami que les gardes aient à Hautefonte, et le voleur.
- **Répliques types.** « Excusez-moi, je ne voudrais pas vous déranger... mais vous dérangez très peu. Entrez. » / « Une marginale ? Oui. C'est ma seule fantaisie. Les cotes ne s'en plaignent pas. » / « Les archives regrettent de n'avoir plus rien à archiver depuis 1990. Elles ont de la place. »
- **Journée.** 5 h 12 échange le sac postal par la fenêtre du 512 (côté voie 9 bis), dans les deux sens, avec Anatole resté sur le marchepied (le sac descend et remonte au bout d'une corde à poulie fixée sous la fenêtre du 512: Corbière la manœuvre d'en haut, Anatole décroche et raccroche le sac depuis le marchepied); vers 6 h 55 poste une lettre à la boîte jaune de la place de la Gare (levée de 8 h), puis entre au siège vers 7 h 20 (79 m de la boîte à la porte, 25 minutes de jeu, `plan/plan.md` section 11); 7 h 30 descend aux archives; 9 h à 17 h archives et salle de lecture; 12 h déjeuner d'un sandwich dans la salle Ouest; 14 h à 15 h il somnole dans la salle Ouest, la tête sur une cote (« la lecture ne s'arrête pas, moi si »); 17 h à 19 h bureau 511 (il dit qu'il range); 19 h à 20 h tram (Ceinture) jusqu'aux Hauteurs, pavillon n° 3; le soir il poste une lettre à la boîte jaune du coin de la rue des Glycines; 23 h 30 dernière rame de la Ceinture aux Hauteurs, 23 h 40 à la Gare, puis il entre au siège sur la pointe des pieds par la fenêtre du 512 (escalier de secours en fonte depuis la voie 9 bis) et tape à la machine jusque vers 2 h, ce que personne ne sait, puis dort dans le fauteuil du 512 jusqu'au sac de 5 h 12. Dimanche: jardinage à son pavillon.
- **Adore:** une plume de héron (il écrit à la plume); aime: thé noir, soupe aux herbes, carte postale d'Aubrune; déteste: le goujon (« trop d'arêtes pour un homme poli »).
- **Secret.** (2 cœurs, après `nuit-9bis`) Il a été comptable: il a écrit l'ordre de suppression du train de nuit, la veille de la fermeture. (4 cœurs, après `nuit-9bis`) Depuis trente ans il tape et poste des lettres manuscrites de la main du chef de ligne, sans savoir qui les écrit, et paie l'annonce du recrutement chaque mars par un ordre permanent, qu'il a « oublié » d'annuler. Esquive avant `nuit-9bis`: « Un secret ? J'en ai un, poli et bien rangé. Pas encore. Excusez-moi. »
- **Liens.** Respecte Valcourt, qu'il a connu stagiaire; Prudence l'adore; Aubier l'a toujours trouvé « louche et charmant ». **Avec Aubrune:** il connaît Firmin par ses lettres; c'est lui qui tape les lettres manuscrites d'Émile, sans savoir qui les écrit; il n'a jamais parlé à Émile (voir le fichier 09, ponts).
- **Arc.** Printemps: serviable, tendu. Été: il se confesse. Automne: chef du bureau 512, plus léger. Hiver: il invite les gardes à lire les 416 lettres revenues au coin du poêle du 512.

**3. Prudence Lagrange, 49 ans, chef du personnel, guichet des badges** (hall du siège).
- **Caractère.** Rigoriste adorable. Chaque situation a un règlement; elle est heureuse quand il y en a un, et plus encore quand il y en a deux qui se contredisent. Parle en articles, sourit à contretemps.
- **Répliques types.** « Règlement 14 bis, alinéa 3: un badge provisoire est délivré à toute personne inconnue du personnel. Vous êtes inconnus. Félicitations. » / « Je n'ai pas de bureau 512. J'ai un bureau 511 et un fort sentiment d'incomplétude. » / « C'est prévu. Tout est prévu. Sauf ça. »
- **Journée.** 8 h 30 ouvre le guichet; 9 h à 12 h guichet; 12 h à 13 h déjeuner sur le banc de la place (même sandwich); 13 h à 17 h 30 guichet et classement; 17 h 30 à 18 h tampon de clôture (un rituel); soir: collection de timetables dans son logement (rue du Port); samedi 9 h à 12 h; dimanche: elle ne sort pas.
- **Adore:** un ancien Indicateur (horaire de chemin de fer); aime: soupe aux herbes, carte postale; déteste: les files qui se forment sans numéro.
- **Secret.** (2 cœurs) Elle collectionne les horaires depuis l'enfance. (4 cœurs) Elle n'a jamais quitté Hautefonte; elle rêve de la Petite Ligne et ne l'a jamais prise, de peur que le règlement n'y soit pas respecté.
- **Liens.** Corbière lui apporte des horaires trouvés aux archives; Casimir la salue chaque lundi sans lever la tête; Isma lui récite le tableau de la Ceinture. **Avec Aubrune:** une carte postale du quai d'Aubrune, signée Firmin, est épinglée dans son guichet (« il m'a écrit pour l'horaire »).
- **Arc.** Printemps: rigide. Été: elle sourit à l'heure. Automne: elle apprécie votre retard. Hiver: elle prend enfin la Petite Ligne jusqu'à Aubrune le jour des Vitrines.

**4. Casimir Lebon, 52 ans, le Service des haltes** (bureau du 3e, 400 dossiers).
- **Caractère.** Rêveur discret, seul dans un service qui a compté 40 employés. Il parle de lui à la troisième personne (« le service »), comme dans les lettres reçues à Aubrune. Heureux comme un enfant dès qu'une halte écrit.
- **Répliques types.** « Le service est ravi. Le service n'est ravi de rien depuis 1993, mais le service apprécie l'occasion. » / « Aubrune a douze lignes livrées. Le service ignorait qu'une halte pût livrer. » / « Le service n'a pas d'avis. Le service a des archives. C'est mieux. »
- **Journée.** 8 h 30 à 12 h son bureau (il reçoit à 11 h); 12 h déjeuner à la brasserie; 13 h à 17 h courrier des haltes; 17 h 30 il épingle la carte de la ligne; soir: tram jusqu'au Port, promenade (il aime l'eau); lundi: remet la **commande du service** (fichier 08).
- **Adore:** un œuf frais d'Aubrune (« le service n'avait jamais vu un œuf d'une halte »); aime: pain, carte postale; déteste: le téléphone.
- **Secret.** (2 cœurs) Il n'a jamais vu une halte. (4 cœurs) C'est lui qui a écrit les trois lettres du service: c'est lui qui, sans le savoir, a **rouvert** la halte d'Aubrune: la Compagnie l'a reconnue par écrit.
- **Liens.** Prudence, qui lui prête des horaires; Valcourt, qui ne sait pas qu'il existe; Rosalie, dont il lit les bons de livraison. **Avec Aubrune:** il a écrit les trois lettres du Service des haltes (`lettres/compagnie-*.json`): la réouverture (« la halte figure de nouveau au tableau des arrêts »), la gratification (mandat contresigné par le directeur Valcourt) et la mise à l'heure d'hiver.
- **Arc.** Printemps: timide. Été: il demande à voir une halte. Automne: il prend le train du samedi avec Rosalie. Hiver: il a épinglé trois épingles de plus.

**5. Léonce Bardet, 56 ans, patron de la brasserie du Terminus** (`gare-brasserie`).
- **Caractère.** Tonnant, généreux, ancien chauffeur de locomotive passé aux fourneaux. Hurle ses ordres en vieux français de cuisine et pleure à l'oignon. Il engage toujours deux serveurs de trop.
- **Répliques types.** « Ça sort ! Ça sort, ça sort, ça sort ! ... Oui, ça sort. » / « Mon sandre est meilleur que votre histoire. Mais votre histoire est belle. » / « Chez moi, tout le monde monte et personne ne descend. On dirait un train qui ne bouge pas. »
- **Journée.** 6 h marché aux Halles; 7 h ouvre; 9 h à 11 h 30 préparation; 12 h à 14 h coup de feu (**Midi pile**); 14 h à 18 h cuisine tranquille; 19 h à 21 h service du soir (semaine); 22 h ferme; dimanche: messe de la gare (il n'y va pas, il y livre).
- **Adore:** le sandre; aime: tarte aux pommes, œuf roux; déteste: une assiette qui revient en cuisine.
- **Secret.** (2 cœurs) Il ne sait pas lire les recettes: il les connaît par cœur. (4 cœurs) Chaque nuit il laisse sur la table du fond un couvert et une assiette: « Pour qui arrive en retard. » La table des oubliés; l'assiette est vide chaque matin.
- **Liens.** Hippolyte (maître d'hôtel) l'adore; Valcourt est son client le plus fidèle; Corbière déjeune à la salle Ouest, pas chez lui. **Avec Aubrune:** il connaît le Contrôleur (« un homme qui ne mange jamais et qui paie toujours »).
- **Arc.** Printemps: bruyant. Été: il s'invite au Bal des quais. Automne: il cuisine en direct au Salon de la radio. Hiver: sa table des oubliés est la table de tout le monde aux Vitrines.

**6. Nanou Quinton, 78 ans, kiosquière** (`gare-kiosque`).
- **Caractère.** Sourde d'une oreille (celle qui l'arrange), maligne comme un renard, parle fort, s'interrompt pour dire « Hein ? », entend les bruits de la ville dans l'ordre. Elle sait où chacun achète son journal, et ce qu'il en dit.
- **Répliques types.** « Un plan ? Un euro. Les gardes ne paient pas le premier plan. Et un conseil gratuit: ne demandez jamais le chemin à un cheminot. » / « Hein ? Ah, vous cherchez Aubier ! Elle est aux Quais, avec son perroquet. Il parle mieux qu'elle. » / « Je garde tout. Les annonces depuis trente ans. Chaque mars, la même. Regardez. »
- **Journée.** 5 h 30 ouvre, trie les journaux; 7 h à 10 h pointe; 10 h à 12 h lit; 12 h déjeuner (sandwich de Léonce); 14 h à 18 h; 18 h à 21 h dernière pointe; 21 h ferme, rentre rue du Port; dimanche 6 h à 13 h.
- **Adore:** les plumes; aime: carte postale, tarte, œuf; déteste: le bruit d'un klaxon.
- **Secret.** (2 cœurs) Elle garde un exemplaire de chaque annonce de recrutement de la Compagnie depuis trente ans, le même texte chaque 15 mars. (4 cœurs, après `trois-guichets`) Elle sait qui paie: elle a vu, un matin de mars, l'homme poli poster une enveloppe à la boîte jaune de la place, puis l'ordre arriver chez Hector; elle l'a laissé faire. « On ne dérange pas un homme qui espère. » Esquive avant `trois-guichets`: « Hein ? Qui paie ? Je n'entends pas de ce côté-là. »
- **Liens.** Hector (rédac chef) la tient en grande estime; Clovis lui laisse ses journaux; Corbière lui sourit toujours. **Avec Aubrune:** elle vend des cartes postales d'Aubrune qu'elle n'a jamais vues.
- **Arc.** Printemps: affable. Été: elle danse au Bal des quais (c'est un secret). Automne: son kiosque devient une loge pour le Salon. Hiver: elle vend des vœux.

**7. Lazare Pinsard, 71 ans, voisin du dessous** (`gare-cite`, 4e étage).
- **Caractère.** Bougon, poète malgré lui, contrebassiste de cabaret à la retraite. Il compte tout en tempos (« andante », « ma non troppo »). Il tape au plafond à 22 h; on croit qu'il proteste.
- **Répliques types.** « Vous jouez trop vite. Non, pas vous: ce qu'il y a au bout. Le tempo. Écoutez. » / « Je ne dors pas. J'attends que quelqu'un joue juste. » / « Ma contrebasse et moi, on se fréquente depuis cinquante ans. Elle ne m'a jamais dit son avis. »
- **Journée.** 9 h café à la brasserie; 10 h à 12 h son salon, la contrebasse sous un drap; 14 h à 18 h promenade au parc; 19 h dîne seul; 22 h tape au plafond (la mesure); 23 h au lit. Dimanche: Puces (il cherche une partition).
- **Adore:** une partition ancienne; aime: soupe, pain; déteste: le silence, qu'il ne dit jamais.
- **Secret.** (2 cœurs) Il ne proteste pas: il bat la mesure à contretemps. (4 cœurs) Il joue depuis trois ans avec la musique de Marius, l'ancien locataire du cinquième, parti vivre au bord de la mer, qui jouait de l'accordéon. Il attend le même air.
- **Liens.** Zita (ancienne patronne), Marcel (il lui vend ses disques), Marius (carte postale). **Avec Aubrune:** il aurait aimé la fanfare de la halte.
- **Arc.** Printemps: bougon. Été: il joue au Bal. Automne: concert d'immeuble. Hiver: Marius vient.

**8. Joséphine « Jo » Adjovi, 45 ans, conductrice de la Ceinture** (`gare-tram`).
- **Caractère.** Chaleureuse, ponctuelle comme un balancier, adore sa ville et sa motrice n° 7, qu'elle appelle Gisèle. Annonce chaque arrêt avec une petite phrase différente. N'a jamais été en retard, sauf le jeudi.
- **Répliques types.** « Gare. Tout le monde descend. Les valises aussi, c'est mieux. » / « Ding ! Ça, c'est Gisèle. Elle dit bonjour, mais elle ne le pense pas. » / « Le 7 est en retard le jeudi. C'est Isma qui l'a prévu. Il est dans mon dos, je le sens. »
- **Journée.** Le matin, la Ceinture est conduite par une autre conductrice; 14 h mange à la brasserie avant son service; 14 h 45 prise de service au dépôt; 15 h à minuit Ceinture (dernière rame de 23 h), puis elle nettoie sa motrice; dimanche: Rapide.
- **Adore:** les remerciements; aime: pain, œuf, pivoine; déteste: les passagers qui courent derrière le tram sans lever la main.
- **Secret.** (2 cœurs) Elle compte chaque « merci » qu'on lui dit: 41 872. (4 cœurs) Elle ne descend jamais de sa motrice la nuit de la fin d'année: « C'est la plus belle nuit pour rouler. »
- **Liens.** Isma (son passager clandestin), Mamadou (son beau-frère, pas officiel), Léonce. **Avec Aubrune:** elle connaît Rosalie (même dépôt).
- **Arc.** Printemps: pressée. Été: tram décoré pour le Bal. Automne: rame de nuit pour le Salon. Hiver: le **Tram des Lumières** (Vitrines).

**9. Ismaël « Isma » Keïta, 11 ans, fan d'horaires** (`gare-tram`, Bains).
- **Caractère.** Pédant adorable, enfant de l'Indicateur: tous les horaires de la Ceinture en tête, le prénom de chaque conductrice, le numéro de chaque motrice. Dit « En fait, » avant chaque phrase.
- **Répliques types.** « En fait, le 7 est en retard le jeudi de neuf secondes. Neuf. Pas dix. » / « En fait, ton billet est périmé. Je peux te l'échanger. En fait, non. » / « En fait, si tu prends la Rapide, tu gagnes trois minutes. Mais tu perds la vue du canal. »
- **Journée.** 8 h école (rue du Port); midi déjeuner aux Bains; 16 h dépôt des trams (on le trouve aux Bains à midi ou au dépôt à 16 h); 17 h tram avec Jo; 18 h Bains; samedi: toute la Ceinture, deux fois; dimanche: les Puces (il cherche des Indicateurs).
- **Adore:** un vieil Indicateur; aime: ticket ancien, pain; déteste: l'école (« c'est mal horodaté »).
- **Histoire (pas un secret).** Dans sa malle: l'**Indicateur de 1987**, avec une ligne N (nuit) qui n'existe nulle part ailleurs: « 5 h 12. Hautefonte. S'il est à l'heure. » Il l'a lue à huit ans; personne ne croit un enfant. Il le prête aux gardes et le veut de retour après le conseil: il ne le donne plus.
- **Secret.** (2 cœurs) Il sait que sa famille a un grand-père cheminot. (4 cœurs) Il chante faux, et il le sait: il récite les horaires à mi-voix, sur l'air de la cloche de Jo, pour ne pas avoir peur sur le pont de la Mirande, quand la Rapide penche. « Un enfant qui récite n'a pas peur. En fait, si. Mais moins. »
- **Liens.** Mamadou (père), Jo, Prudence (qui lui prête un Indicateur), Clovis. **Avec Aubrune:** Armand lui écrirait comme à un ancien élève (il a le même tic).
- **Arc.** Printemps: autoritaire. Été: assistant de l'enquête. Automne: il lit les horaires à la radio. Hiver: il prend la Ceinture seul pour la première fois.

### 2.2 Les Quais

**10. Clémence Aubier, 44 ans, inspectrice du commissariat des Quais.**
- **Caractère.** Sèche, juste, drôle sans l'avoir décidé, mâchonne des crayons. Parle en procès-verbaux et note tout. Ne rit jamais en service.
- **Répliques types.** « Je ne vous soupçonne pas. Je vous observe avec une neutralité très suspecte. » / « Procès-verbal: deux inconnus ont dit la vérité. Cas rare. Je le consigne. » / « Tentative louable. Sans suite. »
- **Journée.** 8 h commissariat; 10 h à 12 h tournée des Quais (à pied); 12 h déjeuner à la friterie; 14 h à 18 h dossiers; 19 h à 20 h ronde du port; 20 h rentre (péniche voisine d'Éloi); dimanche: pêche avec Éloi, sans rien prendre.
- **Adore:** les crayons (« un bon crayon »); aime: friture, tarte; déteste: les mensonges polis.
- **Secret.** (2 cœurs) Elle tient un **carnet des rires**: une ligne chaque fois qu'elle a failli rire en service. 117 lignes, zéro rire. (4 cœurs) Elle rit enfin, un jour, devant vous, et le consigne.
- **Liens.** Éloi (voisin), Colonel le perroquet (son témoin), Corbière (« louche et charmant »). **Avec Aubrune:** elle connaît Firmin d'une lettre officielle.
- **Arc.** Printemps: suspicieuse. Été: elle vous embauche. Automne: elle vous cite. Hiver: elle rit.

**11. Éloi Baratier, 67 ans, éclusier et secrétaire de la Société des pêcheurs.**
- **Caractère.** Placide, parle par proverbes qu'il invente, pêche sans rien attraper depuis trente ans et adore ça. Sa péniche s'appelle la *Marguerite*; son chat, Pirate.
- **Répliques types.** « Poisson qui mord n'est pas poisson qui dort. Je ne sais pas ce que ça veut dire, c'est ce qui est beau. » / « L'écluse monte, l'eau descend. C'est la même chose, vue d'ailleurs. » / « Vous êtes membres d'honneur. J'ai signé la carte. Le secrétaire pêche aussi, c'est écrit dessus. »
- **Journée.** 6 h écluse; 7 h à 12 h écluse; 12 h déjeuner sur la péniche; 14 h à 18 h pêche; 18 h Société (cabane); dimanche: pêche en matinée. Pirate l'accompagne.
- **Adore:** un gardon (« un vrai »); aime: carpe, brème, œuf; déteste: le bruit de moteur.
- **Secret.** (2 cœurs) La Société des pêcheurs de Hautefonte a écrit à Aubrune (lettre `peche-de-hautefonte`) sans y croire. (4 cœurs) Son chat Pirate est gaucher et vole les chaussures gauches (suite de l'inspectrice).
- **Liens.** Aubier (voisine), Thuy (friture), Mamadou. **Avec Aubrune:** il a écrit la lettre du brochet si on l'a pêché.
- **Arc.** Printemps: pêche d'ouverture. Été: il repeint la péniche. Automne: sa Société reçoit les gardes en membres. Hiver: le canal gèle, il pêche au trou.

**12. Thuy Trần, 60 ans, friterie du Pont-Tournant.**
- **Caractère.** Précise, laconique, pince-sans-rire. Quand elle parle, elle ne gaspille rien. Sa friture est la plus croustillante de la ville et elle n'en dit jamais plus.
- **Répliques types.** « Le goujon se tait. L'ablette bavarde. Je préfère le goujon. » / « Quatre euros. Sans sauce. La sauce est un avis. » / « Vous voulez la recette ? Non. Vous voulez la faire. C'est différent. »
- **Journée.** 9 h pêche (marché); 10 h à 11 h 30 préparation; 11 h 30 à 14 h coup de feu; 15 h à 17 h repos; 17 h à 21 h service du soir; lundi fermé; dimanche pleine.
- **Adore:** le goujon frais; aime: sandre, citron; déteste: la précipitation.
- **Secret.** (2 cœurs) Sa pâte garde un sel envoyé par sa sœur qui vit à la mer. (4 cœurs) Son mari Minh est parti ouvrir un restaurant au sud: ils s'écrivent chaque jour sur des cartes postales, dont on voit l'étagère. Elle ne dira jamais « il me manque ».
- **Liens.** Éloi (fournisseur), Léonce (rival cordial), Aubier. **Avec Aubrune:** la recette de la **friture du canal** n'est pas la friture d'ablettes d'Aubrune: la sienne est à deux postes.
- **Arc.** Printemps: affairée. Été: friture du Bal. Automne: bouillon. Hiver: friture « chaude » sur les quais.

**13. Mamadou Keïta, 51 ans, directeur des Bains du Port.**
- **Caractère.** Joyeux, sifflet à la bouche, ancien trompettiste devenu maître-nageur. Dit « Pas de course au bord du bassin ! » même sans bassin. Père d'Isma.
- **Répliques types.** « Pas de course ! ... Pardon, c'est un réflexe. Tu es propre ? Je dis ça avec amour. » / « Quatre-vingts centimes la douche, aller seulement. On en revient neuf. » / « J'ai un souffle d'enfer. C'est pour ça qu'on m'a donné le sifflet. »
- **Journée.** 6 h 30 ouvre; 7 h à 12 h; 12 h déjeuner avec Isma; 14 h à 19 h; 20 h ferme; samedi 22 h bain de minuit.
- **Adore:** un savon parfumé; aime: pain, œuf; déteste: la fumée.
- **Secret.** (2 cœurs) Il ne sait pas nager. (4 cœurs) Il vous demande une leçon, de nuit, dans le bassin tiède, pour que son fils ne le sache pas.
- **Liens.** Isma, Jo (beau-frère officieux), Éloi. **Avec Aubrune:** un vieux savon d'Aubrune sur son bureau.
- **Arc.** Printemps: sifflet. Été: il nage. Automne: il enseigne. Hiver: bain chaud des Vitrines.

**14. Clovis Delbecque, 26 ans, chef des porteurs de la Gazette.**
- **Caractère.** Énergique, siffle les adresses comme des noms de chiens, ne marche jamais. Roule à toute allure, ralentit pour les vieilles dames.
- **Répliques types.** « Allez, la boîte jaune, deux rues ! » / « Mon triporteur a des opinions. Je les respecte, surtout dans les virages. » / « Tu veux de l'élan ? Je te prête mon dos. » (en parlant du triporteur)
- **Journée.** 5 h imprimerie; 6 h à 8 h tournée (créneau unique: départ du garage des triporteurs de l'imprimerie des Quais vers 6 h 13, chemin de halage, boîte jaune de la place de la Gare vers 6 h 55, retour par le halage; 395 m du garage à la boîte, tenables en triporteur seulement: 42 minutes de jeu, contre 2 h 06 à pied, `plan/plan.md` section 11); 8 h 10 Ceinture au Port jusqu'aux Hauteurs (8 h 30), l'exemplaire d'Édith; 9 h 42 Ceinture aux Hauteurs, à la Gare à 9 h 52; 10 h à 12 h livraison de la brasserie; 14 h à 17 h entraînement du Circuit; samedi 16 h course; dimanche: Puces.
- **Adore:** un gâteau; aime: friture, œuf; déteste: la pluie sur ses chaussures.
- **Secret.** (2 cœurs) Chaque matin, après sa tournée, il monte par la Ceinture porter un exemplaire de la Gazette à une adresse qui n'est pas abonnée. (4 cœurs) C'est chez Édith Sauvage, aux Hauteurs, la voix de la radio autrefois: « Elle n'entend plus. Elle lit le journal à voix haute chaque matin. »
- **Liens.** Hector, Nanou, Édith. **Avec Aubrune:** Lucie la factrice l'admire.
- **Arc.** Printemps: course. Été: il emmène le Bal. Automne: il devient reporter. Hiver: lâcher de noël.

**15. Hector Brunet, 59 ans, rédacteur en chef et imprimeur de la Gazette.**
- **Caractère.** Bourru, taché d'encre jusqu'aux coudes, parle en titres (« DERNIÈRE MINUTE: il pleut »). Aime la rotative plus que ses enfants (qui l'aiment aussi).
- **Répliques types.** « DERNIÈRE MINUTE: vous êtes là. Titre suivant. » / « Mon journal ne ment jamais. Il se trompe parfois, avec élégance. » / « La rotative est vieille. Moi aussi. Aucun de nous deux n'a encore cassé. »
- **Journée.** 4 h 30 rotative; 6 h départ des porteurs; 8 h à 12 h rédaction (11 h: il tire la Gazette); 14 h à 18 h bouclage; 19 h café; dimanche: relit.
- **Adore:** une carte postale d'ailleurs; aime: tarte, café; déteste: la faute d'orthographe.
- **Secret.** (2 cœurs) La Gazette perd de l'argent, il pense fermer. (4 cœurs) Chaque mars il imprime la même petite annonce de la Compagnie, payée par la même caisse, et il ne l'a jamais lue.
- **Liens.** Nanou, Clovis, Colombe (rivale amicale). **Avec Aubrune:** il a publié le brochet des pêcheurs.
- **Arc.** Printemps: bouclage. Été: numéro spécial. Automne: il passe à la radio. Hiver: dernier numéro (ou le premier d'une série).

### 2.3 Les Arcades

**16. Odile Pivoine, 63 ans, patronne du Bazar Pivoine.**
- **Caractère.** Fière, digne, dit « tout va très bien » en regardant sa caisse vide. Parle en « Papa disait ». Ne se plaint jamais, sauf par allusions.
- **Répliques types.** « Nous sommes en inventaire permanent. C'est un état, pas un défaut. » / « Papa disait: une vitrine est une promesse. Je tiens mes promesses lentement. » / « Un client ? Entrez, entrez. Ne regardez pas la poussière, elle est d'époque. »
- **Journée.** 8 h ouvre; 9 h à 12 h; 12 h déjeuner derrière le comptoir; 13 h à 18 h; 18 h ferme; soir: lit au-dessus du magasin; dimanche: pas ouverte, elle regarde la vitrine du dedans.
- **Adore:** une pivoine; aime: tarte, ruban; déteste: la remarque « c'est joli, mais c'est vieux ».
- **Secret.** (2 cœurs) La vitrine n'a pas changé depuis trente ans. (4 cœurs) Elle attend sa sœur Hortense, avec qui elle faisait la vitrine chaque saison. Elle ne la changera qu'à deux.
- **Liens.** Hortense (sœur), Philibert, Philomène. **Avec Aubrune:** Solange lui écrit pour une réédition de rubans.
- **Arc.** Printemps: braderie. Été: vitrine du voyage. Automne: elle reçoit sa sœur. Hiver: les Vitrines.

**17. Hortense Galtier, 60 ans, présidente des Grands Magasins Galtier.**
- **Caractère.** Élégante, expansive, superlatifs (« ma chère », « divin », « une catastrophe »), cache un cœur tout simple. Dîne seule au salon de thé de son grand magasin.
- **Répliques types.** « Divin ! Absolument divin ! ... Qu'est-ce que c'est ? » / « Galtier, tout pour tous. Sauf le plus important, que je n'ai pas en rayon. » / « Ma chère, je ne vends pas des choses: je vends des occasions de les montrer. »
- **Journée.** 8 h 30 arrive en voiture; 9 h à 12 h galerie; 12 h déjeuner salon de thé; 14 h à 18 h direction; 18 h 30 rentre; soir: seule; dimanche: elle fait l'inventaire des vitrines vides.
- **Adore:** une pivoine; aime: gâteau, thé; déteste: le mot « soldes ».
- **Secret.** (2 cœurs) Elle garde une table réservée pour deux au salon de thé, jamais occupée. (4 cœurs) Depuis vingt ans, une « Mme Pétunia » achète au Bazar chaque semaine pour soutenir Odile: c'est elle.
- **Liens.** Odile (sœur), Philibert (ancien étalagiste, rancune), Bastien Tarride (client, qu'elle prend de haut). **Avec Aubrune:** Solange est fournisseuse de rubans.
- **Arc.** Printemps: grands magasins. Été: elle ose. Automne: elle visite le Bazar. Hiver: vitrines à deux.

**18. Philibert Moineau, 72 ans, étalagiste retraité.**
- **Caractère.** Grand seigneur, parle comme un metteur en scène (« Lumière ! », « Plus de silence ! »), a quitté Galtier le jour où l'on a remplacé sa vitrine par un mur blanc avec un prix.
- **Répliques types.** « Une vitrine, mon enfant, est une scène. Il faut un début, une péripétie et une fin. Le reste est du rayonnage. » / « Lumière ! Plus de lumière sur le canard. Il a un rôle. » / « J'ai juré de ne plus toucher une vitrine. Une statue n'est pas une vitrine. »
- **Journée.** 9 h bar de la place; 10 h à 12 h chez lui, quai aux Ormes (Quais); du mardi au samedi, 14 h à 18 h il chine à la brocante de Marcel (accessoires); le dimanche, aux Puces; lundi: parc; 18 h bar; 19 h dîne chez lui, quai aux Ormes; 21 h 58 prend la Ceinture au Port avec son sac de poses, descend aux Arcades à 22 h 08; 23 h au square du Chardon, il pose sa « statue ».
- **Adore:** un vieux mannequin; aime: tarte, café; déteste: les murs blancs.
- **Secret.** (2 cœurs) Il change la pose de la Gantière chaque nuit. (4 cœurs) Il le fait pour les passagers de la dernière rame de nuit: Jo en est le public.
- **Liens.** Odile (amie), Hortense (rancune), Marcel (fournisseur d'accessoires), Jo. **Avec Aubrune:** Solange (théâtre, ancienne collègue de couloirs).
- **Arc.** Printemps: refuse. Été: conseille. Automne: monte la vitrine du Salon. Hiver: Vitrines.

**19. Raymonde Fauvel, 55 ans, crémière-primeur des Halles.**
- **Caractère.** Franche, mère-poule, rit fort, juge tout le monde à sa mine et à son fromage. Dit « ma petite » à tous, même à Valcourt.
- **Répliques types.** « Ma petite, un fromage, ça se parle. Écoute celui-là: il dit qu'il est prêt. » / « Les œufs d'Aubrune ? Je les prends. Pas à un prix d'ami: au prix des œufs d'Aubrune. » / « Tu as mauvaise mine. Un reblochon et ça repart. »
- **Journée.** 5 h arrivage; 7 h à 13 h étal; 13 h déjeuner; 14 h à 17 h livraison; 19 h cuisine; dimanche 7 h à 12 h.
- **Adore:** les œufs roux; aime: fraises, beurre; déteste: les pièces rendues sans merci.
- **Secret.** (2 cœurs) Elle a un bonbon de gorge dans le tiroir pour chaque client enroué. (4 cœurs) Elle entend, chaque soir, un homme répéter une phrase sous son balcon: elle fait semblant de ne pas comprendre.
- **Liens.** Marcel (secret), Léonce (client), Nanou. **Avec Aubrune:** elle achète les œufs de Pimprenelle et de Capucine (si on les a nommées).
- **Arc.** Printemps: fraises. Été: tomates. Automne: châtaignes. Hiver: fromages d'hiver.

**20. Marcel Abitbol, 66 ans, brocanteur.**
- **Caractère.** Bavard, conteur, chaque objet de sa brocante a une histoire qu'il invente; il ne vend jamais ce qu'il aime. Parle comme on feuillette.
- **Répliques types.** « Cet objet ? Un diplomate l'a perdu en 1937. Ou alors c'est un cuiller, je ne sais plus. » / « Je ne vends pas: je confie. Vous me rapporterez le prix, c'est un détail. » / « Ça vaut cher, ça ? Ça vaut ce que ça raconte. »
- **Journée.** Du mardi au samedi, 14 h à 18 h brocante (le matin il trie, sans ouvrir); lundi fermé; 19 h dîner; soir: il s'exerce sur son balcon face à la crèmerie; dimanche 8 h à 18 h Puces.
- **Adore:** un objet ancien avec une inscription; aime: tarte, café; déteste: marchander.
- **Secret.** (2 cœurs) Il garde un lot d'**objets trouvés de la Gare** acheté aux enchères en 1988, sans l'avoir trié. (4 cœurs) Il répète depuis onze ans une demande en mariage pour Raymonde, devant un perroquet qui l'écoute par la fenêtre.
- **Liens.** Raymonde (secret), Lazare (disques), Philibert (accessoires). **Avec Aubrune:** il s'approvisionne de « vieilles pièces » d'Aubrune.
- **Arc.** Printemps: grand déballage. Été: nocturne. Automne: il propose. Hiver: invite Raymonde à la fête.

**21. Zita Marchetti, 46 ans, patronne du cabaret Le Moineau Gris.**
- **Caractère.** Théâtrale, chaleureuse, drôle; chante en servant, rit en comptant. Dit « mes chéris » à tous, y compris à ceux qu'elle ne connaît pas.
- **Répliques types.** « Mes chéris, ici on se trompe en public, c'est la maison qui veut ça. Bienvenue. » / « La scène est à vous. Elle ne mord pas. Elle a juste des clous. » / « Une valse ? Pas celle-là. Celle-là, je la connais trop pour la danser. »
- **Journée.** 11 h marché; 14 h répétitions; 17 h préparation; 20 h à 1 h cabaret; mardi à samedi; dimanche: repos.
- **Adore:** une valse qu'elle ne connaît pas; aime: gâteau, fleur; déteste: le silence avant le rideau.
- **Secret.** (2 cœurs) Elle a grandi « là-haut, dans la montagne, à la Combe ». (4 cœurs) Elle devait danser la dernière valse d'un bal, à seize ans, avec un garçon: sa famille est partie avant la valse, par la route de la vallée. Elle n'a plus jamais dansé en couple.
- **Liens.** Lazare, Solange (amie de théâtre, d'Aubrune), Philibert. **Avec Aubrune:** la lettre de Solange. **Prépare Combe-Veilleuse** (voir 06, suite 4).
- **Arc.** Printemps: affiches. Été: Bal des quais. Automne: elle ouvre pour la radio. Hiver: Vitrines.

**22. Bastien Tarride, 41 ans, promoteur (Belair Promotion).**
- **Caractère.** Aimable, positif, sourire de vitrine, vocabulaire de coaching. Il n'a rien contre vous. Il a un projet. Il a une maquette.
- **Répliques types.** « Je ne suis pas contre la Petite Ligne. Je suis pour la suite. » / « Voici Les Terrasses du Rail: quarante logements, un parking et un très joli rond-point. » / « Excusez-moi, je regarde la maquette. ... Non, rien. Une petite locomotive. Elle est restée. »
- **Journée.** 9 h à 17 h bureau de Belair Promotion, au premier étage sur la place des Arcades (la maquette entière y est); 12 h à 13 h 30 déjeuner à la brasserie avec Valcourt, un coin de maquette sous le bras; 14 h réunions; 17 h 30 Hauteurs, à regarder la ville; dimanche: Puces.
- **Adore:** une maquette de train; aime: pain, tarte; déteste: les files.
- **Secret.** (2 cœurs) Il fabrique des maquettes de trains. (4 cœurs) Dans sa maquette des Terrasses, il a laissé la Petite Ligne, minuscule: il n'a jamais osé l'enlever.
- **Liens.** Valcourt (client), Hortense, Marcel. **Avec Aubrune:** Armand le surprend dans une lettre.
- **Arc.** Printemps: persuasif. Été: gêné. Automne: il retire le rond-point. Hiver: il construit la maquette de la gare d'Aubrune.

### 2.4 Les Hauteurs

**23. Colombe Ferrasse, 47 ans, directrice de Radio Hautefonte.**
- **Caractère.** Voix grave et très belle, un sens théâtral du moindre fait divers. Dit « Mesdames, messieurs » à tout le monde. A peur du silence: elle ne ferme jamais la lumière du studio.
- **Répliques types.** « Mesdames, messieurs, bonsoir. ... Pardon. Vous êtes deux. Bonsoir, mesdames, messieurs. » / « Le silence, je le coupe. C'est un défaut de naissance. » / « Une voix au micro, une main à la régie. Si l'une trébuche, l'autre rattrape. »
- **Journée.** 6 h antenne; 7 h bulletin météo, puis jusqu'à 12 h; 14 h à 17 h; 19 h journal; 23 h 45 à 0 h 20 feuilleton de minuit (chaque nuit depuis trente ans); samedi: jeu radiophonique.
- **Adore:** une rose; aime: café noir, gâteau; déteste: les micros éteints.
- **Secret.** (2 cœurs) Elle lit les annonces de la gare le lundi matin. (4 cœurs) Elle garde un enregistrement de sa propre voix à vingt ans.
- **Liens.** Hector, Édouard, Édith. **Avec Aubrune:** elle connaît Lucie par un reportage.
- **Arc.** Printemps: grilles. Été: émission en plein air. Automne: Salon. Hiver: vœux.

**24. Éléonore de Saint-Vallier, 87 ans, présidente honoraire du conseil.**
- **Caractère.** Dort en séance, se réveille une fois par an pour dire un mot juste. Parle par phrases courtes. Tout le monde la craint; elle trouve cela commode.
- **Répliques types.** « Je dors. Je n'écoute pas moins. » / « On a supprimé un train. On ne supprime pas ceux qui le prennent. » / « Mon mari ne payait pas son billet. Il disait: je suis attendu. »
- **Journée.** 8 h petit déjeuner; 10 h à 12 h dans son jardin, rue des Glycines; 14 h sieste; 16 h à 18 h salon; dimanche: parc, un banc, une canne.
- **Adore:** un gâteau de riz; aime: thé, glycine; déteste: les graphiques.
- **Secret.** (2 cœurs) Son mari est parti par le 5 h 12. (4 cœurs, après `lecture`) Elle dormait pendant la séance de 1987 et s'est crue coupable pendant trente ans; elle se tait par honte. Le registre la délivre au conseil. Esquive avant `lecture`: « Je dors. Revenez quand vous aurez lu ce qu'il faut lire. »
- **Liens.** Valcourt (qui la respecte), Corbière (qui l'évite), Cyprien (voisin). **Avec Aubrune:** elle connaît Honorine par rumeur.
- **Arc.** Printemps: sommeil. Été: veille. Automne: elle s'éveille. Hiver: vote.

**25. Cyprien Aubépin, 58 ans, jardinier et colombophile.**
- **Caractère.** Doux, parle à ses pigeons comme à des collègues, ne se presse jamais. Il sait qui passe dans le parc et à quelle heure.
- **Répliques types.** « Celui-ci s'appelle Mercredi. Il revient le jeudi. C'est une question de caractère. » / « Mon pigeon bagué a une adresse, comme un monsieur. » / « Je n'ai rien vu. J'ai vu un manteau gris. C'est plus précis. »
- **Journée.** 6 h parc; 8 h à 12 h; 14 h à 17 h; 18 h pigeonnier; dimanche: tout le jour.
- **Adore:** une plume de pigeon; aime: pain, graines; déteste: les chats.
- **Secret.** (2 cœurs, après `nuit-9bis`) Il a reconnu Corbière sous le manteau gris, qui poste sa lettre au coin de la rue des Glycines, et s'est tu par amitié. Esquive avant `nuit-9bis`: « Mercredi sait des choses. Moi, j'attends qu'on me les demande gentiment. » (4 cœurs) Un pigeon de 1987 revient chaque année à la date de la fermeture avec une bague de la Compagnie.
- **Liens.** Éléonore, Corbière (qui vit à deux rues), Aubier. **Avec Aubrune:** les pigeons de la halte, qu'il n'a jamais vus.
- **Arc.** Printemps: couvées. Été: lâcher. Automne: migration. Hiver: abri.

## 3. Habitants secondaires (moins de texte)

| Habitant | Rôle | Écriture |
|---|---|---|
| **Philomène Rousselot**, 19 ans | apprentie du Bazar, tient le comptoir dès la 3e étoile, tic: « bref » | 4 bonjours, 3 répliques de vitrine, une confidence |
| **Hippolyte Lacaze**, 61 ans | maître d'hôtel de la brasserie, majestueux (« le service est servi ») | 4 bonjours, 6 répliques de service |
| **Édith Sauvage**, 80 ans | ancienne voix de Mme Valentine du feuilleton, connue d'Édouard, sourde, lit le journal à voix haute; elle habite sous les glycines, à deux maisons de chez Édouard (Hauteurs) | 2 scènes, une dernière réplique enregistrée |
| **Édouard Lamy**, 69 ans | auteur du feuilleton de minuit, se cache; il écrit la nuit à Édith « pour la réentendre lire » | 3 scènes, un manuscrit |

## 4. La foule composée

Types de passants (une réplique chacun, jamais deux fois la même à l'écran), à compléter dans les données par le level-designer:

| Quartier | Types | Exemples de répliques |
|---|---|---|
| Gare | voyageur pressé, famille à l'arrêt, étudiante, cheminot | « Le 9 bis ? C'est un quai ? » / « On a raté le tram de deux minutes. Je l'ai attendu pour rien. » |
| Quais | pêcheur, marinier, grand-mère | « Le canal sent bon, aujourd'hui. Ça ne dure pas. » / « Il paraît qu'Aubier a un perroquet qui parle. » |
| Arcades | couple, dame à chapeau, lycéenne | « Galtier, c'est trop cher. Mais c'est beau. » / « Le Bazar ? Il existe encore ? » |
| Hauteurs | joggeur, vieux monsieur, enfants | « La tour chante quand il y a du vent. Ne le dites pas à Colombe. » |

## 5. Liens entre habitants (graphe en bref)

- **Famille**: Mamadou et Isma; Odile et Hortense (sœurs brouillées depuis trente ans).
- **Voisinage**: Aubier et Éloi (péniches); Valcourt et Corbière (mêmes Hauteurs, rues différentes: ils se saluent sans se parler); Lazare et les gardes (étages).
- **Métier**: Prudence, Casimir, Valcourt, Corbière (le siège); Hector, Clovis, Nanou (la presse); Colombe, Édouard, Édith (la radio); Philibert, Marcel, Odile, Philomène (la vitrine).
- **Tendre sans le dire**: Marcel et Raymonde; Thuy et Minh (cartes postales); Lazare et Marius (airs); Zita et un bal (valse).
- **Ceux qui ne se parlent pas**: Odile et Hortense.
- **Ceux qui attendent**: Éléonore (son mari), Prudence (une ligne), Casimir (une halte), Léonce (un retardataire), Cyprien (un pigeon).

## Corrections du 2026-12-28

Report des incohérences de `plan/quartiers/README.md` (section 7), variante la plus proche retenue par le manager.

| N° | Avant | Après |
|---|---|---|
| H4 | retour par la Ceinture de 8 h 42 (Gare 8 h 52), livraison 9 h à 12 h | Ceinture de 9 h 42 (Gare 9 h 52), livraison 10 h à 12 h |
| Tournée | 413 m, à pied 2 h 12, triporteur 44 min (92 s), départ vers 6 h 10 | 395 m, à pied 2 h 06, triporteur 42 min (88 s), départ vers 6 h 13 (calcul du graphe du plan) |
