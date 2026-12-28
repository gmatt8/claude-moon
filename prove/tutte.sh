#!/bin/zsh
# Tutte le prove, in una cartella isolata: non compaiono nell'elenco vero e alla fine si puliscono.
cd "$(dirname "$0")/.." ; setopt nullglob; O=$(mktemp -d); CASA=~/.cache/claude-moon/prove/casa; mkdir -p $CASA; export B=http://127.0.0.1:3161
crea() { (cd $CASA && claude --bg --model haiku --name "$1" "$2" </dev/null 2>&1 | grep -oE '[0-9a-f]{8}' | head -1) }
MOON_LINGUA=it MOON_CASA=$CASA PORTA=3161 node server.js > $O/server.txt 2>&1 & S=$!
pulisci() { claude agents --json --all </dev/null | python3 -I -c 'import json,sys;print("\n".join(s["id"] for s in json.load(sys.stdin) if s.get("cwd")==sys.argv[1] and s["kind"]=="background"))' $CASA | while read i; do [ -n "$i" ] && claude rm $i </dev/null >/dev/null; done; kill $S 2>/dev/null; rm -rf ~/.claude/projects/${CASA//[^a-zA-Z0-9]/-} ~/.cache/claude-moon; }
trap pulisci EXIT INT TERM
T=~/.claude/projects/${CASA//[^a-zA-Z0-9]/-}
lunga() { for t in 1 2 3; do L=$(crea "Moon lunga" "Mi serve un testo di prova lungo esattamente 400 righe. Scrivi per esteso, senza saltare, abbreviare o usare strumenti, un elenco puntato di 400 voci: '- riga 1', '- riga 2', '- riga 3' e cosi' via fino a '- riga 400'."); for s in {1..25}; do sleep 1; grep -qs 'riga 399.*riga 400' $T/$L-*.jsonl && { echo $L > $O/L; return }; done; claude rm $L </dev/null >/dev/null; done; echo 00000000 > $O/L }
lunga &
PL=$!
V=$(crea "Moon prova" "Rispondi solo con: girasole-42"); sleep ${ATTESA:-14}; claude rm $V </dev/null >/dev/null
wait $PL; L=$(<$O/L); P=(); for x in "vista" "sposta" "novita" "resta" "fluido $V" "barra $L"; do a=(${=x}); timeout 55 node prove/$a[1].mjs ${SCATTI:-$O} $a[2] > $O/$a[1].txt 2>&1 & P+=($!); done; wait $P
timeout 20 node prove/guasti.mjs 3161 > $O/guasti.txt 2>&1
for x in vista sposta novita resta fluido barra guasti; do echo "== $x: $(grep -c '^OK' $O/$x.txt) ok"; grep -vE '^OK|^CREATA' $O/$x.txt | head -8; done; grep -hE 'subito|barra|meta|quarto|lenti' $O/{fluido,barra,sposta}.txt; tail -n +2 $O/server.txt | head -5
