use rstest::rstest;
use tokio::net::TcpListener;
use tokio_tungstenite::accept_async;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;

use super::*;
use crate::transport::fake::tls::{accept, fingerprint};

const UPSTREAM: &str = "q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO";

fn config() -> WebSocketConfig {
    WebSocketConfig::default()
}

async fn listener() -> (Request, TcpListener) {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("a listener");
    let url = format!("wss://{}/cli", listener.local_addr().expect("its address"));
    (url.into_client_request().expect("a request"), listener)
}

async fn serve_tls(listener: TcpListener) {
    let (stream, _) = listener.accept().await.expect("a connection");
    if let Ok(stream) = accept(stream).await {
        let _ = accept_async(stream).await;
    }
}

async fn serve_plain(listener: TcpListener) {
    let (stream, _) = listener.accept().await.expect("a connection");
    let _ = accept_async(stream).await;
}

mod parse {
    use super::*;

    #[rstest]
    #[case::upstream(UPSTREAM)]
    #[case::dash_and_underscore("abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123-_9")]
    fn takes_43_characters_of_base64url(#[case] text: &str) {
        assert_eq!(Fingerprint::parse(text).map(|pin| pin.to_string()), Some(text.to_owned()));
    }

    #[rstest]
    #[case::empty("")]
    #[case::short(&UPSTREAM[..42])]
    #[case::long(&format!("{UPSTREAM}A"))]
    #[case::padding(&format!("{}=", &UPSTREAM[..42]))]
    #[case::plus(&format!("{}+", &UPSTREAM[..42]))]
    #[case::slash(&format!("{}/", &UPSTREAM[..42]))]
    fn refuses_anything_else(#[case] text: &str) {
        assert_eq!(Fingerprint::parse(text), None);
    }
}

mod of {
    use super::*;

    #[test]
    fn is_the_sha256_in_base64url_without_padding() {
        assert_eq!(Fingerprint::of(b"abc").to_string(), "ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");
    }

    #[test]
    fn shows_its_text_when_debugged() {
        assert_eq!(
            format!("{:?}", Fingerprint::of(b"abc")),
            r#"Fingerprint("ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0")"#
        );
    }
}

mod saved {
    use super::*;

    #[test]
    fn round_trips_as_its_text() {
        let pin = Fingerprint::parse(UPSTREAM).expect("a fingerprint");
        let json = serde_json::to_string(&pin).expect("serialized");
        assert_eq!(json, format!("\"{UPSTREAM}\""));
        assert_eq!(serde_json::from_str::<Fingerprint>(&json).expect("parsed"), pin);
    }

    #[test]
    fn refuses_a_saved_value_that_is_no_fingerprint() {
        let error = serde_json::from_str::<Fingerprint>(r#""abc""#).expect_err("refused");
        assert!(error.to_string().contains("a saved fingerprint is not 43 characters of base64url"), "{error}");
    }
}

mod open {
    use super::*;

    #[tokio::test]
    async fn connects_when_the_certificate_is_the_pinned_one() {
        let (request, listener) = listener().await;
        tokio::spawn(serve_tls(listener));
        assert!(open(request, &fingerprint(), config()).await.is_ok(), "the pinned connection failed");
    }

    #[tokio::test]
    async fn refuses_another_certificate_as_changed() {
        let (request, listener) = listener().await;
        tokio::spawn(serve_tls(listener));
        let other = Fingerprint::parse(UPSTREAM).expect("a fingerprint");
        assert_eq!(open(request, &other, config()).await.err(), Some(Error::CertificateChanged));
    }

    #[tokio::test]
    async fn tells_a_server_without_tls_from_a_changed_certificate() {
        let (request, listener) = listener().await;
        tokio::spawn(serve_plain(listener));
        let failed = open(request, &fingerprint(), config()).await.err();
        assert!(matches!(failed, Some(Error::Connect(_))), "{failed:?}");
    }

    #[tokio::test]
    async fn cannot_reach_a_closed_port() {
        let (request, listener) = listener().await;
        drop(listener);
        let failed = open(request, &fingerprint(), config()).await.err();
        assert!(matches!(failed, Some(Error::Connect(_))), "{failed:?}");
    }
}

mod tls_error {
    use super::*;

    #[test]
    fn tells_a_refused_certificate_as_changed() {
        let refused = rustls::Error::InvalidCertificate(CertificateError::ApplicationVerificationFailure);
        assert_eq!(tls_error(&io::Error::new(io::ErrorKind::InvalidData, refused)), Error::CertificateChanged);
    }

    #[test]
    fn names_another_tls_failure() {
        let failed = io::Error::new(io::ErrorKind::InvalidData, rustls::Error::HandshakeNotComplete);
        assert_eq!(tls_error(&failed), Error::Connect("the TLS handshake failed: handshake not complete".to_owned()));
    }

    #[test]
    fn reads_a_plain_io_error_as_the_network() {
        let failed = io::Error::from_raw_os_error(61);
        assert_eq!(tls_error(&failed), Error::Connect(failed.to_string()));
    }
}
