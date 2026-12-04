use cornercase_core::error::Error;
use rstest::rstest;
use serde_json::{Value, json};

use super::{mark_pane_seen, press_key, send_message};
use crate::commands::error::CommandError;
use crate::test_util::{Ipc, Studio, connected_with, queueing, written};

const BOOT: &str = "b1";
const READ: &[&str] = &["read", "--messages", "--pane", "543", "--boot", BOOT, "--last", "20", "--json"];
const PAGE: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/read-messages/v1/page.json"
));
const NO_PANE: &str = "Error: there is no pane 543; `cornercase status` lists them";
const SEND: [&str; 9] = ["send", "--pane", "543", "--boot", BOOT, "--enter", "--timeout", "30", "-"];
const AFTER: [&str; 13] = [
    "send",
    "--pane",
    "543",
    "--boot",
    BOOT,
    "--after-paste",
    "7",
    "--after-paste",
    "8",
    "--enter",
    "--timeout",
    "30",
    "-",
];
const STALE: &str = r#"{ "status": 4, "error": "Error: stale boot: the server restarted\n" }"#;

mod reading_the_conversation {
    use super::*;

    fn newest() -> Value {
        json!({ "pane": 543, "boot": BOOT, "asked": { "kind": "last" } })
    }

    #[rstest]
    #[case::the_newest(json!({ "kind": "last" }), READ)]
    #[case::before_an_id(
        json!({ "kind": "before", "id": 41 }),
        &["read", "--messages", "--pane", "543", "--boot", BOOT, "--before", "41", "--last", "20", "--json"]
    )]
    #[case::after_an_id(
        json!({ "kind": "after", "id": 41 }),
        &["read", "--messages", "--pane", "543", "--boot", BOOT, "--after", "41", "--last", "20", "--json"]
    )]
    #[tokio::test(start_paused = true)]
    async fn answers_what_cornercase_printed_for_the_page(#[case] page: Value, #[case] argv: &[&str]) {
        let lines: Vec<&str> = PAGE.lines().collect();
        let ipc = connected_with(|fake| fake.answer(argv, &lines, &[], 0)).await;
        let read = ipc.invoke("messages", json!({ "pane": 543, "boot": BOOT, "asked": page })).expect("a page");
        let printed: Value = serde_json::from_str(PAGE).expect("the fixture parses");
        assert_eq!(read, printed);
    }

    #[rstest]
    #[case::with_its_prefix(NO_PANE)]
    #[case::with_a_trailing_line("Error: there is no pane 543; `cornercase status` lists them\n")]
    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_of_its_one_target(#[case] stderr: &str) {
        let ipc = connected_with(|fake| fake.answer(READ, &[], &[stderr], 1)).await;
        let refused = ipc.invoke("messages", newest()).expect_err("no such pane");
        assert_eq!(
            refused,
            json!({ "code": "failed", "message": "there is no pane 543; `cornercase status` lists them" })
        );
    }

    #[tokio::test(start_paused = true)]
    async fn says_the_server_restarted_on_exit_4() {
        let ipc = connected_with(|fake| fake.answer(READ, &[], &["Error: stale boot: the server restarted"], 4)).await;
        let refused = ipc.invoke("messages", newest()).expect_err("a stale boot");
        assert_eq!(refused["code"], "stale_boot");
    }

    #[tokio::test(start_paused = true)]
    async fn keeps_any_other_error_as_it_is() {
        let ipc = connected_with(|fake| fake.fail(READ, Error::Dropped)).await;
        let refused = ipc.invoke("messages", newest()).expect_err("the read dropped");
        assert_eq!(refused, json!({ "code": "dropped", "message": Error::Dropped.to_string() }));
    }
}

async fn sending(answer: Option<Value>, text: &str, after_paste: &[u64]) -> (Result<(), Value>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let sent =
        send_message(&ipc.state(), 543, BOOT, text.to_owned(), after_paste).await.map_err(|error| json_of(&error));
    (sent, written(&lines))
}

async fn pressing(answer: Option<Value>, names: &[&str]) -> (Result<(), Value>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let pressed = press_key(&ipc.state(), 543, BOOT, names).await.map_err(|error| json_of(&error));
    (pressed, written(&lines))
}

async fn marking_seen(answer: Option<Value>) -> (Result<(), Value>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let marked = mark_pane_seen(&ipc.state(), 543, BOOT).await.map_err(|error| json_of(&error));
    (marked, written(&lines))
}

fn stale() -> Value {
    serde_json::from_str(STALE).expect("an answer of the queue")
}

pub(super) fn json_of(error: &CommandError) -> Value {
    serde_json::to_value(error).expect("an error serializes")
}

