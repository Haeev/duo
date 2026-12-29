#!/usr/bin/env bash
# Régénère tout le catalogue des personnages (GLB par emplacement, catalogue.json, morphologies.json).
# Usage: bash games/la-petite-ligne-2/assets-src/personnages/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../.." && pwd)"
source "$ICI/../construire-ou-arreter.sh"
construire_ou_arreter personnages "^CATALOGUE|^GESTES|^CLIPS|^SONDE" \
  duo-python "$ICI/construire_catalogue.py" "$PAQUET/assets/commun/personnages" "$PAQUET/donnees/commun/personnages"
python3 "$ICI/verifier_catalogue.py" "$PAQUET/assets/commun/personnages" "$PAQUET/donnees/commun/personnages"
