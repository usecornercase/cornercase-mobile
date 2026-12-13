use cornercase_core::cli::queue::add::QueueAdd;
use cornercase_core::cli::queue::{self, Scheduled, Shown};
use cornercase_core::transport;
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::{ask, connected};
use crate::state::AppState;

#[tauri::command]
#[specta::specta]
#[expect(clippy::needless_pass_by_value, reason = "tauri hands a command its arguments by value")]
pub(crate) fn scheduled(state: State<'_, AppState>) -> Option<Vec<Scheduled>> {
    latest(&state)
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn queue_run(state: State<'_, AppState>, id: u64) -> Result<(), CommandError> {
    ask(&state, queue::run_args(id), None).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn queue_pause(state: State<'_, AppState>, id: u64) -> Result<(), CommandError> {
    ask(&state, queue::pause_args(id), None).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn queue_resume(state: State<'_, AppState>, id: u64) -> Result<(), CommandError> {
    ask(&state, queue::resume_args(id), None).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn queue_add(state: State<'_, AppState>, form: QueueAdd) -> Result<(), CommandError> {
    ask(&state, form.argv(), None).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn queue_show(state: State<'_, AppState>, id: u64) -> Result<Shown, CommandError> {
    show(&state, id).await
}

pub(crate) fn latest(state: &AppState) -> Option<Vec<Scheduled>> {
    state.active().as_ref().and_then(|active| active.store().scheduled())
}

pub(crate) async fn show(state: &AppState, id: u64) -> Result<Shown, CommandError> {
    let transport = connected(state)?;
    transport::json(transport.as_ref(), queue::show_args(id)).await.map_err(|error| CommandError::reason(&error))
}

#[cfg(test)]
mod tests;
