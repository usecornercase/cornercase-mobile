use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct Messages {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub pane: u64,
    pub agent: String,
    pub conversation: Option<String>,
    pub messages: Vec<Message>,
    pub more_before: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct Message {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub id: u64,
    pub role: Role,
    pub text: String,
    pub written: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Role {
    User,
    #[default]
    Assistant,
    #[serde(other)]
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Page {
    Last,
    Before {
        #[cfg_attr(feature = "specta", specta(type = u32))]
        id: u64,
    },
    After {
        #[cfg_attr(feature = "specta", specta(type = u32))]
        id: u64,
    },
}

const PAGE: u32 = 20;

pub fn args(pane: u64, boot: &str, asked: Page) -> Vec<String> {
    let mut args: Vec<String> =
        ["read", "--messages", "--pane", &pane.to_string(), "--boot", boot].map(str::to_owned).into();
    match asked {
        Page::Last => {}
        Page::Before { id } => args.extend(["--before".to_owned(), id.to_string()]),
        Page::After { id } => args.extend(["--after".to_owned(), id.to_string()]),
    }
    args.extend(["--last".to_owned(), PAGE.to_string(), "--json".to_owned()]);
    args
}

#[cfg(test)]
pub(crate) mod fixtures;
#[cfg(test)]
mod tests;
