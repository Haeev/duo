#!/usr/bin/env bash
# Régénère le mobilier de ville (ville-mobilier.glb et ses entrées du manifeste decors.json), avec
# ses contrôles. Quelques secondes. Les modèles des autres chaînes ne changent pas.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/mobilier-ville/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
source "$ICI/../../construire-ou-arreter.sh"
construire_ou_arreter mobilier-ville "^VILLE|^FICHIER|^CONSTRUCTION" \
  duo-python "$ICI/construire_ville.py" --sortie "$PAQUET/assets/commun/decors" --meubles "$PAQUET/donnees/commun/meubles"
test -f "$PAQUET/assets/commun/decors/ville-mobilier.glb"
