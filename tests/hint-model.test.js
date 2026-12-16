// Run: node tests/hint-model.test.js   (needs a live Omarchy session for real data)
const fs = require("fs")
const path = require("path")
const { execFileSync } = require("child_process")
const vm = require("vm")

const src = fs.readFileSync(path.join(__dirname, "..", "HintModel.js"), "utf8").replace(/^\.pragma library/m, "")
const ctx = {}
vm.createContext(ctx)
vm.runInContext(src, ctx)

let failed = 0
function eq(actual, expected, label) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { failed++; console.error("FAIL", label, JSON.stringify(actual), "!=", JSON.stringify(expected)) }
}

eq(ctx.prettyChord("SUPER SHIFT + F"), "Super + Shift + F", "chord")
eq(ctx.prettyChord("SUPER + RETURN / SUPER + KP_ENTER"), "Super + Enter", "alternatives")
eq(ctx.prettyChord("PRINT"), "PrtSc", "bare key")
eq(ctx.commandParts("uwsm-app -- foo --a || bar"), ["foo --a", "bar"], "parts")

const binds = [
  { chord: "SUPER + K", desc: "Keybindings", type: "exec", cmd: "omarchy-menu-keybindings" },
  { chord: "SUPER CTRL + C", desc: "Capture menu", type: "lua", cmd: 'hl.dsp.global("omarchy:menu.capture")' },
  { chord: "SUPER CTRL + E", desc: "Emojis", type: "lua", cmd: 'hl.dsp.global("omarchy:panel.omarchy.emojis")' },
]
const index = ctx.buildIndex(binds)
const resolve = (r) => ({ capture: "trigger.capture" })[r] || r
eq(ctx.hintFor({ id: "learn.keybindings", label: "Keybindings", action: "omarchy-menu-keybindings", kind: "action", aliases: [] }, index, resolve), "Super + K", "exec match")
eq(ctx.hintFor({ id: "trigger.capture", label: "Capture", kind: "menu", aliases: [], action: "" }, index, resolve), "Super + Ctrl + C", "route match")
eq(ctx.hintFor({ id: "trigger.clip", label: "Emojis", kind: "action", aliases: [], action: "omarchy-shell shell summon omarchy.emojis" }, index, resolve), "Super + Ctrl + E", "panel match")
eq(ctx.hintFor({ id: "x", label: "Nothing", kind: "action", aliases: [], action: "echo" }, index, resolve), "", "no match")

eq(ctx.hintFor({ id: "system", label: "System", kind: "menu", aliases: [], action: "" },
  ctx.buildIndex([{ chord: "SUPER + ESCAPE", desc: "System menu", type: "", cmd: "" }]), (r) => r), "Super + Esc", "function bind named <route> menu")

eq(ctx.hintFor({ id: "apps", label: "Apps", kind: "menu", aliases: [], action: "" },
  ctx.buildIndex([{ chord: "SUPER ALT + SPACE", desc: "Apps (with keybind hints)", type: "lua", cmd: 'hl.dsp.global("keybind-hint:apps")' }]), (r) => r), "Super + Alt + Space", "own app-grid bind")

// Matching apps by window class and title
const apps = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "app-hints.json"), "utf8"))
eq(ctx.matchApp(apps, "", ""), null, "no window matches nothing")
eq(ctx.matchApp(apps, "chromium", "x").name, "Browser", "browser class")
eq(ctx.matchApp(apps, "foot", "nvim file.txt").name, "Neovim", "nvim by title")
eq(ctx.matchApp(apps, "foot", "~/Work").name, "Terminal", "plain terminal")

