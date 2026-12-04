use rstest::rstest;

use super::*;

fn words(words: &[&str]) -> Vec<String> {
    words.iter().map(|word| (*word).to_owned()).collect()
}

mod argv {
    use super::*;

    #[rstest]
    #[case::esc("esc")]
    #[case::tab("tab")]
    #[case::up("up")]
    #[case::down("down")]
    #[case::left("left")]
    #[case::right("right")]
    #[case::enter("enter")]
    #[case::ctrl_c("ctrl+c")]
    #[case::zero("0")]
    #[case::one("1")]
    #[case::two("2")]
    #[case::three("3")]
    #[case::four("4")]
    #[case::five("5")]
    #[case::six("6")]
    #[case::seven("7")]
    #[case::eight("8")]
    #[case::nine("9")]
    fn sends_one_named_key_to_one_pane(#[case] key: &str) {
        assert_eq!(args(12, "b1", &[key]), Ok(words(&["keys", "--pane", "12", "--boot", "b1", key])));
    }

    #[test]
    fn knows_every_key_the_app_sends_and_no_other() {
        let accepted: Vec<&str> = NAMES.into_iter().filter(|key| args(1, "b1", &[key]).is_ok()).collect();
        assert_eq!(accepted, NAMES);
    }

    #[rstest]
    #[case::three_arrows(&["right", "right", "right"])]
    #[case::arrows_then_a_number(&["left", "left", "2"])]
    #[case::a_number_then_enter(&["3", "enter"])]
    fn sends_several_keys_in_order_in_one_command(#[case] keys: &[&str]) {
        let expected: Vec<String> =
            words(&["keys", "--pane", "12", "--boot", "b1"]).into_iter().chain(words(keys)).collect();
        assert_eq!(args(12, "b1", keys), Ok(expected));
    }

    #[test]
    fn names_the_boot_before_the_keys_so_the_last_word_is_a_key() {
        let argv = args(12, "4242-1", &["down", "enter"]).expect("known keys");
        assert_eq!(argv[3..], ["--boot", "4242-1", "down", "enter"]);
    }
}

mod refusing {
    use super::*;

    #[rstest]
    #[case::empty("")]
    #[case::a_short_option("-x")]
    #[case::a_long_option("--force")]
    #[case::the_end_of_options("--")]
    #[case::a_key_the_app_does_not_send("shift+tab")]
    #[case::another_control_key("ctrl+o")]
    #[case::a_capital("Esc")]
    #[case::two_digits("10")]
    #[case::a_space_around_it(" enter")]
    #[case::two_keys("down enter")]
    fn fails_on_a_name_outside_the_app_keys(#[case] key: &str) {
        assert_eq!(args(12, "b1", &[key]), Err(Error::UnknownKey(key.to_owned())));
    }

    #[rstest]
    #[case::a_bad_one_in_the_middle(&["right", "shift+tab", "enter"], "shift+tab")]
    #[case::a_bad_one_at_the_end(&["right", "right", "--force"], "--force")]
    #[case::the_first_of_two_bad_ones(&["up", "ctrl+o", "Esc"], "ctrl+o")]
    fn fails_on_the_first_bad_name_of_a_list(#[case] keys: &[&str], #[case] bad: &str) {
        assert_eq!(args(12, "b1", keys), Err(Error::UnknownKey(bad.to_owned())));
    }

    #[test]
    fn fails_on_an_empty_list() {
        assert_eq!(args(12, "b1", &[]), Err(Error::NoKeys));
    }
}
