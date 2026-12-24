// Desktop pointer → wallpaper theme (2026-12-25).
// The wallpaper window is click-through, so a theme never sees the mouse. This listens to the mouse through Raw Input
// (RIDEV_INPUTSINK: listen only; nothing is intercepted or swallowed, so the desktop behaves exactly as before) and,
// while the desktop icons are hidden (收桌面) and the wallpaper is running, hands a left press / drag / release that
// starts on the bare desktop to the wallpaper page:
//     window.wpPointer('down' | 'move' | 'up', x, y)      (CSS pixels of the wallpaper page)
// wpPointer is the injected themes/wp-input.js: it decides click vs drag and dispatches the generic wp:click / wp:drag
// events; what they mean is up to each theme, and a theme that does not listen is unaffected.
// Only the mouse is registered (no keyboard), positions are not logged or kept.
// Off: "wallpaperPointer": false in settings.json.
use tauri::AppHandle;

#[cfg(windows)]
pub fn start(app: AppHandle) { w::start(app) }
#[cfg(not(windows))]
pub fn start(_app: AppHandle) {}

#[cfg(windows)]
mod w {
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use tauri::AppHandle;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    use windows_sys::Win32::UI::Input::{GetRawInputData, RegisterRawInputDevices, HRAWINPUT, RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER, RIDEV_INPUTSINK, RID_INPUT, RIM_TYPEMOUSE};
    use windows_sys::Win32::UI::WindowsAndMessaging::*;

    const LEFT_DOWN: u16 = 0x0001;   // RI_MOUSE_LEFT_BUTTON_DOWN
    const LEFT_UP: u16 = 0x0002;     // RI_MOUSE_LEFT_BUTTON_UP
    const MOVE_EVERY: Duration = Duration::from_millis(30);

    // one press that started on the desktop: the screen origin and scale it is measured against
    struct Press { ox: i32, oy: i32, scale: f64, last: (i32, i32), sent: Instant }
    static APP: OnceLock<AppHandle> = OnceLock::new();
    static PRESS: Mutex<Option<Press>> = Mutex::new(None);
    static FIRST: AtomicBool = AtomicBool::new(false);

    fn wz(s: &str) -> Vec<u16> { s.encode_utf16().chain(Some(0)).collect() }
    fn log(s: &str) { if let Some(app) = APP.get() { crate::core(app).log(s); } }

    pub fn start(app: AppHandle) {
        if APP.set(app).is_err() { return; }
        std::thread::spawn(|| unsafe {
            // a message-only window: Raw Input needs somewhere to deliver WM_INPUT
            let class = wz("VibingWrapperPointer");
            let inst = GetModuleHandleW(null());
            let mut wc: WNDCLASSW = std::mem::zeroed();
            wc.lpfnWndProc = Some(wnd_proc); wc.hInstance = inst; wc.lpszClassName = class.as_ptr();
            RegisterClassW(&wc);
            let hwnd = CreateWindowExW(0, class.as_ptr(), class.as_ptr(), 0, 0, 0, 0, 0, HWND_MESSAGE, null_mut(), inst, null());
            if hwnd.is_null() { log("[pointer] no message window: desktop pointer off"); return; }
            let rid = RAWINPUTDEVICE { usUsagePage: 1, usUsage: 2, dwFlags: RIDEV_INPUTSINK, hwndTarget: hwnd };   // generic desktop / mouse
            if RegisterRawInputDevices(&rid, 1, std::mem::size_of::<RAWINPUTDEVICE>() as u32) == 0 { log("[pointer] raw input refused: desktop pointer off"); return; }
            log("[pointer] listening (mouse only, listen-only)");
            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 { DispatchMessageW(&msg); }
        });
    }

    unsafe extern "system" fn wnd_proc(h: HWND, m: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
        if m == WM_INPUT { on_input(lp); }
        DefWindowProcW(h, m, wp, lp)
    }

    unsafe fn on_input(lp: LPARAM) {
        let mut raw: RAWINPUT = std::mem::zeroed();
        let mut size = std::mem::size_of::<RAWINPUT>() as u32;
        if GetRawInputData(lp as HRAWINPUT, RID_INPUT, &mut raw as *mut RAWINPUT as *mut _, &mut size, std::mem::size_of::<RAWINPUTHEADER>() as u32) == u32::MAX { return; }
        if raw.header.dwType != RIM_TYPEMOUSE { return; }
        let flags = raw.data.mouse.Anonymous.Anonymous.usButtonFlags;
        let Some(app) = APP.get() else { return };
        let mut press = PRESS.lock().unwrap();
        if press.is_none() && flags & LEFT_DOWN == 0 { return; }   // the usual case: the mouse is just moving somewhere
        let mut p = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut p) == 0 { return; }

        if flags & LEFT_DOWN != 0 {
            *press = None;
            if !eligible(app) || !on_desktop(p) { return; }
            let Some(mon) = app.primary_monitor().ok().flatten() else { return };
            let (o, s) = (*mon.position(), *mon.size());
            if p.x < o.x || p.y < o.y || p.x >= o.x + s.width as i32 || p.y >= o.y + s.height as i32 { return; }   // the wallpaper is on the primary screen only
            let pr = Press { ox: o.x, oy: o.y, scale: mon.scale_factor(), last: (p.x, p.y), sent: Instant::now() };
            if !FIRST.swap(true, Ordering::Relaxed) { log("[pointer] first desktop press handed to the wallpaper (logged once, no position)"); }
            send(app, "down", &pr, p);
            *press = Some(pr);
            return;
        }
        let Some(pr) = press.as_mut() else { return };
        // released (the event itself, or the button is simply no longer down: a release we never saw)
        if flags & LEFT_UP != 0 || GetAsyncKeyState(VK_LBUTTON as i32) >= 0 {
            send(app, "up", pr, p);
            *press = None;
        } else if (p.x, p.y) != pr.last && pr.sent.elapsed() >= MOVE_EVERY {
            pr.last = (p.x, p.y); pr.sent = Instant::now();
            send(app, "move", pr, p);
        }
    }

    fn send(app: &AppHandle, kind: &str, pr: &Press, p: POINT) {
        crate::wallpaper::pointer(app, kind, (p.x - pr.ox) as f64 / pr.scale, (p.y - pr.oy) as f64 / pr.scale);
    }

    // the wallpaper is showing, the icons are put away, and the user has not switched this off
    fn eligible(app: &AppHandle) -> bool {
        crate::core(app).get("wallpaperPointer") != serde_json::json!(false) && crate::wallpaper::live(app) && !crate::desk::icons_visible()
    }

    // the window under the cursor belongs to the desktop itself (Progman / WorkerW), not to an app or the taskbar
    unsafe fn on_desktop(p: POINT) -> bool {
        let h = WindowFromPoint(p);
        if h.is_null() { return false; }
        let root = GetAncestor(h, GA_ROOT);
        let mut buf = [0u16; 32];
        let n = GetClassNameW(root, buf.as_mut_ptr(), 32) as usize;
        let c = String::from_utf16_lossy(&buf[..n]);
        c == "Progman" || c == "WorkerW"
    }
}
