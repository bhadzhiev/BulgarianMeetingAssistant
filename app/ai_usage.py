"""What each AI request of a meeting cost: stage, model, seconds, tokens and result. Never any text (2026-12-16).

The numbers stay in the meeting folder (ai-usage.json) and show under Processing details. They let the person see
whether a slow or cut answer comes from the size of the request, from thinking or from a repeated request.
"""
from __future__ import annotations

import datetime as dt
import threading
import time
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

from .storage import atomic_json

FILE = 'ai-usage.json'
MAX_RUNS = 20
_requests: ContextVar[list | None] = ContextVar('ai_usage_requests', default=None)
_lock = threading.Lock()


@contextmanager
def collect(directory, action):
    """Keep the numbers of every AI request made inside. A thread pool needs a copy of the context per task."""
    rows, at = [], dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    token = _requests.set(rows)
    try:
        yield rows
    finally:
        _requests.reset(token)
        if rows:
            try:
                with _lock:
                    atomic_json(Path(directory) / FILE, (read(directory) + [dict(action=action, at=at, requests=rows)])[-MAX_RUNS:])
            except OSError:
                pass  # Diagnostics never fail the work that they measure.


def read(directory) -> list[dict]:
    from .live import read_json
    saved = read_json(Path(directory) / FILE, [])
    return [run for run in saved if isinstance(run, dict) and isinstance(run.get('requests'), list)] if isinstance(saved, list) else []


def _count(value):
    return value if type(value) is int and value >= 0 else None


@contextmanager
def request(stage, model):
    """Measure one request. The caller puts the server answer in the yielded dict as `response`."""
    row, started = {}, time.monotonic()
    result = 'failed'
    try:
        yield row
        choices = (row.get('response') or {}).get('choices') if isinstance(row.get('response'), dict) else None
        first = choices[0] if isinstance(choices, list) and choices and isinstance(choices[0], dict) else {}
        result = 'cut' if first.get('finish_reason') == 'length' else 'ok'
    finally:
        rows = _requests.get()
        if rows is not None:
            response = row.get('response') if isinstance(row.get('response'), dict) else {}
            usage = response.get('usage') if isinstance(response.get('usage'), dict) else {}
            rows.append(dict(stage=stage, model=str(model or '')[:200], seconds=round(time.monotonic() - started, 1), result=result,
                             input_tokens=_count(usage.get('prompt_tokens')), output_tokens=_count(usage.get('completion_tokens'))))
