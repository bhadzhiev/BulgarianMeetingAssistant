# Typography

Approved on 2026-12-19. This standard supersedes the Spatial Dock typography of 2026-12-18 (Plus Jakarta Sans headings,
JetBrains Mono times and labels). The rest of the Spatial Dock design stays: the palette, the spacing and the layouts.

The reason: Bulgarian and English render the same way, and a compact hierarchy comes from weight, darkness and spacing,
not from many sizes.

## Fonts

| Content | Font |
|---|---|
| All interface text, headings and content | Inter |
| Timestamps, dates, durations and counters | Inter with tabular numbers |
| Source code, diffs, keyboard keys and technical identifiers (task IDs) | JetBrains Mono |

Both fonts ship in `web/fonts` (SIL OFL), because the page loads nothing from the network.

## Tokens

All typography in `web/style.css` uses these tokens.

| Token | Value | Purpose |
|---|---|---|
| `--font-xs` | 11 px | Metadata and supporting information |
| `--font-sm` | 12 px | Default text |
| `--font-md` | 14 px | Section headings |
| `--font-lg` | 16 px | Page and dialog titles, primary metrics |
| `--weight-regular` | 400 | Content and descriptions |
| `--weight-medium` | 500 | Interactive elements |
| `--weight-semibold` | 600 | Titles and emphasis |
| `--line-title` | 1.3 | Page titles |
| `--line-compact` | 1.4 | Headings, navigation, controls, metadata |
| `--line-default` | 1.5 | Body text, tasks and notes |
| `--line-reading` | 1.6 | Transcript text and evidence quotes |

Text darkness:

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--text-strong` | `#0F172A` | `#F1F5F9` | Titles and names |
| `--text-normal` | `#334155` | `#D5DCE7` | Standard content |
| `--text-secondary` | `#52627A` | `#A5B3C7` | Supporting content and transcripts |
| `--text-muted` | `#64748B` | `#94A3B8` | Timestamps and minor metadata |

The older colour names (`--ink`, `--muted`, `--text-2`, `--text-3`, `--text-4`, `--placeholder`) point at these darknesses.
Disabled controls keep their own colour.

## Rules

- Four sizes, three weights. Default text is 12 px.
- Titles and names in lists are strong; content is normal; supporting text is secondary; times are muted.
- Spoken content (transcript text, excerpts, evidence quotes) is secondary at line height 1.6, so it reads lighter than the
  notes and summaries.
- Sentence case. No uppercase labels and no decorative letter spacing. Acronyms (SAP, API, AWS, PDF) stay.
- Semantic colours stay on statuses, dates, badges and indicators: accent for active and interactive, green for done and
  verified, red for overdue and failed, amber for attention, blue for information.
- Ordinary text keeps at least 4.5:1 contrast against its real background in both themes. For this, the light theme uses
  the darker emerald `#047857` for `--ok`, and the dark theme uses `#5b5ef0` for the primary button fill.

## Exceptions

Each exception needs an approval.

| Exception | Reason |
|---|---|
| The brand wordmark and logo letter in the sidebar | A logo, not interface text |
| The email preview (`#task-email-preview`, `#followup-preview`) | It shows the email as the recipient sees it |

## Enforcement

`tests/web_typography_regressions.cjs` reads every rule of `web/style.css` and fails on a font size that is not a token, a
weight outside 400, 500 and 600, Plus Jakarta Sans, mono outside technical content, uppercase or letter spacing. It also
checks the token values, the 12 px default, the darkness hierarchy and the transcript style. Look tests of single components
leave font values to this test.
