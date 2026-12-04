use std::time::Duration;

use serde_json::{Value, json};
use tokio::time;

use std::sync::Mutex;

use super::{answer, reopened};
use crate::board::places;
use crate::cli::close::{self, AgentClosing};
use crate::cli::mark;
use crate::cli::messages::{self, Page};
use crate::cli::status::{Pane, Tab};
use crate::cli::surface::Size;
use crate::demo::chat::DONE;
use crate::demo::dispatch::{Answer, answered};
use crate::demo::surface::Surface;
use crate::demo::tests::{entered, status};
use crate::demo::world::BOOT;
use crate::demo::world::World;
use crate::error::Error;
use crate::queue::Outcome;
use crate::store::Store;

const ROOT: u64 = 4;
const SUBAGENTS: [u64; 2] = [6, 8];
const FINISHED: u64 = 17;

async fn asked(store: &Store, argv: Vec<String>) -> Result<String, Error> {
    let queue = store.queue().expect("the demo has a queue");
    let Outcome::Done(text) = queue.ask(argv, None).await? else { panic!("the demo skipped the request") };
    time::sleep(Duration::from_secs(1)).await;
    Ok(text)
}

fn read(text: &str) -> AgentClosing {
    serde_json::from_str(text).expect("the demo answers an agent closing")
}

async fn checked(store: &Store, pane: u64, boot: &str) -> Result<AgentClosing, Error> {
    Ok(read(&asked(store, close::check_args(pane, boot)).await?))
}

async fn closed(store: &Store, pane: u64) -> AgentClosing {
    read(&asked(store, close::close_args(pane, "demo", &[], &[])).await.expect("the demo closes the agent"))
}

fn without_keep(argv: Vec<String>) -> Vec<String> {
    argv.into_iter().filter(|word| word != "--keep").collect()
}

fn replied(answer: Answer) -> Value {
    serde_json::from_str(&answer.reply()).expect("the demo replies with JSON")
}

fn closing_in(world: &mut World, pane: u64, tabs: &[u64], stops: &[u64]) -> Value {
    replied(answer(world, pane, &close::close_args(pane, "demo", tabs, stops)))
}

fn reopening_in(world: &mut World, workspace: u64, boot: &str) -> Value {
    replied(reopened(world, &close::reopen_args(workspace, boot)))
}

fn on_board(store: &Store) -> Vec<u64> {
    store.agents().expect("the demo shows a board").into_iter().map(|row| row.pane).collect()
}

mod a_check {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn names_the_agent_and_its_subagents_without_closing_them() {
        let (store, _) = entered().await;

        let checked = checked(&store, ROOT, "demo").await.expect("the demo checks the close");

        let stopped: Vec<u64> = checked.stops.iter().map(|stop| stop.pane).collect();
        assert_eq!((checked.closed, checked.agent.as_str(), stopped), (false, "claude", vec![ROOT, 6, 8]));
        assert_eq!((checked.tabs, checked.workspace, checked.project), (vec![3, 5, 7], 2, 1));
        assert!(on_board(&store).contains(&ROOT));
    }

    #[tokio::test(start_paused = true)]
    async fn is_refused_for_another_boot() {
        let (store, _) = entered().await;
        let refused = checked(&store, ROOT, "earlier-boot").await;
        assert!(matches!(refused, Err(Error::Failed { code: 2, .. })), "{refused:?}");
    }

    #[tokio::test(start_paused = true)]
    async fn is_refused_for_a_pane_without_an_agent() {
        let (store, _) = entered().await;
        let refused = checked(&store, 10, "demo").await;
        assert!(matches!(refused, Err(Error::Failed { code: 2, .. })), "{refused:?}");
    }
}

mod a_close {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn takes_the_agent_off_the_board() {
        let (store, _) = entered().await;
        let closing = closed(&store, FINISHED).await;
        assert!(closing.closed);
        assert!(!on_board(&store).contains(&FINISHED), "{:?}", on_board(&store));
        assert!(on_board(&store).contains(&13));
    }

    #[tokio::test(start_paused = true)]
    async fn takes_the_subagents_with_it() {
        let (store, _) = entered().await;
        closed(&store, ROOT).await;
        let left = on_board(&store);
        assert!([ROOT].iter().chain(&SUBAGENTS).all(|pane| !left.contains(pane)), "{left:?}");
    }

