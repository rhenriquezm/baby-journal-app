#!/bin/bash
# Genera release/bebe-diario.zip listo para subir a cPanel:
#   server/ (sin node_modules ni .env) + client/dist (cliente ya compilado)
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.nvm/versions/node/v24.24.0/bin:$PATH"   # ajusta a tu Node (20.19+ para compilar el cliente)
(cd client && npm ci && node node_modules/vite/bin/vite.js build)
rm -rf release && mkdir -p release/bebe-diario/client
cp -R server release/bebe-diario/server
rm -rf release/bebe-diario/server/node_modules release/bebe-diario/server/.env
cp -R client/dist release/bebe-diario/client/dist
(cd release && zip -qr bebe-diario.zip bebe-diario)
echo "Listo: release/bebe-diario.zip ($(du -h release/bebe-diario.zip | cut -f1))"
