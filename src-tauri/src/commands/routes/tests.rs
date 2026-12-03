use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex, PoisonError};

use cornercase_core::machines::code::MachineCode;
use cornercase_core::machines::pairing::PairError;
use cornercase_core::machines::route::Token;
use cornercase_core::network::{Kind, Network};
use cornercase_core::transport::Transport;
use rstest::rstest;
use serde_json::{Value, json};
use tauri::async_runtime::JoinHandle;

use super::*;
use crate::commands::error::ErrorCode;
use crate::commands::machines::{add, list};
use crate::commands::probe::matching;
use crate::test_util::{
    ADDRESS, BOOT, CLI_ADDRESS, Ipc, PAIRING, Recorder, SECRET, Studio, changed, code_at, connected, pairing, route,
    serving, settle, snapshot,
};
use crate::view::{ConnectionView, RouteView};

const LAPTOP: &str = "wss://laptop.lan:9000/?code=1a2b3c4d&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const LAPTOP_ADDRESS: &str = "ws://laptop.lan:9000/";
const STUDIO: &str = "wss://studio.lan:9000/?code=5e6f7a8b&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const WITH_THE_LAPTOP: &str =
    "wss://studio.lan:9000/?code=9c0d1e2f&also=laptop.lan&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const TAILSCALE: &str = "wss://100.101.102.103:9000/?code=3a4b5c6d&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const TAILSCALE_ADDRESS: &str = "ws://100.101.102.103:9000/";
const NEW_SECRET: &str = "7d3e.8a9b0c";

type Asked = Arc<Mutex<Vec<Route>>>;

fn recording() -> (Launcher, Asked) {
    recording_paired(SECRET)
}

fn recording_paired(secret: &'static str) -> (Launcher, Asked) {
    let transport: Arc<dyn Transport> = Arc::new(serving(&[snapshot(BOOT, 7, "first")]));
    let asked = Arc::new(Mutex::new(Vec::new()));
    let seen = Arc::clone(&asked);
    let launcher = Launcher::new(
        move |route: &Route| {
            seen.lock().unwrap_or_else(PoisonError::into_inner).push(route.clone());
            if route.address().to_string() == LAPTOP_ADDRESS {
                Err(Error::Connect("the laptop is asleep".to_owned()))
            } else {
                Ok(Arc::clone(&transport))
            }
        },
        |task| JoinHandle::Tokio(tokio::spawn(task)),
    );
    (pairing(launcher, Ok(secret)).0, asked)
}

fn routes_asked(asked: &Asked) -> Vec<Route> {
    asked.lock().unwrap_or_else(PoisonError::into_inner).clone()
}

fn at(address: &str, secret: &str) -> Route {
    MachineCode::parse(&code_at(address, "c")).expect("a code").cli_routes(&Token::fake(secret)).remove(0)
}

fn laptop() -> Route {
    at(LAPTOP_ADDRESS, SECRET)
}

fn add_laptop(state: &AppState) -> MachineId {
    state.redeemed(LAPTOP, Token::fake(SECRET));
    add(state, LAPTOP, "laptop").expect("the laptop is added")
}

fn urls(state: &AppState, id: MachineId) -> Vec<String> {
    let machines = list(state).expect("the machines load").machines;
    let machine = machines.into_iter().find(|machine| machine.id == id.0).expect("the machine is listed");
    machine.routes.into_iter().map(|RouteView::Cli { url, .. }| url).collect()
}

fn twice_connected(studio: &Studio) -> Vec<crate::events::ConnectionChanged> {
    let first = [changed(studio.id, ConnectionView::Connecting), changed(studio.id, connected())];
    first.iter().chain(&first).cloned().collect()
}

fn once_connected(studio: &Studio) -> Vec<crate::events::ConnectionChanged> {
    vec![changed(studio.id, ConnectionView::Connecting), changed(studio.id, connected())]
}

async fn connected_with_the_laptop(studio: &Studio, recorder: &Recorder) -> Asked {
    merge(&studio.state, recorder.clone(), &recording().0, studio.id, LAPTOP).await.expect("the laptop route is added");
    let (launcher, asked) = recording();
    start(&studio.state, recorder.clone(), &launcher, studio.id).expect("connecting");
    settle().await;
    asked
}

