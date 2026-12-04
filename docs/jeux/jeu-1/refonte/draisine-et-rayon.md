# Course de draisine et rayon tournant (plan de fin d'Aubrune, point 3.7)

Statut: règle proposée et appliquée par le dev gameplay 3D (senior), 2026-12-04. Rien n'était écrit avant: le cahier (section des activités d'Aubrune) dit seulement « course de draisine sur la voie, à deux en pompant en alternance, ou seul contre le chrono », et la suite « Les lettres en retard » promet « course et raccourci ». Le seul contre le chrono est écarté: le jeu n'a pas de mode solo (manuel du studio) et la draisine n'avance qu'à deux.

## 1. Course de draisine

**En une phrase (affichée à bord):** « Pompez chacun votre tour, au rythme du balancier: touchez le portail du tunnel et revenez à la halte avant le temps d'Émile. »

**Règle**

1. À bord tous les deux, draisine arrêtée à la halte, la touche Entrée (ou le bouton de l'indicateur) prépare la course: la draisine se tourne vers le tunnel, le chrono attend.
2. Le chrono part quand la draisine s'ébranle (premier coup de balancier qui compte). On ne peut donc pas voler le départ, et il n'y a pas de compte à rebours à attendre.
3. Il faut passer à moins de 5 m du portail du tunnel (la butée y freine d'elle-même), puis repasser à la halte: le chrono s'arrête en la franchissant, pas besoin de s'y arrêter.
4. Le temps est comparé au **temps d'Émile** (le temps à battre, 1 min 02) et au **record du duo**, gardé dans la mémoire de la partie (sauvegardé, montré à bord).
5. Abandon sans rien perdre: quelqu'un descend, un train arrive (la draisine est rangée d'office), ou 3 minutes passent. Entrée avant le départ annule la course préparée.
6. La première fois que le duo bat le temps d'Émile, un fait est retenu (`aubrune.draisine.temps-d-emile`) que les dialogues pourront lire; rien d'autre (aucun argent: l'économie d'Aubrune n'est pas touchée).

**Pourquoi le record porte le nom d'Émile** (vérifié dans l'histoire, 2026-12-04): Émile Lacombe, ancien chef de halte, oncle de Firmin, est parti à pied (ordre de la Compagnie, 1987) et sa cachette est au fond du tunnel (acte 3); la draisine est la sienne, et inspecter la ligne morte jusqu'au portail était sa ronde. Son temps est écrit à la craie sur une planche de la remise, que Firmin garde: rien n'y dit s'il est vivant, donc rien n'est révélé trop tôt. Firmin en parle: `firmin-record-draisine` avant la première victoire (dès la grille ouverte, `aubrune.verrou.v8`), puis `firmin-record-battu` une fois le fait `aubrune.draisine.temps-d-emile` retenu. Il est le seul qui connaisse la craie et la voie; Marthe n'a aucun lien avec la draisine.

**Valeurs** (fiche `donnees/lieux/aubrune/courses/course-du-portail.json`; communes dans `src/simulation/courses/reglages.ts`)

| Valeur | Chiffre | Pourquoi |
|---|---|---|
| Parcours | halte (214 m) au portail (380 m) et retour: 332 m | on part et on revient là où l'on monte et où la draisine se range; le passage à niveau de l'Église est traversé deux fois |
| Temps à battre | 62 s | mesuré en simulation (`tests/course-draisine.test.ts`): au battement parfait 52,4 s; un coup sur trois en retard de 0,3 s, 60,0 s; un coup sur deux, 68,4 s; coups lents (0,8 s), 2 min 10; à l'unisson la draisine ne part pas. Le temps d'Émile demande donc un rythme presque tenu; une course ordinaire dure 55 à 90 s |
| Limite | 180 s | au-delà, la course est abandonnée: on se promène |
| Portée d'un point de passage | 5 m (celle des arrêts de la draisine) | la butée du portail arrête la draisine à moins de 5 m |
| Disponible | après « Les lettres en retard » (`aubrune.lettres.fini`) et la grille de la Compagnie ouverte (`aubrune.verrou.v8`, acte 3) | la course vient avec la clé de la draisine et sa première sortie à deux; sans la grille, la voie s'arrête avant le portail |

**Pourquoi ce design**: le rythme compte déjà dans la draisine (brique `pump`: seuls les coups alternés au battement poussent pleinement, deux coups ensemble bloquent le balancier). La course n'ajoute qu'un chrono, un aller-retour et un record: rien de neuf à apprendre, une raison de mieux pomper ensemble. L'aller-retour oblige à gérer l'arrivée en butée et le départ dans l'autre sens, le moment le plus « à deux » de la draisine.

**Réseau et reprise**: l'état de la course (préparée ou en cours, pas de départ, prochain point de passage) vit dans l'état de la draisine, tranche du lieu: il part chez l'invité avec elle et l'interface des deux machines lit le même chrono. La pause (Échap, liaison perdue) arrête les pas, donc le chrono. Reprise d'une sauvegarde: chacun est descendu de la draisine, la course est oubliée sans record.

## 2. Rayon tournant des commerces

**Règle**: chaque commerce a un petit rayon (« rayon du jour ») de quelques articles tirés chaque jour dans une liste déclarée dans sa fiche (champ `rotating`). Chaque ligne peut se limiter à des saisons et à des jours de la semaine. Le tirage est le même chez l'hôte et chez l'invité (graine de la partie, jour, commerce): d'un jour au suivant la fenêtre avance d'autant d'articles qu'en montre le rayon, donc l'assortiment change chaque jour quand la liste du jour en a plus que le rayon n'en montre. Les articles du jour paraissent en tête de la boutique avec la marque « Du jour ».

**Garde-fous** (contrôlés au chargement, `src/simulation/commerces/validation.ts`)

- Jamais vide: pour chaque saison et chaque jour de la semaine, la liste offre au moins autant d'articles que le rayon en montre.
- Aucun objet d'histoire (`story`), aucun objet que demande une quête sans être vendu au rayon fixe d'un commerce, aucun besoin du jour d'un commerce: rien d'indispensable n'est enfermé dans le hasard.
- Jamais moins cher que le rayon fixe d'un autre commerce, et jamais revendable avec bénéfice (prix au-dessus du meilleur rachat: besoin du jour, amitié, repas). Un ingrédient de recette ou un matériau de plan ne peut y être que s'il se vend déjà au rayon fixe: le coût de la cuisine et de la fabrication ne bouge pas.
- Pas d'article déjà au rayon fixe du même commerce.

**Valeurs d'Aubrune** (un ou deux articles par jour, dans une liste de deux à six; stock de 1 à 3)

| Commerce | Rayon | Articles du jour | Liste | Pourquoi |
|---|---|---|---|---|
| Café de la Halte | Le présentoir du comptoir | 1 | bouquet (printemps, été), confitures (été, automne), lampe de table (automne, hiver), cadre ovale | Colette garnit son comptoir de ce que lui laissent les gens du bourg |
| Cour des Delmas | L'étal de saison | 2 | graines de capucine et de souci (printemps, été), de pensée et de giroflée (automne, hiver), seau, tabouret de ferme | la ferme revend les graines de la saison et ce qu'elle a en trop |
| Épicerie Ferrand | Le panier d'Odette | 2 | ficelle, corbeille à pain, lampe à pétrole (automne, hiver), graines de bleuet et de tournesol (printemps, été) | l'épicière dépanne de tout un peu, la lampe quand les jours raccourcissent |
| Forge Cazals | L'établi de Mado | 1 | marteau, balai | ce qui passe par la forge pour un manche ou une virole |
| Fournil Pradel | La planche du fournil | 1 | farine, confitures (été, automne), boîtes à provisions | ce qui va avec le pain |
| Menuiserie Cornu | Les chutes de Basile | 2 | patère, boîtes à provisions, panier à linge, seau | petits ouvrages faits avec les chutes |
| Mercerie Mérigot | La vitrine de Solange | 2 | bobine de fil, cadre ovale, cadre paysage (printemps, été), lampe de table (automne, hiver) | la vitrine change avec la lumière de la saison |

**Pourquoi**: le rayon donne une raison de repasser sans rien imposer: rien n'y est indispensable, tout est déjà dans le monde. **Limite franche**: le catalogue d'Aubrune n'a pas d'objet propre au rayon; les articles sont pris ailleurs, un peu plus chers. Un vrai attrait viendra d'objets de saison propres au rayon (une couronne de houx, un pot de miel), à demander au game-designer et à l'artiste 3D: ajoutés à la liste, sans code.
