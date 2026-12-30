#!/usr/bin/env bash
# Régénère le tramway d'Hautefonte (ville-tramway.glb et ses entrées du manifeste decors.json), avec
# ses contrôles. Quelques secondes. Les modèles des autres chaînes ne changent pas.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/tramway-ville/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
source "$ICI/../../construire-ou-arreter.sh"
SORTIES="$PAQUET/assets/commun/decors" construire_ou_arreter tramway-ville "^TRAMWAY|^FICHIER|^CONSTRUCTION" \
  duo-python "$ICI/construire_tramway.py" --sortie "$PAQUET/assets/commun/decors"
