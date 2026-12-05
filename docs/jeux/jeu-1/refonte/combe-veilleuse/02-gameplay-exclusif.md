# Combe-Veilleuse: gameplay exclusif

Historique: 2026-12-05, game-designer: relecture d'originalité appliquée (12, C4 à C7: la fenêtre rallumée remplace le billet, brique `fenetre_esprit`, le village se rallume au lieu de se recolorer, renvoi à 12); plafond de 20 veilleuses visibles réservé aux caméras de scène (plan, incohérence 13); la docteure s'appelle désormais Gilberte et la fille d'Amédée Félicie (12 section 3).

Ce que ce lieu fait que les deux autres ne font pas. Sept mécaniques, classées de la plus sûre à la plus ambitieuse. Toutes se jouent **à deux, avec une moitié chacun**, au clavier AZERTY (Z Q S D, Espace, A et E, G, B, Tab, X; Q S D F dans les mini-jeux, comme au cahier 5), la souris seulement pour le mode déco (mécanique 6). Aucune n'exige plus de 4 lumières réelles par vue ni de foule: la brume et les halos sont des effets de style, les silhouettes des esprits sont des aplats plats, trois à quatre au plus autour de la Veilleuse. À l'embarquement du premier départ (05 A5.5), les voyageurs entrent dans la flaque un à la fois. Le budget de halos (nombre et surface à l'écran) est à chiffrer par le tech-artist sur le PC de référence, où le coût se compte d'abord en pixels.

## 0. La règle de la maison: « la Veilleuse ne montre qu'à deux »

Lore (révélé à l'acte 3): article 1 du service de nuit de la Compagnie, jamais appliqué parce que jamais assez de monde: **un garde de nuit se compose de deux gardes, l'un à la lanterne, l'autre au cornet.** Seul, on ne perçoit rien. À deux, on perçoit tout, mais en deux moitiés. Cette règle explique les lettres d'embauche (« il fallait deux »), la présence de la lanterne et d'un cornet dans le wagon, et toute l'asymétrie du jeu.

| | **La Veilleuse** (lanterne de laiton et de verre) | **Le Cornet** (cornet acoustique de laiton) |
|---|---|---|
| Voit | les esprits dans sa flaque d'ambre (6 m), leurs gestes, leurs expressions, leurs objets de mémoire, les soupirs, la voie de brume, les calques de souvenir | rien d'un esprit à l'œil nu: seulement un léger souffle de buée au sol quand l'un passe à moins de 2 m |
| Entend | les paroles à voix haute (bandeau de dialogue, babil), mais **pas** les chuchotements | tout, plus loin (30 m alentour), avec une flèche de direction au bord de l'écran quand un esprit parle; **les chuchotements** (confidences, indices dits à l'ombre), qui n'apparaissent que dans son bandeau |
| Agit | lève la lumière (Espace sans cible: attire les soupirs, éclaire), montre, pointe | tend l'oreille (Espace maintenu sans cible: zoom sonore, flèches plus précises, marche à demi-vitesse), répond en chuchotant |
| Porte | un objet de la barre: `veilleuse` | un objet de la barre: `cornet` |

Règles communes:
- **Aucun des deux rôles n'est un rôle d'observateur**: chacun détient une information que l'autre n'a pas, et chaque scène importante demande les deux.
- **Perception et objet en main.** La perception du rôle est passive et active de nuit tant que l'objet est dans la barre; seules les actions (lever la lumière, tendre l'oreille) demandent l'objet en main. Le porteur du Cornet qui tient l'allumoir ou le maillet entend donc les voix et les chuchotements; le porteur de la Veilleuse qui tient un plateau garde sa flaque de 6 m. Seule exception: la Veilleuse voilée du cache-cache (mécanique 3, règle 6).
- **Distance entre les deux porteurs.** La perception exige que l'autre porteur soit à moins de 30 m; un joueur ne peut pas tenir les deux objets. Au-delà de 30 m, aucun des deux ne perçoit un esprit, et chacun reçoit: « Rien. Un silence qui attend. »
- **Passer les rôles**: l'autre joueur devient une cible quand on lui fait face à moins de 2 m (bulle « Échanger »). Un appui de chacun sur Espace, à moins de 3 secondes d'écart, échange les objets; un appui seul ne fait rien (l'autre voit la bulle « Échanger? » pendant 3 secondes, puis elle s'efface). L'échange est désactivé pendant un mini-jeu (veilleuses de la Grand-Rue, cache-cache, jour rejoué, musique, mini-jeux de fête, sauf à leur moment d'échange marqué) et pendant un tour de Veillée; il reste permis entre deux tours, à la frise et dans la pièce comme avant hors mode déco. Aucune touche de plus (cahier, R18). Le jour, la Veilleuse dort (voir 1). Les deux objets ne peuvent être ni jetés ni vendus.
- **Chaque ligne de dialogue d'un esprit porte une étiquette de canal** (donnée): `parole` (lue par les deux), `chuchoté` (lue seulement par qui tient le Cornet), `mime` (décrite seulement à qui tient la Veilleuse: « (il tape du pied) »). Un auteur de fiche n'écrit rien d'autre. Le bandeau suit le canal de la ligne (écart au cahier 2.2, proposé au client en 09).
- **Pas de solo**: si un joueur se déconnecte, le jeu se met en pause pour l'autre (règle du cahier 4.11); au retour, les objets reviennent à leur détenteur.
- **Un joueur seul, l'autre occupé ailleurs** (exception propre à Combe-Veilleuse, proposée au client en 09): tout ce qui demande de percevoir un esprit (scènes d'histoire avec un esprit, témoignages, Veillées, cache-cache, calque de souvenir, jour rejoué) ne se fait qu'à deux, c'est le sens du lieu. Tout le reste se fait seul: le jour, les chantiers, la cueillette, les objets de mémoire, et les mini-jeux de fête, qui sont « plus rapides à deux » (section 8).
- **Mini-jeu de rôle.** Un mini-jeu qui demande les deux rôles ne démarre que si les deux joueurs sont hors menu et éveillés; il se suspend (horloge du mini-jeu figée, rien de perdu) dès que l'un ouvre un menu, et reprend quand les deux sont revenus.
- **Aide réglable** (cahier 2.4): les trois crans (Normal, Coup de pouce, Grand coup de pouce) élargissent de 0, 25 et 50 % la fenêtre ou la tolérance de chaque mini-jeu de ce fichier. **Une fenêtre partagée** (appui commun, cadence à deux, tolérance de pose) **prend le cran le plus généreux des deux joueurs.** Aucune aide ne change autre chose qu'une fenêtre, une tolérance ou une durée de flamme, sauf les indices écrits mécanique par mécanique.
- **Rien n'est jamais raté**: une erreur de perception coûte du temps, pas un objet rare.

