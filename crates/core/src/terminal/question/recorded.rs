use super::card::{Block, Card, CardOption, Tab};
use super::{Numbered, listed};
use crate::cli::pending::{Pending, PendingQuestion};
use crate::terminal::grid::Line;

pub(crate) fn recorded(pending: &Pending, rows: &[Line], screen: Option<&Card>) -> Option<Card> {
    let listed = listed(rows);
    let at = shown(pending.questions.len(), screen)?;
    let asked = pending.questions.get(at)?;
    if !agrees(asked, &listed) {
        return None;
    }
    let mut options = answers(asked, &listed);
    options.extend(extras(asked, &listed, screen));
    Some(Card {
        tabs: tabs(&pending.questions, screen),
        open: Some(at),
        blocks: vec![Block::Text(asked.question.clone())],
        options,
        help: screen.map(|card| card.help.clone()).unwrap_or_default(),
        multi_select: asked.multi_select,
    })
}

fn shown(count: usize, screen: Option<&Card>) -> Option<usize> {
    match screen.and_then(|card| card.open) {
        Some(open) => (open < count).then_some(open),
        None => (count == 1).then_some(0),
    }
}

fn agrees(asked: &PendingQuestion, listed: &[Numbered]) -> bool {
    let labelled = |number: u8, label: &str| {
        row_of(listed, number).is_some_and(|row| squeezed(label).starts_with(&squeezed(drawn(asked.multi_select, row))))
    };
    !asked.options.is_empty() && asked.options.iter().all(|option| labelled(option.number, &option.label))
}

fn drawn(multi_select: bool, row: &Numbered) -> &str {
    if multi_select { unboxed(&row.choice.label) } else { &row.choice.label }
}

fn ticked(multi_select: bool, row: &Numbered) -> Option<bool> {
    multi_select.then(|| boxed(&row.choice.label)).flatten()
}

fn answers(asked: &PendingQuestion, listed: &[Numbered]) -> Vec<CardOption> {
    let answer = |row: &Numbered, label: &str, detail: Option<&String>| CardOption {
        number: row.choice.number,
        label: label.to_owned(),
        detail: detail.cloned(),
        selected: row.selected,
        checked: ticked(asked.multi_select, row),
    };
    let found = asked.options.iter().filter_map(|option| Some((row_of(listed, option.number)?, option)));
    found.map(|(row, option)| answer(row, &option.label, option.description.as_ref())).collect()
}

fn extras<'a>(
    asked: &PendingQuestion,
    listed: &'a [Numbered],
    screen: Option<&'a Card>,
) -> impl Iterator<Item = CardOption> + 'a {
    let highest = asked.options.iter().map(|option| option.number).max().unwrap_or_default();
    let multi_select = asked.multi_select;
    let detail = move |number: u8| {
        let options = screen.map(|card| card.options.as_slice()).unwrap_or_default();
        options.iter().find(|option| option.number == number).and_then(|option| option.detail.clone())
    };
    listed.iter().filter(move |row| row.choice.number > highest).map(move |row| CardOption {
        number: row.choice.number,
        label: drawn(multi_select, row).to_owned(),
        detail: detail(row.choice.number),
        selected: row.selected,
        checked: ticked(multi_select, row),
    })
}

fn tabs(questions: &[PendingQuestion], screen: Option<&Card>) -> Vec<Tab> {
    let chips = screen.map(|card| card.tabs.as_slice()).unwrap_or_default();
    let named = questions.iter().enumerate().map(|(at, asked)| {
        let chip = chips.get(at);
        let label = asked.header.clone().or_else(|| chip.map(|chip| chip.label.clone()));
        Tab {
            label: label.unwrap_or_else(|| format!("Question {}", at + 1)),
            answered: chip.is_some_and(|chip| chip.answered),
        }
    });
    named.chain(chips.iter().skip(questions.len()).cloned()).collect()
}

fn row_of(listed: &[Numbered], number: u8) -> Option<&Numbered> {
    listed.iter().find(|row| row.choice.number == number)
}

fn boxed(label: &str) -> Option<bool> {
    let mut chars = label.chars();
    let (Some('['), Some(mark), Some(']'), Some(' ')) = (chars.next(), chars.next(), chars.next(), chars.next()) else {
        return None;
    };
    Some(mark != ' ')
}

fn unboxed(label: &str) -> &str {
    match (boxed(label), label.char_indices().nth(4)) {
        (Some(_), Some((at, _))) => label.get(at..).unwrap_or(label),
        _ => label,
    }
}

fn squeezed(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests;
