use std::time::Duration;

use rstest::rstest;
use tokio::sync::mpsc::{self, UnboundedReceiver};
use tokio::time;

use crate::cli::surface::Size;
use crate::cli::{keys, pending};
use crate::demo::DemoTransport;
use crate::demo::surface::Surface;
use crate::demo::tests::{entered, status};
use crate::demo::world::{BOOT, World};
use crate::queue::Outcome;
use crate::store::Store;
use crate::terminal::asking::{Asked, Asking};
use crate::terminal::question::{Block, Card};
use crate::transport::{self, Output};

const TAB: u64 = 12;
const ASKING: u64 = 13;
const SIZE: Size = Size { cols: 80, rows: 24 };
const WORKING_AT_MOST: Duration = Duration::from_secs(4);

fn asked(store: &Store) -> UnboundedReceiver<Asked> {
    let (said, heard) = mpsc::unbounded_channel();
    let asking = Asking { tab: TAB, pane: ASKING, boot: BOOT.to_owned(), size: SIZE };
    tokio::spawn(asking.run(store.clone(), move |asked| drop(said.send(asked))));
    heard
}

fn shown(heard: &mut UnboundedReceiver<Asked>) -> Option<Card> {
    let mut card = None;
    while let Ok(asked) = heard.try_recv() {
        let Asked::Question(question) = asked else { panic!("the question failed: {asked:?}") };
        card = question.card;
    }
    card
}

async fn pressed(store: &Store, key: &str) {
    pressed_in(store, ASKING, key).await;
}

async fn pressed_in(store: &Store, pane: u64, key: &str) {
    let queue = store.queue().expect("the demo has a queue");
    let outcome = queue.ask(keys::args(pane, BOOT, &[key]).expect("a known key"), None).await;
    assert!(matches!(outcome, Ok(Outcome::Done(_))), "{outcome:?}");
}

async fn opened() -> (Store, UnboundedReceiver<Asked>) {
    let (store, _) = entered().await;
    let heard = asked(&store);
    time::sleep(Duration::from_secs(1)).await;
    (store, heard)
}

mod the_question {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn is_read_as_a_card_with_its_options() {
        let (_store, mut heard) = opened().await;

        let card = shown(&mut heard).expect("the agent asks a question");

        let labels: Vec<&str> = card.options.iter().map(|option| option.label.as_str()).collect();
        assert_eq!(labels, ["Round each line", "Round the total", "Keep both"]);
        assert!(card.options.iter().all(|option| option.detail.is_some()));
        assert_eq!(card.options.iter().filter(|option| option.selected).count(), 1);
        assert_eq!(card.tabs.iter().map(|tab| tab.label.as_str()).collect::<Vec<_>>(), ["Rounding"]);
        let asked = "How should the cart round its totals when several discounts apply?";
        assert_eq!(card.blocks, [Block::Text(asked.to_owned())]);
        assert_eq!(card.help.len(), 1);
        assert!(!card.multi_select && card.options.iter().all(|option| option.checked.is_none()));
    }

    #[tokio::test(start_paused = true)]
    async fn is_recorded_as_data_until_answered() {
        let (store, _heard) = opened().await;
        let transport = store.transport().expect("the demo's transport");
        let before = pending::read(transport.as_ref(), ASKING, BOOT).await.expect("the open question as data");

        pressed(&store, "1").await;

        let asked = before.questions.first().expect("one question");
        let labels: Vec<&str> = asked.options.iter().map(|option| option.label.as_str()).collect();
        assert_eq!(asked.header.as_deref(), Some("Rounding"));
        assert_eq!(labels, ["Round each line", "Round the total", "Keep both"]);
        assert_eq!(pending::read(transport.as_ref(), ASKING, BOOT).await, None);
    }

    #[tokio::test(start_paused = true)]
    async fn names_the_agent_of_its_pane_in_the_record() {
        let (store, _heard) = opened().await;
        let transport = store.transport().expect("the demo's transport");

        let record: serde_json::Value =
            transport::json(transport.as_ref(), pending::args(ASKING, BOOT)).await.expect("the record as JSON");

        assert_eq!(record["pane"], ASKING);
        assert_eq!(record["agent"], "claude");
    }

