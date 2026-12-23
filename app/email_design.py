"""LINKIN correspondence: inline email styles and an embedded white logo, no remote assets."""
import base64
import datetime as dt
from html import escape
from pathlib import Path
import re

CID = 'linkin-white@atlanta.local'
SIGNATURE = 'Изпратено от Atlanta'
FOOTER = '—\n' + SIGNATURE
MONO = "font-family:'JetBrains Mono',Consolas,monospace;font-variant-numeric:tabular-nums"
LABEL = MONO + ';font-size:12px;letter-spacing:1px;color:#616A75;text-transform:uppercase'
TOTALS = re.compile(r'Отворени: (\d+) · Просрочени: (\d+) · Блокирани: (\d+)')
TABLE = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">'


def logo():
    return (Path(__file__).resolve().parents[1] / 'web' / 'linkin-white.png').read_bytes()


def inline_logo():
    return dict(filename='LINKIN.png', content_type='image/png', content_disposition='inline',
                content_id=CID, content=base64.b64encode(logo()).decode('ascii'))


def signed(text):
    text = text.replace('\r\n', '\n').strip()
    for footer in (FOOTER, '—\nГенерирано от Atlanta', '—\nГенерирано от АТЛАНТА'):
        while text.endswith(footer):
            text = text[:-len(footer)].rstrip()
    return text + '\n\n' + FOOTER


def block_html(block):
    totals = TOTALS.fullmatch(block)
    if totals:
        cells = ''.join(f'<td width="33%" style="padding:8px;{LABEL};font-size:11px;letter-spacing:0">'
                        f'{label}<br><b style="font-size:22px;color:#0C1A2A">{value}</b></td>'
                        for label, value in zip(('Отворени', 'Просрочени', 'Блокирани'), totals.groups()))
        return TABLE + '<tr bgcolor="#F3F4F4">' + cells + '</tr></table>'
    lines = block.split('\n')
    first = escape(lines[0])
    if re.match(r'^\d+(?:\.\d+)?\. ', first):
        indent = 'margin-left:20px;' if re.match(r'^\d+\.\d+\. ', first) else ''
        facts, details = [], []
        for line in lines[1:]:
            value = escape(line)
            if line.startswith(('Начало:', 'Срок:', 'Статус:')):
                facts.append(value)
            else:
                details.append(value)
        strip = (f'<div style="background:#F3F4F4;color:#0C1A2A;padding:8px 12px;margin:8px 0;'
                 f'{MONO};font-size:14px;font-weight:bold">' + ' · '.join(facts) + '</div>') if facts else ''
        return (f'<div style="{indent}border-top:1px solid #DBDDDF;padding:16px 0">'
                f'<b style="font-size:16px">{first}</b>' + (strip or '<br>') + '<br>'.join(details) + '</div>')
    if lines[0].startswith('Проект: ') or lines[0] == 'Без проект:' or (len(lines[0]) <= 80 and first.endswith(':') and not first.startswith(('Изпращам ', 'Във връзка '))):
        title = f'<h2 style="margin:24px 0 8px;font-size:19px;color:#0C1A2A">{first}</h2>'
        return title + ('<br>'.join(map(escape, lines[1:])) if len(lines) > 1 else '')
    return '<p style="margin:0 0 16px">' + '<br>'.join(map(escape, lines)) + '</p>'


def formatted_body(text):
    body = signed(text)[:-len(FOOTER)].rstrip()
    parts = ''.join(block_html(block) for block in body.split('\n\n') if block)
    day = dt.date.today().strftime('%d.%m.%Y')
    return f"""<!doctype html><html lang="bg"><head><meta charset="utf-8"></head>
<body style="margin:0;background:#F3F4F4">
<div style="max-width:680px;margin:auto;background:#FFFFFF;border:1px solid #DBDDDF;color:#0C1A2A">
{TABLE}<tr bgcolor="#0C1A2A">
<td style="padding:16px 20px;border-bottom:2px solid #EB3700;color:white">
<img src="cid:{CID}" width="118" height="22" alt="LINKIN" style="display:block;color:white"></td>
<td align="right" style="padding:16px;border-bottom:2px solid #EB3700;color:white;{MONO};font-size:13px">{day}</td>
</tr></table>
<div style="padding:24px;font:15px/1.5 Arial,Helvetica,sans-serif;overflow-wrap:anywhere">{parts}</div>
<div style="padding:16px;background:#F3F4F4;text-align:center;{LABEL}">{SIGNATURE}</div>
</div></body></html>"""
