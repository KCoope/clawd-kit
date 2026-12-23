#!/usr/bin/env bash
# install.sh and uninstall.sh in throwaway homes. Needs claude on the PATH. About 2 minutes.
#   bash tests/install.test.sh
set -u
export WT_SESSION=x # as in Windows Terminal, where Claude Code's plain lists look different from Git Bash's (GOTCHAS 34)
KIT="$(cd "$(dirname "$0")/../clawd-kit" && pwd)"
BASE="$(mktemp -d)"
trap 'rm -rf "$BASE"' EXIT
pass=0; fail=0
RC=.bashrc; if [ "$(uname -s)" = Darwin ]; then RC=.bash_profile; fi # where bash looks, and so the installer writes
ok() { if eval "$2"; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1${3:+ (got: $(eval "$3"))}"; fail=$((fail+1)); fi; }
home() { local h="$BASE/$1"; mkdir -p "$h"; echo "$h"; }
# Windows CLIs read USERPROFILE; cygpath is Git Bash only
winpath() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else echo "$1"; fi; }
in_home() { local h="$1"; shift; env HOME="$h" USERPROFILE="$(winpath "$h")" CLAUDE_CONFIG_DIR="$h/.claude" "$@"; }
run() { # run <home> <shell> <kit folder> <script> [extra env]; no terminal, so no question (GOTCHAS 17)
  local h="$1" sh="$2" kit="$3" s="$4"; shift 4
  in_home "$h" env SHELL="$sh" "$@" bash "$kit/$s" > "$h/out.txt" 2>&1 < /dev/null
}
pick() { # pick <home> <words>...: install.sh with bash, exit code in <home>/code
  local h="$1"; shift; in_home "$h" env SHELL=/usr/bin/bash bash "$KIT/install.sh" "$@" > "$h/out.txt" 2>&1 < /dev/null; echo $? > "$h/code"
}
blocks() { cat "$1" 2>/dev/null | grep -c '>>> clawd window colour'; }
has_plugin() { in_home "$1" claude plugin list --json 2>/dev/null | grep -q '"clawd@clawd"'; }
markets() { in_home "$1" claude plugin marketplace list --json 2>/dev/null | grep -c '"name": "clawd"'; }
clawds() { # the Clawd folders, plugins and marketplaces in a home, on one line
  local p m
  p=$(in_home "$1" claude plugin list --json 2>/dev/null | sed -n 's/^ *"id": "\(clawd[a-z-]*\)@.*/\1/p' | sort | tr '\n' ' ')
  m=$(in_home "$1" claude plugin marketplace list --json 2>/dev/null | sed -n 's/^ *"name": "\(clawd[a-z-]*\)".*/\1/p' | sort | tr '\n' ' ')
  echo "mods: $(cd "$1/.claude/mods" 2>/dev/null && ls -d clawd* 2>/dev/null | tr '\n' ' ')| plugins: $p| markets: $m"
}
ONE='mods: clawd | plugins: clawd | markets: clawd '
picked() { sed -n "s/^export const pick: Pick = { strip: '\([a-z]*\)', colour: '\([a-z]*\)', since: \([0-9]*\) }$/\2 \1/p" "$1/.claude/mods/clawd/hooks/pick.ts"; }
since() { sed -n 's/^export const pick.*since: \([0-9]*\) }$/\1/p' "$1/.claude/mods/clawd/hooks/pick.ts"; }
is() { [ "$(cat "$1/code" 2>/dev/null || echo 0)" = 0 ] && ! grep -q Failed "$1/out.txt" && [ "$(clawds "$1")" = "$ONE" ] && [ "$(picked "$1")" = "$2" ] && [ "$(blocks "$1/$RC")" = 1 ]; }