    #[test]
    fn leaves_no_tab_to_draw() {
        let mut world = World::default();
        let closing = world.closing(FINISHED).expect("the demo can close the agent");
        world.closed(&closing.tabs, false);
        let drawn = Surface::new(16, Size { cols: 80, rows: 24 }).fresh(&world);
        assert_eq!(drawn, Err("error: no tab 16".to_owned()));
    }

    #[tokio::test(start_paused = true)]
    async fn forgets_the_turn_and_the_terminal_of_its_panes() {
        let mut world = World::default();
        world.worked(FINISHED, DONE);
        assert!(world.next_due().is_some());

        let closing = world.closing(FINISHED).expect("the demo can close the agent");
        world.closed(&closing.tabs, false);

        assert_eq!(world.next_due(), None);
        assert!(!world.printed.contains_key(&FINISHED));
        assert!(world.printed.contains_key(&ROOT));
    }

    #[tokio::test(start_paused = true)]
    async fn that_keeps_forgets_the_turn_but_keeps_the_terminal() {
        let mut world = World::default();
        world.worked(FINISHED, DONE);

        let closing = world.closing(FINISHED).expect("the demo can close the agent");
        world.closed(&closing.tabs, true);

        assert_eq!(world.next_due(), None);
        assert!(world.printed.contains_key(&FINISHED));
    }
}

mod a_kept_close {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn counts_the_agents_it_keeps_and_takes_their_tabs_off() {
        let (store, _) = entered().await;
        let closing = closed(&store, ROOT).await;
        assert_eq!((closing.closed, closing.closed_agents, closing.workspace), (true, 3, 2));
        let left = on_board(&store);
        assert!([ROOT].iter().chain(&SUBAGENTS).all(|pane| !left.contains(pane)), "{left:?}");
    }

    #[test]
    fn is_counted_by_a_check_in_the_same_workspace() {
        let mut world = World::default();
        let agent = Pane { id: 90, agent: Some("codex".to_owned()), ..Pane::default() };
        let shell = Pane { id: 91, ..Pane::default() };
        world.kept.insert(2, vec![Tab { id: 92, panes: vec![agent, shell], ..Tab::default() }]);
        assert_eq!(world.closing(ROOT).expect("the demo can close the agent").closed_agents, 1);
        assert_eq!(world.closing(FINISHED).expect("the demo can close the agent").closed_agents, 0);
    }

    #[tokio::test(start_paused = true)]
    async fn without_keep_answers_none_kept_and_leaves_nothing_to_reopen() {
        let (store, _) = entered().await;
        let text = asked(&store, without_keep(close::close_args(ROOT, "demo", &[], &[]))).await;
        assert_eq!(read(&text.expect("the demo closes the agent")).closed_agents, 0);

        let refused = asked(&store, close::reopen_args(2, "demo")).await;
        let Err(Error::Failed { code: 1, stderr }) = refused else { panic!("{refused:?}") };
        assert_eq!(stderr, "Error: workspace 2 has no closed agents");
    }
}

mod a_bound_close {
    use super::*;

    #[test]
    fn refuses_a_tab_that_was_not_confirmed_and_closes_nothing() {
        let mut world = World::default();
        let revision = world.session.revision;

        let refused = closing_in(&mut world, ROOT, &[3, 5], &[ROOT, 6, 8]);

        let words = "Error: closing pane 4 would now also close tab 7, which was not confirmed; nothing was closed: \
                     check again with `cornercase close --agent --pane 4 --check`";
        assert_eq!((&refused["status"], &refused["error"]), (&json!(1), &json!(words)));
        assert_eq!(world.session.revision, revision);
        assert!(world.closing(ROOT).is_some());
    }

    #[test]
    fn names_every_tab_and_pane_that_was_not_confirmed() {
        let mut world = World::default();

        let refused = closing_in(&mut world, ROOT, &[3], &[ROOT]);

        let words = "Error: closing pane 4 would now also close tabs 5, 7 and stop panes 6, 8, which were not \
                     confirmed; nothing was closed: check again with `cornercase close --agent --pane 4 --check`";
        assert_eq!(refused["error"], json!(words));
        assert!(world.kept.is_empty());
    }

