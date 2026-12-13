use rstest::rstest;

use super::fixtures::{agent, child, dated, member, pane, project, session, snapshot, tab, workspace};
use super::*;
use crate::cli::status::fixtures::{STATUS, STATUS_TREE, WATCH};

const EARLIER: &str = "2026-11-09T12:00:00.000Z";
const LATER: &str = "2026-11-09T12:05:00.000Z";
const CONVERSATION: &str = "0199f1c2-7a31-7e52-9b1f-3c5d8e2a4f60";

fn parsed(text: &str) -> Snapshot {
    serde_json::from_str(text).expect("a status line")
}

fn order(snapshot: &Snapshot) -> Vec<u64> {
    agents(snapshot).iter().map(|row| row.pane).collect()
}

fn only_row(snapshot: &Snapshot) -> AgentRow {
    let rows = agents(snapshot);
    assert_eq!(rows.len(), 1);
    rows[0].clone()
}

mod a_title {
    use super::*;

    #[rstest]
    #[case::after_a_mark(Some("✳ Claude Code"), Some("Claude Code"))]
    #[case::after_a_spinner_frame(Some("⠋ Fix login"), Some("Fix login"))]
    #[case::without_trailing_spaces(Some("Fix login  "), Some("Fix login"))]
    #[case::of_only_a_mark(Some("✳"), None)]
    #[case::of_only_spaces(Some("   "), None)]
    #[case::that_is_missing(None, None)]
    fn is_the_pane_title_from_its_first_letter(#[case] title: Option<&str>, #[case] expected: Option<&str>) {
        assert_eq!(agent_title(title).as_deref(), expected);
    }
}

mod a_row {
    use super::*;

    #[test]
    fn shows_the_names_given_over_the_names() {
        let mut snapshot = snapshot(vec![agent(4, "working")]);
        let project = &mut snapshot.projects[0];
        project.custom_name = Some("shop".to_owned());
        project.workspaces[0].custom_name = Some("dark mode".to_owned());
        project.workspaces[0].tabs[0].custom_name = Some("agents".to_owned());
        let row = only_row(&snapshot);
        assert_eq!((row.project_name.as_str(), row.workspace_name.as_str()), ("shop", "dark mode"));
        assert_eq!(row.tab_name, "agents");
    }

    #[test]
    fn shows_the_names_when_none_was_given() {
        let row = only_row(&snapshot(vec![agent(4, "working")]));
        assert_eq!((row.project_name.as_str(), row.workspace_name.as_str()), ("project 1", "workspace 2"));
        assert_eq!(row.tab_name, "tab 3");
    }

    #[test]
    fn carries_the_boot_of_its_server() {
        assert_eq!(only_row(&snapshot(vec![agent(4, "working")])).boot, "1-2");
    }

    #[test]
    fn counts_the_workspaces_of_its_project() {
        let busy = workspace(2, vec![tab(3, vec![agent(4, "working")])]);
        let snapshot = session(vec![project(1, vec![busy, workspace(5, vec![])])]);
        assert_eq!(only_row(&snapshot).workspace_count, 2);
    }

    #[test]
    fn carries_the_context_use_of_its_pane() {
        let snapshot = snapshot(vec![Pane { context: Some(62), compacted: true, ..agent(4, "working") }]);
        let row = only_row(&snapshot);
        assert_eq!((row.context, row.compacted), (Some(62), true));
    }

    #[test]
    fn carries_the_since_of_its_pane() {
        let row = only_row(&snapshot(vec![dated(agent(4, "waiting"), EARLIER)]));
        assert_eq!(row.since.as_deref(), Some(EARLIER));
    }

    #[test]
    fn has_no_time_when_its_pane_gives_none() {
        assert_eq!(only_row(&snapshot(vec![agent(4, "waiting")])).since, None);
    }
}

mod the_agents {
    use super::*;

    fn watched(pane: u64, title: Option<&str>) -> AgentRow {
        AgentRow {
            boot: "4242-1760600000".to_owned(),
            project: 1,
            workspace: 2,
            tab: 3,
            pane,
            project_name: "shop".to_owned(),
            workspace_name: "feat/dark-mode".to_owned(),
            tab_name: "agents".to_owned(),
            workspace_count: 1,
            agent: "claude".to_owned(),
            conversation: None,
            title: title.map(str::to_owned),
            status: Some("working".to_owned()),
            since: None,
            parent: None,
            depth: 0,
            role: None,
            rank_status: Some("working".to_owned()),
            pull_request: None,
            context: Some(23),
            compacted: false,
        }
    }

