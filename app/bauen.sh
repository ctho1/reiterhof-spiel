#!/bin/zsh
# Baut die doppelklickbare App neu (braucht nur Apples Command Line Tools)
set -e
cd "$(dirname "$0")/.."
A="Linda & Lollo Reiterhof.app"
rm -rf "$A"
mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources/game"
swiftc -O -o "$A/Contents/MacOS/Reiterhof" app/main.swift -framework Cocoa -framework WebKit
cp game/index.html "$A/Contents/Resources/game/"
cp -R game/src game/lib "$A/Contents/Resources/game/"
[ -d game/assets ] && cp -R game/assets "$A/Contents/Resources/game/"
find "$A" -name .DS_Store -delete
[ -f app/icon.icns ] && cp app/icon.icns "$A/Contents/Resources/"
cat > "$A/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleExecutable</key><string>Reiterhof</string><key>CFBundleIdentifier</key><string>lokal.reiterhof.lindalollo</string><key>CFBundleName</key><string>Reiterhof</string><key>CFBundleDisplayName</key><string>Linda &amp; Lollo Reiterhof</string><key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>1.0</string><key>CFBundleVersion</key><string>1</string><key>LSMinimumSystemVersion</key><string>13.3</string><key>NSHighResolutionCapable</key><true/><key>LSApplicationCategoryType</key><string>public.app-category.games</string></dict></plist>
P
codesign --force --deep -s - "$A"
# Figuren vorberechnen, wenn sich an ihnen etwas geändert hat (sonst müsste das Spiel sie bei jedem Start modellieren)
alt=0; for b in game/assets/figuren-voll.bin game/assets/figuren-mobil.bin; do
  [ -f $b ] || alt=1
  for q in bake sdf horse horsehair hair creatures coats characters face smallanimals game world items detail; do [ game/src/$q.js -nt $b ] && alt=1; done; done
if [ $alt = 1 ]; then
  app/backen.sh
  cp game/assets/figuren-*.bin "$A/Contents/Resources/game/assets/"
  codesign --force --deep -s - "$A"
fi
du -sh "$A"
