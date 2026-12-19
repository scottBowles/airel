#!/bin/bash
# SessionStart hook (.claude/settings.json). Cloud sessions only; exits at once anywhere else.
# Starts Postgres and Redis, writes placeholder .env files, installs api/ and web/ dependencies
# when their manifests changed, migrates and seeds the database, and checks headless Chromium. System tools come from bin/cloud-setup.sh.
# Its stdout reaches the agent's context, so it ends with a one-line status; details go to $LOG.
# It runs from bin/cloud-setup.sh (fresh containers, including project threads, which run no
# hooks) and from the repo's SessionStart hook (sessions that start in the repo). A resumed
# session restarts the container with no services and runs neither, so `bin/verify-ui up` and
# `manage.py test` run it too (or run it by hand). When it has already run and Postgres and Redis are up, it
# only reprints its status line; otherwise the rerun is quick, as dependencies are cached.
# --force always runs it all.
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
# The repo is this script's parent; the caller's folder may not be the repo.
cd "$(dirname "$0")/.." || exit 1

LOG=/tmp/cloud-session-start.log
STATUS=/tmp/cloud-session-start.status
exec 9>/tmp/cloud-session-start.lock
flock -w 900 9 # a concurrent run waits, then reprints this one's status
if [ "${1:-}" != --force ] && [ -s "$STATUS" ] && pg_isready -q -h 127.0.0.1 && redis-cli ping >/dev/null 2>&1; then
	cat "$STATUS"
	exit 0
fi
exec 3>&1 >"$LOG" 2>&1 # keep stdout (fd 3) for the status line; everything else to the log
failed=()
log() { echo "cloud-session-start: $*"; failed+=("$*"); }
sudo_() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }
as_pg() { sudo_ su postgres -c "$1"; }
hash_of() { cat "$@" 2>/dev/null | sha256sum | cut -d' ' -f1; }

# Services. The cloud cache keeps files, not processes, so start them every session.
# 3>&- 9>&-: the daemons would otherwise inherit the caller's stdout and the lock, holding
# them open for the container's life (the caller never sees EOF; the next run never gets the lock).
sudo_ service postgresql start >/dev/null 3>&- 9>&- || log "postgresql failed to start"
sudo_ service redis-server start >/dev/null 3>&- 9>&- || log "redis failed to start"

# Database: a superuser role, so tests can create their database and the vector extension.
as_pg "psql -tAc \"SELECT 1 FROM pg_roles WHERE rolname='airel'\"" | grep -q 1 ||
	as_pg "psql -qc \"CREATE ROLE airel LOGIN SUPERUSER PASSWORD 'airel'\"" || log "role create failed"
as_pg "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='airel'\"" | grep -q 1 ||
	as_pg "createdb -O airel airel" || log "createdb failed"

# Placeholder env files. No real keys: OpenAI/R2/Google calls fail.
if [ ! -f api/.env ]; then
	cat >api/.env <<'EOF'
# Written by bin/cloud-session-start.sh for cloud sessions. Placeholder values only.
DATABASE_URL=postgres://airel:airel@127.0.0.1:5432/airel
REDIS_URL=redis://127.0.0.1:6379/0
SECRET_KEY=cloud-session-only
OPENAI_API_KEY=placeholder
AIREL_FAKE_AI=1
EOF
fi
# The key is a placeholder and api.openai.com is blocked, so answer AI calls with
# nucleus/fake_ai.py. Also added to an api/.env written before this line existed.
if grep -q '^OPENAI_API_KEY=placeholder$' api/.env && ! grep -q '^AIREL_FAKE_AI=' api/.env; then
	echo "AIREL_FAKE_AI=1" >>api/.env
fi
if [ ! -f web/.env ]; then
	cat >web/.env <<'EOF'
# Written by bin/cloud-session-start.sh for cloud sessions. Placeholder values only.
PUBLIC_GRAPHQL_ENDPOINT=http://127.0.0.1:8000/graphql/
EOF
fi

