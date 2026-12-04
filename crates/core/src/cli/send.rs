pub fn args(pane: u64) -> Vec<String> {
    ["send", "--pane", &pane.to_string(), "--enter", "--timeout", "30", "-"].map(str::to_owned).into()
}

pub fn forced_args(pane: u64) -> Vec<String> {
    ["send", "--pane", &pane.to_string(), "--force", "--enter", "--timeout", "30", "-"].map(str::to_owned).into()
}

#[cfg(test)]
mod tests;
