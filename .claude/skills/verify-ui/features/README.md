# Airel verification map

The maintained recipe for verifying each main feature of the web app. Read the matching file before driving, and run its step file with `web/scripts/browse.ts --steps` (see the verify-ui skill). Commands run from `web/`.

## Baseline

- `bin/verify-ui up` has run, or `bin/verify-ui doctor` passes on servers already up.
- The seed world exists: `seed_dev` on an empty database (characters Captain Ilsa Marrow, Teo Vance, Siraen; places Ostra › Calder › Port Veil; game logs Sessions 1–3). On a copy of production only the users exist and most journeys here fail at their first seed name.
- Step files assume the default 1280×800 viewport.
- Evidence goes to `/tmp/verify-ui/evidence/<feature>/`.

## Driving conventions

- Prefer roles and accessible names over CSS. `{"aria": "main"}` lists them when a handle is unknown.
- Start each journey from its listed URL and user; journeys don't depend on each other.
- A journey that changes data restores it before it ends. A journey that stops halfway can leave a record locked by dm: `bin/verify-ui down` releases it.
- A journey that fails because the environment lacks something reports the failure; the reason goes in that feature's Gotchas. Don't weaken the journey to make it pass, and don't report an entry point as verified through a different one.

## Features

| Feature | Start | As | Step file |
| --- | --- | --- | --- |
| [Command palette](command-palette.md) | `/` | dm | `command-palette.json` |
| [Database records](database.md): browse, open, edit | `/database/characters/Q2hhcmFjdGVyOjI=` | dm | `database-edit.json` |
| [Chronicle](chronicle.md): game logs and views | `/chronicle` | player | `chronicle.json` |
| [Kozmo](kozmo.md): AI chat over the archive | `/kozmo/new` | dm | `kozmo.json` |
| [Kozmo](kozmo.md): failed answer | `/kozmo/new` | dm | `kozmo-failure.json` |
| [Kozmo](kozmo.md): clearance gate | `/kozmo` | player | `kozmo-gate.json` |
| [Solar system](system.md): the 3D `/system` page | `/system` | any | `system.json` |
