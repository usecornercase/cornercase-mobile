use std::time::SystemTime;

use rstest::rstest;

use crate::cli::usage::{self, AccountUsage, Answer, Severity};
use crate::demo::DemoTransport;
use crate::demo::clock::iso;
use crate::transport;

async fn accounts(every: bool, cached: bool) -> Vec<AccountUsage> {
    let read = transport::partial_json::<Answer>(&DemoTransport::new(), usage::argv(every, cached)).await;
    let shown = read.expect("the demo answers the usage").shown();
    assert_eq!(shown.machines, []);
    shown.accounts
}

#[rstest]
#[case::fresh(false, false)]
#[case::cached(false, true)]
#[case::every_machine(true, false)]
#[tokio::test]
async fn shows_the_four_accounts_of_the_start_form(#[case] every: bool, #[case] cached: bool) {
    let names: Vec<(String, String)> =
        accounts(every, cached).await.into_iter().map(|account| (account.agent, account.label)).collect();
    let expected = [("claude", "work"), ("claude", "personal"), ("claude", "side projects"), ("codex", "")];
    assert_eq!(names, expected.map(|(agent, label)| (agent.to_owned(), label.to_owned())));
}

#[tokio::test]
async fn starts_agents_with_the_personal_account() {
    let active: Vec<String> = accounts(false, false)
        .await
        .into_iter()
        .filter(|account| account.active)
        .map(|account| account.account)
        .collect();
    assert_eq!(active, ["personal"]);
}

#[tokio::test]
async fn reads_the_limits_now_and_resets_them_later() {
    let before = iso(SystemTime::now());
    let read = accounts(false, false).await;
    let after = iso(SystemTime::now());
    for account in &read {
        let read_at = account.read_at.as_deref().expect("every account was read");
        assert!(before.as_str() <= read_at && read_at <= after.as_str(), "{read_at} is not now");
        let resets: Vec<&str> = account.limits.iter().filter_map(|limit| limit.resets_at.as_deref()).collect();
        assert!(resets.iter().all(|resets_at| *resets_at > read_at), "{resets:?} is not after {read_at}");
    }
}

#[tokio::test]
async fn tells_the_signed_out_account_apart() {
    let read = accounts(false, false).await;
    let percents: Vec<Vec<u16>> =
        read.iter().map(|account| account.limits.iter().map(|limit| limit.percent).collect()).collect();
    assert_eq!(percents, [vec![34, 81, 12], vec![8, 19], vec![], vec![22, 9]]);
    assert_eq!(read[2].notice.as_deref(), Some("not signed in"));
    assert_eq!(read[0].plan.as_deref(), Some("max"));
}

#[tokio::test]
async fn works_out_the_severity_it_does_not_print() {
    let read = accounts(false, false).await;
    let severities: Vec<Vec<Severity>> =
        read.iter().map(|account| account.limits.iter().map(|limit| limit.severity).collect()).collect();
    let (normal, warning) = (Severity::Normal, Severity::Warning);
    assert_eq!(severities, [vec![normal, warning, normal], vec![normal, normal], vec![], vec![normal, normal]]);
}

fn seconds_of(stamp: &str) -> i64 {
    let number = |range: std::ops::Range<usize>| stamp[range].parse::<i64>().expect("a number in the stamp");
    let (year, month, day) = (number(0..4), number(5..7), number(8..10));
    let (year, month) = if month <= 2 { (year - 1, month + 9) } else { (year, month - 3) };
    let era = year.div_euclid(400);
    let of_era = year - era * 400;
    let of_year = (153 * month + 2) / 5 + day - 1;
    let days = era * 146_097 + of_era * 365 + of_era / 4 - of_era / 100 + of_year;
    days * 86_400 + number(11..13) * 3_600 + number(14..16) * 60 + number(17..19)
}

#[tokio::test]
async fn resets_each_limit_after_its_minutes() {
    let read = accounts(false, false).await;
    let minutes: Vec<Vec<i64>> = read
        .iter()
        .map(|account| {
            let read_at = seconds_of(account.read_at.as_deref().expect("every account was read"));
            let resets = account.limits.iter().filter_map(|limit| limit.resets_at.as_deref());
            resets.map(|resets_at| (seconds_of(resets_at) - read_at) / 60).collect()
        })
        .collect();
    assert_eq!(minutes, [vec![134, 4560, 4560], vec![263, 4560], vec![], vec![221, 6360]]);
}
