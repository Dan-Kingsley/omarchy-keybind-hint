import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland
import Quickshell.Wayland
import qs.Commons as Commons
import "HintModel.js" as HintModel

// Hold Super for two seconds, with no other key and no pointer movement, and a
// card lists the keybinds that matter for the focused window: the app's own
// shortcuts (Alt + ← in a browser) beside Omarchy's window controls.
//
// Hyprland owns the keyboard, so the shell cannot see a bare Super press by
// itself. This service registers three Hyprland global shortcuts, and
// keybind-hint.lua fires them; InstallHook.sh makes the user's bindings.lua load it. The hook
// is deliberately not injected at runtime: re-binding keys in a live compositor
// with `hyprctl eval` crashed Hyprland.
//   down   - Super pressed
//   up     - Super released
//   cancel - any other key pressed while Super is held
Item {
  id: root

  // Injected by omarchy-shell.
  property var shell: null
  property var manifest: null

  readonly property string appId: "keybind-hint"
  readonly property int holdMs: 2000
  readonly property string home: Quickshell.env("HOME")

  property bool superHeld: false
  property bool shown: false

  // Snapshot of the window the hold started on.
  property string windowClass: ""
  property string windowTitle: ""

  property var binds: []
  property var bundledApps: []
  property var userApps: []
  readonly property var matchedApp: HintModel.matchApp(userApps.concat(bundledApps), windowClass, windowTitle)
  readonly property var omarchyHints: HintModel.windowBinds(binds, 10)
  readonly property var launchHints: HintModel.launchBinds(binds, 12)

  function localPath(file) {
    return decodeURIComponent(String(Qt.resolvedUrl(file)).replace(/^file:\/\//, ""))
  }

  function parseJsonArray(text) {
    try {
      var parsed = JSON.parse(text)
      return Array.isArray(parsed) ? parsed : []
    } catch (e) {
      return []
    }
  }

  // ------------------------------------------------------------- app grid
  //
  // Omarchy's app grid with the launch chord on each tile. Hyprland's
  // Super + Alt + Space still opens the stock grid unless keybind-hint.lua
  // is loaded, which points it here. The app list comes through the shell's
  // app-library capability, which a plugin of the menu kind receives.
  AppGrid {
    id: appGrid
    appLibrary: root.shell ? root.shell.appLibrary : null
  }

  GlobalShortcut {
    appid: root.appId
    name: "apps"
    description: "Toggle the app grid with keybind hints"
    onPressed: appGrid.toggle()
  }

  // ------------------------------------------------------------ lifecycle

  function superDown() {
    root.superHeld = true
    root.shown = false
    root.loadBinds()
    holdTimer.restart()
  }

  function superRelease() {
    root.superHeld = false
    holdTimer.stop()
    settleTimer.stop()
    hideTimer.stop()
    root.shown = false
  }

  function reveal() {
    var top = ToplevelManager.activeToplevel
    root.windowClass = top ? String(top.appId || "") : ""
    root.windowTitle = top ? String(top.title || "") : ""
    root.shown = true
    hideTimer.restart()
  }

  // Super held while dragging a window with the mouse is not a request for
  // help: only a still pointer counts. Sampled twice, 300ms apart, just before
  // the hold completes, so nothing is spawned for an ordinary Super tap.
  Timer {
    id: holdTimer
    interval: root.holdMs - 300
    onTriggered: {
      cursorA.running = true
    }
  }

  Timer {
    id: settleTimer
    interval: 300
    onTriggered: cursorB.running = true
  }

  // A stuck popup (missed release event) clears itself.
  Timer {
    id: hideTimer
    interval: 30000
    onTriggered: root.superRelease()
  }

  Process {
    id: cursorA
    command: ["hyprctl", "cursorpos"]
    stdout: StdioCollector {
      onStreamFinished: {
        root.cursorStart = this.text.trim()
        if (root.superHeld) settleTimer.restart()
      }
    }
  }

  property string cursorStart: ""

  Process {
    id: cursorB
    command: ["hyprctl", "cursorpos"]
    stdout: StdioCollector {
      onStreamFinished: {
        if (root.superHeld && this.text.trim() === root.cursorStart) root.reveal()
      }
    }
  }

  GlobalShortcut {
    appid: root.appId
    name: "down"
    description: "Super pressed (hold for keybind hints)"
    onPressed: root.superDown()
  }

  GlobalShortcut {
    appid: root.appId
    name: "up"
    description: "Super released"
    onPressed: root.superRelease()
  }

  GlobalShortcut {
    appid: root.appId
    name: "cancel"
    description: "Another key was pressed while Super was held"
    onPressed: root.superRelease()
  }

  // ----------------------------------------------------------------- data

  // One-time and idempotent: makes Hyprland load keybind-hint.lua from the
  // user's bindings.lua (see InstallHook.sh). Does nothing once the block is
  // there, or if the user opted out.
  Process {
    id: hookInstaller
    command: ["bash", root.localPath("InstallHook.sh")]
  }

  Component.onCompleted: {
    hookInstaller.running = true
    root.loadBinds()
  }

  function loadBinds() {
    if (bindProc.running) return
    bindProc.fresh = []
    bindProc.command = ["bash", root.localPath("KeybindData.sh")]
    bindProc.running = true
  }

  Process {
    id: bindProc
    property var fresh: []
    stdout: SplitParser {
      onRead: function(line) {
        try { bindProc.fresh.push(JSON.parse(line)) } catch (e) {}
      }
    }
    onExited: if (fresh.length > 0) root.binds = fresh
  }

  FileView {
    path: root.localPath("app-hints.json")
    watchChanges: true
    onFileChanged: reload()
    onLoaded: root.bundledApps = root.parseJsonArray(text())
  }

  // Your own entries, checked before the bundled ones:
  //   ~/.config/omarchy/keybind-hint/app-hints.json
  FileView {
    path: root.home + "/.config/omarchy/keybind-hint/app-hints.json"
    watchChanges: true
    onFileChanged: reload()
    onLoaded: root.userApps = root.parseJsonArray(text())
    onLoadFailed: root.userApps = []
    printErrors: false
  }

  // ------------------------------------------------------------------- UI

  PanelWindow {
    id: overlay

    readonly property var focusedScreen: {
      var monitor = Hyprland.focusedMonitor
      var name = monitor ? String(monitor.name || "") : ""
      for (var i = 0; i < Quickshell.screens.length; i++) {
        if (Quickshell.screens[i].name === name) return Quickshell.screens[i]
      }
      return Quickshell.screens.length > 0 ? Quickshell.screens[0] : null
    }

    visible: root.shown && !!focusedScreen
    screen: focusedScreen
    color: "transparent"
    exclusionMode: ExclusionMode.Ignore
    WlrLayershell.layer: WlrLayer.Overlay
    WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
    WlrLayershell.namespace: "keybind-hint"
    implicitWidth: card.width
    implicitHeight: card.height
    // An empty mask lets every click fall through to the window below.
    mask: Region {}

    Rectangle {
      id: card

      readonly property int pad: Commons.Style.space(20)
      readonly property int columnWidth: Commons.Style.space(300)

      width: pad * 2 + columnWidth * 3 + Commons.Style.space(32) * 2
      height: pad * 2 + header.implicitHeight + Commons.Style.space(14) + Math.max(appColumn.implicitHeight, omarchyColumn.implicitHeight) + Commons.Style.space(14) + footer.implicitHeight
      radius: Commons.Style.cornerRadius
      color: Commons.Color.menu.background
      border.width: Math.max(1, Commons.Style.space(2))
      border.color: Commons.Color.menu.border

      ColumnLayout {
        anchors.fill: parent
        anchors.margins: card.pad
        spacing: Commons.Style.space(14)

        Text {
          id: header
          Layout.fillWidth: true
          textFormat: Text.PlainText
          text: root.matchedApp ? root.matchedApp.name + "  ·  " + root.windowClass : (root.windowClass || "Desktop")
          color: Commons.Color.menu.text
          font.family: Commons.Style.fontFamily
          font.pixelSize: Commons.Style.font.heading
          font.weight: Font.Medium
          elide: Text.ElideRight
        }

        RowLayout {
          Layout.fillWidth: true
          spacing: Commons.Style.space(32)

          HintColumn {
            id: appColumn
            Layout.preferredWidth: card.columnWidth
            Layout.alignment: Qt.AlignTop
            title: "In this app"
            rows: root.matchedApp ? root.matchedApp.hints : []
            emptyText: "No hints for “" + root.windowClass + "” yet. Add some in ~/.config/omarchy/keybind-hint/app-hints.json"
          }

          HintColumn {
            id: omarchyColumn
            Layout.preferredWidth: card.columnWidth
            Layout.alignment: Qt.AlignTop
            title: "Omarchy windows"
            rows: root.omarchyHints
            emptyText: "Keybindings not loaded yet."
          }

          HintColumn {
            Layout.preferredWidth: card.columnWidth
            Layout.alignment: Qt.AlignTop
            title: "Launch apps"
            rows: root.launchHints
            emptyText: "No app-launching keybinds found."
          }
        }

        Text {
          id: footer
          Layout.fillWidth: true
          textFormat: Text.PlainText
          text: "Release Super to close"
          color: Commons.Color.menu.text
          opacity: 0.5
          font.family: Commons.Style.fontFamily
          font.pixelSize: Commons.Style.font.caption
          horizontalAlignment: Text.AlignRight
        }
      }
    }
  }

  // One titled list of [chord, description] pairs.
  component HintColumn: ColumnLayout {
    id: column

    property string title: ""
    property var rows: []
    property string emptyText: ""

    spacing: Commons.Style.space(6)

    Text {
      textFormat: Text.PlainText
      text: column.title
      color: Commons.Color.menu.text
      opacity: 0.55
      font.family: Commons.Style.fontFamily
      font.pixelSize: Commons.Style.font.caption
      font.capitalization: Font.AllUppercase
    }

    Text {
      visible: column.rows.length === 0
      Layout.fillWidth: true
      textFormat: Text.PlainText
      text: column.emptyText
      wrapMode: Text.WordWrap
      color: Commons.Color.menu.text
      opacity: 0.6
      font.family: Commons.Style.fontFamily
      font.pixelSize: Commons.Style.font.bodySmall
    }

    Repeater {
      model: column.rows

      RowLayout {
        id: hintRow
        required property var modelData

        Layout.fillWidth: true
        spacing: Commons.Style.space(10)

        Rectangle {
          Layout.preferredWidth: Commons.Style.space(128)
          Layout.preferredHeight: keys.implicitHeight + Commons.Style.space(6)
          radius: Math.min(Commons.Style.cornerRadius, Commons.Style.space(6))
          color: Commons.Color.menu.selectedBackground
          border.width: 1
          border.color: Qt.alpha(Commons.Color.menu.text, 0.18)

          Text {
            id: keys
            anchors.fill: parent
            anchors.margins: Commons.Style.space(3)
            textFormat: Text.PlainText
            text: hintRow.modelData[0]
            color: Commons.Color.menu.selectedText
            font.family: Commons.Style.fontFamily
            font.pixelSize: Commons.Style.font.bodySmall
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            elide: Text.ElideRight
          }
        }

        Text {
          Layout.fillWidth: true
          textFormat: Text.PlainText
          text: hintRow.modelData[1]
          color: Commons.Color.menu.text
          font.family: Commons.Style.fontFamily
          font.pixelSize: Commons.Style.font.body
          elide: Text.ElideRight
        }
      }
    }
  }
}
