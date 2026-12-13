use std::sync::Arc;
use std::time::Duration;

use futures_util::FutureExt;
use rstest::rstest;
use tokio::time;

use crate::board::AgentRow;
use crate::cli::events::What;
use crate::cli::mark;
use crate::cli::messages::{self, Messages, Page, Role};
use crate::cli::send;
use crate::demo::DemoTransport;
use crate::demo::tests::{entered, status};
use crate::demo::world::BOOT;
use crate::queue::Outcome;
use crate::store::{Change, Store};
use crate::transport::{self, Stdin, Transport};

const RESTING: u64 = 8;
const SHELL: u64 = 10;
const THINKING_AT_MOST: Duration = Duration::from_secs(4);
const TIDY: &str = "Tidy up the importer";

async fn sent(store: &Store, pane: u64) {
    let queue = store.queue().expect("the demo has a queue");
    let outcome = queue.ask(send::args(pane, BOOT, &[]), Some(Stdin::Text(TIDY.to_owned()))).await;
    assert!(matches!(outcome, Ok(Outcome::Done(_))), "{outcome:?}");
}

async fn read(store: &Store, pane: u64) -> Messages {
    let transport: Arc<dyn Transport> = store.transport().expect("the demo is connected");
    transport::json(transport.as_ref(), messages::args(pane, BOOT, Page::Last))
        .await
        .expect("the demo has a conversation")
}

fn replies(read: &Messages) -> Vec<String> {
    read.messages.iter().filter(|message| message.role == Role::Assistant).map(|message| message.text.clone()).collect()
}

mod a_message {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn puts_the_agent_to_work_and_then_back_to_idle() {
        let (store, _) = entered().await;

        sent(&store, RESTING).await;
        time::sleep(Duration::from_secs(1)).await;
        let working = status(&store, RESTING);
        time::sleep(THINKING_AT_MOST).await;

        assert_eq!(working.as_deref(), Some("working"));
        assert_eq!(status(&store, RESTING).as_deref(), Some("idle"));
    }

    #[tokio::test(start_paused = true)]
    async fn moves_the_agent_on_the_board_to_when_it_changed() {
        let (store, _) = entered().await;
        let before = store.agents().expect("a board").into_iter().find(|row| row.pane == RESTING);

        sent(&store, RESTING).await;
        time::sleep(Duration::from_secs(1)).await;
        let after = store.agents().expect("a board").into_iter().find(|row| row.pane == RESTING);

        let since = |row: Option<AgentRow>| row.and_then(|row| row.since).expect("a since");
        assert!(since(before) < since(after));
    }

    #[tokio::test(start_paused = true)]
    async fn gets_a_new_reply_each_time() {
        let (store, _) = entered().await;

        for _ in 0..2 {
            sent(&store, RESTING).await;
            time::sleep(THINKING_AT_MOST).await;
        }

        let replies = replies(&read(&store, RESTING).await);
        assert_eq!(replies.len(), 3, "{replies:?}");
        assert!(replies.windows(2).all(|pair| pair[0] != pair[1]), "{replies:?}");
        assert!(replies.iter().all(|reply| !reply.is_empty()));
    }

    #[tokio::test(start_paused = true)]
    async fn is_said_by_the_user_and_then_replied_to() {
        let (store, _) = entered().await;
        let first = read(&store, RESTING).await;

        sent(&store, RESTING).await;
        let thinking = read(&store, RESTING).await;
        time::sleep(THINKING_AT_MOST).await;
        let replied = read(&store, RESTING).await;

        let roles =
            |read: &Messages| read.messages.iter().map(|message| (message.id, message.role)).collect::<Vec<_>>();
        assert_eq!(roles(&first), [(1, Role::Assistant)]);
        assert_eq!(roles(&thinking), [(1, Role::Assistant), (2, Role::User)]);
        assert_eq!(roles(&replied), [(1, Role::Assistant), (2, Role::User), (3, Role::Assistant)]);
        assert_eq!(thinking.messages[1].text, TIDY);
        assert!(first.messages[0].written < replied.messages[2].written);
        assert_eq!(replied.conversation.as_deref(), Some("demo-8"));
    }
}

mod a_reply {
    use super::*;

