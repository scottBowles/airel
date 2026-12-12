---
name: verify-ui
description: Verify a change in the running Airel web app, signed in without Google. Use after changing anything a page shows (web/ components, routes, styles, or GraphQL data the UI reads), when asked to check, screenshot or demo a page, or before saying UI work is done.
---

# Verify a change in the running web app

The proof is the page itself: the changed page loads, shows the change, and has no new console errors or failed requests. Tests and `vp check` don't count as UI proof.

## 1. Servers up

- **api** on 8000 and **web** on 5173 (`Procfile.dev`). With the Browser pane: `preview_start` with `api`, then `web` (`.claude/launch.json`). Without it: `api/.venv/bin/honcho -f Procfile.dev start api web` in the background.
- Done when `curl -s localhost:8000/healthcheck/` prints `OK` and `curl -so /dev/null -w '%{http_code}' localhost:5173/` prints `200`.

## 2. Sign-in users

`api/.venv/bin/python api/manage.py seed_dev` (idempotent). It ensures two users with no password, **dm** (staff, superuser) and **player** (plain user), and on an empty database also a small world: races, places, characters, items, an artifact and three game logs. A database with real logs (a local copy of production) gets only the users.

## 3. Look at the page

Pick the user the change is about: **dm** for editing and staff-only UI, **player** for what players see, `anon` for signed-out pages.

**Browser pane (desktop app).** Get tokens with `api/.venv/bin/python api/manage.py dev_login dm --json`. On a page of `http://localhost:5173`, set both as cookies, then navigate:

```js
document.cookie = 'access_token=<access_token>; path=/; SameSite=Strict';
document.cookie = 'refresh_token=<refresh_token>; path=/; SameSite=Strict';
location.href = '/database/characters';
```

The web app renews the 5-minute access token from the refresh token (7 days), so this lasts the session. Signed in, the sidebar footer shows the username and clearance.

**Headless (cloud sessions, no pane).** From `web/`:

```sh
node scripts/browse.ts /database/characters --as dm --out /tmp/characters.png
```

It signs in, loads the page, saves a screenshot and prints status, title, console errors, failed requests and visible text. Options: `--as dm|player|anon`, `--width 390` for phone width, `--full-page`, `--max-text`. Read the screenshot to look at it.

Chromium: it uses Playwright's own browser when installed, else `$BROWSE_CHROMIUM_PATH`, else a Chromium preinstalled under `$PLAYWRIGHT_BROWSERS_PATH` (default `/opt/pw-browsers`; cloud sessions use this, since the proxy blocks Playwright's download host). `node scripts/browse.ts --check-browser` prints which one launches. Locally, if none is found: `vp exec playwright install chromium --only-shell`.

## 4. Drive it

A change to anything a user does (a dialog, a shortcut, a form, a 3D control) needs the action and its result, not just the loaded page. `browse.ts --steps` runs a JSON list of steps after the load and saves a screenshot after each into `--out-dir`, so you get before and after:

```sh
node scripts/browse.ts / --as dm --out-dir /tmp/verify/palette --steps - <<'JSON'
[
	{ "press": "Control+k", "shot": "palette-open" },
	{ "type": "Siraen", "shot": false },
	{ "expect": "role=dialog", "text": "Siraen", "shot": "results" },
	{ "press": "Enter", "shot": false },
	{ "expect": "role=heading[name=\"Siraen\"]", "shot": "character-page" }
]
JSON
```

Each step has one action. Selectors are Playwright selectors: use roles and accessible names (`role=button[name="Go to…"]`, `role=dialog[name="Bodies"] >> role=button[name="Gonhirrim"]`), then `text=`, then attributes like `[placeholder*="SEARCH"]`; avoid CSS paths and coordinates except on a canvas.

| Step | Does |
| --- | --- |
| `{"click": sel}` | click (`"button": "right"`, `"count": 2`) |
| `{"fill": sel, "value": "…"}` | replace an input's text |
| `{"type": "…"}` | type into whatever has focus |
| `{"press": "Enter"}` | a key or chord (`Control+k`, `Escape`); into `"on": sel` if given |
| `{"hover": sel}`, `{"goto": "/path"}` | hover; navigate |
| `{"wait": sel}` or `{"wait": 1500}` | until visible, or milliseconds |
| `{"waitUrl": "/database/"}` | until the URL contains it |
| `{"expect": sel, "text": "…", "count": n}` | assert visible; text matches ignoring case (CSS uppercases a lot here) |
| `{"gone": sel}` | assert hidden or removed |
| `{"drag": [[x1,y1],[x2,y2]], "on": "canvas"}` | mouse drag; points relative to `on` (orbit a 3D view) |
| `{"wheel": -800, "on": "canvas"}` | wheel at the middle of `on` (zoom a 3D view); `"at": [x,y]` for a point |
| `{"eval": "js expr"}`, `{"aria": sel}` | print a page value; print an ARIA snapshot (lists a menu's options) |
| `{"shot": "name"}` | screenshot only |

Any step takes `"shot": "name"` to name its screenshot or `false` to skip it, and `"timeout": ms` (default `--timeout 5000`). The output lists each step with `ok`/`FAIL`, its time, its screenshot, the URL when it changed, and the console errors and failed requests it caused. The first failing step stops the run with exit code 1 and a `NN-FAILED.png`.

Journeys for the main features, with ready step files, are in [features/](features/README.md). Run the one for the feature you changed; when you add or change a user path, update its file.

## 5. Report

Done when you've looked at every page the change touches (and phone width when layout changed), driven every interaction the change touches, each shows the change, and console errors and failed requests are none, or the same as before the change. Report what you checked, as whom, and anything you couldn't check. Attach the key screenshots when the change is visual: for an interaction, the before and after.

Stop the servers you started (`kill` the honcho PID you launched, never by name). Screenshots stay in `--out-dir`.

`seed_dev` and `dev_login` refuse to run unless Django's `DEBUG` is on. `api/website/settings.py` turns it off when `COOLIFY_URL` is set, as Coolify sets it in production.
