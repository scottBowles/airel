---
name: verify-ui
description: Verify a change in the running Airel web app (SvelteKit + Django GraphQL) by driving it like a user, signed in without Google, with before/after screenshots. Use after changing anything a page shows or does (web/ components, routes, styles, shortcuts, the 3D /system view, or GraphQL data the UI reads), when asked to check, screenshot or demo a page, or before saying UI work is done.
---

# Verify a change in the running web app

The proof is the app itself: you do what a user does, and the page shows the result, with no new console errors or failed requests. Tests and `vp check` don't count as UI proof.

The surface is the web UI at `http://localhost:5173`, backed by the GraphQL api on 8000. Commands below run from the repo root unless they say `web/`.

## 1. Launch

```sh
bin/verify-ui up
```

It migrates, runs `seed_dev`, starts **api** (8000) and **web** (5173) from `Procfile.dev` in the background, waits until the api answers GraphQL and the web serves `/` (about 25 s on a cold Vite), then runs the doctor. Postgres and Redis must already run. In a cloud session, first run `bash bin/cloud-session-start.sh` from the repo: it brings up Postgres, Redis, dependencies and the seed, and is instant when they are already up.

Ports are fixed, so only one instance can run. `up` refuses when something it didn't start already serves 8000 or 5173: run the doctor and use that instance, but don't stop it or mutate data you didn't seed.

With the desktop app's Browser pane you can start the same servers with `preview_start` `api`, then `web` (`.claude/launch.json`), and run `seed_dev` yourself.

**Seed.** `seed_dev` is idempotent. It ensures two password-less users, **dm** (staff, superuser) and **player** (plain user), and on an empty database a small world: races Human and Vashari, places Ostra › Calder › Port Veil › The Drowned Lantern, characters Captain Ilsa Marrow, Teo Vance and Siraen, items, an artifact and three game logs. A database with real game logs (a local copy of production) gets only the users.

## 2. Doctor

```sh
bin/verify-ui doctor
```

Read-only. Prints `ok`/`FAIL` for: api healthcheck, GraphQL answering, web serving `/`, dev sign-in for dm and player (which also proves `DEBUG` is on and the seed users exist), and headless Chromium launching; and says whether `bin/verify-ui up` started these servers. Exit 1 on any FAIL. Run it first whenever anything looks off.

## 3. Drive

Pick the user the change is about: **dm** for editing and staff-only UI (Kozmo, Update record), **player** for what players see, `anon` for signed-out pages.

**Headless (cloud sessions, no pane): `web/scripts/browse.ts`.** From `web/`, a page check:

```sh
node scripts/browse.ts /database/characters --as dm --out /tmp/verify-ui/evidence/characters.png
```

It signs in by cookie, loads the page, saves a screenshot and prints status, title, console errors and warnings, failed requests and visible text. Options: `--as dm|player|anon`, `--width 390` for phone width, `--full-page`, `--max-text`, `--timeout` (ms per step, default 5000). Read the screenshot to look at it.

An interaction needs the action and its result, not just the loaded page. `--steps` runs a JSON list of steps after the load and saves a screenshot after each into `--out-dir` (`00-load.png`, `01-<step>.png`, ...):

```sh
node scripts/browse.ts / --as dm --out-dir /tmp/verify-ui/evidence/palette --steps - <<'JSON'
[
	{ "press": "Control+k", "shot": "palette-open" },
	{ "type": "Siraen", "shot": false },
	{ "expect": "role=dialog", "text": "Siraen", "shot": "results" },
	{ "press": "Enter", "shot": false },
	{ "expect": "role=heading[name=\"Siraen\"]", "shot": "character-page" }
]
JSON
```

Each step has one action. Selectors are Playwright selectors: use roles and accessible names (`role=button[name="Go to…"]`, `role=dialog[name="Bodies"] >> role=button[name="Gonhirrim"]`), then `text=`, then attributes like `[placeholder="Description..."]`; avoid CSS paths, and coordinates except on a canvas. `{"aria": "main"}` prints the page's roles and names when you need to find a handle.

| Step | Does |
| --- | --- |
| `{"click": sel}` | click (`"button": "right"`, `"count": 2`) |
| `{"fill": sel, "value": "…"}` | replace an input's text |
| `{"type": "…"}` | type into whatever has focus |
| `{"press": "Enter"}` | a key or chord (`Control+k`, `Escape`); into `"on": sel` if given |
| `{"hover": sel}`, `{"goto": "/path"}`, `{"reload": true}` | hover; navigate; reload the current URL (check what was saved) |
| `{"wait": sel}` or `{"wait": 1500}` | until visible, or milliseconds |
| `{"waitUrl": "/database/"}` | until the URL contains it |
| `{"expect": sel, "text": "…", "count": n}` | assert visible; text matches ignoring case (CSS uppercases a lot here) |
| `{"gone": sel}` | assert hidden or removed |
| `{"drag": [[x1,y1],[x2,y2]], "on": "canvas"}` | mouse drag; points relative to `on` (orbit a 3D view) |
| `{"wheel": -800, "on": "canvas"}` | wheel at the middle of `on` (zoom a 3D view); `"at": [x,y]` for a point |
| `{"eval": "js expr"}`, `{"aria": sel}` | print a page value; print an ARIA snapshot |
| `{"shot": "name"}` | screenshot only |

Any step takes `"shot": "name"` to name its screenshot or `false` to skip it, and `"timeout": ms`. The output lists each step with `ok`/`FAIL`, its time, its screenshot, the URL when it changed, and the console errors and failed requests it caused. The first failing step stops the run with exit code 1 and `NN-FAILED.png`.

