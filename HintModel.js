.pragma library

// Pure helpers that tie Omarchy menu rows to the Hyprland keybinding that
// does the same job. No QML types here, so the module is unit-testable in node.

var KEY_NAMES = {
  RETURN: "Enter", BACKSPACE: "Backspace", ESCAPE: "Esc", SPACE: "Space",
  TAB: "Tab", DELETE: "Del", PRINT: "PrtSc", MINUS: "-", EQUAL: "=",
  BRACKETLEFT: "[", BRACKETRIGHT: "]", SEMICOLON: ";", APOSTROPHE: "'",
  GRAVE: "`", SLASH: "/", BACKSLASH: "\\", PERIOD: ".", COMMA: ",",
  LEFT: "←", RIGHT: "→", UP: "↑", DOWN: "↓", PAGE_UP: "PgUp", PAGE_DOWN: "PgDn",
  XF86AUDIORAISEVOLUME: "Vol +", XF86AUDIOLOWERVOLUME: "Vol -", XF86AUDIOMUTE: "Mute"
}

var MOD_NAMES = { SUPER: "Super", SHIFT: "Shift", CTRL: "Ctrl", ALT: "Alt" }

// "SUPER SHIFT + F" -> "Super + Shift + F". The records pad chords with spaces
// and join alternatives with " / "; only the first alternative is shown.
function prettyChord(chord) {
  var first = String(chord || "").split(" / ")[0].trim()
  if (!first) return ""
  var halves = first.split(" + ")
  var mods = halves.length > 1 ? halves[0].trim().split(/\s+/) : []
  var key = (halves.length > 1 ? halves.slice(1).join(" + ") : halves[0]).trim()
  var parts = []
  for (var i = 0; i < mods.length; i++) {
    if (mods[i]) parts.push(MOD_NAMES[mods[i].toUpperCase()] || mods[i])
  }
  var upper = key.toUpperCase()
  if (KEY_NAMES[upper]) key = KEY_NAMES[upper]
  else if (/^code:\d+$/i.test(key)) key = key.toLowerCase()
  else if (key.length === 1) key = key.toUpperCase()
  parts.push(key)
  return parts.join(" + ")
}

function stripLauncher(cmd) {
  return String(cmd || "").trim()
    .replace(/^(setsid\s+)?uwsm[- ]app\s+--\s+/, "")
    .replace(/^exec\s+/, "")
    .trim()
}

// Every sub-command of "a || b && c" so a bind chained to a fallback still
// matches the menu row that runs one half.
function commandParts(cmd) {
  var out = []
  var pieces = stripLauncher(cmd).split(/\s*(?:\|\||&&|;)\s*/)
  for (var i = 0; i < pieces.length; i++) {
    var piece = stripLauncher(pieces[i])
    if (piece) out.push(piece)
  }
  return out
}

