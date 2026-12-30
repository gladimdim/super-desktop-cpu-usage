.pragma library

// ── Linux /proc/stat, cpufreq, hwmon & top-CPU process telemetry ───────────

var TELEMETRY_SH = [
    'while read -r l; do case "$l" in cpu*) printf "%s\\n" "$l" ;; *) break ;; esac; done < /proc/stat',
    'printf "@@LOAD@@\\n"',
    'cat /proc/loadavg 2>/dev/null',
    'printf "@@MODEL@@\\n"',
    'while IFS=: read -r k v; do case "$k" in "model name"*|"Hardware"*|"Processor"*) printf "%s\\n" "$v"; break ;; esac; done < /proc/cpuinfo 2>/dev/null',
    'printf "@@FREQ@@\\n"',
    'cat /sys/devices/system/cpu/cpu[0-9]*/cpufreq/scaling_cur_freq 2>/dev/null || while IFS=: read -r k v; do case "$k" in "cpu MHz"*) printf "MHZ:%s\\n" "$v" ;; esac; done < /proc/cpuinfo 2>/dev/null',
    'printf "@@TEMP@@\\n"',
    'for d in /sys/class/hwmon/hwmon*; do [ -r "$d/name" ] || continue; read -r n < "$d/name"; case "$n" in coretemp|k10temp|zenpower|zenpower3|cpu_thermal|x86_pkg_temp|apple_smc|thinkpad|acpitz) for t in "$d"/temp1_input "$d"/temp2_input; do [ -r "$t" ] || continue; lbl=""; lf="${t%_input}_label"; [ -r "$lf" ] && read -r lbl < "$lf"; read -r val < "$t" 2>/dev/null && printf "%s|%s|%s\\n" "$n" "$lbl" "$val"; done ;; esac; done'
].join("; ")

function clamp01(v) {
    var n = Number(v)
    if (isNaN(n) || n <= 0) return 0
    return n >= 1 ? 1 : n
}

function parseCpuLine(line) {
    var p = String(line || "").trim().split(/\s+/)
    if (p.length < 5) return null
    var name = p[0]
    var user = parseInt(p[1], 10) || 0
    var nice = parseInt(p[2], 10) || 0
    var system = parseInt(p[3], 10) || 0
    var idle = parseInt(p[4], 10) || 0
    var iowait = parseInt(p[5], 10) || 0
    var irq = parseInt(p[6], 10) || 0
    var softirq = parseInt(p[7], 10) || 0
    var steal = parseInt(p[8], 10) || 0
    // Linux includes guest & guest_nice inside user & nice already.
    var userTicks = user + nice
    var sysTicks = system + irq + softirq + steal
    var ioTicks = iowait
    var idleTicks = idle
    var busyTicks = userTicks + sysTicks
    var totalTicks = busyTicks + ioTicks + idleTicks
    return {
        name: name,
        userTicks: userTicks,
        sysTicks: sysTicks,
        ioTicks: ioTicks,
        idleTicks: idleTicks,
        busyTicks: busyTicks,
        totalTicks: totalTicks
    }
}

function cleanModelName(raw) {
    var s = String(raw || "").trim()
    if (!s) return "Processor"
    s = s.replace(/\(R\)|\(TM\)|\(tm\)|®|™/g, "")
    s = s.replace(/\b\d+(?:st|nd|rd|th)\s+Gen\s+/i, "")
    s = s.replace(/\s+@\s+[\d.]+\s*[GM]Hz.*$/i, "")
    s = s.replace(/\b\d+-Core\b/ig, "")
    s = s.replace(/\b(?:CPU|Processor)\b/ig, "")
    s = s.replace(/\s+/g, " ").trim()
    return s || "Processor"
}

function parseFreqBlock(block) {
    var lines = String(block || "").split("\n")
    var sumGhz = 0
    var maxGhz = 0
    var count = 0
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim()
        if (!line) continue
        var ghz = 0
        if (line.indexOf("MHZ:") === 0) {
            ghz = (parseFloat(line.slice(4)) || 0) / 1000
        } else {
            ghz = (parseInt(line, 10) || 0) / 1000000
        }
        if (ghz > 0.05 && ghz < 12) {
            sumGhz += ghz
            if (ghz > maxGhz) maxGhz = ghz
            count++
        }
    }
    return {
        peakGhz: count > 0 ? maxGhz : 0,
        avgGhz: count > 0 ? (sumGhz / count) : 0
    }
}

