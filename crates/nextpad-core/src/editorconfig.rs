//! Lectura de archivos `.editorconfig`, resolución de propiedades por archivo,
//! aplicación de espacios finales y salto de línea, y detección de indentación.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

/// Propiedades de EditorConfig que NextPad aplica al abrir un archivo.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditorConfigProps {
    /// `space` o `tab`.
    pub indent_style: Option<String>,
    /// Tamaño de sangría en espacios.
    pub indent_size: Option<u32>,
    /// Ancho de tabulación.
    pub tab_width: Option<u32>,
    /// `lf`, `crlf` o `cr`.
    pub end_of_line: Option<String>,
    pub trim_trailing_whitespace: Option<bool>,
    pub insert_final_newline: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndentInfo {
    /// `space` o `tab`.
    pub style: String,
    pub size: u32,
}

#[derive(Debug, Clone)]
struct Section {
    pattern: String,
    properties: Vec<(String, String)>,
}

#[derive(Debug, Clone, Default)]
struct ConfigFile {
    root: bool,
    sections: Vec<Section>,
}

fn parse_bool(value: &str) -> Option<bool> {
    match value.trim().to_ascii_lowercase().as_str() {
        "true" => Some(true),
        "false" => Some(false),
        _ => None,
    }
}

fn parse_config(text: &str) -> ConfigFile {
    let mut config = ConfigFile::default();
    let mut current: Option<Section> = None;
    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') || line.starts_with(';') {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') && line.len() >= 3 {
            if let Some(section) = current.take() {
                config.sections.push(section);
            }
            current = Some(Section {
                pattern: line[1..line.len() - 1].trim().to_string(),
                properties: Vec::new(),
            });
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim().to_ascii_lowercase();
        let value = value.trim().to_ascii_lowercase();
        if key.is_empty() || value.is_empty() {
            continue;
        }
        if let Some(section) = current.as_mut() {
            section.properties.push((key, value));
        } else if key == "root" {
            config.root = parse_bool(&value).unwrap_or(false);
        }
    }
    if let Some(section) = current.take() {
        config.sections.push(section);
    }
    config
}

fn match_class(class_pattern: &[char], ch: char) -> bool {
    // `class_pattern` no incluye los corchetes.
    let mut index = 0;
    let mut negated = false;
    if class_pattern.first() == Some(&'!') || class_pattern.first() == Some(&'^') {
        negated = true;
        index = 1;
    }
    let mut found = false;
    while index < class_pattern.len() {
        let current = class_pattern[index];
        if index + 2 < class_pattern.len() && class_pattern[index + 1] == '-' {
            let from = current;
            let to = class_pattern[index + 2];
            if ch >= from && ch <= to {
                found = true;
            }
            index += 3;
        } else {
            if ch == current {
                found = true;
            }
            index += 1;
        }
    }
    if negated {
        !found
    } else {
        found
    }
}

fn glob_match_chars(pattern: &[char], text: &[char]) -> bool {
    let Some(first) = pattern.first().copied() else {
        return text.is_empty();
    };
    match first {
        '*' => {
            if pattern.get(1) == Some(&'*') {
                // `**` coincide con cualquier secuencia, incluidos `/`.
                let mut rest = &pattern[2..];
                let mut after_slash = false;
                if rest.first() == Some(&'/') {
                    rest = &rest[1..];
                    after_slash = true;
                }
                if after_slash && glob_match_chars(rest, text) {
                    return true;
                }
                for index in 0..=text.len() {
                    if glob_match_chars(rest, &text[index..]) {
                        return true;
                    }
                }
                false
            } else {
                // `*` coincide con cualquier secuencia sin `/`.
                let mut index = 0;
                loop {
                    if glob_match_chars(&pattern[1..], &text[index..]) {
                        return true;
                    }
                    if index >= text.len() || text[index] == '/' {
                        return false;
                    }
                    index += 1;
                }
            }
        }
        '?' => {
            !text.is_empty() && text[0] != '/' && glob_match_chars(&pattern[1..], &text[1..])
        }
        '[' => {
            let Some(close) = pattern.iter().skip(1).position(|item| *item == ']') else {
                return text.first() == Some(&'[') && glob_match_chars(&pattern[1..], &text[1..]);
            };
            let close = close + 1;
            if text.is_empty() {
                return false;
            }
            let ch = text[0];
            if ch == '/' {
                return false;
            }
            match_class(&pattern[1..close], ch) && glob_match_chars(&pattern[close + 1..], &text[1..])
        }
        '{' => {
            let Some(close) = pattern.iter().skip(1).position(|item| *item == '}') else {
                return text.first() == Some(&'{') && glob_match_chars(&pattern[1..], &text[1..]);
            };
            let close = close + 1;
            let inner: String = pattern[1..close].iter().collect();
            for alternative in inner.split(',') {
                let mut combined: Vec<char> = alternative.chars().collect();
                combined.extend_from_slice(&pattern[close + 1..]);
                if glob_match_chars(&combined, text) {
                    return true;
                }
            }
            false
        }
        other => text.first() == Some(&other) && glob_match_chars(&pattern[1..], &text[1..]),
    }
}

