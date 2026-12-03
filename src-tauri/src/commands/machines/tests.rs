use std::fs;
use std::path::PathBuf;
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex, PoisonError};
use std::thread;
use std::time::Duration;

use cornercase_core::error::Error;
use cornercase_core::history::HistoryEntry;
use cornercase_core::machines::route::{Route, Token};
use cornercase_core::secrets::Secrets;
use cornercase_core::test_util::TempDir;
use rstest::rstest;
use tauri::async_runtime::{self, JoinHandle};
use tokio::time;

use super::*;
use crate::commands::connection::{Launcher, Task, start};
use crate::commands::error::ErrorCode;
use crate::commands::history;
use crate::commands::probe::matching;
use crate::secrets::{mock_store, on_mock};
use crate::state::Active;
use crate::test_util::{
    ADDRESS, BOOT, Ipc, PAIRING_CODE, Recorder, SECRET, Studio, TOKEN, changed, contracted, heard, launcher, pairing,
    released, serving, settle, snapshot,
};
use crate::view::{MachineView, RouteView};

const LAPTOP: &str =
    "wss://laptop.lan:47682/?code=9c8b7a6d5e4f30211203f4e5d6c7b8a9&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const LAPTOP_SECRET: &str = "7e3d2c1b.a0f9e8d7c6b5";

static GATE: Mutex<Option<(Sender<()>, Receiver<()>)>> = Mutex::new(None);

fn gated(task: Task) -> JoinHandle<()> {
    drop(task);
    let gate = GATE.lock().unwrap_or_else(PoisonError::into_inner).take();
    if let Some((entered, go)) = gate {
        entered.send(()).expect("the test waits for the connect");
        go.recv().expect("the test lets the connect go on");
    }
    async_runtime::spawn(async {})
}

fn add_laptop(state: &AppState) -> MachineId {
    state.redeemed(LAPTOP, Token::fake(LAPTOP_SECRET));
    add(state, LAPTOP, "laptop").expect("the laptop is added")
}

fn names(state: &AppState) -> Vec<String> {
    list(state).expect("the machines load").machines.into_iter().map(|machine| machine.name).collect()
}

fn keeping_history(studio: Studio) -> (TempDir, AppState, MachineId) {
    let Studio { dir, state, id, .. } = studio;
    let state = state.keeping_history(Some(dir.path().to_path_buf()));
    (dir, state, id)
}

fn said(state: &AppState, machine: MachineId) {
    history::save(state, machine, BOOT, 7, &[HistoryEntry::Gap { id: 0, seen: 1_000 }]).expect("the history is saved");
}

fn history_of(dir: &TempDir, machine: MachineId) -> PathBuf {
    dir.path().join("history").join(machine.0.to_string())
}

mod adding_a_machine {
    use super::*;

    #[rstest]
    #[case::not_a_url("studio.lan c3R1ZGlvLXNlY3JldA", ErrorCode::RouteNotAUrl)]
    #[case::plain_http("http://studio.lan:9000/?code=0f1e2d3c", ErrorCode::RouteScheme)]
    #[case::no_code("wss://studio.lan:9000/", ErrorCode::RouteNoCode)]
    fn says_what_is_wrong_with_the_url_without_repeating_it(#[case] url: &str, #[case] code: ErrorCode) {
        let studio = Studio::new();
        let error = add(&studio.state, url, "laptop").expect_err("the url is refused");
        assert_eq!(error.code, code);
        assert!(!error.message.contains(TOKEN) && !error.message.contains("studio.lan"), "{}", error.message);
        assert_eq!(names(&studio.state), ["studio"]);
    }

    #[test]
    fn says_the_machines_are_not_loaded() {
        let dir = TempDir::new();
        fs::write(dir.path().join("machines.json"), "{ not json").expect("write the machines file");
        let secrets: Arc<dyn Secrets> = Arc::new(on_mock(mock_store()));
        let state = AppState::load(Ok::<_, &str>(dir.path().to_path_buf()), secrets.as_ref(), Arc::clone(&secrets));
        state.redeemed(LAPTOP, Token::fake(LAPTOP_SECRET));
        let error = add(&state, LAPTOP, "laptop").expect_err("the machines are not loaded");
        assert_eq!(error.code, ErrorCode::MachinesNotLoaded);
    }