mod adding_a_route {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn to_a_machine_that_is_not_connected_saves_it_without_connecting() {
        let studio = Studio::new();
        let (launcher, asked) = recording();
        merge(&studio.state, Recorder::default(), &launcher, studio.id, LAPTOP).await.expect("added");
        assert_eq!(urls(&studio.reloaded(), studio.id), [ADDRESS, LAPTOP_ADDRESS]);
        assert!(studio.state.active().is_none());
        assert_eq!(routes_asked(&asked), Vec::<Route>::new());
    }

    #[tokio::test(start_paused = true)]
    async fn to_another_machine_keeps_the_connection() {
        let studio = Studio::new();
        let laptop = add_laptop(&studio.state);
        let recorder = Recorder::default();
        let (launcher, asked) = recording();
        start(&studio.state, recorder.clone(), &launcher, studio.id).expect("connecting");
        settle().await;
        merge(&studio.state, recorder.clone(), &launcher, laptop, TAILSCALE).await.expect("added");
        settle().await;
        assert_eq!(routes_asked(&asked), [route()]);
        assert_eq!(recorder.connections(), once_connected(&studio));
    }

    #[tokio::test(start_paused = true)]
    async fn to_the_connected_machine_connects_again_with_both_routes() {
        let studio = Studio::new();
        let recorder = Recorder::default();
        let (launcher, asked) = recording();
        start(&studio.state, recorder.clone(), &launcher, studio.id).expect("connecting");
        settle().await;
        merge(&studio.state, recorder.clone(), &launcher, studio.id, LAPTOP).await.expect("added");
        settle().await;
        assert_eq!(routes_asked(&asked), [route(), route(), laptop()]);
        assert_eq!(recorder.connections(), twice_connected(&studio));
    }

    #[tokio::test(start_paused = true)]
    async fn with_a_new_secret_for_the_connected_machine_connects_again_with_it() {
        let studio = Studio::new();
        let (launcher, asked) = recording_paired(NEW_SECRET);
        start(&studio.state, Recorder::default(), &launcher, studio.id).expect("connecting");
        settle().await;
        merge(&studio.state, Recorder::default(), &launcher, studio.id, STUDIO).await.expect("replaced");
        settle().await;
        assert_eq!(routes_asked(&asked), [route(), at(ADDRESS, NEW_SECRET)]);
        assert_eq!(urls(&studio.reloaded(), studio.id), [ADDRESS]);
    }

    #[tokio::test(start_paused = true)]
    async fn takes_every_route_of_a_code() {
        let studio = Studio::new();
        let (launcher, _asked) = recording();
        let code =
            "wss://laptop.lan:9000/?code=1a2b3c4d&also=100.101.102.103&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
        merge(&studio.state, Recorder::default(), &launcher, studio.id, code).await.expect("added");
        assert_eq!(urls(&studio.reloaded(), studio.id), [ADDRESS, LAPTOP_ADDRESS, TAILSCALE_ADDRESS]);
    }

    #[rstest]
    #[case::without_a_code("wss://laptop.lan:9000/", 0, ErrorCode::RouteNoCode)]
    #[case::to_an_unknown_machine(LAPTOP, 99, ErrorCode::UnknownMachine)]
    #[tokio::test(start_paused = true)]
    async fn says_why_it_did_not(#[case] url: &str, #[case] id: u64, #[case] code: ErrorCode) {
        let studio = Studio::new();
        let id = if id == 0 { studio.id } else { MachineId(id) };
        let (launcher, asked) = recording();
        let error = merge(&studio.state, Recorder::default(), &launcher, id, url).await.expect_err("refused");
        assert_eq!(error.code, code);
        assert_eq!(urls(&studio.state, studio.id), [ADDRESS]);
        assert_eq!(routes_asked(&asked), Vec::<Route>::new());
    }
}

fn merged(added: &[&str], token_updated: bool, skipped: &[&str]) -> MergeView {
    let owned = |urls: &[&str]| urls.iter().map(|&url| url.to_owned()).collect();
    MergeView { added: owned(added), token_updated, skipped: owned(skipped) }
}

mod merging_a_code {
    use super::*;

