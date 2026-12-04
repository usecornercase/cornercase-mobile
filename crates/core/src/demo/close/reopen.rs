use serde_json::{Value, json};

use super::super::dispatch::{Answer, flagged, number, valued};
use super::super::world::World;
use crate::cli::status::Tab;

pub(in crate::demo) fn reopened(world: &mut World, argv: &[String]) -> Answer {
    let asked = flagged(argv, "--json") && valued(argv, "--boot") == Some(world.session.boot.as_str());
    let Some(workspace) = number(argv, "--workspace").filter(|_| asked) else { return Answer::unknown(argv) };
    world.reopen(workspace).map_or_else(Answer::failed, Answer::printed)
}

impl World {
    fn reopen(&mut self, workspace: u64) -> Result<String, String> {
        let none = || format!("Error: workspace {workspace} has no closed agents");
        let project =
            self.session.projects.iter_mut().find(|project| project.workspaces.iter().any(|w| w.id == workspace));
        let project = project.ok_or_else(none)?;
        let home = project.workspaces.iter_mut().find(|w| w.id == workspace).ok_or_else(none)?;
        let tabs = self.kept.remove(&workspace).ok_or_else(none)?;
        let answer = answered(project.id, workspace, &tabs);
        home.tabs.extend(tabs);
        self.revised();
        Ok(answer.to_string())
    }
}

fn answered(project: u64, workspace: u64, tabs: &[Tab]) -> Value {
    let panes = tabs.iter().flat_map(|tab| tab.panes.iter().map(move |pane| (tab.id, pane)));
    let panes: Vec<Value> = panes
        .filter(|(_, pane)| pane.agent.is_some())
        .map(|(tab, pane)| {
            json!({ "pane": pane.id, "tab": tab, "agent": pane.agent, "role": null, "status": pane.status, "resumes": true })
        })
        .collect();
    let tabs: Vec<u64> = tabs.iter().map(|tab| tab.id).collect();
    json!({ "project": project, "workspace": workspace, "tabs": tabs, "panes": panes, "run": null })
}
