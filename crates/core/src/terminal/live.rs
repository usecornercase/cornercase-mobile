use std::future;
use std::pin::{Pin, pin};
use std::sync::Arc;
use std::time::Duration;

use futures_util::future::{Either, select};
use tokio::sync::watch;
use tokio::time::{self, Instant};

use super::fit::{Heard, Over, Watching};
use super::grid::{Applied, Changes, Grid};
use super::shown::{Shown, Update};
use crate::cli::status::Snapshot;
use crate::cli::surface::{Frame, Size};
use crate::error::Error;
use crate::follow::{self, After, Ended, Lines, Notice, Reached, Told, Visit};
use crate::queue::Queue;
use crate::store::Store;
use crate::transport::{Transport, json_error};

const REDRAW: &str = "redraw";
const REDRAW_AGAIN: Duration = Duration::from_secs(2);
const LEAVING: Duration = Duration::from_secs(5);

pub type Step = follow::Step<Changes>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Source {
    pub(crate) view: u64,
    pub(crate) tab: u64,
}

impl Source {
    fn shows(self, frame: &Frame) -> bool {
        frame.view == Some(self.view) && frame.tab == self.tab
    }
}

pub(crate) struct Live {
    lines: Lines,
    drawing: Drawing,
}

struct Drawing {
    source: Source,
    queue: Queue,
    grid: Grid,
    redrawing: Option<Instant>,
}

impl Live {
    pub(crate) fn open(transport: Arc<dyn Transport>, queue: Queue, source: Source) -> Self {
        let lines = Lines::open(transport, surface(source));
        Self { lines, drawing: Drawing { source, queue, grid: Grid::default(), redrawing: None } }
    }

    pub(crate) fn grid(&self) -> &Grid {
        &self.drawing.grid
    }

    pub(crate) fn saw_projection(&mut self, projection: u64) {
        self.drawing.grid.saw_projection(projection);
    }

    pub(crate) async fn next(&mut self) -> Step {
        self.lines.next(|line| self.drawing.applied(line)).await
    }
}

impl Drawing {
    fn applied(&mut self, line: &str) -> Option<Step> {
        let frame: Frame = match serde_json::from_str(line) {
            Ok(frame) => frame,
            Err(error) => return Some(Step::Warned(json_error(&error))),
        };
        if !self.source.shows(&frame) {
            return None;
        }
        let surface = frame.surface;
        if frame.base.is_some() && self.still_redrawing(surface) {
            return None;
        }
        if self.grid.apply(frame) == Applied::NeedRedraw {
            self.redraw(surface);
            return None;
        }
        self.redrawing = None;
        let changes = self.grid.changed_rows();
        self.grid.is_current().then_some(Step::Changed(changes))
    }

    fn still_redrawing(&mut self, surface: u64) -> bool {
        let Some(asked) = self.redrawing else {
            return false;
        };
        if asked.elapsed() >= REDRAW_AGAIN {
            self.redraw(surface);
        }
        true
    }

