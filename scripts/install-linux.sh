#!/usr/bin/env bash
# Installerar Väv (AppImage) för den inloggade användaren och lägger den i programmenyn.
# Användning:  curl -fsSL https://raw.githubusercontent.com/Lillkillen46/Vav/main/scripts/install-linux.sh | bash
set -euo pipefail

REPO="Lillkillen46/Vav"
BIN="$HOME/.local/bin"
APPS="$HOME/.local/share/applications"
ICONS="$HOME/.local/share/icons/hicolor/256x256/apps"

echo "Söker senaste versionen av Väv…"
URL=$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | grep -o 'https://[^"]*x86_64\.AppImage' | head -n 1)
if [ -z "$URL" ]; then echo "Hittade ingen AppImage i senaste releasen." >&2; exit 1; fi

mkdir -p "$BIN" "$APPS" "$ICONS"
echo "Laddar ner $(basename "$URL")…"
curl -fL --progress-bar -o "$BIN/Vav.AppImage.tmp" "$URL"
mv -f "$BIN/Vav.AppImage.tmp" "$BIN/Vav.AppImage"
chmod +x "$BIN/Vav.AppImage"

curl -fsSL -o "$ICONS/vav.png" "https://raw.githubusercontent.com/$REPO/main/electron/assets/icon.png" || true

cat > "$APPS/vav.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Väv
Comment=Canvas för AI-agenter
Exec="$BIN/Vav.AppImage" %U
Icon=vav
Terminal=false
Categories=Development;Utility;
StartupWMClass=Väv
EOF
update-desktop-database "$APPS" >/dev/null 2>&1 || true

# AppImage behöver FUSE 2
if ! ldconfig -p 2>/dev/null | grep -q 'libfuse\.so\.2'; then
  echo
  echo "OBS: FUSE 2 verkar saknas. Installera det (t.ex. 'sudo pacman -S fuse2' eller 'sudo apt install libfuse2t64')."
fi

echo
echo "Klart! Väv finns nu i programmenyn."
echo "Du kan också starta den med:  $BIN/Vav.AppImage"
