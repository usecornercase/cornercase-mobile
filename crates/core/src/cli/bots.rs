use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const LAST: usize = 200;

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Bot {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub state: String,
    #[serde(default)]
    pub unread: u32,
    #[serde(default)]
    pub last: Option<BotLast>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct BotLast {
    pub kind: String,
    pub text: String,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub at: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct BotLine {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub id: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub at: i64,
    pub kind: String,
    #[serde(default)]
    pub text: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct BotHistory {
    pub lines: Vec<BotLine>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct BotSaid {
    pub line: BotLine,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum BotPage {
    Last,
    After {
        #[cfg_attr(feature = "specta", specta(type = u32))]
        id: u64,
    },
}

pub fn listed(app: &Value) -> Vec<Bot> {
    let Some(bots) = app.get("bots").and_then(Value::as_array) else {
        return Vec::new();
    };
    bots.iter().filter(|bot| bot.is_object()).filter_map(|bot| Bot::deserialize(bot).ok()).collect()
}

pub fn history_args(bot: &str, page: &BotPage) -> Vec<String> {
    let (flag, value) = match page {
        BotPage::Last => ("--last", LAST.to_string()),
        BotPage::After { id } => ("--after", id.to_string()),
    };
    ["bot", "history", bot, "--json", flag, &value].map(str::to_owned).into()
}

pub fn say_args(bot: &str) -> Vec<String> {
    ["bot", "say", bot, "--json", "-"].map(str::to_owned).into()
}

pub fn stop_args(bot: &str) -> Vec<String> {
    ["bot", "stop", bot].map(str::to_owned).into()
}

pub fn seen_args(bot: &str) -> Vec<String> {
    ["bot", "seen", bot].map(str::to_owned).into()
}

#[cfg(test)]
pub(crate) mod fixtures;
#[cfg(test)]
mod tests;
