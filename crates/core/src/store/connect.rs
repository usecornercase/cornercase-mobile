use std::sync::Arc;

use super::{Connection, Driver};
use crate::cli::contract::{self, Descriptor};
use crate::error::Error;
use crate::machines::pick::{PickError, Picked, pick_route};
use crate::machines::route::Route;
use crate::transport::Transport;

#[derive(Debug, PartialEq, Eq)]
pub(super) enum Failure {
    Stop(Connection),
    Retry(Error),
}

impl<F> Driver<F>
where
    F: Fn(&Route) -> Result<Arc<dyn Transport>, Error> + Send + Sync,
{
    pub(super) async fn connect(&mut self) -> Result<Picked, Failure> {
        self.learn();
        let picked = pick_route(&self.machine, &self.factory, self.config).await.map_err(classify)?;
        let descriptor = Descriptor::from_value(picked.contract.clone())
            .map_err(|error| Failure::Stop(Connection::Incompatible(error)))?;
        self.shared.restarted(descriptor.boot());
        self.join(&picked.transport);
        let missing = contract::missing(&descriptor);
        if missing.is_empty() { Ok(picked) } else { Err(Failure::Stop(Connection::Missing(missing))) }
    }

    fn learn(&mut self) {
        for route in self.shared.learned() {
            if !self.machine.routes.iter().any(|saved| saved.address() == route.address()) {
                self.machine.routes.push(route);
            }
        }
    }
}

fn classify(error: PickError) -> Failure {
    let PickError::AllFailed(failures) = error else {
        return Failure::Stop(Connection::NotPaired);
    };
    let errors: Vec<Error> = failures.into_iter().map(|(_, error)| contract::outdated(error)).collect();
    if errors.contains(&Error::Outdated) {
        return Failure::Stop(Connection::Incompatible(Error::Outdated));
    }
    if errors.contains(&Error::NotPaired) {
        return Failure::Stop(Connection::NotPaired);
    }
    if errors.contains(&Error::CertificateChanged) {
        return Failure::Stop(Connection::PairAgain(Error::CertificateChanged));
    }
    match errors.iter().find(|error| !matches!(error, Error::NoToken | Error::Unencrypted)) {
        Some(error) => Failure::Retry(error.clone()),
        None => Failure::Stop(unusable(&errors)),
    }
}

fn unusable(errors: &[Error]) -> Connection {
    if errors.contains(&Error::Unencrypted) { Connection::PairAgain(Error::Unencrypted) } else { Connection::NotPaired }
}
