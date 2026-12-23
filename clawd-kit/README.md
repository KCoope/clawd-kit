# Clawd for Claude Code

Clawd lives in the snow above your Claude Code prompt. The installer asks two things, and you can change your mind about both later:

- **His colour:** orange on dark brown, or blue on navy.
- **His strip:** the simple one, where he runs and jumps while Claude works, or the valley, where he acts out what Claude is doing. In the valley he searches with a lantern, works at an anvil, waves when Claude asks you something, and rests by a fire that burns lower as your usage limit runs down. Every ninth finished job sets off a snowboard run.

This folder is for people who want the window coloured too. If you only want Clawd, one line in Claude Code does it: `/plugin install clawd --marketplace KCoope/clawd-kit`.

You need Claude Code installed first. If you already used that line, the installer takes over from it. Unzip this folder anywhere, then follow the steps for your computer. The installer puts Clawd and his themes in your Claude Code folder and adds a short `claude` function to your shell's startup file, which colours the window.

## Mac

1. Open Terminal and go to the folder: type `cd `, drag the `clawd-kit` folder onto the window, and press Return.
2. Run `bash install.sh` and answer its two questions.

## Windows

1. Open the `clawd-kit` folder in File Explorer, type `powershell` in its address bar, and press Enter.
2. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1` and answer its two questions.

That flag lets this one script run without changing any PowerShell setting. Using WSL or Git Bash instead? Run `bash install.sh` there.

## Linux

From the `clawd-kit` folder, run `bash install.sh` and answer its two questions.

## Then

Open a new terminal tab, type `claude` to start Claude Code, run `/theme` and pick **Clawd** for orange or **Clawd Blue** for blue.

Clawd only shows in Claude Code running in a terminal. In VS Code that means its terminal (**View**, then **Terminal**), not the Claude Code extension's chat panel, which shows neither him nor the theme. To make the extension open in the terminal instead, turn on **Claude Code: Use Terminal** in VS Code's settings.

## Swap his strip or his colour

Type these in Claude Code. Nothing needs installing again.

| For | Type |
| --- | --- |
| The valley | `/clawd valley` |
| The simple strip | `/clawd simple` |
| The valley's snowboard run, right now | `/clawd run` |
| Blue | `/theme`, then pick **Clawd Blue** |
| Orange | `/theme`, then pick **Clawd** |
| No Clawd, or Clawd back | `/clawd` |

He changes right away, and your pick is remembered. The window colour follows the next time you start `claude`. On any other theme he keeps the colour you gave the installer; to change that one, run it again with the word: `bash install.sh blue`, or on Windows `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 blue`.

## Good to know

- Click Clawd to make him jump. If a click only selects text, run `/tui fullscreen`: in fullscreen mode Claude Code gets the mouse, so the click reaches him.
- After three quiet minutes he curls up for a nap while the snow keeps falling. A click or your next prompt wakes him.
- The window colour only shows in Windows Terminal and the VS Code terminal, the two that put your own colour back when Claude Code closes. Other terminals keep their colour, and Clawd and the theme work the same. Set `CLAWD_WINDOW=1` to try it in another terminal, or `CLAWD_WINDOW=0` to switch it off.
- If you already have your own `claude` command (an alias or a function), the installer leaves it alone and skips the window colour.
- The valley looks best with full colour, which Windows Terminal, VS Code, Git Bash, iTerm2 and Ghostty have. Where there are only 256, as in Terminal on an older Mac, he still works, in rougher shades.
- The valley's snowboard run needs about 40 rows of window in fullscreen mode, and never plays over your typing.
- He looks at whether Claude is working and which theme you use. He also follows which tool Claude is using and whether it failed, whether helpers are out, whether Claude is asking you something, whether the conversation is being compacted, and how much of your usage limit is left (five-hour or weekly, whichever is lower). Only the valley acts those out, but the simple strip keeps up with them too, so a swap picks up where Claude is. Around the snowboard run, the valley checks that your prompt is empty. What he remembers, such as your picks and the lit bulbs, stays on your computer. Nothing is sent anywhere.
- No Clawd? Run `claude update`, then start Claude Code again.

## About

Unofficial fan mod, not made or endorsed by Anthropic. Clawd is Anthropic's character. The code is MIT (see `LICENSE`); the character isn't covered.

## Removing him

Mac, Linux, WSL or Git Bash: `bash uninstall.sh`. Windows PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1`. Each takes out only what its installer added.
