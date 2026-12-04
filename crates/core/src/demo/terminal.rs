use serde_json::{Value, json};

use super::dispatch::{Answer, flagged, number};
use super::surface::Row;
use super::world::World;
use crate::board::places;
use crate::cli::surface::Size;

const PROJECTION: u64 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct Viewed {
    pub(super) size: Size,
    pub(super) claims: bool,
}

pub(super) fn claimed(world: &mut World, argv: &[String]) -> Answer {
    let Some(view) = number::<u64>(argv, "--view") else { return Answer::unknown(argv) };
    let Some(viewed) = world.views.get_mut(&view) else { return Answer::failed(format!("error: no view {view}")) };
    if flagged(argv, "--claim") {
        viewed.claims = true;
    } else if flagged(argv, "--no-claim") {
        viewed.claims = false;
    }
    Answer::printed(String::new())
}

impl World {
    pub(super) fn screen(&self, pane: u64, cols: u16) -> Vec<Row> {
        self.asked(pane, cols).or_else(|| self.printed.get(&pane).cloned()).unwrap_or_default()
    }

    pub(super) fn view(&self, tab: u64, size: Size) -> String {
        let claims = self.views.get(&tab).is_none_or(|viewed| viewed.claims);
        let mut line = serde_json::to_value(&self.session).expect("a snapshot always serializes");
        line["view"] = json!({
            "id": tab,
            "projection": PROJECTION,
            "active": true,
            "cols": size.cols,
            "rows": size.rows,
            "shown": self.shown(tab),
            "controls": claims,
            "visible": true,
            "claims": claims,
        });
        line.to_string()
    }

    fn shown(&self, tab: u64) -> Value {
        places(&self.session).find(|place| place.tab.id == tab).map_or_else(
            || json!({}),
            |place| json!({ "project": place.project.id, "workspace": place.workspace.id, "tab": tab, "pane": place.pane.id }),
        )
    }
}

#[cfg(test)]
mod tests;
