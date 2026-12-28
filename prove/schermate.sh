#!/bin/zsh
cd "$(dirname "$0")/.."; CASA=~/.cache/claude-moon/prove/casa; mkdir -p $CASA; MOON_LINGUA=en MOON_CASA=$CASA PORTA=3163 node server.js >/dev/null & S=$!; sleep 1.5
B=http://127.0.0.1:3163 node prove/schermate.mjs; kill $S; rm -rf ~/.cache/claude-moon; ls -la docs
