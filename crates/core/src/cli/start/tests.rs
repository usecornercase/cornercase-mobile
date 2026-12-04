use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::cli::start::fixtures::START;

fn worktree(branch: &str) -> Place {
    Place::Worktree { project: 3, branch: branch.to_owned() }
}

const WORKSPACE: Place = Place::Workspace { workspace: 12 };

fn agent(model: &str, branch: &str) -> StartAgent {
    StartAgent {
        place: worktree(branch),
        agent: "claude".to_owned(),
        model: model.to_owned(),
        prompt: "fix the login".to_owned(),
        accounts: vec![],
    }
}

fn issue(model: &str, branch: &str) -> StartIssue {
    StartIssue {
        place: worktree(branch),
        agent: "claude".to_owned(),
        model: model.to_owned(),
        key: "#41".to_owned(),
        source: "github".to_owned(),
        issue_branch: "issue-41-checkout".to_owned(),
        prompt: String::new(),
        accounts: vec![],
    }
}

fn pick(agent: &str, account: &str) -> AccountPick {
    AccountPick { agent: agent.to_owned(), account: account.to_owned() }
}

mod start {
    use super::*;

    #[rstest]
    #[case::neither(agent("", ""), &["start", "claude", "--project", "3", "--prompt=fix the login", "--placed", "--json"])]
    #[case::model(agent("opus", ""), &["start", "claude", "--project", "3", "--model=opus", "--prompt=fix the login", "--placed", "--json"])]
    #[case::worktree(agent("", "fix/login"), &["start", "claude", "--project", "3", "--worktree=fix/login", "--prompt=fix the login", "--placed", "--json"])]
    #[case::both(agent("opus", "fix/login"), &["start", "claude", "--project", "3", "--worktree=fix/login", "--model=opus", "--prompt=fix the login", "--placed", "--json"])]
    fn sends_the_model_and_the_branch_only_when_given(#[case] form: StartAgent, #[case] expected: &[&str]) {
        assert_eq!(form.argv(), expected);
    }

    #[rstest]
    #[case::without_a_model(StartAgent { place: WORKSPACE, ..agent("", "") }, &["start", "claude", "--workspace", "12", "--prompt=fix the login", "--placed", "--json"])]
    #[case::with_a_model(StartAgent { place: WORKSPACE, ..agent("opus", "") }, &["start", "claude", "--workspace", "12", "--model=opus", "--prompt=fix the login", "--placed", "--json"])]
    fn opens_a_tab_in_a_workspace_that_exists(#[case] form: StartAgent, #[case] expected: &[&str]) {
        assert_eq!(form.argv(), expected);
    }

    #[test]
    fn keeps_a_prompt_of_many_lines_in_one_word() {
        let form = StartAgent { prompt: "first\n\n  second\nthird".to_owned(), ..agent("", "") };
        assert_eq!(form.argv()[4], "--prompt=first\n\n  second\nthird");
    }

    #[test]
    fn glues_values_that_start_with_a_dash_to_their_option() {
        let form = StartAgent { prompt: "--help".to_owned(), ..agent("-m", "-b") };
        assert_eq!(form.argv()[4..7], ["--worktree=-b", "--model=-m", "--prompt=--help"]);
    }

    #[test]
    fn trims_every_value() {
        let form = StartAgent {
            place: worktree(" fix/it "),
            agent: " codex\n".to_owned(),
            model: "  gpt-5.5 ".to_owned(),
            prompt: "\n  fix it \n".to_owned(),
            accounts: vec![],
        };
        let expected = [
            "start",
            "codex",
            "--project",
            "3",
            "--worktree=fix/it",
            "--model=gpt-5.5",
            "--prompt=fix it",
            "--placed",
            "--json",
        ];
        assert_eq!(form.argv(), expected);
    }

    #[test]
    fn leaves_out_a_model_and_a_branch_of_only_spaces() {
        assert_eq!(agent(" \t", "\n ").argv(), agent("", "").argv());
    }