mod sending_a_message {
    use super::*;

    const WAITING: &str = "the agent in pane 543 is waiting for an answer to a question or a permission prompt, and \
                           what you send would answer it; ask the user, then answer with `cornercase keys`";
    const NOT_CONFIRMED: &str = "not confirmed: the prompt may not have been submitted: the agent in pane 543 \
                                 recorded no new prompt after the Enter; `cornercase read --pane 543` shows where it \
                                 is, read it before sending again";

    #[rstest]
    #[case::plain("fix the failing test")]
    #[case::like_a_flag("--help me with the build")]
    #[case::on_several_lines("first line\nsecond line")]
    #[tokio::test(start_paused = true)]
    async fn writes_the_text_on_stdin_and_never_in_the_args(#[case] text: &str) {
        let (sent, written) = sending(Some(json!({ "status": 0, "text": "" })), text, &[]).await;
        assert_eq!(sent, Ok(()));
        assert_eq!(written, [json!({ "args": SEND, "stdin": text })]);
    }

    #[tokio::test(start_paused = true)]
    async fn names_the_pastes_it_follows() {
        let (sent, written) = sending(Some(json!({ "status": 0, "text": "" })), "what is in it?", &[7, 8]).await;
        assert_eq!(sent, Ok(()));
        assert_eq!(written, [json!({ "args": AFTER, "stdin": "what is in it?" })]);
    }

    #[tokio::test(start_paused = true)]
    async fn presses_enter_after_its_pastes_with_nothing_to_add() {
        let (sent, written) = sending(Some(json!({ "status": 0, "text": "" })), "", &[7]).await;
        assert_eq!(sent, Ok(()));
        assert_eq!(written, [json!({ "args": ["keys", "--pane", "543", "--boot", BOOT, "enter"] })]);
    }

    #[tokio::test(start_paused = true)]
    async fn sends_an_empty_text_that_follows_no_paste() {
        let (sent, written) = sending(Some(json!({ "status": 0, "text": "" })), "", &[]).await;
        assert_eq!(sent, Ok(()));
        assert_eq!(written, [json!({ "args": SEND, "stdin": "" })]);
    }

    #[rstest]
    #[case::waiting(WAITING)]
    #[case::not_confirmed(NOT_CONFIRMED)]
    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave(#[case] reason: &str) {
        let refusal = json!({ "status": 1, "error": format!("Error: {reason}\n") });
        let (sent, _) = sending(Some(refusal), "fix the failing test", &[]).await;
        assert_eq!(sent, Err(json!({ "code": "failed", "message": reason })));
    }

    #[tokio::test(start_paused = true)]
    async fn says_the_server_restarted_on_exit_4() {
        let (sent, _) = sending(Some(stale()), "fix the failing test", &[]).await;
        assert_eq!(sent.expect_err("a stale boot")["code"], "stale_boot");
    }

    #[tokio::test(start_paused = true)]
    async fn may_have_sent_it_when_the_answer_is_lost() {
        let (sent, written) = sending(None, "fix the failing test", &[]).await;
        assert_eq!(written.len(), 1);
        assert_eq!(sent, Err(json_of(&CommandError::maybe_sent())));
    }
}

mod pressing_a_key {
    use super::*;

    const NOT_WAITING: &str = "the agent in pane 543 is not waiting for an answer";

    #[rstest]
    #[case::down("down")]
    #[case::enter("enter")]
    #[case::interrupt("ctrl+c")]
    #[case::a_digit("1")]
    #[tokio::test(start_paused = true)]
    async fn queues_the_keys_command_without_stdin(#[case] key: &str) {
        let (pressed, written) = pressing(Some(json!({ "status": 0, "text": "" })), &[key]).await;
        assert_eq!(pressed, Ok(()));
        assert_eq!(written, [json!({ "args": ["keys", "--pane", "543", "--boot", BOOT, key] })]);
    }

    #[rstest]
    #[case::arrows_to_a_tab(&["right", "right"])]
    #[case::arrows_then_an_option(&["right", "right", "2"])]
    #[case::a_number_then_enter(&["3", "enter"])]
    #[tokio::test(start_paused = true)]
    async fn queues_several_keys_in_one_command_in_order(#[case] names: &[&str]) {
        let (pressed, written) = pressing(Some(json!({ "status": 0, "text": "" })), names).await;
        assert_eq!(pressed, Ok(()));
        let args: Vec<&str> =
            ["keys", "--pane", "543", "--boot", BOOT].into_iter().chain(names.iter().copied()).collect();
        assert_eq!(written, [json!({ "args": args })]);
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let refusal = json!({ "status": 1, "error": format!("Error: {NOT_WAITING}\n") });
        let (pressed, _) = pressing(Some(refusal), &["enter"]).await;
        assert_eq!(pressed, Err(json!({ "code": "failed", "message": NOT_WAITING })));
    }

