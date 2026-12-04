use std::time::Duration;

use super::*;
use crate::cli::status::Snapshot;

const RESTING: u64 = 8;
const SHELL: u64 = 10;
const LATER: Duration = Duration::from_secs(1);

fn told_replies(world: &World, told: &mut Told) -> Vec<u64> {
    let lines = world.events(told);
    let events = lines.iter().map(|line| serde_json::from_str::<serde_json::Value>(line).expect("a JSON line"));
    events.filter(|event| event["event"] == "last-message").filter_map(|event| event["pane"].as_u64()).collect()
}

#[test]
fn tells_a_reply_written_after_the_stream_opened_once() {
    let mut world = World::default();
    let mut told = Told::since(world.now());
    world.replied.insert(RESTING, world.now() + LATER);
    assert_eq!([told_replies(&world, &mut told), told_replies(&world, &mut told)], [vec![RESTING], vec![]]);
}

#[test]
fn tells_the_next_reply_too() {
    let mut world = World::default();
    let mut told = Told::since(world.now());
    world.replied.insert(RESTING, world.now() + LATER);
    let first = told_replies(&world, &mut told);
    world.replied.insert(RESTING, world.now() + LATER + LATER);
    assert_eq!([first, told_replies(&world, &mut told)], [vec![RESTING], vec![RESTING]]);
}

#[test]
fn tells_no_reply_written_before_the_stream_opened() {
    let mut world = World::default();
    world.replied.insert(RESTING, world.now());
    let mut told = Told::since(world.now() + LATER);
    assert_eq!(told_replies(&world, &mut told), Vec::<u64>::new());
}

#[test]
fn tells_no_reply_of_a_pane_without_an_agent() {
    let mut world = World::default();
    let mut told = Told::since(world.now());
    world.replied.insert(SHELL, world.now() + LATER);
    assert_eq!(told_replies(&world, &mut told), Vec::<u64>::new());
}

#[test]
fn dates_each_status_by_the_since_of_its_pane() {
    let world = World::default();
    let session: Snapshot = serde_json::from_str(&world.status()).expect("a snapshot");
    let since: HashMap<u64, String> =
        places(&session).filter_map(|place| Some((place.pane.id, place.pane.since.clone()?))).collect();
    let lines = world.events(&mut Told::since(world.now()));
    let events = lines.iter().map(|line| serde_json::from_str::<serde_json::Value>(line).expect("a JSON line"));
    let told: HashMap<u64, String> = events
        .filter(|event| event["event"] == "status")
        .filter_map(|event| Some((event["pane"].as_u64()?, event["time"].as_str()?.to_owned())))
        .collect();
    assert!(!told.is_empty());
    assert_eq!(told, since);
}
