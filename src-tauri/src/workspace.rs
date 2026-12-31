//! Explorador de carpeta, índice de archivos y búsqueda/reemplazo para las Fases 5 y 6.

use std::fs;
use std::path::Path;

use regex::{Captures, Regex, RegexBuilder};
use serde::{Deserialize, Serialize};

/// Carpetas que no se recorren para no bloquear la interfaz.
const SKIP_DIRS: &[&str] = &[".git", "node_modules", "target", "dist", ".svn", ".hg"];
const MAX_TREE_ENTRIES: usize = 4000;
const MAX_INDEX_FILES: usize = 8000;
const MAX_SEARCH_FILE_BYTES: u64 = 2 * 1024 * 1024;
const MAX_SEARCH_RESULTS: usize = 500;
const MAX_REPLACE_FILES: usize = 2000;
const MAX_DEPTH: usize = 16;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<FolderNode>,
    /// La carpeta tenía más entradas de las permitidas.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub truncated: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub path: String,
    pub line: u32,
    pub column: u32,
    /// Largo de la coincidencia en caracteres.
    #[serde(default)]
    pub length: u32,
    pub preview: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SearchOptions {
    pub case_sensitive: bool,
    pub regex: bool,
    pub whole_word: bool,
    /// Extensiones permitidas, por ejemplo `["rs", "ts"]`; vacío = todas.
    pub extensions: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplaceSummary {
    pub files_changed: u32,
    pub replacements: u32,
    pub files: Vec<String>,
}

fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned())
}

fn is_skipped_dir(name: &str) -> bool {
    SKIP_DIRS.iter().any(|skip| skip.eq_ignore_ascii_case(name))
}

fn read_dir_sorted(path: &Path) -> Vec<fs::DirEntry> {
    let Ok(entries) = fs::read_dir(path) else {
        return Vec::new();
    };
    let mut list: Vec<fs::DirEntry> = entries.flatten().collect();
    list.sort_by(|a, b| {
        let a_dir = a.file_type().map(|kind| kind.is_dir()).unwrap_or(false);
        let b_dir = b.file_type().map(|kind| kind.is_dir()).unwrap_or(false);
        b_dir
            .cmp(&a_dir)
            .then_with(|| a.file_name().to_string_lossy().to_lowercase().cmp(&b.file_name().to_string_lossy().to_lowercase()))
    });
    list
}

fn build_tree(dir: &Path, depth: usize, budget: &mut usize) -> Vec<FolderNode> {
    if depth > MAX_DEPTH || *budget == 0 {
        return Vec::new();
    }
    let mut nodes = Vec::new();
    for entry in read_dir_sorted(dir) {
        if *budget == 0 {
            break;
        }
        let path = entry.path();
        let name = display_name(&path);
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            if is_skipped_dir(&name) {
                continue;
            }
            *budget -= 1;
            let children = build_tree(&path, depth + 1, budget);
            nodes.push(FolderNode {
                name,
                path: path.to_string_lossy().into_owned(),
                is_dir: true,
                children,
                truncated: *budget == 0 && !read_dir_sorted(&path).is_empty(),
            });
        } else if kind.is_file() {
            *budget -= 1;
            nodes.push(FolderNode {
                name,
                path: path.to_string_lossy().into_owned(),
                is_dir: false,
                children: Vec::new(),
                truncated: false,
            });
        }
    }
    nodes
}

/// Árbol de una carpeta, sin las carpetas pesadas (`.git`, `node_modules`, `target`, `dist`).
pub fn scan_folder(root: &Path) -> Result<Vec<FolderNode>, String> {
    if !root.is_dir() {
        return Err("La carpeta seleccionada no existe o no es accesible.".to_string());
    }
    let mut budget = MAX_TREE_ENTRIES;
    Ok(build_tree(root, 0, &mut budget))
}

fn collect_files(dir: &Path, out: &mut Vec<String>, depth: usize) {
    if depth > MAX_DEPTH || out.len() >= MAX_INDEX_FILES {
        return;
    }
    for entry in read_dir_sorted(dir) {
        if out.len() >= MAX_INDEX_FILES {
            break;
        }
        let path = entry.path();
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            if !is_skipped_dir(&display_name(&path)) {
                collect_files(&path, out, depth + 1);
            }
        } else if kind.is_file() {
            out.push(path.to_string_lossy().into_owned());
        }
    }
}

