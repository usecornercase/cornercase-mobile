use rstest::rstest;
use serde_json::json;

use super::*;
use crate::test_util::{Ipc, Studio, answering};

const BREAKDOWN: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/context/0.14.30/breakdown.json"
));
const FAILED: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/context/0.14.30/failed.json"
));
const FRESH: [&str; 6] = ["context", "--pane", "4", "--boot", "b1", "--json"];

fn parsed(fixture: &str) -> ContextUse {
    serde_json::from_str(fixture).expect("the fixture parses")
}

async fn answered(argv: &[&str], answer: (&str, &str, i32), cached: bool) -> Result<ContextUse, CommandError> {
    let studio = answering(argv, answer).await;
    read(&studio.state, 4, "b1", cached).await
}

fn refusal(read: Result<ContextUse, CommandError>) -> serde_json::Value {
    serde_json::to_value(read.expect_err("a refusal")).expect("serializes")
}

#[rstest]
#[case::fresh(&FRESH, false)]
#[case::cached(&["context", "--pane", "4", "--boot", "b1", "--cached", "--json"], true)]
#[tokio::test(start_paused = true)]
async fn asks_for_the_read_the_phone_wants(#[case] argv: &[&str], #[case] cached: bool) {
    let read = answered(argv, (BREAKDOWN, "", 0), cached).await;
    assert_eq!(read.expect("the context use"), parsed(BREAKDOWN));
}

#[tokio::test(start_paused = true)]
async fn shows_the_last_numbers_with_why_the_read_failed() {
    let read = answered(&FRESH, (FAILED, "Error: claude exited without answering\n", 3), false).await;
    let read = read.expect("the context use");
    assert_eq!(read, parsed(FAILED));
    assert_eq!(read.error.as_deref(), Some("claude exited without answering"));
}

#[tokio::test(start_paused = true)]
async fn fails_with_the_reason_cornercase_gave_without_json() {
    let reason = "pane 4 runs no agent cornercase reads";
    let refused = answered(&FRESH, ("", &format!("Error: {reason}\n"), 1), false).await;
    assert_eq!(refusal(refused), json!({ "code": "failed", "message": reason }));
}

#[tokio::test(start_paused = true)]
async fn says_the_server_restarted_even_with_an_answer_printed() {
    let refused = answered(&FRESH, (BREAKDOWN, "Error: the server restarted\n", 4), false).await;
    assert_eq!(refusal(refused)["code"], "stale_boot");
}

#[test]
fn refuses_without_a_connected_machine() {
    let ipc = Ipc::new(Studio::new().reloaded());
    let refused =
        ipc.invoke("context_use", json!({ "pane": 4, "boot": "b1", "cached": true })).expect_err("no machine");
    assert_eq!(refused["code"], "not_connected");
}
