use std::mem;

use super::{AccountUsage, Linked, MachineUsage, Row, Usage};

struct Placed {
    shelf: usize,
    identity: Option<String>,
    account: AccountUsage,
}

pub(super) fn shown(agents: Vec<Row>, machines: Vec<Linked>) -> Usage {
    let mut placed = Vec::new();
    place(&mut placed, 0, "", agents);
    let mut heads = Vec::with_capacity(machines.len());
    for (index, linked) in machines.into_iter().enumerate() {
        heads.push(linked.head());
        place(&mut placed, index + 1, &linked.name, linked.agents);
    }
    shelve(placed, heads)
}

fn place(placed: &mut Vec<Placed>, shelf: usize, name: &str, rows: Vec<Row>) {
    for row in rows {
        match placed.iter_mut().find(|other| joins(other, shelf, name, row.identity.as_deref())) {
            Some(other) => join(other, name, row),
            None => placed.push(Placed { shelf, identity: row.identity.clone(), account: row.into() }),
        }
    }
}

fn joins(placed: &Placed, shelf: usize, name: &str, identity: Option<&str>) -> bool {
    identity.is_some()
        && placed.shelf != shelf
        && placed.identity.as_deref() == identity
        && !placed.account.also_on.iter().any(|on| on == name)
}

fn join(placed: &mut Placed, name: &str, row: Row) {
    placed.account.also_on.push(name.to_owned());
    if row.read_at > placed.account.read_at {
        let older = mem::replace(&mut placed.account, row.into());
        placed.account.account = older.account;
        placed.account.label = older.label;
        placed.account.active = older.active;
        placed.account.also_on = older.also_on;
    }
}

fn shelve(placed: Vec<Placed>, mut machines: Vec<MachineUsage>) -> Usage {
    let mut accounts = Vec::new();
    for Placed { shelf, account, .. } in placed {
        match shelf.checked_sub(1).and_then(|index| machines.get_mut(index)) {
            Some(machine) => machine.accounts.push(account),
            None => accounts.push(account),
        }
    }
    Usage { accounts, machines }
}
