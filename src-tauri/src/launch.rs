//! Turning process arguments into files to open.

use std::path::PathBuf;

/// Files named on the command line: skips argv[0] and flags (macOS adds `-psn_…`),
/// accepts `file://` URLs, and keeps only paths that are existing files.
pub fn paths_from_args<I: IntoIterator<Item = String>>(args: I) -> Vec<PathBuf> {
    args.into_iter()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .filter_map(|a| {
            if a.starts_with("file://") {
                url::Url::parse(&a).ok()?.to_file_path().ok()
            } else {
                Some(PathBuf::from(a))
            }
        })
        .filter(|p| p.is_file())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn s(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn skips_argv0_and_flags() {
        let dir = tempfile::tempdir().unwrap();
        let f = dir.path().join("a.md");
        fs::write(&f, "").unwrap();
        let fs_ = f.to_string_lossy().to_string();
        let out = paths_from_args(s(&["/usr/bin/md-editor", "-psn_0_123", &fs_]));
        assert_eq!(out, vec![f]);
    }

    #[test]
    fn accepts_file_urls() {
        let dir = tempfile::tempdir().unwrap();
        let f = dir.path().join("x y.md");
        fs::write(&f, "").unwrap();
        let url = url::Url::from_file_path(&f).unwrap().to_string();
        assert!(url.contains("%20"));
        assert_eq!(paths_from_args(s(&["app", &url])), vec![f]);
    }

    #[test]
    fn drops_missing_files() {
        assert!(paths_from_args(s(&["app", "/definitely/not/here.md"])).is_empty());
    }

    #[test]
    fn keeps_unicode_paths_with_spaces() {
        let dir = tempfile::tempdir().unwrap();
        let sub = dir.path().join("Notlarım");
        fs::create_dir(&sub).unwrap();
        let f = sub.join("a b.md");
        fs::write(&f, "").unwrap();
        let arg = f.to_string_lossy().to_string();
        assert_eq!(paths_from_args(s(&["app", &arg])), vec![f]);
    }

    #[test]
    fn ignores_directories() {
        let dir = tempfile::tempdir().unwrap();
        let arg = dir.path().to_string_lossy().to_string();
        assert!(paths_from_args(s(&["app", &arg])).is_empty());
    }
}
