use serde_json::{Value, json};

use super::*;
use crate::cli::pull_request::{PullChecks, PullRequest};
use crate::cli::status::fixtures::{STATUS, STATUS_TREE, VIEW, WATCH};

const SINCE: &str = "2026-11-28T10:46:03.123Z";
const CONVERSATION: &str = "0199f1c2-7a31-7e52-9b1f-3c5d8e2a4f60";

fn parsed(text: &str) -> Snapshot {
    serde_json::from_str(text).expect("a status line")
}

fn agent(id: u64, title: Option<String>, parent: Option<u64>, active: bool) -> Pane {
    Pane {
        id,
        agent: Some("claude".into()),
        conversation: None,
        status: Some("working".into()),
        since: None,
        program: Some("claude".into()),
        title,
        path: Some("/home/me/web-shop".into()),
        parent,
        role: None,
        active,
        dialog: false,
        at_prompt: None,
        context: Some(23),
        compacted: false,
    }
}

fn panes(snapshot: &Snapshot) -> impl Iterator<Item = &Pane> {
    snapshot
        .projects
        .iter()
        .flat_map(|project| &project.workspaces)
        .flat_map(|workspace| &workspace.tabs)
        .flat_map(|tab| &tab.panes)
}

fn tab() -> Tab {
    Tab {
        id: 3,
        name: "agents".to_owned(),
        custom_name: Some("agents".into()),
        status: Some("working".into()),
        active: true,
        panes: vec![
            Pane { conversation: Some(CONVERSATION.into()), ..agent(4, Some("✳ Claude Code".into()), None, true) },
            Pane { role: Some("coder".into()), ..agent(5, None, Some(4), false) },
        ],
    }
}

fn expected() -> Snapshot {
    let workspace = Workspace {
        id: 2,
        name: "feat/dark-mode".to_owned(),
        custom_name: None,
        path: Some("/home/me/.cornercase/worktrees/web-shop/feat-dark-mode".into()),
        branch: Some("feat/dark-mode".into()),
        worktree: true,
        tabs: vec![tab()],
        pull_request: None,
    };
    let project = Project {
        id: 1,
        name: "shop".to_owned(),
        custom_name: Some("shop".into()),
        path: Some("/home/me/web-shop".into()),
        group: Some(10),
        workspaces: vec![workspace],
    };
    let group = Group { id: 10, name: "work".to_owned(), icon: "●".to_owned(), colour: 33, collapsed: false };
    Snapshot {
        boot: "4242-1760600000".to_owned(),
        revision: 7,
        version: "0.12.111".to_owned(),
        groups: vec![group],
        projects: vec![project],
    }
}

mod reading {
    use rstest::rstest;

    use super::*;

    #[test]
    fn reads_a_line_of_status_follow() {
        assert_eq!(parsed(WATCH), expected());
    }

    #[test]
    fn reads_a_line_of_view_as_the_same_session() {
        assert_eq!(parsed(VIEW), expected());
    }

    #[test]
    fn ignores_keys_it_does_not_know() {
        let line = json!({
            "boot": "1-2",
            "shown": { "project": 1 },
            "view": { "id": 41 },
            "machines": [{ "name": "vps" }],
            "projects": [{
                "id": 1,
                "accounts": {},
                "workspaces": [{ "id": 2, "post": { "url": "u" }, "tabs": [{
                    "id": 3,
                    "controller": 41,
                    "layout": { "leaf": 4 },
                    "panes": [{ "id": 4, "model": "Opus 5.5", "later": true }],
                }] }],
            }],
        });
        let snapshot = Snapshot::deserialize(line).expect("a status line");
        let pane = Pane { id: 4, ..Pane::default() };
        let tab = Tab { id: 3, panes: vec![pane], ..Tab::default() };
        let workspace = Workspace { id: 2, tabs: vec![tab], ..Workspace::default() };
        let project = Project { id: 1, workspaces: vec![workspace], ..Project::default() };
        let expected = Snapshot { boot: "1-2".to_owned(), projects: vec![project], ..Snapshot::default() };
        assert_eq!(snapshot, expected);
    }

    #[test]
    fn reads_the_conversation_of_a_pane_and_none_when_null() {
        let snapshot = parsed(WATCH);
        let conversations: Vec<Option<&str>> = panes(&snapshot).map(|pane| pane.conversation.as_deref()).collect();
        assert_eq!(conversations, [Some(CONVERSATION), None]);
    }