    fn redraw(&mut self, surface: u64) {
        self.redrawing = Some(Instant::now());
        self.queue.coalesced(REDRAW, vec![REDRAW.to_owned(), "--surface".to_owned(), surface.to_string()]);
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Unfitted {
    TakenBack,
    Refused(Error),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Screen {
    Update(Update),
    Failed(Error),
    Closed,
    Fit(Unfitted),
}

impl Notice for Screen {
    fn failed(error: Error) -> Self {
        Self::Failed(error)
    }

    fn closed() -> Self {
        Self::Closed
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Terminal {
    pub tab: u64,
    pub pane: Option<u64>,
    pub size: Size,
}

impl Terminal {
    pub async fn run(self, store: Store, fit: watch::Receiver<bool>, sink: impl FnMut(Screen) + Send) {
        let wanted = *fit.borrow();
        let watched = Watched { terminal: self, fit, wanted };
        follow::revisit(&store, |session| holds(session, self.tab), watched, sink).await;
    }
}

struct Watched {
    terminal: Terminal,
    fit: watch::Receiver<bool>,
    wanted: bool,
}

struct OnView {
    watching: Watching,
    shown: Shown,
    claiming: bool,
    used: Arc<dyn Transport>,
}

enum Event {
    Heard(Heard),
    Fit,
    MovedOn,
}

impl Visit for Watched {
    type Said = Screen;

    async fn visit<S: FnMut(Screen) + Send>(
        &mut self,
        store: &Store,
        reached: Reached,
        told: &mut Told<Screen, S>,
    ) -> After {
        let Terminal { tab, pane, size } = self.terminal;
        let used = reached.transport.clone();
        let mut moved_on = pin!(follow::moved_on(store, &used));
        let watching = Watching::open(reached.transport, reached.queue, tab, size, self.wanted);
        let mut on = OnView { watching, shown: Shown::new(pane), claiming: self.wanted, used: used.clone() };
        loop {
            let after = match next(&mut on.watching, &mut self.fit, moved_on.as_mut()).await {
                Event::Heard(heard) => self.heard(&mut on, heard, store, told).await,
                Event::Fit => self.refit(&mut on, told).await,
                Event::MovedOn => Some(After::Settling),
            };
            if let Some(after) = after {
                return after;
            }
        }
    }
}

async fn next(
    watching: &mut Watching,
    fit: &mut watch::Receiver<bool>,
    moved_on: Pin<&mut impl Future<Output = ()>>,
) -> Event {
    match select(select(pin!(watching.next()), pin!(changed(fit))), moved_on).await {
        Either::Left((Either::Left((heard, _)), _)) => Event::Heard(heard),
        Either::Left((Either::Right(((), _)), _)) => Event::Fit,
        Either::Right(((), _)) => Event::MovedOn,
    }
}

impl Watched {
    async fn heard<S: FnMut(Screen)>(
        &mut self,
        on: &mut OnView,
        heard: Heard,
        store: &Store,
        told: &mut Told<Screen, S>,
    ) -> Option<After> {
        match heard {
            Heard::Changed(changes) => {
                let grid = on.watching.grid()?;
                told.said(on.shown.update(grid, &changes).map(Screen::Update));
            }
            Heard::Warned(error) => told.failed(error),
            Heard::TakenBack if on.claiming => return self.taken_back(on, told).await,
            Heard::TakenBack => {}
            Heard::Over(over) => return Some(self.over(on, over, store, told).await),
        }
        None
    }

    async fn taken_back<S: FnMut(Screen)>(&mut self, on: &mut OnView, told: &mut Told<Screen, S>) -> Option<After> {
        let let_go = on.watching.claim(false).await;
        self.wanted = false;
        told.say(Screen::Fit(Unfitted::TakenBack));
        if let Some(Ok(())) = let_go {
            on.claiming = false;
            return None;
        }
        Some(After::AtOnce)
    }

    async fn refit<S: FnMut(Screen)>(&mut self, on: &mut OnView, told: &mut Told<Screen, S>) -> Option<After> {
        self.wanted = *self.fit.borrow_and_update();
        if self.wanted == on.claiming {
            return None;
        }
        match on.watching.claim(self.wanted).await {
            Some(Ok(())) => on.claiming = self.wanted,
            Some(Err(error)) if self.wanted => {
                self.wanted = false;
                told.say(Screen::Fit(Unfitted::Refused(error)));
            }
            Some(Err(_)) | None => return Some(After::AtOnce),
        }
        None
    }

    async fn over<S: FnMut(Screen)>(
        &mut self,
        on: &mut OnView,
        over: Over,
        store: &Store,
        told: &mut Told<Screen, S>,
    ) -> After {
        let still_on = follow::still_on(store, &on.used);
        match over {
            Over::MovedAway => left(store, self.terminal.tab).await,
            Over::Refused(error) if on.claiming && still_on => {
                self.wanted = false;
                told.say(Screen::Fit(Unfitted::Refused(error)));
                return After::AtOnce;
            }
            Over::Refused(error) if !on.claiming => told.ended(Ended::Failed(error), still_on),
            Over::Refused(_) => {}
            Over::Ended(ended) => told.ended(ended, still_on),
        }
        After::Settling
    }
}

async fn changed(fit: &mut watch::Receiver<bool>) {
    if fit.changed().await.is_err() {
        future::pending::<()>().await;
    }
}

async fn left(store: &Store, tab: u64) {
    let mut changes = store.changes();
    let gone = async {
        while store.session().is_some_and(|session| holds(&session, tab)) {
            if changes.next().await.is_none() {
                return;
            }
        }
    };
    let _ = time::timeout(LEAVING, gone).await;
}

pub(crate) fn holds(session: &Snapshot, tab: u64) -> bool {
    let workspaces = session.projects.iter().flat_map(|project| &project.workspaces);
    workspaces.flat_map(|workspace| &workspace.tabs).any(|open| open.id == tab)
}

fn surface(source: Source) -> Vec<String> {
    ["surface", "--view", &source.view.to_string(), "--patches"].map(str::to_owned).into()
}

#[cfg(test)]
mod tests;
