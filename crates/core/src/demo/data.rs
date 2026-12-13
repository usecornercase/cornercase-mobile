use std::collections::HashMap;
use std::time::Duration;

use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

use super::changes::Changed;
use super::files::Tree;
use super::pull_request::Pulled;
use super::question::Question;
use super::surface::Row;
use crate::cli::status::Project;

const PROJECTS: &str = include_str!("data/projects.json");
const AGES: &str = include_str!("data/ages.json");
const REPLIES: &str = include_str!("data/replies.json");
const QUESTIONS: &str = include_str!("data/questions.json");
const TERMINALS: &str = include_str!("data/terminals.json");
const CHANGES: &str = include_str!("data/changes.json");
const FILES: &str = include_str!("data/files.json");
const ACCOUNTS: &str = include_str!("data/accounts.json");
const PULL_REQUESTS: &str = include_str!("data/pull_requests.json");

#[derive(Deserialize)]
struct Age {
    pane: u64,
    minutes: u64,
}

#[derive(Deserialize)]
struct Printed {
    pane: u64,
    lines: Vec<Row>,
}

pub(super) fn projects() -> Vec<Project> {
    read(PROJECTS)
}

pub(super) fn ages() -> impl Iterator<Item = (u64, Duration)> {
    read::<Vec<Age>>(AGES).into_iter().map(|age| (age.pane, Duration::from_secs(age.minutes * 60)))
}

pub(super) fn replies() -> Vec<String> {
    read(REPLIES)
}

pub(super) fn questions() -> Vec<Question> {
    read(QUESTIONS)
}

pub(super) fn terminals() -> HashMap<u64, Vec<Row>> {
    read::<Vec<Printed>>(TERMINALS).into_iter().map(|printed| (printed.pane, printed.lines)).collect()
}

pub(super) fn changes() -> Vec<Changed> {
    read(CHANGES)
}

pub(super) fn trees() -> Vec<Tree> {
    read(FILES)
}

pub(super) fn pulls() -> Vec<Pulled> {
    read(PULL_REQUESTS)
}

pub(super) fn accounts() -> Value {
    read(ACCOUNTS)
}

fn read<T: DeserializeOwned>(json: &str) -> T {
    serde_json::from_str(json).expect("the demo's data is valid")
}
