use std::collections::{BTreeMap, HashMap};
use std::time::Duration;

use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

use super::changes::Changed;
use super::files::Tree;
use super::pull_request::Pulled;
use super::question::Question;
use super::surface::Row;
use crate::cli::context::{ContextCategory, ContextFile, ContextServer};
use crate::cli::status::Project;
use crate::cli::todo::TodoItem;

const PROJECTS: &str = include_str!("data/projects.json");
const AGES: &str = include_str!("data/ages.json");
const REPLIES: &str = include_str!("data/replies.json");
const QUESTIONS: &str = include_str!("data/questions.json");
const TERMINALS: &str = include_str!("data/terminals.json");
const CHANGES: &str = include_str!("data/changes.json");
const FILES: &str = include_str!("data/files.json");
const ACCOUNTS: &str = include_str!("data/accounts.json");
const PULL_REQUESTS: &str = include_str!("data/pull_requests.json");
const USAGE: &str = include_str!("data/usage.json");
const SCHEDULED: &str = include_str!("data/scheduled.json");
const RECAP: &str = include_str!("data/recap.json");
const TODOS: &str = include_str!("data/todos.json");
const CONTEXT: &str = include_str!("data/context.json");
const BOTS: &str = include_str!("data/bots.json");

#[derive(Deserialize)]
struct Age {
    pane: u64,
    minutes: u64,
}

#[derive(Default, Deserialize)]
#[serde(default)]
pub(super) struct Sampled {
    pub(super) agent: String,
    pub(super) title: String,
    pub(super) account: Option<String>,
    pub(super) label: Option<String>,
    pub(super) active: bool,
    pub(super) plan: Option<String>,
    pub(super) notice: Option<String>,
    pub(super) limits: Vec<SampledLimit>,
}

#[derive(Deserialize)]
pub(super) struct SampledLimit {
    pub(super) label: String,
    pub(super) percent: u16,
    pub(super) resets_in_minutes: u64,
}

#[derive(Clone, Default, Deserialize)]
#[serde(default)]
pub(super) struct Planned {
    pub(super) id: u64,
    pub(super) label: String,
    pub(super) project: String,
    pub(super) agent: String,
    pub(super) flow: Option<String>,
    pub(super) state: String,
    pub(super) minutes: i64,
    pub(super) reason: Option<String>,
    pub(super) repeat: Option<String>,
    pub(super) paused: bool,
    pub(super) routine: Option<u64>,
    pub(super) wait: Option<String>,
    pub(super) position: Option<u32>,
    pub(super) why: Option<String>,
    pub(super) result: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct Written {
    pub(super) agent: String,
    pub(super) title: String,
    pub(super) places: BTreeMap<String, Value>,
    pub(super) texts: BTreeMap<String, String>,
}

#[derive(Deserialize)]
pub(super) struct Filled {
    pub(super) title: String,
    pub(super) model: String,
    pub(super) max_tokens: u64,
    pub(super) buffer: u64,
    pub(super) categories: Vec<ContextCategory>,
    pub(super) memory_files: Vec<ContextFile>,
    pub(super) mcp_servers: Vec<ContextServer>,
}

#[derive(Deserialize)]
pub(super) struct SampledBot {
    pub(super) id: String,
    pub(super) name: String,
    #[serde(default)]
    pub(super) thinking: bool,
    #[serde(default)]
    pub(super) unread: u32,
    pub(super) answer: String,
    pub(super) lines: Vec<SampledLine>,
}

#[derive(Deserialize)]
pub(super) struct SampledLine {
    pub(super) kind: String,
    pub(super) text: String,
    pub(super) minutes: i64,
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

pub(super) fn usage() -> Vec<Sampled> {
    read(USAGE)
}

pub(super) fn scheduled() -> Vec<Planned> {
    read(SCHEDULED)
}

pub(super) fn recap() -> Written {
    read(RECAP)
}

pub(super) fn todos() -> Vec<TodoItem> {
    let listed: Vec<TodoItem> = read(TODOS);
    listed.into_iter().zip(1..).map(|(item, id)| TodoItem { id, ..item }).collect()
}

pub(super) fn context() -> Filled {
    read(CONTEXT)
}

pub(super) fn bots() -> Vec<SampledBot> {
    read(BOTS)
}

fn read<T: DeserializeOwned>(json: &str) -> T {
    serde_json::from_str(json).expect("the demo's data is valid")
}
