pub(crate) const CONNECTED: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-sources/v1/connected.json"));
pub(crate) const NONE_CONNECTED: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-sources/v1/none.json"));
pub(crate) const PLACES: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-sources/0.13.31/places.json"));
pub(crate) const PARTIAL_LIST: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-list/v1/partial.json"));
pub(crate) const WITH_COMMENTS: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-read/v1/comments.json"));
pub(crate) const ALL_PROJECTS: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-list/0.14.15/all-projects.json"));
pub(crate) const SEARCHED: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-list/0.14.15/search.json"));
pub(crate) const PAGE: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/control/issue-list/0.14.15/page.json"));
