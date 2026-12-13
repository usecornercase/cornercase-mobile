use std::time::Duration;

use tokio::time;

use crate::cli::queue::{self, Scheduled, Shown};
use crate::demo::DemoTransport;
use crate::demo::tests::entered;
use crate::error::Error;
use crate::queue::Outcome;
use crate::store::{Change, Store};
use crate::transport;

const NIGHTLY: u64 = 30;
const NIGHTLY_FAILED: u64 = 31;
const COUPONS: u64 = 32;
const TRIAGE: u64 = 35;
const AUDIT: u64 = 36;
const TRIAGED: u64 = 37;
const HOUR: i64 = 3_600;
const DAY: i64 = 86_400;

async fn asked(store: &Store, argv: Vec<String>) -> Result<String, Error> {
    let queue = store.queue().expect("the demo has a queue");
    let Outcome::Done(text) = queue.ask(argv, None).await? else { panic!("the demo skipped the request") };
    time::sleep(Duration::from_secs(1)).await;
    Ok(text)
}

fn entries(store: &Store) -> Vec<Scheduled> {
    store.scheduled().expect("the demo prints its queue")
}

fn entry(store: &Store, id: u64) -> Scheduled {
    entries(store).into_iter().find(|entry| entry.id == id).expect("the entry")
}

async fn shown(id: u64) -> Shown {
    let read = transport::json(&DemoTransport::new(), queue::show_args(id)).await.expect("the demo shows the entry");
    serde_json::from_value(read).expect("a shown entry")
}

fn refusal(refused: Result<String, Error>) -> String {
    let Err(Error::Failed { code: 1, stderr }) = refused else { panic!("{refused:?}") };
    stderr
}

mod the_feed {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn carries_the_sample_named_by_its_projects() {
        let (store, _) = entered().await;
        let named: Vec<(u64, String, String)> =
            entries(&store).into_iter().map(|entry| (entry.id, entry.label, entry.project)).collect();
        let expected = [
            (30, "Nightly dependency bump", "acme-store"),
            (31, "Nightly dependency bump", "acme-store"),
            (32, "#212 Coupon codes ignore case", "acme-store"),
            (33, "Add offline mode to the forecast", "weather-kit"),
            (34, "Rewrite the receipts in MJML", "acme-store"),
            (35, "Triage new issues", "acme-store"),
            (36, "Weekly dependency audit", "weather-kit"),
            (37, "Triage new issues", "acme-store"),
        ];
        let expected: Vec<(u64, String, String)> =
            expected.iter().map(|(id, label, project)| (*id, (*label).to_owned(), (*project).to_owned())).collect();
        assert_eq!(named, expected);
    }

    #[tokio::test(start_paused = true)]
    async fn carries_a_failed_run_a_waiting_flow_and_a_paused_routine() {
        let (store, _) = entered().await;
        let failed = entry(&store, NIGHTLY_FAILED);
        assert_eq!((failed.state.as_str(), failed.reason.as_deref()), ("failed", Some("npm ci failed")));
        assert_eq!(failed.routine, Some(NIGHTLY));
        let waiting = entry(&store, 34);
        assert_eq!((waiting.waits, waiting.position, waiting.flow.as_deref()), (true, Some(1), Some("classic")));
        let audit = entry(&store, AUDIT);
        assert_eq!((audit.paused, audit.next), (true, None));
        assert_eq!(entry(&store, TRIAGE).next, Some(entry(&store, TRIAGE).at));
    }

    #[tokio::test(start_paused = true)]
    async fn places_the_routines_and_their_runs_on_their_clocks() {
        let (store, _) = entered().await;
        let triaged = entry(&store, TRIAGED);
        let failed = entry(&store, NIGHTLY_FAILED);
        let nightly = entry(&store, NIGHTLY);
        assert_eq!(triaged.started, Some(triaged.at));
        assert_eq!(failed.at % DAY, 3 * HOUR);
        assert_eq!(nightly.at - failed.at, DAY);
        assert_eq!(entry(&store, TRIAGE).at % DAY, 9 * HOUR);
        assert_eq!(entry(&store, AUDIT).at % DAY, 9 * HOUR);
        let opened = entry(&store, COUPONS).at - 180 * 60;
        assert!(triaged.at <= opened && triaged.at / DAY == opened / DAY, "{} against {opened}", triaged.at);
        assert!(triaged.result);
        assert_eq!(entry(&store, COUPONS).started, None);
    }

