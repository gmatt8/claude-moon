<p align="center"><img src="public/marchio/bestiolina.svg" width="120" alt=""></p>
<h1 align="center">Claude Moon</h1>
<p align="center">All your Claude Code conversations in one Mac window.<br>Real terminals, up to six side by side, no more hunting through tabs.</p>

![Four conversations open side by side](docs/four.png)

## Install

You need a Mac with macOS 13 or newer, [Claude Code](https://code.claude.com) signed in, [Node.js](https://nodejs.org) 20.11 or newer, and Apple's command line tools (`xcode-select --install`).

```sh
git clone https://github.com/gmatt8/claude-moon.git
cd claude-moon
./install.sh
```

If you have never opened Claude Code in your home folder, run `cd ~ && claude` once and accept the prompt.

The installation takes about a minute. The app is built on your own Mac and put in Applications, so there is no unsigned download to unblock. You can delete the folder afterwards.

## What it does

- **Your `/resume` list is the sidebar.** Click a conversation to open it, click again to close it. Open ones are highlighted.
- **Up to six at once.** Drag a conversation by its title to move it.
- **It tells you whose turn it is.** Conversations waiting for you are listed first, with a notification when one finishes or needs an answer.
- **Nothing stops when you close it.** Conversations keep running in the background, even if you quit the app.
- **A real scrollbar** in every conversation, so you can jump anywhere in a long one.
- **Your usage, always visible**: the 5-hour and weekly limits, at the top right (optional).
- **Drop files** on a conversation to give Claude their path.
- **Deleting is safe.** The conversation goes to the Trash.

It is Claude Code itself running inside, so slash commands, `!` commands, permissions and settings work as they do in your terminal.

| Move conversations around | Focus on one |
|---|---|
| ![Dragging a conversation](docs/drag.png) | ![One conversation](docs/one.png) |

*The conversations in these pictures are invented.*

## Shortcuts

| Keys | Action |
|---|---|
| `⌘T` | New terminal |
| `⌘J` | Go to the next conversation waiting for you |
| `⌘F` | Search conversations |
| `⌘O` | Change the folder you work in (your home folder by default) |
| `⇧↩` | New line |
| `⌘R` | Reload |

The app is in English, or in Italian if that is your Mac's first language.

## Updates

When a new version is out, a blue **Update** button appears at the top. One click downloads, builds and reopens the app. Your conversations keep running meanwhile. Nothing is installed unless you click.

## Usage box

Claude Code only shares your limits with its status line, so the installer asks before adding a small step to it. The status line you already have keeps working, and your settings are backed up to `~/.claude/settings.json.before-claude-moon`. You can change your mind later:

```sh
node app/consumi.mjs on    # or: off
```

## Privacy and security

- Everything stays on your Mac. No account, no analytics.
- The only request the app itself makes is to GitHub, every six hours, to see if there is a new version. Claude Code connects to Anthropic as usual.
- The local server listens on `127.0.0.1` only. Every request needs a key that is created anew each time the app starts, and other websites cannot reach it.
- The app checks that it is talking to its own server before sending the key.
- Claude Code runs with your user's permissions, exactly as in your terminal.

Found a security problem? Please [report it privately](https://github.com/gmatt8/claude-moon/security/advisories/new).

## Uninstall

```sh
./uninstall.sh
```

This removes the app and its data and restores your status line. Your Claude Code conversations are not touched.

## How it works

A small Swift window shows a local page. A Node server lists your sessions with `claude agents` and connects each pane to one with `claude attach`, through [xterm.js](https://xtermjs.org) and [node-pty](https://github.com/microsoft/node-pty).

| File | What it is |
|---|---|
| `server.js` | Local server: sessions, terminals, usage, updates |
| `public/` | The page |
| `app/` | The Mac app and its build script |
| `prove/` | Tests: `npm install && npm test`. They need Google Chrome and start a few short Claude Haiku sessions on your plan |

Code comments are in Italian.

## License

[MIT](LICENSE). The Manrope and Space Grotesk fonts are under the [SIL Open Font License](public/marchio/OFL.txt).

Claude Moon is an unofficial, independent project. It is not made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic.
