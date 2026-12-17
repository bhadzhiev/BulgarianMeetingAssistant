"""Two tasks are the same work: one stays, with everything that both of them know (2026-12-17).

The person chooses between two different values. A value that only one task has is kept. Four things are never a separate
choice, because they follow another one:
- the status and who accepted the result follow the chosen state. Who or what the task waits for is a choice only when
  both tasks wait for somebody else; otherwise it follows the state too;
- the people who share the work stay with the owner that the person chose. An owner who is only a name cannot share a
  task, so the others leave it then, and the person confirms that (leaving);
- the tasks that it waits for are combined, and the tasks that waited for the other one wait for this one.
"""
from __future__ import annotations

import copy

CHOICES = ('text', 'owner', 'start_date', 'due_date', 'deadline', 'follow_up_date', 'workflow_state', 'waiting_on', 'priority', 'milestone_id',
           'details', 'completion_criteria')
# Kept from the task that has it; when both do, the task that stays wins and the history has the other value.
FILLED = ('requester_person_id', 'assigned_by_person_id', 'follower_person_id', 'destination_repository', 'email_draft')
DEFAULTS = dict(priority='normal', workflow_state='todo')
HOLDS = ('waiting', 'blocked')


def _empty(value) -> bool:
    return value in (None, '', [])


def _value(task, field):
    if field == 'waiting_on':
        return task.get('waiting_on_person_id') or task.get('waiting_on')
    return task.get(field) or DEFAULTS.get(field)


def _chosen(item, into, resolution, field) -> bool:
    """True when the value of the task that leaves is kept."""
    choice = resolution.get(field)
    return choice == 'source' or choice is None and _empty(_value(into, field)) and not _empty(_value(item, field))


def conflicts(item: dict, into: dict) -> list[dict]:
    """The fields where the person chooses. Two dates that cannot stand together are a choice too, also when one is empty."""
    found = [f for f in CHOICES if _value(item, f) != _value(into, f) and not _empty(_value(item, f)) and not _empty(_value(into, f))]
    start, due = (_value(into, f) or _value(item, f) for f in ('start_date', 'due_date'))
    if start and due and start > due:
        found += [f for f in ('start_date', 'due_date') if f not in found and _value(item, f) != _value(into, f)]
    return [dict(field=f, source=_value(item, f), target=_value(into, f)) for f in sorted(found, key=CHOICES.index)]


def _owner(item, into, resolution):
    side, other = (item, into) if _chosen(item, into, resolution, 'owner') else (into, item)
    owner, person = side.get('owner'), side.get('owner_person_id')
    if owner and not person and (other.get('owner') or '').casefold() == owner.casefold():
        person = other.get('owner_person_id')
    return owner, person, [p for task in (side, other) for p in (task.get('assignee_person_ids') or []) if p != task.get('owner_person_id')]


def leaving(item, into, resolution) -> list[str]:
    """The people who shared one of the tasks and cannot share the merged one."""
    owner, person, others = _owner(item, into, resolution)
    return [] if person else list(dict.fromkeys(others))


def _people(item, into, resolution) -> dict:
    owner, person, others = _owner(item, into, resolution)
    if not person:
        return dict(owner=owner, owner_person_id=None, assignee_person_ids=[])
    return dict(owner=owner, owner_person_id=person, assignee_person_ids=list(dict.fromkeys([person, *others])))


def _state(item, into, resolution) -> dict:
    side, other = (item, into) if _chosen(item, into, resolution, 'workflow_state') else (into, item)
    state = _value(side, 'workflow_state')
    if resolution.get('waiting_on'):
        side, other = (item, into) if resolution['waiting_on'] == 'source' else (into, item)
    waits = next((t for t in (side, other) if t.get('waiting_on') or t.get('waiting_on_person_id')), {}) if state in HOLDS else {}
    accepted = next((t['reviewed_by_person_id'] for t in (item, into) if state == 'done' if t.get('reviewed_by_person_id') and _value(t, 'workflow_state') == 'done'), None)
    return dict(workflow_state=state, status='done' if state == 'done' else 'open', waiting_on=waits.get('waiting_on'),
                waiting_on_person_id=waits.get('waiting_on_person_id'), reviewed_by_person_id=accepted if state == 'done' else None)


def merged(item: dict, into: dict, resolution: dict) -> dict:
    """The fields of the task that stays. Reads both tasks and changes none."""
    result = {f: copy.deepcopy((item if _chosen(item, into, resolution, f) else into).get(f)) for f in CHOICES if f not in ('owner', 'workflow_state', 'waiting_on')}
    result.update(_people(item, into, resolution), **_state(item, into, resolution))
    for field in FILLED:
        if _empty(into.get(field)) and not _empty(item.get(field)):
            result[field] = copy.deepcopy(item[field])
    # Visible, accepted work stays visible and accepted, whichever of the two tasks stays.
    result['acceptance_state'] = 'accepted' if 'accepted' in (item.get('acceptance_state'), into.get('acceptance_state')) else into.get('acceptance_state')
    result['dismissed'] = bool(item.get('dismissed') and into.get('dismissed'))
    snoozed = (item.get('snoozed_until'), into.get('snoozed_until'))
    result['snoozed_until'] = min(snoozed) if all(snoozed) else None
    # A repeated request to create the task that leaves must find the one that stays.
    requests = {**(into.get('merged_requests') or {}), **(item.get('merged_requests') or {})}
    if item.get('creation_request'):
        requests[item['creation_request']] = copy.deepcopy(item.get('creation_payload'))
    if requests:
        result['merged_requests'] = requests
    result['depends_on'] = [k for k in dict.fromkeys([*(into.get('depends_on') or []), *(item.get('depends_on') or [])]) if k not in (item['id'], into['id'])]
    return result


def redirect(tasks, gone: str, kept: str) -> list[tuple[dict, list]]:
    """The tasks that waited for the one that leaves now wait for the one that stays. Returns each with its old list."""
    changed = []
    for task in tasks:
        before = task.get('depends_on') or []
        if gone in before and task['id'] not in (gone, kept):
            task['depends_on'] = list(dict.fromkeys(kept if key == gone else key for key in before))
            changed.append((task, list(before)))
    return changed
