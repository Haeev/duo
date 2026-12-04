# Revue visuelle d'Aubrune, 4 décembre 2026 (point 4.7)

Directeur artistique. Rendu réel du jeu par l'Atelier (`pnpm atelier voir|planche`), acte 4, jour 1 de printemps, caméra du jeu (18 m) puis 28 m, 8 m et plan de dessus; 10 h, 18 h et 21 h. Référence: bible artistique 0.2 et manuel (bon endroit, bon sens, bonne taille, rien qui flotte). Images: `captures/revue-visuelle-2026-12-04/` (numéros entre crochets).

## Notes (barème du client: 9 pour publier sans reprise)

| Zone | Note | Ce qui tire vers le bas |
|---|---|---|
| Halte et quai | 8 | embranchement de la remise en X [09] |
| Place | 6,5 | trois pavages qui se coupent net, grand vide, fleurs géantes [08] |
| Grand-Route (forge, café, épicerie, école) | 7 | jardins de la Rive nus [01], foyer en aplat [10]; façades et nuit au niveau [12] |
| Moulin et bief | 7 | berges en escalier [04] |
| Berge, rivière, gué | 6,5 | gué [02] |
| Étang de la Côte | 6 | berge en marches de grille [03] |
| Maison du garde et jardin | 7,5 | rien de grave dehors |
| Carrefour ouest | 6,5 | jardin des cheminots sans ordre, poteau en fantôme [11] |
| Intérieurs: café 8, mercerie 7,5, école 7,5, forge-étage 7, maison rdc 7, épicerie 7, pension 6,5, forge 6,5, moulin-étage 6, moulin 6, maison-étage 4 | 6,7 | ombres fantômes [05][06], pièces creuses, fond noir autour [14] |
| Personnages et gestes | 8,5 | rien de nouveau |
| Lumière (18 h, 21 h, fenêtres) | 8 | ombres fantômes en intérieur |
| **Ensemble** | **7,0** | ni 9 ni publiable « tel quel » au barème du client; 8,5 atteignable avec les cinq premières corrections |

## Défauts (gravité: A saute aux yeux, B se voit de près, C détail)