/// Coincidencia de glob de EditorConfig (`*`, `**`, `?`, `[...]`, `{a,b}`).
pub fn glob_matches(pattern: &str, relative_path: &str) -> bool {
    let normalized = pattern.trim().replace('\\', "/");
    if normalized.is_empty() {
        return false;
    }
    let mut body = normalized.trim_start_matches('/').to_string();
    if !body.contains('/') {
        // Un patrón sin `/` se aplica a cualquier profundidad.
        body = format!("**/{body}");
    }
    let path = relative_path.replace('\\', "/");
    let path = path.trim_start_matches('/');
    let pattern_chars: Vec<char> = body.chars().collect();
    let text_chars: Vec<char> = path.chars().collect();
    glob_match_chars(&pattern_chars, &text_chars)
}

fn matches_section(pattern: &str, relative: &str) -> bool {
    glob_matches(pattern, relative)
}

fn to_relative(path: &Path, base: &Path) -> String {
    path.strip_prefix(base)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
        .trim_start_matches('/')
        .to_string()
}

fn apply_section_props(config: &ConfigFile, relative: &str, props: &mut EditorConfigProps) {
    for section in &config.sections {
        if !matches_section(&section.pattern, relative) {
            continue;
        }
        let mut indent_size_tab = false;
        for (key, value) in &section.properties {
            match key.as_str() {
                "indent_style" => {
                    if value == "space" || value == "tab" {
                        props.indent_style = Some(value.clone());
                    }
                }
                "indent_size" => {
                    if value == "tab" {
                        indent_size_tab = true;
                    } else if let Ok(size) = value.parse::<u32>() {
                        if (1..=16).contains(&size) {
                            props.indent_size = Some(size);
                        }
                    }
                }
                "tab_width" => {
                    if let Ok(width) = value.parse::<u32>() {
                        if (1..=16).contains(&width) {
                            props.tab_width = Some(width);
                        }
                    }
                }
                "end_of_line" => {
                    if matches!(value.as_str(), "lf" | "crlf" | "cr") {
                        props.end_of_line = Some(value.clone());
                    }
                }
                "trim_trailing_whitespace" => {
                    if let Some(flag) = parse_bool(value) {
                        props.trim_trailing_whitespace = Some(flag);
                    }
                }
                "insert_final_newline" => {
                    if let Some(flag) = parse_bool(value) {
                        props.insert_final_newline = Some(flag);
                    }
                }
                _ => {}
            }
        }
        if indent_size_tab {
            props.indent_size = Some(props.tab_width.or(props.indent_size).unwrap_or(4));
        }
    }
}

/// Lee `.editorconfig` desde la carpeta del archivo hasta la raíz del sistema.
fn config_chain(file_path: &Path) -> Vec<(PathBuf, ConfigFile)> {
    let mut chain = Vec::new();
    let mut dir = file_path.parent().map(|value| value.to_path_buf());
    while let Some(current) = dir {
        let candidate = current.join(".editorconfig");
        if candidate.is_file() {
            if let Ok(text) = fs::read_to_string(&candidate) {
                let parsed = parse_config(&text);
                let is_root = parsed.root;
                chain.push((current.clone(), parsed));
                if is_root {
                    break;
                }
            }
        }
        dir = current.parent().map(|value| value.to_path_buf());
    }
    chain
}

/// Resuelve las propiedades de EditorConfig que afectan a `file_path`.
pub fn resolve_editorconfig(file_path: &Path) -> EditorConfigProps {
    let chain = config_chain(file_path);
    let mut props = EditorConfigProps::default();
    // Primero el archivo más lejano; luego los cercanos sobrescriben.
    for (dir, config) in chain.iter().rev() {
        let relative = to_relative(file_path, dir);
        apply_section_props(config, &relative, &mut props);
    }
    if props.tab_width.is_none() {
        if let Some(size) = props.indent_size {
            props.tab_width = Some(size);
        }
    }
    props
}

