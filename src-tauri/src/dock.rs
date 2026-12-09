//! Linux (X11 / XWayland): make the overlay behave like a panel docked on the system dock.
//!
//! - The window is typed `_NET_WM_WINDOW_TYPE_DOCK`, so the window manager keeps it in the dock layer rather than
//!   treating it as one more app window.
//! - `dock_gap` reads how much of the monitor's bottom edge the system already keeps (Ubuntu Dock, a panel), so
//!   the strip can sit flush on top of it instead of at a fixed guess.
//! - `set_strip_strut` reserves the strip's band (`_NET_WM_STRUT_PARTIAL`): maximized windows stop above it
//!   instead of covering it or being covered.

/// Set before the window is first shown: most window managers only read the type when a window maps.
pub fn mark_as_dock(app: &tauri::App) {
  #[cfg(target_os = "linux")]
  {
    use gtk::prelude::GtkWindowExt;
    use tauri::Manager;
    if let Some(win) = app.get_webview_window("main") {
      if let Ok(gtk_window) = win.gtk_window() {
        gtk_window.set_type_hint(gtk::gdk::WindowTypeHint::Dock);
      }
    }
  }
  #[cfg(not(target_os = "linux"))]
  let _ = app;
}

/// Logical px the system keeps at the bottom of the window's monitor (0 if none); `None` when it can't be read.
/// Async so it does not run on the main thread, where it would deadlock waiting for itself.
#[tauri::command]
pub async fn dock_gap(window: tauri::WebviewWindow) -> Option<f64> {
  #[cfg(target_os = "linux")]
  {
    let (tx, rx) = std::sync::mpsc::channel();
    let target = window.clone();
    window
      .run_on_main_thread(move || {
        let _ = tx.send(read_gap(&target));
      })
      .ok()?;
    rx.recv_timeout(std::time::Duration::from_secs(2)).ok().flatten()
  }
  #[cfg(not(target_os = "linux"))]
  {
    let _ = window;
    None
  }
}

#[cfg(target_os = "linux")]
fn read_gap(window: &tauri::WebviewWindow) -> Option<f64> {
  use gtk::prelude::{MonitorExt, WidgetExt};
  let gdk_window = window.gtk_window().ok()?.window()?;
  let monitor = gdk_window.display().monitor_at_window(&gdk_window)?;
  let geometry = monitor.geometry();
  let work = monitor.workarea();
  let gap = (geometry.y() + geometry.height()) - (work.y() + work.height());
  Some(f64::from(gap.max(0)))
}

/// The strip's band in window CSS px: `[top, left, right]`. `None` releases the reservation.
#[tauri::command]
pub fn set_strip_strut(window: tauri::WebviewWindow, strip: Option<[f64; 3]>) -> Result<(), String> {
  #[cfg(target_os = "linux")]
  {
    let target = window.clone();
    window
      .run_on_main_thread(move || write_strut(&target, strip))
      .map_err(|e| e.to_string())
  }
  #[cfg(not(target_os = "linux"))]
  {
    let _ = (window, strip);
    Ok(())
  }
}

#[cfg(target_os = "linux")]
fn write_strut(window: &tauri::WebviewWindow, strip: Option<[f64; 3]>) {
  use gtk::gdk::{property_change, Atom, ChangeData, PropMode};
  use gtk::prelude::WidgetExt;
  use std::os::raw::c_ulong;

  let Some(gdk_window) = window.gtk_window().ok().and_then(|w| w.window()) else { return };
  // left, right, top, bottom, then the start/end of each edge's span: all in X (device) pixels on the root window.
  let mut partial: [c_ulong; 12] = [0; 12];
  if let Some([top, left, right]) = strip {
    let scale = f64::from(gdk_window.scale_factor());
    let (_, origin_x, origin_y) = gdk_window.origin();
    let Some(root) = gdk_window.screen().root_window() else { return };
    let root_bottom = f64::from(root.height()) * scale;
    let strip_top = (f64::from(origin_y) + top) * scale;
    let bottom = (root_bottom - strip_top).round();
    if bottom <= 0.0 {
      return;
    }
    partial[3] = bottom as c_ulong;
    partial[10] = ((f64::from(origin_x) + left) * scale).round().max(0.0) as c_ulong;
    partial[11] = ((f64::from(origin_x) + right) * scale - 1.0).round().max(0.0) as c_ulong;
  }
  let cardinal = Atom::intern("CARDINAL");
  property_change(
    &gdk_window,
    &Atom::intern("_NET_WM_STRUT_PARTIAL"),
    &cardinal,
    32,
    PropMode::Replace,
    ChangeData::ULongs(&partial),
  );
  // The older, whole-edge form, for window managers that only read that one.
  property_change(
    &gdk_window,
    &Atom::intern("_NET_WM_STRUT"),
    &cardinal,
    32,
    PropMode::Replace,
    ChangeData::ULongs(&partial[..4]),
  );
}
