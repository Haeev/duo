#!/usr/bin/env bash
# Construit les repères de fouille communs (commun-reperes.glb) et les contrôle.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/reperes-communs/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
SORTIE="$PAQUET/assets/commun/decors"
CHAINE="$ICI/../recoltables-aubrune"
duo-python "$CHAINE/construire.py" --gabarits "$ICI/reperes.toml" --sortie "$SORTIE" --cultures "$PAQUET/donnees/commun/cultures" 2>&1 \
  | grep -E "^RECOLTABLE|^FICHIER|^CONSTRUCTION|Error|Traceback|^  File" || true
python3 "$CHAINE/verifier.py" "$SORTIE" "$PAQUET/donnees/commun" --source reperes-communs
