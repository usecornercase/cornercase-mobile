use serde_json::json;

use super::fixtures::{APP, HISTORY, SAID};
use super::*;

fn line(id: u64, at: i64, kind: &str, text: &str) -> BotLine {
    BotLine { id, at, kind: kind.to_owned(), text: text.to_owned() }
}

fn bot(id: &str, name: &str) -> Bot {
    Bot { id: id.to_owned(), name: name.to_owned(), ..Bot::default() }
}

mod list {
    use super::*;

    #[test]
    fn reads_the_bots_of_the_app_line() {
        let app: Value = serde_json::from_str(APP).expect("the app fixture");
        let last =
            BotLast { kind: "bot".to_owned(), text: "Two are **blocked** on review.".to_owned(), at: 1_794_560_130 };
        let prs = Bot { state: "thinking".to_owned(), unread: 2, last: Some(last), ..bot("prs", "PRs") };
        let notes = Bot { state: "idle".to_owned(), ..bot("notes", "Notes") };
        assert_eq!(listed(&app), [prs, notes]);
    }

    #[test]
    fn is_empty_without_bots() {
        assert_eq!(listed(&json!({ "revision": 3 })), []);
    }

    #[test]
    fn is_empty_when_bots_is_not_a_list() {
        assert_eq!(listed(&json!({ "bots": { "id": "prs" } })), []);
    }

    #[test]
    fn skips_what_is_not_a_bot() {
        let app = json!({ "bots": [7, "prs", null, { "name": "No id" }, { "id": "prs", "name": "PRs" }] });
        assert_eq!(listed(&app), [bot("prs", "PRs")]);
    }

    #[test]
    fn fills_what_a_bot_leaves_out() {
        assert_eq!(listed(&json!({ "bots": [{ "id": "prs", "name": "PRs", "last": null }] })), [bot("prs", "PRs")]);
    }
}

mod answers {
    use super::*;

    #[test]
    fn reads_every_kind_of_line_of_a_history() {
        let history: BotHistory = serde_json::from_str(HISTORY).expect("the history fixture");
        let kinds: Vec<&str> = history.lines.iter().map(|line| line.kind.as_str()).collect();
        assert_eq!(kinds, ["notice", "you", "step", "bot", "error", "started", "waiting", "finished"]);
        assert_eq!(history.lines[3], line(4, 1_794_560_130, "bot", "Two are **blocked** on review."));
        assert_eq!(history.lines.iter().map(|line| line.id).collect::<Vec<_>>(), (1..=8).collect::<Vec<_>>());
    }

    #[test]
    fn reads_the_line_a_message_became() {
        let said: BotSaid = serde_json::from_str(SAID).expect("the say fixture");
        assert_eq!(said.line, line(9, 1_794_560_200, "you", "and the third one?"));
    }

    #[test]
    fn keeps_a_kind_it_does_not_know() {
        let read: BotLine = serde_json::from_value(json!({ "id": 3, "at": 5, "kind": "dreamt" })).expect("a line");
        assert_eq!(read, line(3, 5, "dreamt", ""));
    }
}

mod argv {
    use super::*;

    #[test]
    fn reads_the_last_lines() {
        assert_eq!(history_args("prs", &BotPage::Last), ["bot", "history", "prs", "--json", "--last", "200"]);
    }

    #[test]
    fn reads_the_lines_after_one() {
        let args = history_args("prs", &BotPage::After { id: 42 });
        assert_eq!(args, ["bot", "history", "prs", "--json", "--after", "42"]);
    }

    #[test]
    fn says_from_standard_input() {
        assert_eq!(say_args("prs"), ["bot", "say", "prs", "--json", "-"]);
    }

    #[test]
    fn stops_a_bot() {
        assert_eq!(stop_args("prs"), ["bot", "stop", "prs"]);
    }

    #[test]
    fn marks_a_bot_seen() {
        assert_eq!(seen_args("prs"), ["bot", "seen", "prs"]);
    }

    #[test]
    fn writes_a_page_as_its_kind() {
        assert_eq!(serde_json::to_value(BotPage::After { id: 4 }).expect("JSON"), json!({ "kind": "after", "id": 4 }));
        assert_eq!(serde_json::to_value(BotPage::Last).expect("JSON"), json!({ "kind": "last" }));
    }
}