    #[test]
    fn takes_a_pane_without_a_folder() {
        let line = json!({ "projects": [{ "path": null, "workspaces": [{ "path": null, "tabs": [{ "panes": [{
            "id": 4,
            "path": null,
            "at_prompt": true,
        }] }] }] }] });
        let snapshot = Snapshot::deserialize(line).expect("a status line");
        let pane = &snapshot.projects[0].workspaces[0].tabs[0].panes[0];
        assert_eq!(*pane, Pane { id: 4, at_prompt: Some(true), ..Pane::default() });
        assert_eq!(snapshot.projects[0].path, None);
    }

    #[rstest]
    #[case::given(&json!({ "projects": [{ "workspaces": [{ "tabs": [{ "panes": [{ "id": 4, "since": SINCE }] }] }] }] }).to_string(), Some(SINCE))]
    #[case::left_out(WATCH, None)]
    fn reads_since_when_each_pane_is_in_its_status(#[case] line: &str, #[case] since: Option<&str>) {
        let snapshot = parsed(line);
        let read: Vec<Option<&str>> = panes(&snapshot).map(|pane| pane.since.as_deref()).collect();
        assert!(!read.is_empty() && read.iter().all(|read| *read == since), "{read:?}");
    }

    fn with_pull_request(pull_request: Value) -> String {
        let mut line: Value = serde_json::from_str(WATCH).expect("a status line");
        line["projects"][0]["workspaces"][0]["pull_request"] = pull_request;
        line.to_string()
    }

    #[test]
    fn reads_the_pull_request_of_a_workspace() {
        let pull_request = json!({
            "base": "main", "checks": "pending", "conflicts": false, "failed": [], "number": 41,
            "provider": "github", "stack": null, "state": "open", "title": "Add Apple Pay", "url": "https://example.com/41",
        });
        let snapshot = parsed(&with_pull_request(pull_request));
        let expected = PullRequest {
            number: 41,
            title: "Add Apple Pay".to_owned(),
            url: "https://example.com/41".to_owned(),
            checks: Some(PullChecks::Pending),
            base: Some("main".to_owned()),
            ..PullRequest::default()
        };
        assert_eq!(snapshot.projects[0].workspaces[0].pull_request, Some(expected));
    }

    #[rstest]
    #[case::null(&with_pull_request(Value::Null))]
    #[case::left_out(WATCH)]
    fn reads_no_pull_request_when_there_is_none(#[case] line: &str) {
        assert_eq!(parsed(line).projects[0].workspaces[0].pull_request, None);
    }

    #[test]
    fn reads_the_context_use_of_a_pane() {
        let line = json!({ "projects": [{ "workspaces": [{ "tabs": [{ "panes": [{
            "id": 4,
            "context": 62,
            "compacted": true,
        }] }] }] }] });
        let snapshot = Snapshot::deserialize(line).expect("a status line");
        let pane = &snapshot.projects[0].workspaces[0].tabs[0].panes[0];
        assert_eq!((pane.context, pane.compacted), (Some(62), true));
    }

    #[test]
    fn reads_no_context_use_when_null_or_left_out() {
        let snapshot = parsed(STATUS);
        let read: Vec<(Option<u16>, bool)> = panes(&snapshot).map(|pane| (pane.context, pane.compacted)).collect();
        assert!(!read.is_empty() && read.iter().all(|read| *read == (None, false)), "{read:?}");
    }

    #[test]
    fn leaves_what_is_missing_empty() {
        assert_eq!(parsed("{}"), Snapshot::default());
    }
}

mod writing {
    use rstest::rstest;

    use super::*;

    #[rstest]
    #[case::status(STATUS)]
    #[case::status_follow(WATCH)]
    #[case::a_tree_of_agents(STATUS_TREE)]
    fn reads_back_the_same_session_it_writes(#[case] line: &str) {
        let snapshot = parsed(line);
        let written = serde_json::to_string(&snapshot).expect("JSON");
        assert_eq!(parsed(&written), snapshot);
    }

