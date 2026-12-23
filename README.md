# Clawd for Claude Code

Clawd, Claude Code's mascot, lives in the snow above your prompt. He comes in orange or blue, with a simple strip or a whole valley, and you can swap either one whenever you like.

<table>
<tr><th>Orange</th><th>Blue</th></tr>
<tr>
<td width="50%"><img src="docs/simple/orange/running.gif" width="100%" alt="Orange Clawd running and jumping pine trees"></td>
<td width="50%"><img src="docs/simple/blue/running.gif" width="100%" alt="Blue Clawd running and hopping snow-capped mountains"></td>
</tr>
<tr><td colspan="2"><b>The simple strip.</b> He runs and jumps while Claude works.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/searching.gif" width="100%" alt="Orange Clawd walking through a night valley with a lantern"></td>
<td width="50%"><img src="docs/valley/blue/searching.gif" width="100%" alt="Blue Clawd walking through a night valley with a lantern"></td>
</tr>
<tr><td colspan="2"><b>The valley.</b> He acts out what Claude is doing. Here it's searching your files.</td></tr>
</table>

## Install

Type this in Claude Code:

```
/plugin install clawd --marketplace KCoope/clawd-kit
```

It asks twice: press `y` to add it, then Enter for **Install for you**. He's there right away.

- **His colour:** run `/theme` and pick **Clawd** for orange or **Clawd Blue** for blue.
- **His strip:** he starts with the simple one. `/clawd valley` swaps it.

Rather have Claude do it? Tell it to run `claude plugin install clawd --marketplace KCoope/clawd-kit`, then start Claude Code again.

**Want the whole window to turn brown or navy too?** A plugin can't do that, so it takes the zip: download [`clawd-kit.zip`](https://github.com/KCoope/clawd-kit/releases/latest/download/clawd-kit.zip), unzip it and follow the README inside. Its installer asks for a colour and a strip, and adds a short `claude` function to your shell's startup file, which colours the window. If you already used the line above, the installer takes over from it, so you never have two of him.

| To | Installed with the line | Installed from the zip |
| --- | --- | --- |
| Get a newer Clawd | `claude plugin marketplace update clawd`, then `claude plugin update clawd@clawd` | Download the new zip and run its installer; your picks stay |
| Take him out | `claude plugin uninstall clawd@clawd`, then `claude plugin marketplace remove clawd` | Run the uninstaller; it takes all of it back out |

He runs wherever Claude Code runs in a terminal: Windows, Mac and Linux. In VS Code, open Claude Code in the terminal to see him; the extension's chat panel has no room for him.

Unofficial fan mod, not made or endorsed by Anthropic. Clawd is Anthropic's character. The code is MIT (see `LICENSE`); the character isn't covered.

## Swap his strip or his colour

Type these in Claude Code. Nothing needs installing again.

| For | Type |
| --- | --- |
| The valley | `/clawd valley` |
| The simple strip | `/clawd simple` |
| The snowboard run, right now | `/clawd run` |
| Blue | `/theme`, then pick **Clawd Blue** |
| Orange | `/theme`, then pick **Clawd** |
| No Clawd, or Clawd back | `/clawd` |

- He changes right away, even while Claude is working, and your pick is remembered.
- Any strip goes with any colour. The colour is Claude Code's own theme, so the text and highlights change along with him.
- In Windows Terminal and the VS Code terminal the window itself turns brown or navy to match. It takes that colour when `claude` starts, so after a new theme it follows the next time you open Claude Code.
- On another theme, he's orange, or the colour you gave the zip's installer. Run that again to change it, with just the word: `bash install.sh blue`.
- Two Claude Code installs, each with its own `CLAUDE_CONFIG_DIR`? Each keeps its own picks, so one can be the blue valley and the other plain orange.

## The simple strip

