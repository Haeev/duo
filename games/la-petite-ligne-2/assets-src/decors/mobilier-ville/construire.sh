#!/usr/bin/env bash
# Régénère le mobilier de ville (ville-mobilier.glb et ses entrées du manifeste decors.json), avec
# ses contrôles. Quelques secondes. Les modèles des autres chaînes ne changent pas.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/mobilier-ville/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
duo-python "$ICI/construire_ville.py" --sortie "$PAQUET/assets/commun/decors" --meubles "$PAQUET/donnees/commun/meubles" 2>&1 \
  | grep -E "^VILLE|^FICHIER|^CONSTRUCTION|Error|Traceback|^  File|SystemExit|inconnue" || true
test -f "$PAQUET/assets/commun/decors/ville-mobilier.glb"