// App launcher
const appIdx = ctx.buildIndex([
  { defaults: { browser: "firefox", terminal: "foot", editor: "nvim" } },
  { chord: "SUPER SHIFT + M", desc: "Music", type: "exec", cmd: "omarchy-launch-spotify" },
  { chord: "SUPER SHIFT + T", desc: "Activity", type: "exec", cmd: "omarchy-launch-tui 'btop'" },
  { chord: "SUPER SHIFT + B", desc: "Browser", type: "exec", cmd: "omarchy-launch-browser" },
  { chord: "SUPER SHIFT + F", desc: "File manager", type: "exec", cmd: "omarchy-launch-nautilus" },
  { chord: "SUPER SHIFT + M", desc: "Mantle", type: "exec", cmd: "omarchy-launch-or-focus-webapp mantle https://mantle.example.org" },
  { chord: "SUPER SHIFT + Y", desc: "YouTube", type: "exec", cmd: "omarchy-launch-webapp 'https://youtube.com/'" },
  { chord: "SUPER SHIFT + W", desc: "Omawrite", type: "exec", cmd: "uwsm-app -- omawrite" },
])
eq(ctx.appHintFor({ id: "spotify", name: "Spotify", exec: "spotify %U" }, appIdx), "Super + Shift + M", "app spotify")
eq(ctx.appHintFor({ id: "btop", name: "btop++", exec: "btop" }, appIdx), "Super + Shift + T", "app tui")
eq(ctx.appHintFor({ id: "firefox", name: "Firefox", exec: "firefox %u" }, appIdx), "Super + Shift + B", "default browser")
eq(ctx.appHintFor({ id: "chromium", name: "Chromium", exec: "chromium" }, appIdx), "", "non-default browser")
eq(ctx.appHintFor({ id: "org.gnome.Nautilus", name: "Files", exec: "nautilus --new-window" }, appIdx), "Super + Shift + F", "nautilus")
eq(ctx.appHintFor({ id: "Mantle", name: "Mantle", exec: 'omarchy-launch-webapp "https://mantle.example.org"' }, appIdx), "Super + Shift + M", "bare-url webapp")
eq(ctx.appHintFor({ id: "YouTube", name: "YouTube", exec: 'omarchy-launch-webapp "https://youtube.com/"' }, appIdx), "Super + Shift + Y", "webapp")
eq(ctx.appHintFor({ id: "omawrite", name: "Omawrite", exec: "omawrite" }, appIdx), "Super + Shift + W", "uwsm-app")
eq(ctx.launchBinds([{ chord: "SUPER SHIFT + M", desc: "Music", type: "exec", cmd: "omarchy-launch-spotify" }, { chord: "SUPER + K", desc: "Keybindings", type: "exec", cmd: "omarchy-menu-keybindings" }], 5), [["Super + Shift + M", "Music"]], "launchBinds")

// Coverage report against the installed menu (informational).
try {
  const menu = path.join(process.env.OMARCHY_PATH || "/usr/share/omarchy", "default/omarchy/omarchy-menu.jsonc")
  const json = JSON.parse(fs.readFileSync(menu, "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1"))
  const real = execFileSync(path.join(__dirname, "..", "KeybindData.sh")).toString().trim().split("\n").filter(Boolean).map(JSON.parse)
  const idx = ctx.buildIndex(real)
  const MM = {}; vm.createContext(MM)
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "MenuModel.js"), "utf8").replace(/^\.pragma library/m, ""), MM)
  const items = {}
  for (const [id, v] of Object.entries(json)) items[id] = { id, kind: "menu", aliases: v.aliases || [] }
  const order = Object.keys(json)
  MM.resolveRoute = MM.resolveRoute
  let hit = 0, total = 0
  for (const [id, v] of Object.entries(json)) {
    const entry = { id, label: v.label, action: v.action || "", kind: v.action ? "action" : "menu", aliases: v.aliases || [] }
    const hint = ctx.hintFor(entry, idx, (r) => MM.resolveRoute(items, order, r))
    total++
    if (hint) { hit++; console.log(id.padEnd(40), hint) }
  }
  console.log(`\n${hit}/${total} menu rows have a keybind hint`)
} catch (e) { console.log("coverage report skipped:", e.message) }

process.exit(failed ? 1 : 0)
