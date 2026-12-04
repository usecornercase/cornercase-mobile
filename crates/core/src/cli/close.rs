use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct PaneRef {
    pub agent: Option<String>,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub pane: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub project: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub tab: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub workspace: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct AgentClosing {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub pane: u64,
    pub agent: String,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub project: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub workspace: u64,
    #[cfg_attr(feature = "specta", specta(type = Vec<u32>))]
    pub tabs: Vec<u64>,
    pub stops: Vec<PaneRef>,
    pub keeps: Vec<PaneRef>,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub run: Option<u64>,
    pub closed: bool,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub closed_agents: u64,
    pub warning: Option<String>,
}

pub fn check_args(pane: u64, boot: &str) -> Vec<String> {
    let mut argv = agent_head(pane, boot);
    argv.extend(["--check", "--json"].map(str::to_owned));
    argv
}

pub fn close_args(pane: u64, boot: &str, tabs: &[u64], stops: &[u64]) -> Vec<String> {
    let mut argv = agent_head(pane, boot);
    argv.push("--keep".to_owned());
    push_ids(&mut argv, "--tabs", tabs);
    push_ids(&mut argv, "--stops", stops);
    argv.push("--json".to_owned());
    argv
}

pub fn reopen_args(workspace: u64, boot: &str) -> Vec<String> {
    let workspace = workspace.to_string();
    ["agents", "reopen", "--workspace", &workspace, "--boot", boot, "--json"].map(str::to_owned).to_vec()
}

fn agent_head(pane: u64, boot: &str) -> Vec<String> {
    let pane = pane.to_string();
    ["close", "--agent", "--pane", &pane, "--boot", boot].map(str::to_owned).to_vec()
}

fn push_ids(argv: &mut Vec<String>, flag: &str, ids: &[u64]) {
    if ids.is_empty() {
        return;
    }
    let joined: Vec<String> = ids.iter().map(u64::to_string).collect();
    argv.extend([flag.to_owned(), joined.join(",")]);
}

#[cfg(test)]
mod tests;
