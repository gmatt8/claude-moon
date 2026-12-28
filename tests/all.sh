#!/bin/zsh
# Every test, in a separate folder: test sessions never show up in your list and are cleaned up at the end.
#   zsh tests/all.sh          everything
#   zsh tests/all.sh page     only the tests that need no Claude session
cd "$(dirname "$0")/.."; setopt nullglob; O=$(mktemp -d); FOLDER=~/.cache/claude-moon/tests; mkdir -p $FOLDER; export B=http://127.0.0.1:3161
T=~/.claude/projects/${FOLDER//[^a-zA-Z0-9]/-}
create() { (cd $FOLDER && claude --bg --model haiku --name "$1" "$2" </dev/null 2>&1 | grep -oE '[0-9a-f]{8}' | head -1) }
MOON_FOLDER=$FOLDER MOON_PORT=3161 node server.js > $O/server.txt 2>&1 & S=$!
clean() { claude agents --json --all </dev/null | python3 -I -c 'import json,sys;print("\n".join(s["id"] for s in json.load(sys.stdin) if s.get("cwd")==sys.argv[1] and s["kind"]=="background"))' $FOLDER | while read i; do [ -n "$i" ] && claude rm $i </dev/null >/dev/null; done; kill $S 2>/dev/null; rm -rf $T ~/.cache/claude-moon; }
trap clean EXIT INT TERM
long() { for t in 1 2 3; do L=$(create "Moon long" "I need a test text of exactly 400 lines. Write out in full, without skipping, shortening or using tools, a bullet list of 400 items: '- line 1', '- line 2', '- line 3' and so on up to '- line 400'."); for s in {1..25}; do sleep 1; grep -qs 'line 399.*line 400' $T/$L-*.jsonl && { echo $L > $O/L; return }; done; claude rm $L </dev/null >/dev/null; done; echo 00000000 > $O/L }
if [[ $1 == page ]]; then LIST=("view" "move" "news"); sleep 1.5
else long & PL=$!; V=$(create "Moon test" "Reply only with: sunflower-42"); sleep 14; claude rm $V </dev/null >/dev/null; wait $PL; LIST=("view" "move" "news" "stay" "speed $V" "scrollbar $(<$O/L)"); fi
P=(); for x in $LIST; do a=(${=x}); timeout 55 node tests/$a[1].mjs ${SHOTS:-$O} $a[2] > $O/$a[1].txt 2>&1 & P+=($!); done; wait $P
timeout 20 node tests/faults.mjs 3161 > $O/faults.txt 2>&1
for x in $LIST faults; do x=${x%% *}; echo "== $x: $(grep -c '^OK' $O/$x.txt) ok"; grep -vE '^OK|^CREATED' $O/$x.txt | head -8; done
cat $O/{speed,scrollbar}.txt 2>/dev/null | grep -E 'at once|instant|bar|halfway|quarter'; tail -n +2 $O/server.txt | head -5
