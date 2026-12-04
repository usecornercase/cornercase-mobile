use super::*;

mod argv {
    use super::*;

    #[test]
    fn marks_one_pane_as_seen() {
        assert_eq!(seen_args(543, "b1"), ["mark", "--pane", "543", "--boot", "b1", "--seen"]);
    }

    #[test]
    fn writes_the_whole_pane_number() {
        assert_eq!(seen_args(u64::MAX, "b1")[2], u64::MAX.to_string());
    }

    #[test]
    fn names_the_boot_before_the_seen_flag() {
        assert_eq!(seen_args(1, "4242-1")[3..], ["--boot", "4242-1", "--seen"]);
    }
}
