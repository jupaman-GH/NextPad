use std::path::PathBuf;

mod formatter;
mod git;
mod window_material;
mod workspace;

use nextpad_core::{
    AppPaths, Encoding, FileMetadata, RecoveryDoc, Session, Settings, TextDocument,
};
use tauri::{Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;

struct AppState {
    paths: AppPaths,
}

fn state_paths(state: &State<'_, AppState>) -> PathBuf {
    state.paths.root.clone()
}

#[tauri::command]
fn initial_files() -> Vec<String> {
    nextpad_core::extract_file_args_from_env()
}

#[tauri::command]
fn app_info(state: State<'_, AppState>) -> serde_json::Value {
    serde_json::json!({
        "configDir": state.paths.root.to_string_lossy(),
        "portable": state.paths.portable,
        "version": env!("CARGO_PKG_VERSION"),
    })
}

#[tauri::command]
fn load_settings(state: State<'_, AppState>) -> Result<Settings, String> {
    nextpad_core::load_settings(&state_paths(&state))
}

#[tauri::command]
fn save_settings(state: State<'_, AppState>, settings: Settings) -> Result<(), String> {
    nextpad_core::save_settings(&state_paths(&state), &settings)
}

#[tauri::command]
fn load_themes(state: State<'_, AppState>) -> Result<Vec<serde_json::Value>, String> {
    nextpad_core::load_themes(&state_paths(&state))
}

#[tauri::command]
fn save_theme(
    state: State<'_, AppState>,
    id: String,
    theme: serde_json::Value,
) -> Result<(), String> {
    nextpad_core::save_theme(&state_paths(&state), &id, &theme)
}

#[tauri::command]
fn delete_theme(state: State<'_, AppState>, id: String) -> Result<(), String> {
    nextpad_core::delete_theme(&state_paths(&state), &id)
}

#[tauri::command]
fn apply_window_material(
    window: tauri::WebviewWindow,
    material: String,
    dark: bool,
    maximized: bool,
) -> Result<(), String> {
    window_material::apply(&window, &material, dark, maximized)
}

#[tauri::command]
fn load_recent(state: State<'_, AppState>) -> Vec<String> {
    nextpad_core::load_recent(&state_paths(&state))
}

#[tauri::command]
fn add_recent(state: State<'_, AppState>, path: String) -> Result<Vec<String>, String> {
    let max = nextpad_core::load_settings(&state_paths(&state))
        .map(|settings| settings.max_recent)
        .unwrap_or(10);
    nextpad_core::add_recent(&state_paths(&state), &path, max)
}

#[tauri::command]
fn remove_recent(state: State<'_, AppState>, path: String) -> Result<Vec<String>, String> {
    nextpad_core::remove_recent(&state_paths(&state), &path)
}

#[tauri::command]
fn clear_recent(state: State<'_, AppState>) -> Result<(), String> {
    nextpad_core::clear_recent(&state_paths(&state))
}

#[tauri::command]
fn load_session(state: State<'_, AppState>) -> Result<Option<Session>, String> {
    nextpad_core::load_session(&state_paths(&state))
}

#[tauri::command]
fn save_session(state: State<'_, AppState>, session: Session) -> Result<(), String> {
    nextpad_core::save_session(&state_paths(&state), &session)
}

#[tauri::command]
fn clear_session(state: State<'_, AppState>) -> Result<(), String> {
    nextpad_core::clear_session(&state_paths(&state))
}

#[tauri::command]
fn write_recovery(state: State<'_, AppState>, doc: RecoveryDoc) -> Result<(), String> {
    nextpad_core::write_recovery(&state_paths(&state), &doc)
}

#[tauri::command]
fn list_recovery(state: State<'_, AppState>) -> Result<Vec<RecoveryDoc>, String> {
    nextpad_core::list_recovery(&state_paths(&state))
}

#[tauri::command]
fn clear_recovery(state: State<'_, AppState>, id: String) -> Result<(), String> {
    nextpad_core::clear_recovery(&state_paths(&state), &id)
}

#[tauri::command]
fn clear_all_recovery(state: State<'_, AppState>) -> Result<(), String> {
    nextpad_core::clear_all_recovery(&state_paths(&state))
}

#[tauri::command]
fn load_macros(state: State<'_, AppState>) -> Vec<serde_json::Value> {
    nextpad_core::load_macros(&state_paths(&state))
}

#[tauri::command]
fn save_macros(state: State<'_, AppState>, macros: Vec<serde_json::Value>) -> Result<(), String> {
    nextpad_core::save_macros(&state_paths(&state), &macros)
}

#[tauri::command]
fn editorconfig_for(path: String) -> nextpad_core::EditorConfigProps {
    nextpad_core::resolve_editorconfig(&PathBuf::from(path))
}

#[tauri::command]
async fn detect_formatter(name: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || formatter::detect_executable(&name))
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn run_formatter(
    request: formatter::FormatterRequest,
) -> Result<formatter::FormatterResponse, String> {
    tauri::async_runtime::spawn_blocking(move || formatter::run(request))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn git_status(folder: String) -> Result<git::GitStatus, String> {
    let folder = PathBuf::from(folder);
    tauri::async_runtime::spawn_blocking(move || git::status(&folder))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn git_head_text(path: String) -> Result<Option<String>, String> {
    let path = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || git::head_text(&path))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn file_metadata(path: String) -> Result<FileMetadata, String> {
    let path = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || nextpad_core::file_metadata(&path))
        .await
        .map_err(|error| error.to_string())
}

async fn pick_open_path(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("Abrir archivo")
            .add_filter("Archivos de texto", &["txt"])
            .add_filter("Todos los archivos", &["*"])
            .blocking_pick_file()
    })
    .await
    .map_err(|error| error.to_string())?;
    match picked {
        Some(file) => file
            .into_path()
            .map(|path| Some(path.to_string_lossy().into_owned()))
            .map_err(|error| error.to_string()),
        None => Ok(None),
    }
}

