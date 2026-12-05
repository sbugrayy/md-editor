mod commands;
mod files;
mod geometry;
mod images;
mod launch;
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
mod menu;
mod windows;

use tauri::{Manager, WindowEvent};

use commands::AllowedWrites;
use windows::{PendingPaths, PristineWindows};

pub fn run() {
    let builder = tauri::Builder::default();
    // Our own macOS menu so Cmd+Q goes through each window's unsaved-changes prompt.
    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu::app_menu).on_menu_event(|app, event| {
        if event.id() == menu::QUIT_ID {
            menu::request_quit(app);
        }
    });
    let app = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AllowedWrites::default())
        .manage(PristineWindows::default())
        .manage(PendingPaths::default())
        .manage(windows::GeometryState::default())
        .manage(windows::LastFocused::default())
        .register_uri_scheme_protocol("mdimg", |_ctx, request| {
            images::image_response(&images::decode_image_path(request.uri().path()))
        })
        .invoke_handler(tauri::generate_handler![
            commands::read_document,
            commands::save_document,
            commands::create_document,
            commands::open_document_window,
            commands::document_loaded,
            commands::take_pending_path,
            commands::document_stamp,
        ])
        .on_window_event(|window, event| match event {
            WindowEvent::Moved(_) | WindowEvent::Resized(_) => windows::remember_geometry(window),
            WindowEvent::Focused(true) => windows::note_focus(window.app_handle(), window.label()),
            WindowEvent::Destroyed => {
                windows::forget_window(window.app_handle(), window.label());
                windows::persist_geometry(window.app_handle(), window.label());
            }
            _ => {}
        })
        .setup(|app| {
            let handle = app.handle();
            let cwd = std::env::current_dir().unwrap_or_default();
            for path in launch::paths_from_args(std::env::args_os(), &cwd) {
                windows::open_document_window(handle, Some(path.to_string_lossy().into_owned()))?;
            }
            // On macOS a double-clicked file arrives later as RunEvent::Opened, so the
            // welcome window is only created on Ready if nothing else opened a window.
            #[cfg(not(target_os = "macos"))]
            if handle.webview_windows().is_empty() {
                windows::open_document_window(handle, None)?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Mdot");

    app.run(|_handle, _event| {
        #[cfg(target_os = "macos")]
        on_macos_event(_handle, _event);
    });
}

#[cfg(target_os = "macos")]
fn on_macos_event(handle: &tauri::AppHandle, event: tauri::RunEvent) {
    match event {
        tauri::RunEvent::Ready => {
            if handle.webview_windows().is_empty() {
                let _ = windows::open_document_window(handle, None);
            }
        }
        tauri::RunEvent::Opened { urls } => {
            for url in urls {
                if let Ok(path) = url.to_file_path() {
                    let _ = windows::open_in_existing_window(handle, path.to_string_lossy().into_owned());
                }
            }
        }
        _ => {}
    }
}
