//! Ajustes, archivos recientes, sesión y recuperación de documentos sin guardar.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::Encoding;

static CONFIG_TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

fn write_json_atomic(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(value)
        .map_err(|error| format!("No se pudo serializar el JSON: {error}"))?;
    let parent = path
        .parent()
        .filter(|value| !value.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    if !parent.exists() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("No se pudo crear la carpeta de datos: {error}"))?;
    }
    let file_name = path
        .file_name()
        .ok_or_else(|| "La ruta no tiene nombre de archivo.".to_string())?
        .to_string_lossy();
    let counter = CONFIG_TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let temp_path = parent.join(format!(
        ".{file_name}.{}.{}.nextpad-tmp",
        std::process::id(),
        counter
    ));
    fs::write(&temp_path, &bytes).map_err(|error| {
        let _ = fs::remove_file(&temp_path);
        format!("No se pudo escribir el archivo temporal: {error}")
    })?;
    if let Err(error) = fs::rename(&temp_path, path) {
        let _ = fs::remove_file(&temp_path);
        return Err(format!("No se pudo reemplazar el archivo: {error}"));
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Rutas de la aplicación y modo portátil
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPaths {
    pub root: PathBuf,
    pub portable: bool,
}

impl AppPaths {
    /// Si existe `nextpad.portable` junto al ejecutable, los datos van a
    /// `NextPadData` en esa carpeta. Si no, a `%APPDATA%/NextPad`.
    pub fn resolve(exe_dir: &Path, app_data_dir: Option<&Path>) -> Result<Self, String> {
        if exe_dir.join("nextpad.portable").is_file() {
            return Ok(AppPaths {
                root: exe_dir.join("NextPadData"),
                portable: true,
            });
        }
        let base = app_data_dir.ok_or_else(|| {
            "No se encontró la carpeta de datos de usuario (APPDATA).".to_string()
        })?;
        Ok(AppPaths {
            root: base.join("NextPad"),
            portable: false,
        })
    }
}

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Snippet {
    /// Nombre visible del snippet.
    pub name: String,
    /// Palabra que se escribe y se expande con Tab.
    pub trigger: String,
    /// Texto que se inserta; admite `${cursor}`, `${date}`, `${time}` y `${datetime}`.
    pub body: String,
}

impl Default for Snippet {
    fn default() -> Self {
        Snippet {
            name: String::new(),
            trigger: String::new(),
            body: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// `system`, `light` o `dark` (ajuste antiguo de tema).
    pub theme: String,
    /// Id del tema activo: `system`, `light`, `dark`, `contrast` o uno guardado.
    pub theme_id: String,
    pub editor_font: String,
    pub editor_font_size: u32,
    pub word_wrap: bool,
    pub show_status_bar: bool,
    pub show_whitespace: bool,
    pub indent_guides: bool,
    pub tab_size: u32,
    pub restore_session: bool,
    pub max_recent: usize,
    /// Ancho del panel lateral en píxeles.
    pub sidebar_width: u32,
    /// Panel lateral visible al iniciar.
    pub show_sidebar: bool,
    /// Panel lateral desplegado (la barra de iconos se ve siempre que `show_sidebar` esté activo).
    pub side_panel_open: bool,
    /// Idioma de la interfaz: `es` (español) o `en` (inglés).
    pub language: String,
    /// Carpeta de trabajo abierta en el explorador.
    pub workspace: String,
    /// Minimapa visible en el editor.
    pub minimap: bool,
    /// Barra de migas visible sobre el editor.
    pub breadcrumb: bool,
    /// Cierre automático de paréntesis, corchetes y comillas.
    pub auto_close_pairs: bool,
    /// Formatear el documento al guardar.
    pub format_on_save: bool,
    /// Formatear el documento al abrir.
    pub format_on_open: bool,
    /// Reconocer lenguajes automáticamente en texto plano (al abrir, pegar y guardar).
    pub auto_detect_language: bool,
    /// Tamaño máximo en KB para el reconocimiento automático de lenguajes.
    pub auto_detect_max_kb: u32,
    /// Guardar automáticamente los documentos con cambios.
    pub autosave: bool,
    /// Intervalo de autoguardado en milisegundos.
    pub autosave_delay_ms: u32,
    /// Aplicar `.editorconfig` y detectar indentación al abrir.
    pub editor_config: bool,
    /// Corrector ortográfico nativo en texto plano y Markdown.
    pub spellcheck: bool,
    /// Rutas manuales de formateadores por identificador (`rustfmt`, `prettier`…).
    pub formatter_paths: std::collections::BTreeMap<String, String>,
    /// Snippets personales que se expanden con Tab.
    pub snippets: Vec<Snippet>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            theme: "system".to_string(),
            theme_id: "system".to_string(),
            editor_font: "Cascadia Mono".to_string(),
            editor_font_size: 14,
            word_wrap: false,
            show_status_bar: true,
            show_whitespace: false,
            indent_guides: true,
            tab_size: 4,
            restore_session: true,
            max_recent: 10,
            sidebar_width: 280,
            show_sidebar: true,
            side_panel_open: true,
            language: "es".to_string(),
            workspace: String::new(),
            minimap: false,
            breadcrumb: true,
            auto_close_pairs: true,
            format_on_save: false,
            format_on_open: false,
            auto_detect_language: true,
            auto_detect_max_kb: 256,
            autosave: false,
            autosave_delay_ms: 30_000,
            editor_config: true,
            spellcheck: false,
            formatter_paths: std::collections::BTreeMap::new(),
            snippets: Vec::new(),
        }
    }
}

impl Settings {
    fn sanitized(mut self) -> Self {
        if !matches!(self.theme.as_str(), "system" | "light" | "dark") {
            self.theme = "system".to_string();
        }
        if self.editor_font.trim().is_empty() {
            self.editor_font = "Cascadia Mono".to_string();
        }
        self.theme_id = sanitize_theme_id(&self.theme_id, &self.theme);
        self.language = if self.language.trim().eq_ignore_ascii_case("en") {
            "en".to_string()
        } else {
            "es".to_string()
        };
        self.editor_font_size = self.editor_font_size.clamp(8, 48);
        self.tab_size = self.tab_size.clamp(1, 16);
        self.max_recent = self.max_recent.clamp(1, 50);
        self.sidebar_width = self.sidebar_width.clamp(160, 640);
        if self.workspace.len() > 1024 {
            self.workspace.clear();
        }
        self.autosave_delay_ms = self.autosave_delay_ms.clamp(1_000, 3_600_000);
        self.auto_detect_max_kb = self.auto_detect_max_kb.clamp(16, 16_384);
        self.formatter_paths = self
            .formatter_paths
            .into_iter()
            .filter_map(|(id, path)| {
                let id = id.trim().to_string();
                let path = path.trim().to_string();
                if id.is_empty()
                    || id.len() > 40
                    || !id
                        .chars()
                        .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
                    || path.is_empty()
                    || path.len() > 1024
                {
                    return None;
                }
                Some((id, path))
            })
            .take(32)
            .collect();
        let mut seen = std::collections::BTreeSet::new();
        self.snippets = self
            .snippets
            .into_iter()
            .filter_map(|snippet| {
                let trigger = snippet.trigger.trim().to_string();
                let body = snippet.body.chars().take(4000).collect::<String>();
                if trigger.is_empty()
                    || trigger.len() > 30
                    || !trigger
                        .chars()
                        .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
                    || body.is_empty()
                    || !seen.insert(trigger.to_ascii_lowercase())
                {
                    return None;
                }
                let name = snippet.name.trim().to_string();
                Some(Snippet {
                    name: if name.is_empty() {
                        trigger.clone()
                    } else {
                        name.chars().take(60).collect()
                    },
                    trigger,
                    body,
                })
            })
            .take(100)
            .collect();
        self
    }
}

fn sanitize_theme_id(theme_id: &str, legacy_theme: &str) -> String {
    let value = theme_id.trim();
    if value.is_empty() {
        return match legacy_theme {
            "light" | "dark" => legacy_theme.to_string(),
            _ => "system".to_string(),
        };
    }
    if value.len() > 64
        || !value
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
    {
        return "system".to_string();
    }
    value.to_string()
}

fn settings_path(root: &Path) -> PathBuf {
    root.join("settings.json")
}

pub fn load_settings(root: &Path) -> Result<Settings, String> {
    let path = settings_path(root);
    if !path.exists() {
        // Primera ejecución: el instalador puede dejar el idioma elegido.
        let mut settings = Settings::default();
        if let Ok(text) = fs::read_to_string(root.join("installer-language.txt")) {
            settings.language = text.trim().to_string();
        }
        return Ok(settings.sanitized());
    }
    let text = fs::read_to_string(&path)
        .map_err(|error| format!("No se pudieron leer los ajustes: {error}"))?;
    let settings: Settings = serde_json::from_str(&text)
        .map_err(|error| format!("Los ajustes tienen un formato inválido: {error}"))?;
    Ok(settings.sanitized())
}

pub fn save_settings(root: &Path, settings: &Settings) -> Result<(), String> {
    let settings = settings.clone().sanitized();
    write_json_atomic(&settings_path(root), &settings)
}

// ---------------------------------------------------------------------------
// Archivos recientes
// ---------------------------------------------------------------------------

fn recent_path(root: &Path) -> PathBuf {
    root.join("recent.json")
}

pub fn load_recent(root: &Path) -> Vec<String> {
    let Ok(text) = fs::read_to_string(recent_path(root)) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<String>>(&text).unwrap_or_default()
}

pub fn save_recent(root: &Path, list: &[String]) -> Result<(), String> {
    write_json_atomic(&recent_path(root), &list.to_vec())
}

fn same_path(a: &str, b: &str) -> bool {
    a.eq_ignore_ascii_case(b)
}

pub fn add_recent(root: &Path, path: &str, max: usize) -> Result<Vec<String>, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Ok(load_recent(root));
    }
    let mut list: Vec<String> = load_recent(root)
        .into_iter()
        .filter(|item| !same_path(item, trimmed))
        .collect();
    list.insert(0, trimmed.to_string());
    list.truncate(max.clamp(1, 50));
    save_recent(root, &list)?;
    Ok(list)
}

