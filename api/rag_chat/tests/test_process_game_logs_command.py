from io import StringIO
from unittest.mock import patch

from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import TestCase

from item.models import Item
from nucleus.models import GameLog
from rag_chat.models import ContentChunk

FIXED_VECTOR = [0.1] * 1536


@patch("rag_chat.tasks.get_embedding", return_value=FIXED_VECTOR)
class ProcessGameLogsSyncTests(TestCase):
    def setUp(self):
        self.item = Item.objects.create(name="Sword of Truth", description="A blade")
        # bulk_create: GameLog.save() fetches the log from Google Drive.
        (self.log,) = GameLog.objects.bulk_create(
            [
                GameLog(
                    url="https://docs.google.com/document/d/test-log-1/edit",
                    google_id="test-log-1",
                    title="Session 1",
                    full_text="The party found the Sword of Truth.",
                )
            ]
        )

    def run_command(self, *args):
        out = StringIO()
        call_command("process_game_logs", *args, stdout=out)
        return out.getvalue()

    def chunk_count(self, obj):
        return ContentChunk.objects.filter(
            content_type=ContentType.objects.get_for_model(obj), object_id=obj.pk
        ).count()

    def test_sync_processes_unchunked_objects(self, _embed):
        output = self.run_command("--types", "item", "gamelog", "--sync")

        self.assertNotIn("Failed", output)
        self.assertGreater(self.chunk_count(self.item), 0)
        self.assertGreater(self.chunk_count(self.log), 0)

    def test_sync_skips_already_chunked_objects(self, _embed):
        self.run_command("--types", "item", "--sync")
        other = Item.objects.create(name="Shield of Lies", description="A shield")

        output = self.run_command("--types", "item", "--sync")

        self.assertIn("Found 1 item objects to process", output)
        self.assertIn("Shield of Lies", output)
        self.assertGreater(self.chunk_count(other), 0)

    def test_force_reprocesses_chunked_objects(self, _embed):
        self.run_command("--types", "item", "--sync")

        output = self.run_command("--types", "item", "--sync", "--force")

        self.assertIn("Found 1 item objects to process", output)

    def test_stats_counts_chunks_by_type(self, _embed):
        self.run_command("--types", "item", "--sync")

        output = self.run_command("--stats")

        self.assertNotIn("Error", output)
        self.assertIn("item: 1 total, 1 processed", output)
        self.assertIn("gamelog: 1 total, 0 processed", output)
