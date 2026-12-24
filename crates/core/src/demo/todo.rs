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
        Some("edit") => edited(world, argv),
        _ => Answer::unknown(argv),
    }
}

fn added(world: &mut World, words: &[String]) -> Answer {
    let text = cleaned(&without_end_of_options(words).join(" "));
    if text.is_empty() {
        return Answer::failed(NEEDS_TEXT.to_owned());
    }
    let id = world.todos.iter().map(|todo| todo.id).max().unwrap_or_default() + 1;
    let at = pending_end(&world.todos);
    world.todos.insert(at, TodoItem { id, text, done: false });
    world.revised();
    Answer::printed(id.to_string())
}

fn without_end_of_options(words: &[String]) -> &[String] {
    match words.split_first() {
        Some((first, rest)) if first == END_OF_OPTIONS => rest,
        _ => words,
    }
}

fn edited(world: &mut World, argv: &[String]) -> Answer {
    let words = without_end_of_options(argv.get(2..).unwrap_or_default());
    let Some((id, text)) = words.split_first().and_then(|(id, text)| Some((id.parse::<u64>().ok()?, text))) else {
        return Answer::unknown(argv);
    };
    let Some(item) = world.todos.iter_mut().find(|todo| todo.id == id) else {
        return no_item(id);
    };
    let text = cleaned(&text.join(" "));
    if text.is_empty() {
        return Answer::failed(NEEDS_TEXT.to_owned());
    }
    item.text = text;
    world.revised();
    Answer::printed(String::new())
}

fn no_item(id: u64) -> Answer {
    Answer::failed(format!("Error: there is no todo {id}"))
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
        return no_item(id);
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
