use super::dispatch::{Answer, flagged, json, number};
use crate::cli::flows::Flows;
use crate::cli::issues::{Lists, Sources};

pub(super) fn answer(argv: &[String], shown: Option<u64>) -> Answer {
    let word = |at: usize| argv.get(at).map(String::as_str);
    match (word(0), word(1), number(argv, "--project")) {
        (Some("issue"), Some("list"), _) if flagged(argv, "--all-projects") => every_project(shown),
        (Some("issue"), Some("sources"), Some(project)) => {
            Answer::printed(json(&Sources { project, ..Sources::default() }))
        }
        (Some("issue"), Some("list"), Some(project)) => Answer::printed(json(&Lists { project, ..Lists::default() })),
        (Some("flow"), Some("list"), Some(_)) => Answer::printed(json(&Flows::default())),
        _ => Answer::unknown(argv),
    }
}

fn every_project(shown: Option<u64>) -> Answer {
    match shown {
        Some(project) => Answer::printed(json(&Lists { project, ..Lists::default() })),
        None => Answer::failed("error: no project is open".into()),
    }
}

#[cfg(test)]
mod tests;