    #[test]
    fn lists_it_without_its_token() {
        let studio = Studio::new();
        let machines = list(&studio.state).expect("the machines load").machines;
        let expected = MachineView {
            id: studio.id.0,
            name: "studio".to_owned(),
            routes: vec![RouteView::Cli { url: ADDRESS.to_owned(), has_token: true }],
            last_route: None,
            demo: false,
        };
        assert_eq!(machines, [expected]);
        let json = serde_json::to_string(&machines).expect("the machines serialize");
        assert!(!json.contains(SECRET), "{json}");
    }
}

mod adding_a_paired_code {
    use super::*;

    const DESK: &str = "wss://desk.lan:47682/?code=0f1e2d3c4b5a69788796a5b4c3d2e1f0&also=100.64.0.9&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
    const DESK_ROUTES: [&str; 2] = ["ws://desk.lan:47682/", "ws://100.64.0.9:47682/"];

    async fn redeemed(state: &AppState) {
        let (launcher, _) = pairing(launcher(contracted(BOOT)).0, Ok(SECRET));
        matching(state, &launcher, DESK, "desk").await.expect("the code is paired");
    }

    fn refused(state: &AppState) {
        let error = add(state, DESK, "desk").expect_err("the code is refused");
        assert_eq!(error.code, ErrorCode::PairingRefused);
        assert_eq!(names(state), ["studio"]);
    }

    #[tokio::test(start_paused = true)]
    async fn saves_its_routes_of_cornercase_with_the_secret_in_the_keychain_only() {
        let studio = Studio::new();
        redeemed(&studio.state).await;
        let desk = add(&studio.state, DESK, "desk").expect("the desk is added");
        let machines = list(&studio.reloaded()).expect("the machines load").machines;
        let views = DESK_ROUTES.map(|url| RouteView::Cli { url: url.to_owned(), has_token: true });
        assert_eq!(machines[1].routes, views);
        for url in DESK_ROUTES {
            let saved = studio.secrets.get(&format!("route/{}/{url}", desk.0)).expect("the keychain answers");
            assert_eq!(saved.as_deref(), Some(SECRET.as_bytes()));
        }
        let file = fs::read_to_string(studio.dir.path().join("machines.json")).expect("read the machines file");
        assert!(!file.contains(SECRET) && !file.contains(PAIRING_CODE), "{file}");
    }

    #[test]
    fn refuses_a_code_it_did_not_pair() {
        refused(&Studio::new().state);
    }

    #[tokio::test(start_paused = true)]
    async fn forgets_the_secret_once_it_is_used() {
        let studio = Studio::new();
        redeemed(&studio.state).await;
        let desk = add(&studio.state, DESK, "desk").expect("the desk is added");
        remove(&studio.state, &Recorder::default(), desk).expect("the desk is removed");
        refused(&studio.state);
    }

    #[tokio::test(start_paused = true)]
    async fn forgets_the_secret_when_the_form_closes() {
        let studio = Studio::new();
        redeemed(&studio.state).await;
        let ipc = Ipc::new(studio.state);
        assert_eq!(ipc.invoke("machine_form_closed", serde_json::json!({})), Ok(serde_json::Value::Null));
        refused(&ipc.state());
    }

    #[tokio::test(start_paused = true)]
    async fn refuses_a_code_whose_secret_expired() {
        let studio = Studio::new();
        redeemed(&studio.state).await;
        time::advance(Duration::from_mins(10)).await;
        refused(&studio.state);
    }
}

mod listing_the_machines {
    use super::*;

    fn active(state: &AppState) -> Option<u64> {
        list(state).expect("the machines load").active
    }

    #[test]
    fn names_the_saved_active_machine() {
        let studio = Studio::new();
        let laptop = add_laptop(&studio.state);
        studio.state.machines(|machines| machines.activate(laptop).map_err(CommandError::from)).expect("activated");
        assert_eq!(active(&studio.reloaded()), Some(laptop.0));
    }

