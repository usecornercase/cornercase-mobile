use cornercase_core::cli::context::{self, ContextUse};
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::partial;
use crate::state::AppState;

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn context_use(
    state: State<'_, AppState>,
    pane: u64,
    boot: String,
    cached: bool,
) -> Result<ContextUse, CommandError> {
    read(&state, pane, &boot, cached).await
}

pub(crate) async fn read(state: &AppState, pane: u64, boot: &str, cached: bool) -> Result<ContextUse, CommandError> {
    partial(state, context::args(pane, boot, cached)).await
}

#[cfg(test)]
mod tests;
