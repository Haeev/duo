#!/usr/bin/env bash
# Construit les repères de fouille communs (commun-reperes.glb) et les contrôle.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/reperes-communs/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
SORTIE="$PAQUET/assets/commun/decors"
CHAINE="$ICI/../recoltables-aubrune"
JOURNAL="$(mktemp)"
trap 'rm -f "$JOURNAL"' EXIT
# Une construction qui échoue s'arrête là et montre tout ce qu'elle a dit: sinon le contrôle relirait
# les anciens fichiers et finirait par « 0 erreur(s) ».
if ! duo-python "$CHAINE/construire.py" --gabarits "$ICI/reperes.toml" --sortie "$SORTIE" --cultures "$PAQUET/donnees/commun/cultures" >"$JOURNAL" 2>&1; then
  cat "$JOURNAL" >&2
  echo "CONSTRUCTION reperes-communs: échec, rien n'est contrôlé" >&2
  exit 1
fi
grep -E "^RECOLTABLE|^FICHIER|^CONSTRUCTION" "$JOURNAL" || true
python3 "$CHAINE/verifier.py" "$SORTIE" "$PAQUET/donnees/commun" --source reperes-communs
