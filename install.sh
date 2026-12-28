#!/bin/zsh
# Builds Claude Moon on your Mac and puts it in Applications.   ./install.sh [--usage | --no-usage]
set -e; cd "$(dirname "$0")"
no() { print -u2 "\n✗ $1"; exit 1 }
[[ $(uname) == Darwin ]] || no "Claude Moon only runs on macOS."
command -v node >/dev/null || no "Node.js is missing. Install it from https://nodejs.org and run this again."
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||a===20&&b>=11?0:1)' || no "Node.js 20.11 or newer is needed (you have $(node -v))."
xcrun --find swiftc >/dev/null 2>&1 || no "Apple's command line tools are missing. Run: xcode-select --install"
command -v claude >/dev/null || [[ -x ~/.local/bin/claude ]] || no "Claude Code is missing. Install it and sign in first: https://code.claude.com"
print "Building Claude Moon, about a minute…"; zsh app/costruisci.sh
DEST=/Applications; [[ -w $DEST ]] || { DEST=~/Applications; mkdir -p $DEST }
rm -rf "$DEST/Claude Moon.app"; cp -R "app/fatta/Claude Moon.app" $DEST/; rm -rf app/fatta
U=$1
if [[ -z $U && -t 0 ]]; then
  print "\nShow your 5-hour and weekly usage at the top right?"
  print "This adds a small step to your Claude Code status line. Your current one keeps working and a backup is made."
  read -q "?Turn it on? [y/N] " && U=--usage; print
fi
[[ $U == --usage ]] && node app/consumi.mjs on
print "\n✓ Done: $DEST/Claude Moon.app"
if [[ $U != --no-open && -z $MOON_NO_OPEN ]]; then pgrep -x ClaudeMoon >/dev/null && print "Quit and reopen Claude Moon to use the new version." || open "$DEST/Claude Moon.app"; fi
