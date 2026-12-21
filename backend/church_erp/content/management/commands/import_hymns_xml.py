"""Import hymns into the database from an Android `strings.xml` export.

Examples:
    python manage.py import_hymns_xml /path/to/strings.xml --dry-run
    python manage.py import_hymns_xml /path/to/strings.xml --collection english
    python manage.py import_hymns_xml /path/to/strings.xml
"""
from collections import Counter
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from church_erp.content.hymn_xml import COLLECTIONS, parse_hymns_xml
from church_erp.content.models import Hymn
from church_erp.content.serializers import HymnSerializer


class Command(BaseCommand):
    help = "Import English, Chewa, and Tumbuka hymns from an Android strings.xml file."

    def add_arguments(self, parser):
        parser.add_argument("xml_path", help="Path to strings.xml")
        parser.add_argument(
            "--collection",
            choices=sorted(COLLECTIONS.keys()),
            help="Import only one hymn collection (default: all three).",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Parse and validate all hymns without writing to the database.",
        )

    def handle(self, *args, **options):
        path = Path(options["xml_path"])
        if not path.is_file():
            raise CommandError(f"File not found: {path}")

        collections = [options["collection"]] if options["collection"] else None
        hymns, warnings = parse_hymns_xml(path, collections=collections)

        for warning in warnings:
            self.stderr.write(self.style.WARNING(f"Warning: {warning}"))

        # Validate every hymn through HymnSerializer's field validators before touching the DB.
        serializer = HymnSerializer()
        by_collection = Counter()
        for item in hymns:
            serializer.validate_collection(item.collection)
            serializer.validate_number(item.number)
            item.title = serializer.validate_title(item.title)
            item.verses = serializer.validate_verses(item.verses)
            if not item.verses:
                raise CommandError(f"{item.collection} #{item.number} has no verses after cleaning.")
            by_collection[item.collection] += 1

        if options["dry_run"]:
            summary = ", ".join(f"{col}: {by_collection[col]}" for col in sorted(by_collection))
            self.stdout.write(
                self.style.SUCCESS(f"Dry run OK: {len(hymns)} hymns valid ({summary}), {len(warnings)} warning(s).")
            )
            return

        created = 0
        updated = 0
        unchanged = 0
        with transaction.atomic():
            for item in hymns:
                existing = Hymn.objects.filter(collection=item.collection, number=item.number).first()
                if existing is None:
                    Hymn.objects.create(
                        collection=item.collection,
                        number=item.number,
                        title=item.title,
                        verses=item.verses,
                        chorus=item.chorus,
                        notes=item.notes,
                    )
                    created += 1
                elif (
                    existing.title != item.title
                    or existing.verses != item.verses
                    or existing.chorus != item.chorus
                    or existing.notes != item.notes
                ):
                    existing.title = item.title
                    existing.verses = item.verses
                    existing.chorus = item.chorus
                    existing.notes = item.notes
                    existing.save(update_fields=["title", "verses", "chorus", "notes", "updated_at"])
                    updated += 1
                else:
                    unchanged += 1

        summary = ", ".join(f"{col}: {by_collection[col]}" for col in sorted(by_collection))
        self.stdout.write(
            self.style.SUCCESS(
                f"Imported {len(hymns)} hymns ({summary}): "
                f"{created} created, {updated} updated, {unchanged} unchanged."
            )
        )