function parseTempBlock(block) {
    var lines = String(block || "").split("\n")
    var bestScore = -1
    var bestTemp = null
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim()
        if (!line) continue
        var parts = line.split("|")
        if (parts.length < 3) continue
        var driver = parts[0]
        var label = parts[1] || ""
        var raw = parseFloat(parts[2])
        if (isNaN(raw)) continue
        var deg = raw > 300 ? (raw / 1000) : raw
        if (deg < 5 || deg > 125) continue

        var isPrimary = /^(coretemp|k10temp|zenpower|zenpower3|cpu_thermal|x86_pkg_temp|apple_smc)$/.test(driver)
        var isPkgLabel = /^(Package|Tctl|Tdie|CPU|SoC)/i.test(label)
        var score = isPrimary ? (isPkgLabel ? 100 : (label === "" ? 85 : 65)) : 20

        if (score > bestScore || (score === bestScore && (bestTemp === null || deg > bestTemp))) {
            bestScore = score
            bestTemp = deg
        }
    }
    return bestTemp !== null ? Math.round(bestTemp) : null
}

function parseTelemetry(text, prevRaw) {
    var rawText = String(text || "")
    var sLoad = rawText.split("@@LOAD@@\n")
    var statPart = sLoad[0] || ""
    var rest1 = sLoad[1] || ""

    var sModel = rest1.split("@@MODEL@@\n")
    var loadPart = sModel[0] || ""
    var rest2 = sModel[1] || ""

    var sFreq = rest2.split("@@FREQ@@\n")
    var modelPart = sFreq[0] || ""
    var rest3 = sFreq[1] || ""

    var sTemp = rest3.split("@@TEMP@@\n")
    var freqPart = sTemp[0] || ""
    var tempPart = sTemp[1] || ""

    var statLines = statPart.split("\n")
    var totalCpu = null
    var coresRaw = []
    for (var i = 0; i < statLines.length; i++) {
        var line = statLines[i].trim()
        if (!line) continue
        if (line.indexOf("cpu ") === 0) {
            totalCpu = parseCpuLine(line)
        } else if (/^cpu\d+\b/.test(line)) {
            var c = parseCpuLine(line)
            if (c) coresRaw.push(c)
        }
    }
    if (!totalCpu || totalCpu.totalTicks <= 0) return null

    var currRaw = {
        total: totalCpu,
        cores: coresRaw
    }

    var ratio = 0
    var userRatio = 0
    var sysRatio = 0
    var ioRatio = 0
    var coreRatios = []
    var isDelta = false

    if (prevRaw && prevRaw.total && totalCpu.totalTicks > prevRaw.total.totalTicks) {
        var dTotal = totalCpu.totalTicks - prevRaw.total.totalTicks
        var dUser = Math.max(0, totalCpu.userTicks - prevRaw.total.userTicks)
        var dSys = Math.max(0, totalCpu.sysTicks - prevRaw.total.sysTicks)
        var dIo = Math.max(0, totalCpu.ioTicks - prevRaw.total.ioTicks)
        userRatio = clamp01(dUser / dTotal)
        sysRatio = clamp01(dSys / dTotal)
        ioRatio = clamp01(dIo / dTotal)
        ratio = clamp01((dUser + dSys) / dTotal)
        isDelta = true

        for (var ci = 0; ci < coresRaw.length; ci++) {
            var pc = (prevRaw.cores && prevRaw.cores[ci]) ? prevRaw.cores[ci] : null
            if (pc && coresRaw[ci].totalTicks > pc.totalTicks) {
                var cdTotal = coresRaw[ci].totalTicks - pc.totalTicks
                var cdBusy = Math.max(0, coresRaw[ci].busyTicks - pc.busyTicks)
                coreRatios.push(clamp01(cdBusy / cdTotal))
            } else {
                coreRatios.push(coresRaw[ci].totalTicks > 0 ? clamp01(coresRaw[ci].busyTicks / coresRaw[ci].totalTicks) : 0)
            }
        }
    } else {
        userRatio = clamp01(totalCpu.userTicks / totalCpu.totalTicks)
        sysRatio = clamp01(totalCpu.sysTicks / totalCpu.totalTicks)
        ioRatio = clamp01(totalCpu.ioTicks / totalCpu.totalTicks)
        ratio = clamp01(totalCpu.busyTicks / totalCpu.totalTicks)
        for (var bi = 0; bi < coresRaw.length; bi++) {
            coreRatios.push(coresRaw[bi].totalTicks > 0 ? clamp01(coresRaw[bi].busyTicks / coresRaw[bi].totalTicks) : ratio)
        }
    }

    var coreCount = Math.max(1, coreRatios.length || 1)
    if (coreRatios.length === 0) coreRatios.push(ratio)

    var hotIdx = 0
    var hotRatio = 0
    for (var hi = 0; hi < coreRatios.length; hi++) {
        if (coreRatios[hi] > hotRatio) {
            hotRatio = coreRatios[hi]
            hotIdx = hi
        }
    }

    var loadTokens = loadPart.trim().split(/\s+/)
    var load1 = loadTokens[0] || "0.00"
    var load5 = loadTokens[1] || "0.00"
    var load15 = loadTokens[2] || "0.00"
    var runningTasks = loadTokens[3] || ""

    var freq = parseFreqBlock(freqPart)
    var tempC = parseTempBlock(tempPart)
    var idleRatio = clamp01(1 - userRatio - sysRatio - ioRatio)

    return {
        raw: currRaw,
        isDelta: isDelta,
        stats: {
            ratio: ratio,
            userRatio: userRatio,
            sysRatio: sysRatio,
            ioRatio: ioRatio,
            idleRatio: idleRatio,
            coreCount: coreCount,
            coreRatios: coreRatios,
            activeCores: ratio * coreCount,
            hotCoreIndex: hotIdx,
            hotCoreRatio: hotRatio,
            peakGhz: freq.peakGhz,
            avgGhz: freq.avgGhz,
            tempC: tempC,
            load1: load1,
            load5: load5,
            load15: load15,
            runningTasks: runningTasks,
            modelShort: cleanModelName(modelPart)
        }
    }
}

