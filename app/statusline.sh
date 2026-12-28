#!/bin/bash
# Claude Code sends its status as JSON on stdin. Keep a private copy so Claude Moon can show your usage,
# then run the status line you already had, unchanged. Nothing leaves this Mac.
d="$HOME/Library/Application Support/Claude Moon"; j=$(cat)
if [ -d "$d" ]; then (umask 077; printf '%s' "$j" > "$d/usage-raw.$$" && mv -f "$d/usage-raw.$$" "$d/usage-raw.json"); fi
if [ -s "$d/statusline-original" ]; then printf '%s' "$j" | /bin/bash -c "$(cat "$d/statusline-original")"; fi
