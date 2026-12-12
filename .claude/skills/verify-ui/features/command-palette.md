# Command palette

From any page, a signed-in user opens a search dialog, finds a character, place, item or command by name, and goes to it.

## Sub-features

- `palette-open` opens with Ctrl+K (Cmd+K on a Mac) or the sidebar's Search button.
- `palette-search` lists matching entities under "Scan results" as you type.
- `palette-go` opens the selected result with Enter.
- `palette-commands` lists commands when the query starts with `>`.

## How to get to it (user POV)

- Press Ctrl+K anywhere.
- Choose Search at the top of the sidebar.

## Driving it with browse.ts

Preconditions: the seed world, signed in as `dm` or `player`.

```sh
node scripts/browse.ts / --as dm --out-dir /tmp/verify-ui/evidence/palette --steps ../.claude/skills/verify-ui/features/command-palette.json
```

- **Open.** `{"press": "Control+k"}`. A `role=dialog` appears with focus in the query box.
- **Search.** `{"type": "Siraen"}`, then `{"expect": "role=dialog", "text": "Siraen"}`. Scan results list Siraen, Character.
- **Go.** `{"press": "Enter"}`. The URL becomes `/database/characters/<id>` and `role=heading[name="Siraen"]` shows.
- **Commands.** `{"type": ">"}` in an empty query lists commands instead of entities.

## Gotchas

- Results render uppercase through CSS; `expect … text` ignores case for that reason.
- The palette opens on Ctrl+K or Cmd+K; the step file uses `Control+k`, which works on every OS.