    #[rstest]
    #[case::with_a_missing_route(WITH_THE_LAPTOP, SECRET, merged(&[LAPTOP_ADDRESS], false, &[]), &[ADDRESS, LAPTOP_ADDRESS])]
    #[case::with_a_new_secret(STUDIO, NEW_SECRET, merged(&[], true, &[]), &[ADDRESS])]
    #[case::with_nothing_new(STUDIO, SECRET, merged(&[], false, &[]), &[ADDRESS])]
    #[tokio::test(start_paused = true)]
    async fn says_what_it_changed_without_connecting(
        #[case] code: &str,
        #[case] secret: &'static str,
        #[case] expected: MergeView,
        #[case] saved: &[&str],
    ) {
        let studio = Studio::new();
        let (launcher, asked) = recording_paired(secret);
        assert_eq!(merge(&studio.state, Recorder::default(), &launcher, studio.id, code).await, Ok(expected));
        assert_eq!(urls(&studio.reloaded(), studio.id), saved);
        assert!(studio.state.active().is_none());
        assert_eq!(routes_asked(&asked), Vec::<Route>::new());
    }

    #[tokio::test(start_paused = true)]
    async fn leaves_out_an_address_another_machine_has() {
        let studio = Studio::new();
        add_laptop(&studio.state);
        let merged_view = merge(&studio.state, Recorder::default(), &recording().0, studio.id, WITH_THE_LAPTOP).await;
        assert_eq!(merged_view, Ok(merged(&[], false, &[LAPTOP_ADDRESS])));
        assert_eq!(urls(&studio.reloaded(), studio.id), [ADDRESS]);
    }

    #[rstest]
    #[case::with_a_missing_route(WITH_THE_LAPTOP, SECRET)]
    #[case::with_a_new_secret(STUDIO, NEW_SECRET)]
    #[tokio::test(start_paused = true)]
    async fn into_the_connected_machine_connects_again_when_it_changed_it(
        #[case] code: &str,
        #[case] secret: &'static str,
    ) {
        let studio = Studio::new();
        let recorder = Recorder::default();
        let (launcher, asked) = recording_paired(secret);
        start(&studio.state, recorder.clone(), &launcher, studio.id).expect("connecting");
        settle().await;
        merge(&studio.state, recorder.clone(), &launcher, studio.id, code).await.expect("merged");
        settle().await;
        assert_eq!(routes_asked(&asked)[..2], [route(), at(ADDRESS, secret)]);
        assert_eq!(recorder.connections(), twice_connected(&studio));
    }

    #[tokio::test(start_paused = true)]
    async fn into_the_connected_machine_keeps_the_connection_when_nothing_changed() {
        let studio = Studio::new();
        let recorder = Recorder::default();
        let (launcher, asked) = recording();
        start(&studio.state, recorder.clone(), &launcher, studio.id).expect("connecting");
        settle().await;
        merge(&studio.state, recorder.clone(), &launcher, studio.id, STUDIO).await.expect("merged");
        settle().await;
        assert_eq!(routes_asked(&asked), [route()]);
        assert_eq!(recorder.connections(), once_connected(&studio));
    }
}

mod merging_a_pairing_code {
    use super::*;

    fn saved_secret(studio: &Studio) -> Option<Vec<u8>> {
        studio.secrets.get(&format!("route/{}/{CLI_ADDRESS}", studio.id.0)).expect("the keychain answers")
    }

    #[tokio::test(start_paused = true)]
    async fn pairs_and_adds_its_routes_next_to_the_saved_ones() {
        let studio = Studio::new();
        let (launcher, pairings) = pairing(recording().0, Ok(SECRET));
        let view = merge(&studio.state, Recorder::default(), &launcher, studio.id, PAIRING).await;
        assert_eq!(view, Ok(merged(&[CLI_ADDRESS], false, &[])));
        assert_eq!(urls(&studio.reloaded(), studio.id), [ADDRESS, CLI_ADDRESS]);
        assert_eq!(saved_secret(&studio).as_deref(), Some(SECRET.as_bytes()));
        assert_eq!(pairings.load(Ordering::SeqCst), 1);
    }

    #[tokio::test(start_paused = true)]
    async fn uses_the_secret_of_the_match_without_pairing_again() {
        let studio = Studio::new();
        let (launcher, pairings) = pairing(recording().0, Ok(SECRET));
        matching(&studio.state, &launcher, PAIRING, "studio").await.expect("the code is paired");
        merge(&studio.state, Recorder::default(), &launcher, studio.id, PAIRING).await.expect("merged");
        assert_eq!(pairings.load(Ordering::SeqCst), 1);
        assert_eq!(studio.state.secret_of(PAIRING), None);
    }

