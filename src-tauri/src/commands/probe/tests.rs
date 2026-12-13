use std::collections::HashMap;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex, PoisonError};

use cornercase_core::machines::pairing::PairError;
use cornercase_core::machines::route::{Address, Token};
use cornercase_core::transport::Transport;
use cornercase_core::transport::fake::FakeTransport;
use rstest::rstest;
use serde_json::json;
use tauri::async_runtime::JoinHandle;

use super::*;
use crate::commands::connection::start;
use crate::commands::error::ErrorCode;
use crate::commands::machines::list;
use crate::commands::routes::merge;
use crate::test_util::{
    ADDRESS, BOOT, CONTRACT, Ipc, PAIRING, PAIRING_CODE, Recorder, SECRET, Studio, contracted, launcher, paired_routes,
    pairing, route, serving, settle, snapshot,
};
use crate::view::ReachView;

const LAPTOP: &str = "wss://laptop.lan:9000/?code=1a2b3c4d&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const LAPTOP_ADDRESS: &str = "ws://laptop.lan:9000/";
const STUDIO: &str = "wss://studio.lan:9000/?code=5e6f7a8b&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const PROBED: &str = "6262-1770000999";
const TAILSCALE: &str = "wss://100.101.102.103:9000/?code=3a4b5c6d&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const WIFI_AND_TAILNET: &str =
    "wss://192.168.1.20:9000/?code=9a8b7c6d&also=100.101.102.103&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";
const NEW_SECRET: &str = "7d3e.8a9b0c";
const OTHER_SECRET: &str = "2c4e.6a8b0d";

fn answering(studio: FakeTransport, laptop: Result<FakeTransport, Error>) -> Launcher {
    answering_paired(studio, laptop, NEW_SECRET)
}

fn answering_paired(studio: FakeTransport, laptop: Result<FakeTransport, Error>, secret: &'static str) -> Launcher {
    let studio: Arc<dyn Transport> = Arc::new(studio);
    let laptop = laptop.map(|fake| Arc::new(fake) as Arc<dyn Transport>);
    let launcher = Launcher::new(
        move |route: &Route| {
            if route.address().to_string() == LAPTOP_ADDRESS { laptop.clone() } else { Ok(Arc::clone(&studio)) }
        },
        |task| JoinHandle::Tokio(tokio::spawn(task)),
    );
    pairing(launcher, Ok(secret)).0
}

fn refusing(error: Error) -> FakeTransport {
    FakeTransport::default().fail(CONTRACT, error)
}

fn asleep() -> Error {
    Error::Connect("the laptop is asleep".to_owned())
}

async fn with_the_laptop() -> Studio {
    let studio = Studio::new();
    merge(&studio.state, Recorder::default(), &answering(contracted(BOOT), Err(asleep())), studio.id, LAPTOP)
        .await
        .expect("the laptop route is added");
    studio
}

fn cli_route() -> Address {
    paired_routes(PAIRING)[0].address().clone()
}

fn tokenless(studio: &Studio, address: &str) {
    studio.secrets.delete(&format!("route/{}/{address}", studio.id.0)).expect("the token is forgotten");
}

fn failure(route: &str, error: &Error) -> RouteFailure {
    RouteFailure { route: route.to_owned(), error: error.into() }
}

mod probing_a_machine {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn says_which_route_answers_and_keeps_its_boot() {
        let studio = Studio::new();
        let launcher = answering(contracted(PROBED), Err(asleep()));
        let view = probe(&studio.state, &launcher, studio.id).await.expect("probed");
        assert_eq!(view, ProbeView::Answers { route: ADDRESS.to_owned() });
        assert_eq!(studio.state.seen_boots(), HashMap::from([(studio.id, PROBED.to_owned())]));
    }

    #[tokio::test(start_paused = true)]
    async fn answers_through_another_route_when_the_first_fails() {
        let studio = with_the_laptop().await;
        let launcher = answering(refusing(asleep()), Ok(contracted(PROBED)));
        let view = probe(&studio.state, &launcher, studio.id).await.expect("probed");
        assert_eq!(view, ProbeView::Answers { route: LAPTOP_ADDRESS.to_owned() });
    }

