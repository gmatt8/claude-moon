#!/bin/zsh
# Removes Claude Moon and restores your status line. Your Claude Code conversations are not touched.
cd "$(dirname "$0")"; pkill -x ClaudeMoon; node app/consumi.mjs off
rm -rf "/Applications/Claude Moon.app" ~/Applications/"Claude Moon.app" ~/Library/"Application Support/Claude Moon"
defaults delete io.github.gmatt8.claude-moon 2>/dev/null
print "✓ Claude Moon removed"
