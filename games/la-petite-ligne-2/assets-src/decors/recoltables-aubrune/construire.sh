#!/usr/bin/env bash
# Régénère les récoltables d'Aubrune (GLB par famille, entrées du manifeste decors.json), puis les
# contrôle. Environ 10 secondes.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/recoltables-aubrune/construire.sh
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
SORTIE="$PAQUET/assets/commun/decors"
JOURNAL="$(mktemp)"
trap 'rm -f "$JOURNAL"' EXIT
# Une construction qui échoue s'arrête là et montre tout ce qu'elle a dit: sinon le contrôle relirait
# les anciens fichiers et finirait par « 0 erreur(s) ».
if ! duo-python "$ICI/construire.py" --sortie "$SORTIE" --cultures "$PAQUET/donnees/commun/cultures" >"$JOURNAL" 2>&1; then
  cat "$JOURNAL" >&2
  echo "CONSTRUCTION recoltables-aubrune: échec, rien n'est contrôlé" >&2
  exit 1
fi
grep -E "^RECOLTABLE|^FICHIER|^CONSTRUCTION" "$JOURNAL" || true
python3 "$ICI/verifier.py" "$SORTIE" "$PAQUET/donnees/commun"
