use tauri::{Runtime, Wry};
use tauri_specta::{Builder, Commands, collect_commands, collect_events};

use crate::commands::{
    bots, changes, chat, close, connection, context, demo, files, flows, identity, issues, machines, probe,
    pull_request, recap, routes, scheduled, start, terminal, todo, usage, voice,
};
use crate::events::{
    AgentsChanged, BotHeard, BotsChanged, ChangesChanged, ConnectionChanged, LastMessageChanged, PaneStatusChanged,
    QuestionChanged, ScheduledChanged, TerminalChanged, Toast, TodosChanged, VoiceEnded,
};
use crate::state::DEMO;

pub(crate) fn specta<R: Runtime>() -> Builder<R> {
    Builder::<R>::new()
        .commands(commands())
        .events(collect_events![
            ConnectionChanged,
            AgentsChanged,
            ScheduledChanged,
            TodosChanged,
            BotsChanged,
            BotHeard,
            PaneStatusChanged,
            LastMessageChanged,
            TerminalChanged,
            QuestionChanged,
            ChangesChanged,
            VoiceEnded,
            Toast
        ])
        .constant("DEMO_MACHINE", DEMO.0)
}

macro_rules! app_commands {
    () => {
        collect_commands![
            machines::machines_list,
            machines::machine_add,
            machines::machine_remove::<Wry>,
            machines::machine_rename,
            machines::machine_form_closed,
            routes::machine_merge::<Wry>,
            routes::machine_route_remove::<Wry>,
            routes::machine_route_move,
            probe::machine_probe,
            probe::machine_match,
            connection::connect::<Wry>,
            connection::connection_state,
            connection::agents,
            demo::demo_start::<Wry>,
            demo::demo_leave::<Wry>,
            identity::identity_fingerprint,
            chat::messages,
            chat::send,
            chat::keys,
            chat::mark_seen,
            chat::attach::attach::<Wry>,
            chat::attach::attach_pasted::<Wry>,
            chat::attach::accept_pastes::<Wry>,
            chat::attach::paste_attached,
            chat::attach::unpaste,
            chat::attach::discard,
            chat::question::question_open::<Wry>,
            chat::question::question_close,
            close::close_agent_check,
            close::close_agent,
            close::agents_reopen,
            terminal::terminal_open::<Wry>,
            terminal::terminal_close,
            terminal::terminal_fit,
            terminal::input::terminal_input,
            terminal::input::terminal_scroll,
            start::start_projects,
            start::installed_agents,
            start::agent_models,
            start::start_agent,
            start::start_issue,
            changes::changes_file,
            changes::changes_viewed,
            changes::changes_follow::<Wry>,
            changes::changes_unfollow,
            files::files_list,
            files::files_read,
            files::files_search,
            files::files_search_stop,
            pull_request::pull_request,
            context::context_use,
            issues::issue_sources,
            issues::issue_list,
            issues::issue_page,
            issues::issue_read,
            flows::issue_flows,
            flows::start_flow,
            usage::usage,
            scheduled::scheduled,
            scheduled::queue_run,
            scheduled::queue_pause,
            scheduled::queue_resume,
            scheduled::queue_add,
            scheduled::queue_show,
            recap::recap,
            todo::todos,
            todo::todo_add,
            todo::todo_check,
            todo::todo_edit,
            bots::bots,
            bots::bot_history,
            bots::bot_say,
            bots::bot_stop,
            bots::bot_seen,
            voice::voice_offered::<Wry>,
            voice::voice_start::<Wry>,
            voice::voice_stop::<Wry>,
            voice::voice_cancel::<Wry>,
        ]
    };
}

fn commands<R: Runtime>() -> Commands<R> {
    app_commands!()
}

#[cfg(test)]
mod tests;
