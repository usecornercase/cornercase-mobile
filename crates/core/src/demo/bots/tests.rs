use std::time::Duration;

use rstest::rstest;
use serde_json::Value;
use tokio::time;

use super::*;
use crate::cli::bots::{self, BotHistory, BotPage};
use crate::demo::DemoTransport;
use crate::demo::tests::{entered, owned};
use crate::store::Store;
use crate::transport::{self, Output, Stdin};

const THINKING_AT_MOST: Duration = Duration::from_secs(5);

fn argv(words: &[&str]) -> Vec<String> {
    owned(words)
}

fn asked(world: &mut World, words: &[&str], stdin: Option<&str>) -> Answer {
    answer(world, &argv(words), stdin)
}

fn printed(answer: Answer) -> Value {
    let reply: Value = serde_json::from_str(&answer.reply()).expect("a reply");
    assert_eq!(reply["status"], 0, "{reply}");
    serde_json::from_str(reply["text"].as_str().expect("a text")).expect("JSON")
}

fn kept<'a>(world: &'a World, id: &str) -> &'a Kept {
    world.bots.kept.iter().find(|bot| bot.id == id).expect("a sample bot")
}

fn listed(store: &Store) -> Vec<Bot> {
    store.bots().expect("the demo follows the app")
}

async fn history(argv: Vec<String>) -> BotHistory {
    transport::json(&DemoTransport::new(), argv).await.expect("the demo reads a history")
}

mod the_list {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn carries_the_four_sample_bots_in_order() {
        let (store, _) = entered().await;
        let bots = listed(&store);
        let ids: Vec<(&str, &str, u32)> =
            bots.iter().map(|bot| (bot.id.as_str(), bot.state.as_str(), bot.unread)).collect();
        assert_eq!(
            ids,
            [
                ("pr-reviewer", "thinking", 1),
                ("eng-standup", "idle", 0),
                ("wiki-librarian", "idle", 0),
                ("sre-on-call", "idle", 0)
            ]
        );
    }

    #[tokio::test(start_paused = true)]
    async fn names_the_last_thing_said_and_when() {
        let (store, _) = entered().await;
        let reviewer = listed(&store).remove(0).last.expect("a last line");
        assert_eq!(reviewer.kind, "bot");
        assert!(reviewer.text.starts_with("Left three comments on #41: the payment sheet retries twice on a timeout."));
        let ages: Vec<i64> = listed(&store).iter().filter_map(|bot| bot.last.as_ref()).map(|last| last.at).collect();
        assert!(ages.windows(2).all(|pair| pair[0] > pair[1]), "{ages:?}");
    }

    #[test]
    fn cuts_the_last_text_as_cornercase_does() {
        let mut world = World::default();
        let long = "a".repeat(LAST_CHARS + 10);
        printed(asked(&mut world, &["bot", "say", "eng-standup", "--json", "-"], Some(&long)));
        let last = kept(&world, "eng-standup").listed().last.expect("a last line");
        assert_eq!((last.kind.as_str(), last.text.chars().count()), ("you", LAST_CHARS));
    }

    #[tokio::test(start_paused = true)]
    async fn answers_the_first_bot_after_a_while() {
        let (store, _) = entered().await;
        time::sleep(FIRST_ANSWER).await;
        let reviewer = listed(&store).remove(0);
        assert_eq!((reviewer.state.as_str(), reviewer.unread), ("idle", 2));
    }
}

mod the_history {
    use super::*;

    #[tokio::test]
    async fn reads_every_line() {
        let read = history(argv(&["bot", "history", "eng-standup", "--json"])).await;
        let kinds: Vec<&str> = read.lines.iter().map(|line| line.kind.as_str()).collect();
        assert_eq!(kinds, ["notice", "you", "bot", "bot"]);
        assert_eq!(read.lines.iter().map(|line| line.id).collect::<Vec<_>>(), [1, 2, 3, 4]);
    }

    #[rstest]
    #[case::the_last(&["bot", "history", "eng-standup", "--json", "--last", "2"], vec![3, 4])]
    #[case::after_one(&["bot", "history", "eng-standup", "--json", "--after", "1"], vec![2, 3, 4])]
    #[case::the_last_after_one(&["bot", "history", "eng-standup", "--json", "--after", "1", "--last", "1"], vec![4])]
    #[tokio::test]
    async fn reads_a_page(#[case] words: &[&str], #[case] ids: Vec<u64>) {
        let read = history(argv(words)).await;
        assert_eq!(read.lines.iter().map(|line| line.id).collect::<Vec<_>>(), ids);
    }

