use std::time::Duration;

use std::sync::Arc;

use futures_util::future::Either;
use rstest::rstest;
use serde_json::Value;
use tokio::sync::{mpsc, watch};
use tokio::time;

use super::{Viewed, claimed};
use crate::cli::surface::Size;
use crate::demo::DemoTransport;
use crate::demo::tests::entered;
use crate::demo::world::World;
use crate::follow::Lines;
use crate::terminal::grid::Line;
use crate::terminal::live::{Screen, Terminal};
use crate::terminal::shown::Update;
use crate::transport::{self, Output};

const SIZE: Size = Size { cols: 80, rows: 24 };

async fn painted(tab: u64, size: Size, fit: bool) -> Update {
    let (store, _) = entered().await;
    let (said, mut heard) = mpsc::unbounded_channel();
    let terminal = Terminal { tab, pane: None, size };
    let (fitting, fitted) = watch::channel(fit);
    tokio::spawn(async move {
        let _fitting = fitting;
        terminal.run(store, fitted, move |screen| drop(said.send(screen))).await;
    });
    time::sleep(Duration::from_secs(1)).await;
    let screens: Vec<Screen> = std::iter::from_fn(|| heard.try_recv().ok()).collect();
    let [Screen::Update(update)] = screens.as_slice() else { panic!("the terminal showed {screens:?}") };
    update.clone()
}

fn text(line: &Line) -> String {
    line.iter().map(|run| run.text.as_str()).collect()
}

fn texts(update: &Update) -> Vec<String> {
    update.rows.iter().map(|(_, line)| text(line)).collect()
}

mod the_terminal {
    use super::*;

    #[rstest]
    #[tokio::test(start_paused = true)]
    async fn paints_every_tab_in_colour_followed_or_fitted(
        #[values(3, 5, 7, 9, 12, 16)] tab: u64,
        #[values(false, true)] fit: bool,
    ) {
        let update = painted(tab, SIZE, fit).await;

        let runs = update.rows.iter().flat_map(|(_, line)| line);
        let coloured = runs.filter(|run| run.style.fg.is_some() && !run.text.trim().is_empty()).count();
        assert!(update.replaced);
        assert_eq!(update.size, SIZE);
        assert!(coloured > 1, "only {coloured} coloured runs");
    }

    #[tokio::test(start_paused = true)]
    async fn shows_the_end_of_an_output_taller_than_itself() {
        let update = painted(3, Size { cols: 80, rows: 3 }, false).await;

        assert_eq!(texts(&update), ["", "> ", "  ⏵⏵ accept edits on (shift+tab to cycle)"]);
    }

    #[tokio::test(start_paused = true)]
    async fn wraps_the_lines_wider_than_itself() {
        let update = painted(9, Size { cols: 20, rows: 60 }, true).await;

        let rows = texts(&update);
        assert_eq!(rows[..3], ["demo@studio ~/src/ac", "me-store (main) $ gi", "t log --oneline -4"]);
        assert!(rows.iter().all(|row| row.chars().count() <= 20), "{rows:?}");
    }

    #[tokio::test(start_paused = true)]
    async fn wraps_a_cell_a_row_with_no_columns() {
        let update = painted(9, Size { cols: 0, rows: 2 }, true).await;

        assert_eq!(texts(&update), ["$", " "]);
    }
}

mod a_view {
    use super::*;

    #[tokio::test]
    async fn that_was_never_opened_has_no_surface() {
        let argv = ["surface", "--view", "99", "--patches"].map(str::to_owned).to_vec();
        let answer = transport::output(&DemoTransport::new(), argv).await.expect("the demo answers");
        let stderr = "error: no view 99".to_owned();
        assert_eq!(answer, Output { stdout: String::new(), stderr, code: 1 });
    }
}

fn owned(argv: &[&str]) -> Vec<String> {
    argv.iter().map(|word| (*word).to_owned()).collect()
}

fn claims_and_controls(line: &str) -> (Value, Value) {
    let line: Value = serde_json::from_str(line).expect("a view line");
    (line["view"]["claims"].clone(), line["view"]["controls"].clone())
}

mod a_view_line {
    use super::*;

    #[rstest]
    #[case::claiming(&["view", "--tab", "3", "--cols", "80", "--rows", "24"], true)]
    #[case::without_a_claim(&["view", "--tab", "3", "--cols", "80", "--rows", "24", "--no-claim"], false)]
    #[tokio::test]
    async fn claims_and_controls_the_tab_unless_told_not_to(#[case] argv: &[&str], #[case] claims: bool) {
        let mut lines = Lines::open(Arc::new(DemoTransport::new()), owned(argv));
        let Either::Left(line) = lines.heard().await else { panic!("the view ended") };
        assert_eq!(claims_and_controls(&line), (claims.into(), claims.into()));
    }
}

mod a_claim {
    use super::*;

    #[rstest]
    #[case::let_go(true, "--no-claim", false)]
    #[case::taken(false, "--claim", true)]
    #[case::left_alone(true, "--hidden", true)]
    fn changes_the_next_line_of_the_view(#[case] before: bool, #[case] flag: &str, #[case] after: bool) {
        let mut world = World::default();
        world.views.insert(3, Viewed { size: SIZE, claims: before });
        let answer: Value =
            serde_json::from_str(&claimed(&mut world, &owned(&["view-set", "--view", "3", flag])).reply())
                .expect("an answer");
        assert_eq!(answer["status"], 0);
        assert_eq!(claims_and_controls(&world.view(3, SIZE)), (after.into(), after.into()));
    }

    #[tokio::test]
    async fn of_a_view_that_was_never_opened_fails() {
        let argv = owned(&["view-set", "--view", "99", "--claim"]);
        let answer = transport::output(&DemoTransport::new(), argv).await.expect("the demo answers");
        let stderr = "error: no view 99".to_owned();
        assert_eq!(answer, Output { stdout: String::new(), stderr, code: 1 });
    }
}
