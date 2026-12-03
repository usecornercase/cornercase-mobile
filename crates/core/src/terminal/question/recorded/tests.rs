use serde_json::{Value, json};

use super::*;
use crate::cli::pending::fixtures::{MULTI_SELECT, PERMISSION as ASKED_PERMISSION, QUESTION, QUESTIONS, parsed};
use crate::cli::surface::fixtures::{ASK_ONE, ASK_REVIEW, ASK_TABS, PERMISSION, WORKING};
use crate::terminal::question::tests::{captured, line};
use crate::terminal::question::{card, cropped};

const COLOUR: &str = "Which colour do you prefer?";
const HELP: &str = "Enter to select · ↑/↓ to navigate · Esc to cancel";

fn option(number: u8, label: &str, detail: Option<&str>, selected: bool) -> CardOption {
    CardOption { number, label: label.to_owned(), detail: detail.map(str::to_owned), selected, checked: None }
}

fn ticked(number: u8, label: &str, detail: &str, checked: bool) -> CardOption {
    CardOption { checked: Some(checked), ..option(number, label, Some(detail), number == 1) }
}

fn tab(label: &str, answered: bool) -> Tab {
    Tab { label: label.to_owned(), answered }
}

fn record(questions: &[Value]) -> Pending {
    let full = json!({ "pane": 941, "agent": "claude", "source": "question", "tool": null, "command": null, "questions": questions, "open": null });
    serde_json::from_value(full).expect("a pending question")
}

fn asked(header: &str, question: &str, options: &[(&str, &str)]) -> Value {
    let options: Vec<Value> = (1..)
        .zip(options)
        .map(|(number, (label, description))| json!({ "number": number, "label": label, "description": description, "selected": null }))
        .collect();
    json!({ "header": header, "question": question, "multi_select": false, "free_text": true, "options": options })
}

fn colour() -> Value {
    let options = [
        ("Red", "Warm and bold, the colour of the shop's sale banners."),
        ("Green", "Calm, the colour of the shop's stock badges."),
        ("Blue", "Steady, the colour of the shop's links."),
    ];
    asked("Colour", COLOUR, &options)
}

fn size() -> Value {
    asked("Size", "Which size?", &[("Small", "Fits a phone"), ("Medium", "Fits a laptop"), ("Large", "Fits a wall")])
}

fn colours() -> Vec<CardOption> {
    vec![
        option(1, "Red", Some("Warm and bold, the colour of the shop's sale banners."), true),
        option(2, "Green", Some("Calm, the colour of the shop's stock badges."), false),
        option(3, "Blue", Some("Steady, the colour of the shop's links."), false),
        option(4, "Type something.", None, false),
        option(5, "Chat about this", None, false),
    ]
}

fn on_capture(pending: &Pending, json: &str) -> Option<Card> {
    let pane = captured(json);
    let rows = cropped(&pane);
    recorded(pending, rows, card(rows, pane.size.cols).as_ref())
}

fn plain(rows: &[&str]) -> Vec<Line> {
    rows.iter().map(|row| line(row)).collect()
}

fn screen(tabs: Vec<Tab>, open: Option<usize>) -> Card {
    let options = vec![option(4, "Type something.", Some("in your own words"), false)];
    Card { tabs, open, blocks: Vec::new(), options, help: vec![HELP.to_owned()], multi_select: false }
}

mod one_question {
    use super::*;

    #[test]
    fn takes_its_content_from_the_record_and_its_state_from_the_screen() {
        let expected = Card {
            tabs: vec![tab("Colour", false)],
            open: Some(0),
            blocks: vec![Block::Text(COLOUR.to_owned())],
            options: colours(),
            help: vec![HELP.to_owned()],
            multi_select: false,
        };
        assert_eq!(on_capture(&record(&[colour()]), ASK_ONE), Some(expected));
    }

    #[test]
    fn takes_the_detail_of_an_extra_option_from_the_screen() {
        let rows = plain(&["❯ 1. Postgres", "  2. SQLite", "  3. Type something."]);
        let card = recorded(&parsed(QUESTION), &rows, Some(&screen(Vec::new(), None))).expect("a recorded card");
        assert_eq!(card.options[2], option(3, "Type something.", None, false));
        let rows = plain(&["❯ 1. Postgres", "  2. SQLite", "  4. Type something."]);
        let card = recorded(&parsed(QUESTION), &rows, Some(&screen(Vec::new(), None))).expect("a recorded card");
        assert_eq!(card.options[2], option(4, "Type something.", Some("in your own words"), false));
    }