/// Aplica espacios finales y salto de línea final al texto normalizado a `\n`.
/// Devuelve el texto nuevo y si cambió. El salto de línea (LF/CRLF/CR) lo aplica
/// el documento al guardar, usando `end_of_line`.
pub fn apply_editorconfig(text: &str, props: &EditorConfigProps) -> (String, bool) {
    if text.len() > 8 * 1024 * 1024 {
        return (text.to_string(), false);
    }
    let mut result = text.to_string();
    if props.trim_trailing_whitespace == Some(true) {
        result = result
            .split('\n')
            .map(|line| line.trim_end_matches([' ', '\t']))
            .collect::<Vec<_>>()
            .join("\n");
    }
    match props.insert_final_newline {
        Some(true) => {
            if !result.is_empty() && !result.ends_with('\n') {
                result.push('\n');
            }
        }
        Some(false) => {
            while result.ends_with('\n') {
                result.pop();
            }
        }
        None => {}
    }
    let changed = result != text;
    (result, changed)
}

/// Convierte `end_of_line` de EditorConfig en el valor de EOL del documento.
pub fn eol_from_editorconfig(props: &EditorConfigProps) -> Option<&'static str> {
    match props.end_of_line.as_deref() {
        Some("lf") => Some("\n"),
        Some("crlf") => Some("\r\n"),
        Some("cr") => Some("\r"),
        _ => None,
    }
}

/// Detecta el tipo de indentación y el tamaño más probable de un texto.
pub fn detect_indent(text: &str) -> IndentInfo {
    let mut space_lines = 0usize;
    let mut tab_lines = 0usize;
    let mut widths: Vec<u32> = Vec::new();
    for line in text.lines().take(4000) {
        if line.trim().is_empty() {
            continue;
        }
        if line.starts_with('\t') {
            tab_lines += 1;
            continue;
        }
        if line.starts_with(' ') {
            space_lines += 1;
            let count = line.chars().take_while(|ch| *ch == ' ').count() as u32;
            if count > 0 {
                widths.push(count);
            }
        }
    }
    let style = if tab_lines > space_lines { "tab" } else { "space" };
    let mut size = 4u32;
    if style == "space" && !widths.is_empty() {
        let mut gcd = widths[0];
        for width in &widths[1..] {
            gcd = gcd_u32(gcd, *width);
        }
        if (1..=16).contains(&gcd) {
            size = gcd;
        } else {
            size = *widths.iter().min().unwrap_or(&4);
        }
        if size == 0 || size > 16 {
            size = 4;
        }
    }
    IndentInfo {
        style: style.to_string(),
        size,
    }
}

