//! The shortcut to hide the game at once (before sharing the screen, say) and bring it back.
//!
//! On GNOME under Wayland an app cannot grab keys for the whole desktop, so the key lives in GNOME's own custom
//! shortcuts (`scripts/atajo-gnome.sh`), whose command sends the game a signal: `pkill -RTMIN+3 -x stb`. Here we
//! wait for that signal and toggle the window, like the tray's «Mostrar / ocultar».
//!
//! Not SIGUSR1 nor SIGUSR2: WebKitGTK's JavaScript engine uses them for its own threads, and a stray one crashes the
//! game. A real-time signal is ours alone.

use tauri::{App, Manager};

#[cfg(unix)]
pub fn install(app: &App) {
  use signal_hook::iterator::Signals;

  let mut signals = match Signals::new([libc::SIGRTMIN() + 3]) {
    Ok(s) => s,
    Err(e) => {
      eprintln!("hide shortcut unavailable: {e}");
      return;
    }
  };
  let handle = app.handle().clone();
  std::thread::spawn(move || {
    for _ in signals.forever() {
      let h = handle.clone();
      // windows are touched from the main thread only
      let _ = handle.run_on_main_thread(move || {
        if let Some(win) = h.get_webview_window("main") {
          crate::tray::toggle(&win);
        }
      });
    }
  });
}

#[cfg(not(unix))]
pub fn install(_app: &App) {}
