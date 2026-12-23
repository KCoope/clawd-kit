#!/usr/bin/env bash
# Clawd for Claude Code on macOS, Linux, WSL and Git Bash. Safe to rerun.
#   bash install.sh                asks for his colour and his strip
#   bash install.sh blue valley    or name them: orange or blue, simple or valley. One word changes only that one.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
config="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"

if ! command -v claude >/dev/null 2>&1; then
  echo "Claude Code isn't on the PATH in this shell. Install it here first, then run this again." >&2
  exit 1
fi

# His colour and his strip: the words given, else the answers, else what is installed now (orange and simple the first time).
dest="$config/mods/clawd"
colour=orange; strip=simple; since=0
kept() { sed -n "s/^export const pick.*$1: '*\([a-z0-9]*\).*/\1/p" "$dest/hooks/pick.ts" 2>/dev/null || true; }
if [ -f "$dest/hooks/pick.ts" ]; then
  [ "$(kept colour)" != blue ] || colour=blue
  [ "$(kept strip)" != valley ] || strip=valley
  since="$(kept since)"; case "$since" in ''|*[!0-9]*) since=0 ;; esac
elif [ -d "$config/mods/clawd-peaks" ]; then colour=blue; fi # the blue Clawd was a mod of his own before 0.6.0
take() { # one word; `since` tells the mod that this strip is newer than one picked with /clawd
  case "$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')" in
    orange) colour=orange ;;
    blue) colour=blue ;;
    simple) strip=simple; since="$(date +%s)" ;;
    valley) strip=valley; since="$(date +%s)" ;;
    '') ;;
    *) echo "Pick orange or blue, and simple or valley, like this: bash install.sh blue valley" >&2; exit 1 ;;
  esac
}
if [ $# -gt 0 ]; then
  read -ra words <<< "$*"
  for word in "${words[@]}"; do take "$word"; done
elif [ -t 0 ]; then
  echo "Which colour?"
  echo "  1  orange"
  echo "  2  blue"
  printf 'Type 1 or 2, or press Enter for %s: ' "$colour"
  read -r answer || answer=""
  case "$answer" in 1) answer=orange ;; 2) answer=blue ;; esac
  take "$answer"
  echo "Which strip above your prompt?"
  echo "  1  simple: he runs and jumps while Claude works"
  echo "  2  valley: he acts out what Claude is doing"
  printf 'Type 1 or 2, or press Enter for %s: ' "$strip"
  read -r answer || answer=""
  case "$answer" in 1) answer=simple ;; 2) answer=valley ;; esac
  take "$answer"
fi
if [ "$colour" = blue ]; then theme="Clawd Blue"; tint="#0f1724"; else theme="Clawd"; tint="#211812"; fi
# whole names, since clawd also matches clawd-peaks (GOTCHAS 16), and as JSON, since the plain list looks different in
# each terminal (GOTCHAS 34); the list is read first, so an early grep exit can't cut claude off and fail the pipe
has_market() { local l; l="$(claude plugin marketplace list --json 2>/dev/null)" || true; grep -Eq "\"name\": *\"$1\"" <<< "$l"; }
has_plugin() { local l; l="$(claude plugin list --json 2>/dev/null)" || true; grep -Eq "\"id\": *\"$1@$1\"" <<< "$l"; }

# The blue Clawd of 0.5.0 and before comes out first: both would draw above the prompt and answer /clawd.
if has_plugin clawd-peaks; then claude plugin uninstall clawd-peaks@clawd-peaks >/dev/null; fi
if has_market clawd-peaks; then claude plugin marketplace remove clawd-peaks >/dev/null; fi
rm -rf "${config:?}/mods/clawd-peaks"

# A Clawd installed straight from GitHub comes out too: it has the same name, and it can't hold what was picked here.
from_here() { local l; l="$(claude plugin marketplace list --json 2>/dev/null)" || true; grep -Eq '"path": *"[^"]*mods[\\/]+clawd"' <<< "$l"; }
if has_market clawd && ! from_here; then
  if has_plugin clawd; then claude plugin uninstall clawd@clawd >/dev/null; fi
  claude plugin marketplace remove clawd >/dev/null
fi

# The mod installs from the config folder as a one-plugin marketplace.
mkdir -p "$config/mods" "$config/themes"
rm -rf "${dest:?}"
cp -R "$here/clawd" "$dest"
sed "s/^export const pick: Pick = .*/export const pick: Pick = { strip: '$strip', colour: '$colour', since: $since }/" "$here/clawd/hooks/pick.ts" > "$dest/hooks/pick.ts"
if has_market clawd; then
  claude plugin marketplace update clawd
