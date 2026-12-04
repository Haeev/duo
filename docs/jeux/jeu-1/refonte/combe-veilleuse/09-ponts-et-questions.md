# Combe-Veilleuse: ponts, écarts et questions

Pour que le manager raccorde cette écriture avec l'autre auteur (Hautefonte, en parallèle) et avec ce qu'Aubrune a établi. Tout ce qui n'est pas dans le cahier ou dans un fichier d'Aubrune est marqué **PROPOSITION**. Mis à jour le 2026-12-04 après la relecture (`relecture-2026-12-04.md`): faits d'Aubrune inventés retirés, décisions (a) à (f) appliquées (section 6, réversibles), raccords avec Hautefonte repris (section 2 et section 8).

## 1. Ce que Combe-Veilleuse suppose d'Aubrune

### 1.1 Faits, objets et personnages d'Aubrune utilisés tels quels (aucun changement)
| Source (fichier d'Aubrune) | Ce que Combe utilise |
|---|---|
| `ecriture-actes-2-3.md`, acte 3 | le registre de nuit d'Émile, la lanterne sans verre, la coutume du lumignon, la dalle des Lacombe, les cartes de ligne, l'ordre de mission pour le bureau 512, la troisième lettre (« Bureau 512: frappez fort »), les faits `aubrune.lanterne.allumee`, `aubrune.acte3.fini`, `aubrune.depart.fait`, `aubrune.decor.montre-remontee` |
| `ecriture-habitants.md`, 3 et 10 | Firmin neveu d'Émile, qui reconnaît son écriture dès le premier jour, et qui a déjà remonté la montre d'Émile; Marthe et l'aiguilleur (« Chère Marte » sans « h », qu'elle a ajouté au crayon; l'aiguilleur, Célestin, muté d'Aubrune à Hautefonte en 1969, donnée `marthe-secret-lettre.json`); Jeanne et Léon « voient ce que les adultes ne regardent plus »; le Contrôleur s'appelle Anatole; Ambroise, la clé de la pendule; Lucie, qui rit fort (« Ha! ») |
| `ecriture-suites-secondaires.md` | la suite « Les lettres en retard » (Lucie, Firmin, Basile, Marthe: le sac de la consigne de la halte, six plis écrits par le bourg, jamais partis, le sixième adressé aux deux nouveaux gardes); la fanfare de la halte (fait `aubrune.fanfare.fondee`); la Baronne, la soupe |
| `ecriture-fetes.md` | la veillée du quai; le train du samedi (Rosalie, locomotive Georgette); le calendrier de fêtes d'Aubrune, que Combe évite (fêtes de Combe le dimanche 7, jours 7, 21, 35 et 49 de l'horloge commune) |
| cahier 6.1 et 6.3 | « Merci d'avance. É. L. » (sixième lettre), « Il reste la cave », « Du retard. On va encore dire que c'est ma faute. » (Anatole) |

Retiré de ce tableau (relecture du 2026-12-04, faits non écrits à Aubrune): un sac daté « 14 octobre 1987, 21 h 40, six plis » et une décharge signée par Lucie cette nuit-là; le bras de signal forgé par Mado en 1987 comme poste de Célestin. Voir 1.2, points 1 et 2.

