use std::future;
use std::pin::pin;
use std::sync::Arc;

use futures_util::future::{Either, select};

use super::grid::{Changes, Grid};
use super::live::{Live, Source, Step};
use crate::cli::surface::Size;
use crate::cli::view::{self, ViewInfo, ViewLine};
use crate::error::Error;
use crate::follow::{Ended, Lines};
use crate::queue::Queue;
use crate::transport::{self, Transport, json_error};

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Verdict {
    Granted { view: u64, projection: u64 },
    Projection(u64),
    TakenBack,
    MovedAway,
    Refused(Error),
    Ended(Ended),
}

pub(crate) struct Viewing {
    tab: u64,
    granted: bool,
    lines: Lines,
}

impl Viewing {
    pub(crate) fn open(transport: Arc<dyn Transport>, tab: u64, size: Size, claims: bool) -> Self {
        Self { tab, granted: false, lines: Lines::open(transport, view::argv(tab, size, claims)) }
    }

    pub(crate) async fn next(&mut self) -> Verdict {
        match self.lines.heard().await {
            Either::Left(line) => self.judged(&line),
            Either::Right(ended) if self.granted || passing(&ended) => Verdict::Ended(ended),
            Either::Right(ended) => Verdict::Refused(refusal(ended)),
        }
    }

    fn judged(&mut self, line: &str) -> Verdict {
        let view = match serde_json::from_str::<ViewLine>(line) {
            Ok(line) => line.view,
            Err(error) => return Verdict::Refused(json_error(&error)),
        };
        if view.shown.tab != Some(self.tab) {
            return Verdict::MovedAway;
        }
        if taken_back(&view) {
            return Verdict::TakenBack;
        }
        if self.granted {
            return Verdict::Projection(view.projection);
        }
        self.granted = true;
        Verdict::Granted { view: view.id, projection: view.projection }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Heard {
    Changed(Changes),
    Warned(Error),
    TakenBack,
    Over(Over),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Over {
    MovedAway,
    Refused(Error),
    Ended(Ended),
}

pub(crate) struct Watching {
    viewing: Viewing,
    transport: Arc<dyn Transport>,
    queue: Queue,
    view: Option<u64>,
    live: Option<Live>,
}

impl Watching {
    pub(crate) fn open(transport: Arc<dyn Transport>, queue: Queue, tab: u64, size: Size, claims: bool) -> Self {
        let viewing = Viewing::open(transport.clone(), tab, size, claims);
        Self { viewing, transport, queue, view: None, live: None }
    }

    pub(crate) fn grid(&self) -> Option<&Grid> {
        self.live.as_ref().map(Live::grid)
    }

    pub(crate) async fn next(&mut self) -> Heard {
        loop {
            let heard = match heard(&mut self.viewing, self.live.as_mut()).await {
                Either::Left(verdict) => self.judged(verdict),
                Either::Right(step) => Some(stepped(step)),
            };
            if let Some(heard) = heard {
                return heard;
            }
        }
    }

    pub(crate) fn claim(&self, claims: bool) -> impl Future<Output = Option<Result<(), Error>>> + Send + use<> {
        let (transport, view) = (self.transport.clone(), self.view);
        async move {
            let argv = view::claim_args(view?, claims);
            Some(transport::output(&*transport, argv).await.and_then(transport::printed).map(drop))
        }
    }

    fn judged(&mut self, verdict: Verdict) -> Option<Heard> {
        match verdict {
            Verdict::Granted { view, projection } => self.opened(view).saw_projection(projection),
            Verdict::Projection(projection) => self.live.iter_mut().for_each(|live| live.saw_projection(projection)),
            Verdict::TakenBack => return Some(Heard::TakenBack),
            Verdict::MovedAway => return Some(Heard::Over(Over::MovedAway)),
            Verdict::Refused(error) => return Some(Heard::Over(Over::Refused(error))),
            Verdict::Ended(ended) => return Some(Heard::Over(Over::Ended(ended))),
        }
        None
    }

    fn opened(&mut self, view: u64) -> &mut Live {
        self.view = Some(view);
        let source = Source { view, tab: self.viewing.tab };
        self.live.get_or_insert_with(|| Live::open(self.transport.clone(), self.queue.clone(), source))
    }
}

async fn heard(viewing: &mut Viewing, live: Option<&mut Live>) -> Either<Verdict, Step> {
    let stepped = async {
        match live {
            Some(live) => live.next().await,
            None => future::pending().await,
        }
    };
    match select(pin!(viewing.next()), pin!(stepped)).await {
        Either::Left((verdict, _)) => Either::Left(verdict),
        Either::Right((step, _)) => Either::Right(step),
    }
}

fn stepped(step: Step) -> Heard {
    match step {
        Step::Changed(changes) => Heard::Changed(changes),
        Step::Warned(error) => Heard::Warned(error),
        Step::Ended(ended) => Heard::Over(Over::Ended(ended)),
    }
}

fn taken_back(view: &ViewInfo) -> bool {
    let sized = view.cols.is_some() && view.rows.is_some();
    view.active && sized && view.claims && !view.controls
}

fn passing(ended: &Ended) -> bool {
    matches!(ended, Ended::Lost(_) | Ended::Failed(Error::StaleBoot(_)))
}

fn refusal(ended: Ended) -> Error {
    match ended {
        Ended::Failed(error) | Ended::Lost(error) => error,
        Ended::Exited => Error::StreamEnded,
    }
}

#[cfg(test)]
mod tests;
