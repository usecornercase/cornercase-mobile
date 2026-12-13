use rstest::rstest;

use super::{Days, Phone, Repeat, at, parsed};
use crate::demo::data::Planned;

const HOUR: i64 = 3_600;
const DAY: i64 = 86_400;
const MADRID: i64 = HOUR;
const SUNDAY: i64 = 1_797_116_400;

fn local(day: i64, hour: i64, minute: i64) -> i64 {
    SUNDAY + day * DAY + hour * HOUR + minute * 60
}

fn phone(day: i64, hour: i64, minute: i64) -> Phone {
    Phone { now: local(day, hour, minute), offset: MADRID }
}

fn routine(id: u64, repeat: &str) -> Planned {
    Planned { id, repeat: Some(repeat.to_owned()), state: "pending".to_owned(), ..Planned::default() }
}

fn run(id: u64, of: u64, state: &str) -> Planned {
    Planned { id, routine: Some(of), state: state.to_owned(), ..Planned::default() }
}

fn next(repeat: &str, now: &Phone) -> i64 {
    at(&routine(1, repeat), &[routine(1, repeat)], now)
}

mod reading {
    use super::*;

    #[rstest]
    #[case::every_day("day 03:00", Days::Every, 3 * HOUR)]
    #[case::weekdays("weekday 09:00", Days::Weekdays, 9 * HOUR)]
    #[case::a_monday("monday 09:30", Days::On(0), 9 * HOUR + 1_800)]
    #[case::a_sunday("sunday 18:05", Days::On(6), 18 * HOUR + 300)]
    fn reads_the_days_and_the_clock(#[case] repeat: &str, #[case] days: Days, #[case] clock: i64) {
        assert_eq!(parsed(repeat), Some(Repeat { days, clock }));
    }

    #[rstest]
    #[case::every_two_hours("2h")]
    #[case::an_unknown_day("someday 09:00")]
    #[case::no_clock("day 9h")]
    #[case::no_hour("day x:00")]
    #[case::no_minute("day 09:x")]
    fn has_no_clock_for(#[case] repeat: &str) {
        assert_eq!(parsed(repeat), None);
    }
}

mod a_routine {
    use super::*;

    #[rstest]
    #[case::tomorrow_after_its_hour("day 03:00", phone(0, 15, 0), local(1, 3, 0))]
    #[case::today_before_its_hour("day 03:00", phone(0, 2, 0), local(0, 3, 0))]
    #[case::tomorrow_at_its_hour("day 03:00", phone(0, 3, 0), local(1, 3, 0))]
    #[case::monday_from_friday_night("weekday 09:00", phone(-2, 22, 30), local(1, 9, 0))]
    #[case::monday_from_saturday("weekday 09:00", phone(-1, 12, 0), local(1, 9, 0))]
    #[case::monday_from_sunday("weekday 09:00", phone(0, 15, 0), local(1, 9, 0))]
    #[case::tuesday_from_monday_noon("weekday 09:00", phone(1, 12, 0), local(2, 9, 0))]
    #[case::the_same_monday("monday 09:00", phone(1, 2, 0), local(1, 9, 0))]
    #[case::next_monday("monday 09:00", phone(1, 9, 0), local(8, 9, 0))]
    fn comes_next_on_its_clock(#[case] repeat: &str, #[case] now: Phone, #[case] expected: i64) {
        assert_eq!(next(repeat, &now), expected);
    }

    #[test]
    fn follows_the_phones_zone() {
        let utc = Phone { now: local(0, 15, 0), offset: 0 };
        assert_eq!(next("day 03:00", &utc), local(1, 3, 0) + MADRID);
    }
}

mod a_run {
    use super::*;

    fn of(entry: &Planned, now: &Phone) -> i64 {
        let routines = [routine(30, "day 03:00"), routine(35, "weekday 09:00"), routine(36, "monday 09:00")];
        at(entry, &[routines.as_slice(), std::slice::from_ref(entry)].concat(), now)
    }

    #[rstest]
    #[case::daily_today_after_its_hour(30, phone(0, 15, 0), local(0, 3, 0))]
    #[case::daily_yesterday_before_it(30, phone(0, 2, 0), local(-1, 3, 0))]
    #[case::daily_today_at_its_hour(30, phone(0, 3, 0), local(0, 3, 0))]
    #[case::weekdays_friday_from_saturday(35, phone(-1, 12, 0), local(-2, 9, 0))]
    #[case::weekdays_friday_from_monday_morning(35, phone(1, 8, 0), local(-2, 9, 0))]
    #[case::weekdays_monday_from_tuesday_morning(35, phone(2, 8, 0), local(1, 9, 0))]
    #[case::weekdays_today_after_its_hour(35, phone(3, 12, 0), local(3, 9, 0))]
    #[case::monday_from_wednesday(36, phone(3, 12, 0), local(1, 9, 0))]
    #[case::monday_a_week_ago_from_its_morning(36, phone(1, 8, 0), local(-6, 9, 0))]
    #[case::monday_at_its_hour(36, phone(1, 9, 0), local(1, 9, 0))]
    fn failed_at_the_last_time_its_routine_ran(#[case] routine: u64, #[case] now: Phone, #[case] expected: i64) {
        assert_eq!(of(&run(31, routine, "failed"), &now), expected);
        assert_eq!(of(&run(31, routine, "missed"), &now), expected);
    }

    #[rstest]
    #[case::daily_at_its_hour(30, phone(0, 15, 0), local(0, 3, 0))]
    #[case::weekdays_at_its_hour(35, phone(1, 15, 0), local(1, 9, 0))]
    #[case::weekdays_now_before_it(35, phone(1, 8, 0), local(1, 8, 0))]
    #[case::weekdays_on_a_saturday(35, phone(-1, 12, 0), local(-1, 9, 0))]
    #[case::monday_on_a_wednesday(36, phone(3, 12, 0), local(3, 9, 0))]
    fn started_today_at_its_clock_whatever_the_day(#[case] routine: u64, #[case] now: Phone, #[case] expected: i64) {
        assert_eq!(of(&run(37, routine, "removed"), &now), expected);
    }

    #[test]
    fn without_its_routine_counts_its_minutes() {
        let orphan = Planned { minutes: -90, ..run(38, 99, "failed") };
        assert_eq!(of(&orphan, &phone(0, 15, 0)), local(0, 13, 30));
    }
}

#[test]
fn a_one_off_entry_counts_its_minutes() {
    let planned = Planned { id: 32, minutes: 180, ..Planned::default() };
    assert_eq!(at(&planned, std::slice::from_ref(&planned), &phone(0, 15, 0)), local(0, 18, 0));
}
