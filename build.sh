#!/bin/zsh
# Builds "Notch Hider.app" from src/ (no Xcode needed).
set -e
DIR="${0:A:h}"; APP="$DIR/Notch Hider.app"; TMP="$(mktemp -d)"
SIGN_IDENTITY="${NOTCH_HIDER_SIGN_IDENTITY:--}"
rm -rf "$APP"
osacompile -l JavaScript -s -o "$APP" "$DIR/src/app.js"

# Native cursor guard: a child process that exits with the main app.
GUARD="$APP/Contents/Helpers/Notch Hider Cursor Guard.app"
mkdir -p "$GUARD/Contents/MacOS"
cat > "$GUARD/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.notchhider.cursor-guard</string>
<key>CFBundleName</key><string>Notch Hider Cursor Guard</string>
<key>CFBundleExecutable</key><string>CursorGuard</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
xcrun clang -arch arm64 -arch x86_64 -fobjc-arc -O2 -Wall -Wextra -Wno-unused-parameter \
  -framework AppKit -framework ApplicationServices \
  "$DIR/src/CursorGuard.m" -o "$GUARD/Contents/MacOS/CursorGuard"
codesign --force -s "$SIGN_IDENTITY" "$GUARD"

# App icon
osascript -l JavaScript "$DIR/src/icon.js" "$TMP/icon.png"
mkdir "$TMP/icon.iconset"
for s in 16 32 128 256 512; do
  sips -z $s $s "$TMP/icon.png" --out "$TMP/icon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$TMP/icon.png" --out "$TMP/icon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$TMP/icon.iconset" -o "$APP/Contents/Resources/applet.icns"
rm -f "$APP/Contents/Resources/Assets.car"

PL="$APP/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string "local.notchhider" "$PL"
plutil -replace CFBundleName -string "Notch Hider" "$PL"
codesign --force --deep -s "$SIGN_IDENTITY" "$APP"
rm -rf "$TMP"
echo "Built: $APP"

if [[ "$SIGN_IDENTITY" == "-" ]]; then
  echo "Local ad-hoc signature: rebuilding changes the permission identity."
  echo "For stable development signing, set NOTCH_HIDER_SIGN_IDENTITY to an existing code-signing identity."
fi
