use std::time::Duration;

use tokio::time::Instant;

use super::clock;
use super::messages::{ASSISTANT, USER};
use super::world::{World, reply, tabs};
use crate::board::places;

pub(super) const WORKING: &str = "working";
pub(super) const DONE: &str = "done";
pub(super) const IDLE: &str = "idle";
const SHORTEST: u64 = 2;
const SPREAD: u64 = 3;

pub(super) fn thinking(seed: u64) -> Duration {
    Duration::from_secs(SHORTEST + seed % SPREAD)
}

impl World {
    pub(super) fn sent(&mut self, pane: u64, text: &str) {
        if !text.is_empty() && self.runs_agent(pane) {
            self.said(pane, USER, text.to_owned());
        }
        self.worked(pane, IDLE);
    }

    pub(super) fn worked(&mut self, pane: u64, then: &'static str) {
        let thinking = thinking(pane + self.turn(pane));
        if self.moved(pane, WORKING) {
            self.due.insert(pane, (Instant::now() + thinking, then));
        }
    }

    pub(super) fn seen(&mut self, pane: u64) {
        let done =
            places(&self.session).any(|place| place.pane.id == pane && place.pane.status.as_deref() == Some(DONE));
        if done {
            self.moved(pane, IDLE);
        }
    }

    pub(super) fn settle(&mut self) {
        let now = Instant::now();
        let over: Vec<(u64, &str)> =
            self.due.iter().filter(|&(_, (at, _))| *at <= now).map(|(&pane, &(_, then))| (pane, then)).collect();
        for (pane, then) in over {
            self.due.remove(&pane);
            *self.turns.entry(pane).or_default() += 1;
            self.said(pane, ASSISTANT, reply(&self.replies, pane, self.turn(pane)));
            self.replied.insert(pane, self.now());
            self.moved(pane, then);
        }
        self.settle_bots(now);
    }

    pub(super) fn next_due(&self) -> Option<Instant> {
        self.due.values().map(|&(at, _)| at).min()
    }

    pub(super) fn woken_at(&self) -> Option<Instant> {
        self.next_due().into_iter().chain(self.bots.due()).min()
    }

    fn turn(&self, pane: u64) -> u64 {
        self.turns.get(&pane).copied().unwrap_or_default()
    }

    fn moved(&mut self, pane: u64, to: &str) -> bool {
        let since = Some(clock::iso(self.now()));
        let Some(tab) =
            tabs(&mut self.session).find(|tab| tab.panes.iter().any(|seen| seen.id == pane && seen.agent.is_some()))
        else {
            return false;
        };
        let status = Some(to.to_owned());
        tab.panes.iter_mut().filter(|seen| seen.id == pane).for_each(|seen| {
            seen.status.clone_from(&status);
            seen.since.clone_from(&since);
        });
        tab.status = status;
        self.revised();
        true
    }
}

#[cfg(test)]
mod tests;
