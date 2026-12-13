use std::time::SystemTime;

use rstest::rstest;

use crate::board::places;
use crate::cli::recap::{self, Answer, Range, Recap, RecapPlace};
use crate::cli::status::Snapshot;
use crate::demo::DemoTransport;
use crate::demo::clock::iso;
use crate::demo::world::{BOOT, World};
use crate::error::Error;
use crate::transport::{self, partial_json};

async fn read(range: Range, fresh: bool) -> Recap {
    let read = partial_json::<Answer>(&DemoTransport::new(), recap::argv(range, fresh)).await;
    read.expect("the demo writes a recap").shown()
}

fn session() -> Snapshot {
    World::default().session
}

fn named(name: &str, custom_name: Option<&str>) -> String {
    custom_name.unwrap_or(name).to_owned()
}

fn agent_place(session: &Snapshot, place: &RecapPlace) -> Option<String> {
    let found = places(session).find(|found| Some(found.pane.id) == place.pane)?;
    assert_eq!(found.pane.agent, place.agent, "{place:?}");
    let parts = [
        named(&found.project.name, found.project.custom_name.as_deref()),
        named(&found.workspace.name, found.workspace.custom_name.as_deref()),
        named(&found.tab.name, found.tab.custom_name.as_deref()),
    ];
    Some(parts.join(" › "))
}

#[rstest]
#[case::now(Range::Now, "## Needs you", None)]
#[case::yesterday(Range::Yesterday, "## Done", Some("yesterday · "))]
#[case::week(Range::Week, "## acme-store", Some("7 days"))]
#[tokio::test]
async fn writes_each_range(#[case] range: Range, #[case] heading: &str, #[case] label: Option<&str>) {
    let recap = read(range, false).await;
    assert!(recap.text.as_deref().is_some_and(|text| text.starts_with(heading)), "{:?}", recap.text);
    assert_eq!(recap.agent.as_deref(), Some("claude"));
    assert_eq!((recap.empty, recap.error, recap.outdated), (None, None, false));
    if let Some(label) = label {
        assert!(recap.label.as_deref().is_some_and(|written| written.starts_with(label)), "{:?}", recap.label);
    }
}

#[rstest]
#[case::now(Range::Now)]
#[case::yesterday(Range::Yesterday)]
#[case::week(Range::Week)]
#[tokio::test]
async fn names_only_places_it_lists(#[case] range: Range) {
    let recap = read(range, false).await;
    let text = recap.text.expect("a text");
    let named: Vec<&str> = text.split('[').skip(1).filter_map(|rest| rest.split(']').next()).collect();
    assert_ne!(named.len(), 0);
    assert!(named.iter().all(|id| recap.places.contains_key(*id)), "{named:?}");
}

#[tokio::test]
async fn names_each_conversation_by_an_agent_of_the_demo_and_its_boot() {
    let session = session();
    for (id, place) in read(Range::Now, false).await.places.iter().filter(|(_, place)| !place.pull) {
        let label = agent_place(&session, place).unwrap_or_else(|| panic!("{id} names no pane of the demo"));
        assert_eq!(place.label, label, "{id}");
        assert_eq!(place.boot.as_deref(), Some(BOOT), "{id}");
        assert_eq!(place.conversation, None, "{id}");
    }
}

#[tokio::test]
async fn names_each_pull_request_the_demo_has_open() {
    let session = session();
    let workspaces: Vec<_> = session.projects.iter().flat_map(|project| &project.workspaces).collect();
    let pulls: Vec<_> = read(Range::Now, false).await.places.into_values().filter(|place| place.pull).collect();
    assert_eq!(pulls.len(), 2);
    for place in pulls {
        let opened = workspaces.iter().filter_map(|workspace| workspace.pull_request.as_ref());
        let pull = opened.into_iter().find(|pull| Some(&pull.url) == place.url.as_ref()).expect("an open pull");
        assert_eq!(place.label, format!("#{}", pull.number));
        assert_eq!((place.agent, place.pane, place.boot), (None, None, None));
    }
}

#[tokio::test]
async fn writes_a_fresh_one_now_and_says_the_last_was_four_minutes_ago() {
    let before = iso(SystemTime::now() - std::time::Duration::from_mins(4));
    let fresh_before = iso(SystemTime::now());
    let kept = read(Range::Now, false).await.written_at.expect("a time");
    let fresh = read(Range::Now, true).await.written_at.expect("a time");
    let after = iso(SystemTime::now());
    assert!(before <= kept && kept < fresh_before, "{kept} is not four minutes ago");
    assert!(fresh_before <= fresh && fresh <= after, "{fresh} is not now");
}

#[rstest]
#[case::without_json(&["recap", "now"])]
#[case::another_range(&["recap", "month", "--json"])]
#[tokio::test]
async fn has_no_answer_for(#[case] argv: &[&str]) {
    let argv: Vec<String> = argv.iter().map(|word| (*word).to_owned()).collect();
    let read = transport::partial_json::<Answer>(&DemoTransport::new(), argv).await;
    assert!(matches!(read, Err(Error::Failed { code: 2, .. })), "{read:?}");
}

#[tokio::test]
async fn reads_now_when_no_range_is_named() {
    let argv = vec!["recap".to_owned(), "--json".to_owned()];
    let read = partial_json::<Answer>(&DemoTransport::new(), argv).await.expect("a recap").shown();
    assert_eq!(read.text, self::read(Range::Now, false).await.text);
}
