# Contrôle d'équilibrage: économie d'Aubrune (2026-12-05)

Méthode: compétence balance-check, domaine économie. Aucune question possible: les choix prudents sont notés en hypothèses. Aucun fichier de code ou de données modifié.

## Sources lues (FOUND)

- `docs/jeux/jeu-1/refonte/economie-aubrune.md` (cibles et calculs du studio, v4 + mise à jour du 5 décembre).
- Données: les sept fiches `donnees/lieux/aubrune/commerces/*.json`, `commun/recettes/omelette-aux-herbes.json`, `commun/cultures/radis.json`, `commun/objets/pierre-a-aiguiser.json`, `lieux/aubrune/demandes/` (README et `margot-pierre.json`), `commun/besoins.json`.
- Code de lecture seule: `src/simulation/commerces/prix.ts` (besoin du jour, plafond, rayon tournant), `commerces/index.ts` (vente), `fabrication/reglages.ts` (meule).
- Revues du jour (`revue-code-2026-12-05-publication.md`, `matrice-criteres-2026-12-05.md`, `inventaire-fin-aubrune-2026-12-05.md`): aucune ne traite l'équilibrage. Seul fait déjà connu et non repris ici: CA-13 (le script `economie_aubrune.py` ne se lance plus, matrice point 4) et CA-23 (coût de l'appât non vérifié).
- ABSENT: `design/registry/entities.yaml`, `design/balance/`. Les cibles viennent du seul document d'économie et du cahier.
- Non rejoué: le script de simulation (il ne se lance plus). Tous les chiffres ci-dessous sont recalculés à la main à partir des fiches; ce qui dépend de la production réelle (poissons par minute, bûches par chêne) reprend les hypothèses du document.

## Verdict d'ensemble: CONCERNS (aucun bloquant)

Les mécanismes anti-boucle tiennent: aucun objet en rayon n'est rachetable plus cher qu'il ne se vend (vérifié sur les fiches: pomme 0,70 contre 0,90, soupe 2,00 contre 3,00, omelette 2,80 contre 3,50 avec 1,1 x 1,1 = 3,39 au pire), aucun commerçant ne vend d'œuf ni de poisson, les plafonds du jour bornent chaque activité. Aucune activité n'écrase les autres au sens fort. Le point ouvert est de l'autre côté: **une fois la maison payée (jour 34), il n'y a presque plus de puits d'argent**. Selon la compétence, une question de puits ouverte interdit de déclarer l'économie équilibrée. Le reste est de la maintenance du document et de petits réglages.

Décisions du client vérifiées: la pierre à aiguiser n'est plus en rayon ni rachetée (forge-cazals.json, test `commerces-aubrune.test.ts:258`), la cuisine à 150 € reste le seul passage payant de l'acte 3 (`economie-aubrune.md` 4.1 et 4.2). Rien à y changer.

## Constats, par gravité

### Important

