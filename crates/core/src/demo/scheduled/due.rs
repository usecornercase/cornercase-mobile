use std::collections::HashMap;

use super::super::data::Planned;

const MINUTE: i64 = 60;
const DAY: i64 = 86_400;
const WEEKDAYS: [&str; 7] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const THURSDAY: i64 = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Days {
    Every,
    Weekdays,
    On(i64),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Repeat {
    days: Days,
    clock: i64,
}

pub(super) struct Phone {
    pub(super) now: i64,
    pub(super) offset: i64,
}

pub(super) fn parsed(repeat: &str) -> Option<Repeat> {
    let (days, clock) = repeat.split_once(' ')?;
    let (hour, minute) = clock.split_once(':')?;
    let clock = (hour.parse::<i64>().ok()? * 60 + minute.parse::<i64>().ok()?) * MINUTE;
    let days = match days {
        "day" => Days::Every,
        "weekday" => Days::Weekdays,
        named => Days::On(i64::try_from(WEEKDAYS.iter().position(|day| *day == named)?).ok()?),
    };
    Some(Repeat { days, clock })
}

pub(super) fn at(entry: &Planned, planned: &[Planned], phone: &Phone) -> i64 {
    let repeats: HashMap<u64, Repeat> =
        planned.iter().filter_map(|one| Some((one.id, parsed(one.repeat.as_deref()?)?))).collect();
    if let Some(repeat) = repeats.get(&entry.id) {
        return repeat.next(phone);
    }
    match entry.routine.and_then(|routine| repeats.get(&routine)) {
        Some(repeat) if matches!(entry.state.as_str(), "failed" | "missed") => repeat.last(phone),
        Some(repeat) => repeat.today(phone),
        None => phone.now + entry.minutes * MINUTE,
    }
}

impl Repeat {
    fn takes(self, day: i64) -> bool {
        let weekday = (day + THURSDAY).rem_euclid(7);
        match self.days {
            Days::Every => true,
            Days::Weekdays => weekday < 5,
            Days::On(on) => weekday == on,
        }
    }

    pub(super) fn next(self, phone: &Phone) -> i64 {
        let local = phone.now + phone.offset;
        let today = local.div_euclid(DAY);
        let day = (0..=7)
            .map(|ahead| today + ahead)
            .find(|day| self.takes(*day) && day * DAY + self.clock > local)
            .expect("a week holds a day of every repeat");
        day * DAY + self.clock - phone.offset
    }

    fn last(self, phone: &Phone) -> i64 {
        let local = phone.now + phone.offset;
        let today = local.div_euclid(DAY);
        let day = (0..=7)
            .map(|back| today - back)
            .find(|day| self.takes(*day) && day * DAY + self.clock <= local)
            .expect("a week holds a day of every repeat");
        day * DAY + self.clock - phone.offset
    }

    fn today(self, phone: &Phone) -> i64 {
        let local = phone.now + phone.offset;
        (local.div_euclid(DAY) * DAY + self.clock).min(local) - phone.offset
    }
}

#[cfg(test)]
mod tests;
