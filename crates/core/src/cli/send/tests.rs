use super::*;

fn words(words: &[&str]) -> Vec<String> {
    words.iter().map(|word| (*word).to_owned()).collect()
}

#[test]
fn sends_from_stdin_with_enter_and_a_timeout() {
    assert_eq!(args(12, &[]), words(&["send", "--pane", "12", "--enter", "--timeout", "30", "-"]));
}

#[test]
fn names_the_paste_it_follows_before_enter() {
    let expected = words(&["send", "--pane", "12", "--after-paste", "7", "--enter", "--timeout", "30", "-"]);
    assert_eq!(args(12, &[7]), expected);
}

#[test]
fn names_each_paste_it_follows_once_in_order() {
    let expected =
        words(&["send", "--pane", "12", "--after-paste", "7", "--after-paste", "8", "--enter", "--timeout", "30", "-"]);
    assert_eq!(args(12, &[7, 8]), expected);
}
