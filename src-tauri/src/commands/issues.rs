use cornercase_core::cli::issues::{self, ListFilter, Lists, ReadIssue, Sources};
use cornercase_core::transport::{self, partial_json};
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::connected;
use crate::state::AppState;

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn issue_sources(
    state: State<'_, AppState>,
    project: u64,
    boot: String,
) -> Result<Sources, CommandError> {
    let transport = connected(&state)?;
    transport::json(transport.as_ref(), issues::sources_args(project, &boot))
        .await
        .map_err(|error| CommandError::reason(&error))
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn issue_list(
    state: State<'_, AppState>,
    boot: String,
    filter: ListFilter,
) -> Result<Lists, CommandError> {
    listed(&state, issues::list_args(&boot, &filter)).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn issue_page(
    state: State<'_, AppState>,
    project: u64,
    boot: String,
    filter: ListFilter,
    after: String,
) -> Result<Lists, CommandError> {
    listed(&state, issues::page_args(project, &boot, &filter, &after)).await
}

async fn listed(state: &AppState, argv: Vec<String>) -> Result<Lists, CommandError> {
    let transport = connected(state)?;
    partial_json(transport.as_ref(), argv).await.map_err(|error| CommandError::reason(&error))
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn issue_read(
    state: State<'_, AppState>,
    project: u64,
    boot: String,
    source: String,
    key: String,
) -> Result<ReadIssue, CommandError> {
    let transport = connected(&state)?;
    let argv = issues::read_args(project, &boot, &source, &key);
    transport::json(transport.as_ref(), argv).await.map_err(|error| CommandError::reason(&error))
}

#[cfg(test)]
mod tests;
