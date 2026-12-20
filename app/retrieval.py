"""Evidence for an answer (2026-12-20, Ask Atlanta PR 1): the passages that search finds, with the conversation around them.

A transcript hit alone often misleads: "Yes." means nothing without the question before it, and "but only if …" after it
changes the answer. Each transcript hit therefore becomes a window of the turns around it; windows of one meeting that
touch are merged. Notes and work items and transcript windows share one size budget, so neither crowds out the other,
and the result says how much of what matched it used. Everything here is code: no AI reads anything in this module.
"""
from __future__ import annotations

TURNS_BEFORE = 2
TURNS_AFTER = 2
WINDOW_CHARS = 1400
BUDGET_CHARS = 14000
NOTE_SHARE = 0.45
CANDIDATES = 120


def stamp(seconds) -> str:
    seconds = int(seconds or 0)
    return f'{seconds // 3600:02d}:{seconds % 3600 // 60:02d}:{seconds % 60:02d}'


def window(transcript: list[dict], index: int, before: int = TURNS_BEFORE, after: int = TURNS_AFTER) -> tuple[int, int]:
    """The segments around one hit: two before and two after, and one more turn when the speaker changes at the edge.

    A short reply after the hit ("Yes.") or a condition from the same speaker right after it stays inside the window.
    """
    if not 0 <= index < len(transcript):
        return index, index
    first, last = max(0, index - before), min(len(transcript) - 1, index + after)
    speaker = lambda i: (transcript[i] or {}).get('speaker')
    # The question that a reply answers: one more segment before when the hit opens a new turn.
    if first > 0 and speaker(first) != speaker(first - 1) and speaker(index) != speaker(first):
        first -= 1
    # The answer to a question that ends the window, and a condition that follows it.
    while last + 1 < len(transcript) and last - index < after + 2 and speaker(last + 1) != speaker(last) and len((transcript[last + 1] or {}).get('text') or '') < 160:
        last += 1
    return first, last


def _window_text(transcript, first, last, keep=None) -> str:
    lines = []
    for row in transcript[first:last + 1]:
        if keep and not keep(row):
            continue
        who = row.get('speaker') or 'Speaker'
        lines.append(f"[{stamp(row.get('start'))}] {who}: {(row.get('text') or '').strip()}")
    text = '\n'.join(lines)
    return text if len(text) <= WINDOW_CHARS else text[:WINDOW_CHARS].rsplit('\n', 1)[0] + '\n…'


def transcript_windows(hits: list[dict], load, keep=None) -> list[dict]:
    """One passage for each group of touching windows of a meeting, ranked by its best hit. load(meeting_id) gives segments."""
    by_meeting, order = {}, []
    for rank, hit in enumerate(hits):
        if hit.get('kind') not in ('transcript', 'draft') or hit.get('ref') is None:
            continue
        if hit['meeting_id'] not in by_meeting:
            by_meeting[hit['meeting_id']] = []
            order.append(hit['meeting_id'])
        by_meeting[hit['meeting_id']].append((rank, int(hit['ref']), hit))
    passages = []
    for meeting_id in order:
        transcript = load(meeting_id) or []
        spans = sorted((window(transcript, ref) + (rank, hit)) for rank, ref, hit in by_meeting[meeting_id])
        merged = []
        for first, last, rank, hit in spans:
            if merged and first <= merged[-1]['last'] + 1:
                merged[-1].update(last=max(last, merged[-1]['last']), rank=min(rank, merged[-1]['rank']))
                merged[-1]['hits'].append(hit)
            else:
                merged.append(dict(first=first, last=last, rank=rank, hits=[hit]))
        for span in merged:
            if not transcript or span['first'] >= len(transcript):
                continue
            best = min(span['hits'], key=lambda h: hits.index(h))
            rows = transcript[span['first']:span['last'] + 1]
            passages.append(dict(best, kind=best['kind'], text=_window_text(transcript, span['first'], span['last'], keep), first=span['first'], last=span['last'],
                                 start=rows[0].get('start'), end=rows[-1].get('end'), speaker=None, rank=span['rank'], window=True,
                                 matched=sorted(int(h['ref']) for h in span['hits'])))
    return sorted(passages, key=lambda p: p['rank'])


