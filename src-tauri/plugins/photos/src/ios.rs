use cornercase_core::cli::paste_file::{Picked, Picking};
use cornercase_core::error::Error;
use serde::Serialize;
use serde::de::IgnoredAny;
use tauri::plugin::{Builder, PluginHandle};
use tauri::{Manager, Runtime};

tauri::ios_plugin_binding!(init_plugin_photos);

pub struct Photos<R: Runtime>(PluginHandle<R>);

#[derive(Serialize)]
struct Accept {
    on: bool,
}

impl<R: Runtime> Photos<R> {
    pub fn pick(&self) -> Result<Option<Picked>, Error> {
        self.image("pick", Error::Picker)
    }

    pub fn pasted(&self) -> Result<Option<Picked>, Error> {
        self.image("pasted", Error::Clipboard)
    }

    pub fn accept(&self, on: bool) -> Result<(), Error> {
        self.0
            .run_mobile_plugin::<IgnoredAny>("accept", Accept { on })
            .map(|_| ())
            .map_err(|error| Error::Clipboard(error.to_string()))
    }

    fn image(&self, command: &str, failed: fn(String) -> Error) -> Result<Option<Picked>, Error> {
        self.0.run_mobile_plugin::<Picking>(command, ()).map(Picking::picked).map_err(|error| failed(error.to_string()))
    }
}

pub(crate) fn managing<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder.setup(|app, api| {
        app.manage(Photos(api.register_ios_plugin(init_plugin_photos)?));
        Ok(())
    })
}
