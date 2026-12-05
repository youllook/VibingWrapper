// 植被填補工具 veg —— 物種與 preset 資料（純資料，不含程式）
// 來源：themes/_lib/veg/（VEG_VERSION 見 veg.js）。主題用的是複製到 themes/<id>/lib/veg/ 的一份，改這裡要同步過去。
//
// 2026-12-05 起 8 個真物種是 confidence: 'checked'：株高、冠幅、葉／枯／花／穗色、生育地、五條月份曲線都換成 Gemini 查證值
//   （原文與來源見 docs/veg/gemini-回覆.json，各筆也附 sources）。外形旋鈕（leaf／flower／head 的大小與片數、stiff、drift）
//   仍是為了畫面調的，不是查證值。litter（假物種）與所有 preset 的比例仍是 placeholder。
//
// 欄位：
//   arch     原型：tuft（叢生禾草）｜herb（直立闊葉草本）｜mat（貼地成片）｜litter（枯物，假物種）
//   h        成株高度範圍（公尺）   spread 冠幅半徑（公尺）   stiff 0–1 越硬越不隨風擺   drift 0–1 越高越成片生長
//   leaf     葉：sprite＝plants.js 貼圖集裡的名字、len 葉長（公尺）、wid 葉寬（公尺）、n 片數範圍
//   flower   花：sprite、size（公尺）、n 朵數範圍、col [主色, 花心色]
//   head     穗／絮：sprite、len、n
//   col      lush 盛期葉色、dry 枯色（只存一對，季節靠 dry[12] 混）；head 穗的成熟色（查證值）、headYoung 剛抽穗的嫩色（外形旋鈕，不是查證值）
//   habitat  生育地傾向 0–1：wet 潮濕、shade 耐陰、edge 偏好邊緣、trample 耐踩踏
//   foliage／dry／height／bloom／seed  1–12 月：茂盛度、枯黃比例、相對株高、開花量、結實量

const P = 'placeholder';

