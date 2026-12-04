use std::sync::Arc;

use super::fit::{Heard, Over, Watching};
use super::grid::{Grid, Line};
use super::live::holds;
use super::question::{Card, Choice, card, cropped, options, recorded};
use crate::cli::pending::{self, Pending};
use crate::cli::surface::{Colours, Size};
use crate::error::Error;
use crate::follow::{self, Ended, Notice, Opened, Reached, Step};
use crate::store::Store;
use crate::transport::Transport;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Question {
    pub pane: u64,
    pub colours: Colours,
    pub rows: Vec<Line>,
    pub options: Vec<Choice>,
    pub card: Option<Card>,
}

impl Question {
    fn of(asked: u64, grid: &Grid, pending: Option<&Pending>) -> Self {
        let Some(pane) = grid.panes.iter().find(|pane| pane.pane == asked) else {
            return Self {
                pane: asked,
                colours: Colours::default(),
                rows: Vec::new(),
                options: Vec::new(),
                card: None,
            };
        };
        let rows = cropped(pane);
        let screen = card(rows, pane.size.cols);
        let card = pending.and_then(|pending| recorded(pending, rows, screen.as_ref())).or(screen);
        Self { pane: pane.pane, colours: pane.colours.clone(), rows: rows.to_vec(), options: options(rows), card }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Asked {
    Question(Question),
    Failed(Error),
    Closed,
}

impl Notice for Asked {
    fn failed(error: Error) -> Self {
        Self::Failed(error)
    }

    fn closed() -> Self {
        Self::Closed
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Asking {
    pub tab: u64,
    pub pane: u64,
    pub boot: String,
    pub size: Size,
}

impl Asking {
    pub async fn run(self, store: Store, sink: impl FnMut(Asked) + Send) {
        let reading = |reached: Reached| Reading {
            transport: Arc::clone(&reached.transport),
            watching: Watching::open(reached.transport, reached.queue, self.tab, self.size, false),
            pane: self.pane,
            boot: self.boot.clone(),
            pending: None,
            recalled: false,
            last: None,
        };
        follow::reopen(&store, |session| holds(session, self.tab), reading, sink).await;
    }
}

struct Reading {
    transport: Arc<dyn Transport>,
    watching: Watching,
    pane: u64,
    boot: String,
    pending: Option<Pending>,
    recalled: bool,
    last: Option<Question>,
}

impl Reading {
    async fn recall(&mut self) {
        if !self.recalled {
            self.pending = pending::read(self.transport.as_ref(), self.pane, &self.boot).await;
            self.recalled = true;
        }
    }

    fn asked(&mut self) -> Option<Asked> {
        let question = Question::of(self.pane, self.watching.grid()?, self.pending.as_ref());
        if self.last.as_ref() == Some(&question) {
            return None;
        }
        self.last = Some(question.clone());
        Some(Asked::Question(question))
    }
}

impl Opened for Reading {
    type Said = Asked;

    async fn next(&mut self) -> Step<Option<Asked>> {
        self.recall().await;
        loop {
            match self.watching.next().await {
                Heard::Changed(_) => return Step::Changed(self.asked()),
                Heard::Warned(error) => {
                    self.last = None;
                    return Step::Warned(error);
                }
                Heard::TakenBack => {}
                Heard::Over(over) => return Step::Ended(ended(over)),
            }
        }
    }
}

fn ended(over: Over) -> Ended {
    match over {
        Over::MovedAway => Ended::Exited,
        Over::Refused(error) => Ended::Failed(error),
        Over::Ended(ended) => ended,
    }
}

#[cfg(test)]
mod tests;
