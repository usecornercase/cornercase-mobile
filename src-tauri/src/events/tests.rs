use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use cornercase_core::cli::changes::Mode;
use cornercase_core::cli::surface::{Colours, Modes, Size};
use cornercase_core::machines::Machine;
use cornercase_core::machines::pick::PickConfig;
use cornercase_core::machines::route::Route;
use cornercase_core::protocol::{APP_ROUTES, USAGE_EXIT};
use cornercase_core::terminal::question::Choice;
use cornercase_core::transport::Transport;
use cornercase_core::transport::fake::FakeTransport;
use rstest::rstest;
use serde_json::{Value, json};
use tokio::time;

use super::*;
use crate::secrets::{mock_store, on_mock};
use crate::state::AppState;
use crate::test_util::{
    APP, BOOT, CONTRACT, EVENTS, Ipc, PAIRING, PAIRING_CODE, Recorder, STATUS, Studio, TOKEN, changed, code_at,
    connected, contracted, heard, paired_routes, route, serving, settle, snapshot,
};

const RESTARTED: &str = "5152-1770000100";
const NO_FOLDER: Result<PathBuf, &str> = Err("no home folder");
const HEARD: &str = "2026-10-16T09:30:00.123Z";
const SINCE: &str = "2026-11-28T10:46:03.123Z";
const LAN_HOST: &str = "studio.lan";
const TAILSCALE_HOST: &str = "100.101.102.103";
const TAILSCALE: &str = "ws://100.101.102.103:9000/";

type Row = (Option<String>, Option<String>);

fn by_call(fake: FakeTransport, argv: &'static [&'static str], answers: Vec<FakeTransport>) -> FakeTransport {
    let answers: Vec<Arc<FakeTransport>> = answers.into_iter().map(Arc::new).collect();
    let calls = AtomicUsize::new(0);
    fake.script(argv, move |stdin, out| {
        let call = calls.fetch_add(1, Ordering::SeqCst);
        let answer = Arc::clone(answers.get(call).or(answers.last()).expect("an answer for every call"));
        let argv = argv.iter().map(|&word| word.to_owned()).collect();
        async move { answer.run(argv, stdin, out).await }
    })
}

fn restarting() -> FakeTransport {
    restarting_after(first_watch(), vec![FakeTransport::default().open(APP, &[])])
}

fn first_watch() -> FakeTransport {
    FakeTransport::default().answer(STATUS, &[&snapshot(BOOT, 7, "first")], &[], 0)
}

fn restarting_after(first: FakeTransport, apps: Vec<FakeTransport>) -> FakeTransport {
    let contracts = vec![contracted(BOOT), contracted(RESTARTED)];
    let watches = vec![first, FakeTransport::default().open(STATUS, &[])];
    let fake = FakeTransport::default().open(EVENTS, &[]);
    by_call(by_call(by_call(fake, CONTRACT, contracts), STATUS, watches), APP, apps)
}

fn later(fake: FakeTransport, argv: &'static [&'static str], lines: &[String]) -> FakeTransport {
    let lines: Vec<&str> = lines.iter().map(String::as_str).collect();
    slow(fake, argv, FakeTransport::default().open(argv, &lines))
}

fn slow(fake: FakeTransport, argv: &'static [&'static str], late: FakeTransport) -> FakeTransport {
    let late = Arc::new(late);
    fake.script(argv, move |stdin, out| {
        let late = Arc::clone(&late);
        let argv = argv.iter().map(|&word| word.to_owned()).collect();
        async move {
            time::sleep(Duration::from_secs(5)).await;
            late.run(argv, stdin, out).await
        }
    })
}

fn one_by_one(snapshots: &[String]) -> FakeTransport {
    let mut watches: Vec<FakeTransport> =
        snapshots.iter().map(|snapshot| FakeTransport::default().answer(STATUS, &[snapshot], &[], 0)).collect();
    watches.push(FakeTransport::default().open(STATUS, &[]));
    by_call(serving(&[]), STATUS, watches)
}

fn forwarded(recorder: &Recorder) -> usize {
    let lists = recorder.scheduled().len() + recorder.todos().len() + recorder.bots().len();
    recorder.connections().len() + recorder.agents().len() + lists
}

fn app_with(revision: u64, todos: &Value) -> String {
    json!({ "boot": BOOT, "revision": revision, "version": "app", "todos": todos }).to_string()
}

fn apps_one_by_one(fake: FakeTransport, lines: &[String]) -> FakeTransport {
    let mut apps: Vec<FakeTransport> =
        lines.iter().map(|line| FakeTransport::default().answer(APP, &[line], &[], 0)).collect();
    apps.push(FakeTransport::default().open(APP, &[]));
    by_call(fake, APP, apps)
}

