# Airel

Monorepo for a tabletop-RPG campaign app.

- `api/`: Django + Strawberry GraphQL backend (Python 3.14, Postgres + pgvector, Redis, Celery). Serves GraphQL at `http://127.0.0.1:8000/graphql/`.
- `web/`: SvelteKit frontend. **Before working in `web/`, read `web/AGENTS.md`**: it has strict rules for Houdini data loading, Svelte 5 runes and the Vite+ (`vp`) toolchain.
- `.ideas/`: roadmap. `.ideas/improvement_plan.md` describes the RAG chat pipeline in depth; `.ideas/issues/` holds numbered work items.

## Running locally

`Procfile.dev` defines the dev processes with fixed ports: `api` (8000), `web` (5173), `worker` (Celery). Start them with `api/.venv/bin/honcho -f Procfile.dev start [api|web|worker]`; with no name, all three start. Postgres and Redis must already be running.

To see a change in the running app, signed in as a test user (Google sign-in can't be automated), use the `verify-ui` skill (`.claude/skills/verify-ui/SKILL.md`).

The frontend's `web/schema.graphql` is pulled from the running backend by Houdini. A change to a GraphQL type in `api/` usually needs matching query and UI changes in `web/`, so do both in the same change.

## Cloud sessions

Claude Code cloud sessions (claude.ai/code, project threads) set themselves up; nothing to run by hand.

- **Environment setup script** (the Airel environment's settings): two lines that run `bin/cloud-setup.sh` from the checkout, so edit that file, not the environment. It installs Postgres 18 + pgvector (needs `apt.postgresql.org` in the environment's allowed domains; without it, it falls back to 16), Chromium's libraries, `vp` and Python 3.14. It also copies this repo's hooks from `.claude/settings.json` into the user's `~/.claude/settings.json` with absolute paths, and imports this file into `~/.claude/CLAUDE.md`, because project threads start in the folder above the checkout, where the repo's own settings and `CLAUDE.md` don't load.
- **SessionStart hook**: `bin/cloud-session-start.sh` starts Postgres and Redis, writes placeholder `.env` files, installs dependencies, migrates and seeds. It runs once per container (later runs reprint its status line) and prints one line saying ready or what failed; details are in `/tmp/cloud-session-start.log`.
- If that status line is missing or reports a failure, run `bash bin/cloud-session-start.sh --force` from the repo, then start the servers as in "Running locally".

## Pull requests

Commit, push and open PRs only when the task asks for them. A PR you open stays open: the user reviews and merges every PR (a hook, `bin/block-pr-merge.sh`, blocks merge calls). For a PR that builds on another unmerged one, branch from that PR's branch and open the new PR against it.
