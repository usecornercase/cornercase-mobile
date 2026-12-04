use rstest::rstest;

use super::fixtures::{MULTI_SELECT, PERMISSION, QUESTION, QUESTIONS, parsed};
use super::*;
use crate::transport::fake::FakeTransport;

const READ: &[&str] = &["read", "--pending", "--pane", "7", "--boot", "b1", "--json"];
const ANOTHER_AGENT: &str =
    "Error: pane 7 runs codex, and cornercase reads what an agent asks only from Claude Code's records";

fn option(number: u8, label: &str, description: Option<&str>) -> PendingOption {
    PendingOption { number, label: label.to_owned(), description: description.map(str::to_owned) }
}

fn databases() -> PendingQuestion {
    PendingQuestion {
        header: Some("Database".to_owned()),
        question: "Which database should the service use?".to_owned(),
        multi_select: false,
        options: vec![
            option(1, "Postgres", Some("What the other services use")),
            option(2, "SQLite", Some("One file, no server")),
        ],
    }
}

mod reading {
    use super::*;

    #[test]
    fn reads_one_question_with_its_labels_and_descriptions_apart() {
        assert_eq!(parsed(QUESTION), Pending { questions: vec![databases()] });
    }

    #[test]
    fn reads_several_questions_in_order() {
        let questions = parsed(QUESTIONS).questions;
        let headers: Vec<Option<&str>> = questions.iter().map(|asked| asked.header.as_deref()).collect();
        assert_eq!(headers, [Some("Database"), Some("Deploy")]);
        assert_eq!(questions[1].options[2], option(3, "Nowhere yet", None));
    }

    #[test]
    fn tells_a_multi_select_apart() {
        let questions = parsed(MULTI_SELECT).questions;
        assert_eq!(questions.iter().map(|asked| asked.multi_select).collect::<Vec<_>>(), [true]);
    }

    #[test]
    fn reads_a_permission_as_no_questions() {
        assert_eq!(parsed(PERMISSION), Pending::default());
    }

    #[test]
    fn reads_nothing_pending_as_none() {
        assert_eq!(serde_json::from_str::<Option<Pending>>("null").expect("null"), None);
    }
}

mod argv {
    use super::*;

    #[test]
    fn reads_one_pane_as_json() {
        let expected: Vec<String> = READ.iter().map(|word| (*word).to_owned()).collect();
        assert_eq!(args(7, "b1"), expected);
    }
}

mod over_a_transport {
    use super::*;

    #[tokio::test]
    async fn gives_what_cornercase_prints() {
        let lines: Vec<&str> = QUESTION.lines().collect();
        let fake = FakeTransport::default().answer(READ, &lines, &[], 0);
        assert_eq!(read(&fake, 7, "b1").await, Some(parsed(QUESTION)));
    }

    #[rstest]
    #[case::nothing_pending(&["null"], &[], 0)]
    #[case::another_agent(&[], &[ANOTHER_AGENT], 1)]
    #[case::not_json(&["{\"questions\""], &[], 0)]
    #[tokio::test]
    async fn gives_none_when_nothing_is_read(#[case] stdout: &[&str], #[case] stderr: &[&str], #[case] code: i32) {
        let fake = FakeTransport::default().answer(READ, stdout, stderr, code);
        assert_eq!(read(&fake, 7, "b1").await, None);
    }

    #[tokio::test]
    async fn gives_none_when_the_command_is_not_there() {
        assert_eq!(read(&FakeTransport::default(), 7, "b1").await, None);
    }
}
