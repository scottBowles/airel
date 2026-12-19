# Chronicle

The Chronicle lists the campaign's session logs, newest first, in a dozen visual views, and opens each log with its brief, synopsis, setting and the characters, places and items it mentions.

## Sub-features

- `chronicle-list` shows every log with date, title and brief (`/chronicle`, the Classic view).
- `chronicle-views` switches view from the "Chronicle views" nav (`?view=classic|control|voyage|starchart|timeline|saga|replay|postcards|threads|atlas|calendar|deck`).
- `chronicle-log` opens a log: heading, Set In, Brief, Synopsis, and a sidebar of linked entities.
- `chronicle-links` follows a linked entity to its Database record.
- `chronicle-edit` (staff) Update record on a log, as on Database records.

## How to get to it (user POV)

- Chronicle in the sidebar (LOG-01).
- A log listed under Logs on a Database record.
- The command palette (search a log title).

## Driving it with browse.ts

Preconditions: the seed world (three logs), any signed-in user.

```sh
node scripts/browse.ts /chronicle --as player --out-dir /tmp/verify-ui/evidence/chronicle --steps ../.claude/skills/verify-ui/features/chronicle.json
```

- **List.** `role=heading[name="CHRONICLE"]` and `{"expect": "role=link[name=/Session \\d/]", "count": 3}`.
- **Open a log.** Click `role=link[name=/Session 2: The Tide Compass/]`. The URL becomes `/chronicle/<id>` and the heading reads Session 2: The Tide Compass.
- **Follow a link.** Click `role=complementary >> role=link[name="Teo Vance"]`. The Teo Vance record opens.
- **Another view.** `{"goto": "/chronicle?view=timeline"}` and `{"expect": "main", "text": "Into the Deep"}`.

## Gotchas

- Seed logs point at `https://seed.airel.invalid/...`. Don't Commit an edit to a log: saving a GameLog fetches its Google Doc, which fails here.
- Each view lays out differently; the journey checks only that the timeline shows the newest log. Check the view you changed with its own screenshots.
