#!/usr/bin/env python3
"""Check saved meeting notes against their transcripts, and compare two versions of the notes. Code only: no AI.

It reads a library and writes nothing there. The report names real meeting statements, so it stays on this Mac:
print it, or write it with --output to a path outside the repository.

  .venv/bin/python scripts/evaluate_notes.py --library <meetings folder> --latest 20
  .venv/bin/python scripts/evaluate_notes.py --library <meetings folder> --set my-set.json --details
  .venv/bin/python scripts/evaluate_notes.py --library <meetings folder> --set my-set.json --against <folder>

--set reads a JSON list of meeting folder names. --against reads <folder>/<meeting>/minutes.json, other notes of
the same meetings (for example from a changed prompt), and shows the change of each count. --proposed compares each
meeting's saved notes with its minutes.proposed.json: the new notes that Update notes keeps for review.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.notes_evaluation import compare, evaluate  # noqa: E402

COLUMNS = ('statements', 'summary_chars', 'duplicates', 'no_moment', 'unknown_moment', 'weak_support', 'first_moment',
           'limited_decisions', 'answered_later')
HEAD = ('Statements', 'Summary chars', 'Duplicates', 'No moment', 'Unknown moment', 'Weak support', 'First moment',
        'Decision then limit', 'Question said later')


def read(path: Path):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return None


def meetings(library: Path, chosen: list[str] | None, latest: int) -> list[Path]:
    """Meeting folders with notes and a transcript: the chosen ones in their order, else the newest."""
    if chosen:
        return [library / name for name in chosen]
    found = [d for d in library.iterdir() if d.is_dir() and (d / 'minutes.json').is_file() and (d / 'transcript.json').is_file()]
    def when(folder):
        meeting = read(folder / 'meeting.json') or {}
        return meeting.get('started_at') or meeting.get('created') or ''
    return sorted(found, key=when, reverse=True)[:latest]


def value(result: dict, key: str) -> int:
    return result['signals'][key] if key in result['signals'] else result[key]


def report(rows: list[tuple[str, dict, dict | None]], details: bool) -> str:
    lines = ['| Meeting | ' + ' | '.join(HEAD) + ' |', '|---|' + '---:|' * len(HEAD)]
    totals = dict.fromkeys(COLUMNS, 0); change = dict.fromkeys(COLUMNS, 0)
    for name, result, other in rows:
        cells = []
        for key in COLUMNS:
            totals[key] += value(result, key)
            cell = str(value(result, key))
            if other is not None:
                delta = compare(result, other)[key]; change[key] += delta
                cell += f' → {value(other, key)}'
            cells.append(cell)
        lines.append(f'| {name} | ' + ' | '.join(cells) + ' |')
    lines.append('| **Total** | ' + ' | '.join(str(totals[k]) + (f' ({change[k]:+d})' if any(o for _, _, o in rows) else '') for k in COLUMNS) + ' |')
    if details:
        for name, result, other in rows:
            for label, version in (('', result), (' (against)', other)):
                if not version:
                    continue
                lines += ['', f'## {name}{label}']
                for key, found in version['details'].items():
                    for row in found:
                        lines.append(f'- **{key}** ' + ' · '.join(f'{k}: {v}' for k, v in row.items()))
    return '\n'.join(lines) + '\n'


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--library', type=Path, required=True, help='the meetings folder of a library')
    parser.add_argument('--set', type=Path, help='a JSON list of meeting folder names')
    parser.add_argument('--latest', type=int, default=20, help='without --set: the newest meetings with notes (20)')
    parser.add_argument('--against', type=Path, help='a folder with <meeting>/minutes.json to compare')
    parser.add_argument('--proposed', action='store_true', help="compare with each meeting's minutes.proposed.json")
    parser.add_argument('--details', action='store_true', help='list each signal with its statement')
    parser.add_argument('--json', action='store_true', help='print the results as JSON')
    parser.add_argument('--output', type=Path, help='write the report to this file instead of printing it')
    args = parser.parse_args(argv)
    if args.proposed and args.against:
        parser.error('Choose --against or --proposed')
    chosen = read(args.set) if args.set else None
    if args.set and not (isinstance(chosen, list) and all(isinstance(n, str) and n and '/' not in n and n not in ('.', '..') for n in chosen)):
        parser.error('--set must be a JSON list of meeting folder names')
    rows = []
    for folder in meetings(args.library, chosen, args.latest):
        minutes, segments = read(folder / 'minutes.json'), read(folder / 'transcript.json')
        if not isinstance(minutes, dict) or not isinstance(segments, list):
            print(f'Skipped {folder.name}: no notes or no transcript', file=sys.stderr)
            continue
        other = (read(folder / 'minutes.proposed.json') if args.proposed else
                 read(args.against / folder.name / 'minutes.json') if args.against else None)
        rows.append((folder.name, evaluate(minutes, segments), evaluate(other, segments) if isinstance(other, dict) else None))
    if not rows:
        parser.error('No meeting has notes and a transcript')
    text = json.dumps([dict(meeting=n, notes=r, against=o) for n, r, o in rows], ensure_ascii=False, indent=1) if args.json else report(rows, args.details)
    if args.output:
        args.output.write_text(text)
        print(f'Wrote {args.output}', file=sys.stderr)
    else:
        sys.stdout.write(text)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
