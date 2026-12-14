//! A tray icon as a way out: the overlay has no taskbar entry (`skipTaskbar`) and sits above everything, so if it
//! ever gets in the way the player can always hide it, bring it back, or quit from here.

use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{App, Emitter, Manager};

struct Labels {
  toggle: &'static str,
  compact: &'static str,
  quit: &'static str,
}

/// The tray menu is native (no webview), so it reads the system language: Spanish when LANG says so.
fn labels() -> Labels {
  let spanish = ["LC_ALL", "LC_MESSAGES", "LANG"]
    .iter()
    .find_map(|k| std::env::var(k).ok().filter(|v| !v.is_empty()))
    .is_some_and(|v| v.starts_with("es"));
  if spanish {
    Labels { toggle: "Mostrar / ocultar", compact: "Vista mínima / completa", quit: "Salir" }
  } else {
    Labels { toggle: "Show / hide", compact: "Compact / full view", quit: "Quit" }
  }
}

/// Hide the game if it shows, show it if hidden (the tray's item and the keyboard shortcut, `shortcut.rs`).
pub fn toggle<R: tauri::Runtime>(win: &tauri::WebviewWindow<R>) {
  if win.is_visible().unwrap_or(true) {
    let _ = win.hide();
  } else {
    let _ = win.show();
  }
}

pub fn install(app: &App) -> tauri::Result<()> {
  let text = labels();
  let toggle = MenuItem::with_id(app, "toggle", text.toggle, true, None::<&str>)?;
  let compact = MenuItem::with_id(app, "compact", text.compact, true, None::<&str>)?;
  let quit = MenuItem::with_id(app, "quit", text.quit, true, None::<&str>)?;
  let menu = Menu::with_items(app, &[&toggle, &compact, &quit])?;

  let mut tray = TrayIconBuilder::with_id("main")
    .tooltip("STB")
    .menu(&menu)
    .on_menu_event(|app, event| {
      let Some(win) = app.get_webview_window("main") else { return };
      match event.id().as_ref() {
        "toggle" => self::toggle(&win),
        // The frontend switches the view and moves the window (src/platform/viewMode.ts).
        "compact" => {
          let _ = win.show();
          let _ = app.emit("toggle-compact", ());
        }
        // close() shuts the only window, and with it the app (the HUD's power key does the same).
        "quit" => {
          let _ = win.close();
        }
        _ => {}
      }
    });
  if let Some(icon) = app.default_window_icon() {
    tray = tray.icon(icon.clone());
  }
  tray.build(app)?;
  Ok(())
}