fn gcd_u32(mut a: u32, mut b: u32) -> u32 {
    while b != 0 {
        let rest = a % b;
        a = b;
        b = rest;
    }
    a
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    static COUNTER: AtomicU64 = AtomicU64::new(0);

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "nextpad-editorconfig-{}-{}-{}",
            name,
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn parses_sections_root_and_properties() {
        let config = parse_config(
            "# comentario\nroot = true\n\n[*]\nindent_style = space\nindent_size = 4\n\n[*.{rs,ts}]\nindent_size = 2\ntrim_trailing_whitespace = true\n\n[Makefile]\nindent_style = tab\n",
        );
        assert!(config.root);
        assert_eq!(config.sections.len(), 3);
        assert_eq!(config.sections[1].pattern, "*.{rs,ts}");
        assert_eq!(
            config.sections[1].properties[0],
            ("indent_size".into(), "2".into())
        );
    }

    #[test]
    fn resolves_closest_file_and_merges_parent_settings() {
        let dir = temp_dir("merge");
        let nested = dir.join("proyecto").join("src");
        fs::create_dir_all(&nested).unwrap();
        fs::write(
            dir.join(".editorconfig"),
            "root = true\n[*]\nindent_style = space\nindent_size = 4\nend_of_line = crlf\ntrim_trailing_whitespace = true\ninsert_final_newline = true\n[*.py]\nindent_size = 2\n",
        )
        .unwrap();
        fs::write(
            dir.join("proyecto").join(".editorconfig"),
            "[*.rs]\nindent_style = tab\nindent_size = tab\ntab_width = 8\n[*.{ts,md}]\nindent_size = 2\n",
        )
        .unwrap();

        let rust_file = nested.join("main.rs");
        fs::write(&rust_file, "fn main() {}\n").unwrap();
        let props = resolve_editorconfig(&rust_file);
        assert_eq!(props.indent_style.as_deref(), Some("tab"));
        assert_eq!(props.indent_size, Some(8));
        assert_eq!(props.tab_width, Some(8));
        assert_eq!(props.end_of_line.as_deref(), Some("crlf"));
        assert_eq!(props.trim_trailing_whitespace, Some(true));
        assert_eq!(props.insert_final_newline, Some(true));

        let python_file = nested.join("app.py");
        fs::write(&python_file, "print(1)\n").unwrap();
        let py = resolve_editorconfig(&python_file);
        assert_eq!(py.indent_style.as_deref(), Some("space"));
        assert_eq!(py.indent_size, Some(2));
        assert_eq!(py.tab_width, Some(2));

        let ts_file = nested.join("ui.ts");
        fs::write(&ts_file, "const x = 1;\n").unwrap();
        let ts = resolve_editorconfig(&ts_file);
        assert_eq!(ts.indent_style.as_deref(), Some("space"));
        assert_eq!(ts.indent_size, Some(2));

        // Un archivo sin reglas propias hereda solo las del padre.
        let txt = nested.join("nota.txt");
        fs::write(&txt, "hola\n").unwrap();
        let plain = resolve_editorconfig(&txt);
        assert_eq!(plain.indent_size, Some(4));
        assert_eq!(plain.end_of_line.as_deref(), Some("crlf"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn root_true_stops_searching_parent_files() {
        let dir = temp_dir("root");
        let child = dir.join("sub");
        fs::create_dir_all(&child).unwrap();
        fs::write(dir.join(".editorconfig"), "[*]\nindent_size = 2\n").unwrap();
        fs::write(
            child.join(".editorconfig"),
            "root = true\n[*]\nend_of_line = lf\n",
        )
        .unwrap();
        let file = child.join("a.txt");
        fs::write(&file, "x\n").unwrap();
        let props = resolve_editorconfig(&file);
        assert_eq!(props.indent_size, None);
        assert_eq!(props.end_of_line.as_deref(), Some("lf"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn glob_patterns_match_names_paths_braces_and_classes() {
        assert!(glob_matches("*.rs", "main.rs"));
        assert!(glob_matches("*.rs", "src/deep/main.rs"));
        assert!(!glob_matches("*.rs", "main.ts"));
        assert!(glob_matches("*.{js,ts}", "src/app.ts"));
        assert!(glob_matches("*.{js,ts}", "app.js"));
        assert!(!glob_matches("*.{js,ts}", "app.py"));
        assert!(glob_matches("src/**/*.ts", "src/a/b/c.ts"));
        assert!(glob_matches("src/**/*.ts", "src/c.ts"));
        assert!(!glob_matches("src/**/*.ts", "lib/c.ts"));
        assert!(glob_matches("Makefile", "sub/Makefile"));
        assert!(glob_matches("lib/*.js", "lib/uno.js"));
        assert!(!glob_matches("lib/*.js", "lib/sub/uno.js"));
        assert!(glob_matches("file[0-9].txt", "file7.txt"));
        assert!(!glob_matches("file[0-9].txt", "filex.txt"));
    }

    #[test]
    fn applies_trim_and_final_newline_and_reads_eol() {
        let props = EditorConfigProps {
            trim_trailing_whitespace: Some(true),
            insert_final_newline: Some(true),
            end_of_line: Some("crlf".into()),
            ..Default::default()
        };
        let (text, changed) = apply_editorconfig("uno  \ndos\t\n", &props);
        assert!(changed);
        assert_eq!(text, "uno\ndos\n");
        let (same, changed_again) = apply_editorconfig(&text, &props);
        assert!(!changed_again);
        assert_eq!(same, text);

        let (added, _) = apply_editorconfig("sin salto", &props);
        assert_eq!(added, "sin salto\n");

        let remove = EditorConfigProps {
            insert_final_newline: Some(false),
            ..Default::default()
        };
        let (trimmed, _) = apply_editorconfig("uno\ndos\n", &remove);
        assert_eq!(trimmed, "uno\ndos");

        let (empty, _) = apply_editorconfig("", &props);
        assert_eq!(empty, "");

        assert_eq!(eol_from_editorconfig(&props), Some("\r\n"));
        let lf = EditorConfigProps {
            end_of_line: Some("lf".into()),
            ..Default::default()
        };
        assert_eq!(eol_from_editorconfig(&lf), Some("\n"));
        let cr = EditorConfigProps {
            end_of_line: Some("cr".into()),
            ..Default::default()
        };
        assert_eq!(eol_from_editorconfig(&cr), Some("\r"));
        assert_eq!(eol_from_editorconfig(&EditorConfigProps::default()), None);
    }

    #[test]
    fn detects_indentation_style_and_size() {
        let spaces = detect_indent(
            "fn main() {\n  let a = 1;\n  if a {\n    println!(\"x\");\n  }\n}\n",
        );
        assert_eq!(spaces.style, "space");
        assert_eq!(spaces.size, 2);

        let four = detect_indent("uno\n    dos\n        tres\n");
        assert_eq!(four.style, "space");
        assert_eq!(four.size, 4);

        let tabs = detect_indent("uno\n\tdos\n\t\ttres\n");
        assert_eq!(tabs.style, "tab");

        let empty = detect_indent("");
        assert_eq!(empty.style, "space");
        assert_eq!(empty.size, 4);
    }
}
