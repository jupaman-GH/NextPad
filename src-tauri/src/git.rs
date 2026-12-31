//! Git mínimo: estado del repositorio y texto de HEAD de un archivo.

use std::path::Path;
use std::process::Command;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitChange {
    pub path: String,
    /// `modified`, `added`, `deleted`, `untracked`, `renamed`, `conflict` u `other`.
    pub status: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub branch: String,
    pub changes: Vec<GitChange>,
}

fn git_command(cwd: &Path, args: &[&str]) -> Result<std::process::Output, String> {
    let mut command = Command::new("git");
    command.arg("-C").arg(cwd).args(args);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
        .output()
        .map_err(|error| format!("No se pudo ejecutar git: {error}"))
}

fn map_status(code: &str) -> Option<&'static str> {
    match code {
        "??" => Some("untracked"),
        "!!" => None,
        "U " | " U" | "UU" | "AA" | "DD" | "DU" | "UD" => Some("conflict"),
        _ => {
            let first = code.chars().next().unwrap_or(' ');
            match first {
                'A' => Some("added"),
                'M' | 'T' => Some("modified"),
                'D' => Some("deleted"),
                'R' | 'C' => Some("renamed"),
                _ => match code.chars().nth(1) {
                    Some('M') | Some('T') => Some("modified"),
                    Some('D') => Some("deleted"),
                    Some('A') => Some("added"),
                    Some('R') => Some("renamed"),
                    _ => Some("other"),
                },
            }
        }
    }
}

fn parse_branch(header: &str) -> String {
    let text = header.trim_start_matches("## ").trim();
    if let Some(rest) = text.strip_prefix("No commits yet on ") {
        return rest.trim().to_string();
    }
    if let Some(rest) = text.strip_prefix("Initial commit on ") {
        return rest.trim().to_string();
    }
    if let Some(rest) = text.strip_prefix("HEAD (no branch)") {
        return "HEAD".to_string();
    }
    text.split("...").next().unwrap_or(text).trim().to_string()
}

/// Ejecuta `git status --porcelain=v1 -b` en la carpeta indicada.
pub fn status(folder: &Path) -> Result<GitStatus, String> {
    if !folder.is_dir() {
        return Err("La carpeta no existe.".to_string());
    }
    let output = git_command(folder, &["status", "--porcelain=v1", "-b"])?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "La carpeta no es un repositorio Git o git falló: {}",
            stderr.trim()
        ));
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let mut branch = String::new();
    let mut changes = Vec::new();
    for (index, raw) in text.lines().enumerate() {
        if index == 0 && raw.starts_with("## ") {
            branch = parse_branch(raw);
            continue;
        }
        if raw.len() < 4 {
            continue;
        }
        let code = &raw[..2];
        let Some(status) = map_status(code) else {
            continue;
        };
        let path = raw[3..].to_string();
        let path = match path.split_once(" -> ") {
            Some((_from, to)) => to.to_string(),
            None => path,
        };
        changes.push(GitChange {
            path,
            status: status.to_string(),
        });
    }
    Ok(GitStatus { branch, changes })
}

/// Contenido del archivo en HEAD (`git show HEAD:./archivo`). `None` si no
/// hay commits, el archivo no está en HEAD o la carpeta no es un repositorio.
pub fn head_text(path: &Path) -> Result<Option<String>, String> {
    let Some(parent) = path.parent() else {
        return Ok(None);
    };
    let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
        return Ok(None);
    };
    if !parent.is_dir() {
        return Ok(None);
    }
    let spec = format!("HEAD:./{name}");
    let output = git_command(parent, &["show", &spec])?;
    if !output.status.success() {
        return Ok(None);
    }
    Ok(Some(String::from_utf8_lossy(&output.stdout).into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::sync::atomic::{AtomicU64, Ordering};

    static COUNTER: AtomicU64 = AtomicU64::new(0);

    fn git_available() -> bool {
        Command::new("git")
            .arg("--version")
            .output()
            .map(|out| out.status.success())
            .unwrap_or(false)
    }

    fn temp_repo(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "nextpad-git-{}-{}-{}",
            name,
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn git(dir: &Path, args: &[&str]) -> bool {
        git_command(dir, args)
            .map(|out| out.status.success())
            .unwrap_or(false)
    }

    #[test]
    fn status_and_head_text_on_temp_repo() {
        if !git_available() {
            return;
        }
        let dir = temp_repo("repo");
        assert!(git(&dir, &["init"]));
        assert!(git(&dir, &["config", "user.email", "test@example.com"]));
        assert!(git(&dir, &["config", "user.name", "Test"]));
        fs::write(dir.join("uno.txt"), "linea 1\nlinea 2\n").unwrap();
        assert!(git(&dir, &["add", "uno.txt"]));
        assert!(git(&dir, &["commit", "-m", "inicial"]));

        let clean = status(&dir).unwrap();
        assert!(!clean.branch.is_empty());
        assert!(clean.changes.is_empty());

        fs::write(dir.join("uno.txt"), "linea 1\nlinea 2 cambiada\n").unwrap();
        fs::write(dir.join("nuevo.txt"), "hola\n").unwrap();
        fs::write(dir.join("borrado.txt"), "x\n").unwrap();
        assert!(git(&dir, &["add", "borrado.txt"]));
        assert!(git(&dir, &["commit", "-m", "borrado"]));
        fs::remove_file(dir.join("borrado.txt")).unwrap();

        let dirty = status(&dir).unwrap();
        let status_of = |name: &str| {
            dirty
                .changes
                .iter()
                .find(|change| change.path.ends_with(name))
                .map(|change| change.status.clone())
        };
        assert_eq!(status_of("uno.txt").as_deref(), Some("modified"));
        assert_eq!(status_of("nuevo.txt").as_deref(), Some("untracked"));
        assert_eq!(status_of("borrado.txt").as_deref(), Some("deleted"));

        let head = head_text(&dir.join("uno.txt")).unwrap();
        assert_eq!(head.as_deref(), Some("linea 1\nlinea 2\n"));
        let missing = head_text(&dir.join("nuevo.txt")).unwrap();
        assert!(missing.is_none());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn status_reports_error_outside_repo() {
        if !git_available() {
            return;
        }
        let dir = temp_repo("norepo");
        let result = status(&dir);
        assert!(result.is_err());
        let missing = status(&dir.join("no-existe"));
        assert!(missing.is_err());
        assert!(head_text(&dir.join("archivo.txt")).unwrap().is_none());
        let _ = fs::remove_dir_all(&dir);
    }
}