<table>
<tr><th>Orange</th><th>Blue</th></tr>
<tr>
<td width="50%"><img src="docs/simple/orange/running.gif" width="100%" alt="Orange Clawd running and jumping over what is in his way"></td>
<td width="50%"><img src="docs/simple/blue/running.gif" width="100%" alt="Blue Clawd running and jumping over what is in his way"></td>
</tr>
<tr><td colspan="2"><b>Claude is working.</b> He runs, and jumps what's in his way: pine trees if he's orange, mountains if he's blue. The corner keeps score.</td></tr>
<tr>
<td width="50%"><img src="docs/simple/orange/done.gif" width="100%" alt="Orange Clawd stopping with a small hop"></td>
<td width="50%"><img src="docs/simple/blue/done.gif" width="100%" alt="Blue Clawd stopping with a small hop"></td>
</tr>
<tr><td colspan="2"><b>A turn ends.</b> He stops with a happy little hop.</td></tr>
<tr>
<td width="50%"><img src="docs/simple/orange/waiting.gif" width="100%" alt="Orange Clawd wandering along the snow"></td>
<td width="50%"><img src="docs/simple/blue/waiting.gif" width="100%" alt="Blue Clawd wandering along the snow"></td>
</tr>
<tr><td colspan="2"><b>It's your turn.</b> He wanders, looks around and hops now and then.</td></tr>
<tr>
<td width="50%"><img src="docs/simple/orange/napping.gif" width="100%" alt="Orange Clawd curling up asleep, a z drifting up"></td>
<td width="50%"><img src="docs/simple/blue/napping.gif" width="100%" alt="Blue Clawd curling up asleep, a z drifting up"></td>
</tr>
<tr><td colspan="2"><b>Three quiet minutes.</b> He curls up and sleeps. A click or your next prompt wakes him.</td></tr>
<tr>
<td width="50%"><img src="docs/simple/orange/clicked.gif" width="100%" alt="Orange Clawd jumping with a heart beside him"></td>
<td width="50%"><img src="docs/simple/blue/clicked.gif" width="100%" alt="Blue Clawd jumping with a heart beside him"></td>
</tr>
<tr><td colspan="2"><b>You click him.</b> He jumps and sends up a heart.</td></tr>
</table>

## The valley

Everything he does has a cause in your session.

