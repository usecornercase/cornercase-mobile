use serde_json::json;

use super::*;
use crate::cli::status::fixtures::APP;

fn item(id: u64, text: &str, done: bool) -> TodoItem {
    TodoItem { id, text: text.to_owned(), done }
}

mod list {
    use super::*;

    #[test]
    fn reads_the_items_of_the_app_line() {
        let app: Value = serde_json::from_str(APP).expect("the app fixture");
        assert_eq!(listed(&app), [item(1, "write the docs", false), item(2, "review the login fix", true)]);
    }

    #[test]
    fn is_empty_without_todos() {
        assert_eq!(listed(&json!({ "revision": 3 })), []);
    }

    #[test]
    fn is_empty_when_todos_is_not_a_list() {
        assert_eq!(listed(&json!({ "todos": { "id": 1 } })), []);
    }

    #[test]
    fn skips_what_is_not_an_item() {
        let app = json!({ "todos": [7, "text", null, { "id": 4, "text": "ship", "done": false }] });
        assert_eq!(listed(&app), [item(4, "ship", false)]);
    }

    #[test]
    fn ignores_keys_it_does_not_know() {
        let app = json!({ "todos": [{ "id": 5, "text": "ship", "done": true, "added": "today" }] });
        assert_eq!(listed(&app), [item(5, "ship", true)]);
    }

    #[test]
    fn fills_what_an_item_leaves_out() {
        assert_eq!(listed(&json!({ "todos": [{ "id": 6 }] })), [item(6, "", false)]);
    }
}

mod argv {
    use super::*;

    #[test]
    fn adds_the_text_after_the_end_of_options() {
        assert_eq!(add_args("Clean the worktrees"), ["todo", "add", "--", "Clean the worktrees"]);
    }

    #[test]
    fn keeps_a_text_that_starts_with_a_dash_as_text() {
        assert_eq!(add_args("-v is noisy"), ["todo", "add", "--", "-v is noisy"]);
    }

    #[test]
    fn checks_an_item_off() {
        assert_eq!(check_args(12, true), ["todo", "done", "12"]);
    }

    #[test]
    fn puts_an_item_back() {
        assert_eq!(check_args(u64::MAX, false), ["todo", "undone", &u64::MAX.to_string()]);
    }

    #[test]
    fn changes_the_text_of_an_item_after_the_end_of_options() {
        assert_eq!(edit_args(12, "-v is noisy"), ["todo", "edit", "--", "12", "-v is noisy"]);
    }
}
