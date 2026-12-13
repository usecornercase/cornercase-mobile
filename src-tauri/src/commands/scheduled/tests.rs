use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::commands::error::ErrorCode;
use crate::test_util::{
    APP, BOOT, Ipc, Studio, connected_to, connected_with, queueing, serving, settle, snapshot, written,
};

const SHOW: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../crates/core/tests/fixtures/control/queue/0.14.30/show.json"));
const SHOW_NONE: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../crates/core/tests/fixtures/control/queue/0.14.30/show-none.json"
));

#[derive(Clone, Copy, Debug)]
enum Act {
    Run,
    Pause,
    Resume,
}

async fn act_on(act: Act, ipc: &Ipc) -> Result<(), CommandError> {
    match act {
        Act::Run => queue_run(ipc.state(), 45).await,
        Act::Pause => queue_pause(ipc.state(), 43).await,
        Act::Resume => queue_resume(ipc.state(), 44).await,
    }
}

async fn acted(act: Act, answer: Option<Value>) -> (Result<(), CommandError>, Vec<Value>) {
    let (ipc, lines) = queueing(answer).await;
    let acted = act_on(act, &ipc).await;
    (acted, written(&lines))
}

async fn shown(answer: (&str, &str, i32)) -> Result<Shown, CommandError> {
    let (stdout, stderr, code) = answer;
    let (stdout, stderr): (Vec<&str>, Vec<&str>) = (stdout.lines().collect(), stderr.lines().collect());
    let argv = ["queue", "show", "51", "--json"];
    let studio = connected_to(serving(&[snapshot(BOOT, 7, "first")]).answer(&argv, &stdout, &stderr, code));
    settle().await;
    show(&studio.state, 51).await
}

mod acting {
    use super::*;

    #[rstest]
    #[case::run(Act::Run, ["queue", "run", "45"])]
    #[case::pause(Act::Pause, ["queue", "pause", "43"])]
    #[case::resume(Act::Resume, ["queue", "resume", "44"])]
    #[tokio::test(start_paused = true)]
    async fn queues_its_words_with_the_entrys_id(#[case] act: Act, #[case] args: [&str; 3]) {
        let (acted, written) = acted(act, Some(json!({ "status": 0, "text": "45", "error": "" }))).await;
        assert_eq!(written, [json!({ "args": args })]);
        assert_eq!(acted, Ok(()));
    }

    #[tokio::test(start_paused = true)]
    async fn gives_the_reason_cornercase_gave() {
        let refusal = json!({ "status": 1, "error": "Error: there is no queue entry 45\n" });
        let (refused, _) = acted(Act::Run, Some(refusal)).await;
        let message = "there is no queue entry 45".to_owned();
        assert_eq!(refused, Err(CommandError { code: ErrorCode::Failed, message }));
    }

    #[tokio::test(start_paused = true)]
    async fn may_have_run_it_when_the_answer_is_lost() {
        let (refused, written) = acted(Act::Run, None).await;
        assert_eq!(written.len(), 1);
        assert_eq!(refused, Err(CommandError::maybe_sent()));
    }

    #[rstest]
    #[case::run(Act::Run)]
    #[case::pause(Act::Pause)]
    #[case::resume(Act::Resume)]
    #[tokio::test(start_paused = true)]
    async fn is_not_connected_without_a_machine(#[case] act: Act) {
        let ipc = Ipc::new(Studio::new().reloaded());
        let refused = act_on(act, &ipc).await;
        assert_eq!(refused, Err(CommandError::not_connected()));
    }
}

mod adding {
    use cornercase_core::cli::queue::add::When;
    use cornercase_core::cli::start::Place;

    use super::*;

    fn form() -> QueueAdd {
        QueueAdd {
            when: When::At { at: "in 2h".to_owned() },
            place: Place::Workspace { workspace: 12 },
            agent: "claude".to_owned(),
            flow: String::new(),
            prompt: "fix the login".to_owned(),
            key: String::new(),
            source: String::new(),
            issue_branch: String::new(),
            accounts: vec![],
            boot: Some(BOOT.to_owned()),
        }
    }

    async fn added(answer: Option<Value>) -> (Result<(), CommandError>, Vec<Value>) {
        let (ipc, lines) = queueing(answer).await;
        let added = queue_add(ipc.state(), form()).await;
        (added, written(&lines))
    }

