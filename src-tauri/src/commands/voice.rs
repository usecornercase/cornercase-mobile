use cornercase_core::voice::VoiceStart;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_voice::Voice;

use crate::commands::error::CommandError;

#[tauri::command]
#[specta::specta]
pub(crate) async fn voice_offered<R: Runtime>(app: AppHandle<R>) -> Result<bool, CommandError> {
    Ok(app.state::<Voice<R>>().offered().await?)
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn voice_start<R: Runtime>(app: AppHandle<R>) -> Result<VoiceStart, CommandError> {
    Ok(app.state::<Voice<R>>().start().await?)
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn voice_stop<R: Runtime>(app: AppHandle<R>) -> Result<String, CommandError> {
    Ok(app.state::<Voice<R>>().stop().await?)
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn voice_cancel<R: Runtime>(app: AppHandle<R>) -> Result<(), CommandError> {
    Ok(app.state::<Voice<R>>().cancel().await?)
}
