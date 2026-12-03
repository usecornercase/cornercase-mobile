use serde::Deserialize;

use crate::transport::{self, Transport};

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(default)]
pub(crate) struct Pending {
    pub(crate) questions: Vec<PendingQuestion>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(default)]
pub(crate) struct PendingQuestion {
    pub(crate) header: Option<String>,
    pub(crate) question: String,
    pub(crate) multi_select: bool,
    pub(crate) options: Vec<PendingOption>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(default)]
pub(crate) struct PendingOption {
    pub(crate) number: u8,
    pub(crate) label: String,
    pub(crate) description: Option<String>,
}

pub(crate) fn args(pane: u64) -> Vec<String> {
    ["read", "--pending", "--pane", &pane.to_string(), "--json"].map(str::to_owned).into()
}

pub(crate) async fn read(transport: &dyn Transport, pane: u64) -> Option<Pending> {
    transport::json::<Option<Pending>>(transport, args(pane)).await.ok().flatten()
}

#[cfg(test)]
pub(crate) mod fixtures;
#[cfg(test)]
mod tests;
