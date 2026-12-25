use tauri::Runtime;
use tauri::plugin::{Builder, TauriPlugin};

#[cfg(target_os = "android")]
mod android;
#[cfg(target_os = "ios")]
mod ios;
#[cfg(any(target_os = "ios", target_os = "android"))]
mod mobile;
#[cfg(not(any(target_os = "ios", target_os = "android")))]
mod other;

#[cfg(any(target_os = "ios", target_os = "android"))]
use mobile as platform;
#[cfg(not(any(target_os = "ios", target_os = "android")))]
use other as platform;

pub use platform::Voice;

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    platform::managing(Builder::new("voice")).build()
}

#[cfg(test)]
mod tests;