    #[test]
    fn names_the_first_machine_while_none_was_activated() {
        let studio = Studio::new();
        add_laptop(&studio.state);
        assert_eq!(active(&studio.state), Some(studio.id.0));
    }

    #[test]
    fn names_none_without_machines() {
        let studio = Studio::new();
        remove(&studio.state, &Recorder::default(), studio.id).expect("removed");
        assert_eq!(list(&studio.state), Ok(MachineList { machines: vec![], active: None }));
    }
}

mod renaming_a_machine {
    use super::*;

    #[test]
    fn saves_the_trimmed_name() {
        let studio = Studio::new();
        rename(&studio.state, studio.id, "  Studio Mac ").expect("renamed");
        assert_eq!(names(&studio.reloaded()), ["Studio Mac"]);
    }

    #[test]
    fn keeps_its_own_name_in_other_case() {
        let studio = Studio::new();
        rename(&studio.state, studio.id, "STUDIO").expect("renamed");
        assert_eq!(names(&studio.reloaded()), ["STUDIO"]);
    }

    #[rstest]
    #[case::empty("   ", 0, ErrorCode::NameEmpty)]
    #[case::too_long(&"m".repeat(65), 0, ErrorCode::NameTooLong)]
    #[case::taken(" LAPTOP ", 0, ErrorCode::NameTaken)]
    #[case::unknown("mini", 99, ErrorCode::UnknownMachine)]
    fn says_why_it_did_not(#[case] name: &str, #[case] id: u64, #[case] code: ErrorCode) {
        let studio = Studio::new();
        add_laptop(&studio.state);
        let id = if id == 0 { studio.id } else { MachineId(id) };
        let error = rename(&studio.state, id, name).expect_err("refused");
        assert_eq!(error.code, code);
        assert_eq!(names(&studio.reloaded()), ["studio", "laptop"]);
    }
}

mod removing_a_machine {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn ends_its_store_when_it_is_the_active_one() {
        let studio = Studio::new();
        let recorder = Recorder::default();
        let (launcher, transport) = launcher(serving(&[snapshot(BOOT, 7, "first")]));
        start(&studio.state, recorder.clone(), &launcher, studio.id).expect("connected");
        drop(launcher);
        settle().await;
        remove(&studio.state, &recorder, studio.id).expect("removed");
        released(&transport).await;
        assert!(studio.state.active().is_none());
        assert_eq!(recorder.connections().last(), Some(&changed(studio.id, ConnectionView::None)));
        assert_eq!(names(&studio.state), Vec::<String>::new());
    }

    #[tokio::test(start_paused = true)]
    async fn keeps_the_store_of_another_machine() {
        let studio = Studio::new();
        let laptop = add_laptop(&studio.state);
        let recorder = Recorder::default();
        let (launcher, _) = launcher(serving(&[snapshot(BOOT, 7, "first")]));
        start(&studio.state, recorder.clone(), &launcher, studio.id).expect("connected");
        remove(&studio.state, &recorder, laptop).expect("removed");
        assert_eq!(studio.state.active().as_ref().map(Active::machine), Some(studio.id));
        assert!(!recorder.connections().contains(&changed(laptop, ConnectionView::None)));
        assert_eq!(names(&studio.state), ["studio"]);
    }

    #[test]
    fn while_it_connects_ends_the_new_store() {
        let studio = Studio::new();
        let recorder = Recorder::default();
        let (entered, inside) = mpsc::channel();
        let (go, waiting) = mpsc::channel();
        *GATE.lock().unwrap_or_else(PoisonError::into_inner) = Some((entered, waiting));
        let launcher = Launcher::new(|_: &Route| Err(Error::UnknownMachine), gated);
        thread::scope(|scope| {
            scope.spawn(|| start(&studio.state, Recorder::default(), &launcher, studio.id).expect("connecting"));
            inside.recv().expect("the connect has read the machine");
            scope.spawn(|| remove(&studio.state, &recorder, studio.id).expect("removed"));
            while !names(&studio.state).is_empty() {
                thread::yield_now();
            }
            go.send(()).expect("the connect waits");
        });
        assert!(studio.state.active().is_none());
        assert_eq!(recorder.connections(), [changed(studio.id, ConnectionView::None)]);
    }

