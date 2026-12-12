# Airel

Monorepo for a tabletop-RPG campaign app.

- `api/`: Django + Strawberry GraphQL backend (Python 3.14, Postgres + pgvector, Redis, Celery). Serves GraphQL at `http://127.0.0.1:8000/graphql/`.
- `web/`: SvelteKit frontend. **Before working in `web/`, read `web/AGENTS.md`**: it has strict rules for Houdini data loading, Svelte 5 runes and the Vite+ (`vp`) toolchain.
- `.ideas/`: roadmap. `.ideas/improvement_plan.md` describes the RAG chat pipeline in depth; `.ideas/issues/` holds numbered work items.

## Running locally

`Procfile.dev` defines the dev processes with fixed ports: `api` (8000), `web` (5173), `worker` (Celery). Start them with `api/.venv/bin/honcho -f Procfile.dev start [api|web|worker]`; with no name, all three start. Postgres and Redis must already be running.

To see a change in the running app, signed in as a test user (Google sign-in can't be automated), use the `verify-ui` skill (`.claude/skills/verify-ui/SKILL.md`): `bin/verify-ui up|doctor|down` launches, checks and tears down the app, and `features/` holds a journey per main feature.

The frontend's `web/schema.graphql` is pulled from the running backend by Houdini. A change to a GraphQL type in `api/` usually needs matching query and UI changes in `web/`, so do both in the same change.

## Cloud sessions

**Before running the app or tests in a Claude Code cloud session, run `bash bin/cloud-session-start.sh` from the repo.** It prints one status line. It finishes almost at once when setup is done and Postgres and Redis are up. After a resume, the container restarts with no services, and the script starts them again in about 10 seconds. Details are in `/tmp/cloud-session-start.log`; `--force` reruns everything.

- **Environment setup script** (the Airel environment's settings): two lines that run `bin/cloud-setup.sh` from the checkout, so edit that file, not the environment. It runs only in a fresh container. It installs Postgres 18 + pgvector (needs `apt.postgresql.org` in the environment's allowed domains; without it, it falls back to 16), Chromium's libraries, `vp` and Python 3.14, then runs `bin/cloud-session-start.sh` so the app is ready when the session starts.
- **`bin/cloud-session-start.sh`** starts Postgres and Redis, writes placeholder `.env` files, installs dependencies when their lockfiles changed, migrates and seeds.
- **Hooks**: project threads run no hooks from `.claude/settings.json` (Claude there isn't a CLI session in the container), so neither the SessionStart hook nor the merge guard applies. Sessions started in the repo run both.

## Pull requests

Commit, push and open PRs only when the task asks for them. A PR you open stays open: the user reviews and merges every PR (a hook, `bin/block-pr-merge.sh`, blocks merge calls). For a PR that builds on another unmerged one, branch from that PR's branch and open the new PR against it.
