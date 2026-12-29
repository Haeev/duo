#!/usr/bin/env bash
# Régénère le chantier de l'ouest et la boîte à livres (ville-chantier.glb et ses entrées de decors.json), avec ses contrôles.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/chantier-ville/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
duo-python "$ICI/construire_chantier.py" --sortie "$PAQUET/assets/commun/decors" --meubles "$PAQUET/donnees/commun/meubles" 2>&1 \
  | { grep -E "^VILLE|^FICHIER|^CONSTRUCTION|Error|Traceback|^  File|SystemExit" || true; }
