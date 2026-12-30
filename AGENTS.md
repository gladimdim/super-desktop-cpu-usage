# SUPER DESKTOP plugin: CPU Usage

This folder is a SUPER DESKTOP plugin (QML). SUPER DESKTOP reloads it on
screen every time a file here is saved.

Before changing anything, read `.claude/skills/super-desktop-plugin/SKILL.md`
and follow its loop:

1. edit the QML or plugin.json;
2. `super-desktop plugin check cpu-usage --json` and fix every error and warning;
3. `super-desktop plugin snapshot cpu-usage --out /tmp/cpu-usage.png --json` (add
   `--surface <id>` for each surface), then open the PNG and look at it;
4. click through it like a user: `snapshot ... --do 'click @cpuToolbarButton'`
   for every button and form;
5. `super-desktop plugin logs cpu-usage` for runtime errors.

Keep the plugin id `cpu-usage` (it must equal the folder name).

## What it does

Adds a Diablo II-inspired forged bronze-and-obsidian glass CPU vessel in the
top bar (`Toolbar.qml`, surface `main`), a live CPU, per-core, clock/thermal &
top-processes popup (`Popup.qml`, surface `details`), and an options section in
Settings → Plugins (`Settings.qml`, surface `settings`), backed by reusable
glass/liquid rendering in `DiabloVessel.qml` and `/proc/stat` + `cpufreq` +
`hwmon` + `ps` parsers and WCAG theme-contrast helpers in `cpu.js`.

- **Top bar (`main`)**: samples `/proc/stat` deltas (plus boost frequency and
  CPU package temperature) while SUPER DESKTOP is visible and fills the vessel
  vertically from bottom to top (or horizontally if set) with a bold outlined
  label (`28%`, `4.9G`, `71°C`, or `9.0c`). Left-click toggles the `details`
  popup; right-click cycles the compact label format.
- **Popup (`details`)**: renders a circular Diablo II crystal globe alongside
  CPU model name, total load `%` & active cores, boost/average GHz & package
  temperature, Linux load averages, segmented User / System / I/O / Idle bar,
  a per-core alchemical flame equalizer strip across all logical cores, top 5
  CPU-consuming processes aggregated by command name, a manual Refresh button,
  and instant Vial & Label switches.
- **Settings (`settings`)**: configures potion color (`auto`, `emerald`,
  `amber`, `blood`, `mana`, `rejuv`, `theme`), inside label format, liquid fill
  direction, and refresh interval (`1–30s`).

Needs SUPER DESKTOP 1.6.0 or newer (`toolbar.item` tooltip and `settings.page`).
