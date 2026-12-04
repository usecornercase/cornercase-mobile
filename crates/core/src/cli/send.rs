pub fn args(pane: u64, boot: &str, after_paste: &[u64]) -> Vec<String> {
    let mut argv = vec!["send".to_owned(), "--pane".to_owned(), pane.to_string(), "--boot".to_owned(), boot.to_owned()];
    for paste in after_paste {
        argv.extend(["--after-paste".to_owned(), paste.to_string()]);
    }
    argv.extend(["--enter", "--timeout", "30", "-"].map(str::to_owned));
    argv
}

#[cfg(test)]
mod tests;
