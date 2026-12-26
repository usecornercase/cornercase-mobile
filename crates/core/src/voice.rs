use std::cmp::min;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use thiserror::Error;

const PAUSE: Duration = Duration::from_secs(1);

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum VoiceError {
    #[error("cannot listen: {0}")]
    Phone(String),
    #[error(
        "Cornercase may not listen: allow it the microphone, and on an iPhone speech recognition, in the phone's settings"
    )]
    Denied,
    #[error(
        "this iPhone cannot transcribe its language offline yet: turn on Dictation in Settings › General › Keyboard, with that language, and try again in a while"
    )]
    NoModel,
    #[error("the phone is getting its offline speech model: try again in a while")]
    Downloading,
    #[error("this phone cannot transcribe its language offline: use the keyboard's microphone")]
    Unsupported,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Answer {
    Listening,
    Asked,
    Denied,
    NoModel,
    Downloading,
    Unsupported,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub enum VoiceStart {
    Listening,
    Asked,
    Cancelled,
}

impl Answer {
    pub fn started(self) -> Result<VoiceStart, VoiceError> {
        match self {
            Self::Listening => Ok(VoiceStart::Listening),
            Self::Asked => Ok(VoiceStart::Asked),
            Self::Cancelled => Ok(VoiceStart::Cancelled),
            Self::Denied => Err(VoiceError::Denied),
            Self::NoModel => Err(VoiceError::NoModel),
            Self::Downloading => Err(VoiceError::Downloading),
            Self::Unsupported => Err(VoiceError::Unsupported),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Told {
    Heard(Heard),
    Over,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Heard {
    pub text: String,
    pub piece: u32,
    pub ended: bool,
}

#[derive(Debug, Default)]
pub struct Spoken {
    settled: Vec<String>,
    latest: Option<(Heard, Instant)>,
}

impl Spoken {
    pub fn hear(&mut self, heard: Heard, at: Instant) {
        if heard.text.trim().is_empty() {
            return;
        }
        if let Some((latest, before)) = self.latest.take()
            && starts_over(&latest, &heard, at.duration_since(before))
        {
            self.settled.push(latest.text);
        }
        self.latest = Some((heard, at));
    }

    pub fn text(&self) -> String {
        let latest = self.latest.iter().map(|(heard, _)| heard.text.as_str());
        self.settled.iter().map(String::as_str).chain(latest).map(str::trim).fold(String::new(), joined)
    }
}

fn joined(said: String, next: &str) -> String {
    let spaced = said.chars().next_back().is_some_and(spaces) && next.chars().next().is_some_and(spaces);
    said + if spaced { " " } else { "" } + next
}

fn spaces(letter: char) -> bool {
    !matches!(letter, '\u{3000}'..='\u{30ff}' | '\u{3400}'..='\u{9fff}' | '\u{ff00}'..='\u{ff60}')
}

fn starts_over(latest: &Heard, heard: &Heard, after: Duration) -> bool {
    if latest.piece != heard.piece {
        return true;
    }
    let (before, now) = (letters(&latest.text), letters(&heard.text));
    let shrank = now.len() * 2 < before.len();
    let paused = latest.ended || after >= PAUSE;
    shrank || (paused && changes(&before, &now) > allowed(before.len(), latest.ended))
}

fn allowed(letters: usize, ended: bool) -> usize {
    if ended { min(letters.saturating_sub(4) / 2, letters / 3) } else { letters / 2 }
}

fn changes(before: &[char], now: &[char]) -> usize {
    let mut row: Vec<usize> = (0..=now.len()).collect();
    for (line, old) in before.iter().enumerate() {
        let mut corner = row[0];
        row[0] = line + 1;
        for (column, new) in now.iter().enumerate() {
            let kept = corner + usize::from(old != new);
            corner = row[column + 1];
            row[column + 1] = min(kept, min(corner, row[column]) + 1);
        }
    }
    row.into_iter().min().unwrap_or_default()
}

fn letters(text: &str) -> Vec<char> {
    text.chars().filter(|letter| letter.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

#[cfg(test)]
mod tests;
