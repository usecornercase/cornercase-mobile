use std::collections::HashMap;
use std::{iter, mem};

use super::chat::IDLE;
use super::clock;
use super::dispatch::{Answer, flagged, json, valued};
use super::world::World;
use crate::board::{Place, places};
use crate::cli::close::{AgentClosing, PaneRef};
use crate::cli::status::Tab;

mod reopen;

pub(super) use reopen::reopened;

pub(super) fn answer(world: &mut World, pane: u64, argv: &[String]) -> Answer {
    let asked = flagged(argv, "--agent") && flagged(argv, "--json");
    let same_boot = valued(argv, "--boot") == Some(world.session.boot.as_str());
    let Some(closing) = world.closing(pane).filter(|_| asked && same_boot) else { return Answer::unknown(argv) };
    if flagged(argv, "--check") {
        return Answer::printed(json(&closing));
    }
    if let Some(refusal) = unconfirmed(&closing, argv) {
        return Answer::failed(refusal);
    }
    world.closed(&closing.tabs, flagged(argv, "--keep"));
    let closed_agents = world.kept_agents(closing.workspace);
    Answer::printed(json(&AgentClosing { closed: true, closed_agents, ..closing }))
}

fn unconfirmed(closing: &AgentClosing, argv: &[String]) -> Option<String> {
    let stops: Vec<u64> = closing.stops.iter().map(|stop| stop.pane).collect();
    let (tabs, stops) = (added(&closing.tabs, argv, "--tabs"), added(&stops, argv, "--stops"));
    let named: Vec<String> = [named("close tab", "close tabs", &tabs), named("stop pane", "stop panes", &stops)]
        .into_iter()
        .flatten()
        .collect();
    if named.is_empty() {
        return None;
    }
    let (were, pane) = (if tabs.len() + stops.len() == 1 { "was" } else { "were" }, closing.pane);
    Some(format!(
        "Error: closing pane {pane} would now also {}, which {were} not confirmed; nothing was closed: \
         check again with `cornercase close --agent --pane {pane} --check`",
        named.join(" and ")
    ))
}

fn added(now: &[u64], argv: &[String], flag: &str) -> Vec<u64> {
    let Some(confirmed) = valued(argv, flag) else { return Vec::new() };
    let confirmed: Vec<u64> = confirmed.split(',').filter_map(|id| id.parse().ok()).collect();
    now.iter().copied().filter(|id| !confirmed.contains(id)).collect()
}

fn named(one: &str, several: &str, ids: &[u64]) -> Option<String> {
    let listed = ids.iter().map(u64::to_string).collect::<Vec<_>>().join(", ");
    match ids.len() {
        0 => None,
        1 => Some(format!("{one} {listed}")),
        _ => Some(format!("{several} {listed}")),
    }
}

fn cut_short(tabs: &mut [Tab], cut: &[u64], since: &str) {
    let idle = Some(IDLE.to_owned());
    for tab in tabs.iter_mut().filter(|tab| tab.panes.iter().any(|pane| cut.contains(&pane.id))) {
        let panes = tab.panes.iter_mut().filter(|pane| cut.contains(&pane.id));
        panes.for_each(|pane| {
            pane.status.clone_from(&idle);
            pane.since = Some(since.to_owned());
        });
        tab.status.clone_from(&idle);
    }
}

fn reference(place: &Place) -> PaneRef {
    PaneRef {
        agent: place.pane.agent.clone(),
        pane: place.pane.id,
        project: place.project.id,
        tab: place.tab.id,
        workspace: place.workspace.id,
    }
}

impl World {
    fn closing(&self, pane: u64) -> Option<AgentClosing> {
        let root = places(&self.session).find(|place| place.pane.id == pane)?;
        let agent = root.pane.agent.clone()?;
        let parents: HashMap<u64, u64> =
            places(&self.session).filter_map(|place| Some((place.pane.id, place.pane.parent?))).collect();
        let under = |place: &Place| {
            iter::successors(Some(place.pane.id), |seen| parents.get(seen).copied()).any(|seen| seen == pane)
        };
        let stops: Vec<PaneRef> = places(&self.session).filter(under).map(|place| reference(&place)).collect();
        let mut tabs: Vec<u64> = stops.iter().map(|stop| stop.tab).collect();
        tabs.dedup();
        Some(AgentClosing {
            pane,
            agent,
            project: root.project.id,
            workspace: root.workspace.id,
            tabs,
            stops,
            closed_agents: self.kept_agents(root.workspace.id),
            ..AgentClosing::default()
        })
    }

    fn closed(&mut self, tabs: &[u64], keep: bool) {
        let gone: Vec<u64> =
            places(&self.session).filter(|place| tabs.contains(&place.tab.id)).map(|place| place.pane.id).collect();
        let cut: Vec<u64> = gone.iter().copied().filter(|pane| self.due.contains_key(pane)).collect();
        let since = clock::iso(self.now());
        let workspaces = self.session.projects.iter_mut().flat_map(|project| project.workspaces.iter_mut());
        for workspace in workspaces {
            let (mut closing, left): (Vec<Tab>, Vec<Tab>) =
                mem::take(&mut workspace.tabs).into_iter().partition(|tab| tabs.contains(&tab.id));
            workspace.tabs = left;
            if keep && !closing.is_empty() {
                cut_short(&mut closing, &cut, &since);
                self.kept.entry(workspace.id).or_default().extend(closing);
            }
        }
        self.due.retain(|pane, _| !gone.contains(pane));
        if !keep {
            self.printed.retain(|pane, _| !gone.contains(pane));
        }
        self.revised();
    }

    fn kept_agents(&self, workspace: u64) -> u64 {
        let tabs = self.kept.get(&workspace).map_or(&[][..], Vec::as_slice);
        let agents = tabs.iter().flat_map(|tab| &tab.panes).filter(|pane| pane.agent.is_some());
        u64::try_from(agents.count()).unwrap_or(u64::MAX)
    }
}

#[cfg(test)]
mod tests;
