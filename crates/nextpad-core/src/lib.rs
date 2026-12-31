//! Núcleo de NextPad: lectura y escritura de documentos de texto.
//!
//! Fase 1: UTF-8 (con o sin BOM), UTF-16 LE/BE con BOM, ANSI (Windows-1252),
//! detección y preservación de fin de línea, detección de EOL mixto, solo
//! lectura, metadatos y guardado atómico.

use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};

mod config;
mod editorconfig;
pub use config::*;
pub use editorconfig::*;

/// Tamaño máximo que se lee o escribe (64 MiB).
pub const MAX_FILE_BYTES: u64 = 64 * 1024 * 1024;

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Encoding {
    #[serde(rename = "utf-8")]
    Utf8,
    #[serde(rename = "utf-16le")]
    Utf16Le,
    #[serde(rename = "utf-16be")]
    Utf16Be,
    #[serde(rename = "windows-1252")]
    Windows1252,
}

impl Encoding {
    pub fn as_str(self) -> &'static str {
        match self {
            Encoding::Utf8 => "utf-8",
            Encoding::Utf16Le => "utf-16le",
            Encoding::Utf16Be => "utf-16be",
            Encoding::Windows1252 => "windows-1252",
        }
    }

    pub fn from_str(value: &str) -> Result<Self, String> {
        match value.trim().to_ascii_lowercase().as_str() {
            "utf-8" | "utf8" => Ok(Encoding::Utf8),
            "utf-16le" | "utf16le" | "utf-16-le" => Ok(Encoding::Utf16Le),
            "utf-16be" | "utf16be" | "utf-16-be" => Ok(Encoding::Utf16Be),
            "windows-1252" | "cp1252" | "ansi" => Ok(Encoding::Windows1252),
            other => Err(format!("Codificación no soportada: {other}")),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextDocument {
    pub path: String,
    /// Texto con saltos de línea normalizados a `\n`.
    pub text: String,
    pub encoding: Encoding,
    /// `\n`, `\r\n` o `\r`.
    pub eol: String,
    pub bom: bool,
    /// `true` si el archivo original mezclaba tipos de fin de línea.
    pub mixed_eol: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileMetadata {
    pub path: String,
    pub size: u64,
    pub modified_ms: Option<u64>,
    pub readonly: bool,
    pub exists: bool,
}

/// Devuelve los metadatos de un archivo. Si no existe, `exists` es `false`.
pub fn file_metadata(path: &Path) -> FileMetadata {
    match fs::metadata(path) {
        Ok(meta) => FileMetadata {
            path: path.to_string_lossy().into_owned(),
            size: meta.len(),
            modified_ms: meta
                .modified()
                .ok()
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .map(|duration| duration.as_millis() as u64),
            readonly: meta.permissions().readonly(),
            exists: true,
        },
        Err(_) => FileMetadata {
            path: path.to_string_lossy().into_owned(),
            size: 0,
            modified_ms: None,
            readonly: false,
            exists: false,
        },
    }
}

fn normalize_newlines(text: &str) -> String {
    text.replace("\r\n", "\n").replace('\r', "\n")
}

/// Detecta el primer fin de línea del texto. Si no hay, usa `\n`.
pub fn detect_eol(text: &str) -> &'static str {
    detect_eol_info(text).0
}

/// Devuelve el primer fin de línea y si el texto mezcla varios tipos.
pub fn detect_eol_info(text: &str) -> (&'static str, bool) {
    let bytes = text.as_bytes();
    let mut first: Option<&'static str> = None;
    let mut mixed = false;
    let mut index = 0;
    while index < bytes.len() {
        let found = match bytes[index] {
            b'\r' => {
                if bytes.get(index + 1) == Some(&b'\n') {
                    index += 1;
                    "\r\n"
                } else {
                    "\r"
                }
            }
            b'\n' => "\n",
            _ => {
                index += 1;
                continue;
            }
        };
        match first {
            None => first = Some(found),
            Some(value) if value != found => mixed = true,
            _ => {}
        }
        index += 1;
    }
    (first.unwrap_or("\n"), mixed)
}

fn validate_eol(eol: &str) -> Result<(), String> {
    match eol {
        "\n" | "\r\n" | "\r" => Ok(()),
        other => Err(format!("Fin de línea no soportado: {other:?}")),
    }
}

fn decode_utf16(bytes: &[u8], big_endian: bool) -> Result<String, String> {
    if bytes.len() % 2 != 0 {
        return Err("El archivo UTF-16 tiene una cantidad impar de bytes.".into());
    }
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|pair| {
            if big_endian {
                u16::from_be_bytes([pair[0], pair[1]])
            } else {
                u16::from_le_bytes([pair[0], pair[1]])
            }
        })
        .collect();
    char::decode_utf16(units)
        .collect::<Result<String, _>>()
        .map_err(|_| "El archivo UTF-16 contiene datos inválidos.".into())
}

/// Caracteres de Windows-1252 para los bytes 0x80..=0x9F.
const CP1252_HIGH: [char; 32] = [
    '\u{20AC}', '\u{0081}', '\u{201A}', '\u{0192}', '\u{201E}', '\u{2026}', '\u{2020}', '\u{2021}',
    '\u{02C6}', '\u{2030}', '\u{0160}', '\u{2039}', '\u{0152}', '\u{008D}', '\u{017D}', '\u{008F}',
    '\u{0090}', '\u{2018}', '\u{2019}', '\u{201C}', '\u{201D}', '\u{2022}', '\u{2013}', '\u{2014}',
    '\u{02DC}', '\u{2122}', '\u{0161}', '\u{203A}', '\u{0153}', '\u{009D}', '\u{017E}', '\u{0178}',
];

fn decode_windows1252(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|&byte| match byte {
            0x80..=0x9F => CP1252_HIGH[(byte - 0x80) as usize],
            other => char::from(other),
        })
        .collect()
}

