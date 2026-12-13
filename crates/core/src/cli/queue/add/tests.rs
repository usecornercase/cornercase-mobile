use rstest::rstest;

use super::*;

const WORKSPACE: Place = Place::Workspace { workspace: 12 };

fn worktree(project: u64, branch: &str) -> Place {
    Place::Worktree { project, branch: branch.to_owned() }
}

fn at(text: &str) -> When {
    When::At { at: text.to_owned() }
}

fn every(text: &str) -> When {
    When::Every { every: text.to_owned() }
}

fn agent(when: When, place: Place) -> QueueAdd {
    QueueAdd {
        when,
        place,
        agent: "claude".to_owned(),
        flow: String::new(),
        prompt: "fix the login".to_owned(),
        key: String::new(),
        source: String::new(),
        issue_branch: String::new(),
        accounts: vec![],
        boot: None,
    }
}

fn issue(when: When, place: Place) -> QueueAdd {
    QueueAdd {
        prompt: String::new(),
        key: "#12".to_owned(),
        source: "github".to_owned(),
        issue_branch: "issue-12-login".to_owned(),
        ..agent(when, place)
    }
}

fn flow(place: Place) -> QueueAdd {
    QueueAdd { agent: String::new(), flow: "Full issue".to_owned(), ..issue(When::Free, place) }
}

fn pick(agent: &str, account: &str) -> AccountPick {
    AccountPick { agent: agent.to_owned(), account: account.to_owned() }
}

#[rstest]
#[case::in_two_hours_with_the_boot(
    QueueAdd { boot: Some("b-1".to_owned()), ..agent(at("in 2h"), WORKSPACE) },
    &["queue", "add", "--at=in 2h", "--agent=claude", "--workspace", "12", "--prompt=fix the login", "--boot", "b-1"]
)]
#[case::own_worktree_at_a_clock_time(
    agent(at("in 135m"), worktree(1, "feat/x")),
    &["queue", "add", "--at=in 135m", "--agent=claude", "--project", "1", "--worktree=feat/x", "--prompt=fix the login"]
)]
#[case::claude_reset(
    agent(at("claude reset"), WORKSPACE),
    &["queue", "add", "--at=claude reset", "--agent=claude", "--workspace", "12", "--prompt=fix the login"]
)]
#[case::a_free_machine(
    agent(When::Free, WORKSPACE),
    &["queue", "add", "--when", "free", "--agent=claude", "--workspace", "12", "--prompt=fix the login"]
)]
#[case::every_two_hours(
    agent(every("2h"), worktree(1, "")),
    &["queue", "add", "--every=2h", "--agent=claude", "--project", "1", "--prompt=fix the login"]
)]
#[case::every_day(
    agent(every("day 22:00"), worktree(1, "")),
    &["queue", "add", "--every=day 22:00", "--agent=claude", "--project", "1", "--prompt=fix the login"]
)]
#[case::an_issue_for_an_agent(
    issue(at("in 2h"), worktree(2, "issue-12-login")),
    &["queue", "add", "--at=in 2h", "--agent=claude", "--project", "2", "--issue=#12", "--source=github"]
)]
#[case::an_issue_in_a_new_tab(
    issue(at("in 2h"), Place::Workspace { workspace: 9 }),
    &["queue", "add", "--at=in 2h", "--agent=claude", "--workspace", "9", "--issue=#12", "--source=github"]
)]
#[case::an_issue_on_another_branch(
    issue(at("in 2h"), worktree(2, "fix/other")),
    &["queue", "add", "--at=in 2h", "--agent=claude", "--project", "2", "--issue=#12", "--source=github", "--worktree=fix/other"]
)]
#[case::an_issue_for_a_flow(
    flow(worktree(2, "issue-12-login")),
    &["queue", "add", "--when", "free", "--flow=Full issue", "--project", "2", "--issue=#12", "--source=github"]
)]
#[case::a_flow_on_another_branch(
    flow(worktree(2, "fix/other")),
    &["queue", "add", "--when", "free", "--flow=Full issue", "--project", "2", "--issue=#12", "--source=github", "--worktree=fix/other"]
)]
#[case::an_account(
    QueueAdd { accounts: vec![pick("claude", "work")], ..agent(at("in 2h"), WORKSPACE) },
    &["queue", "add", "--at=in 2h", "--agent=claude", "--workspace", "12", "--prompt=fix the login", "--account=claude=work"]
)]
fn sends_what_cornercase_takes(#[case] form: QueueAdd, #[case] expected: &[&str]) {
    assert_eq!(form.argv(), expected);
}

#[test]
fn trims_every_value() {
    let form = QueueAdd {
        when: at("  in 2h "),
        agent: " claude ".to_owned(),
        prompt: " fix the login\n".to_owned(),
        accounts: vec![pick(" claude ", " work ")],
        boot: Some(" b-1 ".to_owned()),
        ..issue(at(""), worktree(2, " fix/x "))
    };
    assert_eq!(
        form.argv(),
        [
            "queue",
            "add",
            "--at=in 2h",
            "--agent=claude",
            "--project",
            "2",
            "--issue=#12",
            "--source=github",
            "--worktree=fix/x",
            "--prompt=fix the login",
            "--account=claude=work",
            "--boot",
            "b-1",
        ]
    );
}

#[test]
fn trims_the_flow_and_the_repeat() {
    let form = QueueAdd { when: every(" 2h "), flow: " Full issue ".to_owned(), ..flow(worktree(2, "")) };
    assert_eq!(&form.argv()[..4], ["queue", "add", "--every=2h", "--flow=Full issue"]);
}

#[test]
fn keeps_values_that_start_with_a_dash_after_the_equals_sign() {
    let form = QueueAdd { prompt: "--help".to_owned(), flow: "-x".to_owned(), ..agent(at("in 2h"), worktree(1, "-b")) };
    let argv = form.argv();
    assert!(argv.contains(&"--prompt=--help".to_owned()));
    assert!(argv.contains(&"--flow=-x".to_owned()));
    assert!(argv.contains(&"--worktree=-b".to_owned()));
}

#[test]
fn adds_no_word_for_what_is_empty() {
    let form = QueueAdd { agent: String::new(), prompt: String::new(), ..agent(When::Free, WORKSPACE) };
    assert_eq!(form.argv(), ["queue", "add", "--when", "free", "--workspace", "12"]);
}

#[test]
fn leaves_out_the_source_when_it_is_not_known() {
    let form = QueueAdd { source: " ".to_owned(), ..issue(at("in 2h"), WORKSPACE) };
    assert_eq!(form.argv(), ["queue", "add", "--at=in 2h", "--agent=claude", "--workspace", "12", "--issue=#12"]);
}

#[test]
fn keeps_the_order_of_the_accounts() {
    let form = QueueAdd { accounts: vec![pick("codex", "team"), pick("claude", "work")], ..flow(worktree(2, "")) };
    let argv = form.argv();
    assert_eq!(&argv[argv.len() - 2..], ["--account=codex=team", "--account=claude=work"]);
}

#[test]
fn reads_the_three_kinds_of_time() {
    let when: Vec<When> =
        serde_json::from_str(r#"[{"kind":"at","at":"in 2h"},{"kind":"free"},{"kind":"every","every":"day 09:00"}]"#)
            .expect("the three kinds parse");
    assert_eq!(when, [at("in 2h"), When::Free, every("day 09:00")]);
}
