use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::board::fixtures::{agent, pane, project, session, tab, workspace};
use crate::cli::queue::fixtures::{APP, SHOW, SHOW_NONE};
use crate::cli::status::fixtures::APP as OLD_APP;
use crate::cli::status::{Pane, Project};

const BOOT: &str = "4242-1797148800";
const ACME: &str = "/home/me/src/acme-store";

fn app() -> Value {
    serde_json::from_str(APP).expect("an app line")
}

fn named(path: &str, name: &str, panes: Vec<Pane>) -> Project {
    Project {
        path: Some(path.to_owned()),
        name: name.to_owned(),
        ..project(1, vec![workspace(2, vec![tab(3, panes)])])
    }
}

fn machine(panes: Vec<Pane>) -> Snapshot {
    Snapshot { boot: BOOT.to_owned(), ..session(vec![named(ACME, "acme-store", panes)]) }
}

fn open() -> Snapshot {
    machine(vec![agent(7, "working"), agent(8, "waiting"), agent(9, "idle"), agent(10, "working")])
}

fn listed(session: Option<&Snapshot>) -> Vec<Scheduled> {
    scheduled(&app(), session)
}

fn by_id(entries: &[Scheduled], id: u64) -> Scheduled {
    entries.iter().find(|entry| entry.id == id).cloned().expect("the entry")
}

fn one(entry: &Value, session: Option<&Snapshot>) -> Vec<Scheduled> {
    scheduled(&json!({ "queue": [entry] }), session)
}

fn started(pane: u64, server: &str) -> Value {
    json!({ "id": 1, "state": "started", "pane": pane, "server": server, "place": { "project": ACME } })
}

mod asking {
    use super::*;

    #[test]
    fn runs_an_entry() {
        assert_eq!(run_args(45), ["queue", "run", "45"]);
    }

    #[test]
    fn pauses_a_routine() {
        assert_eq!(pause_args(43), ["queue", "pause", "43"]);
    }

    #[test]
    fn resumes_a_routine() {
        assert_eq!(resume_args(44), ["queue", "resume", "44"]);
    }

    #[test]
    fn shows_a_run_as_json() {
        assert_eq!(show_args(51), ["queue", "show", "51", "--json"]);
    }

    #[test]
    fn writes_the_whole_id() {
        assert_eq!(run_args(u64::MAX)[2], u64::MAX.to_string());
    }
}

mod reading {
    use super::*;

    #[test]
    fn keeps_every_entry_but_the_bots_in_the_feeds_order() {
        let ids: Vec<u64> = listed(None).iter().map(|entry| entry.id).collect();
        assert_eq!(ids, [41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54]);
    }

    #[test]
    fn reads_a_timed_entry() {
        let entry = by_id(&listed(Some(&open())), 41);
        let expected = Scheduled {
            id: 41,
            label: "#212 Coupon codes ignore case".to_owned(),
            project: "acme-store".to_owned(),
            agent: "claude".to_owned(),
            state: "pending".to_owned(),
            at: 1_797_181_200,
            ..Scheduled::default()
        };
        assert_eq!(entry, expected);
    }

    #[test]
    fn reads_an_entry_that_waits_for_room() {
        let entry = by_id(&listed(None), 42);
        assert!(entry.waits);
        assert_eq!(entry.position, Some(2));
        assert_eq!(entry.why.as_deref(), Some("needs 6 GB · this computer 4.1 GB"));
        assert_eq!(entry.flow.as_deref(), Some("classic"));
    }

    #[test]
    fn reads_a_routine_and_its_next_time() {
        let entry = by_id(&listed(None), 43);
        assert_eq!(entry.repeat.as_deref(), Some("weekday 09:00"));
        assert_eq!(entry.next, Some(1_797_238_800));
        assert!(!entry.paused);
    }

    #[test]
    fn reads_a_paused_routine_without_a_next_time() {
        let entry = by_id(&listed(None), 44);
        assert!(entry.paused);
        assert_eq!(entry.next, None);
        assert_eq!(entry.project, "weather-kit");
    }

    #[test]
    fn reads_a_failed_run_with_its_routine_and_reason() {
        let entry = by_id(&listed(None), 45);
        assert_eq!(entry.state, "failed");
        assert_eq!(entry.routine, Some(43));
        assert_eq!(entry.reason.as_deref(), Some("npm ci failed"));
        assert_eq!(entry.started, Some(1_797_138_000));
    }

    #[test]
    fn reads_a_missed_run() {
        let entry = by_id(&listed(None), 47);
        assert_eq!((entry.state.as_str(), entry.routine, entry.reason), ("missed", Some(44), None));
    }

    #[test]
    fn reads_whether_a_run_kept_a_result() {
        let entries = listed(None);
        let results: Vec<(u64, bool)> = [48, 49, 50, 51].iter().map(|id| (*id, by_id(&entries, *id).result)).collect();
        assert_eq!(results, [(48, true), (49, false), (50, true), (51, true)]);
    }

    #[test]
    fn reads_an_entry_whose_prompt_was_not_taken() {
        assert!(by_id(&listed(None), 49).unsent);
    }

    #[test]
    fn reads_the_linked_machine_a_run_went_to() {
        assert_eq!(by_id(&listed(None), 52).machine.as_deref(), Some("studio"));
        assert_eq!(by_id(&listed(None), 48).machine, None);
    }

    #[test]
    fn reads_a_failed_entry_that_waited_for_room_without_a_place_in_line() {
        let entry = by_id(&listed(None), 54);
        assert!(entry.waits);
        assert_eq!(entry.position, None);
        assert_eq!(entry.reason.as_deref(), Some("no machine had room"));
    }