    #[test]
    fn forgets_its_history_and_keeps_the_others() {
        let (dir, state, studio) = keeping_history(Studio::new());
        let laptop = add_laptop(&state);
        said(&state, studio);
        said(&state, laptop);
        remove(&state, &Recorder::default(), studio).expect("removed");
        assert!(!history_of(&dir, studio).exists());
        assert!(history_of(&dir, laptop).is_dir());
    }

    #[test]
    fn keeps_the_history_of_a_machine_it_could_not_remove() {
        let (dir, state, studio) = keeping_history(Studio::new());
        said(&state, studio);
        let machines = dir.path().join("machines.json");
        fs::remove_file(&machines).expect("remove the machines file");
        fs::create_dir_all(machines.join("in-the-way")).expect("put a folder in its place");
        remove(&state, &Recorder::default(), studio).expect_err("the machines are not saved");
        assert_eq!(names(&state), ["studio"]);
        assert!(history_of(&dir, studio).is_dir());
    }

    #[test]
    fn is_fine_with_an_unknown_id() {
        let studio = Studio::new();
        let recorder = Recorder::default();
        remove(&studio.state, &recorder, MachineId(99)).expect("nothing to remove");
        assert_eq!(recorder.all(), []);
        assert_eq!(names(&studio.state), ["studio"]);
    }
}

mod over_ipc {
    use serde_json::{Value, json};

    use super::*;

    #[test]
    fn lists_the_machines() {
        let studio = Studio::new();
        let ipc = Ipc::new(studio.reloaded());
        let listed = ipc.invoke("machines_list", json!({})).expect("the machines load");
        assert_eq!(listed["machines"][0]["name"], "studio");
        assert_eq!(listed["machines"].as_array().map(Vec::len), Some(1));
        assert_eq!(listed["active"], studio.id.0);
    }

    #[test]
    fn adds_a_machine_and_answers_its_id() {
        let studio = Studio::new();
        let state = studio.reloaded();
        state.redeemed(LAPTOP, Token::fake(LAPTOP_SECRET));
        let ipc = Ipc::new(state);
        let id = ipc.invoke("machine_add", json!({ "code": LAPTOP, "name": "laptop" })).expect("the machine is added");
        assert_eq!(names(&ipc.state()), ["studio", "laptop"]);
        assert_eq!(list(&ipc.state()).expect("the machines load").machines[1].id, id.as_u64().expect("an id"));
    }

    #[test]
    fn renames_a_machine() {
        let studio = Studio::new();
        let ipc = Ipc::new(studio.reloaded());
        assert_eq!(ipc.invoke("machine_rename", json!({ "id": studio.id.0, "name": "mini" })), Ok(Value::Null));
        assert_eq!(names(&ipc.state()), ["mini"]);
        let refused = ipc.invoke("machine_rename", json!({ "id": studio.id.0, "name": "" }));
        assert_eq!(refused.expect_err("the name is refused")["code"], "name_empty");
    }

    #[test]
    fn says_why_it_did_not_add_a_machine() {
        let studio = Studio::new();
        let ipc = Ipc::new(studio.reloaded());
        let refused = ipc.invoke("machine_add", json!({ "code": "wss://laptop.lan:9000/", "name": "laptop" }));
        assert_eq!(refused.expect_err("the url is refused")["code"], "route_no_code");
    }

    #[tokio::test(start_paused = true)]
    async fn removes_the_active_machine_and_says_it_is_no_longer_connected() {
        let studio = Studio::new();
        let state = studio.reloaded();
        let (launcher, _) = launcher(serving(&[snapshot(BOOT, 7, "first")]));
        start(&state, Recorder::default(), &launcher, studio.id).expect("connecting");
        let ipc = Ipc::new(state);
        let connections = heard(&ipc.app, "connection-changed");
        assert_eq!(ipc.invoke("machine_remove", json!({ "id": studio.id.0 })), Ok(Value::Null));
        assert_eq!(names(&ipc.state()), Vec::<String>::new());
        let expected = json!({ "machine": studio.id.0, "connection": { "state": "none" } });
        assert_eq!(connections.try_recv(), Ok(expected));
    }
}