    #[tokio::test]
    async fn reads_the_page_the_app_asks_for() {
        let read = history(bots::history_args("wiki-librarian", &BotPage::After { id: 2 })).await;
        assert_eq!(read.lines.iter().map(|line| line.id).collect::<Vec<_>>(), [3]);
    }

    #[tokio::test]
    async fn refuses_a_bot_it_does_not_have() {
        let refused = transport::output(&DemoTransport::new(), argv(&["bot", "history", "ghost", "--json"])).await;
        let stderr = "Error: no bot ghost; cornercase bot list shows them".to_owned();
        assert_eq!(refused.expect("an answer"), Output { stdout: String::new(), stderr, code: 1 });
    }

    #[test]
    fn refuses_what_it_has_no_answer_for() {
        let mut world = World::default();
        let reply: Value =
            serde_json::from_str(&asked(&mut world, &["bot", "memory", "eng-standup"], None).reply()).expect("a reply");
        assert_eq!(reply["status"], 2);
        let reply: Value = serde_json::from_str(&asked(&mut world, &["bot", "list"], None).reply()).expect("a reply");
        assert_eq!(reply["status"], 2);
    }
}

mod a_message {
    use super::*;

    #[test]
    fn adds_your_line_and_puts_the_bot_to_work() {
        let mut world = World::default();
        let said = printed(asked(&mut world, &["bot", "say", "eng-standup", "--json", "-"], Some(" Skip today \n")));
        assert_eq!(said["bot"], "eng-standup");
        assert_eq!(
            (said["line"]["id"].clone(), said["line"]["kind"].clone(), said["line"]["text"].clone()),
            (5.into(), "you".into(), "Skip today".into())
        );
        assert_eq!(kept(&world, "eng-standup").listed().state, THINKING);
    }

    #[rstest]
    #[case::blank(Some(" \n "))]
    #[case::nothing(None)]
    fn refuses_an_empty_one(#[case] stdin: Option<&str>) {
        let mut world = World::default();
        let reply: Value =
            serde_json::from_str(&asked(&mut world, &["bot", "say", "eng-standup", "--json", "-"], stdin).reply())
                .expect("a reply");
        assert_eq!((reply["status"].clone(), reply["error"].clone()), (1.into(), "Error: the message is empty".into()));
        assert_eq!(kept(&world, "eng-standup").lines.len(), 4);
    }

    #[tokio::test(start_paused = true)]
    async fn is_answered_after_a_moment() {
        let (store, _) = entered().await;
        let queue = store.queue().expect("the demo has a queue");
        queue
            .ask(bots::say_args("eng-standup"), Some(Stdin::Text("Skip today".to_owned())))
            .await
            .expect("the demo takes it");
        time::sleep(Duration::from_secs(1)).await;
        let thinking = listed(&store)[1].clone();
        time::sleep(THINKING_AT_MOST).await;
        let answered = listed(&store)[1].clone();
        assert_eq!(
            (thinking.state.as_str(), thinking.last.map(|last| last.kind)),
            ("thinking", Some("you".to_owned()))
        );
        assert_eq!((answered.state.as_str(), answered.unread), ("idle", 1));
        let last = answered.last.expect("the answer");
        assert_eq!(
            (last.kind.as_str(), last.text.as_str()),
            ("bot", "Noted. I will put it at the top of tomorrow's **standup**.")
        );
    }
}

mod a_stop {
    use super::*;

    #[test]
    fn drops_the_answer_and_says_so() {
        let mut world = World::default();
        let stopped = printed(asked(&mut world, &["bot", "stop", "pr-reviewer"], None));
        assert_eq!((stopped["bot"].clone(), stopped["stopped"].clone()), ("pr-reviewer".into(), true.into()));
        let reviewer = kept(&world, "pr-reviewer");
        assert_eq!((reviewer.due, reviewer.listed().state.as_str()), (None, IDLE));
        let last = reviewer.lines.last().expect("a line");
        assert_eq!((last.kind.as_str(), last.text.as_str()), ("notice", STOPPED));
    }