function normalizeStats(mock) {
    if (!mock || mock.ratio === undefined) return null
    var ratio = clamp01(mock.ratio)
    var userRatio = mock.userRatio !== undefined ? clamp01(mock.userRatio) : clamp01(ratio * 0.78)
    var sysRatio = mock.sysRatio !== undefined ? clamp01(mock.sysRatio) : clamp01(ratio - userRatio)
    var ioRatio = mock.ioRatio !== undefined ? clamp01(mock.ioRatio) : 0.02
    if (userRatio + sysRatio + ioRatio > 1) {
        ioRatio = Math.max(0, 1 - userRatio - sysRatio)
    }
    var idleRatio = clamp01(1 - userRatio - sysRatio - ioRatio)

    var coreRatios = []
    if (mock.coreRatios && mock.coreRatios.length) {
        for (var i = 0; i < mock.coreRatios.length; i++) {
            coreRatios.push(clamp01(mock.coreRatios[i]))
        }
    } else {
        var n = Math.max(1, Number(mock.coreCount) || 16)
        for (var k = 0; k < n; k++) {
            var wave = 0.65 + 0.55 * Math.sin(k * 1.3 + 0.4)
            coreRatios.push(clamp01(ratio * wave))
        }
    }
    var coreCount = Math.max(1, Number(mock.coreCount) || coreRatios.length)
    var hotIdx = 0
    var hotRatio = 0
    for (var hi = 0; hi < coreRatios.length; hi++) {
        if (coreRatios[hi] > hotRatio) {
            hotRatio = coreRatios[hi]
            hotIdx = hi
        }
    }

    return {
        ratio: ratio,
        userRatio: userRatio,
        sysRatio: sysRatio,
        ioRatio: ioRatio,
        idleRatio: idleRatio,
        coreCount: coreCount,
        coreRatios: coreRatios,
        activeCores: ratio * coreCount,
        hotCoreIndex: mock.hotCoreIndex !== undefined ? Number(mock.hotCoreIndex) : hotIdx,
        hotCoreRatio: mock.hotCoreRatio !== undefined ? clamp01(mock.hotCoreRatio) : hotRatio,
        peakGhz: Number(mock.peakGhz) || 0,
        avgGhz: Number(mock.avgGhz) || 0,
        tempC: (mock.tempC !== undefined && mock.tempC !== null) ? Number(mock.tempC) : null,
        load1: String(mock.load1 !== undefined ? mock.load1 : (ratio * coreCount).toFixed(2)),
        load5: String(mock.load5 !== undefined ? mock.load5 : (ratio * coreCount * 0.88).toFixed(2)),
        load15: String(mock.load15 !== undefined ? mock.load15 : (ratio * coreCount * 0.76).toFixed(2)),
        runningTasks: String(mock.runningTasks || ""),
        modelShort: cleanModelName(mock.modelShort || "Processor")
    }
}

