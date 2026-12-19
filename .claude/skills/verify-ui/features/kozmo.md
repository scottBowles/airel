# Kozmo

Kozmo is the ship's AI: staff start a chat session, ask about the campaign, and get a streamed answer drawn from the logs and the Database.

## Sub-features

- `kozmo-sessions` lists past chat sessions at `/kozmo`, with New chat.
- `kozmo-ask` sends a question from `/kozmo/new`: a session is created, the URL becomes `/kozmo/<id>`, and the question shows as the session's title.
- `kozmo-answer` streams an answer into the conversation, and saves it to the session.
- `kozmo-gate` non-staff users see "Insufficient Clearance".

## How to get to it (user POV)

- Kozmo in the sidebar (AI-03), then New chat or Initialize session.
- The command palette's "Open Kozmo channel" command.

## Driving it with browse.ts

Preconditions: signed in as `dm`, and AI answers available: either `AIREL_FAKE_AI=1` in `api/.env` (cloud sessions set it; `bin/verify-ui doctor` says which), or a real `OPENAI_API_KEY` and network access to api.openai.com.

```sh
node scripts/browse.ts /kozmo/new --as dm --out-dir /tmp/verify-ui/evidence/kozmo --steps ../.claude/skills/verify-ui/features/kozmo.json
```

- **Ask.** Fill `role=textbox[name="Ask Kozmo anything..."]` with "Who is Teo Vance?" and press Enter in it. `{"waitUrl": "/kozmo/"}`: the session exists and its title is the question.
- **Answer.** `{"expect": "main", "text": "fixer", "timeout": 60000}`: the answer names him as a fixer. With fake AI the answer starts "Fake answer" and quotes the first lines of the context retrieval found, so "fixer" comes from his Database entry: this checks retrieval and streaming, not answer quality.
- **Saved.** `{"reload": true}`, then "fixer" again: the streamed answer was saved when the stream finished.

Two more journeys, each from its own start:

```sh
node scripts/browse.ts /kozmo/new --as dm --out-dir /tmp/verify-ui/evidence/kozmo-failure --steps ../.claude/skills/verify-ui/features/kozmo-failure.json
node scripts/browse.ts /kozmo --as player --out-dir /tmp/verify-ui/evidence/kozmo-gate --steps ../.claude/skills/verify-ui/features/kozmo-gate.json
```

- **Failure** (`kozmo-failure.json`, fake AI only). Ask a question containing `[fake-error]`: the model call raises `openai.APIError`, as a real outage does, and the stream ends with an error event. The answer slot shows a `role=alert` box, "Kozmo couldn't answer this question", with the error and a Try again button. Try again asks the same question, so it fails the same way; the page looks the same before and after, so check that the api log (`/tmp/verify-ui/servers.log`) shows a second `Streaming chat error`.
- **Gate** (`kozmo-gate.json`). `/kozmo` as `player` shows "Insufficient Clearance".

## Gotchas

- Fake AI (`api/nucleus/fake_ai.py`) answers every OpenAI call in-process: chat completions echo the question or quote the context, and embeddings are bag-of-words vectors, so semantic search ranks shared words. `seed_dev` embeds the seed world with them, which is how retrieval finds Teo Vance. Rows you add later get embedded only if the Celery worker runs.
- Without fake AI and without a real key (a placeholder `OPENAI_API_KEY`), the answer step fails: the api log (`/tmp/verify-ui/servers.log`) shows `Streaming chat error: Connection error.`
- Every run creates a chat session for dm; they accumulate in `/kozmo`.
