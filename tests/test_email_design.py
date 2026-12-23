import base64
import email
import email.policy
import unittest

from app import email_design as design
from app.followup_email import mime


class EmailDesignTests(unittest.TestCase):
    def test_related_logo_and_edited_body(self):
        text = 'Проект: <script>\n\nОтворени: 3 · Просрочени: 1 · Блокирани: 1\n\n1. A & B\nСрок: 01.01.2027'
        raw = mime(['team@example.test'], 'Преглед', text)
        msg = email.message_from_bytes(base64.urlsafe_b64decode(raw), policy=email.policy.default)
        self.assertEqual(msg.get_body(('plain',)).get_content().strip(), design.signed(text))
        html = msg.get_body(('html',)).get_content()
        for value in ('#0C1A2A', '#EB3700', 'cid:' + design.CID, '&lt;script&gt;', 'A &amp; B', 'Блокирани'):
            self.assertIn(value, html)
        self.assertNotIn('<script>', html)
        image, = [part for part in msg.walk() if part.get_content_type() == 'image/png']
        self.assertEqual(image.get_content_disposition(), 'inline')
        self.assertEqual(image['Content-ID'], '<' + design.CID + '>')
        self.assertEqual(image.get_content(), base64.b64decode(design.inline_logo()['content']))

    def test_signature_is_stable(self):
        for suffix in ('', design.FOOTER, '—\nГенерирано от Atlanta', '—\nГенерирано от АТЛАНТА'):
            text = 'Поздрави,\nМария\n\n' + suffix
            self.assertEqual(design.signed(text), 'Поздрави,\nМария\n\n' + design.FOOTER)
            self.assertEqual(design.formatted_body(text).count(design.SIGNATURE), 1)

    def test_long_details_follow_the_schedule(self):
        html = design.formatted_body('Изпращам обобщение:\n\n1. Задача\nСрок: 01.01.2027\nСтатус: в процес\nПодробности: текст\n\nОще текст')
        self.assertNotIn('<h2', html)
        self.assertIn('Срок: 01.01.2027 · Статус: в процес', html)
        self.assertLess(html.index('Статус:'), html.index('Подробности:'))
