use std::collections::BTreeMap;
use std::time::{Duration, SystemTime};

use serde_json::{Value, json};

use super::clock::{day, iso};
use super::data;
use super::dispatch::{Answer, flagged};
use super::world::World;

const WRITTEN_AGO: Duration = Duration::from_mins(4);
const DAY: Duration = Duration::from_hours(24);

pub(super) fn answer(world: &World, argv: &[String]) -> Answer {
    if !flagged(argv, "--json") {
        return Answer::unknown(argv);
    }
    let range = argv.get(1).filter(|word| !word.starts_with("--")).map_or("now", String::as_str);
    let written = data::recap();
    let Some(text) = written.texts.get(range) else {
        return Answer::unknown(argv);
    };
    let now = world.now();
    let written_at = if flagged(argv, "--fresh") { now } else { now - WRITTEN_AGO };
    Answer::printed(
        json!({
            "range": range,
            "label": label(range, now),
            "written_at": iso(written_at),
            "age": now.duration_since(written_at).unwrap_or_default().as_secs(),
            "agent": written.agent,
            "title": written.title,
            "text": text,
            "places": placed(written.places, &world.session.boot),
            "loading": false,
            "empty": null,
            "error": null,
            "outdated": false,
            "changed": [],
        })
        .to_string(),
    )
}

fn label(range: &str, now: SystemTime) -> String {
    match range {
        "yesterday" => format!("yesterday · {}", day(now - DAY)),
        "week" => "7 days".to_owned(),
        _ => day(now),
    }
}

fn placed(places: BTreeMap<String, Value>, boot: &str) -> BTreeMap<String, Value> {
    places
        .into_iter()
        .map(|(id, mut place)| {
            let conversation = place["kind"] == "conversation";
            place["boot"] = if conversation { json!(boot) } else { Value::Null };
            place["conversation"] = Value::Null;
            (id, place)
        })
        .collect()
}

#[cfg(test)]
mod tests;