    #[test]
    fn is_named_by_its_header_without_a_screen_card() {
        let rows = plain(&["  1. Postgres", "❯ 2. SQLite"]);
        let expected = Card {
            tabs: vec![tab("Database", false)],
            open: Some(0),
            blocks: vec![Block::Text("Which database should the service use?".to_owned())],
            options: vec![
                option(1, "Postgres", Some("What the other services use"), false),
                option(2, "SQLite", Some("One file, no server"), true),
            ],
            help: Vec::new(),
            multi_select: false,
        };
        assert_eq!(recorded(&parsed(QUESTION), &rows, None), Some(expected));
    }

    #[test]
    fn agrees_with_a_label_that_wrapped_on_the_screen() {
        let long = asked(
            "Database",
            "Which?",
            &[("Postgres, what the  other services use", "Shared"), ("SQLite", "One file")],
        );
        let rows = plain(&["❯ 1. Postgres, what the", "     other services use", "  2. SQLite"]);
        let card = recorded(&record(&[long]), &rows, None).expect("a recorded card");
        assert_eq!(card.options[0].label, "Postgres, what the  other services use");
    }

    #[test]
    fn names_a_question_without_a_header_by_its_chip_or_its_place() {
        let mut nameless = parsed(QUESTIONS);
        for asked in &mut nameless.questions {
            asked.header = None;
        }
        let rows = plain(&["❯ 1. Postgres", "  2. SQLite"]);
        let card = recorded(&nameless, &rows, Some(&screen(vec![tab("DB", true)], Some(0)))).expect("a recorded card");
        assert_eq!(card.tabs, [tab("DB", true), tab("Question 2", false)]);
    }
}

mod several_questions {
    use super::*;

    #[test]
    fn are_named_by_their_headers_before_the_screen_s_submit() {
        let card = on_capture(&record(&[colour(), size()]), ASK_TABS).expect("a recorded card");
        assert_eq!(card.tabs, [tab("Colour", false), tab("Size", false), tab("Submit", true)]);
        assert_eq!((card.open, card.options), (Some(0), colours()));
    }

    #[test]
    fn show_the_question_of_the_open_tab() {
        let rows = plain(&["  1. Staging", "❯ 2. Production", "  3. Nowhere yet", "  4. Type something."]);
        let chips = vec![tab("DB", true), tab("Where", false), tab("Submit", true)];
        let card = recorded(&parsed(QUESTIONS), &rows, Some(&screen(chips, Some(1)))).expect("a recorded card");
        let expected = Card {
            tabs: vec![tab("Database", true), tab("Deploy", false), tab("Submit", true)],
            open: Some(1),
            blocks: vec![Block::Text("Where should it run first?".to_owned())],
            options: vec![
                option(1, "Staging", Some("Behind the VPN"), false),
                option(2, "Production", Some("Every customer sees it"), true),
                option(3, "Nowhere yet", None, false),
                option(4, "Type something.", Some("in your own words"), false),
            ],
            help: vec![HELP.to_owned()],
            multi_select: false,
        };
        assert_eq!(card, expected);
    }

    #[test]
    fn give_way_to_the_screen_on_the_submit_tab() {
        let db = asked("DB", "Which database?", &[("Shared tables with tenant_id", "One schema")]);
        let hosting = asked("Hosting", "Which hosting?", &[("Serverless or PaaS", "No servers")]);
        let on_call = asked("On-call", "Which on-call?", &[("Business hours only", "No nights")]);
        assert_eq!(on_capture(&record(&[db, hosting, on_call]), ASK_REVIEW), None);
    }

    #[test]
    fn give_way_to_the_screen_when_no_tab_is_known_to_be_open() {
        let rows = plain(&["❯ 1. Postgres", "  2. SQLite"]);
        assert_eq!(recorded(&parsed(QUESTIONS), &rows, Some(&screen(Vec::new(), None))), None);
        assert_eq!(recorded(&parsed(QUESTIONS), &rows, None), None);
    }
}

mod multi_select {
    use super::*;

