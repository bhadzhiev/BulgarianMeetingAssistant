"""MAI Transcribe 2.5 batch transcription through OpenRouter. Credentials stay in the worker pipe."""
import json
import math
import urllib.error
import urllib.request
import uuid

from .credentials import CredentialStore

MODEL = 'microsoft/mai-transcribe-2.5'
LABEL = 'MAI Transcribe 2.5'
ALIGNMENT_METHOD = 'MAI Transcribe 2.5 word timestamps'
ENDPOINT = 'https://openrouter.ai/api/v1/audio/transcriptions'
# OpenRouter accepts at most 25 MB in one upload. Ten minutes of 16 kHz mono PCM is about 19 MB.
CHUNK_SECONDS = 600


class KeyStore(CredentialStore):
    """The OpenRouter API key in the shared Atlanta Keychain item. One key for all libraries."""
    def __init__(self):
        super().__init__('default', 'openrouter')


def keyterms(vocabulary):
    """The vocabulary as keyterms. OpenRouter documents the same 1000-term limit as Scribe."""
    from .scribe import keyterms as scribe_keyterms
    try:
        return scribe_keyterms(vocabulary)
    except ValueError as exc:
        raise ValueError(str(exc).replace('Scribe vocabulary', 'MAI Transcribe vocabulary')) from None


def transcribe(audio, key, terms, offset, end, timeout=180):
    """Transcribe one WAV chunk. Returns word units with times on the recording clock."""
    boundary = 'mai-' + uuid.uuid4().hex
    # No language field: the model detects the language and handles Bulgarian with English terms (code switching).
    # OpenRouter does not list the MAI languages, and a refused language code would fail every meeting.
    # The local speaker model separates speakers, as with Scribe, so diarize stays off.
    fields = [('model', MODEL), ('response_format', 'verbose_json'), ('timestamp_granularities[]', 'word'),
              ('timestamp_granularities[]', 'segment')]
    fields.extend(('keyterms[]', term) for term in terms)
    parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode() for name, value in fields]
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="chunk.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode() + audio + b'\r\n')
    parts.append(f'--{boundary}--\r\n'.encode())
    request = urllib.request.Request(ENDPOINT, data=b''.join(parts),
        headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'multipart/form-data; boundary=' + boundary}, method='POST')
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = json.load(response)
    except urllib.error.HTTPError as exc:
        hints = {400: 'OpenRouter refused the audio or an option.', 401: 'Check the OpenRouter API key.',
                 402: 'Check your OpenRouter credits.', 403: 'Check key permissions.',
                 413: 'The audio chunk is larger than OpenRouter accepts.',
                 429: 'OpenRouter rate limit reached; retry later.', 502: 'The MAI Transcribe provider failed; retry later.'}
        raise ValueError(f'MAI Transcribe request failed (HTTP {exc.code}). ' + hints.get(exc.code, 'Retry later or check your OpenRouter account.')) from None
    except (urllib.error.URLError, TimeoutError):
        raise ValueError('Could not reach OpenRouter. Check the connection and retry; the recording is saved.') from None
    return units(data, offset, end)


def _time(value):
    return type(value) in (int, float) and math.isfinite(value)


def units(data, offset, end):
    """Word units, else segment units, else one unit for the chunk. Times are clamped to the chunk."""
    if not isinstance(data, dict) or not isinstance(data.get('text'), str):
        raise ValueError('MAI Transcribe returned an invalid transcript')
    length = end - offset

    def timed(items, field):
        result = []
        for item in items if isinstance(items, list) else []:
            if not isinstance(item, dict):
                continue
            start, stop, text = item.get('start'), item.get('end'), item.get(field)
            if not (_time(start) and _time(stop) and isinstance(text, str) and text.strip()):
                continue
            start, stop = min(max(0, start), length), min(max(0, stop), length)
            result.append(dict(start=offset + start, end=offset + max(start, stop), text=text.strip(), speaker=None))
        return sorted(result, key=lambda unit: unit['start'])

    found = timed(data.get('words'), 'word') or timed(data.get('segments'), 'text')
    if not found and data['text'].strip():
        # Without timestamps the text covers the whole chunk, as with the OpenAI provider.
        found = [dict(start=offset, end=end, text=data['text'].strip(), speaker=None)]
    return found