<table>
<tr><th>Orange</th><th>Blue</th></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/thinking.gif" width="100%" alt="Orange Clawd looking up at a snowy thought cloud, which turns into a light bulb"></td>
<td width="50%"><img src="docs/valley/blue/thinking.gif" width="100%" alt="Blue Clawd looking up at a snowy thought cloud, which turns into a light bulb"></td>
</tr>
<tr><td colspan="2"><b>Thinking.</b> He ponders under a thought cloud. A long think ends in a light bulb.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/searching.gif" width="100%" alt="Orange Clawd walking between pines with a lantern and finding a page"></td>
<td width="50%"><img src="docs/valley/blue/searching.gif" width="100%" alt="Blue Clawd walking between pines with a lantern and finding a page"></td>
</tr>
<tr><td colspan="2"><b>Reading and searching files.</b> He takes a lantern through the woods until he finds the page.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/web.gif" width="100%" alt="Orange Clawd ice fishing and pulling up a page"></td>
<td width="50%"><img src="docs/valley/blue/web.gif" width="100%" alt="Blue Clawd ice fishing and pulling up a page"></td>
</tr>
<tr><td colspan="2"><b>Looking on the web.</b> He fishes pages up through the ice.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/building.gif" width="100%" alt="Orange Clawd hammering at an anvil beside a forge"></td>
<td width="50%"><img src="docs/valley/blue/building.gif" width="100%" alt="Blue Clawd hammering at an anvil beside a forge"></td>
</tr>
<tr><td colspan="2"><b>Editing files, running commands.</b> He works at the anvil.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/new-file.gif" width="100%" alt="Orange Clawd in a wizard hat waving a wand until a page appears"></td>
<td width="50%"><img src="docs/valley/blue/new-file.gif" width="100%" alt="Blue Clawd in a wizard hat waving a wand until a page appears"></td>
</tr>
<tr><td colspan="2"><b>Writing a new file.</b> He puts on the hat and conjures it.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/helpers.gif" width="100%" alt="Orange Clawd at a cabin, small Clawds leaving with packs and coming back"></td>
<td width="50%"><img src="docs/valley/blue/helpers.gif" width="100%" alt="Blue Clawd at a cabin, small Clawds leaving with packs and coming back"></td>
</tr>
<tr><td colspan="2"><b>Sending out subagents.</b> Small Clawds leave the cabin, and each comes back when its work is done.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/failed.gif" width="100%" alt="Orange Clawd tripped by a red bug, landing in the snow and getting up"></td>
<td width="50%"><img src="docs/valley/blue/failed.gif" width="100%" alt="Blue Clawd tripped by a red bug, landing in the snow and getting up"></td>
</tr>
<tr><td colspan="2"><b>Something failed.</b> A bug trips him. He gets up and walks it off.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/needs-you.gif" width="100%" alt="Orange Clawd walking up close, drawing a question mark on the glass and waving"></td>
<td width="50%"><img src="docs/valley/blue/needs-you.gif" width="100%" alt="Blue Clawd walking up close, drawing a question mark on the glass and waving"></td>
</tr>
<tr><td colspan="2"><b>Claude asks you something.</b> He comes up to the glass and waves until you answer, if the window has room for him above the question. He can't do it for permission prompts, which cover his spot.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/compacting.gif" width="100%" alt="Orange Clawd shoving a wall of loose bricks together into one"></td>
<td width="50%"><img src="docs/valley/blue/compacting.gif" width="100%" alt="Blue Clawd shoving a wall of loose bricks together into one"></td>
</tr>
<tr><td colspan="2"><b>Compacting the conversation.</b> He pushes it all together into one tidy brick.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/resting.gif" width="100%" alt="Orange Clawd by a campfire that burns lower and lower"></td>
<td width="50%"><img src="docs/valley/blue/resting.gif" width="100%" alt="Blue Clawd by a campfire that burns lower and lower"></td>
</tr>
<tr><td colspan="2"><b>Between jobs.</b> He toasts a marshmallow. The fire burns lower as your usage limit runs down.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/napping.gif" width="100%" alt="Orange Clawd asleep under a blanket by the fire, then waking"></td>
<td width="50%"><img src="docs/valley/blue/napping.gif" width="100%" alt="Blue Clawd asleep under a blanket by the fire, then waking"></td>
</tr>
<tr><td colspan="2"><b>Three quiet minutes.</b> He goes to sleep by the fire. Your next prompt wakes him.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/clicked.gif" width="100%" alt="Orange Clawd jumping by the fire with a heart above him"></td>
<td width="50%"><img src="docs/valley/blue/clicked.gif" width="100%" alt="Blue Clawd jumping by the fire with a heart above him"></td>
</tr>
<tr><td colspan="2"><b>You click him.</b> He jumps and sends up a heart.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/done.gif" width="100%" alt="Orange Clawd jumping to light the last bulbs on a string of coloured lights"></td>
<td width="50%"><img src="docs/valley/blue/done.gif" width="100%" alt="Blue Clawd jumping to light the last bulbs on a string of coloured lights"></td>
</tr>
<tr><td colspan="2"><b>A job is done.</b> A prompt that took at least one tool counts as a job, and each one lights a bulb on the string.</td></tr>
<tr>
<td width="50%"><img src="docs/valley/orange/big-run.gif" width="100%" alt="Orange Clawd in a striped hat and goggles snowboarding down a mountain under northern lights, flipping towards you and landing"></td>
<td width="50%"><img src="docs/valley/blue/big-run.gif" width="100%" alt="Blue Clawd in a striped hat and goggles snowboarding down a mountain under northern lights, flipping towards you and landing"></td>
</tr>
<tr><td colspan="2"><b>Nine jobs.</b> The ninth bulb starts the snowboard run, and then the string is dark again. The count carries over from one session to the next. To see it now, type <code>/clawd run</code>.</td></tr>
</table>

