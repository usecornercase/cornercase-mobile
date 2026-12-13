use std::time::SystemTime;

use rstest::rstest;

use crate::cli::usage::{self, AccountUsage, Answer};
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
