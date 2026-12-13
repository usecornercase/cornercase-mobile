use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::cli::usage::fixtures::{ACCOUNTS, EVERY, PARTIAL, UNREAD};

fn shown(text: &str) -> Usage {
    serde_json::from_str::<Answer>(text).expect("an answer").shown()
}

fn of(value: &Value) -> Usage {
    shown(&value.to_string())
}

fn limit(label: &str, percent: u16, severity: Severity, resets_at: Option<&str>) -> Limit {
    Limit { label: label.to_owned(), percent, severity, resets_at: resets_at.map(str::to_owned) }
}

fn severities(account: &AccountUsage) -> Vec<Severity> {
    account.limits.iter().map(|limit| limit.severity).collect()
}

fn read_window(window: &Value) -> Limit {
    let mut accounts = of(&json!({ "agents": [{ "agent": "claude", "limits": [window] }] })).accounts;
    accounts.remove(0).limits.remove(0)
}

fn percents(account: &AccountUsage) -> Vec<u16> {
    account.limits.iter().map(|limit| limit.percent).collect()
}

fn row(identity: Option<&str>, read_at: Option<&str>, percent: u16) -> Value {
    json!({
        "agent": "claude",
        "title": "Claude Code",
        "identity": identity,
        "read_at": read_at,
        "limits": [{ "label": "week", "percent": percent }],
    })
}

fn linked(name: &str, agents: &[Value]) -> Value {
    json!({ "name": name, "state": "linked", "agents": agents })
}

mod asking {
    use super::*;

    #[rstest]
    #[case::the_machine(false, false, &["usage", "--json"])]
    #[case::the_machine_cached(false, true, &["usage", "--cached", "--json"])]
    #[case::every_machine(true, false, &["usage", "--machine", "all", "--json"])]
    #[case::every_machine_cached(true, true, &["usage", "--machine", "all", "--cached", "--json"])]
    fn asks_for_the_usage(#[case] every: bool, #[case] cached: bool, #[case] expected: &[&str]) {
        assert_eq!(argv(every, cached), expected);
    }
}

mod reading {
    use super::*;

    #[test]
    fn reads_each_account_of_cornercase_0_14_30_in_order() {
        let usage = shown(ACCOUNTS);
        let names: Vec<(&str, &str, &str)> = usage
            .accounts
            .iter()
            .map(|account| (account.agent.as_str(), account.account.as_str(), account.label.as_str()))
            .collect();
        assert_eq!(names, [("claude", "", "work"), ("claude", "personal", "personal"), ("codex", "", "")]);
        assert_eq!(usage.machines, []);
    }

    #[test]
    fn marks_only_the_active_account() {
        let active: Vec<bool> = shown(ACCOUNTS).accounts.iter().map(|account| account.active).collect();
        assert_eq!(active, [true, false, false]);
    }

    #[test]
    fn reads_the_plan_and_every_limit() {
        let usage = shown(ACCOUNTS);
        let work = &usage.accounts[0];
        assert_eq!(work.title, "Claude Code");
        assert_eq!(work.plan.as_deref(), Some("max"));
        assert_eq!(work.read_at.as_deref(), Some("2026-12-13T11:46:00.000Z"));
        assert_eq!(work.limits[0], limit("session (5h)", 34, Severity::Normal, Some("2026-12-13T14:00:00.000Z")));
        assert_eq!(work.limits[2], limit("week · Opus", 12, Severity::Normal, Some("2026-12-16T15:00:00.000Z")));
        assert_eq!(usage.accounts[1].limits[0], limit("session (5h)", 8, Severity::Normal, None));
        assert_eq!(percents(&usage.accounts[2]), [22, 9]);
    }

    #[test]
    fn reads_the_accounts_before_a_first_read() {
        let usage = shown(UNREAD);
        assert_eq!(usage.accounts.len(), 3);
        assert!(usage.accounts.iter().all(|account| account.limits.is_empty() && account.read_at.is_none()));
        assert!(usage.accounts.iter().all(|account| account.plan.is_none() && account.error.is_none()));
    }

    #[test]
    fn reads_an_agent_that_could_not_be_asked() {
        let usage = shown(PARTIAL);
        assert_eq!(usage.accounts[2].error.as_deref(), Some("could not run codex"));
        assert_eq!(usage.accounts[2].limits, []);
        assert_eq!(percents(&usage.accounts[0]), [34, 81, 12]);
    }

