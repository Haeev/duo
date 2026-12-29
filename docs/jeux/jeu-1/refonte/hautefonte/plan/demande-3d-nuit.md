# Demande à l'artiste 3D: deux petits édicules de nuit

Pour la Gare d'Hautefonte, la nuit (relecture PS08). Création du studio, style encre du jeu, teintes de la Compagnie (`Teintes` de `assets-src/decors/`), par script Blender dans la chaîne `mobilier-ville`. Repère: mètres, façade au sud (rotation 0), origine au sol au milieu de l'emprise. Époque de la maquette: un temps sans date, fonte et bois peint, perches de tram, pas de néon.

**Poids** (relevé du 2026-12-29): les décors de la ville tiennent en 2,5 Mio et 6 fichiers; `ville-mobilier.glb` (2 024 044 octets) et `ville-places.glb` (307 580) en laissent 289 816. Mais `ville-places.glb` n'est plus qu'à 2 420 octets de son propre plafond de 310 000 (`POIDS_MAX`): ces deux modèles demandent soit un relèvement de ce plafond, soit un autre fichier. À décider par la maître avant de lancer.

## 1. Kiosque de cocher (`cabman-shelter`)

| | |
| --- | --- |
| Emprise | 3 x 2 cases, plein; 2,8 x 1,9 m au sol, 3,1 m au faîte |
| Triangles | 700 au plus |
| Forme | cabane de bois vert de la Compagnie sur un soubassement de brique bas; toit à deux pans en zinc, petit lanterneau; volet relevé au sud sur un comptoir, deux fenêtres à petits carreaux; un tuyau de poêle à l'est |
| À voir de près | une marmite et des bols sur le comptoir, une ardoise sans texte, une lanterne au-dessus du volet (champ `light`, 5 m, chaude) |
| Place prévue | (179,5; 406), contre-allée du Buffet, volet vers la station de fiacres |
| Pourquoi | les cochers attendent toute la nuit; c'est le seul endroit chaud ouvert quand la brasserie a fermé |
| Ne pas faire | enseigne ou nom d'une maison réelle, copie d'un kiosque existant |

## 2. Vespasienne (`street-urinal`)

| | |
| --- | --- |
| Emprise | 2 x 2 cases, plein; 1,8 x 1,6 m, 2,7 m au toit |
| Triangles | 450 au plus |
| Forme | deux places dos à dos, écrans de fonte ajourés de 0,3 à 1,9 m du sol (on voit les pieds, rien d'autre), quatre montants, toit bombé en zinc, lanterne au sommet (`light`, 4,5 m) |
| À voir de près | frise de roues de la Compagnie en haut des écrans, une affiche unie sur un flanc |
| Place prévue | (199; 419), terre-plein du boulevard, entre la station de fiacres et le chantier |
| Pourquoi | cochers, gardiens et marchands y travaillent la nuit; assez loin des façades pour ne gêner personne |
| Ton | un édicule de rue comme un autre: ni silhouette dedans, ni plaisanterie |

**Livrables**: les deux modèles, leur entrée au manifeste, leur fiche de meuble (`series: "ville"`, `solid: true`), une planche de chacun de jour et à 22 h 30. Les places se posent ensuite dans le plan, avec les contrôles de rue et de voies.
