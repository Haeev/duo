#!/usr/bin/env bash
# La marche et les maillages d'Aubrune et d'Hautefonte, d'une version du code à l'autre (ADR 0028).
#   bash outils/comparer-sans-etages.sh <avant> [<après>=HEAD]
# Les deux versions lisent les MÊMES données, celles d'<avant>: seul le code est comparé. Tout se
# passe dans deux copies de travail jetables, sous un dossier temporaire; la vôtre n'est pas touchée.
set -euo pipefail

avant=$(git rev-parse --verify "${1:?donner la version d avant, par exemple 6c30e350}^{commit}")
apres=$(git rev-parse --verify "${2:-HEAD}^{commit}")
racine=$(git rev-parse --show-toplevel)
jeu=games/la-petite-ligne-2
# Les essais viennent de la copie d'où l'on lance la commande: la version d'avant ne les a pas.
essais=(aides-marche.ts aides-reference.ts rendu/aides-empreinte.ts longues/sans-etages.longue.ts)
donnees=("$jeu/donnees" "$jeu/donnees-src/lieux/aubrune" "$jeu/donnees-src/lieux/hautefonte" "$jeu/assets")

atelier=$(mktemp -d)
ranger() {
  git -C "$racine" worktree remove --force "$atelier/avant" 2>/dev/null || true
  git -C "$racine" worktree remove --force "$atelier/apres" 2>/dev/null || true
  echo "relevés gardés dans $atelier/releves"
}
trap ranger EXIT

preparer() { # <nom> <commit>
  git -C "$racine" worktree add --quiet --detach "$atelier/$1" "$2"
  git -C "$atelier/$1" rm -rq --cached -- "${donnees[@]}"
  (cd "$atelier/$1" && rm -r -- "${donnees[@]}")
  git -C "$atelier/$1" checkout --quiet "$avant" -- "${donnees[@]}"
  for essai in "${essais[@]}"; do cp "$racine/$jeu/tests/$essai" "$atelier/$1/$jeu/tests/$essai"; done
  (cd "$atelier/$1" && pnpm install --frozen-lockfile --prefer-offline >/dev/null)
}
jouer() { # <nom>
  (cd "$atelier/$1/$jeu" && LPL2_RELEVES="$atelier/releves" npx vitest run \
    --config vitest.longues.config.ts sans-etages)
}

preparer avant "$avant"
preparer apres "$apres"
echo "== relevé sur $avant"
LPL2_REFAIRE=1 jouer avant
echo "== comparaison de $apres"
jouer apres
echo "ÉGAL: rien n'a bougé à Aubrune ni à Hautefonte entre $avant et $apres"
