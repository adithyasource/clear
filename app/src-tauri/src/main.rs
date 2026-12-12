// prevents additional console window on windows in release, do not remove!!
#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

use std::env;
use std::process::Command;
use std::vec::Vec;

// hands a uri to the shell so the registered protocol handler gets it, spawn:
// through explorer.exe parses the argument as a path instead and ends up in documents
#[cfg(target_os = "windows")]
fn open_uri(location: &str) -> bool {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let to_wide = |value: &str| OsStr::new(value).encode_wide().chain(Some(0)).collect::<Vec<u16>>();

    let operation = to_wide("open");
    let file = to_wide(location);

    // ShellExecuteW returns a value larger than 32 when it succeeded
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            operation.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };

    result as isize > 32
}

#[tauri::command]
fn open_location(location: &str) {
    #[cfg(target_os = "windows")]
    {
        // launcher uris (steam / epic) go through the shell, files keep opening in explorer
        if location.contains("://") && open_uri(location) {
            return;
        }

        let _ = Command::new("explorer").arg(location).spawn();
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = Command::new("open").arg(location).spawn();
    }
}

#[tauri::command]
fn get_platform() -> &'static str {
    std::env::consts::OS
}

#[tauri::command]
fn read_steam_vdf() -> Result<Vec<u32>, String> {
    let mut ids = Vec::new();

    // the steam installation comes from the registry (InstallPath),
    // the game libraries come from its steamapps/libraryfolders.vdf
    let steam_dir = steamlocate::locate().map_err(|e| e.to_string())?;

    let libraries = steam_dir.libraries().map_err(|e| e.to_string())?;

    for library in libraries {
        // libraryfolders.vdf keeps entries for drives that are gone, unplugged or
        // moved, and steam itself just ignores those. reading their steamapps
        // folder fails with an io error, so skip the library instead of the whole read
        let Ok(library) = library else {
            continue;
        };

        // a single broken appmanifest shouldn't drop the rest of the library
        for app in library.apps() {
            let Ok(app) = app else {
                continue;
            };

            if !ids.contains(&app.app_id) {
                ids.push(app.app_id);
            }
        }
    }

    Ok(ids)
}

// the epic launcher (the new rust one) keeps its install state as an append only
// jsonl log next to its caches, pointed to by the registry
#[cfg(target_os = "windows")]
fn epic_data_dir() -> Option<std::path::PathBuf> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    if let Ok(key) = hkcu.open_subkey(r"Software\Epic Games\EpicGamesLauncher") {
        if let Ok(path) = key.get_value::<String, _>("AppDataPath") {
            if !path.is_empty() {
                return Some(std::path::PathBuf::from(path));
            }
        }
    }

    std::env::var_os("LOCALAPPDATA").map(|local| std::path::PathBuf::from(local).join("com.epicgames.eglv2"))
}

// folds the installations.jsonl event log down to the installs that exist right now,
// a deleted entry drops the installation and a later entry replaces the earlier one
#[cfg(target_os = "windows")]
fn epic_installations(data_dir: &std::path::Path) -> Vec<serde_json::Value> {
    let mut installations = std::collections::HashMap::new();

    let Ok(log) = std::fs::read_to_string(data_dir.join("installations.jsonl")) else {
        return Vec::new();
    };

    for line in log.lines() {
        let Ok(event) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };

        let Some(id) = event.get("installationId").and_then(|value| value.as_str()) else {
            continue;
        };

        if event.get("deleted").and_then(|value| value.as_bool()).unwrap_or(false) {
            installations.remove(id);
        } else {
            installations.insert(id.to_string(), event);
        }
    }

    installations.into_values().collect()
}

// item id -> display name, the install log itself only carries ids
#[cfg(target_os = "windows")]
fn epic_catalog_titles(data_dir: &std::path::Path) -> std::collections::HashMap<String, String> {
    let mut titles = std::collections::HashMap::new();

    let catalog_path = data_dir.join("cache").join("prod").join("catalog-cache.json");

    let Ok(text) = std::fs::read_to_string(catalog_path) else {
        return titles;
    };

    let Ok(catalog) = serde_json::from_str::<serde_json::Value>(&text) else {
        return titles;
    };

    let Some(items) = catalog.get("items").and_then(|value| value.as_object()) else {
        return titles;
    };

    for (item_id, entry) in items {
        let title = entry
            .get("item")
            .and_then(|item| item.get("title"))
            .and_then(|title| title.as_str());

        if let Some(title) = title {
            titles.insert(item_id.clone(), title.to_string());
        }
    }

    titles
}

