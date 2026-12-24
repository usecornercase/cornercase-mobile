use cornercase_core::cli::todo::{self, TodoItem};
use cornercase_core::machines::MachineId;
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::ask;
use crate::state::AppState;

#[tauri::command]
#[specta::specta]
#[expect(clippy::needless_pass_by_value, reason = "tauri hands a command its arguments by value")]
pub(crate) fn todos(state: State<'_, AppState>, machine: u64) -> Option<Vec<TodoItem>> {
    latest_todos(&state, MachineId(machine))
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn todo_add(state: State<'_, AppState>, text: String) -> Result<(), CommandError> {
    add_todo(&state, &text).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn todo_check(state: State<'_, AppState>, id: u64, done: bool) -> Result<(), CommandError> {
    check_todo(&state, id, done).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn todo_edit(state: State<'_, AppState>, id: u64, text: String) -> Result<(), CommandError> {
    edit_todo(&state, id, &text).await
}

pub(crate) fn latest_todos(state: &AppState, machine: MachineId) -> Option<Vec<TodoItem>> {
    state.active().as_ref().filter(|active| active.machine() == machine).and_then(|active| active.store().todos())
}

pub(crate) async fn add_todo(state: &AppState, text: &str) -> Result<(), CommandError> {
    ask(state, todo::add_args(text), None).await
}

pub(crate) async fn check_todo(state: &AppState, id: u64, done: bool) -> Result<(), CommandError> {
    ask(state, todo::check_args(id, done), None).await
}

pub(crate) async fn edit_todo(state: &AppState, id: u64, text: &str) -> Result<(), CommandError> {
    ask(state, todo::edit_args(id, text), None).await
}

#[cfg(test)]
mod tests;
