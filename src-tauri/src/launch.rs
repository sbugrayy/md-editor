//! Turning process arguments into files to open.

use std::ffi::OsString;
use std::path::{Path, PathBuf};

/// Files named on the command line: skips argv[0] and flags (macOS adds `-psn_…`),
/// accepts `file://` URLs, makes relative paths absolute against `cwd` (so images and
/// links resolve), and keeps only paths that are existing files. Non-UTF-8 names are fine.
pub fn paths_from_args<I: IntoIterator<Item = OsString>>(args: I, cwd: &Path) -> Vec<PathBuf> {
    args.into_iter()
        .skip(1)
        .filter_map(|arg| {
            let text = arg.to_string_lossy();
            if text.starts_with('-') {
                None
            } else if text.starts_with("file://") {
                url::Url::parse(&text).ok()?.to_file_path().ok()
            } else {
                Some(PathBuf::from(arg))
            }
        })
        .map(|p| if p.is_absolute() { p } else { cwd.join(p).components().collect() })
        .filter(|p| p.is_file())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn s(v: &[&str]) -> Vec<std::ffi::OsString> {
        v.iter().map(std::ffi::OsString::from).collect()
    }

    fn cwd() -> PathBuf {
        std::env::current_dir().unwrap()
    }

    #[test]
    fn skips_argv0_and_flags() {
        let dir = tempfile::tempdir().unwrap();
        let f = dir.path().join("a.md");
        fs::write(&f, "").unwrap();
        let fs_ = f.to_string_lossy().to_string();
        let out = paths_from_args(s(&["/usr/bin/md-editor", "-psn_0_123", &fs_]), &cwd());
        assert_eq!(out, vec![f]);
    }

    #[test]
    fn accepts_file_urls() {
        let dir = tempfile::tempdir().unwrap();
        let f = dir.path().join("x y.md");
        fs::write(&f, "").unwrap();
        let url = url::Url::from_file_path(&f).unwrap().to_string();
        assert!(url.contains("%20"));
        assert_eq!(paths_from_args(s(&["app", &url]), &cwd()), vec![f]);
    }

    #[test]
    fn drops_missing_files() {
        assert!(paths_from_args(s(&["app", "/definitely/not/here.md"]), &cwd()).is_empty());
    }

    #[test]
    fn keeps_unicode_paths_with_spaces() {
        let dir = tempfile::tempdir().unwrap();
        let sub = dir.path().join("Notlarım");
        fs::create_dir(&sub).unwrap();
        let f = sub.join("a b.md");
        fs::write(&f, "").unwrap();
        let arg = f.to_string_lossy().to_string();
        assert_eq!(paths_from_args(s(&["app", &arg]), &cwd()), vec![f]);
    }

    #[test]
    fn ignores_directories() {
        let dir = tempfile::tempdir().unwrap();
        let arg = dir.path().to_string_lossy().to_string();
        assert!(paths_from_args(s(&["app", &arg]), &cwd()).is_empty());
    }

    #[test]
    fn makes_relative_paths_absolute() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("notes.md"), "").unwrap();
        let out = paths_from_args(s(&["app", "notes.md", "./notes.md"]), dir.path());
        assert_eq!(out, vec![dir.path().join("notes.md"), dir.path().join("notes.md")]);
        assert!(out.iter().all(|p| p.is_absolute()));
    }

    #[cfg(unix)]
    #[test]
    fn accepts_non_utf8_file_names() {
        use std::os::unix::ffi::OsStringExt;
        let dir = tempfile::tempdir().unwrap();
        let name = std::ffi::OsString::from_vec(b"not\xffutf8.md".to_vec());
        let f = dir.path().join(&name);
        fs::write(&f, "").unwrap();
        let out = paths_from_args(vec!["app".into(), f.clone().into_os_string()], &cwd());
        assert_eq!(out, vec![f]);
    }
}
