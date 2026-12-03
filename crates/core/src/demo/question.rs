use serde::Deserialize;
use serde_json::{Value, json};

use super::chat::DONE;
use super::dispatch;
use super::surface::{Row, Tone, row};
use super::world::World;
use crate::board::places;

const RULE: char = '─';
const OPEN: char = '☐';
const TICKED: char = '✔';
const POINTER: char = '❯';
const DETAIL: &str = "     ";
const CLAUDE: &str = "claude";

#[derive(Deserialize)]
pub(super) struct Question {
    pane: u64,
    said: Vec<String>,
    topic: String,
    asked: String,
    options: Vec<Choice>,
    help: String,
    #[serde(skip)]
    chosen: Option<usize>,
}

#[derive(Deserialize)]
struct Choice {
    label: String,
    detail: String,
}

impl Question {
    fn rows(&self, cols: u16) -> Vec<Row> {
        let mut rows: Vec<Row> = self.said.iter().map(|line| row(Tone::Plain, line.as_str())).collect();
        rows.push(blank());
        match self.chosen.and_then(|at| self.options.get(at)) {
            Some(choice) => rows.push(row(Tone::Dim, format!("{TICKED} {}: {}", self.topic, choice.label))),
            None => rows.extend(self.open(cols)),
        }
        rows
    }

    fn open(&self, cols: u16) -> Vec<Row> {
        let rule = row(Tone::Dim, RULE.to_string().repeat(usize::from(cols)));
        let chip = row(Tone::Chip, format!(" {OPEN} {} ", self.topic));
        let mut rows = vec![rule, chip, blank(), row(Tone::Asked, self.asked.as_str())];
        rows.push(blank());
        for (at, choice) in self.options.iter().enumerate() {
            let (tone, mark) = if at == 0 { (Tone::Picked, POINTER) } else { (Tone::Plain, ' ') };
            rows.push(row(tone, format!("{mark} {}. {}", at + 1, choice.label)));
            rows.push(row(Tone::Dim, format!("{DETAIL}{}", choice.detail)));
        }
        rows.extend([blank(), row(Tone::Dim, self.help.as_str())]);
        rows
    }

    fn record(&self, agent: Option<&str>) -> Value {
        let options: Vec<Value> = (1..)
            .zip(&self.options)
            .map(|(number, choice): (u8, &Choice)| {
                json!({ "number": number, "label": choice.label, "description": choice.detail, "selected": null })
            })
            .collect();
        let asked = json!({
            "header": self.topic,
            "question": self.asked,
            "multi_select": false,
            "free_text": true,
            "options": options,
        });
        json!({
            "pane": self.pane,
            "agent": agent,
            "source": "question",
            "tool": null,
            "command": null,
            "questions": [asked],
            "open": null,
        })
    }

    fn option(&self, key: &str) -> Option<usize> {
        let at = key.parse::<usize>().ok()?.checked_sub(1)?;
        (at < self.options.len()).then_some(at)
    }
}

impl World {
    pub(super) fn pressed(&mut self, pane: u64, key: Option<&str>) {
        let open = self.questions.iter_mut().find(|question| question.pane == pane && question.chosen.is_none());
        let Some(question) = open else {
            return;
        };
        if let Some(at) = key.and_then(|key| question.option(key)) {
            question.chosen = Some(at);
            self.worked(pane, DONE);
        }
    }

    pub(super) fn pending(&self, pane: u64) -> Result<String, String> {
        let Some(place) = places(&self.session).find(|place| place.pane.id == pane) else {
            return Err(format!("Error: there is no pane {pane}; `cornercase status` lists them"));
        };
        let agent = place.pane.agent.as_deref();
        if agent != Some(CLAUDE) {
            let runs = agent.map_or_else(|| "no agent".to_owned(), str::to_owned);
            return Err(format!(
                "Error: pane {pane} runs {runs}, and cornercase reads what an agent asks only from Claude Code's \
                 records; `cornercase read --pane {pane}` prints its screen"
            ));
        }
        let open = self.questions.iter().find(|question| question.pane == pane && question.chosen.is_none());
        Ok(open.map_or_else(|| "null".to_owned(), |question| dispatch::json(&question.record(agent))))
    }

    pub(super) fn asked(&self, pane: u64, cols: u16) -> Option<Vec<Row>> {
        self.questions.iter().find(|question| question.pane == pane).map(|question| question.rows(cols))
    }
}

fn blank() -> Row {
    Row::new()
}

#[cfg(test)]
mod tests;
