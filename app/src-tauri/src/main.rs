// prevents additional console window on windows in release, do not remove!!
#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

use std::process::Command;
use std::time::Duration;
use std::vec::Vec;

use f91_core::{Config, Event, EventKind, GameHint, Json, Launcher, SessionOptions, Source};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};

// launching, and working out which games are installed, comes from f91-core.
// what stays here is what only clear does: the start menu list, the icons, and
// the asset downloads.

// one fresh scan per call; it reads a few hundred small manifests, ~2ms
fn launcher() -> Result<Launcher, String> {
    Launcher::new(Config::default())
}

// opens a uri, an executable or a folder the way a double click would: launcher
// uris go to their handler, folders open in explorer
#[tauri::command]
fn open_location(location: &str) {
    if let Err(error) = f91_core::shell_open(location) {
        eprintln!("clear: could not open {location}: {error}");
    }
}

// the play button: start it however it needs to be started, then follow every
// process it spawns until it exits. events go to the frontend as they happen
// (`f91:event`), and the finished session arrives as `f91:report`.
#[tauri::command]
fn play_game(app: tauri::AppHandle, location: String) -> Result<(), String> {
    std::thread::spawn(move || {
        let mut launcher = match launcher() {
            Ok(launcher) => launcher,
            Err(error) => {
                emit(&app, "f91:error", error);
                return;
            }
        };

        let hint = GameHint::default().from_origin("clear");
        let mut timer = match launcher.start(
            &location,
            &[],
            SessionOptions::new(hint),
            // only used when the location is a launcher uri: how long to wait for
            // the game to actually appear
            Duration::from_secs(180),
        ) {
            Ok(timer) => timer,
            Err(error) => {
                emit(&app, "f91:error", error.to_string());
                return;
            }
        };

        // Timer::run only reports process and stop events, so announce the
        // session ourselves: the frontend needs `session_started` to start
        // writing the running session's playtime every 30s
        let info = timer.report();
        let started = Event::new(EventKind::SessionStarted, f91_core::now())
            .with_game(info.game.as_ref())
            .with_session(&info);
        emit_json(&app, "f91:event", started.to_json());

        match timer.run(|event| emit_json(&app, "f91:event", event.to_json())) {
            Ok(report) => emit_json(&app, "f91:report", report.to_json()),
            Err(error) => emit(&app, "f91:error", error.to_string()),
        }
    });

    Ok(())
}

// tauri wants something serde can serialise; f91's json is a string, so hand the
// frontend a real object
fn emit_json(app: &tauri::AppHandle, name: &str, json: Json) {
    let payload =
        serde_json::from_str(&json.to_compact_string()).unwrap_or(serde_json::Value::Null);
    let _ = app.emit(name, payload);
}

fn emit(app: &tauri::AppHandle, name: &str, message: String) {
    eprintln!("clear: {message}");
    let _ = app.emit(name, message);
}

#[tauri::command]
fn get_platform() -> &'static str {
    std::env::consts::OS
}

// the app ids of every installed steam game, newest scan each call
#[tauri::command]
fn read_steam_ids() -> Result<Vec<u32>, String> {
    let launcher = launcher()?;
    Ok(launcher
        .library()
        .iter()
        .filter(|game| game.source == Source::Steam)
        .filter_map(|game| game.app_id.parse::<u32>().ok())
        .collect())
}

// pngs extracted from the shortcuts, cached under local app data so only the
// first open pays for the extraction
#[cfg(target_os = "windows")]
fn program_icon_dir() -> Option<std::path::PathBuf> {
    std::env::var_os("LOCALAPPDATA")
        .map(|folder| std::path::PathBuf::from(folder).join("clear").join("program-icons"))
}

#[cfg(target_os = "windows")]
fn program_icon_path(dir: &std::path::Path, shortcut: &str) -> std::path::PathBuf {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};

    let mut hasher = DefaultHasher::new();
    shortcut.to_lowercase().hash(&mut hasher);

    dir.join(format!("{:x}.png", hasher.finish()))
}

