use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::cli::pull_request::fixtures::{CHECKS, NONE};
use crate::error::Error;
use crate::transport::fake::FakeTransport;
use crate::transport::json;

fn read(text: &str) -> PullRead {
    serde_json::from_str(text).expect("a pull request's read")
}

fn pull(line: Value) -> PullRequest {
    PullRequest::deserialize(line).expect("a pull request")
}

fn check(name: &str, workflow: &str, outcome: PullOutcome, url: &str) -> PullCheck {
    PullCheck { name: name.to_owned(), workflow: workflow.to_owned(), outcome, url: url.to_owned() }
}

mod a_read_with_checks {
    use super::*;

    const RUNS: &str = "https://github.com/acme/web-shop/actions/runs/1001/job";

    #[test]
    fn reads_the_workspace_and_its_branch() {
        let answer = read(CHECKS);
        assert_eq!((answer.workspace, answer.branch.as_deref(), answer.reason), (4, Some("feat/x"), None));
    }

    #[test]
    fn reads_the_pull_request() {
        let expected = PullRequest {
            number: 482,
            title: "Returns page crashes on an empty address".to_owned(),
            url: "https://github.com/acme/web-shop/pull/482".to_owned(),
            state: PullState::Open,
            checks: Some(PullChecks::Failing),
            failed: vec!["tests (ubuntu-24.04)".to_owned()],
            conflicts: false,
            base: Some("main".to_owned()),
            provider: PullProvider::Github,
            all_checks: None,
        };
        let pull_request = read(CHECKS).pull_request.expect("a pull request");
        assert_eq!(PullRequest { all_checks: None, ..pull_request }, expected);
    }

    #[test]
    fn reads_every_check_in_its_order() {
        let expected = vec![
            check("tests (ubuntu-24.04)", "CI", PullOutcome::Failed, &format!("{RUNS}/2001")),
            check("tests (macos-15)", "CI", PullOutcome::Pending, &format!("{RUNS}/2002")),
            check("lint", "CI", PullOutcome::Passed, &format!("{RUNS}/2003")),
            check("review-bot", "", PullOutcome::Passed, ""),
            check("deploy", "Pages", PullOutcome::Skipped, &format!("{RUNS}/2005")),
        ];
        let pull_request = read(CHECKS).pull_request.expect("a pull request");
        assert_eq!(pull_request.all_checks, Some(expected));
    }
}

mod a_read_without_a_pull_request {
    use super::*;

    #[test]
    fn reads_the_reason() {
        let answer = read(NONE);
        assert_eq!((answer.pull_request, answer.reason.as_deref()), (None, Some("no pull request for feat/x")));
    }
}

mod a_pull_request {
    use super::*;

    #[rstest]
    #[case::open("open", PullState::Open)]
    #[case::draft("draft", PullState::Draft)]
    #[case::merged("merged", PullState::Merged)]
    #[case::closed("closed", PullState::Closed)]
    #[case::unknown("queued", PullState::Other)]
    fn reads_its_state(#[case] state: &str, #[case] expected: PullState) {
        assert_eq!(pull(json!({ "state": state })).state, expected);
    }

    #[rstest]
    #[case::failing(json!("failing"), Some(PullChecks::Failing))]
    #[case::pending(json!("pending"), Some(PullChecks::Pending))]
    #[case::passing(json!("passing"), Some(PullChecks::Passing))]
    #[case::unknown(json!("flaky"), Some(PullChecks::Other))]
    #[case::none(Value::Null, None)]
    fn reads_its_checks(#[case] checks: Value, #[case] expected: Option<PullChecks>) {
        assert_eq!(pull(json!({ "checks": checks })).checks, expected);
    }

    #[rstest]
    #[case::failed("failed", PullOutcome::Failed)]
    #[case::pending("pending", PullOutcome::Pending)]
    #[case::passed("passed", PullOutcome::Passed)]
    #[case::skipped("skipped", PullOutcome::Skipped)]
    #[case::unknown("cancelled", PullOutcome::Other)]
    fn reads_the_outcome_of_a_check(#[case] outcome: &str, #[case] expected: PullOutcome) {
        let read = pull(json!({ "all_checks": [{ "name": "lint", "outcome": outcome }] }));
        assert_eq!(read.all_checks.expect("its checks")[0].outcome, expected);
    }

    #[rstest]
    #[case::gitlab(json!({ "provider": "gitlab" }), PullProvider::Gitlab)]
    #[case::github(json!({ "provider": "github" }), PullProvider::Github)]
    #[case::empty_from_an_older_server(json!({ "provider": "" }), PullProvider::Github)]
    #[case::left_out(json!({}), PullProvider::Github)]
    #[case::unknown(json!({ "provider": "bitbucket" }), PullProvider::Github)]
    fn reads_anything_but_gitlab_as_github(#[case] line: Value, #[case] expected: PullProvider) {
        assert_eq!(pull(line).provider, expected);
    }

    #[test]
    fn reads_the_shape_of_status_without_its_checks() {
        let line = json!({
            "base": "main", "checks": "passing", "conflicts": true, "failed": [], "number": 38,
            "provider": "github", "stack": null, "state": "open", "title": "Cache", "url": "https://example.com/38",
        });
        let read = pull(line);
        assert_eq!((read.number, read.conflicts, read.all_checks), (38, true, None));
    }

    #[test]
    fn leaves_out_the_keys_it_does_not_know() {
        let read = pull(json!({ "number": 7, "review": "approved", "stack": { "layers": [] } }));
        assert_eq!(read, PullRequest { number: 7, ..PullRequest::default() });
    }
}

mod the_command {
    use super::*;

    const ARGV: [&str; 6] = ["pull-request", "--workspace", "4", "--boot", "b1", "--json"];

    async fn asked(fake: &FakeTransport) -> Result<PullRead, Error> {
        json(fake, args(4, "b1")).await
    }

    #[test]
    fn names_the_workspace_and_the_boot() {
        assert_eq!(args(4, "b1"), ARGV);
    }

    #[tokio::test]
    async fn reads_the_answer_of_exit_0() {
        let fake = FakeTransport::default().answer(&ARGV, &[CHECKS], &[], 0);
        assert_eq!(asked(&fake).await, Ok(read(CHECKS)));
    }

    #[tokio::test]
    async fn fails_with_the_reason_of_exit_1() {
        let reason = "Error: gh is not logged in: run gh auth login";
        let fake = FakeTransport::default().answer(&ARGV, &[], &[reason], 1);
        assert_eq!(asked(&fake).await, Err(Error::Failed { code: 1, stderr: reason.to_owned() }));
    }

    #[tokio::test]
    async fn calls_exit_4_a_stale_boot() {
        let fake = FakeTransport::default().answer(&ARGV, &[], &["Error: stale boot"], 4);
        assert_eq!(asked(&fake).await, Err(Error::StaleBoot("Error: stale boot".to_owned())));
    }
}
