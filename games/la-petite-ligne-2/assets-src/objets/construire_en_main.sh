#!/usr/bin/env bash
# Régénère les outils tenus en main (en-main.glb et en-main.json), puis les met en forme et les contrôle.
# Usage: bash games/la-petite-ligne-2/assets-src/objets/construire_en_main.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../.." && pwd)"
source "$ICI/../construire-ou-arreter.sh"
SORTIES="$PAQUET/assets/commun/objets" construire_ou_arreter "objets en main" "^EN_MAIN" \
  duo-python "$ICI/en_main.py" "$PAQUET/assets/commun/objets"
cd "$PAQUET"
pnpm exec prettier --log-level warn --write assets/commun/objets/en-main.json
python3 "$ICI/verifier_en_main.py" "$PAQUET/assets/commun/objets"