// older launcher versions kept one .item manifest per game under programdata,
// still read for machines that were never migrated
#[cfg(target_os = "windows")]
fn read_epic_legacy_manifests() -> Vec<serde_json::Value> {
    let mut games = Vec::new();

    let manifests = std::env::var_os("ProgramData")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::PathBuf::from("C:\\ProgramData"))
        .join("Epic")
        .join("EpicGamesLauncher")
        .join("Data")
        .join("Manifests");

    let Ok(entries) = std::fs::read_dir(manifests) else {
        return games;
    };

    for entry in entries.flatten() {
        let path = entry.path();

        if path.extension().and_then(|extension| extension.to_str()) != Some("item") {
            continue;
        }

        let Ok(text) = std::fs::read_to_string(&path) else {
            continue;
        };

        let Ok(manifest) = serde_json::from_str::<serde_json::Value>(&text) else {
            continue;
        };

        // dlc, engine installs and tooling live in the same folder
        if !manifest.get("bIsApplication").and_then(|value| value.as_bool()).unwrap_or(false) {
            continue;
        }

        let field = |key: &str| {
            manifest
                .get(key)
                .and_then(|value| value.as_str())
                .unwrap_or_default()
                .to_string()
        };

        let app_name = field("AppName");
        let install_location = field("InstallLocation");

        if app_name.is_empty() || !std::path::Path::new(&install_location).is_dir() {
            continue;
        }

        let namespace = field("CatalogNamespace");
        let item_id = field("CatalogItemId");
        let display_name = field("DisplayName");
        let name = if display_name.is_empty() { app_name.clone() } else { display_name };

        let launch_uri = if namespace.is_empty() || item_id.is_empty() {
            format!("com.epicgames.launcher://apps/{app_name}?action=launch&silent=true")
        } else {
            format!(
                "com.epicgames.launcher://apps/{namespace}%3A{item_id}%3A{app_name}?action=launch&silent=true"
            )
        };

        games.push(serde_json::json!({
            "appName": app_name,
            "name": name,
            "installLocation": install_location,
            "launchUri": launch_uri,
        }));
    }

    games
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

#[tauri::command]
fn read_epic_games() -> Result<Vec<serde_json::Value>, String> {
    #[cfg(not(target_os = "windows"))]
    return Ok(Vec::new());

    #[cfg(target_os = "windows")]
    {
        let mut games = Vec::new();

        if let Some(data_dir) = epic_data_dir() {
            let titles = epic_catalog_titles(&data_dir);

            for installation in epic_installations(&data_dir) {
                let field = |key: &str| {
                    installation
                        .get(key)
                        .and_then(|value| value.as_str())
                        .unwrap_or_default()
                        .to_string()
                };

                // the log also keeps downloads that never finished
                if !installation
                    .get("complete")
                    .and_then(|value| value.as_bool())
                    .unwrap_or(false)
                {
                    continue;
                }

                let namespace = field("namespace");
                let item_id = field("itemId");
                let app_name = field("artifactId");
                let install_location = field("dir");

                if namespace.is_empty() || item_id.is_empty() || app_name.is_empty() {
                    continue;
                }

                if !std::path::Path::new(&install_location).is_dir() {
                    continue;
                }

                let name = titles.get(&item_id).cloned().unwrap_or_else(|| app_name.clone());

                games.push(serde_json::json!({
                    "appName": app_name,
                    "name": name,
                    "installLocation": install_location,
                    "launchUri": format!(
                        "com.epicgames.launcher://apps/{namespace}%3A{item_id}%3A{app_name}?action=launch&silent=true"
                    ),
                }));
            }
        }

        games.extend(read_epic_legacy_manifests());

        games.sort_by_key(|game| {
            game.get("name")
                .and_then(|value| value.as_str())
                .unwrap_or_default()
                .to_lowercase()
        });

        games.dedup_by(|game, other| game.get("launchUri") == other.get("launchUri"));

        Ok(games)
    }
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|_app, _args, _cwd| {}))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            open_location,
            read_steam_vdf,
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
