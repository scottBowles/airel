# Kozmo

Kozmo is the ship's AI: staff start a chat session, ask about the campaign, and get a streamed answer drawn from the logs and the Database.

## Sub-features

- `kozmo-sessions` lists past chat sessions at `/kozmo`, with New chat.
- `kozmo-ask` sends a question from `/kozmo/new`: a session is created, the URL becomes `/kozmo/<id>`, and the question shows as the session's title.
- `kozmo-answer` streams an answer into the conversation.
- `kozmo-gate` non-staff users see "Insufficient Clearance".

## How to get to it (user POV)

- Kozmo in the sidebar (AI-03), then New chat or Initialize session.
- The command palette's "Open Kozmo channel" command.

## Driving it with browse.ts

Preconditions: signed in as `dm`; for an answer, a real `OPENAI_API_KEY` in `api/.env` and network access to api.openai.com.

```sh
node scripts/browse.ts /kozmo/new --as dm --out-dir /tmp/verify-ui/evidence/kozmo --steps ../.claude/skills/verify-ui/features/kozmo.json
```

- **Ask.** Fill `role=textbox[name="Ask Kozmo anything..."]` with "Who is Teo Vance?" and press Enter in it. `{"waitUrl": "/kozmo/"}`: the session exists and its title is the question.
- **Answer.** `{"expect": "main", "text": "fixer", "timeout": 60000}`: the answer names him as a fixer.
- **Gate.** `/kozmo` as `player` shows "Insufficient Clearance".

## Gotchas

- In cloud sessions the answer step fails: `api/.env` holds a placeholder key and the network allowlist blocks api.openai.com. The api log (`/tmp/verify-ui/servers.log`) shows `Streaming chat error: Connection error.` Report the answer as unverified; the Ask step still proves the session flow.
- When the stream fails, the page shows no error: the question disappears and "Kozmo ready" returns, with no console error. Don't read the empty page as "still thinking".
- Every run creates a chat session for dm; they accumulate in `/kozmo`.
