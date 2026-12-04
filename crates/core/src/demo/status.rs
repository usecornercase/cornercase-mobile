use std::collections::HashMap;
use std::time::SystemTime;

use serde_json::json;

use super::clock;
use super::world::World;
use crate::board::{Place, places};

pub(super) struct Told {
    since: SystemTime,
    statuses: HashMap<u64, String>,
    replies: HashMap<u64, SystemTime>,
}

impl Told {
    pub(super) fn since(since: SystemTime) -> Self {
        Self { since, statuses: HashMap::new(), replies: HashMap::new() }
    }
}

impl World {
    pub(super) fn status(&self) -> String {
        serde_json::to_string(&self.session).expect("a snapshot always serializes")
    }

    pub(super) fn app(&self) -> String {
        let session = &self.session;
        json!({ "revision": session.revision, "version": session.version, "boot": session.boot, "todos": [], "queue": [] })
            .to_string()
    }

    pub(super) fn events(&self, told: &mut Told) -> Vec<String> {
        let changes = places(&self.session).filter_map(|place| Some((place.pane.id, self.changed(&place)?)));
        let mut lines: Vec<String> = changes
            .filter(|(pane, event)| told.statuses.insert(*pane, event.clone()).as_ref() != Some(event))
            .map(|(_, event)| event)
            .collect();
        lines.extend(places(&self.session).filter_map(|place| self.replied(&place, told)));
        lines
    }

    fn replied(&self, place: &Place, told: &mut Told) -> Option<String> {
        let (agent, replied) = (place.pane.agent.as_deref()?, *self.replied.get(&place.pane.id)?);
        if replied <= told.since || told.replies.insert(place.pane.id, replied) == Some(replied) {
            return None;
        }
        let event = json!({
            "time": clock::iso(replied),
            "event": "last-message",
            "agent": agent,
            "project": place.project.id,
            "workspace": place.workspace.id,
            "tab": place.tab.id,
            "pane": place.pane.id,
        });
        Some(event.to_string())
    }

    fn changed(&self, place: &Place) -> Option<String> {
        let (agent, changed) = (place.pane.agent.as_deref()?, self.changed.get(&place.pane.id)?);
        let event = json!({
            "time": clock::iso(*changed),
            "event": "status",
            "agent": agent,
            "from": null,
            "to": place.pane.status,
            "project": place.project.id,
            "workspace": place.workspace.id,
            "tab": place.tab.id,
            "pane": place.pane.id,
        });
        Some(event.to_string())
    }
}

#[cfg(test)]
mod tests;