    #[test]
    fn never_moves_the_window_of_the_machine() {
        assert!(!agent("opus", "fix/login").argv().iter().any(|word| word == "--focus"));
    }

    #[rstest]
    #[case::an_added_account(pick("claude", "work"), "--account=claude=work")]
    #[case::the_agent_s_own_login(pick("claude", ""), "--account=claude=")]
    #[case::with_spaces(pick(" claude ", " work\n"), "--account=claude=work")]
    fn names_the_chosen_account_just_before_the_placed_answer(#[case] chosen: AccountPick, #[case] word: &str) {
        let form = StartAgent { accounts: vec![chosen], ..agent("opus", "") };
        let expected =
            ["start", "claude", "--project", "3", "--model=opus", "--prompt=fix the login", word, "--placed", "--json"];
        assert_eq!(form.argv(), expected);
    }
}

mod start_issue {
    use super::*;

    const HEAD: [&str; 6] = ["start", "claude", "--project", "3", "--issue=#41", "--source=github"];

    fn after_the_head(rest: &[&str]) -> Vec<String> {
        HEAD.iter().chain(rest).map(|&word| word.to_owned()).collect()
    }

    #[rstest]
    #[case::the_issue_s_branch(issue("", "issue-41-checkout"), &["--placed", "--json"])]
    #[case::the_issue_s_branch_and_a_model(issue("opus", "issue-41-checkout"), &["--model=opus", "--placed", "--json"])]
    #[case::another_branch(issue("", "fix/coupon"), &["--worktree=fix/coupon", "--placed", "--json"])]
    #[case::another_branch_and_a_model(
        issue("opus", "fix/coupon"),
        &["--worktree=fix/coupon", "--model=opus", "--placed", "--json"]
    )]
    #[case::no_branch(issue("", ""), &["--placed", "--json"])]
    #[case::the_issue_s_branch_with_spaces(issue(" \t", " issue-41-checkout\n"), &["--placed", "--json"])]
    fn names_a_branch_only_when_it_is_not_the_issue_s(#[case] form: StartIssue, #[case] rest: &[&str]) {
        assert_eq!(form.argv(), after_the_head(rest));
    }

    #[rstest]
    #[case::without_a_model(issue("", "issue-41-checkout"), &["--placed", "--json"])]
    #[case::with_a_model(issue("opus", ""), &["--model=opus", "--placed", "--json"])]
    fn opens_a_tab_in_a_workspace_that_exists_without_a_branch(#[case] form: StartIssue, #[case] rest: &[&str]) {
        let form = StartIssue { place: WORKSPACE, ..form };
        let head = ["start", "claude", "--workspace", "12", "--issue=#41", "--source=github"];
        let expected: Vec<&str> = head.iter().chain(rest).copied().collect();
        assert_eq!(form.argv(), expected);
    }

    #[test]
    fn leaves_out_a_blank_tracker() {
        let form = StartIssue { source: " ".to_owned(), ..issue("", "") };
        assert_eq!(form.argv(), ["start", "claude", "--project", "3", "--issue=#41", "--placed", "--json"]);
    }

    #[test]
    fn glues_a_key_and_a_branch_that_start_with_a_dash_to_their_option() {
        let form = StartIssue { key: " -48 ".to_owned(), source: "shortcut".to_owned(), ..issue("-m", "-b") };
        assert_eq!(form.argv()[4..8], ["--issue=-48", "--source=shortcut", "--worktree=-b", "--model=-m"]);
    }

    #[rstest]
    #[case::no_words("")]
    #[case::blank_words(" \n\t ")]
    fn sends_no_prompt_without_words_and_never_moves_the_window_of_the_machine(#[case] words: &str) {
        let argv = StartIssue { prompt: words.to_owned(), ..issue("opus", "fix/coupon") }.argv();
        assert!(!argv.iter().any(|word| word.starts_with("--prompt") || word == "--focus"), "{argv:?}");
    }

    #[test]
    fn sends_the_user_s_words_after_the_model_and_before_the_accounts() {
        let form = StartIssue {
            prompt: "  Keep the old API ".to_owned(),
            accounts: vec![pick("claude", "work")],
            ..issue("opus", "fix/coupon")
        };
        let rest = ["--worktree=fix/coupon", "--model=opus", "--prompt=Keep the old API", "--account=claude=work"];
        assert_eq!(form.argv(), after_the_head(&[&rest[..], &["--placed", "--json"]].concat()));
    }

    #[test]
    fn keeps_words_over_two_lines_in_one_argument() {
        let form = StartIssue { prompt: "Keep the old API\nand its tests".to_owned(), ..issue("", "") };
        assert_eq!(form.argv()[6], "--prompt=Keep the old API\nand its tests");
    }

    #[rstest]
    #[case::an_added_account(pick("claude", "work"), "--account=claude=work")]
    #[case::the_agent_s_own_login(pick("claude", ""), "--account=claude=")]
    fn names_the_chosen_account_just_before_the_placed_answer(#[case] chosen: AccountPick, #[case] word: &str) {
        let form = StartIssue { accounts: vec![chosen], ..issue("opus", "fix/coupon") };
        assert_eq!(form.argv(), after_the_head(&["--worktree=fix/coupon", "--model=opus", word, "--placed", "--json"]));
    }
}

