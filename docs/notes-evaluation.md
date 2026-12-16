# Notes evaluation

`scripts/evaluate_notes.py` checks saved meeting notes against their transcripts. Use it before and after a prompt
change, so that you can see if the notes became better or worse. It uses code only. It sends nothing to an AI
endpoint and it writes nothing in the library.

The report names real meeting statements. Keep it on this Mac: print it, or write it with `--output` to a path
outside the repository. Do not commit a report or a meeting list.

## Run it

```sh
L="$HOME/Library/Application Support/io.github.bhadzhiev.meeting-assistant/meetings"
.venv/bin/python scripts/evaluate_notes.py --library "$L" --latest 20          # the 20 newest meetings
.venv/bin/python scripts/evaluate_notes.py --library "$L" --set set.json --details
.venv/bin/python scripts/evaluate_notes.py --library "$L" --set set.json --against other-notes
```

- `--set` reads a JSON list of meeting folder names. Keep the same list for every comparison.
- `--against` reads `<folder>/<meeting>/minutes.json`: other notes of the same meetings, for example from a changed
  prompt. Each cell then shows `before → after`, and the total row shows the change.
- `--proposed` compares each meeting's saved notes with `minutes.proposed.json`, the new notes that
  **Update notes** keeps for review. Update the notes of the meetings in your list, run the check with
  `--proposed`, and then accept or reject the new notes in the app.
- `--details` lists every signal with its statement. `--json` prints everything as JSON.

## The signals

Each signal is a reason to read a statement, not a proof of an error. Lower is better, except where noted.

| Column | What it counts |
|---|---|
| Statements | Every line of the notes, in all sections (information only) |
| Summary chars | The length of the summary (information only) |
| Duplicates | Two statements that say the same thing, also across sections. A daily plan (Today) that repeats its task is intended and does not count |
| No moment | A statement without a transcript moment |
| Unknown moment | A moment that is not the start of a transcript segment |
| Weak support | Less than a quarter of the statement's words are said at its moments (a summary paragraph uses all its moments) |
| First moment | A statement whose only moment is in the first 15 seconds of the meeting |
| Decision then limit | A decision followed within a few segments by "само че", "но", "освен", "обаче" and similar words |
| Question said later | Half of an open question's words come again later: the meeting may have answered it |

The thresholds are in `app/notes_evaluation.py`. Change them only with a reason, because a changed threshold changes
every earlier result.
