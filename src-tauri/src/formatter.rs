//! Detección y ejecución de formateadores externos (Fase 7).

use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormatterRequest {
    pub program: String,
    pub args: Vec<String>,
    /// Texto de entrada: por la entrada estándar o escrito en el archivo temporal.
    pub input: String,
    /// Si existe, se usa un archivo temporal con este nombre (por ejemplo `main.rs`)
    /// y los argumentos que contengan `{file}` reciben su ruta.
    pub temp_name: Option<String>,
    pub timeout_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FormatterResponse {
    pub output: String,
    pub stderr: String,
    pub code: i32,
}

fn is_executable_file(path: &Path) -> bool {
    path.is_file()
}

fn path_extensions() -> Vec<String> {
    #[cfg(windows)]
    {
        let raw = std::env::var_os("PATHEXT")
            .map(|value| value.to_string_lossy().into_owned())
            .unwrap_or_else(|| ".COM;.EXE;.BAT;.CMD".to_string());
        let mut list: Vec<String> = raw
            .split(';')
            .map(|item| item.trim().to_ascii_lowercase())
            .filter(|item| !item.is_empty())
            .collect();
        if list.is_empty() {
            list.push(".exe".to_string());
        }
        list
    }
    #[cfg(not(windows))]
    {
        vec![String::new()]
    }
}

/// Busca un ejecutable en el `PATH` (en Windows prueba `PATHEXT`). Si `name`
/// es una ruta, comprueba que el archivo exista.
pub fn detect_executable(name: &str) -> Option<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return None;
    }
    let direct = Path::new(trimmed);
    if direct.is_absolute() || trimmed.contains('/') || trimmed.contains('\\') {
        return if is_executable_file(direct) {
            Some(trimmed.to_string())
        } else {
            None
        };
    }
    let extensions = path_extensions();
    if let Some(paths) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&paths) {
            for extension in &extensions {
                let candidate = if extension.is_empty() {
                    dir.join(trimmed)
                } else {
                    dir.join(format!("{trimmed}{extension}"))
                };
                if is_executable_file(&candidate) {
                    return Some(candidate.to_string_lossy().into_owned());
                }
            }
        }
    }
    None
}

fn make_temp_path(temp_name: &str) -> PathBuf {
    let extension = Path::new(temp_name)
        .extension()
        .and_then(|value| value.to_str())
        .filter(|value| value.len() <= 12 && value.chars().all(|ch| ch.is_alphanumeric()))
        .unwrap_or("txt");
    let counter = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    std::env::temp_dir().join(format!(
        "nextpad-fmt-{}-{}-{}.{}",
        std::process::id(),
        counter,
        SystemTimeId::next(),
        extension
    ))
}

struct SystemTimeId;
impl SystemTimeId {
    fn next() -> u128 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_millis())
            .unwrap_or(0)
    }
}

