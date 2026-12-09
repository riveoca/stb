//! Exact click-through for the overlay on Linux (X11 / XWayland).
//!
//! The overlay is a big transparent window. Tauri's `setIgnoreCursorEvents` is all-or-nothing, so the frontend
//! used to poll the global cursor and flip it on and off. Under XWayland that cannot work: an X11 client only
//! learns where the pointer is while it is over an X11 window, so once the overlay lets clicks through it goes
//! blind and stays stuck — either swallowing every click or none.
//!
//! Instead the frontend sends the rectangles that actually paint something interactive, and we set them as the
//! window's INPUT SHAPE: the X server delivers clicks inside them to the game and everything else falls through
//! to whatever is behind, natively, with no polling. (tao does the same call for `setIgnoreCursorEvents`, only
//! with an empty region.)

/// One rectangle in window (logical / CSS) pixels: `[x, y, width, height]`.
pub type Rect = [i32; 4];

/// Sets the overlay's clickable area. `None` makes the whole window clickable (used while an item is dragged, so
/// the drag never crosses a gap that drops it); an empty list makes it fully click-through.
#[tauri::command]
pub fn set_input_region(window: tauri::WebviewWindow, rects: Option<Vec<Rect>>) -> Result<(), String> {
  #[cfg(target_os = "linux")]
  {
    let target = window.clone();
    window
      .run_on_main_thread(move || apply(&target, rects))
      .map_err(|e| e.to_string())
  }
  #[cfg(not(target_os = "linux"))]
  {
    let _ = (window, rects);
    Ok(())
  }
}

#[cfg(target_os = "linux")]
fn apply(window: &tauri::WebviewWindow, rects: Option<Vec<Rect>>) {
  use gtk::cairo::{RectangleInt, Region};
  use gtk::prelude::WidgetExt;

  let Ok(gtk_window) = window.gtk_window() else { return };
  match rects {
    None => gtk_window.input_shape_combine_region(None),
    Some(rects) => {
      let region = Region::create();
      for [x, y, w, h] in rects.into_iter().filter(|r| r[2] > 0 && r[3] > 0) {
        let _ = region.union_rectangle(&RectangleInt::new(x, y, w, h));
      }
      // Like tao: a 1×1 corner rather than a truly empty shape, which some window managers treat as "no shape".
      if region.is_empty() {
        let _ = region.union_rectangle(&RectangleInt::new(0, 0, 1, 1));
      }
      gtk_window.input_shape_combine_region(Some(&region));
    }
  }
}
