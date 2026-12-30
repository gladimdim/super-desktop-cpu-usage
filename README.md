# CPU Usage for SUPER DESKTOP

A **Diablo II-style glowing CPU vessel** in the [SUPER DESKTOP](https://github.com/gladimdim/super-desktop)
top bar — built as the companion vessel to **[ShowRam](https://github.com/gladimdim/super-desktop-showram)**.
Blown dark obsidian glass in a forged bronze bezel fills from bottom to top with
glowing alchemical liquid, an undulating meniscus crest, etched 25/50/75% glass
ticks, keystone rivets, and a bold outlined usage label (**`38%`**, **`5.1G`**,
**`68°C`**, or **`6.1c`**) right inside. Click it for a circular Diablo II
crystal orb with live per-core activity bars, boost clocks, package temperature,
load averages, and top CPU processes.

![CPU Usage top-bar vessel and processor inspector popup](preview.png)

### Alchemical Vials & Label Formats

![Diablo II CPU vial styles: Alchemical Emerald, Solar Amber, Crimson Blood, and Rejuvenation Purple](docs/vials-showcase.png)

| Processor & Per-Core Activity Popup | Settings → Plugins |
| --- | --- |
| ![CPU Usage processor breakdown popup with circular Diablo II orb, per-core flame bars, and top processes](docs/popup.png) | ![CPU Usage options in Settings](docs/settings.png) |

## Use it

- **Top-bar CPU vessel**:
  - **Auto potion color** (default): glows **Alchemical Emerald** under cool /
    normal CPU load (`< 48%`), warms smoothly into **Solar Amber** under active
    multi-core load (`56–78%`), and blazes **Life Blood Crimson** under heavy
    saturation (`86%+`).
  - **Left-click** opens the **Processor** inspector popup below the vessel.
  - **Right-click** cycles the inside label between **`28%`** (load percent),
    **`4.9G`** (peak boost GHz), **`71°C`** (CPU package temperature), and
    **`9.0c`** (active cores), while the liquid level continues tracking live
    CPU load.
  - Zero idle CPU animation overhead: the meniscus wave ripples gently while
    hovered and settles cleanly at rest.
- **Processor Popup**:
  - Shows a round `66×66` Diablo II crystal orb with primary & secondary live
    metrics (`38%` + `5.1G`), detected CPU model name, active/total core count,
    peak & average GHz, package temperature, and 1/5/15-minute load averages.
  - Includes a segmented **User · Sys · I/O · Idle** breakdown bar, a live
    **Per-Core Activity** alchemical flame strip across every logical core with
    hottest-core readout, and the **Top 5 CPU Processes** aggregated by command
    name (showing both active cores `c` and share of total machine CPU `%`).
  - Includes a **Refresh** button and one-click **Vial** (`Auto`, `Emerald`,
    `Blood`, `Mana`, `Theme`) and **Label** (`28%`, `4.9G`, `71°C`, `9.0c`)
    switches.
- **Settings → Plugins → CPU Usage**:
  - Choose potion color (`Auto`, `Emerald`, `Amber`, `Blood`, `Mana`, `Rejuv`,
    `Theme`), inside label format, liquid fill direction (**Bottom to top
    (Diablo Orb)** or **Left to right (Bar)**), and refresh interval (`1–30`
    seconds, default `2s`).

Popup and Settings text colors adapt live to your Omarchy theme with
WCAG-checked contrast in both dark and light themes.

## Install

Needs SUPER DESKTOP 1.6.0 or newer.

```sh
super-desktop plugin install cpu-usage
super-desktop plugin approve cpu-usage
```

Or install directly from GitHub:

```sh
super-desktop plugin install https://github.com/gladimdim/super-desktop-cpu-usage
super-desktop plugin approve cpu-usage
```

You can also install and approve it in **Settings → Plugins → Discover**.

## What it does on your PC

- Reads `cpu*` lines from `/proc/stat`, `/proc/loadavg`, `/proc/cpuinfo` model
  name, `/sys/devices/system/cpu/cpu*/cpufreq/scaling_cur_freq`, and CPU
  package sensors in `/sys/class/hwmon/hwmon*` via `sd.exec` while SUPER
  DESKTOP is visible (every `2` seconds by default, configurable from `1` to
  `30` seconds).
- Runs `ps -eo pcpu=,comm=` via `sd.exec` only while the popup is open (every
  `2` seconds or when you click **Refresh**) to aggregate CPU usage by process
  name for the Top 5 Processes list.
- Saves your display preferences (`potionStyle`, `labelFormat`,
  `fillDirection`, `pollSeconds`) in SUPER DESKTOP's plugin values
  (`~/.local/state/super-desktop/plugins/cpu-usage.data.json`).
- **Nothing else**: starts no background daemons, opens no pseudo-terminals,
  never reads, moves, closes, or types into any terminal or agent card, makes
  no LLM calls, writes no other files, and uses no network.

## Change it

It is plain QML and JavaScript: edit a file and SUPER DESKTOP reloads it on
screen. `AGENTS.md` describes how it works for an AI agent;
`super-desktop plugin check cpu-usage` and
`super-desktop plugin snapshot cpu-usage --surface main` validate your edits.

## License

MIT
