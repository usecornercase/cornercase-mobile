use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::cli::recap::fixtures::{EMPTY, FAILED, NOW, UNWRITTEN};

fn shown(text: &str) -> Recap {
    serde_json::from_str::<Answer>(text).expect("an answer").shown()
}

fn of(value: &Value) -> Recap {
    shown(&value.to_string())
}

fn place(recap: &Recap, id: &str) -> RecapPlace {
    recap.places.get(id).cloned().expect("a place")
}

mod asking {
    use super::*;

    #[rstest]
    #[case::now(Range::Now, false, &["recap", "now", "--json"])]
    #[case::now_fresh(Range::Now, true, &["recap", "now", "--fresh", "--json"])]
    #[case::yesterday(Range::Yesterday, false, &["recap", "yesterday", "--json"])]
    #[case::yesterday_fresh(Range::Yesterday, true, &["recap", "yesterday", "--fresh", "--json"])]
    #[case::week(Range::Week, false, &["recap", "week", "--json"])]
    #[case::week_fresh(Range::Week, true, &["recap", "week", "--fresh", "--json"])]
    fn asks_for_the_recap(#[case] range: Range, #[case] fresh: bool, #[case] expected: &[&str]) {
        assert_eq!(argv(range, fresh), expected);
    }

    #[rstest]
    #[case::now(Range::Now, "\"now\"")]
    #[case::yesterday(Range::Yesterday, "\"yesterday\"")]
    #[case::week(Range::Week, "\"week\"")]
    fn a_range_travels_as_its_word(#[case] range: Range, #[case] word: &str) {
        assert_eq!(serde_json::to_string(&range).expect("json"), word);
        assert_eq!(serde_json::from_str::<Range>(word).expect("a range"), range);
    }
}

mod reading {
    use super::*;

    #[test]
    fn reads_the_text_and_who_wrote_it() {
        let recap = shown(NOW);
        assert!(recap.text.as_deref().is_some_and(|text| text.starts_with("## Needs you\n- [c1] asks")));
        assert_eq!(recap.agent.as_deref(), Some("claude"));
        assert_eq!(recap.written_at.as_deref(), Some("2026-12-13T11:56:00.000Z"));
        assert_eq!(recap.label.as_deref(), Some("sun 13 dec"));
        assert_eq!((recap.empty, recap.error, recap.outdated), (None, None, false));
    }

    #[test]
    fn names_a_conversation_by_project_workspace_and_tab() {
        let c1 = place(&shown(NOW), "c1");
        assert_eq!(
            c1,
            RecapPlace {
                label: "acme-store › fix-cart-totals › codex".to_owned(),
                pull: false,
                agent: Some("codex".to_owned()),
                conversation: Some("019a3f6e-6c1d-7b20-9e4a-5d2b8c1f0a31".to_owned()),
                pane: Some(13),
                boot: Some("b7c1e0a2".to_owned()),
                url: None,
            }
        );
    }

    #[test]
    fn names_a_pull_request_by_its_number() {
        let p1 = place(&shown(NOW), "p1");
        assert_eq!(p1.label, "#41");
        assert!(p1.pull);
        assert_eq!(p1.url.as_deref(), Some("https://example.com/acme/acme-store/pull/41"));
        assert_eq!((p1.agent, p1.pane, p1.boot), (None, None, None));
    }

    #[test]
    fn reads_every_place() {
        let ids: Vec<String> = shown(NOW).places.into_keys().collect();
        assert_eq!(ids, ["c1", "c2", "c3", "c4", "p1", "p2"]);
    }

    #[test]
    fn sends_no_path_to_the_webview() {
        let sent = serde_json::to_string(&shown(NOW)).expect("json");
        assert!(!sent.contains("/Users/demo"), "{sent}");
    }

    #[test]
    fn says_why_there_is_nothing_to_sum_up() {
        let recap = shown(EMPTY);
        assert_eq!(recap.text, None);
        assert_eq!(recap.places, BTreeMap::new());
        assert_eq!(recap.empty.as_deref(), Some("Nothing to sum up: no agent conversation in the last 24 hours."));
        assert_eq!(recap.error, None);
    }

    #[test]
    fn keeps_the_last_text_of_a_failed_run() {
        let recap = shown(FAILED);
        assert_eq!(recap.text, shown(NOW).text);
        assert_eq!(recap.places.len(), 6);
        assert_eq!(recap.error.as_deref(), Some("Not logged in"));
        assert!(recap.outdated);
    }

    #[test]
    fn reads_a_run_that_never_wrote() {
        let recap = shown(UNWRITTEN);
        assert_eq!((recap.text, recap.written_at, recap.agent), (None, None, None));
        assert_eq!(recap.error.as_deref(), Some("could not run claude: No such file or directory (os error 2)"));
    }
}

mod leniency {
    use super::*;

    #[test]
    fn reads_an_empty_object_as_an_empty_recap() {
        assert_eq!(of(&json!({})), Recap::default());
    }

    #[test]
    fn ignores_an_unknown_key() {
        let recap = of(&json!({ "text": "## Done", "later": { "anything": 1 } }));
        assert_eq!(recap.text.as_deref(), Some("## Done"));
    }

    #[test]
    fn names_a_place_without_names_by_its_id() {
        let recap = of(&json!({ "places": { "c7": { "kind": "conversation" } } }));
        assert_eq!(place(&recap, "c7").label, "c7");
    }

    #[test]
    fn names_a_pull_without_a_number_by_where_it_is() {
        let pull = json!({ "kind": "pull", "project": { "label": "acme-store", "path": "/x" }, "workspace": { "label": "main", "path": "/x" } });
        let recap = of(&json!({ "places": { "p3": pull } }));
        let p3 = place(&recap, "p3");
        assert_eq!(p3.label, "acme-store › main");
        assert!(p3.pull);
    }

    #[test]
    fn a_conversation_with_a_number_is_still_named_by_its_place() {
        let spot =
            json!({ "kind": "conversation", "project": { "label": "acme-store" }, "tab": "claude", "number": 9 });
        let recap = of(&json!({ "places": { "c8": spot } }));
        assert_eq!(place(&recap, "c8").label, "acme-store › claude");
    }
}