fn with_claude(revision: u64, status: &str) -> String {
    let pane = json!({ "id": 4, "agent": "claude", "status": status });
    let tab = json!({ "id": 3, "name": "claude", "panes": [pane] });
    let workspace = json!({ "id": 2, "name": "default", "tabs": [tab] });
    let project = json!({ "id": 1, "name": "shop", "workspaces": [workspace] });
    json!({ "boot": BOOT, "revision": revision, "version": "first", "projects": [project] }).to_string()
}

fn with_claude_since(revision: u64, status: &str, since: &str) -> String {
    let mut snapshot: Value = serde_json::from_str(&with_claude(revision, status)).expect("a snapshot with claude");
    snapshot["projects"][0]["workspaces"][0]["tabs"][0]["panes"][0]["since"] = since.into();
    snapshot.to_string()
}

fn status_event(to: &str) -> String {
    json!({
        "time": HEARD, "event": "status", "agent": "claude", "from": "working", "to": to,
        "project": 1, "workspace": 2, "tab": 3, "pane": 4,
    })
    .to_string()
}

fn store_of(id: MachineId, fake: FakeTransport) -> (Store, impl Future<Output = ()> + Send + 'static) {
    let transport: Arc<dyn Transport> = Arc::new(fake);
    let machine = Machine { id, name: "studio".to_owned(), routes: vec![route()], last_route: None };
    Store::new(machine, move |_: &Route| Ok(Arc::clone(&transport)), PickConfig::default())
}

fn forwarding(id: MachineId, store: &Store, changes: Changes, machines: SharedMachines) -> Recorder {
    let recorder = Recorder::default();
    tokio::spawn(forward(id, store.clone(), changes, machines, recorder.clone()));
    recorder
}

fn watching(id: MachineId, fake: FakeTransport, machines: SharedMachines) -> (Store, Recorder) {
    let (store, driver) = store_of(id, fake);
    let recorder = forwarding(id, &store, store.changes(), machines);
    tokio::spawn(driver);
    (store, recorder)
}

fn telling(fake: FakeTransport, hosts: &[&str]) -> FakeTransport {
    let routes: Vec<Value> = hosts.iter().map(|host| json!({ "host": host, "port": 9000 })).collect();
    fake.answer(APP_ROUTES, &[&json!({ "routes": routes }).to_string()], &[], 0)
}

fn tailscale() -> Route {
    paired_routes(&code_at(TAILSCALE, PAIRING_CODE)).remove(0)
}

fn saved_routes(studio: &Studio) -> Vec<Route> {
    let saved = studio.reloaded().machines(|machines| Ok(machines.machine(studio.id).cloned()));
    saved.expect("the machines load").expect("the studio is saved").routes
}

fn lan_then_tailscale(id: MachineId, machines: SharedMachines) -> (Store, Recorder) {
    let lan = telling(serving(&[snapshot(BOOT, 7, "first")]), &[LAN_HOST, TAILSCALE_HOST]);
    let lan: Arc<dyn Transport> = Arc::new(by_call(lan, CONTRACT, vec![contracted(BOOT), FakeTransport::default()]));
    let tailscale: Arc<dyn Transport> =
        Arc::new(telling(serving(&[snapshot(BOOT, 8, "first")]), &[LAN_HOST, TAILSCALE_HOST]));
    let machine = Machine { id, name: "studio".to_owned(), routes: vec![route()], last_route: None };
    let transports = move |asked: &Route| match asked.address().to_string().as_str() {
        TAILSCALE => Ok(Arc::clone(&tailscale)),
        _ => Ok(Arc::clone(&lan)),
    };
    let (store, driver) = Store::new(machine, transports, PickConfig::default());
    let recorder = forwarding(id, &store, store.changes(), machines);
    tokio::spawn(driver);
    (store, recorder)
}

fn closed_terminal() -> Emitted {
    Emitted::Terminal(TerminalChanged {
        machine: 7,
        tab: 3,
        pane: None,
        size: Size::default(),
        cursor: None,
        colours: Colours::default(),
        modes: Modes::default(),
        replaced: false,
        rows: BTreeMap::new(),
        closed: true,
        unfitted: false,
    })
}

fn closed_terminal_json() -> Value {
    let colours = json!({ "fg": null, "bg": null, "cursor": null, "palette": {} });
    let size = json!({ "cols": 0, "rows": 0 });
    let modes = json!({ "mouse": "none", "mouse_encoding": "default", "alternate_screen": false,
        "alternate_scroll": false, "bracketed_paste": false, "application_cursor": false, "focus_events": false,
        "kitty_keyboard": 0 });
    json!({ "machine": 7, "tab": 3, "pane": null, "size": size, "cursor": null, "colours": colours,
        "modes": modes, "replaced": false, "rows": {}, "closed": true, "unfitted": false })
}

fn asked() -> Emitted {
    let options = vec![Choice { number: 1, label: "Yes".to_owned() }, Choice { number: 2, label: "No".to_owned() }];
    Emitted::Question(QuestionChanged {
        machine: 7,
        tab: 3,
        pane: 4,
        colours: Colours::default(),
        rows: Vec::new(),
        options,
        card: None,
        closed: false,
    })
}