    #[tokio::test(start_paused = true)]
    async fn keeps_no_boot_when_the_contract_is_unreadable() {
        let studio = Studio::new();
        let garbled = FakeTransport::default().answer(CONTRACT, &[r#"{"boot":"x"}"#], &[], 0);
        let view = probe(&studio.state, &answering(garbled, Err(asleep())), studio.id).await.expect("probed");
        assert_eq!(view, ProbeView::Answers { route: ADDRESS.to_owned() });
        assert_eq!(studio.state.seen_boots(), HashMap::new());
    }

    #[tokio::test(start_paused = true)]
    async fn lists_the_error_of_every_route_when_none_answers() {
        let studio = with_the_laptop().await;
        let launcher = answering(refusing(Error::Timeout), Err(asleep()));
        let view = probe(&studio.state, &launcher, studio.id).await.expect("probed");
        let failures = vec![failure(ADDRESS, &Error::Timeout), failure(LAPTOP_ADDRESS, &asleep())];
        assert_eq!(view, ProbeView::NoAnswer { failures });
        assert_eq!(studio.state.seen_boots(), HashMap::new());
    }

    #[tokio::test(start_paused = true)]
    async fn says_it_has_no_token_when_no_route_has_one() {
        let studio = Studio::new();
        tokenless(&studio, ADDRESS);
        let reloaded = studio.reloaded();
        let view = probe(&reloaded, &answering(contracted(PROBED), Err(asleep())), studio.id).await.expect("probed");
        assert_eq!(view, ProbeView::NoToken);
    }

    #[tokio::test(start_paused = true)]
    async fn tells_a_missing_token_apart_when_another_route_fails() {
        let studio = with_the_laptop().await;
        tokenless(&studio, ADDRESS);
        let reloaded = studio.reloaded();
        let view = probe(&reloaded, &answering(contracted(PROBED), Err(asleep())), studio.id).await.expect("probed");
        let failures = vec![failure(ADDRESS, &Error::NoToken), failure(LAPTOP_ADDRESS, &asleep())];
        assert_eq!(view, ProbeView::NoAnswer { failures });
    }

    #[tokio::test(start_paused = true)]
    async fn says_the_machine_is_unknown() {
        let studio = Studio::new();
        let result = probe(&studio.state, &answering(contracted(PROBED), Err(asleep())), MachineId(99)).await;
        assert_eq!(result.map_err(|error| error.code), Err(ErrorCode::UnknownMachine));
    }

    #[rstest]
    #[case::no_routes(PickError::NoRoutes, ProbeView::NoAnswer { failures: Vec::new() })]
    #[case::only_tokenless(
        PickError::AllFailed(vec![(route().address().clone(), Error::NoToken)]),
        ProbeView::NoToken
    )]
    #[case::forgotten_by_cornercase(
        PickError::AllFailed(vec![(route().address().clone(), Error::NotPaired), (cli_route(), Error::Timeout)]),
        ProbeView::NotPaired
    )]
    #[case::changed_certificate(
        PickError::AllFailed(vec![(route().address().clone(), Error::CertificateChanged), (cli_route(), Error::Timeout)]),
        ProbeView::PairAgain { error: Error::CertificateChanged.into() }
    )]
    #[case::forgotten_before_a_changed_certificate(
        PickError::AllFailed(vec![(route().address().clone(), Error::CertificateChanged), (cli_route(), Error::NotPaired)]),
        ProbeView::NotPaired
    )]
    #[case::paired_in_clear(
        PickError::AllFailed(vec![(route().address().clone(), Error::Unencrypted), (cli_route(), Error::Unencrypted)]),
        ProbeView::PairAgain { error: Error::Unencrypted.into() }
    )]
    #[case::paired_in_clear_beside_a_tokenless_route(
        PickError::AllFailed(vec![(route().address().clone(), Error::NoToken), (cli_route(), Error::Unencrypted)]),
        ProbeView::PairAgain { error: Error::Unencrypted.into() }
    )]
    #[case::paired_in_clear_beside_an_unreachable_route(
        PickError::AllFailed(vec![(route().address().clone(), Error::Unencrypted), (cli_route(), Error::Timeout)]),
        ProbeView::NoAnswer { failures: vec![failure(ADDRESS, &Error::Unencrypted), failure(&cli_route().to_string(), &Error::Timeout)] }
    )]
    fn reads_a_failed_pick(#[case] error: PickError, #[case] expected: ProbeView) {
        assert_eq!(failed(error), expected);
    }
}

fn same(studio: &Studio, why: SameWhy) -> MatchFound {
    MatchFound::Same { machine: studio.id.0, name: "studio".to_owned(), why }
}

fn by_host_names(found: MatchFound, checked: bool) -> MatchView {
    MatchView { found, checked, reach: ReachView::default() }
}

async fn matched(studio: &Studio, launcher: &Launcher, url: &str, name: &str) -> MatchView {
    matching(&studio.state, launcher, url, name).await.expect("matched")
}

mod matching_a_url {
    use super::*;

