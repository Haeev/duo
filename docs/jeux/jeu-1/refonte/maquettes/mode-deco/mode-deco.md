# Mode déco: parcours, gestes, refus (maquette 4.1)

Maquette: `mode-deco.html` (états `#entree #survol #saisi #refus-mur #refus-table #inventaire #autre-joueur`, `?nav` pour les lister), captures dans `captures/`, fonds rendus par l'Atelier dans `fonds/` (salle commune, vue `dessus`, 1536x864). Vignettes de l'inventaire et curseurs figurés. Les textes suivent la typographie française (espace insécable avant « : ; ! ? »), tutoiement, aucun tiret long.

## Parcours

1. **Entrée**: `B` dans le logement (ou Espace sur le plan de la maison). La caméra monte au-dessus de la pièce en 600 ms, murs abaissés. Carte d'accueil « Tu peux tout déplacer » (3 gestes), fermée par Entrée ou au premier geste, et plus montrée ensuite (réglage). Pas de grille au sol.
2. **Survol**: le meuble sous la souris prend un liseré clair, un anneau bleu de focus et une étiquette (nom, « + 3 objets posés dessus »). Le curseur devient une main ouverte.
3. **Saisie**: clic sur un meuble. Il se soulève (ombre décalée), suit la souris et s'aimante à 0,5 m. La grille (traits de 0,5 m, trait fort tous les mètres) n'apparaît qu'ici, autour du meuble (rayon de fondu 3 m), et disparaît à la pose. Une flèche sur son bord indique sa façade.
4. **Fantôme**: valide = contour plein, coche, bulle « Ça va ici. Clique pour la poser. ». Refusé = contour en pointillé, hachures, croix, le meuble tremble 360 ms, et la bulle dit la raison et quoi faire. Jamais la couleur seule.
5. **Pose**: clic sur une place valide, rebond et petite poussière (200 ms). Clic sur une place refusée: rien ne se pose, la bulle reste.
6. **Inventaire**: panneau gauche permanent de 232 px (repliable). Une vignette sortie met le meuble au centre de la vue, déjà saisi, fantôme valide (ou refusé avec sa raison). Ranger: clic droit sur un meuble, ou le lâcher sur le panneau (cadre en pointillé laiton « Lâche ici pour ranger »).
7. **À deux**: chaque joueur voit le curseur de l'autre (main violette, jeton losange, prénom). Un meuble tenu par l'autre est verrouillé: contour violet, cadenas, bulle « Sacha tient déjà cette chaise ». Même teinte que son jeton partout, mais forme différente (cercle pour toi, losange pour l'autre).
8. **Sortie**: Retour arrière (ou bouton « Sortir du mode déco »). Meuble en main: Retour arrière le remet où il était, un second appui sort. Rien n'est perdu: un meuble tenu à la sortie revient à sa place.

## Gestes et touches (codes `KeyboardEvent.code`, libellés AZERTY)

| Geste | Souris | Clavier (code) |
|---|---|---|
| Choisir un meuble | survol | Tab, Maj+Tab (`Tab`) |
| Saisir, poser | clic, ou glisser puis lâcher (au-delà de 6 px) | Espace (`Space`) |
| Déplacer | souris | flèches, Z Q S D (`KeyW KeyA KeyS KeyD`): un pas de grille |
| Tourner d'un quart de tour | molette | W et X (`KeyZ`, `KeyX`) |
| Ranger | clic droit, ou lâcher sur le panneau | Suppr (`Delete`) |
| Parcourir l'inventaire | clic sur une vignette, onglets | A et E (`KeyQ`, `KeyE`): meuble précédent, suivant |
| Sortir le meuble choisi | clic, ou glisser hors du panneau | Entrée (`Enter`) |
| Annuler la saisie | | Retour arrière (`Backspace`) |
| Sortir du mode | bouton en haut à droite | Retour arrière (hors saisie) |

Échap reste la pause de Duo et ne ferme rien. Tout est faisable au clavier seul: Tab choisit, Espace saisit, flèches déplacent, W X tournent, Espace pose. Le focus d'un meuble au clavier est le même liseré et le même anneau que le survol.

## Règles de refus (reprises de `donnees-src/pose/`, textes proposés)

Ordre d'affichage: la première règle qui refuse donne la bulle. Chaque texte = raison en gras + conseil.

| Règle (famille, champ) | Titre de la bulle | Conseil |
|---|---|---|
| `support: back` (armoire, coffre, lit, plan de travail, cuisson, miroir) | Contre un mur seulement | Colle l'armoire à un mur, la porte vers la pièce. |
| `support: side` (chevet, toilette) | Un côté contre un mur | Approche-la d'un mur. |
| `support: wall` (mural) | À accrocher au mur | Approche-le d'un mur libre. |
| `support: surface` (objet posé) | À poser sur un meuble | Mets-le sur une table ou un buffet. |
| `near` (chevet près d'un lit) | À côté d'un lit | Approche-la d'un lit. |
| chevauchement (`overlap`) | Ça traverse {meuble} | Pose-la à côté, face à la table. |
| `rooms` (lit, cuisson) / `wrong-room` | Pas dans cette pièce | Le lit va dans la chambre. |
| `max` (un seul poêle) | Il y en a déjà un | Range l'autre d'abord. |
| `door` / dégagement | Devant une porte | Laisse un mètre devant la porte. |
| `blocks-path` | Ça bloque le passage | Laisse de quoi aller de la porte au lit. |
| `wall`, `outside`, `wrong-zone` | Dans un mur / Hors de la maison / Pas à cet endroit | Reste dans la maison ou le jardin. |
| `room-not-ready` | Pièce pas encore restaurée | Finis les travaux ici d'abord. |
| tenu par l'autre | {Prénom} tient déjà cette chaise | Attends que {Prénom} la pose, ou prends un autre meuble. |

Les sièges ne sont jamais refusés pour leur orientation: ils se tournent seuls vers la table touchée (`faces`). Un tapis passe sous les meubles (`rug`). Un objet posé sur un meuble le suit quand on le déplace.

## Accessibilité

Contrastes calculés (`verifier.cjs`): encre sur papier 12,7 à 14:1, clair sur bois 9,1:1, pastille de refus 6,0:1, focus 8,9:1, liseré sur plancher 5,4:1. Cibles de 44 px au moins. Valide, refusé, tenu par l'autre se lisent par la forme (coche, croix, cadenas; plein, pointillé, losange) et par le texte. Animations réduites: pas de soulèvement ni de tremblement, la croix et la bulle suffisent. Taille du texte: tout est en rem, le panneau grandit vers le bas.

## Ce que le code devra exposer

1. Une caméra du dessus du rendu 3D avec murs abaissés (`TopView`), et la projection monde vers écran pour poser les étiquettes et bulles en HTML.
2. Le survol par picking 3D: meuble, objets posés dessus, sa fiche (nom).
3. Le fantôme: position, rotation, emprise à chaque mouvement, et le refus sous forme de donnée: code, objet bloquant, famille concernée (au lieu du seul `PlacementRefusal`).
4. Les règles de support de `familles.json` (`back`, `side`, `near`, `max`, `rooms`) dans `placementRefusal`; aujourd'hui seuls les objets muraux sont contrôlés.
5. La grille 0,5 m dessinée dans le rendu (pas du HTML), visible seulement pendant une saisie, rayon et fondu en configuration.
6. La prise de l'autre joueur par meuble (verrou) et son curseur (position monde, prénom, forme du jeton).
7. L'inventaire: liste par rayon, quantités, événements sortie et rangement, focus clavier, zone de dépôt.
8. Les textes de ce document dans `textes.ts` (ils remplacent `REASON_TEXTS`), et la prise en compte de `data-motion=reduced`.

Écarts avec `interface.md` 5.7: A et E parcourent l'inventaire meuble par meuble (comme le code actuel) plutôt que par rayon; « annuler le dernier geste » et « tout valider » ne sont pas dessinés (chaque pose est déjà définitive); le repli du panneau n’est pas dessiné (C ouvre le carnet, il ne peut pas le replier).
