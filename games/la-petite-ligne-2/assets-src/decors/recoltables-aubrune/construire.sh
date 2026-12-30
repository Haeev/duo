#!/usr/bin/env bash
# Régénère les récoltables d'Aubrune (GLB par famille, entrées du manifeste decors.json), puis les
# contrôle. Environ 10 secondes.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/recoltables-aubrune/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
source "$ICI/../../construire-ou-arreter.sh"
SORTIE="$PAQUET/assets/commun/decors"
SORTIES="$PAQUET/assets/commun/decors" construire_ou_arreter recoltables-aubrune "^RECOLTABLE|^FICHIER|^CONSTRUCTION" \
  duo-python "$ICI/construire.py" --sortie "$SORTIE" --cultures "$PAQUET/donnees/commun/cultures"
python3 "$ICI/verifier.py" "$SORTIE" "$PAQUET/donnees/commun"