    #[rstest]
    #[case::by_address(STUDIO, "desk", SameWhy::Address)]
    #[case::by_one_lan_address_of_a_code(
        "wss://studio.lan:9000/?code=5e6f7a8b&also=desk.lan&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO",
        "desk",
        SameWhy::Address
    )]
    #[case::by_name(LAPTOP, " Studio ", SameWhy::Name)]
    #[tokio::test(start_paused = true)]
    async fn finds_the_same_machine(#[case] url: &str, #[case] name: &str, #[case] why: SameWhy) {
        let studio = Studio::new();
        let view = matched(&studio, &answering(contracted(BOOT), Ok(contracted(PROBED))), url, name).await;
        assert_eq!(view, by_host_names(same(&studio, why), true));
    }

    #[tokio::test(start_paused = true)]
    async fn finds_it_by_the_boot_of_a_machine_probed_before() {
        let studio = Studio::new();
        let launcher = answering(contracted(PROBED), Ok(contracted(PROBED)));
        probe(&studio.state, &launcher, studio.id).await.expect("probed");
        let view = matched(&studio, &launcher, LAPTOP, "desk").await;
        assert_eq!(view, by_host_names(same(&studio, SameWhy::Boot), true));
    }

    #[tokio::test(start_paused = true)]
    async fn finds_it_by_the_boot_of_the_active_machine() {
        let studio = Studio::new();
        let (active, _transport) = launcher(serving(&[snapshot(BOOT, 7, "first")]));
        start(&studio.state, Recorder::default(), &active, studio.id).expect("connecting");
        settle().await;
        let view = matched(&studio, &answering(contracted(PROBED), Ok(contracted(BOOT))), LAPTOP, "desk").await;
        assert_eq!(view, by_host_names(same(&studio, SameWhy::Boot), true));
    }

    #[tokio::test(start_paused = true)]
    async fn leaves_the_boot_out_when_the_url_does_not_answer() {
        let studio = Studio::new();
        let launcher = answering(contracted(PROBED), Err(asleep()));
        probe(&studio.state, &launcher, studio.id).await.expect("probed");
        let view = matched(&studio, &launcher, LAPTOP, "desk").await;
        assert_eq!(view, by_host_names(MatchFound::None, false));
    }

    #[tokio::test(start_paused = true)]
    async fn finds_none_when_nothing_matches() {
        let studio = Studio::new();
        let view = matched(&studio, &answering(contracted(BOOT), Ok(contracted(PROBED))), LAPTOP, "desk").await;
        assert_eq!(view, by_host_names(MatchFound::None, true));
    }

    #[tokio::test(start_paused = true)]
    async fn answers_the_kinds_of_address_of_a_code_that_matches_nothing() {
        let studio = Studio::new();
        let launcher = answering(contracted(PROBED), Ok(contracted(PROBED)));
        let view = matched(&studio, &launcher, WIFI_AND_TAILNET, "desk").await;
        assert_eq!(view.found, MatchFound::None);
        assert_eq!(view.reach, ReachView { lan: true, tailscale: true });
    }

    #[tokio::test(start_paused = true)]
    async fn answers_the_kinds_of_address_of_a_code_that_matches_a_machine() {
        let studio = Studio::new();
        let launcher = answering(contracted(PROBED), Ok(contracted(PROBED)));
        let view = matched(&studio, &launcher, WIFI_AND_TAILNET, "studio").await;
        assert_eq!(view.found, same(&studio, SameWhy::Name));
        assert_eq!(view.reach, ReachView { lan: true, tailscale: true });
    }

    #[tokio::test(start_paused = true)]
    async fn answers_an_address_without_asking_the_url() {
        let studio = Studio::new();
        let view = matched(&studio, &answering(refusing(asleep()), Err(asleep())), STUDIO, "desk").await;
        assert_eq!(view, by_host_names(same(&studio, SameWhy::Address), true));
    }

    #[rstest]
    #[case::already_saved(STUDIO, NEW_SECRET, false)]
    #[case::by_a_tailscale_address(TAILSCALE, OTHER_SECRET, true)]
    #[case::by_every_address_of_the_code(
        "wss://studio.lan:9000/?code=5e6f7a8b&also=laptop.lan&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO",
        OTHER_SECRET,
        false
    )]
    #[tokio::test(start_paused = true)]
    async fn merges_into_the_machine_it_surely_is_without_asking_the_url(
        #[case] code: &str,
        #[case] secret: &'static str,
        #[case] tailscale: bool,
    ) {
        let studio = with_the_laptop().await;
        let launcher = answering(contracted(BOOT), Err(asleep()));
        merge(&studio.state, Recorder::default(), &launcher, studio.id, TAILSCALE)
            .await
            .expect("the tailscale route is added");
        let asking = answering_paired(refusing(asleep()), Err(asleep()), secret);
        let view = matched(&studio, &asking, code, "desk").await;
        let found = MatchFound::Merge { machine: studio.id.0, name: "studio".to_owned() };
        assert_eq!(view, MatchView { found, checked: true, reach: ReachView { lan: false, tailscale } });
    }

    #[tokio::test(start_paused = true)]
    async fn still_asks_the_url_after_a_name_match() {
        let studio = Studio::new();
        let view = matched(&studio, &answering(contracted(BOOT), Err(asleep())), LAPTOP, "Studio").await;
        assert_eq!(view, by_host_names(same(&studio, SameWhy::Name), false));
    }

    #[tokio::test(start_paused = true)]
    async fn saves_nothing() {
        let studio = Studio::new();
        let before = list(&studio.state).expect("listed");
        matched(&studio, &answering(contracted(BOOT), Ok(contracted(PROBED))), LAPTOP, "desk").await;
        assert_eq!(list(&studio.reloaded()).expect("listed"), before);
        assert_eq!(studio.state.seen_boots(), HashMap::new());
    }

    #[tokio::test(start_paused = true)]
    async fn refuses_a_url_that_is_not_a_route() {
        let studio = Studio::new();
        let launcher = answering(contracted(BOOT), Err(asleep()));
        let result = matching(&studio.state, &launcher, "http://laptop.lan:9000/?code=0f1e", "desk").await;
        assert_eq!(result.map_err(|error| error.code), Err(ErrorCode::RouteScheme));
    }
}