// Aggregates `ps -eo pcpu=,comm=` by process name, normalized against total CPU capacity.
function parseTopProcesses(text, coreCount, limit) {
    var cores = Math.max(1, Number(coreCount) || 1)
    var byName = {}
    var lines = String(text || "").split("\n")
    for (var i = 0; i < lines.length; i++) {
        var m = /^\s*([\d.]+)\s+(.+?)\s*$/.exec(lines[i])
        if (!m) continue
        var pcpu = parseFloat(m[1])
        var name = m[2]
        if (!pcpu || pcpu <= 0 || name === "ps") continue
        byName[name] = (byName[name] || 0) + pcpu
    }
    var list = []
    var names = Object.keys(byName)
    for (var j = 0; j < names.length; j++) {
        var n = names[j]
        var rawPct = byName[n]
        var usedCores = rawPct / 100
        var sysRatio = clamp01(rawPct / (cores * 100))
        var sysPct = sysRatio * 100
        list.push({
            name: n,
            rawPct: rawPct,
            coresLabel: usedCores >= 0.1 ? (usedCores.toFixed(1) + "c") : "",
            label: sysPct >= 10 ? (sysPct.toFixed(1) + "%") : (sysPct >= 0.1 ? (sysPct.toFixed(1) + "%") : "<0.1%"),
            ratio: sysRatio
        })
    }
    list.sort(function(a, b) { return b.rawPct - a.rawPct })
    return list.slice(0, limit || 5)
}

// ── Label formatting ───────────────────────────────────────────────────────

// Compact label inside the Diablo II CPU vessel: 3–4 chars for fat crisp font.
function formatCompactLabel(stats, format) {
    if (!stats) return "--%"
    var fmt = format || "pct"
    if (fmt === "ghz") {
        var g = stats.peakGhz || stats.avgGhz || 0
        if (g > 0) return g.toFixed(1) + "G"
    } else if (fmt === "temp") {
        if (stats.tempC !== null && stats.tempC !== undefined) {
            return Math.round(stats.tempC) + "°C"
        }
    } else if (fmt === "cores") {
        var c = stats.activeCores || 0
        return (c >= 10 ? Math.round(c) : c.toFixed(1)) + "c"
    }
    return Math.round(stats.ratio * 100) + "%"
}

function formatOrbSubLabel(stats, format) {
    if (!stats) return ""
    var fmt = format || "pct"
    if (fmt !== "pct") {
        return Math.round(stats.ratio * 100) + "%"
    }
    if (stats.peakGhz > 0) {
        return stats.peakGhz.toFixed(1) + "G"
    }
    if (stats.tempC !== null && stats.tempC !== undefined) {
        return Math.round(stats.tempC) + "°C"
    }
    return formatActiveCores(stats) + "c"
}

function formatActiveCores(stats) {
    if (!stats) return "0.0"
    var c = stats.activeCores || 0
    return c >= 10 ? c.toFixed(1) : c.toFixed(1)
}

function formatClockThermalLine(stats) {
    if (!stats) return ""
    var parts = []
    if (stats.peakGhz > 0) {
        parts.push(stats.peakGhz.toFixed(2) + " GHz peak")
        if (stats.avgGhz > 0 && Math.abs(stats.peakGhz - stats.avgGhz) >= 0.15) {
            parts.push(stats.avgGhz.toFixed(2) + " avg")
        }
    }
    if (stats.tempC !== null && stats.tempC !== undefined) {
        parts.push(Math.round(stats.tempC) + "°C")
    }
    if (parts.length === 0) {
        parts.push(Math.round(stats.idleRatio * 100) + "% idle capacity")
    }
    return parts.join(" · ")
}

function nextLabelFormat(current) {
    var order = ["pct", "ghz", "temp", "cores"]
    var idx = order.indexOf(current || "pct")
    return order[(idx + 1) % order.length]
}

// ── WCAG-checked theme color helpers ───────────────────────────────────────

function rgb(color) {
    var s = String(color)
    if (s.length === 9) s = "#" + s.slice(3)
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s)
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [128, 128, 128]
}

function hex(arr) {
    return "#" + [0, 1, 2].map(function(i) {
        var v = Math.max(0, Math.min(255, Math.round(arr[i])))
        return v.toString(16).padStart(2, "0")
    }).join("")
}