    #[test]
    fn reads_each_box_from_the_screen_and_leaves_it_out_of_the_label() {
        let rows = plain(&["❯ 1. [ ] Lint", "  2. [✔] Tests", "  3. [ ] Audit", "  4. Type something."]);
        let card = recorded(&parsed(MULTI_SELECT), &rows, None).expect("a recorded card");
        let expected = vec![
            ticked(1, "Lint", "clippy and fmt", false),
            ticked(2, "Tests", "The whole suite", true),
            ticked(3, "Audit", "Known advisories", false),
            option(4, "Type something.", None, false),
        ];
        assert_eq!((card.multi_select, card.options), (true, expected));
    }

    #[test]
    fn reads_the_box_of_an_extra_option_as_it_does_the_record_s() {
        let rows = plain(&["  1. [ ] Lint", "  2. [✔] Tests", "  3. [ ] Audit", "❯ 4. [✔] Type something."]);
        let card = recorded(&parsed(MULTI_SELECT), &rows, None).expect("a recorded card");
        let extra = CardOption { checked: Some(true), ..option(4, "Type something.", None, true) };
        assert_eq!(card.options.last(), Some(&extra));
    }

    #[test]
    fn leaves_the_box_of_an_extra_option_in_a_single_choice() {
        let rows = plain(&["❯ 1. Postgres", "  2. SQLite", "  3. [ ] Type something."]);
        let card = recorded(&parsed(QUESTION), &rows, None).expect("a recorded card");
        assert_eq!(card.options.last(), Some(&option(3, "[ ] Type something.", None, false)));
    }

    #[test]
    fn leaves_the_state_unknown_when_the_screen_draws_no_box() {
        let rows = plain(&["❯ 1. Lint", "  2. Tests", "  3. Audit"]);
        let card = recorded(&parsed(MULTI_SELECT), &rows, None).expect("a recorded card");
        let checked: Vec<Option<bool>> = card.options.iter().map(|option| option.checked).collect();
        assert_eq!((card.multi_select, checked), (true, vec![None, None, None]));
    }

    #[test]
    fn reads_no_box_in_a_single_choice() {
        let single = asked("Checks", "Which?", &[("[x] Lint", "clippy"), ("[ ] Tests", "suite")]);
        let rows = plain(&["❯ 1. [x] Lint", "  2. [ ] Tests"]);
        let card = recorded(&record(&[single]), &rows, None).expect("a recorded card");
        assert_eq!(card.options.iter().map(|option| option.checked).collect::<Vec<_>>(), [None, None]);
    }
}

mod gives_way_to_the_screen {
    use super::*;

    #[test]
    fn for_a_permission() {
        assert_eq!(on_capture(&parsed(ASKED_PERMISSION), PERMISSION), None);
    }

    #[test]
    fn when_no_menu_shows() {
        assert_eq!(on_capture(&record(&[colour()]), WORKING), None);
    }

    #[test]
    fn when_the_record_is_of_another_question() {
        assert_eq!(on_capture(&parsed(QUESTION), ASK_ONE), None);
    }

    #[test]
    fn when_an_option_of_the_record_is_not_on_the_screen() {
        let rows = plain(&["❯ 1. Postgres", "  3. SQLite"]);
        assert_eq!(recorded(&parsed(QUESTION), &rows, None), None);
    }

    #[test]
    fn when_the_record_has_no_options() {
        let bare = asked("Database", "Which?", &[]);
        assert_eq!(recorded(&record(&[bare]), &plain(&["❯ 1. Postgres", "  2. SQLite"]), None), None);
    }
}

mod helpers {
    use super::*;

    #[test]
    fn shows_no_question_past_the_last_one() {
        assert_eq!(shown(2, Some(&screen(Vec::new(), Some(2)))), None);
        assert_eq!(shown(2, Some(&screen(Vec::new(), Some(1)))), Some(1));
        assert_eq!(shown(1, Some(&screen(Vec::new(), Some(1)))), None);
    }

    #[test]
    fn takes_the_box_off_a_label() {
        assert_eq!(unboxed("[✔] Red"), "Red");
        assert_eq!(unboxed("[ ] Red"), "Red");
        assert_eq!(unboxed("Red"), "Red");
        assert_eq!(unboxed("[x]Red"), "[x]Red");
    }
}
