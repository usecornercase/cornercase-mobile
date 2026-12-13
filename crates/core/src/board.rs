use serde::Serialize;

use self::tree::Node;
use crate::cli::pull_request::PullRequest;
use crate::cli::status::{Pane, Project, Snapshot, Tab, Workspace};

#[cfg(test)]
pub(crate) mod fixtures;
mod tree;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AgentRow {
    pub boot: String,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub project: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub workspace: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub tab: u64,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub pane: u64,
    pub project_name: String,
    pub workspace_name: String,
    pub tab_name: String,
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub workspace_count: usize,
    pub agent: String,
    pub conversation: Option<String>,
    pub title: Option<String>,
    pub status: Option<String>,
    pub since: Option<String>,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub parent: Option<u64>,
    pub depth: u32,
    pub role: Option<String>,
    pub rank_status: Option<String>,
    pub pull_request: Option<PullRequest>,
    pub context: Option<u16>,
    pub compacted: bool,
}

pub(crate) fn agents(snapshot: &Snapshot) -> Vec<AgentRow> {
    let listed: Vec<Place> = places(snapshot).filter(|place| place.pane.agent.is_some()).collect();
    let panes: Vec<&Pane> = listed.iter().map(|place| place.pane).collect();
    tree::order(&panes).iter().filter_map(|node| listed[node.at].row(node)).collect()
}

fn agent_title(title: Option<&str>) -> Option<String> {
    let title = title?.trim_start_matches(|c: char| !c.is_alphanumeric()).trim();
    (!title.is_empty()).then(|| title.to_owned())
}

fn rank(status: Option<&str>) -> u8 {
    match status {
        Some("waiting") => 5,
        Some("failed") => 4,
        Some("done") => 3,
        Some("pending") => 2,
        Some("working" | "shell") => 1,
        _ => 0,
    }
}

pub(crate) struct Place<'a> {
    boot: &'a str,
    pub(crate) project: &'a Project,
    pub(crate) workspace: &'a Workspace,
    pub(crate) tab: &'a Tab,
    pub(crate) pane: &'a Pane,
}

impl Place<'_> {
    fn row(&self, node: &Node) -> Option<AgentRow> {
        let agent = self.pane.agent.clone()?;
        let status = self.pane.status.clone();
        Some(AgentRow {
            boot: self.boot.to_owned(),
            project: self.project.id,
            workspace: self.workspace.id,
            tab: self.tab.id,
            pane: self.pane.id,
            project_name: shown(&self.project.name, self.project.custom_name.as_deref()),
            workspace_name: shown(&self.workspace.name, self.workspace.custom_name.as_deref()),
            tab_name: shown(&self.tab.name, self.tab.custom_name.as_deref()),
            workspace_count: self.project.workspaces.len(),
            agent,
            conversation: self.pane.conversation.clone(),
            title: agent_title(self.pane.title.as_deref()),
            since: self.pane.since.clone(),
            status,
            parent: node.parent,
            depth: node.depth,
            role: self.pane.role.clone(),
            rank_status: node.rank.status.map(str::to_owned),
            pull_request: self.workspace.pull_request.clone(),
            context: self.pane.context,
            compacted: self.pane.compacted,
        })
    }
}

pub(crate) fn shown(name: &str, custom_name: Option<&str>) -> String {
    custom_name.unwrap_or(name).to_owned()
}

pub(crate) fn places(snapshot: &Snapshot) -> impl Iterator<Item = Place<'_>> {
    let boot = snapshot.boot.as_str();
    snapshot
        .projects
        .iter()
        .flat_map(|project| project.workspaces.iter().map(move |workspace| (project, workspace)))
        .flat_map(|(project, workspace)| workspace.tabs.iter().map(move |tab| (project, workspace, tab)))
        .flat_map(move |(project, workspace, tab)| {
            tab.panes.iter().map(move |pane| Place { boot, project, workspace, tab, pane })
        })
}

#[cfg(test)]
mod tests;