mod matching_a_pairing_code {
    use super::*;

    const DESK: &str =
        "wss://desk.lan:47682/?code=0f1e2d3c4b5a69788796a5b4c3d2e1f0&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";

    type Asked = Arc<Mutex<Vec<Route>>>;

    fn asking(fake: FakeTransport) -> (Launcher, Asked) {
        let transport: Arc<dyn Transport> = Arc::new(fake);
        let asked = Asked::default();
        let seen = Arc::clone(&asked);
        let launcher = Launcher::new(
            move |route: &Route| {
                seen.lock().unwrap_or_else(PoisonError::into_inner).push(route.clone());
                Ok(Arc::clone(&transport))
            },
            |task| JoinHandle::Tokio(tokio::spawn(task)),
        );
        (launcher, asked)
    }

    #[tokio::test(start_paused = true)]
    async fn pairs_first_and_asks_the_machine_with_the_secret_it_got() {
        let studio = Studio::new();
        let (launcher, asked) = asking(contracted(PROBED));
        let (launcher, pairings) = pairing(launcher, Ok(SECRET));
        let view = matched(&studio, &launcher, DESK, "desk").await;
        assert_eq!(view, by_host_names(MatchFound::None, true));
        assert_eq!(pairings.load(Ordering::SeqCst), 1);
        assert_eq!(*asked.lock().unwrap_or_else(PoisonError::into_inner), paired_routes(DESK));
    }

    #[tokio::test(start_paused = true)]
    async fn pairs_once_for_a_code_it_already_redeemed() {
        let studio = Studio::new();
        let (launcher, pairings) = pairing(answering(contracted(PROBED), Err(asleep())), Ok(SECRET));
        matched(&studio, &launcher, DESK, "desk").await;
        matched(&studio, &launcher, &format!(" {DESK} "), "desk").await;
        assert_eq!(pairings.load(Ordering::SeqCst), 1);
    }

    #[tokio::test(start_paused = true)]
    async fn keeps_the_secret_in_memory_and_saves_nothing() {
        let studio = Studio::new();
        let before = list(&studio.state).expect("listed");
        let (launcher, _) = pairing(answering(contracted(PROBED), Err(asleep())), Ok(SECRET));
        matched(&studio, &launcher, DESK, "desk").await;
        assert_eq!(list(&studio.reloaded()).expect("listed"), before);
        assert_eq!(studio.state.secret_of(DESK), Some(Token::fake(SECRET)));
    }

    #[tokio::test(start_paused = true)]
    async fn says_why_the_machine_did_not_pair_and_keeps_no_secret() {
        let studio = Studio::new();
        let refused = Err(PairError::Answered(Error::PairingRefused));
        let (launcher, _) = pairing(answering(contracted(PROBED), Err(asleep())), refused);
        let error = matching(&studio.state, &launcher, DESK, "desk").await.expect_err("the code is refused");
        assert_eq!(error.code, ErrorCode::PairingRefused);
        assert!(!error.message.contains(PAIRING_CODE), "{}", error.message);
        assert_eq!(studio.state.secret_of(DESK), None);
    }
}