    #[test]
    fn reads_an_empty_reason_as_none() {
        let entry = json!({ "id": 1, "state": "failed", "reason": "", "place": { "project": ACME } });
        assert_eq!(one(&entry, None)[0].reason, None);
    }

    #[test]
    fn still_reads_the_older_app_line() {
        let app: Value = serde_json::from_str(OLD_APP).expect("an app line");
        let entries = scheduled(&app, None);
        assert_eq!(entries.len(), 1);
        assert_eq!((entries[0].id, entries[0].project.as_str()), (3, "web-shop"));
    }
}

mod lenient {
    use super::*;

    #[rstest]
    #[case::no_queue(json!({ "todos": [] }))]
    #[case::not_a_list(json!({ "queue": { "id": 1 } }))]
    #[case::not_an_object(json!([]))]
    fn reads_nothing_without_a_list(#[case] app: Value) {
        assert_eq!(scheduled(&app, None), []);
    }

    #[test]
    fn skips_a_malformed_entry_and_keeps_the_others() {
        let app = json!({ "queue": [
            { "id": 1, "state": "pending", "place": { "project": ACME } },
            { "id": "two", "state": "pending" },
            { "id": 3, "state": "pending", "place": { "project": ACME } },
        ] });
        let ids: Vec<u64> = scheduled(&app, None).iter().map(|entry| entry.id).collect();
        assert_eq!(ids, [1, 3]);
    }

    #[test]
    fn ignores_keys_it_does_not_know() {
        let entry = json!({ "id": 1, "state": "pending", "later": { "a": 1 }, "place": { "project": ACME } });
        assert_eq!(one(&entry, None)[0].id, 1);
    }
}

mod naming {
    use super::*;

    fn project_of(path: &str, session: Option<&Snapshot>) -> String {
        one(&json!({ "id": 1, "state": "pending", "place": { "project": path } }), session)[0].project.clone()
    }

    #[test]
    fn names_the_project_as_the_session_does() {
        let session = machine(Vec::new());
        assert_eq!(project_of(ACME, Some(&session)), "acme-store");
    }

    #[test]
    fn prefers_the_projects_custom_name() {
        let mut session = machine(Vec::new());
        session.projects[0].custom_name = Some("Shop".to_owned());
        assert_eq!(project_of(ACME, Some(&session)), "Shop");
    }

    #[rstest]
    #[case::unix("/home/me/src/weather-kit", "weather-kit")]
    #[case::trailing_slash("/home/me/src/weather-kit/", "weather-kit")]
    #[case::windows("C:\\Users\\me\\weather-kit", "weather-kit")]
    #[case::bare("weather-kit", "weather-kit")]
    #[case::root("/", "/")]
    #[case::empty("", "")]
    fn falls_back_to_the_paths_last_segment(#[case] path: &str, #[case] expected: &str) {
        assert_eq!(project_of(path, Some(&machine(Vec::new()))), expected);
    }
}

mod opening {
    use super::*;

    #[test]
    fn opens_a_started_run_on_an_agent_of_this_boot() {
        assert_eq!(by_id(&listed(Some(&open())), 48).pane, Some(7));
    }

    #[test]
    fn opens_a_kept_run() {
        assert_eq!(by_id(&listed(Some(&open())), 50).pane, Some(9));
    }

    #[test]
    fn does_not_open_a_run_on_a_linked_machine() {
        assert_eq!(by_id(&listed(Some(&open())), 52).pane, None);
    }

    #[test]
    fn does_not_open_without_a_session() {
        assert_eq!(by_id(&listed(None), 48).pane, None);
    }

    #[test]
    fn does_not_open_a_pane_of_another_boot() {
        assert_eq!(one(&started(7, "1-1"), Some(&open()))[0].pane, None);
    }

    #[test]
    fn does_not_open_a_pane_that_is_gone() {
        assert_eq!(one(&started(99, BOOT), Some(&open()))[0].pane, None);
    }

    #[test]
    fn does_not_open_a_pane_without_an_agent() {
        let session = machine(vec![pane(7, None, None)]);
        assert_eq!(one(&started(7, BOOT), Some(&session))[0].pane, None);
    }

    #[test]
    fn does_not_open_an_entry_that_is_not_started() {
        let entry = json!({ "id": 1, "state": "removed", "pane": 7, "server": BOOT, "place": { "project": ACME } });
        assert_eq!(one(&entry, Some(&open()))[0].pane, None);
    }
}

mod showing {
    use super::*;

    #[test]
    fn reads_a_runs_result_and_its_pull_request() {
        let shown: Shown = serde_json::from_str(SHOW).expect("a shown entry");
        let expected = Outcome {
            at: 1_797_156_600,
            text: "Labelled **4 issues** and closed 1 duplicate.".to_owned(),
            cut: true,
            agent: Some("claude".to_owned()),
            branch: Some("routine/triage-new-issues".to_owned()),
            pull_request: Some(Pull {
                number: 41,
                title: "Label the new issues".to_owned(),
                url: "https://example.com/acme/store/pull/41".to_owned(),
                state: "open".to_owned(),
                checks: Some("passed".to_owned()),
            }),
        };
        assert_eq!(shown, Shown { started: Some(1_797_156_000), result: Some(expected), note: None });
    }

    #[test]
    fn reads_why_a_run_has_no_result() {
        let shown: Shown = serde_json::from_str(SHOW_NONE).expect("a shown entry");
        let note = Some("the run failed before the agent started".to_owned());
        assert_eq!(shown, Shown { started: Some(1_797_138_000), result: None, note });
    }
}