fn asked_json() -> Value {
    let colours = json!({ "fg": null, "bg": null, "cursor": null, "palette": {} });
    let options = json!([{ "number": 1, "label": "Yes" }, { "number": 2, "label": "No" }]);
    json!({ "machine": 7, "tab": 3, "pane": 4, "colours": colours, "rows": [], "options": options, "card": null,
        "closed": false })
}

fn closed_changes() -> Emitted {
    Emitted::Changes(ChangesChanged { machine: 7, workspace: 2, mode: Mode::Commits, summary: None, closed: true })
}

fn closed_changes_json() -> Value {
    json!({ "machine": 7, "workspace": 2, "mode": "commits", "summary": null, "closed": true })
}

fn watched(id: MachineId, fake: FakeTransport, machines: SharedMachines) -> Recorder {
    watching(id, fake, machines).1
}

fn rows(recorder: &Recorder) -> Vec<Option<Vec<Row>>> {
    let row = |row: AgentRow| (row.status, row.since);
    recorder.agents().into_iter().map(|changed| changed.agents.map(|it| it.into_iter().map(row).collect())).collect()
}

fn claude(status: &str, since: Option<&str>) -> Vec<Row> {
    vec![(Some(status.to_owned()), since.map(str::to_owned))]
}

mod the_forwarder {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn announces_the_connection_and_saves_the_route_that_worked() {
        let studio = Studio::new();
        let recorder = watched(studio.id, serving(&[snapshot(BOOT, 7, "first")]), studio.state.shared_machines());
        settle().await;
        let expected = [changed(studio.id, ConnectionView::Connecting), changed(studio.id, connected())];
        assert_eq!(recorder.connections(), expected);
        let remembered = studio.reloaded().machines(|machines| Ok(machines.machine(studio.id).cloned()));
        let last_route = remembered.expect("the machines load").and_then(|machine| machine.last_route);
        assert_eq!(last_route, Some(route().address().clone()));
    }

    #[tokio::test(start_paused = true)]
    async fn sends_only_the_connection_the_agents_the_scheduled_entries_the_todos_and_the_bots() {
        let studio = Studio::new();
        let recorder = watched(studio.id, serving(&[snapshot(BOOT, 7, "first")]), studio.state.shared_machines());
        settle().await;
        assert!(recorder.toasts().is_empty(), "{:?}", recorder.toasts());
        let agents = AgentsChanged { machine: studio.id.0, agents: Some(Vec::new()) };
        assert_eq!(recorder.agents(), [agents]);
        let scheduled = ScheduledChanged { machine: studio.id.0, entries: Some(Vec::new()) };
        assert_eq!(recorder.scheduled(), [scheduled]);
        assert_eq!(recorder.todos(), [TodosChanged { machine: studio.id.0, todos: Some(Vec::new()) }]);
        assert_eq!(recorder.bots(), [BotsChanged { machine: studio.id.0, bots: Some(Vec::new()) }]);
        assert_eq!(recorder.all().len(), forwarded(&recorder));
    }

    #[tokio::test(start_paused = true)]
    async fn sends_the_agents_once_for_a_burst_nobody_read_yet() {
        let studio = Studio::new();
        let burst = [with_claude(7, "working"), with_claude(8, "waiting"), with_claude(9, "done")];
        let (store, driver) = store_of(studio.id, serving(&burst));
        let changes = store.changes();
        tokio::spawn(driver);
        settle().await;
        let recorder = forwarding(studio.id, &store, changes, studio.state.shared_machines());
        settle().await;
        assert_eq!(rows(&recorder), [Some(claude("done", None))]);
    }

    #[tokio::test(start_paused = true)]
    async fn turns_a_warning_into_a_toast_without_the_token_or_what_was_typed() {
        let studio = Studio::new();
        let broken = format!(r#"{{"token": {TOKEN}, "typed": "rm -rf ~"#);
        let recorder =
            watched(studio.id, serving(&[broken, snapshot(BOOT, 7, "first")]), studio.state.shared_machines());
        settle().await;
        let toasts = recorder.toasts();
        assert!(matches!(&toasts[..], [Toast { level: ToastLevel::Error, .. }]), "{toasts:?}");
        assert!(toasts.iter().all(|toast| !toast.message.contains(TOKEN) && !toast.message.contains("rm -rf")));
    }

    #[tokio::test(start_paused = true)]
    async fn says_why_the_route_that_worked_was_not_saved() {
        let state = AppState::load(NO_FOLDER, &on_mock(mock_store()), Arc::new(on_mock(mock_store())));
        let id = MachineId(5);
        let recorder = watched(id, serving(&[snapshot(BOOT, 7, "first")]), state.shared_machines());
        settle().await;
        assert_eq!(recorder.connections(), [changed(id, ConnectionView::Connecting), changed(id, connected())]);
        assert_eq!(recorder.toasts(), [Toast::error("the app has no folder for its data: no home folder")]);
    }
}

mod learning_the_routes {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn saves_the_address_the_machine_lacked_with_the_token_of_the_route_that_won() {
        let studio = Studio::new();
        let fake = telling(serving(&[snapshot(BOOT, 7, "first")]), &[LAN_HOST, TAILSCALE_HOST]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(saved_routes(&studio), [route(), tailscale()]);
        assert_eq!(
            recorder.connections(),
            [changed(studio.id, ConnectionView::Connecting), changed(studio.id, connected())]
        );
    }