pub fn remove_recent(root: &Path, path: &str) -> Result<Vec<String>, String> {
    let list: Vec<String> = load_recent(root)
        .into_iter()
        .filter(|item| !same_path(item, path))
        .collect();
    save_recent(root, &list)?;
    Ok(list)
}

pub fn clear_recent(root: &Path) -> Result<(), String> {
    save_recent(root, &[])
}

// ---------------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Cursor {
    pub line: u32,
    pub column: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionTab {
    pub path: String,
    #[serde(default)]
    pub cursor: Cursor,
    #[serde(default)]
    pub pinned: bool,
    /// Líneas con marcador (1 = primera línea).
    #[serde(default)]
    pub bookmarks: Vec<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SplitState {
    pub direction: String,
    #[serde(default)]
    pub secondary_tab: Option<usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Session {
    pub tabs: Vec<SessionTab>,
    pub active: usize,
    pub split: Option<SplitState>,
}

fn session_path(root: &Path) -> PathBuf {
    root.join("session.json")
}

pub fn load_session(root: &Path) -> Result<Option<Session>, String> {
    let path = session_path(root);
    if !path.exists() {
        return Ok(None);
    }
    let text = fs::read_to_string(&path)
        .map_err(|error| format!("No se pudo leer la sesión: {error}"))?;
    let session: Session = serde_json::from_str(&text)
        .map_err(|error| format!("La sesión tiene un formato inválido: {error}"))?;
    Ok(Some(session))
}

pub fn save_session(root: &Path, session: &Session) -> Result<(), String> {
    write_json_atomic(&session_path(root), session)
}

pub fn clear_session(root: &Path) -> Result<(), String> {
    let path = session_path(root);
    if path.exists() {
        fs::remove_file(&path).map_err(|error| format!("No se pudo borrar la sesión: {error}"))?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Temas personalizados
// ---------------------------------------------------------------------------

fn themes_dir(root: &Path) -> PathBuf {
    root.join("themes")
}

fn theme_path(root: &Path, id: &str) -> Result<PathBuf, String> {
    validate_id(id)?;
    if matches!(id, "system" | "light" | "dark" | "contrast") {
        return Err("No se puede sobrescribir un tema integrado.".into());
    }
    Ok(themes_dir(root).join(format!("{id}.json")))
}

pub fn load_themes(root: &Path) -> Result<Vec<serde_json::Value>, String> {
    let dir = themes_dir(root);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut themes = Vec::new();
    let entries =
        fs::read_dir(&dir).map_err(|error| format!("No se pudo leer la carpeta de temas: {error}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) != Some("json") {
            continue;
        }
        let Ok(text) = fs::read_to_string(&path) else {
            continue;
        };
        if let Ok(theme) = serde_json::from_str::<serde_json::Value>(&text) {
            themes.push(theme);
        }
    }
    themes.sort_by(|a, b| {
        let name_a = a.get("name").and_then(|value| value.as_str()).unwrap_or("");
        let name_b = b.get("name").and_then(|value| value.as_str()).unwrap_or("");
        name_a.cmp(name_b)
    });
    Ok(themes)
}

pub fn save_theme(root: &Path, id: &str, theme: &serde_json::Value) -> Result<(), String> {
    let path = theme_path(root, id)?;
    write_json_atomic(&path, theme)
}

pub fn delete_theme(root: &Path, id: &str) -> Result<(), String> {
    let path = theme_path(root, id)?;
    if path.exists() {
        fs::remove_file(&path)
            .map_err(|error| format!("No se pudo borrar el tema: {error}"))?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Macros
// ---------------------------------------------------------------------------

fn macros_path(root: &Path) -> PathBuf {
    root.join("macros.json")
}

/// Lista de macros guardadas en `macros.json`. Si el archivo no existe o está
/// dañado, devuelve una lista vacía.
pub fn load_macros(root: &Path) -> Vec<serde_json::Value> {
    let Ok(text) = fs::read_to_string(macros_path(root)) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<serde_json::Value>>(&text).unwrap_or_default()
}

pub fn save_macros(root: &Path, macros: &[serde_json::Value]) -> Result<(), String> {
    let list: Vec<serde_json::Value> = macros.iter().take(200).cloned().collect();
    write_json_atomic(&macros_path(root), &list)
}

// ---------------------------------------------------------------------------
// Recuperación de documentos sin guardar
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryDoc {
    pub id: String,
    pub original_path: Option<String>,
    pub text: String,
    pub encoding: Encoding,
    pub eol: String,
    pub bom: bool,
    #[serde(default)]
    pub cursor: Cursor,
    #[serde(default)]
    pub saved_at_ms: u64,
}

pub fn backups_dir(root: &Path) -> PathBuf {
    root.join("backups")
}

fn validate_id(id: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 64 {
        return Err("Identificador de recuperación inválido.".into());
    }
    if !id
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
    {
        return Err("Identificador de recuperación inválido.".into());
    }
    Ok(())
}

fn recovery_path(root: &Path, id: &str) -> Result<PathBuf, String> {
    validate_id(id)?;
    Ok(backups_dir(root).join(format!("{id}.json")))
}

pub fn write_recovery(root: &Path, doc: &RecoveryDoc) -> Result<(), String> {
    let path = recovery_path(root, &doc.id)?;
    let mut stored = doc.clone();
    stored.saved_at_ms = now_ms();
    write_json_atomic(&path, &stored)
}

pub fn list_recovery(root: &Path) -> Result<Vec<RecoveryDoc>, String> {
    let dir = backups_dir(root);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut docs: Vec<RecoveryDoc> = Vec::new();
    let entries =
        fs::read_dir(&dir).map_err(|error| format!("No se pudo leer la carpeta de respaldos: {error}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) != Some("json") {
            continue;
        }
        let Ok(text) = fs::read_to_string(&path) else {
            continue;
        };
        if let Ok(doc) = serde_json::from_str::<RecoveryDoc>(&text) {
            docs.push(doc);
        }
    }
    docs.sort_by(|a, b| b.saved_at_ms.cmp(&a.saved_at_ms));
    Ok(docs)
}

pub fn clear_recovery(root: &Path, id: &str) -> Result<(), String> {
    let path = recovery_path(root, id)?;
    if path.exists() {
        fs::remove_file(&path)
            .map_err(|error| format!("No se pudo borrar el respaldo: {error}"))?;
    }
    Ok(())
}

pub fn clear_all_recovery(root: &Path) -> Result<(), String> {
    let dir = backups_dir(root);
    if !dir.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(&dir)
        .map_err(|error| format!("No se pudo leer la carpeta de respaldos: {error}"))?
        .flatten()
    {
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) == Some("json") {
            let _ = fs::remove_file(path);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "nextpad-config-{}-{}-{}",
            name,
            std::process::id(),
            CONFIG_TEMP_COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("crear carpeta temporal");
        dir
    }

    #[test]
    fn portable_paths_follow_marker_file() {
        let dir = temp_dir("portable");
        let exe_dir = dir.join("app");
        let appdata = dir.join("appdata");
        fs::create_dir_all(&exe_dir).unwrap();
        fs::create_dir_all(&appdata).unwrap();

        let normal = AppPaths::resolve(&exe_dir, Some(&appdata)).unwrap();
        assert!(!normal.portable);
        assert_eq!(normal.root, appdata.join("NextPad"));

        fs::write(exe_dir.join("nextpad.portable"), b"").unwrap();
        let portable = AppPaths::resolve(&exe_dir, Some(&appdata)).unwrap();
        assert!(portable.portable);
        assert_eq!(portable.root, exe_dir.join("NextPadData"));

        assert!(AppPaths::resolve(&exe_dir.join("otro"), None).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn custom_themes_round_trip_and_validate() {
        let dir = temp_dir("themes");
        assert!(load_themes(&dir).unwrap().is_empty());
        let theme = serde_json::json!({ "id": "mi-tema", "name": "Mi tema", "base": "dark" });
        save_theme(&dir, "mi-tema", &theme).unwrap();
        let listed = load_themes(&dir).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0]["name"], "Mi tema");
        assert!(save_theme(&dir, "dark", &theme).is_err());
        assert!(save_theme(&dir, "../malo", &theme).is_err());
        delete_theme(&dir, "mi-tema").unwrap();
        assert!(load_themes(&dir).unwrap().is_empty());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn settings_defaults_round_trip_and_sanitize() {
        let dir = temp_dir("settings");
        assert_eq!(load_settings(&dir).unwrap(), Settings::default());

        let mut settings = Settings::default();
        settings.theme = "dark".into();
        settings.editor_font_size = 18;
        settings.word_wrap = true;
        settings.show_status_bar = false;
        settings.tab_size = 2;
        settings.restore_session = false;
        settings.sidebar_width = 320;
        settings.workspace = "C:/proyecto".into();
        settings.minimap = true;
        settings.auto_close_pairs = false;
        settings.format_on_save = true;
        settings.format_on_open = true;
        // spellcheck ya se activa más arriba.
        settings.autosave = true;
        settings.autosave_delay_ms = 5_000;
        settings.editor_config = false;
        settings.spellcheck = true;
        settings.formatter_paths.insert("rustfmt".into(), "C:/tools/rustfmt.exe".into());
        settings.snippets.push(Snippet {
            name: "Fecha".into(),
            trigger: "fecha".into(),
            body: "${date}".into(),
        });
        save_settings(&dir, &settings).unwrap();
        assert_eq!(load_settings(&dir).unwrap(), settings);

        fs::write(
            settings_path(&dir),
            r#"{"theme":"neon","editorFont":"","editorFontSize":999,"tabSize":0,"maxRecent":0,"sidebarWidth":9999}"#,
        )
        .unwrap();
        let sanitized = load_settings(&dir).unwrap();
        assert_eq!(sanitized.theme, "system");
        assert_eq!(sanitized.editor_font, "Cascadia Mono");
        assert_eq!(sanitized.editor_font_size, 48);
        assert_eq!(sanitized.tab_size, 1);
        assert_eq!(sanitized.max_recent, 1);
        assert_eq!(sanitized.theme_id, "system");
        assert_eq!(sanitized.sidebar_width, 640);
        assert_eq!(sanitized.auto_close_pairs, true);
        assert_eq!(sanitized.autosave_delay_ms, 30_000);
        assert_eq!(sanitized.editor_config, true);
        assert_eq!(sanitized.spellcheck, false);
        assert_eq!(sanitized.format_on_save, false);
        assert_eq!(sanitized.auto_detect_language, true);
        assert_eq!(sanitized.auto_detect_max_kb, 256);
        assert!(sanitized.snippets.is_empty());

        // Los snippets se sanean: disparador válido, sin duplicados y con nombre.
        let mut with_snippets = Settings::default();
        with_snippets.snippets = vec![
            Snippet { name: "".into(), trigger: "  fecha ".into(), body: "${date}".into() },
            Snippet { name: "Repetido".into(), trigger: "FECHA".into(), body: "x".into() },
            Snippet { name: "Malo".into(), trigger: "mal disparador".into(), body: "x".into() },
            Snippet { name: "Vacío".into(), trigger: "vac".into(), body: "".into() },
        ];
        let clean_snippets = with_snippets.sanitized().snippets;
        assert_eq!(clean_snippets.len(), 1);
        assert_eq!(clean_snippets[0].name, "fecha");
        assert_eq!(clean_snippets[0].trigger, "fecha");

        // Intervalo y rutas de formateadores se sanean.
        let mut tricky = Settings::default();
        tricky.autosave_delay_ms = 10;
        tricky.formatter_paths.insert("rustfmt".into(), "  /usr/bin/rustfmt  ".into());
        tricky.formatter_paths.insert("mal id".into(), "C:/x.exe".into());
        tricky.formatter_paths.insert("vacio".into(), "   ".into());
        let clean = tricky.sanitized();
        assert_eq!(clean.autosave_delay_ms, 1_000);
        assert_eq!(clean.formatter_paths.len(), 1);
        assert_eq!(clean.formatter_paths["rustfmt"], "/usr/bin/rustfmt");
        let mut slow = Settings::default();
        slow.autosave_delay_ms = 99_999_999;
        assert_eq!(slow.sanitized().autosave_delay_ms, 3_600_000);

        let mut legacy = Settings::default();
        legacy.theme = "dark".into();
        legacy.theme_id = String::new();
        assert_eq!(legacy.sanitized().theme_id, "dark");
        let mut bad = Settings::default();
        bad.theme_id = "../malo".into();
        assert_eq!(bad.sanitized().theme_id, "system");

        fs::write(settings_path(&dir), "no es json").unwrap();
        assert!(load_settings(&dir).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn recent_files_keep_order_dedupe_and_limit() {
        let dir = temp_dir("recent");
        assert!(load_recent(&dir).is_empty());
        add_recent(&dir, "C:/a.txt", 3).unwrap();
        add_recent(&dir, "C:/b.txt", 3).unwrap();
        add_recent(&dir, "C:/c.txt", 3).unwrap();
        add_recent(&dir, "c:/a.txt", 3).unwrap();
        assert_eq!(load_recent(&dir), vec!["c:/a.txt", "C:/c.txt", "C:/b.txt"]);
        add_recent(&dir, "C:/d.txt", 3).unwrap();
        assert_eq!(load_recent(&dir), vec!["C:/d.txt", "c:/a.txt", "C:/c.txt"]);

        let list = remove_recent(&dir, "C:/A.TXT").unwrap();
        assert_eq!(list, vec!["C:/d.txt", "C:/c.txt"]);
        clear_recent(&dir).unwrap();
        assert!(load_recent(&dir).is_empty());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn session_round_trip_and_clear() {
        let dir = temp_dir("session");
        assert!(load_session(&dir).unwrap().is_none());

        let session = Session {
            tabs: vec![
                SessionTab {
                    path: "C:/uno.txt".into(),
                    cursor: Cursor { line: 3, column: 7 },
                    pinned: true,
                    bookmarks: vec![1, 3],
                },
                SessionTab {
                    path: "C:/dos.txt".into(),
                    cursor: Cursor { line: 1, column: 1 },
                    pinned: false,
                    bookmarks: Vec::new(),
                },
            ],
            active: 1,
            split: Some(SplitState {
                direction: "vertical".into(),
                secondary_tab: None,
            }),
        };
        save_session(&dir, &session).unwrap();
        assert_eq!(load_session(&dir).unwrap(), Some(session));

        clear_session(&dir).unwrap();
        assert!(load_session(&dir).unwrap().is_none());

        fs::write(session_path(&dir), "{ roto").unwrap();
        assert!(load_session(&dir).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn macros_round_trip_and_tolerate_corrupt_file() {
        let dir = temp_dir("macros");
        assert!(load_macros(&dir).is_empty());
        let macros = vec![
            serde_json::json!({
                "id": "m1",
                "name": "Arreglar espacios",
                "steps": [{ "from": 0, "to": 2, "insert": "x" }],
            }),
            serde_json::json!({
                "id": "m2",
                "name": "Dos pasos",
                "steps": [],
            }),
        ];
        save_macros(&dir, &macros).unwrap();
        let loaded = load_macros(&dir);
        assert_eq!(loaded.len(), 2);
        assert_eq!(loaded[0]["name"], "Arreglar espacios");
        assert_eq!(loaded[0]["steps"][0]["insert"], "x");
        fs::write(macros_path(&dir), "{ roto").unwrap();
        assert!(load_macros(&dir).is_empty());
        save_macros(&dir, &[]).unwrap();
        assert!(load_macros(&dir).is_empty());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn recovery_writes_lists_and_clears() {
        let dir = temp_dir("recovery");
        assert!(list_recovery(&dir).unwrap().is_empty());

        let doc = RecoveryDoc {
            id: "doc-1".into(),
            original_path: Some("C:/nota.txt".into()),
            text: "sin guardar\n".into(),
            encoding: Encoding::Utf8,
            eol: "\r\n".into(),
            bom: false,
            cursor: Cursor { line: 2, column: 1 },
            saved_at_ms: 0,
        };
        write_recovery(&dir, &doc).unwrap();
        let listed = list_recovery(&dir).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].text, "sin guardar\n");
        assert_eq!(listed[0].original_path.as_deref(), Some("C:/nota.txt"));
        assert!(listed[0].saved_at_ms > 0, "la fecha se asigna al guardar");

        assert!(write_recovery(
            &dir,
            &RecoveryDoc { id: "../malo".into(), ..doc.clone() }
        )
        .is_err());

        clear_recovery(&dir, "doc-1").unwrap();
        assert!(list_recovery(&dir).unwrap().is_empty());

        write_recovery(&dir, &doc).unwrap();
        write_recovery(&dir, &RecoveryDoc { id: "doc-2".into(), ..doc }).unwrap();
        clear_all_recovery(&dir).unwrap();
        assert!(list_recovery(&dir).unwrap().is_empty());
        let _ = fs::remove_dir_all(&dir);
    }
}