fn encode_windows1252(text: &str) -> Result<Vec<u8>, String> {
    let mut output = Vec::with_capacity(text.len());
    for ch in text.chars() {
        let code = ch as u32;
        let byte = if code <= 0x7F || (0xA0..=0xFF).contains(&code) {
            Some(code as u8)
        } else if let Some(index) = CP1252_HIGH.iter().position(|&value| value == ch) {
            Some(0x80 + index as u8)
        } else {
            None
        };
        match byte {
            Some(value) => output.push(value),
            None => {
                return Err(format!(
                    "El carácter '{ch}' no se puede guardar en ANSI (Windows-1252)."
                ))
            }
        }
    }
    Ok(output)
}

fn decode(bytes: &[u8]) -> Result<(String, Encoding, bool), String> {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        let text = String::from_utf8(bytes[3..].to_vec())
            .map_err(|_| "El archivo UTF-8 con BOM contiene datos inválidos.".to_string())?;
        return Ok((text, Encoding::Utf8, true));
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        let text = decode_utf16(&bytes[2..], false)?;
        return Ok((text, Encoding::Utf16Le, true));
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        let text = decode_utf16(&bytes[2..], true)?;
        return Ok((text, Encoding::Utf16Be, true));
    }
    match String::from_utf8(bytes.to_vec()) {
        Ok(text) => Ok((text, Encoding::Utf8, false)),
        Err(_) => {
            if bytes.contains(&0) {
                return Err("El archivo parece binario y no se puede abrir como texto.".into());
            }
            Ok((decode_windows1252(bytes), Encoding::Windows1252, false))
        }
    }
}

