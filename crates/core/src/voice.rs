use serde::{Deserialize, Serialize};

use thiserror::Error;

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
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub enum VoiceStart {
    Listening,
    Asked,
}

impl Answer {
    pub fn started(self) -> Result<VoiceStart, VoiceError> {
        match self {
            Self::Listening => Ok(VoiceStart::Listening),
            Self::Asked => Ok(VoiceStart::Asked),
            Self::Denied => Err(VoiceError::Denied),
            Self::NoModel => Err(VoiceError::NoModel),
            Self::Downloading => Err(VoiceError::Downloading),
            Self::Unsupported => Err(VoiceError::Unsupported),
        }
    }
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
    latest: Option<Heard>,
}

impl Spoken {
    pub fn hear(&mut self, heard: Heard) {
        if heard.text.trim().is_empty() {
            return;
        }
        if let Some(latest) = self.latest.take()
            && starts_over(&latest, &heard)
        {
            self.settled.push(latest.text);
        }
        self.latest = Some(heard);
    }

    pub fn text(&self) -> String {
        let latest = self.latest.iter().map(|heard| heard.text.as_str());
        self.settled.iter().map(String::as_str).chain(latest).map(str::trim).collect::<Vec<_>>().join(" ")
    }
}

fn starts_over(latest: &Heard, heard: &Heard) -> bool {
    if latest.piece != heard.piece {
        return true;
    }
    let (before, now) = (words(&latest.text), words(&heard.text));
    let shrank = if latest.ended { now.len() < before.len() } else { now.len() * 2 < before.len() };
    shrank || (latest.ended && now.first() != before.first())
}

fn words(text: &str) -> Vec<String> {
    text.split_whitespace()
        .map(|word| word.trim_matches(|letter: char| !letter.is_alphanumeric()).to_lowercase())
        .collect()
}

#[cfg(test)]
mod tests;
