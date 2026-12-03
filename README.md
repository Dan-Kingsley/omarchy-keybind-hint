# Keybind Hint

An Omarchy shell plugin that helps you use the keyboard instead of the menu.

- **Menu hints.** Every Omarchy menu row that has a Hyprland keybind shows it on the right (`Capture   Super + Ctrl + C`). The chords are read from your live bindings, so remaps in `~/.config/hypr/bindings.lua` show up.
- **Hold Super.** Hold Super alone for 2 seconds (no other key, no mouse movement) and a card lists shortcuts for the focused app, such as `Alt + ←` for back in a browser, next to Omarchy's window controls. Release Super to close it.

## Install

```bash
omarchy plugin add <git-url-of-this-repo> --enable
```

Or copy this folder to `~/.config/omarchy/plugins/io.github.dankingsley.keybind-hint/` and run `omarchy plugin enable io.github.dankingsley.keybind-hint`.

The plugin replaces the built-in Omarchy menu with a patched copy (it is declared as a clone of `omarchy.menu`), so the menu keeps working while the plugin is enabled.

### Enable the Super hold (one line, one time)

Hyprland owns the keyboard, so it has to tell the shell when Super is held. Add this to `~/.config/hypr/bindings.lua` and reload Hyprland:

```lua
dofile(os.getenv("HOME") .. "/.config/omarchy/plugins/io.github.dankingsley.keybind-hint/keybind-hint.lua")
```

The plugin does not inject this at runtime: changing binds in a live compositor with `hyprctl eval` crashed Hyprland during development.

## Usage

- Open the Omarchy menu (`Super + Space`). Rows with a keybind show it on the right.
- Hold `Super` for 2 seconds on any window.
- Add or override app hints in `~/.config/omarchy/keybind-hint/app-hints.json`; your entries are checked before the bundled ones:

```json
[
  {
    "name": "My app",
    "match": "^my-app-class$",
    "hints": [["Ctrl + K", "Command palette"]]
  }
]
```

`match` is a case-insensitive regex on the window class (`hyprctl activewindow -j | jq .class`). `matchTitle` matches the window title instead.

## Dependencies

Omarchy 4.5 or later, Hyprland with the Lua config, `bash`, `jq`, `hyprctl`. Nothing else is installed or downloaded.

## How it works

`KeybindData.sh` calls `omarchy-menu-keybindings --print` and reads the record cache it writes in `~/.cache/omarchy/`. `HintModel.js` matches menu rows to binds by menu route, panel, command, URL, then name. Nothing leaves your machine.

## Maintenance note

`Menu.qml` and `MenuModel.js` are copies of Omarchy's, patched to add a `hint` column and a wider card. After an Omarchy update that changes the menu, re-copy them from `$OMARCHY_PATH/shell/plugins/menu/` and re-apply the changes marked `keybind-hint` in `Menu.qml`, or disable this plugin to fall back to the stock menu.

## Removal

```bash
omarchy plugin remove io.github.dankingsley.keybind-hint
```

Then delete the `dofile(...)` line from `~/.config/hypr/bindings.lua`.

## Development

`node tests/hint-model.test.js` runs the matcher tests and prints how many of your menu rows have a hint.

## License

MIT