// one powershell run extracts every missing icon, the shortcut -> png pairs go
// over as json so nothing has to be escaped and nothing is spawned per program
#[cfg(target_os = "windows")]
fn run_icon_extraction(pending: &[(String, std::path::PathBuf)]) {
    use std::os::windows::process::CommandExt;

    if pending.is_empty() {
        return;
    }

    let map_path = std::env::temp_dir().join("clear-program-icons.json");

    let pairs: Vec<serde_json::Value> = pending
        .iter()
        .map(|(source, destination)| serde_json::json!([source, destination.to_string_lossy()]))
        .collect();

    let Ok(payload) = serde_json::to_string(&pairs) else {
        return;
    };

    if std::fs::write(&map_path, payload).is_err() {
        return;
    }

    let script = "Add-Type -AssemblyName System.Drawing; $pairs = Get-Content -Raw $env:CLEAR_ICON_MAP | ConvertFrom-Json; foreach ($pair in $pairs) { if (Test-Path $pair[1]) { continue }; try { $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($pair[0]); if ($icon) { $icon.ToBitmap().Save($pair[1], [System.Drawing.Imaging.ImageFormat]::Png) } } catch {} }";

    let mut command = Command::new("powershell");
    command
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("CLEAR_ICON_MAP", &map_path);

    command.creation_flags(0x08000000);

    let _ = command.status();

    let _ = std::fs::remove_file(&map_path);
}

// the start menu shortcuts are the launch files of the installed programs, so the
// .lnk files are the list (explorer opens one exactly like a double click)
#[cfg(target_os = "windows")]
fn collect_program_shortcuts(
    dir: &std::path::Path,
    programs: &mut Vec<serde_json::Value>,
    seen: &mut std::collections::HashSet<String>,
) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();

        if path.is_dir() {
            collect_program_shortcuts(&path, programs, seen);
            continue;
        }

        let is_shortcut = path
            .extension()
            .and_then(|extension| extension.to_str())
            .map(|extension| extension.eq_ignore_ascii_case("lnk"))
            .unwrap_or(false);

        if !is_shortcut {
            continue;
        }

        let Some(name) = path.file_stem().and_then(|stem| stem.to_str()) else {
            continue;
        };

        // the machine wide folder is read first, a per user shortcut with the same name is skipped
        if !seen.insert(name.to_lowercase()) {
            continue;
        }

        programs.push(serde_json::json!({
            "name": name,
            "path": path.to_string_lossy(),
        }));
    }
}

// the two start menu folders, machine wide first so per user copies can be skipped
#[cfg(target_os = "windows")]
fn start_menu_roots() -> Vec<std::path::PathBuf> {
    let parts = ["Microsoft", "Windows", "Start Menu", "Programs"];
    let mut roots = Vec::new();

    for variable in ["ProgramData", "APPDATA"] {
        if let Some(folder) = std::env::var_os(variable) {
            roots.push(
                parts
                    .iter()
                    .fold(std::path::PathBuf::from(folder), |path, part| path.join(part)),
            );
        }
    }

    roots
}

#[cfg(target_os = "windows")]
fn read_program_shortcuts() -> Vec<serde_json::Value> {
    let mut programs = Vec::new();
    let mut seen = std::collections::HashSet::new();

    for root in start_menu_roots() {
        collect_program_shortcuts(&root, &mut programs, &mut seen);
    }

    programs.sort_by_key(|program| {
        program
            .get("name")
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_lowercase()
    });

    programs
}

// only walks the start menu folders, its pngs are handled by extract_program_icons
#[tauri::command]
fn read_system_programs() -> Result<Vec<serde_json::Value>, String> {
    #[cfg(not(target_os = "windows"))]
    return Ok(Vec::new());

    #[cfg(target_os = "windows")]
    Ok(read_program_shortcuts())
}

// extracts every missing shortcut icon on a worker thread and hands back
// shortcut -> png, so the list is already on screen and nothing freezes
#[tauri::command]
async fn extract_program_icons() -> Result<serde_json::Value, String> {
    #[cfg(not(target_os = "windows"))]
    return Ok(serde_json::json!({}));

    #[cfg(target_os = "windows")]
    {
        let icons = tauri::async_runtime::spawn_blocking(collect_program_icons)
            .await
            .map_err(|error| error.to_string())??;

        Ok(icons)
    }
}

