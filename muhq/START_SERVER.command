#!/bin/bash
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo 'Node not found. Open OPEN_MuHQ.html instead, or install Node 22.13+.'; exit 1; fi
if ! node -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<22||(a===22&&b<13))process.exit(1);require('node:sqlite')"; then echo 'Node 22.13+ with SQLite is required. Open OPEN_MuHQ.html for the local edition.'; exit 1; fi
port=3000
if curl -fsS --max-time 1 "http://127.0.0.1:$port/" >/dev/null 2>&1; then port=3001; fi
export PORT="$port" HOST=127.0.0.1
node server.mjs --personal & pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in $(seq 1 50); do
  if ! kill -0 "$pid" 2>/dev/null; then echo 'Server could not start. Use OPEN_MuHQ.html or see the error above.'; exit 1; fi
  if curl -fsS --max-time 1 "http://127.0.0.1:$port/" >/dev/null 2>&1; then
    echo "Open http://127.0.0.1:$port/ — leave this terminal open."
    if command -v open >/dev/null 2>&1; then open "http://127.0.0.1:$port/" || true; fi
    wait "$pid"; exit $?
  fi
  sleep .2
done
echo 'Server failed to respond.'; exit 1
