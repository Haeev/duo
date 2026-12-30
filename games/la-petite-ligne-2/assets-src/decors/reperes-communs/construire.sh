#!/usr/bin/env bash
# Construit les repères de fouille communs (commun-reperes.glb) et les contrôle.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/reperes-communs/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
source "$ICI/../../construire-ou-arreter.sh"
SORTIE="$PAQUET/assets/commun/decors"
CHAINE="$ICI/../recoltables-aubrune"
SORTIES="$PAQUET/assets/commun/decors" construire_ou_arreter reperes-communs "^RECOLTABLE|^FICHIER|^CONSTRUCTION" \
  duo-python "$CHAINE/construire.py" --gabarits "$ICI/reperes.toml" --sortie "$SORTIE" --cultures "$PAQUET/donnees/commun/cultures"
python3 "$CHAINE/verifier.py" "$SORTIE" "$PAQUET/donnees/commun" --source reperes-communs
