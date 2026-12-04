use std::time::Duration;

use rstest::rstest;
use tokio::time;

use crate::cli::agents::{self, Login, StartAgents};
use crate::cli::messages::{self, Messages, Page, Role};
use crate::cli::models::{self, AgentModels};
use crate::cli::start::{self, Place, StartAgent, StartIssue, Started};
use crate::demo::tests::{entered, status};
use crate::demo::world::BOOT;
use crate::error::Error;
use crate::queue::Outcome;
use crate::store::Store;
use crate::transport;

const SHOP: u64 = 1;
const MAIN: u64 = 2;
const THINKING_AT_MOST: Duration = Duration::from_secs(4);
const PROMPT: &str = "Add a coupon field to the cart";

fn form(place: Place) -> StartAgent {
    StartAgent {
        place,
        agent: "codex".to_owned(),
        model: String::new(),
        prompt: PROMPT.to_owned(),
        accounts: Vec::new(),
    }
}

async fn asked(store: &Store, argv: Vec<String>) -> Result<String, Error> {
    let queue = store.queue().expect("the demo has a queue");
    let Outcome::Done(text) = queue.ask(argv, None).await? else { panic!("the demo skipped the request") };
    Ok(text)
}

async fn launched(store: &Store, place: Place) -> Started {
    let text = asked(store, form(place).argv()).await.expect("the demo starts the agent");
    start::started(&text).expect("the demo says where the agent started")
}

mod the_choices {
    use super::*;

    async fn installed() -> StartAgents {
        let (store, _) = entered().await;
        let argv = ["account", "list", "--check", "--json"].map(str::to_owned).to_vec();
        agents::installed(&asked(&store, argv).await.expect("the demo lists the accounts")).expect("the agents")
    }

    #[tokio::test(start_paused = true)]
    async fn offer_the_installed_agents() {
        let names: Vec<String> = installed().await.agents.into_iter().map(|choice| choice.agent).collect();
        assert_eq!(names, ["claude", "codex"]);
    }

    #[tokio::test(start_paused = true)]
    async fn offer_the_accounts_signed_in_or_not() {
        let accounts = installed().await.accounts;
        let [claude] = accounts.as_slice() else { panic!("the demo offers {accounts:?}") };
        let offered: Vec<(&str, Login)> =
            claude.options.iter().map(|option| (option.label.as_str(), option.login)).collect();
        let expected = [("work", Login::SignedIn), ("personal", Login::SignedIn), ("side projects", Login::SignedOut)];
        assert_eq!((claude.default.as_str(), offered.as_slice()), ("personal", expected.as_slice()));
    }

    #[rstest]
    #[case::claude("claude", &["opus", "sonnet", "haiku"])]
    #[case::codex("codex", &[])]
    #[tokio::test(start_paused = true)]
    async fn offer_the_models_cornercase_suggests(#[case] agent: &str, #[case] expected: &[&str]) {
        let (store, _) = entered().await;
        let text = asked(&store, models::argv(agent)).await.expect("the demo lists the models");
        let expected =
            AgentModels { agent: agent.to_owned(), models: expected.iter().map(|&model| model.to_owned()).collect() };
        assert_eq!(models::listed(&text), Ok(expected));
    }

    #[tokio::test(start_paused = true)]
    async fn offer_the_workspaces_of_each_project() {
        let (store, _) = entered().await;
        let session = store.session().expect("the demo has a session");
        let workspaces = session.projects.iter().map(|project| project.workspaces.len());
        assert!(workspaces.clone().all(|count| count > 0), "{session:?}");
        assert!(workspaces.sum::<usize>() >= 3);
    }
}

mod a_launch {
    use super::*;

    #[rstest]
    #[case::in_a_workspace(Place::Workspace { workspace: MAIN })]
    #[case::in_a_new_worktree(Place::Worktree { project: SHOP, branch: "add-coupons".to_owned() })]
    #[tokio::test(start_paused = true)]
    async fn adds_a_row_that_works_and_then_finishes(#[case] place: Place) {
        let (store, _) = entered().await;

        let started = launched(&store, place).await;
        time::sleep(Duration::from_secs(1)).await;
        let working = status(&store, started.pane);
        time::sleep(THINKING_AT_MOST).await;

        assert_eq!(working.as_deref(), Some("working"));
        assert_eq!(status(&store, started.pane).as_deref(), Some("done"));
    }

    #[tokio::test(start_paused = true)]
    async fn dates_its_row_from_the_start() {
        let (store, _) = entered().await;

        let started = launched(&store, Place::Workspace { workspace: MAIN }).await;
        time::sleep(Duration::from_secs(1)).await;

        let rows = store.agents().expect("the demo shows a board");
        let row = rows.into_iter().find(|row| row.pane == started.pane).expect("a row for the new agent");
        assert!(row.since.is_some());
    }

    async fn conversation(store: &Store, pane: u64) -> Messages {
        let transport = store.transport().expect("the demo is connected");
        transport::json(transport.as_ref(), messages::args(pane, BOOT, Page::Last)).await.expect("a conversation")
    }

    fn said(read: &Messages) -> Vec<(Role, &str)> {
        read.messages.iter().map(|message| (message.role, message.text.as_str())).collect()
    }

    #[tokio::test(start_paused = true)]
    async fn opens_with_its_prompt_and_no_reply_while_it_works() {
        let (store, _) = entered().await;
        let started = launched(&store, Place::Workspace { workspace: MAIN }).await;

        let read = conversation(&store, started.pane).await;

        assert_eq!((read.agent.as_str(), said(&read)), ("codex", vec![(Role::User, PROMPT)]));
    }