    #[tokio::test(start_paused = true)]
    async fn counts_from_the_wall_clock() {
        let (store, _) = entered().await;
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).expect("after 1970").as_secs();
        let due = i64::try_from(now).expect("a time that fits") + 180 * 60;
        assert!((entry(&store, COUPONS).at - due).abs() < 120, "{} against {due}", entry(&store, COUPONS).at);
    }
}

mod in_the_phones_zone {
    use super::*;

    async fn nightly_at(offset_minutes: i32) -> Scheduled {
        let demo = DemoTransport::local(offset_minutes);
        let factory = move |_: &crate::machines::route::Route| {
            Ok(std::sync::Arc::new(demo.clone()) as std::sync::Arc<dyn crate::transport::Transport>)
        };
        let (store, driver) = Store::new(
            crate::demo::machine(crate::machines::MachineId(1)),
            factory,
            crate::machines::pick::PickConfig::default(),
        );
        tokio::spawn(driver);
        time::sleep(Duration::from_secs(60)).await;
        entry(&store, NIGHTLY)
    }

    #[tokio::test(start_paused = true)]
    async fn puts_a_routine_on_the_clock_of_the_given_offset() {
        for offset in [120, -300, 0] {
            let at = nightly_at(offset).await.at + i64::from(offset) * 60;
            assert_eq!(at.rem_euclid(24 * 60 * 60), 3 * 60 * 60, "offset {offset}");
        }
    }
}

mod running {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn a_routine_adds_a_started_run_after_its_failed_one() {
        let (store, _) = entered().await;
        let printed = asked(&store, queue::run_args(NIGHTLY)).await.expect("the demo runs the routine");
        let run = entry(&store, printed.parse().expect("the run's id"));
        assert_eq!((run.state.as_str(), run.routine, run.repeat), ("started", Some(NIGHTLY), None));
        assert!(run.started > entry(&store, NIGHTLY_FAILED).started);
        assert_eq!(run.pane, None);
    }

    #[tokio::test(start_paused = true)]
    async fn a_run_of_a_paused_routine_is_not_paused() {
        let (store, _) = entered().await;
        assert!(entry(&store, AUDIT).paused);
        let printed = asked(&store, queue::run_args(AUDIT)).await.expect("the demo runs the routine");
        let run = entry(&store, printed.parse().expect("the run's id"));
        assert_eq!((run.paused, run.routine), (false, Some(AUDIT)));
        assert!(entry(&store, AUDIT).paused);
    }

    #[tokio::test(start_paused = true)]
    async fn a_pending_entry_starts_it() {
        let (store, _) = entered().await;
        assert_eq!(asked(&store, queue::run_args(COUPONS)).await.as_deref(), Ok("32"));
        let started = entry(&store, COUPONS);
        assert_eq!(started.state, "started");
        assert!(started.started.is_some());
    }

    #[tokio::test(start_paused = true)]
    async fn an_entry_only_once() {
        let (store, _) = entered().await;
        asked(&store, queue::run_args(COUPONS)).await.expect("the first run");
        let refused = asked(&store, queue::run_args(COUPONS)).await;
        assert_eq!(refusal(refused), "error: this queue entry has already started");
    }

    #[tokio::test(start_paused = true)]
    async fn prints_a_new_feed_line() {
        let (store, _) = entered().await;
        let mut changes = store.changes();
        asked(&store, queue::run_args(COUPONS)).await.expect("the run");
        let mut seen = Vec::new();
        while let Some(Some(change)) = futures_util::FutureExt::now_or_never(changes.next()) {
            seen.push(change);
        }
        assert!(seen.contains(&Change::App), "{seen:?}");
    }
}

