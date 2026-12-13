use std::time::{Duration, SystemTime};

use serde_json::{Value, json};
use tokio::time::Instant;

use super::chat::thinking;
use super::clock::{self, seconds};
use super::data::SampledBot;
use super::dispatch::{Answer, number};
use super::world::World;
use crate::cli::bots::{Bot, BotLast, BotLine};

const THINKING: &str = "thinking";
const IDLE: &str = "idle";
const STOPPED: &str = "stopped";
const LAST_CHARS: usize = 200;
const MINUTE: i64 = 60;
const FIRST_ANSWER: Duration = Duration::from_secs(90);

pub(super) struct Kept {
    id: String,
    name: String,
    unread: u32,
    answer: String,
    lines: Vec<BotLine>,
    due: Option<Instant>,
}

#[derive(Default)]
pub(super) struct Bots {
    kept: Vec<Kept>,
    news: Vec<(SystemTime, String)>,
}

pub(super) fn sampled(sampled: Vec<SampledBot>, entered: SystemTime) -> Bots {
    let now = seconds(entered);
    let kept = sampled.into_iter().map(|bot| Kept::sampled(bot, now)).collect();
    Bots { kept, news: Vec::new() }
}

impl Kept {
    fn sampled(bot: SampledBot, now: i64) -> Self {
        let lines = bot.lines.into_iter().zip(1..);
        let lines =
            lines.map(|(line, id)| BotLine { id, at: now - line.minutes * MINUTE, kind: line.kind, text: line.text });
        let due = bot.thinking.then(|| Instant::now() + FIRST_ANSWER);
        Self { id: bot.id, name: bot.name, unread: bot.unread, answer: bot.answer, lines: lines.collect(), due }
    }

    fn listed(&self) -> Bot {
        let state = if self.due.is_some() { THINKING } else { IDLE };
        let said = self.lines.iter().rev().find(|line| matches!(line.kind.as_str(), "you" | "bot"));
        let last = said.map(|line| BotLast {
            kind: line.kind.clone(),
            text: line.text.chars().take(LAST_CHARS).collect(),
            at: line.at,
        });
        Bot { id: self.id.clone(), name: self.name.clone(), state: state.to_owned(), unread: self.unread, last }
    }

    fn written(&mut self, kind: &str, text: &str, at: i64) -> BotLine {
        let id = self.lines.last().map_or(1, |line| line.id + 1);
        let line = BotLine { id, at, kind: kind.to_owned(), text: text.to_owned() };
        self.lines.push(line.clone());
        line
    }
}

impl Bots {
    pub(super) fn listed(&self) -> Vec<Bot> {
        self.kept.iter().map(Kept::listed).collect()
    }

    pub(super) fn told(&self, since: SystemTime, told: &mut usize) -> Vec<String> {
        let fresh = self.news.iter().skip(*told).filter(|(time, _)| *time > since);
        let lines = fresh.map(|(_, line)| line.clone()).collect();
        *told = self.news.len();
        lines
    }

    pub(super) fn due(&self) -> Option<Instant> {
        self.kept.iter().filter_map(|bot| bot.due).min()
    }
}

impl World {
    pub(super) fn settle_bots(&mut self, now: Instant) {
        let over: Vec<usize> =
            (0..self.bots.kept.len()).filter(|&at| self.bots.kept[at].due.is_some_and(|due| due <= now)).collect();
        for at in over {
            let bot = &mut self.bots.kept[at];
            bot.due = None;
            bot.unread += 1;
            let answer = bot.answer.clone();
            self.bot_wrote(at, "bot", &answer);
        }
    }

    fn bot_wrote(&mut self, at: usize, kind: &str, text: &str) -> BotLine {
        let written = seconds(self.now());
        let line = self.bots.kept[at].written(kind, text, written);
        self.bot_told(at, json!({ "line": line }));
        self.bot_told(at, json!({ "state": self.bots.kept[at].listed().state }));
        self.revised();
        line
    }

    fn bot_told(&mut self, at: usize, mut news: Value) {
        let now = self.now();
        news["time"] = json!(clock::iso(now));
        news["event"] = json!("bot");
        news["bot"] = json!(self.bots.kept[at].id);
        self.bots.news.push((now, news.to_string()));
    }
}

pub(super) fn answer(world: &mut World, argv: &[String], stdin: Option<&str>) -> Answer {
    let (Some(asked), Some(key)) = (argv.get(1), argv.get(2)) else {
        return Answer::unknown(argv);
    };
    let Some(at) = world.bots.kept.iter().position(|bot| bot.id == *key || bot.name == *key) else {
        return Answer::failed(format!("Error: no bot {key}; cornercase bot list shows them"));
    };
    match asked.as_str() {
        "history" => history(&world.bots.kept[at], argv),
        "say" => said(world, at, stdin.unwrap_or_default()),
        "stop" => stopped(world, at),
        "seen" => seen(world, at),
        _ => Answer::unknown(argv),
    }
}

fn history(bot: &Kept, argv: &[String]) -> Answer {
    let after = number::<u64>(argv, "--after").unwrap_or_default();
    let mut lines: Vec<&BotLine> = bot.lines.iter().filter(|line| line.id > after).collect();
    if let Some(last) = number::<usize>(argv, "--last") {
        lines = lines.split_off(lines.len().saturating_sub(last));
    }
    Answer::printed(json!({ "bot": bot.id, "name": bot.name, "lines": lines }).to_string())
}

fn said(world: &mut World, at: usize, text: &str) -> Answer {
    let text = text.trim();
    if text.is_empty() {
        return Answer::failed("Error: the message is empty".to_owned());
    }
    let bot = &mut world.bots.kept[at];
    let seed = u64::try_from(bot.lines.len()).unwrap_or_default();
    bot.due = bot.due.or_else(|| Some(Instant::now() + thinking(seed)));
    let line = world.bot_wrote(at, "you", text);
    Answer::printed(json!({ "bot": world.bots.kept[at].id, "line": line }).to_string())
}

fn stopped(world: &mut World, at: usize) -> Answer {
    let stopped = world.bots.kept[at].due.take().is_some();
    if stopped {
        world.bot_wrote(at, "notice", STOPPED);
    }
    Answer::printed(json!({ "bot": world.bots.kept[at].id, "stopped": stopped }).to_string())
}

fn seen(world: &mut World, at: usize) -> Answer {
    world.bots.kept[at].unread = 0;
    world.revised();
    Answer::printed(json!({ "bot": world.bots.kept[at].id }).to_string())
}

#[cfg(test)]
mod tests;