/// Lista plana de archivos para la apertura rápida (Ctrl+P), en orden estable.
pub fn list_files(root: &Path) -> Result<Vec<String>, String> {
    if !root.is_dir() {
        return Err("La carpeta de trabajo no está disponible.".to_string());
    }
    let mut out = Vec::new();
    collect_files(root, &mut out, 0);
    Ok(out)
}

fn normalize_extension(value: &str) -> String {
    value
        .trim()
        .trim_start_matches('*')
        .trim_start_matches('.')
        .to_lowercase()
}

fn extension_allowed(path: &Path, extensions: &[String]) -> bool {
    if extensions.is_empty() {
        return true;
    }
    let Some(ext) = path.extension().and_then(|value| value.to_str()) else {
        return false;
    };
    let ext = ext.to_lowercase();
    extensions
        .iter()
        .map(|item| normalize_extension(item))
        .any(|item| !item.is_empty() && item == ext)
}

fn build_search_regex(query: &str, options: &SearchOptions) -> Result<Option<Regex>, String> {
    if query.is_empty() {
        return Ok(None);
    }
    let source = if options.regex {
        query.to_string()
    } else {
        regex::escape(query)
    };
    let source = if options.whole_word {
        format!(r"\b(?:{source})\b")
    } else {
        source
    };
    RegexBuilder::new(&source)
        .case_insensitive(!options.case_sensitive)
        .build()
        .map(Some)
        .map_err(|error| format!("Expresión regular inválida: {error}"))
}

fn read_searchable_text(path: &Path) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    if meta.len() > MAX_SEARCH_FILE_BYTES {
        return None;
    }
    let bytes = fs::read(path).ok()?;
    if bytes.iter().take(4096).any(|byte| *byte == 0) {
        return None;
    }
    String::from_utf8(bytes).ok()
}

fn search_file(path: &Path, regex: &Regex, hits: &mut Vec<SearchHit>) {
    if hits.len() >= MAX_SEARCH_RESULTS {
        return;
    }
    let Some(text) = read_searchable_text(path) else {
        return;
    };
    for (index, line) in text.split('\n').enumerate() {
        let clean = line.trim_end_matches('\r');
        let Some(found) = regex.find(clean) else {
            continue;
        };
        // La columna se cuenta en caracteres, no en bytes.
        let column = clean[..found.start()].chars().count() as u32 + 1;
        let length = found.as_str().chars().count() as u32;
        let preview: String = clean.chars().take(200).collect();
        hits.push(SearchHit {
            path: path.to_string_lossy().into_owned(),
            line: index as u32 + 1,
            column,
            length,
            preview: preview.trim().to_string(),
        });
        if hits.len() >= MAX_SEARCH_RESULTS {
            return;
        }
    }
}

fn walk_search(
    dir: &Path,
    regex: &Regex,
    extensions: &[String],
    hits: &mut Vec<SearchHit>,
    depth: usize,
) {
    if hits.len() >= MAX_SEARCH_RESULTS || depth > MAX_DEPTH {
        return;
    }
    for entry in read_dir_sorted(dir) {
        if hits.len() >= MAX_SEARCH_RESULTS {
            return;
        }
        let path = entry.path();
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            if !is_skipped_dir(&display_name(&path)) {
                walk_search(&path, regex, extensions, hits, depth + 1);
            }
        } else if kind.is_file() && extension_allowed(&path, extensions) {
            search_file(&path, regex, hits);
        }
    }
}

/// Busca en los archivos de texto de la carpeta con opciones de regex, mayúsculas,
/// palabra completa y filtro de extensiones.
pub fn search_folder(
    root: &Path,
    query: &str,
    options: &SearchOptions,
) -> Result<Vec<SearchHit>, String> {
    if !root.is_dir() {
        return Err("La carpeta de trabajo no está disponible.".to_string());
    }
    let Some(regex) = build_search_regex(query, options)? else {
        return Ok(Vec::new());
    };
    let mut hits = Vec::new();
    walk_search(root, &regex, &options.extensions, &mut hits, 0);
    Ok(hits)
}

fn expand_replacement(captures: &Captures, template: &str, regex_mode: bool) -> String {
    if !regex_mode {
        return template.to_string();
    }
    let mut out = String::new();
    captures.expand(template, &mut out);
    out
}