    #[tokio::test(start_paused = true)]
    async fn lets_the_store_race_the_learned_address_once_the_network_changes() {
        let studio = Studio::new();
        let (store, recorder) = lan_then_tailscale(studio.id, studio.state.shared_machines());
        settle().await;
        store.network_changed();
        settle().await;
        let over_tailscale = ConnectionView::Connected { route: TAILSCALE.to_owned() };
        assert_eq!(recorder.connections().last(), Some(&changed(studio.id, over_tailscale)));
        assert_eq!(saved_routes(&studio), [route(), tailscale()]);
    }

    #[tokio::test(start_paused = true)]
    async fn adds_an_address_once_however_often_the_machine_tells_it() {
        let studio = Studio::new();
        let (store, _driver) = store_of(studio.id, serving(&[]));
        let transport: Arc<dyn Transport> =
            Arc::new(telling(FakeTransport::default(), &[TAILSCALE_HOST, TAILSCALE_HOST]));
        for _ in 0..2 {
            learn(studio.id, Arc::clone(&transport), route(), store.clone(), studio.state.shared_machines()).await;
        }
        assert_eq!(saved_routes(&studio), [route(), tailscale()]);
    }

    #[tokio::test(start_paused = true)]
    async fn saves_the_addresses_a_machine_paired_with_cornercase_tells_with_its_secret() {
        let studio = Studio::new();
        let paired = paired_routes(PAIRING);
        let merged = studio.state.machines(|machines| machines.merge(studio.id, &paired).map_err(CommandError::from));
        merged.expect("the paired routes are merged");
        let (store, _driver) = store_of(studio.id, serving(&[]));
        let told =
            json!({ "routes": [{ "host": LAN_HOST, "port": 47682 }, { "host": TAILSCALE_HOST, "port": 47682 }] });
        let transport: Arc<dyn Transport> =
            Arc::new(FakeTransport::default().answer(APP_ROUTES, &[&told.to_string()], &[], 0));
        learn(studio.id, transport, paired[0].clone(), store, studio.state.shared_machines()).await;
        let tailscale = paired_routes(&format!(
            "wss://{TAILSCALE_HOST}:47682/?code={PAIRING_CODE}&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO"
        ));
        assert_eq!(saved_routes(&studio), [vec![route()], paired, tailscale].concat());
    }

    #[rstest]
    #[case::refused(serving(&[snapshot(BOOT, 7, "first")]).answer(APP_ROUTES, &[], &["unknown operation app-routes"], USAGE_EXIT))]
    #[case::not_json(serving(&[snapshot(BOOT, 7, "first")]).answer(APP_ROUTES, &["usage"], &[], 0))]
    #[case::unanswered(serving(&[snapshot(BOOT, 7, "first")]))]
    #[tokio::test(start_paused = true)]
    async fn stays_quiet_with_a_cornercase_that_does_not_know_the_request(#[case] fake: FakeTransport) {
        let studio = Studio::new();
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(recorder.all().len(), forwarded(&recorder));
        assert_eq!(
            recorder.connections(),
            [changed(studio.id, ConnectionView::Connecting), changed(studio.id, connected())]
        );
        assert_eq!(saved_routes(&studio), [route()]);
    }

