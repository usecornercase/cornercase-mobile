pub fn seen_args(pane: u64, boot: &str) -> Vec<String> {
    ["mark", "--pane", &pane.to_string(), "--boot", boot, "--seen"].map(str::to_owned).into()
}

#[cfg(test)]
mod tests;
