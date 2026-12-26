use std::sync::{Arc, Mutex, PoisonError};
use std::time::Instant;

use cornercase_core::error::Error;
use cornercase_core::voice::{Answer, Spoken, Told, VoiceError, VoiceStart};
use serde::de::{DeserializeOwned, IgnoredAny};
use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::plugin::{Builder, PluginHandle};
use tauri::{Manager, Runtime};

#[cfg(target_os = "android")]
use crate::android::registered;
#[cfg(target_os = "ios")]
use crate::ios::registered;

pub struct Voice<R: Runtime> {
    handle: PluginHandle<R>,
    spoken: Mutex<Arc<Mutex<Spoken>>>,
}

#[derive(Serialize)]
struct Start {
    channel: Channel,
}

#[derive(Deserialize)]
struct Offered {
    offered: bool,
}

#[derive(Deserialize)]
struct Answered {
    answer: Answer,
}

impl<R: Runtime> Voice<R> {
    pub async fn offered(&self) -> Result<bool, Error> {
        self.ask::<Offered>("offered", ()).await.map(|told| told.offered)
    }

    pub async fn start(&self, over: impl Fn() + Send + Sync + 'static) -> Result<VoiceStart, Error> {
        let spoken = Arc::new(Mutex::new(Spoken::default()));
        *self.spoken.lock().unwrap_or_else(PoisonError::into_inner) = Arc::clone(&spoken);
        let channel = Channel::new(move |body: InvokeResponseBody| {
            match body.deserialize()? {
                Told::Heard(heard) => spoken.lock().unwrap_or_else(PoisonError::into_inner).hear(heard, Instant::now()),
                Told::Over => over(),
            }
            Ok(())
        });
        self.ask::<Answered>("start", Start { channel }).await?.answer.started().map_err(Error::from)
    }

    pub async fn stop(&self) -> Result<String, Error> {
        let spoken = Arc::clone(&self.spoken.lock().unwrap_or_else(PoisonError::into_inner));
        self.ask::<Answered>("stop", ()).await?.answer.started()?;
        let text = spoken.lock().unwrap_or_else(PoisonError::into_inner).text();
        Ok(text)
    }

    pub async fn cancel(&self) -> Result<(), Error> {
        self.ask::<IgnoredAny>("cancel", ()).await.map(|_| ())
    }

    async fn ask<T: DeserializeOwned>(&self, command: &str, args: impl Serialize) -> Result<T, Error> {
        self.handle
            .run_mobile_plugin_async(command, args)
            .await
            .map_err(|error| VoiceError::Phone(error.to_string()).into())
    }
}

pub(crate) fn managing<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder.setup(|app, api| {
        app.manage(Voice { handle: registered(&api)?, spoken: Mutex::default() });
        Ok(())
    })
}