---

## 1. La Veilleuse et le Cornet (les deux regards)

**Rang: 1, la plus sûre.** C'est le socle des six autres; elle est dans le cahier (6.6).

**Intention.** Faire de « on ne voit pas la même chose » un geste de jeu et une conversation obligatoire, pas un décor.

**Règles pas à pas.**
1. Au premier matin, le wagon contient `veilleuse` et `cornet` (mot d'Émile: « Ne pas les séparer. »). Chaque joueur en prend un.
2. De 6 h à 20 h 30 (jour), ils ne servent à rien d'autre qu'à se montrer: la Veilleuse n'a pas de verre actif, le Cornet capte le vent. Seuls les **objets de mémoire** (mécanique 5) se voient à l'œil nu.
3. À partir de 20 h 30, la Veilleuse éclaire: flaque d'ambre de 6 m, plus lumineuse que la flaque normale du joueur. Dans cette flaque, les esprits deviennent visibles (silhouette vert d'eau pâle, mimiques, objets).
4. Le Cornet, de nuit, révèle les voix jusqu'à 30 m et, seul, les chuchotements. **Tendre l'oreille** (Espace maintenu, Cornet en main, sans cible): zoom sonore, une flèche pâle donne la direction de chaque voix, et la ligne chuchotée s'écrit dans le bandeau du porteur du Cornet.
5. **Lever la Veilleuse** (Espace une fois, Veilleuse en main, sans cible): la flaque passe à 9 m pendant 3 secondes puis revient; les soupirs (mécanique 2) se tournent vers elle; un esprit timide se laisse voir (un indice, jamais obligatoire).
6. **Échanger**: l'autre joueur pour cible, un appui de chacun (section 0). Une ligne de retour chez chacun: « Tu as la Veilleuse. » ou « Tu as le Cornet. »
7. **L'appareil photo** (outil depuis Aubrune) est un troisième regard, réservé au porteur du Cornet, et jamais en direct: le viseur ne montre aucun esprit. Sur la photo prise, et seulement sur elle, apparaît la silhouette figée de chaque esprit qui se tenait à moins de 6 m de l'objectif, même sans Veilleuse proche. Elle remplit les portraits de veille (8.3). La règle des 30 m (section 0) vaut aussi pour elle.
8. **La règle de l'article 1.** Les chuchotements se taisent près de la lumière (« gênés par la lumière »): c'est pourquoi celui qui tient le Cornet ne peut pas tenir aussi la Veilleuse. Si les deux porteurs sont à moins de 30 m l'un de l'autre, tout se passe; si l'un est parti seul plus loin, il ne perçoit rien d'un esprit et reçoit « Rien. Un silence qui attend. »

**Touches.** Z Q S D marcher; Maj courir; Espace: lever la lumière / tendre l'oreille (selon l'objet en main, sans cible); Espace sur l'autre joueur (bulle « Échanger »): échanger; G: coup d'œil (flèche vers l'objectif, qui dit aussi « qui tient quoi »); Tab: changer d'objet de la barre.

**Ce que fait chaque joueur.** Le porteur de la Veilleuse décrit ce qu'il voit (« il montre l'horloge », « il a l'air vexé », « il y a une valise »); le porteur du Cornet décrit ce qu'il entend (« il dit qu'il attend quelqu'un », « il murmure un nom »). On se parle toute la nuit. C'est voulu: un couple dans la même pièce.

**Durée.** Toute nuit, 20 minutes de jeu; l'échange de rôles se fait environ toutes les 8 à 10 minutes.

**Progression sur 15 heures.** Acte 1: tutoriel (voir, entendre, échanger). Acte 2: les chuchotements deviennent des indices. Acte 3: la règle des deux est révélée; Émile prête sa main (voir 5). Acte 4: porter un esprit « à la lumière » (calques de souvenir, 6). Ensuite: usage libre. Fêtes: chaque mini-jeu de fête a un moment d'échange marqué, où la bulle « Échanger » se rallume (section 8).

**Récompenses.** Aucun butin: la récompense est l'information. Collection « Portraits de veille » (photos), carnet des chuchotements (la page « Ce qui s'est dit à voix basse », en commun).

**Tendre et drôle.** Quand le porteur du Cornet répète à voix haute un chuchotement, l'esprit rougit (onomatopée). Un esprit qui n'aime pas la lumière « boude de dos »: on le voit de dos. Un esprit très poli salue systématiquement le porteur du Cornet, qu'il ne voit pas: « Et bonsoir à votre moitié, que je ne vois pas! » (formule neutre en genre).

**Briques de données.**
- `role_object`: `veilleuse` | `cornet` (objets de barre, non vendables, non posables), `reveals: [sight|hearing|whisper]`.
- `line.channel`: `parole` | `chuchote` | `mime` sur toute ligne d'un habitant esprit.
- `esprit.visible_radius` et `esprit.voice_range` (par défaut 6 m et 30 m); `role_pair_range` (30 m, distance maximale entre les deux porteurs); `photo_spirit_range` (6 m).
- `scene.roles`: une scène peut déclarer « une réplique par rôle » (déjà en usage à Aubrune: scènes à deux rôles).

---

## 2. Les veilleuses de la Grand-Rue (la lumière qu'on garde)

**Rang: 2.** C'est l'activité de nuit de départ, demandée au cahier (« allumer les veilleuses avant minuit »), plus un tutoriel de la Veilleuse.

**Intention.** Une tâche rejouable de dix minutes, tendre et un peu pressée, qui rallume une rue et qui se joue vraiment à deux: l'un garde la flamme, l'autre la porte.

**Le décor.** La Grand-Rue porte **24 veilleuses** (petites lampes à huile en niche, sur poteau ou à une fenêtre), chacune avec un surnom et un caractère (8.6): Rosette, la Tête-en-l'air, la Pointilleuse... Trois braseros répartis (bas, milieu, haut) servent de réserve de flamme. Aucune veilleuse n'est une lumière réelle: ce sont des décalques de halo (règle du budget); une seule vraie lumière suit la lanterne de l'allumeur.