    #[test]
    fn reads_the_notes_of_an_account() {
        let usage = of(
            &json!({ "agents": [{ "agent": "codex", "extra": "1 EUR", "notice": "not signed in", "loading": true }] }),
        );
        let codex = &usage.accounts[0];
        assert_eq!(
            (codex.extra.as_deref(), codex.notice.as_deref(), codex.loading),
            (Some("1 EUR"), Some("not signed in"), true)
        );
    }

    #[test]
    fn reads_an_empty_answer() {
        assert_eq!(of(&json!({})), Usage::default());
    }

    #[test]
    fn ignores_keys_it_does_not_know_and_nulls() {
        let value = json!({ "agents": [{ "agent": "claude", "plan": null, "label": null, "new": 1 }], "later": true });
        let account = &of(&value).accounts[0];
        assert_eq!((account.plan.as_ref(), account.label.as_str(), account.limits.len()), (None, "", 0));
    }

    #[test]
    fn keeps_a_machine_state_it_does_not_know_as_text() {
        let value = json!({ "machines": [{ "name": "pi", "state": "asleep" }] });
        assert_eq!(of(&value).machines[0].state, "asleep");
    }

    #[test]
    fn refuses_what_is_not_json() {
        assert!(serde_json::from_str::<Answer>("not json").is_err());
    }

    #[rstest]
    #[case::the_label(json!({ "account": "personal", "label": "me" }), "me")]
    #[case::the_account(json!({ "account": "personal" }), "personal")]
    #[case::nothing(json!({}), "")]
    fn names_an_account_by_its_label_then_its_name(#[case] row: Value, #[case] expected: &str) {
        assert_eq!(of(&json!({ "agents": [row] })).accounts[0].label, expected);
    }

    #[test]
    fn never_sends_the_identity() {
        let printed = serde_json::to_string(&shown(EVERY)).expect("serializes");
        assert!(!printed.contains("identity"));
    }
}

mod severity {
    use super::*;

    #[test]
    fn reads_the_severity_cornercase_gives_each_window() {
        assert_eq!(severities(&shown(ACCOUNTS).accounts[0]), [Severity::Normal, Severity::Warning, Severity::Normal]);
    }

    #[rstest]
    #[case::normal("normal", 95, Severity::Normal)]
    #[case::warning("warning", 10, Severity::Warning)]
    #[case::critical("critical", 10, Severity::Critical)]
    fn takes_the_named_severity_over_the_percentage(
        #[case] named: &str,
        #[case] percent: u16,
        #[case] expected: Severity,
    ) {
        let window = json!({ "label": "week", "percent": percent, "severity": named });
        assert_eq!(read_window(&window).severity, expected);
    }

    #[rstest]
    #[case::nothing_used(0, Severity::Normal)]
    #[case::under_the_warning(74, Severity::Normal)]
    #[case::at_the_warning(75, Severity::Warning)]
    #[case::under_the_critical(89, Severity::Warning)]
    #[case::at_the_critical(90, Severity::Critical)]
    #[case::all_used(100, Severity::Critical)]
    #[case::past_the_cap(999, Severity::Critical)]
    fn works_it_out_of_the_percentage_without_one(#[case] percent: u16, #[case] expected: Severity) {
        assert_eq!(read_window(&json!({ "label": "week", "percent": percent })).severity, expected);
    }

    #[rstest]
    #[case::null(Value::Null)]
    #[case::an_unknown_word(json!("dire"))]
    #[case::an_empty_word(json!(""))]
    fn works_it_out_of_the_percentage_when_it_does_not_know_the_name(#[case] named: Value) {
        let window = json!({ "label": "week", "percent": 80, "severity": named });
        assert_eq!(read_window(&window).severity, Severity::Warning);
    }

    #[rstest]
    #[case::normal(Severity::Normal, "normal")]
    #[case::warning(Severity::Warning, "warning")]
    #[case::critical(Severity::Critical, "critical")]
    fn sends_it_by_its_lowercase_name(#[case] severity: Severity, #[case] expected: &str) {
        let sent = serde_json::to_value(limit("week", 50, severity, None)).expect("serializes");
        assert_eq!(sent["severity"], expected);
    }
}

mod every_machine {
    use super::*;

    #[test]
    fn shows_a_shared_account_once_under_the_connected_machine() {
        let usage = shown(EVERY);
        let work = &usage.accounts[0];
        assert_eq!(usage.accounts.len(), 3);
        assert_eq!((work.label.as_str(), work.account.as_str(), work.active), ("work", "", true));
        assert_eq!(work.also_on, ["vps"]);
        assert_eq!(percents(work), [40, 83]);
        assert_eq!(severities(work), [Severity::Normal, Severity::Warning]);
        assert_eq!(work.read_at.as_deref(), Some("2026-12-13T11:47:30.000Z"));
    }

