# La placette de Combe

Statut: plan accepté et posé le 2026-12-30. Dessin: `placette-proposition.svg` (et `.png`), refait par `python3 -I dessiner_placette.py`.

| État | Éléments | Gestes | Plus grand vide, sans compter herbes ni cailloux |
|---|---|---|---|
| avant le lot de décembre (l'état des planches d'ambiance) | 10 | 1 | rayon 12,1 m |
| avant la pose (`b5d77758`) | 51 | 14 | rayon 4,5 m |
| posé | 62 | 19 | rayon 4,1 m, au débouché de l'escalier A: un passage, laissé libre |

Les objets étaient semés un par un; ils sont maintenant réunis en scènes qui se lisent de loin.

1. **Le feu tenu.** Le brasero, ses bûches rapprochées (elles étaient à 13 m), un seul siège récent.
2. **La fontaine.** Deux bancs, le seau, le baquet que la pluie remplit et le panier de linge oublié.
3. **Le dernier marché.** Deux caisses, un tonnelet, l'ardoise des prix effacée. La place de l'étal (43 à 45; 150) reste réservée: tous les étals du catalogue appartiennent au lot de Hautefonte.
4. **Les jeux.** La partie de cartes arrêtée autour du tonneau, et la piste de quilles des dimanches, sans quilles ni boules.
5. **La dernière fête.** L'affiche à l'entrée de la rue; une chaise seule au milieu de la place, tournée vers le kiosque (au nord, plus haut): l'affiche demande d'apporter la sienne. La table du bal ne bouge pas.

Aucune lumière ajoutée, rien devant une porte, rien de plein à moins de 0,75 m de l'axe d'un passage. Uniquement des modèles du catalogue.

**Qui tient le feu.** Émile met la bûche sans savoir pour qui, Barthélemy veille la braise, aucun ne sait que l'autre vient: scène à deux proposée dans `05-suite-principale.md`, après A1.7.

**Trouvailles et nuit.** La règle est dans `donnees-src/lieux/combe-veilleuse/README.md`: une trouvaille de nuit se pose à moins de 5 m d'une flamme allumée; branches et cailloux restent de jour.

Contrôle à proposer à l'équipe des portes, sans nouvelle donnée hors du plan: un nom de règle `trouvaille-de-nuit`; pour chaque meuble cité par une étape de nuit et portant une brique `harvest` ou `pickup`, chercher à moins de 5 m un meuble dont le modèle a une lumière; sinon, alerte. Aucune étape de Combe n'est encore en données: la règle n'aurait rien à dire aujourd'hui.

## Modèles demandés

| Modèle | Forme et taille | Matériau | Budget | Où |
|---|---|---|---|---|
| veilleuse éteinte (`street-lantern-dead`) | la silhouette du réverbère actuel, même pied: 0,60 x 0,44 x 3,28 m | verre terni `#727B6E`, mèche noire, suie sous le chapeau; aucun matériau `flamme`, aucun champ de lumière | 300 triangles | les 12 poteaux de la Grand-Rue; fiche complète dans `ambiance.md`, section 9 |
| veilleuse en niche, éteinte et allumée | petite lampe à huile dans une niche de pierre à poser contre un mur: 0,45 x 0,25 x 0,60 m, bas à 1,3 m; un surnom gravé dessous (illisible à la caméra) | pierre, laiton terni; éteinte: verre ordinaire, sans `flamme`; allumée: même forme, avec flamme | 200 triangles chacune | les 12 veilleuses impaires, entre deux ouvertures des façades; places à fixer une fois les maisons livrées |
| étal renversé | tréteaux et plateau couchés, toile grise déchirée: 2 x 1 m, 0,9 m de haut | bois gris, toile sans couleur vive | 400 triangles | place réservée (43 à 45; 150) |
| feuilles mortes | deux tas plats de 1 x 1 m, 0,1 m de haut, non solides | brun mouillé | 80 triangles | au pied des murs et du tilleul |

La charrette à bras sans roue est déjà en préparation; elle irait bien une seconde fois vers (36; 164).