h=$(home fresh)
run "$h" /usr/bin/bash "$KIT" install.sh
ok "fresh bash: one block in the start-up file" '[ "$(blocks "$h/$RC")" = 1 ]'
ok "fresh bash: the start-up file parses" 'bash -n "$h/$RC"'
ok "fresh bash: orange mod, both themes and plugin in place, says to pick Clawd" '[ -f "$h/.claude/mods/clawd/hooks/register.tsx" ] && [ -f "$h/.claude/themes/clawd.json" ] && [ -f "$h/.claude/themes/clawd-blue.json" ] && [ "$(clawds "$h")" = "$ONE" ] && grep -q "pick Clawd\.$" "$h/out.txt"'
run "$h" /usr/bin/bash "$KIT" install.sh
ok "rerun: still one block, one marketplace, one plugin" '[ "$(blocks "$h/$RC")" = 1 ] && [ "$(markets "$h")" = 1 ] && has_plugin "$h"'
ok "rerun: no blank lines pile up" '[ "$(grep -c "^$" "$h/$RC")" -le 1 ]'

# upgrade: a changed mod over the first install
next="$BASE/next-kit"; cp -R "$KIT" "$next"; printf '\n// upgrade marker\n' >> "$next/clawd/hooks/register.tsx"
run "$h" /usr/bin/bash "$next" install.sh
ok "upgrade: the new mod is in place" 'grep -q "upgrade marker" "$h/.claude/mods/clawd/hooks/register.tsx"'
ok "upgrade: nothing doubled" '[ "$(blocks "$h/$RC")" = 1 ] && [ "$(markets "$h")" = 1 ] && has_plugin "$h"'

run "$h" /bin/zsh "$KIT" install.sh
ok "switch to zsh: block moves to .zshrc" '[ "$(blocks "$h/.zshrc")" = 1 ] && [ "$(blocks "$h/$RC")" = 0 ]'
ok "zsh block avoids zsh's read-only status variable" '! grep -q "local status" "$h/.zshrc"'

h=$(home old)
printf 'export KEEP=1\n\n# >>> clawd window colour (added by Clawd'"'"'s install.sh; delete this block to undo)\nfunction claude {\n  [ -t 1 ] && printf '"'"'\\033]11;#211812\\007'"'"'\n  command claude "$@"\n  local status=$?\n  [ -t 1 ] && printf '"'"'\\033]111\\007'"'"'\n  return $status\n}\n# <<< clawd window colour\n' > "$h/$RC"
run "$h" /usr/bin/bash "$KIT" install.sh
ok "old-style block: replaced by one new block" '[ "$(blocks "$h/$RC")" = 1 ] && ! grep -q "local status" "$h/$RC" && grep -q "WT_SESSION" "$h/$RC"'
ok "old-style block: their own lines kept" 'grep -q "^export KEEP=1$" "$h/$RC"'

h=$(home half)
printf 'export KEEP=1\n\n# >>> clawd window colour (half of it was deleted by hand)\nexport AFTER=1\n\nexport LAST=1\n' > "$h/$RC"
run "$h" /usr/bin/bash "$KIT" install.sh
run "$h" /usr/bin/bash "$KIT" install.sh
ok "half-deleted block: everything after it is kept, with one whole block" 'grep -q "^export AFTER=1$" "$h/$RC" && grep -q "^export LAST=1$" "$h/$RC" && [ "$(grep -c "^# <<< clawd window colour" "$h/$RC")" = 1 ]'
long="$(grep -c "" "$h/$RC")"; run "$h" /usr/bin/bash "$KIT" install.sh
ok "half-deleted block: another rerun adds no line" '[ "$(grep -c "" "$h/$RC")" = "$long" ]'
run "$h" /usr/bin/bash "$KIT" uninstall.sh
ok "half-deleted block: uninstalling keeps it all too" 'grep -q "^export AFTER=1$" "$h/$RC" && grep -q "^export LAST=1$" "$h/$RC" && ! grep -q "^# <<< clawd window colour" "$h/$RC"'
ok "half-deleted block: uninstalling says what is left" 'grep -q "still holds part of" "$h/out.txt"'

h=$(home alias)
printf "alias claude='claude --model opus'\n" > "$h/$RC"
run "$h" /usr/bin/bash "$KIT" install.sh
ok "own alias: no block added, and says why" '[ "$(blocks "$h/$RC")" = 0 ] && grep -q "already has its own claude command" "$h/out.txt"'
ok "own alias: still installed Clawd" '[ -f "$h/.claude/themes/clawd.json" ]'

