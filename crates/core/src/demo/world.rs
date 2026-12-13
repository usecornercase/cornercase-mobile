use std::collections::{HashMap, HashSet};
use std::time::SystemTime;

use tokio::sync::watch;
use tokio::time::Instant;

use super::bots::{self, Bots};
use super::changes::{self, Diffs};
use super::clock;
use super::data;
use super::files::Tree;
use super::messages::{ASSISTANT, Said};
use super::pull_request::{self, Pulled};
use super::question::Question;
use super::scheduled::{self, Queued};
use super::surface::Row;
use super::terminal::Viewed;
use crate::board::places;
use crate::cli::contract::served;
use crate::cli::status::{Snapshot, Tab};
use crate::cli::todo::TodoItem;

pub(super) const BOOT: &str = "demo";

pub(crate) struct World {
    pub(super) session: Snapshot,
    pub(super) said: HashMap<u64, Vec<Said>>,
    pub(super) replied: HashMap<u64, SystemTime>,
    pub(super) replies: Vec<String>,
    pub(super) turns: HashMap<u64, u64>,
    pub(super) due: HashMap<u64, (Instant, &'static str)>,
    pub(super) questions: Vec<Question>,
    pub(super) printed: HashMap<u64, Vec<Row>>,
    pub(super) views: HashMap<u64, Viewed>,
    pub(super) trees: Vec<Tree>,
    pub(super) diffs: Vec<Diffs>,
    pub(super) seen: HashSet<(u64, String)>,
    pub(super) kept: HashMap<u64, Vec<Tab>>,
    pub(super) queued: Vec<Queued>,
    pub(super) pulls: Vec<Pulled>,
    pub(super) todos: Vec<TodoItem>,
    pub(super) bots: Bots,
    pub(super) offset: i64,
    pub(super) told: watch::Sender<u64>,
    issued: u64,
    pastes: u64,
    entered: SystemTime,
    started: Instant,
}

impl Default for World {
    fn default() -> Self {
        Self::local(0)
    }
}

impl World {
    pub(super) fn local(offset: i64) -> Self {
        let entered = SystemTime::now();
        let mut session = sample();
        let trees = data::trees();
        let diffs = changes::diffs(data::changes(), &trees);
        let issued = last_id(&session);
        let changed: HashMap<u64, SystemTime> =
            data::ages().map(|(pane, ago)| (pane, entered.checked_sub(ago).unwrap_or(entered))).collect();
        let pulls = pull_request::listed(&mut session, data::pulls());
        dated(&mut session, &changed);
        let replies = data::replies();
        let said = seeded(&session, &changed, &replies);
        Self {
            told: watch::Sender::new(session.revision),
            session,
            said,
            replied: HashMap::new(),
            replies,
            turns: HashMap::new(),
            due: HashMap::new(),
            questions: data::questions(),
            printed: data::terminals(),
            views: HashMap::new(),
            trees,
            diffs,
            seen: HashSet::new(),
            kept: HashMap::new(),
            queued: scheduled::entries(data::scheduled(), entered, offset),
            pulls,
            todos: data::todos(),
            bots: bots::sampled(data::bots(), entered),
            offset,
            issued,
            pastes: 0,
            entered,
            started: Instant::now(),
        }
    }
}

fn last_id(session: &Snapshot) -> u64 {
    let ids = places(session).flat_map(|place| [place.project.id, place.workspace.id, place.tab.id, place.pane.id]);
    ids.max().unwrap_or_default()
}

fn sample() -> Snapshot {
    Snapshot {
        boot: BOOT.to_owned(),
        revision: 1,
        version: served::version().to_owned(),
        groups: Vec::new(),
        projects: data::projects(),
    }
}

fn dated(session: &mut Snapshot, changed: &HashMap<u64, SystemTime>) {
    for pane in tabs(session).flat_map(|tab| tab.panes.iter_mut()) {
        pane.since = changed.get(&pane.id).map(|time| clock::iso(*time));
    }
}

pub(super) fn tabs(session: &mut Snapshot) -> impl Iterator<Item = &mut Tab> {
    let workspaces = session.projects.iter_mut().flat_map(|project| project.workspaces.iter_mut());
    workspaces.flat_map(|workspace| workspace.tabs.iter_mut())
}

fn seeded(session: &Snapshot, changed: &HashMap<u64, SystemTime>, replies: &[String]) -> HashMap<u64, Vec<Said>> {
    let agents = places(session).filter(|place| place.pane.agent.is_some()).map(|place| place.pane.id);
    let aged = agents.filter_map(|pane| Some((pane, *changed.get(&pane)?)));
    aged.map(|(pane, written)| (pane, vec![Said::new(ASSISTANT, reply(replies, pane, 0), written)])).collect()
}

pub(super) fn reply(replies: &[String], pane: u64, turn: u64) -> String {
    let at = usize::try_from(pane + turn).unwrap_or_default();
    replies[at % replies.len()].clone()
}

impl World {
    pub(super) fn contract(&self) -> String {
        served::descriptor(&self.session.boot).to_string()
    }

    pub(super) fn now(&self) -> SystemTime {
        self.entered + self.started.elapsed()
    }

    pub(super) fn revised(&mut self) {
        self.session.revision += 1;
        self.told.send_replace(self.session.revision);
    }

    pub(super) fn issue(&mut self) -> u64 {
        self.issued += 1;
        self.issued
    }

    pub(super) fn pasted(&mut self) -> u64 {
        self.pastes += 1;
        self.pastes
    }

    pub(super) fn shown_project(&self) -> Option<u64> {
        self.session.projects.first().map(|project| project.id)
    }
}