    fn told(changes: &[Change], pane: u64) -> Vec<&'static str> {
        let what = |change: &Change| match change {
            Change::Event(event) if event.pane == Some(pane) => match event.what {
                What::Status { .. } => Some("status"),
                What::LastMessage { .. } => Some("last-message"),
                _ => None,
            },
            _ => None,
        };
        changes.iter().filter_map(what).collect()
    }

    #[tokio::test(start_paused = true)]
    async fn is_told_on_the_events_after_the_status() {
        let (store, _) = entered().await;
        let mut changes = store.changes();

        sent(&store, RESTING).await;
        time::sleep(THINKING_AT_MOST + Duration::from_secs(1)).await;

        let heard: Vec<Change> = std::iter::from_fn(|| changes.next().now_or_never().flatten()).collect();
        assert_eq!(told(&heard, RESTING), ["status", "status", "last-message"]);
    }

    #[tokio::test(start_paused = true)]
    async fn written_before_the_events_opened_is_not_told() {
        let (_, seen) = entered().await;
        let told =
            |change: &Change| matches!(change, Change::Event(event) if matches!(event.what, What::LastMessage { .. }));
        assert!(!seen.iter().any(told));
    }
}

mod a_seen_mark {
    use super::*;

    const FINISHED: u64 = 17;

    #[tokio::test(start_paused = true)]
    async fn keeps_the_conversation_as_it_was_written() {
        let (store, _) = entered().await;
        let queue = store.queue().expect("the demo has a queue");
        let before = read(&store, FINISHED).await;

        queue.ask(mark::seen_args(FINISHED, BOOT), None).await.expect("the demo marks the agent seen");
        time::sleep(Duration::from_secs(1)).await;
        let after = read(&store, FINISHED).await;

        assert_eq!(status(&store, FINISHED).as_deref(), Some("idle"));
        assert_eq!(after, before);
    }
}

mod a_shell {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn takes_the_message_without_working() {
        let (store, _) = entered().await;

        sent(&store, SHELL).await;
        time::sleep(Duration::from_secs(1)).await;

        assert_eq!(status(&store, SHELL), None);
    }

    #[rstest]
    #[case::a_shell(
        SHELL,
        "Error: pane 10 runs no agent, and cornercase only reads the messages of Claude Code, Codex, Gemini CLI, \
         opencode, Grok Build, Cursor CLI, Vibe CLI and GitHub Copilot CLI; `cornercase read --pane 10` prints its screen"
    )]
    #[case::no_pane(99, "Error: there is no pane 99; `cornercase status` lists them")]
    #[tokio::test]
    async fn has_no_conversation_to_read(#[case] pane: u64, #[case] stderr: &str) {
        let answer =
            transport::output(&DemoTransport::new(), messages::args(pane, BOOT, Page::Last)).await.expect("an answer");
        assert_eq!((answer.code, answer.stdout.as_str(), answer.stderr.as_str()), (1, "", stderr));
    }
}

mod the_replies {
    use crate::demo::world::reply;

    #[test]
    fn rotate_with_the_pane_and_the_turn() {
        let replies = ["a", "b", "c", "d", "e", "f"].map(str::to_owned);
        let rotated = [reply(&replies, 2, 1), reply(&replies, 4, 3), reply(&replies, 5, 0), reply(&replies, 8, 0)];
        assert_eq!(rotated, ["d", "b", "f", "c"]);
    }
}

mod how_long_a_turn_thinks {
    use super::*;
    use crate::demo::chat::thinking;

    #[rstest]
    #[case(0, 2)]
    #[case(1, 3)]
    #[case(2, 4)]
    #[case(3, 2)]
    #[case(7, 3)]
    fn takes_two_to_four_seconds_by_its_seed(#[case] seed: u64, #[case] seconds: u64) {
        assert_eq!(thinking(seed), Duration::from_secs(seconds));
    }
}

mod the_turn_of_an_agent {
    use tokio::time::Instant;

    use super::*;
    use crate::board::places;
    use crate::demo::chat::{IDLE, thinking};
    use crate::demo::world::World;

    #[test]
    fn replies_once_its_time_is_over_and_counts_the_turn() {
        let mut world = World::default();
        let pane = places(&world.session).find(|place| place.pane.agent.is_some()).expect("an agent").pane.id;
        world.due.insert(pane, (Instant::now() + Duration::from_secs(60), IDLE));
        world.settle();
        assert!(world.due.contains_key(&pane));
        world.due.insert(pane, (Instant::now(), IDLE));
        world.settle();
        assert!(!world.due.contains_key(&pane));
        assert_eq!(world.turns.get(&pane), Some(&1));
        assert!(world.replied.contains_key(&pane));
    }

    #[test]
    fn thinks_as_long_as_its_pane_and_turn_say() {
        let mut world = World::default();
        let pane = places(&world.session).find(|place| place.pane.agent.is_some()).expect("an agent").pane.id;
        world.turns.insert(pane, 1);
        let before = Instant::now();
        world.worked(pane, IDLE);
        let (due, _) = world.due[&pane];
        let taken = due.duration_since(before);
        let expected = thinking(pane + 1);
        assert!(taken >= expected && taken < expected + Duration::from_millis(900), "{taken:?} for {expected:?}");
    }
}
