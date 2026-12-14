#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp ".env.example" ".env"
fi

if [ ! -d "node_modules/vite" ]; then
  echo "Inasakinisha vifurushi (npm install)..."
  npm install --legacy-peer-deps
fi

if [ ! -f "dist/index.html" ]; then
  echo "Inajenga mfumo wa uzalishaji (npm run build)..."
  npm run build
fi

export NODE_ENV=production
echo "Inawasha seva ya BandoLink kwenye http://localhost:3000 (Public: https://bandokink.net)..."
exec npx tsx server.ts
