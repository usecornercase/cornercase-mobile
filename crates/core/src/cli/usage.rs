use serde::{Deserialize, Serialize};

use crate::cli::start::words;

#[cfg(test)]
pub(crate) mod fixtures;
mod merge;

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct Limit {
    pub label: String,
    pub percent: u16,
    pub resets_at: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AccountUsage {
    pub agent: String,
    pub title: String,
    pub account: String,
    pub label: String,
    pub active: bool,
    pub plan: Option<String>,
    pub limits: Vec<Limit>,
    pub loading: bool,
    pub read_at: Option<String>,
    pub extra: Option<String>,
    pub notice: Option<String>,
    pub error: Option<String>,
    pub also_on: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct MachineUsage {
    pub name: String,
    pub state: String,
    pub seen: Option<String>,
    pub read_at: Option<String>,
    pub error: Option<String>,
    pub accounts: Vec<AccountUsage>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Usage {
    pub accounts: Vec<AccountUsage>,
    pub machines: Vec<MachineUsage>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Answer {
    agents: Vec<Row>,
    machines: Vec<Linked>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Row {
    agent: String,
    title: String,
    loading: bool,
    read_at: Option<String>,
    plan: Option<String>,
    limits: Vec<Limit>,
    extra: Option<String>,
    notice: Option<String>,
    error: Option<String>,
    account: Option<String>,
    label: Option<String>,
    active: bool,
    identity: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Linked {
    name: String,
    state: String,
    seen: Option<String>,
    read_at: Option<String>,
    error: Option<String>,
    agents: Vec<Row>,
}

pub fn argv(every: bool, cached: bool) -> Vec<String> {
    let mut argv = words(&["usage"]);
    if every {
        argv.extend(words(&["--machine", "all"]));
    }
    if cached {
        argv.push("--cached".to_owned());
    }
    argv.push("--json".to_owned());
    argv
}

impl Answer {
    pub fn shown(self) -> Usage {
        merge::shown(self.agents, self.machines)
    }
}

impl From<Row> for AccountUsage {
    fn from(row: Row) -> Self {
        let account = row.account.unwrap_or_default();
        let label = row.label.unwrap_or_else(|| account.clone());
        Self {
            agent: row.agent,
            title: row.title,
            account,
            label,
            active: row.active,
            plan: row.plan,
            limits: row.limits,
            loading: row.loading,
            read_at: row.read_at,
            extra: row.extra,
            notice: row.notice,
            error: row.error,
            also_on: Vec::new(),
        }
    }
}

impl Linked {
    fn head(&self) -> MachineUsage {
        MachineUsage {
            name: self.name.clone(),
            state: self.state.clone(),
            seen: self.seen.clone(),
            read_at: self.read_at.clone(),
            error: self.error.clone(),
            accounts: Vec::new(),
        }
    }
}

#[cfg(test)]
mod tests;
