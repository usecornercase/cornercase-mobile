use std::time::SystemTime;

use serde_json::{Value, json};

use super::clock;
use super::dispatch::{flagged, number};
use super::world::World;
use crate::board::places;

const NEWEST: usize = 20;
pub(super) const USER: &str = "user";
pub(super) const ASSISTANT: &str = "assistant";

pub(crate) struct Said {
    role: &'static str,
    text: String,
    written: SystemTime,
}

impl Said {
    pub(super) fn new(role: &'static str, text: String, written: SystemTime) -> Self {
        Self { role, text, written }
    }

    fn shown(&self, at: usize) -> Value {
        json!({ "id": at + 1, "role": self.role, "text": self.text, "written": clock::iso(self.written) })
    }
}

impl World {
    pub(super) fn messages(&self, pane: u64, argv: &[String]) -> Result<String, String> {
        let agent = self.agent_in(pane)?;
        let all = self.said.get(&pane).map_or(&[][..], Vec::as_slice);
        let (from, to) = window(all.len(), argv);
        let more_before = if from < to { from > 0 } else { flagged(argv, "--after") && !all.is_empty() };
        let answer = json!({
            "pane": pane,
            "agent": agent,
            "conversation": (!all.is_empty()).then(|| format!("demo-{pane}")),
            "messages": all[from..to].iter().enumerate().map(|(at, said)| said.shown(from + at)).collect::<Vec<_>>(),
            "more_before": more_before,
        });
        Ok(answer.to_string())
    }

    pub(super) fn said(&mut self, pane: u64, role: &'static str, text: String) {
        let written = self.now();
        self.said.entry(pane).or_default().push(Said::new(role, text, written));
    }

    pub(super) fn runs_agent(&self, pane: u64) -> bool {
        places(&self.session).any(|place| place.pane.id == pane && place.pane.agent.is_some())
    }

    fn agent_in(&self, pane: u64) -> Result<&str, String> {
        let Some(place) = places(&self.session).find(|place| place.pane.id == pane) else {
            return Err(format!("Error: there is no pane {pane}; `cornercase status` lists them"));
        };
        place.pane.agent.as_deref().ok_or_else(|| {
            format!(
                "Error: pane {pane} runs no agent, and cornercase only reads the messages of Claude Code, Codex, \
                 Gemini CLI, opencode, Grok Build, Cursor CLI, Vibe CLI and GitHub Copilot CLI; \
                 `cornercase read --pane {pane}` prints its screen"
            )
        })
    }
}

fn window(len: usize, argv: &[String]) -> (usize, usize) {
    let newest = number(argv, "--last").unwrap_or(NEWEST);
    let (from, to, bounded) = match (number::<usize>(argv, "--before"), number::<usize>(argv, "--after")) {
        (Some(before), _) => (0, before.saturating_sub(1).min(len), true),
        (None, Some(after)) => (after.min(len), len, flagged(argv, "--last")),
        (None, None) => (0, len, true),
    };
    if bounded { (from.max(to.saturating_sub(newest)), to) } else { (from, to) }
}

#[cfg(test)]
mod tests;
