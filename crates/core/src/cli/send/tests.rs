use super::*;

fn words(words: &[&str]) -> Vec<String> {
    words.iter().map(|word| (*word).to_owned()).collect()
}

#[test]
fn sends_from_stdin_with_enter_and_a_timeout() {
    assert_eq!(
        args(12, "b1", &[]),
        words(&["send", "--pane", "12", "--boot", "b1", "--enter", "--timeout", "30", "-"])
    );
}

#[test]
fn names_the_paste_it_follows_before_enter() {
    let expected =
        words(&["send", "--pane", "12", "--boot", "b1", "--after-paste", "7", "--enter", "--timeout", "30", "-"]);
    assert_eq!(args(12, "b1", &[7]), expected);
}

#[test]
fn names_each_paste_it_follows_once_in_order() {
    let expected = words(&[
        "send",
        "--pane",
        "12",
        "--boot",
        "b1",
        "--after-paste",
        "7",
        "--after-paste",
        "8",
        "--enter",
        "--timeout",
        "30",
        "-",
    ]);
    assert_eq!(args(12, "b1", &[7, 8]), expected);
}

#[test]
fn names_the_boot_right_after_the_pane_and_before_the_stdin_dash() {
    let argv = args(12, "4242-1", &[7]);
    let at = argv.iter().position(|word| word == "--boot").expect("a --boot");
    assert_eq!((at, argv[at + 1].as_str()), (3, "4242-1"));
    assert_eq!(argv.last().map(String::as_str), Some("-"));
}