    #[test]
    fn keeps_the_other_accounts_under_their_machine() {
        let usage = shown(EVERY);
        let vps = &usage.machines[0];
        assert_eq!((vps.name.as_str(), vps.state.as_str()), ("vps", "linked"));
        assert_eq!(vps.accounts.len(), 1);
        assert_eq!((vps.accounts[0].agent.as_str(), percents(&vps.accounts[0])), ("codex", vec![5]));
    }

    #[test]
    fn keeps_what_it_knows_of_a_machine_it_could_not_reach() {
        let usage = shown(EVERY);
        let mini = &usage.machines[1];
        assert_eq!((mini.name.as_str(), mini.state.as_str()), ("mini", "unreachable"));
        assert_eq!(mini.seen.as_deref(), Some("2026-12-13T09:12:00.000Z"));
        assert_eq!(mini.read_at.as_deref(), Some("2026-12-13T09:10:00.000Z"));
        assert_eq!(mini.error.as_deref(), Some("connection refused"));
        assert_eq!(mini.accounts, []);
    }

    #[rstest]
    #[case::an_earlier_reading(Some("2026-12-13T10:00:00.000Z"), 7)]
    #[case::no_reading(None, 7)]
    #[case::the_same_reading(Some("2026-12-13T11:00:00.000Z"), 7)]
    #[case::a_later_reading(Some("2026-12-13T12:00:00.000Z"), 50)]
    fn takes_the_numbers_of_the_most_recent_reading(#[case] read_at: Option<&str>, #[case] expected: u16) {
        let value = json!({
            "agents": [row(Some("a"), Some("2026-12-13T11:00:00.000Z"), 7)],
            "machines": [linked("vps", &[row(Some("a"), read_at, 50)])],
        });
        let usage = of(&value);
        assert_eq!(percents(&usage.accounts[0]), [expected]);
        assert_eq!(usage.accounts[0].also_on, ["vps"]);
        assert_eq!(usage.machines[0].accounts, []);
    }

    #[test]
    fn never_merges_accounts_without_an_identity() {
        let value = json!({ "agents": [row(None, None, 1)], "machines": [linked("vps", &[row(None, None, 2)])] });
        let usage = of(&value);
        assert_eq!((usage.accounts.len(), usage.machines[0].accounts.len()), (1, 1));
        assert_eq!(usage.accounts[0].also_on, [] as [&str; 0]);
    }

    #[test]
    fn never_merges_two_accounts_of_one_machine() {
        let usage = of(&json!({ "agents": [row(Some("a"), None, 1), row(Some("a"), None, 2)] }));
        assert_eq!(usage.accounts.len(), 2);
    }

    #[test]
    fn keeps_a_second_row_of_a_machine_already_taken_under_that_machine() {
        let value = json!({
            "agents": [row(Some("a"), None, 1)],
            "machines": [linked("vps", &[row(Some("a"), None, 2), row(Some("a"), None, 3)])],
        });
        let usage = of(&value);
        assert_eq!(usage.accounts[0].also_on, ["vps"]);
        assert_eq!(percents(&usage.machines[0].accounts[0]), [3]);
    }

    #[test]
    fn names_every_machine_that_gave_the_account_in_order() {
        let value = json!({
            "agents": [row(Some("a"), None, 1)],
            "machines": [linked("vps", &[row(Some("a"), None, 2)]), linked("pi", &[row(Some("a"), None, 3)])],
        });
        assert_eq!(of(&value).accounts[0].also_on, ["vps", "pi"]);
    }

    #[test]
    fn merges_accounts_of_two_linked_machines_under_the_first() {
        let value = json!({
            "machines": [linked("vps", &[row(Some("a"), None, 2)]), linked("pi", &[row(Some("a"), None, 3)])],
        });
        let usage = of(&value);
        assert_eq!(usage.machines[0].accounts[0].also_on, ["pi"]);
        assert_eq!(usage.machines[1].accounts, []);
    }

    #[test]
    fn leaves_a_machine_without_the_account_alone() {
        let value = json!({
            "agents": [row(Some("a"), None, 1)],
            "machines": [linked("vps", &[row(Some("b"), None, 2)])],
        });
        let usage = of(&value);
        assert_eq!(usage.accounts[0].also_on, [] as [&str; 0]);
        assert_eq!(percents(&usage.machines[0].accounts[0]), [2]);
    }
}
