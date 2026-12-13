use serde_json::json;

use super::*;
use crate::cli::context::fixtures::{BREAKDOWN, CACHED, FAILED, OTHER_AGENT};

fn read(text: &str) -> ContextUse {
    serde_json::from_str(text).expect("a context read")
}

fn category(name: &str, tokens: u64, kind: &str) -> ContextCategory {
    ContextCategory { name: name.to_owned(), tokens, kind: kind.to_owned() }
}

fn file(path: &str, tokens: u64) -> ContextFile {
    ContextFile { path: path.to_owned(), tokens }
}

mod the_command {
    use super::*;

    #[test]
    fn asks_a_fresh_read_of_the_pane() {
        assert_eq!(args(4, "b1", false), ["context", "--pane", "4", "--boot", "b1", "--json"]);
    }

    #[test]
    fn asks_the_cached_read_before_json() {
        assert_eq!(args(4, "b1", true), ["context", "--pane", "4", "--boot", "b1", "--cached", "--json"]);
    }
}

mod a_cached_read {
    use super::*;

    #[test]
    fn reads_the_percentage_without_a_breakdown_or_an_age() {
        let expected = ContextUse {
            title: Some("Claude Code".to_owned()),
            model: Some("Fable 5.2".to_owned()),
            percent: Some(14),
            ..ContextUse::default()
        };
        assert_eq!(read(CACHED), expected);
    }
}

mod a_breakdown {
    use super::*;

    fn breakdown() -> ContextBreakdown {
        read(BREAKDOWN).breakdown.expect("a breakdown")
    }

    #[test]
    fn reads_the_agent_its_age_and_its_percentage() {
        let answer = read(BREAKDOWN);
        assert_eq!((answer.title.as_deref(), answer.model.as_deref()), (Some("Claude Code"), Some("Opus 5.5")));
        assert_eq!((answer.percent, answer.age, answer.error), (Some(25), Some(5), None));
    }

    #[test]
    fn reads_its_totals() {
        let read = breakdown();
        assert_eq!((read.total_tokens, read.max_tokens, read.percent), (251_853, 1_000_000, 25));
        assert_eq!(read.conversation.as_deref(), Some("5b2e7c1a-0d4f-4e8b-9a61-2f3c8d7e1b90"));
    }

    #[test]
    fn reads_every_category_with_its_kind_in_its_order() {
        let expected = vec![
            category("System prompt", 2681, "used"),
            category("System tools", 4855, "used"),
            category("MCP tools", 8490, "used"),
            category("MCP server instructions", 3927, "used"),
            category("MCP tools (deferred)", 199_872, "deferred"),
            category("System tools (deferred)", 18_967, "deferred"),
            category("Memory files", 19_651, "used"),
            category("Skills", 6002, "used"),
            category("Messages", 206_247, "used"),
            category("Autocompact buffer", 33_000, "buffer"),
            category("Free space", 715_147, "free"),
        ];
        assert_eq!(breakdown().categories, expected);
    }

    #[test]
    fn reads_the_memory_files_and_the_servers() {
        let read = breakdown();
        let files =
            vec![file("/home/ana/code/web-shop/CLAUDE.md", 25), file("/home/ana/code/web-shop/AGENTS.md", 8476)];
        let server = ContextServer { name: "github".to_owned(), tools: 3, loaded: 0, tokens: 0 };
        assert_eq!((read.memory_files, read.mcp_servers), (files, vec![server]));
    }
}

mod a_failed_read {
    use super::*;

    #[test]
    fn keeps_the_last_breakdown_beside_the_error() {
        let answer = read(FAILED);
        assert_eq!(answer.error.as_deref(), Some("claude exited without answering"));
        assert_eq!(answer.breakdown, read(BREAKDOWN).breakdown);
    }
}

mod another_agent {
    use super::*;

    #[test]
    fn reads_the_notice_without_a_breakdown() {
        let answer = read(OTHER_AGENT);
        assert_eq!(answer.notice.as_deref(), Some("Codex does not say what fills its context"));
        assert_eq!((answer.percent, answer.breakdown), (Some(42), None));
    }
}

mod an_answer {
    use super::*;

    #[test]
    fn leaves_what_is_missing_empty() {
        assert_eq!(read("{}"), ContextUse::default());
    }

    #[test]
    fn keeps_a_kind_never_seen_as_it_comes() {
        let line =
            json!({ "breakdown": { "categories": [{ "id": "x", "name": "Plans", "tokens": 40, "kind": "later" }] } });
        let answer = ContextUse::deserialize(line).expect("a context read");
        let categories = answer.breakdown.expect("a breakdown").categories;
        assert_eq!(categories, vec![category("Plans", 40, "later")]);
    }

    #[test]
    fn reads_a_compacted_pane_without_a_percentage() {
        let answer = ContextUse::deserialize(json!({ "percent": null, "compacted": true })).expect("a context read");
        assert_eq!((answer.percent, answer.compacted), (None, true));
    }
}
