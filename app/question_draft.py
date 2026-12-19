"""Find answer and the AI draft of an answer (2026-12-19, questions PR 7).

Find answer reads the passages that search finds for a question and sends nothing. An AI draft runs only on request:
the person selects passages, the preview shows the model, its address and the exact text, and the draft request must
carry the approval of that preview. The server finds the passages again and sends only the selected ones. The draft goes
into the answer field; it answers nothing until the person saves it.
"""
from __future__ import annotations

import hashlib
import json
import re

from . import search

MAX_SELECTED = 12


def _digest(value) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def passage_key(source: dict) -> str:
    return _digest([source.get('kind'), source.get('meeting_id'), source.get('timestamp'), source.get('text')])[:24]


def _question_text(service, body) -> str:
    if not isinstance(body, dict):
        raise ValueError('Invalid question')
    if body.get('id') is not None:
        with service.items.lock:
            item = service.items.items.get(body['id']) if isinstance(body['id'], str) else None
            if not item or item['kind'] != 'question':
                raise ValueError('This question is no longer available.')
            return item['text']
    text = body.get('text')
    if not isinstance(text, str) or not text.strip() or len(text) > 10000:
        raise ValueError('Invalid question')
    return text.strip()


def passages(service, body) -> list[dict]:
    """The passages of the saved meetings for this question, each with a stable key. Sends nothing."""
    question = _question_text(service, body)
    found = service.ask(question[:2000], project=body.get('project') or '', ai=False)['sources']
    return [dict(source, key=passage_key(source)) for source in found]


def _selected(service, body):
    keys = body.get('keys')
    if not isinstance(keys, list) or not keys or len(keys) > MAX_SELECTED or any(not isinstance(k, str) or not re.fullmatch(r'[a-f0-9]{24}', k) for k in keys):
        raise ValueError('Choose up to 12 passages for the draft.')
    question = _question_text(service, body)
    chosen = [row for row in passages(service, body) if row['key'] in set(keys)]
    if len(chosen) != len(set(keys)):
        raise ValueError('The passages changed. Choose Find answer again.')
    return question, chosen


def _target(service) -> dict:
    settings = service.settings
    provider = settings.get('summarizer', 'none')
    if provider == 'local':
        return dict(provider='local', model=settings.get('local_ai_model', ''), base_url=settings.get('local_ai_base_url', ''))
    if provider == 'openai':
        return dict(provider='openai', model=settings.get('llm_model', ''), base_url='https://api.openai.com/v1')
    raise ValueError('Choose a notes provider in Settings → Notes to draft an answer with AI.')


def _approval(question, chosen, target) -> str:
    return _digest(dict(question=question, passages=[(row['key'], row['text']) for row in chosen], target=target))


def preview(service, body) -> dict:
    """What the draft request sends, and to which model, before anything is sent."""
    question, chosen = _selected(service, body)
    target = _target(service)
    prompt = search.answer_prompt(question[:2000], chosen)
    return dict(target, text=prompt, characters=len(prompt), passages=len(chosen), approval=_approval(question, chosen, target))


def draft(service, body) -> dict:
    """One AI request with the approved passages only. The result is a draft with its cited passages."""
    question, chosen = _selected(service, body)
    target = _target(service)
    if body.get('approval') != _approval(question, chosen, target):
        raise ValueError('The passages or the AI settings changed. Choose Draft with AI again to see what is sent.')
    settings = dict(service.settings, _prompt_snapshot=service.prompts.snapshot())
    result = search.ai_answer(settings, service.ai_key(settings.get('summarizer')), question[:2000], chosen)
    if not result or not result.get('found'):
        return dict(found=False, answer=None, cited=[])
    return dict(found=True, answer=result['answer'], cited=[chosen[number - 1] for number in result['cited']])