mod pausing {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn pauses_then_resumes_a_routine() {
        let (store, _) = entered().await;
        assert_eq!(asked(&store, queue::pause_args(TRIAGE)).await.as_deref(), Ok("35"));
        let paused = entry(&store, TRIAGE);
        assert_eq!((paused.paused, paused.next), (true, None));
        asked(&store, queue::resume_args(TRIAGE)).await.expect("the demo resumes the routine");
        let resumed = entry(&store, TRIAGE);
        assert_eq!((resumed.paused, resumed.next), (false, Some(resumed.at)));
    }

    #[tokio::test(start_paused = true)]
    async fn refuses_an_entry_that_is_not_a_routine() {
        let (store, _) = entered().await;
        let refused = asked(&store, queue::pause_args(COUPONS)).await;
        assert_eq!(refusal(refused), "error: entry 32 is not a routine");
    }

    #[tokio::test(start_paused = true)]
    async fn refuses_an_unknown_entry() {
        let (store, _) = entered().await;
        let refused = asked(&store, queue::resume_args(99)).await;
        assert_eq!(refusal(refused), "error: there is no queue entry 99");
    }
}

mod showing {
    use super::*;

    #[tokio::test]
    async fn shows_the_result_of_a_run() {
        let shown = shown(TRIAGED).await;
        let started = shown.started.expect("the run started");
        let result = shown.result.expect("the run's result");
        assert_eq!(result.at - started, 10 * 60);
        assert!(result.text.starts_with("Labelled **4 issues**"), "{}", result.text);
        assert_eq!((result.cut, result.agent.as_deref(), result.pull_request), (false, Some("claude"), None));
    }

    #[tokio::test]
    async fn says_why_an_entry_has_no_result() {
        let shown = shown(NIGHTLY_FAILED).await;
        assert_eq!((shown.result, shown.note.as_deref()), (None, Some("this entry kept no result")));
    }

    #[tokio::test]
    async fn refuses_an_unknown_entry() {
        let refused = transport::json::<Shown>(&DemoTransport::new(), queue::show_args(99)).await;
        assert!(matches!(refused, Err(Error::Failed { code: 1, .. })), "{refused:?}");
    }

    #[tokio::test]
    async fn has_no_answer_for_another_word() {
        let argv = ["queue", "list", "--json"].map(str::to_owned).to_vec();
        let refused = transport::json::<Shown>(&DemoTransport::new(), argv).await;
        assert!(matches!(refused, Err(Error::Failed { code: 2, .. })), "{refused:?}");
    }
}

mod adding {
    use super::*;

    const MINUTE: i64 = 60;

    fn add(words: &[&str]) -> Vec<String> {
        ["queue", "add"].iter().chain(words).map(|word| (*word).to_owned()).collect()
    }

