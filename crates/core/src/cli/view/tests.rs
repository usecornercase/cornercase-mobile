use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::cli::status::fixtures::VIEW;

fn parsed(text: &str) -> ViewLine {
    serde_json::from_str(text).expect("a view line")
}

fn read(line: &Value) -> ViewLine {
    ViewLine::deserialize(line).expect("a view line")
}

mod a_view_line {
    use super::*;

    #[test]
    fn reads_the_view() {
        let shown = Shown { project: Some(1), workspace: Some(2), tab: Some(3), pane: Some(4) };
        let view = ViewInfo {
            id: 41,
            projection: 3,
            active: true,
            cols: Some(120),
            rows: Some(40),
            shown,
            controls: true,
            visible: true,
            claims: true,
        };
        assert_eq!(parsed(VIEW).view, view);
    }

    #[test]
    fn keeps_the_session_it_carries() {
        let session: Snapshot = serde_json::from_str(VIEW).expect("a status line");
        let line = parsed(VIEW);
        assert_eq!((line.snapshot.revision, line.snapshot.projects.len()), (7, 1));
        assert_eq!(line.snapshot, session);
    }
}

mod missing_and_unknown_keys {
    use super::*;

    #[rstest]
    #[case::no_view(json!({}), true)]
    #[case::a_view_without_visible(json!({ "view": { "id": 41 } }), true)]
    #[case::a_hidden_view(json!({ "view": { "id": 41, "visible": false } }), false)]
    #[case::a_shown_view(json!({ "view": { "visible": true, "later": 1 } }), true)]
    fn read_whether_the_view_is_visible(#[case] line: Value, #[case] visible: bool) {
        assert_eq!(read(&line).view.visible, visible);
    }

    #[rstest]
    #[case::a_view_without_claims(json!({ "view": { "id": 41 } }), true)]
    #[case::an_unclaiming_view(json!({ "view": { "id": 41, "claims": false } }), false)]
    #[case::a_claiming_view(json!({ "view": { "id": 41, "claims": true } }), true)]
    fn read_whether_the_view_claims(#[case] line: Value, #[case] claims: bool) {
        assert_eq!(read(&line).view.claims, claims);
    }

    #[test]
    fn give_the_defaults() {
        let line = read(&json!({ "view": { "shown": { "tab": 3, "later": true } }, "later": [] }));
        let view = ViewInfo { shown: Shown { tab: Some(3), ..Shown::default() }, ..ViewInfo::default() };
        assert_eq!(line, ViewLine { snapshot: Snapshot::default(), view });
        assert!(line.view.claims && line.view.visible);
    }
}

mod the_argv {
    use super::*;

    #[test]
    fn claims_the_tab_at_the_size_without_hiding_or_deactivating_the_view() {
        let claim = ["view", "--tab", "3", "--cols", "42", "--rows", "30"];
        assert_eq!(argv(3, Size { cols: 42, rows: 30 }, true), claim);
    }

    #[test]
    fn watches_the_tab_at_the_size_without_claiming_it() {
        let watch = ["view", "--tab", "3", "--cols", "42", "--rows", "30", "--no-claim"];
        assert_eq!(argv(3, Size { cols: 42, rows: 30 }, false), watch);
    }
}

mod the_claim {
    use super::*;

    #[rstest]
    #[case::claimed(true, "--claim")]
    #[case::let_go(false, "--no-claim")]
    fn sets_the_claim_of_one_view(#[case] claims: bool, #[case] flag: &str) {
        assert_eq!(claim_args(41, claims), ["view-set", "--view", "41", flag]);
    }

    #[test]
    fn writes_the_whole_view_number() {
        assert_eq!(claim_args(u64::MAX, true)[2], u64::MAX.to_string());
    }
}
