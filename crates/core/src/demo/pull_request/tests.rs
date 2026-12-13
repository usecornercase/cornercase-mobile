use serde_json::Value;

use crate::board::AgentRow;
use crate::cli::pull_request::{self, PullOutcome, PullRead};
use crate::demo::DemoTransport;
use crate::demo::tests::entered;
use crate::demo::world::BOOT;
use crate::error::Error;
use crate::transport::json;

const SHOP: u64 = 2;
const CART: u64 = 11;
const WEATHER: u64 = 15;

async fn asked(workspace: u64) -> Result<PullRead, Error> {
    json(&DemoTransport::new(), pull_request::args(workspace, BOOT)).await
}

async fn answered(workspace: u64) -> PullRead {
    asked(workspace).await.expect("the demo answers for its workspaces")
}

fn outcomes(read: &PullRead) -> Vec<(&str, PullOutcome)> {
    let checks = read.pull_request.as_ref().and_then(|pull| pull.all_checks.as_deref()).unwrap_or_default();
    checks.iter().map(|check| (check.name.as_str(), check.outcome)).collect()
}

fn urls(value: &Value) -> Vec<String> {
    match value {
        Value::Object(object) => object
            .iter()
            .flat_map(|(key, value)| match (key.as_str(), value) {
                ("url", Value::String(url)) => vec![url.clone()],
                _ => urls(value),
            })
            .collect(),
        Value::Array(values) => values.iter().flat_map(urls).collect(),
        _ => Vec::new(),
    }
}

mod the_answer {
    use super::*;

    #[tokio::test]
    async fn of_the_shop_is_its_pull_request_with_e2e_still_running() {
        let read = answered(SHOP).await;
        let pull = read.pull_request.as_ref().expect("a pull request");
        assert_eq!(
            (read.branch.as_deref(), pull.number, pull.base.as_deref()),
            (Some("feat/apple-pay"), 41, Some("main"))
        );
        let expected = [
            ("e2e", PullOutcome::Pending),
            ("build", PullOutcome::Passed),
            ("unit tests", PullOutcome::Passed),
            ("lint", PullOutcome::Passed),
        ];
        assert_eq!(outcomes(&read), expected);
    }

    #[tokio::test]
    async fn of_the_weather_kit_has_every_check_passed() {
        let read = answered(WEATHER).await;
        assert_eq!(read.pull_request.as_ref().map(|pull| pull.number), Some(38));
        let checks = outcomes(&read);
        assert!(checks.len() == 3 && checks.iter().all(|(_, outcome)| *outcome == PullOutcome::Passed), "{checks:?}");
    }

    #[tokio::test]
    async fn of_the_cart_fix_says_it_has_none() {
        let read = answered(CART).await;
        assert_eq!((read.pull_request, read.reason.as_deref()), (None, Some("no pull request for fix/cart-totals")));
    }

    #[tokio::test]
    async fn of_an_unknown_workspace_fails_with_the_words_of_cornercase() {
        let stderr = "Error: there is no workspace 999; `cornercase status` lists them".to_owned();
        assert_eq!(asked(999).await, Err(Error::Failed { code: 1, stderr }));
    }

    #[tokio::test]
    async fn is_unknown_without_json() {
        let plain: Vec<String> = pull_request::args(SHOP, BOOT).into_iter().filter(|word| word != "--json").collect();
        let answer = json::<PullRead>(&DemoTransport::new(), plain).await;
        assert!(
            matches!(answer, Err(Error::Failed { ref stderr, .. }) if stderr.contains("the demo has no answer")),
            "{answer:?}"
        );
    }
}

mod the_board {
    use super::*;

    fn pulled(rows: &[AgentRow], pane: u64) -> Option<(u64, bool)> {
        let row = rows.iter().find(|row| row.pane == pane).expect("a row for the pane");
        row.pull_request.as_ref().map(|pull| (pull.number, pull.all_checks.is_none()))
    }

    #[tokio::test(start_paused = true)]
    async fn carries_each_pull_request_without_its_checks() {
        let rows = entered().await.0.agents().expect("the demo shows a board");
        assert_eq!(pulled(&rows, 4), Some((41, true)));
        assert_eq!(pulled(&rows, 17), Some((38, true)));
        assert_eq!(pulled(&rows, 13), None);
    }
}

mod the_data {
    use super::*;

    #[test]
    fn links_only_to_example_com() {
        let data: Value = serde_json::from_str(include_str!("../data/pull_requests.json")).expect("valid JSON");
        let urls = urls(&data);
        assert!(urls.len() > 2 && urls.iter().all(|url| url.starts_with("https://example.com/")), "{urls:?}");
    }
}
