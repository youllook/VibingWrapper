# 主題資料夾（themes/）

每種桌布是一個資料夾。主程式啟動時、以及每次打開齒輪選單時，會掃描 `themes/*/theme.json`，
把啟用中的主題依 `order` 排進「桌布」選單。要調哪一種，就只動那個資料夾。

**下載的主題**（2026-10-21）：齒輪 →「桌布」→「主題庫」（或系統匣「主題庫…」）打開主題庫視窗，從 GitHub Release `themes` 下載主題包，裝在
`%APPDATA%ibing-wrapper	hemes\<id>\`（程式資料夾不動）。同 ID 時下載的版本優先。
發布：`npm run themes:pack [-- <id> …]` 產生 `dist/themes/theme-<id>.zip` 與型錄 `themes.json`，再照它印出的 `gh release` 指令上傳。
上傳前想先試：settings.json 加 `"themeStore": "<dist/themes 的完整路徑>"`，主題庫就改讀那個資料夾（流程完全一樣）。
精簡版（`npm run dist:lite`）只帶 [basic](basic/)（基礎版），其他主題都從這裡裝。

## 一個主題資料夾放什麼

| 檔案 | 必要 | 內容 |
|---|---|---|
| `theme.json` | ✅ | 名稱、排序、入口頁、是否啟用 |
| `index.html` | ✅ | 桌布頁面本體（單一檔案；可以再放圖片、js 等，全部用相對路徑引用） |
| `README.md` | | 這個主題的參數、狀態對照、調整筆記 |
| `preview.jpg` | | 主題庫的預覽圖，16:9（480×270 就夠） |

資料夾名稱就是主題 ID（存在 settings.json 的 `wallpaperStyle`）。以 `_` 或 `.` 開頭的資料夾不會被掃描。

## theme.json

```json
{
  "name": "天氣＋海",
  "order": 2,
  "entry": "index.html",
  "enabled": true,
  "description": "一句話說明",
  "tags": ["天空", "海"]
}
```

- `name`：選單上顯示的名字
- `order`：選單順序，小的在前
- `entry`：入口頁，預設 `index.html`；可以帶查詢參數，例如 `index.html?sea=1`
- `enabled`：`false` 就不出現在選單（資料夾保留，隨時可以打開）
- `tags`：主題庫的標籤，用來篩選。目前用的：天空、海、山、鄉村、鐵道、夜景、像素、風格實驗、簡約
- `preview`：預覽圖檔名，預設 `preview.jpg`；沒有就顯示「還沒有預覽圖」
- `bundled`：`false` 表示只做下載包，`npm run dist` 不放進程式 zip（程式碼仍在 repo）。
  目前只做下載包的：`silhouette-forest-blender`、`pixel-hillzone-claude`、`voxel-station-claude`
  （風格競稿的作品；它們 README 提到的製作工具 `studio/` 在作者本機，不在公開 repo）

## 頁面要遵守的約定

1. **讀狀態**：每秒 `fetch('state.json')`（相對路徑；由 bridge 統一提供，所有主題讀到的是同一份）：
   `{"state":"storm","sessions":["storm","waiting",null,null,null]}`
   - `state`：合成後的天空，`clear` / `overcast` / `storm` / `clearing` / `waiting`
   - `sessions`：5 個固定位置，每個是一個 Claude session 自己的狀態（`null` = 沒有）
   - 選配：`fetch('events.json')`（2026-10-21）拿最近 40 個事件與每個位置的細節：
     `{ now, version, uptime, sky, counts: { total, tool, … }, recent: [{ t, src, kind, event, tool, slot, sky }], sessions: [{ slot, source, state, idle, tool, events }] }`
     只有事件名、工具名與 id，跟記錄檔一樣不含任何內容。基礎版用它畫即時資料與除錯面板。
2. **暫停**：提供 `window.wpPause(on)`。桌面被最大化／全螢幕視窗蓋住、或老闆鍵時會呼叫；`document.hidden` 時也要停止渲染。
   **通用輸入事件（選配，2026-12-25）**：桌布視窗滑鼠穿透，主題自己收不到滑鼠。核心（主程式注入的 [wp-input.js](wp-input.js)）會在頁面的 `window` 上發兩種事件，**是什麼意思由場景自己決定**：
   - `wp:click`：按下到放開幾乎沒動。`e.detail = { x, y }`
   - `wp:drag`：按住移動超過 6 px。`e.detail = { phase, x, y, x0, y0, dx, dy }`，`phase` 依序是 `'start'`→`'move'`（多次，約每 30 ms）→`'end'`；`x0, y0` 是按下的位置，`dx, dy` 是相對它的位移

   座標是頁面的 CSS 像素，只有左鍵。主題用 `addEventListener('wp:click', …)` 聽就好，不要自己載入 wp-input.js、也不要自己判斷點擊或拖曳；沒在聽的主題完全不受影響。桌面上只有「桌面圖示收起來、桌布在跑」時才會發（主程式只旁聽滑鼠、不攔截，桌面原本的行為不變；`settings.json` 設 `"wallpaperPointer": false` 可關）；[demo.html](demo.html) 會載入同一支檔案，瀏覽器裡直接點得動。互動要守三條：幾秒一個循環、隨時丟下零損失、Claude 等你時要把人送回去。範例：`endless-ride/play.js`。
3. **模式**（齒輪選單「模式」：預設／日間／夜間）：預設跟著真實時間；網址帶 `?day=1` 時時鐘固定在白天（`clockHours = 10.5`），帶 `?night=1` 時固定在夜晚（`clockHours = 22`）。
4. **效能**：30 fps 上限、半解析度渲染，GPU 每格最好在 12 ms 以內。
5. **測試介面（選配）**：把 `requestState`、`applyState`、`STATES`、`PARAMS`、`CONFIG`（含 `clockHours`、`polling`）掛在 `window` 上
   （現有主題用 `window.weather` / `window.ocean`，新主題可以用 `window.theme`），
   [demo.html](demo.html) 就能切狀態、調參數、拉時間軸。

## 新增一個主題

1. 複製一個現有的資料夾，改名（例如 `themes/forest/`）
2. 改 `theme.json` 的 `name` 和 `order`
3. 改 `index.html`
4. 打開齒輪選單，「桌布」就會多一個選項

預覽與調參數：`http://127.0.0.1:47321/themes/demo.html`（VibingWrapper 執行中時）。
