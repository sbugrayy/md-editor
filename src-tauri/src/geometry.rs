//! Remembering where windows were, and placing new ones sensibly.

use std::collections::HashMap;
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

/// How much of the title-bar strip (100×30 at the window's corner) lies on monitor `m`.
/// Windows reports positions a few px outside the screen for edge-snapped windows, so this
/// asks for overlap, not containment.
fn title_overlap(m: &Rect, g: &Geometry) -> f64 {
    let w = (g.x + 100.0).min(m.x + m.width) - g.x.max(m.x);
    let h = (g.y + 30.0).min(m.y + m.height) - g.y.max(m.y);
    if w >= 40.0 && h >= 20.0 {
        w * h
    } else {
        0.0
    }
}

/// Where a new window goes. `None` keeps the default (900×700, centred).
/// A saved spot whose title-bar corner is on no monitor is re-centred on the primary monitor and
/// shrunk to fit; a spot already taken by another window moves 30 px right and down.
pub fn place(saved: Option<Geometry>, monitors: &[Rect], primary: Rect, taken: &[(f64, f64)]) -> Option<Geometry> {
    let mut g = saved?;
    let home = monitors
        .iter()
        .map(|m| (title_overlap(m, &g), m))
        .filter(|(area, _)| *area > 0.0)
        .max_by(|a, b| a.0.total_cmp(&b.0))
        .map(|(_, m)| *m);
    match home {
        Some(m) => {
            g.width = g.width.min(m.width);
            g.height = g.height.min(m.height);
        }
        None => {
            g.width = g.width.min(primary.width * 0.9);
            g.height = g.height.min(primary.height * 0.9);
            g.x = primary.x + (primary.width - g.width) / 2.0;
            g.y = primary.y + (primary.height - g.height) / 2.0;
        }
    }
    while taken.iter().any(|&(x, y)| (x - g.x).abs() <= 1.0 && (y - g.y).abs() <= 1.0) {
        g.x += STEP;
        g.y += STEP;
    }
    Some(g)
}

fn moved(a: &Geometry, b: &Geometry) -> bool {
    (a.x - b.x).abs() > 1.0 || (a.y - b.y).abs() > 1.0 || (a.width - b.width).abs() > 1.0 || (a.height - b.height).abs() > 1.0
}

/// Per-window geometry since the window was shown. A window only counts once the user has
/// moved or resized it, so the events a window fires when it first appears (e.g. at a
/// cascaded spot) never become the remembered geometry.
#[derive(Default)]
pub struct Tracker {
    windows: HashMap<String, (Geometry, Geometry)>,
}

impl Tracker {
    pub fn observe(&mut self, label: &str, g: Geometry) {
        self.windows.entry(label.to_string()).and_modify(|(_, last)| *last = g).or_insert((g, g));
    }

    /// The closing window's geometry, if the user changed it.
    pub fn closed(&mut self, label: &str) -> Option<Geometry> {
        let (first, last) = self.windows.remove(label)?;
        moved(&first, &last).then_some(last)
    }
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
    fn left_edge_snapped_window_is_kept() {
        let saved = g(-7.0, 0.0, 960.0, 1032.0);
        assert_eq!(place(Some(saved), &[SCREEN], SCREEN, &[]), Some(saved));
    }

    #[test]
    fn window_snapped_to_second_monitor_edge_stays_there() {
        let right = Rect { x: 1920.0, y: 0.0, width: 2560.0, height: 1440.0 };
        let saved = g(1913.0, 0.0, 1280.0, 1400.0);
        assert_eq!(place(Some(saved), &[SCREEN, right], SCREEN, &[]), Some(saved));
    }

    #[test]
    fn oversized_window_is_shrunk_to_its_monitor() {
        let placed = place(Some(g(10.0, 10.0, 2500.0, 1600.0)), &[SCREEN], SCREEN, &[]).unwrap();
        assert!(placed.width <= 1920.0 && placed.height <= 1080.0, "{placed:?}");
    }

    #[test]
    fn tracker_ignores_a_window_that_was_never_moved() {
        let mut t = Tracker::default();
        t.observe("doc-1", g(130.0, 110.0, 900.0, 700.0)); // shown at its cascaded spot
        t.observe("doc-1", g(130.0, 110.0, 900.0, 700.0));
        assert_eq!(t.closed("doc-1"), None);
    }

    #[test]
    fn tracker_returns_the_closing_windows_own_geometry() {
        let mut t = Tracker::default();
        t.observe("doc-0", g(100.0, 80.0, 900.0, 700.0));
        t.observe("doc-0", g(300.0, 200.0, 1000.0, 750.0)); // user moved it
        t.observe("doc-1", g(130.0, 110.0, 900.0, 700.0));
        t.observe("doc-1", g(500.0, 400.0, 900.0, 700.0)); // and this one too, later
        assert_eq!(t.closed("doc-0"), Some(g(300.0, 200.0, 1000.0, 750.0)));
        assert_eq!(t.closed("doc-0"), None);
        assert_eq!(t.closed("doc-1"), Some(g(500.0, 400.0, 900.0, 700.0)));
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
