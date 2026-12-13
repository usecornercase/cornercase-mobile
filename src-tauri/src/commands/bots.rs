use cornercase_core::cli::bots::{self, Bot, BotHistory, BotLine, BotPage, BotSaid};
use cornercase_core::machines::MachineId;
use cornercase_core::transport::{self, Stdin};
use tauri::State;

use crate::commands::error::CommandError;
use crate::commands::reach::{ask, asked, connected, json};
use crate::state::AppState;

#[tauri::command]
#[specta::specta]
#[expect(clippy::needless_pass_by_value, reason = "tauri hands a command its arguments by value")]
pub(crate) fn bots(state: State<'_, AppState>, machine: u64) -> Option<Vec<Bot>> {
    latest_bots(&state, MachineId(machine))
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn bot_history(
    state: State<'_, AppState>,
    bot: String,
    page: BotPage,
) -> Result<BotHistory, CommandError> {
    read_history(&state, &bot, page).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn bot_say(state: State<'_, AppState>, bot: String, text: String) -> Result<BotLine, CommandError> {
    say(&state, &bot, text).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn bot_stop(state: State<'_, AppState>, bot: String) -> Result<(), CommandError> {
    stop(&state, &bot).await
}

#[tauri::command(async)]
#[specta::specta]
pub(crate) async fn bot_seen(state: State<'_, AppState>, bot: String) -> Result<(), CommandError> {
    see(&state, &bot).await
}

pub(crate) fn latest_bots(state: &AppState, machine: MachineId) -> Option<Vec<Bot>> {
    state.active().as_ref().filter(|active| active.machine() == machine).and_then(|active| active.store().bots())
}

pub(crate) async fn read_history(state: &AppState, bot: &str, page: BotPage) -> Result<BotHistory, CommandError> {
    let transport = connected(state)?;
    let argv = bots::history_args(bot, &page);
    transport::json(transport.as_ref(), argv).await.map_err(|error| CommandError::reason(&error))
}

pub(crate) async fn say(state: &AppState, bot: &str, text: String) -> Result<BotLine, CommandError> {
    let output = asked(state, bots::say_args(bot), Some(Stdin::Text(text))).await?;
    json::<BotSaid>(&output).map(|said| said.line)
}

pub(crate) async fn stop(state: &AppState, bot: &str) -> Result<(), CommandError> {
    ask(state, bots::stop_args(bot), None).await
}

pub(crate) async fn see(state: &AppState, bot: &str) -> Result<(), CommandError> {
    ask(state, bots::seen_args(bot), None).await
}

#[cfg(test)]
mod tests;