### Motion, phones and slow devices

A screenshot can't show a bug that lives between frames: a jump, a flicker, a transition that overshoots. Capture the frames instead.

| Step | Does |
| --- | --- |
| `{"frames": 12, "every": 100}` | Pauses page time, then 12 times advances it 100 ms and screenshots: deterministic, however slow the machine. Drives JS time (`Date`, `performance.now`, timers, `requestAnimationFrame`, so Threlte/three.js) and CSS transitions and Web Animations. |
| `{"record": 3000, "fps": 10}` | Real-time CDP screencast for 3 s, at most 10 frames a second: what a user on this machine would see, jank included. |
| `{"pause": true}`, `{"tick": 16}`, `{"resume": true}` | Freeze page time, advance it by ms (one frame is about 16), let it run again. |

Each `frames` or `record` step writes `NN-<shot>/frame-000.png ...`, a labelled `contact-sheet.png` (read this first: it shows the whole sequence at once) and `animation.gif`, and prints the time of every frame. Read single frames for detail. Name them with `"shot"`; they replace the step's usual screenshot.

Run options:

- `--device "iPhone 13"` emulates a phone (any [Playwright device](https://playwright.dev/docs/emulation#devices) name: viewport, pixel ratio, touch, user agent). An unknown name lists close ones.
- `--cpu-throttle 4` slows the page's main thread 4x (6 is a low-end phone). Under SwiftShader WebGL is already slow and runs outside that thread.
- `--network slow-3g|fast-3g|4g|offline` throttles requests. The dev server sends hundreds of unbundled modules, so a load on `fast-3g` takes about 90 s: emulate the network for data loading, not for page weight.
- `--video` records the whole run to `<out-dir>/video-frames/video.mp4` (needs `ffmpeg`, which cloud setup installs).

Catch an animation from its trigger: do the action with `"shot": false`, then `frames` straight after. For example the camera flight to a body on `/system` (1.8 s):

```sh
node scripts/browse.ts /system --as player --timeout 20000 --out-dir /tmp/verify-ui/evidence/flight --steps - <<'JSON'
[
	{ "wait": 3000, "shot": false },
	{ "click": "role=button[name=\"Go to…\"]", "shot": false },
	{ "click": "role=dialog[name=\"Bodies\"] >> role=button[name=\"Gonhirrim\"]", "shot": false },
	{ "frames": 12, "every": 150, "shot": "flight" },
	{ "resume": true, "shot": false },
	{ "expect": "header", "text": "Gonhirrim", "shot": false }
]
JSON
```

A tick runs every animation frame in it, so under SwiftShader a long `every` on a 3D page costs about 0.1 s per 16 ms of page time; the flight above takes about 30 s. After `frames` or `pause`, page time stays frozen until `resume`, so `wait` and `expect` steps that need the page to move must come after a `resume`.

**Browser pane (desktop app).** Get tokens with `api/.venv/bin/python api/manage.py dev_login dm --json`. On a page of `http://localhost:5173`, set both as cookies, then navigate:

```js
document.cookie = 'access_token=<access_token>; path=/; SameSite=Strict';
document.cookie = 'refresh_token=<refresh_token>; path=/; SameSite=Strict';
location.href = '/database/characters';
```

The web app renews the 5-minute access token from the refresh token (7 days), so this lasts the session. Signed in, the sidebar footer shows the username and clearance. Drive it with the pane's own tools, using the same handles as the step files.

**Chromium** for browse.ts: Playwright's own browser when installed, else `$BROWSE_CHROMIUM_PATH`, else a Chromium preinstalled under `$PLAYWRIGHT_BROWSERS_PATH` (default `/opt/pw-browsers`; cloud sessions use this, since the proxy blocks Playwright's download host). `node scripts/browse.ts --check-browser` prints which one launches. Locally, if none is found: `vp exec playwright install chromium --only-shell`.

## 4. Feature map

[features/](features/README.md) is the maintained recipe for each main feature: how a user reaches it, the steps that drive it, the end state that proves it, and its gotchas, with a ready step file. Run the journey for the feature you changed, through every entry point it lists. When you add or change a user path, update its file and step file in the same change. If the seed data lacks what a journey needs, report the failure and add the reason to that feature's Gotchas; don't weaken the journey to make it pass.

## 5. Evidence

Put screenshots and output under `/tmp/verify-ui/evidence/<feature>/` (`--out-dir`), which cleanup never touches. A proof:

- Drives the real user path: keys, clicks and pages, not GraphQL calls or internal setters.
- Shows the action and the resulting state: a before and an after screenshot, not only the final screen.
- Checks a mutation from a second view: after saving, load another page that reads the stored value (the list page after editing a record).
- Has no new console errors or failed requests, or the same as before the change.
- Covers phone width (`--width 390`) when layout changed.

Report what you drove, as whom, the result, and anything you couldn't check, and attach the key before/after screenshots when the change is visual.

## 6. Cleanup

```sh
bin/verify-ui down
```

It stops the servers `up` started (by the PID it recorded, never by name; it leaves alone servers it didn't start) and releases record locks held by dm or player, which a journey stranded between Update record and Commit leaves behind. Restore data a journey changed inside the journey itself (the database-edit journey puts the description back). Evidence under `/tmp/verify-ui/evidence/` stays.

`seed_dev` and `dev_login` (so `bin/verify-ui up` too) refuse to run unless Django's `DEBUG` is on. `api/website/settings.py` turns it off when `COOLIFY_URL` is set, as Coolify sets it in production.
