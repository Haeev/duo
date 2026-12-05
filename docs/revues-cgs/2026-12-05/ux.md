# Revue UX de l'interface (2026-12-05)

Rôle: ux-designer (Claude Code Game Studios), méthode ux-review adaptée. Périmètre: `games/la-petite-ligne-2/src/interface`, version 0.23.0. Lecture seule, rien lancé: aucun écran n'a été vu en jeu, aucune capture examinée. Tout vient du code (`index.ts`, `carnet.ts`, `dialogue.ts`, `hud.ts`, `textes.ts`, `reglages.ts`, `touches.ts`, `README.md`) et du manifeste `duo-game.json`.

## Verdict d'ensemble: NEEDS REVISION (léger)

L'interface est mûre: textes centralisés et tutoyés, libellés de touches passés par `keyLabel`, refus écrits en clair, gardes contre les appuis involontaires, attente de l'autre joueur toujours dite. Aucun blocage franc. Mais la première demi-heure repose sur un seul filet (les bulles d'action, CA-30 non chronométré), et plusieurs touches de menu sont écrites en dur: elles ignorent la réaffectation et la disposition réelle. Où un joueur reste coincé sans comprendre: fermer un menu sur un Mac (Retour), découvrir G, C et B, et un refus générique « Pas possible ».

## Important

**I1. Fermer un menu dépend d'une seule touche, Retour (Backspace), absente de nombreux écrans en Échap.**
- `duo-game.json:62` (`back` = `Backspace` seul). `Escape` n'est géré que dans `atelier/ecran.ts:522`, `basse-cour/ecran.ts:292`, `chantier/ecran.ts:310`, `commande/ecran.ts:354`, `cuisine/index.ts:329`. Il ne l'est pas dans `carnet.ts:727`, `dialogue.ts:300`, `boutique/ecran.ts:795`, `editeur/editeur.ts:634`.
- Échec: une joueuse ouvre le carnet ou une boutique, cherche Échap (réflexe universel), rien ne se passe. Sur un clavier de Mac, la touche s'appelle « supprimer » et non « Retour ». Le pied de page dit « Retour », mais le libellé vient du code `Backspace` (`carnet.ts:399`, `476` en dur).
- Proposition: Échap ferme partout comme Retour, déclaré dans le manifeste (`keys: ["Backspace", "Escape"]`), libellé réel via `keyLabel`. Vérifier que `Backspace` n'efface pas un champ de saisie.

**I2. Touches de menu écrites en dur: la réaffectation et l'AZERTY réel sont contournés.**
- `carnet.ts:727` (`KeyC`), `735` (`KeyQ`, `KeyE`), `745-747` (`KeyP`, `KeyT`, `KeyV`), `index.ts:807-815` (`KeyG`, `KeyB`, `KeyC`), table `DIRS` `carnet.ts:73-80`. Alors que le manifeste déclare `notebook`, `glance`, `deco` (`duo-game.json:52-54`) et que `dialogue.ts` passe bien par `pad.is(...)`.
- Échec: si le client réaffecte C ou G (le SDK le permet), la bulle affichée dit une touche et le carnet en attend une autre. Sur une disposition non AZERTY (QWERTY portable de l'invitée en voyage), les libellés suivent `keyLabel`, mais les touches Z Q S D du carnet restent sur les codes physiques: cohérent seulement si le libellé l'est aussi.
- Proposition: faire lire `pad.is('notebook'|'glance'|'deco', code)` et ajouter des actions manifeste pour P, T, V, R, onglets. Test court: remapper `notebook` vers `KeyJ` et ouvrir le carnet.

**I3. Découverte des touches G, C, B: aucune introduction explicite dans le code de l'interface.**
- `README.md` (ligne « Touches (manifeste) ») les documente pour les développeurs; `textes.ts` ne contient aucun conseil de début de partie (recherche « tuto », « premiers pas », « conseil »: rien). Seul le mode déco a sa « carte d'accueil une fois par machine ».
- Échec: une joueuse neuve voit la barre, l'horloge et les jauges, mais ne sait pas que le carnet (quêtes, carte, réglages, taille d'interface, « Grand coup de pouce ») existe sur C, ni que G résume la quête. CA-30 (matrice, ligne 53) n'est prouvé que par script.
- Proposition: un rappel discret des touches C et G dans le HUD pendant la première heure (puis masqué, mémorisé dans la progression), plus l'icône de carnet cliquable. À valider par le chronométrage client du prologue.

## Moyen

**M1. Refus générique « Pas possible ».** `textes.ts:180` (`refusalDefault`) tombe dès qu'une clé de la simulation n'a pas de texte (`textes.ts:338`). Dure 1,6 s seulement (`reglages.ts:103`, `refusalMs`). Sans test qui force chaque clé de refus de la simulation à avoir son texte, un nouveau refus (lieux à venir) arrive muet. Proposition: test d'exhaustivité clés de refus contre `TEXTS.refusals`; allonger à environ 2,5 s pour un refus qui explique une règle (« Il manque des matériaux »).

**M2. Messages de bandeau brefs.** `reglages.ts:104` (`noticeMs: 4000`) pour des avis qui portent parfois une information à lire à deux (train, sac plein). Pas de journal des messages: une joueuse qui détourne le regard perd l'avis. Proposition: dernier avis rappelable dans le carnet (onglet Quêtes ou pied de page).

**M3. Taille de texte minimale.** `interface.css:106`, `609`, `1151` (0,6875 rem, soit 11 px à l'échelle de base) et plusieurs 0,75 à 0,8125 rem. Sur la machine de référence (1536x864 points, UHD, 125 %), les légendes de touches et jauges sont petites pour un écran regardé à distance de canapé. Le réglage de taille (`zoom`, `fitScale`) existe, mais sa découverte dépend du carnet (voir I3). Proposition: plancher à 0,8125 rem pour tout texte porteur d'information, et tester à l'échelle « petite » du réglage.

**M4. Tab par défaut.** `duo-game.json:45` met `slot-next` sur Tab; en carnet, Tab change de famille de collection (`README.md`). Pas de piège s'il est bien intercepté (`preventDefault`, `index.ts:816`), mais la navigation « tout au clavier » du navigateur (Tab vers les boutons) est volontairement remplacée par `tabindex=-1` partout (`carnet.ts:158`, `341`, `428`; `dialogue.ts:128`). Cohérent, à garder en sachant que le lecteur d'écran n'a pas de focus réel.

## Mineur

**m1. Différences hôte et invité.** Dans les fichiers lus, l'interface ne distingue pas hôte et invité (aucune occurrence de rôle réseau dans `interface/*.ts`); seuls « On attend {nom} » (`textes.ts` `prompt.waitOther`), les jetons « lu » des scènes et la fin de chapitre montrent l'autre. Bon. Point à vérifier en recette: la latence de l'invité (écho local `scene_gesture`, intention en attente) est invisible, donc un refus tardif de l'hôte pourrait arriver sans geste précédent clair. Non vérifié ici.

**m2. Couleurs et daltonisme.** Les besoins passent aussi par un texte d'état (`textes.ts:27`, `aria-label` de `hud.ts:249`), pas par la couleur seule: bien. Les jauges visuelles (`endurance.ts`) n'ont pas été examinées à ce sujet.

**m3. Écran de lecture.** `aria-live` sur dialogue, notices et annonces (`dialogue.ts:64`, `hud.ts:127`, `annonce.ts:194`): bonne base, jamais testée avec un lecteur d'écran; hypothèse: non requis par le client.

**m4. Libellé « Retour » au clavier de Mac.** À corriger avec I1 (afficher « Suppr » ou « Échap » selon la touche).

## Ce qui est bien et ne doit pas bouger

- Tous les textes de l'interface dans `textes.ts`, au tutoiement, avec formes inclusives courtes (« Occupé·e ») et raisons de refus de quatre mots au plus.
- `keyLabel` du SDK transmis à tous les écrans (`index.ts:170`, `main.ts:156`), repli AZERTY (`index.ts:152`): libellé de la touche réelle dans les bulles.
- Les gardes anti-appui involontaire: `openGuardMs` 300 ms, `choiceGuardMs` 600 ms (`reglages.ts:99`), Entrée pour trancher une décision à deux, Espace pour le reste (`dialogue.ts:167`, `garde-choix.ts`).
- Options de dialogue impossibles: restent visibles, tiretées, avec leur raison (`blockedText`); l'interface n'envoie rien quand elle sait que ça échouera (`equiper.ts`).
- Mouvement réduit respecté (`index.ts`, `prefers-reduced-motion` et réglage), taille d'interface avec `fitScale` pour petites fenêtres, banc `pnpm verifier-carnet`.
- Attente de l'autre joueur toujours écrite (« On attend Sacha », jetons « lu », fin de chapitre par joueur).
- Focus visible présent (`interface.css:84`), `capturing()` qui évite de marcher pendant un menu.

## Hypothèses

- Aucun écran lancé: prudence sur tout ce qui dépend du rendu réel (contraste, taille perçue).
- « Échap partout » est supposé acceptable au client; il ne contredit aucune décision lue.
- Les écrans non lus en détail (cuisine, pêche, quilles, musique, éditeur) peuvent avoir leurs propres écarts.

## Contrôle des constats

| Constat | Verdict | Raison |
|---|---|---|
| Fermer un menu: Retour seul, Échap absent de plusieurs écrans | confirmé (nuancé) | `duo-game.json:62` ne donne que Backspace à `back`, et dialogue.ts:300 et boutique/ecran.ts:795 testent `pad.is('back')` sans Escape; atelier, commande, basse-cour, chantier, cuisine, musique l'ont déjà, donc l'incohérence est réelle mais le carnet.ts:399/476 en dur est exact et l'éditeur gère Escape (editeur.ts:635), contrairement à l'énoncé. |
| Touches de menu en dur, contournant le manifeste et la réaffectation | confirmé | carnet.ts:727-747 teste `KeyC`, `KeyQ`, `KeyE`, `KeyP`, `KeyT`, `KeyV` en dur et index.ts:807-815 teste `KeyG`, `KeyB`, `KeyC` alors que notebook, glance et deco existent au manifeste (duo-game.json:52-54); aucun `pad.is('notebook')` dans src. |
| Aucune introduction explicite aux touches C, G et B | incertain | Aucun texte de conseil de début de partie n'apparaît dans textes.ts ni hud.ts, mais je n'ai pas lu les dialogues de quête ni le premier lieu, qui peuvent introduire C et G; CA-30 reste à confirmer par chronométrage humain. |
