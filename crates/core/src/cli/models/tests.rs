use rstest::rstest;
use serde_json::json;

use super::*;
use crate::cli::models::fixtures::{CLAUDE, CODEX};

fn models(text: &str) -> Vec<String> {
    listed(text).expect("a list").models
}

mod asking {
    use super::*;

    #[rstest]
    #[case::plain("claude")]
    #[case::padded("  claude ")]
    fn asks_for_the_agents_models_as_json(#[case] agent: &str) {
        assert_eq!(argv(agent), ["config", "models", "--json", "--", "claude"]);
    }

    #[test]
    fn keeps_an_agent_that_looks_like_a_flag_after_the_separator() {
        assert_eq!(argv("-x"), ["config", "models", "--json", "--", "-x"]);
    }
}

mod reading {
    use super::*;

    #[test]
    fn reads_the_models_cornercase_0_14_15_suggests_for_claude() {
        let expected =
            AgentModels { agent: "claude".to_owned(), models: vec!["opus".into(), "sonnet".into(), "haiku".into()] };
        assert_eq!(listed(CLAUDE), Ok(expected));
    }

    #[test]
    fn reads_no_models_for_codex_on_cornercase_0_14_15() {
        assert_eq!(listed(CODEX), Ok(AgentModels { agent: "codex".to_owned(), models: vec![] }));
    }

    #[rstest]
    #[case::missing(json!({ "agent": "codex" }))]
    #[case::null(json!({ "agent": "codex", "models": null }))]
    fn reads_no_list_as_no_models(#[case] value: serde_json::Value) {
        assert_eq!(models(&value.to_string()), Vec::<String>::new());
    }

    #[test]
    fn ignores_keys_it_does_not_know() {
        let value = json!({ "agent": "claude", "models": ["opus"], "catalogue": true });
        assert_eq!(models(&value.to_string()), ["opus"]);
    }

    #[test]
    fn trims_drops_blank_models_and_keeps_the_first_of_each() {
        let value = json!({ "agent": "opencode", "models": ["a", " b ", "", "  ", "a", "b"] });
        assert_eq!(models(&value.to_string()), ["a", "b"]);
    }

    #[test]
    fn says_why_text_that_is_not_json_is_no_list() {
        assert_eq!(listed("models"), Err(Error::Json("not JSON at line 1 column 1".to_owned())));
    }
}