    #[tokio::test(start_paused = true)]
    async fn keeps_forwarding_while_cornercase_has_not_told_them() {
        let studio = Studio::new();
        let fake = one_by_one(&[with_claude(7, "working"), with_claude(8, "waiting")]).open(APP_ROUTES, &[]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(rows(&recorder), [Some(claude("working", None)), Some(claude("waiting", None))]);
    }
}

mod the_agents {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn are_sent_once_while_the_snapshots_keep_the_same_rows() {
        let studio = Studio::new();
        let fake = one_by_one(&[with_claude(7, "working"), with_claude(8, "working")]);
        let (store, recorder) = watching(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(store.session().map(|session| session.revision), Some(8));
        assert_eq!(rows(&recorder), [Some(claude("working", None))]);
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_again_when_an_agent_changes_its_status() {
        let studio = Studio::new();
        let fake = one_by_one(&[with_claude(7, "working"), with_claude(8, "waiting")]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(rows(&recorder), [Some(claude("working", None)), Some(claude("waiting", None))]);
    }

    #[tokio::test(start_paused = true)]
    async fn carry_the_since_of_the_snapshot_from_the_first() {
        let studio = Studio::new();
        let recorder =
            watched(studio.id, serving(&[with_claude_since(7, "waiting", SINCE)]), studio.state.shared_machines());
        settle().await;
        assert_eq!(rows(&recorder), [Some(claude("waiting", Some(SINCE)))]);
    }

    #[tokio::test(start_paused = true)]
    async fn keep_the_since_of_the_snapshot_through_a_dropped_event() {
        let studio = Studio::new();
        let dropped = json!({ "time": HEARD, "event": "dropped", "count": 3 }).to_string();
        let fake =
            later(serving(&[with_claude_since(7, "waiting", SINCE)]), EVENTS, &[status_event("waiting"), dropped]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(rows(&recorder), [Some(claude("waiting", Some(SINCE)))]);
    }

    #[rstest]
    #[case::status(serde_json::from_str(&status_event("waiting")).expect("a status event"))]
    #[case::opened(json!({ "time": HEARD, "event": "opened", "kind": "tab", "project": 1, "workspace": 2, "tab": 3 }))]
    #[case::notice(json!({
        "time": HEARD, "event": "notice", "token": "cc-ab12cd-3", "agent": "claude", "status": "waiting",
        "place": "shop › default", "message": "claude needs you in shop › default", "panes": [4],
        "project": 1, "workspace": 2,
    }))]
    #[tokio::test(start_paused = true)]
    async fn are_not_sent_again_for_an_event_that_touches_no_row(#[case] event: Value) {
        let studio = Studio::new();
        let fake = later(serving(&[with_claude(7, "waiting")]), EVENTS, &[event.to_string()]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(rows(&recorder), [Some(claude("waiting", None))]);
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_as_none_after_a_restart() {
        let studio = Studio::new();
        let recorder = watched(studio.id, restarting(), studio.state.shared_machines());
        settle().await;
        assert_eq!(rows(&recorder), [Some(Vec::new()), None]);
    }
}

mod the_todos {
    use super::*;

    fn item(id: u64, text: &str, done: bool) -> TodoItem {
        TodoItem { id, text: text.to_owned(), done }
    }

    fn pending() -> Value {
        json!([{ "id": 1, "text": "Clean the old worktrees", "done": false }])
    }

    fn texts(recorder: &Recorder) -> Vec<Option<Vec<TodoItem>>> {
        recorder.todos().into_iter().map(|changed| changed.todos).collect()
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_when_the_app_line_comes() {
        let studio = Studio::new();
        let fake = apps_one_by_one(serving(&[snapshot(BOOT, 7, "first")]), &[app_with(1, &pending())]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        let todos = TodosChanged { machine: studio.id.0, todos: Some(vec![item(1, "Clean the old worktrees", false)]) };
        assert_eq!(recorder.todos(), [todos]);
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_once_while_the_app_lines_keep_the_same_items() {
        let studio = Studio::new();
        let lines = [app_with(1, &pending()), app_with(2, &pending())];
        let fake = apps_one_by_one(serving(&[snapshot(BOOT, 7, "first")]), &lines);
        let (store, recorder) = watching(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(store.app().map(|app| app["revision"].clone()), Some(json!(2)));
        assert_eq!(texts(&recorder), [Some(vec![item(1, "Clean the old worktrees", false)])]);
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_again_when_an_item_changes() {
        let studio = Studio::new();
        let checked = json!([{ "id": 1, "text": "Clean the old worktrees", "done": true }]);
        let lines = [app_with(1, &pending()), app_with(2, &checked)];
        let fake = apps_one_by_one(serving(&[snapshot(BOOT, 7, "first")]), &lines);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        let expected = [
            Some(vec![item(1, "Clean the old worktrees", false)]),
            Some(vec![item(1, "Clean the old worktrees", true)]),
        ];
        assert_eq!(texts(&recorder), expected);
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_as_none_after_a_restart() {
        let studio = Studio::new();
        let apps = vec![
            FakeTransport::default().open(APP, &[&app_with(1, &pending())]),
            FakeTransport::default().open(APP, &[]),
        ];
        let fake = restarting_after(slow(FakeTransport::default(), STATUS, first_watch()), apps);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(texts(&recorder), [Some(vec![item(1, "Clean the old worktrees", false)]), None]);
    }
}

mod the_scheduled_entries {
    use super::*;

    type Named = (u64, String);

    fn queued(revision: u64, project: &str) -> String {
        let entry = json!({ "id": 3, "at": 1_797_181_200, "label": "Fix the login", "agent": "claude",
            "state": "pending", "place": { "project": project } });
        json!({ "revision": revision, "version": "app", "boot": BOOT, "todos": [], "queue": [entry] }).to_string()
    }

    fn named(recorder: &Recorder) -> Vec<Option<Vec<Named>>> {
        let names = |entries: Vec<Scheduled>| entries.into_iter().map(|entry| (entry.id, entry.project)).collect();
        recorder.scheduled().into_iter().map(|changed| changed.entries.map(names)).collect()
    }

    fn fix(project: &str) -> Vec<Named> {
        vec![(3, project.to_owned())]
    }

    fn with_path(revision: u64, name: &str) -> String {
        let mut snapshot: Value = serde_json::from_str(&with_claude(revision, "working")).expect("a snapshot");
        snapshot["projects"][0]["path"] = "/home/me/shop".into();
        snapshot["projects"][0]["name"] = name.into();
        snapshot.to_string()
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_once_for_an_app_line() {
        let studio = Studio::new();
        let fake = serving(&[with_claude(7, "working")]).open(APP, &[&queued(1, "/home/me/shop")]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(named(&recorder), [Some(fix("shop"))]);
        assert!(recorder.scheduled().iter().all(|changed| changed.machine == studio.id.0));
    }

    #[tokio::test(start_paused = true)]
    async fn are_not_sent_again_while_the_list_stays_the_same() {
        let studio = Studio::new();
        let lines = [queued(1, "/home/me/shop"), queued(2, "/home/me/shop")];
        let fake = serving(&[with_claude(7, "working")]).open(APP, &[&lines[0], &lines[1]]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(named(&recorder), [Some(fix("shop"))]);
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_again_when_the_session_names_their_project() {
        let studio = Studio::new();
        let fake = serving(&[]).open(APP, &[&queued(1, "/home/me/shop")]);
        let recorder =
            watched(studio.id, later(fake, STATUS, &[with_path(7, "Shop front")]), studio.state.shared_machines());
        settle().await;
        assert_eq!(named(&recorder), [Some(fix("shop")), Some(fix("Shop front"))]);
    }

    #[tokio::test(start_paused = true)]
    async fn are_sent_as_none_after_a_restart() {
        let studio = Studio::new();
        let apps = vec![
            FakeTransport::default().open(APP, &[&queued(1, "/home/me/shop")]),
            FakeTransport::default().open(APP, &[]),
        ];
        let fake = restarting_after(slow(FakeTransport::default(), STATUS, first_watch()), apps);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(named(&recorder), [Some(fix("shop")), None]);
    }
}

mod a_pane_status {
    use super::*;

    async fn panes_heard_after(event: String) -> Vec<Option<u64>> {
        let studio = Studio::new();
        let fake = later(serving(&[with_claude(7, "waiting")]), EVENTS, &[event]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        recorder.pane_statuses().into_iter().map(|changed| changed.pane).collect()
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_for_the_pane_of_a_status_event_without_the_agents_again() {
        let studio = Studio::new();
        let fake = later(serving(&[with_claude(7, "waiting")]), EVENTS, &[status_event("waiting")]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(recorder.pane_statuses(), [PaneStatusChanged { machine: studio.id.0, pane: Some(4) }]);
        assert_eq!(rows(&recorder), [Some(claude("waiting", None))]);
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_for_no_pane_once_some_events_were_dropped() {
        let dropped = json!({ "time": HEARD, "event": "dropped", "count": 3 });
        assert_eq!(panes_heard_after(dropped.to_string()).await, [None]);
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_for_no_pane_when_the_events_are_opened_again() {
        let studio = Studio::new();
        let fake = serving(&[with_claude(7, "waiting")]);
        let (store, recorder) = watching(studio.id, fake, studio.state.shared_machines());
        settle().await;
        assert_eq!(recorder.pane_statuses(), []);
        store.resume_now();
        settle().await;
        assert_eq!(recorder.pane_statuses(), [PaneStatusChanged { machine: studio.id.0, pane: None }]);
    }

    #[rstest]
    #[case::opened(json!({ "time": HEARD, "event": "opened", "kind": "tab", "project": 1, "workspace": 2, "tab": 3 }))]
    #[case::notice(json!({
        "time": HEARD, "event": "notice", "token": "cc-ab12cd-3", "agent": "claude", "status": "waiting",
        "place": "shop › default", "message": "claude needs you in shop › default", "panes": [4],
        "project": 1, "workspace": 2,
    }))]
    #[case::status_without_a_pane(json!({ "time": HEARD, "event": "status", "agent": "claude", "to": "waiting" }))]
    #[tokio::test(start_paused = true)]
    async fn is_not_sent_for_an_event_about_no_agent_pane(#[case] event: Value) {
        assert_eq!(panes_heard_after(event.to_string()).await, []);
    }
}

mod a_last_message {
    use super::*;

    fn last_message(pane: Option<u64>) -> String {
        let mut line = json!({ "time": HEARD, "event": "last-message", "agent": "claude", "project": 1, "workspace": 2, "tab": 3 });
        if let Some(pane) = pane {
            line["pane"] = json!(pane);
        }
        line.to_string()
    }

    async fn heard_after(event: String) -> (MachineId, Recorder) {
        let studio = Studio::new();
        let fake = later(serving(&[with_claude(7, "waiting")]), EVENTS, &[event]);
        let recorder = watched(studio.id, fake, studio.state.shared_machines());
        settle().await;
        (studio.id, recorder)
    }

    #[tokio::test(start_paused = true)]
    async fn is_sent_for_its_pane_without_a_pane_status_or_the_agents() {
        let (machine, recorder) = heard_after(last_message(Some(4))).await;
        assert_eq!(recorder.last_messages(), [LastMessageChanged { machine: machine.0, pane: 4 }]);
        assert_eq!(recorder.pane_statuses(), []);
        assert_eq!(rows(&recorder), [Some(claude("waiting", None))]);
    }

    #[tokio::test(start_paused = true)]
    async fn is_not_sent_without_a_pane() {
        let (_, recorder) = heard_after(last_message(None)).await;
        assert_eq!(recorder.last_messages(), []);
        assert_eq!(recorder.pane_statuses(), []);
    }

    #[tokio::test(start_paused = true)]
    async fn is_not_sent_for_a_status_event() {
        let (_, recorder) = heard_after(status_event("waiting")).await;
        assert_eq!(recorder.last_messages(), []);
    }
}

mod an_event {
    use super::*;

    #[rstest]
    #[case::connection_changed(
        Emitted::Connection(changed(MachineId(7), ConnectionView::Connecting)),
        json!({ "machine": 7, "connection": { "state": "connecting" } })
    )]
    #[case::agents_changed_after_a_restart(
        Emitted::Agents(AgentsChanged { machine: 7, agents: None }),
        json!({ "machine": 7, "agents": null })
    )]
    #[case::todos_changed(
        Emitted::Todos(TodosChanged { machine: 7, todos: Some(vec![TodoItem { id: 3, text: "ship".to_owned(), done: true }]) }),
        json!({ "machine": 7, "todos": [{ "id": 3, "text": "ship", "done": true }] })
    )]
    #[case::scheduled_changed_after_a_restart(
        Emitted::Scheduled(ScheduledChanged { machine: 7, entries: None }),
        json!({ "machine": 7, "entries": null })
    )]
    #[case::pane_status_changed_after_a_drop(
        Emitted::PaneStatus(PaneStatusChanged { machine: 7, pane: None }),
        json!({ "machine": 7, "pane": null })
    )]
    #[case::last_message_changed(
        Emitted::LastMessage(LastMessageChanged { machine: 7, pane: 4 }),
        json!({ "machine": 7, "pane": 4 })
    )]
    #[case::terminal_changed(closed_terminal(), closed_terminal_json())]
    #[case::question_changed(asked(), asked_json())]
    #[case::changes_changed_once_the_workspace_closed(closed_changes(), closed_changes_json())]
    #[case::voice_ended(Emitted::Voice(VoiceEnded), Value::Null)]
    #[case::error_toast(
        Emitted::Toast(Toast::error("it failed")),
        json!({ "level": "error", "message": "it failed" })
    )]
    #[case::info_toast(
        Emitted::Toast(Toast { level: ToastLevel::Info, message: "saved".to_owned() }),
        json!({ "level": "info", "message": "saved" })
    )]
    fn carries_its_fields(#[case] event: Emitted, #[case] expected: Value) {
        let json = match event {
            Emitted::Connection(changed) => serde_json::to_value(changed),
            Emitted::Agents(changed) => serde_json::to_value(changed),
            Emitted::Todos(changed) => serde_json::to_value(changed),
            Emitted::Bots(changed) => serde_json::to_value(changed),
            Emitted::BotHeard(heard) => serde_json::to_value(heard),
            Emitted::Scheduled(changed) => serde_json::to_value(changed),
            Emitted::PaneStatus(changed) => serde_json::to_value(changed),
            Emitted::LastMessage(changed) => serde_json::to_value(changed),
            Emitted::Terminal(changed) => serde_json::to_value(changed),
            Emitted::Question(changed) => serde_json::to_value(changed),
            Emitted::Changes(changed) => serde_json::to_value(changed),
            Emitted::Voice(ended) => serde_json::to_value(ended),
            Emitted::Toast(toast) => serde_json::to_value(toast),
        };
        assert_eq!(json.expect("an event serializes"), expected);
    }

