[繁體中文](README.md) · **English**

# VibingWrapper

A Windows live wallpaper that follows your Claude Code sessions — sky, sea, snow peaks, rice paddies, and a level crossing.

When Claude is thinking, the sky clouds over. When it starts running tools, a thunderstorm rolls in. When it's done, the rain stops and the sun breaks through.
And when it stops to ask you a question or wait for your approval, a single star lights up and slowly pulses.
You never have to switch windows: the corner of your eye tells you what your AI is up to.

Since 0.5.0 it takes the mouse too: you can click and drag the wallpaper, see [Mouse interaction](#mouse-interaction).

![The sky follows Claude: overcast (thinking) → storm (running tools) → clearing (done) → a pulsing star (waiting for you)](docs/screenshots/states.gif)

*Overcast → storm → clearing → star: Claude thinking, running tools, done, waiting for you.*

## States

| What Claude Code is doing | Weather | Top-right HUD |
|---|---|---|
| Idle | Clear | AI · Idle |
| Got your prompt (UserPromptSubmit) | Overcast | AI · Thinking |
| Running tools (PreToolUse) | Thunderstorm | AI · Working |
| Finished (Stop) | Clearing, then clear after 20 s | AI · Wrapping up |
| Asking you a question / waiting for permission | Sky dims, one star pulses | AI · Waiting for you |

**Several sessions at once (up to 5):** each session keeps its own state, and the sky shows the most urgent one (waiting > storm > overcast > clearing > clear).
On the sea wallpapers every session is a boat: busy boats get underway with a wake behind them, and the boat that is waiting for you blinks its lamps — so you can tell at a glance which session needs you.

![The sea at night: five Claude Code sessions are five boats. The star overhead and one boat's lamps are pulsing — that session is waiting for you](docs/screenshots/ocean-night.jpg)

## Wallpapers

Gear menu → Wallpaper lists the ones you have installed; Theme library, at the bottom, is where you browse, download and remove them. The app itself ships only Basic (基礎版: misty grey hills with the live state of every session in the middle); the other twenty-odd are downloads. Each one acts out the same states in its own way, for example:

| Wallpaper | Scene | When Claude gets busy |
|---|---|---|
| **Weather (天氣)** | Sky only: clouds, rain, lightning, crepuscular rays, following the real sunrise and sunset in Taipei | Clouds over, then a thunderstorm |
| **Weather + sea (天氣＋海)** | A distant sea mirroring the same sky; one boat per session | Storm; boats get underway with a wake |
| **Sea (海)** | A 3D ocean seen from just above the water: crests, foam, moonlight, the fleet riding the swell | Storm and whitecaps |
| **Paddy (稻田)** | Rice paddies in rural Pingtung, blue hills, a cabin, blazing sun | Stronger wind, bigger waves in the rice, more chimney smoke |
| **Level crossing (平交道)** | A Taiwan Railway level crossing in the countryside (Godot 4) | Bells ring and the barriers drop while it thinks; the train keeps passing for as long as it works |
| **Endless Ride (無限騎行)** | Riding a road that never ends; **takes clicks and drags** | Claude has the throttle, you have the handlebars |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/crossing-day.jpg" alt="Level crossing: a train passing"><br>Level crossing · working, the train rolls by car after car</td>
<td><img src="docs/screenshots/crossing-night.jpg" alt="Level crossing: alarm at night"><br>Level crossing · alarm at night</td>
</tr>
<tr>
<td><img src="docs/screenshots/paddy-day.jpg" alt="Paddy"><br>Paddy · full sun</td>
<td></td>
</tr>
<tr>
<td><img src="docs/screenshots/weather-storm.jpg" alt="Weather: thunderstorm with lightning"><br>Weather · working (thunderstorm)</td>
<td><img src="docs/screenshots/sky-sea-dusk.jpg" alt="Weather + sea: the fleet at dusk"><br>Weather + sea · the fleet at dusk</td>
</tr>
<tr>
<td><img src="docs/screenshots/ocean-day.jpg" alt="Sea: daytime"><br>Sea · daytime</td>
<td><img src="docs/screenshots/ocean-storm.jpg" alt="Sea: thunderstorm"><br>Sea · thunderstorm</td>
</tr>
</table>

The gear menu's Mode switches between following the real clock, always day, and always night.

The wallpaper lives behind your desktop icons and never gets in the way. It pauses itself while a maximized or full-screen window covers the desktop.

**Running from source, the level crossing needs a build step**: it is a Godot 4 web export (about 60 MB), so git only holds the source (`godot/crossing/`). See [themes/crossing/README.md](themes/crossing/README.md) (Chinese; two `godot --headless` commands). Without the build it shows up blank. The one from the theme library needs no build.

## Mouse interaction

Since 0.5.0 the wallpaper can receive the mouse. Hide the desktop icons first (Ctrl+Alt+D), then on the empty desktop:

| You do | The wallpaper gets | In Endless Ride |
|---|---|---|
| Left click | `wp:click` | Click left or right of the bike to change lane |
| Hold left and drag (more than 6 px) | `wp:drag` | Orbit the camera; release and it settles back |

The core only reports "clicked" and "dragged"; each theme decides what that means. So far only Endless Ride listens, so other wallpapers do not react.

**When it works**: the desktop icons are hidden, the wallpaper is running (not covered by a maximized or full-screen window), and the press lands on the desktop of the primary display.

**How the app listens**: the wallpaper sits behind the desktop icons and never sees the mouse itself, so the app listens through Windows Raw Input.
- It only listens and never intercepts, so the desktop and other programs behave as before. It does not listen to the keyboard.
- Only a press that meets the conditions above is passed to the local wallpaper page. Positions are never recorded, written to disk or sent anywhere.

**Turn it off**: add `"wallpaperPointer": false` to `%APPDATA%\vibing-wrapper\settings.json` and restart the app.

**Not yet tested**: it has only been tried on Windows 10, one display, 100% scaling. If clicks do nothing or land in the wrong place elsewhere, please open an issue with `%APPDATA%\vibing-wrapper\debug.log`.

To make your own theme react, listen to the two events; details are in [themes/README.md](themes/README.md) (Chinese):

```js
addEventListener('wp:click', e => { const { x, y } = e.detail; });
addEventListener('wp:drag', e => { const { phase, dx, dy } = e.detail; });   // phase: start → move → end
```

## Make your own theme

Each wallpaper is a folder under `themes/` (`theme.json` + page + notes). Copy a folder and change the name in `theme.json` —
it shows up in the gear menu's wallpaper list, no changes to the app needed. The folder contract is in [themes/README.md](themes/README.md) (Chinese).

## Little tools

| Feature | Shortcut | What it does |
|---|---|---|
| Desktop icons | Ctrl+Alt+D | Hides / shows every icon on the desktop: folders, shortcuts and files alike (one feature). Press again to bring them back |
| Plain desktop (boss key) | Ctrl+Alt+B (**changeable in the gear menu**) | Wallpaper and tray icon vanish, the HUD shrinks to a faint gear, and icons hidden by Ctrl+Alt+D come back, so it looks like an ordinary work desktop. **Press the same shortcut again to restore** — no need to click the gear (gear → Unhide also works) |

These are **global shortcuts**: while VibingWrapper runs it takes them from every app, so they all start with Ctrl+Alt and leave everyday keys like Ctrl+R (reload) and Ctrl+Q alone.
If another program already holds one, the tray menu marks it "in use" and the feature is still a click away in the tray or gear menu.
The boss key can be changed: gear → Settings → Shortcuts, click one, then press the new combination.

**Updates**: a red dot on the gear means a newer build is out. Gear → Settings → Update mode picks Auto (the default: downloads, swaps the files and restarts while Claude is idle) or Manual (only the dot; click Update to install). Settings, logs and downloaded themes live in `%APPDATA%\vibing-wrapper` and survive updates. Running from source, update with `git pull`.

**Language**: the UI follows your Windows display language (English or Traditional Chinese). To change it: gear → Settings → Language.

## Install

### Let an AI install it (recommended)

Paste this to Claude Code or Codex. It reviews the code for security concerns first and installs only once you agree:

```text
Install VibingWrapper (https://github.com/youllook/VibingWrapper) for me: a Windows live wallpaper that follows Claude Code / Codex.
1. Clone it into a folder I choose (ask me if I haven't said). Before installing, do a security review and sum it up in a few sentences:
   - which local port it opens, what data it receives, whether it talks to any outside server
   - which files it writes (especially the hooks it adds to ~/.claude/settings.json and ~/.codex/hooks.json)
   - how it listens to the mouse (src-tauri/src/pointer.rs): whether it intercepts, records or sends anything
   - anything suspicious in the dependencies in src-tauri/Cargo.toml and package.json
2. Once I agree, download the latest VibingWrapper-*-tauri-win-x64.zip from Releases, unzip it into the same folder and run VibingWrapper.exe.
3. Ask me to click the gear (top right) → Settings → Connect Claude (and Connect Codex if I use Codex) to add the hooks, then tell me which sessions to restart.
Note: this only works with Claude Code (CLI, or the Code tab in Claude Desktop) and Codex; plain Claude Desktop chats have no hooks, so the sky won't react.
```

### Quick try (no install)

1. Download `VibingWrapper-x.y.z-tauri-win-x64.zip` (about 2 MB) from [Releases](https://github.com/youllook/VibingWrapper/releases/latest), then right-click → Extract All into an ordinary folder.
2. Run `VibingWrapper.exe`. The build is unsigned: if Windows SmartScreen says "Windows protected your PC", click "More info" → "Run anyway".
3. Click the gear (top right) → Settings → Connect Claude to add the hooks to `~/.claude/settings.json` (your file is backed up once as `settings.json.vibing-backup`; existing settings are kept).
4. Restart Claude Code and start working: the sky follows along.
5. For other wallpapers: gear → Wallpaper → Theme library.

No Node.js needed, but it does need Microsoft Edge WebView2 (built into most Windows 10 / 11).

**Uninstall**: gear → Settings → Uninstall, or Windows Settings → Installed apps → VibingWrapper → Uninstall (it is listed there after the first run). It removes our hooks from Claude Code (other settings stay), turns off start-with-Windows, and after the app closes deletes `%APPDATA%\vibing-wrapper` and the program files.

### Run from source

Requires Windows 10 / 11, [Node.js](https://nodejs.org/) 18+, and [Rust](https://www.rust-lang.org/tools/install) (with the Visual Studio C++ Build Tools).

```bash
git clone https://github.com/youllook/VibingWrapper.git
cd VibingWrapper
npm install
npx tauri build
```

The first build takes roughly 5 to 20 minutes. Then run `src-tauri/target/release/VibingWrapper.exe`; it reads `themes/` straight from the repo. Some heavier themes (Endless Ride among them) are left out of the list when running from source; download those from the theme library.

**Build the zip yourself**: `npm run dist:tauri` compiles and packages `dist/VibingWrapper-x.y.z-tauri-win-x64.zip`, the same file as on Releases.

**The old Electron version**: `npm start` still runs it, but it has no mouse interaction and is no longer released.

## Connect Claude Code

Gear → Settings → Connect Claude installs these for you (see Quick try). To do it by hand: VibingWrapper listens for Claude Code hook events on `127.0.0.1:47321`. Merge this into the `hooks` of `~/.claude/settings.json` (if you already have hooks, add these entries to the matching arrays rather than replacing them):

```json
{
  "hooks": {
    "SessionStart":     [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -o /dev/null -X POST -H \"Content-Type: application/json\" --data-binary @- http://127.0.0.1:47321/claude 2>/dev/null || true", "timeout": 3, "async": true }] }],
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -o /dev/null -X POST -H \"Content-Type: application/json\" --data-binary @- http://127.0.0.1:47321/claude 2>/dev/null || true", "timeout": 3, "async": true }] }],
    "PreToolUse":       [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -o /dev/null -X POST -H \"Content-Type: application/json\" --data-binary @- http://127.0.0.1:47321/claude 2>/dev/null || true", "timeout": 3, "async": true }] }],
    "Notification":     [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -o /dev/null -X POST -H \"Content-Type: application/json\" --data-binary @- http://127.0.0.1:47321/claude 2>/dev/null || true", "timeout": 3, "async": true }] }],
    "Stop":             [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -o /dev/null -X POST -H \"Content-Type: application/json\" --data-binary @- http://127.0.0.1:47321/claude 2>/dev/null || true", "timeout": 3, "async": true }] }],
    "SubagentStop":     [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -o /dev/null -X POST -H \"Content-Type: application/json\" --data-binary @- http://127.0.0.1:47321/claude 2>/dev/null || true", "timeout": 3, "async": true }] }],
    "SessionEnd":       [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -o /dev/null -X POST -H \"Content-Type: application/json\" --data-binary @- http://127.0.0.1:47321/claude 2>/dev/null || true", "timeout": 3, "async": true }] }]
  }
}
```

When VibingWrapper isn't running, curl gives up quietly after one second, so Claude Code is never slowed down.
Claude Code sessions that were already open need a restart to pick up the new hooks.

Received events are logged by name and the first 8 characters of the session ID only (`%APPDATA%\vibing-wrapper\weather-log.jsonl`, rotated at 1 MB) — never prompt text, commands, or paths.

## Files

| Path | What it is |
|---|---|
| `src-tauri/src/main.rs` | The app (Tauri 2): HUD window, tray, settings, shortcuts |
| `src-tauri/src/bridge.rs` | Hook events → per-session state → combined weather; also serves the `themes/` pages and the theme list |
| `src-tauri/src/hooks.rs` | Connect Claude / Connect Codex: adds the hooks to `~/.claude/settings.json` and `~/.codex/hooks.json` |
| `src-tauri/src/wallpaper.rs` | Parents the wallpaper window behind the desktop icons (WorkerW) |
| `src-tauri/src/pointer.rs` | Listens to the left mouse button on the desktop and hands it to the wallpaper page |
| `themes/wp-input.js` | Turns press / move / release into `wp:click` and `wp:drag`; the app injects it into the wallpaper page |
| `src-tauri/src/store.rs`, `updater.rs`, `desk.rs` | Theme library, auto update, desktop-icon toggle |
| `prototype/hud.html` | The top-right AI state icon + gear menu |
| `themes/<id>/` | One folder per wallpaper: `theme.json`, the page, notes |
| `godot/crossing/` | Godot 4 source for the level crossing (the scene is built in code; `shell.html` is the web shell) |
| `themes/demo.html` | Tuning page: pick a theme, switch states, scrub the clock through day and night |
| `main.js`, `tools/*.js` | The old Electron version (the help page, theme library page and translations in `tools/` are shared by both) |

## Credits

- Cloud rendering after [power418/skygl](https://github.com/power418/skygl) (MIT), squeezed into a single 2D pass.
- The grass in the paddy is ported from SimonDev's [Quick_Grass](https://github.com/simondevyoutube/Quick_Grass) (MIT), itself based on Ghost of Tsushima's GDC 2021 talk.
- The level crossing is built with [Godot 4](https://godotengine.org/).
- The 3D ocean, the fleet and the first pass of the snow peaks were designed and built by Claude (Fable); the AI state icons, the logo and the level-crossing textures were painted by Codex.
- The whole project was written with Claude Code.

## License

[MIT](LICENSE)