    #[tokio::test(start_paused = true)]
    async fn scanned_again_replaces_the_secret() {
        let studio = Studio::new();
        let (first, _) = pairing(recording().0, Ok(SECRET));
        merge(&studio.state, Recorder::default(), &first, studio.id, PAIRING).await.expect("merged");
        let (again, _) = pairing(recording().0, Ok(NEW_SECRET));
        let view = merge(&studio.state, Recorder::default(), &again, studio.id, PAIRING).await;
        assert_eq!(view, Ok(merged(&[], true, &[])));
        assert_eq!(saved_secret(&studio).as_deref(), Some(NEW_SECRET.as_bytes()));
    }

    #[tokio::test(start_paused = true)]
    async fn says_why_the_machine_did_not_pair_and_changes_nothing() {
        let studio = Studio::new();
        let (launcher, _) = pairing(recording().0, Err(PairError::Answered(Error::PairingFailed)));
        let error = merge(&studio.state, Recorder::default(), &launcher, studio.id, PAIRING).await;
        assert_eq!(error.map_err(|error| error.code), Err(ErrorCode::PairingFailed));
        assert_eq!(urls(&studio.reloaded(), studio.id), [ADDRESS]);
    }
}

mod removing_a_route {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn the_connection_does_not_use_keeps_it() {
        let studio = Studio::new();
        let recorder = Recorder::default();
        let asked = connected_with_the_laptop(&studio, &recorder).await;
        remove_route(&studio.state, recorder.clone(), &recording().0, studio.id, LAPTOP_ADDRESS).expect("removed");
        settle().await;
        assert_eq!(urls(&studio.reloaded(), studio.id), [ADDRESS]);
        assert_eq!(routes_asked(&asked), [route(), laptop()]);
        assert_eq!(recorder.connections(), once_connected(&studio));
    }

    #[tokio::test(start_paused = true)]
    async fn the_connection_uses_connects_again_through_the_others() {
        let studio = Studio::new();
        let recorder = Recorder::default();
        connected_with_the_laptop(&studio, &recorder).await;
        let (launcher, asked) = recording();
        remove_route(&studio.state, recorder.clone(), &launcher, studio.id, ADDRESS).expect("removed");
        settle().await;
        assert_eq!(urls(&studio.reloaded(), studio.id), [LAPTOP_ADDRESS]);
        assert_eq!(routes_asked(&asked).first(), Some(&laptop()));
        assert_eq!(recorder.connections()[2], changed(studio.id, ConnectionView::Connecting));
    }

    #[tokio::test(start_paused = true)]
    async fn while_it_is_not_connected_connects_again() {
        let studio = Studio::new();
        studio.state.replace_network(Network { kind: Kind::None, expensive: false });
        let recorder = Recorder::default();
        connected_with_the_laptop(&studio, &recorder).await;
        remove_route(&studio.state, recorder.clone(), &recording().0, studio.id, LAPTOP_ADDRESS).expect("removed");
        settle().await;
        let offline = changed(studio.id, ConnectionView::Offline);
        assert_eq!(recorder.connections(), [offline.clone(), offline]);
    }

    #[tokio::test(start_paused = true)]
    async fn of_another_machine_keeps_the_connection() {
        let studio = Studio::new();
        let laptop = add_laptop(&studio.state);
        merge(&studio.state, Recorder::default(), &recording().0, laptop, TAILSCALE).await.expect("added");
        let recorder = Recorder::default();
        start(&studio.state, recorder.clone(), &recording().0, studio.id).expect("connecting");
        settle().await;
        remove_route(&studio.state, recorder.clone(), &recording().0, laptop, TAILSCALE_ADDRESS).expect("removed");
        settle().await;
        assert_eq!(urls(&studio.state, laptop), [LAPTOP_ADDRESS]);
        assert_eq!(recorder.connections(), once_connected(&studio));
    }