    #[test]
    fn refuses_a_stop_that_was_not_confirmed() {
        let mut world = World::default();
        let refused = closing_in(&mut world, ROOT, &[3, 5, 7], &[ROOT, 6]);
        assert_eq!(refused["status"], json!(1));
        assert!(refused["error"].as_str().is_some_and(|error| error.contains("also stop pane 8, which was")));
    }

    #[test]
    fn closes_when_the_lists_hold_the_whole_plan() {
        let mut world = World::default();
        let closed = closing_in(&mut world, ROOT, &[3, 5, 7], &[ROOT, 6, 8]);
        assert_eq!(closed["status"], json!(0));
        assert!(world.closing(ROOT).is_none());
    }
}

mod a_reopen {
    use super::*;

    fn conversation(world: &World, pane: u64) -> Value {
        let read = world.messages(pane, &messages::args(pane, BOOT, Page::Last)).expect("the demo reads the pane");
        serde_json::from_str::<Value>(&read).expect("a page")["messages"].clone()
    }

    #[tokio::test(start_paused = true)]
    async fn brings_back_the_same_tabs_and_panes_on_the_board() {
        let (store, _) = entered().await;
        let before = on_board(&store);
        closed(&store, ROOT).await;

        asked(&store, close::reopen_args(2, "demo")).await.expect("the demo reopens the agents");

        let mut after = on_board(&store);
        after.sort_unstable();
        let mut before = before;
        before.sort_unstable();
        assert_eq!(after, before);
    }

    #[test]
    fn answers_what_it_reopened_and_raises_the_revision() {
        let mut world = World::default();
        closing_in(&mut world, ROOT, &[3, 5, 7], &[ROOT, 6, 8]);
        let revision = world.session.revision;

        let reopened = reopening_in(&mut world, 2, "demo");

        let text: Value = serde_json::from_str(reopened["text"].as_str().expect("a text")).expect("JSON");
        let panes: Vec<&Value> = text["panes"].as_array().expect("panes").iter().map(|pane| &pane["pane"]).collect();
        assert_eq!((&text["workspace"], &text["tabs"], &text["run"]), (&json!(2), &json!([3, 5, 7]), &Value::Null));
        assert_eq!(panes, [&json!(ROOT), &json!(6), &json!(8)]);
        assert_eq!(world.session.revision, revision + 1);
        assert!(world.closing(ROOT).is_some());
    }

    #[test]
    fn keeps_the_conversation() {
        let mut world = World::default();
        let said = conversation(&world, ROOT);
        closing_in(&mut world, ROOT, &[], &[]);

        reopening_in(&mut world, 2, "demo");

        assert_eq!(conversation(&world, ROOT), said);
    }

    #[test]
    fn has_nothing_left_the_second_time() {
        let mut world = World::default();
        closing_in(&mut world, ROOT, &[], &[]);
        reopening_in(&mut world, 2, "demo");

        let again = reopening_in(&mut world, 2, "demo");

        assert_eq!((&again["status"], &again["error"]), (&json!(1), &json!("Error: workspace 2 has no closed agents")));
    }

    fn workspace_of(world: &World, tab: u64) -> Option<u64> {
        places(&world.session).find(|place| place.tab.id == tab).map(|place| place.workspace.id)
    }

    fn status_of(world: &World, pane: u64) -> (Option<String>, Option<String>) {
        let place = places(&world.session).find(|place| place.pane.id == pane).expect("the pane is back");
        (place.pane.status.clone(), place.tab.status.clone())
    }

    #[test]
    fn gives_each_workspace_back_only_its_own_tabs() {
        let mut world = World::default();
        closing_in(&mut world, ROOT, &[], &[]);
        closing_in(&mut world, FINISHED, &[], &[]);

        let reopened = reopening_in(&mut world, 15, "demo");

        assert_eq!(reopened["status"], json!(0));
        assert_eq!(workspace_of(&world, 16), Some(15));
        assert_eq!([3, 5, 7].map(|tab| workspace_of(&world, tab)), [None; 3]);
        assert_eq!((world.kept_agents(2), world.kept_agents(15)), (3, 0));
    }

