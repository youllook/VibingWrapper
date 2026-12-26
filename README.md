**繁體中文** · [English](README.en.md)

# VibingWrapper

跟著 Claude Code 工作節奏變天的 Windows 動態桌布。
*A Windows live wallpaper that follows your Claude Code sessions — sky, sea, snow peaks, rice paddies and a level crossing.*

Claude 在想事情，天空轉陰；開始跑工具，就下起雷雨；做完了，雨停放晴。
它停下來等你回答或批准的時候，天上會亮起一顆慢慢閃的星星。
你不用切視窗，眼角餘光就知道 AI 在做什麼。

0.5.0 起也接了滑鼠：桌布可以點、可以拖，見〈[滑鼠互動](#滑鼠互動)〉。

![天氣跟著 Claude 變：陰（思考）→ 雷雨（跑工具）→ 放晴（做完）→ 星星閃（等你）](docs/screenshots/states.gif)

*陰 → 雷雨 → 放晴 → 星星閃，對應 Claude 思考、跑工具、做完、等你。*

## 狀態對照

| Claude Code 在做的事 | 天氣 | 右上角 HUD |
|---|---|---|
| 閒置 | 晴 | AI · 待命 |
| 收到你的指令（UserPromptSubmit） | 陰 | AI · 思考中 |
| 跑工具（PreToolUse） | 雷雨 | AI · 執行中 |
| 做完（Stop） | 轉晴，20 秒後變晴 | AI · 收尾 |
| 問你問題／等你批准 | 天色變暗，一顆星慢慢閃 | AI · 等你 |

**同時開好幾個 session（最多 5 個）**：每個 session 各記一份狀態，天空顯示最需要注意的那個（等你 > 雷雨 > 陰 > 轉晴 > 晴）。
有海的桌布上，每個 session 是一艘船：忙的船開動、拖出航跡，等你的船燈會閃，一眼就知道是哪一個在叫你。

![夜晚的海：五個 Claude Code session 是五艘船，天上那顆星和其中一艘的燈正在閃——它在等你](docs/screenshots/ocean-night.jpg)

## 桌布

齒輪選單 →「桌布」只列已安裝的：最近用過的排最上面，主題多時可以直接打字搜尋。最下面的「主題庫」打開一個視窗，用預覽圖、標籤、篩選逛所有主題，在那裡下載、套用、移除。程式只內建「基礎版」（低飽和山霧，中間即時顯示每個 session 的狀態），其他二十多種都從主題庫下載。每一種都用自己的方式演同一套狀態，例如：

| 桌布 | 場景 | Claude 忙起來的時候 |
|---|---|---|
| **天氣** | 只有天空：雲、雨、閃電、陽光光束，跟著台北的真實日出日落 | 轉陰、下雷雨 |
| **天氣＋海** | 遠方的海倒映同一片天空，一個 session 一艘船 | 雷雨，船開動拖出航跡 |
| **海** | 貼近海面的立體海：浪頭、白沫、月光，船隊在浪裡起伏 | 雷雨、白浪 |
| **稻田** | 屏東鄉下的稻田、遠山、小木屋，大太陽 | 風越大稻浪越大，木屋炊煙越濃 |
| **平交道** | 屏東鄉間的台鐵平交道（Godot 4） | 思考時警報響、柵欄放下；工作多久，列車就開多久 |
| **無限騎行** | 一台車在沒有盡頭的路上騎，**可以點、可以拖** | 油門跟著 Claude 走，龍頭歸你 |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/crossing-day.jpg" alt="平交道：列車通過"><br>平交道・工作中，列車一節一節開過去</td>
<td><img src="docs/screenshots/crossing-night.jpg" alt="平交道：夜晚警報"><br>平交道・夜晚警報</td>
</tr>
<tr>
<td><img src="docs/screenshots/paddy-day.jpg" alt="稻田"><br>稻田・大太陽</td>
<td></td>
</tr>
<tr>
<td><img src="docs/screenshots/weather-storm.jpg" alt="天氣：雷雨與閃電"><br>天氣・執行中（雷雨）</td>
<td><img src="docs/screenshots/sky-sea-dusk.jpg" alt="天氣＋海：黃昏的船隊"><br>天氣＋海・黃昏的船隊</td>
</tr>
<tr>
<td><img src="docs/screenshots/ocean-day.jpg" alt="海：白天"><br>海・白天</td>
<td><img src="docs/screenshots/ocean-storm.jpg" alt="海：雷雨"><br>海・雷雨</td>
</tr>
</table>

齒輪選單的「模式」可以切 預設（跟著真實時間）／日間／夜間。

桌布掛在桌面圖示底下，不會擋到任何東西。被全螢幕或最大化的視窗蓋住時會自動暫停。

**從原始碼執行時，平交道要自己建置**：它是 Godot 4 的網頁匯出（約 60 MB），git 只放原始碼（`godot/crossing/`），步驟見 [themes/crossing/README.md](themes/crossing/README.md)；沒建置的話選它會是空白。從主題庫下載的不用建置。

## 滑鼠互動

0.5.0 起，桌布收得到滑鼠。先把桌面圖示收起來（Ctrl+Alt+D），再到桌面空白處：

| 動作 | 桌布收到的事件 | 無限騎行的反應 |
|---|---|---|
| 左鍵點一下 | `wp:click` | 點車子左邊／右邊換線 |
| 按住左鍵拖曳（超過 6 px） | `wp:drag` | 繞著車轉鏡頭看風景，放開自動回正 |

核心只負責通知「點了」「拖了」，是什麼意思由主題決定。目前只有「無限騎行」有接，其他桌布點了沒有反應。

**什麼時候有作用**：桌面圖示收起來、桌布正在跑（沒被最大化或全螢幕的視窗蓋住），而且按在主螢幕的桌面上。

**程式怎麼聽滑鼠**：桌布藏在桌面圖示後面，自己收不到滑鼠，所以由主程式用 Windows 的 Raw Input 旁聽。
- 只聽、不攔截，桌面和其他程式的行為不變。不聽鍵盤。
- 符合上面條件的那一下，才會交給本機的桌布頁面；位置不記錄、不寫檔、不外傳。

**關掉它**：在 `%APPDATA%\vibing-wrapper\settings.json` 加 `"wallpaperPointer": false`，重開程式。

**還沒測過**：目前只在 Windows 10、單螢幕、100% 縮放上實測過。其他環境點了沒反應或位置偏掉，請開 issue 並附上 `%APPDATA%\vibing-wrapper\debug.log`。

想讓自己的主題接滑鼠，聽這兩個事件就好，寫法見 [themes/README.md](themes/README.md)：

```js
addEventListener('wp:click', e => { const { x, y } = e.detail; });
addEventListener('wp:drag', e => { const { phase, dx, dy } = e.detail; });   // phase：start → move → end
```

## 自己做一個主題

每種桌布是 `themes/` 底下的一個資料夾（`theme.json`＋頁面＋說明）。複製一個資料夾、改 `theme.json` 的名稱，
齒輪選單的「桌布」就會多一個選項，不用改主程式。規格見 [themes/README.md](themes/README.md)。

想把畫面做到位，照 [docs/製作流程/README.md](docs/製作流程/README.md) 的五步走：定圖 → 黃金切片 → 鋪細節 → 動起來 → 驗收交付。細節來自一張投影到白模上的高解析圖，即時畫面只負責讓它動。

## 小工具

| 功能 | 快捷鍵 | 說明 |
|---|---|---|
| 收桌面 | Ctrl+Alt+D | 隱藏／顯示桌面上所有圖示（資料夾、捷徑、檔案都算，是同一個功能）。再按一次還原 |
| 還原桌面（老闆鍵） | Ctrl+Alt+B（**可改**） | 桌布、系統匣圖示全收，HUD 只剩一顆淡淡的小齒輪；收桌面藏起來的圖示也會先放回來，看起來就是普通的工作桌面。**再按同一組快捷鍵就還原**，不必點齒輪（點齒輪 →「取消隱藏」也可以） |

這些都是**全域快捷鍵**：VibingWrapper 開著的時候，在任何程式裡按都會被它接走。所以只用 Ctrl+Alt 開頭的組合，不搶 Ctrl+R（重新整理）、Ctrl+Q 這類常用鍵。
如果某組已經被別的程式占用，系統匣選單會顯示「被占用」，那個功能仍可以從系統匣或齒輪選單點。
還原桌面可以改：齒輪 →「設定」→「快捷鍵」，點一下再按新組合（存在 settings.json）。收桌面圖示也可以從齒輪 →「桌面圖示」點，右邊顯示開／關。

**更新**：有新版時齒輪會出現紅點。齒輪 →「設定」→「更新方式」選「自動」（預設，Claude 閒著時自己下載、換檔、重開）或「手動」（只提醒，點「更新」才裝）。設定、紀錄和下載的主題都在 `%APPDATA%\vibing-wrapper`，更新不會動到。從原始碼執行的話，更新請用 `git pull`。

**說明**：齒輪 →「設定」→「說明」是一頁小手冊，每個功能一句話。

## 安裝

### 交給 AI 安裝（推薦）

把下面這段貼給 Claude Code 或 Codex。它會先幫你看過程式碼有沒有資安疑慮，確認沒問題再裝：

```text
幫我安裝 VibingWrapper（https://github.com/youllook/VibingWrapper），一個跟著 Claude Code／Codex 狀態變天的 Windows 動態桌布。
1. 先 clone 到我指定的資料夾（沒指定就問我），安裝前先做資安檢查，把結論用幾句話告訴我：
   - 它會在本機開什麼 port、收什麼資料、有沒有連到外部網路
   - 它會寫哪些檔案（尤其是 ~/.claude/settings.json、~/.codex/hooks.json 的 hook 內容）
   - 它怎麼旁聽滑鼠（src-tauri/src/pointer.rs）：有沒有攔截、記錄或外傳
   - src-tauri/Cargo.toml 和 package.json 的相依套件有沒有可疑的地方
2. 我同意之後，再從 Releases 下載最新的 VibingWrapper-*-tauri-win-x64.zip，解壓到同一個資料夾，執行 VibingWrapper.exe。
3. 請我點右上角齒輪 →「設定」→「Claude 連動」（有用 Codex 的話也點「Codex 連動」）裝 hook，然後告訴我要重開哪些 session。
注意：連動只對 Claude Code（CLI、Desktop 的 Code 分頁）和 Codex 有效，Claude Desktop 的一般對話沒有 hook，不會變天。
```

### 免安裝版

1. 到 [Releases](https://github.com/youllook/VibingWrapper/releases/latest) 下載 `VibingWrapper-x.y.z-tauri-win-x64.zip`（約 2 MB），右鍵 →「全部解壓縮」到一般資料夾。
2. 執行 `VibingWrapper.exe`。程式沒有簽章，Windows 跳出「Windows 已保護您的電腦」的話，按「其他資訊」→「仍要執行」。
3. 點右上角齒輪 →「設定」→「Claude 連動」，自動把 hook 加進 `~/.claude/settings.json`（原檔會先備份成 `settings.json.vibing-backup`，已有的設定都會保留）。
4. 重開 Claude Code，開始工作，天空就會跟著變。
5. 想換桌布：齒輪 →「桌布」→「主題庫」。

不需要 Node.js，但需要 Microsoft Edge WebView2（Windows 10／11 大多已內建）。

**解除安裝**：齒輪 →「設定」→「解除安裝」，或 Windows 設定 →「已安裝的應用程式」→ VibingWrapper → 解除安裝（第一次執行後就會出現在那裡）。會移除 Claude Code 裡我們的 hook（其他設定不動）、關掉開機自動啟動，程式關閉後刪掉 `%APPDATA%\vibing-wrapper` 和程式檔案。

### 從原始碼執行

需要：Windows 10／11、[Node.js](https://nodejs.org/) 18 以上、[Rust](https://www.rust-lang.org/tools/install)（含 Visual Studio C++ Build Tools）。

```bash
git clone https://github.com/youllook/VibingWrapper.git
cd VibingWrapper
npm install
npx tauri build
```

第一次編譯約 5 到 20 分鐘，完成後執行 `src-tauri/target/release/VibingWrapper.exe`，它會直接讀 repo 裡的 `themes/`。有些比較重的主題（包括無限騎行）從原始碼執行時不會列出來，請從主題庫下載。

**自己打包**：`npm run dist:tauri` 會編譯並打包成 `dist/VibingWrapper-x.y.z-tauri-win-x64.zip`，就是 Releases 上那個檔案。

**舊的 Electron 版**：`npm start` 還能跑，但沒有滑鼠互動，也不再發布。

## 接上 Claude Code

齒輪 →「設定」→「Claude 連動」可以一鍵安裝（見上面「免安裝版」）。想自己改的話：VibingWrapper 在本機 `127.0.0.1:47321` 收 Claude Code 的 hook 事件。把下面這段合併進 `~/.claude/settings.json` 的 `hooks`（已經有 hooks 的話，加進對應的陣列，不要整段覆蓋）：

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

VibingWrapper 沒開的時候，curl 1 秒逾時就安靜放棄，不會拖慢 Claude Code。
已經開著的 Claude Code session 要重開一次才會讀到新的 hook。

收到的事件只記名稱和 session ID 的前 8 碼（`%APPDATA%\vibing-wrapper\weather-log.jsonl`，1 MB 輪替），不記錄任何提示內容、指令或路徑。

## 檔案

| 路徑 | 內容 |
|---|---|
| `src-tauri/src/main.rs` | 主程式（Tauri 2）：HUD 視窗、系統匣、設定、快捷鍵 |
| `src-tauri/src/bridge.rs` | 收 hook 事件 → 每個 session 的狀態 → 合成天氣；也負責提供 `themes/` 頁面與主題清單 |
| `src-tauri/src/hooks.rs` | 「Claude 連動」「Codex 連動」：把 hook 補進 `~/.claude/settings.json`、`~/.codex/hooks.json` |
| `src-tauri/src/wallpaper.rs` | 把桌布視窗掛到桌面圖示底下（WorkerW） |
| `src-tauri/src/pointer.rs` | 旁聽桌面上的滑鼠左鍵，交給桌布頁面 |
| `themes/wp-input.js` | 把按下／移動／放開整理成 `wp:click`、`wp:drag`，由主程式注入桌布頁 |
| `src-tauri/src/store.rs`、`updater.rs`、`desk.rs` | 主題庫、自動更新、收桌面 |
| `prototype/hud.html` | 右上角的 AI 狀態圖示＋齒輪選單 |
| `themes/<id>/` | 每種桌布一個資料夾：`theme.json`、頁面、說明 |
| `godot/crossing/` | 平交道的 Godot 4 原始碼（場景全用程式生成，`shell.html` 是網頁外殼） |
| `themes/demo.html` | 調參數用的預覽頁：選主題、切狀態、拉時間軸看日夜 |
| `main.js`、`tools/*.js` | 舊的 Electron 版（`tools/` 裡的說明頁、主題庫頁和翻譯，兩版共用） |

## 致謝

- 雲的畫法參考 [power418/skygl](https://github.com/power418/skygl)（MIT），壓縮成單一 2D pass。
- 稻田的草葉做法移植自 SimonDev 的 [Quick_Grass](https://github.com/simondevyoutube/Quick_Grass)（MIT），源自 Ghost of Tsushima 的 GDC 2021 演講。
- 平交道用 [Godot 4](https://godotengine.org/) 製作。
- 立體海和船隊的起頭由 Claude（Fable）設計實作；AI 狀態圖示、logo 和平交道的貼圖由 Codex 繪製。
- 整個專案用 Claude Code 寫成。

## 授權

[MIT](LICENSE)
