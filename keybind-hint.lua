-- Keybind Hint: tells the shell when Super is held on its own.
-- Load it from ~/.config/hypr/bindings.lua:
--   dofile(os.getenv("HOME") .. "/.config/omarchy/plugins/io.github.dankingsley.keybind-hint/keybind-hint.lua")
-- It runs at config load, so a reload rebuilds it cleanly.

local id = "keybind-hint"
local held = false

local function fire(name)
  hl.dispatch(hl.dsp.global(id .. ":" .. name))
end

hl.bind("Super_L", function()
  held = true
  fire("down")
end, { non_consuming = true, ignore_mods = true, description = "Keybind hints: Super pressed" })

hl.bind("Super_L", function()
  if held then
    held = false
    fire("up")
  end
end, { release = true, non_consuming = true, ignore_mods = true, transparent = true, description = "Keybind hints: Super released" })

-- Any other key pressed while Super is held cancels the hint. Does nothing
-- unless Super is down, so ordinary typing is untouched.
hl.on("input.keyboard.key", function(...)
  if not held then return end
  local args = { ... }
  local code, state = args[1], args[#args]
  -- 125/126 are evdev Super_L/R, 133/134 the same keys as XKB keycodes.
  if state == 1 and code ~= 125 and code ~= 126 and code ~= 133 and code ~= 134 then
    held = false
    fire("cancel")
  end
end)

-- Open the app grid that shows each app's chord instead of the stock one.
-- Remove this line to keep the stock grid on Super + Alt + Space.
hl.unbind("SUPER + ALT + SPACE")
hl.bind("SUPER + ALT + SPACE", hl.dsp.global(id .. ":apps"), { description = "Apps (with keybind hints)" })