    #[test]
    fn fails_for_a_workspace_that_keeps_nothing() {
        let mut world = World::default();
        closing_in(&mut world, ROOT, &[], &[]);

        let refused = reopening_in(&mut world, 99, "demo");

        assert_eq!(
            (&refused["status"], &refused["error"]),
            (&json!(1), &json!("Error: workspace 99 has no closed agents"))
        );
        assert_eq!(world.kept_agents(2), 3);
    }

    #[tokio::test(start_paused = true)]
    async fn brings_back_a_turn_it_cut_short_idle() {
        let mut world = World::default();
        world.worked(FINISHED, DONE);
        assert_eq!(status_of(&world, FINISHED).0.as_deref(), Some("working"));
        closing_in(&mut world, FINISHED, &[], &[]);

        reopening_in(&mut world, 15, "demo");

        let idle = Some("idle".to_owned());
        assert_eq!(status_of(&world, FINISHED), (idle.clone(), idle));
        assert_eq!(world.next_due(), None);
    }

    #[tokio::test(start_paused = true)]
    async fn dates_a_turn_it_cut_short_from_the_close() {
        let mut world = World::default();
        let since_of = |world: &World| {
            places(&world.session).find(|place| place.pane.id == FINISHED).and_then(|place| place.pane.since.clone())
        };
        world.worked(FINISHED, DONE);
        let worked = since_of(&world);
        time::advance(Duration::from_secs(1)).await;
        closing_in(&mut world, FINISHED, &[], &[]);

        reopening_in(&mut world, 15, "demo");

        assert!(since_of(&world) > worked, "{:?} after {worked:?}", since_of(&world));
    }

    #[test]
    fn brings_back_an_agent_with_no_turn_as_it_was() {
        let mut world = World::default();
        closing_in(&mut world, FINISHED, &[], &[]);
        reopening_in(&mut world, 15, "demo");
        assert_eq!(status_of(&world, FINISHED).0.as_deref(), Some("done"));
    }

    #[test]
    fn is_answered_only_for_agents_reopen() {
        let mut world = World::default();
        closing_in(&mut world, ROOT, &[], &[]);
        let world = Mutex::new(world);

        let listed = answered(
            &world,
            &["agents", "list", "--workspace", "2", "--boot", "demo", "--json"].map(str::to_owned),
            None,
        );

        assert_eq!(replied(listed)["status"], json!(2));
        assert_eq!(world.lock().expect("the world").kept_agents(2), 3);
    }

    #[test]
    fn is_unknown_for_another_boot_or_without_json() {
        let mut world = World::default();
        closing_in(&mut world, ROOT, &[], &[]);

        assert_eq!(reopening_in(&mut world, 2, "earlier-boot")["status"], json!(2));
        let plain: Vec<String> = close::reopen_args(2, "demo").into_iter().filter(|word| word != "--json").collect();
        assert_eq!(replied(reopened(&mut world, &plain))["status"], json!(2));
        assert_eq!(world.kept_agents(2), 3);
    }
}

mod a_seen_mark {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn turns_a_finished_agent_idle() {
        let (store, _) = entered().await;
        let queue = store.queue().expect("the demo has a queue");

        queue.ask(mark::seen_args(FINISHED, BOOT), None).await.expect("the demo marks the agent seen");
        time::sleep(Duration::from_secs(1)).await;

        assert_eq!(status(&store, FINISHED).as_deref(), Some("idle"));
    }

    #[tokio::test(start_paused = true)]
    async fn is_not_made_by_any_other_mark() {
        let (store, _) = entered().await;
        let queue = store.queue().expect("the demo has a queue");
        let argv = ["mark", "--pane", "17"].map(str::to_owned).to_vec();

        queue.ask(argv, None).await.expect("the demo takes the mark");
        time::sleep(Duration::from_secs(1)).await;

        assert_eq!(status(&store, FINISHED).as_deref(), Some("done"));
    }

    #[tokio::test(start_paused = true)]
    async fn leaves_a_working_agent_working() {
        let (store, _) = entered().await;
        let queue = store.queue().expect("the demo has a queue");

        queue.ask(mark::seen_args(ROOT, BOOT), None).await.expect("the demo marks the agent seen");
        time::sleep(Duration::from_secs(1)).await;

        assert_eq!(status(&store, ROOT).as_deref(), Some("working"));
    }
}
