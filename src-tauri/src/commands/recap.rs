use cornercase_core::cli::recap::{self, Answer, Range, Recap};
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::partial;
use crate::state::AppState;

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn recap(state: State<'_, AppState>, range: Range, fresh: bool) -> Result<Recap, CommandError> {
    read(&state, range, fresh).await
}

pub(crate) async fn read(state: &AppState, range: Range, fresh: bool) -> Result<Recap, CommandError> {
    let answer: Answer = partial(state, recap::argv(range, fresh)).await?;
    Ok(answer.shown())
}

#[cfg(test)]
mod tests;
