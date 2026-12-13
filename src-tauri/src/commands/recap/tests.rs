use cornercase_core::cli::recap::Answer;
use rstest::rstest;
use serde_json::json;

use super::*;
use crate::test_util::{BOOT, Ipc, Studio, connected_to, serving, settle, snapshot};

const NOW: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../crates/core/tests/fixtures/control/recap/0.14.31/now.json"));
const FAILED: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/recap/0.14.31/failed.json"
));
const ASKED: [&str; 3] = ["recap", "now", "--json"];

fn shown(fixture: &str) -> Recap {
    serde_json::from_str::<Answer>(fixture).expect("the fixture parses").shown()
}

async fn answered(argv: &[&str], answer: (&str, &str, i32), range: Range, fresh: bool) -> Result<Recap, CommandError> {
    let (stdout, stderr, code) = answer;
    let (stdout, stderr): (Vec<&str>, Vec<&str>) = (stdout.lines().collect(), stderr.lines().collect());
    let studio = connected_to(serving(&[snapshot(BOOT, 7, "first")]).answer(argv, &stdout, &stderr, code));
    settle().await;
    read(&studio.state, range, fresh).await
}

#[rstest]
#[case::now(&["recap", "now", "--json"], Range::Now, false)]
#[case::now_again(&["recap", "now", "--fresh", "--json"], Range::Now, true)]
#[case::yesterday(&["recap", "yesterday", "--json"], Range::Yesterday, false)]
#[case::week_again(&["recap", "week", "--fresh", "--json"], Range::Week, true)]
#[tokio::test(start_paused = true)]
async fn asks_for_the_range_the_phone_shows(#[case] argv: &[&str], #[case] range: Range, #[case] fresh: bool) {
    let read = answered(argv, (NOW, "", 0), range, fresh).await;
    assert_eq!(read.expect("the recap"), shown(NOW));
}

#[tokio::test(start_paused = true)]
async fn shows_the_last_text_with_why_the_run_failed() {
    let read = answered(&ASKED, (FAILED, "Error: Not logged in\n", 3), Range::Now, false).await.expect("the recap");
    assert_eq!(read, shown(FAILED));
    assert_eq!(read.error.as_deref(), Some("Not logged in"));
}

#[tokio::test(start_paused = true)]
async fn fails_with_the_reason_cornercase_gave_without_json() {
    let reason = "a recap of now is already being written; run it again when it ends";
    let refused = answered(&ASKED, ("", &format!("Error: {reason}\n"), 1), Range::Now, false).await;
    let refused = serde_json::to_value(refused.expect_err("a failure")).expect("serializes");
    assert_eq!(refused, json!({ "code": "failed", "message": reason }));
}

#[tokio::test(start_paused = true)]
async fn says_the_server_restarted_even_with_an_answer_printed() {
    let refused = answered(&ASKED, (NOW, "Error: the server restarted\n", 4), Range::Now, false).await;
    let refused = serde_json::to_value(refused.expect_err("a stale boot")).expect("serializes");
    assert_eq!(refused["code"], "stale_boot");
}

#[test]
fn refuses_without_a_connected_machine() {
    let ipc = Ipc::new(Studio::new().reloaded());
    let refused = ipc.invoke("recap", json!({ "range": "now", "fresh": false })).expect_err("no machine");
    assert_eq!(refused["code"], "not_connected");
}
