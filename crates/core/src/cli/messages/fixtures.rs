pub(crate) const PAGE: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/read-messages/v1/page.json"));
pub(crate) const EMPTY: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/read-messages/v1/empty.json"));

pub(crate) fn parsed(text: &str) -> super::Messages {
    serde_json::from_str(text).expect("a page of messages")
}