#[cfg(target_os = "windows")]
fn collect_program_icons() -> Result<serde_json::Value, String> {
    let mut icons = serde_json::Map::new();

    let Some(icon_dir) = program_icon_dir() else {
        return Ok(serde_json::json!({}));
    };

    let _ = std::fs::create_dir_all(&icon_dir);

    let programs = read_program_shortcuts();
    let mut pending = Vec::new();

    for program in &programs {
        let Some(shortcut) = program.get("path").and_then(|value| value.as_str()) else {
            continue;
        };

        let icon = program_icon_path(&icon_dir, shortcut);

        if !icon.is_file() {
            pending.push((shortcut.to_string(), icon));
        }
    }

    run_icon_extraction(&pending);

    for program in &programs {
        let Some(shortcut) = program.get("path").and_then(|value| value.as_str()) else {
            continue;
        };

        let icon = program_icon_path(&icon_dir, shortcut);

        if icon.is_file() {
            icons.insert(shortcut.to_string(), serde_json::json!(icon.to_string_lossy()));
        }
    }

    Ok(serde_json::Value::Object(icons))
}

// every installed epic game, as { appName, name, installLocation, launchUri }
#[tauri::command]
fn read_epic_games() -> Result<Vec<serde_json::Value>, String> {
    let launcher = launcher()?;
    Ok(launcher
        .library()
        .iter()
        .filter(|game| game.source == Source::Epic)
        .map(|game| {
            serde_json::json!({
                // epic's catalog item id: the one identifier every source agrees on
                "appName": game.app_id,
                "name": game.name,
                "installLocation": game.install_dir,
                "launchUri": game.launch_uri,
            })
        })
        .collect())
}

#[tauri::command]
async fn download_image(link: String, location: String) -> Result<(), String> {
    use std::process::Command;

    let mut command = if cfg!(target_os = "windows") {
        // the url / path are passed as environment variables, never spliced into the
        // script text, so a quote or `;` in the url cannot break out and run powershell.
        let mut cmd = Command::new("powershell");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "$ErrorActionPreference='Stop'; Invoke-WebRequest -UseBasicParsing -Uri $env:CLEAR_DL_URL -OutFile $env:CLEAR_DL_OUT",
        ]);
        cmd.env("CLEAR_DL_URL", &link);
        cmd.env("CLEAR_DL_OUT", &location);
        cmd
    } else {
        let mut cmd = Command::new("curl");
        cmd.args(["-L", "-s", "-o", &location, &link]);
        cmd
    };

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }

    let status = command
        .status() // <-- wait here
        .map_err(|e| e.to_string())?;

    if status.success() {
        Ok(())
    } else {
        Err("Download failed".into())
    }
}

#[tauri::command]
fn delete_asset(path: String) -> Result<(), String> {
    std::fs::remove_file(&path).map_err(|e| e.to_string())
}

// brings the main window back from the tray (or from being minimized)
fn reveal_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

// system tray: the app name as a disabled header and a simple quit item.
// left click brings the hidden window back, right click opens the menu
fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let handle = app.handle();
    let name = handle.package_info().name.clone();
    let title = MenuItem::with_id(handle, "title", name, false, None::<&str>)?;
    let quit = MenuItem::with_id(handle, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(handle, &[&title, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "quit" => {
                // the window-state plugin saves whether the window was visible
                // on exit; show it first so the next launch is not hidden
                reveal_main_window(app);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                reveal_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(handle)?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // opening the app again while it is hidden in the tray brings it back
            reveal_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            setup_tray(app)?;
            // always open the window on launch, even if the last exit happened
            // while it was hidden in the tray and the window state remembers that
            reveal_main_window(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            open_location,
            play_game,
            read_steam_ids,
            read_epic_games,
            read_system_programs,
            extract_program_icons,
            download_image,
            get_platform,
            delete_asset
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
