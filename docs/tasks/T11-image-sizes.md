# T11: Photos in several sizes (automatic resizing for every screen)

**Requested by:** the owner, 2026-12-10 ("add auto image resizing and rescaling") · **Area:** backend + website + app · **Branch:** `task/T11` · **Depends on:** T08 (merged). Can run before or after T10.

## What already exists (don't redo)

- **On upload, photos are already shrunk twice.** The dashboard shrinks them in the browser first (`presbyterian-web/Utilities/imageUpload.mjs`, `shrinkImage`), so big phone photos aren't refused. The API then opens every photo, turns it the right way up, removes hidden data such as location, shrinks it to the field's largest side, and saves it as WebP (`backend/church_erp/content/page_images.py`, `prepared_image`).
- Largest sides today: page images use each field's `max_side` in the page schema; event and project photos 1600 px (`ITEM_PHOTO_SIDE`); minister photos 800 px (`MINISTER_PHOTO_SIDE`); media library photos 2560 px.

## Why

Each photo is stored in **one** size, and every screen downloads that size. A phone showing a 380 px wide card still downloads the 1600 or 2560 px photo. That's slow on mobile data and costs members data bundles. The app's event photo strip has the same problem.

## Decisions (don't change them)

1. **Two extra sizes, made at upload:** 480 px and 960 px wide, as WebP, at the same quality (`WEBP_QUALITY`). A size is only made if it's **smaller** than the photo itself; nothing is ever enlarged.
2. **The file name says which sizes exist**, so no database change is needed and nothing has to be looked up:
   - Main file: `<folder>/<hex>_<W>.webp`, where `W` is the main photo's real width in pixels.
   - Smaller copies: `<folder>/<hex>_<W>_480.webp` and `<folder>/<hex>_<W>_960.webp` (only the ones smaller than `W`).
   - A name that doesn't match this pattern (every photo uploaded before this task) simply has no smaller copies. It keeps working exactly as today. **No backfill, no migration.**
3. **The browser chooses.** Public website `<img>` tags get `srcset` and `sizes`, so each phone or computer downloads the smallest copy that looks sharp. The `src` stays the main file, as a fallback.
4. **Scope:** page images (heroes, logos and every image field in the page schema), event and project photos, and minister photos. **Not** the media library (its files are private and used in the dashboard), workspace documents, or the YouTube thumbnails.
5. When a photo is replaced or removed, its smaller copies are deleted too (quietly, like `delete_quietly`).

## Backend: `backend/church_erp/content/`

### 1. New `image_sizes.py`

```python
VARIANT_WIDTHS = (480, 960)
NAME_RE = re.compile(r"^(?P<stem>.+/[0-9a-f]{32})_(?P<width>\d+)\.webp$")

def save_photo(uploaded, max_side, folder):
    """Prepare the upload (prepared_image's checks and clean-up), save the main WebP as
    <folder>/<hex>_<W>.webp and each smaller copy, and return the main file's name.
    If any save fails, delete whatever was saved and re-raise."""

def sizes_of(name):
    """[(width, name), ...] smallest first, including the main file, or [] for an old-style name."""

def srcset(name, url_for):
    """"<url> 480w, <url> 960w, <url> <W>w" for a new-style name, "" for an old one or ""."""

def thumb(name):
    """The 480 copy's name if it exists, otherwise the name itself ("" stays "")."""

def delete_photo(name):
    """delete_quietly() the main file and every smaller copy."""
```

