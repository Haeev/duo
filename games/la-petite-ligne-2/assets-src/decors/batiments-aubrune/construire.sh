#!/usr/bin/env bash
# Régénère les bâtiments d'Aubrune (un GLB par fiche, manifeste batiments.json) et le jeu de
# pièces, puis les contrôle. Environ 15 secondes.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/batiments-aubrune/construire.sh [id,id]
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
source "$ICI/../../construire-ou-arreter.sh"
FICHES="$PAQUET/donnees/lieux/aubrune/batiments"
SORTIE="$PAQUET/assets/lieux/aubrune/batiments"
mkdir -p "$SORTIE/pieces"
# Les empreintes disent de quelle fiche chaque modèle est sorti (`verifier.py`).
EMPREINTES="$ICI/empreintes.json"
export SORTIES="$SORTIE
$EMPREINTES"
FILTRE="^BATIMENT|^CONSTRUCTION|^PIECES"
if [ $# -ge 1 ]; then
  construire_ou_arreter batiments-aubrune "$FILTRE" \
    duo-python "$ICI/construire.py" --fiches "$FICHES" --sortie "$SORTIE" --empreintes "$EMPREINTES" --seulement "$1"
else
  construire_ou_arreter batiments-aubrune "$FILTRE" \
    duo-python "$ICI/construire.py" --pieces "$SORTIE/pieces/pieces-aubrune.glb" --fiches "$FICHES" --sortie "$SORTIE" --empreintes "$EMPREINTES"
fi
# Remet les JSON à la mise en forme du dépôt: la chaîne redonne ses fichiers versionnés tels quels.
(cd "$PAQUET" && pnpm exec prettier --log-level warn --write "$SORTIE/batiments.json")
python3 "$ICI/verifier.py" "$SORTIE" "$FICHES" "$PAQUET/donnees/lieux/aubrune/plan.json" "$EMPREINTES"
