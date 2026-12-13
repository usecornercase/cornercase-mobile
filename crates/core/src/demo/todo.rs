use super::dispatch::Answer;
use super::world::World;
use crate::cli::todo::TodoItem;

const NEEDS_TEXT: &str = "Error: the todo needs a text";
const END_OF_OPTIONS: &str = "--";

#[derive(Clone, Copy)]
enum Check {
    Toggle,
    Undo,
}

pub(super) fn answer(world: &mut World, argv: &[String]) -> Answer {
    match argv.get(1).map(String::as_str) {
        Some("add") => added(world, argv.get(2..).unwrap_or_default()),
        Some("done") => checked(world, argv, Check::Toggle),
        Some("undone") => checked(world, argv, Check::Undo),
        _ => Answer::unknown(argv),
    }
}

fn added(world: &mut World, words: &[String]) -> Answer {
    let words = match words.split_first() {
        Some((first, rest)) if first == END_OF_OPTIONS => rest,
        _ => words,
    };
    let text = cleaned(&words.join(" "));
    if text.is_empty() {
        return Answer::failed(NEEDS_TEXT.to_owned());
    }
    let id = world.todos.iter().map(|todo| todo.id).max().unwrap_or_default() + 1;
    let at = pending_end(&world.todos);
    world.todos.insert(at, TodoItem { id, text, done: false });
    world.revised();
    Answer::printed(id.to_string())
}

fn cleaned(text: &str) -> String {
    let spaced: String = text.chars().map(|letter| if letter.is_control() { ' ' } else { letter }).collect();
    spaced.trim().to_owned()
}

fn checked(world: &mut World, argv: &[String], check: Check) -> Answer {
    let Some(id) = argv.get(2).and_then(|word| word.parse::<u64>().ok()) else {
        return Answer::unknown(argv);
    };
    let Some(at) = world.todos.iter().position(|todo| todo.id == id) else {
        return Answer::failed(format!("Error: there is no todo {id}"));
    };
    let done = world.todos[at].done;
    if matches!(check, Check::Undo) && !done {
        return Answer::printed(String::new());
    }
    let mut item = world.todos.remove(at);
    item.done = !done;
    let to = if item.done { world.todos.len() } else { pending_end(&world.todos) };
    world.todos.insert(to, item);
    world.revised();
    Answer::printed(String::new())
}

fn pending_end(todos: &[TodoItem]) -> usize {
    todos.iter().rposition(|todo| !todo.done).map_or(0, |last| last + 1)
}

#[cfg(test)]
mod tests;