    #[tokio::test(start_paused = true)]
    async fn says_the_server_restarted_on_exit_4() {
        let (pressed, _) = pressing(Some(stale()), &["enter"]).await;
        assert_eq!(pressed.expect_err("a stale boot")["code"], "stale_boot");
    }

    #[tokio::test(start_paused = true)]
    async fn may_have_sent_it_when_the_answer_is_lost() {
        let (pressed, written) = pressing(None, &["enter"]).await;
        assert_eq!(written.len(), 1);
        assert_eq!(pressed, Err(json_of(&CommandError::maybe_sent())));
    }

    #[rstest]
    #[case::empty(&[""], "")]
    #[case::an_option(&["--force"], "--force")]
    #[case::two_keys_in_one_name(&["down enter"], "down enter")]
    #[case::a_bad_one_after_good_ones(&["right", "right", "--force"], "--force")]
    #[tokio::test(start_paused = true)]
    async fn refuses_a_name_the_app_never_sends_and_queues_nothing(#[case] names: &[&str], #[case] bad: &str) {
        let (pressed, written) = pressing(Some(json!({ "status": 0, "text": "" })), names).await;
        assert_eq!(pressed, Err(json_of(&CommandError::from(Error::UnknownKey(bad.to_owned())))));
        assert_eq!(written, Vec::<Value>::new());
    }
}

mod pressing_no_key {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn is_refused_as_no_keys_and_queues_nothing() {
        let (pressed, written) = pressing(Some(json!({ "status": 0, "text": "" })), &[]).await;
        assert_eq!(pressed, Err(json_of(&CommandError::from(Error::NoKeys))));
        assert_eq!(written, Vec::<Value>::new());
    }
}

mod marking_it_seen {
    use super::*;

    const NO_AGENT: &str = "there is no agent in pane 543";

    #[tokio::test(start_paused = true)]
    async fn queues_the_mark_command_without_stdin() {
        let (marked, written) = marking_seen(Some(json!({ "status": 0, "text": "" }))).await;
        assert_eq!(marked, Ok(()));
        assert_eq!(written, [json!({ "args": ["mark", "--pane", "543", "--boot", BOOT, "--seen"] })]);
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let refusal = json!({ "status": 1, "error": format!("Error: {NO_AGENT}\n") });
        let (marked, _) = marking_seen(Some(refusal)).await;
        assert_eq!(marked, Err(json!({ "code": "failed", "message": NO_AGENT })));
    }

    #[tokio::test(start_paused = true)]
    async fn says_the_server_restarted_on_exit_4() {
        let (marked, _) = marking_seen(Some(stale())).await;
        assert_eq!(marked.expect_err("a stale boot")["code"], "stale_boot");
    }

    #[tokio::test(start_paused = true)]
    async fn may_have_sent_it_when_the_answer_is_lost() {
        let (marked, written) = marking_seen(None).await;
        assert_eq!(written.len(), 1);
        assert_eq!(marked, Err(json_of(&CommandError::maybe_sent())));
    }
}

mod without_a_connection {
    use super::*;

    #[test]
    fn says_it_is_not_connected() {
        let ipc = Ipc::new(Studio::new().reloaded());
        let refused = ipc
            .invoke("messages", json!({ "pane": 543, "boot": BOOT, "asked": { "kind": "last" } }))
            .expect_err("nothing to read from");
        assert_eq!(refused, json!({ "code": "not_connected", "message": "no machine is connected" }));
    }

    #[rstest]
    #[case::sending("send", json!({ "pane": 543, "boot": BOOT, "text": "hello", "afterPaste": [] }))]
    #[case::attaching("attach", json!({ "pane": 543 }))]
    #[case::pasting_an_attached_image("paste_attached", json!({ "pane": 543, "id": 1 }))]
    #[case::taking_a_paste_back("unpaste", json!({ "pane": 543, "path": "/tmp/shot.png" }))]
    #[case::pressing_keys("keys", json!({ "pane": 543, "boot": BOOT, "keys": ["right", "enter"] }))]
    #[case::marking_it_seen("mark_seen", json!({ "pane": 543, "boot": BOOT }))]
    fn says_it_is_not_connected_rather_than_queueing(#[case] command: &str, #[case] args: Value) {
        let ipc = Ipc::new(Studio::new().reloaded());
        let refused = ipc.invoke(command, args).expect_err("nowhere to queue");
        assert_eq!(refused, json!({ "code": "not_connected", "message": "no machine is connected" }));
    }
}
