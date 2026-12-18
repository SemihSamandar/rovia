#!/bin/sh
# ROVIA pusula yürüyüş simülasyonunu derler ve Mac uygulaması olarak başlatır.
# Kullanım: firmware/rovia-compass/tools/simwalk.sh [hız_m_sn]   (varsayılan 2.5)
# İlk çalıştırmada macOS Bluetooth izni ister. Çıktı: $OUT/run.log
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${SIMWALK_OUT:-${TMPDIR:-/tmp}/rovia-simwalk}
APP="$OUT/SimWalk.app"
mkdir -p "$APP/Contents/MacOS"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.rovia.simwalk</string>
<key>CFBundleName</key><string>ROVIA SimWalk</string>
<key>CFBundleExecutable</key><string>simwalk</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
<key>NSBluetoothAlwaysUsageDescription</key><string>ROVIA pusulasına yürüyüş simülasyonu göndermek için</string>
</dict></plist>
PLIST
swiftc -O -suppress-warnings -o "$APP/Contents/MacOS/simwalk" "$HERE/simwalk.swift"
codesign -s - -f "$APP" >/dev/null 2>&1
echo "Günlük: $OUT/run.log"
open -W -n --stdout "$OUT/run.log" --stderr "$OUT/run.log" "$APP" --args "${1:-2.5}"
