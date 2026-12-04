#!/usr/bin/env bash
# Captures de contrôle des modèles du lot « revue 2b » (douche en cabine, roseaux, nénuphars, bois
# échoué, bêche, arrosoir, coursier du moulin; rendu encré du jeu, en logiciel), puis conversion en
# WEBP dans docs/jeux/jeu-1/refonte/captures/modeles-revue-2b-2026-12-04/.
# Usage: bash games/la-petite-ligne-2/assets-src/decors/recoltables-aubrune/planche/revue2b.sh [port]
# Ne rien construire dans le paquet pendant les captures: Vite rechargerait la page.
# PLANCHE_SEULES="douche-sud douche-est" ne refait que ces vues.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../../.." && pwd)"
DEPOT="$(cd "$PAQUET/../.." && pwd)"
PORT="${1:-5958}"
BRUT="${TMPDIR:-/tmp}/revue2b-brut"
SORTIE="$DEPOT/docs/jeux/jeu-1/refonte/captures/modeles-revue-2b-2026-12-04"
mkdir -p "$BRUT" "$SORTIE"
cd "$PAQUET"
if ! curl -s -o /dev/null "http://localhost:$PORT/"; then
  npx vite --port "$PORT" --strictPort >"$BRUT/vite.log" 2>&1 &
  SERVEUR=$!
  trap 'kill $SERVEUR 2>/dev/null || true' EXIT
  until curl -s -o /dev/null "http://localhost:$PORT/"; do sleep 1; done
fi
python3 "$ICI/revue2b.py" vues "$BRUT/vues.json"
SEULES="${PLANCHE_SEULES:-}"
NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}" node "$ICI/capturer.cjs" "http://localhost:$PORT" "$BRUT" "$BRUT/vues.json" $SEULES
for png in "$BRUT"/*.png; do
  python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], 'WEBP', quality=88)" "$png" "$SORTIE/$(basename "${png%.png}").webp"
done
