use cornercase_core::voice::VoiceError;
use tauri::async_runtime::block_on;
use tauri::test::{MockRuntime, mock_builder, mock_context, noop_assets};
use tauri::{App, Manager};

use super::*;

mod off_the_phone {
    use super::*;

    fn app() -> App<MockRuntime> {
        mock_builder().plugin(init()).build(mock_context(noop_assets())).expect("a mock app")
    }

    #[test]
    fn offers_no_voice() {
        assert_eq!(block_on(app().state::<Voice<MockRuntime>>().offered()), Ok(false));
    }

    #[test]
    fn listens_to_nothing() {
        let app = app();
        let voice = app.state::<Voice<MockRuntime>>();
        assert_eq!(block_on(voice.start(|| {})), Err(VoiceError::Unsupported.into()));
        assert_eq!(block_on(voice.stop()), Err(VoiceError::Unsupported.into()));
        assert_eq!(block_on(voice.cancel()), Ok(()));
    }
}
