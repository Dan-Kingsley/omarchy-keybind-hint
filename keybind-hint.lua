-- Keybind Hint: tells the shell when Super has been held on its own.
-- Loaded from ~/.config/hypr/bindings.lua by the block InstallHook.sh adds, at
-- config load, so a reload rebuilds it cleanly.
--
-- All timing happens here, where the real key state is known:
--   * Super held HOLD_MS with no other key pressed -> fire "down" (show)
--   * Super released, or any other key pressed      -> fire "up"   (hide), but
--     only if "down" was fired, so a plain tap sends nothing at all
-- The shell only reacts to those two global shortcuts.

local id = "keybind-hint"
local HOLD_MS = 1700 -- the shell adds a short stillness check on top: ~2s total

-- Hyprland reports XKB keycodes (evdev + 8): 133 is Super_L, 9 is Escape.
local SUPER = { [133] = true, [125] = true }
local ESCAPE = { [9] = true, [1] = true }

local held, armed, shown, swallow_menu = false, false, false, false
local generation = 0

local function fire(name)
  hl.dispatch(hl.dsp.global(id .. ":" .. name))
end

local function disarm()
  generation = generation + 1
  armed = false
end

local function hide()
  disarm()
  if shown then
    shown = false
    fire("up")
  end
end

-- Event arguments are (keycode, time, state): state 1 press, 0 release.
hl.on("input.keyboard.key", function(code, _, state)
  if SUPER[code] then
    if state == 1 and not held then
      held, swallow_menu = true, false
      generation = generation + 1
      local mine = generation
      armed = true
      hl.timer(function()
        if armed and held and generation == mine then
          armed = false
          shown = true
          fire("down")
        end
      end, { timeout = HOLD_MS, type = "oneshot" })
    elseif state == 0 then
      held = false
      hide()
    end
    return
  end

  if held and state == 1 then
    -- Super + Esc is Omarchy's System menu. While the card is up, Esc closes
    -- the card instead (see the bind below).
    if shown and ESCAPE[code] then swallow_menu = true end
    hide()
  end
end)

-- Omarchy binds Super + Esc to the System menu. Keep that, except when the
-- hint card is showing: then Esc only dismisses the card.
hl.unbind("SUPER + ESCAPE")
hl.bind("SUPER + ESCAPE", function()
  if shown then
    hide()
    return
  end
  if swallow_menu then
    swallow_menu = false
    return
  end
  hl.dispatch(hl.dsp.global("omarchy:menu.system"))
end, { description = "System menu" })

-- Open the app grid that shows each app's chord instead of the stock one.
-- Remove this line to keep the stock grid on Super + Alt + Space.
hl.unbind("SUPER + ALT + SPACE")
hl.bind("SUPER + ALT + SPACE", hl.dsp.global(id .. ":apps"), { description = "Apps (with keybind hints)" })
