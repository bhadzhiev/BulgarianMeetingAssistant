"""Projects (for example "DevOps" or "Client X") and series of recurring meetings.

A series belongs to one project, or to the team (2026-12-16): a team series has project_id None, because the people of
a daily work in several projects. Its meetings keep the project they have, so the projects of their tasks do not change.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path
import re
import secrets
import threading
import uuid

from .safe_json import SafeJSON

COLOR = re.compile(r'#[0-9a-fA-F]{6}')
# Project lifecycle (2026-12-16): where the project is, separate from its health (computed) and from the archive (what
# the lists show). Active is the default and is not stored. Completed and cancelled projects keep every task as it is.
LIFECYCLE = ('planning', 'active', 'on_hold', 'completed', 'cancelled')
NAMES_LIMIT = 20
DAY = re.compile(r'\d{4}-\d{2}-\d{2}')
# Which stages take new work (2026-12-20): only Planning and Active take new tasks, conversations, milestones and risks.
# On hold also takes new meetings, because a meeting can be about resuming the project. Every stage keeps its history,
# and the archive takes nothing new. Only a new association is checked: an existing one stays as it is.
NEW_WORK = ('planning', 'active')
NEW_MEETINGS = ('planning', 'active', 'on_hold')
STAGE_NAMES = dict(planning='Planning', active='Active', on_hold='On hold', completed='Completed', cancelled='Cancelled')
# The stage changes of the project ⋯ menu (2026-12-20): Start, Put on hold, Resume, Complete, Cancel and Reopen. Reopen
# and Resume make the project Active. An archived project is restored first; the archive keeps the stage.
STAGE_ACTIONS = dict(planning=('active', 'on_hold', 'cancelled'), active=('on_hold', 'completed', 'cancelled'),
                     on_hold=('active', 'completed', 'cancelled'), completed=('active',), cancelled=('active',))


def stage(project: dict) -> str:
    return project.get('lifecycle') or 'active'


def accepts_work(project) -> bool:
    return bool(project) and not project.get('archived') and stage(project) in NEW_WORK


def accepts_meetings(project) -> bool:
    return bool(project) and not project.get('archived') and stage(project) in NEW_MEETINGS


def accepts_correction(project, day) -> bool:
    """A meeting of this day can still go into the project: a historical correction (2026-12-20).

    A Completed or Cancelled project takes a meeting of its completion day or earlier. Without a recorded day, nothing.
    """
    if accepts_meetings(project):
        return True
    return (bool(project) and not project.get('archived') and stage(project) in ('completed', 'cancelled')
            and isinstance(day, str) and isinstance(project.get('lifecycle_at'), str) and DAY.fullmatch(project['lifecycle_at'])
            and day[:10] <= project['lifecycle_at'])


def refusal(project: dict, what: str) -> str:
    if project.get('archived'):
        return f'{project["name"]} is archived. Restore it before you add {what}.'
    if stage(project) == 'on_hold':
        return f'{project["name"]} is On hold. Make it active before you add {what}.'
    return f'{project["name"]} is {STAGE_NAMES[stage(project)]}. Reopen it before you add {what}.'


def _name(value) -> str:
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > 80 or any(ord(c) < 32 for c in value):
        raise ValueError('A name must be one line of 1 to 80 characters')
    return ' '.join(value.split())


def _color(value) -> str | None:
    """Normalize a project color: '#rrggbb', lowercase. None means no color."""
    if value is None:
        return None
    if not isinstance(value, str) or not COLOR.fullmatch(value.strip()):
        raise ValueError('A project color must be a hex value like #5b8def')
    return value.strip().lower()


GOAL_LIMIT = 500
# The project profile (2026-12-20): a description, a short code and named links. They stay local: no AI request reads them.
DESCRIPTION_LIMIT = 2000
SHORT_CODE = re.compile(r'[A-Za-z0-9][A-Za-z0-9-]{1,15}')
LINK_CATEGORIES = ('documentation', 'production', 'development', 'testing', 'monitoring', 'infrastructure', 'api', 'design', 'vendor', 'other')
LINKS_LIMIT = 30
# Delivery or Ongoing (2026-12-20): Delivery is the default and is not stored; Ongoing is the person's explicit choice.
PROJECT_KINDS = ('delivery', 'ongoing')


def _description(value) -> str | None:
    """The context and scope of a project: free text with newlines; empty or None means none."""
    if value is None:
        return None
    if not isinstance(value, str) or len(value.strip()) > DESCRIPTION_LIMIT or any(ord(c) < 32 and c not in '\n\t' for c in value):
        raise ValueError(f'A project description must be text of at most {DESCRIPTION_LIMIT} characters')
    return value.strip() or None


def _short_code(value) -> str | None:
    """A compact reference such as SAP-PRINT: 2 to 16 letters, digits or hyphens. Empty or None means none."""
    if value is None or isinstance(value, str) and not value.strip():
        return None
    if not isinstance(value, str) or not SHORT_CODE.fullmatch(value.strip()):
        raise ValueError('A short code has 2 to 16 letters, digits or hyphens, for example SAP-PRINT')
    return value.strip()


def _link_url(value) -> str:
    """An https address without a user name or password in it: a link must never carry credentials."""
    from urllib.parse import urlsplit
    if not isinstance(value, str) or len(value.strip()) > 2000 or any(ord(c) <= 32 for c in value.strip()):
        raise ValueError('Enter a link as an https address')
    try:
        parts = urlsplit(value.strip())
        parts.port
    except ValueError:
        raise ValueError('Enter a link as an https address') from None
    if parts.scheme != 'https' or not parts.hostname:
        raise ValueError('Enter a link as an https address')
    if parts.username is not None or parts.password is not None or '@' in parts.netloc:
        raise ValueError('A link cannot contain a user name or password')
    return value.strip()


def _links(value) -> list[dict]:
    """Named links of a project: a title, an https address, a category and an optional description."""
    if not isinstance(value, list) or len(value) > LINKS_LIMIT:
        raise ValueError(f'A project can have at most {LINKS_LIMIT} links')
    result = []
    for row in value:
        if not isinstance(row, dict) or set(row) - {'title', 'url', 'category', 'description'}:
            raise ValueError('Invalid project link')
        title = row.get('title')
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 80 or any(ord(c) < 32 for c in title):
            raise ValueError('A link needs a title of 1 to 80 characters')
        category = row.get('category') or 'other'
        if category not in LINK_CATEGORIES:
            raise ValueError('Choose a link category')
        note = row.get('description') or ''
        if not isinstance(note, str) or len(note.strip()) > 200 or any(ord(c) < 32 for c in note):
            raise ValueError('A link description has at most 200 characters')
        link = dict(title=' '.join(title.split()), url=_link_url(row.get('url')), category=category)
        if note.strip():
            link['description'] = note.strip()
        result.append(link)
    return result


def _details(owner, start, target):
    """The owner and the dates of a project (2026-12-15). Each one is optional; the start is not after the target."""
    from .milestones import _date
    if owner is not None and not (isinstance(owner, str) and re.fullmatch(r'[a-f0-9]{12}', owner)):
        raise ValueError('Choose a person as the project owner')
    start, target = _date(start), _date(target)
    if start and target and start > target:
        raise ValueError('The start date is after the target date')
    return owner, start, target


def _goal(value) -> str | None:
    """The goal of a project: free text (newlines allowed), empty or None means no goal (2026-11-13)."""
    if value is None:
        return None
    if not isinstance(value, str) or len(value.strip()) > GOAL_LIMIT or any(ord(c) < 32 and c not in '\n\t' for c in value):
        raise ValueError('A project goal must be text of at most 500 characters')
    return value.strip() or None


def _other_names(value) -> list[str]:
    """What people also call the project in speech (2026-12-17). Code uses them to suggest the project of a daily topic."""
    if not isinstance(value, list) or len(value) > NAMES_LIMIT:
        raise ValueError(f'A project can have at most {NAMES_LIMIT} other names')
    return list({name.casefold(): name for name in map(_name, value)}.values())


class Projects(SafeJSON):
    _data_attribute = 'data'
    def __init__(self, path: Path):
        self.lock = threading.RLock()
        self.data = self._load_file(path, 'Projects and series', dict(projects=[],series=[]), self._valid_library)

    def _valid_library(self, data):
        from .github_source import repo_name
        from .meeting_types import CUSTOM_ID,TYPES
        if not isinstance(data,dict) or not isinstance(data.get('projects'),list) or not isinstance(data.get('series'),list):raise ValueError('Invalid projects library')
        for kind in ('projects','series'):
            ids=set()
            for entry in data[kind]:
                if not isinstance(entry,dict) or not isinstance(entry.get('id'),str) or not entry['id'] or entry['id'] in ids:raise ValueError('Invalid project or series ID')
                ids.add(entry['id']);_name(entry.get('name'))
                if kind=='projects' and 'repositories' in entry:
                    if not isinstance(entry['repositories'],list) or len(entry['repositories'])>30:raise ValueError('Invalid project repositories')
                    for repository in entry['repositories']:repo_name(repository)
                if kind=='projects' and 'color' in entry:
                    try:_color(entry['color'])
                    except ValueError:raise ValueError('Invalid project color')
                if kind=='projects' and 'archived' in entry and type(entry['archived']) is not bool:
                    raise ValueError('Invalid project archive state')
                if kind=='projects' and ('lifecycle' in entry and entry['lifecycle'] not in LIFECYCLE[:1]+LIFECYCLE[2:]
                                         or 'lifecycle_at' in entry and not (isinstance(entry['lifecycle_at'],str) and DAY.fullmatch(entry['lifecycle_at']))):
                    raise ValueError('Invalid project lifecycle')
                if kind=='projects' and 'other_names' in entry:_other_names(entry['other_names'])
                if kind=='projects' and 'lifecycle_known' in entry and not (isinstance(entry['lifecycle_known'],list) and all(isinstance(k,str) for k in entry['lifecycle_known'])):
                    raise ValueError('Invalid project lifecycle')
                if kind=='projects' and 'lifecycle_reopened' in entry and not (isinstance(entry['lifecycle_reopened'],dict) and all(type(n) is int and n>=0 for n in entry['lifecycle_reopened'].values())):
                    raise ValueError('Invalid project lifecycle')
                if kind=='projects' and 'goal' in entry:
                    try:_goal(entry['goal'])
                    except ValueError:raise ValueError('Invalid project goal')
                if kind=='projects' and 'milestones' in entry:
                    from .milestones import validate
                    validate(entry['milestones'])
                if kind=='projects' and 'risks' in entry:
                    from .project_health import validate as valid_risks
                    valid_risks(entry['risks'])
                if kind=='projects' and 'kind' in entry and entry['kind']!='ongoing':raise ValueError('Invalid project type')
                if kind=='projects' and 'description' in entry and _description(entry['description']) is None:raise ValueError('Invalid project description')
                if kind=='projects' and 'short_code' in entry and _short_code(entry['short_code']) is None:raise ValueError('Invalid project short code')
                if kind=='projects' and 'links' in entry and _links(entry['links'])!=entry['links']:raise ValueError('Invalid project links')
                if kind=='projects' and any(k in entry for k in ('owner_person_id','start_date','target_date')):
                    try:_details(entry.get('owner_person_id'),entry.get('start_date'),entry.get('target_date'))
                    except ValueError:raise ValueError('Invalid project owner or dates')
                if kind=='series':
                    if 'daily_agenda' in entry:
                        from .daily import validate_agenda
                        validate_agenda(entry['daily_agenda'])
                    if 'project_id' not in entry or entry['project_id'] is not None and entry['project_id'] not in {p['id'] for p in data['projects']}:raise ValueError('Series has no project')
                    type_id=entry.get('type')
                    # Unknown legacy type names fall back to General on read/merge.
                    if type_id is not None and (not isinstance(type_id,str) or len(type_id)>128):raise ValueError('Invalid series type')
        codes=[p['short_code'].casefold() for p in data['projects'] if p.get('short_code')]
        if len(codes)!=len(set(codes)):raise ValueError('Two projects have the same short code')
        return data

    def save(self) -> None:
        try:
            self._write_file(self.data)
        except Exception:
            # The methods change the data in place. A change that is not saved leaves the memory too, or the next save
            # would write it (2026-12-17). The last saved bytes are in memory, so this needs no disk.
            try:
                self.data = self._decode(self._original) if self._original is not None else copy.deepcopy(self._default)
            except (ValueError, TypeError, KeyError, AttributeError, RecursionError):
                self.data = copy.deepcopy(self._default)  # a damaged file: the memory was empty from the start
            raise

    def get(self, kind: str, entry_id):
        return next((entry for entry in self.data[kind] if entry['id'] == entry_id), None)

    def ensure_project(self, spec) -> str | None:
        """None, {"id": ...} for an existing project, or {"name": ...} for an existing or new one."""
        if spec is None:
            return None
        self.guard_write()
        if not isinstance(spec, dict):
            raise ValueError('Invalid project')
        if 'id' in spec:
            if not self.get('projects', spec['id']):
                raise ValueError('This project no longer exists. Reload and try again.')
            return spec['id']
        name = _name(spec.get('name'))
        found = next((p for p in self.data['projects'] if p['name'].casefold() == name.casefold()), None)
        if found:
            return found['id']
        project = dict(id=uuid.uuid4().hex[:12], name=name)
        color = _color(spec.get('color'))
        if color:
            project['color'] = color
        goal = _goal(spec.get('goal'))
        if goal:
            project['goal'] = goal
        self.data['projects'].append(project)
        return project['id']

    def require_work(self, ids, before=(), what='new work') -> None:
        """Refuse a project that is new among ids and takes no new work. The projects in before stay as they are."""
        for key in ids or []:
            project = self.get('projects', key)
            if key not in before and project and not accepts_work(project):
                raise ValueError(refusal(project, what))

    def require_unarchived(self, project_id) -> None:
        """Refuse a change to the settings of an archived project; restore it first."""
        project = self.get('projects', project_id)
        if project and project.get('archived'):
            raise ValueError(f'{project["name"]} is archived. Restore it before you change it.')

    def require_meeting(self, project_id, day=None, before=None) -> None:
        """Refuse a project that takes no new meeting. With day, a historical correction may pass; before stays."""
        project = self.get('projects', project_id) if project_id else None
        if not project or project_id == before:
            return
        if not (accepts_correction(project, day) if day is not None else accepts_meetings(project)):
            raise ValueError(refusal(project, 'a new meeting' if day is None else 'a meeting after its end'))

    def ensure_series(self, spec, project_id) -> str | None:
        if spec is None:
            return None
        self.guard_write()
        if not isinstance(spec, dict):
            raise ValueError('Invalid series')
        if 'id' in spec:
            series = self.get('series', spec['id'])
            if not series or series['project_id'] not in (None, project_id):
                raise ValueError('This series does not belong to the project')
            return spec['id']
        name = _name(spec.get('name'))
        found = next((s for s in self.data['series'] if s['project_id'] == project_id and s['name'].casefold() == name.casefold()), None)
        if found:
            return found['id']
        series = dict(id=uuid.uuid4().hex[:12], name=name, project_id=project_id)
        self.data['series'].append(series)
        return series['id']

    def _same_name(self, kind: str, name: str, project_id=None):
        """The entry with this name, ignoring case. Series names are unique inside one project, and among the team series."""
        return next((e for e in self.data[kind] if e['name'].casefold() == name.casefold()
                     and (kind == 'projects' or e['project_id'] == project_id)), None)

    def rename(self, kind: str, entry_id, name) -> None:
        self.guard_write()
        entry = self.get(kind, entry_id)
        if not entry:
            raise ValueError('This entry no longer exists. Reload and try again.')
        name = _name(name)
        other = self._same_name(kind, name, entry.get('project_id'))
        if other and other['id'] != entry_id:
            raise ValueError(('A project' if kind == 'projects' else 'A team series' if entry['project_id'] is None else 'A series in this project') + ' already has this name')
        entry['name'] = name

    def set_series_type(self, series_id, kind) -> None:
        """The default meeting type of a series. New meetings of the series start with it. The caller checks the type."""
        self.guard_write()
        series = self.get('series', series_id)
        if not series:
            raise ValueError('This series no longer exists. Reload and try again.')
        series['type'] = kind

    def is_team_series(self, series_id) -> bool:
        series = self.get('series', series_id)
        return bool(series) and series['project_id'] is None

    def set_team_series(self, series_id) -> None:
        """Make a project series a team series. Its meetings, type and agenda stay."""
        self.guard_write()
        series = self.get('series', series_id)
        if not series:
            raise ValueError('This series no longer exists. Reload and try again.')
        other = self._same_name('series', series['name'])
        if other and other['id'] != series_id:
            raise ValueError('A team series already has this name')
        series['project_id'] = None

    def set_goal(self, project_id, goal) -> None:
        """The goal of a project: what the project exists to deliver. Empty or None clears it."""
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        goal = _goal(goal)
        if goal:
            project['goal'] = goal
        else:
            project.pop('goal', None)

    def set_details(self, project_id, owner, start, target) -> None:
        """The owner and the start and target dates of a project. None clears each one."""
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        for name, value in zip(('owner_person_id', 'start_date', 'target_date'), _details(owner, start, target)):
            if value:
                project[name] = value
            else:
                project.pop(name, None)

    def set_profile_text(self, project_id, description, short_code, links) -> None:
        """The description, the short code and the named links of a project (2026-12-20). None leaves one as it is."""
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        changes = {}
        if description is not None:
            changes['description'] = _description(description)
        if short_code is not None:
            code = _short_code(short_code)
            other = next((p for p in self.data['projects'] if p['id'] != project_id and code and (p.get('short_code') or '').casefold() == code.casefold()), None)
            if other:
                raise ValueError(f'{other["name"]} already has the short code {other["short_code"]}')
            changes['short_code'] = code
        if links is not None:
            changes['links'] = _links(links) or None
        for name, value in changes.items():
            if value:
                project[name] = value
            else:
                project.pop(name, None)

    def set_kind(self, project_id, value) -> None:
        """Delivery (the default, not stored) or Ongoing. A change keeps every other field."""
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        if value not in PROJECT_KINDS:
            raise ValueError('Choose Delivery or Ongoing')
        if value == 'ongoing':
            project['kind'] = 'ongoing'
        else:
            project.pop('kind', None)

    def set_color(self, project_id, color) -> None:
        """The color of a project, shown next to its name. Empty or None clears it."""
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        color = _color(color)
        if color:
            project['color'] = color
        else:
            project.pop('color', None)

    def series_type(self, series_id) -> str:
        from .meeting_types import CUSTOM_ID, DEFAULT, TYPES
        kind = (self.get('series', series_id) or {}).get('type')
        return kind if kind in TYPES or isinstance(kind, str) and CUSTOM_ID.fullmatch(kind) else DEFAULT

    def set_repositories(self, project_id, repositories) -> list[str]:
        """The GitHub repositories of a project. One repository can belong to several projects."""
        from .github_source import normalize_repo
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        if not isinstance(repositories, list) or len(repositories) > 30:
            raise ValueError('A project has at most 30 repositories')
        result = []
        for value in repositories:
            name = normalize_repo(value)
            if name.casefold() not in {r.casefold() for r in result}:
                result.append(name)
        project['repositories'] = result
        return result

    def change_risk(self, project_id, action, body) -> str:
        from .project_health import change
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        return change(project, action, body)

    def change_milestone(self, project_id, action, body) -> str:
        from .milestones import change
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        return change(project, action, body)

    def milestone(self, milestone_id):
        """The project and the milestone with this ID, or (None, None)."""
        for project in self.data['projects']:
            for row in project.get('milestones') or []:
                if row['id'] == milestone_id:
                    return project, row
        return None, None

    def set_other_names(self, project_id, names) -> None:
        self.guard_write()
        project = self.get('projects', project_id)
        if not project:
            raise ValueError('This project no longer exists. Reload and try again.')
        names = [n for n in _other_names(names) if n.casefold() != project['name'].casefold()]
        if names:
            project['other_names'] = names
        else:
            project.pop('other_names', None)

    @staticmethod
    def _work_seen(entry, known) -> None:
        """The open tasks that the person left in a completed project; any other open task offers Active again (2026-12-17).

        IDs and not times: a task made from an older meeting has the date of that meeting."""
        if entry.get('lifecycle') == 'completed':
            entry['lifecycle_known'] = sorted(known)
            entry['lifecycle_reopened'] = dict(known)
        else:
            entry.pop('lifecycle_known', None)
            entry.pop('lifecycle_reopened', None)

    def keep_completed(self, project_id, known) -> None:
        self.guard_write()
        entry = self.get('projects', project_id)
        if not entry or entry.get('lifecycle') != 'completed':
            raise ValueError('This project is not completed. Reload and try again.')
        self._work_seen(entry, known)

    def set_lifecycle(self, project_id: str, value, day: str, known: dict = {}) -> None:
        """Planning, active, on hold, completed or cancelled. The day records when the stage began."""
        self.guard_write()
        entry = self.get('projects', project_id)
        if entry is None:
            raise ValueError('This project no longer exists. Reload and try again.')
        if value not in LIFECYCLE:
            raise ValueError('Choose a project stage')
        if value == (entry.get('lifecycle') or 'active'):
            return
        if value == 'active':
            entry.pop('lifecycle', None)
        else:
            entry['lifecycle'] = value
        entry['lifecycle_at'] = day
        self._work_seen(entry, known)

    def set_archived(self, project_id: str, archived: bool) -> None:
        self.guard_write()
        entry = self.get('projects', project_id)
        if entry is None:
            raise ValueError('This project no longer exists. Reload and try again.')
        entry['archived'] = archived

    def delete(self, kind: str, entry_id) -> set[str]:
        """Remove a project with its series, or one series. Returns the removed series IDs."""
        self.guard_write()
        if not self.get(kind, entry_id):
            raise ValueError('This entry no longer exists. Reload and try again.')
        if kind == 'projects':
            removed = {s['id'] for s in self.data['series'] if s['project_id'] == entry_id}
            self.data['projects'] = [p for p in self.data['projects'] if p['id'] != entry_id]
        else:
            removed = {entry_id}
        self.data['series'] = [s for s in self.data['series'] if s['id'] not in removed]
        return removed

    def adopt_milestone(self, archived: dict, milestone_id, mapping):
        """The milestone of a restored task in this library, or None when the archive does not have it either.

        merge() joins a project by its name and keeps the local entry, so its archived milestones are not here yet
        (2026-12-17). One with the same name is the same milestone; another one is added. Only milestones of restored
        tasks come back, so a milestone that the person deleted does not return by itself."""
        for entry in archived.get('projects') or []:
            row = next((m for m in entry.get('milestones') or [] if m['id'] == milestone_id), None)
            project = self.get('projects', mapping.get(entry['id'], entry['id'])) if row else None
            if not project:
                continue
            rows = project.setdefault('milestones', [])
            same = next((m for m in rows if m['id'] == milestone_id or m['name'].casefold() == row['name'].casefold()), None)
            if same:
                return same['id']
            from .milestones import MAX_MILESTONES
            if len(rows) >= MAX_MILESTONES:
                return None
            self.guard_write()
            added = dict(row, id=secrets.token_hex(6)) if self.milestone(milestone_id)[1] else dict(row)
            rows.append(added)
            return added['id']
        return milestone_id if self.milestone(milestone_id)[1] else None

    def merge(self, other: dict) -> dict:
        """Add the projects and series of an archive. Returns {kind: {archived ID: ID in this library}}.

        An archived entry with the name of a local entry joins the local entry. An archived entry
        whose ID is used locally for a different name gets a new ID, so its meetings keep their group.
        """
        from .meeting_types import CUSTOM_ID, TYPES
        self.guard_write()
        other=self._valid_library(other)
        mapping = dict(projects={}, series={})
        for kind in ('projects', 'series'):
            entries = other.get(kind, [])
            for entry in entries if isinstance(entries, list) else []:
                if not isinstance(entry, dict) or not isinstance(entry.get('id'), str):
                    continue
                try:
                    name = _name(entry.get('name'))
                except ValueError:
                    continue
                project_id = None
                if kind == 'series':
                    project_id = mapping['projects'].get(entry['project_id'], entry['project_id'])
                    if project_id is not None and not self.get('projects', project_id):
                        continue
                same = self._same_name(kind, name, project_id)
                if same:
                    mapping[kind][entry['id']] = same['id']
                    continue
                new_id = entry['id'] if not self.get(kind, entry['id']) else uuid.uuid4().hex[:12]
                added = dict(id=new_id, name=name, **({'project_id': project_id} if kind == 'series' else {}))
                if kind == 'projects' and entry.get('archived'):
                    added['archived'] = True
                if kind == 'projects' and entry.get('lifecycle') in LIFECYCLE and entry['lifecycle'] != 'active':
                    added['lifecycle'] = entry['lifecycle']
                    if isinstance(entry.get('lifecycle_at'), str) and DAY.fullmatch(entry['lifecycle_at']):
                        added['lifecycle_at'] = entry['lifecycle_at']
                    if 'lifecycle_known' in entry:
                        added['lifecycle_known'] = list(entry['lifecycle_known'])
                    if 'lifecycle_reopened' in entry:
                        added['lifecycle_reopened'] = dict(entry['lifecycle_reopened'])
                if kind == 'projects' and entry.get('other_names'):
                    added['other_names'] = _other_names(entry['other_names'])
                if kind == 'projects' and isinstance(entry.get('repositories'), list):
                    from .github_source import REPO
                    added['repositories'] = [r for r in entry['repositories'] if isinstance(r, str) and REPO.fullmatch(r)][:30]
                if kind == 'projects' and isinstance(entry.get('color'), str) and COLOR.fullmatch(entry['color'].strip()):
                    added['color'] = entry['color'].strip().lower()
                if kind == 'projects' and isinstance(entry.get('goal'), str):
                    try:
                        goal = _goal(entry['goal'])
                    except ValueError:
                        goal = None
                    if goal:
                        added['goal'] = goal
                if kind == 'projects':
                    try:
                        details = _details(entry.get('owner_person_id'), entry.get('start_date'), entry.get('target_date'))
                    except ValueError:
                        details = (None, None, None)
                    added.update({k: v for k, v in zip(('owner_person_id', 'start_date', 'target_date'), details) if v})
                if kind == 'projects' and entry.get('kind') == 'ongoing':
                    added['kind'] = 'ongoing'
                if kind == 'projects':
                    # The profile text comes back as it was; a short code that this library already uses stays out.
                    for field, check in (('description', _description), ('short_code', _short_code), ('links', _links)):
                        try:
                            value = check(entry[field]) if field in entry else None
                        except ValueError:
                            value = None
                        if value and not (field == 'short_code' and any((p.get('short_code') or '').casefold() == value.casefold() for p in self.data['projects'])):
                            added[field] = value
                if kind == 'projects' and entry.get('risks'):
                    from .project_health import validate as valid_risks
                    try:
                        added['risks'] = [dict(row) for row in valid_risks(entry['risks'])]
                    except ValueError:
                        pass
                if kind == 'projects' and entry.get('milestones'):
                    # A restored project keeps its milestones and their IDs, so its tasks stay linked.
                    from .milestones import validate
                    try:
                        added['milestones'] = [dict(row) for row in validate(entry['milestones'])]
                    except ValueError:
                        pass
                if kind == 'series' and (entry.get('type') in TYPES or isinstance(entry.get('type'), str) and CUSTOM_ID.fullmatch(entry['type'])):
                    added['type'] = entry['type']
                if kind == 'series' and entry.get('daily_agenda'):
                    added['daily_agenda'] = [dict(topic) for topic in entry['daily_agenda']]
                self.data[kind].append(added)
                mapping[kind][entry['id']] = new_id
        return mapping