/// Reemplaza todas las coincidencias del texto. En modo regex acepta grupos como `$1`.
pub fn replace_in_text(
    text: &str,
    query: &str,
    replacement: &str,
    options: &SearchOptions,
) -> Result<(String, u32), String> {
    let Some(regex) = build_search_regex(query, options)? else {
        return Ok((text.to_string(), 0));
    };
    let count = regex.find_iter(text).count() as u32;
    if count == 0 {
        return Ok((text.to_string(), 0));
    }
    let replaced = regex.replace_all(text, |caps: &Captures| {
        expand_replacement(caps, replacement, options.regex)
    });
    Ok((replaced.into_owned(), count))
}

fn replace_in_file(
    path: &Path,
    regex: &Regex,
    replacement: &str,
    regex_mode: bool,
) -> Option<u32> {
    let text = read_searchable_text(path)?;
    let count = regex.find_iter(&text).count() as u32;
    if count == 0 {
        return None;
    }
    let next = regex
        .replace_all(&text, |caps: &Captures| {
            expand_replacement(caps, replacement, regex_mode)
        })
        .into_owned();
    if next == text {
        return None;
    }
    fs::write(path, next.as_bytes()).ok()?;
    Some(count)
}

fn walk_replace(
    dir: &Path,
    regex: &Regex,
    replacement: &str,
    regex_mode: bool,
    extensions: &[String],
    summary: &mut ReplaceSummary,
    depth: usize,
) {
    if depth > MAX_DEPTH || summary.files_changed as usize >= MAX_REPLACE_FILES {
        return;
    }
    for entry in read_dir_sorted(dir) {
        if summary.files_changed as usize >= MAX_REPLACE_FILES {
            return;
        }
        let path = entry.path();
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            if !is_skipped_dir(&display_name(&path)) {
                walk_replace(&path, regex, replacement, regex_mode, extensions, summary, depth + 1);
            }
        } else if kind.is_file() && extension_allowed(&path, extensions) {
            if let Some(count) = replace_in_file(&path, regex, replacement, regex_mode) {
                summary.files_changed += 1;
                summary.replacements += count;
                summary.files.push(path.to_string_lossy().into_owned());
            }
        }
    }
}

