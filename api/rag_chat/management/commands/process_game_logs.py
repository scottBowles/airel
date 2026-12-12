# rag_chat/management/commands/process_content.py

from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand

from rag_chat.content_processors import CONTENT_PROCESSORS
from rag_chat.models import ContentChunk
from rag_chat.tasks import (
    CONTENT_MODELS,
    cleanup_orphaned_chunks,
    get_content_model,
    get_content_object,
    get_content_objects,
    process_all_content,
    process_content,
)


class Command(BaseCommand):
    help = "Process various content types for RAG search"

    def add_arguments(self, parser):
        parser.add_argument(
            "--type",
            choices=list(CONTENT_PROCESSORS.keys()),
            help="Content type to process (gamelog, character, place, etc.)",
        )
        parser.add_argument(
            "--id",
            type=str,
            help="Process a specific object by ID",
        )
        parser.add_argument(
            "--all",
            action="store_true",
            help="Process all content of specified type(s)",
        )
        parser.add_argument(
            "--types",
            nargs="+",
            choices=[k for k in CONTENT_PROCESSORS.keys()],
            help="Multiple content types to process",
        )
        parser.add_argument(
            "--force",
            action="store_true",
            help="Force reprocessing even if already processed",
        )
        parser.add_argument(
            "--limit",
            type=int,
            help="Limit number of objects to process (for testing)",
        )
        parser.add_argument(
            "--sync",
            action="store_true",
            help="Run synchronously instead of using Celery (for testing)",
        )
        parser.add_argument(
            "--cleanup",
            action="store_true",
            help="Clean up orphaned chunks",
        )
        parser.add_argument(
            "--stats",
            action="store_true",
            help="Show content statistics",
        )

    def handle(self, *args, **options):
        if options["stats"]:
            self.show_stats()
            return

        if options["cleanup"]:
            self.handle_cleanup(options)
            return

        if options["id"] and options["type"]:
            self.handle_single_object(options)
        elif options["all"] or options["types"]:
            self.handle_batch_processing(options)
        else:
            self.stdout.write(
                self.style.ERROR(
                    "Please specify one of: --id with --type, --all, --types, --cleanup, or --stats"
                )
            )

    def handle_single_object(self, options):
        """Process a single object"""
        content_type = options["type"]
        object_id = options["id"]

        self.stdout.write(f"Processing {content_type} with ID: {object_id}")

        try:
            # Verify object exists first
            obj = self.get_object(content_type, object_id)
            if not obj:
                self.stdout.write(
                    self.style.ERROR(f"{content_type} with ID {object_id} not found")
                )
                return

            self.stdout.write(
                f"Found: {getattr(obj, 'name', getattr(obj, 'title', str(obj)))}"
            )

            if options["sync"]:
                result = process_content(content_type, object_id, options["force"])
            else:
                task = process_content.delay(content_type, object_id, options["force"])
                result = {"task_id": task.id, "status": "queued"}

            self.stdout.write(self.style.SUCCESS(f"Result: {result}"))

        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Error: {str(e)}"))

    def handle_batch_processing(self, options):
        """Process multiple objects"""
        if options["types"]:
            content_types = options["types"]
        elif options["type"]:
            content_types = [options["type"]]
        else:
            # Default to all main content types
            content_types = [
                "gamelog",
                "character",
                "place",
                "item",
                "artifact",
                "race",
                "association",
            ]

        self.stdout.write(f"Processing content types: {', '.join(content_types)}")

        if options["sync"]:
            self.handle_sync_batch(content_types, options)
        else:
            task = process_all_content.delay(
                content_types=content_types,
                force_reprocess=options["force"],
                limit=options["limit"],
            )
            self.stdout.write(
                self.style.SUCCESS(f"Queued batch processing task: {task.id}")
            )

    def handle_sync_batch(self, content_types, options):
        """Handle synchronous batch processing"""
        for content_type in content_types:
            self.stdout.write(f"\n--- Processing {content_type} ---")

            try:
                objects = self.get_objects_to_process(
                    content_type, options["force"], options["limit"]
                )
                total = len(objects)

                if total == 0:
                    self.stdout.write(f"No {content_type} objects to process")
                    continue

                self.stdout.write(f"Found {total} {content_type} objects to process")

                for i, obj in enumerate(objects, 1):
                    object_id = str(obj.id)
                    title = getattr(obj, "name", getattr(obj, "title", str(obj)))

                    self.stdout.write(f"Processing {i}/{total}: {title}")

                    result = process_content(content_type, object_id, options["force"])

                    status_style = (
                        self.style.SUCCESS
                        if result["status"] == "processed"
                        else self.style.WARNING
                    )
                    self.stdout.write(
                        f"  {status_style(result['status'])}: {result.get('message', '')}"
                    )

            except Exception as e:
                self.stdout.write(
                    self.style.ERROR(f"Failed to process {content_type}: {str(e)}")
                )

    def handle_cleanup(self, options):
        """Handle orphaned chunk cleanup"""
        self.stdout.write("Starting cleanup of orphaned chunks...")

        if options["sync"]:
            result = cleanup_orphaned_chunks()
        else:
            task = cleanup_orphaned_chunks.delay()
            result = {"task_id": task.id, "status": "queued"}

        self.stdout.write(self.style.SUCCESS(f"Cleanup result: {result}"))

    def show_stats(self):
        """Show content statistics"""
        from django.db.models import Count

        self.stdout.write(self.style.SUCCESS("=== Content Statistics ===\n"))

        # New ContentChunk statistics
        chunk_stats = (
            ContentChunk.objects.values("content_type__model")
            .annotate(count=Count("id"))
            .order_by("content_type__model")
        )

        self.stdout.write("Content Chunks by Type:")
        total_chunks = 0
        for stat in chunk_stats:
            count = stat["count"]
            total_chunks += count
            self.stdout.write(f"  {stat['content_type__model']}: {count}")

        self.stdout.write(f"\nTotal chunks: {total_chunks}")

        # Show available objects by type
        self.stdout.write("\nAvailable Objects by Type:")
        for content_type in CONTENT_MODELS:
            try:
                total_objects = get_content_model(content_type).objects.count()
                processed_objects = self.get_processed_object_count(content_type)

                self.stdout.write(
                    f"  {content_type}: {total_objects} total, {processed_objects} processed"
                )
            except Exception as e:
                self.stdout.write(f"  {content_type}: Error getting count - {str(e)}")

    def get_object(self, content_type, object_id):
        """Get a single object by type and ID"""
        return get_content_object(content_type, object_id)

    def get_objects_to_process(self, content_type, force_reprocess=False, limit=None):
        """Get objects that need processing"""
        return get_content_objects(content_type, force_reprocess, limit)

    def get_processed_object_count(self, content_type):
        """Get count of already processed objects"""
        model = get_content_model(content_type)
        if model is None:
            return 0
        return (
            ContentChunk.objects.filter(
                content_type=ContentType.objects.get_for_model(model)
            )
            .values("object_id")
            .distinct()
            .count()
        )
