use serde::Deserialize;

use crate::cli::status::Snapshot;
use crate::cli::surface::{Size, on_tab};

#[expect(clippy::struct_excessive_bools, reason = "mirrors the flags of cornercase's view line")]
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(default)]
pub struct ViewInfo {
    pub id: u64,
    pub projection: u64,
    pub active: bool,
    pub cols: Option<u16>,
    pub rows: Option<u16>,
    pub shown: Shown,
    pub controls: bool,
    pub visible: bool,
    pub claims: bool,
}

impl Default for ViewInfo {
    fn default() -> Self {
        Self {
            id: 0,
            projection: 0,
            active: false,
            cols: None,
            rows: None,
            shown: Shown::default(),
            controls: false,
            visible: true,
            claims: true,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(default)]
pub struct Shown {
    pub project: Option<u64>,
    pub workspace: Option<u64>,
    pub tab: Option<u64>,
    pub pane: Option<u64>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(default)]
pub struct ViewLine {
    #[serde(flatten)]
    pub snapshot: Snapshot,
    pub view: ViewInfo,
}

pub(crate) fn argv(tab: u64, size: Size, claims: bool) -> Vec<String> {
    let mut argv = vec!["view".to_owned()];
    argv.extend(on_tab(tab, size));
    if !claims {
        argv.push("--no-claim".to_owned());
    }
    argv
}

pub(crate) fn claim_args(view: u64, claims: bool) -> Vec<String> {
    let claim = if claims { "--claim" } else { "--no-claim" };
    ["view-set", "--view", &view.to_string(), claim].map(str::to_owned).into()
}

#[cfg(test)]
mod tests;
