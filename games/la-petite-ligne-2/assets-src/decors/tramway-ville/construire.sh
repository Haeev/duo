#!/usr/bin/env bash
# Régénère le tramway d'Hautefonte (ville-tramway.glb et ses entrées du manifeste decors.json), avec
# ses contrôles. Quelques secondes. Les modèles des autres chaînes ne changent pas.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/tramway-ville/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
duo-python "$ICI/construire_tramway.py" --sortie "$PAQUET/assets/commun/decors" 2>&1 \
  | { grep -E "^TRAMWAY|^FICHIER|^CONSTRUCTION|Error|Traceback|^  File|SystemExit|inconnue|déjà pris" || true; }