    fn now() -> i64 {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).expect("after 1970").as_secs();
        i64::try_from(now).expect("a time that fits")
    }

    async fn added(store: &Store, words: &[&str]) -> Scheduled {
        let printed = asked(store, add(words)).await.expect("the demo adds the entry");
        entry(store, printed.parse().expect("the new id"))
    }

    fn near(at: i64, due: i64) {
        assert!((at - due).abs() < 120, "{at} against {due}");
    }

    #[tokio::test(start_paused = true)]
    async fn a_timed_one_is_pending_after_its_delay() {
        let (store, _) = entered().await;
        let words = ["--at=in 2h", "--agent=claude", "--workspace", "2", "--prompt=Fix the login\nthen the logout"];
        let entry = added(&store, &words).await;
        assert_eq!(entry.id, 38);
        let read = (entry.label.as_str(), entry.project.as_str(), entry.agent.as_str(), entry.state.as_str());
        assert_eq!(read, ("Fix the login", "acme-store", "claude", "pending"));
        assert_eq!((entry.repeat, entry.waits, entry.started, entry.flow), (None, false, None, None));
        near(entry.at, now() + 2 * 60 * MINUTE);
    }

    #[tokio::test(start_paused = true)]
    async fn names_it_by_the_first_forty_characters() {
        let (store, _) = entered().await;
        let long = format!("--prompt={}", "a".repeat(50));
        let entry = added(&store, &["--at=in 30m", "--project", "14", &long]).await;
        assert_eq!((entry.label, entry.project.as_str()), ("a".repeat(40), "weather-kit"));
        near(entry.at, now() + 30 * MINUTE);
    }

    #[tokio::test(start_paused = true)]
    async fn claudes_reset_is_the_samples() {
        let (store, _) = entered().await;
        let entry = added(&store, &["--at=claude reset", "--agent=claude", "--workspace", "2", "--prompt=go"]).await;
        near(entry.at, now() + 134 * MINUTE);
    }

    #[tokio::test(start_paused = true)]
    async fn a_free_machine_waits_last_in_line() {
        let (store, _) = entered().await;
        let words = ["--when", "free", "--flow=classic", "--project", "1", "--prompt=go"];
        let entry = added(&store, &words).await;
        assert_eq!((entry.waits, entry.position, entry.flow.as_deref()), (true, Some(2), Some("classic")));
        assert_eq!(entry.why.as_deref(), Some("needs 4 GB · this computer 4.1 GB"));
        near(entry.at, now());
    }

    #[tokio::test(start_paused = true)]
    async fn a_daily_repeat_is_a_routine_on_its_clock() {
        let (store, _) = entered().await;
        let entry = added(&store, &["--every=day 09:00", "--agent=claude", "--project", "1", "--prompt=go"]).await;
        assert_eq!(entry.repeat.as_deref(), Some("day 09:00"));
        assert_eq!((entry.at % DAY, entry.next), (9 * HOUR, Some(entry.at)));
        assert!(entry.at > now() && entry.at <= now() + DAY, "{}", entry.at);
    }

    #[tokio::test(start_paused = true)]
    async fn an_interval_is_a_routine_after_it() {
        let (store, _) = entered().await;
        let entry = added(&store, &["--every=2h", "--agent=claude", "--project", "1", "--prompt=go"]).await;
        assert_eq!((entry.repeat.as_deref(), entry.next), (Some("2h"), Some(entry.at)));
        near(entry.at, now() + 2 * HOUR);
    }

    #[rstest::rstest]
    #[case::days("in 3d", 3 * DAY)]
    #[case::weeks("in 2w", 14 * DAY)]
    #[tokio::test(start_paused = true)]
    async fn counts_days_and_weeks(#[case] at: &str, #[case] after: i64) {
        let (store, _) = entered().await;
        let entry = added(&store, &[&format!("--at={at}"), "--project", "1", "--prompt=go"]).await;
        near(entry.at, now() + after);
    }

    #[tokio::test(start_paused = true)]
    async fn prints_a_new_feed_line() {
        let (store, _) = entered().await;
        let before = entries(&store).len();
        added(&store, &["--at=in 1w", "--project", "1", "--prompt=go"]).await;
        assert_eq!(entries(&store).len(), before + 1);
    }

    #[tokio::test(start_paused = true)]
    async fn refuses_one_without_a_prompt() {
        let (store, _) = entered().await;
        let refused = asked(&store, add(&["--at=in 2h", "--workspace", "2"])).await;
        assert_eq!(refusal(refused), "error: queue add needs --prompt or --issue");
    }

    #[rstest::rstest]
    #[case::an_unknown_workspace(&["--at=in 2h", "--workspace", "99", "--prompt=go"])]
    #[case::an_unknown_project(&["--at=in 2h", "--project", "99", "--prompt=go"])]
    #[case::no_place(&["--at=in 2h", "--prompt=go"])]
    #[case::an_unread_time(&["--at=22:00", "--workspace", "2", "--prompt=go"])]
    #[case::a_zero_delay(&["--at=in 0m", "--workspace", "2", "--prompt=go"])]
    #[case::an_unread_repeat(&["--every=often", "--workspace", "2", "--prompt=go"])]
    #[case::another_wait(&["--when", "idle", "--workspace", "2", "--prompt=go"])]
    #[case::no_time(&["--workspace", "2", "--prompt=go"])]
    #[tokio::test(start_paused = true)]
    async fn has_no_answer_for(#[case] words: &[&str]) {
        let (store, _) = entered().await;
        let refused = asked(&store, add(words)).await;
        let Err(Error::Failed { code: 2, .. }) = refused else { panic!("{refused:?}") };
    }
}
