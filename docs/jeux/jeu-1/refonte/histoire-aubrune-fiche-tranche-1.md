# Aubrune, histoire: fiche de la tranche 1 réduite, « Deux récits »

Auteur: game designer, 2026-12-30. **Proposition**, rien n'entre dans le jeu sans le oui du client (question 82). Contient des secrets du chapitre. Détail: `histoire-aubrune-passe-2.md` (textes en 3, reprise en 6.4). Lecture du code et des données: rien n'a été exécuté.

**Le format de sauvegarde peut-il rester le même ? Oui, le format 3, celui du code actuel.** Une condition: ce code n'est pas publié, le client joue en 0.24.0, au format 2. **On publie donc d'abord le jeu actuel, seul, puis la tranche 1.** Sinon le retour arrière reste coupé, par le passage de 2 à 3 et non par l'histoire.

## Ce qui change pour les joueurs, étape par étape

| Étape | Ce qu'ils voient | Pourquoi le format ne bouge pas |
|---|---|---|
| `quai` | deux billets différents | un texte changé, même nombre de temps |
| `souper` | table mise pour deux, chacun lit un indice, Odette interroge | scène neuve; même fait de fin (`soupe-servie`) |
| `abattre`, `cuisine` | 4 bûches au lieu de 6; plus aucune pour la cuisine, on entre voir le chantier | une condition d'étape changée, mêmes effets |
| `premiere-nuit`, `reponse` | l'un voit la lueur, l'autre Firmin de dos, en pantoufles; il ne dit rien avant 7 h | une mimique devient une ligne, même nombre de temps |
| `version-ambroise`, `version-firmin` | chacun la sienne, en même temps | un fait de plus par joueur |
| `odette-sait` | Jeanne parie; chacun répond avec ce que l'autre a entendu; deux essais | scène neuve; l'étape garde son nom et son fait |
| `oeuf` à `confidence` | Honorine interroge celui qui n'a pas porté l'œuf | dialogues complétés |
| `aveu-ambroise`, puis `aveu-firmin` | il faut demander à voir la feuille; Firmin la lit | un fait de plus; l'un après l'autre |
| six scènes | le narrateur ne dit plus « vous comparez à voix haute » | un texte changé, même nombre de temps |

**Ne change pas**: 88 étapes, aucune ajoutée ni retirée; 39 conversations deviennent 38; 31 bûches deviennent 23. **Remis à la tranche 2**: lettres échangées, logique du train, frênes, guérite, deux ventes ouvertes ensemble, emplois du temps des réconciliés.

## Les retouches du moteur: quatre, au lieu de six

1. **Réponse jugée à deux**: les deux justes, sinon une erreur commune; essais comptés dans un fait.
2. **Rôle d'après un fait**: qui a entendu Firmin, qui a entendu Ambroise.
3. **Relance**: une réplique d'aide au bout d'une minute, une autre au dernier essai raté.
4. **Carnet**: la conversation de l'autre reste cachée tant que l'étape n'est pas franchie.

Aucune n'ajoute de champ à la sauvegarde: c'est la règle à tenir. Si une seule en demande un, on s'arrête et on le dit.

## Les parties d'essai à fabriquer

Avec le code de la 0.24.0 (commit `a8a240a`, robot `saveOf`), jamais avec le code actuel. **Déjà là: 2** (`souper-ouvert`, `commande-avant`). **À fabriquer: 24.**

- Acte 1 (5): `quai`, scène au billet; `premiere-nuit` à 4 h 50; la même, scène à la lueur; `reponse` à 5 h 20; `abattre` avec 5 bûches.
- Acte 2 (13): `cuisine` avec 6 bûches; `version-ambroise` ouverte; `version-firmin` ouverte, Ambroise entendu par un, puis par deux; `odette-sait` ouverte, une version chacun, puis les deux au même; `oeuf`; `marthe-oeuf`, l'autre venu les mains vides; `confidence`, Marthe entendue par un, puis par deux; les deux aveux ouverts; Ambroise fait, Firmin non; Firmin fait, Ambroise non.
- Narrateur (6): `la-trappe`, `la-cachette-d-emile`, `la-felee-sonne`, `le-sac-postal`, `la-sixieme-lettre`, `la-soupe-a-quatre-mains`, arrêtées sur la ligne changée.

Trois épreuves pour chacune: elle s'ouvre et se finit en tranche 1; écrite par la tranche 1, elle se rouvre et se finit **avec le jeu d'avant**; même chose, fermée au milieu d'une scène neuve (le code actuel abandonne une scène inconnue sans bloquer: lu, à prouver).

## Ce que la séance doit juger

Deux débuts préparés: le premier soir, et l'acte 2 devant la pendule. Une heure environ. On regarde, on n'explique pas.

1. Se parlent-ils pour répondre, ou l'un lit-il l'écran de l'autre ? Est-ce plus drôle ou moins ?
2. Trouvent-ils la minute eux-mêmes ? En combien d'essais ? Sont-ils fiers, ou soulagés ?
3. Être renvoyé (« Envoie-moi ta moitié ») amuse-t-il, ou agace-t-il ?
4. Le lendemain, savent-ils raconter l'histoire de la minute ?
5. Voir Firmin sur le quai: intrigue, ou réponse donnée trop tôt ?

## Ce qui fait renoncer

- **Avant la séance**: une partie d'essai qui ne se rouvre pas ou ne se finit pas, dans un sens ou dans l'autre; un champ ajouté à la sauvegarde; un joueur bloqué seul.
- **Après la séance**: ils répondent au hasard ou sans se parler aux deux scènes; ou ils préfèrent la version d'aujourd'hui. Alors les tranches 2 et 3, bâties sur la même idée, ne se produisent pas.
- **Revenir en arrière**: une version au numéro plus haut, avec l'ancien contenu. Même format: la partie continue, rien à reprendre, rien de perdu.
