#!/usr/bin/env bash
# Removes what install.sh added: Clawd, his marketplace, both themes and the window block.
set -euo pipefail

config="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
for mod in clawd clawd-peaks; do # clawd-peaks: the blue one of 0.5.0 and before
  if command -v claude >/dev/null 2>&1; then
    claude plugin uninstall "$mod@$mod" >/dev/null 2>&1 || true
    claude plugin marketplace remove "$mod" >/dev/null 2>&1 || true
  fi
  rm -rf "${config:?}/mods/$mod"
done
rm -f "$config/themes/clawd.json" "$config/themes/clawd-blue.json"

strip_block() {
  [ -f "$1" ] && grep -q '>>> clawd window colour' "$1" || return 0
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
  if grep -q '>>> clawd window colour' "$1"; then echo "$1 still holds part of Clawd's window colour block. Its last line is missing, so what is left is yours to delete."; fi
}
for f in "$HOME/.bashrc" "$HOME/.bash_profile" "${ZDOTDIR:-$HOME}/.zshrc"; do strip_block "$f"; done

echo "Clawd is gone. Open a new terminal tab; if Claude Code still shows the Clawd colours, run /theme and pick another."
