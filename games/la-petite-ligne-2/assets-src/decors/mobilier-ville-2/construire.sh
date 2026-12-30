#!/usr/bin/env bash
# Régénère le mobilier des places (ville-places.glb et ses entrées de decors.json), avec ses contrôles.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/mobilier-ville-2/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
source "$ICI/../../construire-ou-arreter.sh"
SORTIES="$PAQUET/assets/commun/decors" construire_ou_arreter mobilier-ville-2 "^VILLE|^FICHIER|^CONSTRUCTION" \
  duo-python "$ICI/construire_places.py" --sortie "$PAQUET/assets/commun/decors" --meubles "$PAQUET/donnees/commun/meubles"
