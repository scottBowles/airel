#!/bin/bash
# Setup script for the Claude Code cloud environment. The environment's own setup script is a
# two-line wrapper that runs this file from the checkout (see AGENTS.md, "Cloud sessions"), so
# edits here take effect in the next fresh container. Runs as root on Ubuntu 24.04 before the
# session starts, in fresh containers only (not when a session resumes). It installs system
# tools, then runs bin/cloud-session-start.sh (services, .env, dependencies, migrate, seed).
set -uo pipefail
export DEBIAN_FRONTEND=noninteractive

# PostgreSQL 18 + pgvector from the PGDG apt repo, to match production and local dev; the image
# ships 16. Ends with one cluster, 18/main on the default port 5432, which the session hook
# starts. If 18 can't be installed, falls back to pgvector for 16. ffmpeg is for transcription.
install_postgres() {
	# The image's postgresql-common ships the PGDG signing key; fetch it only if it's missing.
	# Needs apt.postgresql.org in the environment's network allowlist (else: the 16 fallback).
	local key=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
	{ [ -s "$key" ] || { install -d "${key%/*}" && curl -fsSo "$key" https://www.postgresql.org/media/keys/ACCC4CF8.asc; }; } &&
		echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt \
$(. /etc/os-release && echo "$VERSION_CODENAME")-pgdg main" >/etc/apt/sources.list.d/pgdg.list &&
		apt-get update -qq &&
		apt-get install -y -qq postgresql-18 postgresql-18-pgvector ffmpeg >/dev/null &&
		for v in $(pg_lsclusters -h | awk '{print $1}'); do pg_dropcluster --stop "$v" main; done &&
		pg_createcluster 18 main --port 5432 >/dev/null && return
	echo "cloud-setup: postgresql 18 install failed; using 16" >&2
	rm -f /etc/apt/sources.list.d/pgdg.list
	(apt-get update -qq && apt-get install -y -qq postgresql-16-pgvector ffmpeg >/dev/null) || echo "cloud-setup: pgvector install failed" >&2
}

# System libraries for headless Chromium (web/scripts/browse.ts, the verify-ui skill). The
# browser itself is preinstalled in the cloud image (see web/scripts/browse.ts); keep this
# version equal to web/package.json's.
install_chromium_deps() {
	npx -y playwright@1.64.1 install-deps chromium >/dev/null || echo "cloud-setup: chromium deps install failed" >&2
}

# Blender (official build, bundled Python with numpy) for headless modelling: blender -b -P
# script.py. Not installed by default: nothing in the repo needs it (the planets come from
# tools/planets), and it's several hundred MB per session. Install it in a session that does
# need it (a ship model, say) with: bin/cloud-setup.sh blender. Needs download.blender.org in
# the network allowlist.
install_blender() {
	apt-get install -y -qq libgl1 libsm6 libx11-6 libxext6 libxfixes3 libxi6 libxkbcommon0 libxrender1 >/dev/null &&
		curl -fsSL https://download.blender.org/release/Blender5.3/blender-5.3.0-linux-x64.tar.xz | tar -xJ -C /opt &&
		ln -sfn /opt/blender-5.3.0-linux-x64 /opt/blender && ln -sf /opt/blender/blender /usr/local/bin/blender ||
		echo "cloud-setup: blender install failed" >&2
}

if [ "${1:-}" = blender ]; then
	install_blender
	exit 0
fi

REPO=$(cd "$(dirname "$0")/.." && pwd)

# Project threads start in the folder above the checkout, where the repo's CLAUDE.md doesn't
# load until a file in the repo is read. Import AGENTS.md into the user CLAUDE.md as well.
memory=$HOME/.claude/CLAUDE.md
mkdir -p "$HOME/.claude"
grep -qF "@$REPO/AGENTS.md" "$memory" 2>/dev/null ||
	printf '\n# Airel\nThe Airel repo is checked out at %s. Its instructions:\n@%s/AGENTS.md\n' "$REPO" "$REPO" >>"$memory"

# Both use apt, so they run one after the other.
{ install_postgres; install_chromium_deps; } &

# Vite+ (vp) toolchain for web/. The session hook pins it to the lockfile's version.
npm install -g --silent vite-plus || echo "cloud-setup: vite-plus install failed" >&2 &

# Python for api/ (see api/.python-version). Retried: the download has timed out (504) before.
install_python() {
	for attempt in 1 2 3; do
		uv python install 3.14 && return
		echo "cloud-setup: python 3.14 install attempt $attempt failed" >&2
		sleep $((attempt * 5))
	done
	echo "cloud-setup: python 3.14 install failed" >&2
}
install_python &

wait

# Project threads run no SessionStart hooks (Claude isn't a CLI session there), so do the
# per-session setup here, before the session starts. Its status line lands in the setup log.
CLAUDE_CODE_REMOTE=true bash "$REPO/bin/cloud-session-start.sh"
exit 0
