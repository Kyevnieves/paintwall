#!/usr/bin/env bash
# fix-env.sh — PaintWall: diagnostica y arregla el entorno de desarrollo.
# Uso: bash scripts/fix-env.sh   (idempotente; ejecutar desde la raíz del repo)
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== PaintWall — chequeo de entorno =="
ok=1

node -v >/dev/null 2>&1 || { echo "✗ Node.js no está instalado (se necesita ≥ 20)"; ok=0; }
NODE_MAJOR=$(node -v 2>/dev/null | sed 's/v\([0-9]*\).*/\1/')
if [ -n "${NODE_MAJOR:-}" ] && [ "$NODE_MAJOR" -lt 20 ]; then echo "✗ Node $NODE_MAJOR detectado; se necesita ≥ 20"; ok=0; fi
npm -v >/dev/null 2>&1 || { echo "✗ npm no está instalado"; ok=0; }

if [ ! -d node_modules ]; then
  echo "→ node_modules ausente: instalando dependencias…"
  npm ci || npm install
fi

if [ ! -f .env.local ] && [ ! -f .env ]; then
  echo "→ Sin .env (correcto: la app es 100 % cliente, no necesita claves)."
fi

echo "→ verificando build…"
if npm run build >/tmp/pw-build.log 2>&1; then
  echo "✓ build correcto (dist/ generado)"
else
  echo "✗ build falló — ver /tmp/pw-build.log"; ok=0
fi

echo "→ verificando tests…"
if npm test >/tmp/pw-test.log 2>&1; then
  echo "✓ tests en verde"
else
  echo "✗ tests con fallos — ver /tmp/pw-test.log"; ok=0
fi

if [ "$ok" = 1 ]; then
  echo
  echo "== Entorno listo. Comandos: =="
  echo "  npm run dev        # desarrollo (http://localhost:5173)"
  echo "  npm run build      # producción en dist/"
  echo "  npm test           # tests unitarios"
  echo "  npm run preview    # servir dist/ localmente"
else
  echo
  echo "== Hubo problemas arriba. Resuélvelos y vuelve a correr: bash scripts/fix-env.sh"
  exit 1
fi
