use rstest::rstest;
use serde_json::json;

use super::*;
use crate::cli::issues::fixtures::{
    ALL_PROJECTS, CONNECTED, NONE_CONNECTED, PAGE, PARTIAL_LIST, PLACES, SEARCHED, WITH_COMMENTS,
};
use crate::error::Error;
use crate::transport::fake::FakeTransport;
use crate::transport::partial_json;

fn sources(text: &str) -> Sources {
    serde_json::from_str(text).expect("a project's issue trackers")
}

fn lists(text: &str) -> Lists {
    serde_json::from_str(text).expect("a list of issues")
}

fn read_issue(text: &str) -> ReadIssue {
    serde_json::from_str(text).expect("a read issue")
}

fn states(read: &Sources) -> Vec<(&str, SourceState)> {
    read.sources.iter().map(|source| (source.source.as_str(), source.state)).collect()
}

fn place(project: u64, workspace: Option<u64>, label: &str, worktree: bool) -> PlaceInfo {
    PlaceInfo { project, workspace, label: label.to_owned(), worktree }
}

fn filter(source: Option<&str>, closed: bool, mine: bool, cached: bool) -> ListFilter {
    ListFilter { source: source.map(str::to_owned), closed, mine, cached, query: String::new() }
}

fn searching(query: &str) -> ListFilter {
    ListFilter { query: query.to_owned(), ..ListFilter::default() }
}

fn listed(source: &str, count: u32) -> ListedInfo {
    ListedInfo { source: source.to_owned(), count, ..ListedInfo::default() }
}

mod the_sources {
    use super::*;

    #[test]
    fn read_each_tracker_with_its_state() {
        let read = sources(CONNECTED);
        assert_eq!(read.project, 7);
        let expected = [
            ("github", SourceState::Connected),
            ("shortcut", SourceState::Connected),
            ("linear", SourceState::Missing),
        ];
        assert_eq!(states(&read), expected);
    }

    #[test]
    fn read_a_connected_tracker_in_the_repository() {
        let expected = SourceInfo {
            source: "github".to_owned(),
            name: "GitHub".to_owned(),
            repository: true,
            state: SourceState::Connected,
            missing: vec![],
            reason: None,
        };
        assert_eq!(sources(CONNECTED).sources[0], expected);
    }

    #[test]
    fn read_what_each_tracker_misses_when_none_is_connected() {
        let read = sources(NONE_CONNECTED);
        let missing: Vec<_> = read.sources.iter().map(|source| source.missing.clone()).collect();
        assert_eq!(missing, [vec!["repository"], vec![], vec!["site", "email", "token"]]);
        assert!(read.sources.iter().all(|source| source.state != SourceState::Connected), "{read:?}");
    }

    #[test]
    fn read_why_a_tracker_is_failing() {
        let read = sources(NONE_CONNECTED);
        let failing = &read.sources[1];
        assert_eq!(failing.state, SourceState::Failing);
        assert_eq!(failing.reason.as_deref(), Some("Linear rejected the token: it may have expired"));
    }
}

mod the_places {
    use super::*;

    #[test]
    fn read_a_repository_s_root_as_a_new_worktree_and_a_folder_s_workspaces_by_their_labels() {
        let expected = [
            place(4, None, "shop", true),
            place(8, Some(7), "notes › journal", false),
            place(8, Some(11), "notes › drafts", false),
        ];
        assert_eq!(sources(PLACES).places, expected);
    }

    #[test]
    fn are_every_project_s_whichever_project_was_asked() {
        let read = sources(PLACES);
        assert_eq!(read.project, 4);
        assert!(read.places.iter().any(|place| place.project != read.project), "{read:?}");
    }
}

mod a_list {
    use super::*;

    #[test]
    fn reads_each_issue_with_what_its_row_shows() {
        let expected = IssueInfo {
            source: "github".to_owned(),
            key: "#41".to_owned(),
            title: "Checkout forgets the coupon after a refresh".to_owned(),
            url: "https://github.com/acme/shop/issues/41".to_owned(),
            state: "open".to_owned(),
            closed: false,
            labels: vec!["bug".to_owned(), "checkout".to_owned()],
            author: "grace".to_owned(),
            updated_at: "2026-11-09T09:20:24Z".to_owned(),
            branch: "issue-41-checkout-forgets-the-coupon".to_owned(),
            project: None,
        };
        let read = lists(PARTIAL_LIST);
        assert_eq!((read.project, read.issues.len()), (7, 2));
        assert_eq!(read.issues[0], expected);
    }

    #[test]
    fn reads_a_closed_issue() {
        let read = lists(PARTIAL_LIST);
        let closed = &read.issues[1];
        assert_eq!((closed.key.as_str(), closed.state.as_str(), closed.closed), ("#38", "closed", true));
        assert!(closed.labels.is_empty(), "{closed:?}");
    }

    #[test]
    fn reads_how_many_each_tracker_listed_and_which_failed() {
        let read = lists(PARTIAL_LIST);
        let shortcut = ListedInfo { error: Some("Shortcut rejected the token".to_owned()), ..listed("shortcut", 0) };
        assert_eq!(read.sources, [listed("github", 2), shortcut]);
    }