else
  claude plugin marketplace add "$dest"
fi
if ! has_plugin clawd; then
  claude plugin install clawd@clawd
fi
cp "$here/clawd/looks/clawd.json" "$config/themes/clawd.json"
cp "$here/clawd/looks/clawd-blue.json" "$config/themes/clawd-blue.json"

# Window colour: a claude wrapper in the shell's start-up file. Old blocks come out of all three first.
zrc="${ZDOTDIR:-$HOME}/.zshrc"
case "$(basename "${SHELL:-bash}")" in
  zsh) rc="$zrc" ;;
  bash) if [ "$(uname -s)" = Darwin ]; then rc="$HOME/.bash_profile"; else rc="$HOME/.bashrc"; fi ;;
  *) rc="" ;;
esac

strip_block() {
  [ -f "$1" ] && grep -q '>>> clawd window colour' "$1" || return 0
  # drop the old block and the blank line above it; one with no closing line stays, as what follows is not ours
  awk '
    function keep(  i) { while (above > 0) { print ""; above-- } for (i = 0; i < n; i++) print held[i]; n = 0; skip = 0 }
    /^# >>> clawd window colour/ { if (skip) { while (n > 0 && held[n - 1] == "") n--; keep() } skip = 1; above = blank; blank = 0; n = 0; held[n++] = $0; next }
    skip { held[n++] = $0; if (/^# <<< clawd window colour/) { skip = 0; n = 0; above = 0 } next }
    /^$/ { blank++; next }
    { while (blank > 0) { print ""; blank-- } print }
    END { if (skip) keep(); while (blank > 0) { print ""; blank-- } }
  ' "$1" > "$1.clawd-tmp"
  cat "$1.clawd-tmp" > "$1"
  rm -f "$1.clawd-tmp"
}
for f in "$HOME/.bashrc" "$HOME/.bash_profile" "$zrc"; do strip_block "$f"; done

note=""
if [ -z "$rc" ]; then
  note="Your shell is $(basename "${SHELL:-unknown}"), so the window colour was left out. Clawd and the theme work as usual."
elif [ -f "$rc" ] && grep -Eq '^[[:space:]]*(alias[[:space:]]+claude=|function[[:space:]]+claude([[:space:]]|\{|$)|claude[[:space:]]*\(\))' "$rc"; then
  # their own claude command stays theirs
  note="$rc already has its own claude command, so the window colour was left out. Clawd and the theme work as usual."
else
  touch "$rc"
  sed "s/@TINT@/$tint/" >> "$rc" <<'EOF'

# >>> clawd window colour (added by Clawd's install.sh; delete this block to undo)
# Brown or navy while Claude Code runs, to go with your Clawd theme, in Windows Terminal and VS Code only.
# CLAWD_WINDOW=1 forces it, CLAWD_WINDOW=0 turns it off.
function claude {
  local tint=0 night='@TINT@'
  case "$(sed -n 's/.*"theme"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json" 2>/dev/null)" in
    custom:clawd|custom:clawd:clawd) night='#211812' ;;
    custom:clawd-blue|custom:clawd:clawd-blue) night='#0f1724' ;;
  esac
  if [ -t 1 ] && [ -z "${TMUX:-}" ] && [ "${CLAWD_WINDOW:-}" != 0 ]; then
    if [ -n "${WT_SESSION:-}" ] || [ "${TERM_PROGRAM:-}" = vscode ] || [ "${CLAWD_WINDOW:-}" = 1 ]; then tint=1; fi
  fi
  # Clawd is told the colour, so his night sky can let it through; and these three show full colour without saying so
  if [ "$tint" = 1 ]; then printf '\033]11;%s\007' "$night"; local -x CLAWD_NIGHT="$night"; fi
  if [ -z "${TMUX:-}" ] && { [ -n "${WT_SESSION:-}" ] || [ "${TERM_PROGRAM:-}" = vscode ] || [ "${TERM_PROGRAM:-}" = mintty ]; }; then local -x COLORTERM=truecolor; fi
  command claude "$@"
  local code=$?
  if [ "$tint" = 1 ]; then printf '\033]111\007'; fi
  return $code
}
# <<< clawd window colour
EOF
fi

echo
echo "Clawd is installed: $colour, with the $strip strip. Open a new terminal tab, type claude, run /theme and pick $theme."
echo "Swap any time inside Claude Code: /clawd valley or /clawd simple for the strip, /theme for the colour."
echo "In VS Code, start it in the terminal (View, Terminal). The Claude Code chat panel does not show him."
if [ -n "$note" ]; then echo "$note"; fi
