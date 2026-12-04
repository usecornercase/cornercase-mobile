use cornercase_core::cli::close::{self, AgentClosing};
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::{asked, json};
use crate::state::AppState;

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn close_agent_check(
    state: State<'_, AppState>,
    pane: u64,
    boot: String,
) -> Result<AgentClosing, CommandError> {
    closing(&state, close::check_args(pane, &boot)).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn close_agent(
    state: State<'_, AppState>,
    pane: u64,
    boot: String,
    tabs: Vec<u64>,
    stops: Vec<u64>,
) -> Result<AgentClosing, CommandError> {
    closing(&state, close::close_args(pane, &boot, &tabs, &stops)).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn agents_reopen(
    state: State<'_, AppState>,
    workspace: u64,
    boot: String,
) -> Result<(), CommandError> {
    asked(&state, close::reopen_args(workspace, &boot), None).await?;
    Ok(())
}

pub(crate) async fn closing(state: &AppState, argv: Vec<String>) -> Result<AgentClosing, CommandError> {
    let output = asked(state, argv, None).await?;
    json(&output)
}

#[cfg(test)]
mod tests;
