use std::future::{Ready, ready};
use std::marker::PhantomData;

use cornercase_core::error::Error;
use cornercase_core::voice::{VoiceError, VoiceStart};
use tauri::plugin::Builder;
use tauri::{Manager, Runtime};

pub struct Voice<R: Runtime>(PhantomData<fn() -> R>);

impl<R: Runtime> Voice<R> {
    pub fn offered(&self) -> Ready<Result<bool, Error>> {
        ready(Ok(false))
    }

    pub fn start(&self, _: impl Fn() + Send + Sync + 'static) -> Ready<Result<VoiceStart, Error>> {
        ready(Err(VoiceError::Unsupported.into()))
    }

    pub fn stop(&self) -> Ready<Result<String, Error>> {
        ready(Err(VoiceError::Unsupported.into()))
    }

    pub fn cancel(&self) -> Ready<Result<(), Error>> {
        ready(Ok(()))
    }
}

pub(crate) fn managing<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder.setup(|app, _| {
        app.manage(Voice::<R>(PhantomData));
        Ok(())
    })
}
