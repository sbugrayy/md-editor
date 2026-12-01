//! Remembering where windows were, and placing new ones sensibly.

use std::path::Path;

use serde::{Deserialize, Serialize};

/// A window's position and inner size, in logical pixels.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Geometry {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// A monitor's area in logical pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

const FILE: &str = "window.json";
const STEP: f64 = 30.0;

fn contains(m: &Rect, x: f64, y: f64, w: f64, h: f64) -> bool {
    x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height
}

/// Where a new window goes. `None` keeps the default (900×700, centred).
/// A saved spot whose title-bar corner is on no monitor is re-centred on the primary monitor and
/// shrunk to fit; a spot already taken by another window moves 30 px right and down.
pub fn place(saved: Option<Geometry>, monitors: &[Rect], primary: Rect, taken: &[(f64, f64)]) -> Option<Geometry> {
    let mut g = saved?;
    if !monitors.iter().any(|m| contains(m, g.x, g.y, 100.0, 50.0)) {
        g.width = g.width.min(primary.width * 0.9);
        g.height = g.height.min(primary.height * 0.9);
        g.x = primary.x + (primary.width - g.width) / 2.0;
        g.y = primary.y + (primary.height - g.height) / 2.0;
    }
    while taken.iter().any(|&(x, y)| (x - g.x).abs() <= 1.0 && (y - g.y).abs() <= 1.0) {
        g.x += STEP;
        g.y += STEP;
    }
    Some(g)
}

pub fn load(dir: &Path) -> Option<Geometry> {
    let text = std::fs::read_to_string(dir.join(FILE)).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn save(dir: &Path, geometry: &Geometry) {
    if std::fs::create_dir_all(dir).is_ok() {
        if let Ok(text) = serde_json::to_string(geometry) {
            let _ = std::fs::write(dir.join(FILE), text);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = Rect { x: 0.0, y: 0.0, width: 1920.0, height: 1080.0 };

    fn g(x: f64, y: f64, w: f64, h: f64) -> Geometry {
        Geometry { x, y, width: w, height: h }
    }

    #[test]
    fn none_saved_gives_none() {
        assert_eq!(place(None, &[SCREEN], SCREEN, &[]), None);
    }

    #[test]
    fn saved_on_screen_is_kept() {
        let saved = g(100.0, 80.0, 1000.0, 800.0);
        assert_eq!(place(Some(saved), &[SCREEN], SCREEN, &[]), Some(saved));
    }

    #[test]
    fn offscreen_saved_position_is_centred_and_clamped() {
        let placed = place(Some(g(5000.0, 100.0, 2400.0, 1300.0)), &[SCREEN], SCREEN, &[]).unwrap();
        assert!(placed.width <= 0.9 * 1920.0 + 0.01);
        assert!(placed.height <= 0.9 * 1080.0 + 0.01);
        assert!((placed.x - (1920.0 - placed.width) / 2.0).abs() < 0.01);
        assert!((placed.y - (1080.0 - placed.height) / 2.0).abs() < 0.01);
    }

    #[test]
    fn second_monitor_position_is_kept_while_connected() {
        let right = Rect { x: 1920.0, y: 0.0, width: 2560.0, height: 1440.0 };
        let saved = g(2200.0, 100.0, 900.0, 700.0);
        assert_eq!(place(Some(saved), &[SCREEN, right], SCREEN, &[]), Some(saved));
    }

    #[test]
    fn taken_position_is_offset_by_30() {
        let saved = g(100.0, 80.0, 900.0, 700.0);
        let placed = place(Some(saved), &[SCREEN], SCREEN, &[(100.0, 80.0), (130.5, 110.0)]).unwrap();
        assert_eq!((placed.x, placed.y), (160.0, 140.0));
    }

    #[test]
    fn load_save_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        let geom = g(10.0, 20.0, 800.0, 600.0);
        save(dir.path(), &geom);
        assert_eq!(load(dir.path()), Some(geom));
    }

    #[test]
    fn load_ignores_corrupt_file() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("window.json"), "{oops").unwrap();
        assert_eq!(load(dir.path()), None);
        assert_eq!(load(&dir.path().join("missing")), None);
    }
}
