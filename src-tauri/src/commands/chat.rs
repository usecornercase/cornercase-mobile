use cornercase_core::cli::messages::{self, Messages, Page};
use cornercase_core::cli::{keys, mark, send};
use cornercase_core::transport::{self, Stdin};
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::{ask, connected};
use crate::state::AppState;

pub(crate) mod attach;
pub(crate) mod question;

const ENTER: &str = "enter";

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn messages(
    state: State<'_, AppState>,
    pane: u64,
    boot: String,
    asked: Page,
) -> Result<Messages, CommandError> {
    read_messages(&state, pane, &boot, asked).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn send(
    state: State<'_, AppState>,
    pane: u64,
    boot: String,
    text: String,
    after_paste: Vec<u64>,
) -> Result<(), CommandError> {
    send_message(&state, pane, &boot, text, &after_paste).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn keys(
    state: State<'_, AppState>,
    pane: u64,
    boot: String,
    keys: Vec<String>,
) -> Result<(), CommandError> {
    let names: Vec<&str> = keys.iter().map(String::as_str).collect();
    press_key(&state, pane, &boot, &names).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn mark_seen(state: State<'_, AppState>, pane: u64, boot: String) -> Result<(), CommandError> {
    let marked = mark_pane_seen(&state, pane, &boot).await;
    if let Err(error) = &marked {
        eprintln!("cornercase-mobile: mark --pane {pane} --seen failed: {}", error.message);
    }
    marked
}

pub(crate) async fn read_messages(
    state: &AppState,
    pane: u64,
    boot: &str,
    asked: Page,
) -> Result<Messages, CommandError> {
    let transport = connected(state)?;
    let argv = messages::args(pane, boot, asked);
    transport::json(transport.as_ref(), argv).await.map_err(|error| CommandError::reason(&error))
}

pub(crate) async fn send_message(
    state: &AppState,
    pane: u64,
    boot: &str,
    text: String,
    after_paste: &[u64],
) -> Result<(), CommandError> {
    if text.is_empty() && !after_paste.is_empty() {
        return press_key(state, pane, boot, &[ENTER]).await;
    }
    ask(state, send::args(pane, boot, after_paste), Some(Stdin::Text(text))).await
}

pub(crate) async fn press_key(state: &AppState, pane: u64, boot: &str, names: &[&str]) -> Result<(), CommandError> {
    let args = keys::args(pane, boot, names).map_err(|error| CommandError::reason(&error))?;
    ask(state, args, None).await
}

pub(crate) async fn mark_pane_seen(state: &AppState, pane: u64, boot: &str) -> Result<(), CommandError> {
    ask(state, mark::seen_args(pane, boot), None).await
}

#[cfg(test)]
mod tests;