**I1. Le puits d'argent s'arrête avec la maison.** Flux: revenu du duo médian 127 à 134 € par jour (doc section 3), plus la commande du samedi, environ 60 € par semaine (6.1). Puits: maison 1 820 € + matériaux (environ 1 870 € au total, doc 4), meubles environ 650 € pour la maison entière (8.2), tenues de Solange 111 € par joueur (mercerie-merigot.json, six pièces de 9 à 28 €), savon 1,50 € par douche, tourte 12 € par semaine, outils 8 €. Hors maison, tout cela fait moins de 1 200 €, soit 9 jours de revenu. Après le jour 34, une année de 56 jours laisse 22 jours à 127 €, soit environ 2 800 € sans emploi (jours 34 à 56), sans compter ce que l'on thésaurise avant. Le plafond de bourse (`RULES.money.max`, refus `purse-full` en `commerces/index.ts:285`) deviendrait le seul frein. Les plafonds par commerçant limitent la production, pas la richesse accumulée. **Question ouverte, non approuvée.** Hypothèse prudente: Hautefonte et Combe-Veilleuse sont prévus comme puits (non vérifié, aucun prix écrit). Proposition: avant d'ouvrir Hautefonte, écrire dans le cahier un barème de puits récurrents (tenues saisonnières, améliorations de l'étage, un fonds de fête ou de halte financé par dons) pour absorber environ 60 à 70 € par jour en régime établi.

**I2. Le document d'économie contredit les données sur la pierre à aiguiser.** `economie-aubrune.md` ligne 11 (en rayon à l'épicerie? non: forge), ligne 16 (forge: « pierre à aiguiser » en rayon), ligne 86 (1,50 € à la forge) et ligne 126 (« une pierre à aiguiser par semaine ») décrivent une vente qui n'existe plus. La fiche `forge-cazals.json` ne la vend pas, et `commun/objets/pierre-a-aiguiser.json` est un objet orphelin: aucune source, aucun usage (seuls le test et la note de `margot-pierre.json` le citent). La meule affûte gratuitement jusqu'à 50 % de l'usure (`fabrication/reglages.ts:40`, `cap: 0.5`, `perTurn: 0.125`): l'entretien des outils ne coûte donc plus rien en argent; seule la réparation payée à la forge reste. Proposition: corriger les quatre lignes, supprimer l'objet orphelin (ou le garder délibérément pour un lot futur et l'écrire), et décider si le plafond de 50 % de l'affûtage gratuit est voulu (il rend la réparation payée utile, c'est bien).

