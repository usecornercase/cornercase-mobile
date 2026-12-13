use cornercase_core::cli::bots::{Bot, BotLine};

use super::*;

fn app_with_bots(revision: u64, bots: &Value) -> String {
    json!({ "boot": BOOT, "revision": revision, "version": "app", "bots": bots }).to_string()
}

fn prs(unread: u32) -> Value {
    json!([{ "id": "prs", "name": "PRs", "state": "idle", "unread": unread, "last": null }])
}

fn listed(unread: u32) -> Option<Vec<Bot>> {
    serde_json::from_value(prs(unread)).ok()
}

fn lists(recorder: &Recorder) -> Vec<Option<Vec<Bot>>> {
    recorder.bots().into_iter().map(|changed| changed.bots).collect()
}

mod the_list {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn is_sent_when_the_app_line_comes() {
        let studio = Studio::new();
        let fake = apps_one_by_one(serving(&[snapshot(BOOT, 7, "first")]), &[app_with_bots(1, &prs(0))]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(recorder.bots(), [BotsChanged { machine: studio.id.0, bots: listed(0) }]);
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_once_per_change() {
        let studio = Studio::new();
        let lines = [app_with_bots(1, &prs(0)), app_with_bots(2, &prs(0)), app_with_bots(3, &prs(2))];
        let fake = apps_one_by_one(serving(&[snapshot(BOOT, 7, "first")]), &lines);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(lists(&recorder), [listed(0), listed(2)]);
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_as_none_after_a_restart() {
        let studio = Studio::new();
        let apps = vec![
            FakeTransport::default().open(APP, &[&app_with_bots(1, &prs(1))]),
            FakeTransport::default().open(APP, &[]),
        ];
        let fake = restarting_after(slow(FakeTransport::default(), STATUS, first_watch()), apps);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(lists(&recorder), [listed(1), None]);
    }
}

mod what_a_bot_said {
    use super::*;

    async fn heard_after(event: Value) -> (MachineId, Recorder) {
        let studio = Studio::new();
        let fake = later(serving(&[snapshot(BOOT, 7, "first")]), EVENTS, &[event.to_string()]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        (studio.id, recorder)
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_with_its_line() {
        let line = json!({ "id": 3, "at": 1_794_560_100, "kind": "you", "text": "review my open PRs", "tool": "x" });
        let (machine, recorder) =
            heard_after(json!({ "time": HEARD, "event": "bot", "bot": "prs", "line": line })).await;
        let line = BotLine { id: 3, at: 1_794_560_100, kind: "you".to_owned(), text: "review my open PRs".to_owned() };
        let heard = BotHeard { machine: machine.0, bot: "prs".to_owned(), line: Some(line), state: None };
        assert_eq!(recorder.bots_heard(), [heard]);
        assert_eq!(recorder.pane_statuses(), []);
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_with_its_state() {
        let (machine, recorder) =
            heard_after(json!({ "time": HEARD, "event": "bot", "bot": "prs", "state": "thinking" })).await;
        let heard =
            BotHeard { machine: machine.0, bot: "prs".to_owned(), line: None, state: Some("thinking".to_owned()) };
        assert_eq!(recorder.bots_heard(), [heard]);
    }

    #[tokio::test(start_paused = true)]
    async fn is_not_sent_for_a_change_the_list_carries() {
        let (_, recorder) =
            heard_after(json!({ "time": HEARD, "event": "bot", "bot": "prs", "change": "created" })).await;
        assert_eq!(recorder.bots_heard(), []);
        assert_eq!(recorder.pane_statuses(), []);
    }

    #[test]
    fn carries_its_fields() {
        let line = BotLine { id: 5, at: 9, kind: "bot".to_owned(), text: "Two are blocked.".to_owned() };
        let heard = BotHeard { machine: 7, bot: "prs".to_owned(), line: Some(line), state: None };
        let expected = json!({ "machine": 7, "bot": "prs", "line": { "id": 5, "at": 9, "kind": "bot", "text": "Two are blocked." }, "state": null });
        assert_eq!(serde_json::to_value(heard).expect("an event serializes"), expected);
    }
}

mod which_changes_touch_the_list {
    use cornercase_core::store::Change;

    use super::super::super::touches_bots;

    #[test]
    fn only_the_app_feed_does() {
        assert!(touches_bots(&Change::App));
        assert!(!touches_bots(&Change::Session));
        assert!(!touches_bots(&Change::Reopened));
    }
}
