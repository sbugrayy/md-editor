//! The read-only `mdimg` protocol that shows local images referenced by a document.

use std::path::{Path, PathBuf};
use tauri::http::{Response, StatusCode};

/// MIME type for supported image extensions; `None` means the file must not be served.
pub fn image_mime(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    Some(match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "avif" => "image/avif",
        _ => return None,
    })
}

/// Turns the URI path of an `mdimg` request back into a file path.
/// `convertFileSrc` percent-encodes the whole path, so the URI path is `/` + encoded path.
pub fn decode_image_path(uri_path: &str) -> PathBuf {
    let decoded = percent_encoding::percent_decode_str(uri_path).decode_utf8_lossy().into_owned();
    if let Some(rest) = decoded.strip_prefix('/') {
        let b = rest.as_bytes();
        let is_drive = b.len() >= 2 && b[0].is_ascii_alphabetic() && b[1] == b':';
        if rest.starts_with('/') || rest.starts_with("\\\\") || is_drive {
            return PathBuf::from(rest);
        }
    }
    PathBuf::from(decoded)
}

fn status(code: StatusCode) -> Response<Vec<u8>> {
    Response::builder().status(code).body(Vec::new()).unwrap()
}

/// 403 for anything that is not an image, 404 if missing, else the image bytes.
pub fn image_response(path: &Path) -> Response<Vec<u8>> {
    let Some(mime) = image_mime(path) else {
        return status(StatusCode::FORBIDDEN);
    };
    match std::fs::read(path) {
        Ok(bytes) => Response::builder()
            .status(StatusCode::OK)
            .header("Content-Type", mime)
            .body(bytes)
            .unwrap(),
        Err(_) => status(StatusCode::NOT_FOUND),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::{Path, PathBuf};

    #[test]
    fn image_mime_known_and_unknown() {
        assert_eq!(image_mime(Path::new("A.PNG")), Some("image/png"));
        assert_eq!(image_mime(Path::new("p.jpeg")), Some("image/jpeg"));
        assert_eq!(image_mime(Path::new("d.svg")), Some("image/svg+xml"));
        assert_eq!(image_mime(Path::new("x.md")), None);
        assert_eq!(image_mime(Path::new("id_rsa")), None);
    }

    #[test]
    fn decode_image_path_handles_unicode_and_spaces() {
        assert_eq!(decode_image_path("/tmp/G%C3%B6rsel%201.png"), PathBuf::from("/tmp/Görsel 1.png"));
        // convertFileSrc encodes the whole path, including its separators
        assert_eq!(decode_image_path("/%2Ftmp%2Fa%20b.png"), PathBuf::from("/tmp/a b.png"));
        assert_eq!(
            decode_image_path("/C%3A%5CUsers%5CAy%C5%9Fe%5Cg.png"),
            PathBuf::from("C:\\Users\\Ayşe\\g.png")
        );
    }

    #[test]
    fn decode_image_path_keeps_unc_paths() {
        assert_eq!(
            decode_image_path("/%5C%5Cnas%5Cdocs%5Ca.png"),
            PathBuf::from("\\\\nas\\docs\\a.png")
        );
    }

    #[test]
    fn decode_image_path_never_panics_on_odd_input() {
        assert_eq!(decode_image_path("%C3%B6.png"), PathBuf::from("ö.png"));
        assert_eq!(decode_image_path(""), PathBuf::from(""));
    }

    #[test]
    fn image_response_forbids_non_images() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("id_rsa");
        fs::write(&p, "secret").unwrap();
        let r = image_response(&p);
        assert_eq!(r.status(), 403);
        assert!(r.body().is_empty());
    }

    #[test]
    fn image_response_404_for_missing_image() {
        assert_eq!(image_response(Path::new("/no/such/pic.png")).status(), 404);
    }

    #[test]
    fn image_response_serves_png_with_type() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("pic.png");
        fs::write(&p, [0x89u8, b'P', b'N', b'G']).unwrap();
        let r = image_response(&p);
        assert_eq!(r.status(), 200);
        assert_eq!(r.headers()["Content-Type"], "image/png");
        assert_eq!(r.body(), &vec![0x89u8, b'P', b'N', b'G']);
    }
}
