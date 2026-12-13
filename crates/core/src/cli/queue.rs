use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::board::{places, shown};
use crate::cli::status::Snapshot;

pub mod add;

#[cfg(test)]
pub(crate) mod fixtures;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[expect(clippy::struct_excessive_bools, reason = "mirrors the flags of an entry of cornercase's queue")]
pub struct Scheduled {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub id: u64,
    pub label: String,
    pub project: String,
    pub agent: String,
    pub flow: Option<String>,
    pub state: String,
    pub reason: Option<String>,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub at: i64,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub next: Option<i64>,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub started: Option<i64>,
    pub repeat: Option<String>,
    pub paused: bool,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub routine: Option<u64>,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub pane: Option<u64>,
    pub unsent: bool,
    pub waits: bool,
    pub position: Option<u32>,
    pub why: Option<String>,
    pub machine: Option<String>,
    pub result: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct Shown {
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub started: Option<i64>,
    pub result: Option<Outcome>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct Outcome {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub at: i64,
    pub text: String,
    pub cut: bool,
    pub agent: Option<String>,
    pub branch: Option<String>,
    pub pull_request: Option<Pull>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct Pull {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub number: u64,
    pub title: String,
    pub url: String,
    pub state: String,
    pub checks: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Entry {
    id: u64,
    at: i64,
    label: String,
    agent: String,
    state: String,
    pane: Option<u64>,
    server: Option<String>,
    reason: Option<String>,
    repeat: Option<String>,
    paused: bool,
    flow: Option<String>,
    routine: Option<u64>,
    next: Option<i64>,
    started: Option<i64>,
    result_at: Option<i64>,
    unsent: bool,
    wait: Option<String>,
    place: Place,
    waiting: Option<Waiting>,
    there: Option<There>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Place {
    project: String,
    bot: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Waiting {
    position: Option<u32>,
    why: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct There {
    machine: Option<String>,
}

pub fn scheduled(app: &Value, session: Option<&Snapshot>) -> Vec<Scheduled> {
    let Some(listed) = app.get("queue").and_then(Value::as_array) else {
        return Vec::new();
    };
    listed
        .iter()
        .filter_map(|value| Entry::deserialize(value).ok())
        .filter(|entry| entry.place.bot.is_none())
        .map(|entry| entry.scheduled(session))
        .collect()
}

pub fn run_args(id: u64) -> Vec<String> {
    asked("run", id)
}

pub fn pause_args(id: u64) -> Vec<String> {
    asked("pause", id)
}

pub fn resume_args(id: u64) -> Vec<String> {
    asked("resume", id)
}

pub fn show_args(id: u64) -> Vec<String> {
    let mut argv = asked("show", id);
    argv.push("--json".to_owned());
    argv
}

fn asked(word: &str, id: u64) -> Vec<String> {
    ["queue", word, &id.to_string()].map(str::to_owned).into()
}

impl Entry {
    fn scheduled(self, session: Option<&Snapshot>) -> Scheduled {
        let project = project_name(&self.place.project, session);
        let pane = self.open_pane(session);
        let waiting = self.waiting.unwrap_or_default();
        Scheduled {
            id: self.id,
            label: self.label,
            project,
            agent: self.agent,
            flow: self.flow,
            state: self.state,
            reason: self.reason.filter(|reason| !reason.is_empty()),
            at: self.at,
            next: self.next,
            started: self.started,
            repeat: self.repeat,
            paused: self.paused,
            routine: self.routine,
            pane,
            unsent: self.unsent,
            waits: self.wait.as_deref() == Some("free"),
            position: waiting.position,
            why: waiting.why,
            machine: self.there.and_then(|there| there.machine),
            result: self.result_at.is_some(),
        }
    }

    fn open_pane(&self, session: Option<&Snapshot>) -> Option<u64> {
        let session = session?;
        let opened = matches!(self.state.as_str(), "started" | "kept") && self.there.is_none();
        let here = self.server.as_deref() == Some(session.boot.as_str());
        let pane = self.pane.filter(|_| opened && here)?;
        places(session).any(|place| place.pane.id == pane && place.pane.agent.is_some()).then_some(pane)
    }
}

fn project_name(path: &str, session: Option<&Snapshot>) -> String {
    let named =
        session.into_iter().flat_map(|session| &session.projects).find(|project| project.path.as_deref() == Some(path));
    match named {
        Some(project) => shown(&project.name, project.custom_name.as_deref()),
        None => path.rsplit(['/', '\\']).find(|segment| !segment.is_empty()).unwrap_or(path).to_owned(),
    }
}

#[cfg(test)]
mod tests;