/// Reemplaza todas las coincidencias en los archivos de texto de la carpeta.
pub fn replace_folder(
    root: &Path,
    query: &str,
    replacement: &str,
    options: &SearchOptions,
) -> Result<ReplaceSummary, String> {
    if !root.is_dir() {
        return Err("La carpeta de trabajo no está disponible.".to_string());
    }
    let mut summary = ReplaceSummary {
        files_changed: 0,
        replacements: 0,
        files: Vec::new(),
    };
    let Some(regex) = build_search_regex(query, options)? else {
        return Ok(summary);
    };
    walk_replace(
        root,
        &regex,
        replacement,
        options.regex,
        &options.extensions,
        &mut summary,
        0,
    );
    Ok(summary)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};

    static COUNTER: AtomicU64 = AtomicU64::new(0);

    fn temp_dir(name: &str) -> PathBuf {
        let id = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir = std::env::temp_dir().join(format!(
            "nextpad-workspace-{}-{}-{}",
            name,
            std::process::id(),
            id
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn scan_folder_orders_dirs_first_and_skips_heavy_dirs() {
        let dir = temp_dir("scan");
        fs::create_dir_all(dir.join("src").join("sub")).unwrap();
        fs::create_dir_all(dir.join("node_modules").join("pkg")).unwrap();
        fs::create_dir_all(dir.join(".git")).unwrap();
        fs::write(dir.join("b.txt"), "hola").unwrap();
        fs::write(dir.join("a.txt"), "mundo").unwrap();
        fs::write(dir.join("src").join("main.rs"), "fn main() {}").unwrap();
        fs::write(dir.join("src").join("sub").join("x.ts"), "export {}").unwrap();
        fs::write(dir.join("node_modules").join("pkg").join("index.js"), "x").unwrap();

        let tree = scan_folder(&dir).unwrap();
        let names: Vec<&str> = tree.iter().map(|node| node.name.as_str()).collect();
        assert_eq!(names, vec!["src", "a.txt", "b.txt"]);
        let src = &tree[0];
        assert!(src.is_dir);
        let src_children: Vec<&str> = src.children.iter().map(|node| node.name.as_str()).collect();
        assert_eq!(src_children, vec!["sub", "main.rs"]);

        let files = list_files(&dir).unwrap();
        assert_eq!(files.len(), 4);
        assert!(files.iter().any(|path| path.ends_with("main.rs")));
        assert!(!files.iter().any(|path| path.contains("node_modules")));

        assert!(scan_folder(&dir.join("no-existe")).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn search_folder_finds_lines_case_sensitively_and_skips_binary() {
        let dir = temp_dir("search");
        fs::create_dir_all(dir.join("sub")).unwrap();
        fs::write(dir.join("uno.txt"), "Hola mundo\nsegunda linea hola\n").unwrap();
        fs::write(dir.join("sub").join("dos.txt"), "nada\n  hola otra vez\n").unwrap();
        fs::write(dir.join("bin.dat"), [0u8, 104, 111, 108, 97]).unwrap();
        fs::write(dir.join("vacio.txt"), "").unwrap();

        let insensitive = SearchOptions::default();
        let all = search_folder(&dir, "hola", &insensitive).unwrap();
        assert_eq!(all.len(), 3);
        let first = all.iter().find(|hit| hit.path.ends_with("uno.txt") && hit.line == 1).unwrap();
        assert_eq!(first.column, 1);
        assert_eq!(first.length, 4);
        assert_eq!(first.preview, "Hola mundo");
        let sub_hit = all.iter().find(|hit| hit.path.ends_with("dos.txt")).unwrap();
        assert_eq!(sub_hit.line, 2);
        assert_eq!(sub_hit.column, 3);
        assert_eq!(sub_hit.preview, "hola otra vez");

        let exact = SearchOptions { case_sensitive: true, ..Default::default() };
        let exact_hits = search_folder(&dir, "hola", &exact).unwrap();
        assert_eq!(exact_hits.len(), 2);
        assert!(exact_hits.iter().all(|hit| hit.preview.contains("hola")));

        assert!(search_folder(&dir, "", &insensitive).unwrap().is_empty());
        assert!(search_folder(&dir.join("no-existe"), "x", &insensitive).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn search_folder_supports_regex_whole_word_and_extension_filter() {
        let dir = temp_dir("regex");
        fs::create_dir_all(dir.join("src")).unwrap();
        fs::write(dir.join("notas.md"), "color: #ff0000\ncolor: #00ff00\n").unwrap();
        fs::write(
            dir.join("src").join("app.ts"),
            "const color = 'red';\nrecolor();\nconst color2 = 'blue';\n",
        )
        .unwrap();
        fs::write(dir.join("src").join("app.rs"), "let color = 1;\n").unwrap();

        // Regex con grupos y alternativa: colores hexadecimales.
        let hex = SearchOptions { regex: true, ..Default::default() };
        let hits = search_folder(&dir, r"#([0-9a-f]{6})", &hex).unwrap();
        assert_eq!(hits.len(), 2);
        assert!(hits.iter().all(|hit| hit.path.ends_with("notas.md")));
        assert_eq!(hits[0].column, 8);
        assert_eq!(hits[0].length, 7);

        // Palabra completa: no debe coincidir con recolor ni color2.
        let whole = SearchOptions { whole_word: true, case_sensitive: true, ..Default::default() };
        let word_hits = search_folder(&dir, "color", &whole).unwrap();
        let ts_hits: Vec<&SearchHit> = word_hits.iter().filter(|hit| hit.path.ends_with("app.ts")).collect();
        assert_eq!(ts_hits.len(), 1);
        assert_eq!(ts_hits[0].line, 1);
        assert!(word_hits.iter().all(|hit| hit.preview != "recolor();"));

        // Filtro de extensiones: solo TypeScript.
        let only_ts = SearchOptions {
            case_sensitive: false,
            regex: false,
            whole_word: false,
            extensions: vec!["*.TS".into(), ".md".into()],
        };
        let filtered = search_folder(&dir, "color", &only_ts).unwrap();
        assert!(filtered.iter().all(|hit| !hit.path.ends_with("app.rs")));
        assert!(filtered.iter().any(|hit| hit.path.ends_with("app.ts")));
        assert!(filtered.iter().any(|hit| hit.path.ends_with("notas.md")));

        let only_rs = SearchOptions { extensions: vec!["rs".into()], ..Default::default() };
        let rs_hits = search_folder(&dir, "color", &only_rs).unwrap();
        assert_eq!(rs_hits.len(), 1);
        assert!(rs_hits[0].path.ends_with("app.rs"));

        // Regex inválida: devuelve error legible.
        let bad = SearchOptions { regex: true, ..Default::default() };
        let error = search_folder(&dir, "(abierto", &bad).unwrap_err();
        assert!(error.contains("Expresión regular inválida"));

        // Caracteres especiales en modo literal no rompen la búsqueda.
        fs::write(dir.join("simbolos.txt"), "a+b (c) [d]\n").unwrap();
        let literal = SearchOptions::default();
        let symbol_hits = search_folder(&dir, "a+b (c)", &literal).unwrap();
        assert_eq!(symbol_hits.len(), 1);
        assert_eq!(symbol_hits[0].column, 1);
        assert_eq!(symbol_hits[0].length, 7);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn replace_folder_replaces_literal_regex_groups_and_respects_filters() {
        let dir = temp_dir("replace");
        fs::write(dir.join("uno.txt"), "hola hola mundo\nHola\n").unwrap();
        fs::write(dir.join("datos.json"), "{\"version\": \"v1.2.3\", \"otra\": \"v9.9.9\"}\n").unwrap();
        fs::write(dir.join("bin.dat"), [0u8, 104, 111, 108, 97]).unwrap();

        // Literal sin distinguir mayúsculas a la vez, con filtro de extensión.
        let literal = SearchOptions { extensions: vec!["txt".into()], ..Default::default() };
        let summary = replace_folder(&dir, "hola", "adiós", &literal).unwrap();
        assert_eq!(summary.files_changed, 1);
        assert_eq!(summary.replacements, 3);
        assert!(summary.files[0].ends_with("uno.txt"));
        assert_eq!(fs::read_to_string(dir.join("uno.txt")).unwrap(), "adiós adiós mundo\nadiós\n");
        assert_eq!(fs::read_to_string(dir.join("bin.dat")).unwrap().len(), 5);
        assert!(fs::read_to_string(dir.join("datos.json")).unwrap().contains("v1.2.3"));

        // Regex con grupos de captura.
        let regex = SearchOptions { regex: true, extensions: vec!["json".into()], ..Default::default() };
        let summary = replace_folder(&dir, r"v(\d+)\.(\d+)\.(\d+)", "r$1-$2-$3", &regex).unwrap();
        assert_eq!(summary.files_changed, 1);
        assert_eq!(summary.replacements, 2);
        assert_eq!(
            fs::read_to_string(dir.join("datos.json")).unwrap(),
            "{\"version\": \"r1-2-3\", \"otra\": \"r9-9-9\"}\n"
        );

        // Reemplazo literal: el signo $ no se interpreta.
        let literal_dollar = SearchOptions { extensions: vec!["json".into()], ..Default::default() };
        let summary = replace_folder(&dir, "r1", "$1", &literal_dollar).unwrap();
        assert_eq!(summary.replacements, 1);
        assert!(fs::read_to_string(dir.join("datos.json")).unwrap().contains("\"$1-2-3\""));

        // Sin coincidencias no cambia nada.
        let summary = replace_folder(&dir, "no-existe", "x", &SearchOptions::default()).unwrap();
        assert_eq!(summary.files_changed, 0);
        assert_eq!(summary.replacements, 0);

        let bad = SearchOptions { regex: true, ..Default::default() };
        assert!(replace_folder(&dir, "[mal", "x", &bad).is_err());
        assert!(replace_folder(&dir.join("no-existe"), "x", "y", &literal).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn replace_in_text_handles_literal_and_regex() {
        let text = "uno dos uno";
        let literal = SearchOptions::default();
        assert_eq!(replace_in_text(text, "uno", "tres", &literal).unwrap(), ("tres dos tres".to_string(), 2));
        let regex = SearchOptions { regex: true, ..Default::default() };
        assert_eq!(replace_in_text(text, r"(\w+)", "[$1]", &regex).unwrap(), ("[uno] [dos] [uno]".to_string(), 3));
        assert_eq!(replace_in_text(text, "", "x", &literal).unwrap(), (text.to_string(), 0));
    }
}