**I3. Chaîne de jours de la maison: une valeur isolée.** `economie-aubrune.md` ligne 195 (salle d'eau jour 11) contre ligne 251 (jour 8, « écart à lever » ligne 200). Recalcul: en versant 62 € par jour au coffre (la moitié du revenu net, hypothèse du cahier), 156 + 123 + 310 + 463 + 816 = 1 868 € donnent exactement chambre jour 13, troisième pièce jour 21, étage jour 34, ce qui valide les valeurs du 5 décembre. Le jour 8 de la salle d'eau est donc cohérent avec la suite; le jour 11 ne l'est pas (300 € de chambre en deux jours exigerait 150 € par jour au coffre). Hypothèse: le jour 11 est la date d'ouverture de la chambre (scène de la trappe), pas celle de la salle d'eau. Proposition: écrire 8 dans la colonne du duo appliqué, ou préciser « payée à partir du jour 8 ».

### Mineur

**M1. Besoin du jour permanent chez Basile.** `menuiserie-cornu.json:183` (`dailyNeeds: ["buche"]`) et `prix.ts:122-127`: le besoin est tiré dans la liste; avec un seul candidat, c'est la bûche tous les jours, donc 2,10 € au lieu de 1,40 € (2,31 € à 3 cœurs). Le plafond de 35 € est alors atteint avec 16 bûches au lieu de 25: le revenu monte peu (le plafond reste), mais le « besoin du jour » n'en est plus un et le modèle de revenu (calculé sans besoin) est faux pour le premier acte, où ce comptoir est le débouché principal avant le train. Même cas, moins grave, pour le Fournil si sa liste se réduit. Proposition: faire racheter à Basile une seconde matière (pierre, 0,50 €) pour que le besoin alterne, ou documenter que le tarif de Basile est de fait 2,10 € et recaler la section 3.

**M2. Vente refusée en bloc au plafond.** `commerces/index.ts:281-284`: si le total d'une vente dépasse le reste du plafond, tout est refusé (`shop-cap-reached`) au lieu de vendre ce qui rentre. Avec un besoin x 1,5 et l'amitié (jusqu'à 1,65), un lot de 6 truites à 7,92 € se heurte à un reste de 40 €. Le joueur peut contourner en vendant moins, mais il ne sait pas combien. Proposition: vendre la part qui rentre, ou afficher le reste du jour dans l'écran de boutique (non vérifié: l'interface n'a pas été lue).

**M3. Lignes de rayon strictement dominées.** Un même meuble, même fonction, se vend plus cher dans un second commerce: bocaux de confiture 5,00 chez Odette contre 5,50 au Fournil et au café; boîtes à provisions 8,00 chez Mado contre 8,50 au Fournil et chez Basile; patère 9,00 contre 9,50; seau 4,00 contre 4,50; balai 4,00 contre 4,50 (Mado, rayon tournant); lampe de table 14,00 contre 15,00; lampe à pétrole 16,00 contre 17,00; panier à linge 7,00 contre 7,50; cadre ovale 8,00 contre 9,00; cadre paysage 10,00 contre 11,00; corbeille à pain 4,00 contre 4,50. Aucun n'est un piège grave (écart d'au plus 1 €, aucun rachat), mais ces lignes ne servent qu'à remplir le rayon. De plus, `prix.ts:156` ne retient du rayon tournant que l'objet, le prix et le stock: `payment` et `restockDays` sont perdus (documenté, README commerces), donc ces articles ne se paient que de la bourse, jamais du coffre. Proposition: assumer la dispersion (variété décorative) ou différencier les articles (variante, couleur) plutôt que le prix.

**M4. Savon à 1,3 contre le plafond de 1,25.** `besoins.json:5` (`maxBonus: 1.25`) contre `savon-parfume.json` (`soap.bond: 1.3`), `economie-aubrune.md` 4.4 (ligne 249): le moteur laisse le savon passer le plafond que CA-11 interdit (« aucun bonus cumulé ne dépasse 25 % »). Deux clauses du contrat se heurtent. Hypothèse prudente: appliquer 1,25, qui est la recommandation d'origine (8.5). Le coût est de 3 € par jour pour le duo et se justifie mal pour 5 points de bonus: avec 1,25 contre 1,2, le gain est déjà petit; à noter pour le client.

**M5. Poulailler agrandi non modélisé.** `commun/meubles/poulailler.json:19` porte un palier à 6 poules (fait `logement.poulailler.agrandi`); le modèle de revenu suppose 2 poules (doc section 3). Les œufs ne s'achètent nulle part, donc le gain reste borné par le plafond du Fournil (15 €) et celui du café (85 €), mais l'omelette parfaite (2 œufs donnent 2 omelettes, 5,60 € au café contre 2,00 € d'œufs) devient la meilleure transformation si les œufs sont nombreux. Non vérifié: rendement d'œufs par poule et condition d'agrandissement. À mesurer avant d'ouvrir le palier.

**M6. Demandes: récompenses parfois sous la valeur de revente.** `demandes/README.md`: Mado 2 bûches pour 2,00 € (2,80 € chez Basile), Léon un goujon pour 2 œufs (2,90 € au café), Jeanne 3 coquelicots pour 2 pommes. Perte de 0,80 à 1,80 €, compensée par le lien d'amitié (6 à 10 points). Plafond de 3 € et une demande par jour: aucun risque d'inflation, mais ces demandes ne se justifient que par l'amitié. Rien à faire; à surveiller si l'amitié perd de sa valeur après 3 cœurs (le bonus de 10 % est le seul gain mesurable).

### Documentation à tenir

**D1. Section 8.4 « rayon tournant (prêt, à brancher) » est dépassée.** Le rayon tournant est branché (`prix.ts:136`, champ `rotating` dans les cinq fiches). Les lignes 424 à 440 décrivent encore la proposition. À remplacer par ce qui tourne réellement, avec les saisons de chaque ligne.

**D2. Le tableau des jours (4.6) reste à moitié périmé.** Les colonnes duo tranquille et médian sont « non recalculé »; la maison est la seule chose que le client suit de près. Hypothèse: le script se relance après réparation (matrice point 4); en attendant, le recalcul à 62 € par jour ci-dessus peut servir de contrôle croisé.

## Ce qui est bien et ne doit pas bouger

- **Les plafonds du jour sont la vraie borne de l'économie.** Somme des plafonds: 20 + 15 + 85 + 10 + 8 + 35 + 6 = 179 € par jour. Le duo appliqué (133,60 €) vise 75 % du maximum théorique: pas de journée infinie, pas de course à l'efficacité. Le plafond est en euros et non en pièces: besoin du jour et amitié ne le font pas déborder, ils économisent du temps.
- **La pêche est la meilleure source par minute (environ 6 € par minute contre 4 pour les bûches ou les radis, 1 à 2 pour la tournée de berge) mais le café (85 €, partagé avec radis et omelettes) la contient.** Aucune stratégie dégénérée: les duos médian et appliqué gagnent pareil.
- **Le tableau des prix est une leçon de marché lisible**: le meilleur rachat est toujours chez le commerçant dont c'est le métier (œuf au Fournil, poisson au café, bûche chez Basile), et la même chose coûte moins cher chez le mauvais acheteur (truite 2,00 € à l'épicerie contre 7,20 € au café). Garder.
- **Cuisine 150 €: un vrai palier d'épargne sans blocage.** Les gains sont possibles avant le train (bûches, pierres, œufs, radis: environ 45 € par jour), personne n'est bloqué faute d'argent (tout gain a une source gratuite), et le robot paie au jour 10 contre une cible de 4 à 5 jours après l'annonce. Les trois leviers du document (4.2) sont à garder en réserve sans les appliquer.
- **La chaîne de la maison est cohérente avec le flux** (voir I3): 1 868 € à 62 € par jour donne 34 jours, la commande du samedi n'avance l'étage que d'environ trois jours.
- **Les garde-fous contre l'argent infini**: recettes dont tous les ingrédients s'achètent payées moins que leurs ingrédients, aucun commerçant ne rachète un meuble, un outil ou un repas spécial, un achat de la bourse du joueur n'est jamais rachetable plus cher (test `commerces-aubrune.test.ts`). Aucune boucle d'argent trouvée en recoupant les 7 fiches.
- **La tourte du quai à 12 € contre 7,20 € d'ingrédients** reste un confort, pas un placement; l'étal gratuit n'existe plus.
- **La commande du samedi à 1,25 fois le rachat** est stable sur trois paliers (57 à 63 €), sans plafond de commerçant mais sans table plus chère: ne pas retoucher.

## Valeurs à surveiller (sans cible écrite: « non jugé »)

- Le prix des tenues de Solange (9 à 28 €, 111 € la série): aucune cible dans le cahier consulté; je les juge faibles face à 127 € par jour, voir I1.
- La part du revenu allant au coffre commun (50 %): c'est le choix des joueurs, pas une règle; tous les jours de la maison en dépendent. Si un duo met 30 %, le cahier du doc donne les jours 33 et 41 pour les meubles seuls.

## Hypothèses prises

1. Faute de pouvoir demander, aucune valeur n'a été modifiée: tout est en proposition.
2. Les chiffres de production (poissons par minute, bûches par chêne, œufs par poule) sont ceux du document, non rejoués.
3. Le plafond de bourse (`RULES.money.max`) n'a pas été lu; la valeur exacte n'est pas citée.

## Contrôle des constats

Contrôle fait le 2026-12-05 par relecture des fiches et du code cités, après le retrait de la pierre à aiguiser de la vente et le changement de la demande de Margot (`margot-pierre.json`: une pierre plate, 2,00 €, qui remplace la pierre à aiguiser; la fiche s'en explique dans son champ `pourquoi`). Aucune simulation rejouée.

| Constat | Verdict | Raison |
|---|---|---|
| I1. Plus de puits d'argent après la maison | Confirmé, gravité à baisser | Les chiffres tiennent (`economie-aubrune.md` lignes 198 et 418: étage au jour 34 pour le duo appliqué; année de 56 jours). Mais le plafond de bourse n'est pas un frein: `CENTS_MAX = 10_000_000` (`src/donnees/schemas/communs.ts:21`, soit 100 000 €), non lu par la revue. Le constat est une question de design sur Hautefonte et Combe-Veilleuse, pas un défaut d'Aubrune seul. Le client a aussi décidé le 5 décembre (Q55) de garder le jeu tel quel. À traiter au cahier de Hautefonte, pas comme bloquant. |
| I2. Document contredit les données sur la pierre à aiguiser | Confirmé, avec numéros de ligne corrigés | Reste périmé dans `economie-aubrune.md`: ligne 15 (forge: « pierre à aiguiser » en rayon; la revue citait la ligne 16), ligne 86 (1,50 € à la forge), ligne 126, ligne 274 (offre payée sur place), ligne 296 (« vignette sans modèle »). Non cité par la revue: 274 et 296. Objet orphelin confirmé: `donnees/commun/objets/pierre-a-aiguiser.json`, sa vignette `assets/commun/interface/vignettes/pierre-a-aiguiser.svg` et le test `tests/commerces-aubrune.test.ts`, qui seul la cite. Meule: `reglages.ts:40`, `cap: 0.5`, `perTurn: 0.125`, exact. |
| I3. Jour de la salle d'eau (8 contre 11) | Confirmé | Ligne 200 du document le reconnaît (« écart à lever »); ligne 251 donne le jour 8, ligne 517 le jour 11. Le recalcul à 62 € par jour n'est pas rejoué ici, je ne le certifie pas. |
| M1. Besoin du jour permanent chez Basile | Confirmé | `menuiserie-cornu.json` ne rachète que `buche` (`buys`) et `dailyNeeds: ["buche"]` (ligne 183); `prix.ts:124` tire dans cette liste, donc besoin fixe. Plafond `dailyBuyCap: 3500` exact. Le prix à 2,10 € vient du calcul de la revue (1,40 x 1,5), non rejoué. |
| M2. Vente refusée en bloc au plafond | Confirmé | `commerces/index.ts:281-284`: si `capLeft < total`, refus `shop-cap-reached` sans vente partielle. Affichage du reste du jour dans l'interface non vérifié. |
| M3. Lignes de rayon dominées | Confirmé en partie | Le rayon tournant est bien branché (`rotating` présent dans les sept fiches), donc les doublons de prix existent. Les écarts de prix cités (seau, lampes, cadres) non recontrôlés un par un; la perte de `payment` et `restockDays` dans `prix.ts:156` non relue. Sans conséquence de jeu. |
| M4. Savon à 1,3 contre plafond 1,25 | Confirmé, mais voulu dans le code | `savon-parfume.json` porte `soap.bond: 1.3`; `besoins.json` porte `maxBonus: 1.25`. `jauges.ts:115-118` applique `Math.max(maxBonus, scent)` pour l'amitié: le dépassement est un choix du moteur, pas un oubli. Reste que le cahier (CA-11, ligne 714) dit « aucun bonus cumulé ne dépasse 25 % hors repas spécial »: écart entre contrat et moteur à trancher par le client (recommandation: écrire l'exception du savon dans CA-11). |
| M5. Poulailler à 6 poules non modélisé | Non vérifié | Pas relu dans ce contrôle. Constat laissé en l'état. |
| M6. Demandes sous la valeur de revente | Non vérifié, sans effet | Marginal (perte de 0,80 à 1,80 €), la revue le classe elle-même « rien à faire ». La demande de Margot a changé depuis (pierre à 2,00 €), le chiffre cité pour elle (2 bûches) n'est donc plus à jour si c'était la demande « mado-buches »; `mado-buches.json` existe toujours à part. |
| D1. Section 8.4 périmée | Non vérifié | Non relu. |
| D2. Tableau 4.6 à moitié périmé | Confirmé | Ligne 198: « non recalculé »; ligne 200 l'avoue. |

Réfutés: aucun. Seul changement de gravité proposé: I1 en « à décider avant Hautefonte » (aucun correctif Aubrune).
Point à ajouter à la liste de la revue: la revue ne cite pas les lignes 274 et 296 de la section pierre à aiguiser.