**Règles pas à pas.**
1. À 20 h 30, toutes les veilleuses sont éteintes. L'objectif de la nuit: « Allume la Grand-Rue avant minuit. » L'**allumoir** (outil donné par Barthélemy, acte 1) est une perche à mèche: on le prend à un brasero (Espace), il garde la flamme **40 secondes** (une jauge en forme de mèche), puis s'éteint.
2. On allume une veilleuse en l'approchant (Espace, la veilleuse éteinte pour cible). Une veilleuse allumée brille **90 secondes**, puis baisse. **« Baisser » est seulement visuel** (la flamme rapetisse, le halo se resserre): une veilleuse baissée reste allumée et compte à minuit. Elle ne s'éteint que si un soupir la touche (ou si son caractère le dit, comme la Mauvaise Tête).
3. **Les soupirs.** Les esprits soupirent sans y penser (ennui, nostalgie, habitude). Chaque soupir est un petit souffle pâle (un sprite vert d'eau, 4 images) qui descend la rue de la Place vers le bas et souffle ce qu'il touche. Il y en a 4 à 8 par minute selon l'humeur de la nuit (météo: la brume les alourdit, la pluie les éteint, la neige les ralentit).
4. **Seul le porteur de la Veilleuse voit les soupirs venir.** Il crie ce qu'il voit (« un souffle à gauche! »). Le porteur du Cornet, qui allume (allumoir en main, Cornet dans la barre: il entend, voir section 0), entend un « houuu » croissant et peut **abriter** une veilleuse allumée: Espace maintenu, la veilleuse allumée pour cible (la main en coupe, 1,5 s, on ne bouge plus). **Ou** le porteur de la Veilleuse **lève la lumière** (Espace sans cible): tous les soupirs dans 9 m s'enroulent autour de la lanterne comme des papillons de nuit et glissent loin des veilleuses: c'est le « leurre », 6 s de recharge. Le leurre est à éprouver au prototype: s'il domine la partie, recharge portée à 10 s ou rayon ramené à 6 m.
5. Il y a donc trois façons de réussir: abriter (surtout pour les veilleuses timides), leurrer (pour les grappes de soupirs), allumer à la chaîne (pour les veilleuses têtues).
6. **Fin de partie.** À minuit, on compte. 8 veilleuses allumées sur 24: la rue un cran plus éclairée pour la nuit; 16: Éveil de la Grand-Rue (fenêtres ambre, état durable, étape A2.6); 24: la rue entière éclairée. Pas de perdant: on n'échoue jamais, on a une rue plus ou moins éclairée. Barthélemy, qui regarde en silence, dit un mot. L'étape A2.6 de l'histoire se franchit à 16; 24 éclaire la rue entière (05).
7. **Aide réglable** (barème de la section 0): Coup de pouce: l'allumoir garde la flamme 50 s (+25 %); Grand coup de pouce: 60 s (+50 %). Un joueur seul joue sans leurre ni avertissement: c'est plus dur, pas interdit.

**Touches.** Z Q S D, Espace (prendre la flamme au brasero, allumer une veilleuse éteinte, abriter une veilleuse allumée si maintenu, lever la lumière sans cible avec la Veilleuse en main), A et E (tourner la caméra), G (coup d'œil: flèche vers la veilleuse la plus proche éteinte).

**Durée.** 6 à 10 minutes. Rejouable chaque nuit (la rue s'éteint à l'aube).

**Progression.** Acte 1: premier brasero, huit veilleuses, un souffle. Acte 2: la rue entière. Après: variantes: **le vent du col** (rafales au lieu de soupirs, les veilleuses sont plus basses), **la nuit de neige** (les soupirs sont plus nombreux, mais le leurre porte plus loin), **la Nuit des veilleuses** (fête d'automne, 8.5): 60 veilleuses du village, la chaîne de la flamme du col au quai (section 8).

**Récompenses.** La prime du veilleur (1,50 à 6 € à la caisse d'Émile, selon le nombre allumé), de la cire de veilleur (matériau de l'établi), la rue rallumée (Éveil), l'amitié de Barthélemy; à 24, un pas de plus vers la Veilleuse du col (voir 05).

**Tendre et drôle.** Chaque veilleuse a un caractère: la Timide s'allume seulement si on approche lentement; la Mauvaise Tête s'éteint dès qu'on tourne le dos, sauf si on allume la suivante; la Bavarde grésille sans arrêt; la Rosette fait un petit « tic » quand elle prend. Les soupirs ont des caractères aussi: celui qui pousse un « oh là là » d'Aglaé est le plus gros.

**Briques de données.** `veilleuse` (meuble allumable: `nom`, `caractere`, `duree_allumee`, `niche`), `soupir_source` (esprit: `soupirs_par_minute`, `humeur`), `reserve_de_flamme` (brasero), `outil_flamme` (l'allumoir: `duree_flamme`), règle `nuit_des_veilleuses` (liste de veilleuses + chaîne). Ajouter une veilleuse = une fiche de 6 lignes.

---

## 3. Le cache-cache à deux oreilles (l'ouïe qui guide la lumière)

**Rang: 3.** Activité demandée au cahier; originale parce que la recherche est à la fois visuelle et sonore, répartie entre les deux.

**Intention.** Retrouver la joie d'un jeu d'enfants avec deux enfants qui trichent, et apprendre sans le dire à guider quelqu'un par la voix.

**Règles pas à pas.**
1. Au kiosque, à la tombée de la nuit, Titouan et Mélie crient « On joue ! ». On compte jusqu'à 20, **à deux, en alternant** (le premier dit 1, le second dit 2, etc. à voix haute; chaque chiffre est un appui sur Espace, le pilier du kiosque pour cible, bulle « Compter »). **Cadence**: un chiffre par seconde, tolérance de 0,4 s de part et d'autre (fenêtre partagée: 0,5 s au Coup de pouce, 0,6 s au Grand coup de pouce). Un faux pas (trop tôt, trop tard, ou deux fois le même joueur) ne fait pas recommencer: Mélie fait redire le chiffre (« Dix-sept, j'ai dit! ») et le compte reprend à ce chiffre.
2. **Le Cornet** entend les rires, les « chut », un pied qui frotte; une flèche donne la direction, jamais la distance. **La Veilleuse** voit les empreintes de buée (vert d'eau, 10 s de durée) et, à 6 m, la silhouette cachée.
3. **Trouver.** La cachette (tonneau, porte, banc: un objet visible) devient la cible des deux joueurs à moins de 3 m (bulle « Trouvé! »). Il faut **un appui de chacun dans 1,5 s**, la cachette pour cible: le porteur de la Veilleuse lève la lumière vers elle, le porteur du Cornet crie « Trouvé! ». Cachette vide: un rire au loin, rien de perdu. Bonne cachette mais appuis décalés: l'enfant rit et change de cachette (une seule fois par manche, de 4 à 8 m).
4. Les enfants **trichent** (c'est leur droit): Titouan imite le rire de sa sœur à l'autre bout de la rue, Mélie se cache derrière un esprit adulte qui fait semblant de ne rien voir (Oscar, Zénaïde). Les tricheries sont des petits événements de décor (un « rire fantôme » est une flèche qui ne mène à rien: on apprend vite à demander « de quel côté vient la buée? »).
5. **Une partie = deux manches.** À chaque manche, Titouan et Mélie se cachent chacun dans une cachette (deux par manche, quatre par partie, tirées parmi les 10 du quartier). Une manche dure au plus 3 minutes; l'enfant pas trouvé sort alors en chahutant. Pas de défaite: le score de la partie est « trouvés: 0 à 4 sur 4 ».
6. **Inversion.** Une partie sur trois, on se cache et ce sont les enfants qui cherchent (une manche de 60 s). Chaque joueur choisit sa cachette (une cachette libre pour cible, bulle « Se cacher »). **Le porteur de la Veilleuse la voile** avec X (ranger l'outil): la flaque s'éteint et il ne voit plus d'esprit jusqu'à ce qu'il reprenne la Veilleuse en main. **Le porteur du Cornet retient son souffle**: il entend les pas approcher et ne doit toucher à aucune touche de déplacement pendant les 6 s où un enfant passe à moins de 4 m. Titouan cherche mal, Mélie fait semblant de ne pas voir. Au bout de 60 s, trouvé ou non, la manche finit sans perte, sur une réplique des enfants (une pour « trouvé », une pour « pas trouvé »).
7. **Aide réglable** (barème de la section 0): la fenêtre du « Trouvé! » passe à 1,9 s puis 2,25 s, la buée dure 12,5 s puis 15 s, la tolérance de cadence 0,5 puis 0,6 s. Indice en plus au Grand coup de pouce: la flèche du Cornet donne aussi une distance en trois paliers (loin, près, brûlant).

**Touches.** Z Q S D, Espace (compter, lever vers la cachette, crier « Trouvé! », se cacher), E et A, X (inversion seulement: voiler la Veilleuse).

**Durée.** 3 à 6 minutes par partie.

**Progression.** 10 cachettes dans chacun des quatre quartiers où l'on joue à cache-cache (le Terminus, la Grand-Rue, les Écailles, les Tilleuls), soit 40, débloquées en parcourant le village (on ne peut se cacher que là où on est allé). La grande cachette de 1991 (sous l'escalier de l'école; voir 06, « Le dernier cache-cache ») est la 41e et dernière.

**Récompenses.** Billes de verre (objet de collection, 6 couleurs), de la ficelle, un jeton de bal retrouvé (trésor), l'amitié des enfants, et le geste final: « Trouvé! » à Roland (06).

**Tendre et drôle.** Mélie compte jusqu'à 20 avec des sauts (« 1, 2, 3, 17, 18, 20 »); Titouan se vexe si on dit « tu es là » avant 20; les enfants connaissent tous les secrets des adultes (« Oscar cache un as dans la botte »).

**Briques de données.** `cachette` (position, quartier, `visible_par: lanterne|oreille|les deux`), `joueur_cache_cache` (esprit: `tricheries`, `rire`), `partie` (compte jusqu'à 20, cadence, 2 manches de 2 cachettes, durée max d'une manche 3 min, inversion de 60 s). Ajouter une cachette = une position et un surnom.

---

## 4. Les interprètes (un vivant parle à un mort par votre bouche)

**Rang: 4.** Une mécanique qui n'existe nulle part ailleurs dans le jeu: deux humains qui ne perçoivent pas les mêmes choses **transmettent** un message à un tiers qui ne perçoit rien.

**Intention.** Les moments les plus tendres du jeu: un vivant (une petite-fille, un fils, un vieux chef de ligne) qui ne voit ni n'entend l'esprit qu'il a perdu, et un esprit qui entend tout mais ne peut rien se faire entendre. Les joueurs sont l'oreille et la bouche.

**Règles pas à pas.**
1. Une scène d'interprète s'ouvre quand un vivant et un esprit se tiennent à moins de 4 m des deux joueurs, de nuit. Une **Veillée** dure 2 à 5 tours: au moins un tour de reconstitution, puis le tour message. Les Veillées de l'histoire (n° 1, 10, 11, 12) gardent trois tours ou plus.
2. À chaque tour, l'esprit « dit » quelque chose: le porteur du Cornet lit une phrase **à trous** (« Dis-lui que je n'ai jamais ... sa tarte, mais que je ... en secret »); le porteur de la Veilleuse voit **des images** (pictogrammes mimés par l'esprit: une main sur la poitrine, un doigt vers l'horloge, un chapeau qu'on enlève). **Le mot caché**: au début du tour, le porteur du Cornet l'entend chuchoté une fois, et lui seul; il s'écrit 3 secondes dans son bandeau à la place des points, puis la phrase redevient à trous (A la fait redire, au Cornet seulement). Le porteur de la Veilleuse ne lit ni la phrase ni le mot; il ne connaît que le geste.
3. Les deux se parlent à voix haute pour **reconstituer le message**. Puis le joueur dont c'est le tour de parler (le rôle s'alterne à chaque tour) choisit parmi **trois formulations** affichées sur les deux écrans. **Règle d'écriture des options**: trois options plausibles par tour; la bonne s'accorde avec les deux indices; chacune des deux autres est contredite par un seul des deux indices (l'une par le mot caché, l'autre par le pictogramme). Aucun joueur ne peut donc trouver seul: il faut croiser. **Patron d'écriture**: l'option « picto » reprend la partie lisible de la phrase et le mot caché, et ne diffère de la bonne que par un élément que seul le geste tranche (le destinataire, le ton, le sens d'un geste); l'option « mot » s'accorde avec la partie lisible et avec le geste, et ne diffère que par le mot; la bonne porte elle aussi un élément du geste que la phrase ne dit pas, pour que le porteur du Cornet ne la reconnaisse pas à sa seule ressemblance avec ce qu'il lit. Le gabarit `relais` refuse un tour à moins de trois options. Les trois options sont des reformulations: aucune ne recopie la phrase à trous.
4. **Bonne formulation**: le vivant sourit, répond, et l'esprit réagit (le porteur de la Veilleuse voit sa réaction, le porteur du Cornet entend son murmure). **Mauvaise formulation**: le vivant comprend de travers (« Il dit qu'il aime ma tarte... à la lune? ») et l'esprit proteste d'un geste; on recommence ce tour, sans coût. Chaque contresens est écrit pour être drôle, jamais humiliant.
5. Le dernier tour est **le message de l'esprit au vivant**: une phrase en deux moitiés. Le porteur de la Veilleuse voit le geste final (un mouchoir, une main tendue), le porteur du Cornet entend le mot. Ils les assemblent et les disent ensemble, à voix haute, puis chacun appuie sur « C'est dit. » (appui commun, sans fenêtre de temps). Ce tour `message` n'a pas d'options; la règle des trois options vaut pour tous les autres tours (`reconstitution`).
6. **Coup de pouce** (réglage par joueur; ici un indice, pas une fenêtre): après deux erreurs sur le même tour, une mauvaise formulation est grisée, jamais avant (l'erreur reste gratuite et drôle); **Grand coup de pouce**: en plus, la première lettre du mot manquant apparaît.
7. À la fin d'une Veillée, une ligne est ajoutée à la page « Ce qui s'est dit » du carnet, commune aux deux joueurs, avec la formulation retenue.

**Touches.** Z S (choisir une formulation), Espace (valider), Tab (changer de tour si on préfère parler à l'autre), A (relire la phrase).

**Durée.** 3 à 6 minutes par Veillée.

**Progression.** 14 Veillées dans le jeu (liste en 05 et 06): la première, Émile et les voyageurs (acte 3), la dernière, Lucie et son père (Grande Veillée). Les premières donnent un indice de plus par tour (un second pictogramme qui confirme), les dernières s'en tiennent au strict croisement (un mot caché, un pictogramme, une ambiguïté de sens); toutes suivent la règle des trois options (règle 3).

**Récompenses.** Le dénouement d'une suite (une fenêtre d'esprit rallumée à deux, 04 section 0), l'amitié des deux côtés, la page du carnet, parfois un objet (la montre d'Émile remontée, l'« h » au crayon de Marthe). Aucune monnaie.

**Tendre et drôle.** Chaque scène d'interprète écrit **deux** contresens drôles et **un** vrai message touchant. Les vivants sont aimables avec les « médiums »: « Vous êtes très gentils de me servir de téléphone. »

**Briques de données.** `relais`: `vivant`, `esprit`, `tours: [ {type: reconstitution|message, gestes: [picto...], phrase_a_trous: "...", mots_caches: [...], options: [ {texte, bonne: bool, contredite_par: mot|picto|aucun, reaction_vivant, reaction_esprit} x3 ]} ]`, `fait_a_la_fin`. Le validateur refuse un tour `reconstitution` qui n'a pas exactement une option `bonne` (`aucun`), une contredite par `mot` et une par `picto`. Une Veillée = une fiche de 30 à 60 lignes.

---

## 5. Le jour retrouvé (reconstituer une journée avec des objets et des témoignages)

**Rang: 5.** L'outil d'enquête de trois suites (`les-deux-bancs` du bal, `les-temoins` de la donne, `la-classe` du cache-cache) et de la frise tutorielle de l'acte 2 (05 A2.2): une journée mal terminée, qu'on rend entière. Le gabarit en permet sept au plus dans le lieu.

**Intention.** Remplacer « va chercher dix objets » par une enquête tendre où chaque pièce a une voix et où personne ne raconte sa propre journée (« le dernier jour, on ne le regarde pas: on était occupé à le vivre »). Chaque esprit est raconté par les autres.

**Règles pas à pas.**
1. **Les objets de mémoire** sont de vrais petits objets (une montre arrêtée, un ticket poinçonné, une tasse ébréchée, une partition à moitié écrite), **trouvés de jour** dans les maisons, les ruines, les bords de voie. Un objet de mémoire porte un **fil**: de nuit, à la Veilleuse, un fil vert d'eau le relie à son esprit.
2. **Les témoignages** se **récoltent de nuit** auprès des *autres* esprits (ou des vivants qui reviennent) sur l'esprit étudié, toujours sur le canal `chuchoté`: seul le porteur du Cornet les reçoit. Chaque témoin dit une version: `exacte`, `enjolivée` (il ment pour embellir) ou `à trous` (il oublie). La fiabilité est une donnée.
3. **La frise du jour**: une frise de **3 ou 4 moments** (le gabarit en accepte jusqu'à 6), chacun à une heure donnée, s'ouvre à la Table de veille du lieu d'attache (une table à poser). Chaque moment a **deux cases**: une case « **vu** » (réservée au porteur de la Veilleuse: on y place un objet de mémoire) et une case « **entendu** » (réservée au porteur du Cornet: on y place un ou deux témoignages). La liste des objets « vu » ne s'affiche qu'au porteur de la Veilleuse, la liste des témoignages « entendu » qu'au porteur du Cornet; la page commune du carnet ne montre que les moments validés.
4. On range les fragments. Un moment ne se valide que **complet**, ses deux cases remplies, et que si elles **se répondent**: l'objet dit « midi » (une assiette encore pleine) et le témoignage dit « avant que la cloche sonne deux heures ». Les deux joueurs doivent se lire à voix haute ce qu'ils tiennent, parce qu'aucun des deux ne voit le fragment de l'autre. Selon la fiabilité: un témoignage `exacte` suffit seul; un `à trous` posé seul laisse le moment incomplet (ni tintement ni validation: « il manque quelque chose ») jusqu'à ce qu'un second témoignage du même moment le rejoigne dans la case; un `enjolivée` posé seul fait tinter le moment et donne un indice, mais posé avec un `à trous` du même moment, les deux se complètent et le moment se valide.
5. Un moment complet qui ne tient pas « tinte »: ses fragments reviennent dans la liste de leur porteur, et l'esprit hésite d'une main (le porteur de la Veilleuse le voit). On ne perd rien, mais on gagne un **indice** de plus (« ce n'était pas l'après-midi: il y avait encore du jour »). Une case seule ne tinte jamais: on ne peut pas essayer case par case sans se parler.
6. **Le jour rejoué.** Quand la frise est complète, les moments se rejouent aussitôt en silhouettes dans le quartier, en 90 secondes (passable dès la deuxième vue). À la fin manque **un geste**, pris dans une liste fermée: `fermer`, `sonner`, `saluer`, `signer`, `siffler`, `tendre la main`. C'est le « **geste manquant** ». Le porteur de la Veilleuse voit le moment où il manque; le porteur du Cornet entend le « top » (une phrase, une note). Ils agissent **ensemble**: un appui de chacun sur Espace dans la même seconde (fenêtre partagée: 1,25 s au Coup de pouce, 1,5 s au Grand coup de pouce).
7. L'étape de frise est franchie: la vérité s'écrit au carnet (page « Jours retrouvés ») et l'étape suivante de la suite s'ouvre. La fenêtre rallumée et l'Éveil du quartier viennent avec la fin de la suite (06), pas avec la frise.

**Touches.** Z Q S D (se déplacer dans la frise), Espace (poser un fragment, valider le geste), A et E (changer de moment), G (coup d'œil: le fragment le plus utile à ranger).

**Durée.** 15 à 25 minutes par frise, entre le premier objet trouvé et le geste manquant (tutoriel: environ 10); le jour rejoué dure 90 s.

**Progression.** Frise tutorielle de 3 moments en acte 2 (05 A2.2: un objet trouvé de jour, des témoignages `exacte` seulement), puis les trois frises des suites, à 4 moments chacune, où les témoignages `enjolivée` et `à trous` apparaissent (il faut en croiser deux pour démêler).

**Récompenses.** La vérité de la suite, un récit lisible au carnet (la page « Jours retrouvés »), parfois un plan ou une recette.

**Tendre et drôle.** Les témoins adorent se contredire: « Il portait une veste! Mais non, il n'a jamais porté de veste! Il portait *ma* veste. » Un témoignage enjolivé est reconnaissable à ses superlatifs.

**Briques de données.** `jour`: `esprit`, `moments: [ { heure, vu: { objet }, entendu: [ { temoin, texte, fiabilite } ] } x3 à 6 ]` (`entendu` est une liste), `geste: { type (liste fermée de la règle 6), moment, lieu }`, `indices_ordre`. `objet_de_memoire` (objet: `esprit`, `moment`, `lieu`, `phrase_au_toucher`). `table_de_veille` (meuble: `esprit`).

---

## 6. La pièce comme avant (déco guidée par la mémoire d'un mort)

**Rang: 6.** Ambitieuse: elle demande le mode déco en vue du dessus et un calque visible d'un seul joueur.

**Intention.** Utiliser le mode déco pour **raconter**: remettre une pièce comme le fantôme la voit encore. Les deux joueurs ont des écrans différents et doivent se guider.

**Règles pas à pas.**
1. Deux lieux d'attache sont des **pièces vides** ou presque: le **bureau du chef de gare** (T3, suite « Le coup de sifflet », 4 meubles) et le **salon des Barral** (L4, suite « Le dernier bal », 6 meubles, variante querelleuse de la règle 6). Un esprit s'y tient, immobile, regardant des murs nus.
2. De nuit, à la Veilleuse, le **calque de souvenir** apparaît: contours vert d'eau au sol de chaque meuble, avec une flèche d'orientation, comme un plan tracé à la craie. **Seul le porteur de la Veilleuse le voit.** Les murs portent un nom, le même sur les deux écrans et dans les consignes (« côté fenêtre », « côté porte », « côté poêle », « côté rue »), pour qu'on se guide avec les mêmes mots.
3. L'autre joueur, **en mode déco** (touche B, vue du dessus, souris), place les vrais meubles de la pièce (meubles trouvés ou fabriqués de jour, voir 8). **Un meuble est bien placé à moins de 30 cm de sa place et au quart de tour exact.** Une pièce posée au bon endroit **ne s'affiche pas en vert pour lui**: il n'a qu'un petit « tic » sonore quand le meuble entre dans les 30 cm (la position seulement, jamais l'orientation), et les deux se disent: « plus à gauche », « tourne le fauteuil vers le côté fenêtre ».
4. Quand un meuble est bien placé, le porteur de la Veilleuse le voit se remplir d'un halo ambre, et l'esprit change de pose (un geste de satisfaction). Les rôles s'échangent quand on veut.
5. Quand toute la pièce est posée, **un moment de grâce** (6 secondes): l'esprit s'assoit, ouvre un livre, remet sa montre; la pièce garde ses meubles.
6. **Variante querelleuse** (les Barral): le calque comporte **deux jeux de contours** de deux couleurs (Joseph en vert, Léontine en rose pâle, la seule autre couleur surnaturelle tolérée dans cette scène) qui se contredisent sur le fauteuil, la lampe, la table. On les concilie par **un fauteuil à roulettes fabriqué d'après le plan de Joseph** (06), posé au milieu: le seul endroit qui plaît aux deux (indice en chuchoté).
7. **Aide réglable** (barème de la section 0; la tolérance est partagée, donc au cran le plus généreux des deux): Coup de pouce: tolérance et « tic » à 38 cm (+25 %); Grand coup de pouce: 45 cm (+50 %), et un meuble lâché dans cette tolérance « s'aimante » à sa place et au bon quart de tour.

**Touches.** B (mode déco), souris (saisir, glisser), molette (tourner par quarts de tour), Espace (reposer), G.

**Durée.** 8 à 15 minutes par pièce.

**Progression.** 2 pièces dans le jeu, dans l'ordre où le duo ouvre les suites: le bureau du chef de gare (4 meubles: bureau, fauteuil à roulettes, armoire à registres, horloge murale) et le salon des Barral (6 meubles, deux calques). Le gabarit `piece_memoire` permet d'en ajouter sans code.

**Récompenses.** La pièce **reprend vie**: le bureau T3 redevient un bureau (celui d'Émile après l'acte 3, voir 04 3.10), le salon des Barral la pièce où Fabrice vient s'asseoir. Amitié.

**Tendre et drôle.** Les esprits sont sensibles aux détails: un meuble posé contre le mauvais mur déclenche une plainte polie; un fauteuil pivoté de 90 degrés fait « Ah! » d'émotion. Joseph et Léontine, côte à côte, finissent par s'asseoir dans le même fauteuil.

**Briques de données.** `piece_memoire`: `lieu`, `meubles: [ {id, position, rotation, source: trouve|fabrique|achete} ]`, `variantes: [ {pour: esprit, couleur, meubles} ]`, `solution`, `murs: [ {id, nom} ]`, `tolerance_cm` (30). Compatible avec le mode déco existant (cahier 4.2).

---

## 7. Le village qui se rallume (le jour répare, la nuit apaise)

**Rang: 7, la plus ambitieuse.** C'est la boucle jour-nuit qui relie tout, et ce qui fait changer le village de visage.

**Intention.** Que le joueur **lise** son avancement dans le paysage: des fenêtres qui passent à l'ambre, des volets qui s'ouvrent, de la fumée, des gens; un quartier qui se rallume, sans vague de couleur.

**Les trois états d'un quartier.** `Brume` (gris-vert, seulement l'ambre des lanternes), `Éveil` (fenêtres d'esprits rallumées en ambre la nuit, volets ouverts au matin; décor un cran plus clair, saturation 35 % au plus; les ruines de décor restent éteintes jusqu'à la fin, 10), `Habité` (un vivant est revenu: fleurs aux fenêtres, fumée, son de poêle, sons de jour). La Grand-Rue passe aussi en Éveil à 16 veilleuses (A2.6). Les six quartiers (étages): le Terminus, la Grand-Rue, Les Écailles, Les Tilleuls, Les Bains, Le Col.

**Le Murmure.** Chaque esprit a un **bruit** (0 à 2), la somme par quartier est son **murmure** (au départ: Terminus 5, Grand-Rue 4, Écailles 3, Tilleuls 5, Bains 0, Col 0; poids en 04, section 1). À 2 ou moins, un vivant peut dormir dans ce quartier: c'est le seuil d'installation. Un esprit dont la fenêtre est rallumée passe à bruit 0 (qu'il parte ou qu'il reste). Les cinq fenêtres obligatoires et celle d'Aglaé (A4.5) suffisent à mettre chaque quartier à 2 ou moins avant le premier départ (calcul en 04, section 1). Les Bains, à murmure 0 dès le départ, passent en Éveil quand la suite de Gilberte est finie (`combe.ordonnance.bain`). Le murmure du Terminus influence aussi le sommeil du wagon: au début, un esprit vous réveille à 2 h avec une annonce; les **bouchons de cire** fournis par Émile règlent ce détail (voir 08).

**Le jour répare.**
1. **Ruines à démonter** (vides de souvenirs, signalées au « registre foncier » du bureau du chef de gare, que l'on trouve au premier jour): chaque démontage donne ardoises, planches grises, verre, clous, serrures, une fois par ruine. Un esprit n'y tient pas: la ruine est une carrière de matériaux.
2. **Ruines à garder** (lieux d'attache): on ne les démonte pas, on les **relève** en trois étapes (mise hors d'eau, mise en état, aménagement), avec des matériaux récupérés.
3. **Chantiers de jour** (à deux, 3 à 8 minutes chacun): poser une ardoise (l'un tient l'échelle et dit « un peu plus à droite », l'autre pose), tirer un câble, redresser une poutre. Le marteau de fabrication du cahier est le même outil.
4. **Les retours** (règle unique, détail en 04, section 3): un vivant venu de Pied-de-Combe (le hameau en contrebas où ont fini la plupart des 31 familles qui ont quitté la combe) monte au village voir « qui a rallumé » au crépuscule qui suit un fait d'étape de sa suite, toujours antérieur à l'étape où on a besoin de lui. Il s'installe pour de bon quand le murmure de son quartier est à 2 ou moins.

**La nuit apaise.** Chaque suite dénouée (4 et 5 en particulier) se clôt par un geste à deux: on rallume la fenêtre de l'esprit à l'allumoir (appui commun, règle en 04 section 0); le quartier se découvre changé au matin suivant (volets, fumée, lumière aux fenêtres), jamais par une vague qui part de l'esprit.

**La crémaillère.** Un funiculaire à crémaillère des ardoisiers (voir 03) relie le Terminus aux Écailles puis aux Tilleuls; le **remettre en état est un chantier de jour de 15 minutes**, utile mais jamais obligatoire.

**Touches.** Espace (démonter, poser), B (déco); le carnet (C) a un onglet « Village » (état de chaque quartier, murmure, vivants).

**Durée.** Étalée sur tout le jeu.

**Progression.** Acte 1: tout en Brume. Acte 2: Grand-Rue Éveil (16 veilleuses, A2.6). Acte 4: Terminus Éveil (`la-lecture`). Actes 3 et 4: chaque suite amène ses vivants, qui s'installent dès que leur quartier est à 2 ou moins. Acte 5: les vivants des suites pas encore jouées montent un par matin après le premier départ (05 A5.6). Après: les saisons changent les décors (neige, fleurs), les vivants ouvrent des comptoirs (8.4).

**Récompenses.** Commerces qui rouvrent (8.4), logement agrandi, crémaillère, séries de meubles de montagne, collection trophée.

**Tendre et drôle.** Quand un vivant s'installe, **l'esprit voisin soupire de joie et se tait**: le murmure baisse de lui-même. Les vivants sont de bonne foi: « Je ne sens rien... Mais le poêle tire mieux. »

**Briques de données.** `quartier` (états, palette par état, murmure, conditions de passage), `ruine` (état, étapes, matériaux, `garder: bool`), `retour` (vivant, `fait_de_premiere_visite`, quartier, scène d'arrivée), `chantier` (étapes à deux), `fenetre_esprit` (esprit, position, état `vert_d_eau` ou `ambre`), qui tient lieu de billet dans les données.

---

## 8. Les quatre mini-jeux des fêtes (règles chiffrées)

Les fêtes sont décrites en 08 §5. Leurs mini-jeux ne sont jamais obligatoires à deux: seul, on les joue plus lentement; à deux, ils vont plus vite et rapportent davantage (règle « plus rapide à deux », section 0). Aide au barème de la section 0. Chacun a un moment d'échange marqué, où la bulle « Échanger » se rallume.

**8.1 « Appel et réponse » (Réveil du lac, nuit, ponton, environ 5 minutes).**
1. Le lac montre un motif de halos sur quatre points de l'eau (gauche, milieu gauche, milieu droit, droite), visible seulement à la Veilleuse. Cinq manches: 3, 4, 5, 6 puis 7 lumières.
2. Le porteur de la Veilleuse refait le motif en levant la lumière vers les quatre points, une touche par point (Q, S, D, F), au rythme qu'il a vu; ses levers ne sont pas jugés.
3. Le porteur du Cornet entend une note par lever et rejoue la suite au Cornet sur Q, S, D, F, une note par touche, en rythme: chaque note à 0,4 s au plus de la cadence (fenêtre partagée: 0,5 s puis 0,6 s avec l'aide).
4. Juste: le lac répond d'un halo, manche suivante. Faux (même si l'erreur vient du motif mal refait): le lac se tait, on rejoue la manche, rien de perdu. Échange marqué après la troisième manche.
5. Seul: le lac joue lui-même ses notes, deux fois plus lentement, et le joueur les rejoue sur Q, S, D, F.

**8.2 Le rondo et la valse d'ouverture (Bal du kiosque, nuit, environ 4 minutes).**
1. Le rondo est le mini-jeu de musique à deux du cahier (rythme à quatre touches): l'un tient Q et S, l'autre D et F, pendant 3 minutes, aux fenêtres du cahier.
2. La baguette d'Amédée, visible à la Veilleuse, donne le tempo; les ralentis s'annoncent au Cornet (« rall... »).
3. La valse d'ouverture (celle que Zita a apprise aux joueurs, ou Félicie à défaut, 06): quatre mesures à trois temps; le porteur de la Veilleuse appuie sur Espace au premier temps, le porteur du Cornet aux deux suivants; un pas manqué fait reprendre la mesure, rien de plus.
4. Échange marqué entre le rondo et la valse. Si la fanfare d'Aubrune est venue, elle ajoute des instruments au son, sans touche de plus.
5. Seul: la Lyre tient la seconde moitié du rondo, et le joueur fait les trois temps de la valse.

**8.3 « La chaîne de flamme » (Nuit des veilleuses, de 20 h 30 à 5 h, toute la pente).**
1. 60 veilleuses du col au quai, une tous les 7,8 m sur 465 m (plan, section 6); au plus 3 ou 4 dans le cadre de jeu de 18 m, le plafond de 20 visibles ensemble ne vaut que pour une caméra de scène large; six braseros, un toutes les dix veilleuses.
2. Le **porte-flamme** (Cornet dans la barre, allumoir en main) prend la flamme au brasero et allume; l'allumoir garde la flamme 40 s (50 s puis 60 s avec l'aide). Le **gardien** (Veilleuse) voit les soupirs et les leurre; le porte-flamme peut abriter, comme à la Grand-Rue (mécanique 2).
3. Nuit de grand vent: les soupirs sont deux fois plus nombreux qu'à la Grand-Rue (8 à 16 par minute).
4. À chaque brasero, l'échange est proposé (c'est la tradition, Barthélemy le rappelle), jamais imposé. À 5 h, Barthélemy fait allumer celle du col, quel que soit le compte; pas d'échec, paliers de lumière à 20, 40 et 60.
5. Seul: on porte la flamme sans gardien, sans leurre ni avertissement; la chaîne avance moins loin.

**8.4 « La chasse aux bruits » (Grand silence, de 3 h à 4 h, la combe entière).**
1. Pendant le mini-jeu, l'horloge suit son heure propre: 6 minutes réelles pour l'heure de 3 h à 4 h.
2. Neuf sources de bruit: le porteur du Cornet a une flèche vers la plus proche; le porteur de la Veilleuse voit la source (certaines sont des esprits: le rire d'enfant est Titouan, le pas de bois Théophile qui fait sa ronde).
3. Calmer: Espace, la source pour cible, à moins de 2 m (bulle « Calmer »): un geste nommé (couvrir d'un linge, poser un coussin, souffler sur une flamme), sans objet à apporter. On marche à demi-vitesse, la course est coupée.
4. Pas de fenêtre de temps, donc rien à régler; pas d'échec: à 4 h, chaque source calmée ajoute un vrai silence à la scène de clôture. Échange marqué à 3 h 30.
5. Seul: les sources qui sont des objets (marmite, fil, lit, volet) se trouvent à l'œil, parce qu'elles tremblent, et se calment seul; les sources qui sont des esprits attendent les deux joueurs.

---

## Tableau de synthèse

| # | Mécanique | Rang | Ce qu'elle change | Mini-jeu? | Dépend de |
|---|---|---|---|---|---|
| 1 | Veilleuse et Cornet | sûre | la perception, la parole entre joueurs | non | rien |
| 2 | Veilleuses de la Grand-Rue | sûre | une rue qui s'allume, tension douce | oui | 1 |
| 3 | Cache-cache à deux oreilles | assez sûre | ouïe et vue partagées, enfance | oui | 1 |
| 4 | Interprètes | moyenne | le cœur émotionnel | quasi dialogues | 1 |
| 5 | Jour retrouvé | moyenne | l'enquête de trois suites et le tutoriel de l'acte 2 | puzzle doux | 1 |
| 6 | Pièce comme avant | ambitieuse | déco narrative asymétrique | oui, souris | 1, 5 |
| 7 | Village qui se rallume | ambitieuse | la lecture de la progression | non | 1, 5 |

## Ma recommandation: les trois à faire en premier

1. **La Veilleuse et le Cornet (1)**: sans elle, le lieu n'est qu'un village abandonné de plus. À prototyper en une nuit: un esprit (Théophile), deux rôles, un échange.
2. **Les interprètes (4)**: le prototype le plus économique du plaisir (une fiche, trois tours) et la preuve que l'asymétrie est tendre et drôle; elle dit si le public rit et pleure.
3. **Les veilleuses de la Grand-Rue (2)**: elles arrivent dès la première nuit (A1.7), sont l'activité de départ, se testent en une journée et éprouvent la règle de perception en jeu réel (perception passive, 30 m, leurre). Le jour retrouvé (5) vient juste après: trois frises et un tutoriel, à faire tenir debout avant d'écrire leurs fiches.

À écarter en l'état (avec la raison):
- **Un système de demandes quotidiennes par esprit** (un esprit demande un objet par jour): c'est le mécanisme à éviter (cahier 14.2, signalement d'originalité). Remplacé par les affaires, qui sont des histoires et non des commandes.
- **Combattre ou chasser les esprits**: contraire au ton.
- **Un bateau ou un bâtiment à construire pour les esprits** (cahier 14.2): remplacé par la pièce comme avant, qui reconstitue un souvenir existant.
- **Un cycle jour-nuit sans lien** (le jour sert de ménage, la nuit de dialogues): remplacé par « le jour trouve, la nuit comprend »: les objets se ramassent de jour, les témoignages se récoltent de nuit.

## Originalité

On a emprunté un genre (la vie tranquille et l'enquête douce avec des esprits), pas un jeu. Ce qui est à nous: la règle des deux (Veilleuse et Cornet), les canaux de ligne (`parole`, `chuchoté`, `mime`), les interprètes entre un vivant et un esprit, la frise du jour à deux rangs (vu et entendu), le calque de souvenir visible d'un seul joueur, le village qui se rallume par ses états et son murmure, les soupirs qui soufflent les veilleuses, le cache-cache à l'oreille. Aucun jeu n'est nommé ni reproduit dans les textes du jeu; les œuvres comparées, les risques et la signature du lieu sont en 12.