    #[test]
    fn writes_every_field_of_a_pane_with_the_names_of_the_contract() {
        let pane = Pane {
            since: Some(SINCE.to_owned()),
            role: Some("coder".into()),
            at_prompt: Some(true),
            ..agent(5, None, Some(4), false)
        };
        let expected = json!({
            "id": 5,
            "agent": "claude",
            "conversation": null,
            "status": "working",
            "since": SINCE,
            "program": "claude",
            "title": null,
            "path": "/home/me/web-shop",
            "parent": 4,
            "role": "coder",
            "active": false,
            "dialog": false,
            "at_prompt": true,
            "context": 23,
            "compacted": false,
        });
        assert_eq!(serde_json::to_value(pane).expect("JSON"), expected);
    }
}

mod the_real_server {
    use super::*;

    #[test]
    fn reads_its_version_and_groups() {
        let snapshot = parsed(STATUS);
        let group = Group { id: 5, name: "work".to_owned(), icon: "●".to_owned(), colour: 12, collapsed: false };
        assert_eq!(snapshot.version, "0.13.19");
        assert_eq!(snapshot.boot, "62924-1794204195277384000");
        assert_eq!(snapshot.groups, vec![group]);
    }

    #[test]
    fn has_no_revision_outside_a_stream() {
        assert_eq!(parsed(STATUS).revision, 0);
    }

    #[test]
    fn reads_its_projects_and_their_groups() {
        let snapshot = parsed(STATUS);
        let projects: Vec<_> =
            snapshot.projects.iter().map(|project| (project.id, project.name.as_str(), project.group)).collect();
        assert_eq!(projects, vec![(4, "notes", None), (9, "web-shop", Some(5))]);
        assert_eq!(snapshot.projects[1].path.as_deref(), Some("/home/me/src/web-shop"));
    }

    #[test]
    fn reads_the_worktree_and_its_split_tab() {
        let snapshot = parsed(STATUS);
        let worktree = &snapshot.projects[1].workspaces[1];
        assert_eq!((worktree.id, worktree.branch.as_deref(), worktree.worktree), (10, Some("feat/dark-mode"), true));
        let tab = &worktree.tabs[1];
        assert_eq!(
            (tab.id, tab.custom_name.as_deref(), tab.active, tab.status.as_deref()),
            (14, Some("agents"), false, None)
        );
        let panes: Vec<_> = tab.panes.iter().map(|pane| (pane.id, pane.active, pane.at_prompt, pane.parent)).collect();
        assert_eq!(panes, vec![(13, true, Some(true), None), (15, false, Some(true), None)]);
    }

    #[test]
    fn reads_every_pane_as_a_shell() {
        let snapshot = parsed(STATUS);
        let panes: Vec<_> =
            panes(&snapshot).map(|pane| (pane.id, pane.program.as_deref(), pane.agent.as_deref())).collect();
        let shell = |id| (id, Some("bash"), None);
        assert_eq!(panes, vec![shell(1), shell(6), shell(11), shell(13), shell(15)]);
    }
}

mod a_tree_of_agents {
    use super::*;

    fn agents(snapshot: &Snapshot) -> Vec<(u64, Option<u64>, Option<&str>)> {
        panes(snapshot)
            .filter(|pane| pane.agent.is_some())
            .map(|pane| (pane.id, pane.parent, pane.role.as_deref()))
            .collect()
    }

    #[test]
    fn reads_who_started_each_agent_and_its_role() {
        let snapshot = parsed(STATUS_TREE);
        let expected = vec![
            (5, None, None),
            (7, Some(5), None),
            (9, Some(7), None),
            (12, Some(5), None),
            (16, None, Some("orchestrator")),
            (17, Some(16), Some("coder")),
            (18, Some(16), Some("reviewer")),
        ];
        assert_eq!(snapshot.version, "0.13.19");
        assert_eq!(agents(&snapshot), expected);
    }

    #[test]
    fn hangs_a_child_in_another_workspace_from_its_parent() {
        let snapshot = parsed(STATUS_TREE);
        let worktree = &snapshot.projects[0].workspaces[1];
        let pane = &worktree.tabs[0].panes[0];
        assert_eq!((worktree.branch.as_deref(), pane.id, pane.parent), (Some("feat/dark-mode"), 12, Some(5)));
    }

    #[test]
    fn reads_a_pane_without_a_role_as_none() {
        let snapshot = parsed(STATUS_TREE);
        let shell = &snapshot.projects[0].workspaces[0].tabs[0].panes[0];
        assert_eq!((shell.id, shell.role.as_deref()), (1, None));
    }
}
