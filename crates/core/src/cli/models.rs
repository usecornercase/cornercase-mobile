use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::cli::start::words;
use crate::error::Error;
use crate::transport::json_error;

#[cfg(test)]
pub(crate) mod fixtures;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AgentModels {
    pub agent: String,
    pub models: Vec<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Listed {
    agent: String,
    models: Option<Vec<String>>,
}

pub fn argv(agent: &str) -> Vec<String> {
    words(&["config", "models", "--json", "--", agent.trim()])
}

pub fn listed(text: &str) -> Result<AgentModels, Error> {
    let listed: Listed = serde_json::from_str(text).map_err(|error| json_error(&error))?;
    Ok(AgentModels { agent: listed.agent, models: unique(listed.models.unwrap_or_default()) })
}

fn unique(models: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    models
        .into_iter()
        .map(|model| model.trim().to_owned())
        .filter(|model| !model.is_empty() && seen.insert(model.clone()))
        .collect()
}

#[cfg(test)]
mod tests;
