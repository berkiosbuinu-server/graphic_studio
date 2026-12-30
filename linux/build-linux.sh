#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$ROOT/desktop-tauri"
cd "$APP"

fail() { echo "[ERREUR] $*" >&2; exit 1; }
command -v node >/dev/null 2>&1 || fail "Node.js 22.18+ est requis."
command -v npm >/dev/null 2>&1 || fail "npm est requis."
command -v rustc >/dev/null 2>&1 || fail "Rust stable est requis (https://rustup.rs)."
command -v cargo >/dev/null 2>&1 || fail "Cargo est requis."
node -e 'const v=process.versions.node.split(".").map(Number);if(v[0]<22||(v[0]===22&&v[1]<18))process.exit(1)' || fail "Node.js 22.18+ minimum."

if [[ ! -d node_modules ]]; then
  echo "[1/4] Installation des dépendances Desktop..."
  npm ci
else
  echo "[1/4] Dépendances Desktop déjà présentes."
fi

echo "[2/4] Préparation du Studio, du Bridge, du compilateur et des ressources Linux..."
node scripts/prepare.mjs

echo "[3/4] Compilation des paquets Linux (AppImage, DEB, RPM)..."
npx tauri build --config src-tauri/tauri.linux.conf.json

echo "[4/4] Artefacts générés :"
find src-tauri/target/release/bundle -maxdepth 2 -type f \( -name '*.AppImage' -o -name '*.deb' -o -name '*.rpm' \) -print