    #[test]
    fn leaves_an_idle_bot_as_it_was() {
        let mut world = World::default();
        let stopped = printed(asked(&mut world, &["bot", "stop", "eng-standup"], None));
        assert_eq!(stopped["stopped"], false);
        assert_eq!(kept(&world, "eng-standup").lines.len(), 4);
    }
}

mod a_seen_mark {
    use super::*;

    #[test]
    fn clears_what_was_unread() {
        let mut world = World::default();
        let revision = world.session.revision;
        assert_eq!(printed(asked(&mut world, &["bot", "seen", "pr-reviewer"], None))["bot"], "pr-reviewer");
        assert_eq!(kept(&world, "pr-reviewer").unread, 0);
        assert!(world.session.revision > revision);
    }
}

mod settling {
    use super::*;

    #[test]
    fn answers_a_bot_whose_time_is_over_and_no_other() {
        let mut world = World::default();
        world.settle_bots(Instant::now());
        assert!(kept(&world, "pr-reviewer").due.is_some());
        world.settle_bots(Instant::now() + Duration::from_secs(120));
        let reviewer = kept(&world, "pr-reviewer");
        assert_eq!((reviewer.due.is_none(), reviewer.unread, reviewer.lines.len()), (true, 2, 4));
        assert_eq!(reviewer.lines.last().map(|line| line.kind.as_str()), Some("bot"));
        assert_eq!(kept(&world, "eng-standup").lines.len(), 4);
    }
}

mod the_sample_times {
    use super::*;

    #[test]
    fn put_each_line_its_minutes_before_the_moment_of_entering() {
        let entered = SystemTime::UNIX_EPOCH + Duration::from_secs(1_000_000);
        let bots = sampled(crate::demo::data::bots(), entered);
        let reviewer = &bots.kept[0];
        let ats: Vec<i64> = reviewer.lines.iter().map(|line| line.at).collect();
        assert_eq!(ats, [1_000_000 - 52 * 60, 1_000_000 - 50 * 60, 1_000_000 - 5 * 60]);
    }
}

mod the_events {
    use super::*;

    fn told(world: &World, since: SystemTime, told: &mut usize) -> Vec<Value> {
        world.bots.told(since, told).iter().map(|line| serde_json::from_str(line).expect("an event")).collect()
    }

    #[test]
    fn tell_a_line_and_the_state_once() {
        let mut world = World::default();
        let (since, mut count) = (world.now() - Duration::from_secs(1), 0);
        asked(&mut world, &["bot", "say", "eng-standup", "--json", "-"], Some("Skip today"));
        let first = told(&world, since, &mut count);
        assert_eq!(first.len(), 2);
        assert_eq!(
            (first[0]["event"].clone(), first[0]["bot"].clone(), first[0]["line"]["text"].clone()),
            ("bot".into(), "eng-standup".into(), "Skip today".into())
        );
        assert_eq!(first[1]["state"], THINKING);
        assert_eq!(told(&world, since, &mut count), Vec::<Value>::new());
    }

    #[test]
    fn tell_nothing_from_the_very_moment_the_stream_opened() {
        let mut world = World::default();
        asked(&mut world, &["bot", "stop", "pr-reviewer"], None);
        let at = world.bots.news.last().expect("an event").0;
        assert_eq!(told(&world, at, &mut 0), Vec::<Value>::new());
    }

    #[test]
    fn tell_nothing_from_before_the_stream_opened() {
        let mut world = World::default();
        asked(&mut world, &["bot", "stop", "pr-reviewer"], None);
        assert_eq!(told(&world, world.now() + Duration::from_secs(1), &mut 0), Vec::<Value>::new());
    }

    #[test]
    fn come_with_the_events_of_the_agents() {
        let mut world = World::default();
        let mut told = crate::demo::status::Told::since(world.now() - Duration::from_secs(1));
        asked(&mut world, &["bot", "seen", "pr-reviewer"], None);
        asked(&mut world, &["bot", "stop", "pr-reviewer"], None);
        let lines = world.events(&mut told);
        assert_eq!(lines.iter().filter(|line| line.contains("\"event\":\"bot\"")).count(), 2);
    }
}