async fn pick_save_path(
    app: tauri::AppHandle,
    suggested_name: Option<String>,
    filter_name: Option<String>,
    extensions: Option<Vec<String>>,
) -> Result<Option<String>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = app.dialog().file().set_title("Guardar archivo");
        if let Some(extensions) = extensions {
            let list: Vec<&str> = extensions
                .iter()
                .map(|ext| ext.trim().trim_start_matches('.'))
                .filter(|ext| !ext.is_empty())
                .collect();
            if !list.is_empty() {
                let name = filter_name
                    .filter(|value| !value.trim().is_empty())
                    .unwrap_or_else(|| "Archivo".to_string());
                builder = builder.add_filter(name, &list);
            }
        }
        builder = builder.add_filter("Todos los archivos", &["*"]);
        if let Some(name) = suggested_name.filter(|value| !value.trim().is_empty()) {
            builder = builder.set_file_name(name);
        }
        builder.blocking_save_file()
    })
    .await
    .map_err(|error| error.to_string())?;
    match picked {
        Some(file) => file
            .into_path()
            .map(|path| Some(path.to_string_lossy().into_owned()))
            .map_err(|error| error.to_string()),
        None => Ok(None),
    }
}

#[tauri::command]
async fn pick_open_file(app: tauri::AppHandle) -> Result<Option<String>, String> {
    pick_open_path(app).await
}

#[tauri::command]
async fn pick_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("Abrir carpeta")
            .blocking_pick_folder()
    })
    .await
    .map_err(|error| error.to_string())?;
    match picked {
        Some(folder) => folder
            .into_path()
            .map(|path| Some(path.to_string_lossy().into_owned()))
            .map_err(|error| error.to_string()),
        None => Ok(None),
    }
}