    #[test]
    fn reads_each_repository_issue_s_project_and_none_for_an_account_tracker_s() {
        let read = lists(ALL_PROJECTS);
        let projects: Vec<_> = read.issues.iter().map(|issue| (issue.key.as_str(), issue.project)).collect();
        assert_eq!(projects, [("#41", Some(7)), ("#3", Some(9)), ("sc-48", None)]);
        assert_eq!(read.project, 7);
    }

    #[test]
    fn reads_each_tracker_s_project_and_next_page() {
        let read = lists(ALL_PROJECTS);
        let expected = [
            ListedInfo { project: Some(7), next: Some("100".to_owned()), ..listed("github", 100) },
            ListedInfo { project: Some(9), ..listed("github", 1) },
            ListedInfo { next: Some("c2hvcnRjdXQ".to_owned()), ..listed("shortcut", 2) },
        ];
        assert_eq!(read.sources, expected);
    }

    #[test]
    fn reads_how_each_tracker_searched() {
        let read = lists(SEARCHED);
        let searched: Vec<_> = read.sources.iter().map(|listed| (listed.source.as_str(), listed.search)).collect();
        assert_eq!(searched, [("github", Some(SearchedBy::Tracker)), ("asana", Some(SearchedBy::Local))]);
    }

    #[test]
    fn reads_a_last_page_without_a_next_one() {
        let read = lists(PAGE);
        assert_eq!(read.sources, [ListedInfo { project: Some(7), ..listed("github", 1) }]);
        assert_eq!(read.issues[0].project, Some(7));
    }
}

mod a_read_issue {
    use super::*;

    #[test]
    fn reads_the_issue_its_body_and_the_prompt_cornercase_will_use() {
        let read = read_issue(WITH_COMMENTS);
        assert_eq!(
            (read.issue.key.as_str(), read.issue.branch.as_str()),
            ("#41", "issue-41-checkout-forgets-the-coupon")
        );
        assert!(read.body.starts_with("Steps:\n\n1. Add `SPRING10`"), "{}", read.body);
        assert_eq!(read.prompt, "https://github.com/acme/shop/issues/41");
    }

    #[test]
    fn reads_its_comments_in_order() {
        let first = CommentInfo {
            author: "ada".to_owned(),
            created_at: "2026-11-08T10:00:00Z".to_owned(),
            body: "It happens on Safari too.".to_owned(),
        };
        let read = read_issue(WITH_COMMENTS);
        let authors: Vec<_> = read.comments.iter().map(|comment| comment.author.as_str()).collect();
        assert_eq!(authors, ["ada", "grace"]);
        assert_eq!(read.comments[0], first);
    }
}

mod leniency {
    use super::*;

    #[rstest]
    #[case::connected("connected", SourceState::Connected)]
    #[case::missing("missing", SourceState::Missing)]
    #[case::failing("failing", SourceState::Failing)]
    #[case::a_new_state("paused", SourceState::Other)]
    fn reads_each_tracker_state(#[case] state: &str, #[case] expected: SourceState) {
        let line = json!({ "sources": [{ "source": "github", "state": state }] });
        assert_eq!(sources(&line.to_string()).sources[0].state, expected);
    }

    #[test]
    fn ignores_the_fields_it_does_not_use() {
        let line = json!({
            "boot": "4242-1700000000", "project": 3, "closed": true,
            "sources": [{ "source": "plane", "tab": true, "env": "PLANE_API_KEY", "people": ["me", "anyone"] }]
        });
        let expected = SourceInfo { source: "plane".to_owned(), ..SourceInfo::default() };
        assert_eq!(sources(&line.to_string()).sources, [expected]);
    }

    #[test]
    fn ignores_whether_a_place_is_the_shown_one() {
        let line = json!({ "places": [{ "project": 3, "workspace": 5, "label": "api › fix", "here": true }] });
        assert_eq!(sources(&line.to_string()).places, [place(3, Some(5), "api › fix", false)]);
    }

    #[test]
    fn reads_an_older_answer_without_places_or_urls() {
        let older = json!({ "project": 3, "sources": [{ "source": "github", "state": "connected" }] });
        assert_eq!(sources(&older.to_string()).places, []);
        let listed = json!({ "project": 3, "issues": [{ "source": "github", "key": "#4", "title": "Fix it" }] });
        let issue = &lists(&listed.to_string()).issues[0];
        assert_eq!((issue.key.as_str(), issue.url.as_str()), ("#4", ""));
    }

    #[rstest]
    #[case::the_tracker("tracker", SearchedBy::Tracker)]
    #[case::cornercase("local", SearchedBy::Local)]
    #[case::a_new_way("semantic", SearchedBy::Other)]
    fn reads_how_a_tracker_searched(#[case] search: &str, #[case] expected: SearchedBy) {
        let line = json!({ "sources": [{ "source": "github", "search": search }] });
        assert_eq!(lists(&line.to_string()).sources[0].search, Some(expected));
    }

