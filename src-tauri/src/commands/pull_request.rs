use cornercase_core::cli::pull_request::{self, PullRead};
use cornercase_core::transport::json;
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::connected;
use crate::state::AppState;

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn pull_request(
    state: State<'_, AppState>,
    workspace: u64,
    boot: String,
) -> Result<PullRead, CommandError> {
    let transport = connected(&state)?;
    let argv = pull_request::args(workspace, &boot);
    json(transport.as_ref(), argv).await.map_err(|error| CommandError::reason(&error))
}

#[cfg(test)]
mod tests;