    #[test]
    fn of_a_watched_session_are_a_row_per_agent() {
        let rows = agents(&parsed(WATCH));
        let coder = AgentRow { parent: Some(4), depth: 1, role: Some("coder".to_owned()), ..watched(5, None) };
        let lead = AgentRow { conversation: Some(CONVERSATION.to_owned()), ..watched(4, Some("Claude Code")) };
        assert_eq!(rows, vec![lead, coder]);
    }

    #[test]
    fn carry_the_conversation_of_their_pane() {
        let conversations: Vec<Option<String>> =
            agents(&parsed(WATCH)).into_iter().map(|row| row.conversation).collect();
        assert_eq!(conversations, [Some(CONVERSATION.to_owned()), None]);
    }

    #[test]
    fn of_a_session_without_agents_are_none() {
        assert_eq!(agents(&parsed(STATUS)), vec![]);
    }

    #[test]
    fn leave_out_the_panes_without_an_agent() {
        let snapshot = snapshot(vec![pane(4, None, Some("working")), agent(5, "idle"), pane(6, None, None)]);
        assert_eq!(order(&snapshot), vec![5]);
    }

    #[test]
    fn come_from_every_project() {
        let first = project(1, vec![workspace(2, vec![tab(3, vec![agent(4, "idle")])])]);
        let second = project(5, vec![workspace(6, vec![tab(7, vec![agent(8, "idle")])])]);
        let rows = agents(&session(vec![first, second]));
        assert_eq!(rows.iter().map(|row| (row.project, row.pane)).collect::<Vec<_>>(), vec![(1, 4), (5, 8)]);
    }
}

mod the_order {
    use super::*;

    #[rstest]
    #[case::waiting_over_failed(Some("waiting"), Some("failed"))]
    #[case::failed_over_done(Some("failed"), Some("done"))]
    #[case::done_over_pending(Some("done"), Some("pending"))]
    #[case::pending_over_working(Some("pending"), Some("working"))]
    #[case::pending_over_shell(Some("pending"), Some("shell"))]
    #[case::working_over_idle(Some("working"), Some("idle"))]
    #[case::shell_over_no_status(Some("shell"), None)]
    #[case::working_over_an_unknown_status(Some("working"), Some("asleep"))]
    fn puts_the_louder_status_first(#[case] louder: Option<&str>, #[case] quieter: Option<&str>) {
        let snapshot = snapshot(vec![pane(4, Some("claude"), quieter), pane(5, Some("claude"), louder)]);
        assert_eq!(order(&snapshot), vec![5, 4]);
    }

    #[rstest]
    #[case::working_and_shell(Some("working"), Some("shell"))]
    #[case::idle_and_no_status(Some("idle"), None)]
    #[case::idle_and_an_unknown_status(Some("idle"), Some("asleep"))]
    fn keeps_the_session_order_between_statuses_that_rank_alike(
        #[case] one: Option<&str>,
        #[case] other: Option<&str>,
    ) {
        let forth = snapshot(vec![pane(4, Some("claude"), one), pane(5, Some("claude"), other)]);
        let back = snapshot(vec![pane(4, Some("claude"), other), pane(5, Some("claude"), one)]);
        assert_eq!(order(&forth), vec![4, 5]);
        assert_eq!(order(&back), vec![4, 5]);
    }

    #[test]
    fn puts_the_longest_in_its_status_first() {
        let snapshot = snapshot(vec![dated(agent(4, "waiting"), LATER), dated(agent(5, "waiting"), EARLIER)]);
        assert_eq!(order(&snapshot), vec![5, 4]);
    }

    #[test]
    fn puts_an_unknown_time_before_a_known_one() {
        let snapshot = snapshot(vec![dated(agent(4, "waiting"), EARLIER), agent(5, "waiting")]);
        assert_eq!(order(&snapshot), vec![5, 4]);
    }

    #[test]
    fn ranks_the_status_before_the_time() {
        let snapshot = snapshot(vec![dated(agent(4, "working"), EARLIER), dated(agent(5, "waiting"), LATER)]);
        assert_eq!(order(&snapshot), vec![5, 4]);
    }

    #[test]
    fn keeps_the_session_order_on_a_tie() {
        let first =
            workspace(2, vec![tab(3, vec![agent(20, "idle")]), tab(4, vec![agent(19, "idle"), agent(18, "idle")])]);
        let second = workspace(5, vec![tab(6, vec![agent(17, "idle")])]);
        let other = project(7, vec![workspace(8, vec![tab(9, vec![agent(16, "idle")])])]);
        let snapshot = session(vec![project(1, vec![first, second]), other]);
        assert_eq!(order(&snapshot), vec![20, 19, 18, 17, 16]);
    }
}

