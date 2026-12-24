// VibingWrapper 桌布的通用輸入事件（2026-12-25）。核心只說「發生了點擊／拖曳」，是什麼意思由場景自己決定。
//
//   addEventListener('wp:click', e => { e.detail.x, e.detail.y });
//   addEventListener('wp:drag',  e => { e.detail.phase, .x, .y, .x0, .y0, .dx, .dy });
//
//   wp:click  按下到放開幾乎沒動。x、y＝按下的位置
//   wp:drag   按住移動超過 DRAG_PX。phase 依序是 'start' → 'move'（多次）→ 'end'；
//             x、y＝目前位置，x0、y0＝按下的位置，dx、dy＝相對按下位置的位移
//   座標都是頁面的 CSS 像素（左上角 0,0）。只有左鍵。
//
// 誰載入這支檔案：
//   - 主程式把它編進執行檔，注入桌布頁（src-tauri/src/wallpaper.rs）。桌布視窗滑鼠穿透，所以由
//     src-tauri/src/pointer.rs 旁聽桌面上的滑鼠，呼叫 window.wpPointer('down'|'move'|'up', x, y) 餵進來。
//   - demo.html 把它塞進預覽的 iframe，這時吃的是頁面自己的滑鼠事件。
// 主題不要自己載入它，也不要自己判斷點擊或拖曳：聽上面兩個事件就好。沒在聽的主題完全不受影響。
(() => {
  if (window.__wpInput) return;
  window.__wpInput = true;
  const DRAG_PX = 6;
  let press = null;
  const fire = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
  function pointer(type, x, y) {
    if (type === 'down') { press = { x0: x, y0: y, drag: false }; return; }
    if (!press) return;
    const d = { x, y, x0: press.x0, y0: press.y0, dx: x - press.x0, dy: y - press.y0 };
    if (type === 'move') {
      if (!press.drag) {
        if (Math.hypot(d.dx, d.dy) < DRAG_PX) return;
        press.drag = true;
        fire('wp:drag', { phase: 'start', ...d });
      }
      fire('wp:drag', { phase: 'move', ...d });
      return;
    }
    // 'up'，或 'cancel'（按到一半被打斷：拖曳照樣收尾，但不算點擊）
    const p = press; press = null;
    if (p.drag) fire('wp:drag', { phase: 'end', ...d });
    else if (type === 'up') fire('wp:click', { x: p.x0, y: p.y0 });
  }
  window.wpPointer = pointer;   // 主程式的入口
  // 頁面自己收得到滑鼠時（瀏覽器預覽）走同一條路；真的桌面上桌布滑鼠穿透，這些事件不會來
  addEventListener('pointerdown', e => { if (e.button === 0) pointer('down', e.clientX, e.clientY); });
  addEventListener('pointermove', e => { if (press) pointer('move', e.clientX, e.clientY); });
  addEventListener('pointerup', e => { if (e.button === 0) pointer('up', e.clientX, e.clientY); });
  addEventListener('pointercancel', e => pointer('cancel', e.clientX, e.clientY));
  addEventListener('blur', () => { if (press) pointer('cancel', press.x0, press.y0); });
})();
