import QtQuick
import "cpu.js" as C

// Top-bar Diablo II CPU vessel icon.
// Left-click: open/close detailed CPU, per-core, clock/thermal & process popup.
// Right-click: cycle compact label format ("28%" → "4.9G" → "71°C" → "9.0c").
Item {
    id: root

    property var prevRaw: null
    property bool hasDelta: false
    property bool busy: false
    property var liveStats: null

    readonly property var mockStats: C.normalizeStats(sd.values.mockStats)
    readonly property var stats: root.mockStats || root.liveStats
    readonly property string labelFormat: sd.values.labelFormat || "pct"
    readonly property string potionStyle: sd.values.potionStyle || "auto"
    readonly property string fillDirection: sd.values.fillDirection || "vertical"
    readonly property int pollMs: Math.max(1, Math.min(30, Number(sd.values.pollSeconds) || 2)) * 1000

    function refresh() {
        if (root.mockStats || root.busy) return
        root.busy = true
        sd.exec(["sh", "-c", C.TELEMETRY_SH], function(r) {
            root.busy = false
            if (r && r.code === 0 && r.stdout) {
                var parsed = C.parseTelemetry(r.stdout, root.prevRaw)
                if (parsed) {
                    root.prevRaw = parsed.raw
                    root.hasDelta = parsed.isDelta
                    root.liveStats = parsed.stats
                }
            }
        })
    }

    Component.onCompleted: root.refresh()

    Connections {
        target: sd
        function onVisibleChanged(visible) {
            if (visible) root.refresh()
        }
    }

    // Fast 220ms follow-up after first boot-average sample so live delta lands almost instantly.
    Timer {
        interval: 220
        running: sd.visible && !root.mockStats && root.prevRaw !== null && !root.hasDelta
        repeat: false
        onTriggered: root.refresh()
    }

    Timer {
        interval: root.pollMs
        running: sd.visible && !root.mockStats
        repeat: true
        onTriggered: root.refresh()
    }

    DiabloVessel {
        anchors.fill: parent
        anchors.topMargin: 1
        anchors.bottomMargin: 1
        shape: "bar"
        ready: root.stats !== null
        ratio: root.stats ? root.stats.ratio : 0
        label: C.formatCompactLabel(root.stats, root.labelFormat)
        potionStyle: root.potionStyle
        fillDirection: root.fillDirection
        hovered: area.containsMouse
    }

    MouseArea {
        id: area
        objectName: "cpuToolbarButton"
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        onClicked: (mouse) => {
            if (mouse.button === Qt.RightButton) {
                sd.setValue("labelFormat", C.nextLabelFormat(root.labelFormat))
                return
            }
            sd.call("popup.toggle", { surface: "details" })
        }
    }
}
