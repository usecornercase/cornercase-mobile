use serde::{Deserialize, Serialize};

#[cfg(test)]
pub(crate) mod fixtures;

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct ContextCategory {
    pub name: String,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub tokens: u64,
    pub kind: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct ContextFile {
    pub path: String,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub tokens: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct ContextServer {
    pub name: String,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub tools: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub loaded: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub tokens: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct ContextBreakdown {
    pub conversation: Option<String>,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub total_tokens: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub max_tokens: u64,
    pub percent: u16,
    pub categories: Vec<ContextCategory>,
    pub memory_files: Vec<ContextFile>,
    pub mcp_servers: Vec<ContextServer>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct ContextUse {
    pub title: Option<String>,
    pub model: Option<String>,
    pub percent: Option<u16>,
    pub compacted: bool,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub age: Option<u64>,
    pub breakdown: Option<ContextBreakdown>,
    pub notice: Option<String>,
    pub error: Option<String>,
}

pub fn args(pane: u64, boot: &str, cached: bool) -> Vec<String> {
    let pane = pane.to_string();
    let asked = ["context", "--pane", &pane, "--boot", boot];
    let cache: &[&str] = if cached { &["--cached"] } else { &[] };
    asked.iter().chain(cache).chain(&["--json"]).map(|arg| (*arg).to_owned()).collect()
}

#[cfg(test)]
mod tests;