mod the_boots_seen {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn include_the_one_the_active_machine_reports() {
        let studio = Studio::new();
        let (launcher, _transport) = launcher(serving(&[snapshot(BOOT, 7, "first")]));
        start(&studio.state, Recorder::default(), &launcher, studio.id).expect("connecting");
        settle().await;
        assert_eq!(studio.state.seen_boots(), HashMap::from([(studio.id, BOOT.to_owned())]));
    }

    #[tokio::test(start_paused = true)]
    async fn prefer_the_active_machine_to_an_older_probe() {
        let studio = Studio::new();
        probe(&studio.state, &answering(contracted(PROBED), Err(asleep())), studio.id).await.expect("probed");
        let (launcher, _transport) = launcher(serving(&[snapshot(BOOT, 7, "first")]));
        start(&studio.state, Recorder::default(), &launcher, studio.id).expect("connecting");
        settle().await;
        assert_eq!(studio.state.seen_boots(), HashMap::from([(studio.id, BOOT.to_owned())]));
    }

    #[test]
    fn are_none_at_first() {
        assert_eq!(Studio::new().state.seen_boots(), HashMap::new());
    }
}

mod over_ipc {
    use super::*;

    #[test]
    fn says_a_machine_without_a_token_has_none() {
        let studio = Studio::new();
        tokenless(&studio, ADDRESS);
        let ipc = Ipc::new(studio.reloaded());
        let answer = ipc.invoke("machine_probe", json!({ "id": studio.id.0 }));
        assert_eq!(answer, Ok(json!({ "state": "no_token" })));
    }

    #[test]
    fn refuses_to_match_a_url_without_a_code() {
        let ipc = Ipc::new(Studio::new().state);
        let answer = ipc.invoke("machine_match", json!({ "code": ADDRESS, "name": "desk" })).expect_err("no code");
        assert_eq!(answer["code"], "route_unencrypted");
        let answer = ipc.invoke("machine_match", json!({ "code": "wss://studio.lan:9000/", "name": "desk" }));
        assert_eq!(answer.expect_err("no code")["code"], "route_no_code");
    }

    #[test]
    fn refuses_an_unknown_machine() {
        let ipc = Ipc::new(Studio::new().state);
        let answer = ipc.invoke("machine_probe", json!({ "id": 99 })).expect_err("unknown");
        assert_eq!(answer["code"], "unknown_machine");
    }
}

mod the_demo {
    use std::sync::atomic::AtomicUsize;

    use super::*;
    use crate::commands::demo::enter;
    use crate::state::DEMO;
    use crate::test_util::spawned;

    fn counting_refusals() -> (Launcher, Arc<AtomicUsize>) {
        let asked = Arc::new(AtomicUsize::new(0));
        let counted = Arc::clone(&asked);
        let transports = move |_: &Route| {
            counted.fetch_add(1, Ordering::SeqCst);
            Err(asleep())
        };
        (Launcher::new(transports, spawned), asked)
    }

    #[tokio::test(start_paused = true)]
    async fn answers_with_no_address_and_asks_no_transport() {
        let studio = Studio::new();
        enter(&studio.state, Recorder::default(), spawned, 0);
        let (launcher, asked) = counting_refusals();

        let probed = probe(&studio.state, &launcher, DEMO).await.expect("the demo is probed");

        assert_eq!(probed, ProbeView::Answers { route: String::new() });
        assert_eq!(asked.load(Ordering::SeqCst), 0);
    }

    #[tokio::test(start_paused = true)]
    async fn still_asks_the_other_machines() {
        let studio = Studio::new();
        enter(&studio.state, Recorder::default(), spawned, 0);
        let (launcher, asked) = counting_refusals();

        let probed = probe(&studio.state, &launcher, studio.id).await.expect("the studio is probed");

        assert!(matches!(probed, ProbeView::NoAnswer { .. }), "{probed:?}");
        assert_ne!(asked.load(Ordering::SeqCst), 0);
    }

    #[tokio::test(start_paused = true)]
    async fn is_unknown_outside_it() {
        let studio = Studio::new();
        let (launcher, asked) = counting_refusals();
        let error = probe(&studio.state, &launcher, DEMO).await.expect_err("there is no demo");
        assert_eq!(error, CommandError::from(Error::UnknownMachine));
        assert_eq!(asked.load(Ordering::SeqCst), 0);
    }
}
