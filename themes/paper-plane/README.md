# 紙飛機穿城（paper-plane）

無限系列第二輪。一架藍紙飛機穿過白紙做的城市，城市全程式生成、永遠飛不完。
製作文件：`docs/paper-plane/`（00 分析、03 擺景、04-05 紙質光影狀態）。

## 檔案
- `city.js`：城市段（60 m 一段、遠景 240 m 一段），段長相只看段號；段槽循環（Strip）。
- `paper.js`：紙質 shader（立面樣式、切口、假 AO、纖維、夜窗燈）、地面、紙飛機材質。
- `plane.js`：紙鏢幾何。`post.js`：動態模糊。`main.js`：鏡頭、光、狀態。
- `lib/post-fx.js`：共用後製（複製自 `themes/_lib/post.js`，改那邊要同步過來）。`lib/lut-target.png`：調色 LUT，
  用 `themes/_lib/make-lut.py` 從中性截圖對 `docs/paper-plane/target.png` 算出來。

## 後製（2026-12-04 起預設「暖金電影」）
城市＋飛機先畫進 HDR 畫布，再做：光暈 0.25 → 目標圖 LUT → 對比 1.12、飽和 1.08 → 亮部偏暖 0.09、暗部偏冷 0.10 → 暗角 0.38 → 底片顆粒 0.035 → 抖動。
LUT 是白天算的，夜裡（含「不在」）跟著夜晚程度淡出，免得把暗部抬灰。1080p 下後製約 0.44 ms。

## 網址參數
`?state=idle|thinking|working|finishing|waiting|absent`、`?day=1`／`?night=1`、`?t=秒&freeze=1`、`?ref=0.5`（疊目標圖）、
`?mb=0`（關模糊）、`?post=0|1|2|3`（後製：關／開但中性／只套 LUT／暖金電影，預設 3）、`?p.<參數>=值`（覆寫後製參數，例如 `?p.bloom=0.1`）、`?shadow=0`、`?pr=0.6`、鏡頭 `?yaw ?pitch ?fov ?cx ?cy`、飛機 `?pu ?pv ?pd ?ps ?pyaw ?pbank ?ppitch`。

## 測試介面
`window.theme`：`STATES`／`PARAMS`、`CONFIG`（polling、clockHours）、`applyState`、`requestState`、`setState`、`draw`、`shot(name)`（開發伺服器存 1080p 截圖）。
