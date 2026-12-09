/** True inside the Tauri desktop window; false in a plain browser (where `npm run dev` runs). */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** True in the Linux desktop webview (WebKitGTK), where the overlay uses X11 input shapes and dock struts. */
export function isLinuxWebview(): boolean {
  return typeof navigator !== 'undefined' && /\bLinux\b/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
}
