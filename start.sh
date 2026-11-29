#!/usr/bin/env sh
# Serves Hisaab on http://localhost:8080 (needed for receipt scanning and install-to-home-screen).
cd "$(dirname "$0")"
PORT="${1:-8080}"
echo "Hisaab is running at http://localhost:$PORT  (press Ctrl+C to stop)"
if command -v python3 >/dev/null 2>&1; then exec python3 -m http.server "$PORT" --bind 127.0.0.1
elif command -v python >/dev/null 2>&1; then exec python -m SimpleHTTPServer "$PORT"
else exec npx --yes http-server -p "$PORT" -a 127.0.0.1; fi