    #[test]
    fn is_named_in_kebab_case() {
        let names = [
            ConnectionChanged::NAME,
            AgentsChanged::NAME,
            TodosChanged::NAME,
            BotsChanged::NAME,
            BotHeard::NAME,
            ScheduledChanged::NAME,
            PaneStatusChanged::NAME,
            LastMessageChanged::NAME,
            TerminalChanged::NAME,
            QuestionChanged::NAME,
            ChangesChanged::NAME,
            VoiceEnded::NAME,
            Toast::NAME,
        ];
        let kebab = [
            "connection-changed",
            "agents-changed",
            "todos-changed",
            "bots-changed",
            "bot-heard",
            "scheduled-changed",
            "pane-status-changed",
            "last-message-changed",
            "terminal-changed",
            "question-changed",
            "changes-changed",
            "voice-ended",
            "toast",
        ];
        assert_eq!(names, kebab);
    }
}

mod the_app {
    use super::*;

    #[rstest]
    #[case::connection_changed(
        Emitted::Connection(changed(MachineId(7), ConnectionView::Connecting)),
        "connection-changed",
        json!({ "machine": 7, "connection": { "state": "connecting" } })
    )]
    #[case::agents_changed(
        Emitted::Agents(AgentsChanged { machine: 7, agents: Some(Vec::new()) }),
        "agents-changed",
        json!({ "machine": 7, "agents": [] })
    )]
    #[case::todos_changed(
        Emitted::Todos(TodosChanged { machine: 7, todos: None }),
        "todos-changed",
        json!({ "machine": 7, "todos": null })
    )]
    #[case::scheduled_changed(
        Emitted::Scheduled(ScheduledChanged { machine: 7, entries: Some(Vec::new()) }),
        "scheduled-changed",
        json!({ "machine": 7, "entries": [] })
    )]
    #[case::pane_status_changed(
        Emitted::PaneStatus(PaneStatusChanged { machine: 7, pane: Some(4) }),
        "pane-status-changed",
        json!({ "machine": 7, "pane": 4 })
    )]
    #[case::last_message_changed(
        Emitted::LastMessage(LastMessageChanged { machine: 7, pane: 4 }),
        "last-message-changed",
        json!({ "machine": 7, "pane": 4 })
    )]
    #[case::terminal_changed(closed_terminal(), "terminal-changed", closed_terminal_json())]
    #[case::question_changed(asked(), "question-changed", asked_json())]
    #[case::changes_changed(closed_changes(), "changes-changed", closed_changes_json())]
    #[case::voice(Emitted::Voice(VoiceEnded), "voice-ended", Value::Null)]
    #[case::toast(Emitted::Toast(Toast::error("it failed")), "toast", json!({ "level": "error", "message": "it failed" }))]
    fn emits_each_event_under_its_name(#[case] event: Emitted, #[case] name: &str, #[case] expected: Value) {
        let ipc = Ipc::new(Studio::new().reloaded());
        let heard = heard(&ipc.app, name);
        ipc.app.handle().emit(event);
        assert_eq!(heard.try_recv(), Ok(expected));
    }
}

