"""Guard the shared select design while retaining intentional compact controls."""
from pathlib import Path
import re
import unittest

CSS = re.sub(r'/\*.*?\*/', '', (Path(__file__).resolve().parents[1] / 'web' / 'style.css').read_text(), flags=re.S)


class SelectStyleTests(unittest.TestCase):
    def test_every_select_uses_the_shared_custom_control(self):
        # WebKit's native control ignores padding and differs from Chromium.
        rules = re.findall(r'(?:^|\})\s*select\{([^}]*)\}', CSS)
        custom = [rule for rule in rules if '-webkit-appearance:none' in rule]
        self.assertEqual(len(custom), 1)
        base = custom[0]
        self.assertIn('-webkit-appearance:none', base)
        self.assertIn('appearance:none', base)
        # The height comes from the later field-scale rules; the 40px here never applied (removed 2026-12-16).
        self.assertIn('background:var(--card)', base)
        self.assertIn('data:image/svg+xml', base)
        # Compact task/scope controls and the date navigator deliberately use
        # smaller sizes. Ordinary page filters inherit the shared control.
        variants = {
            '.segment .speaker,.tracked-meta input[type=date],.task-editor input,.task-editor select,.task-bottom select,.work-proposal select,.tracked-edit-bar select',
            '.task-editor select,.task-bottom select,.work-proposal select,.tracked-edit-bar select',
            '.scope-entry select', '.date-popup-head select',
            '.conversation-filters input,.conversation-filters select', '.conversation-filters select',
            # The 28px field scale for task rows and editors, beside the 28px row buttons.
            ':is(.task-quick-fields,.tracked-meta,.task-editor,.task-bottom,.work-proposal,.tracked-edit-bar) :is(input:not([type=checkbox]):not([type=radio]),select),.segment .speaker',
            # Compact cards open 32px editors on demand, across all task views.
            '.task-card .task-quick-fields :is(select,input)',
            # My Work filter fields (2026-11-19): the label draws the border, the select inside has none.
            '#manager-all-filters .filter-field select',
            # Task forms (2026-11-20): the owner avatar, state dot or priority flag sits inside the select.
            ':is(#task-panel,#manual-task-body) .task-field-mark:has(.task-field-icon:not(:empty))>select',
        }
        for rule, body in re.findall(r'([^{}]*\bselect\b[^{}]*)\{([^}]*)\}', CSS):
            rule = rule.strip()
            if (rule.startswith('select') or rule == 'input,select,textarea'
                    or rule.startswith('input:where(') or ':focus' in rule
                    or 'font:inherit' in body or 'touch-action' in body or rule in variants):
                continue
            self.assertNotRegex(body, r'(?:^|;)(?:padding|font-size|height|background|border)\b', rule)


class GitHubDraftDialogTests(unittest.TestCase):
    def test_tall_draft_scrolls_and_keeps_a_full_text_area(self):
        # A flex column without scrolling shrinks the text area to one line.
        dialog = re.search(r'#github-draft-dialog\{(display:flex[^}]*)\}', CSS)[1]
        self.assertIn('overflow-y:auto', dialog)
        self.assertIn('max-height:', dialog)
        self.assertRegex(CSS, r'#github-draft-dialog>\*\{flex-shrink:0\}')
        self.assertRegex(CSS, r'#github-draft-body\{min-height:\d+px')


class GitHubListRowTests(unittest.TestCase):
    def test_item_number_has_its_own_column(self):
        # The number used to be glued onto the title, which broke scanning.
        rule = re.search(r'([^{}]*\.source-row)\{grid-template-columns:52px 150px 64px', CSS)[1]
        self.assertIn('#github-items', rule)
        # The link dialog reuses the same row layout, so it needs the same columns.
        self.assertIn('#github-link-results', rule)
        self.assertRegex(CSS, r'\.row-number\{[^}]*tabular-nums')
        script = (Path(__file__).resolve().parents[1] / 'web' / 'app.js').read_text()
        # Both the sources list and the link dialog render the number separately.
        self.assertEqual(script.count("el('span','row-number','#'+r.number)"), 2)
        # The sources list wraps the title with its task mark (2026-11-22); the link dialog keeps a plain title.
        self.assertEqual(script.count("el('strong','row-title',r.title)"), 1)
        self.assertEqual(script.count("sourceTitle('strong',r.title,"), 1)
        self.assertNotIn("'#'+r.number+' '+r.title", script)