mod place {
    use super::*;

    #[rstest]
    #[case::workspace(json!({ "kind": "workspace", "workspace": 12 }), WORKSPACE)]
    #[case::worktree(json!({ "kind": "worktree", "project": 3, "branch": "fix/login" }), worktree("fix/login"))]
    fn reads_the_kind_of_place_the_app_sends(#[case] sent: Value, #[case] expected: Place) {
        assert_eq!(serde_json::from_value::<Place>(sent).expect("a place"), expected);
    }

    #[test]
    fn refuses_a_place_of_no_known_kind() {
        let sent = json!({ "kind": "folder", "project": 3 });
        assert!(serde_json::from_value::<Place>(sent).is_err());
    }
}

mod started {
    use super::*;

    fn ids(project: u64, workspace: u64, tab: u64, pane: u64) -> Started {
        Started { project, workspace, tab, pane, warning: None }
    }

    fn with_warning(text: &str) -> String {
        let mut value: Value = serde_json::from_str(text).expect("the fixture is JSON");
        value["warning"] = json!("the setup script failed");
        value.to_string()
    }

    #[test]
    fn reads_the_ids_cornercase_0_13_19_answers() {
        assert_eq!(started(START), Ok(ids(3, 12, 40, 57)));
    }

    #[test]
    fn keeps_the_warning_when_there_is_one() {
        let expected = Started { warning: Some("the setup script failed".to_owned()), ..ids(3, 12, 40, 57) };
        assert_eq!(started(&with_warning(START)), Ok(expected));
    }

    #[test]
    fn ignores_keys_it_does_not_know_and_leaves_what_is_missing_empty() {
        let text = json!({ "pane": 57, "projection": 2 }).to_string();
        assert_eq!(started(&text), Ok(Started { pane: 57, ..Started::default() }));
    }

    #[rstest]
    #[case::not_json("pane 57", "not JSON at line 1 column 1")]
    #[case::cut_short("{\"pane\": 57", "the JSON ends too early at line 1 column 11")]
    fn says_why_the_text_is_not_an_answer(#[case] text: &str, #[case] reason: &str) {
        assert_eq!(started(text), Err(Error::Json(reason.to_owned())));
    }

    #[test]
    fn says_a_value_has_the_wrong_shape_but_not_what_it_says() {
        let error = started("{\"warning\": [\"secret-token\"]}").expect_err("a wrong shape");
        let Error::Json(reason) = error else { panic!("not a JSON error: {error:?}") };
        assert!(reason.starts_with("not the expected shape at line 1 column"), "{reason}");
        assert!(!reason.contains("secret-token"), "{reason}");
    }
}
