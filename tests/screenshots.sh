#!/bin/zsh
# Takes the README pictures again.
cd "$(dirname "$0")/.."; F=~/.cache/claude-moon/tests; mkdir -p $F; MOON_FOLDER=$F MOON_PORT=3163 node server.js >/dev/null & S=$!; sleep 1.5
B=http://127.0.0.1:3163 node tests/screenshots.mjs; kill $S; rm -rf ~/.cache/claude-moon docs/empty.png docs/six.png
for i in docs/*.png; do sips -Z 2000 $i >/dev/null; done; ls -la docs
