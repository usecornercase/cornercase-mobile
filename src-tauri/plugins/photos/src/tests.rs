use cornercase_core::error::Error;
use tauri::test::{MockRuntime, mock_builder, mock_context, noop_assets};
use tauri::{App, Manager};

use super::*;

mod off_the_phone {
    use super::*;

    fn app() -> App<MockRuntime> {
        mock_builder().plugin(init()).build(mock_context(noop_assets())).expect("a mock app")
    }

    #[test]
    fn says_the_picker_is_only_on_ios() {
        let picked = app().state::<Photos<MockRuntime>>().pick();
        assert_eq!(picked, Err(Error::Picker("only the iOS app has a photo picker".to_owned())));
    }

    #[test]
    fn has_never_held_a_pasted_image() {
        assert_eq!(app().state::<Photos<MockRuntime>>().pasted(), Ok(None));
    }

    #[test]
    fn takes_being_told_to_accept_pastes_or_not() {
        let app = app();
        let photos = app.state::<Photos<MockRuntime>>();
        assert_eq!(photos.accept(true), Ok(()));
        assert_eq!(photos.accept(false), Ok(()));
    }
}