    #[test]
    fn reads_an_older_list_without_projects_pages_or_searches() {
        let older = json!({
            "project": 3,
            "issues": [{ "source": "github", "key": "#4" }],
            "sources": [{ "source": "github", "count": 1 }]
        });
        let read = lists(&older.to_string());
        assert_eq!(read.issues[0].project, None);
        assert_eq!(read.sources, [listed("github", 1)]);
    }

    #[test]
    fn reads_missing_fields_as_their_defaults() {
        assert_eq!(sources("{}"), Sources::default());
        assert_eq!(lists("{}"), Lists::default());
        assert_eq!(read_issue("{}"), ReadIssue::default());
        let bare = sources(&json!({ "sources": [{}] }).to_string());
        assert_eq!((bare.sources[0].state, bare.sources[0].reason.as_deref()), (SourceState::Other, None));
    }

    #[test]
    fn reads_a_filter_from_the_app_with_missing_fields() {
        let read: ListFilter = serde_json::from_value(json!({ "mine": true })).expect("a filter");
        assert_eq!(read, filter(None, false, true, false));
        assert_eq!(read.query, "");
    }
}

mod the_arguments {
    use super::*;

    #[test]
    fn ask_for_a_project_s_trackers() {
        assert_eq!(sources_args(7, "b1"), ["issue", "sources", "--project", "7", "--boot", "b1", "--json"]);
    }

    #[rstest]
    #[case::open_issues_of_every_tracker(filter(None, false, false, false), &[])]
    #[case::closed_ones_too(filter(None, true, false, false), &["--closed"])]
    #[case::mine(filter(None, false, true, false), &["--assignee", "me"])]
    #[case::from_the_cache(filter(None, false, false, true), &["--cached"])]
    #[case::one_tracker(filter(Some("gitlab"), false, false, false), &["--source=gitlab"])]
    #[case::a_blank_tracker_as_every_one(filter(Some(" "), false, false, false), &[])]
    #[case::every_filter(
        filter(Some(" linear "), true, true, true),
        &["--source=linear", "--closed", "--assignee", "me", "--cached"]
    )]
    #[case::a_search(searching("  login  "), &["--query=login"])]
    #[case::a_search_like_an_option(searching("-v"), &["--query=-v"])]
    #[case::a_blank_search_as_none(searching("   "), &[])]
    fn list_every_project_with_the_filters(#[case] filter: ListFilter, #[case] flags: &[&str]) {
        let mut expected = vec!["issue", "list", "--all-projects", "--boot", "b1"];
        expected.extend(flags);
        expected.push("--json");
        assert_eq!(list_args("b1", &filter), expected);
    }

    #[rstest]
    #[case::from_the_tracker(false)]
    #[case::never_from_the_cache(true)]
    fn ask_for_a_later_page_of_one_tracker_in_one_project(#[case] cached: bool) {
        let filter = ListFilter { query: "login".to_owned(), ..filter(Some("github"), true, false, cached) };
        let expected = [
            "issue",
            "list",
            "--project",
            "7",
            "--boot",
            "b1",
            "--source=github",
            "--closed",
            "--query=login",
            "--after=100",
            "--json",
        ];
        assert_eq!(page_args(7, "b1", &filter, " 100 "), expected);
    }

    #[rstest]
    #[case::a_github_key("github", "#41", &["--source=github", "--json", "--", "#41"])]
    #[case::a_key_like_an_option("shortcut", "-48", &["--source=shortcut", "--json", "--", "-48"])]
    #[case::a_key_with_spaces_around("jira", " ENG-42 ", &["--source=jira", "--json", "--", "ENG-42"])]
    #[case::no_tracker("", "#41", &["--json", "--", "#41"])]
    fn read_an_issue_with_its_key_after_the_dashes(#[case] source: &str, #[case] key: &str, #[case] rest: &[&str]) {
        let mut expected = vec!["issue", "read", "--project", "9", "--boot", "b1"];
        expected.extend(rest);
        assert_eq!(read_args(9, "b1", source, key), expected);
    }
}

mod a_partial_list {
    use super::*;

    const LIST: [&str; 6] = ["issue", "list", "--all-projects", "--boot", "b1", "--json"];

    async fn listed(fake: &FakeTransport) -> Result<Lists, Error> {
        partial_json(fake, list_args("b1", &ListFilter::default())).await
    }

    #[tokio::test]
    async fn reads_the_issues_of_the_trackers_that_answered_when_one_failed_with_exit_3() {
        let fake =
            FakeTransport::default().answer(&LIST, &[PARTIAL_LIST], &["Shortcut: Shortcut rejected the token"], 3);
        let read = listed(&fake).await.expect("the partial list");
        assert_eq!(read.issues.len(), 2);
        assert_eq!(read.sources[1].error.as_deref(), Some("Shortcut rejected the token"));
    }

    #[tokio::test]
    async fn fails_with_the_stderr_when_the_project_is_unknown() {
        let fake = FakeTransport::default().answer(&LIST, &[], &["error: no project 7"], 1);
        assert_eq!(listed(&fake).await, Err(Error::Failed { code: 1, stderr: "error: no project 7".to_owned() }));
    }
}