mod the_tree {
    use super::*;

    fn shape(snapshot: &Snapshot) -> Vec<(u64, u32, Option<u64>)> {
        agents(snapshot).iter().map(|row| (row.pane, row.depth, row.parent)).collect()
    }

    fn row_of(snapshot: &Snapshot, pane: u64) -> AgentRow {
        let rows = agents(snapshot);
        rows.into_iter().find(|row| row.pane == pane).expect("a row for the pane")
    }

    #[test]
    fn of_a_real_server_puts_each_agent_under_the_one_that_started_it() {
        let expected = vec![
            (5, 0, None),
            (7, 1, Some(5)),
            (9, 2, Some(7)),
            (12, 1, Some(5)),
            (16, 0, None),
            (17, 1, Some(16)),
            (18, 1, Some(16)),
        ];
        assert_eq!(shape(&parsed(STATUS_TREE)), expected);
    }

    #[test]
    fn hangs_a_child_in_another_workspace_from_its_parent_in_its_own_place() {
        let child = row_of(&parsed(STATUS_TREE), 12);
        assert_eq!((child.parent, child.depth), (Some(5), 1));
        assert_eq!((child.workspace, child.tab), (11, 13));
    }

    #[test]
    fn of_a_real_server_carries_each_role() {
        let snapshot = parsed(STATUS_TREE);
        let roles: Vec<Option<String>> = [16, 17, 18, 5].map(|pane| row_of(&snapshot, pane).role).into();
        let expected =
            [Some("orchestrator"), Some("coder"), Some("reviewer"), None].map(|role| role.map(str::to_owned));
        assert_eq!(roles, expected);
    }

    #[test]
    fn ranks_a_branch_by_the_child_that_needs_attention() {
        let row = row_of(&parsed(STATUS_TREE), 5);
        assert_eq!((row.status.as_deref(), row.rank_status.as_deref()), (Some("working"), Some("waiting")));
    }

    #[test]
    fn ranks_a_branch_nobody_raises_by_its_own_status() {
        let row = row_of(&snapshot(vec![agent(4, "working"), child(5, 4, "done")]), 4);
        assert_eq!(row.rank_status.as_deref(), Some("working"));
    }

    #[test]
    fn leaves_a_child_of_a_pane_without_an_agent_a_root() {
        let snapshot = snapshot(vec![pane(4, None, Some("working")), child(5, 4, "idle")]);
        assert_eq!(shape(&snapshot), vec![(5, 0, None)]);
    }

    #[test]
    fn leaves_a_child_whose_parent_is_gone_a_root_with_its_role() {
        let row = only_row(&snapshot(vec![member(5, 4, "coder")]));
        assert_eq!((row.parent, row.depth, row.role.as_deref()), (None, 0, Some("coder")));
    }

    #[test]
    fn keeps_the_time_of_each_row_its_own() {
        let snapshot = snapshot(vec![agent(4, "idle"), dated(child(5, 4, "waiting"), EARLIER)]);
        let rows = agents(&snapshot);
        let times: Vec<Option<&str>> = rows.iter().map(|row| row.since.as_deref()).collect();
        assert_eq!(times, vec![None, Some(EARLIER)]);
    }
}

mod a_pull_request {
    use super::*;
    use crate::cli::pull_request::PullRequest;

    fn opened(number: u64) -> PullRequest {
        PullRequest { number, title: format!("pull request {number}"), ..PullRequest::default() }
    }

    fn pulls(snapshot: &Snapshot) -> Vec<(u64, Option<u64>)> {
        agents(snapshot).iter().map(|row| (row.pane, row.pull_request.as_ref().map(|pull| pull.number))).collect()
    }

    #[test]
    fn rides_on_each_row_of_its_workspace() {
        let opened_one = Workspace {
            pull_request: Some(opened(41)),
            ..workspace(2, vec![tab(3, vec![agent(4, "done"), agent(5, "working")])])
        };
        let snapshot = session(vec![project(1, vec![opened_one])]);
        assert_eq!(pulls(&snapshot), vec![(4, Some(41)), (5, Some(41))]);
    }

    #[test]
    fn is_none_on_a_row_of_a_workspace_without_one() {
        let opened_one =
            Workspace { pull_request: Some(opened(38)), ..workspace(2, vec![tab(3, vec![agent(4, "done")])]) };
        let without = workspace(5, vec![tab(6, vec![agent(7, "done")])]);
        let snapshot = session(vec![project(1, vec![opened_one, without])]);
        assert_eq!(pulls(&snapshot), vec![(4, Some(38)), (7, None)]);
    }
}
