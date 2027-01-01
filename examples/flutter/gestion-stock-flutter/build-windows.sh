#!/usr/bin/env sh
set -eu
command -v flutter >/dev/null 2>&1 || { echo "Flutter introuvable. Installez Flutter et configurez PATH." >&2; exit 1; }
flutter pub get
flutter build windows --release
printf 'Build terminé. Voir build/windows/x64/runner/Release\n'