- Split `prepared_image` so `save_photo` can reuse its checks without opening the upload twice: add `prepared_pil(uploaded, max_side)` in `page_images.py` returning the clean, shrunk PIL image (all of today's checks and messages unchanged), and make `prepared_image` call it then encode. Every existing caller of `prepared_image` keeps working.
- Smaller copies are made from the clean main image with `Image.Resampling.LANCZOS`, keeping the aspect ratio (resize by width).

### 2. Use it

- `page_images.py` `replace_image` / `remove_image`: `save_photo(uploaded, spec["max_side"], "page_images")` and `delete_photo(previous)`.
- `staff_content.py`: item photos (`save_photo(..., ITEM_PHOTO_SIDE, "item_photos")`), the item-photo delete action, and minister photos (save, replace, remove) use `save_photo` / `delete_photo`. Also delete an item's photos' copies wherever today's code deletes the photo file when an item is deleted.
- Keep today's storage folder names.

### 3. Give the sizes to the readers

- `page_content.py` `with_image_links`: for every image field with a value, also add `<key>_srcset` (from `srcset(value, ...)`, same absolute-URL function as the link). Old-style names give `""`.
- `serializers.py` `PhotoSerializer`: add `srcset` and `thumb` (an absolute URL, the 480 copy or the main file).
- Minister answers that include `photo`: add `photo_srcset`.
- `api/app_content.py` (the app's event photos): each photo becomes `{"id", "url", "thumb"}`.

### 4. Tests: `content/tests/test_image_sizes.py` (write first, see them fail)

Use an in-memory storage (or `override_settings` with a temp `MEDIA_ROOT`) and Pillow-made images.
1. A 2000×1000 upload with `max_side=1600` saves `_1600.webp`, `_1600_480.webp`, `_1600_960.webp`; the copies are 480 and 960 wide with the same aspect ratio.
2. A 700×700 upload saves the main file and **only** the 480 copy; a 400×300 upload saves no copies.
3. `sizes_of` / `srcset` / `thumb` on a new-style name, on an old-style name (`page_images/<32 hex>.webp`) and on `""`.
4. `delete_photo` removes the main file and its copies; an old-style name deletes just the one file.
5. A failing copy save deletes the main file and raises (patch storage `save` to fail on the second call).
6. API: the page content answer has `<key>_srcset`; an item photo has `srcset` and `thumb`; the app's events answer has `thumb`.

**Mutation check (do, then undo):** let `save_photo` make a 960 copy even when `W` ≤ 960; test 2 must fail.

## Website: `presbyterian-web/`

- Every **public** `<img>` that shows one of these photos gets `srcSet={…_srcset || undefined}` and a `sizes` that matches its layout:
  - hero carousel slides (`components/UniversalComponents/hero-carousel.js`): `sizes="100vw"`;
  - the national home's feature images (`app/(national)/page.js`) and the branch home's cards (`app/[branch]/page.js`): `sizes="(max-width: 700px) 100vw, 33vw"` (check the CSS grid and adjust; say what you chose in the report);
  - minister photos and the event/project photo galleries (`app/[branch]/about/page.js`, `app/[branch]/projects-and-events/page.js`): sizes from their actual CSS width.
- Keep `src`, `alt`, `loading` and `fetchPriority` as they are. If `_srcset` is empty, render exactly what's rendered today.
- New pure helper `Utilities/imageSizes.mjs` with `imgSizeProps(srcset, sizes)` → `{ srcSet, sizes }` or `{}`, and `tests/imageSizes.test.mjs`.
- The dashboard previews may stay as they are.

## App: `mobile/`

- `screens/Events.jsx`, the event sheet's photo strip: `src={photo.thumb || photo.url}`.
- Tests: none needed beyond the existing suite (the change is one attribute).

## Acceptance checks

1. Backend, website and app tests and lint are clean; `makemigrations --check` reports no changes.
2. Locally: upload a large phone photo as an event photo and as a page hero. The storage folder has the main file plus the smaller copies, named as in decision 2. Replace the hero: the old main file **and** its copies are gone.
3. In a browser at 390 px wide, the branch home page downloads the 480 or 960 copy (Network panel), not the main file. A photo uploaded before this task still shows.

## Out of scope

The media library, workspace files, YouTube thumbnails, changing the largest sizes, and any backfill of old photos.
