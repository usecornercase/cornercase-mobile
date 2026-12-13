use serde::Deserialize;

use super::dispatch::{self, Answer, json};
use super::world::World;
use crate::cli::pull_request::{PullRead, PullRequest};
use crate::cli::status::{Snapshot, Workspace};

#[derive(Deserialize)]
pub(super) struct Pulled {
    workspace: u64,
    pull_request: PullRequest,
}

pub(super) fn listed(session: &mut Snapshot, pulls: Vec<Pulled>) -> Vec<Pulled> {
    let workspaces = session.projects.iter_mut().flat_map(|project| project.workspaces.iter_mut());
    for workspace in workspaces {
        let pulled = pulls.iter().find(|pulled| pulled.workspace == workspace.id);
        workspace.pull_request = pulled.map(|pulled| PullRequest { all_checks: None, ..pulled.pull_request.clone() });
    }
    pulls
}

pub(super) fn answer(world: &World, argv: &[String]) -> Answer {
    let workspace = dispatch::number(argv, "--workspace").and_then(|id| world.workspace(id));
    let Some(workspace) = workspace else {
        let named = dispatch::valued(argv, "--workspace").unwrap_or_default();
        return Answer::failed(format!("Error: there is no workspace {named}; `cornercase status` lists them"));
    };
    let pulled = world.pulls.iter().find(|pulled| pulled.workspace == workspace.id);
    let pull_request = pulled.map(|pulled| pulled.pull_request.clone());
    let reason = pull_request.is_none().then(|| none(workspace));
    let read = PullRead { workspace: workspace.id, branch: workspace.branch.clone(), pull_request, reason };
    Answer::printed(json(&read))
}

fn none(workspace: &Workspace) -> String {
    workspace.branch.as_ref().map_or_else(
        || "this workspace is not on a branch".to_owned(),
        |branch| format!("no pull request for {branch}"),
    )
}

impl World {
    fn workspace(&self, id: u64) -> Option<&Workspace> {
        self.session.projects.iter().flat_map(|project| &project.workspaces).find(|workspace| workspace.id == id)
    }
}

#[cfg(test)]
mod tests;
