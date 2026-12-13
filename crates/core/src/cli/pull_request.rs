use serde::{Deserialize, Serialize};

#[cfg(test)]
pub(crate) mod fixtures;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum PullState {
    #[default]
    Open,
    Draft,
    Merged,
    Closed,
    #[serde(other)]
    Other,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum PullChecks {
    #[default]
    Failing,
    Pending,
    Passing,
    #[serde(other)]
    Other,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum PullOutcome {
    Failed,
    Pending,
    Passed,
    Skipped,
    #[default]
    #[serde(other)]
    Other,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum PullProvider {
    Gitlab,
    #[default]
    #[serde(other)]
    Github,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct PullCheck {
    pub name: String,
    pub workflow: String,
    pub outcome: PullOutcome,
    pub url: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct PullRequest {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub number: u64,
    pub title: String,
    pub url: String,
    pub state: PullState,
    pub checks: Option<PullChecks>,
    pub failed: Vec<String>,
    pub conflicts: bool,
    pub base: Option<String>,
    pub provider: PullProvider,
    pub all_checks: Option<Vec<PullCheck>>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct PullRead {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub workspace: u64,
    pub branch: Option<String>,
    pub pull_request: Option<PullRequest>,
    pub reason: Option<String>,
}

pub fn args(workspace: u64, boot: &str) -> Vec<String> {
    ["pull-request", "--workspace", &workspace.to_string(), "--boot", boot, "--json"].map(str::to_owned).into()
}

#[cfg(test)]
mod tests;
