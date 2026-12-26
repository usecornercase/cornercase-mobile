use tauri::Runtime;
use tauri::plugin::mobile::PluginInvokeError;
use tauri::plugin::{PluginApi, PluginHandle};

const IDENTIFIER: &str = "dev.usecornercase.voice";
const CLASS: &str = "VoicePlugin";

pub(crate) fn registered<R: Runtime>(api: &PluginApi<R, ()>) -> Result<PluginHandle<R>, PluginInvokeError> {
    api.register_android_plugin(IDENTIFIER, CLASS)
}
