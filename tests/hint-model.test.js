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
