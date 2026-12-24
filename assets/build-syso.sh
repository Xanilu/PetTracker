#!/usr/bin/env bash
# Erzeugt ../rsrc_windows_amd64.syso (Icon + Versionsinfo für die Windows-exe).
# Benötigt nur windres (Linux: sudo apt install binutils-mingw-w64-x86-64), keinen C-Compiler.
# Nutzung:  ./build-syso.sh 1.2.0
set -euo pipefail
cd "$(dirname "$0")"
VERSION="${1:-1.0.0}"; VERSION="${VERSION#v}"; CORE="${VERSION%%-*}"
IFS=. read -r A B C <<< "$CORE"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
sed -e "s/VER_COMMA/${A:-0},${B:-0},${C:-0},0/g" -e "s/VER_STR/\"${VERSION}\"/g" app.rc > "$TMP/app.rc"
cp icon.ico "$TMP/icon.ico"
printf '#!/bin/sh\nfor last; do :; done\ncat "$last"\n' > "$TMP/nop.sh"; chmod +x "$TMP/nop.sh"   # Präprozessor wird nicht gebraucht
( cd "$TMP" && x86_64-w64-mingw32-windres --preprocessor="$TMP/nop.sh" -O coff -i app.rc -o "$OLDPWD/../rsrc_windows_amd64.syso" )
echo "rsrc_windows_amd64.syso für Version ${VERSION} erzeugt"