mod a_change {
    use cornercase_core::cli::events::Event;

    use super::*;

    fn event(what: What) -> Change {
        Change::Event(Box::new(Event {
            time: HEARD.to_owned(),
            project: None,
            workspace: None,
            tab: None,
            pane: Some(4),
            what,
        }))
    }

    #[rstest]
    #[case::session(Change::Session, true)]
    #[case::status(event(What::Status { agent: "claude".into(), from: None, to: Some("waiting".into()) }), false)]
    #[case::dropped(event(What::Dropped { count: 3 }), false)]
    #[case::exited(event(What::Exited { program: "sh".into() }), false)]
    #[case::last_message(event(What::LastMessage { agent: "claude".into() }), false)]
    #[case::app(Change::App, false)]
    #[case::reopened(Change::Reopened, false)]
    fn touches_the_agents_only_when_a_row_may_change(#[case] change: Change, #[case] touches: bool) {
        assert_eq!(touches_agents(&change), touches);
    }

    #[rstest]
    #[case::app(Change::App, true)]
    #[case::session(Change::Session, false)]
    #[case::status(event(What::Status { agent: "claude".into(), from: None, to: Some("waiting".into()) }), false)]
    #[case::connection(Change::Connection(Connection::Connecting), false)]
    #[case::reopened(Change::Reopened, false)]
    #[case::warning(Change::Warning(Error::Dropped), false)]
    fn touches_the_todos_only_with_an_app_line(#[case] change: Change, #[case] touches: bool) {
        assert_eq!(touches_todos(&change), touches);
    }

    #[rstest]
    #[case::session(Change::Session, true)]
    #[case::app(Change::App, true)]
    #[case::status(event(What::Status { agent: "claude".into(), from: None, to: Some("waiting".into()) }), false)]
    #[case::reopened(Change::Reopened, false)]
    #[case::warning(Change::Warning(Error::StreamEnded), false)]
    fn touches_the_scheduled_entries_when_the_app_line_or_the_names_may_change(
        #[case] change: Change,
        #[case] touches: bool,
    ) {
        assert_eq!(touches_scheduled(&change), touches);
    }
}

mod bots;