export const SPECIES = {
  eleusine: { name: '牛筋草', sci: 'Eleusine indica', arch: 'tuft', confidence: 'checked',
    h: [0.15, 0.45], spread: 0.22, stiff: 0.75, drift: 0.7,
    leaf: { sprite: 'blade', len: 0.2, wid: 0.0032, n: [34, 64], lean: 0.72, droop: 1.5 },
    head: { sprite: 'spikelet', kind: 'finger', len: 0.065, n: [1, 5] },
    col: { lush: '#4e6832', dry: '#96855a', head: '#75824e' },
    habitat: { wet: 0.4, shade: 0.2, edge: 0.9, trample: 0.9 },
    //        1    2    3    4    5    6    7    8    9   10   11   12
    foliage: [0.45, 0.45, 0.6, 0.75, 0.9, 1, 1, 1, 0.95, 0.85, 0.65, 0.5],
    dry:     [0.45, 0.45, 0.3, 0.2, 0.1, 0.1, 0.1, 0.12, 0.18, 0.28, 0.38, 0.45],
    height:  [0.5, 0.5, 0.65, 0.8, 0.9, 1, 1, 1, 0.95, 0.85, 0.7, 0.55],
    bloom:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    seed:    [0.15, 0.1, 0.15, 0.3, 0.55, 0.85, 1, 1, 0.95, 0.8, 0.45, 0.2],
    sources: ["https://tai2.ntu.edu.tw/species/628%20047%2002%200", "https://www.kdais.gov.tw/ws.php?id=3430", "https://www.tbn.org.tw/taxa/dad3c643-e1c7-4d1f-b817-620d5390e12c"] },

  // 填縫用的矮草皮（不在計畫的 14 種裡；第 0 輪 critic：「每叢草孤立地立在光禿的土上」→ 需要一層把大家連起來的矮草）
  cynodon: { name: '狗牙根', sci: 'Cynodon dactylon', arch: 'tuft', confidence: 'checked',
    h: [0.08, 0.25], spread: 0.45, stiff: 0.85, drift: 0.25,
    leaf: { sprite: 'blade', len: 0.085, wid: 0.0019, n: [60, 100], lean: 0.75, droop: 1.2, patch: 0.9 },
    col: { lush: '#557238', dry: '#a69468' },
    habitat: { wet: 0.35, shade: 0.15, edge: 0.85, trample: 0.95 },
    foliage: [0.4, 0.45, 0.65, 0.85, 0.95, 1, 1, 1, 0.9, 0.75, 0.55, 0.45],
    dry:     [0.65, 0.6, 0.35, 0.18, 0.1, 0.08, 0.1, 0.12, 0.18, 0.3, 0.5, 0.6],
    height:  [0.45, 0.5, 0.65, 0.8, 0.95, 1, 1, 1, 0.9, 0.75, 0.6, 0.45],
    bloom:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    seed:    [0.05, 0.05, 0.15, 0.35, 0.65, 0.95, 1, 0.95, 0.7, 0.4, 0.15, 0.05],
    sources: ["https://tai2.ntu.edu.tw/species/628%20034%2002%200", "https://kmweb.moa.gov.tw/subject/subject.php?id=17012", "https://tbd.tbn.org.tw/botanic-taxon/11064"] },

  imperata: { name: '白茅', sci: 'Imperata cylindrica', arch: 'tuft', confidence: 'checked',
    h: [0.3, 0.75], spread: 0.35, stiff: 0.45, drift: 0.9,
    leaf: { sprite: 'blade', len: 0.75, wid: 0.0055, n: [16, 30], lean: 0.28, droop: 0.9 },
    head: { sprite: 'plume', kind: 'plume', len: 0.075, n: [0, 1.4] },
    col: { lush: '#657d3b', dry: '#a89262', head: '#dcd8ce', headYoung: '#f6f4ee' },
    habitat: { wet: 0.3, shade: 0.1, edge: 0.85, trample: 0.45 },
    foliage: [0.5, 0.5, 0.65, 0.85, 0.95, 1, 1, 0.95, 0.9, 0.8, 0.65, 0.55],
    dry:     [0.5, 0.48, 0.35, 0.2, 0.12, 0.1, 0.12, 0.15, 0.22, 0.32, 0.42, 0.48],
    height:  [0.55, 0.55, 0.7, 0.85, 1, 1, 1, 0.95, 0.9, 0.8, 0.65, 0.55],
    bloom:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    seed:    [0.05, 0.1, 0.35, 0.8, 1, 0.85, 0.6, 0.4, 0.25, 0.15, 0.05, 0.05],
    sources: ["https://tai2.ntu.edu.tw/species/628%20069%2001%201", "https://kmweb.moa.gov.tw/subject/subject.php?id=17013", "https://www.tbn.org.tw/taxa/c03fef6a-532c-4fd0-a3b1-1b470032a0da"] },

  miscanthus: { name: '五節芒', sci: 'Miscanthus floridulus', arch: 'tuft', confidence: 'checked',
    h: [1.2, 2.5], spread: 0.85, stiff: 0.4, drift: 0.8,
    leaf: { sprite: 'blade', len: 1.5, wid: 0.012, n: [34, 60], lean: 0.32, droop: 1.3 },
    head: { sprite: 'panicle', kind: 'panicle', len: 0.42, n: [0, 6] },
    col: { lush: '#536e35', dry: '#9e8a5c', head: '#b39b7d', headYoung: '#e2d3d6' },
    habitat: { wet: 0.45, shade: 0.15, edge: 0.9, trample: 0.2 },
    foliage: [0.65, 0.65, 0.75, 0.9, 1, 1, 1, 0.95, 0.9, 0.8, 0.75, 0.7],
    dry:     [0.4, 0.4, 0.3, 0.2, 0.15, 0.15, 0.18, 0.22, 0.28, 0.35, 0.4, 0.4],
    height:  [0.75, 0.75, 0.8, 0.9, 1, 1, 1, 1, 0.95, 0.9, 0.85, 0.8],
    bloom:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    seed:    [0.05, 0.05, 0.1, 0.35, 0.85, 1, 0.9, 0.65, 0.35, 0.15, 0.1, 0.05],
    sources: ["https://tai2.ntu.edu.tw/species/628%20083%2002%200", "https://indigenapedia-alcd.nccu.edu.tw/detail?id=9484", "https://www.outsiders.com.tw/post/45381"] },

  // ↓ 兩種 placeholder（2026-12-05 依用戶的實景照加，物候還沒送 Gemini）
  // 大黍：台灣路邊、溝渠、荒地最常見的高草；葉寬 1–2 公分、弓形下垂，稀疏的細圓錐花序
  megathyrsus: { name: '大黍', sci: 'Megathyrsus maximus', arch: 'tuft', confidence: P,
    h: [0.8, 1.5], spread: 0.6, stiff: 0.4, drift: 0.85,
    leaf: { sprite: 'blade', len: 0.95, wid: 0.017, n: [18, 30], lean: 0.3, droop: 1.5 },
    head: { sprite: 'panicle', kind: 'panicle', len: 0.3, n: [0, 1.3] },
    col: { lush: '#5f8c2f', dry: '#a8965c', head: '#8f8e5c', headYoung: '#a8b070' },
    habitat: { wet: 0.6, shade: 0.25, edge: 0.6, trample: 0.1 },
    foliage: [0.7, 0.7, 0.8, 0.9, 1, 1, 1, 1, 1, 0.95, 0.85, 0.75],
    dry:     [0.3, 0.3, 0.22, 0.15, 0.1, 0.08, 0.08, 0.1, 0.12, 0.18, 0.25, 0.3],
    height:  [0.75, 0.75, 0.8, 0.9, 1, 1, 1, 1, 1, 0.95, 0.85, 0.8],
    bloom:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    seed:    [0.2, 0.15, 0.15, 0.25, 0.45, 0.7, 0.85, 0.9, 1, 0.9, 0.6, 0.35] },
  // 鼠尾粟：鋪面縫、路緣的細葉密叢；葉寬 2–3 公釐，很多細稈斜伸出葉叢外，夏天也夾一兩成乾葉
  sporobolus: { name: '鼠尾粟', sci: 'Sporobolus indicus', arch: 'tuft', confidence: P,
    h: [0.2, 0.42], spread: 0.3, stiff: 0.6, drift: 0.6,
    leaf: { sprite: 'blade', len: 0.3, wid: 0.003, n: [60, 100], lean: 0.55, droop: 1.3 },
    head: { sprite: 'spikelet', kind: 'spike', len: 0.11, n: [8, 20] },
    col: { lush: '#6b8a3a', dry: '#b5a36a', head: '#9a9a62' },
    habitat: { wet: 0.35, shade: 0.15, edge: 0.9, trample: 0.85 },
    foliage: [0.5, 0.5, 0.65, 0.8, 0.9, 1, 1, 1, 0.95, 0.85, 0.7, 0.55],
    dry:     [0.4, 0.4, 0.3, 0.22, 0.18, 0.18, 0.2, 0.2, 0.22, 0.28, 0.35, 0.4],
    height:  [0.6, 0.6, 0.7, 0.85, 0.95, 1, 1, 1, 0.95, 0.85, 0.75, 0.65],
    bloom:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    seed:    [0.3, 0.25, 0.3, 0.5, 0.7, 0.9, 1, 1, 0.95, 0.8, 0.55, 0.4] },

  bidens: { name: '大花咸豐草', sci: 'Bidens pilosa var. radiata', arch: 'herb', confidence: 'checked',
    h: [0.35, 1.1], spread: 0.4, stiff: 0.5, drift: 0.7,
    leaf: { sprite: 'bidens', len: 0.105, wid: 0.1, n: [5, 9] },
    flower: { sprite: 'daisy', size: 0.014, n: [3, 10], col: ['#ecebe4', '#b98a1e'] },
    head: { sprite: 'burr', kind: 'burr', len: 0.016, n: [0, 6] },
    col: { lush: '#3f612d', dry: '#7d6b4a', stem: '#5f5a38', head: '#3b352c' },
    habitat: { wet: 0.5, shade: 0.35, edge: 0.95, trample: 0.35 },
    foliage: [0.7, 0.75, 0.9, 1, 1, 0.95, 0.9, 0.9, 0.95, 0.95, 0.85, 0.75],
    dry:     [0.25, 0.2, 0.12, 0.1, 0.1, 0.15, 0.2, 0.2, 0.15, 0.15, 0.2, 0.25],
    height:  [0.65, 0.7, 0.85, 1, 1, 0.95, 0.9, 0.9, 0.95, 0.95, 0.8, 0.7],
    bloom:   [0.55, 0.65, 0.85, 1, 1, 0.85, 0.75, 0.75, 0.85, 0.9, 0.75, 0.6],
    seed:    [0.6, 0.6, 0.7, 0.85, 1, 0.95, 0.85, 0.8, 0.85, 0.9, 0.8, 0.65],
    sources: ["https://tai2.ntu.edu.tw/species/539%20015%2003%203", "https://kmweb.moa.gov.tw/theme_data.php?theme=plant_illustration&sub_theme=month&id=323", "https://tbd.tbn.org.tw/botanic-taxon/3987"] },

  ageratum: { name: '紫花藿香薊', sci: 'Ageratum houstonianum', arch: 'herb', confidence: 'checked',
    h: [0.25, 0.65], spread: 0.25, stiff: 0.55, drift: 0.8,
    leaf: { sprite: 'ovate', len: 0.07, wid: 0.05, n: [5, 8] },
    flower: { sprite: 'puff', size: 0.007, n: [1, 5], col: ['#9a82b8', '#9a93b0'], cluster: 5 },
    col: { lush: '#4b6935', dry: '#847353', stem: '#6a6a42' },
    habitat: { wet: 0.6, shade: 0.4, edge: 0.85, trample: 0.25 },
    foliage: [0.75, 0.8, 0.95, 1, 0.95, 0.8, 0.7, 0.7, 0.8, 0.9, 0.85, 0.8],
    dry:     [0.2, 0.15, 0.1, 0.1, 0.15, 0.25, 0.35, 0.35, 0.25, 0.15, 0.15, 0.2],
    height:  [0.7, 0.75, 0.9, 1, 1, 0.85, 0.75, 0.75, 0.8, 0.9, 0.85, 0.75],
    bloom:   [0.7, 0.8, 0.95, 1, 0.9, 0.65, 0.5, 0.5, 0.65, 0.8, 0.8, 0.75],
    seed:    [0.5, 0.6, 0.75, 0.9, 1, 0.85, 0.65, 0.6, 0.6, 0.7, 0.65, 0.55],
    sources: ["https://kmweb.moa.gov.tw/subject/subject.php?id=6283", "https://taieol.tw/pages/40420/articles", "https://www.tbn.org.tw/taxa/e4646d18-1d38-44a4-a72a-41334048983c"] },

  oxalis: { name: '紫花酢漿草', sci: 'Oxalis debilis var. corymbosa', arch: 'mat', confidence: 'checked',
    h: [0.12, 0.28], spread: 0.2, stiff: 0.6, drift: 0.9,
    leaf: { sprite: 'trifoliate', len: 0.046, wid: 0.046, n: [60, 120] },
    flower: { sprite: 'petal5', size: 0.017, n: [0, 9], col: ['#c87a9e', '#d8d2b4'] },
    col: { lush: '#486b33', dry: '#8c7a56', stem: '#7f8450' },
    habitat: { wet: 0.55, shade: 0.65, edge: 0.75, trample: 0.4 },
    foliage: [0.75, 0.85, 0.95, 1, 1, 0.85, 0.65, 0.6, 0.7, 0.8, 0.8, 0.75],
    dry:     [0.2, 0.15, 0.1, 0.08, 0.1, 0.2, 0.35, 0.4, 0.3, 0.2, 0.18, 0.2],
    height:  [0.7, 0.8, 0.95, 1, 1, 0.85, 0.7, 0.65, 0.7, 0.8, 0.75, 0.7],
    bloom:   [0.4, 0.65, 0.9, 1, 0.95, 0.7, 0.35, 0.25, 0.3, 0.4, 0.35, 0.3],
    seed:    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    sources: ["https://tai2.ntu.edu.tw/species/410%20003%2005%200", "https://kmweb.moa.gov.tw/theme_data.php?theme=plant_illustration&id=196", "https://tbd.tbn.org.tw/botanic-taxon/13599"] },

  centella: { name: '雷公根', sci: 'Centella asiatica', arch: 'mat', confidence: 'checked',
    h: [0.05, 0.15], spread: 0.4, stiff: 0.8, drift: 0.95,
    leaf: { sprite: 'round', len: 0.038, wid: 0.04, n: [70, 140] },
    col: { lush: '#4b6d36', dry: '#8f7e58', stem: '#75683f' },
    habitat: { wet: 0.75, shade: 0.6, edge: 0.7, trample: 0.35 },
    foliage: [0.6, 0.65, 0.8, 0.9, 1, 1, 1, 0.95, 0.9, 0.85, 0.75, 0.65],
    dry:     [0.3, 0.25, 0.18, 0.12, 0.08, 0.08, 0.1, 0.12, 0.15, 0.2, 0.25, 0.3],
    height:  [0.65, 0.7, 0.8, 0.9, 1, 1, 1, 0.95, 0.9, 0.85, 0.75, 0.65],
    bloom:   [0, 0, 0.3, 0.6, 0.9, 1, 0.9, 0.7, 0.4, 0.1, 0, 0],
    seed:    [0, 0, 0, 0.1, 0.2, 0.3, 0.3, 0.25, 0.15, 0.05, 0, 0],
    sources: ["https://tai2.ntu.edu.tw/species/470%20006%2001%200", "https://kmweb.moa.gov.tw/subject/subject.php?id=39967", "https://kmweb.moa.gov.tw/techcd/%E4%BD%9C%E7%89%A9%E7%97%85%E8%9F%B2%E5%AE%B3%E8%88%87%E8%82%A5%E5%9F%B9%E7%AE%A1%E7%90%86%E6%8A%80%E8%A1%93%E8%B3%87%E6%96%99/ebook/fthescd/%E7%B9%96%E5%BD%A2%E7%A7%91/%E7%B9%96%E5%BD%A2%E7%A7%91_%E9%9B%B7%E5%85%AC%E6%A0%B9.htm"] },

  // 假物種：枯稈、倒伏草、落葉。不分季節，數量由 wear 決定。
  litter: { name: '枯物', sci: '—', arch: 'litter', confidence: P,
    h: [0.02, 0.06], spread: 0.3, stiff: 1, drift: 0.5,
    leaf: { sprite: 'blade', len: 0.26, wid: 0.007, n: [8, 22] },
    col: { lush: '#8f7f56', dry: '#6f6146', stem: '#5c5140' },
    habitat: { wet: 0.5, shade: 0.5, edge: 0.5, trample: 0.7 },
    foliage: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    dry:     [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    height:  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    bloom:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    seed:    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
};

// preset：mix 是相對比例（不必加總為 1）；perM2 每平方公尺株數（lushness=1 時）；
// bare 禿塊比例 0–1；edgeBoost 邊緣加高加密的倍率；mown 0–1 被割／被踩矮的程度。
export const PRESETS = {
  '田埂': { mix: { cynodon: 9, eleusine: 5, oxalis: 2.5, centella: 3, bidens: 0.7, ageratum: 0.7, imperata: 1.0, litter: 3 },
    perM2: 110, bare: 0.2, edgeBoost: 2.2, mown: 0.6, confidence: P },
  '路邊': { mix: { cynodon: 5, bidens: 3.5, eleusine: 3, imperata: 2, ageratum: 1.5, miscanthus: 0.35, oxalis: 1, litter: 2 },
    perM2: 85, bare: 0.22, edgeBoost: 1.8, mown: 0.25, confidence: P },
  // 溪畔：計畫裡 M4 才補齊（腎蕨、姑婆芋還沒做），先用已有物種組成，給 swap-build 用。
  // 長草坡（0.2.0）：擋土牆頂、邊坡、荒地 —— 白茅與五節芒成片、夾咸豐草；不給人走，所以不禿、不割
  '長草坡': { mix: { imperata: 5, miscanthus: 1.6, cynodon: 3, bidens: 2.2, eleusine: 1.2, ageratum: 1, litter: 1 },
    perM2: 40, bare: 0.04, edgeBoost: 1.3, mown: 0, confidence: P },
  // 設施邊（0.2.0）：護欄腳、牆腳、電箱旁 —— 矮草與開花草本為主，配 heightCap 用
  '設施邊': { mix: { cynodon: 6, eleusine: 3.5, bidens: 3, ageratum: 2.2, oxalis: 1.5, centella: 1.5, imperata: 1.2, litter: 1.2 },
    perM2: 70, bare: 0.08, edgeBoost: 1.5, mown: 0.2, confidence: P },
  // 溝渠／河道（0.2.0，照用戶的排水溝照片）：水邊一叢叢大黍，另一岸是咸豐草的矮墊，地面全蓋滿、亮綠、沒有稻草色
  '溝渠': { mix: { megathyrsus: 2.4, bidens: 4.5, cynodon: 4, ageratum: 1.2, centella: 2, imperata: 0.8, oxalis: 0.8 },
    perM2: 45, bare: 0, edgeBoost: 1.6, mown: 0, dryness: 0.45, grade: { green: '#6c9a34', amount: 0.5, sat: 1.12 }, confidence: P },
  // 荒地草原（0.2.0，照用戶的六月草原小徑照片）：大黍成片、路緣一條短草帶（verge）、遠處一整片黃綠夾咸豐草白花
  '荒地草原': { mix: { megathyrsus: 2.6, bidens: 3, cynodon: 5, sporobolus: 3, eleusine: 1.5, imperata: 1, oxalis: 0.6, centella: 1 },
    perM2: 50, bare: 0.02, edgeBoost: 1.3, mown: 0, verge: 0.45, dryness: 0.5, grade: { green: '#74a038', amount: 0.5, sat: 1.12 }, confidence: P },
  '溪畔': { mix: { cynodon: 6, miscanthus: 0.8, imperata: 2, bidens: 2.5, ageratum: 2, centella: 2.5, eleusine: 2.5, oxalis: 1, litter: 1.2 },
    perM2: 90, bare: 0.1, edgeBoost: 2.0, mown: 0.15, confidence: P },
};