    #[tokio::test(start_paused = true)]
    async fn queues_the_words_of_the_form() {
        let (added, written) = added(Some(json!({ "status": 0, "text": "46", "error": "" }))).await;
        let args = [
            "queue",
            "add",
            "--at=in 2h",
            "--agent=claude",
            "--workspace",
            "12",
            "--prompt=fix the login",
            "--boot",
            BOOT,
        ];
        assert_eq!(written, [json!({ "args": args })]);
        assert_eq!(added, Ok(()));
    }

    #[tokio::test(start_paused = true)]
    async fn gives_the_reason_cornercase_gave() {
        let refusal = json!({ "status": 1, "error": "Error: there is no workspace 12\n" });
        let (refused, _) = added(Some(refusal)).await;
        let message = "there is no workspace 12".to_owned();
        assert_eq!(refused, Err(CommandError { code: ErrorCode::Failed, message }));
    }

    #[tokio::test(start_paused = true)]
    async fn may_have_scheduled_it_when_the_answer_is_lost() {
        let (refused, written) = added(None).await;
        assert_eq!(written.len(), 1);
        assert_eq!(refused, Err(CommandError::maybe_sent()));
    }
}

mod showing {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn reads_the_runs_result() {
        let read = shown((SHOW, "", 0)).await.expect("the run");
        assert_eq!(read, serde_json::from_str::<Shown>(SHOW).expect("the fixture parses"));
        assert_eq!(read.result.and_then(|result| result.pull_request).map(|pull| pull.number), Some(41));
    }

    #[tokio::test(start_paused = true)]
    async fn reads_why_there_is_no_result() {
        let read = shown((SHOW_NONE, "", 0)).await.expect("the run");
        assert_eq!((read.result, read.note.as_deref()), (None, Some("the run failed before the agent started")));
    }

    #[tokio::test(start_paused = true)]
    async fn fails_with_the_reason_cornercase_gave() {
        let refused = shown(("", "Error: there is no queue entry 51\n", 1)).await;
        let refused = serde_json::to_value(refused.expect_err("a failure")).expect("serializes");
        assert_eq!(refused, json!({ "code": "failed", "message": "there is no queue entry 51" }));
    }

    #[tokio::test(start_paused = true)]
    async fn is_not_connected_without_a_machine() {
        let studio = Studio::new();
        assert_eq!(show(&studio.state, 51).await, Err(CommandError::not_connected()));
    }
}

mod the_list {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn is_the_active_machines() {
        let studio = connected_to(serving(&[snapshot(BOOT, 7, "first")]));
        settle().await;
        assert_eq!(latest(&studio.state), Some(Vec::new()));
    }

    #[test]
    fn is_none_without_an_active_machine() {
        assert_eq!(latest(&Studio::new().state), None);
    }
}

mod through_the_commands {
    use super::*;

    fn queued() -> String {
        let entry = json!({ "id": 3, "at": 1_797_181_200, "label": "Fix the login", "agent": "claude",
            "state": "pending", "place": { "project": "/home/me/shop" } });
        json!({ "revision": 1, "version": "app", "boot": BOOT, "todos": [], "queue": [entry] }).to_string()
    }

    #[tokio::test(start_paused = true)]
    async fn scheduled_gives_the_machines_entries() {
        let ipc = connected_with(|fake| fake.open(APP, &[&queued()])).await;
        let entries = scheduled(ipc.state()).expect("the entries are known");
        assert_eq!(
            entries.iter().map(|entry| (entry.id, entry.label.as_str())).collect::<Vec<_>>(),
            [(3, "Fix the login")]
        );
    }

    #[tokio::test(start_paused = true)]
    async fn scheduled_is_none_without_a_machine() {
        let ipc = Ipc::new(Studio::new().state);
        assert_eq!(scheduled(ipc.state()), None);
    }

    #[tokio::test(start_paused = true)]
    async fn queue_show_reads_the_runs_result() {
        let argv = ["queue", "show", "51", "--json"];
        let ipc = connected_with(|fake| fake.answer(&argv, &[SHOW], &[], 0)).await;
        let read = queue_show(ipc.state(), 51).await.expect("the run");
        assert_eq!(read, serde_json::from_str::<Shown>(SHOW).expect("the fixture parses"));
    }
}
