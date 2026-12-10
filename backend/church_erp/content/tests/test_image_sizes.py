"""Photos saved in several sizes so each screen downloads what it needs (T11)."""
import io
from datetime import date, time
from unittest import mock

from django.conf import settings
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APITestCase

from church_erp.accounts.models import User
from church_erp.content.image_sizes import delete_photo, save_photo, sizes_of, srcset, thumb
from church_erp.content.models import Activity, ActivityPhoto, PageContent, Project
from church_erp.core.models import Minister
from church_erp.core.tests.helpers import make_branch

IN_MEMORY = {**settings.STORAGES, "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"}}


def picture(size=(2000, 1000), fmt="JPEG", mode="RGB", colour="navy", name=None):
    data = io.BytesIO()
    Image.new(mode, size, colour).save(data, fmt)
    return SimpleUploadedFile(name or f"photo.{fmt.lower()}", data.getvalue(), content_type=f"image/{fmt.lower()}")


def stored_size(name):
    with default_storage.open(name) as stored, Image.open(stored) as img:
        return img.size


@override_settings(STORAGES=IN_MEMORY)
class SaveAndDeletePhotoTests(SimpleTestCase):
    def test_large_upload_saves_main_and_both_smaller_copies_keeping_aspect_ratio(self):
        name = save_photo(picture(size=(2000, 1000)), 1600, "item_photos")
        self.assertRegex(name, r"^item_photos/[0-9a-f]{32}_1600\.webp$")

        stem = name[: -len(".webp")]
        copy_480 = f"{stem}_480.webp"
        copy_960 = f"{stem}_960.webp"

        self.assertTrue(default_storage.exists(name))
        self.assertTrue(default_storage.exists(copy_480))
        self.assertTrue(default_storage.exists(copy_960))

        self.assertEqual(stored_size(name), (1600, 800))
        self.assertEqual(stored_size(copy_480), (480, 240))
        self.assertEqual(stored_size(copy_960), (960, 480))

    def test_copies_are_never_enlarged(self):
        medium = save_photo(picture(size=(700, 700)), 1600, "item_photos")
        self.assertRegex(medium, r"^item_photos/[0-9a-f]{32}_700\.webp$")
        medium_stem = medium[: -len(".webp")]
        self.assertTrue(default_storage.exists(medium))
        self.assertTrue(default_storage.exists(f"{medium_stem}_480.webp"))
        self.assertFalse(default_storage.exists(f"{medium_stem}_960.webp"))
        self.assertEqual(stored_size(f"{medium_stem}_480.webp"), (480, 480))

        small = save_photo(picture(size=(400, 300)), 1600, "item_photos")
        self.assertRegex(small, r"^item_photos/[0-9a-f]{32}_400\.webp$")
        small_stem = small[: -len(".webp")]
        self.assertTrue(default_storage.exists(small))
        self.assertFalse(default_storage.exists(f"{small_stem}_480.webp"))
        self.assertFalse(default_storage.exists(f"{small_stem}_960.webp"))

    def test_sizes_of_srcset_and_thumb_on_new_old_and_empty_names(self):
        hex32 = "a" * 32
        new_name = f"page_images/{hex32}_1600.webp"
        old_name = f"page_images/{hex32}.webp"
        url_for = lambda n: f"https://cdn.example/{n}"

        self.assertEqual(
            sizes_of(new_name),
            [
                (480, f"page_images/{hex32}_1600_480.webp"),
                (960, f"page_images/{hex32}_1600_960.webp"),
                (1600, new_name),
            ],
        )
        self.assertEqual(
            srcset(new_name, url_for),
            f"https://cdn.example/page_images/{hex32}_1600_480.webp 480w, "
            f"https://cdn.example/page_images/{hex32}_1600_960.webp 960w, "
            f"https://cdn.example/page_images/{hex32}_1600.webp 1600w",
        )
        self.assertEqual(thumb(new_name), f"page_images/{hex32}_1600_480.webp")

        self.assertEqual(sizes_of(old_name), [])
        self.assertEqual(srcset(old_name, url_for), "")
        self.assertEqual(thumb(old_name), old_name)

        self.assertEqual(sizes_of(""), [])
        self.assertEqual(srcset("", url_for), "")
        self.assertEqual(thumb(""), "")

    def test_delete_photo_removes_main_and_copies_and_handles_old_style_name(self):
        name = save_photo(picture(size=(2000, 1000)), 1600, "page_images")
        files = [variant for _w, variant in sizes_of(name)]
        self.assertEqual(len(files), 3)
        for f in files:
            self.assertTrue(default_storage.exists(f))

        delete_photo(name)
        for f in files:
            self.assertFalse(default_storage.exists(f))

        old_name = default_storage.save(f"page_images/{'b' * 32}.webp", SimpleUploadedFile("x.webp", b"webp"))
        self.assertTrue(default_storage.exists(old_name))
        delete_photo(old_name)
        self.assertFalse(default_storage.exists(old_name))

    def test_failed_copy_save_deletes_main_file_and_raises(self):
        saved_names = []
        real_save = default_storage.save

        def fail_on_second(name, content, *args, **kwargs):
            if saved_names:
                raise OSError("disk full")
            stored = real_save(name, content, *args, **kwargs)
            saved_names.append(stored)
            return stored

        with mock.patch.object(default_storage, "save", side_effect=fail_on_second):
            with self.assertRaises(OSError):
                save_photo(picture(size=(2000, 1000)), 1600, "item_photos")

        self.assertEqual(len(saved_names), 1)
        self.assertFalse(default_storage.exists(saved_names[0]))


