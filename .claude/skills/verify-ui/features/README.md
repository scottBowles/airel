# Airel verification map

Journeys for the web app's main features, each driven with `web/scripts/browse.ts --steps` (see the verify-ui skill). Run them from `web/`.

## Baseline

- api on 8000 and web on 5173 are up, and `manage.py seed_dev` has run on an empty database, so the seed world exists (characters Captain Ilsa Marrow, Teo Vance, Siraen; places Ostra, Calder, Port Veil).
- The step files assume the default 1280×800 viewport.
- A journey that fails because the seed data lacks something reports the failure; the reason goes in that feature's Gotchas. Don't weaken the journey to make it pass.

## Features

- [Command palette](command-palette.md): Ctrl+K search across entities and commands. Steps: `command-palette.json`.
- [Solar system](system.md): the 3D `/system` page, its camera and its controls. Steps: `system.json`.
