"""The retrieval baseline (2026-12-20, Ask Atlanta PR 9): how well the evidence of an answer finds what it should. Code only.

A case is a question, an optional context and the evidence that a good answer needs: words that must appear in a passage
(`contains`), optionally limited to one meeting (`meeting_id`). The benchmark runs the same evidence step as Ask Atlanta
(without any AI) and measures, for each case and in total:

- recall: the share of expected evidence that the chosen passages contain;
- misses: the expected evidence that no chosen passage contains;
- noise: for a case marked "exhaustive", the share of chosen passages that contain none of the expected evidence;
- coverage: whether everything that matched fit into the budget;
- time per case and the peak memory of the run.

Citation accuracy needs an AI answer, so the benchmark does not measure it. An embedding experiment comes only after this
baseline, with the person's approval and a model that is already on this Mac: nothing here downloads anything.
"""
from __future__ import annotations

import time
import tracemalloc


def _norm(text) -> str:
    return ' '.join(str(text or '').casefold().split())


def _covers(source, expected) -> bool:
    if expected.get('meeting_id') and source.get('meeting_id') != expected['meeting_id']:
        return False
    return _norm(expected['contains']) in _norm(source.get('text'))


def validate(cases) -> list[dict]:
    if not isinstance(cases, list) or not cases:
        raise ValueError('The cases are a non-empty JSON list')
    for case in cases:
        if not isinstance(case, dict) or not isinstance(case.get('question'), str) or not case['question'].strip():
            raise ValueError('Each case needs a question')
        expected = case.get('expected')
        if not isinstance(expected, list) or not expected or any(not isinstance(e, dict) or not isinstance(e.get('contains'), str) or not e['contains'].strip() for e in expected):
            raise ValueError('Each case needs expected evidence with "contains" words: ' + case['question'][:60])
    return cases


def run(service, cases) -> dict:
    """Run every case through the evidence step of Ask Atlanta and measure it. Writes nothing."""
    validate(cases)
    rows = []
    tracemalloc.start()
    try:
        for case in cases:
            started = time.perf_counter()
            result = service.ask(case['question'], ai=False, scope=case.get('scope') or dict(kind='all'))
            seconds = time.perf_counter() - started
            sources = result['sources']
            found = [e for e in case['expected'] if any(_covers(s, e) for s in sources)]
            noise = None
            if case.get('exhaustive'):
                unrelated = [s for s in sources if not any(_covers(s, e) for e in case['expected'])]
                noise = round(len(unrelated) / len(sources), 3) if sources else 0.0
            rows.append(dict(name=case.get('name') or case['question'][:60], recall=round(len(found) / len(case['expected']), 3),
                             misses=[e['contains'] for e in case['expected'] if e not in found], noise=noise, passages=len(sources),
                             complete=result['coverage']['complete'], seconds=round(seconds, 3), also_searched=result.get('also_searched', [])))
        _, peak = tracemalloc.get_traced_memory()
    finally:
        tracemalloc.stop()
    noisy = [r['noise'] for r in rows if r['noise'] is not None]
    total = dict(cases=len(rows), recall=round(sum(r['recall'] for r in rows) / len(rows), 3),
                 noise=round(sum(noisy) / len(noisy), 3) if noisy else None, complete=sum(r['complete'] for r in rows),
                 seconds=round(sum(r['seconds'] for r in rows), 3), slowest=max(r['seconds'] for r in rows), peak_mb=round(peak / 1_000_000, 1),
                 citations='not measured: it needs an AI answer')
    return dict(cases=rows, total=total)
