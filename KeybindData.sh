#!/bin/bash
# Prints the user's Hyprland keybindings as JSON Lines, one object per bind:
#   {"chord":"SUPER SHIFT + F","desc":"File manager","type":"exec","cmd":"omarchy-launch-nautilus"}
#
# The data comes from `omarchy-menu-keybindings`, which already merges Omarchy's
# default Lua binds with the user's bindings.lua. Running it with --print warms
# its record cache; the cache holds the dispatcher and command columns that
# --print drops. Nothing is written by this script and nothing is sent anywhere.
set -u

cache_dir="${XDG_CACHE_HOME:-$HOME/.cache}/omarchy"

# The apps that "browser", "terminal" and "editor" binds resolve to, so the app
# launcher can show Super + Shift + B next to the default browser only.
default_of() { "$1" 2>/dev/null | head -n 1; }
jq -n -c \
  --arg browser "$(default_of omarchy-default-browser)" \
  --arg terminal "$(default_of omarchy-default-terminal)" \
  --arg editor "$(default_of omarchy-default-editor)" \
  '{defaults: {browser: $browser, terminal: $terminal, editor: $editor}}'

command -v omarchy-menu-keybindings >/dev/null 2>&1 || exit 0

# --records is keyed on the hash of the Hyprland binds and every Lua config
# file, so it is rebuilt whenever the user's bindings change and never stale.
records=$(mktemp)
trap 'rm -f "$records"' EXIT
omarchy-menu-keybindings --records >"$records" 2>/dev/null || true

if [[ -s $records ]]; then
  # "<chords padded>  → <description>\t<type>\t<command>"
  jq -R -c '
    split("\t") as $f
    | ($f[0] | split(" → ")) as $head
    | select(($head | length) >= 2)
    | {
        chord: ($head[0] | gsub("^\\s+|\\s+$"; "") | gsub("\\s+"; " ")),
        desc: ($head[1:] | join(" → ")),
        type: ($f[1] // ""),
        cmd: ($f[2:] | join("\t"))
      }
  ' "$records"
else
  omarchy-menu-keybindings --print 2>/dev/null | jq -R -c '
    split(" → ") as $head
    | select(($head | length) >= 2)
    | { chord: ($head[0] | gsub("^\\s+|\\s+$"; "") | gsub("\\s+"; " ")), desc: ($head[1:] | join(" → ")), type: "", cmd: "" }
  '
fi