def select(hits: list[dict], load, budget: int = BUDGET_CHARS, keep=None) -> dict:
    """The sources for an answer and the coverage. Notes and items take at most a share of the budget when windows wait."""
    notes = [dict(h, rank=i) for i, h in enumerate(hits) if h.get('kind') not in ('transcript', 'draft')]
    windows = transcript_windows(hits, load, keep)
    chosen, used = [], 0
    note_budget = int(budget * NOTE_SHARE) if windows else budget
    spent_notes = 0
    for row in notes:
        size = len(row.get('text') or '')
        if spent_notes + size > note_budget:
            continue
        chosen.append(row)
        spent_notes += size
    used = spent_notes
    for row in windows:
        size = len(row['text'])
        if used + size > budget:
            continue
        chosen.append(row)
        used += size
    chosen.sort(key=lambda r: r['rank'])
    meetings = {h.get('meeting_id') for h in hits if h.get('meeting_id')}
    coverage = dict(matched=len(hits), candidates=len(notes) + len(windows), used=len(chosen), characters=used,
                    meetings_matched=len(meetings), meetings_used=len({r.get('meeting_id') for r in chosen if r.get('meeting_id')}),
                    complete=len(chosen) == len(notes) + len(windows) and len(hits) < CANDIDATES)
    return dict(sources=[{k: v for k, v in r.items() if k != 'rank'} for r in chosen], coverage=coverage)


# Names of one thing (2026-12-20, Ask Atlanta PR 2): a project's name, short code and other names, and the variants of a
# vocabulary entry. A question that uses one name also finds the others, as exact phrases. Nothing is guessed: only the
# names that the person registered count.
def _named(text, name) -> bool:
    import re
    return bool(name) and re.search(r'(?<!\w)' + re.escape(name.casefold()) + r'(?!\w)', text.casefold()) is not None


def name_groups(projects, vocabulary_entries) -> list[list[str]]:
    groups = []
    for project in projects:
        names = [project['name'], project.get('short_code') or '', *(project.get('other_names') or [])]
        groups.append([n for n in dict.fromkeys(n.strip() for n in names) if n])
    for entry in vocabulary_entries:
        names = [entry['term'], *entry.get('aliases', [])]
        group = [n for n in dict.fromkeys(n.strip() for n in names) if n]
        if len(group) > 1:
            groups.append(group)
    return groups


def expand(question: str, groups) -> tuple[str, list[str]]:
    """The question with the other names of every name it uses, and those added names."""
    added = []
    for group in groups:
        if any(_named(question, name) for name in group):
            added += [name for name in group if not _named(question, name) and name not in added]
    return (question + ' ' + ' '.join('"' + name.replace('"', ' ') + '"' for name in added)).strip(), added


def select_whole(rows: list[dict], load, budget: int = BUDGET_CHARS) -> dict:
    """A context that is read whole (selected text, one transcript, one meeting's notes): every passage in its order, a
    transcript in consecutive windows, until the budget ends. The coverage says how much of it the answer reads."""
    passages = []
    for meeting_id in dict.fromkeys(r['meeting_id'] for r in rows if r.get('kind') in ('transcript', 'draft')):
        transcript = load(meeting_id) or []
        first = 0
        while first < len(transcript):
            last, size = first, 0
            while last < len(transcript) and size < WINDOW_CHARS - 200:
                size += len(transcript[last].get('text') or '') + 24
                last += 1
            rows_ = transcript[first:last]
            sample = next(r for r in rows if r.get('meeting_id') == meeting_id)
            passages.append(dict(sample, kind='transcript', text=_window_text(transcript, first, last - 1), first=first, last=last - 1, ref=first,
                                 start=rows_[0].get('start'), end=rows_[-1].get('end'), speaker=None, window=True, field=None))
            first = last
    passages += [r for r in rows if r.get('kind') not in ('transcript', 'draft')]
    chosen, used = [], 0
    for row in passages:
        size = len(row.get('text') or '')
        if used + size > budget:
            break
        chosen.append(row)
        used += size
    coverage = dict(matched=len(passages), candidates=len(passages), used=len(chosen), characters=used,
                    meetings_matched=len({r.get('meeting_id') for r in passages}), meetings_used=len({r.get('meeting_id') for r in chosen}),
                    complete=len(chosen) == len(passages))
    return dict(sources=chosen, coverage=coverage)