h=$(home func)
printf 'claude() { command claude --verbose "$@"; }\n' > "$h/.zshrc"
run "$h" /bin/zsh "$KIT" install.sh
ok "own function: no block added, and says why" '[ "$(blocks "$h/.zshrc")" = 0 ] && grep -q "already has its own claude command" "$h/out.txt"'

h=$(home fish)
run "$h" /usr/bin/fish "$KIT" install.sh
ok "fish: no block anywhere, and says why" '[ ! -f "$h/$RC" ] && [ ! -f "$h/.zshrc" ] && grep -q "shell is fish" "$h/out.txt"'

h=$(home mac)
mkdir -p "$h/bin"; printf '#!/bin/sh\necho Darwin\n' > "$h/bin/uname"; chmod +x "$h/bin/uname"
run "$h" /bin/bash "$KIT" install.sh PATH="$h/bin:$PATH"
ok "Mac with bash: block in .bash_profile" '[ "$(blocks "$h/.bash_profile")" = 1 ] && [ ! -f "$h/.bashrc" ]'

# his colour and his strip, in any order, and one at a time
h=$(home picks)
pick "$h" blue
ok "blue: blue with the simple strip, says to pick Clawd Blue and how to swap" 'is "$h" "blue simple" && grep -q "pick Clawd Blue\.$" "$h/out.txt" && grep -q "/clawd valley or /clawd simple" "$h/out.txt" && grep -q "/theme for the colour" "$h/out.txt"'
ok "blue alone: an older /clawd pick still counts" '[ "$(since "$h")" = 0 ]'
pick "$h" VALLEY
ok "then the valley, in capitals: still blue, and newer than any /clawd pick" 'is "$h" "blue valley" && [ "$(since "$h")" -gt 1000000000 ]'
was="$(since "$h")"; run "$h" /usr/bin/bash "$KIT" install.sh
ok "a rerun with no word keeps both, and leaves a later /clawd pick alone" 'is "$h" "blue valley" && [ "$(since "$h")" = "$was" ]'
pick "$h" simple orange
ok "both at once, strip first" 'is "$h" "orange simple" && grep -q "pick Clawd\.$" "$h/out.txt"'
echo "export const pick: Pick = { strip: 'valley' }" > "$h/.claude/mods/clawd/hooks/pick.ts"; run "$h" /usr/bin/bash "$KIT" install.sh
ok "a pick file with parts missing: keeps what it names, the rest as the first time" 'is "$h" "orange valley" && [ "$(since "$h")" = 0 ]'
pick "$h" "blue valley"
ok "both in one pair of quotes" 'is "$h" "blue valley"'
for bad in green "blue vally"; do
  pick "$h" $bad
  ok "a wrong word ($bad): stops, says so, changes nothing" '[ "$(cat "$h/code")" = 1 ] && grep -q "Pick orange or blue, and simple or valley" "$h/out.txt" && [ "$(picked "$h")" = "blue valley" ] && [ "$(clawds "$h")" = "$ONE" ]'
done

