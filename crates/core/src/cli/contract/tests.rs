use rstest::rstest;
use serde_json::{Value, json};

use super::*;
use crate::cli::contract::fixtures::{BEFORE_THE_CLI, BEFORE_TLS, REAL};

const NO_OPERATIONS: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/contract/no-operations.json"));

fn real() -> Value {
    serde_json::from_str(REAL).expect("the fixture is JSON")
}

mod reading {
    use super::*;

    #[test]
    fn reads_what_cornercase_0_14_15_says() {
        let descriptor = Descriptor::from_value(real()).expect("the real contract");
        assert_eq!(descriptor.version, "0.14.15");
        assert_eq!(descriptor.contract, 1);
        assert_eq!(descriptor.boot, "83671-1796216580602037000");
        assert_eq!(descriptor.operations.len(), 147);
        let status = Operation { name: "status".to_owned(), available: true, reason: None };
        assert_eq!(descriptor.operations[0], status);
        assert!(descriptor.features.iter().any(|feature| feature == "boot"));
        assert!(descriptor.streams.contains(&Stream { name: "events".to_owned(), version: 1 }));
    }

    #[test]
    fn reads_the_same_from_text() {
        let descriptor: Descriptor = REAL.parse().expect("the real contract");
        assert_eq!(descriptor, Descriptor::from_value(real()).expect("the real contract"));
    }

    #[test]
    fn ignores_keys_it_does_not_know() {
        let value = json!({
            "contract": 1,
            "later": true,
            "operations": [{ "name": "status", "available": false, "reason": "busy", "since": 3 }],
            "streams": [{ "name": "events", "version": 1, "fields": [] }],
        });
        let descriptor = Descriptor::from_value(value).expect("a descriptor");
        let status = Operation { name: "status".to_owned(), available: false, reason: Some("busy".to_owned()) };
        assert_eq!(descriptor.operations, [status]);
        assert_eq!(descriptor.streams, [Stream { name: "events".to_owned(), version: 1 }]);
    }

    #[test]
    fn leaves_what_is_missing_empty() {
        let value = json!({ "contract": 1, "operations": [{}], "streams": [{}] });
        let descriptor = Descriptor::from_value(value).expect("a descriptor");
        let expected = Descriptor {
            contract: 1,
            operations: vec![Operation::default()],
            streams: vec![Stream::default()],
            ..Descriptor::default()
        };
        assert_eq!(descriptor, expected);
    }
}

mod shape {
    use super::*;

    #[test]
    fn says_where_the_text_has_the_wrong_shape_but_not_what_it_says() {
        let error =
            "{\"contract\": 1,\n\"boot\": [\"secret-token\"]}".parse::<Descriptor>().expect_err("a wrong shape");
        let Error::Json(reason) = error else { panic!("not a JSON error: {error:?}") };
        assert!(reason.starts_with("not the expected shape at line 2 column"), "{reason}");
        assert!(!reason.contains("secret-token"), "{reason}");
    }

    #[test]
    fn says_a_value_has_the_wrong_shape_but_not_what_it_says() {
        let error = Descriptor::from_value(json!({ "contract": "secret-token" })).expect_err("a wrong shape");
        let Error::Json(reason) = error else { panic!("not a JSON error: {error:?}") };
        assert!(reason.starts_with("not the expected shape at line"), "{reason}");
        assert!(!reason.contains("secret-token"), "{reason}");
    }

    #[rstest]
    #[case::not_json("contract 1", "not JSON at line 1 column 1")]
    #[case::cut_short("{\"contract\": 1", "the JSON ends too early at line 1 column 14")]
    fn says_why_the_text_is_not_a_descriptor(#[case] text: &str, #[case] reason: &str) {
        assert_eq!(text.parse::<Descriptor>(), Err(Error::Json(reason.to_owned())));
    }
}

mod contract {
    use super::*;

