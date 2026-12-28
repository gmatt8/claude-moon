#!/bin/zsh
# Tries the built app for real (typing, new line, file path, "+") without touching the one you are using.
cd "$(dirname "$0")/.."; O=$(mktemp -d); C=~/.cache/claude-moon-app/prove/casa; mkdir -p $C
PORTA=3165 MOON_CASA=$C MOON_PROVA=$O "app/fatta/Claude Moon.app/Contents/MacOS/ClaudeMoon" >/dev/null 2>&1 & P=$!
for i in {1..80}; do kill -0 $P 2>/dev/null || break; sleep .5; done; kill $P 2>/dev/null; cat $O/esito.txt
I=$(awk '/^id:/{print $2}' $O/esito.txt); [[ $I =~ '^[0-9a-f]{8}$' ]] && claude rm $I </dev/null >/dev/null; rm -rf ~/.cache/claude-moon-app ~/.claude/projects/${C//[^a-zA-Z0-9]/-}