# what the block hands to Claude Code in each theme, and that none of it stays in the shell afterwards
sed -n '/^function claude {/,/^}/p' "$h/$RC" | sed 's/\[ -t 1 \]/true/; s/command claude "\$@"/env/' > "$h/fn.sh"
sed "s/tint=0 night='#0f1724'/tint=0 night='#211812'/" "$h/fn.sh" > "$h/fn-brown.sh" # the block of someone who picked orange
gives() { # gives <theme or -> [VAR=x]...
  if [ "$1" = - ]; then rm -f "$h/.claude/look.json"; mkdir -p "$h/cfg"; rm -f "$h/cfg/settings.json"; else mkdir -p "$h/cfg"; printf '{"model":"x","theme":"%s"}\n' "$1" > "$h/cfg/settings.json"; fi; shift
  env -u WT_SESSION -u TERM_PROGRAM -u CLAWD_WINDOW -u TMUX -u COLORTERM -u CLAWD_NIGHT CLAUDE_CONFIG_DIR="$h/cfg" "$@" bash -c ". '$h/${FN:-fn.sh}'; claude | tr -d '\033' | tr '\007' '\n' | grep '^[]]11;\|^COLORTERM=\|^CLAWD_NIGHT=' | LC_ALL=C sort | tr '\n' ' '; echo \"after:\${COLORTERM:-}\${CLAWD_NIGHT:-}\""
}
ok "block parses, with no marker left in it" 'bash -n "$h/$RC" && ! grep -q "@" "$h/fn.sh"'
ok "Clawd theme: brown window, and he is told" '[ "$(gives custom:clawd WT_SESSION=x)" = "CLAWD_NIGHT=#211812 COLORTERM=truecolor ]11;#211812 after:" ]' 'gives custom:clawd WT_SESSION=x'
ok "Clawd Blue theme: navy window, and he is told" '! cmp -s "$h/fn.sh" "$h/fn-brown.sh" && [ "$(FN=fn-brown.sh gives custom:clawd-blue WT_SESSION=x)" = "CLAWD_NIGHT=#0f1724 COLORTERM=truecolor ]11;#0f1724 after:" ]'
ok "the one-line install's themes: the same two window colours" '[ "$(FN=fn-brown.sh gives custom:clawd:clawd-blue WT_SESSION=x)" = "CLAWD_NIGHT=#0f1724 COLORTERM=truecolor ]11;#0f1724 after:" ] && [ "$(gives custom:clawd:clawd WT_SESSION=x)" = "CLAWD_NIGHT=#211812 COLORTERM=truecolor ]11;#211812 after:" ]'
ok "another theme, or no settings yet: the colour picked here" '[ "$(gives dark WT_SESSION=x)" = "CLAWD_NIGHT=#0f1724 COLORTERM=truecolor ]11;#0f1724 after:" ] && [ "$(gives - WT_SESSION=x)" = "CLAWD_NIGHT=#0f1724 COLORTERM=truecolor ]11;#0f1724 after:" ]'
ok "Git Bash window: full colour, no window colour" '[ "$(gives custom:clawd TERM_PROGRAM=mintty)" = "COLORTERM=truecolor after:" ]'
ok "Terminal.app and tmux: neither" '[ "$(gives custom:clawd TERM_PROGRAM=Apple_Terminal)" = "after:" ] && [ "$(gives custom:clawd WT_SESSION=x TMUX=1)" = "after:" ]'

# over the one-line install, which reads the repo itself: his pick was ignored there (2026-12-23)
from() { in_home "$1" claude plugin list --json 2>/dev/null | sed -n '/"id": "clawd@clawd"/,/}/s/^ *"readFromFolder": "\(.*\)".*/\1/p' | sed 's/\\\\/\//g'; }
h=$(home line)
in_home "$h" claude plugin install clawd --marketplace "$(winpath "$KIT/..")" > "$h/out.txt" 2>&1 < /dev/null
had="$(from "$h")"
ok "one-line install: the repo installs by itself, themes and all" '[[ "$had" == */clawd-kit/clawd ]] && [ -f "$had/looks/clawd-blue.json" ] && grep -q "\"themes\": \"./looks/\"" "$KIT/../.claude-plugin/marketplace.json"'
pick "$h" blue valley
ok "over the one-line install: one Clawd, from the installer, as picked" 'is "$h" "blue valley" && [[ "$(from "$h")" == */.claude/mods/clawd ]]'
run "$h" /usr/bin/bash "$KIT" uninstall.sh
ok "over the one-line install: uninstalling leaves nothing" '[ "$(clawds "$h")" = "mods: | plugins: | markets: " ]'

# from 0.5.0, where the blue Clawd was a mod of his own
old="$BASE/old-kit"; mkdir -p "$old"
if git -C "$KIT/.." archive v0.5.0 clawd-kit 2>/dev/null | tar -x -C "$old"; then
  for was in orange blue; do
    h=$(home "from-$was")
    in_home "$h" env SHELL=/usr/bin/bash bash "$old/clawd-kit/install.sh" $was > "$h/out.txt" 2>&1 < /dev/null
    had="$(clawds "$h")"; run "$h" /usr/bin/bash "$KIT" install.sh
    ok "from 0.5.0 $was: stays $was, one mod, one new block" '[ "$had" != "mods: | plugins: | markets: " ] && is "$h" "$was simple" && grep -q CLAWD_NIGHT "$h/$RC"'
  done
