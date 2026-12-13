use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};

use super::data::Planned;
use super::dispatch::Answer;
use super::world::{BOOT, World};
use due::Phone;

mod add;
mod due;

const MINUTE: i64 = 60;
const RESULT_AFTER: i64 = 10 * MINUTE;
const NO_RESULT: &str = "this entry kept no result";

pub(super) struct Queued {
    entry: Planned,
    at: i64,
    started: Option<i64>,
    pane: Option<u64>,
}

pub(super) fn entries(planned: Vec<Planned>, entered: SystemTime, offset: i64) -> Vec<Queued> {
    let phone = Phone { now: seconds(entered), offset };
    let times: Vec<i64> = planned.iter().map(|entry| due::at(entry, &planned, &phone)).collect();
    planned.into_iter().zip(times).map(|(entry, at)| Queued::planned(entry, at)).collect()
}

fn seconds(time: SystemTime) -> i64 {
    let since = time.duration_since(UNIX_EPOCH).unwrap_or_default();
    i64::try_from(since.as_secs()).unwrap_or_default()
}

pub(super) fn answer(world: &mut World, argv: &[String]) -> Answer {
    let words: Vec<&str> = argv.iter().skip(1).map(String::as_str).collect();
    let (asked, id) = match words.as_slice() {
        ["add", ..] => return add::answer(world, argv),
        [asked @ ("run" | "pause" | "resume"), id] => (*asked, *id),
        ["show", id, "--json"] => ("show", *id),
        _ => return Answer::unknown(argv),
    };
    let at = match found(world, id, argv) {
        Ok(at) => at,
        Err(refused) => return refused,
    };
    match asked {
        "run" => acted(world, at, run),
        "pause" => acted(world, at, |world, at| world.queued[at].paused(true)),
        "resume" => acted(world, at, |world, at| world.queued[at].paused(false)),
        _ => shown(world, at),
    }
}

fn found(world: &World, id: &str, argv: &[String]) -> Result<usize, Answer> {
    let id: u64 = id.parse().map_err(|_| Answer::unknown(argv))?;
    let at = world.queued.iter().position(|queued| queued.entry.id == id);
    at.ok_or_else(|| Answer::failed(format!("error: there is no queue entry {id}")))
}

fn acted(world: &mut World, at: usize, act: fn(&mut World, usize) -> Result<u64, String>) -> Answer {
    match act(world, at) {
        Ok(id) => {
            world.revised();
            Answer::printed(id.to_string())
        }
        Err(reason) => Answer::failed(format!("error: {reason}")),
    }
}

fn run(world: &mut World, at: usize) -> Result<u64, String> {
    let queued = &world.queued[at];
    let routine = queued.entry.repeat.is_some();
    let runnable =
        queued.entry.routine.is_none() && matches!(queued.entry.state.as_str(), "pending" | "failed" | "missed");
    if !routine && !runnable {
        return Err("this queue entry has already started".to_owned());
    }
    let (now, pane) = (seconds(world.now()), world.issue());
    if !routine {
        world.queued[at].start(now, pane);
        return Ok(world.queued[at].entry.id);
    }
    let id = world.queued.iter().map(|queued| queued.entry.id).max().unwrap_or_default() + 1;
    let mut started = Queued::run_of(&world.queued[at].entry, id, now);
    started.start(now, pane);
    world.queued.push(started);
    Ok(id)
}

fn shown(world: &World, at: usize) -> Answer {
    let queued = &world.queued[at];
    let mut shown = queued.listed();
    let result = queued.entry.result.as_ref().zip(queued.started).map(|(text, started)| {
        json!({
            "at": started + RESULT_AFTER,
            "text": text,
            "cut": false,
            "written": null,
            "agent": queued.entry.agent,
            "branch": null,
            "pull_request": null,
            "conversation": false,
        })
    });
    shown["note"] = if result.is_some() { Value::Null } else { json!(NO_RESULT) };
    shown["result"] = result.unwrap_or(Value::Null);
    shown["messages"] = Value::Null;
    shown["earlier"] = json!(false);
    Answer::printed(shown.to_string())
}

impl Queued {
    fn planned(entry: Planned, at: i64) -> Self {
        let started = (!matches!(entry.state.as_str(), "pending" | "starting")).then_some(at);
        Self { entry, at, started, pane: None }
    }

    fn run_of(routine: &Planned, id: u64, now: i64) -> Self {
        let entry = Planned { id, repeat: None, paused: false, routine: Some(routine.id), ..routine.clone() };
        Self { entry, at: now, started: None, pane: None }
    }

    fn start(&mut self, now: i64, pane: u64) {
        "started".clone_into(&mut self.entry.state);
        self.entry.reason = None;
        self.started = Some(now);
        self.pane = Some(pane);
    }

    fn paused(&mut self, paused: bool) -> Result<u64, String> {
        if self.entry.repeat.is_none() {
            return Err(format!("entry {} is not a routine", self.entry.id));
        }
        self.entry.paused = paused;
        Ok(self.entry.id)
    }

    pub(super) fn listed(&self) -> Value {
        let entry = &self.entry;
        let mut listed = json!({
            "id": entry.id,
            "at": self.at,
            "zone": "UTC",
            "label": entry.label,
            "agent": entry.agent,
            "command": entry.agent,
            "program": entry.agent,
            "mode": null,
            "prompt": entry.label,
            "submit": true,
            "place": { "project": entry.project, "workspace": null, "workspace_name": null, "workspace_id": null, "server": "", "branch": null },
            "flow": entry.flow,
            "wait": entry.wait,
            "machine": null,
            "state": entry.state,
        });
        self.extend(&mut listed);
        listed
    }

    fn extend(&self, listed: &mut Value) {
        let entry = &self.entry;
        let routine = entry.repeat.is_some();
        let waiting =
            entry.position.map(|position| json!({ "position": position, "why": entry.why, "since": self.at }));
        let fields = [
            ("repeat", entry.repeat.as_ref().map(|repeat| json!(repeat))),
            ("paused", entry.paused.then_some(json!(true))),
            ("routine", entry.routine.map(|routine| json!(routine))),
            ("pane", self.pane.map(|pane| json!(pane))),
            ("server", self.pane.map(|_| json!(BOOT))),
            ("reason", entry.reason.as_ref().map(|reason| json!(reason))),
            ("started", self.started.map(|started| json!(started))),
            ("next", (routine && !entry.paused).then(|| json!(self.at))),
            ("result_at", entry.result.as_ref().zip(self.started).map(|(_, started)| json!(started + RESULT_AFTER))),
            ("waiting", waiting.filter(|_| entry.state == "pending")),
        ];
        for (key, value) in fields {
            if let Some(value) = value {
                listed[key] = value;
            }
        }
    }
}

#[cfg(test)]
mod tests;
