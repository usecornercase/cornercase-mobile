use rstest::rstest;

use super::*;
use crate::cli::messages::{self, Messages, Page, Role};

const RESTING: u64 = 8;
const SHELL: u64 = 10;

fn talked(count: usize) -> World {
    let mut world = World::default();
    for at in 0..count {
        world.said(RESTING, USER, format!("Step {at}"));
    }
    world
}

fn read(world: &World, argv: &[String]) -> Messages {
    serde_json::from_str(&world.messages(RESTING, argv).expect("the demo reads the pane")).expect("a page")
}

fn ids(page: &Messages) -> Vec<u64> {
    page.messages.iter().map(|message| message.id).collect()
}

mod a_page {
    use super::*;

    #[test]
    fn starts_with_the_seeded_reply() {
        let page = read(&World::default(), &messages::args(RESTING, Page::Last));
        let roles: Vec<(u64, Role)> = page.messages.iter().map(|message| (message.id, message.role)).collect();
        assert_eq!((roles, page.more_before), (vec![(1, Role::Assistant)], false));
        assert_eq!((page.pane, page.conversation.as_deref()), (RESTING, Some("demo-8")));
        assert_ne!(page.messages[0].text, "");
        assert!(page.messages[0].written.is_some());
    }

    #[rstest]
    #[case::the_newest(Page::Last, (6..=25).collect(), true)]
    #[case::before_an_id(Page::Before { id: 6 }, (1..=5).collect(), false)]
    #[case::before_the_first(Page::Before { id: 1 }, Vec::new(), false)]
    #[case::after_an_id(Page::After { id: 23 }, vec![24, 25], true)]
    #[case::after_nothing(Page::After { id: 0 }, (6..=25).collect(), true)]
    #[case::after_the_end(Page::After { id: 25 }, Vec::new(), true)]
    fn pages_as_cornercase_does(#[case] page: Page, #[case] expected: Vec<u64>, #[case] more_before: bool) {
        let read = read(&talked(24), &messages::args(RESTING, page));
        assert_eq!((ids(&read), read.more_before), (expected, more_before));
    }

    #[test]
    fn gives_everything_after_an_id_without_a_limit() {
        let argv = ["read", "--messages", "--pane", "8", "--after", "0", "--json"].map(str::to_owned);
        assert_eq!(ids(&read(&talked(24), &argv)), (1..=25).collect::<Vec<_>>());
    }

    #[test]
    fn has_no_conversation_before_the_first_message() {
        let mut world = World::default();
        world.said.remove(&RESTING);
        let read = read(&world, &messages::args(RESTING, Page::Last));
        assert_eq!(read, Messages { pane: RESTING, agent: read.agent.clone(), ..Messages::default() });
    }

    #[rstest]
    #[case::a_shell(SHELL, "runs no agent")]
    #[case::no_pane(99, "there is no pane 99")]
    fn is_refused_without_an_agent(#[case] pane: u64, #[case] reason: &str) {
        let refused = World::default().messages(pane, &messages::args(pane, Page::Last)).expect_err("refused");
        assert!(refused.contains(reason), "{refused}");
    }
}
