use cornercase_core::cli::usage::{self, Answer, Usage};
use cornercase_core::transport::partial_json;
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::connected;
use crate::state::AppState;

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn usage(state: State<'_, AppState>, every: bool, cached: bool) -> Result<Usage, CommandError> {
    read(&state, every, cached).await
}

pub(crate) async fn read(state: &AppState, every: bool, cached: bool) -> Result<Usage, CommandError> {
    let transport = connected(state)?;
    let answer: Answer = partial_json(transport.as_ref(), usage::argv(every, cached))
        .await
        .map_err(|error| CommandError::reason(&error))?;
    Ok(answer.shown())
}

#[cfg(test)]
mod tests;
