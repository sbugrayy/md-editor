//! The macOS application menu. Tauri's default menu quits with `terminate:`, which skips
//! every window's close request and so the unsaved-changes prompt; ours asks the windows
//! to close instead.

use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, Runtime};

pub const QUIT_ID: &str = "quit";

/// Tauri's default macOS menu, with Quit replaced by [`QUIT_ID`].
pub fn app_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let name = app.package_info().name.clone();
    let about = AboutMetadata {
        name: Some(name.clone()),
        version: Some(app.package_info().version.to_string()),
        ..Default::default()
    };
    let quit = MenuItem::with_id(app, QUIT_ID, format!("Quit {name}"), true, Some("CmdOrCtrl+Q"))?;
    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                &name,
                true,
                &[
                    &PredefinedMenuItem::about(app, None, Some(about))?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::services(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::hide(app, None)?,
                    &PredefinedMenuItem::hide_others(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &quit,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Edit",
                true,
                &[
                    &PredefinedMenuItem::undo(app, None)?,
                    &PredefinedMenuItem::redo(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::cut(app, None)?,
                    &PredefinedMenuItem::copy(app, None)?,
                    &PredefinedMenuItem::paste(app, None)?,
                    &PredefinedMenuItem::select_all(app, None)?,
                ],
            )?,
            &Submenu::with_items(app, "View", true, &[&PredefinedMenuItem::fullscreen(app, None)?])?,
            &Submenu::with_items(
                app,
                "Window",
                true,
                &[
                    &PredefinedMenuItem::minimize(app, None)?,
                    &PredefinedMenuItem::maximize(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::close_window(app, None)?,
                ],
            )?,
        ],
    )
}

/// Quit by asking every window to close: each shows its own unsaved-changes prompt, and
/// the app exits once the last window has closed.
pub fn request_quit<R: Runtime>(app: &AppHandle<R>) {
    for window in app.webview_windows().values() {
        let _ = window.close();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::menu::MenuItemKind;

    fn texts_and_ids(menu: &tauri::menu::Menu<tauri::test::MockRuntime>) -> Vec<(String, String)> {
        let mut out = Vec::new();
        for item in menu.items().unwrap() {
            if let MenuItemKind::Submenu(sub) = item {
                for child in sub.items().unwrap() {
                    let text = match &child {
                        MenuItemKind::MenuItem(i) => i.text().unwrap(),
                        MenuItemKind::Predefined(i) => i.text().unwrap(),
                        _ => String::new(),
                    };
                    out.push((text, child.id().0.clone()));
                }
            }
        }
        out
    }

    #[test]
    fn quit_is_our_own_item() {
        let app = tauri::test::mock_app();
        let menu = app_menu(app.handle()).unwrap();
        let items = texts_and_ids(&menu);
        let quits: Vec<_> = items.iter().filter(|(t, _)| t.starts_with("Quit")).collect();
        assert_eq!(quits.len(), 1, "{items:?}");
        assert_eq!(quits[0].1, QUIT_ID);
    }

    #[test]
    fn keeps_edit_commands_for_copy_and_paste() {
        let app = tauri::test::mock_app();
        let menu = app_menu(app.handle()).unwrap();
        let texts: Vec<String> = texts_and_ids(&menu).into_iter().map(|(t, _)| t.replace('&', "")).collect();
        for wanted in ["Copy", "Paste", "Cut", "Select All", "Undo"] {
            assert!(texts.iter().any(|t| t.contains(wanted)), "missing {wanted}: {texts:?}");
        }
    }
}
