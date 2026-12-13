use super::data::{self, Filled};
use super::dispatch::{Answer, flagged, json};
use super::world::World;
use crate::board::places;
use crate::cli::context::{ContextBreakdown, ContextCategory, ContextUse};

const USED: &str = "used";

pub(super) fn answer(world: &World, pane: u64, argv: &[String]) -> Answer {
    let Some(found) = places(&world.session).find(|place| place.pane.id == pane).map(|place| place.pane) else {
        return Answer::failed(format!("Error: there is no pane {pane}; `cornercase status` lists them"));
    };
    if found.agent.is_none() {
        return Answer::failed(format!("Error: pane {pane} runs no agent cornercase reads"));
    }
    let filled = data::context();
    let fresh = !flagged(argv, "--cached");
    let breakdown = found.context.filter(|_| fresh).map(|percent| broken_down(&filled, pane, percent));
    let read = ContextUse {
        title: Some(filled.title),
        model: Some(filled.model),
        percent: found.context,
        compacted: found.compacted,
        age: fresh.then_some(0),
        breakdown,
        ..ContextUse::default()
    };
    Answer::printed(json(&read))
}

fn broken_down(filled: &Filled, pane: u64, percent: u16) -> ContextBreakdown {
    let total = filled.max_tokens * u64::from(percent) / 100;
    let fixed: u64 =
        filled.categories.iter().filter(|category| category.kind == USED).map(|category| category.tokens).sum();
    let free = filled.max_tokens.saturating_sub(total + filled.buffer);
    let mut categories = filled.categories.clone();
    categories.extend([
        category("Messages", total.saturating_sub(fixed), USED),
        category("Autocompact buffer", filled.buffer, "buffer"),
        category("Free space", free, "free"),
    ]);
    ContextBreakdown {
        conversation: Some(format!("demo-{pane}")),
        total_tokens: total,
        max_tokens: filled.max_tokens,
        percent,
        categories,
        memory_files: filled.memory_files.clone(),
        mcp_servers: filled.mcp_servers.clone(),
    }
}

fn category(name: &str, tokens: u64, kind: &str) -> ContextCategory {
    ContextCategory { name: name.to_owned(), tokens, kind: kind.to_owned() }
}

#[cfg(test)]
mod tests;
