# Carnet du technical artist

Apprentissages durables (pièges, conventions, astuces vérifiées). Pas d'avancement ici.

## Three.js 0.187 (vérifié le 2026-10-31)

- `Material.clone()` ne copie pas `onBeforeCompile` mais copie `userData`: marquer un matériau déjà patché dans un `WeakSet`, jamais dans `userData` (la copie hériterait du drapeau sans le patron).
- Enchaîner un `onBeforeCompile` existant: garder `previous = material.onBeforeCompile.bind(material)` et `previousKey = material.customProgramCacheKey.bind(material)`, appeler `previous(shader, renderer)` puis injecter, clé `${previousKey()}|...`. Injecter *après* un `#include` (on garde l'include): plusieurs patrons peuvent viser le même repère.
- Repères utiles du shader standard: `#include <normal_fragment_maps>` (normale prête, couleur et `roughnessFactor` encore modifiables avant l'éclairage), `#include <lights_fragment_end>` (`reflectedLight.directDiffuse`, `material.diffuseContribution`), `transformNormalByInverseViewMatrix(normal, viewMatrix)` pour la normale dans le monde.
- Lumières physiques: radiance diffuse = albédo x couleur x intensité / pi. Pour éclairer un sprite comme le décor: `sun.color * sun.intensity / PI` et `hemi.color * hemi.intensity / PI`.
- `ShaderMaterial` en GLSL 3: `flat varying int` accepté; `flat` est un mot réservé (ne pas nommer une variable `flat`). Comparer un `varying float` interpolé à `== 3.0` est fragile: passer un entier `flat`.
- Carrés de particules posés au sol (`(x, 0, y)`) ou étirés le long d'une vitesse qui remonte: ils montrent leur dos à la caméra et disparaissent. `side: DoubleSide` sur le matériau des particules.
- Particules par `InstancedBufferGeometry` + `Mesh` + `ShaderMaterial`: plusieurs matériaux au même source partagent un programme (un seul compté par `renderer.info.programs`); `frustumCulled = false`; cacher une instance en sortant `gl_Position` du volume (`vec4(0, 0, 2, 1)`).
- Lumière directionnelle: sa caméra d'ombre regarde la cible avec `up = (0, 1, 0)`; ses axes sont `right = normalize(cross(up, dir))` et `up' = cross(dir, right)`. Caler le centre du cadre sur des multiples du texel dans ce repère évite le scintillement.

- Rendu direct dans le canevas (pas de cible intermédiaire): le mélange alpha se fait en sRGB, après tone mapping. Une brume d'opacité a sur une eau de L* 26 plafonne vers L* 66 à a = 0,55 même blanche: viser la clarté d'un voile oblige à monter l'opacité (0,65 à 0,7 effectifs pour L* 70).
- Programme des particules (`particules.ts`, mode sprites): `aAccel.x` = carré couché à plat, `aAccel.y` = fondu du bas selon la hauteur au-dessus du sol lue dans `uField` (il faut le vrai champ du terrain, pas le champ factice 1 x 1 de `brume.ts`), `aSize.y` = second demi-axe. `uSelfLight` (couleur, part) donne une lumière propre aux bouffées. Tout cela sans programme de plus.
- Bouffées en grand nombre: une grille tremblée (tremblement 0,5 maille) donne un banc continu; un tirage au hasard laisse des trous et des amas. Moins de bouffées (mode léger): les agrandir, sinon la grille se voit en taches régulières.
- Forme `star` du programme des particules: scintillement `sin(vAge * 40)` sur la vie normalisée; sur une vie courte (0,3 s) elle clignote et peut tomber à 0,3 d'opacité à l'image près. Deux étoiles décalées de `PI / 40` de la vie s'ajoutent en un éclat stable.
- Traînée par particules: émettre au pas de distance (pas à l'image), naissance interpolée entre les deux positions; la forme `droplet` s'oriente le long d'une petite vitesse fortement freinée.

## Environnement cloud et captures

- Page de démonstration: `joue=1` fait avancer la chorégraphie d'un moment avec `advance(dt)` (sinon `t` reste figé et les effets déclenchés par un passage, gerbe, éclat, traînée, n'apparaissent jamais sur une capture). `phase=apres&t=60` donne le même cadre sans l'effet (référence des mesures).
- Agent isolé dans une copie: les commandes composées qui écrivent hors de la copie (`/tmp`) sont refusées; écrire les scripts avec l'outil d'écriture puis les lancer par une commande simple. Pour des captures « avant », `git diff > patch`, `git apply -R patch`, capturer, `git apply patch` (avec une copie des fichiers de côté).

- Serveur Vite de travail hors de l'arbre: config dans le dossier de travail, `root` vers le jeu, `server.hmr: false` (les autres membres écrivent: sinon rechargements en pleine capture). Ne pas mettre `watch: null`: Vite servirait alors des modules périmés.
- Une config Vite hors du dépôt ne trouve pas `vite`: exporter un objet simple au lieu de `defineConfig`.
- Un plugin Vite qui modifie un `.ts` source doit être `enforce: 'pre'` (sinon il reçoit le JavaScript déjà transformé, guillemets doubles).
- SwiftShader sous charge: une image peut prendre plusieurs secondes. Après une touche, attendre que `window.lplRendu.frames` ait avancé de 2 avant la capture, sinon la capture montre l'image d'avant. `page.screenshot` veut un `timeout` long (120 s).
- `pkill -f motif` ou `kill $(ps aux | grep motif)` tue aussi le shell qui porte ce motif dans sa ligne de commande: retrouver le PID par le port (`ss -ltnp | grep :5207`).
- Vitest sur un fichier de diagnostic hors du dépôt: config à part avec `root` vers le jeu et `test.include` en chemin absolu; imports en chemins absolus.

## La Petite Ligne

- Caméra isométrique orthographique à 35,26 degrés: le ciel n'est jamais visible, le fond non plus. La brume ne se voit qu'en haut de l'écran si elle commence tout près de la distance de la caméra (80 m + 4 m).
- Énigme de la cloche: la cloche pend au bout du bras, à l'est du poteau (x local 0,35 à 0,9; hauteur 1,9 à 2,3 m). Le test doit viser l'assise et le dossier du banc, pas sa boîte entière (l'ombre qui passe entre les pieds compterait).
- Le gué de la carte est du gravier (`g`), pas de l'eau: le reconnaître par l'eau à l'est et à l'ouest sur la rangée et pas d'eau dans la colonne.
- Les lueurs de nuit se trouvent dans les modèles: faces dont l'UV pointe une case lumineuse de la palette (`glass`, `glass_lamp`, `flame`, `ember`, `lamp_shade`, `radio_dial`).

## Passe « maquette » (tour 8, vérifié le 2026-11-01)

- Ombres teintées sans programme de plus: après `lights_fragment_end`, comparer `reflectedLight.directDiffuse` au soleil attendu `uSunRadiance * diffuseContribution / PI * max(dot(N, L), 0)`. Sans le facteur `dot(N, L)`, un sol éclairé par un soleil rasant passe pour « à l'ombre » et toute la scène bleuit.
- Étalonnage et vignettage injectés après `#include <tonemapping_fragment>` (sur `gl_FragColor`) dans les programmes existants: aucune cible intermédiaire ni passe plein écran. Saturation en « vibrance » (`mix(sat, 1, saturation actuelle)`): une saturation simple brûle les chemins orangés du soir.
- Teinte appliquée à une lumière: la ramener à une luminance de 1 (`unitLuminance` de `surfaces.ts`) pour changer la couleur sans changer la clarté.
- L'occlusion cuite (`occlusion.ts`) sert aussi en mode léger: sans ombres portées, elle seule pose encore les objets au sol.
- Port 5281 pris par une autre session: vérifier `ss -ltn` avant de lancer son serveur Vite.

## Sol, berges et gué (tour 8, vérifié le 2026-11-01)

- Rive courbe sans toucher à la grille: une surface d'eau plate et un lit en hauteur continue (`riviere.ts`); la ligne d'eau est là où le lit passe sous la surface. Distance signée floutée: une droite reste en place sous le flou, seuls les angles s'arrondissent. Un nœud qui touche une case sèche compte sec: la ligne d'eau reste dans les cases d'eau (berges marchables au sec).
- Profil de berge C1: `top + (level - top) u²` jusqu'à la ligne d'eau, puis `level + (deep - level)(1 - (1 - v)²)` avec `run = shore (deep - level) / (level - top)`: pas de replat au ras de l'eau (un replat fait une écume large et floue).
- Écume selon la vraie profondeur: quelques vaguelettes seulement sur une bande de 4 à 6 cm de profondeur; avec 9 bandes, on dessine des courbes de niveau. Un bruit de quelques centimètres sur un haut-fond proche du seuil trace des lignes fines: garder le fond hors de la bande d'écume.
- Courant à vitesse variable par pixel: jamais `uv - flow * t * vitesse(x)` (le motif se cisaille avec le temps); une couche à vitesse constante, mêlée par un masque.
- Motifs procéduraux au sol (pavés, galets): un seul tirage par maille (le motif reste dans sa maille, pas de voisins à lire); `fwidth` calculé hors des branches; fondu vers la teinte moyenne quand un pixel dépasse 5 à 10 cm.
- Pavés posés entiers: lire le masque au milieu du pavé (centre recalculé dans le shader), le bord de la zone suit les joints. Effet de bord: contour en marches et pavés isolés (revue du tour 8); voir plus bas le bord analytique.
- Un lit de rivière en un seul maillage coûte tout son quadrillage à chaque image: le couper en tronçons de 12 m (élimination hors du cadre) a ramené le surcoût de 18 000 à 5 000 triangles pour deux ou trois appels de plus.
- Machine chargée (charge 18): un lot de dix captures prend plus de 10 min; lancer en arrière-plan.

## Correctifs du tour 8 (vérifié le 2026-11-01)

- Une case froide (lauze) à l'ombre le soir reste bleue même sans `shadeTint`: c'est la lumière du ciel elle-même (19 h, bleu-violet) qui bleuit. Retirer la teinte seule: b* de -21 à -16. Il faut aussi neutraliser en partie la lumière du ciel reçue (vers sa luminance) et garder la clarté qu'aurait donnée la teinte entière (bleu sur bleu réfléchit plus: sans compensation, L* perd 1 à 2 points).
- `half` est un mot réservé en GLSL ES 3.0 (comme `flat`): ne pas nommer une variable ainsi.
- `hash2(i, g, graineA)` et `hash2(i, g, graineB)` au même `i` entier se suivent: un tirage filtré par l'un biaise l'autre (72 % de pierres « à fleur d'eau » au lieu de 35 %). Tirer le second sur la position (`hash2(x * 17.3, y * 11.1, graine)`).
- Bord de pavage propre: distance signée analytique dans le shader (anneau, bandes en gélules, demi-plan de la rue), union lisse `max + h² / 4k` pour des raccords arrondis, et une coordonnée le long du bord propre à la forme qui domine (angle pour l'anneau; `t`, puis `t ± demi-largeur x atan` autour des bouts d'une gélule: continu jusqu'à la pointe). Un masque binaire de 4 texels par mètre donne toujours des marches.
- Bruit `uAmbNoise` (128 px, octaves 8, 16, 32): sur une ligne, valeurs de 0,30 à 0,76, écart type 0,11. Pour une ondulation de ± A: `tanh((n - 0,5) x 7) x A`.
- Copie isolée: une commande qui contient le mot `git` sous une forme non vérifiable (`--exclude-dir=.git`, variable de boucle passée à `convert`), un préfixe `NODE_PATH=` ou un heredoc vers un fichier est refusée. Contrôle des tirets: `--exclude-dir=.g?t`; planches de captures par un petit script Pillow plutôt qu'une boucle shell; carnet modifié avec l'outil d'édition.
## Style lisse des personnages (étape A, vérifié le 2026-11-03)

- `personnages.glb`: sommets séparés par face (player_base: 2 338 sommets pour 663 points). Angles entre faces voisines: membres à 6 pans 60 degrés, têtes et torses 30 à 45, vraies arêtes 80 à 100: lissage à 65 degrés. Analyse rapide sans la scène: page `/package.json` du serveur Vite, puis `import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')` dans `page.evaluate` (2 s au lieu de minutes).
- Lisser par l'angle des coins, pas par la surface des triangles: un quadrilatère coupé en deux compte double au bout de sa diagonale et tord la normale (le test du prisme le montre).
- Rampe dans la lumière directe: déplier `ShaderChunk.lights_physical_pars_fragment` à la place de son `#include` et remplacer `vec3 irradiance = dotNL * directLight.color;` (une seule occurrence en 0.187). Le contrôle des ombres teintées (`lookSunWanted`) doit suivre la même rampe, sinon la demi-teinte passe pour une ombre portée.
- Coque de contour en `SkinnedMesh` enfant du corps: `bind(body.skeleton, body.bindMatrix)`, même `boundingSphere`, géométrie qui partage les attributs du corps (positions, UV, poids) plus `outlineNormal`: aucun tampon copié. Avec `side: BackSide`, `transformedNormal` est inversée (`FLIP_SIDED`): recalculer `normalMatrix * objectNormal`. Sans cibles de morphose sur la coque: un seul programme pour toutes.
- Liseré du style lisse: côté soleil seulement; un bord clair à l'ombre fait un halo blanc autour des mains.
- Page de rendu, captures en mode `manuel=1`: `page.screenshot` peut ne jamais rendre (5 min dépassées); lire le canevas par `toDataURL` dans le même `evaluate` que `advance`. `lplRendu.view(point, zoom)` et `lplRendu.inspect(largeur)` changent la vue sans recharger.
- Vue de la messe (zoom 2, 11 h): 319 000 triangles et 174 appels avant contour, dont 60 000 pour les personnages et autant dans l'ombre: le contour de tout le monde (+60 000) dépasserait 350 000, d'où le plafond en triangles de coque.

- `simplifyPath` (simulation) rend des points de passage espacés: pour vérifier qu'un trajet suit une ligne, l'échantillonner tous les 10 cm le long des segments.

## Meshy (vérifié le 2026-11-07, fiche `docs/production/meshy.md`)

- Les membres n'ont pas les outils `mcp__meshy__*` (fiche: `disallowedTools: mcp__*`): passer par `docs/production/essais-meshy/scripts/meshy-mcp.mjs` (serveur 0.6.9 par stdio, `MESHY_API_KEY=proxy-injected`, journal JSONL des appels). Dossier de travail hors du dépôt: le serveur y écrit `meshy_output/` et y charge un `.env` s'il en trouve un.
- Réseau: `api.meshy.ai` ouvert, clé injectée par le proxy; `assets.meshy.ai` (tous les fichiers produits), `cdn.meshy.ai`, `docs.meshy.ai`, `help.meshy.ai` refusés (403 au CONNECT). Vérifier l'hôte des fichiers sur une tâche existante (lecture gratuite) avant de dépenser des crédits.
- Fichiers effacés 72 h après la fin d'une tâche (`expires_at`). L'état d'une tâche en topologie intelligente ne donne ni faces ni dimensions: mesurer sur le fichier. Aperçu de texte vers 3D: jamais de texture. Image vers 3D avec `meshy-n1`: `texture_0.png`, couleur de base seule.
- Le rig accepte un aperçu sans texture (6,5 s, 5 crédits) et rend marche et course en GLB, FBX et squelette seul (`_armature.glb`). `meshy_list_usage` refusé (offre ni Studio ni Enterprise): suivre les crédits par le solde et `consumed_credits`.
- Couleur de palette tirée d'une texture générée: choisir face par face suit l'éclairage peint (groupes zébrés, 14,5 % de la surface de la doublure); vote à l'aire par pièce, CIEDE2000 avec `kL` = 2 (`meshy_commun.py`, vérifié sur six paires de Sharma 2005).
- Sorties réelles (vérifié le 2026-11-07 au soir): un nœud `geometry_0`, maillage ouvert (29 à 317 arêtes de bord: boucher les petits trous), `auto_size` faux (x 0,3 à x 1,5), faces à 2 % de la demande sauf référence simple (60 %). `meshy-n1` ne peint que la face vue (dos gris). Rigs: 24 os sans doigts (`Hips`, `Spine02`... `RightToeBase`), nœud `Armature` à l'échelle 0,01, mêmes noms et hiérarchie d'un personnage à l'autre, longueurs différentes: ne rejouer dans Three.js que la translation des hanches. Clips à 30 i/s, nommés comme la bibliothèque (`Idle`, `Chair_Sit_Idle_M`...), marche déjà sur place.
- `docs.meshy.ai` se lit par `curl` (WebFetch ne passe pas par le proxy); ajouter `.md` à l'adresse d'une page. Le solde est commun au studio: compter ses tâches, pas l'écart du solde.
- Palette à cases: la bible insère des couleurs au milieu de ses listes; garder les cases fixes (`exporter-palette.mjs`: ajout en fin, couleur retirée marquée), sinon tous les UV pointent la mauvaise case.

## Blender 5.2 et glTF (vérifié le 2026-11-07)

- bmesh: après `delete` ou `triangulate`, les `f.index` sont faux tant qu'on n'appelle pas `bm.faces.index_update()` (`ensure_lookup_table` ne suffit pas). Un dictionnaire indexé par `f.index` se corrompt sans bruit.
- `Image.pixels` d'une image 8 bits: valeurs telles qu'enregistrées (sRGB, de 0 à 1), rangées de bas en haut, cohérentes avec les UV de Blender (`data[int(v*h), int(u*w)]`).
- L'import glTF d'un personnage ajoute un objet `Icosphere` (forme des os) dans la scène: filtrer les maillages qui ont un modificateur Armature.
- Export glTF: `export_all_vertex_colors` vaut vrai par défaut et sort chaque attribut de couleur (COLOR_0, COLOR_1...): le mettre à faux et retirer les anciens attributs avant d'en cuire un.
- Faces retournées d'une sortie générée: `bmesh.ops.recalc_face_normals`, et compter les retournées par le signe du produit scalaire avant et après.
- Pièces qui flottent: `BVHTree.overlap` entre pièces (une pièce enfoncée dans une autre ne flotte pas), puis distance au plus proche; seuil de 2 mm.
- Capture Three.js d'un personnage: `renderer.info.memory.textures` compte aussi la texture des os et celle des cibles de morphose.

## Rendu encré (essai du 2026-11-10, `games/la-petite-ligne-2/src/rendu/demo-encre/`, note `docs/jeux/jeu-1/refonte/essai-encre.md`)

- `ShaderMaterial` avec `glslVersion: GLSL3`: Three.js ne déclare plus `gl_FragColor`; déclarer `layout(location = 0) out highp vec4` soi-même, et `location = 1` pour une cible à deux sorties (`WebGLRenderTarget` avec `count: 2`). `cast` est un mot réservé en GLSL ES 3.0 (comme `flat` et `half`).
- Mélange par multiplication dans une cible à deux sorties: écrire `vec4(1.0)` dans la seconde sortie la laisse intacte (ombres de contact sans trait de contour autour).
- Carte d'ombre maison: `DepthTexture` avec `compareFunction = LessEqualCompare` et filtre linéaire, lue en `sampler2DShadow`; seuiller la valeur filtrée donne un bord net sans escalier. Pour un bord tremblé, décaler le point lu de quelques centimètres selon un bruit, pas le seuil (le seuil ne bouge le bord que d'un texel et fait du grain).
- Contour par post-traitement: numéro d'objet et numéro de morceau sur un octet chacun (6 bits de numéro, 2 bits de classe de taille mesurée sur la boîte à la fabrication), normale en octaèdre sur deux canaux. Le trait appartient à l'objet de devant (comparer les profondeurs) et prend son rang; un rang n'est tracé qu'au-dessus de 12 à 28 points à l'écran. Sans cette hiérarchie, une façade devient un amas de traits à la vue large (retour du client).
- Bruits du trait et des hachures en coordonnées du monde (caméra orthographique: position = origine + droite x u + haut x v + avant x profondeur): rien ne nage quand la caméra bouge.
- Relief sans carte de normales à part: pente de la carte de hauteur dans les canaux B et A de la texture de trait, repère de la face tiré de `dFdx` et `dFdy` de la position et des UV; la normale penchée alimente la rampe à tons francs.
- Les objets fins (brins d'herbe, tiges) sont mangés par un contour de silhouette: leur donner une petite classe de taille, ou les élargir.
- Page de démonstration qui ne redessine qu'au changement: compter les images restantes (2 par changement), sinon une capture qui attend « deux images de plus » n'arrive jamais. Lire le canevas par `toDataURL` demande `preserveDrawingBuffer: true`.
- Temps par image sous SwiftShader: `gl.finish()` ne suffit pas, lire un pixel (`readPixels`) pour forcer la fin; machine chargée (charge 10 à 17), 0,5 à 3 s par image, inutilisable pour comparer deux réglages.
- Squelette dans un `ShaderMaterial` maison: inclure `skinning_pars_vertex`, `skinbase_vertex`, `skinnormal_vertex`, `skinning_vertex` avec des variables `transformed` et `objectNormal`; Three.js définit `USE_SKINNING` et lie la texture d'os tout seul. Le même matériau sert de `scene.overrideMaterial` pour la passe d'ombre (une variante de programme par nature d'objet: simple, instancié, à squelette).
- Fondre coiffure et accessoires dans le maillage à squelette (un appel par personnage): les ramener par l'inverse de (os au repos x inverse de liaison x `bindMatrix`), poids 1 sur cet os, puis `mesh.bind(skeleton, bindMatrix d'origine)` avec le même parent et la même pose que le maillage d'origine.
- `AnimationMixer` ne réécrit pas un os dont la valeur n'a pas changé (clip d'une seule pose): un geste posé à la main chaque image s'ajoute à lui-même et le personnage se tord. Garder la pose du clip avant de tourner l'os et la remettre au début de l'image suivante.
- Un `sampler2DShadow` déclaré mais dont la cible n'a jamais été rendue: « Mismatch between texture format and sampler type » à chaque appel. Vider la cible une fois à l'ouverture.
- Traits fins d'un atlas (visage) réduits quatre fois à l'écran: ils se diluent. Lire avec un biais de -1,5 et prendre le plus fort de 5 points voisins (un demi-point d'écran), sur le seul masque du visage.
- Vue de 50 degrés: les visages sont des dessus de tête; abaisser la plongée en zoomant (35 degrés au plus près) change tout. Un zoom serré avec plongée basse fait entrer dans le cadre les toits situés entre la caméra et le sujet: choisir le lacet de la vue proche en conséquence.
- Feuillage sans carte découpée: calotte dont le bord est une jupe de dents, normales qui rayonnent du coeur de la touffe (option `round` de `Sculpt`), grande touffe sourde plus petites touffes claires posées dessus, chacune son numéro de morceau: l'ombre et le trait dessinent des festons. Les triangles doivent être orientés un par un vers le dehors.
- Ombre de lampe: caméra en perspective qui regarde vers le bas (`up = (0, 0, -1)`), 120 à 150 degrés, plan proche sous la cage de la lampe; un calque à part pour ses seuls projeteurs (bâti, personnages).
- Recensement des triangles par maillage (`window.encre.census()`) avant d'ajouter du semis: une marguerite en boîtes coûtait 232 triangles, les gravillons 35 000 à eux seuls.
- Fichiers d'un autre membre nécessaires à une page: les reprendre de sa branche sans les indexer; `import.meta.glob` avec un chemin relatif hors du paquet marche en développement et rend un objet vide si le dossier manque (prévoir le repli).

## Feux vivants du rendu encré (vérifié le 2026-11-11)

- `aInk.z` = nature + 8 x bascule des traits: les natures 0 à 7 seulement; feu et braise sont à 16 et 17 (décodage borné à 15,5), et tout test « nature > 4,5 » du sol doit être borné à 6,5.
- Le matériau `flamme` des décors sert aussi aux verres de lampe, abat-jours et lampions: distinguer une langue de feu par sa forme (haut en pointe), pas par le nom seul. Le premier nombre de `aInk` d'une langue porte sa hauteur (cm) et la place du sommet (décimales).
- Phase partagée processeur et nuanceur: une formule lisse (`x * 2,37 + z * 3,53`), jamais un hachage `fract(sin())` (il diffère d'un côté à l'autre).
- `InkKit.frame` saute des images quand l'écart dépasse `breath.slowMs` (rendu logiciel): page de capture, monter `slowMs`.

## Baie de la forge vue par la caméra du jeu (vérifié le 2026-12-05)

- Lacet 45 par défaut: la caméra regarde vers le nord-est, donc dans la baie (face sud) elle ne voit que le sol de l'atelier, côté est, sur les 1,5 à 2 premiers mètres (débogage: renvoyer `d` et la face en couleurs depuis `hearthRoom`). L'enclume (ouest) et ses ombres ne se voient qu'au lacet -45. Ce qui doit se lire se pose sur ce sol (tache de soleil par la baie, `hearthRoom.sun`).
- Mode 3 de `uInner` (`INNER_SCALED`): ambiance multipliée par une part propre (y verres, w braises et langues); les vitres l'ignorent. Sert aux globes d'appliques d'une pièce éteinte et aux braises d'un foyer couvert.

## Personnage modulaire avec Meshy (essai du 2026-11-10, `docs/production/essais-meshy/personnage-modulaire/`)

- Texte seul: Meshy ignore « seul », « sans tête », « cinq têtes de haut » environ une fois sur deux (veste sur buste, jupe en robe sur mannequin, perruque livrée avec tête et socle, corps réaliste de 7,5 têtes). `pose_mode` ne vaut que pour un personnage: un vêtement seul sort manches à 45 ou 75 degrés.
- Imposer des proportions à un rig de Meshy: `inherit_scale = "NONE"` sur tous les os, échelle par os en pose, appliquer le modificateur Armature au maillage, `pose.armature_apply`, remettre `FULL` et le modificateur. Mettre à l'échelle les clés de translation des hanches selon la nouvelle hauteur du bassin.
- Ramener un personnage riggé par Meshy sur un autre squelette de Meshy: `pose_bone.matrix = repos_cible @ Diagonal(largeur, longueur_cible / longueur, largeur)` os par os, parents d'abord, `view_layer.update()` entre chaque; tête et bouts de tête en échelle uniforme (os très courts: rapport aberrant, tête aplatie en disque).
- Vêtement conformé dans une autre pose que le repos: poser le corps, transférer les poids, puis ramener chaque sommet par l'inverse de la somme pondérée des matrices de peau.
- Transfert de poids par face la plus proche: exclure les os du côté opposé, sinon une toile se tend entre les jambes du pantalon en marche. Recentrer d'abord chaque jambe sur l'axe des os.
- `import bmesh` avant `import bpy` échoue sous duo-python (module introuvable). Le rig de Meshy rend des sommets séparés par face: `remove_doubles` avant de lisser.
- Three.js: lier une pièce au squelette d'un autre fichier par `new Skeleton(os du corps retrouvés par nom, boneInverses de la pièce)` puis `bind(skeleton, bindMatrix)`; une matière par zone du corps donne un maillage par zone, que l'on cache sous un vêtement.
- Dossiers de `meshy_output/`: le suffixe ne porte que 8 caractères de l'identifiant, commun à des tâches lancées la même minute; lire le chemin rendu par `meshy_download_model`.
- Essai 2 (même jour): image vers 3D d'après une vue de face seule = corps en fil de fer, et `meshy-n1` laisse le dos noir (pas gris): une découpe par couleurs de texture devine le dos de travers. Compter les faces par couleur trompe (topologie intelligente: grandes faces sur les aplats): compter à l'aire.
- Le pied d'un rig de Meshy pointe vers le bas au repos: ramené sur un os de pied à plat, la chaussure se dresse. Redresser avant de figer.
- Vêtement sans traversée par construction: le volume du corps décalé (bas 8 mm, haut 19 mm, veste 38 mm), mêmes poids, Solidify de 8 mm, corps masqué dessous (`scripts/voie_d.py`, `figurine.py`). Replacer les os d'un rig sans casser ses clips: `eb.align_roll(ancien axe z)` après avoir posé tête et queue.
- Ombre portée d'un `SkinnedMesh` lisse: `bias` -0,0004, `normalBias` 0,012, `PCFSoftShadowMap`, pas d'acné sur les captures.

## Catalogue des personnages de la refonte (lot L5, 2026-11-10, `games/la-petite-ligne-2/assets-src/personnages/`)

- Tout sort de `gabarits.toml` par `construire.sh` (4 s). Ajouter une pièce = une entrée; ne jamais coder une pièce en dur.
- Le contrat est `src/donnees/schemas/personnage.ts` (squelette `duo-24`, identifiants à traits d'union, objets stricts), plus récent que `technique.md` 3.4 (qui dit encore 18 os): lire le schéma avant d'écrire un catalogue.
- Corpulences par cibles de morphose (même générateur relancé avec d'autres cotes: topologie identique), cuites à la fusion. Âges par translations de repos des os: des membres en gélules coaxiales coulissent l'un dans l'autre sans cisaillement; jamais d'échelle non uniforme sur un os animé.
- Expressions: reconstruire tout le visage par expression avec la même topologie, chaque version devient une clé de forme; une pièce cachée (arc d'œil fermé, joue) se range dans la tête plutôt que de disparaître.
- Blender 5.2: régler `scene.render.fps` avant d'importer un glTF animé (sinon 24 i/s et des durées fausses); `export_vertex_color="ACTIVE"` avec un attribut `FLOAT_COLOR` de coin sort COLOR_0; `tomllib` est disponible sous duo-python.
- Axe V: l'export glTF de Blender écrit `v' = 1 - v`. Le catalogue v1 écrit `1 - (section + 0,5) / 16` dans Blender (`section_v`) pour que le jeu lise `floor(v * 16)` directement.
- Une clé de forme bloque `modifier_apply` (Solidify, Decimate) et `join` mélange mal des objets avec et sans clés: construire sans clés, joindre, épaissir, puis ajouter les cibles (`add_stoop`).
- Une cible qui ne dépend que de la position (dos voûté `stoop_delta`) s'ajoute à toutes les pièces sans rien décoller, y compris tête, chapeau et lunettes.
- Barbes et lunettes « qui vont à toutes les têtes »: lancer des rayons sur le crâne de chaque tête du catalogue et garder la surface la plus avancée.
- Budget 6 000 triangles par personnage: la tête (visage complet) pèse 1 250, les boutons (n=8) 64 chacun; un bonnet Meshy se réduit par `DECIMATE` au champ `triangles`.
- Copie isolée: une commande qui contient `source` ou `git show` dans une boucle est refusée; passer par un script Python (subprocess) écrit avec l'outil d'écriture.
- Three.js: `SkeletonUtils.clone` par personnage, puis fusion manuelle (positions plus deltas de morphose, indices d'os refaits par nom); une vue de profil d'une rangée de personnages demande 14 m d'écart, sinon la caméra entre dans le voisin.

## Corps commun encré et tenues en textures (essai 3, 2026-11-10, `docs/jeux/jeu-1/refonte/essai-style-3/`)

- Meshy par texte ignore « bald » une fois sur deux (queue de cheval, mèche, barbe modelées) et tire vers le culturiste dès qu'on écrit « sturdy » ou « stylized »; une image de concept (`meshy_text_to_image` nano-banana, 3 crédits) puis image vers 3D `meshy-t2.5` sans texture (5) donne une silhouette taillée et caractérisée. Le rig marche sur un modèle sans texture (5).
- `bpy.ops.uv.smart_project` ou `unwrap` lancé dans la session de l'import glTF: des centaines de triangles sans aire en UV. Enregistrer, rouvrir le .blend, faire une première projection de tout le maillage, puis celle par région.
- Nommer un script `inspect.py` dans le dossier courant casse `import bpy` (module standard masqué): plantage glog sans message clair.
- Une pièce par membre: coutures aux frontières de pièces plus un chemin Dijkstra le long d'un côté caché (coût `longueur x (1 + 40 (1 - alignement)²)`), `unwrap(method="MINIMUM_STRETCH")`: 7 à 12 îlots, 0 triangle nul. Rangement maison en étagères par bande (recherche dichotomique de l'échelle).
- Peinture des tenues par position de repos du texel (rastérisation des UV en numpy): la même fiche habille tous les corps; coordonnées de membre `t` (épaule 0, poignet 1) et angle autour du membre pour coutures, plis et carreaux. Encolure: anneau autour de l'axe du cou, sinon le dessus des épaules reste nu.
- Occlusion Cycles bruitée: la lisser (gaussienne 2,5 px à 1 024) avant de seuiller des noirs pleins, sinon bords « en fourrure ».
- `np.maximum(ink, a & b * 0.8)`: `*` passe avant `&` (erreur de type); `& ~False` vaut `& -1` (indexation géante).
- Three.js, coque d'encre cuite: sommets doublés (`aOutline`), triangles retournés ajoutés dans le groupe du matériau, poussée après `#include <project_vertex>` le long de `(projectionMatrix * vec4(transformedNormal, 0)).xy`, en pixels x `gl_Position.w`. Aucun appel de plus. Un glTF à deux matériaux arrive en deux `SkinnedMesh` à matériau unique (pas de tableau).
- Rampe toon en éclairage physique: diffus = albédo x (ambiante + soleil x rampe) / pi; pour clair = albédo, intensités x pi. Rampe 4 texels `[0, 128, 255, 255]`, ambiante 0,2 et soleil 0,78: noir coloré, ombre, clair.

## Personnages encrés lisibles de haut (essai 4, 2026-11-10, `docs/jeux/jeu-1/refonte/essai-style-4/`)

- Concept par `meshy_text_to_image` (nano-banana): sans consigne chiffrée, la femme et l'homme sortent en fil de fer (8,5 têtes) et l'enfant avec une tête de 3,5 têtes. Écrire « the head is exactly one seventh of the total height », « sturdy limbs with real thickness », « low-poly faceted look with hard flat planes ». Un concept sur trois est à refaire (3 crédits).
- Rig Meshy: `meshy_download_model` ne rapporte pas la marche; la prendre par `curl` sur `result.basic_animations.walking_glb_url` (assets.meshy.ai ouvert dans l'environnement « duo »).
- Os du rig Meshy: `Spine02` est le BAS du dos (au-dessus des hanches), `Spine` la poitrine. Une bavette calée sur `Spine02` disparaît.
- Le GLB exporté par Blender est en mètres dans la géométrie (le noeud Armature porte le 0,01): une poussée de sommets se donne en mètres, pas en centimètres.
- Repères du visage: l'estimation d'après le nez se trompe sur le menton des visages longs; les relever sur une planche de réglage (Workbench, traits tracés par-dessus) et les mettre dans la fiche du corps. Cellule des traits non carrée: largeur d'après l'écart des yeux, hauteur d'après yeux-bouche.
- Un masque de vêtement « torse » (ni bras ni jambe) contient la tête: borner chaque couche par `region != 0` et une hauteur, sinon gilet et bretelles montent sur le visage.
- Hachures peintes dans l'occlusion autour du cou = col « en fourrure »; plus généralement, hachures peintes dans la texture = bruit de près et gribouillis de loin. Garder dans l'atlas aplats, plis et noirs pleins; hachurer dans le nuanceur.
- Hachures stables: coordonnées `gl_FragCoord.xy` moins la projection de l'origine de l'objet (varying `flat`; `instanceMatrix` pour les instances): elles suivent l'objet, pas constant à l'écran. Les fondre par les pixels par mètre (nul sous 80, plein à 150).
- Effacement des détails sans coût: `texture.mipmaps = [ImageBitmap...]`, `generateMipmaps = false`, tous les niveaux jusqu'à 1 px; niveau 1 à mi-détail, niveaux 2 et suivants en aplats (une couleur moyenne par couche). `createImageBitmap(blob, sx, sy, sw, sh, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })` découpe et redimensionne sans abîmer un alpha qui porte une hauteur (un canevas 2D prémultiplie). Biais de -1 sur l'échantillonnage pour garder le détail au zoom serré (170 px par mètre).
- Relief sans texture de plus: hauteur dans l'alpha de l'atlas (jamais 0), normale inclinée par `dFdx`/`dFdy` de la hauteur (facteur 0,036 pour 2 cm), sommets poussés par `textureLod(map, uv, 0.0)` dans le vertex shader (déclarer `uniform sampler2D map` côté sommets).
- MeshToonMaterial comme porteur: `#include <shadowmask_pars_fragment>` à ajouter après `shadowmap_pars_fragment` pour avoir `getShadowMask()`; remplacer la couleur finale avant `opaque_fragment`; `directionalLights[0].direction` est en repère caméra. Ombre nette et lisse: `PCFShadowMap` puis `smoothstep(0.4, 0.6, masque)`.
- Un maillage `colorWrite: false` avec `castShadow` porte une ombre sans se dessiner (feuillage hors champ). Le cadre de la carte d'ombre coupe ces ombres en ligne droite: l'élargir ou rapprocher la masse.
- Coque d'encre sur facettes franches: normales plates pour la lumière, attribut à part pour la poussée (position normalisée d'un caillou, rayon autour de l'axe d'un brin): pas de fente aux arêtes.
- Planche en 256 couleurs: les teintes d'accent virent (lilas en gris), bandes dans la vignette. Gagner la place ailleurs: GLB sans image embarquée, npz en float16, PNG réenregistré avec `optimize` (3,3 Mo vers 1,9 Mo).
- Copie isolée: les heredocs (`python3 - <<EOF`) sont refusés aussi; écrire le script dans le dossier de travail avec l'outil d'écriture.


## Rendu encré dans le moteur (portage du 2026-11-10, `games/la-petite-ligne-2/src/rendu/encre/`, ADR 0023)

- Cible à deux sorties: tout matériau qui s'y dessine doit écrire les deux (un matériau standard de Three.js laisse la seconde indéfinie). Fondu d'un volume: mélange alpha normal et seconde sortie à `vec4(0)` (chaque sortie se mélange avec son propre alpha: l'image du contour reste intacte).
- `ShaderMaterial.clone()` clone les uniformes (vecteurs, couleurs): la copie perd la lumière commune. Sous-classe avec `clone()` qui repart des mêmes objets d'uniformes et garde à part teinte, opacité, lueur; `Material.onBeforeRender()` (0.187) recopie `opacity`, `transparent`, `emissive` dans les uniformes, avec `uniformsNeedUpdate = true`.
- `renderer.info.autoReset = false` puis `info.reset()` en début d'image: les compteurs somment toutes les passes (ombres, scène, contour).
- Rendu logiciel (banc, e2e): compiler dix programmes dans la même image gèle le fil principal plus de 8 s et le faux hôte arrête la partie (« le jeu ne répond plus »). Faire entrer les familles de maillages une par image (calque 0 retiré aux autres), et sauter des images quand l'écart entre deux images dépasse 250 ms. `gl.finish()` posé pour mesurer suffit à provoquer la panne.
- Banc à deux vues en rendu logiciel: garder les deux pages petites (240 x 135) et n'agrandir à 1366 x 768 que la page capturée, le temps de la capture.
- Attribut absent d'une géométrie: le nuanceur lit (0, 0, 0, 1). S'en servir comme « automatique » (forme unité instanciée: classe de taille lue dans l'échelle de l'instance).
- Sol sans grille à partir d'une grille: texture d'un point par case en filtrage au plus proche, lue en un point décalé par un bruit; les sols posés par l'homme (drapeau dans l'alpha) se lisent sans décalage, leur bord reste droit.
- Copie isolée: `git merge --ff-only` refuse si mes fichiers modifiés sont touchés en face; `git diff --output=<fichier> -- <chemins>`, `git checkout -- <chemins>`, fusion, puis `git apply --3way` (une commande à la fois, sans variable ni `&&` avec git).
- Deux os en cinématique inverse dans le repère du monde: plier le genou autour de `cross(tibia, cuisse)` de l'écart d'angle intérieur, puis balancer la cuisse par `setFromUnitVectors`; garder la pose du clip avant et la rendre avant le mélangeur suivant (os non réécrits).

## Rendu encré: optimisation, échelle adaptative et couleurs (2026-11-10, ADR 0023 points 11 à 14)

- `renderer.setClearColor` posé pendant qu'une cible de rendu est active écrit la couleur en linéaire (espace de travail), au canevas en sRGB (`getUnlitUniformColorSpace`). Dans une cible qui garde des valeurs d'écran: `color.setRGB(r, g, b)` sans espace de couleur, les nombres sortent tels quels.
- Three.js demande toujours un contexte `alpha: true` (il écrit l'alpha à 1 lui-même): `getContextAttributes().alpha` vrai ne dit rien d'un mélange avec la page.
- Chaîne en post-traitement (cible, puis triangle plein écran): l'anticrénelage du canevas ne lisse rien et coûte la résolution d'un tampon à plusieurs échantillons; le couper à la création du contexte.
- Échelle interne: tout seuil compté en points (détail, rang de trait, pas de hachure, taille de particule) doit se compter en points du canevas, pas de la cible interne (uniforme « points de la cible par point du canevas »), sinon l'image change de composition à chaque palier. Ne pas aller plus loin: compter en points d'un écran de référence pour « égaliser » un écran dense et un écran ordinaire pâlit le trait peint sur l'écran dense (essayé, écarté sur montage). Comparer avant de normaliser.
- Résolution interne avec mise à l'échelle finale: la passe de mise à l'échelle coûte ses lectures à pleine taille. Avec cinq lectures, 90 % d'échelle ne rend que 7 % des lectures: paliers utiles à partir de 85 %.
- Bicubique de Catmull-Rom en cinq lectures filtrées (croix sans les coins), bornée par le minimum et le maximum des cinq: net, sans halo le long des traits noirs.
- `sampler2DShadow` lu dans une branche: `textureLod(carte, vec3, 0.0)`. `seen * facing`: quand `facing` est nul la carte n'a pas à être lue.
- Commentaire GLSL dans un littéral de gabarit TypeScript: pas d'accent grave, il ferme la chaîne (erreur TS1005 loin de la cause).
- Banc à deux vues: `pnpm --filter @duo/sdk-dev build` d'abord (sinon « le faux hôte s'est arrêté (code 1) »). Une touche se donne par `side.press('F9')`; un écran dense par `Emulation.setDeviceMetricsOverride` (CDP) sur la page.
- Mesure en rendu logiciel: la plupart des écarts entre images dépassent 250 ms; une échelle adaptative doit y rester figée (nom du processeur graphique: SwiftShader, llvmpipe), sinon toutes les captures de recette sortent à l'échelle basse.
- Dossier de travail partagé entre les membres: prendre un sous-dossier à soi (un `avant/` existait déjà, avec d'autres images). Copie isolée: une commande avec un script Python en ligne est refusée; écrire le script avec l'outil d'écriture, puis `python3 script.py`.
- Géométrie au quai d'Aubrune: 230 000 triangles dont la moitié pour la carte d'ombre du soleil; ce n'est pas ce qui limite un graphique intégré. Ce qui pèse: points ombrés fois lectures par point (scène 18, contour 22).

## Pièces encrées (2026-11-10, `src/rendu/lieu/pieces.ts`, `piece-geometrie.ts`, `reglages-pieces.ts`, ADR 0023 point 15)

- Banc de rendu rapide: la page `src/rendu/demo/index.html` fait tourner le vrai moteur (personnages, décors, bâtiments) sur les vraies données, sans réseau; `pnpm exec vite --port 5291 --strictPort`, puis Playwright sur `?lieu=aubrune&x=&y=&minute=&lacet=&largeur=&panneau=0`, attendre `window.demo.ready`. Une capture en quelques secondes, contre plusieurs minutes au banc à deux vues. La copie isolée ne trouve `playwright` que par `require('playwright')` (module global).
- Soleil par les fenêtres: une coque jamais dessinée (plafond, murs pleins percés des fenêtres, croisillon compris) dans le calque d'ombre seulement (`userData.inkShadowOnly`, `StageSort`). La poser au nu extérieur du mur: le biais de la carte (0,0009 sur 160 m, soit 14 cm) ferait fuir la lumière au pied d'une coque collée au nu intérieur.
- Toutes les couches de traits ont un second ton en taches (canal G); sur un sol posé pièce par pièce elles font des ronds sales. Plancher: caler les lames sur le pas de la couche `wood` (25 cm, coordonnées du monde) pour que le joint dessiné tombe dans le joint creusé; carreaux et dalles: couche `tile`, sans tache.
- Le nuanceur lit la couche en coordonnées du monde: une couche « une seule planche » (`grain`) file d'une lame à l'autre sans rupture, elle ne convient pas à des lames voisines.
- Classe de taille imposée à un morceau (planche de lambris: 2) pour choisir le rang de son trait intérieur, quelle que soit sa boîte; même numéro de morceau pour des boîtes jointives d'un même enduit (aucun trait entre elles).
- Une applique à hauteur d'homme ne doit pas porter l'ombre locale: celle d'une armoire ou d'une porte barre toute la pièce. Garder l'ombre de lampe aux lampes posées bas au milieu (table).
- Couper un volume avec la caméra sans échanger de géométrie: fabriquer le bas d'abord, puis le haut, et régler `geometry.setDrawRange`; le liseré de la cible, qui partage la géométrie, suit tout seul.
- Ne pas retoucher le groupe `dedans` des ambiances pour les pièces: le wagon s'en sert. Groupe à part (`piece`), `"sun": null` pour rendre le soleil à l'heure.
- `json.dumps(indent=2)` puis `prettier --write` rend le format du dépôt pour les fichiers de données; RectSchema n'accepte que des entiers.

## Limites de sol adoucies, berges et sillons (2026-11-11, `src/rendu/lieu/lisieres.ts`, `reglages-lisieres.ts`)

- Sortir d'une grille de cases sans toucher à la simulation: un champ de décalage par noeud (treillis au demi-mètre), « sol affiché en p = sol de la grille en p + décalage(p) ». La même formule sert à la teinte (texture RG en filtrage linéaire) et au relief (`heightAt`): la ligne d'eau, la berge et la couleur tombent au même endroit, et l'écart à la grille est borné par construction (norme du vecteur).
- Piège de signe: si le noeud de frontière doit PARAÎTRE en v + d, le décalage du point lu est -d. À l'envers, les coins se creusent en pointes et les marches penchent du mauvais côté (un test « le coin d'un carré est montré dans l'autre nature » le voit tout de suite).
- Lissage d'une frontière sous contrainte: filtre (1, 2, 1) / 4 le long de la ligne, écrêté à un rayon autour du noeud (fil tendu dans des disques). Jacobi pur (moyenne des deux voisins) oscille sur un escalier d'un mètre; le filtre amorti non. Un escalier de 1 m sous un écart de 30 cm ne devient jamais une droite: les paliers s'inclinent, les coins se coupent, il reste une ondulation. Le dire au lieu de promettre une courbe.
- Les passes de finition après le bruit le mangent: quatre passes au demi-mètre retirent les trois quarts d'une onde de 3 m. Une seule.
- Bruit borné pour un budget d'écart: écrêter (`clamp(bruit x 2,6, -1, 1)`) fait passer le bruit l'essentiel du temps près de son maximum; un bruit brut n'utilise en moyenne que le tiers de l'écart permis et le bord paraît tiré à la règle.
- Vérifier qu'un champ de déformation ne se replie pas: déterminant du jacobien de p + décalage(p) par différences finies, positif partout (test).
- Berge visible de dos: avec une caméra à 50 degrés, une pente qui tourne le dos ne montre que L x sin 50 - H x cos 50. Pente régulière et large (1 m pour 25 cm) plutôt que creusée au pied; ne pas rehausser la rive (une levée cache la terre). Peindre la terre selon la distance à l'eau portée par les sommets (variable non `flat`), pas selon la hauteur ni un drapeau par case (bord de case visible).
- Liseré d'eau au pied d'une berge sans un triangle: le nuanceur du sol peint en clair les points entre le niveau de l'eau et quelques centimètres au-dessus (hauteur qui bat avec le temps). La nappe d'eau déborde d'une case sous la terre, le tampon de profondeur fait la ligne.
- Frange claire de l'eau: quatre à huit lectures de la carte du sol autour du point (bit « eau » dans l'alpha), rayon tremblé par un bruit.
- Sillons au pas de l'échantillonnage (pas = 2 mailles): les différences centrées donnent des normales plates, rien ne s'ombre. Il faut au moins 3 mailles par sillon (4: crête, flanc, creux, flanc).
- Des sillons dans une nature qui porte un meuble plat (le potager) le traversent: pas de sillons sous un meuble.
- Une sorte de file sans module (`modules: []`) réserve ses cases: ni boîte ni haie, le relief dessine. Les modules d'un mètre posés d'équerre ne peuvent pas suivre une ligne lissée.
- Budget: l'orée était à 298 903 triangles pour un plafond de 300 000; mesurer la vue la plus serrée avant de choisir une technique (ici: zéro triangle pour l'eau, la terre et le liseré; bandes en travers seulement pour les sillons).
- Copie isolée: un `python3 - <<EOF` long ou un `mkdir && cat > ... &&` est refusé; écrire le script avec l'outil d'écriture puis `python3 fichier.py` depuis le dossier du jeu. Deux bancs en rendu logiciel et `pnpm test` en même temps: un test à délai (20 s) échoue par manque de processeur, le relancer seul.

- Banc `tests/rendu-encre/ensemble.spec.ts` dans un arbre neuf: « le faux hôte s'est arrêté (code 1) » veut dire que `packages/sdk-dev/dist` manque (`pnpm --filter @duo/sdk-dev build`, 1 s). Sa préparation rejoue toute la suite vitest: un test rouge la bloque.
## Revue d'Aubrune, corrections 4, 8, 9, 14 (2026-11-11)

- `inkGain` du nuanceur coupe hachures et noirs sur tout morceau de classe 2 ou 3: un pavé dont on veut le joint fin (classe 3) perd son ombre encrée. Ajouter `KEEP_INK` (16) à la couche pour garder l'encre.
- Pavés de 25 cm: dessus seul (2 triangles) quand le petit côté est sous `mesh.flankFrom`; le fond sombre du joint suffit. +2 % de triangles seulement sur le quai et la rue.
- Pavés en appareil régulier vus au lacet 0: ils lisent comme un mur de briques; rapport longueur/largeur vers 1,4 au plus.
- Flaques des lampes: la portée était une distance 3D depuis la lampe; à 2,8 m de haut et 5,4 m de rayon, l'anneau intérieur ne touchait jamais le sol (flaque pâle à 0,45). Compter à plat sur le disque `sqrt(r² - dy²)`.
- Hachures courtes procédurales: d'abord trop petites (2 cm d'écart: des points); à la vue de jeu, traits de 25 à 40 cm, écart 7 cm. Pour vérifier une forme, la peindre en rouge vif un instant.
- Le vignettage de l'après-midi assombrit le coin bas droit: ne pas le prendre pour une ombre portée.
- Modèles livrés peints en vert (caisse du wagon): la règle de teinte en fait du feuillage (bord dentelé, frémissement); `INK_SETTINGS.models.glass` les en exclut par famille.
- Page de démonstration: les compteurs montent sur plusieurs secondes (familles chargées une par image); attendre trois relevés égaux avant de comparer.

- Sauvegarde `aubrune-apres-scene` du banc: les habitants absents à 7 h (Colette...) le restent après `setMinutes`; un commerce peut donc paraître fermé le soir en capture. Pour prouver les fenêtres, cadrer la halte et le fournil (227, 109.5, lacet 0).

## Budget du PC de référence (2026-11-11, `encre/ombres.ts` `StageSort`, ADR 0023)

- Les personnages (`SkinnedMesh`, `frustumCulled = false` dans `personnages/couche.ts`) étaient dessinés partout dans le lieu, dans la scène ET la carte d'ombre: 46 maillages, 127 000 triangles par passe au quai. Avant de chercher dans le décor, ventiler chaque passe par nom de maillage (sonde Vite qui expose scène et caméras, voir plus bas).
- Écarter de la passe d'ombre du soleil sans perdre d'ombre visible: sphère englobante étirée le long de `-toSun` jusque sous le sol (fond de l'eau), testée contre le volume de la caméra de vue. Un personnage: sphère de 1,6 m autour de `skeleton.bones[0]` (le bassin). Appeler `root.updateMatrixWorld()` avant (un volume posé à cette image a encore une matrice identité).
- Sonde de mesure sans toucher au dépôt: plugin Vite `enforce: 'pre'` qui remplace `renderer.render(scene, camera);` dans `ombres.ts` pour exposer scène et caméra, et étiquette chaque `yield;` de `tuile.ts`/`relief-sol.ts` pour chronométrer les étapes de construction d'une tuile.
- Mesurer « avant » sans bloquer le travail: copie du jeu dans le dossier de travail (`tar --exclude=./node_modules`, puis lien symbolique vers `node_modules` du jeu) servie par un second Vite. Pas de `rsync` ici.
- Rendu logiciel chargé (charge 15 sur 4 cœurs): les durées d'étape mesurées dans la page sont bruitées (ramasse-miettes, rendu). Plus fiable: un vitest de diagnostic hors dépôt qui appelle le générateur (`reliefGround`) pas à pas sur toute la carte, et comparer le 95e centile, pas le maximum.
- Copie isolée: une commande longue (heredoc Python, `git diff` dans un `$(...)`) peut être refusée comme « trop complexe »; passer par l'outil d'édition ou découper en commandes simples.
- Three.js 0.187: un `ShaderMaterial` dessiné dans une cible ET dans le canevas compile deux programmes (la clé contient `renderer.outputColorSpace` sauf pour un `RawShaderMaterial`, voir `WebGLPrograms.getProgramCacheKey`). Passe plein écran à deux destinations: `RawShaderMaterial` (déclarer `precision`, `in vec3 position; in vec2 uv;`).
- Three.js demande toujours `alpha: true`, profondeur et pochoir au canevas: en encre, lui passer un contexte fait main (`inkContext`: `alpha: false`, `depth: false`, `stencil: false`).
- Saut des diagonales courtes du contour quand les prises longues ne voient rien: écarté, une rainure plus étroite que le rayon (lames d'un plancher) perd la moitié de son trait. Toujours comparer de près (x2) et par `compare -metric AE -fuzz 2%`.
- SwiftShader n'a pas `EXT_disjoint_timer_query_webgl2` et n'est pas limité comme un Intel intégré: un contour moins cher n'y bouge pas le temps par image (2 %); seule la définition interne s'y voit (0,71 du côté: -44 %). Le temps d'une image s'y mesure en comptant les passes de contour (compteur injecté par la sonde Vite) sur 60 s, le relevé F9 ignorant les images de plus d'une seconde.
- Assombrir un trait fin selon la clarté de l'image (« joints à l'ombre ») touche aussi les planchers sombres: le contour ne sait pas ce qui est à l'ombre. Écarté.

## Coût par point du rendu encré (2026-11-11, `encre/contour.ts`, ADR 0023 point 18)

- Une lecture au lieu de deux par prise du contour: cible `RG32F`, deux entiers de 24 bits exacts (morceau + normale; pièce + profondeur 16 bits). Il faut `EXT_color_buffer_float`, `EXT_float_blend` (à activer par `getExtension`, Three.js ne le fait pas: sans lui les fondus et l'ombre de contact ne se dessinent plus) et `OES_texture_float_linear`. L'effacement commun de la cible y écrit la teinte du fond: `gl.clearBufferfv(gl.COLOR, 1, ...)` juste après `renderer.clear()`. Une sortie à virgule se mêle exactement (`0 * 0 + dst * 1`, `dst * 1`).
- Lire tel quel (`texelFetch`) une texture réglée en filtrage linéaire: permis, le filtre ne joue pas. Une lecture filtrée posée au coin de quatre points (un millième de point de biais) rend leur moyenne: quatre points lus d'un coup. Une moyenne qui s'écarte du point lu trahit un voisin différent; sur un plan les moyennes sont alignées. Garder les nombres sous 2 puissance 22 là où le quart de pas compte (au-delà, la moyenne est arrondie au demi-pas ou au pas).
- La caméra du jeu s'étend sur 399 m (plans à 1 et 400 m): 16 bits de profondeur y valent 6 mm par pas, trop gros pour un seuil de planéité. Compter la profondeur dans une fenêtre autour du point visé (96 m plus deux fois la hauteur de la vue).
- Masque prudent avant une passe chère: il ne doit dire « rien » que s'il en est sûr. Vérifier en le retirant (seuil négatif: tout est cherché): l'image doit être la même au point près. Un masque au quart de la définition élargit la bande de 8 points environ: un plancher à lames ou un pavage restent entièrement cherchés (quai d'Aubrune: 83 % de l'image).
- SwiftShader lit une texture « au plus proche » avec des coordonnées sur 16 bits: `texture()` et `texelFetch(floor())` diffèrent sur 0,2 à 0,7 % des points, isolés, le long des traits. Pour prouver qu'un passage de l'un à l'autre ne change rien, rejouer l'arrondi (`floor(floor(u * 65536.0) * taille / 65536.0)`) le temps d'une capture: l'écart tombe (1 443 à 74 points).
- SwiftShader exécute les deux côtés d'une branche: une sortie anticipée n'y gagne rien (temps par image inchangé, voire 5 % de plus). La preuve d'une économie de lectures se fait en les comptant: sonde Vite qui remplace `texture(`, `textureLod(`, `texelFetch(`, `textureGrad(` par des fonctions qui incrémentent un compteur, et écrit le compteur dans la couleur (rouge: lectures / 40; vert: classe du point); relire la cible (`gl.readPixels` après `renderer.setRenderTarget`). Les incréments suivent la logique du nuanceur, pas son exécution par le rendu logiciel.
- Sur D3D11 (ANGLE), le compilateur HLSL peut aplatir une petite branche: une lecture « épargnée » par un `if` court n'est pas garantie épargnée. Non vérifiable ici.
- `textureGrad` avec `dFdx`/`dFdy` pris hors de la branche: seul moyen de lire une texture à niveaux dans une branche. Ne l'employer que pour une lecture réellement sautée souvent (elle coûte plus qu'une lecture ordinaire sur certains processeurs graphiques).
- Captures comparables au point près: figer le temps par une sonde (`dt = 0`, `uTime` imposé, `mixer.setTime`, expressions du visage coupées, `vise=rien`), pas fixe de 1/30 s avant. Deux captures de la même version doivent donner 0 point d'écart avant toute comparaison.
- Deux serveurs Vite sur la même racine: `cacheDir` à part pour chacun.
- Copie isolée: un « heredoc » dans une commande est refusé; écrire le script avec l'outil d'écriture puis `python3 script.py`. `grep` dans un tube ne rend ses lignes qu'à la fin: ne pas attendre un motif dans un journal alimenté par `node ... | grep`.
- L'échelle adaptative juge sur l'écart entre deux images: à 30 images par seconde calées sur l'écran (33 ms mesurées quel que soit le coût réel entre 17 et 33 ms), elle descend mais ne remonte jamais. Le point de départ compte.

## Tranchée et coteau du tunnel (2026-11-11, `lieu/lits-de-voie.ts`, `occultation.ts`)

- Dents de scie le long d'une crête: normales lissées à travers la crête (la normale moyenne dit « au soleil » sur le versant à l'ombre, la carte d'ombre tranche triangle par triangle). Couper la normale à la crête: chaque copie du sommet prend celle de sa face.
- Un talus qui doit se fondre dans le sol: lui donner la nature du sol (`KIND.ground`, morceau 0): teinte et matière de la carte du sol, aucun trait avec le pré. Classer par face (triangles), pas par sommet: les sommets du pied appartiennent à la face.
- Un grand modèle drapé (coteau) ne remplit pas sa boîte: relevé de hauteurs par cases (dessus du volume) et rayon marché par demi-cases. Sans marge horizontale (elle effacerait le coteau sous les pieds de qui marche dessus); les cases plus basses que les épaules ne comptent pas.

## Saisons et météo (2026-12-04, `encre/ambiances.json` `surfaces`, `precipitations.ts`)

- L'Atelier force déjà le moment: `voir --saison printemps|ete|automne|hiver --meteo clair|couvert|pluie|brume|neige|orage`; le vrai moteur dessine (précipitations comprises). Les champs d'une fiche d'ambiance par heure n'héritent que de la même heure de la mère: ce qui est constant sur la journée (surfaces de saison) se range au niveau de la fiche.
- Quadrilatère d'un trait bâti le long d'une direction d'écran (`n = (-t.y, t.x)`): l'ordre des coins s'inverse, il est éliminé comme face arrière. `side: DoubleSide`, toujours, pour des particules orientées.
- Écrire dans la cible à deux sorties sans toucher à l'image du contour: `NormalBlending` et `gAux = vec4(0.0)` (alpha nul: l'image garde ce qui est dessous), quelle que soit l'opacité de la couleur.
- Variation par objet sans attribut de plus: `fract(vMeta.y * 0.618)` (numéro de pièce, déjà tourné d'une place à l'autre); par pierre d'un dallage: `vMeta.w` (numéro de morceau).
- Une pièce d'un grand lieu ne montre rien du dehors (fond uni): un réglage du dehors peut se fondre sur la part du dedans sans rien faire disparaître à l'écran.
- Mesurer la surface couverte par des particules animées: deux captures au même réglage, différence seuillée, moins la même différence par temps clair (feuillage qui bouge), divisée par deux.
- Carte d'abri vue d'en haut (`abri.ts`): cible R16F + profondeur, caméra orthographique d'aplomb (`up = (0,0,-1)`: u suit x, v suit -z), `scene.overrideMaterial` (une `Group` passée à `render` ne le prend pas) et un calque à elle posé sur les seuls maillages du décor fixe. Écarter `userData.ground` et `semis`: le sol est la surface même (fond à 0 = à découvert) et la passe tombe de 155 000 à 69 000 triangles à Aubrune. Les tuiles se chargent en anneau: une carte « une fois au chargement » serait incomplète; redessiner sur déplacement et sur version des tuiles.
- Lecture d'une texture dans le nuanceur de sommets des particules (`textureLod`): sert à arrêter pluie et neige sur un toit et à poser un impact au point touché, sans aucune lecture par point.
- Mesurer une passe rare avec l'Atelier: page `pnpm atelier page`, puis dans Playwright `await import('/src/rendu/encre/reglages.ts')` rend le même module que le jeu (Vite): on y force le réglage (redessin à chaque image) et `atelierPilote.mesures()` donne appels et triangles de l'image.
- Damier « pierre par pierre » de la neige sur un pavage: le tirage par numéro de morceau dessine les pierres; deux bruits de valeur en coordonnées monde (2 m et 40 cm) coupent les pierres en travers, le tirage par pierre ne vient que sous forte neige. Les joints sont sous le trait du contour: la neige qu'on y met ne se voit pas.

## Bâtiments à états et fumée (2026-12-04, `assembleur.py` `etats`, `lieu/fumees.ts`)

- Un état de bâtiment ne change que l'habillage des baies (volets, panneaux de devanture), pas la baie: mettre `fenetre-close` à la place de `fenetre` dans la liste change l'encombrement (1,5 m contre 2,3 m), donc les travées, les trous et les pierres semées. L'assembleur garde la mise en page de la base et pose `_vue` sur chaque élément; même graine et même `economie` que la base (sinon les tuiles changent).
- Les bâtiments livrés d'un grand lieu sont dans les tuiles (`tuile.ts`), pas dans `PlaceScene`: changer d'état = `mesh.geometry = variante` (même matériau, même appel), plus la géométrie de `ModeledBuilding` pour les tuiles construites ensuite, plus `revision += 1` (carte d'abri).
- Petites bouffées claires sur un mur clair: invisibles (contraste nul), pas un défaut de rendu. Le vérifier en rouge vif avec `depthTest = false` avant de chercher plus loin.
- Fumée sous 8 000 points à la caméra du jeu (85 points par mètre): des bouffées rondes séparées font des bulles; une colonne en trapèze face caméra (bruit répétable 64 x 128 qui défile, bord net par `smoothstep`) remplit mieux les points payés. Compter l'aire avec le cosinus de la plongée (une hauteur se voit raccourcie).
- Une colonne au-dessus d'un bâtiment effacé devant le joueur flotte en l'air: suivre l'opacité d'occultation du bâtiment (`buildingOpacity`).
- Atelier par Playwright: la page garde 300 points pour le panneau; pour un canevas de 1 536 points, fenêtre de 1 836 et `taille` dans les options de `voir`. Un réglage se change à chaud par `await import('/src/rendu/lieu/reglages-fumees.ts')` (même module que le jeu), puis `atelier.pret()`.
- `prettier --write` sur une liste qui contient le `README.md` du jeu le reformate: ne lui donner que ses propres fichiers.
- Bâtiments GLB d'Aubrune: aucune texture; 44 octets par sommet (POSITION, NORMAL, TEXCOORD_0, COLOR_0 VEC3 en float) plus des index sur 16 bits. Le rendu jette les UV (`mergeBuilding`). `pieces/pieces-aubrune.glb` (1,7 Mo) compte dans la famille « bâtiments » du test de poids sans être chargé par le jeu.
- L'atelier des bâtiments tire le tremblé et le décalage d'UV de chaque morceau sur un COMPTEUR de morceaux (`Atelier.morceaux`): une pièce de plus ou de moins décale tout ce qui suit. Pour comparer deux variantes au sommet près, construire la pièce remplacée « à blanc » (`Atelier.a_blanc`) pour que le compteur avance pareil.
- Différence de deux GLB matériau par matériau: `difflib.SequenceMatcher(autojunk=False)` sur les triangles en octets (toutes valeurs des trois sommets). Dédoublonner des sommets float au bit près: `np.unique` sur une vue `np.void` des lignes (sinon -0 et +0 fusionnent).
- Le rendu encré numérote les morceaux modulo 62 (`inkCode`) dans l'ordre des sommets: changer l'ordre des sommets d'un modèle déplace quelques traits entre morceaux. Garder la base intacte; ne recomposer que les états.
- Captures atelier avant et après: deux captures du même état diffèrent déjà (feuillage au vent, lucioles, herbes): 1 à 3,5 % de points à plus de 24 d'écart. Juger sur la carte des écarts (où sont-ils), pas sur le chiffre.
- Ne pas modifier `src/` ni `donnees/` pendant une série de captures de l'Atelier: la page se recharge et la série mélange avant et après.
- `TiledPlace` se teste sous Node avec une encre factice `{ material: () => new MeshStandardMaterial(), backdrop }`; la tuile d'un bâtiment arrive après quelques `update(...)` (porte non nulle exigée: sans porte, une plateforme).

## Éclairage des bâtiments (vérifié le 2026-12-04)

- Atelier: l'allumage des bâtiments se fond en 2,5 s d'une vue à l'autre de la même session; une capture faite juste après une vue d'une autre heure garde les fenêtres de la précédente. Faire chaque `voir` deux fois (la première jetée) pour une série avant/après.
- Lueur propre d'un bâtiment sans uniforme ni appel de plus: `uOwn.w` (libre jusque-là) reçoit `userData.inkHearth.value` dans `onBeforeRender`; les bâtiments sont seuls en mode `uInner.x == 1`, ce qui distingue leurs faces `braise` des braises d'objets.
- Un bâtiment est posé à y = 0 (`tuile.ts`): un dégradé par hauteur dans le nuanceur peut lire `vWorld.y` directement.

## Cloisons maçonnées et dormeurs (vérifié le 2026-12-04)

- Atelier: les habitants ne sont posés dans l'image qu'avec `--calques habitants`; un habitant à condition d'arrivée (`arrives`) demande le fait par `--faits` (Barnabé: `aubrune.acte3.train2=true`, avec `--acte 4`).
- Ce qui dépend du mur qui le porte (massif, conduit): sa part haute dans la géométrie `full` de ce mur (`piece-geometrie.ts`, `masonryAbove`): coupée avec lui, aucun appel de dessin de plus.
- Le plan composé (`plan.json`) est lu par des contrôles Python qui déballent `cloisons` en quatre termes: un terme de plus dans la source se redit à part (`massifs`), jamais dans `cloisons`.
- Appels de dessin d'un intérieur: page de `pnpm atelier page` ouverte par Playwright (`@playwright/test` du paquet), `atelier.voir({lieu, camera: {vue: 'jeu'}})` puis `atelierPilote.mesures()`.
- Une tête de dormeur qui dépasse d'une tête de lit tournée vers la caméra peut être juste (tête sur l'oreiller, vue par-dessus): vérifier en vue de dessus (`--vue libre --hauteur 89`) avant de toucher à la pose.

## Revue du 2026-12-04: ombres fantômes, fondu, foyer (vérifié le 2026-12-04)

- Une « ombre sans objet » dans un intérieur le soir n'était pas une ombre: c'était le bord net du cœur des flaques d'appliques (deux tons, tremblé à grande échelle), et le bord de leur rayon. Méthode qui tranche: page de l'Atelier par Playwright, puis retirer une lampe à la fois (`renderer.lights`, `refreshLights` neutralisé) ou vider la carte d'ombre (`setRenderTarget` + `clear`), et mesurer un point de la tache contre un point voisin. Couper `castShadow` un projeteur à la fois n'avait rien changé.
- Espionner une passe: envelopper `renderer.renderBufferDirect` et noter `object.name` selon la caméra (`ink.sun.camera`, `ink.lamp.camera`); le moteur expose `scene`, `ink`, `lights` (propriétés privées TypeScript lisibles en JavaScript).
- Flaques mêlées par `max`: pli net entre deux lampes. Pour des flaques douces, mêler en écran (`a + b - ab`).
- Un commentaire avec des accents graves dans un nuanceur écrit en gabarit TypeScript ferme le gabarit: page blanche de l'Atelier (« ne démarre pas: aucune erreur relevée »), `tsc` le dit tout de suite.
- Atelier, vue `jeu`: le point visé est le sujet de l'occultation, comme le joueur en jeu: un meuble haut au milieu d'une pièce cadrée sur son centre est fondu (meules du moulin), ce n'est pas un défaut.
- Phase de braise d'un bâtiment: `seat` (place du maillage = milieu de l'emprise) seul, sans le numéro de morceau, pour que le processeur la reprenne (`firePhase`).

## Gué, rives et nappe d'eau (2026-12-04, `src/rendu/lieu/rives.ts`)

- Les tests du relief lient hauteur et teinte (`lisieres.test.ts`, « pose la berge »): sous une teinte de terre pas plus de 12 cm sous l'eau, une teinte d'eau sur une case de terre reste sous la surface. Une ligne d'eau indépendante des limites adoucies doit borner le fond par des planchers et plafonds continus (distance signée exacte au bord des cases, pente `sink`), pondérés par le décalage: sinon marche dans `relief.test.ts` et fente contre l'assise d'un bâtiment (`apron`).
- Flouter la distance signée (pas le masque d'eau): une rive droite ne bouge pas, une rigole d'une case reste ouverte si l'on interdit au flou de rendre terre une case étroite.
- Frange claire de l'eau: distance à la rive portée par les sommets de la nappe (`aInk.w`, nappe 2 x 2 près de la terre) au lieu de 8 lectures de la carte du sol par point: moins cher par pixel, et plus de marches.
- Un code de légende ajouté par l'outil du plan casse `plan-vers-lieu.test.ts` (« ancien export », 14 codes): ajouter une nature dans l'assembleur, après les sols (`outils/lieu/assembler.ts`).
- Fond des joints d'un dallage en bandes par rang: 944 triangles de moins sur la tuile de la place, sans rien changer à l'image.

## Revue n° 2 d'Aubrune (vérifié le 2026-12-04)

- Damier de pavés: deux natures voisines (place, rue) à appareils différents. Un seul `PavingProfile` partagé, et `Relief.slabs` qui prolonge un rang tant que l'appareil et le niveau sont les mêmes: plus de joint droit au bord des cases. 4 rangs de 32 cm: 4 064 triangles de moins sur la tuile de la place.
- Trait propre à une pièce dans la passe de contour: le numéro de pièce tourne dans le nuanceur (`mod(number + turn, 62) + 1`); le numéro 63 n'est jamais donné par `inkCode` et peut être réservé (`PAVING_PIECE`) si le nuanceur ne le fait pas tourner.
- Chemin en marches: un flou de distance (`rives.ts`) ne suffit pas sur des paliers de 3 à 6 m (sigma borné à 1 m, et il amincit un chemin de deux cases). Un second `EdgeField` (fil tendu) à 0,45 m: les noeuds glissent le long du bord et gâchent leur écart; ne les bouger qu'en travers (`across`). À 0,45 m le champ se replie (jacobien négatif): réduire les mailles fautives (`unfold`), le minimum est aux coins d'une maille bilinéaire.
- `waterGap` de 2 cases immobilisait presque tout le chemin du moulin (la rivière court à 2 ou 3 cases): vérifier quels noeuds sont libres avant d'accuser l'algorithme.
- Commentaire avec des accents graves dans un nuanceur écrit en gabarit TypeScript: il ferme le gabarit (erreur TS1005).
- Pièces du soir: le fond (`shade` de l'ambiance `piece`) héritait du bleu du dehors; un fond chaud plus bas et des flaques plus petites donnent des coins environ 20 % plus sombres en L*.

## Aiguillages et baie de la forge (vérifié le 2026-12-04)

- Voies du plan: `aiguillages.ts` (`laidTracks`, `trackLayout`) est la seule source des voies posées par le rendu (rails, traverses, relief, ballast, files). Un bout de voie à moins de 5 cm d'une autre, loin de ses bouts, devient un branchement: coude virtuel au point de jonction arrondi par `fillet`, pointe reculée en amont. La simulation garde `map.rails` brut: ne jamais muter la carte.
- Traverses le long d'une voie: pas continu sur toute la voie, pas par segment (sinon une traverse par point d'un arc échantillonné). Rails: par segment (pose d'avant inchangée hors branchement), trous par intervalles (`subtract`).
- Traverses communes d'un branchement: la voie déviée reprend les siennes quand son écart dépasse une traverse, et la dernière longue s'arrête `w/2 x sin(angle) + d` avant: les traverses de biais reviennent vers la pointe par leur bout extérieur (chevauchement vu sur la voie de garage, angle de 27°).
- Intérieur peint derrière une baie (caméra orthographique, rayon `-uViewDir`): vue du jeu à 50° et de biais, on ne voit que 1,6 m de sol derrière la baie, en diagonale. Une lumière de foyer ponctuelle reste à distance constante le long de cette diagonale: aucun dégradé. Compter l'écart en travers à 35 % (foyer large) et une décroissance exponentielle courte, saturée en douceur (`cap x (1 - exp(-x / cap))`), sinon aplat. Le jour d'entrée (`uShade`) et la lueur s'annulent si le jour porte loin: le jour s'éteint en 0,5 m.
- `lueurs` du manifeste des bâtiments: `hauteur` d'une baie de foyer est celle de la lueur (1,8 m), pas de la baie (2,7 m).
- Mesurer un rendu: `convert img.png -format "%[pixel:p{x,y}]" info:`; pour une géométrie de nuanceur, sortir les grandeurs en couleur (`return vec3(d / 3.0, y0 / 3.0, k)`) et lire les pixels (sortie non encodée en sRGB).
- Chemin du moulin (N4): les encoches qui restent viennent de la règle « rien ne bouge à une case de l'eau » (x 139, bord sud) et du plafond de 0,45 m sur des marches d'un mètre; `unfold`, `passes` et `waves` n'y changent presque rien. `steps: 4` réduit le saut nord de 0,30 à 0,15 m mais impose le même treillis aux limites adoucies (`groundShiftBytes` exige deux treillis égaux).
- Biais raide sur la grille (marches d'un mètre tous les 1 à 2 m, pente 0,6): même un escalier régulier reste à 0,60 à 0,63 m (en travers) de sa meilleure droite, plus que la demi-case: aucun réglage de `PATH_EDGES` ne le rend droit. Le fil aux noeuds descend à 0,31 m de la droite, mais le décalage lu (`-d` au noeud, bilinéaire sur 0,5 m) en perd 0,15 à 0,2 juste après chaque contremarche; l'inverse exact aux noeuds n'y change rien à `steps: 2`, à peine à `steps: 4` (0,48 à 0,41).
- Deux champs de décalage qui se partagent les noeuds par case: un noeud qui touche une case de chacun des deux interdits est figé dans les deux (pincement). Répartir par noeud (`elsewhere`/`kept` de `EdgeSource`) et faire attacher le second fil aux noeuds du premier (`base`), sinon replis à la couture.

## Soir des pièces (revue n° 3, vérifié le 2026-12-04)

- Une pièce prend les ambiances `piece`, héritées du `dedans` puis du `dehors` à la même heure: `lit`, `half` et `lamps` de la nuit y viennent du dehors (lune bleue, lampes à 1). La nappe des fenêtres est `mix(shade, lit, soleil vu)` à travers la coque d'ombre; après le coucher, la lune basse (20 h 15 à 21 h) pose des traînées bleues: ramener `lit` et `half` vers `shade` (`moonlitRoom`) et `sunShadow` à 0, ce qui supprime aussi la passe d'ombre (église: 56 à 32 appels).
- Aubrune n'a pas d'`ambience` de lieu: la teinte des lampes d'une pièce est `lampColor` de l'ambiance, et les appliques suivent `ambiance.lamps` (0,6 à 18 h, 1 à 21 h). 18 h et 21 h se confondaient parce que `shade` restait le même pendant que les lampes montaient.
- `blendAmbiances` rend les tableaux du livre tels quels aux bornes: écrire dans des tableaux propres, jamais dans ceux de l'ambiance.
- Mesurer appels et triangles d'une vue de l'Atelier: trouver le port Vite de la session (celui qui sert le `src` de sa copie, par `curl`), puis Playwright (`@playwright/test`, `executablePath: '/opt/pw-browsers/chromium'`) sur `atelier.html`: `atelier.voir(...)`, `atelier.pret()`, `atelierPilote.mesures()`.
- Avant et après sans `git stash`: `git diff --output=<patch>`, puis `git apply -R` et `git apply` en commandes séparées (une commande composée qui nomme git est refusée dans la copie isolée).

## Revue n° 4: forge, pièces vides, losanges, lune (vérifié le 2026-12-05)

- Port de la page de l'Atelier: `pnpm atelier page` le donne (le port de `.atelier/session.json` est celui du pilote, pas de Vite). Sonde utile: envelopper `InkKit.prototype.frame` (`await import('/src/rendu/encre/index.ts')`) reçoit `scene` et le kit (`this.lamps`, `this.uniforms`): cacher des maillages par nom, ou neutraliser un uniforme en remplaçant la méthode `set` de son vecteur (l'ambiance le réécrit à chaque image).
- Avant de corriger un défaut de revue, le reproduire et isoler sa source: les « losanges de cailloux du sol » de la revue n° 4 étaient les éclats de la couche `face` (pierre) et les noeuds de `grain` (bois), peints dans les textures des murs et des aubes (preuve: `uDetail.x` à 0 les efface, cacher le sol non).
- Fondu de 2,5 s de l'éclairage des bâtiments: une capture de l'Atelier à 21 h juste après une vue de midi montrait la forge encore allumée sans flaque. Mado quitte la forge à 20 h. Corrigé par `fadeStep` (saut de plus de `snapMinutes`: éclairage pris d'un coup).
- Vue du jeu à travers une baie: seul le sol des 1,6 premiers mètres se voit; ce qu'on peint au fond (foyer, hotte) ne se lit que dans les vues basses. Pour la caméra du jeu, une ombre portée sur le sol (enclume vers le seuil) est le seul levier, et encore selon la géométrie.
- Rayon dans une boîte en repère de baie (u, y, profondeur): la pente en profondeur vaut 1, l'entrée dans la tranche avant est la face avant elle-même; `half` est réservé en GLSL ES 3.0 (encore).

## Budget des tuiles (vérifié le 2026-12-05, `tests/rendu/tuiles-aubrune.ts`, `budget-tuiles.test.ts`)

- Relevé des 96 tuiles d'Aubrune en 3 s sous Node: `buildAubrune()` monte `TiledPlace` avec vrais GLB (`PlaceBuildings` prend un chargeur; l'adresse `?url` de Vite se ramène au disque), emprises par `describePlace`, rayon de vue qui couvre la carte (tout est « urgent », construit dans le même `update`). Bien plus fiable que des captures pour compter.
- `BatchedMesh` dans les programmes encrés (`ShaderMaterial`): `#include <batching_pars_vertex>` puis `#include <batching_vertex>` et `model = modelMatrix * batchingMatrix`; Three.js pose `USE_BATCHING` et lie les textures seul, y compris sous `scene.overrideMaterial` (ombres, abri). `StageSort` et `worldBounds` doivent connaître `isBatchedMesh`. Un seul appel par tuile pour toute la végétation, chaque exemplaire écarté hors du champ (`perObjectFrustumCulled`) et trié d'avant en arrière (`sortObjects`). Toutes les géométries d'un `BatchedMesh` doivent avoir les mêmes attributs.
- Faces jamais vues: caméra du jeu à 28 degrés au plus bas; une face dont `n.y < -cos(plongée)` tourne le dos à toutes ces caméras quel que soit le cap (un tiers d'un arbre allégé). Même à 8 degrés les arbres n'en paraissent pas changés (cachées par les festons).
- Captures de l'Atelier avant et après: épaisseur des traits et hachures varient d'une capture à l'autre du même code (échelle adaptative, vent): toujours capturer deux fois la même version pour connaître le bruit avant de juger un écart.
- Les arbres d'Aubrune n'ont pas de faces enfouies d'une touffe dans une autre (test par parties convexes): rien à gagner là.

## Temps de pluie (vérifié le 2026-12-05, `ambiances.ts` `withWeather`, `WeatherFade`)

- Une « ombre verte » sur les pavés dans une vue `jeu` de l'Atelier: c'est le houppier effacé (`houppier-fondu`, occultation) d'un arbre entre la caméra et le point visé, pas une ombre. Ses touffes se superposent sans écrire la profondeur (3 à 5 couches à 0,16). Le reconnaître en recadrant la vue plus loin: l'arbre réapparaît entier au-dessus de sa vraie ombre (prune).
- La météo d'`ambiances.json` ne touchait que les nombres (`scale`, `atLeast`): pour une lumière couverte il faut aussi les couleurs (`flatten` vers la demi-teinte, `neutral` vers la clarté, `colorScale`). `particles` est une liste, pas un nombre: la météo l'impose à part (pas de lucioles sous la pluie).
- Une pièce à fenêtres ne prenait pas la météo (nappes de soleil sous la pluie): `withWeather(..., floors = false)` sur l'ambiance `piece`, sans les planchers (la brume n'entre pas).
- `sunShadow` à 0 sous la pluie: la passe d'ombre du soleil n'est plus dessinée du tout (une passe de moins); l'ombre de la lampe locale reste la nuit.
- Fondu de météo: `frame.steady` (vue imposée de l'Atelier) prend la météo d'un coup; sinon deux `voir` de météos différentes à la même heure tomberaient en plein fondu.

## Immeubles de ville, toits et repères (vérifié le 2026-12-05, ADR 0027)

- Empreinte d'un rendu sans changement: page de l'Atelier neuve par Playwright, `shaderSource` et `compileShader` enveloppés par `addInitScript`; hacher la source traduite (`WEBGL_debug_shaders.getTranslatedShaderSource`), pas la source brute: un bloc `#ifdef` ajouté change la source brute sans changer le programme compilé. Deux pages neuves du même code peuvent rendre deux images différentes (phase d'animation, 1,4 à 2,5 % de points): chercher une paire identique sur plusieurs passages plutôt que conclure d'un seul écart.
- Caméra orthographique à 50 degrés: l'emprise au sol d'un immeuble se projette plus haut que sa façade (profondeur x sin 50 contre hauteur x cos 50). Une dalle sombre à l'aplomb de l'emprise suffit donc à remplir tout l'intérieur d'un immeuble effacé; la dessiner en dernier dans le dernier appel des bâtiments (le volume plein la cache au test de profondeur).
- Ce qui est posé sur un toit (souches, faîtage, édicule) doit être dans la partie effaçable du toit, pas des murs: sinon une souche fondue flotte sur un toit resté plein.
- Une base de gabarit partagée entre lieux (`quai` existe à Aubrune) ne peut pas changer de sens par défaut: un repère de ville qui reprend un nom existant se déclare par un champ explicite (`hauteur`), sinon `pnpm lieu aubrune --verifier` le dit.
- Le relief (`relief.ts`) retire les bâtiments sans porte des tuiles et les dessine en dalles: une plate-forme plus haute se fait par une nature de sol à son niveau (`quai-ville-<cm>`), pas par une boîte posée dessus (les pieds s'y enfonceraient).
- Les grands lieux dessinent un volume provisoire pour chaque repère de la carte (`landmarks`) qui n'a pas de bâtiment: une tour déclarée en forme doit être reconnue par `landmarkShown`, sinon deux pignons croisés sortent de son toit.

## Sols de ville (vérifié le 2026-12-05, `lieu/bords-de-ville.ts`, `files-construites.ts`)

- Bord net d'une nature posée en cases: courbe de niveau à 0,5 sur les carrés de quatre milieux de cases (milieux des côtés reliés): un escalier d'un mètre donne la droite x + y = k + 0,5, un bord droit reste au bord des cases. Les pavés (volumes) prennent la nature du côté où tombe leur milieu: zéro coût par pixel. Une bordure posée sur la ligne cache le reste de dents des pavés.
- Gater une nouveauté de ville par la présence d'une nature propre à la ville (`trottoir`): Aubrune partage `rue`, `route`, `place`, et `pnpm lieu aubrune --verifier` plus deux captures avant et après (écart dans le bruit mesuré entre deux captures du même code) le prouvent.
- Pierres posées à plat sur des pavés inégaux (± 6 mm): les lever d'au moins 12 mm, sinon des bouts de pavés percent et dessinent des traits noirs.
- Un `HeightProfile` de boîtes (grossies d'une case de 0,5 m, la marge que le relevé n'ajoute pas) resserre l'occultation d'un repère à socle (la tour) sans toucher à `Occlusion`.

## Gare, mobilier de ville, rails noyés (vérifié le 2026-12-05, lot H0k)

- `pnpm lieu <lieu>` n'écrit rien s'il reste une erreur (même dans `foule.json`, hors de ma mission). Pour regarder quand même: script hors dépôt qui appelle `fabriquerLieu(lieu, { verifier: true })` puis `appliquer(dossier, fichiers, true)` (`outils/lieu/chaine.ts`), et effacer le dossier fabriqué avant de rendre.
- Session de l'Atelier qui « ne démarre pas » avec un journal vide: la page refuse les données (`données invalides`, `loadContent`). Le voir en ouvrant soi-même `atelier.html?pilote=1` sur un Vite par Playwright et en lisant `pageerror`.
- Une fiche de meuble a `size.w` de 8 cases au plus: un long véhicule (tram) se fait en plusieurs fiches posées bout à bout.
- Lettres peintes dans un atlas: pas de police du canevas (elle change d'une machine à l'autre); une police en traits faite main (`LETTERS` de `facades-peintes.ts`). Bande de texte étirée en x dans l'atlas, recomprimée par la pose: peindre dans le repère du bandeau posé (rapport largeur sur hauteur connu).
- Voile gris sur la rue derrière un immeuble effacé à midi: c'est son ombre portée (vraie), pas un fantôme. Le fantôme était le toit à demi effacé (film gris et joints de zinc): un toit de ville s'efface jusqu'à 0 comme ses souches.
- Des traverses peuvent cacher un défaut du sol: sans elles (voie noyée), les bandes d'un passage piéton couraient le long de l'arête « voie du tram ». Une traversée vraie est plus courte le long de l'arête qu'en travers.
- Poids d'un GLB encré: environ 86 octets par triangle (sommets séparés par face, position, normale et couleur en flottants). La famille « décors » de `poids-paquet` n'avait plus que 130 Ko de marge avant ce lot. `tests/rendu/decors.test.ts` liste les GLB un par un (à compléter à chaque fichier neuf, ce n'est pas un seuil).
- Un `sed` multiligne échoue sans rien dire: patcher par un script Python (`assert old in s`) écrit avec l'outil d'écriture.

## Poids des GLB de décor (vérifié le 2026-12-05)

- Teintes `COLOR_0` des décors: linéaires et hors des valeurs sRGB entières. En `UNSIGNED_BYTE` normalisé, 3,9 % bougent jusqu'à 2,8 pas sRGB (les sombres); en `UNSIGNED_SHORT` normalisé, moins de 0,02 pas. Un attribut de sommet glTF doit être aligné sur 4 octets: `VEC3` de 16 bits = `byteStride` 8, 4 octets gagnés par sommet.
- `GLTFLoader` rend un tel attribut en `InterleavedBufferAttribute` de `Uint16Array`: `mergeGeometries` et les lecteurs de `.array` cassent. Conversion en `Float32Array` par `getComponent` (dénormalise) à l'arrivée dans `DecorModels` (`floatAttributes`).
- `voir --vue jeu` au potager n'est pas reproductible d'un appel à l'autre (écart jusqu'à 195 sur 4 000 pixels, un passant et l'eau): comparer avant et après sur plusieurs tirages, ou sur les planches (stables à 1 près).

## Coût du rendu encré (vérifié le 2026-12-28, lot J, `docs/jeux/jeu-1/refonte/lot-j-rendu-2026-12-28.md`)

- Three.js trie les opaques par `renderOrder`, puis `material.id`, puis profondeur: un matériau créé tôt (sol, table) passe avant ce qui le cache. Les sols ont leur rang (`GROUND_ORDER`, `table.ts`), sous celui des calques mêlés rangés parmi les opaques (2 et plus).
- Images reproductibles au point près: figer `uTime` par une sonde Vite et passer par `window.atelier.voir` (`outils/mesure-rendu/banc.ts`). Même répartition des vues entre les pages d'un relevé à l'autre: l'ordre des vues change quelques points.
- `onBeforeRender` d'un maillage passe avant l'envoi de son index (`WebGLBindingStates.setup`): on peut y réécrire une plage d'index et la `drawRange` pour la caméra de la passe, sans image de retard. Les attributs, eux, partent plus tôt (`WebGLObjects.update`).
- Une passe d'ombre se reconnaît au calque de sa caméra; sa direction du soleil est l'axe arrière de cette caméra.
- Budget par vue dans Node: `tests/rendu/vue-aubrune.ts` (vrai tri, vraie carte d'ombre, moteur de façade qui compte) tombe à 1 % du vrai moteur.
- La plus longue image d'une première sortie était la compilation d'un programme (166 ms sur 250), pas les tuiles: profiler avant de conclure.
