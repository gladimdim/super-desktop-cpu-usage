import QtQuick
import QtQuick.Layouts
import "cpu.js" as C

// CPU inspector popup below the top-bar Diablo II CPU vessel:
// round Diablo II crystal orb, User/System/I-O breakdown, per-core alchemical
// flame bars, clock & thermal readout, top 5 CPU processes, and quick switches.
Rectangle {
    id: root
    color: sd.theme.background
    radius: 12
    border.color: sd.theme.muted
    border.width: 1

    readonly property color textSoft: C.soft(sd.theme, 0.28)
    readonly property color textHint: C.soft(sd.theme, 0.44)
    readonly property color accentText: C.readable(sd.theme, ["accent", "green", "cyan"], 4.5)
    readonly property color sysBarColor: C.readable(sd.theme, ["cyan", "blue", "magenta"], 3.2)
    readonly property color warnText: C.readable(sd.theme, ["yellow", "orange", "accent"], 4.5)
    readonly property color dangerText: C.readable(sd.theme, ["red", "orange", "magenta"], 4.5)

    property var prevRaw: null
    property bool hasDelta: false
    property bool busy: false
    property var liveStats: null
    property var liveProcs: []

    readonly property var mockStats: C.normalizeStats(sd.values.mockStats)
    readonly property var stats: root.mockStats || root.liveStats
    readonly property var procs: (sd.values.mockProcesses && sd.values.mockProcesses.length)
        ? sd.values.mockProcesses
        : root.liveProcs

    readonly property string labelFormat: sd.values.labelFormat || "pct"
    readonly property string potionStyle: sd.values.potionStyle || "auto"

    function refresh() {
        if (!root.mockStats) {
            if (root.busy) return
            root.busy = true
            sd.exec(["sh", "-c", C.TELEMETRY_SH], function(r) {
                root.busy = false
                if (r && r.code === 0 && r.stdout) {
                    var parsed = C.parseTelemetry(r.stdout, root.prevRaw)
                    if (parsed) {
                        root.prevRaw = parsed.raw
                        root.hasDelta = parsed.isDelta
                        root.liveStats = parsed.stats
                        if (!(sd.values.mockProcesses && sd.values.mockProcesses.length)) {
                            refreshProcesses(parsed.stats.coreCount)
                        }
                    }
                }
            })
        } else if (!(sd.values.mockProcesses && sd.values.mockProcesses.length)) {
            refreshProcesses(root.mockStats.coreCount)
        }
    }

    function refreshProcesses(coreCount) {
        sd.exec(["ps", "-eo", "pcpu=,comm="], function(r) {
            if (r && r.code === 0 && r.stdout) {
                root.liveProcs = C.parseTopProcesses(r.stdout, coreCount || 1, 5)
            }
        })
    }

    Component.onCompleted: root.refresh()

    Timer {
        interval: 220
        running: sd.visible && !root.mockStats && root.prevRaw !== null && !root.hasDelta
        repeat: false
        onTriggered: root.refresh()
    }

    Timer {
        interval: 2000
        running: sd.visible && !root.mockStats
        repeat: true
        onTriggered: root.refresh()
    }

    onStatsChanged: coreCanvas.requestPaint()
    onPotionStyleChanged: coreCanvas.requestPaint()

    ColumnLayout {
        id: contentCol
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        anchors.margins: 12
        spacing: 9

        onImplicitHeightChanged: {
            if (implicitHeight > 0) {
                sd.call("popup.resize", {
                    surface: sd.surfaceId,
                    height: Math.min(580, Math.ceil(implicitHeight + 24))
                })
            }
        }

        // ── Hero Orb + Primary CPU summary ──────────────────────────────────
        RowLayout {
            Layout.fillWidth: true
            spacing: 12

            DiabloVessel {
                Layout.preferredWidth: 66
                Layout.preferredHeight: 66
                shape: "orb"
                ready: root.stats !== null
                ratio: root.stats ? root.stats.ratio : 0
                label: C.formatCompactLabel(root.stats, root.labelFormat)
                subLabel: C.formatOrbSubLabel(root.stats, root.labelFormat)
                potionStyle: root.potionStyle
                fillDirection: "vertical"
                hovered: false
            }

            ColumnLayout {
                Layout.fillWidth: true
                spacing: 2

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 6
                    Text {
                        Layout.fillWidth: true
                        text: root.stats ? root.stats.modelShort : "Processor"
                        color: root.textHint
                        font.family: sd.theme.fontFamily
                        font.pixelSize: 11
                        font.bold: true
                        elide: Text.ElideRight
                    }
                    Rectangle {
                        id: refreshPill
                        implicitWidth: refreshLabel.implicitWidth + 14
                        implicitHeight: 22
                        radius: 6
                        color: refreshArea.containsMouse ? sd.theme.accent : sd.theme.surface
                        border.color: sd.theme.muted
                        border.width: 1

                        Text {
                            id: refreshLabel
                            anchors.centerIn: parent
                            text: "Refresh"
                            color: refreshArea.containsMouse ? sd.theme.background : sd.theme.foreground
                            font.family: sd.theme.fontFamily
                            font.pixelSize: 11
                            font.bold: true
                        }
                        MouseArea {
                            id: refreshArea
                            objectName: "refreshButton"
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: root.refresh()
                        }
                    }
                }

                Text {
                    Layout.fillWidth: true
                    text: root.stats
                        ? (Math.round(root.stats.ratio * 100) + "% · " + C.formatActiveCores(root.stats) + " / " + root.stats.coreCount + " cores")
                        : "Reading CPU…"
                    color: sd.theme.foreground
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 16
                    font.bold: true
                    elide: Text.ElideRight
                }

                Text {
                    Layout.fillWidth: true
                    text: C.formatClockThermalLine(root.stats)
                    color: (root.stats && (root.stats.ratio >= 0.85 || (root.stats.tempC !== null && root.stats.tempC >= 90)))
                        ? root.dangerText
                        : ((root.stats && (root.stats.ratio >= 0.56 || (root.stats.tempC !== null && root.stats.tempC >= 78)))
                            ? root.warnText
                            : root.textSoft)
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 12
                    elide: Text.ElideRight
                }

                Text {
                    Layout.fillWidth: true
                    visible: root.stats !== null
                    text: root.stats
                        ? ("Load: " + root.stats.load1 + ", " + root.stats.load5 + ", " + root.stats.load15
                           + (root.stats.runningTasks ? (" · Tasks " + root.stats.runningTasks) : ""))
                        : ""
                    color: root.textHint
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                    elide: Text.ElideRight
                }
            }
        }

        // ── Segmented CPU breakdown bar (User vs System vs I/O vs Idle) ─────
        ColumnLayout {
            Layout.fillWidth: true
            spacing: 4

            Rectangle {
                id: segTrack
                Layout.fillWidth: true
                Layout.preferredHeight: 8
                radius: 4
                color: sd.theme.surface
                clip: true

                Row {
                    anchors.fill: parent
                    Rectangle {
                        height: parent.height
                        width: root.stats ? Math.round(segTrack.width * root.stats.userRatio) : 0
                        color: root.stats && root.stats.ratio >= 0.85
                            ? root.dangerText
                            : (root.stats && root.stats.ratio >= 0.56 ? root.warnText : sd.theme.accent)
                    }
                    Rectangle {
                        height: parent.height
                        width: {
                            if (!root.stats) return 0
                            var usedW = Math.round(segTrack.width * root.stats.userRatio)
                            return Math.max(0, Math.min(segTrack.width - usedW, Math.round(segTrack.width * root.stats.sysRatio)))
                        }
                        color: root.sysBarColor
                    }
                    Rectangle {
                        height: parent.height
                        width: {
                            if (!root.stats) return 0
                            var taken = Math.round(segTrack.width * root.stats.userRatio) + Math.round(segTrack.width * root.stats.sysRatio)
                            return Math.max(0, Math.min(segTrack.width - taken, Math.round(segTrack.width * root.stats.ioRatio)))
                        }
                        color: Qt.alpha(sd.theme.foreground, 0.26)
                    }
                }
            }

            RowLayout {
                Layout.fillWidth: true
                spacing: 8
                Text {
                    text: "● User " + (root.stats ? (Math.round(root.stats.userRatio * 100) + "%") : "--")
                    color: root.accentText
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                }
                Text {
                    text: "● Sys " + (root.stats ? (Math.round(root.stats.sysRatio * 100) + "%") : "--")
                    color: root.textSoft
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                }
                Text {
                    text: "● I/O " + (root.stats ? (Math.round(root.stats.ioRatio * 100) + "%") : "--")
                    color: root.textSoft
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                }
                Item { Layout.fillWidth: true }
                Text {
                    text: "Idle " + (root.stats ? (Math.round(root.stats.idleRatio * 100) + "%") : "--")
                    color: root.textHint
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                }
            }
        }

        // ── Per-Core Alchemical Flame Strip ─────────────────────────────────
        ColumnLayout {
            Layout.fillWidth: true
            spacing: 4

            RowLayout {
                Layout.fillWidth: true
                Text {
                    text: root.stats ? ("Per-Core Activity (" + root.stats.coreCount + ")") : "Per-Core Activity"
                    color: root.textHint
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                    font.bold: true
                }
                Item { Layout.fillWidth: true }
                Text {
                    visible: root.stats !== null
                    text: root.stats
                        ? ("Peak #" + root.stats.hotCoreIndex + " · " + Math.round(root.stats.hotCoreRatio * 100) + "%")
                        : ""
                    color: (root.stats && root.stats.hotCoreRatio >= 0.85) ? root.dangerText : root.textSoft
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                }
            }

            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: 28
                radius: 6
                color: sd.theme.surface
                border.color: sd.theme.muted
                border.width: 1

                Canvas {
                    id: coreCanvas
                    anchors.fill: parent
                    anchors.margins: 4
                    renderStrategy: Canvas.Immediate

                    onWidthChanged: requestPaint()
                    onHeightChanged: requestPaint()

                    Connections {
                        target: sd
                        function onThemeChanged() { coreCanvas.requestPaint() }
                    }

                    onPaint: {
                        var ctx = getContext("2d")
                        var w = width
                        var h = height
                        ctx.clearRect(0, 0, w, h)
                        if (w < 10 || h < 6 || !root.stats) return

                        var list = root.stats.coreRatios || []
                        var n = list.length
                        if (n <= 0) return

                        var gap = n > 32 ? 1.0 : (n > 16 ? 1.6 : 2.5)
                        var bw = Math.max(1.5, (w - gap * (n - 1)) / n)
                        var slotColor = Qt.alpha(sd.theme.foreground, 0.08)

                        for (var i = 0; i < n; i++) {
                            var x = i * (bw + gap)
                            var r = Math.min(1, Math.max(0, Number(list[i]) || 0))

                            // Empty core slot background
                            ctx.fillStyle = slotColor
                            ctx.fillRect(x, 0, bw, h)

                            if (r > 0.015) {
                                var fh = Math.max(2, Math.round(h * r))
                                var fy = h - fh
                                var liq = C.liquidForRatio(sd.theme, root.potionStyle, r)
                                var grad = ctx.createLinearGradient(0, fy, 0, h)
                                grad.addColorStop(0.0, liq.liquidBright)
                                grad.addColorStop(0.45, liq.liquidMid)
                                grad.addColorStop(1.0, liq.liquidDeep)
                                ctx.fillStyle = grad
                                ctx.fillRect(x, fy, bw, fh)

                                // Luminous meniscus cap at top of each active core bar
                                ctx.fillStyle = liq.meniscus
                                ctx.fillRect(x, fy, bw, Math.min(1.4, fh))
                            }
                        }
                    }
                }
            }
        }

        Rectangle {
            Layout.fillWidth: true
            Layout.preferredHeight: 1
            color: sd.theme.muted
        }

        // ── Top CPU Consumers ───────────────────────────────────────────────
        ColumnLayout {
            Layout.fillWidth: true
            spacing: 4

            Text {
                text: "Top Processes"
                color: root.textHint
                font.family: sd.theme.fontFamily
                font.pixelSize: 11
                font.bold: true
            }

            Repeater {
                model: root.procs
                delegate: ColumnLayout {
                    id: procRow
                    required property var modelData
                    Layout.fillWidth: true
                    spacing: 2

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 6
                        Text {
                            Layout.fillWidth: true
                            text: procRow.modelData.name
                            color: sd.theme.foreground
                            font.family: sd.theme.fontFamily
                            font.pixelSize: 12
                            elide: Text.ElideRight
                        }
                        Text {
                            visible: Boolean(procRow.modelData.coresLabel)
                            text: procRow.modelData.coresLabel || ""
                            color: root.textHint
                            font.family: sd.theme.fontFamily
                            font.pixelSize: 11
                        }
                        Text {
                            text: procRow.modelData.label
                            color: root.textSoft
                            font.family: sd.theme.fontFamily
                            font.pixelSize: 12
                            font.bold: true
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        Layout.preferredHeight: 3
                        radius: 1.5
                        color: sd.theme.surface
                        Rectangle {
                            height: parent.height
                            radius: 1.5
                            width: Math.max(4, Math.round(parent.width * Math.min(1, (procRow.modelData.ratio || 0) * 3.0)))
                            color: Qt.alpha(sd.theme.accent, 0.82)
                        }
                    }
                }
            }

            Text {
                visible: root.procs.length === 0
                text: "No active CPU processes yet"
                color: root.textSoft
                font.family: sd.theme.fontFamily
                font.pixelSize: 12
            }
        }

        Rectangle {
            Layout.fillWidth: true
            Layout.preferredHeight: 1
            color: sd.theme.muted
        }

        // ── Quick Potion Color & Label Switchers ────────────────────────────
        ColumnLayout {
            Layout.fillWidth: true
            spacing: 6

            RowLayout {
                Layout.fillWidth: true
                spacing: 4

                Text {
                    text: "Vial"
                    Layout.preferredWidth: 36
                    color: root.textHint
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                    font.bold: true
                }

                Repeater {
                    model: [
                        { id: "auto",    label: "Auto" },
                        { id: "emerald", label: "Emerald" },
                        { id: "blood",   label: "Blood" },
                        { id: "mana",    label: "Mana" },
                        { id: "theme",   label: "Theme" }
                    ]
                    delegate: Rectangle {
                        id: styleChip
                        required property var modelData
                        readonly property bool active: root.potionStyle === modelData.id
                        Layout.fillWidth: true
                        Layout.preferredHeight: 24
                        radius: 6
                        color: active
                            ? sd.theme.accent
                            : (styleChipArea.containsMouse ? Qt.alpha(sd.theme.accent, 0.22) : sd.theme.surface)
                        border.color: active ? sd.theme.accent : sd.theme.muted
                        border.width: 1

                        Text {
                            anchors.centerIn: parent
                            text: styleChip.modelData.label
                            color: styleChip.active ? sd.theme.background : sd.theme.foreground
                            font.family: sd.theme.fontFamily
                            font.pixelSize: 11
                            font.bold: styleChip.active
                        }
                        MouseArea {
                            id: styleChipArea
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: sd.setValue("potionStyle", styleChip.modelData.id)
                        }
                    }
                }
            }

            RowLayout {
                Layout.fillWidth: true
                spacing: 4

                Text {
                    text: "Label"
                    Layout.preferredWidth: 36
                    color: root.textHint
                    font.family: sd.theme.fontFamily
                    font.pixelSize: 11
                    font.bold: true
                }

                Repeater {
                    model: [
                        { id: "pct",   label: "28%" },
                        { id: "ghz",   label: "4.9G" },
                        { id: "temp",  label: "71°C" },
                        { id: "cores", label: "9.0c" }
                    ]
                    delegate: Rectangle {
                        id: fmtChip
                        required property var modelData
                        readonly property bool active: root.labelFormat === modelData.id
                        Layout.fillWidth: true
                        Layout.preferredHeight: 24
                        radius: 6
                        color: active
                            ? sd.theme.accent
                            : (fmtChipArea.containsMouse ? Qt.alpha(sd.theme.accent, 0.22) : sd.theme.surface)
                        border.color: active ? sd.theme.accent : sd.theme.muted
                        border.width: 1

                        Text {
                            anchors.centerIn: parent
                            text: fmtChip.modelData.label
                            color: fmtChip.active ? sd.theme.background : sd.theme.foreground
                            font.family: sd.theme.fontFamily
                            font.pixelSize: 11
                            font.bold: fmtChip.active
                        }
                        MouseArea {
                            id: fmtChipArea
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: sd.setValue("labelFormat", fmtChip.modelData.id)
                        }
                    }
                }
            }
        }
    }
}