The run never plays over your typing: start a prompt and he makes way, then sets off again the next time Claude finishes. It also needs room, about 40 rows of window in fullscreen mode (`/tui fullscreen`), and is skipped in a smaller one.

## What he needs, and what he looks at

- **Fullscreen mode for clicks.** Run `/tui fullscreen`; otherwise the terminal keeps the mouse.
- **Full colour for the valley.** Windows Terminal, VS Code, Git Bash, iTerm2 and Ghostty have it. Where there are only 256, as in Terminal on an older Mac, it still works, in rougher shades.
- **A window at least 40 columns wide** for the valley.
- He looks at whether Claude is working and which theme you use. He also follows which tool Claude is using and whether it failed, whether helpers are out, whether Claude is asking you something, whether the conversation is being compacted, and how much of your usage limit is left (five-hour or weekly, whichever is lower). Only the valley acts those out, but the simple strip keeps up with them too, so a swap picks up where Claude is. Around the snowboard run, the valley checks that your prompt is empty. What he remembers, such as your picks and the lit bulbs, stays on your computer. Nothing is sent anywhere.

## Working on it

After cloning, turn on the pre-push hook:

```bash
git config core.hooksPath .githooks
```

| Path | Holds |
| --- | --- |
| `clawd-kit/` | Everything that ships: the mod, its two themes, `install.sh` and `install.ps1`, their uninstallers, and the install README |
| `clawd-kit/clawd/hooks/` | The mod. `register.tsx` follows the session and draws the strip you picked, `touch.tsx` says where you clicked, and `pick.ts` holds what the installer was told |
| `clawd-kit/clawd/hooks/simple/` | The simple strip, with `trees.ts` for orange and `peaks.ts` for blue |
| `clawd-kit/clawd/hooks/valley/` | The valley. `valley.js` picks the scene and plays it, `reel.js` unpacks the frames in `clips/`, and `cells.js` and `palette.js` do the sums with cells and colours |
| `clawd-kit/clawd/looks/` | The two themes, Clawd and Clawd Blue |
| `.claude-plugin/` | What makes the one-line install work: it points Claude Code at the mod and its themes |
| `tests/` | The installers' tests, each run in throwaway homes, and one real session on Mac and Linux |
| `tools/make-zip.py` | Builds `clawd-kit.zip`, and with `--check` checks what goes into it |
| `tools/valley/` | The valley's art as code, drawn ahead of time. Its own README goes through the steps |
| `tools/make-pictures.py` | Draws the pictures in `docs/` from the mod's own frames (needs Pillow, and Node for the valley's) |
| `check` | Every check, cheapest first; the pre-push hook runs it |
| `GOTCHAS.md` | Known traps, numbered; read before changing the mod or the installers |
| `docs/` | The README's pictures |

- `./check` runs everything: syntax, the zip's files, `claude plugin validate` and the mod's tests, the valley's frames in both colours, both installer suites (the PowerShell one where `powershell.exe` exists), and on Mac and Linux a real Claude Code session with him in it. About four minutes. GitHub runs it on a Mac, Linux and Windows after every push.
- A change to the mod or the installers comes with a test that fails without it.

## A release

1. Raise `version` in `clawd-kit/clawd/.claude-plugin/plugin.json`; that is the kit's version.
2. If he looks different, run `python3 tools/make-pictures.py` (add `simple` or `valley` for only those) and look at what it drew.
3. `./check`, then `python3 tools/make-zip.py` (`python` on Windows).
4. Commit, push, wait for GitHub's three machines, and attach `clawd-kit.zip` to a release tagged `v<version>`. People on the one-line install get the version on `master` as soon as it is pushed.

Running the installer over an earlier version upgrades it in place.
