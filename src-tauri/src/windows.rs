//! Creating document windows and handing them the file to show.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewUrl, WebviewWindowBuilder, Window};

use crate::geometry::{self, Geometry, Rect};

/// Window geometry bookkeeping: per-window tracking, and the last geometry saved this session.
#[derive(Default)]
pub struct GeometryState(pub Mutex<(geometry::Tracker, Option<Geometry>)>);

/// Labels of windows showing the welcome screen (no document yet).
#[derive(Default)]
pub struct PristineWindows(pub Mutex<HashSet<String>>);

/// Label of the window that had the focus last, so files opened from outside land there.
#[derive(Default)]
pub struct LastFocused(pub Mutex<Option<String>>);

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
        .title("Mdot")
        .min_inner_size(400.0, 300.0)
        .on_navigation(is_app_url);
    let builder = match initial_geometry(app) {
        Some(g) => builder.position(g.x, g.y).inner_size(g.width, g.height),
        None => builder.inner_size(900.0, 700.0).center(),
    };
    // F5 / Ctrl+R in WebView2 would reload the page and drop unsaved edits.
    #[cfg(windows)]
    let builder = builder.browser_accelerator_keys(false);
    builder.build()?;
    Ok(())
}

/// The window a file opened from outside (Finder, "Open with") should go to: the one focused last,
/// otherwise any open one (the lowest label, so the choice is stable). `None` if no window is open.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))] // only macOS delivers files to a running app
pub fn pick_target(last_focused: Option<&str>, open: &[String]) -> Option<String> {
    if let Some(l) = last_focused {
        if open.iter().any(|o| o == l) {
            return Some(l.to_string());
        }
    }
    open.iter().min().cloned()
}

/// Shows `path` as a new tab in the window used last; opens a window only when none exists.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn open_in_existing_window<R: Runtime>(app: &AppHandle<R>, path: String) -> tauri::Result<()> {
    let open: Vec<String> = app.webview_windows().keys().cloned().collect();
    let last = app.state::<LastFocused>().0.lock().unwrap().clone();
    match pick_target(last.as_deref(), &open) {
        Some(label) => {
            app.emit_to(label.as_str(), "load-file", path)?;
            if let Some(w) = app.get_webview_window(&label) {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
            Ok(())
        }
        None => open_document_window(app, Some(path)),
    }
}

/// Remembers which window was focused last.
pub fn note_focus<R: Runtime>(app: &AppHandle<R>, label: &str) {
    *app.state::<LastFocused>().0.lock().unwrap() = Some(label.to_string());
}

/// Drops bookkeeping for a closed window.
pub fn forget_window<R: Runtime>(app: &AppHandle<R>, label: &str) {
    let last = app.state::<LastFocused>();
    let mut last = last.0.lock().unwrap();
    if last.as_deref() == Some(label) {
        *last = None;
    }
    drop(last);
    app.state::<PristineWindows>().0.lock().unwrap().remove(label);
    app.state::<PendingPaths>().0.lock().unwrap().remove(label);
}

fn logical_rect(m: &tauri::Monitor) -> Rect {
    let scale = m.scale_factor();
    let pos = m.position().to_logical::<f64>(scale);
    let size = m.size().to_logical::<f64>(scale);
    Rect { x: pos.x, y: pos.y, width: size.width, height: size.height }
}

/// Saved geometry adjusted to the monitors that exist now and to the windows already open.
fn initial_geometry<R: Runtime>(app: &AppHandle<R>) -> Option<Geometry> {
    let saved = app.state::<GeometryState>().0.lock().unwrap().1.or_else(|| {
        app.path().app_config_dir().ok().and_then(|dir| geometry::load(&dir))
    })?;
    let monitors: Vec<Rect> = app.available_monitors().ok()?.iter().map(logical_rect).collect();
    let primary = app.primary_monitor().ok().flatten().map(|m| logical_rect(&m)).or(monitors.first().copied())?;
    let taken: Vec<(f64, f64)> = app
        .webview_windows()
        .values()
        .filter_map(|w| {
            let scale = w.scale_factor().ok()?;
            let p = w.outer_position().ok()?.to_logical::<f64>(scale);
            Some((p.x, p.y))
        })
        .collect();
    geometry::place(Some(saved), &monitors, primary, &taken)
}

/// Records a window's normal (not maximized, fullscreen or minimized) geometry.
pub fn remember_geometry<R: Runtime>(window: &Window<R>) {
    let normal = !window.is_maximized().unwrap_or(false)
        && !window.is_fullscreen().unwrap_or(false)
        && !window.is_minimized().unwrap_or(false);
    if !normal {
        return;
    }
    let (Ok(scale), Ok(pos), Ok(size)) = (window.scale_factor(), window.outer_position(), window.inner_size()) else {
        return;
    };
    let pos = pos.to_logical::<f64>(scale);
    let size = size.to_logical::<f64>(scale);
    let g = Geometry { x: pos.x, y: pos.y, width: size.width, height: size.height };
    window.app_handle().state::<GeometryState>().0.lock().unwrap().0.observe(window.label(), g);
}

/// Saves the closing window's geometry, if the user moved or resized it.
pub fn persist_geometry<R: Runtime>(app: &AppHandle<R>, label: &str) {
    let closed = {
        let state = app.state::<GeometryState>();
        let mut guard = state.0.lock().unwrap();
        let closed = guard.0.closed(label);
        if closed.is_some() {
            guard.1 = closed;
        }
        closed
    };
    if let (Some(g), Ok(dir)) = (closed, app.path().app_config_dir()) {
        geometry::save(&dir, &g);
    }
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

    fn labels(l: &[&str]) -> Vec<String> {
        l.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn opened_files_go_to_the_window_focused_last() {
        let open = labels(&["doc-1", "doc-0"]);
        assert_eq!(pick_target(Some("doc-1"), &open).as_deref(), Some("doc-1"));
    }

    #[test]
    fn a_closed_last_window_falls_back_to_the_lowest_open_label() {
        let open = labels(&["doc-3", "doc-2"]);
        assert_eq!(pick_target(Some("doc-0"), &open).as_deref(), Some("doc-2"));
        assert_eq!(pick_target(None, &open).as_deref(), Some("doc-2"));
    }

    #[test]
    fn no_open_window_means_none() {
        assert_eq!(pick_target(Some("doc-0"), &[]), None);
    }
}
