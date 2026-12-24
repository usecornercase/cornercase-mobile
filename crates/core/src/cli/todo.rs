use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct TodoItem {
    #[cfg_attr(feature = "specta", specta(type = u32))]
    pub id: u64,
    pub text: String,
    pub done: bool,
}

pub fn listed(app: &Value) -> Vec<TodoItem> {
    let Some(todos) = app.get("todos").and_then(Value::as_array) else {
        return Vec::new();
    };
    todos.iter().filter(|todo| todo.is_object()).filter_map(|todo| TodoItem::deserialize(todo).ok()).collect()
}

pub fn add_args(text: &str) -> Vec<String> {
    ["todo", "add", "--", text].map(str::to_owned).into()
}

pub fn check_args(id: u64, done: bool) -> Vec<String> {
    let action = if done { "done" } else { "undone" };
    vec!["todo".to_owned(), action.to_owned(), id.to_string()]
}

pub fn edit_args(id: u64, text: &str) -> Vec<String> {
    ["todo", "edit", "--", &id.to_string(), text].map(str::to_owned).into()
}

#[cfg(test)]
mod tests;
