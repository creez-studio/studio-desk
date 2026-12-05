#!/bin/bash
# Builds "Four Fold.app" and "Four Fold.dmg" into studio-desk/dist (Apple silicon + Intel). Needs only the Xcode command line tools.
set -euo pipefail
cd "$(dirname "$0")"
OUT=../../dist; APP="$OUT/Four Fold.app"; TMP=$(mktemp -d)
rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
for arch in arm64 x86_64; do
  swiftc -O -swift-version 5 -target $arch-apple-macos12.0 -framework AppKit -framework WebKit -framework UserNotifications StudioDesk.swift -o "$TMP/StudioDesk-$arch"
done
lipo -create "$TMP"/StudioDesk-* -output "$APP/Contents/MacOS/StudioDesk"
cp Info.plist "$APP/Contents/Info.plist"; cp AppIcon.icns "$APP/Contents/Resources/"
codesign --force --deep --sign - "$APP"
rm -rf "$TMP/dmg"; mkdir -p "$TMP/dmg"; cp -R "$APP" "$TMP/dmg/"; ln -s /Applications "$TMP/dmg/Applications"
rm -f "$OUT/Four Fold.dmg"
hdiutil create -quiet -volname "Four Fold" -srcfolder "$TMP/dmg" -ov -format UDZO "$OUT/Four Fold.dmg"
rm -rf "$TMP"
echo "Built: $APP and $OUT/Four Fold.dmg"