    #[rstest]
    #[case::the_last_one(ADDRESS, 0, ErrorCode::LastRoute)]
    #[case::unknown(LAPTOP_ADDRESS, 0, ErrorCode::UnknownRoute)]
    #[case::with_a_code(PAIRING, 0, ErrorCode::UnknownRoute)]
    #[case::of_an_unknown_machine(ADDRESS, 99, ErrorCode::UnknownMachine)]
    #[tokio::test(start_paused = true)]
    async fn says_why_it_did_not(#[case] url: &str, #[case] id: u64, #[case] code: ErrorCode) {
        let studio = Studio::new();
        let id = if id == 0 { studio.id } else { MachineId(id) };
        let error = remove_route(&studio.state, Recorder::default(), &recording().0, id, url).expect_err("refused");
        assert_eq!(error.code, code);
        assert_eq!(urls(&studio.state, studio.id), [ADDRESS]);
    }
}

mod moving_a_route {
    use super::*;

    #[rstest]
    #[case::up(LAPTOP_ADDRESS, Direction::Up, [LAPTOP_ADDRESS, ADDRESS])]
    #[case::down(ADDRESS, Direction::Down, [LAPTOP_ADDRESS, ADDRESS])]
    #[case::up_from_the_top(ADDRESS, Direction::Up, [ADDRESS, LAPTOP_ADDRESS])]
    #[tokio::test(start_paused = true)]
    async fn saves_the_order_and_keeps_the_connection(
        #[case] url: &str,
        #[case] direction: Direction,
        #[case] expected: [&str; 2],
    ) {
        let studio = Studio::new();
        let recorder = Recorder::default();
        connected_with_the_laptop(&studio, &recorder).await;
        move_route(&studio.state, studio.id, url, direction).expect("moved");
        settle().await;
        assert_eq!(urls(&studio.reloaded(), studio.id), expected);
        assert_eq!(recorder.connections(), once_connected(&studio));
    }

    #[rstest]
    #[case::unknown(LAPTOP_ADDRESS, 0, ErrorCode::UnknownRoute)]
    #[case::of_an_unknown_machine(ADDRESS, 99, ErrorCode::UnknownMachine)]
    fn says_why_it_did_not(#[case] url: &str, #[case] id: u64, #[case] code: ErrorCode) {
        let studio = Studio::new();
        let id = if id == 0 { studio.id } else { MachineId(id) };
        let error = move_route(&studio.state, id, url, Direction::Down).expect_err("refused");
        assert_eq!(error.code, code);
    }
}

mod over_ipc {
    use super::*;

    #[test]
    fn adds_moves_and_removes_a_route_of_a_machine_that_is_not_connected() {
        let studio = Studio::new();
        let state = studio.reloaded();
        state.redeemed(LAPTOP, Token::fake(SECRET));
        let ipc = Ipc::new(state);
        let id = studio.id.0;
        let merged = ipc.invoke("machine_merge", json!({ "id": id, "code": LAPTOP }));
        assert_eq!(merged, Ok(json!({ "added": [LAPTOP_ADDRESS], "token_updated": false, "skipped": [] })));
        let moved = ipc.invoke("machine_route_move", json!({ "id": id, "url": LAPTOP_ADDRESS, "direction": "up" }));
        assert_eq!(moved, Ok(Value::Null));
        assert_eq!(urls(&ipc.state(), studio.id), [LAPTOP_ADDRESS, ADDRESS]);
        assert_eq!(ipc.invoke("machine_route_remove", json!({ "id": id, "url": ADDRESS })), Ok(Value::Null));
        assert_eq!(urls(&ipc.state(), studio.id), [LAPTOP_ADDRESS]);
    }

    #[test]
    fn merges_a_code_and_answers_what_changed() {
        let studio = Studio::new();
        let state = studio.reloaded();
        state.redeemed(WITH_THE_LAPTOP, Token::fake(SECRET));
        let ipc = Ipc::new(state);
        let answer = ipc.invoke("machine_merge", json!({ "id": studio.id.0, "code": WITH_THE_LAPTOP }));
        assert_eq!(answer, Ok(json!({ "added": [LAPTOP_ADDRESS], "token_updated": false, "skipped": [] })));
    }

    #[test]
    fn says_why_it_did_not_remove_a_route() {
        let studio = Studio::new();
        let ipc = Ipc::new(studio.reloaded());
        let refused = ipc.invoke("machine_route_remove", json!({ "id": studio.id.0, "url": ADDRESS }));
        assert_eq!(refused.expect_err("the last route stays")["code"], "last_route");
    }
}
