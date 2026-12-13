use serde_json::Value;

use super::answer;
use crate::cli::context::{self, ContextBreakdown, ContextUse};
use crate::demo::DemoTransport;
use crate::demo::tests::entered;
use crate::demo::world::{BOOT, World, tabs};
use crate::error::Error;
use crate::transport::json;

const CHECKOUT: u64 = 4;
const SHELL: u64 = 10;

async fn asked(pane: u64, cached: bool) -> Result<ContextUse, Error> {
    json(&DemoTransport::new(), context::args(pane, BOOT, cached)).await
}

async fn breakdown() -> ContextBreakdown {
    let read = asked(CHECKOUT, false).await.expect("the demo reads its agents");
    read.breakdown.expect("a fresh read breaks the context down")
}

fn of_kind(breakdown: &ContextBreakdown, kind: &str) -> u64 {
    breakdown.categories.iter().filter(|category| category.kind == kind).map(|category| category.tokens).sum()
}

mod a_cached_read {
    use super::*;

    #[tokio::test]
    async fn answers_the_percentage_of_the_pane_without_a_breakdown() {
        let read = asked(CHECKOUT, true).await.expect("the demo reads its agents");
        assert_eq!((read.percent, read.age, read.breakdown), (Some(62), None, None));
        assert_eq!((read.title.as_deref(), read.model.as_deref()), (Some("Claude Code"), Some("Opus 5.5")));
    }
}

mod a_compacted_pane {
    use super::*;

    fn compacted(world: &mut World) {
        let mut panes = tabs(&mut world.session).flat_map(|tab| tab.panes.iter_mut());
        let pane = panes.find(|pane| pane.id == CHECKOUT).expect("the checkout's pane");
        (pane.context, pane.compacted) = (None, true);
    }

    #[test]
    fn says_it_was_compacted_without_a_percentage() {
        let mut world = World::default();
        compacted(&mut world);
        let reply: Value =
            serde_json::from_str(&answer(&world, CHECKOUT, &context::args(CHECKOUT, BOOT, false)).reply())
                .expect("the demo replies with JSON");
        let read: ContextUse = serde_json::from_str(reply["text"].as_str().expect("its text")).expect("a context read");
        assert_eq!((read.percent, read.compacted, read.breakdown), (None, true, None));
    }
}

mod a_fresh_read {
    use super::*;

    #[tokio::test]
    async fn is_read_just_now() {
        let read = asked(CHECKOUT, false).await.expect("the demo reads its agents");
        assert_eq!((read.percent, read.age), (Some(62), Some(0)));
    }

    #[tokio::test]
    async fn uses_the_percentage_of_the_pane_of_the_window() {
        let read = breakdown().await;
        assert_eq!((read.total_tokens * 100 / read.max_tokens, read.percent), (62, 62));
        assert_eq!(read.conversation.as_deref(), Some("demo-4"));
    }

    #[tokio::test]
    async fn adds_up_its_used_categories_to_the_total() {
        let read = breakdown().await;
        assert_eq!(of_kind(&read, "used"), read.total_tokens);
    }

    #[tokio::test]
    async fn fills_the_window_with_the_total_the_buffer_and_the_free_space() {
        let read = breakdown().await;
        assert_eq!(read.total_tokens + of_kind(&read, "buffer") + of_kind(&read, "free"), read.max_tokens);
    }

    #[tokio::test]
    async fn lists_the_memory_files_and_the_servers() {
        let read = breakdown().await;
        assert_eq!((read.memory_files.len(), read.mcp_servers.len()), (2, 2));
    }
}

mod a_refusal {
    use super::*;

    #[tokio::test]
    async fn names_an_unknown_pane_in_the_words_of_cornercase() {
        let stderr = "Error: there is no pane 999; `cornercase status` lists them".to_owned();
        assert_eq!(asked(999, true).await, Err(Error::Failed { code: 1, stderr }));
    }

    #[tokio::test]
    async fn says_a_shell_runs_no_agent() {
        let stderr = format!("Error: pane {SHELL} runs no agent cornercase reads");
        assert_eq!(asked(SHELL, false).await, Err(Error::Failed { code: 1, stderr }));
    }

    #[tokio::test]
    async fn is_unknown_without_json() {
        let plain: Vec<String> =
            context::args(CHECKOUT, BOOT, false).into_iter().filter(|word| word != "--json").collect();
        let answer = json::<ContextUse>(&DemoTransport::new(), plain).await;
        assert!(
            matches!(answer, Err(Error::Failed { ref stderr, .. }) if stderr.contains("the demo has no answer")),
            "{answer:?}"
        );
    }
}

mod the_board {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn carries_the_context_use_of_each_agent() {
        let rows = entered().await.0.agents().expect("the demo shows a board");
        let row = rows.iter().find(|row| row.pane == CHECKOUT).expect("a row for the checkout");
        assert_eq!((row.context, row.compacted), (Some(62), false));
    }
}
