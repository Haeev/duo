# L'audience: prototype gris du conseil, manche 1 (2026-12-30, en pause)

Hors du jeu: aucun registre, aucun lieu, aucune quête n'y mène. Cahier (secrets du chapitre):
`docs/jeux/jeu-1/refonte/hautefonte/13-fiche-prototype-conseil.md`. Textes: seulement dans
`donnees/_gabarits/audience.jsonc`. Essai: `pnpm dev`, deux fenêtres du même navigateur sur
`/src/interface/audience/demo/conseil.html`, `?role=hote&variante=une|deux|apartes|paire` (`#robot`
pour les robots) et `?role=invite`; touches en tête de `conseil.ts`. Tableaux: `AUDIENCE_TABLE=1 pnpm
vitest run tests/audience.test.ts --testTimeout 390000 --disable-console-intercept`.

## Mesures et pistes (robots, vitesses supposées, aucun humain)

- Forme: les deux postes travaillent et ont besoin de l'autre. Seuls, 0 % de paires justes du premier coup; à deux, 75 à 81 %.
- Lecture: 47 % du temps au pupitre, 51 % dans la salle; les mains, 4 % et 18 %.
- Pire attente d'affilée (seuil 30 s): 15 et 19 s entre ordinaires, 50 à 78 s avec un joueur très lent.
- Essais jusqu'à la bonne paire: 1,2 à 1,3 en se parlant; muet, 2,2 si le siège nomme la moitié, 9 à 10 s'il juge la paire (`paire`).
- Un joueur peut dicter: l'autre lui lit ses choix et obéit (194 s au lieu de 178). Rien ne l'empêche.
- Piste 1, la lecture: des notes et des apports dessinés, le cornet en voix ou en bruits, et non en phrases.
- Piste 2, l'attente: de quoi s'occuper les mains au poste qui attend; une phrase par siège est épuisée dès la première question. L'aide à 80 s doit viser celui qui cherche, pas celui qui attend l'indice.
- Piste 3, l'erreur: elle redonne l'indice tout haut, donc on finit sans se parler. La dire au seul joueur de l'autre moitié.
- Témoin abandonné (`ef5d2391f`, une barre et un dossier séparés par une cloison): la barre attendait 72 % du temps.
