use rstest::rstest;

use super::*;

fn heard(text: &str, piece: u32, ended: bool) -> Heard {
    Heard { text: text.to_owned(), piece, ended }
}

fn every(gap: Duration, all: &[(&str, u32, bool)]) -> String {
    let mut spoken = Spoken::default();
    let mut at = Instant::now();
    for (text, piece, ended) in all {
        spoken.hear(heard(text, *piece, *ended), at);
        at += gap;
    }
    spoken.text()
}

fn after(all: &[(&str, u32, bool)]) -> String {
    every(Duration::from_millis(200), all)
}

fn paused(all: &[(&str, u32, bool)]) -> String {
    every(PAUSE, all)
}

mod started {
    use super::*;

    #[rstest]
    #[case::listening("listening", Ok(VoiceStart::Listening))]
    #[case::asked("asked", Ok(VoiceStart::Asked))]
    #[case::cancelled("cancelled", Ok(VoiceStart::Cancelled))]
    #[case::denied("denied", Err(VoiceError::Denied))]
    #[case::no_model("no_model", Err(VoiceError::NoModel))]
    #[case::downloading("downloading", Err(VoiceError::Downloading))]
    #[case::unsupported("unsupported", Err(VoiceError::Unsupported))]
    fn reads_what_the_phone_answers(#[case] answer: &str, #[case] started: Result<VoiceStart, VoiceError>) {
        let answer: Answer = serde_json::from_value(answer.into()).expect("an answer");
        assert_eq!(answer.started(), started);
    }
}

mod told {
    use super::*;

    #[test]
    fn reads_what_was_heard_and_that_it_is_over() {
        let told = |text: &str| serde_json::from_str::<Told>(text).expect("what the phone tells");
        assert_eq!(
            told(r#"{"heard":{"text":"run it","piece":2,"ended":true}}"#),
            Told::Heard(heard("run it", 2, true))
        );
        assert_eq!(told(r#"{"over":null}"#), Told::Over);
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
    #[rstest]
    #[case::a_word("stop", "then")]
    #[case::two_words("fix it", "then")]
    #[case::without_spaces("修复登录", "然后")]
    fn keeps_a_short_phrase_when_the_phone_starts_over_after_a_pause(#[case] first: &str, #[case] next: &str) {
        let said = paused(&[(first, 0, false), (next, 0, false)]);
        assert!(said.starts_with(first) && said.ends_with(next) && said != next, "{said}");
    }

    #[test]
    fn keeps_a_short_phrase_that_ended_though_the_next_one_starts_alike() {
        assert_eq!(
            after(&[("Run it.", 0, true), ("Run the", 0, false), ("Run the tests", 0, false)]),
            "Run it. Run the tests"
        );
    }

    #[rstest]
    #[case::a_word_fewer("fix the log in", "Fix the login.")]
    #[case::another_first_word("The test", "Then test it")]
    #[case::other_letters("their test", "There, test.")]
    fn does_not_repeat_a_phrase_corrected_after_it_ended(#[case] first: &str, #[case] corrected: &str) {
        assert_eq!(after(&[(first, 0, true), (corrected, 0, true)]), corrected);
        assert_eq!(paused(&[(first, 0, false), (corrected, 0, true)]), corrected);
    }

    #[test]
    fn takes_a_longer_text_for_the_same_phrase_in_a_language_without_spaces() {
        assert_eq!(after(&[("修复登录", 0, true), ("修复登录然后测试", 0, false)]), "修复登录然后测试");
    }

    #[test]
    fn joins_the_pieces_without_a_space_where_the_language_has_none() {
        assert_eq!(after(&[("修复登录。", 0, true), ("然后测试", 1, true)]), "修复登录。然后测试");
        assert_eq!(after(&[("ログインを直して", 0, true), ("テスト", 1, true)]), "ログインを直してテスト");
        assert_eq!(after(&[("로그인 고쳐", 0, true), ("테스트", 1, true)]), "로그인 고쳐 테스트");
    }
}
