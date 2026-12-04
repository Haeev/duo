#!/usr/bin/env bash
# Planches de contact des gestes dans le rendu encré de l'aperçu (une par geste, WebP).
# Usage: bash games/la-petite-ligne-2/assets-src/personnages/planche-encre/planche_gestes.sh <dossier de sortie> [geste,geste]
# Comme planche.sh: Vite à soi sur un port libre, sans rechargement; VUES_DIR=<dossier> garde les captures.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PAQUET="$(cd "$ICI/../../.." && pwd)"
SORTIE="$(mkdir -p "$1" && cd "$1" && pwd)"
IDS="${2:-}"
VUES="${VUES_DIR:-$(mktemp -d)}"
mkdir -p "$VUES"
cd "$PAQUET"
PORT="$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
npx vite --config "$ICI/vite.planche.config.mjs" --port "$PORT" --strictPort >"$VUES/vite.log" 2>&1 &
SERVEUR=$!
trap 'kill $SERVEUR 2>/dev/null || true; pkill -f "vite.planche.config.mjs --port $PORT --strictPort" 2>/dev/null || true' EXIT
trap 'exit 143' TERM INT
until curl -s -o /dev/null "http://localhost:$PORT/"; do sleep 1; done
duo-python "$ICI/planche_gestes.py" vues "$VUES/vues.json" $IDS 2>/dev/null
NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}" node "$ICI/capturer.cjs" "http://localhost:$PORT" "$VUES" "$VUES/vues.json"
duo-python "$ICI/planche_gestes.py" monter "$VUES" "$SORTIE" $IDS 2>/dev/null | grep -v "^Read\|^Info"
echo "captures: $VUES"
