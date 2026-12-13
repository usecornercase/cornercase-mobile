use super::super::data::{self, Planned};
use super::super::dispatch::{Answer, number, valued};
use super::super::world::World;
use super::due::{self, Phone};
use super::{MINUTE, Queued, seconds};

const LABEL: usize = 40;
const WHY: &str = "needs 4 GB · this computer 4.1 GB";
const NO_PROMPT: &str = "error: queue add needs --prompt or --issue";

pub(super) fn answer(world: &mut World, argv: &[String]) -> Answer {
    let Some(prompt) = equals(argv, "--prompt") else {
        return Answer::failed(NO_PROMPT.to_owned());
    };
    let now = seconds(world.now());
    let placed = project(world, argv);
    let Some((project, (at, timing))) = placed.zip(timed(world, argv, now)) else {
        return Answer::unknown(argv);
    };
    let id = world.queued.iter().map(|queued| queued.entry.id).max().unwrap_or_default() + 1;
    let entry = Planned {
        id,
        label: prompt.lines().next().unwrap_or_default().chars().take(LABEL).collect(),
        project,
        agent: equals(argv, "--agent").unwrap_or_default().to_owned(),
        flow: equals(argv, "--flow").map(str::to_owned),
        state: "pending".to_owned(),
        ..timing
    };
    world.queued.push(Queued::planned(entry, at));
    world.revised();
    Answer::printed(id.to_string())
}

fn equals<'a>(argv: &'a [String], flag: &str) -> Option<&'a str> {
    argv.iter().find_map(|word| word.strip_prefix(flag)?.strip_prefix('='))
}

fn project(world: &World, argv: &[String]) -> Option<String> {
    let mut projects = world.session.projects.iter();
    let found = if let Some(workspace) = number::<u64>(argv, "--workspace") {
        projects.find(|project| project.workspaces.iter().any(|open| open.id == workspace))
    } else {
        let id: u64 = number(argv, "--project")?;
        projects.find(|project| project.id == id)
    };
    found?.path.clone()
}

fn timed(world: &World, argv: &[String], now: i64) -> Option<(i64, Planned)> {
    if let Some(at) = equals(argv, "--at") {
        return Some((now + delay(at)?, Planned::default()));
    }
    if let Some(every) = equals(argv, "--every") {
        let phone = Phone { now, offset: world.offset };
        let next = due::parsed(every).map_or_else(|| Some(now + span(every)?), |repeat| Some(repeat.next(&phone)))?;
        return Some((next, Planned { repeat: Some(every.to_owned()), ..Planned::default() }));
    }
    (valued(argv, "--when") == Some("free")).then(|| (now, waiting(world)))
}

fn waiting(world: &World) -> Planned {
    let waiting = world.queued.iter().filter(|queued| queued.entry.position.is_some()).count();
    Planned {
        wait: Some("free".to_owned()),
        position: u32::try_from(waiting + 1).ok(),
        why: Some(WHY.to_owned()),
        ..Planned::default()
    }
}

fn delay(at: &str) -> Option<i64> {
    match at {
        "claude reset" => reset(),
        _ => span(at.strip_prefix("in ")?),
    }
}

fn reset() -> Option<i64> {
    let own = data::usage().into_iter().find(|sampled| sampled.agent == "claude" && sampled.account.is_none())?;
    let session = own.limits.into_iter().find(|limit| limit.label == "session (5h)")?;
    Some(i64::try_from(session.resets_in_minutes).ok()? * MINUTE)
}

fn span(text: &str) -> Option<i64> {
    let unit = match text.chars().last()? {
        'm' => MINUTE,
        'h' => 60 * MINUTE,
        'd' => 24 * 60 * MINUTE,
        'w' => 7 * 24 * 60 * MINUTE,
        _ => return None,
    };
    let count: i64 = text[..text.len() - 1].parse().ok()?;
    (count > 0).then_some(count * unit)
}
