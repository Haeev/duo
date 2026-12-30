#!/usr/bin/env bash
# Régénère tous les objets (un GLB par famille et index.json) puis les contrôle.
# Usage: bash games/la-petite-ligne-2/assets-src/objets/construire.sh [--planche]
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../.." && pwd)"
source "$ICI/../construire-ou-arreter.sh"
SORTIES="$PAQUET/assets/commun/objets" construire_ou_arreter objets "^OBJETS" \
  duo-python "$ICI/construire_objets.py" "$PAQUET/assets/commun/objets"
python3 "$ICI/verifier_objets.py" "$PAQUET/assets/commun/objets"
if [ "${1:-}" = "--planche" ]; then
  SUITE="les objets, eux, sont construits et contrôlés" SORTIES="$ICI/planches" \
    construire_ou_arreter "planche des objets" "^PLANCHE" \
    duo-python "$ICI/planche_objets.py" "$PAQUET/assets/commun/objets" "$ICI/planches/planche-objets.png"
fi
