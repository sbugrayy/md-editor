//! Reading and writing Markdown files.

use std::fs;
use std::path::{Path, PathBuf};

/// (modified time in ms since the Unix epoch, size in bytes), or None if the file is missing.
/// Used to notice when another program changes the open document.
pub fn stamp(path: &Path) -> Option<(u64, u64)> {
    let meta = fs::metadata(path).ok()?;
    let modified = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis() as u64);
    Some((modified, meta.len()))
}

/// Reads a UTF-8 text file. A BOM, if present, stays in the returned string.
/// Non-UTF-8 files are rejected so that saving can never corrupt them.
pub fn read_text(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    String::from_utf8(bytes).map_err(|_| "File is not valid UTF-8 text".to_string())
}

/// Creates an empty Markdown file at `path` (adding ".md" if it has no extension) unless one is already
/// there; an existing file is never truncated. Returns the path that was used.
pub fn create_empty(path: &Path) -> Result<PathBuf, String> {
    let mut target = path.to_path_buf();
    if target.extension().is_none() {
        target.set_extension("md");
    }
    match fs::OpenOptions::new().write(true).create_new(true).open(&target) {
        Ok(_) => Ok(target),
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => Ok(target),
        Err(e) => Err(e.to_string()),
    }
}

/// Writes via a temp file in the same directory and a rename, so a crash mid-write
/// never leaves a half-written document. Symlinks are followed; read-only files are refused.
pub fn write_text_atomic(path: &Path, contents: &str) -> Result<(), String> {
    let target: PathBuf = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let existing = fs::metadata(&target).ok();
    if let Some(meta) = &existing {
        if meta.permissions().readonly() {
            return Err("File is read-only".to_string());
        }
    }
    let dir = target.parent().ok_or("Invalid file path")?;
    let name = target.file_name().ok_or("Invalid file path")?.to_string_lossy();
    let tmp = dir.join(format!(".{name}.mdot.tmp"));
    let result = (|| {
        fs::write(&tmp, contents)?;
        if let Some(meta) = &existing {
            fs::set_permissions(&tmp, meta.permissions())?;
        }
        fs::rename(&tmp, &target)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result.map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::Path;

    #[test]
    fn stamp_changes_when_file_changes() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("a.md");
        fs::write(&p, "one").unwrap();
        let first = stamp(&p).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(&p, "two two").unwrap();
        let second = stamp(&p).unwrap();
        assert_ne!(first, second);
        assert_eq!(second.1, 7);
    }

    #[test]
    fn create_empty_makes_an_empty_md_file() {
        let dir = tempfile::tempdir().unwrap();
        let made = create_empty(&dir.path().join("notes")).unwrap();
        assert_eq!(made, dir.path().join("notes.md"));
        assert_eq!(fs::read_to_string(&made).unwrap(), "");
    }

    #[test]
    fn create_empty_never_truncates_an_existing_file() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("keep.md");
        fs::write(&p, "precious").unwrap();
        assert_eq!(create_empty(&p).unwrap(), p);
        assert_eq!(fs::read_to_string(&p).unwrap(), "precious");
    }

    #[test]
    fn create_empty_reports_a_missing_folder() {
        assert!(create_empty(Path::new("/definitely/not/here/a.md")).is_err());
    }

    #[test]
    fn stamp_none_for_missing_file() {
        assert_eq!(stamp(Path::new("/definitely/not/here.md")), None);
    }

    #[test]
    fn read_text_keeps_bom() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("a.md");
        fs::write(&p, "\u{FEFF}# hi\r\n").unwrap();
        assert_eq!(read_text(&p).unwrap(), "\u{FEFF}# hi\r\n");
    }

    #[test]
    fn read_text_rejects_invalid_utf8() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("cp1254.md");
        fs::write(&p, [0x66u8, 0xFD, 0x0A]).unwrap();
        assert_eq!(read_text(&p).unwrap_err(), "File is not valid UTF-8 text");
    }

    #[test]
    fn write_text_atomic_replaces_contents_and_leaves_no_temp() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("a.md");
        fs::write(&p, "old").unwrap();
        write_text_atomic(&p, "new\r\n").unwrap();
        assert_eq!(fs::read_to_string(&p).unwrap(), "new\r\n");
        let names: Vec<_> = fs::read_dir(dir.path()).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(names, vec![std::ffi::OsString::from("a.md")]);
    }

    #[test]
    fn write_text_fails_in_missing_dir() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("gone").join("a.md");
        assert!(write_text_atomic(&p, "x").is_err());
    }

    #[test]
    fn write_text_refuses_readonly_file() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("ro.md");
        fs::write(&p, "keep").unwrap();
        let mut perms = fs::metadata(&p).unwrap().permissions();
        perms.set_readonly(true);
        fs::set_permissions(&p, perms).unwrap();
        assert_eq!(write_text_atomic(&p, "x").unwrap_err(), "File is read-only");
        assert_eq!(fs::read_to_string(&p).unwrap(), "keep");
    }

    #[cfg(unix)]
    #[test]
    fn write_text_atomic_follows_symlink() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("real.md");
        let link = dir.path().join("link.md");
        fs::write(&target, "old").unwrap();
        std::os::unix::fs::symlink(&target, &link).unwrap();
        write_text_atomic(&link, "new").unwrap();
        assert!(fs::symlink_metadata(&link).unwrap().file_type().is_symlink());
        assert_eq!(fs::read_to_string(&target).unwrap(), "new");
    }
}
