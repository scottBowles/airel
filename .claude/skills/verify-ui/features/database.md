# Database records

The Database holds the campaign's characters, places, items, artifacts, associations and races. Anyone signed in browses lists and opens records; staff lock a record with Update record, edit it, and Commit or Discard.

## Sub-features

- `db-browse` lists a type's records with name and description (`/database/characters`, `/places`, `/items`, `/artifacts`, `/associations`, `/races`).
- `db-open` opens a record: heading, description, race, associations, images, and related items and logs.
- `db-edit` (staff) Update record locks it and shows EDITING, inputs replace the heading and description, Commit saves and unlocks.
- `db-discard` (staff) Discard drops edits and unlocks.
- `db-lock` another user's lock shows LOCKED BY <name> instead of Update record.

## How to get to it (user POV)

- Database in the sidebar (DAT-02), then a type, then a record.
- The command palette (search a name).
- A linked name on another record or a game log.

## Driving it with browse.ts

Preconditions: the seed world, signed in as `dm`. Teo Vance is `Q2hhcmFjdGVyOjI=` on a fresh seed.

```sh
node scripts/browse.ts /database/characters/Q2hhcmFjdGVyOjI= --as dm --out-dir /tmp/verify-ui/evidence/database --steps ../.claude/skills/verify-ui/features/database-edit.json
```

- **Open.** The page shows `role=heading[name="Teo Vance"]` and `role=button[name="UPDATE RECORD"]`.
- **Lock.** Click Update record, then `{"expect": "text=EDITING"}`. Commit and Discard appear.
- **Edit.** `{"fill": "[placeholder=\"Description...\"]", "value": "… VERIFY-EDIT"}`, then click `role=button[name="Commit"]`; Update record comes back.
- **Second view.** `{"goto": "/database/characters"}` and `{"expect": "role=link[name=/Teo Vance/]", "text": "VERIFY-EDIT"}`: the list reads the saved value.
- **Restore.** Open Teo Vance again, lock, fill the original description, Commit, and `{"gone": "text=VERIFY-EDIT"}`.

## Gotchas

- The lock is a GraphQL mutation: Update record returns before EDITING shows, so expect `text=EDITING` before filling.
- The lock outlives the page. A run that stops after Update record leaves the record locked by dm, and the next run can't find the Update record button: run `bin/verify-ui down`, or click Discard.
- The name and description inputs have no labels; the description is `[placeholder="Description..."]`, the name is the first `main >> role=textbox`.
- Record ids are base64 GraphQL ids and depend on insert order. On another database, reach the record from the list by name.
- `player` sees no Update record button; that is the expected staff gate, not a failure.
