use rstest::rstest;
use serde_json::{Value, json};

use super::{say, see, stop};
use crate::commands::error::CommandError;
use crate::test_util::{APP, BOOT, Ipc, Studio, connected_with, queueing, written};

const HISTORY: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../crates/core/tests/fixtures/control/bot/v1/history.json"));
const SAID: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../crates/core/tests/fixtures/control/bot/v1/say.json"));
const NO_BOT: &str = "no bot ghost; cornercase bot list shows them";

fn json_of(error: &CommandError) -> Value {
    serde_json::to_value(error).expect("an error serializes")
}

async fn saying(answer: Option<Value>, text: &str) -> (Result<Value, Value>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let said = say(&ipc.state(), "prs", text.to_owned()).await;
    let said = said.map(|line| serde_json::to_value(line).expect("a line serializes")).map_err(|error| json_of(&error));
    (said, written(&lines))
}

mod reading_the_list {
    use super::*;

    async fn listing(bots: &Value) -> (Ipc, u64) {
        let line = json!({ "boot": BOOT, "revision": 2, "bots": bots }).to_string();
        let ipc = connected_with(|fake| fake.open(APP, &[&line])).await;
        let machine = ipc.state().active().as_ref().map(|active| active.machine().0).expect("a machine is active");
        (ipc, machine)
    }

    fn sample() -> Value {
        json!([{ "id": "prs", "name": "PRs", "state": "idle", "unread": 0, "last": null }])
    }

    #[test]
    fn is_null_without_a_connection() {
        let ipc = Ipc::new(Studio::new().reloaded());
        assert_eq!(ipc.invoke("bots", json!({ "machine": 1 })), Ok(Value::Null));
    }

    #[tokio::test(start_paused = true)]
    async fn is_the_list_of_the_app_line_once_it_came() {
        let (ipc, machine) = listing(&sample()).await;
        assert_eq!(ipc.invoke("bots", json!({ "machine": machine })), Ok(sample()));
    }

    #[tokio::test(start_paused = true)]
    async fn is_null_for_a_machine_that_is_not_the_active_one() {
        let (ipc, machine) = listing(&sample()).await;
        assert_eq!(ipc.invoke("bots", json!({ "machine": machine + 1 })), Ok(Value::Null));
    }
}

mod reading_a_history {
    use super::*;

    #[rstest]
    #[case::the_last(json!({ "kind": "last" }), &["bot", "history", "prs", "--json", "--last", "200"])]
    #[case::after_a_line(json!({ "kind": "after", "id": 4 }), &["bot", "history", "prs", "--json", "--after", "4"])]
    #[tokio::test(start_paused = true)]
    async fn answers_the_lines_cornercase_printed(#[case] page: Value, #[case] argv: &[&str]) {
        let lines: Vec<&str> = HISTORY.lines().collect();
        let ipc = connected_with(|fake| fake.answer(argv, &lines, &[], 0)).await;
        let read = ipc.invoke("bot_history", json!({ "bot": "prs", "page": page })).expect("a history");
        let printed: Value = serde_json::from_str(HISTORY).expect("the fixture parses");
        assert_eq!(read["lines"].as_array().map(Vec::len), Some(8));
        assert_eq!(
            read["lines"][3],
            json!({ "id": 4, "at": 1_794_560_130, "kind": "bot", "text": printed["lines"][3]["text"] })
        );
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let argv = ["bot", "history", "ghost", "--json", "--last", "200"];
        let ipc = connected_with(|fake| fake.answer(&argv, &[], &[&format!("Error: {NO_BOT}")], 1)).await;
        let refused = ipc.invoke("bot_history", json!({ "bot": "ghost", "page": { "kind": "last" } }));
        assert_eq!(refused, Err(json!({ "code": "failed", "message": NO_BOT })));
    }
}

mod saying {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn queues_the_text_on_stdin_and_answers_its_line() {
        let (said, written) = saying(Some(json!({ "status": 0, "text": SAID })), "and the third one?").await;
        assert_eq!(said, Ok(json!({ "id": 9, "at": 1_794_560_200, "kind": "you", "text": "and the third one?" })));
        assert_eq!(written, [json!({ "args": ["bot", "say", "prs", "--json", "-"], "stdin": "and the third one?" })]);
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let (said, _) = saying(Some(json!({ "status": 1, "error": format!("Error: {NO_BOT}\n") })), "hi").await;
        assert_eq!(said, Err(json!({ "code": "failed", "message": NO_BOT })));
    }

    #[tokio::test(start_paused = true)]
    async fn may_have_sent_it_when_the_answer_is_lost() {
        let (said, written) = saying(None, "hi").await;
        assert_eq!(written.len(), 1);
        assert_eq!(said, Err(json_of(&CommandError::maybe_sent())));
    }
}

mod stopping_and_seeing {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn queues_a_stop_without_stdin() {
        let (ipc, lines) = queueing(Some(json!({ "status": 0, "text": "{\"bot\":\"prs\",\"stopped\":true}" }))).await;
        assert_eq!(stop(&ipc.state(), "prs").await.map_err(|error| json_of(&error)), Ok(()));
        assert_eq!(written(&lines), [json!({ "args": ["bot", "stop", "prs"] })]);
    }

    #[tokio::test(start_paused = true)]
    async fn queues_a_seen_mark_without_stdin() {
        let (ipc, lines) = queueing(Some(json!({ "status": 0, "text": "{\"bot\":\"prs\"}" }))).await;
        assert_eq!(see(&ipc.state(), "prs").await.map_err(|error| json_of(&error)), Ok(()));
        assert_eq!(written(&lines), [json!({ "args": ["bot", "seen", "prs"] })]);
    }
}

mod without_a_connection {
    use super::*;

    #[rstest]
    #[case::history("bot_history", json!({ "bot": "prs", "page": { "kind": "last" } }))]
    #[case::say("bot_say", json!({ "bot": "prs", "text": "hi" }))]
    #[case::stop("bot_stop", json!({ "bot": "prs" }))]
    #[case::seen("bot_seen", json!({ "bot": "prs" }))]
    fn queues_nothing_and_says_so(#[case] command: &str, #[case] args: Value) {
        let refused = Ipc::new(Studio::new().reloaded()).invoke(command, args);
        assert_eq!(refused, Err(json_of(&CommandError::not_connected())));
    }
}