# api/ dependencies, reinstalled only when the lock, the project or this script change.
# uv sync installs the dev group too, removes packages uv.lock no longer lists, and
# recreates api/.venv when it's on another Python than api/.python-version.
api_hash=$(hash_of api/uv.lock api/pyproject.toml api/.python-version "$0")
if [ "$(cat api/.venv/.deps-hash 2>/dev/null)" != "$api_hash" ]; then
	if (cd api && uv sync -q --locked); then
		echo "$api_hash" >api/.venv/.deps-hash
	else
		log "api dependency install failed"
	fi
fi

# NLTK data that rag_chat loads at import time (same set as api/Dockerfile). NLTK refuses to
# download through a proxy unless NLTK_ALLOW_PROXIED_URLOPEN is set, and the downloader can
# exit 0 without the data, so check the directory afterwards.
if [ ! -d "$HOME/nltk_data/corpora/stopwords" ]; then
	NLTK_ALLOW_PROXIED_URLOPEN=1 api/.venv/bin/python -m nltk.downloader -q -d "$HOME/nltk_data" punkt punkt_tab averaged_perceptron_tagger averaged_perceptron_tagger_eng stopwords
	[ -d "$HOME/nltk_data/corpora/stopwords" ] || log "nltk data download failed"
fi

# web/ dependencies, same rule.
web_hash=$(hash_of web/package.json web/pnpm-lock.yaml "$0")
if [ "$(cat web/node_modules/.deps-hash 2>/dev/null)" != "$web_hash" ]; then
	if (cd web && vp install --frozen-lockfile >/dev/null); then
		# The global vp must match the locked vite-plus, or vp test breaks.
		locked=$(node -p "require('./web/node_modules/vite-plus/package.json').version")
		global=$(node -p "require('$(npm root -g)/vite-plus/package.json').version" 2>/dev/null)
		[ "$locked" = "$global" ] || sudo_ npm install -g --silent "vite-plus@$locked" || log "vite-plus $locked install failed"
		echo "$web_hash" >web/node_modules/.deps-hash
	else
		log "web dependency install failed"
	fi
fi

(cd api && .venv/bin/python manage.py migrate --noinput -v0) || log "migrate failed"
# Sign-in users dm and player plus a small world (the verify-ui skill).
(cd api && .venv/bin/python manage.py seed_dev) || log "seed_dev failed"

# Headless Chromium for web/scripts/browse.ts. The proxy blocks Playwright's download host, so
# browse.ts uses the Chromium preinstalled under $PLAYWRIGHT_BROWSERS_PATH; check it launches.
(cd web && node scripts/browse.ts --check-browser) || log "chromium check failed (node web/scripts/browse.ts --check-browser)"

# bin/cloud-setup.sh falls back to Postgres 16 when the PGDG repo is unreachable; production is 18.
pg_version=$(as_pg "psql -tAc 'SHOW server_version_num'" 2>/dev/null | cut -c1-2)
pg_note=
[ "$pg_version" = 18 ] || pg_note=" (not 18 as in production: bin/cloud-setup.sh fell back)"

# Houdini's generated runtime ($houdini), which vp check needs; vp dev/build/test also regenerate it.
(cd web && vp exec houdini generate) || log "houdini generate failed"

if [ ${#failed[@]} -eq 0 ]; then
	echo "Cloud session ready in $PWD: Postgres ${pg_version:-?}${pg_note} + pgvector, Redis, api/.venv, web/node_modules, migrations, seed users dm/player, Chromium, \$houdini runtime. To check UI, use the verify-ui skill. .env files hold placeholder keys only; AI calls get fake answers (AIREL_FAKE_AI=1)." >"$STATUS"
	cat "$STATUS" >&3
else
	# No status file, so the next run tries again.
	printf 'Cloud session setup in %s had failures (details in %s):\n' "$PWD" "$LOG" >&3
	printf -- '- %s\n' "${failed[@]}" >&3
fi
exit 0
