use rstest::rstest;

use super::*;

fn heard(text: &str, piece: u32, ended: bool) -> Heard {
    Heard { text: text.to_owned(), piece, ended }
}

fn after(all: &[(&str, u32, bool)]) -> String {
    let mut spoken = Spoken::default();
    for (text, piece, ended) in all {
        spoken.hear(heard(text, *piece, *ended));
    }
    spoken.text()
}

mod started {
    use super::*;

    #[rstest]
    #[case::listening("listening", Ok(VoiceStart::Listening))]
    #[case::asked("asked", Ok(VoiceStart::Asked))]
    #[case::denied("denied", Err(VoiceError::Denied))]
    #[case::no_model("no_model", Err(VoiceError::NoModel))]
    #[case::downloading("downloading", Err(VoiceError::Downloading))]
    #[case::unsupported("unsupported", Err(VoiceError::Unsupported))]
    fn reads_what_the_phone_answers(#[case] answer: &str, #[case] started: Result<VoiceStart, VoiceError>) {
        let answer: Answer = serde_json::from_value(answer.into()).expect("an answer");
        assert_eq!(answer.started(), started);
    }
}

mod spoken {
    use super::*;

    #[test]
    fn says_nothing_before_anything_is_heard() {
        assert_eq!(after(&[]), "");
        assert_eq!(after(&[("", 0, false), ("  ", 0, true)]), "");
    }

    #[test]
    fn keeps_the_last_guess_of_a_phrase_that_grows() {
        assert_eq!(after(&[("fix", 0, false), ("fix the", 0, false), ("Fix the login.", 0, true)]), "Fix the login.");
    }

    #[test]
    fn keeps_a_guess_that_takes_another_first_word() {
        assert_eq!(
            after(&[("a", 0, false), ("arregla el", 0, false), ("Arregla el login", 0, false)]),
            "Arregla el login"
        );
    }

    #[test]
    fn keeps_a_guess_that_loses_a_word() {
        assert_eq!(after(&[("fix the log in", 0, false), ("fix the login", 0, false)]), "fix the login");
    }

    #[test]
    fn joins_the_pieces_the_phone_numbers() {
        let said = after(&[("Vale.", 0, true), ("vale sigue", 1, false), ("Vale, sigue.", 1, true)]);
        assert_eq!(said, "Vale. Vale, sigue.");
    }

    #[test]
    fn keeps_what_was_said_before_a_pause_when_the_phone_starts_over() {
        let said = after(&[
            ("Fix the login flow", 0, false),
            ("Fix the login flow.", 0, true),
            ("then", 0, false),
            ("Then run the tests and push.", 0, true),
        ]);
        assert_eq!(said, "Fix the login flow. Then run the tests and push.");
    }

    #[test]
    fn keeps_what_was_said_before_a_pause_the_phone_does_not_tell() {
        assert_eq!(after(&[("fix the login flow", 0, false), ("then", 0, false)]), "fix the login flow then");
    }

    #[test]
    fn does_not_repeat_what_the_phone_says_again_whole_after_a_pause() {
        let said = after(&[
            ("Fix the login.", 0, true),
            ("fix the login then", 0, false),
            ("Fix the login. Then test.", 0, true),
        ]);
        assert_eq!(said, "Fix the login. Then test.");
    }

    #[test]
    fn keeps_what_was_heard_when_the_last_answer_is_empty() {
        assert_eq!(after(&[("run the tests", 0, false), ("", 0, true)]), "run the tests");
    }
}
