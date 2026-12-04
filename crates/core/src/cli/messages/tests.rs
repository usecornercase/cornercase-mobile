use rstest::rstest;
use serde_json::json;

use super::fixtures::{EMPTY, PAGE, parsed};
use super::*;
use crate::error::Error;
use crate::transport::fake::FakeTransport;
use crate::transport::json;

fn words(words: &[&str]) -> Vec<String> {
    words.iter().map(|word| (*word).to_owned()).collect()
}

fn message(id: u64, role: Role, text: &str, written: Option<&str>) -> Message {
    Message { id, role, text: text.to_owned(), written: written.map(str::to_owned) }
}

mod reading {
    use super::*;

    #[test]
    fn reads_a_page_with_earlier_messages() {
        let expected = Messages {
            pane: 7,
            agent: "claude".to_owned(),
            conversation: Some("3f2a9c1e-4b7d-4e2a-9f10-6c8d2b4a1e37".to_owned()),
            messages: vec![
                message(41, Role::User, "Add the login page", Some("2026-11-10T09:12:03Z")),
                message(42, Role::Assistant, "Done. The page is in src/login.rs.", None),
            ],
            more_before: true,
        };
        assert_eq!(parsed(PAGE), expected);
    }

    #[test]
    fn reads_an_empty_conversation_without_an_id() {
        let expected = Messages { pane: 3, agent: "opencode".to_owned(), ..Messages::default() };
        assert_eq!(parsed(EMPTY), expected);
    }

    #[test]
    fn reads_a_role_it_does_not_know_as_other() {
        let line = json!({ "id": 3, "role": "tool", "text": "ls" });
        let read = Message::deserialize(line).expect("a message");
        assert_eq!(read, message(3, Role::Other, "ls", None));
    }

    #[test]
    fn ignores_keys_it_does_not_know() {
        let line = json!({ "pane": 4, "agent": "codex", "model": "gpt", "messages": [{ "id": 1, "tokens": 9 }] });
        let read = Messages::deserialize(line).expect("a page");
        let expected = Messages {
            pane: 4,
            agent: "codex".to_owned(),
            messages: vec![message(1, Role::Assistant, "", None)],
            ..Messages::default()
        };
        assert_eq!(read, expected);
    }
}

mod argv {
    use super::*;

    #[rstest]
    #[case::the_newest(Page::Last, &["read", "--messages", "--pane", "12", "--boot", "b1", "--last", "20", "--json"])]
    #[case::before_an_id(
        Page::Before { id: 41 },
        &["read", "--messages", "--pane", "12", "--boot", "b1", "--before", "41", "--last", "20", "--json"]
    )]
    #[case::after_an_id(
        Page::After { id: 41 },
        &["read", "--messages", "--pane", "12", "--boot", "b1", "--after", "41", "--last", "20", "--json"]
    )]
    fn reads_one_page_of_twenty_as_json(#[case] page: Page, #[case] expected: &[&str]) {
        assert_eq!(args(12, "b1", page), words(expected));
    }

    #[test]
    fn names_the_page_by_its_kind() {
        let pages = [Page::Last, Page::Before { id: 4 }, Page::After { id: 5 }];
        let named = pages.map(|page| serde_json::to_value(page).expect("a page"));
        let expected =
            [json!({ "kind": "last" }), json!({ "kind": "before", "id": 4 }), json!({ "kind": "after", "id": 5 })];
        assert_eq!(named, expected);
    }
}

mod over_a_transport {
    use super::*;

    const READ: &[&str] = &["read", "--messages", "--pane", "7", "--boot", "b1", "--last", "20", "--json"];

    #[tokio::test]
    async fn parses_what_cornercase_prints() {
        let lines: Vec<&str> = PAGE.lines().collect();
        let fake = FakeTransport::default().answer(READ, &lines, &[], 0);
        let read: Messages = json(&fake, args(7, "b1", Page::Last)).await.expect("a page");
        assert_eq!(read, parsed(PAGE));
    }

    #[rstest]
    #[case::no_pane("Error: there is no pane 7; `cornercase status` lists them")]
    #[case::no_agent(
        "Error: pane 7 runs no agent, and cornercase only reads the messages of Claude Code, Codex, Gemini CLI, \
         opencode, Grok Build, Cursor CLI, Vibe CLI and GitHub Copilot CLI; `cornercase read --pane 7` prints its screen"
    )]
    #[tokio::test]
    async fn fails_with_the_reason_of_its_one_target(#[case] stderr: &str) {
        let fake = FakeTransport::default().answer(READ, &[], &[stderr], 1);
        let read: Result<Messages, Error> = json(&fake, args(7, "b1", Page::Last)).await;
        assert_eq!(read, Err(Error::Failed { code: 1, stderr: stderr.to_owned() }));
    }
}
