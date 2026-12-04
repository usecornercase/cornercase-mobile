pub(crate) const QUESTION: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/pending-question/v1/question.json"));
pub(crate) const QUESTIONS: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/pending-question/v1/questions.json"));
pub(crate) const MULTI_SELECT: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/pending-question/v1/multi-select.json"));
pub(crate) const PERMISSION: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/pending-question/v1/permission.json"));

pub(crate) fn parsed(text: &str) -> super::Pending {
    serde_json::from_str(text).expect("a pending question")
}
