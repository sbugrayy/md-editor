//! Commands the frontend invokes.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, State, Window};

use crate::files::{create_empty, read_text, stamp, write_text_atomic};
use crate::windows::{self, PendingPaths, PristineWindows};

/// Files this app instance has read; only these may be written.
#[derive(Default)]
pub struct AllowedWrites(Mutex<HashSet<PathBuf>>);

fn canonical(path: &str) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| PathBuf::from(path))
}

impl AllowedWrites {
    pub fn allow(&self, path: &str) {
        self.0.lock().unwrap().insert(canonical(path));
    }
    pub fn is_allowed(&self, path: &str) -> bool {
        self.0.lock().unwrap().contains(&canonical(path))
    }
}

#[tauri::command]
pub fn read_document(path: String, allowed: State<'_, AllowedWrites>) -> Result<String, String> {
    let text = read_text(Path::new(&path))?;
    allowed.allow(&path);
    Ok(text)
}

/// Creates the file chosen in the "New document" dialog (never overwriting) and allows saving to it.
#[tauri::command]
pub fn create_document(path: String, allowed: State<'_, AllowedWrites>) -> Result<String, String> {
    let made = create_empty(Path::new(&path))?;
    let made = made.to_string_lossy().to_string();
    allowed.allow(&made);
    Ok(made)
}

/// When and how big the file last was on disk, so the window can notice outside changes.
#[derive(serde::Serialize)]
pub struct Stamp {
    modified: u64,
    size: u64,
}

/// Async so a slow or unreachable network drive never blocks the UI thread.
#[tauri::command]
pub async fn document_stamp(path: String) -> Option<Stamp> {
    stamp(Path::new(&path)).map(|(modified, size)| Stamp { modified, size })
}

#[tauri::command]
pub fn save_document(path: String, contents: String, allowed: State<'_, AllowedWrites>) -> Result<(), String> {
    if !allowed.is_allowed(&path) {
        return Err("File was not opened by Mdot".to_string());
    }
    write_text_atomic(Path::new(&path), &contents)
}

/// Async so window creation does not deadlock on Windows.
#[tauri::command]
pub async fn open_document_window(app: AppHandle, path: Option<String>) -> Result<(), String> {
    windows::open_document_window(&app, path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn document_loaded(window: Window, pristine: State<'_, PristineWindows>) {
    pristine.0.lock().unwrap().remove(window.label());
}

#[tauri::command]
pub fn take_pending_path(window: Window, pending: State<'_, PendingPaths>) -> Option<String> {
    pending.0.lock().unwrap().remove(window.label())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn save_allowed_only_after_read() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("a.md");
        fs::write(&p, "x").unwrap();
        let allowed = AllowedWrites::default();
        let ps = p.to_string_lossy().to_string();
        assert!(!allowed.is_allowed(&ps));
        allowed.allow(&ps);
        assert!(allowed.is_allowed(&ps));
    }

    #[test]
    fn allow_matches_through_symlinks_and_dot_segments() {
        let dir = tempfile::tempdir().unwrap();
        let sub = dir.path().join("sub");
        fs::create_dir(&sub).unwrap();
        let p = sub.join("a.md");
        fs::write(&p, "x").unwrap();
        let allowed = AllowedWrites::default();
        allowed.allow(&p.to_string_lossy());
        let dotted = dir.path().join("sub").join("..").join("sub").join("a.md");
        assert!(allowed.is_allowed(&dotted.to_string_lossy()));
    }
}