    #[rstest]
    #[case::a_shell(
        10,
        "Error: pane 10 runs no agent, and cornercase reads what an agent asks only from Claude Code's records; `cornercase read --pane 10` prints its screen"
    )]
    #[case::no_pane(99, "Error: there is no pane 99; `cornercase status` lists them")]
    #[tokio::test]
    async fn is_refused_as_cornercase_refuses_it(#[case] pane: u64, #[case] stderr: &str) {
        let answer =
            transport::output(&DemoTransport::new(), pending::args(pane, BOOT)).await.expect("the demo answers");
        assert_eq!(answer, Output { stdout: String::new(), stderr: stderr.to_owned(), code: 1 });
    }

    #[tokio::test(start_paused = true)]
    async fn is_refused_for_an_agent_other_than_claude_code() {
        let transport = DemoTransport::new();
        let argv =
            ["start", "codex", "--project", "1", "--prompt=Hi", "--placed", "--json"].map(str::to_owned).to_vec();
        let started: serde_json::Value = transport::json(&transport, argv).await.expect("the agent starts");
        let pane = started["pane"].as_u64().expect("the pane of the agent");

        let answer = transport::output(&transport, pending::args(pane, BOOT)).await.expect("the demo answers");

        let refusal = format!(
            "Error: pane {pane} runs codex, and cornercase reads what an agent asks only from Claude Code's records; `cornercase read --pane {pane}` prints its screen"
        );
        assert_eq!((answer.code, answer.stderr), (1, refusal));
    }

    #[tokio::test(start_paused = true)]
    async fn goes_away_once_answered_and_the_agent_works_and_ends_done() {
        let (store, mut heard) = opened().await;
        let asking = status(&store, ASKING);
        shown(&mut heard);

        pressed(&store, "2").await;
        time::sleep(Duration::from_secs(1)).await;
        let (card, working) = (shown(&mut heard), status(&store, ASKING));
        time::sleep(WORKING_AT_MOST).await;

        assert_eq!(asking.as_deref(), Some("waiting"));
        assert_eq!(card, None);
        assert_eq!(working.as_deref(), Some("working"));
        assert_eq!(status(&store, ASKING).as_deref(), Some("done"));
    }

    #[tokio::test(start_paused = true)]
    async fn is_answered_by_the_key_after_the_boot() {
        let (store, mut heard) = opened().await;
        shown(&mut heard);
        let argv = ["keys", "--pane", &ASKING.to_string(), "--boot", BOOT, "1"].map(str::to_owned).to_vec();

        let outcome = store.queue().expect("the demo has a queue").ask(argv, None).await;
        time::sleep(Duration::from_secs(1)).await;

        assert!(matches!(outcome, Ok(Outcome::Done(_))), "{outcome:?}");
        assert_eq!(shown(&mut heard), None);
        assert_eq!(status(&store, ASKING).as_deref(), Some("working"));
    }

    #[rstest]
    #[case::a_key_that_is_not_an_option("enter")]
    #[case::a_number_past_the_options("9")]
    #[case::the_number_just_past_the_options("4")]
    #[case::zero("0")]
    #[tokio::test(start_paused = true)]
    async fn stays_for_any_other_key(#[case] key: &str) {
        let (store, mut heard) = opened().await;
        shown(&mut heard);

        pressed(&store, key).await;
        time::sleep(WORKING_AT_MOST).await;

        assert!(heard.is_empty(), "the question changed");
        assert_eq!(status(&store, ASKING).as_deref(), Some("waiting"));
    }
}

mod the_surface {
    use super::*;

    #[test]
    fn of_a_tab_that_is_not_there_fails() {
        let drawn = Surface::new(99, SIZE).fresh(&World::default());
        assert_eq!(drawn, Err("error: no tab 99".to_owned()));
    }

    #[tokio::test(start_paused = true)]
    async fn stays_for_a_key_pressed_in_another_pane() {
        let (store, mut heard) = opened().await;
        shown(&mut heard);

        pressed_in(&store, 4, "1").await;
        time::sleep(WORKING_AT_MOST).await;

        assert!(heard.is_empty(), "the question changed");
        assert_eq!(status(&store, ASKING).as_deref(), Some("waiting"));
    }
}
