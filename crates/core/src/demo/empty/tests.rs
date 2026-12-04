use crate::cli::flows::{self, Flows};
use crate::cli::issues::{self, ListFilter, Lists, SourceState, Sources};
use crate::demo::DemoTransport;
use crate::demo::world::BOOT;
use crate::transport::{self, partial_json};

const SHOP: u64 = 1;
const OTHER: u64 = 14;

#[tokio::test]
async fn the_issues_have_no_tracker_connected() {
    let sources: Sources =
        transport::json(&DemoTransport::new(), issues::sources_args(SHOP, BOOT)).await.expect("no error");
    assert_eq!(sources.project, SHOP);
    assert!(!sources.sources.iter().any(|source| source.state == SourceState::Connected), "{sources:?}");
}

async fn listed(argv: Vec<String>) -> Lists {
    partial_json(&DemoTransport::new(), argv).await.expect("no error")
}

fn empty_in_the_shop(lists: Lists) {
    assert_eq!((lists.project, lists.issues, lists.sources), (SHOP, Vec::new(), Vec::new()));
}

#[tokio::test]
async fn the_issue_list_of_every_project_is_empty() {
    empty_in_the_shop(listed(issues::list_args(BOOT, &ListFilter::default())).await);
}

#[tokio::test]
async fn a_search_is_empty() {
    let filter = ListFilter { query: "cart".to_owned(), ..ListFilter::default() };
    empty_in_the_shop(listed(issues::list_args(BOOT, &filter)).await);
}

#[tokio::test]
async fn a_list_of_one_project_names_that_project_not_the_shown_one() {
    let filter = ListFilter { source: Some("github".to_owned()), ..ListFilter::default() };
    let page = listed(issues::page_args(OTHER, BOOT, &filter, "100")).await;
    let one = listed(["issue", "list", "--project", "14", "--json"].map(str::to_owned).to_vec()).await;
    assert_eq!((page.project, one.project), (OTHER, OTHER));
}

#[tokio::test]
async fn a_later_page_is_empty() {
    let filter = ListFilter { source: Some("github".to_owned()), ..ListFilter::default() };
    empty_in_the_shop(listed(issues::page_args(SHOP, BOOT, &filter, "100")).await);
}

#[tokio::test]
async fn the_flows_are_empty() {
    let flows: Flows = transport::json(&DemoTransport::new(), flows::list_args(SHOP)).await.expect("no error");
    assert_eq!(flows, Flows::default());
}
