use std::time::{Duration, SystemTime};

use serde_json::{Value, json};

use super::clock::iso;
use super::data::{self, Sampled, SampledLimit};
use super::dispatch::{Answer, flagged};
use super::world::World;

const MINUTE: u64 = 60;

pub(super) fn answer(world: &World, argv: &[String]) -> Answer {
    if !flagged(argv, "--json") {
        return Answer::unknown(argv);
    }
    let now = world.now();
    let agents: Vec<Value> = data::usage().iter().map(|sampled| row(sampled, now)).collect();
    Answer::printed(json!({ "agents": agents }).to_string())
}

fn row(sampled: &Sampled, now: SystemTime) -> Value {
    let limits: Vec<Value> = sampled.limits.iter().map(|limit| self::limit(limit, now)).collect();
    let mut row = json!({
        "agent": sampled.agent,
        "title": sampled.title,
        "loading": false,
        "read_at": iso(now),
        "age": 0,
        "plan": sampled.plan,
        "limited": !limits.is_empty(),
        "limits": limits,
        "extra": null,
        "notice": sampled.notice,
        "error": null,
    });
    for (key, value) in [("account", &sampled.account), ("label", &sampled.label)] {
        if let Some(value) = value {
            row[key] = json!(value);
        }
    }
    if sampled.active {
        row["active"] = json!(true);
    }
    row
}

fn limit(limit: &SampledLimit, now: SystemTime) -> Value {
    let resets_at = now + Duration::from_secs(limit.resets_in_minutes * MINUTE);
    json!({ "label": limit.label, "percent": limit.percent, "resets_at": iso(resets_at) })
}

#[cfg(test)]
mod tests;
