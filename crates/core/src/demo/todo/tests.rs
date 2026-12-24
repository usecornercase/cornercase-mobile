use rstest::rstest;

use crate::cli::todo::{self, TodoItem};
use crate::demo::DemoTransport;
use crate::demo::tests::{asked, entered, owned};
use crate::store::Store;
use crate::transport::{self, Output};

const PENDING: usize = 5;
const CHECKED: usize = 3;

fn listed(store: &Store) -> Vec<TodoItem> {
    store.todos().expect("the demo follows the app")
}

fn ids(store: &Store) -> Vec<u64> {
    listed(store).iter().map(|item| item.id).collect()
}

async fn printed(argv: &[&str]) -> Output {
    transport::output(&DemoTransport::new(), owned(argv)).await.expect("the demo answers")
}

#[tokio::test(start_paused = true)]
async fn lists_the_sample_pending_first() {
    let (store, _) = entered().await;
    let items = listed(&store);
    assert_eq!(items.len(), PENDING + CHECKED);
    assert!(items[..PENDING].iter().all(|item| !item.done) && items[PENDING..].iter().all(|item| item.done));
    assert_eq!(ids(&store), (1..=8).collect::<Vec<u64>>());
}

#[tokio::test(start_paused = true)]
async fn adds_an_item_after_the_last_pending_one_with_a_new_id() {
    let (store, _) = entered().await;
    let revision = store.app().map(|app| app["revision"].clone());
    let id = asked(&store, todo::add_args("  Write\tthe release notes ")).await.expect("the demo adds it");
    assert_eq!(id, "9");
    let added = TodoItem { id: 9, text: "Write the release notes".to_owned(), done: false };
    assert_eq!(listed(&store)[PENDING], added);
    assert_ne!(store.app().map(|app| app["revision"].clone()), revision);
}

#[tokio::test(start_paused = true)]
async fn adds_the_words_it_is_given_without_the_end_of_options() {
    let (store, _) = entered().await;
    asked(&store, owned(&["todo", "add", "Ship", "it"])).await.expect("the demo adds it");
    asked(&store, owned(&["todo", "add", "--", "--", "dash"])).await.expect("the demo adds it");
    let texts: Vec<String> = listed(&store).into_iter().map(|item| item.text).collect();
    assert_eq!(texts[PENDING..PENDING + 2], ["Ship it", "-- dash"]);
}

#[rstest]
#[case::blank(" \t ")]
#[case::nothing("")]
#[tokio::test(start_paused = true)]
async fn refuses_a_blank_text_with_the_words_of_cornercase(#[case] text: &str) {
    let refused = printed(&["todo", "add", "--", text]).await;
    let stderr = "Error: the todo needs a text".to_owned();
    assert_eq!(refused, Output { stdout: String::new(), stderr, code: 1 });
}

#[tokio::test(start_paused = true)]
async fn checks_a_pending_item_off_and_moves_it_last() {
    let (store, _) = entered().await;
    asked(&store, todo::check_args(2, true)).await.expect("the demo checks it");
    let items = listed(&store);
    assert_eq!(items.last().map(|item| (item.id, item.done)), Some((2, true)));
    assert_eq!(ids(&store), [1, 3, 4, 5, 6, 7, 8, 2]);
}

#[tokio::test(start_paused = true)]
async fn puts_a_checked_item_back_at_the_end_of_the_pending_ones_with_done() {
    let (store, _) = entered().await;
    asked(&store, owned(&["todo", "done", "7"])).await.expect("the demo puts it back");
    assert_eq!(
        listed(&store)[PENDING],
        TodoItem { id: 7, text: "Round the cart totals to the cent".to_owned(), done: false }
    );
    assert_eq!(ids(&store), [1, 2, 3, 4, 5, 7, 6, 8]);
}

#[tokio::test(start_paused = true)]
async fn puts_a_checked_item_back_with_undone() {
    let (store, _) = entered().await;
    asked(&store, todo::check_args(8, false)).await.expect("the demo puts it back");
    assert_eq!(ids(&store), [1, 2, 3, 4, 5, 8, 6, 7]);
    assert!(!listed(&store)[PENDING].done);
}

#[tokio::test(start_paused = true)]
async fn leaves_a_pending_item_as_it_is_with_undone() {
    let (store, _) = entered().await;
    let revision = store.app().map(|app| app["revision"].clone());
    asked(&store, todo::check_args(1, false)).await.expect("the demo answers");
    assert_eq!(ids(&store), (1..=8).collect::<Vec<u64>>());
    assert_eq!(store.app().map(|app| app["revision"].clone()), revision);
}

#[tokio::test(start_paused = true)]
async fn changes_the_text_of_an_item_where_it_is() {
    let (store, _) = entered().await;
    asked(&store, todo::edit_args(2, " -v\tprints too much ")).await.expect("the demo edits it");
    asked(&store, owned(&["todo", "edit", "7", "Ship", "it"])).await.expect("the demo edits it");
    let items = listed(&store);
    assert_eq!(items[1], TodoItem { id: 2, text: "-v prints too much".to_owned(), done: false });
    assert_eq!(items[6], TodoItem { id: 7, text: "Ship it".to_owned(), done: true });
    assert_eq!(ids(&store), (1..=8).collect::<Vec<u64>>());
}

#[rstest]
#[case::blank("2", " \t ", "Error: the todo needs a text")]
#[case::no_item("404", "Ship it", "Error: there is no todo 404")]
#[tokio::test(start_paused = true)]
async fn refuses_an_edit_with_the_words_of_cornercase(#[case] id: &str, #[case] text: &str, #[case] stderr: &str) {
    let refused = printed(&["todo", "edit", "--", id, text]).await;
    assert_eq!(refused, Output { stdout: String::new(), stderr: stderr.to_owned(), code: 1 });
}

#[rstest]
#[case::done("done")]
#[case::undone("undone")]
#[tokio::test(start_paused = true)]
async fn fails_naming_an_id_that_is_no_item(#[case] action: &str) {
    let refused = printed(&["todo", action, "404"]).await;
    assert_eq!(refused, Output { stdout: String::new(), stderr: "Error: there is no todo 404".to_owned(), code: 1 });
}

#[rstest]
#[case::the_list(&["todo", "list", "--json"])]
#[case::a_send(&["todo", "send", "1"])]
#[case::nothing_to_do(&["todo"])]
#[case::a_check_without_an_id(&["todo", "done"])]
#[case::a_check_of_a_word(&["todo", "done", "first"])]
#[case::an_edit_without_an_id(&["todo", "edit"])]
#[case::an_edit_of_a_word(&["todo", "edit", "first", "Ship it"])]
#[tokio::test(start_paused = true)]
async fn has_no_answer_for_the_rest(#[case] argv: &[&str]) {
    let refused = printed(argv).await;
    let stderr = format!("error: the demo has no answer for `{}`", argv.join(" "));
    assert_eq!(refused, Output { stdout: String::new(), stderr, code: 2 });
}
