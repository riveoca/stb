mod dock;
mod input_region;
mod shortcut;
mod tray;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  // Linux: run under XWayland. Native Wayland lets an app neither place its own window nor shape its input,
  // and STB needs both to sit in the dock's row and let clicks through (see docs/DISENO.md §10).
  #[cfg(target_os = "linux")]
  if std::env::var_os("GDK_BACKEND").is_none() {
    std::env::set_var("GDK_BACKEND", "x11");
  }

  // Linux: WebKitGTK's DMA-BUF renderer leaves the WebGL canvas black or frozen on many GPU/driver combos.
  #[cfg(target_os = "linux")]
  if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
    std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
  }

  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![
      input_region::set_input_region,
      dock::dock_gap,
      dock::set_strip_strut
    ])
    .setup(|app| {
      dock::mark_as_dock(app);
      shortcut::install(app);
      // Best effort: a desktop without a tray (no AppIndicator) still runs the game.
      if let Err(e) = tray::install(app) {
        eprintln!("tray icon unavailable: {e}");
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running STB");
}