### 1.2 Ajouts demandés à Aubrune (**PROPOSITIONS**, dans l'ordre de l'importance)
1. **Lucie Arnaud est la fille d'Anselme Arnaud, facteur de Combe-Veilleuse.** Elle a passé son enfance à Combe jusqu'à 11 ans (1987), puis Hautefonte avec sa mère Josette; elle est devenue factrice « parce que mon père était facteur ». Son « Ha! » est celui de son père. Aucun texte d'Aubrune ne le dément (son origine est « Hautefonte »; ses secrets: « elle s'écrit une lettre par mois »). **La décharge** ne porte pas sur le sac des six plis d'Aubrune: c'est la décharge d'**un autre sac, celui de Combe**, remis au train le 14 octobre 1987 et jamais déchargé. Lucie, adulte, l'a retrouvé à la consigne d'Aubrune pendant « Les lettres en retard » et l'a signé (« L. A. ») sans savoir qu'on l'attendait; Anselme attend que quelqu'un, n'importe qui, en accuse réception. Il faut: un dialogue `lucie-decharge` conditionné par un fait de Combe (`combe.facteur.carte`) où elle donne la copie carbone de la décharge et un post-scriptum (texte en section 9); un dialogue d'invitation à la Grande Veillée.
2. **Marthe connaît le nom de l'aiguilleur: Célestin Roux**, du poste d'Aubrune jusqu'en 1969, puis muté à Hautefonte (donnée d'Aubrune). Aucun lien avec le bras de signal de Mado. Il faut: un dialogue `marthe-carte-celestin` (fait `combe.celestin.vu`); la méthode de la cloche des brumes (« un coup, trois respirations, un coup »); l'invitation à la Grande Veillée où elle sonne.
3. **Firmin a fait un stage d'été chez Théophile Mercier, de 1966 à 1969**; il garde dans le poêle de son bureau une **veilleuse qui n'a jamais été éteinte** (c'est « son horaire ») qu'il met dans une coquille pour la **flamme d'Aubrune** (fait `aubrune.firmin.veilleuse`); il donne deux coquilles, une par joueur. Il faut: un dialogue `firmin-flamme` (fait `combe.emile.descend`); l'invitation.
4. **Ambroise a fabriqué en 1971 un cran d'arrêt de laiton pour la grande pendule de Combe-Veilleuse et ne l'a jamais livré** (objet `cran-d-arret`). Dialogue `ambroise-cran` (fait `combe.pendule.5h11`).
5. **Gaétan Roche, d'ardoisière de Combe, a fendu en 1972 les lauzes du toit de l'église d'Aubrune.** Clin d'œil, aucun besoin de dialogue (Hugo ou Marthe peuvent le dire).
6. **Colette et Odette** viennent à la Grande Veillée goûter la fondue des veilleurs (réplique d'ambiance); **Armand et Clothilde** (la craie); **Honorine et Oscar** (cartes); **Jeanne et Léon** voient les esprits sans lanterne. Ce sont des **répliques de fête** à ajouter à leurs fiches (conditionnées par `combe.fin.veillee`).
7. **Le Contrôleur** passe à Combe chaque nuit à 5 h 12 **sans s'arrêter** tant que la halte n'est pas en service (comme à Aubrune avant la Veillée): le registre d'Émile (« 5 h 12, passé ») se lit alors comme **un train qui passe**, ce qui est cohérent. Le même autorail est donc à 5 h 12 à chaque halte (« un train de conte: on ne demande pas comment »). Il descend déjà à Aubrune et au premier départ de Combe; à la Grande Veillée, pour la première fois, il reste après le départ et demande un thé.
8. **Un train des retours** (Q8 du cahier: « un équivalent par lieu »): le train du samedi de Rosalie est étendu à Combe après la Grande Veillée (« l'Omnibus des trois gares »). Pas d'acte pour Aubrune: seulement un horaire.
9. **La dalle des Lacombe**: si Émile **rentre** à Aubrune, rien à graver; s'il **reste**, Firmin y dépose une rose chaque samedi en revenant de Combe (il vient le samedi, par le train de 10 h 04; pas de train le dimanche). (Aucun texte à changer.)
10. **La Veilleuse de Combe est un autre exemplaire.** C'est une lanterne de laiton et de verre trouvée dans le wagon, de la même série de la Compagnie que la lanterne sans verre d'Aubrune, mais ce n'est pas celle d'Aubrune ni celle sertie par Mado: la lanterne d'Aubrune reste à Aubrune. **PROPOSITION** (hypothèse: rien à changer côté Aubrune; si le client préfère une seule lanterne, il faut un dialogue de Firmin qui la rapporte).

Retiré: l'ancien point 10 (une ligne identique, « Je ne viens pas sans l'autre. », à ajouter aux lettres d'embauche d'Aubrune). La ligne identique est montrée à l'écran en A3.4 (05, 07 D-10): Émile affiche les deux réponses des joueurs à la petite annonce (cahier 6.1), qui portent la même ligne. Le prologue d'Aubrune n'est pas touché.

### 1.3 Ce que Combe ne touche pas
Aucun fichier d'Aubrune n'est modifié. Les faits `combe.*` sont lus par des dialogues **ajoutés** dans Aubrune (conditionnés), jamais par du texte existant. Aubrune reste sans fantôme avant le dénouement (CA-36): Combe est postérieur.

## 2. Ce que Combe-Veilleuse suppose de Hautefonte

Hautefonte est écrit et se joue avant Combe: **Combe plie par défaut**, Hautefonte ne plie que sur les lignes de la section 8. Combe tient pour acquis ce que Hautefonte fera: l'archiviste se prénomme **Alphonse** (Alphonse Corbière, « A. C. »), les lettres revenues sont **416**, et l'on dit **« en montant »** pour le sens du train.

### 2.1 Personnages et faits utilisés
| Besoin | Où il sert | Ce que Combe retient de Hautefonte et du cahier 6.5 |
|---|---|---|
| **Alphonse Corbière**, l'archiviste, jeune comptable en 1987, auteur de l'ordre de service 87/512 (suppression du 5 h 12; le télégramme de Combe en est la copie reçue), qui « répare depuis trente ans » | le **contre-ordre** (D-35), qui renvoie à l'aveu déjà fait à Hautefonte; la règle des 14 billets N.S.T. à la Grande Veillée (« C'est réglé. Article 12. ») | « le voleur est le vieil archiviste, qui cachait le registre pour le sauver »; il ne sait pas qui écrit les lettres, il reconnaît seulement l'écriture du chef de ligne; il n'a jamais parlé à Émile |
| **Valcourt**, le directeur de la Compagnie | la **lettre de regrets** pour Aglaé (D-36), de bonne humeur parce que la ligne est classée; il ajoute « Pour être tout à fait transparent, je m'engage aussi. » | « au conseil, la ligne est classée » |
| **Le bureau 512** (machine à écrire encore tiède, lettres revenues, deux billets pour Combe) | **flamme de Hautefonte** (D-37): la lampe verte que Corbière laisse allumée pour Anatole | idem |
| **L'inspectrice Clémence Aubier** | invitée à la Grande Veillée | idem |
| **Zita Marchetti**, 46 ans, 16 ans en 1987, patronne du cabaret Le Moineau Gris, qui a ouvert le dernier bal de Combe avec Joseph et devait danser « La Dernière » avec Hugo (14 ans, « le garçon qui ne savait pas valser »); sa famille est partie avant la valse, par la route | `la-reine` (reconnaissance conditionnée par `hautefonte.zita.promesse`); la partition de « La Dernière » remplace la fin chantée par Simone; invitée à la Grande Veillée si elle a promis | « musiciens de rue, cabaret »; Zita a promis de venir; Simone lui a donné ses premières leçons de solfège |
| **Le train de nuit Hautefonte à Combe** (billets du bureau 512, voie 9 bis, départ 5 h 12, arrivée 6 h 30) | prologue de Combe (D-01, qui commence après le poinçon d'`en-voiture-2`), et venue des invités de Hautefonte le matin de la Grande Veillée | « deux billets pour Combe-Veilleuse » |
| **Le feuilleton radio de minuit** | **crossover facultatif**: la radio de l'auberge capte le feuilleton, les esprits le suivent depuis 20 ans et réclament la fin; payoff quand Hautefonte la joue (une réplique de Zénaïde et d'Oscar). | « le feuilleton de minuit » |
| **Anatole et Gaspard de Saint-Vallier** | une ligne d'Anatole à Combe (section 9) | Hautefonte: Gaspard « peut être l'un de ceux qui attendent »; pas de retardataire de plus |

### 2.2 Ce que Combe tient pour acquis (PROPOSITIONS d'accord, à confirmer à la relecture de Hautefonte)
1. **Qui écrit les lettres d'Émile?** Il les écrit **à la main** au château d'eau; le Contrôleur les emporte **au crochet du quai** au passage de 5 h 12; elles arrivent au bureau 512 et en reviennent (« n'habite pas à l'adresse indiquée »). **416 sont revenues**; Émile en apprend le compte par Anatole. Corbière ne sait pas qui écrit; il reconnaît l'écriture du chef de ligne. Il n'a jamais parlé à Émile (« complice épistolaire » est retiré partout).
2. **L'archiviste rédige, à la demande des joueurs, un contre-ordre** (« RETIREZ SUSPENSION STOP DÉPART AUTORISÉ STOP »), signé de son vrai nom. Le moment: **après le conseil de la Compagnie**, lors du tour des trois gares (A4.1b). Il faut un dialogue conditionné par `combe.reglement.ouvert`.
3. **Le directeur signe une lettre de regrets** pour une réclamation de 1987 (la réclamation n° 1 d'Aglaé, « Le thé était froid », datée de sa première nuit avec Émile, fin octobre 1987), de bonne humeur parce que la ligne est classée.
4. **Zita Marchetti** est à Hautefonte, patronne du Moineau Gris (un personnage de quelques répliques et une **leçon d'ouverture de 3 minutes**).
5. **Le bureau 512 contient une lampe verte allumée** dont on peut tirer une flamme dans une coquille d'œuf (même objet qu'Aubrune: la coquille de la Nuit des lumignons).
6. **Les invités de Hautefonte** (Alphonse Corbière, Clémence Aubier et, si elle a promis, Zita) viennent le matin de la Grande Veillée par l'autorail de nuit de la voie 9 bis (6 h 30), sur invitation d'Émile (A4.1b); ils passent la journée au buffet de Jacqueline.
7. **Le nom de l'archiviste**: Alphonse Corbière, « A. C. ». Le **directeur** s'appelle Valcourt.

## 3. Écarts avec le cahier (chacun est une **PROPOSITION**)

| # | Écart | Passage du cahier | Pourquoi | Recommandation |
|---|---|---|---|---|
| E1 | **Le facteur attend la décharge d'un sac de Combe et un mot de sa fille, pas « une lettre précise dans le sac d'Aubrune »** | 6.6, « Le facteur qui ne sait pas » | les six plis d'Aubrune sont déjà écrits, rendus à d'autres; la décharge porte sur un autre sac, celui de Combe (1.2, point 1) | garder: plus fort (Lucie) et sans toucher au sac d'Aubrune |
| E2 | **La Veilleuse ne montre qu'à deux: on ajoute le Cornet** (un second objet pour qui entend) | 6.6, « Asymétrie: qui porte la lanterne voit; l'autre ne fait que les entendre » | donne un rôle d'écoute véritable à l'autre joueur (chuchotements, voix jusqu'à 30 m, appareil photo bridé à la photo figée), donc **jamais un joueur qui regarde l'autre**; la perception est passive dans la barre, active de nuit, et l'autre porteur doit être à moins de 30 m | garder |
| E3 | **Émile n'a jamais vu ni entendu un seul esprit** | 6.6 (« il n'a pas voulu laisser ses voyageurs seuls ») | la règle des deux explique les lettres et la fin: la première fois qu'il les entend est la scène forte du lieu | garder |
| E4 | **Cinq billets obligatoires (un par étage)** au lieu d'« un billet par voyageur » | 6.6, étape 4 | un voyageur par étage est lisible, laisse le choix, et rend le premier départ possible sans tout faire; les autres suites continuent après | garder |
| E5 | **L'autorail traverse Combe sans s'arrêter chaque nuit avant le service** | 6.1 (« ne s'arrête que dans une halte en service ») | image du lieu (« il m'a salué, et il est passé »), explique le « passé » du registre d'Aubrune | garder |
| E6 | **Les vivants vivent à Pied-de-Combe** et montent le soir, un par fait d'étape (règle unique, 04 §3) | 6.6 (« les vivants reviennent à mesure que les fantômes partent ») | explique qu'ils reviennent vite; donne un cadre aux Veillées d'interprète | garder |
| E7 | **Pas de bains à restaurer** (la source chaude est un bassin qui coule toujours) | 6.6 (source chaude) | écart d'originalité demandé au cahier 14.2: pas d'établissement à remettre en état | garder |
| E8 | **Les esprits ne refusent pas la conversation à hygiène basse** | 4.4 (hygiène à 0: les habitants refusent) | ils ne sentent rien; le ton: ils se vexent d'autre chose | garder (les vivants, eux, appliquent la règle) |
| E9 | **Les fêtes de Combe sont le dimanche 7 (jours 7, 21, 35, 49), de 10 h à 2 h** | 4.7 (10 h à 22 h) | horloge commune aux trois lieux; éviter les samedis d'Aubrune; la nuit des esprits est la scène | garder |
| E10 | **Première arrivée en train de nuit, arrivée au matin** | décision du client du 2026-11-10 | cohérent avec le prologue d'Aubrune | garder |
| E11 | **Retardataires** (12 fiches, en 4 arcs de 3, un seul voyageur à la fois, jamais moins de 5 jours entre deux) | 6.6 (« il y en aura désormais un chaque nuit ») | la partie continue sans écrire à l'infini (gabarit), sans cadence fixe qui ressemblerait à une boucle de gestion douce (cahier 14.2); décision (e) | garder (recommandation appliquée, réversible) |
| E12 | **Grande Veillée, Omnibus des trois gares** (fin du jeu et après) | 6.1 (la fin récompense les trois lieux) | demande du client du 2026-12-04 | garder |
| E13 | **Une 8e collection bonus** (le Livre de réclamations, 12; la 12e donnée en A4.5) | 4.8 (7 collections) | humour d'Aglaé; hors décompte du cahier | garder, ou fondre dans les photos |
| E14 | **Le Contrôleur reste à Combe à la Grande Veillée** (« pour la première fois il reste après le départ et demande un thé »); il descend déjà à Aubrune et au premier départ | 6.1 | première fois qu'il reste sur le quai (récompense) | garder |
| E15 | **Sacs: la malle à bretelles est fabriquée après A3.6** | 4.5 | « plan trouvé, fabriquée à l'établi » | garder |
| E16 | **Les scènes d'histoire avec un esprit ne se font qu'à deux** (aussi témoignages, Veillées, cache-cache, calque de souvenir, jour rejoué); tout le reste se fait seul; les mini-jeux de fête sont plus rapides à deux | 2.1 (tout geste à deux reste faisable seul) | percevoir un esprit exige les deux objets (règle de la maison); c'est le sens du lieu; décision (a) | garder (recommandation appliquée, réversible) |
| E17 | **Le bandeau de dialogue suit le canal de la ligne** (parole chez les deux, chuchoté au seul porteur du Cornet, mime au seul porteur de la Veilleuse) | 2.2 (dialogue courant chez les deux) | l'asymétrie est le jeu: chacun a sa moitié et doit la dire; décision (b) | garder (recommandation appliquée, réversible) |
| E18 | **Aides réglables au barème du cahier**: 0, +25 %, +50 % sur fenêtres et tolérances; une fenêtre partagée prend le cran le plus généreux des deux | 2.4 | on s'en tient au cahier; la règle de la fenêtre commune est nouvelle; décision (c) | garder (recommandation appliquée, réversible) |

## 4. Ce que l'écriture demande au moteur et à l'équipe (à valider par architecte-technique)

Ces briques n'existent pas encore; je les ai décrites dans 02 comme des **fiches de données**. Elles sont toutes petites; chacune demande un test « exemplaire factice ».

| Besoin | Fichier | Nouveauté |
|---|---|---|
| Canaux de ligne par rôle (`parole`, `chuchoté`, `mime`) | 02.1 | un champ de ligne; le moteur filtre à l'affichage selon le canal de la ligne et l'objet de rôle dans la barre (le bandeau suit le canal) |
| Objets de rôle `veilleuse` et `cornet` (barre, non vendables); perception passive dans la barre, active de nuit; distance de 30 m entre porteurs; Échanger en cible (bulle sur l'autre joueur, face à face à moins de 2 m, un appui de chacun à moins de 3 s d'écart) | 02.0, 02.1 | deux objets; une action « Échanger » (brique) coupée pendant les mini-jeux et les tours de Veillée |
| Esprits visibles à la Veilleuse seulement (rayon, silhouette plate) | 02.1 | un rendu conditionnel: silhouette en aplat vert d'eau, 4 au plus à l'écran; budget de halos à chiffrer par le tech-artist en pixels sur le PC de référence |
| Veillée d'interprète (relais): trois options plausibles par tour, dernier tour de type message | 02.4 | une fiche; le gabarit `relais` refuse un tour à moins de trois options; UI à trois choix sur les deux écrans; données: pictos (côté Veilleuse), phrase à trous (côté Cornet) |
| Frise du jour: trois frises de 4 moments et un tutoriel de 3 moments; jour rejoué | 02.5 | une fiche; un écran à 4 moments × 2 rangs (vu/entendu), listes séparées par rôle; validation par moment complet |
| Pièce comme avant (calque visible d'un seul joueur, mode déco): deux pièces, « bien placé » à 30 cm et au quart de tour exact | 02.6 | un calque rendu pour un seul client; la détection de bon placement côté hôte |
| Veilleuses (décalques de halo, soupirs, allumoir) | 02.2 | 24 niches; sprites de soupirs; jauge de flamme; « baisser » seulement visuel |
| Cache-cache (empreintes de buée, rires directionnels): compte jusqu'à 20, deux manches, « Trouvé! » en un appui de chacun dans 1,5 s | 02.3 | flèches audio, empreintes, duo en 1,5 s |
| Quartier (Brume, Éveil, Habité), murmure, arrivée des vivants par faits d'étape | 02.7, 04.3 | un composant de lieu; un tableau de palettes |
| Retardataires (gabarit « retardataire » et gabarit « arc ») | 06.9 | deux gabarits |
| Train des retours (Aubrune, Hautefonte, Combe) | 05.8 | une règle de calendrier + une scène d'arrivée avec dix-sept invités au plus (une vingtaine de personnes sur le quai); si trop lourd, limiter à 8 |
| Visiteur « conditionné par un fait d'un autre lieu » | 05.6 | des conditions inter-lieux (déjà existantes: `aubrune.*`, `hautefonte.*`) |

**Questions à poser à architecte-technique (via le manager)**: faisabilité du filtrage de lignes par canal et par joueur (réseau); calque d'un seul joueur et mode déco simultané sur deux machines; 24 veilleuses + 60 pour la fête sans lumière réelle; scène d'arrivée avec dix-sept invités à 30 images par seconde sur le PC modeste; la brique « invité d'un autre lieu pour une soirée ».

## 5. Ce qui reste à écrire

Dans l'ordre de priorité. Les lignes estimées sont des ordres de grandeur pour planifier (une ligne = une réplique ou une entrée).

| # | À écrire | Lignes estimées |
|---|---|---|
| 1 | **Les dialogues complets des huit suites** (seuls les moments forts sont en 07: manquent les échanges de transition et les souvenirs), dont les quatre **Veillées sans aucune ligne**: n° 2 (Ernestine et Julien, dispensaire G4, la nuit de la tournée de la tisane), n° 6 (Joseph et Léontine, par la bouche de Fabrice, kiosque), n° 9 (Clothilde et Margaux, la craie, école L5), n° 13 (Firmin et Théophile, Grande Veillée, seulement si Théophile a été retenu) | 1 200, dont 100 pour les quatre Veillées |
| 2 | **Le quotidien de chaque esprit**: 6 bonjours, 4 répliques par heure de nuit, 12 souvenirs (dont 4 sur l'autre joueur), secrets (2 cœurs et 4 cœurs, déjà résumés en 04), répliques de météo (brume, pluie, neige) avec une variante de nuit par saison sans nouveau système, « présence » de chaque fête (3 par fête et par habitant), comme à Aubrune | 1 900 |
| 3 | **Les neuf vivants**: bonjours, souvenirs, goûts, répliques de comptoir; un petit défaut, une réplique, un secret pour Margaux | 300 |
| 4 | **Les 50 excuses d'Oscar**; **les 80 mots d'Émile** (24 en 08.7); **les 24 caractères de veilleuses** (phrases au toucher); **les 12 réclamations d'Aglaé** (textes complets) | 230 |
| 5 | **Les 12 fiches de retardataires** (dialogues et micro-affaires, dans les six types existants) | 300 |
| 6 | **Les textes d'interface** propres à Combe: objectifs des 8 suites (déjà phrasés), page « Voyageurs », page « Village », « Ce qui s'est dit », page « Courses » du tour des trois gares | 150 |
| 7 | **Les scènes d'arrivée du matin (A5.6)**, le mot d'Émile qui compte les jours jusqu'au samedi, la règle de départ des esprits au soir du 5 h 12 et la **lettre d'adieu** qui garde leurs secrets | 150 |
| 8 | **La passe de relecture** (tiret, accord, 150 caractères par page) avec l'outil de validation d'Aubrune | 0 (outil) |

## 6. Questions pour le client (chacune avec ma recommandation)

Les décisions (a) à (f) de la relecture du 2026-12-04 sont **appliquées dans les fichiers et réversibles**: chacune dit ce qui change si le client refuse.

1. **Le Cornet.** Je propose que la Veilleuse ne montre qu'à deux, avec un second objet (le Cornet) qui donne à l'autre joueur l'ouïe longue portée (30 m), les chuchotements et l'appareil photo des esprits (silhouette figée, jamais en direct). La perception est passive tant que l'objet est dans la barre; l'autre porteur doit être à moins de 30 m. Le cahier ne parlait que de la lanterne. **Recommandation: oui**; c'est ce qui rend le lieu à deux plutôt que « l'un joue, l'autre regarde ».
2. **Lucie, fille d'Anselme.** Lucie (factrice d'Aubrune) était une petite fille de Combe; elle a signé, adulte, la décharge du sac de Combe retrouvé à la consigne d'Aubrune. **Recommandation: oui**: l'idée est la plus émouvante de l'écriture et ne coûte que trois dialogues à Aubrune.
3. **Marthe et Célestin (l'aiguilleur de la lettre sans « h »).** Célestin, aiguilleur d'Aubrune jusqu'en 1969, puis de Hautefonte. **Recommandation: oui**, même raison.
4. **Les invités à la Grande Veillée.** Faire venir à Combe des habitants d'Aubrune et de Hautefonte (Corbière, Aubier et Zita si elle a promis) par le train des retours et l'autorail de nuit, pour une nuit: dix-sept invités au plus. **Recommandation: oui**, mais prévoir un plan B (huit invités) si le PC modeste hésite.
5. **Barthélemy refuse son billet** (il reste, veilleur apaisé) et **Émile choisit entre rester et rentrer** (décision à deux). **Recommandation: garder les deux**; elles disent que partir n'est pas mieux que rester.
6. **Les enfants fantômes (Titouan, Mélie).** Sans jamais dire ce qui leur est arrivé (« arrivés avec la brume »). **Recommandation: garder**, avec la règle: aucune scène n'explique leur départ de la vie, tout porte sur leur jeu.
7. **Durée (décision f, recommandation appliquée, réversible).** Le tableau unique (01 §4.3, 05 §0.1): histoire 7 h 20; cinq suites obligatoires 4 h 23 à 4 h 53; trois suites facultatives 2 h 04 à 2 h 34; **total des étapes 14 h 17** (14 h 22 avec `la-reine`), hors trajets, fêtes et vie quotidienne. **Cible: 15 h**, celle du cahier (Q9). **Recommandation: garder la cible de 15 h**, en raccourcissant les chantiers et les doubles présentations plutôt qu'en allongeant; les suites non choisies (trois) sont comptées dans le total. Si le client veut plus long: écrire des suites, pas allonger les étapes.
8. **Les fêtes le dimanche 7, de 10 h à 2 h** (jours 7, 21, 35 et 49 de l'horloge commune, pour ne pas tomber le même jour que Hautefonte). **Recommandation: garder** (le jour avec les vivants, la nuit avec les esprits).
9. **Le premier voyage vers Combe en train de nuit** (arrivée au matin, donc le premier jour est un jour vide, avant les fenêtres). **Recommandation: garder**: c'est le meilleur contraste du jeu.
10. **Titre de fin.** « Fin de la ligne. Début de la veille. » **Recommandation: garder** ou proposer « Merci d'avance. »
11. **Le nom Combe-Veilleuse** (cahier 14.2, Q5): l'homonymie n'est pas vérifiée. Je n'ai trouvé dans le dépôt aucune référence qui s'y oppose; à vérifier avant toute publication.
12. **(a) Scènes à deux et joueur seul (recommandation appliquée, réversible).** Tout ce qui demande de percevoir un esprit (scènes d'histoire avec un esprit, témoignages, Veillées, cache-cache, calque de souvenir, jour rejoué) ne se fait qu'à deux; tout le reste se fait seul; les mini-jeux de fête (Appel et réponse, rondo et valse, chaîne de flamme, chasse aux bruits) sont **plus rapides à deux** et jouables seul. C'est une exception propre à Combe-Veilleuse au cahier 2.1. **Recommandation: l'inscrire au cahier.** Si refusé: il faut une règle de substitution pour chaque scène d'esprit jouée seul (esprit perçu en entier par un seul joueur), ce qui retire le sens du lieu.
13. **(b) Bandeau de dialogue (recommandation appliquée, réversible).** « Le bandeau suit le canal de la ligne »: la parole s'affiche chez les deux, le chuchoté chez le seul porteur du Cornet, le mime chez le seul porteur de la Veilleuse. C'est un écart au cahier 2.2 (« dialogue courant chez les deux »). **Recommandation: ajouter la ligne au cahier 2.2.** Si refusé: tout le dialogue s'affiche chez les deux et l'asymétrie ne passe plus que par l'image et le son.
14. **(c) Aides réglables (recommandation appliquée, réversible).** Trois crans comme au cahier 2.4: 0, +25 %, +50 % sur fenêtres et tolérances (la fenêtre de 2 s de 05 A5.4 devient 2,5 s puis 3 s; rondo et musique aux fenêtres du cahier +25 et +50 %). Règle neuve: **une fenêtre partagée prend le cran le plus généreux des deux**. **Recommandation: l'inscrire au cahier 2.4.** Si refusé: écrire la règle de fenêtre commune autrement (le moins généreux, ou le choix de l'hôte).
15. **(d) La danseuse du dernier bal: Zita Marchetti (recommandation appliquée, réversible).** Hautefonte, joué avant, présente Zita (46 ans aujourd'hui, 16 ans en 1987, patronne du Moineau Gris), qui promet de venir. Combe était écrit autour de Rosine Lemoine et a été réécrit autour de Zita: elle a ouvert le bal avec Joseph et devait danser la dernière valse avec Hugo; sa famille est partie avant, par la route. `la-reine` devient une reconnaissance conditionnée par `hautefonte.zita.promesse`; sans promesse, Simone apprend l'ouverture et chante la fin de « La Dernière ». **Recommandation: garder Zita.** Si refusé: toute modification passe par Hautefonte, déjà écrit (coût plus élevé).
16. **(e) Retardataires (recommandation appliquée, réversible).** Des arrivées liées aux fêtes, aux saisons et aux suites finies, en quatre petits arcs de trois (Le Réveil, Le Bal, Les Veilleuses, La Ligne), au lieu d'un voyageur tous les trois soirs, qui ressemblait à la boucle des jeux de gestion douce (cahier 14.2). Chaque affaire est d'un type de mini-jeu qui existe déjà. **Recommandation: garder les arcs.** Si refusé: remettre une cadence fixe, au prix de la boucle que le cahier veut éviter.
17. **Noms à vérifier contre Hautefonte.** Les retardataires renommés **Albertine Vial** et **Médéric Roy** (ils portaient un prénom de Hautefonte) n'apparaissent nulle part dans le dépôt: à vérifier une fois Hautefonte relu. Le tabac-café de Combe s'appelle « Tabac-café de la Combe » (Hautefonte a sa brasserie). **Recommandation: valider les noms à la relecture croisée.**

## 7. Originalité (signalement au manager)

- Le genre (vie tranquille et enquête douce avec des esprits) et un thème de conte (le train des défunts) sont empruntés. **Un jeu récent de gestion douce où l'on accompagne des esprits existe**: on s'en écarte par (a) l'**enquête** (frise du jour, témoignages croisés, interprètes), (b) l'**absence de bateau, de constructions pour les esprits et de liste de demandes quotidiennes**, (c) la **règle des deux** (deux objets, deux regards), (d) le **village qui se rallume** par ses quartiers et son murmure, (e) des mécaniques à nous: soupirs et veilleuses, cache-cache à l'oreille, calque de souvenir, tournée de la tisane, Table du Tour de voie (cartes de notre invention).
- Aucun jeu n'est nommé ni reproduit; aucun nom de personnage, de lieu ni d'objet n'est repris d'une œuvre connue (à vérifier comme pour Aubrune: homonymie).
- Deux noms d'étape ont été changés pour ne pas recouper une mécanique voisine: l'étape A4.1 s'appelle « Le tour des trois gares » (`tour-des-trois-gares`), et non « La Tournée », qui évoquait le triporteur de Hautefonte; la table de cartes s'appelle « Table du Tour de voie », pour ne pas porter le nom du meuble `table_de_veille` de la frise.
- Un point de vigilance: l'idée d'un quartier qui retrouve ses couleurs vient de la bible artistique (demande du client). On la garde, avec un **autre déclencheur** (l'affaire dénouée, pas des offrandes quotidiennes) et un **autre rendu** (ambre sur vert d'eau).

## 8. À reporter dans Hautefonte

Lignes de la table de raccords de la relecture (section 8) où **Hautefonte plie**: Hautefonte est déjà écrit, mais il évente une révélation que le cahier réserve à Combe (6.1, 6.5) ou contredit un fait établi. Combe n'y touche pas (un autre groupe y travaille) et tient pour acquis ce que Hautefonte fera. **Attention**: `hautefonte/05` est en cours de modification dans l'arbre de travail; relire la ligne 325 avant d'appliquer. Les numéros de ligne datent du 2026-12-04.

| Écart | Combe (acquis) | Hautefonte (à changer) | Qui plie, et comment |
|---|---|---|---|
| Partenaire de la valse | Théophile n'a qu'une fille; carnet de bal vide au départ; Combe nomme **Hugo Roche** (14 ans en 1987, « le garçon qui ne savait pas valser », libre le soir, D-80) | « le fils du chef de gare » (09 l.57) | **Hautefonte** (09 l.57): « un garçon de Combe »; Combe nomme Hugo |
| Dernier train le soir du bal | aucun train, familles parties par la route de 1987 à 2004 (03 l.147) | « par le dernier train », « le train est parti avant » (09 l.40, 07 l.525) | **Hautefonte**: « On est partis avant », « par la route de la vallée » |
| Émile vivant | réservé à Combe (cahier 6.1) | « Il vous attend », « Je l'ai su dès la première lettre » (07 l.289, l.432; 09 l.67) | **Hautefonte**: Corbière ne sait pas qui écrit, il reconnaît seulement l'écriture du chef de ligne; il n'a jamais parlé à Émile |
| Lettres dictées ou manuscrites | manuscrites, « je ne sais pas qui les tape » (D-10); « complice épistolaire » retiré (04) | « dictées » (07 l.289, 09 l.53) | **Hautefonte** (07 l.289, 09 l.53) |
| Nombre de lettres revenues | 416 (D-10, 05 A3.4: 417 lettres écrites, 416 revenues) | 403 (05 l.39, 09 l.53), quatre cents (05 l.428, 04 l.67) | **Hautefonte**: 416 ou « quatre cents et quelques »; Émile apprend le compte par Anatole; retirer de 05 l.325 le renvoi des lettres à Émile (la pile reste au 512) |
| Sens du train | on part du terminus en montant | « merci en descendant » (07 l.287, 09 l.66) | **Hautefonte**: « en montant » |
| Prénom de l'archiviste | **Alphonse Corbière**, « A. C. » (D-35 le nomme; Anselme est le facteur de Combe, Anselme Arnaud) | Anselme Corbière, même voix de flûte (04 l.20); Aubrune a déjà deux Anselme | **Hautefonte**: Corbière prend le prénom Alphonse en A pour garder « A. C. »; Combe nomme Corbière et Valcourt en D-35 et D-36 |
| Oscar et Aglaé | Oscar Bastide et Aglaé Montrevel, esprits centraux, au cœur de la fin de Combe | Oscar Delbecque, Aglaé Rousselot | **Hautefonte**: renommer ses deux personnages (nouveaux noms à choisir par Hautefonte; à vérifier ensuite contre Combe, qui n'a trouvé aucune occurrence de ses propres renommages Albertine Vial et Médéric Roy) |

À savoir, sans qu'il y ait à plier: la fête des deux lieux est le **dimanche 7** à Combe (Hautefonte avait le dimanche 14, 09 P4: c'est Combe qui plie); Corbière règle à Anatole les quatorze billets N.S.T. à la Grande Veillée (« C'est réglé. Article 12. »), ce que Hautefonte n'a pas à écrire; la halte des Genêts est ajoutée par Combe à la cinématique d'A5.5.

## 9. Textes écrits à verser dans 07

Écrits ici par manque (relecture, section 4), car 07 n'est pas dans ce lot. Même format que 07 (canaux entre parenthèses, `>` choix des joueurs, `=>` réponse). À copier tels quels par le propriétaire de 07, avec l'identifiant libre `D-39` pour la plaque. Non écrits ici: les ouvertures de Titouan, Mélie et Clothilde (à écrire avec 07).

### D-31 `lucie-decharge` (Aubrune, place) ⚑ (remplace la version de 07)
LUCIE (parole): Ha! Une lettre pour moi? Une vraie? Je dis ça pour la forme. J'en reçois si peu.
> Anselme Arnaud, ça te dit quelque chose?
=> LUCIE: ... Ha. Ha!
=> LUCIE: Mon père. Il était facteur, à Combe. Maman disait qu'il nous rejoindrait. Il n'est jamais venu.
> Il est resté. Il attend la décharge de son dernier sac.
=> LUCIE: Un sac de Combe. Il dormait à la consigne, pendant les lettres en retard, à côté du sac des six plis. J'ai signé ce qu'il y avait à signer: « Reçu, en bon état. » Je ne savais pas qu'on l'attendait.
NARRATION: Elle sort de sa sacoche une feuille carbone froissée. En bas, une signature serrée: « L. A. »
LUCIE: Il y en a deux exemplaires. J'ai gardé la copie. Je suis un très mauvais facteur: je rends des lettres à tout le monde et je n'ai jamais cherché la mienne.
NARRATION: Elle écrit quelque chose au dos, en s'appliquant.
LUCIE: Voilà. Le post-scriptum. Dites-lui que je viens samedi. Dites-lui... que j'ai 15 en dictée.

### D-39 `la-plaque` (T12 puis T5, nuit puis jour) ⚑ activité (05 A4.2, étape `la-plaque`)
CÉLESTIN (parole): Pardon. Je ne voudrais pas déranger l'aiguillage.
NARRATION: Il tient sa casquette à deux mains. Elle a pris la forme de sa tête, et d'un papier plié en quatre.
CÉLESTIN (parole): Vous venez pour la plaque? Elle ne tourne plus depuis 1987. Ce n'est pas de ma faute. Enfin si, un peu: je n'ai jamais osé la tourner.
> On la dégrippe avec toi.
=> CÉLESTIN (parole): Avec moi? Voie libre... non, attendez, il y a quelqu'un sur la voie. Oh, c'est moi.
CÉLESTIN (chuchoté): Les leviers n'ont plus d'étiquette. Celui de gauche, c'est « Quai ». Le suivant, « Remise ». Le troisième, on disait « Dimanche ». Ne le répétez pas trop fort.
CÉLESTIN (mime): il pointe la fosse, puis le contrepoids, puis baisse le doigt, confus d'avoir montré.
> « Remise. » (le Cornet nomme le levier, la Veilleuse pose les mains)
=> CÉLESTIN (parole): ... Voie libre pour la remise. Merci. Je n'ai pas l'habitude qu'on m'écoute jusqu'au bout.
> (le dernier contrepoids d'ardoise est calé)
=> CÉLESTIN (parole): Un quart de tour. Pardon, j'avais oublié qu'elle était tournante.
NARRATION: La plaque tourne, lourde et lente. Les rails pâles du Terminus se rangent dans l'axe de la voie de brume.
CÉLESTIN (parole): Je suis très en retard sur une lettre. Quarante-huit ans. Excusez-moi. Mais la plaque, au moins, est à l'heure.

### Ligne d'Anatole sur Gaspard de Saint-Vallier (D-42, 5 h 15, ou D-24)
> Tu as vu passer un certain Gaspard de Saint-Vallier?
=> ANATOLE (parole): Monté sans billet. Il disait qu'on l'attendait. ... On l'attendait, je crois.
