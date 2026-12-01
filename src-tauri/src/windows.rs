//! Creating document windows and handing them the file to show.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};

/// Labels of windows showing the welcome screen (no document yet).
#[derive(Default)]
pub struct PristineWindows(pub Mutex<HashSet<String>>);

/// Path each window should load, kept until the window asks for it (`take_pending_path`).
#[derive(Default)]
pub struct PendingPaths(pub Mutex<HashMap<String, String>>);

static NEXT_ID: AtomicUsize = AtomicUsize::new(0);

/// Whether a navigation target is the app's own page (so a document can never navigate
/// the window to another site, which would also drop unsaved edits).
pub fn is_app_url(url: &tauri::Url) -> bool {
    match url.scheme() {
        "tauri" => true,
        "http" | "https" => matches!(
            (url.host_str(), url.port()),
            (Some("tauri.localhost"), None) | (Some("localhost"), Some(1420))
        ),
        _ => false,
    }
}

/// Takes a still-open welcome window, if any.
fn take_pristine<R: Runtime>(app: &AppHandle<R>) -> Option<String> {
    let state = app.state::<PristineWindows>();
    let mut set = state.0.lock().unwrap();
    let label = set.iter().find(|l| app.get_webview_window(l).is_some()).cloned()?;
    set.remove(&label);
    Some(label)
}

/// Shows `path` in a welcome window if one is open, otherwise in a new window.
/// With `path == None`, opens a new welcome window.
pub fn open_document_window<R: Runtime>(app: &AppHandle<R>, path: Option<String>) -> tauri::Result<()> {
    if let Some(p) = &path {
        if let Some(label) = take_pristine(app) {
            app.state::<PendingPaths>().0.lock().unwrap().insert(label.clone(), p.clone());
            app.emit_to(label.as_str(), "load-file", p.clone())?;
            if let Some(w) = app.get_webview_window(&label) {
                let _ = w.set_focus();
            }
            return Ok(());
        }
    }
    let label = format!("doc-{}", NEXT_ID.fetch_add(1, Ordering::SeqCst));
    match path {
        Some(p) => {
            app.state::<PendingPaths>().0.lock().unwrap().insert(label.clone(), p);
        }
        None => {
            app.state::<PristineWindows>().0.lock().unwrap().insert(label.clone());
        }
    }
    let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title("md-editor")
        .inner_size(900.0, 700.0)
        .min_inner_size(400.0, 300.0)
        .center()
        .on_navigation(is_app_url);
    // F5 / Ctrl+R in WebView2 would reload the page and drop unsaved edits.
    #[cfg(windows)]
    let builder = builder.browser_accelerator_keys(false);
    builder.build()?;
    Ok(())
}

/// Drops bookkeeping for a closed window.
pub fn forget_window<R: Runtime>(app: &AppHandle<R>, label: &str) {
    app.state::<PristineWindows>().0.lock().unwrap().remove(label);
    app.state::<PendingPaths>().0.lock().unwrap().remove(label);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn u(s: &str) -> tauri::Url {
        s.parse().unwrap()
    }

    #[test]
    fn allows_only_the_app_itself() {
        assert!(is_app_url(&u("tauri://localhost/index.html")));
        assert!(is_app_url(&u("http://tauri.localhost/index.html")));
        assert!(is_app_url(&u("https://tauri.localhost/")));
        assert!(is_app_url(&u("http://localhost:1420/")));
        assert!(!is_app_url(&u("https://example.com/x")));
        assert!(!is_app_url(&u("http://localhost:8080/")));
        assert!(!is_app_url(&u("file:///etc/passwd")));
    }
}