function luminance(color) {
    var c = rgb(color).map(function(v) {
        v /= 255
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

function contrast(a, b) {
    var la = luminance(a), lb = luminance(b)
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

function mix(a, b, t) {
    var x = rgb(a), y = rgb(b)
    return hex([
        x[0] + (y[0] - x[0]) * t,
        x[1] + (y[1] - x[1]) * t,
        x[2] + (y[2] - x[2]) * t
    ])
}

function soft(theme, t) {
    for (var f = t; f > 0; f -= 0.05) {
        var c = mix(theme.foreground, theme.background, f)
        if (contrast(c, theme.background) >= 4.5) return c
    }
    return theme.foreground
}

function readable(theme, names, minContrast) {
    var min = minContrast || 4.5
    for (var i = 0; i < names.length; i++) {
        var c = theme[names[i]]
        if (c && contrast(c, theme.background) >= min) return c
    }
    return theme.foreground
}

// ── Diablo II Alchemical Vessel Palettes ───────────────────────────────────

var PRESETS = {
    emerald: {
        liquidDeep:   "#042e18",
        liquidMid:    "#0d7d43",
        liquidBright: "#1dbf6b",
        liquidCore:   "#4ae896",
        meniscus:     "#a6ffd0"
    },
    amber: {
        liquidDeep:   "#3d1803",
        liquidMid:    "#a64d08",
        liquidBright: "#e38214",
        liquidCore:   "#ffad3b",
        meniscus:     "#ffe299"
    },
    blood: {
        liquidDeep:   "#360409",
        liquidMid:    "#990f1c",
        liquidBright: "#de2333",
        liquidCore:   "#ff4d58",
        meniscus:     "#ff9e96"
    },
    mana: {
        liquidDeep:   "#05153d",
        liquidMid:    "#1045b5",
        liquidBright: "#2582f7",
        liquidCore:   "#4aa8ff",
        meniscus:     "#9be6ff"
    },
    rejuv: {
        liquidDeep:   "#23063d",
        liquidMid:    "#6c17ad",
        liquidBright: "#a93ef5",
        liquidCore:   "#c86bff",
        meniscus:     "#ecbfff"
    }
}

function blendPreset(a, b, t) {
    var k = clamp01(t)
    return {
        liquidDeep:   mix(a.liquidDeep, b.liquidDeep, k),
        liquidMid:    mix(a.liquidMid, b.liquidMid, k),
        liquidBright: mix(a.liquidBright, b.liquidBright, k),
        liquidCore:   mix(a.liquidCore, b.liquidCore, k),
        meniscus:     mix(a.meniscus, b.meniscus, k)
    }
}

function themeLiquid(theme) {
    var base = (theme && theme.accent) ? String(theme.accent) : "#1dbf6b"
    return {
        liquidDeep:   mix(base, "#05070c", 0.72),
        liquidMid:    mix(base, "#090c14", 0.28),
        liquidBright: mix(base, "#ffffff", 0.10),
        liquidCore:   mix(base, "#ffffff", 0.28),
        meniscus:     mix(base, "#ffffff", 0.62)
    }
}

function liquidForRatio(theme, style, ratio) {
    var r = clamp01(ratio)
    var s = style || "auto"
    if (s === "theme") return themeLiquid(theme)
    if (PRESETS[s]) return PRESETS[s]

    // "auto": Alchemical Emerald (<48%) → Solar Amber (56–78%) → Fiery Blood (86%+)
    if (r < 0.48) return PRESETS.emerald
    if (r < 0.56) return blendPreset(PRESETS.emerald, PRESETS.amber, (r - 0.48) / 0.08)
    if (r < 0.78) return PRESETS.amber
    if (r < 0.86) return blendPreset(PRESETS.amber, PRESETS.blood, (r - 0.78) / 0.08)
    return PRESETS.blood
}

function vesselPalette(theme, style, ratio, hovered) {
    var liq = liquidForRatio(theme, style, ratio)
    var accent = (theme && theme.accent) ? String(theme.accent) : "#c9a66b"
    var goldTop = hovered ? mix("#f2d599", accent, 0.22) : "#cfa968"
    var goldMid = hovered ? mix("#b88e4a", accent, 0.18) : "#8a6832"
    var goldBot = "#3d2d15"

    return {
        outerBorder:  "#0a0908",
        rimLight:     goldTop,
        rimMid:       goldMid,
        rimDark:      goldBot,
        innerGroove:  "#06070b",
        voidTop:      "#080a10",
        voidMid:      "#121622",
        voidBot:      "#07090e",
        liquidDeep:   liq.liquidDeep,
        liquidMid:    liq.liquidMid,
        liquidBright: liq.liquidBright,
        liquidCore:   liq.liquidCore,
        meniscus:     liq.meniscus,
        textFill:     "#fff8ea",
        textOutline:  "#05070c"
    }
}
