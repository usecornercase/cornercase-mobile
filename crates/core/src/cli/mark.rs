pub fn seen_args(pane: u64) -> Vec<String> {
    ["mark", "--pane", &pane.to_string(), "--seen"].map(str::to_owned).into()
}

#[cfg(test)]
mod tests;