| # | Lieu, coordonnées, objet | Image | Gr. | Correction | Métier |
|---|---|---|---|---|---|
| 1 | Intérieurs maison-etage, moulin-etage, maison-rdc à 21 h: grandes ombres portées au sol sans objet qui les porte (projeteurs du dehors ou lumière du soleil dans la pièce) | [05][06] | A | exclure du calcul d'ombre tout ce qui n'est pas dans l'intérieur; pas d'ombre solaire après le coucher | tech-artist |
| 2 | Jardins de la Rive, zone `jardins-de-la-rive` (250-270, 112-125): deux rectangles de terre nue, la moitié du cadre devant le café | [01][15] | A | rangs plantés (décor non récoltable), bordure en planches, clôture basse, cabane et épouvantail; en gris, détacher piste, terrasse et terre | level-designer, artiste 3D |
| 3 | Gué `gue` (182.5, 130-135): plancher à fleur d'eau, deux buissons poussent sur les planches, pavés de la route qui débordent en L sur le tablier, berges coupées net | [02] | A | gué en pierres plates dans un courant peu profond (ou chaussée submersible), sans végétation dessus; raccord route en rampe de terre | level-designer, tech-artist (génération des sols) |
| 4 | Berges en marches d'escalier: étang (236, 40), bief et rivière près du moulin (130-150, 125-135); signalé le 11 nov., toujours là | [03][04] | A | tracés de berge lissés (courbe par-dessus la grille), garder l'eau en grille si besoin | tech-artist |
| 5 | Place (198-215, 110-125): trois appareils de pavés qui se rencontrent en arêtes droites, parterre de terre sans bordure, fleurs blanches de la taille d'un enfant | [08] | B | un seul pavage avec un caniveau ou une bordure entre rue et place; parterre bordé de pierres; fleurs ramenées à 40 cm; un tilleul ou une fontaine pour habiter le vide | level-designer, artiste 3D |
| 6 | Fondu des bâtiments (forge 263-270, 100-106; épicerie; moulin): fantôme gris où les hachures d'ombre restent dessinées par-dessus le toit transparent (à confirmer en jeu: l'Atelier fond le bâtiment le plus proche du point visé) | [07] | B | masquer les hachures et l'ombre du bâtiment fondu; fondu par coupe des murs plutôt que gris translucide | tech-artist |
| 7 | Embranchement de la remise (208-214, 94-98): les rails de la voie de garage traversent la voie principale en X, traverses des deux voies mêlées | [09] | B | vrai aiguillage (lames, cœur, contre-rails), traverses longues communes | artiste 3D, tech-artist |
| 8 | Foyer de la forge (porte 266, 106) de jour et à 18 h: aplat orange en dégradé dans la porte, aucune lueur sur la rue | [10] | B | flaque chaude au sol devant la porte, légère pulsation, deux étincelles | tech-artist |
| 9 | Intérieur du moulin: meules seules au milieu de 49 m², aucun arbre depuis la roue (mur sud), ni trémie; forge: foyer sous un simple tuyau, pas de hotte ni de soufflet | planche moulin, forge | B | arbre de roue qui traverse le mur sud vers un rouet, trémie au-dessus des meules; hotte large et soufflet à la forge | artiste 3D, level-designer |
| 10 | Carrefour ouest, jardin des cheminots (147-154, 101-106): caisse, tonneau d'eau de pluie loin de toute gouttière, cageot, seau épars dans le pré; `panneau-6` (149.4, 106.3) rendu en fantôme | [11] | C | regrouper en un vrai coin de jardin (carré bêché, tonneau sous la gouttière de `cheminot-o`); vérifier que le fondu ne prend pas les poteaux | level-designer, tech-artist |
| 11 | Pièces creuses: maison-etage vide à l'acte 4, pension (centre de 20 m² vide), moulin-etage | planches | C | si voulu (pièce à meubler), le dire par des cartons, un drap sur un meuble; sinon garnir | level-designer |
| 12 | Porte d'entrée sur mur coupé (forge, café, école, mercerie): lue comme une caisse ouverte posée contre le mur | [14] | C | seuil en pierre et chambranle bas, sans bac | artiste 3D |
| 13 | Intérieurs sur fond noir (signalé le 11 nov.) | [14] | C | sol du dehors et soubassement autour de la pièce | tech-artist |

## Les dix corrections qui rapportent le plus (effet sur effort)

1. Ombres fantômes des intérieurs (n° 1): une règle de rendu, tous les intérieurs y gagnent.
2. Gué (n° 3): retirer buissons et planches, quelques pierres; petit effort, défaut qui fait rire.
3. Jardins de la Rive (n° 2): du décor existant à poser, la Grand-Route passe à 8,5.
4. Place (n° 5): pavage unifié et parterre bordé, le cœur du bourg passe à 8.
5. Hachures sur les bâtiments fondus (n° 6): on le voit à chaque pas.
6. Foyer de la forge (n° 8): une lumière, le changement du jour devient visible.
7. Berges lissées (n° 4): effort moyen, mais trois lieux d'un coup (étang, bief, rivière).
8. Embranchement (n° 7): un modèle d'aiguillage, réutilisable à Hautefonte.
9. Moulin et forge lisibles (n° 9): le métier de chaque lieu se lit au premier regard.
10. Jardin des cheminots et poteau (n° 10).

## Au niveau, ne plus toucher

Personnages et les gestes du jour (silhouettes, couleurs vives sur décor terne); façades et toits de la Grand-Route (café, école-mairie); éclairage de nuit du quai, de la Grand-Route et de la place (flaques chaudes, fenêtres allumées) [12][13]; roue du moulin adossée au mur; intérieur du café et de la mercerie; lumière de 18 h (ombres prune hachurées).

Non vérifié: les deux vrais joueurs avec leurs signes distinctifs (les témoins de l'Atelier n'en portent pas), le rendu sur l'UHD du PC, les autres saisons.
