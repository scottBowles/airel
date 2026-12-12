"""
nucleus.fake_ai stands in for OpenAI when settings.FAKE_AI is on. These tests
run it through nucleus.ai and through Kozmo's streaming endpoint, and check
that settings never turn it on without DEBUG.
"""

import gc
import importlib
import json
import os
from io import StringIO
from unittest import TestCase
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TransactionTestCase, override_settings

from character.models import Character
from nucleus import ai, fake_ai
from rag_chat.models import ChatMessage, ChatSession


def use_fake_ai(test_case):
    ai.get_client.cache_clear()
    test_case.addCleanup(ai.get_client.cache_clear)
    fake_on = override_settings(FAKE_AI=True)
    fake_on.enable()
    test_case.addCleanup(fake_on.disable)
    no_delay = patch.object(fake_ai, "STREAM_DELAY_SECONDS", 0)
    no_delay.start()
    test_case.addCleanup(no_delay.stop)


class FakeAiSettingTests(TestCase):
    def settings_with(self, environ):
        import website.settings

        with patch.dict(os.environ, environ):
            try:
                return importlib.reload(website.settings)
            finally:
                self.addCleanup(importlib.reload, website.settings)

    def test_on_in_development_when_asked(self):
        settings = self.settings_with({"AIREL_FAKE_AI": "1"})
        self.assertTrue(settings.DEBUG)
        self.assertTrue(settings.FAKE_AI)

    def test_never_on_in_production(self):
        for host in ("RENDER", "COOLIFY_URL"):
            with self.subTest(host=host):
                settings = self.settings_with({"AIREL_FAKE_AI": "1", host: "x"})
                self.assertFalse(settings.FAKE_AI)


class FakeAiThroughAiModuleTests(TestCase):
    def setUp(self):
        use_fake_ai(self)

    def test_client_is_the_fake(self):
        self.assertIsInstance(ai.get_client(), fake_ai.FakeOpenAI)

    def test_text_completion_echoes_the_question(self):
        # Query rewrites and summaries get the user's words back, so retrieval
        # still searches for what was asked.
        text = ai.chat_completion_text(
            [{"role": "user", "content": " Who is Teo? "}], model=None
        )
        self.assertEqual(text, "Who is Teo?")

    def test_stream_sends_the_answer_in_pieces_then_usage(self):
        chunks = list(
            ai.chat_completion(
                [
                    {"role": "system", "content": "You are Kozmo."},
                    {"role": "assistant", "content": "Teo Vance: a fixer."},
                    {"role": "user", "content": "Who is Teo?"},
                ],
                model=None,
                stream=True,
                stream_options={"include_usage": True},
            )
        )
        pieces = [c.choices[0].delta.content for c in chunks if c.choices]
        text = "".join(p for p in pieces if p)
        self.assertGreater(len(pieces), 3)
        self.assertIn("Fake answer", text)
        self.assertIn("Who is Teo?", text)
        self.assertIn("  Teo Vance: a fixer.", text)
        self.assertGreater(chunks[-1].usage.total_tokens, 0)

    def test_fail_trigger_raises_api_error(self):
        with self.assertRaises(ai.APIError):
            ai.chat_completion_text(
                [{"role": "user", "content": f"Who is Teo? {fake_ai.FAIL_TRIGGER}"}],
                model=None,
            )

    def test_embeddings_are_deterministic_unit_vectors(self):
        vector = ai.embed("Port Veil")
        self.assertEqual(len(vector), fake_ai.EMBEDDING_DIMENSIONS)
        self.assertAlmostEqual(sum(v * v for v in vector), 1.0)
        self.assertEqual(vector, ai.embed("Port Veil"))
        self.assertNotEqual(vector, ai.embed("Calder"))

    def test_transcription_is_refused_clearly(self):
        with self.assertRaises(NotImplementedError):
            ai.transcribe(StringIO(""))


@override_settings(DEBUG=True)
class KozmoStreamWithFakeAiTests(TransactionTestCase):
    """
    TransactionTestCase because retrieval runs on worker threads with their own
    database connections, which can't see a TestCase's uncommitted seed data.
    """

    def setUp(self):
        use_fake_ai(self)
        # Those threads' connections close when collected; without this the
        # test database can't be dropped at the end of the run.
        self.addCleanup(gc.collect)
        call_command("seed_dev", stdout=StringIO())
        self.dm = get_user_model().objects.get(username="dm")
        self.client.force_login(self.dm)
        self.session = ChatSession.objects.create(user=self.dm)

    def ask(self, message):
        response = self.client.post(
            "/api/chat/stream/",
            {"session_id": self.session.pk, "message": message},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        body = b"".join(response.streaming_content).decode()
        return [
            json.loads(line.removeprefix("data: "))
            for line in body.splitlines()
            if line.startswith("data: ")
        ]

    def test_answer_streams_and_is_saved_with_sources(self):
        events = self.ask("Who is Teo Vance?")

        tokens = [e["token"] for e in events if e["type"] == "token"]
        done = events[-1]
        self.assertGreater(len(tokens), 3)
        self.assertEqual(done["type"], "done")
        saved = ChatMessage.objects.get(pk=done["message_id"])
        self.assertEqual(saved.response, "".join(tokens))
        self.assertIn("Fake answer", saved.response)
        self.assertIn("A fixer with debts everywhere.", saved.response)
        teo = Character.objects.get(name="Teo Vance")
        self.assertIn(
            {"type": "character.character", "id": teo.pk}, done["sources"]["sources"]
        )

    def test_fail_trigger_streams_an_error_and_saves_nothing(self):
        events = self.ask(f"Who is Teo Vance? {fake_ai.FAIL_TRIGGER}")

        self.assertEqual(events[-1]["type"], "error")
        self.assertFalse(ChatMessage.objects.exists())