    #[rstest]
    #[case::absent(json!({ "version": "0.9.0" }), Err(Error::Outdated))]
    #[case::zero(json!({ "contract": 0 }), Err(Error::Outdated))]
    #[case::current(json!({ "contract": 1 }), Ok(1))]
    #[case::newer(json!({ "contract": 2 }), Err(Error::ContractTooNew { server: 2, app: 1 }))]
    fn accepts_only_the_contracts_this_app_knows(#[case] value: Value, #[case] expected: Result<u32, Error>) {
        assert_eq!(Descriptor::from_value(value).map(|descriptor| descriptor.contract), expected);
    }

    #[rstest]
    #[case::zero("{\"contract\": 0}", Err(Error::Outdated))]
    #[case::current("{\"contract\": 1}", Ok(1))]
    #[case::newer("{\"contract\": 2}", Err(Error::ContractTooNew { server: 2, app: 1 }))]
    fn checks_the_contract_of_text_too(#[case] text: &str, #[case] expected: Result<u32, Error>) {
        assert_eq!(text.parse::<Descriptor>().map(|descriptor| descriptor.contract), expected);
    }
}

mod missing {
    use super::*;

    fn real_but(edit: impl FnOnce(&mut Value)) -> Descriptor {
        let mut value = real();
        edit(&mut value);
        Descriptor::from_value(value).expect("a descriptor")
    }