fn encode(text: &str, encoding: Encoding, eol: &str, bom: bool) -> Result<Vec<u8>, String> {
    validate_eol(eol)?;
    let normalized = normalize_newlines(text);
    let with_eol = if eol == "\n" {
        normalized
    } else {
        normalized.replace('\n', eol)
    };

    let mut output = Vec::new();
    match encoding {
        Encoding::Utf8 => {
            if bom {
                output.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
            }
            output.extend_from_slice(with_eol.as_bytes());
        }
        Encoding::Utf16Le => {
            if bom {
                output.extend_from_slice(&[0xFF, 0xFE]);
            }
            for unit in with_eol.encode_utf16() {
                output.extend_from_slice(&unit.to_le_bytes());
            }
        }
        Encoding::Utf16Be => {
            if bom {
                output.extend_from_slice(&[0xFE, 0xFF]);
            }
            for unit in with_eol.encode_utf16() {
                output.extend_from_slice(&unit.to_be_bytes());
            }
        }
        Encoding::Windows1252 => {
            output.extend_from_slice(&encode_windows1252(&with_eol)?);
        }
    }
    Ok(output)
}

/// Lee un archivo de texto y devuelve el contenido normalizado con sus metadatos.
pub fn read_text_file(path: &Path) -> Result<TextDocument, String> {
    let metadata = fs::metadata(path).map_err(|error| format!("No se pudo abrir el archivo: {error}"))?;
    if !metadata.is_file() {
        return Err("La ruta no es un archivo.".into());
    }
    if metadata.len() > MAX_FILE_BYTES {
        return Err(format!(
            "El archivo supera el límite de {} MiB.",
            MAX_FILE_BYTES / (1024 * 1024)
        ));
    }
    let bytes = fs::read(path).map_err(|error| format!("No se pudo leer el archivo: {error}"))?;
    let (decoded, encoding, bom) = decode(&bytes)?;
    let (eol, mixed_eol) = detect_eol_info(&decoded);
    let text = normalize_newlines(&decoded);

    Ok(TextDocument {
        path: path.to_string_lossy().into_owned(),
        text,
        encoding,
        eol: eol.to_string(),
        bom,
        mixed_eol,
    })
}

/// Guarda un archivo de forma atómica: escribe un temporal en la misma carpeta y lo renombra.
pub fn write_text_file(
    path: &Path,
    text: &str,
    encoding: Encoding,
    eol: &str,
    bom: bool,
) -> Result<TextDocument, String> {
    let bytes = encode(text, encoding, eol, bom)?;
    if bytes.len() as u64 > MAX_FILE_BYTES {
        return Err(format!(
            "El documento supera el límite de {} MiB.",
            MAX_FILE_BYTES / (1024 * 1024)
        ));
    }
    if let Ok(meta) = fs::metadata(path) {
        if meta.permissions().readonly() {
            return Err("El archivo es de solo lectura.".into());
        }
    }
    let parent = path
        .parent()
        .filter(|value| !value.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    if !parent.exists() {
        fs::create_dir_all(parent).map_err(|error| format!("No se pudo crear la carpeta: {error}"))?;
    }

    let file_name = path
        .file_name()
        .ok_or_else(|| "La ruta no tiene nombre de archivo.".to_string())?
        .to_string_lossy();
    let counter = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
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

    Ok(TextDocument {
        path: path.to_string_lossy().into_owned(),
        text: normalize_newlines(text),
        encoding,
        eol: eol.to_string(),
        bom,
        mixed_eol: false,
    })
}

/// Devuelve las rutas existentes que llegan como argumentos de línea de comandos.
pub fn extract_file_args<I, S>(args: I) -> Vec<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let mut files: Vec<String> = Vec::new();
    for arg in args {
        let value = arg.as_ref().trim().trim_matches('"').to_string();
        if value.is_empty() || value.starts_with('-') || !Path::new(&value).is_file() {
            continue;
        }
        if !files.contains(&value) {
            files.push(value);
        }
    }
    files
}

