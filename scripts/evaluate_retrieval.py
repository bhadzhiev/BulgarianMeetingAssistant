#!/usr/bin/env python3
"""Measure the evidence of Ask Atlanta against your own cases. Code only: no AI request, no download, no write.

The cases name real meeting content, so keep the file outside the repository (for example in the library folder):

  .venv/bin/python scripts/evaluate_retrieval.py --library <meetings folder> --cases <cases.json>
  .venv/bin/python scripts/evaluate_retrieval.py --library <meetings folder> --cases <cases.json> --json

A case: {"name": "LIFT and SAP", "question": "Какво решихме за LIFT и SAP?", "scope": {"kind": "all"},
         "expected": [{"contains": "автентикация"}, {"contains": "SAP DK", "meeting_id": "<meeting id>"}], "exhaustive": false}
Print the table, change the retrieval, run it again and compare. See docs/transcription-and-notes.md.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.retrieval_benchmark import run  # noqa: E402


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--library', required=True, type=Path, help='the meetings folder')
    parser.add_argument('--cases', required=True, type=Path, help='a JSON list of cases, kept outside the repository')
    parser.add_argument('--json', action='store_true', help='print the whole result as JSON')
    args = parser.parse_args(argv)
    from app.service import MeetingService
    service = MeetingService(args.library, Path(__file__).resolve().parents[1])
    try:
        result = run(service, json.loads(args.cases.read_text()))
    finally:
        service.close()
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    print(f"{'Case':40} {'Recall':>7} {'Noise':>6} {'Passages':>9} {'Complete':>9} {'Seconds':>8}")
    for row in result['cases']:
        noise = '' if row['noise'] is None else f"{row['noise']:.2f}"
        print(f"{row['name'][:40]:40} {row['recall']:7.2f} {noise:>6} {row['passages']:9} {'yes' if row['complete'] else 'no':>9} {row['seconds']:8.2f}")
        for miss in row['misses']:
            print(f"    missed: {miss}")
    total = result['total']
    print(f"\nRecall {total['recall']:.2f} · noise {total['noise'] if total['noise'] is not None else 'n/a'} · complete {total['complete']}/{total['cases']}"
          f" · {total['seconds']:.2f} s (slowest {total['slowest']:.2f} s) · peak {total['peak_mb']} MB · citations {total['citations']}")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
