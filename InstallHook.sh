#!/bin/bash
# Loads keybind-hint.lua from the user's Hyprland config, once.
#
#   InstallHook.sh           add the block to ~/.config/hypr/bindings.lua if missing
#   InstallHook.sh --remove  take the block out again
#
# The hook is loaded by Hyprland itself at config load. It is never injected
# into a running compositor: re-binding keys with `hyprctl eval` crashed
# Hyprland while this plugin was being developed.
#
# Opt out by creating ~/.config/omarchy/keybind-hint/no-auto-hook.
set -euo pipefail

id="io.github.dan-kingsley.keybind-hint"
config="$HOME/.config/hypr/bindings.lua"
begin="-- >>> keybind-hint (managed by the Keybind Hint plugin)"
end="-- <<< keybind-hint"
lua="$HOME/.config/omarchy/plugins/$id/keybind-hint.lua"

block() {
  cat <<BLOCK
$begin
-- Skipped silently if the plugin is gone. Remove this block to stop the Super-hold hint and
-- the keybind-hint app grid, or run: $(dirname "$lua")/InstallHook.sh --remove
do
  local path = os.getenv("HOME") .. "/.config/omarchy/plugins/$id/keybind-hint.lua"
  local file = io.open(path, "r")
  if file then file:close(); dofile(path) end
end
$end
BLOCK
}

installed() { [[ -f $config ]] && grep -qF -- "$begin" "$config"; }

if [[ ${1:-} == "--remove" ]]; then
  installed || exit 0
  tmp=$(mktemp "$config.XXXXXX")
  awk -v b="$begin" -v e="$end" '$0 == b {skip = 1} !skip {print} $0 == e {skip = 0}' "$config" >"$tmp"
  mv "$tmp" "$config"
  hyprctl reload >/dev/null 2>&1 || true
  exit 0
fi

[[ -e $HOME/.config/omarchy/keybind-hint/no-auto-hook ]] && exit 0
[[ -f $lua ]] || exit 0
installed && exit 0

mkdir -p "$(dirname "$config")"
touch "$config"
[[ -e $config.keybind-hint.bak ]] || cp -p "$config" "$config.keybind-hint.bak"
{ printf '\n'; block; } >>"$config"

# A normal config reload, the same call Omarchy's own tools make.
hyprctl reload >/dev/null 2>&1 || true