@override_settings(STORAGES=IN_MEMORY)
class ImageSizesApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.branch = make_branch("alpha")
        cls.editor = User.objects.create_user(
            "editor", password="pw", is_staff=True, branch=cls.branch, role="content_editor",
        )
        cls.national = User.objects.create_user(
            "national", password="pw", is_staff=True, branch=None, role="super_admin",
        )

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)

    def test_api_answers_include_srcset_and_thumb(self):
        # 1. National page content answer has <key>_srcset
        self.client.force_authenticate(self.national)
        res = self.client.post(
            reverse("page-image", args=["national", "home", "youth_image"]),
            {"image": picture(size=(1600, 1000))},
            format="multipart",
        )
        self.assertEqual(res.status_code, 200)
        self.client.force_authenticate(None)
        pages = self.client.get(reverse("page-content", args=["national"])).data["pages"]
        self.assertIn("youth_image_srcset", pages["home"])
        self.assertIn(" 480w", pages["home"]["youth_image_srcset"])
        self.assertIn(" 960w", pages["home"]["youth_image_srcset"])
        self.assertIn(" 1200w", pages["home"]["youth_image_srcset"])

        # Branch hero image on branch detail also has hero_image_srcset
        self.client.force_authenticate(self.editor)
        res = self.client.post(
            reverse("page-image", args=["alpha", "home", "hero_image"]),
            {"image": picture(size=(1800, 1200))},
            format="multipart",
        )
        self.assertEqual(res.status_code, 200)
        self.client.force_authenticate(None)
        branch_data = self.client.get(reverse("branch-detail", args=["alpha"])).data
        self.assertIn(" 480w", branch_data["hero_image_srcset"])
        self.assertIn(" 960w", branch_data["hero_image_srcset"])
        self.assertIn(" 1800w", branch_data["hero_image_srcset"])

        # Old-style page image name produces "" srcset
        PageContent.objects.update_or_create(
            branch=None, page="home",
            defaults={"fields": {"youth_image": f"page_images/{'c' * 32}.webp"}},
        )
        from django.core.cache import cache
        cache.clear()
        pages_old = self.client.get(reverse("page-content", args=["national"])).data["pages"]
        self.assertEqual(pages_old["home"]["youth_image_srcset"], "")

        # 2. Item photo has srcset and thumb
        project = Project.objects.create(
            branch=self.branch, title="Roof", description="Fix roof", start_date=date(2026, 1, 1),
        )
        self.client.force_authenticate(self.editor)
        upload = self.client.post(
            reverse("staff-projects-photos", args=["alpha", project.pk]),
            {"image": picture(size=(1400, 900))},
            format="multipart",
        )
        self.assertEqual(upload.status_code, 201)
        photo = upload.data["photos"][0]
        self.assertIn(" 480w", photo["srcset"])
        self.assertIn(" 960w", photo["srcset"])
        self.assertIn(" 1400w", photo["srcset"])
        self.assertTrue(photo["thumb"].startswith("http"))
        self.assertTrue(photo["thumb"].endswith("_1400_480.webp"))

        # 3. Minister photo has photo_srcset
        minister = Minister.objects.create(branch=self.branch, name="Rev. Banda")
        m_upload = self.client.post(
            reverse("staff-ministers-photo", args=["alpha", minister.pk]),
            {"image": picture(size=(1000, 1000))},
            format="multipart",
        )
        self.assertEqual(m_upload.status_code, 200)
        self.client.force_authenticate(None)
        ministers = self.client.get(reverse("minister-list"), {"branch": "alpha"}).data
        rows = ministers["results"] if isinstance(ministers, dict) else ministers
        self.assertIn(" 480w", rows[0]["photo_srcset"])
        self.assertIn(" 800w", rows[0]["photo_srcset"])

        # 4. App events answer has thumb
        activity = Activity.objects.create(
            branch=self.branch, title="Camp", date=date(2026, 12, 20),
            start_time=time(9, 0), end_time=time(17, 0),
        )
        self.client.force_authenticate(self.editor)
        ev_upload = self.client.post(
            reverse("staff-activities-photos", args=["alpha", activity.pk]),
            {"image": picture(size=(1200, 800))},
            format="multipart",
        )
        self.assertEqual(ev_upload.status_code, 201)
        self.client.force_authenticate(None)
        app_events = self.client.get(reverse("app-events"), {"branch": "alpha"}).data["events"]
        ev_photo = app_events[0]["photos"][0]
        self.assertIn("thumb", ev_photo)
        self.assertTrue(ev_photo["thumb"].endswith("_1200_480.webp"))
        self.assertTrue(ev_photo["url"].endswith("_1200.webp"))