else ok "the 0.5.0 kit is in the repo's history" false; fi

# the question, with the terminal check forced on
ask="$BASE/ask-kit"; cp -R "$KIT" "$ask"
sed 's/^elif \[ -t 0 \]; then/else/' "$KIT/install.sh" > "$ask/install.sh"
answer() { printf '%s\n' "$2" | in_home "$1" env SHELL=/usr/bin/bash bash "$ask/install.sh" > "$1/out.txt" 2>&1; }
h=$(home ask)
answer "$h" ""
ok "questions: both asked, and Enter the first time gives orange and simple" '! grep -q "\[ -t 0 \]" "$ask/install.sh" && grep -q "Which colour?" "$h/out.txt" && grep -q "Enter for orange" "$h/out.txt" && grep -q "Which strip" "$h/out.txt" && grep -q "Enter for simple" "$h/out.txt" && is "$h" "orange simple"'
answer "$h" "2
2"
ok "questions: 2 and 2 give the blue valley" 'is "$h" "blue valley"'
answer "$h" "
simple"
ok "questions: Enter keeps the colour, and a word does as well as a number" 'grep -q "Enter for blue" "$h/out.txt" && grep -q "Enter for valley" "$h/out.txt" && is "$h" "blue simple"'
answer "$h" "7"
ok "questions: a wrong answer changes nothing" 'grep -q "Pick orange or blue" "$h/out.txt" && [ "$(picked "$h")" = "blue simple" ]'

# when the wrapper tints, with the terminal check forced on
h=$(home logic)
run "$h" /usr/bin/bash "$KIT" install.sh
sed -n '/^function claude {/,/^}/p' "$h/$RC" | sed 's/\[ -t 1 \]/true/; s/command claude "\$@"/true/' > "$h/fn.sh"
tint() { env -u WT_SESSION -u TERM_PROGRAM -u CLAWD_WINDOW -u TMUX "$@" bash -c ". '$h/fn.sh'; claude" | od -c | grep -c '1   1   ;'; }
ok "tints in Windows Terminal" '[ "$(tint WT_SESSION=x)" -ge 1 ]'
ok "tints in VS Code" '[ "$(tint TERM_PROGRAM=vscode)" -ge 1 ]'
ok "leaves Terminal.app alone" '[ "$(tint TERM_PROGRAM=Apple_Terminal)" = 0 ]'
ok "leaves tmux alone" '[ "$(tint WT_SESSION=x TMUX=1)" = 0 ]'
ok "CLAWD_WINDOW=0 turns it off" '[ "$(tint WT_SESSION=x CLAWD_WINDOW=0)" = 0 ]'
ok "CLAWD_WINDOW=1 forces it" '[ "$(tint TERM_PROGRAM=Apple_Terminal CLAWD_WINDOW=1)" -ge 1 ]'
ok "keeps the exit code" 'bash -c ". \"$h/$RC\"; claude --version >/dev/null; exit \$?"'

h=$BASE/fresh
run "$h" /bin/zsh "$KIT" uninstall.sh
ok "uninstall: blocks, mod and both themes gone" '[ "$(blocks "$h/.zshrc")" = 0 ] && [ "$(blocks "$h/$RC")" = 0 ] && [ ! -e "$h/.claude/mods/clawd" ] && [ ! -e "$h/.claude/themes/clawd.json" ] && [ ! -e "$h/.claude/themes/clawd-blue.json" ]'
ok "uninstall: plugin and marketplace gone" '! has_plugin "$h" && [ "$(markets "$h")" = 0 ]'
run "$h" /bin/zsh "$KIT" uninstall.sh
ok "uninstall twice: no error" 'grep -q "Clawd is gone" "$h/out.txt"'
h=$BASE/picks
run "$h" /usr/bin/bash "$KIT" uninstall.sh
ok "uninstall the blue valley: no Clawd, theme or block left" '[ "$(clawds "$h")" = "mods: | plugins: | markets: " ] && [ ! -e "$h/.claude/themes/clawd-blue.json" ] && [ "$(blocks "$h/$RC")" = 0 ]'

echo "install.sh: $pass passed, $fail failed"
[ "$fail" = 0 ]
