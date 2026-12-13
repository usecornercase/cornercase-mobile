use serde_json::{Value, json};

use super::*;
use crate::test_util::{BOOT, Ipc, Studio, connected_with};

const CHECKS: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/pull-request/0.14.30/checks.json"
));
const ASKED: [&str; 6] = ["pull-request", "--workspace", "2", "--boot", BOOT, "--json"];

async fn asked(answer: (&str, &str, i32)) -> Result<Value, Value> {
    let (stdout, stderr, code) = answer;
    let stdout: Vec<&str> = stdout.lines().collect();
    let stderr: Vec<&str> = stderr.lines().collect();
    let ipc = connected_with(|fake| fake.answer(&ASKED, &stdout, &stderr, code)).await;
    ipc.invoke("pull_request", json!({ "workspace": 2, "boot": BOOT }))
}

#[tokio::test(start_paused = true)]
async fn answers_what_cornercase_read() {
    let read = asked((CHECKS, "", 0)).await.expect("a pull request's read");
    let printed: PullRead = serde_json::from_str(CHECKS).expect("the fixture parses");
    assert_eq!(serde_json::from_value::<PullRead>(read).expect("the answer is a read"), printed);
}

#[tokio::test(start_paused = true)]
async fn fails_with_the_reason_without_its_prefix() {
    let refused = asked(("", "Error: gh is not logged in: run gh auth login\n", 1)).await;
    assert_eq!(refused, Err(json!({ "code": "failed", "message": "gh is not logged in: run gh auth login" })));
}

#[tokio::test(start_paused = true)]
async fn says_the_server_restarted_on_exit_4() {
    let refused = asked(("", "Error: stale boot: the server restarted\n", 4)).await;
    assert_eq!(refused.expect_err("a stale boot")["code"], "stale_boot");
}

#[test]
fn says_it_is_not_connected_rather_than_asking() {
    let ipc = Ipc::new(Studio::new().reloaded());
    let refused = ipc.invoke("pull_request", json!({ "workspace": 2, "boot": BOOT })).expect_err("no machine");
    assert_eq!(refused, json!({ "code": "not_connected", "message": "no machine is connected" }));
}