#[tauri::command]
async fn workspace_tree(path: String) -> Result<Vec<workspace::FolderNode>, String> {
    let root = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || workspace::scan_folder(&root))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn workspace_files(path: String) -> Result<Vec<String>, String> {
    let root = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || workspace::list_files(&root))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn search_folder(
    path: String,
    query: String,
    options: workspace::SearchOptions,
) -> Result<Vec<workspace::SearchHit>, String> {
    let root = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || workspace::search_folder(&root, &query, &options))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn replace_folder(
    path: String,
    query: String,
    replacement: String,
    options: workspace::SearchOptions,
) -> Result<workspace::ReplaceSummary, String> {
    let root = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || {
        workspace::replace_folder(&root, &query, &replacement, &options)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn pick_save_file(
    app: tauri::AppHandle,
    suggested_name: Option<String>,
    filter_name: Option<String>,
    extensions: Option<Vec<String>>,
) -> Result<Option<String>, String> {
    pick_save_path(app, suggested_name, filter_name, extensions).await
}

#[tauri::command]
async fn read_text_file(path: String) -> Result<TextDocument, String> {
    let path = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || nextpad_core::read_text_file(&path))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn write_text_file(
    path: String,
    text: String,
    encoding: String,
    eol: String,
    bom: bool,
) -> Result<TextDocument, String> {
    let encoding = Encoding::from_str(&encoding)?;
    let path = PathBuf::from(path);
    tauri::async_runtime::spawn_blocking(move || {
        nextpad_core::write_text_file(&path, &text, encoding, &eol, bom)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[derive(serde::Serialize)]
struct UpdateInfo {
    version: String,
    #[serde(rename = "currentVersion")]
    current_version: String,
    notes: Option<String>,
}

#[tauri::command]
async fn check_update(app: tauri::AppHandle) -> Result<Option<UpdateInfo>, String> {
    let updater = app.updater().map_err(|error| error.to_string())?;
    let update = updater.check().await.map_err(|error| error.to_string())?;
    Ok(update.map(|update| UpdateInfo {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        notes: update.body.clone(),
    }))
}

#[tauri::command]
async fn install_update(app: tauri::AppHandle) -> Result<(), String> {
    let updater = app.updater().map_err(|error| error.to_string())?;
    let update = updater
        .check()
        .await
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "No hay actualizaciones disponibles.".to_string())?;
    let handle = app.clone();
    let mut downloaded: u64 = 0;
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                let percent = total
                    .filter(|value| *value > 0)
                    .map(|value| ((downloaded as f64 / value as f64) * 100.0).round().min(100.0) as u32);
                let _ = handle.emit(
                    "update-progress",
                    serde_json::json!({
                        "downloaded": downloaded,
                        "total": total,
                        "percent": percent,
                    }),
                );
            },
            || {},
        )
        .await
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn forward_files(app: &tauri::AppHandle, files: Vec<String>) {
    if files.is_empty() {
        return;
    }
    focus_main_window(app);
    let _ = app.emit("open-files", files);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            let files = nextpad_core::extract_file_args(args.iter().skip(1));
            println!("NEXTPAD_SECOND_INSTANCE files={files:?}");
            if files.is_empty() {
                focus_main_window(app);
            } else {
                forward_files(app, files);
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            initial_files,
            app_info,
            load_settings,
            save_settings,
            load_themes,
            save_theme,
            delete_theme,
            apply_window_material,
            load_recent,
            add_recent,
            remove_recent,
            clear_recent,
            load_session,
            save_session,
            clear_session,
            write_recovery,
            list_recovery,
            clear_recovery,
            clear_all_recovery,
            load_macros,
            save_macros,
            editorconfig_for,
            detect_formatter,
            run_formatter,
            git_status,
            git_head_text,
            file_metadata,
            pick_open_file,
            pick_folder,
            workspace_tree,
            workspace_files,
            search_folder,
            replace_folder,
            pick_save_file,
            read_text_file,
            write_text_file,
            check_update,
            install_update
        ])
        .setup(|app| {
            let exe_dir = std::env::current_exe()
                .ok()
                .and_then(|path| path.parent().map(|value| value.to_path_buf()))
                .unwrap_or_else(|| PathBuf::from("."));
            let app_data = std::env::var_os("APPDATA").map(PathBuf::from);
            let paths = AppPaths::resolve(&exe_dir, app_data.as_deref()).unwrap_or_else(|_| AppPaths {
                root: exe_dir.join("NextPadData"),
                portable: true,
            });
            app.manage(AppState { paths });
            focus_main_window(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error al ejecutar NextPad");
}
