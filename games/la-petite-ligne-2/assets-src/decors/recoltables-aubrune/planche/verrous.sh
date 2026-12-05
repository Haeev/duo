#!/usr/bin/env bash
# Planche des douze verrous d'Aubrune, fermé et ouvert côte à côte (12 vues, quelques minutes).
# Usage: bash .../planche/verrous.sh <dossier des captures> <sortie.webp> [port]
# Ne rien construire dans le paquet pendant les captures: Vite rechargerait la page.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../../.." && pwd)"
VUES="$1"
SORTIE="$2"
PORT="${3:-5938}"
mkdir -p "$VUES"
cd "$PAQUET"
if ! curl -s -o /dev/null "http://localhost:$PORT/"; then
  npx vite --port "$PORT" --strictPort >"$VUES/vite.log" 2>&1 &
  SERVEUR=$!
  trap 'kill $SERVEUR 2>/dev/null || true' EXIT
  until curl -s -o /dev/null "http://localhost:$PORT/"; do sleep 1; done
fi
python3 "$ICI/verrous.py" vues "$VUES/vues.json"
NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}" node "$ICI/capturer.cjs" "http://localhost:$PORT" "$VUES" "$VUES/vues.json"
python3 "$ICI/verrous.py" planche "$VUES" "$SORTIE"
