"""
A stand-in for the OpenAI client, for development and verification without an
API key or network access. ``nucleus.ai.get_client`` returns it when
``settings.FAKE_AI`` is on, which settings only allow when DEBUG is.

Responses are the SDK's own types, so callers run unchanged:

- Chat completions answer with a short reply that repeats the question and
  quotes the start of the context it was given. With ``stream=True`` the reply arrives a
  few words at a time, with a usage chunk last, as the real API sends it.
- A question containing ``FAIL_TRIGGER`` raises ``openai.APIError``, so the
  failure path can be checked too.
- Embeddings are bag-of-words vectors, so semantic search ranks texts that
  share words with the query above those that don't.
"""

import hashlib
import math
import re
import time
from typing import Any, Iterable, Iterator

import httpx
import openai
from openai.types import CreateEmbeddingResponse
from openai.types.chat import ChatCompletion, ChatCompletionChunk

FAIL_TRIGGER = "[fake-error]"
EMBEDDING_DIMENSIONS = 1536  # rag_chat.models.ContentChunk.embedding
STREAM_DELAY_SECONDS = 0.05  # per chunk, so streaming is visible in the UI
CONTEXT_PREVIEW_LINES = 6


class FakeOpenAI:
    def __init__(self):
        self.chat = _Chat()
        self.embeddings = _Embeddings()

    @property
    def audio(self):
        raise NotImplementedError("FAKE_AI has no transcription; unset AIREL_FAKE_AI")


class _Chat:
    def __init__(self):
        self.completions = _Completions()


class _Completions:
    def create(
        self,
        *,
        model: str,
        messages: Iterable[dict],
        stream: bool = False,
        **_options: Any,
    ):
        messages = list(messages)
        question = _last_content(messages, "user")
        if FAIL_TRIGGER in question:
            raise openai.APIError(
                "Fake AI failure (question contained " + FAIL_TRIGGER + ")",
                request=httpx.Request("POST", "https://fake-ai.invalid/v1/chat"),
                body=None,
            )
        text = _answer(question, _last_content(messages, "assistant"))
        model = model or "fake-model"
        if stream:
            return _stream(text, model)
        return ChatCompletion.model_validate(
            {
                "id": "fake-completion",
                "object": "chat.completion",
                "created": int(time.time()),
                "model": model,
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "stop",
                        "message": {"role": "assistant", "content": text},
                    }
                ],
                "usage": _usage(text),
            }
        )


class _Embeddings:
    def create(self, *, model: str, input: str, **_options: Any):
        return CreateEmbeddingResponse.model_validate(
            {
                "object": "list",
                "model": model or "fake-embedding",
                "data": [
                    {"object": "embedding", "index": 0, "embedding": embed(input)}
                ],
                "usage": {"prompt_tokens": 0, "total_tokens": 0},
            }
        )


def embed(text: str) -> list[float]:
    """
    A bag-of-words unit vector: each word adds to one hashed dimension, so texts
    that share words score a positive cosine similarity, as related texts do
    with a real model. Deterministic, and only the words count.
    """
    vector = [0.0] * EMBEDDING_DIMENSIONS
    for word in re.findall(r"\w+", text.lower()) or [""]:
        digest = hashlib.sha256(word.encode()).digest()
        vector[int.from_bytes(digest[:4], "little") % EMBEDDING_DIMENSIONS] += 1.0
    norm = math.sqrt(sum(v * v for v in vector))
    return [v / norm for v in vector]


def _last_content(messages: list[dict], role: str) -> str:
    for message in reversed(messages):
        if message.get("role") == role and isinstance(message.get("content"), str):
            return message["content"]
    return ""


def _answer(question: str, context: str) -> str:
    """
    With no context (query rewrites, summaries) the answer is the question, so
    a rewrite keeps the user's words and retrieval still finds what they asked
    about. With context (Kozmo's answer), it quotes the context's first lines,
    which shows what retrieval found.
    """
    if not context:
        return question.strip()
    lines = [
        line.strip()
        for line in context.splitlines()
        if line.strip() and not line.startswith("===")
    ]
    quote = "\n".join(f"  {line}" for line in lines[:CONTEXT_PREVIEW_LINES])
    return (
        "Fake answer: AIREL_FAKE_AI is on, so no model was called.\n\n"
        f"You asked: {question.strip()}\n\n"
        f"The context retrieved for it begins:\n\n{quote}"
    )


def _usage(text: str) -> dict:
    tokens = len(text.split())
    return {"prompt_tokens": 0, "completion_tokens": tokens, "total_tokens": tokens}


def _stream(text: str, model: str) -> Iterator[ChatCompletionChunk]:
    def chunk(choices: list, usage: dict | None = None) -> ChatCompletionChunk:
        return ChatCompletionChunk.model_validate(
            {
                "id": "fake-completion",
                "object": "chat.completion.chunk",
                "created": int(time.time()),
                "model": model,
                "choices": choices,
                "usage": usage,
            }
        )

    words = text.split(" ")
    for i in range(0, len(words), 3):
        piece = " ".join(words[i : i + 3]) + (" " if i + 3 < len(words) else "")
        yield chunk([{"index": 0, "delta": {"content": piece}, "finish_reason": None}])
        time.sleep(STREAM_DELAY_SECONDS)
    yield chunk([{"index": 0, "delta": {}, "finish_reason": "stop"}])
    yield chunk([], usage=_usage(text))