fn build_command(program: &str, args: &[String]) -> Command {
    let mut command = Command::new(program);
    command.args(args);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

/// Ejecuta un formateador con límite de tiempo. En modo archivo temporal el
/// texto se escribe antes, `{file}` se sustituye por la ruta y se lee el archivo
/// al terminar. En modo estándar la entrada va por `stdin` y la salida por `stdout`.
pub fn run(request: FormatterRequest) -> Result<FormatterResponse, String> {
    let program = request.program.trim().to_string();
    if program.is_empty() {
        return Err("No se indicó el ejecutable del formateador.".to_string());
    }
    let timeout_ms = if request.timeout_ms == 0 {
        5_000
    } else {
        request.timeout_ms.clamp(100, 120_000)
    };
    let timeout = Duration::from_millis(timeout_ms);
    let started = Instant::now();

    let mut temp_file: Option<PathBuf> = None;
    let mut args = request.args.clone();
    if let Some(name) = request.temp_name.as_deref().filter(|value| !value.trim().is_empty()) {
        let path = make_temp_path(name);
        fs::write(&path, request.input.as_bytes())
            .map_err(|error| format!("No se pudo crear el archivo temporal: {error}"))?;
        let path_text = path.to_string_lossy().into_owned();
        for arg in args.iter_mut() {
            if arg.contains("{file}") {
                *arg = arg.replace("{file}", &path_text);
            }
        }
        temp_file = Some(path);
    }

    let mut command = build_command(&program, &args);
    command
        .stdin(if temp_file.is_some() { Stdio::null() } else { Stdio::piped() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(error) => {
            if let Some(path) = temp_file {
                let _ = fs::remove_file(path);
            }
            return Err(format!(
                "No se pudo ejecutar el formateador «{program}»: {error}"
            ));
        }
    };

    if temp_file.is_none() {
        if let Some(mut stdin) = child.stdin.take() {
            let input = request.input.clone();
            std::thread::spawn(move || {
                let _ = stdin.write_all(input.as_bytes());
                let _ = stdin.flush();
            });
        }
    }

    let stdout_pipe = child.stdout.take();
    let stderr_pipe = child.stderr.take();
    let stdout_handle = std::thread::spawn(move || {
        let mut buffer = Vec::new();
        if let Some(mut pipe) = stdout_pipe {
            let _ = pipe.read_to_end(&mut buffer);
        }
        buffer
    });
    let stderr_handle = std::thread::spawn(move || {
        let mut buffer = Vec::new();
        if let Some(mut pipe) = stderr_pipe {
            let _ = pipe.read_to_end(&mut buffer);
        }
        buffer
    });

    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) => {
                if started.elapsed() > timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    break None;
                }
                std::thread::sleep(Duration::from_millis(15));
            }
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                if let Some(path) = temp_file {
                    let _ = fs::remove_file(path);
                }
                return Err(format!("Error al esperar al formateador: {error}"));
            }
        }
    };

    let stdout = stdout_handle.join().unwrap_or_default();
    let stderr = stderr_handle.join().unwrap_or_default();

    if status.is_none() {
        if let Some(path) = temp_file {
            let _ = fs::remove_file(path);
        }
        return Err(format!(
            "El formateador tardó más de {timeout_ms} ms y se canceló."
        ));
    }
    let code = status.map(|value| value.code().unwrap_or(-1)).unwrap_or(-1);

    let output = if let Some(path) = temp_file {
        let content = fs::read_to_string(&path).map(|text| text).unwrap_or_default();
        let _ = fs::remove_file(path);
        content
    } else {
        String::from_utf8_lossy(&stdout).into_owned()
    };

    Ok(FormatterResponse {
        output,
        stderr: String::from_utf8_lossy(&stderr).trim().to_string(),
        code,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stdin_request(program: &str, args: &[&str], input: &str, timeout_ms: u64) -> FormatterRequest {
        FormatterRequest {
            program: program.to_string(),
            args: args.iter().map(|item| item.to_string()).collect(),
            input: input.to_string(),
            temp_name: None,
            timeout_ms,
        }
    }

    fn cat_request(input: &str) -> FormatterRequest {
        #[cfg(windows)]
        {
            stdin_request("cmd", &["/C", "more"], input, 5_000)
        }
        #[cfg(not(windows))]
        {
            stdin_request("sh", &["-c", "cat"], input, 5_000)
        }
    }

    #[test]
    fn detects_executables_in_path_and_absolute_paths() {
        #[cfg(windows)]
        let known = detect_executable("cmd");
        #[cfg(not(windows))]
        let known = detect_executable("sh");
        assert!(known.is_some(), "debe encontrar un ejecutable básico en PATH");
        assert!(detect_executable("nextpad-herramienta-que-no-existe-xyz").is_none());
        assert!(detect_executable("").is_none());
        let temp = std::env::temp_dir().join(format!(
            "nextpad-fmt-test-{}-{}.txt",
            std::process::id(),
            TEMP_COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        fs::write(&temp, "x").unwrap();
        let absolute = temp.to_string_lossy().into_owned();
        assert_eq!(detect_executable(&absolute), Some(absolute.clone()));
        let _ = fs::remove_file(&temp);
    }

    #[test]
    fn simulated_formatter_reads_stdin_and_returns_stdout() {
        // Simula un formateador que solo pasa el texto (cat/more) más un error vacío.
        let response = run(cat_request("hola mundo")).unwrap();
        assert_eq!(response.output.trim_end(), "hola mundo");
        assert_eq!(response.stderr, "");
    }

    #[test]
    fn simulated_formatter_in_file_mode_rewrites_temp_file() {
        // Script simulado: lee el archivo temporal y escribe una versión "formateada".
        #[cfg(windows)]
        let request = FormatterRequest {
            program: "cmd".to_string(),
            args: vec!["/C".to_string(), "echo FORMATEADO>{file}".to_string()],
            input: "fn main(){}".to_string(),
            temp_name: Some("main.rs".to_string()),
            timeout_ms: 10_000,
        };
        #[cfg(not(windows))]
        let request = FormatterRequest {
            program: "sh".to_string(),
            args: vec![
                "-c".to_string(),
                "echo FORMATEADO > \"$1\"".to_string(),
                "sh".to_string(),
                "{file}".to_string(),
            ],
            input: "fn main(){}".to_string(),
            temp_name: Some("main.rs".to_string()),
            timeout_ms: 10_000,
        };
        let response = run(request).unwrap();
        assert_eq!(response.code, 0);
        assert!(response.output.contains("FORMATEADO"), "salida: {}", response.output);
    }

    #[test]
    fn formatter_timeout_and_missing_program_return_errors() {
        #[cfg(windows)]
        let slow = stdin_request("cmd", &["/C", "ping", "-n", "5", "127.0.0.1"], "", 150);
        #[cfg(not(windows))]
        let slow = stdin_request("sh", &["-c", "sleep 5"], "", 150);
        let error = run(slow).unwrap_err();
        assert!(error.contains("se canceló"), "error inesperado: {error}");

        let missing = stdin_request("nextpad-no-existe-xyz", &[], "x", 500);
        let error = run(missing).unwrap_err();
        assert!(error.contains("No se pudo ejecutar"), "error inesperado: {error}");

        let empty = stdin_request("", &[], "x", 500);
        assert!(run(empty).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn runs_batch_shims_like_prettier_cmd() {
        let path = std::env::temp_dir().join(format!(
            "nextpad-fmt-shim-{}-{}.cmd",
            std::process::id(),
            TEMP_COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        fs::write(&path, "@echo off\r\nmore\r\n").unwrap();
        let request = stdin_request(
            &path.to_string_lossy(),
            &["--stdin-filepath", "main.rs"],
            "hola shim",
            10_000,
        );
        let result = run(request);
        let _ = fs::remove_file(&path);
        let response = result.unwrap();
        assert!(response.output.contains("hola shim"), "salida: {}", response.output);
    }

    #[test]
    fn nonzero_exit_code_and_stderr_are_returned() {
        #[cfg(windows)]
        let failing = stdin_request("cmd", &["/C", "echo boom 1>&2 & exit /B 2"], "", 5_000);
        #[cfg(not(windows))]
        let failing = stdin_request("sh", &["-c", "echo boom 1>&2; exit 2"], "", 5_000);
        let response = run(failing).unwrap();
        assert_eq!(response.code, 2);
        assert!(response.stderr.contains("boom"));
    }
}
