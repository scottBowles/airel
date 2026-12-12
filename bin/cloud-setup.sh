#!/bin/bash
# Setup script for the Claude Code cloud environment. The environment's own setup script is a
# two-line wrapper that runs this file from the checkout (see AGENTS.md, "Cloud sessions"), so
# edits here take effect in the next fresh container. Runs as root on Ubuntu 24.04 before the
# session starts. It installs system tools and registers the repo's hooks for the user (below);
# per-session project setup (services, .env, dependencies) is bin/cloud-session-start.sh.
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

# Project threads and some other cloud sessions start in the folder above the checkout, so the
# repo's .claude/settings.json (its SessionStart setup and PreToolUse guards) doesn't load. Copy
# its hooks into the user settings with absolute paths, so they run wherever the session starts,
# and import AGENTS.md into the user CLAUDE.md. Where the repo is the project too, the hooks run
# twice: cloud-session-start.sh runs once per container, and the guards are harmless twice.
install_user_settings() {
	local repo settings=$HOME/.claude/settings.json memory=$HOME/.claude/CLAUDE.md
	repo=$(cd "$(dirname "$0")/.." && pwd) || return
	mkdir -p "$HOME/.claude"
	[ -s "$settings" ] || echo '{}' >"$settings"
	jq --arg dir "$repo" --slurpfile repo "$repo/.claude/settings.json" '
		.hooks = (reduce ($repo[0].hooks | to_entries[]) as $e (.hooks // {};
			.[$e.key] = ((.[$e.key] // []) + ($e.value | walk(if type == "string" then gsub("\\$CLAUDE_PROJECT_DIR"; $dir) else . end)) | unique)))
	' "$settings" >"$settings.tmp" && mv "$settings.tmp" "$settings" || echo "cloud-setup: user hooks install failed" >&2
	grep -qF "@$repo/AGENTS.md" "$memory" 2>/dev/null ||
		printf '\n# Airel\nThe Airel repo is checked out at %s. Its instructions:\n@%s/AGENTS.md\n' "$repo" "$repo" >>"$memory"
}
install_user_settings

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
exit 0