    #[tokio::test(start_paused = true)]
    async fn finishes_with_a_reply_after_its_prompt() {
        let (store, _) = entered().await;
        let started = launched(&store, Place::Workspace { workspace: MAIN }).await;
        time::sleep(THINKING_AT_MOST).await;

        let read = conversation(&store, started.pane).await;

        let roles: Vec<Role> = said(&read).into_iter().map(|(role, _)| role).collect();
        assert_eq!(roles, [Role::User, Role::Assistant]);
        assert_ne!(read.messages[1].text, "");
    }

    #[tokio::test(start_paused = true)]
    async fn puts_the_new_worktree_on_the_board_with_its_branch() {
        let (store, _) = entered().await;
        let started = launched(&store, Place::Worktree { project: SHOP, branch: "add-coupons".to_owned() }).await;
        time::sleep(Duration::from_secs(1)).await;

        let session = store.session().expect("the demo has a session");
        let mut workspaces = session.projects.iter().flat_map(|project| &project.workspaces);
        let workspace = workspaces.find(|workspace| workspace.id == started.workspace).expect("the new worktree");

        assert_eq!(
            (started.project, workspace.branch.as_deref(), workspace.worktree),
            (SHOP, Some("add-coupons"), true)
        );
        assert_eq!(workspace.path.as_deref(), Some("/Users/demo/src/acme-store-add-coupons"));
    }

    #[tokio::test(start_paused = true)]
    async fn gives_each_agent_its_own_tab_and_pane() {
        let (store, _) = entered().await;
        let first = launched(&store, Place::Workspace { workspace: MAIN }).await;
        let second = launched(&store, Place::Workspace { workspace: MAIN }).await;
        assert_ne!((first.tab, first.pane), (second.tab, second.pane));
        assert_eq!(store.agents().expect("a board").iter().filter(|row| row.pane == first.pane).count(), 1);
    }

    #[tokio::test(start_paused = true)]
    async fn starts_an_issue_like_a_prompt() {
        let (store, _) = entered().await;
        let issue = StartIssue {
            place: Place::Workspace { workspace: MAIN },
            agent: "claude".to_owned(),
            model: String::new(),
            key: "SHOP-12".to_owned(),
            source: "github".to_owned(),
            issue_branch: String::new(),
            prompt: String::new(),
            accounts: Vec::new(),
        };
        let started = start::started(&asked(&store, issue.argv()).await.expect("the issue starts")).expect("a start");
        assert_eq!(started.workspace, MAIN);
    }

    #[tokio::test(start_paused = true)]
    async fn titles_an_issue_by_its_key_and_opens_with_the_user_s_words() {
        let (store, _) = entered().await;
        let argv =
            ["start", "claude", "--project", "1", "--issue=SHOP-12", "--prompt=Keep it small", "--placed", "--json"]
                .map(str::to_owned)
                .to_vec();
        let started = start::started(&asked(&store, argv).await.expect("the issue starts")).expect("a start");

        let rows = store.agents().expect("a board");
        let title = rows.into_iter().find(|row| row.pane == started.pane).and_then(|row| row.title);
        let read = conversation(&store, started.pane).await;

        assert_eq!(title.as_deref(), Some("SHOP-12"));
        assert_eq!(said(&read).first(), Some(&(Role::User, "Keep it small")));
    }

    #[rstest]
    #[case::the_first_project(1, 2)]
    #[case::the_second_project(14, 15)]
    #[tokio::test(start_paused = true)]
    async fn in_a_project_goes_to_its_first_workspace(#[case] project: u64, #[case] workspace: u64) {
        let (store, _) = entered().await;
        let argv = ["start", "codex", "--project", &project.to_string(), "--prompt=Hi", "--placed", "--json"]
            .map(str::to_owned)
            .to_vec();
        let started = start::started(&asked(&store, argv).await.expect("the agent starts")).expect("a start");
        assert_eq!((started.project, started.workspace), (project, workspace));
    }

    #[rstest]
    #[case::the_first(2)]
    #[case::a_later_one(11)]
    #[case::of_another_project(15)]
    #[tokio::test(start_paused = true)]
    async fn puts_the_pane_in_the_workspace_asked_for(#[case] workspace: u64) {
        let (store, _) = entered().await;
        let started = launched(&store, Place::Workspace { workspace }).await;
        let session = store.session().expect("the demo has a session");
        let holding: Vec<u64> = session
            .projects
            .iter()
            .flat_map(|project| &project.workspaces)
            .filter(|seen| seen.tabs.iter().any(|tab| tab.panes.iter().any(|pane| pane.id == started.pane)))
            .map(|seen| seen.id)
            .collect();
        assert_eq!(holding, [workspace]);
    }

    #[rstest]
    #[case::without_json(&["account", "list", "--check"])]
    #[case::another_subcommand(&["account", "show", "--json"])]
    #[case::models_without_json(&["config", "models", "--", "claude"])]
    #[case::another_config(&["config", "show", "--json"])]
    #[tokio::test(start_paused = true)]
    async fn refuses_a_choices_request_it_does_not_know(#[case] argv: &[&str]) {
        let (store, _) = entered().await;
        let refused = asked(&store, argv.iter().map(|word| (*word).to_owned()).collect()).await;
        assert!(matches!(refused, Err(Error::Failed { code: 2, .. })), "{refused:?}");
    }

    #[tokio::test(start_paused = true)]
    async fn is_refused_in_a_workspace_the_demo_lacks() {
        let (store, _) = entered().await;
        let refused = asked(&store, form(Place::Workspace { workspace: 999 }).argv()).await;
        assert!(matches!(refused, Err(Error::Failed { code: 2, .. })), "{refused:?}");
    }
}