/// Filtra los argumentos de proceso (sin incluir el ejecutable).
pub fn extract_file_args_from_env() -> Vec<String> {
    extract_file_args(std::env::args().skip(1))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::AtomicUsize;

    static TEST_COUNTER: AtomicUsize = AtomicUsize::new(0);

    pub(crate) fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "nextpad-core-{}-{}-{}",
            name,
            std::process::id(),
            TEST_COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("crear carpeta temporal");
        dir
    }

    #[test]
    fn utf8_round_trip_keeps_crlf_and_unicode() {
        let dir = temp_dir("utf8");
        let path = dir.join("nota.txt");
        fs::write(&path, b"hola\r\nmundo\r\n").unwrap();

        let document = read_text_file(&path).unwrap();
        assert_eq!(document.text, "hola\nmundo\n");
        assert_eq!(document.eol, "\r\n");
        assert_eq!(document.encoding, Encoding::Utf8);
        assert!(!document.bom);
        assert!(!document.mixed_eol);

        let saved = write_text_file(
            &path,
            &format!("{}otra\n", document.text),
            document.encoding,
            &document.eol,
            document.bom,
        )
        .unwrap();
        assert_eq!(saved.eol, "\r\n");
        assert_eq!(fs::read(&path).unwrap(), b"hola\r\nmundo\r\notra\r\n");

        let entries: Vec<_> = fs::read_dir(&dir).unwrap().collect();
        assert_eq!(entries.len(), 1, "no deben quedar temporales");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn utf8_bom_is_detected_and_preserved() {
        let dir = temp_dir("bom");
        let path = dir.join("bom.txt");
        fs::write(&path, b"\xEF\xBB\xBFuno\ndos\n").unwrap();

        let document = read_text_file(&path).unwrap();
        assert!(document.bom);
        assert_eq!(document.encoding, Encoding::Utf8);
        assert_eq!(document.text, "uno\ndos\n");

        write_text_file(&path, &document.text, document.encoding, &document.eol, true).unwrap();
        let bytes = fs::read(&path).unwrap();
        assert!(bytes.starts_with(&[0xEF, 0xBB, 0xBF]));
        assert_eq!(&bytes[3..], b"uno\ndos\n");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn utf16_le_and_be_with_bom_round_trip() {
        let dir = temp_dir("utf16");
        for (name, encoding, bom_bytes) in [
            ("le.txt", Encoding::Utf16Le, [0xFFu8, 0xFE]),
            ("be.txt", Encoding::Utf16Be, [0xFEu8, 0xFF]),
        ] {
            let path = dir.join(name);
            let mut bytes = bom_bytes.to_vec();
            for unit in "año\r\nfin".encode_utf16() {
                if encoding == Encoding::Utf16Le {
                    bytes.extend_from_slice(&unit.to_le_bytes());
                } else {
                    bytes.extend_from_slice(&unit.to_be_bytes());
                }
            }
            fs::write(&path, &bytes).unwrap();

            let document = read_text_file(&path).unwrap();
            assert_eq!(document.text, "año\nfin");
            assert_eq!(document.encoding, encoding);
            assert_eq!(document.eol, "\r\n");
            assert!(document.bom);

            write_text_file(&path, &document.text, encoding, &document.eol, true).unwrap();
            assert_eq!(fs::read(&path).unwrap(), bytes);
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn ansi_windows1252_is_detected_and_round_trips() {
        let dir = temp_dir("ansi");
        let path = dir.join("ansi.txt");
        // "café ñ €" en Windows-1252: é=0xE9, ñ=0xF1, €=0x80.
        fs::write(&path, b"caf\xE9 \xF1 \x80\r\n").unwrap();

        let document = read_text_file(&path).unwrap();
        assert_eq!(document.encoding, Encoding::Windows1252);
        assert!(!document.bom);
        assert_eq!(document.text, "café ñ €\n");
        assert_eq!(document.eol, "\r\n");

        write_text_file(
            &path,
            "café ñ €\nfin\n",
            document.encoding,
            &document.eol,
            document.bom,
        )
        .unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"caf\xE9 \xF1 \x80\r\nfin\r\n");

        // Un carácter fuera de Windows-1252 no se puede guardar en ANSI.
        let error = write_text_file(&path, "emoji 😀", Encoding::Windows1252, "\n", false).unwrap_err();
        assert!(error.contains("ANSI"), "{error}");

        assert_eq!(Encoding::from_str("ANSI").unwrap(), Encoding::Windows1252);
        assert_eq!(Encoding::from_str("windows-1252").unwrap(), Encoding::Windows1252);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn eol_detection_mixed_and_conversion_work() {
        assert_eq!(detect_eol("linea\nsiguiente\r\n"), "\n");
        assert_eq!(detect_eol("linea\r\nsiguiente\n"), "\r\n");
        assert_eq!(detect_eol("linea\rsiguiente"), "\r");
        assert_eq!(detect_eol("sin saltos"), "\n");
        assert_eq!(detect_eol_info("a\r\nb\nc"), ("\r\n", true));
        assert_eq!(detect_eol_info("a\r\nb\r\nc"), ("\r\n", false));

        let dir = temp_dir("eol");
        let path = dir.join("mixto.txt");
        fs::write(&path, b"a\r\nb\nc\r").unwrap();
        let document = read_text_file(&path).unwrap();
        assert_eq!(document.eol, "\r\n");
        assert!(document.mixed_eol);
        assert_eq!(document.text, "a\nb\nc\n");

        write_text_file(&path, &document.text, Encoding::Utf8, "\n", false).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"a\nb\nc\n");
        write_text_file(&path, "a\nb\nc", Encoding::Utf8, "\r\n", false).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"a\r\nb\r\nc");
        let reread = read_text_file(&path).unwrap();
        assert!(!reread.mixed_eol);
        assert_eq!(reread.eol, "\r\n");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn binary_files_return_clear_error() {
        let dir = temp_dir("binary");
        let path = dir.join("bin.dat");
        fs::write(&path, b"\x89PNG\r\n\x1a\n\0\0\0").unwrap();
        let error = read_text_file(&path).unwrap_err();
        assert!(error.contains("binario"), "{error}");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn readonly_files_report_metadata_and_refuse_writes() {
        let dir = temp_dir("readonly");
        let path = dir.join("solo.txt");
        fs::write(&path, "contenido\n").unwrap();

        let meta = file_metadata(&path);
        assert!(meta.exists);
        assert!(!meta.readonly);
        assert_eq!(meta.size, 10);
        assert!(meta.modified_ms.is_some());

        let mut permissions = fs::metadata(&path).unwrap().permissions();
        permissions.set_readonly(true);
        fs::set_permissions(&path, permissions).unwrap();

        let meta = file_metadata(&path);
        assert!(meta.readonly);
        let error = write_text_file(&path, "cambio", Encoding::Utf8, "\n", false).unwrap_err();
        assert!(error.contains("solo lectura"), "{error}");

        // El archivo se puede seguir leyendo.
        assert_eq!(read_text_file(&path).unwrap().text, "contenido\n");

        let missing = file_metadata(&dir.join("no-existe.txt"));
        assert!(!missing.exists);

        let mut permissions = fs::metadata(&path).unwrap().permissions();
        #[cfg(windows)]
        {
            permissions.set_readonly(false);
        }
        #[cfg(not(windows))]
        {
            use std::os::unix::fs::PermissionsExt;
            permissions.set_mode(0o644);
        }
        fs::set_permissions(&path, permissions).unwrap();
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_file_and_unknown_encoding_return_errors() {
        let dir = temp_dir("missing");
        assert!(read_text_file(&dir.join("no-existe.txt")).is_err());
        assert!(Encoding::from_str("utf-32").is_err());
        assert!(Encoding::from_str("UTF-8").unwrap() == Encoding::Utf8);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn file_arguments_keep_only_existing_files() {
        let dir = temp_dir("args");
        let path = dir.join("uno.txt");
        fs::write(&path, "x").unwrap();
        let path_text = path.to_string_lossy().into_owned();
        let args = vec![
            "--flag".to_string(),
            path_text.clone(),
            dir.join("no.txt").to_string_lossy().into_owned(),
            format!("\"{path_text}\""),
        ];
        assert_eq!(extract_file_args(args), vec![path_text]);
        let _ = fs::remove_dir_all(&dir);
    }
}
