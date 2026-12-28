#!/bin/zsh
# Builds app/dist/Claude Moon.app. The app is self-contained: this folder can be deleted afterwards.
set -e; cd "$(dirname "$0")"; A="dist/Claude Moon.app"; R="$A/Contents/Resources"; rm -rf dist; mkdir -p "$A/Contents/MacOS" "$R/server" dist/i.iconset
swiftc -O main.swift -o "$A/Contents/MacOS/ClaudeMoon" & S=$!
swiftc icon.swift -o dist/icon; dist/icon dist/i.iconset; iconutil -c icns dist/i.iconset -o "$R/icon.icns"
cp -R ../server.js ../package.json ../package-lock.json ../public "$R/server/"
(cd "$R/server" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
rm -rf "$R"/server/node_modules/node-pty/prebuilds/win32-*
wait $S
P="$A/Contents/Info.plist"; plutil -create xml1 "$P"
s() { plutil -insert "$1" -string "$2" "$P"; }
s CFBundleName "Claude Moon"; s CFBundleDisplayName "Claude Moon"; s CFBundleIdentifier io.github.gmatt8.claude-moon; s CFBundleExecutable ClaudeMoon; s CFBundleIconFile icon; s CFBundlePackageType APPL; V=$(node -p 'require("../package.json").version'); s CFBundleShortVersionString $V; s CFBundleVersion $V; s LSMinimumSystemVersion 13.0; s CFBundleDevelopmentRegion en; s MoonNode "$(command -v node)"
for k in Desktop Documents Downloads; do s "NS${k}FolderUsageDescription" "Claude Code needs this to work on your files."; done
s NSAppleEventsUsageDescription "Claude Code needs this to control other apps when you ask it to."
plutil -insert NSHighResolutionCapable -bool true "$P"; plutil -insert NSAppTransportSecurity -json '{"NSAllowsLocalNetworking":true}' "$P"
codesign --force --deep -s - "$A"; echo "Built: app/$A"