    fn entry<'a>(value: &'a mut Value, list: &str, name: &str) -> &'a mut Value {
        let entries = value[list].as_array_mut().expect("a list");
        entries.iter_mut().find(|entry| entry["name"] == name).expect("the entry")
    }

    fn unavailable(value: &mut Value, name: &str, reason: &str) {
        *entry(value, "operations", name) = json!({ "name": name, "available": false, "reason": reason });
    }

    fn without(value: &mut Value, list: &str, name: &str) {
        value[list].as_array_mut().expect("a list").retain(|entry| entry != name && entry["name"] != name);
    }

    fn one(name: &str, kind: Kind, reason: Option<&str>) -> Missing {
        Missing { name: name.to_owned(), kind, reason: reason.map(str::to_owned) }
    }

    #[test]
    fn nothing_is_missing_from_cornercase_0_14_15() {
        assert_eq!(missing(&Descriptor::from_value(real()).expect("the real contract")), []);
    }

    fn lacking_since(contract: &str) -> Vec<(String, Kind, Option<&'static str>)> {
        let lacking = missing(&contract.parse().expect("an older contract"));
        assert!(lacking.iter().all(|missing| missing.reason.is_none()), "{lacking:?}");
        lacking.iter().map(|missing| (missing.name.clone(), missing.kind, missing.since())).collect()
    }

    fn named(expected: &[(&str, Kind, &'static str)]) -> Vec<(String, Kind, Option<&'static str>)> {
        expected.iter().map(|(name, kind, since)| ((*name).to_owned(), *kind, Some(*since))).collect()
    }

    const SINCE_TLS: [(&str, Kind, &str); 15] = [
        ("cli-tls", Kind::Feature, "0.14.7"),
        ("pending-question", Kind::Feature, "0.14.2"),
        ("read-messages", Kind::Feature, "0.14.5"),
        ("last-message-events", Kind::Feature, "0.14.6"),
        ("view-no-claim", Kind::Feature, "0.14.3"),
        ("mark-seen", Kind::Feature, "0.14.3"),
        ("paste-then-send", Kind::Feature, "0.14.9"),
        ("paste-undo", Kind::Feature, "0.14.10"),
        ("issue-search", Kind::Feature, "0.14.11"),
        ("issue-list-all-projects", Kind::Feature, "0.14.11"),
        ("start-issue-prompt", Kind::Feature, "0.14.12"),
        ("close-agent-keep", Kind::Feature, "0.14.13"),
        ("close-agent-bound", Kind::Feature, "0.14.13"),
        ("status-since", Kind::Feature, "0.14.8"),
        ("queue-when-free", Kind::Feature, "0.14.0"),
    ];

    #[test]
    fn cornercase_0_13_78_lacks_tls_the_pending_question_the_messages_the_unclaimed_view_the_pastes_the_issues_the_kept_close_and_the_wait_for_a_free_machine()
     {
        let older = [("read-messages", Kind::Operation, "0.14.5"), ("pending-question", Kind::Operation, "0.14.2")];
        let expected = [&older[..], &SINCE_TLS].concat();
        assert_eq!(lacking_since(BEFORE_TLS), named(&expected));
    }

    #[test]
    fn cornercase_0_13_19_lacks_the_cli_its_routes_tls_the_pending_question_the_messages_the_models_the_view_the_pastes_the_issues_the_kept_close_the_wait_for_a_free_machine_the_queues_results_and_the_bots()
     {
        let older = [
            ("read-messages", Kind::Operation, "0.14.5"),
            ("agent-models", Kind::Operation, "0.13.52"),
            ("app-routes", Kind::Operation, "0.13.78"),
            ("pending-question", Kind::Operation, "0.14.2"),
            ("queue-show", Kind::Operation, "0.13.51"),
            ("bot", Kind::Operation, "0.13.77"),
            ("cli-endpoint", Kind::Feature, "0.13.78"),
        ];
        let results = [("queue-results", Kind::Feature, "0.13.51"), ("bots", Kind::Feature, "0.13.77")];
        let expected = [&older[..], &SINCE_TLS, &results].concat();
        assert_eq!(lacking_since(BEFORE_THE_CLI), named(&expected));
    }

    #[test]
    fn ignores_updates_a_dev_build_cannot_do() {
        let descriptor = real_but(|value| {
            unavailable(value, "update-check", "a development build");
            unavailable(value, "update-install", "a development build");
        });
        assert_eq!(missing(&descriptor), []);
    }

    #[test]
    fn lists_every_required_operation_in_order_when_there_are_none() {
        let descriptor: Descriptor = NO_OPERATIONS.parse().expect("a descriptor");
        let expected: Vec<Missing> = REQUIRED.operations.iter().map(|name| one(name, Kind::Operation, None)).collect();
        assert_eq!(missing(&descriptor), expected);
    }

    #[test]
    fn says_why_the_server_cannot_do_an_operation() {
        let descriptor = real_but(|value| unavailable(value, "send", "no project is open"));
        assert_eq!(missing(&descriptor), [one("send", Kind::Operation, Some("no project is open"))]);
    }

    #[test]
    fn does_not_need_a_server_that_makes_workspaces() {
        let descriptor = real_but(|value| without(value, "operations", "new-workspace"));
        assert_eq!(missing(&descriptor), []);
    }

    #[test]
    fn reports_a_server_that_cannot_list_the_agents() {
        let descriptor = real_but(|value| without(value, "operations", "account-list"));
        assert_eq!(missing(&descriptor), [one("account-list", Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_mark_a_pane() {
        let descriptor = real_but(|value| without(value, "operations", "mark"));
        assert_eq!(missing(&descriptor), [one("mark", Kind::Operation, None)]);
    }

    #[rstest]
    #[case::the_flows_of_a_project("flow-list")]
    #[case::a_flow_run("flow-run")]
    fn reports_a_server_that_cannot_start_a_flow(#[case] name: &str) {
        let descriptor = real_but(|value| without(value, "operations", name));
        assert_eq!(missing(&descriptor), [one(name, Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_close_an_agent() {
        let descriptor = real_but(|value| without(value, "operations", "close-agent"));
        assert_eq!(missing(&descriptor), [one("close-agent", Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_reopen_the_agents_it_closed() {
        let descriptor = real_but(|value| without(value, "operations", "agents-reopen"));
        assert_eq!(missing(&descriptor), [one("agents-reopen", Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_read_what_an_agent_asks() {
        let descriptor = real_but(|value| unavailable(value, "pending-question", "no project is open"));
        assert_eq!(missing(&descriptor), [one("pending-question", Kind::Operation, Some("no project is open"))]);
    }

    #[test]
    fn reports_a_server_that_cannot_read_the_messages_of_an_agent() {
        let descriptor = real_but(|value| unavailable(value, "read-messages", "no project is open"));
        assert_eq!(missing(&descriptor), [one("read-messages", Kind::Operation, Some("no project is open"))]);
    }

    #[test]
    fn reports_a_server_that_cannot_list_the_routes_of_its_phone_app() {
        let descriptor = real_but(|value| unavailable(value, "app-routes", "the phone app is off"));
        assert_eq!(missing(&descriptor), [one("app-routes", Kind::Operation, Some("the phone app is off"))]);
    }

    #[rstest]
    #[case::the_queue("queue")]
    #[case::a_runs_result("queue-show")]
    fn reports_a_server_that_cannot_read_the_queue(#[case] name: &str) {
        let descriptor = real_but(|value| without(value, "operations", name));
        assert_eq!(missing(&descriptor), [one(name, Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_read_the_context_of_an_agent() {
        let descriptor = real_but(|value| without(value, "operations", "context"));
        assert_eq!(missing(&descriptor), [one("context", Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_read_the_usage() {
        let descriptor = real_but(|value| without(value, "operations", "usage"));
        assert_eq!(missing(&descriptor), [one("usage", Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_write_a_recap() {
        let descriptor = real_but(|value| without(value, "operations", "recap"));
        assert_eq!(missing(&descriptor), [one("recap", Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_keep_a_todo_list() {
        let descriptor = real_but(|value| without(value, "operations", "todo"));
        assert_eq!(missing(&descriptor), [one("todo", Kind::Operation, None)]);
    }

    #[test]
    fn reports_a_server_that_cannot_talk_to_its_bots() {
        let descriptor = real_but(|value| without(value, "operations", "bot"));
        assert_eq!(missing(&descriptor), [one("bot", Kind::Operation, None)]);
    }

    #[rstest]
    #[case::views("views")]
    #[case::notices("notices")]
    #[case::accounts("accounts")]
    #[case::account_switch("account-switch")]
    #[case::close_agent_tabs("close-agent-tabs")]
    #[case::cli_endpoint("cli-endpoint")]
    #[case::pending_question("pending-question")]
    #[case::read_messages("read-messages")]
    #[case::last_message_events("last-message-events")]
    #[case::view_no_claim("view-no-claim")]
    #[case::mark_seen("mark-seen")]
    #[case::paste_then_send("paste-then-send")]
    #[case::paste_undo("paste-undo")]
    #[case::issue_search("issue-search")]
    #[case::issue_list_all_projects("issue-list-all-projects")]
    #[case::start_issue_prompt("start-issue-prompt")]
    #[case::close_agent_keep("close-agent-keep")]
    #[case::close_agent_bound("close-agent-bound")]
    #[case::status_since("status-since")]
    #[case::machine_usage("machine-usage")]
    #[case::queue_routines("queue-routines")]
    #[case::queue_when_free("queue-when-free")]
    #[case::queue_results("queue-results")]
    #[case::recap("recap")]
    #[case::todo_panel("todo-panel")]
    #[case::bots("bots")]
    fn reports_a_feature_the_server_lacks(#[case] name: &str) {
        let descriptor = real_but(|value| without(value, "features", name));
        assert_eq!(missing(&descriptor), [one(name, Kind::Feature, None)]);
    }

    #[rstest]
    #[case::absent(|value: &mut Value| without(value, "streams", "surface"))]
    #[case::another_version(|value: &mut Value| entry(value, "streams", "surface")["version"] = json!(2))]
    fn reports_a_stream_it_cannot_read(#[case] edit: fn(&mut Value)) {
        assert_eq!(missing(&real_but(edit)), [one("surface", Kind::Stream, None)]);
    }

    #[test]
    fn lists_operations_then_features_then_streams() {
        let descriptor = real_but(|value| {
            without(value, "streams", "events");
            without(value, "features", "boot");
            without(value, "operations", "files-search");
            without(value, "operations", "status");
        });
        let expected = [
            one("status", Kind::Operation, None),
            one("files-search", Kind::Operation, None),
            one("boot", Kind::Feature, None),
            one("events", Kind::Stream, None),
        ];
        assert_eq!(missing(&descriptor), expected);
    }

    #[rstest]
    #[case::operation(one("send", Kind::Operation, Some("busy")), json!({ "name": "send", "kind": "operation", "reason": "busy" }))]
    #[case::feature(one("boot", Kind::Feature, None), json!({ "name": "boot", "kind": "feature", "reason": null }))]
    #[case::stream(one("view", Kind::Stream, None), json!({ "name": "view", "kind": "stream", "reason": null }))]
    fn writes_its_name_kind_and_reason(#[case] missing: Missing, #[case] expected: Value) {
        assert_eq!(serde_json::to_value(missing).expect("JSON"), expected);
    }
}

mod minimum_version {
    use super::*;

    const WITH_CORNERCASE: Required = Required {
        operations: &["status", "app-routes"],
        features: &["boot", "cli-endpoint"],
        streams: &[("events", 1)],
    };

    fn versions(descriptor: &Value) -> Vec<(String, Option<&'static str>)> {
        let descriptor = Descriptor::from_value(descriptor.clone()).expect("a descriptor");
        WITH_CORNERCASE.missing(&descriptor).iter().map(|missing| (missing.name.clone(), missing.since())).collect()
    }

    fn named(pairs: &[(&str, Option<&'static str>)]) -> Vec<(String, Option<&'static str>)> {
        pairs.iter().map(|(name, since)| ((*name).to_owned(), *since)).collect()
    }

    #[test]
    fn names_the_version_that_brought_what_cornercase_lacks() {
        let descriptor = json!({
            "contract": 1,
            "operations": [{ "name": "status", "available": true }],
            "features": ["boot"],
            "streams": [{ "name": "events", "version": 1 }],
        });
        let expected = named(&[("app-routes", Some("0.13.78")), ("cli-endpoint", Some("0.13.78"))]);
        assert_eq!(versions(&descriptor), expected);
    }

    #[test]
    fn names_the_version_that_brought_the_unclaimed_view_and_the_seen_mark() {
        let watching = Required { operations: &[], features: &["view-no-claim", "mark-seen"], streams: &[] };
        let descriptor = Descriptor::from_value(json!({ "contract": 1 })).expect("a descriptor");
        let lacking: Vec<_> =
            watching.missing(&descriptor).iter().map(|missing| (missing.name.clone(), missing.since())).collect();
        assert_eq!(lacking, named(&[("view-no-claim", Some("0.14.3")), ("mark-seen", Some("0.14.3"))]));
    }

    #[test]
    fn names_the_version_that_brought_the_send_after_a_paste_and_its_undo() {
        let pasting = Required { operations: &[], features: &["paste-then-send", "paste-undo"], streams: &[] };
        let descriptor = Descriptor::from_value(json!({ "contract": 1 })).expect("a descriptor");
        let lacking: Vec<_> =
            pasting.missing(&descriptor).iter().map(|missing| (missing.name.clone(), missing.since())).collect();
        assert_eq!(lacking, named(&[("paste-then-send", Some("0.14.9")), ("paste-undo", Some("0.14.10"))]));
    }

    #[test]
    fn names_the_version_that_brought_the_issue_search_every_project_and_the_issue_prompt() {
        let issues = Required {
            operations: &[],
            features: &["issue-search", "issue-list-all-projects", "start-issue-prompt"],
            streams: &[],
        };
        let descriptor = Descriptor::from_value(json!({ "contract": 1 })).expect("a descriptor");
        let lacking: Vec<_> =
            issues.missing(&descriptor).iter().map(|missing| (missing.name.clone(), missing.since())).collect();
        let expected = named(&[
            ("issue-search", Some("0.14.11")),
            ("issue-list-all-projects", Some("0.14.11")),
            ("start-issue-prompt", Some("0.14.12")),
        ]);
        assert_eq!(lacking, expected);
    }

    #[test]
    fn names_the_version_that_brought_the_kept_and_bound_close() {
        let closing = Required { operations: &[], features: &["close-agent-keep", "close-agent-bound"], streams: &[] };
        let descriptor = Descriptor::from_value(json!({ "contract": 1 })).expect("a descriptor");
        let lacking: Vec<_> =
            closing.missing(&descriptor).iter().map(|missing| (missing.name.clone(), missing.since())).collect();
        assert_eq!(lacking, named(&[("close-agent-keep", Some("0.14.13")), ("close-agent-bound", Some("0.14.13"))]));
    }

    #[test]
    fn names_no_version_for_what_has_none_known() {
        let descriptor = json!({
            "contract": 1,
            "operations": [{ "name": "app-routes", "available": true }],
            "features": ["cli-endpoint"],
        });
        assert_eq!(versions(&descriptor), named(&[("status", None), ("boot", None), ("events", None)]));
    }

    #[test]
    fn names_the_version_of_an_operation_the_server_cannot_do_now() {
        let descriptor = json!({
            "contract": 1,
            "operations": [{ "name": "status", "available": true }, { "name": "app-routes", "available": false, "reason": "phone_app is off" }],
            "features": ["boot", "cli-endpoint"],
            "streams": [{ "name": "events", "version": 1 }],
        });
        assert_eq!(versions(&descriptor), named(&[("app-routes", Some("0.13.78"))]));
    }

    #[rstest]
    #[case::the_operation(Kind::Operation)]
    #[case::the_feature(Kind::Feature)]
    fn names_no_version_for_the_recap_that_every_accepted_server_has(#[case] kind: Kind) {
        assert_eq!(Missing::new("recap", kind, None).since(), None);
    }

    #[rstest]
    #[case::the_operation("todo", Kind::Operation)]
    #[case::the_feature("todo-panel", Kind::Feature)]
    fn names_no_version_for_the_todo_list_that_every_accepted_server_keeps(#[case] name: &str, #[case] kind: Kind) {
        assert_eq!(Missing::new(name, kind, None).since(), None);
    }

    #[rstest]
    #[case::the_endpoint_as_an_operation("cli-endpoint", Kind::Operation)]
    #[case::the_routes_as_a_feature("app-routes", Kind::Feature)]
    #[case::the_routes_as_a_stream("app-routes", Kind::Stream)]
    fn knows_the_version_only_with_its_kind(#[case] name: &str, #[case] kind: Kind) {
        assert_eq!(Missing::new(name, kind, None).since(), None);
    }
}

mod outdated {
    use super::*;

    const OLD_SERVER: &str = "Error: the running cornercase server (0.12.0) has no `contract` command; update cornercase and restart the server\n";
    const OLD_CLI: &str = "error: unrecognized subcommand 'contract'\n\nUsage: cornercase [OPTIONS] [COMMAND]\n\nFor more information, try '--help'.\n";

    fn failed(code: i32, stderr: &str) -> Error {
        Error::Failed { code, stderr: stderr.to_owned() }
    }

    #[rstest]
    #[case::server_without_the_command(failed(1, OLD_SERVER))]
    #[case::cli_without_the_subcommand(failed(2, OLD_CLI))]
    fn says_cornercase_on_the_machine_is_too_old(#[case] error: Error) {
        assert_eq!(outdated(error), Error::Outdated);
    }

    #[rstest]
    #[case::another_failure(failed(1, "Error: no project at /tmp/x"))]
    #[case::not_a_failure(Error::Timeout)]
    fn leaves_any_other_error_as_it_is(#[case] error: Error) {
        assert_eq!(outdated(error.clone()), error);
    }
}