function quotedStrings(text) {
  var out = []
  var re = /["']([^"']+)["']/g
  var m
  var src = String(text || "")
  while ((m = re.exec(src))) out.push(m[1])
  // Web-app binds often pass the URL bare: launch-or-focus-webapp name https://x
  var bare = /(?:^|\s)(https?:\/\/[^\s"']+)/g
  while ((m = bare.exec(src))) if (out.indexOf(m[1]) === -1) out.push(m[1])
  return out
}

function normalizeLabel(text) {
  return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}

// Describe what a bind triggers so rows can be matched without re-parsing.
function indexBind(bind) {
  var cmd = String(bind.cmd || "")
  var routes = []
  var panels = []
  var m

  var globalRe = /omarchy:(menu|panel)\.([A-Za-z0-9_.\-]+)/g
  while ((m = globalRe.exec(cmd))) {
    if (m[1] === "menu") routes.push(m[2])
    else panels.push(m[2])
  }
  // This plugin's own app grid stands in for the "apps" menu row.
  if (/keybind-hint:apps/.test(cmd)) routes.push("apps")
  var menuRe = /omarchy-menu(?:\s+(?:toggle|summon|open))?\s+['"]?([A-Za-z0-9_.\-]+)/g
  while ((m = menuRe.exec(cmd))) routes.push(m[1])
  var panelRe = /omarchy-shell\s+shell\s+(?:toggle|summon)\s+['"]?([A-Za-z0-9_.\-]+)/g
  while ((m = panelRe.exec(cmd))) panels.push(m[1])

  // A bind Hyprland only knows as a Lua function reports no command. Omarchy's
  // menu binds are named "<Route> menu", which is enough to find the row.
  var named = /^([A-Za-z-]+)(?: menu)$/.exec(String(bind.desc || ""))
  if (!cmd && named) routes.push(named[1].toLowerCase())

  var launch = launchTokens(cmd, bind.type)

  return {
    pretty: prettyChord(bind.chord),
    desc: bind.desc || "",
    isLaunch: launch.length > 0 || /omarchy-launch-|launch-or-focus|uwsm-app/.test(cmd),
    launch: launch,
    length: String(bind.chord || "").split(" / ")[0].replace(/\s+/g, "").length,
    descKey: normalizeLabel(bind.desc),
    parts: bind.type === "lua" ? [] : commandParts(cmd),
    strings: quotedStrings(cmd),
    routes: routes,
    panels: panels
  }
}

// Launchers that open "the default X" rather than a named app.
var GENERIC_LAUNCHERS = {
  browser: 1, terminal: 1, editor: 1, tui: 1, webapp: 1, shell: 1, about: 1,
  screensaver: 1, "config-editor": 1, "discord-community": 1, "or-focus": 1,
  "or-focus-tui": 1, "or-focus-webapp": 1, "floating-terminal-with-presentation": 1
}

function firstWord(text) {
  var word = String(text || "").trim().split(/\s+/)[0] || ""
  return word.replace(/^.*\//, "").toLowerCase()
}

// The app names a bind opens: "omarchy-launch-spotify" -> spotify,
// "omarchy-launch-tui 'btop'" -> btop, "uwsm-app -- omawrite" -> omawrite.
// "browser", "terminal" and "editor" come back as "@browser" etc. and are
// resolved against the user's defaults.
function launchTokens(cmd, type) {
  var out = []
  if (type === "lua") return out
  var parts = commandParts(cmd)
  for (var i = 0; i < parts.length; i++) {
    var m = /^omarchy-launch-([a-z0-9-]+)(.*)$/.exec(parts[i])
    if (m) {
      var name = m[1]
      var rest = m[2]
      var quoted = quotedStrings(rest)
      if (name === "tui" || name === "or-focus-tui") {
        if (quoted.length) out.push(firstWord(quoted[0]))
      } else if (name === "or-focus") {
        for (var q = 0; q < quoted.length; q++) out.push(firstWord(quoted[q]))
      } else if (name === "browser" || name === "terminal" || name === "editor") {
        out.push("@" + name)
      } else if (name.indexOf("terminal-") === 0) {
        out.push(name.slice("terminal-".length))
      } else if (!GENERIC_LAUNCHERS[name]) {
        out.push(name.replace(/-cwd$/, ""))
      }
      continue
    }
  }
  // commandParts strips the "uwsm-app --" wrapper, so look for it on the raw
  // command: "uwsm-app -- omawrite" opens omawrite.
  var wrapped = /(?:^|\|\||&&|;)\s*(?:setsid\s+)?uwsm[- ]app\s+--\s+(\S+)/g
  var w
  while ((w = wrapped.exec(String(cmd || "")))) {
    var word = firstWord(w[1])
    if (word && word.indexOf("omarchy-") !== 0) out.push(word)
  }
  return out
}

function buildIndex(binds) {
  var list = []
  var byDesc = {}
  var defaults = {}
  for (var i = 0; i < binds.length; i++) {
    if (binds[i].defaults) { defaults = binds[i].defaults; continue }
    if (!binds[i].chord) continue
    var b = indexBind(binds[i])
    list.push(b)
    if (b.descKey && (!byDesc[b.descKey] || b.length < byDesc[b.descKey].length)) byDesc[b.descKey] = b
  }
  return { list: list, byDesc: byDesc, defaults: defaults }
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

// True when the row's command toggles or summons this shell panel.
function actionOpensPanel(action, panel) {
  return new RegExp("(?:toggle|summon)\\s+['\"]?" + escapeRegExp(panel) + "(?:['\"\\s]|$)").test(action)
}

// The pretty chord that runs the same thing as this menu row, or "".
// `resolveRoute` is the menu's own route resolver (id or alias -> row id), so a
// bind for "capture" lands on the row the menu itself would open.
function hintFor(entry, index, resolveRoute) {
  if (!entry || !index || entry.id === "root") return ""
  var best = null
  var action = String(entry.action || "")
  var actionParts = commandParts(action)

  for (var i = 0; i < index.list.length; i++) {
    var b = index.list[i]
    var hit = false

    for (var r = 0; r < b.routes.length && !hit; r++) {
      hit = !!resolveRoute && resolveRoute(b.routes[r]) === entry.id
    }

    if (!hit && action) {
      for (var n = 0; n < b.panels.length && !hit; n++) hit = actionOpensPanel(action, b.panels[n])
      for (var c = 0; c < actionParts.length && !hit; c++) {
        for (var q = 0; q < b.parts.length && !hit; q++) hit = actionParts[c] === b.parts[q]
      }
      // Web apps: the bind and the row share the URL, not the wrapper command.
      for (var s = 0; s < b.strings.length && !hit; s++) {
        if (/^https?:\/\//.test(b.strings[s]) && action.indexOf(b.strings[s]) !== -1) hit = true
      }
    }

    if (hit && (!best || b.length < best.length)) best = b
  }

  // Last resort: same name. Only for shallow rows, where a name is unambiguous.
  if (!best && entry.kind !== "menu" && String(entry.id).split(".").length <= 2) {
    var name = normalizeLabel(entry.label)
    best = index.byDesc[name] || index.byDesc[name + "s"] || index.byDesc[name.replace(/s$/, "")] || null
  }
  return best ? best.pretty : ""
}

// ------------------------------------------------------------------- apps

function appTokens(app) {
  var tokens = {}
  function add(text) {
    var t = String(text || "").toLowerCase().replace(/\.desktop$/, "")
    if (t.length >= 3) tokens[t] = 1
    var segments = t.split(/[.\-_ ]+/)
    for (var i = 0; i < segments.length; i++) if (segments[i].length >= 3) tokens[segments[i]] = 1
  }
  add(app.id)
  add(app.name)
  add(app.startupClass)
  add(firstWord(app.exec))
  return tokens
}

// The chord that launches this .desktop app, or "". `app` is
// { id, name, exec, startupClass }.
function appHintFor(app, index) {
  if (!app || !index) return ""
  var tokens = appTokens(app)
  var exec = String(app.exec || "")
  var best = null
  for (var i = 0; i < index.list.length; i++) {
    var b = index.list[i]
    var hit = false
    for (var l = 0; l < b.launch.length && !hit; l++) {
      var token = b.launch[l]
      if (token.charAt(0) === "@") {
        var def = String((index.defaults || {})[token.slice(1)] || "").toLowerCase()
        // A default may be an id or a bare command (firefox, foot, nvim).
        hit = def.length >= 3 && !!tokens[def.replace(/\.desktop$/, "")]
      } else {
        hit = !!tokens[token]
      }
    }
    // Web apps: the .desktop Exec carries the same URL as the bind.
    for (var s = 0; s < b.strings.length && !hit; s++) {
      if (/^https?:\/\//.test(b.strings[s]) && exec.indexOf(b.strings[s]) !== -1) hit = true
    }
    if (hit && (!best || b.length < best.length)) best = b
  }
  return best ? best.pretty : ""
}

// Binds that open apps, for the hold-Super card.
function launchBinds(binds, limit) {
  var out = []
  var seen = {}
  for (var i = 0; i < binds.length && out.length < limit; i++) {
    var b = binds[i]
    if (!b.chord || b.type === "lua" || !b.desc) continue
    var cmd = String(b.cmd || "")
    if (!/omarchy-launch-|launch-or-focus|uwsm-app/.test(cmd)) continue
    var key = normalizeLabel(b.desc)
    if (seen[key]) continue
    seen[key] = true
    out.push([prettyChord(b.chord), b.desc])
  }
  return out
}

// ---------------------------------------------------------------- context

// `apps` is the parsed app-hints.json: [{ match, name, hints: [[chord, what]] }].
function matchApp(apps, windowClass, title) {
  var cls = String(windowClass || "")
  var ttl = String(title || "")
  for (var i = 0; i < apps.length; i++) {
    var re = null
    var titleRe = null
    try {
      // An entry may match on the title alone; an empty class never matches.
      if (apps[i].match) re = new RegExp(apps[i].match, "i")
      if (apps[i].matchTitle) titleRe = new RegExp(apps[i].matchTitle, "i")
    } catch (e) { continue }
    if ((re && cls && re.test(cls)) || (titleRe && ttl && titleRe.test(ttl))) return apps[i]
  }
  return null
}

// Omarchy binds that act on the focused window or workspace, chosen by what the
// bind is called rather than by hard-coded keys, so a remap in bindings.lua
// shows up here too. Listed in the order a newcomer is likely to need them.
var WINDOW_PRIORITY = [
  "close window", "full screen", "toggle window floating", "toggle window split",
  "pop window out", "universal copy", "universal paste", "universal cut",
  "focus on left window", "focus on right window", "swap window to the left",
  "swap window to the right", "tiled full screen", "next workspace",
  "previous workspace", "toggle scratchpad", "move window to scratchpad",
  "resize window", "move window", "toggle window transparency"
]

function windowBinds(binds, limit) {
  var out = []
  var seen = {}
  for (var p = 0; p < WINDOW_PRIORITY.length && out.length < limit; p++) {
    for (var i = 0; i < binds.length; i++) {
      var key = normalizeLabel(binds[i].desc)
      if (!key || seen[key] || key.indexOf(WINDOW_PRIORITY[p]) !== 0) continue
      seen[key] = true
      out.push([prettyChord(binds[i].chord), binds[i].desc])
      break
    }
  }
  return out
}
