use rstest::rstest;
use serde_json::{Value, json};

use super::{add_todo, check_todo, edit_todo};
use crate::commands::error::CommandError;
use crate::test_util::{APP, BOOT, Ipc, Studio, connected_with, queueing, written};

const NO_ITEM: &str = "there is no todo 9";

fn json_of(error: &CommandError) -> Value {
    serde_json::to_value(error).expect("an error serializes")
}

async fn adding(answer: Option<Value>, text: &str) -> (Result<(), Value>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let added = add_todo(&ipc.state(), text).await.map_err(|error| json_of(&error));
    (added, written(&lines))
}

async fn checking(answer: Option<Value>, id: u64, done: bool) -> (Result<(), Value>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let checked = check_todo(&ipc.state(), id, done).await.map_err(|error| json_of(&error));
    (checked, written(&lines))
}

async fn editing(answer: Option<Value>, id: u64, text: &str) -> (Result<(), Value>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let edited = edit_todo(&ipc.state(), id, text).await.map_err(|error| json_of(&error));
    (edited, written(&lines))
}

fn printed() -> Value {
    json!({ "status": 0, "text": "4\n" })
}

mod adding_an_item {
    use super::*;

    #[rstest]
    #[case::words("Clean the old worktrees")]
    #[case::a_leading_dash("-v prints too much")]
    #[tokio::test(start_paused = true)]
    async fn queues_the_text_as_one_word_after_the_end_of_options(#[case] text: &str) {
        let (added, written) = adding(Some(printed()), text).await;
        assert_eq!(added, Ok(()));
        assert_eq!(written, [json!({ "args": ["todo", "add", "--", text] })]);
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let refusal = json!({ "status": 1, "error": "Error: the todo needs a text\n" });
        let (added, _) = adding(Some(refusal), " ").await;
        assert_eq!(added, Err(json!({ "code": "failed", "message": "the todo needs a text" })));
    }

    #[tokio::test(start_paused = true)]
    async fn may_have_added_it_when_the_answer_is_lost() {
        let (added, written) = adding(None, "Clean the old worktrees").await;
        assert_eq!(written.len(), 1);
        assert_eq!(added, Err(json_of(&CommandError::maybe_sent())));
    }
}

mod checking_an_item {
    use super::*;

    #[rstest]
    #[case::off(true, "done")]
    #[case::back_on(false, "undone")]
    #[tokio::test(start_paused = true)]
    async fn queues_the_action_with_the_id(#[case] done: bool, #[case] action: &str) {
        let (checked, written) = checking(Some(printed()), 7, done).await;
        assert_eq!(checked, Ok(()));
        assert_eq!(written, [json!({ "args": ["todo", action, "7"] })]);
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let refusal = json!({ "status": 1, "error": format!("Error: {NO_ITEM}\n") });
        let (checked, _) = checking(Some(refusal), 9, true).await;
        assert_eq!(checked, Err(json!({ "code": "failed", "message": NO_ITEM })));
    }
}

mod editing_an_item {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn queues_the_id_and_the_text_after_the_end_of_options() {
        let (edited, written) = editing(Some(printed()), 7, "-v prints too much").await;
        assert_eq!(edited, Ok(()));
        assert_eq!(written, [json!({ "args": ["todo", "edit", "--", "7", "-v prints too much"] })]);
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let refusal = json!({ "status": 1, "error": format!("Error: {NO_ITEM}\n") });
        let (edited, _) = editing(Some(refusal), 9, "Ship it").await;
        assert_eq!(edited, Err(json!({ "code": "failed", "message": NO_ITEM })));
    }
}

mod reading_the_list {
    use super::*;

    #[test]
    fn is_null_without_a_connection() {
        let ipc = Ipc::new(Studio::new().reloaded());
        assert_eq!(ipc.invoke("todos", json!({ "machine": 1 })), Ok(Value::Null));
    }

    async fn listing(todos: &Value) -> (Ipc, u64) {
        let line = json!({ "boot": BOOT, "revision": 2, "todos": todos }).to_string();
        let ipc = connected_with(|fake| fake.open(APP, &[&line])).await;
        let machine = ipc.state().active().as_ref().map(|active| active.machine().0).expect("a machine is active");
        (ipc, machine)
    }

    #[tokio::test(start_paused = true)]
    async fn is_the_list_of_the_app_line_once_it_came() {
        let todos = json!([{ "id": 3, "text": "Clean the old worktrees", "done": false }]);
        let (ipc, machine) = listing(&todos).await;
        assert_eq!(ipc.invoke("todos", json!({ "machine": machine })), Ok(todos));
    }

    #[tokio::test(start_paused = true)]
    async fn is_null_for_a_machine_that_is_not_the_active_one() {
        let todos = json!([{ "id": 3, "text": "Clean the old worktrees", "done": false }]);
        let (ipc, machine) = listing(&todos).await;
        assert_eq!(ipc.invoke("todos", json!({ "machine": machine + 1 })), Ok(Value::Null));
    }
}

mod without_a_connection {
    use super::*;

    #[rstest]
    #[case::adding("todo_add", json!({ "text": "Clean the old worktrees" }))]
    #[case::checking("todo_check", json!({ "id": 7, "done": true }))]
    #[case::editing("todo_edit", json!({ "id": 7, "text": "Ship it" }))]
    fn queues_nothing_and_says_so(#[case] command: &str, #[case] args: Value) {
        let refused = Ipc::new(Studio::new().reloaded()).invoke(command, args);
        assert_eq!(refused, Err(json_of(&CommandError::not_connected())));
    }
}
