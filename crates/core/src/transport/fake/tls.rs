use std::io;
use std::sync::Arc;

use rustls::ServerConfig;
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use tokio::net::TcpStream;
use tokio_rustls::TlsAcceptor;
use tokio_rustls::server::TlsStream;

use crate::transport::tls::Fingerprint;

const CERTIFICATE: &[u8] = include_bytes!("../../../tests/fixtures/tls/certificate.der");
const KEY: &[u8] = include_bytes!("../../../tests/fixtures/tls/key.der");

pub fn fingerprint() -> Fingerprint {
    Fingerprint::of(CERTIFICATE)
}

pub async fn accept(stream: TcpStream) -> io::Result<TlsStream<TcpStream>> {
    TlsAcceptor::from(Arc::new(server()?)).accept(stream).await
}

fn server() -> io::Result<ServerConfig> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(KEY));
    ServerConfig::builder_with_provider(provider)
        .with_protocol_versions(&[&rustls::version::TLS13])
        .map_err(io::Error::other)?
        .with_no_client_auth()
        .with_single_cert(vec![CertificateDer::from(CERTIFICATE)], key)
        .map_err(io::Error::other)
}
