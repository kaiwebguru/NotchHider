#!/bin/zsh
# Builds "Notch Hider.app" from src/ (no Xcode needed).
set -e
DIR="${0:A:h}"; APP="$DIR/Notch Hider.app"; TMP="$(mktemp -d)"
rm -rf "$APP"
osacompile -l JavaScript -s -o "$APP" "$DIR/src/app.js"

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
codesign --force --deep -s - "$APP"
rm -rf "$TMP"
echo "Built: $APP"
