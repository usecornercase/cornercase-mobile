use serde::Deserialize;

use crate::cli::start::{AccountPick, Place, account_args, optional, other_branch, words};

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum When {
    At { at: String },
    Free,
    Every { every: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct QueueAdd {
    pub when: When,
    pub place: Place,
    pub agent: String,
    pub flow: String,
    pub prompt: String,
    pub key: String,
    pub source: String,
    pub issue_branch: String,
    pub accounts: Vec<AccountPick>,
    pub boot: Option<String>,
}

impl QueueAdd {
    pub fn argv(&self) -> Vec<String> {
        let mut argv = words(&["queue", "add"]);
        argv.extend(self.when.args());
        argv.extend(optional("--agent", &self.agent));
        argv.extend(optional("--flow", &self.flow));
        argv.extend(self.place.target());
        argv.extend(self.issue_args());
        argv.extend(optional("--worktree", other_branch(self.place.branch(), &self.issue_branch)));
        argv.extend(optional("--prompt", &self.prompt));
        argv.extend(account_args(&self.accounts));
        argv.extend(self.boot_args());
        argv
    }

    fn issue_args(&self) -> Vec<String> {
        if self.key.trim().is_empty() {
            return Vec::new();
        }
        let mut argv = vec![format!("--issue={}", self.key.trim())];
        argv.extend(optional("--source", &self.source));
        argv
    }

    fn boot_args(&self) -> Vec<String> {
        self.boot.as_deref().map_or_else(Vec::new, |boot| words(&["--boot", boot.trim()]))
    }
}

impl When {
    fn args(&self) -> Vec<String> {
        match self {
            Self::At { at } => vec![format!("--at={}", at.trim())],
            Self::Free => words(&["--when", "free"]),
            Self::Every { every } => vec![format!("--every={}", every.trim())],
        }
    }
}

#[cfg(test)]
mod tests;
