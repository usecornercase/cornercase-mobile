use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::cli::start::words;

#[cfg(test)]
pub(crate) mod fixtures;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum Range {
    Now,
    Yesterday,
    Week,
}

impl Range {
    fn word(self) -> &'static str {
        match self {
            Self::Now => "now",
            Self::Yesterday => "yesterday",
            Self::Week => "week",
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct RecapPlace {
    pub label: String,
    pub pull: bool,
    pub agent: Option<String>,
    pub conversation: Option<String>,
    #[cfg_attr(feature = "specta", specta(type = Option<u32>))]
    pub pane: Option<u64>,
    pub boot: Option<String>,
    pub url: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Recap {
    pub label: Option<String>,
    pub written_at: Option<String>,
    pub agent: Option<String>,
    pub text: Option<String>,
    pub places: BTreeMap<String, RecapPlace>,
    pub empty: Option<String>,
    pub error: Option<String>,
    pub outdated: bool,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Answer {
    label: Option<String>,
    written_at: Option<String>,
    agent: Option<String>,
    text: Option<String>,
    places: BTreeMap<String, Spot>,
    empty: Option<String>,
    error: Option<String>,
    outdated: bool,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Spot {
    kind: String,
    project: Option<Named>,
    workspace: Option<Named>,
    tab: Option<String>,
    agent: Option<String>,
    conversation: Option<String>,
    pane: Option<u64>,
    boot: Option<String>,
    number: Option<u64>,
    url: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct Named {
    label: String,
}

pub fn argv(range: Range, fresh: bool) -> Vec<String> {
    let mut argv = words(&["recap", range.word()]);
    if fresh {
        argv.push("--fresh".to_owned());
    }
    argv.push("--json".to_owned());
    argv
}

impl Answer {
    pub fn shown(self) -> Recap {
        Recap {
            label: self.label,
            written_at: self.written_at,
            agent: self.agent,
            text: self.text,
            places: self.places.into_iter().map(|(id, spot)| (id.clone(), spot.shown(&id))).collect(),
            empty: self.empty,
            error: self.error,
            outdated: self.outdated,
        }
    }
}

impl Spot {
    fn shown(self, id: &str) -> RecapPlace {
        RecapPlace {
            label: self.label(id),
            pull: self.pull(),
            agent: self.agent,
            conversation: self.conversation,
            pane: self.pane,
            boot: self.boot,
            url: self.url,
        }
    }

    fn pull(&self) -> bool {
        self.kind == "pull"
    }

    fn label(&self, id: &str) -> String {
        if let (true, Some(number)) = (self.pull(), self.number) {
            return format!("#{number}");
        }
        let name = self.name();
        if name.is_empty() { id.to_owned() } else { name }
    }

    fn name(&self) -> String {
        let mut parts: Vec<&str> = Vec::new();
        parts.extend(self.project.as_ref().map(|named| named.label.as_str()));
        parts.extend(self.workspace.as_ref().map(|named| named.label.as_str()));
        parts.extend(self.tab.as_deref());
        parts.join(" › ")
    }
}

#[cfg(test)]
mod tests;
