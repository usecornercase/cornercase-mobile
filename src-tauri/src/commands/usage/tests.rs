use cornercase_core::cli::usage::Answer;
use rstest::rstest;
use serde_json::json;

use super::*;
use crate::test_util::{BOOT, Ipc, Studio, connected_to, serving, settle, snapshot};

const ACCOUNTS: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/usage/0.14.30/accounts.json"
));
const PARTIAL: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/usage/0.14.30/partial.json"
));
const FRESH: [&str; 2] = ["usage", "--json"];

fn shown(fixture: &str) -> Usage {
    serde_json::from_str::<Answer>(fixture).expect("the fixture parses").shown()
}

async fn answered(argv: &[&str], answer: (&str, &str, i32), every: bool, cached: bool) -> Result<Usage, CommandError> {
    let (stdout, stderr, code) = answer;
    let (stdout, stderr): (Vec<&str>, Vec<&str>) = (stdout.lines().collect(), stderr.lines().collect());
    let studio = connected_to(serving(&[snapshot(BOOT, 7, "first")]).answer(argv, &stdout, &stderr, code));
    settle().await;
    read(&studio.state, every, cached).await
}

#[rstest]
#[case::the_machine(&["usage", "--json"], false, false)]
#[case::the_machine_cached(&["usage", "--cached", "--json"], false, true)]
#[case::every_machine(&["usage", "--machine", "all", "--json"], true, false)]
#[case::every_machine_cached(&["usage", "--machine", "all", "--cached", "--json"], true, true)]
#[tokio::test(start_paused = true)]
async fn asks_for_what_the_phone_shows(#[case] argv: &[&str], #[case] every: bool, #[case] cached: bool) {
    let read = answered(argv, (ACCOUNTS, "", 0), every, cached).await;
    assert_eq!(read.expect("the usage"), shown(ACCOUNTS));
}

#[tokio::test(start_paused = true)]
async fn shows_the_agents_it_could_ask_when_one_failed() {
    let read = answered(&FRESH, (PARTIAL, "Error: could not run codex\n", 3), false, false).await.expect("the usage");
    assert_eq!(read, shown(PARTIAL));
    assert_eq!(read.accounts[2].error.as_deref(), Some("could not run codex"));
}

#[tokio::test(start_paused = true)]
async fn fails_with_the_reason_cornercase_gave_without_json() {
    let refused = answered(&FRESH, ("", "Error: no agent answered\n", 1), false, false).await;
    let refused = serde_json::to_value(refused.expect_err("a failure")).expect("serializes");
    assert_eq!(refused, json!({ "code": "failed", "message": "no agent answered" }));
}

#[tokio::test(start_paused = true)]
async fn says_the_server_restarted_even_with_an_answer_printed() {
    let refused = answered(&FRESH, (ACCOUNTS, "Error: the server restarted\n", 4), false, false).await;
    let refused = serde_json::to_value(refused.expect_err("a stale boot")).expect("serializes");
    assert_eq!(refused["code"], "stale_boot");
}

#[test]
fn refuses_without_a_connected_machine() {
    let ipc = Ipc::new(Studio::new().reloaded());
    let refused = ipc.invoke("usage", json!({ "every": false, "cached": true })).expect_err("no machine");
    assert_eq!(refused["code"], "not_connected");
}
