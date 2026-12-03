# Keybind Hint

An Omarchy shell plugin that helps you use the keyboard instead of the menu.

- **Menu hints.** Every Omarchy menu row that has a Hyprland keybind shows it on the right (`Capture   Super + Ctrl + C`). The chords are read from your live bindings, so remaps in `~/.config/hypr/bindings.lua` show up.
- **App rows.** When the menu lists apps (searching, for example), each app that has a launch keybind shows it, e.g. `Spotify   Super + Shift + M`. "Browser", "terminal" and "editor" binds match your configured defaults only.
- **Hold Super.** Hold Super alone for 2 seconds (no other key, no mouse movement) and a card lists shortcuts for the focused app, such as `Alt + ←` for back in a browser, next to Omarchy's window controls. Release Super to close it.

### Not covered

The stock dock grid is untouched. This plugin ships its own copy of the grid with a chord on each app tile and points `Super + Alt + Space` at it.

## Install

```bash
omarchy plugin add <git-url-of-this-repo> --enable
```

Or copy this folder to `~/.config/omarchy/plugins/io.github.dan-kingsley.keybind-hint/` and run `omarchy plugin enable io.github.dan-kingsley.keybind-hint`.

The plugin replaces the built-in Omarchy menu with a patched copy (it is declared as a clone of `omarchy.menu`), so the menu keeps working while the plugin is enabled.

### The Super hold hook (automatic)

Hyprland owns the keyboard, so it has to tell the shell when Super is held. On first run the plugin adds one marked block to `~/.config/hypr/bindings.lua` that loads `keybind-hint.lua`, keeps a one-time backup at `bindings.lua.keybind-hint.bak`, and reloads Hyprland's config. The block is skipped if the plugin is removed. The same hook points `Super + Alt + Space` at this plugin's app grid.

- Opt out: create `~/.config/omarchy/keybind-hint/no-auto-hook` before enabling.
- Undo: `~/.config/omarchy/plugins/io.github.dan-kingsley.keybind-hint/InstallHook.sh --remove`

The plugin never injects binds into a running Hyprland: doing that with `hyprctl eval` crashed the compositor during development.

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
omarchy plugin remove io.github.dan-kingsley.keybind-hint
```

Run `InstallHook.sh --remove` first (before removing) to take the block out of `~/.config/hypr/bindings.lua`; a block left behind is harmless.

## Development

`node tests/hint-model.test.js` runs the matcher tests and prints how many of your menu rows have a hint.

## License

MIT. See [LICENSE](LICENSE).

`Menu.qml`, `MenuModel.js` and `AppGrid.qml` are modified copies of files from Omarchy, which is also MIT licensed. They remain under Omarchy's copyright and licence terms; the changes made here are under the licence above.
