#!/usr/bin/env bash
# Captures de la reprise des 18 derniers modèles de `a_reprendre` (10 vues, environ 3 minutes).
# Usage: bash .../planche/modeles-repris.sh <dossier des captures> [port]
# Une fois pour les GLB d'avant, une fois pour ceux d'après, puis la planche:
#   python3 .../planche/modeles_repris.py planche <avant> <après> docs/jeux/jeu-1/refonte/captures/modeles-repris-2026-12-05
# Ne rien construire dans le paquet pendant les captures: Vite rechargerait la page.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../../.." && pwd)"
VUES="$1"
PORT="${2:-5937}"
mkdir -p "$VUES"
cd "$PAQUET"
if ! curl -s -o /dev/null "http://localhost:$PORT/"; then
  npx vite --port "$PORT" --strictPort >"$VUES/vite.log" 2>&1 &
  SERVEUR=$!
  trap 'kill $SERVEUR 2>/dev/null || true' EXIT
  until curl -s -o /dev/null "http://localhost:$PORT/"; do sleep 1; done
fi
python3 "$ICI/modeles_repris.py" vues "$PAQUET/assets/commun/decors/decors.json" "$VUES/vues.json"
NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}" node "$ICI/capturer.cjs" "http://localhost:$PORT" "$VUES" "$VUES/vues.json" ${PLANCHE_SEULES:-}
