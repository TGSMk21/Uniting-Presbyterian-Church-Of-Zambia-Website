# T11 Report: Photos in several sizes (automatic resizing for every screen)

## What changed per file

### Backend (`backend/church_erp/`)
- `content/page_images.py`: Split `prepared_pil(uploaded, max_side)` and `encode_webp(image)` out of `prepared_image(uploaded, max_side)` (keeping all existing size, pixel, format, EXIF orientation/stripping, transparency, and error-message checks unchanged; `prepared_image` delegates to `encode_webp(prepared_pil(...))`). Updated `replace_image` and `remove_image` to use `save_photo(..., "page_images")` and `delete_photo(...)`.
- `content/image_sizes.py` (new): Added `VARIANT_WIDTHS = (480, 960)`, `NAME_RE`, `save_photo`, `sizes_of`, `srcset`, `thumb`, and `delete_photo`. Saves the main WebP as `<folder>/<hex>_<W>.webp` and strictly smaller copies (`_480.webp`, `_960.webp`) resized with `Image.Resampling.LANCZOS` preserving aspect ratio, never enlarging; cleans up any already-saved files if a subsequent save raises. Old-style file names return `[]` from `sizes_of`, `""` from `srcset`, the original name from `thumb`, and delete only the single file in `delete_photo`.
- `content/staff_content.py`: Switched item photo uploads (`ITEM_PHOTO_SIDE`, `"item_photos"`) and minister photo uploads (`MINISTER_PHOTO_SIDE`, `"ministers"`) to `save_photo`, and switched all rollback, remove, replace, and `perform_destroy` clean-up paths to `delete_photo`. Added `photo_srcset` to staff `MinisterSerializer`.
- `content/page_content.py`: Updated `with_image_links` to emit `<key>_srcset` alongside each non-empty image field (using `srcset(value, ...)` with the same `image_link` helper; old-style names emit `""`).
- `content/serializers.py`: Added `srcset` and `thumb` (absolute URL, 480 copy or main file) to `PhotoSerializer`.
- `core/serializers.py`: Added `hero_image_srcset` and `logo_srcset` to `BranchSerializer`, and `photo_srcset` to public `MinisterSerializer`.
- `api/app_content.py`: Added `thumb` (480 copy URL when present, otherwise main URL) to each photo dict in `event_row`.
- `content/tests/test_image_sizes.py` (new): Added 6 tests covering 2000×1000 (`max_side=1600`) multi-size save & aspect ratio, 700×700 / 400×300 no-enlargement checks, `sizes_of`/`srcset`/`thumb` on new/old/empty names, `delete_photo` on new and old names, cleanup-and-raise on failing copy save, and API responses (`page-content`, `branch-detail`, item photo upload, public minister list, and `app-events`).
- `content/tests/test_page_images.py`, `content/tests/test_staff_people.py`: Updated the stored filename regex expectation to match the new `_<width>.webp` naming (`^page_images/[0-9a-f]{32}_\d+\.webp$` and `^ministers/[0-9a-f]{32}_\d+\.webp$`).
- `api/tests/test_app_events.py`: Updated the exact photo dict assertion in `test_most_recent_first_with_details_location_times_and_photos` to include `"thumb": photo.image.url`.

### Website (`presbyterian-web/`)
- `Utilities/imageSizes.mjs` (new): Added `imgSizeProps(srcset, sizes)` returning `{ srcSet, sizes }` when `srcset` is non-empty and `{}` otherwise.
- `tests/imageSizes.test.mjs` (new): Added 4 unit tests for `imgSizeProps` and srcset propagation through `pageFields`, `heroSlides`, `projectItem`, and `activityItem`.
- `Utilities/pageContent.mjs`: Updated `pageFields` to preserve `<key>_srcset` for image fields when an image override is present (leaving defaults with `""`).
- `Utilities/heroSlides.mjs`: Passed `imageSrcset` on `nationalSlides`, `branchSlides`, and `extraSlides`.
- `Utilities/projectItems.mjs`: Preserved `srcset` and `thumb` on photo items and exposed `coverSrcset` on `projectItem` and `activityItem`.
- `components/UniversalComponents/hero-carousel.js`: Applied `imgSizeProps(slide.imageSrcset, "100vw")` to `.hero-slide-photo`.
- `app/(national)/page.js`: Applied `imgSizeProps(f[`${id}_image_srcset`], "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw")` to fellowship card images.
- `app/[branch]/page.js`: Passed `hero_image_srcset: branch?.hero_image_srcset` into `pageFields` for the branch hero carousel, and applied `imgSizeProps(item.coverSrcset, "(max-width: 700px) 100vw, (max-width: 1050px) 50vw, 33vw")` to glimpse card images.
- `app/[branch]/about/page.js`: Applied `imgSizeProps(reverend.photo_srcset, "(max-width: 1024px) 100vw, 42vw")` to the minister portrait.
- `components/ProjectsComponents/item-board.js`: Applied `imgSizeProps` to card covers, gallery grid tiles, blurred stage backdrop, main stage photo, and thumbnail strip.
- `app/[branch]/layout.js`, `components/UniversalComponents/nav-client.js`, `components/UniversalComponents/crest-logo.js`, `tests/crestLogo.test.mjs`: Passed `logo_srcset` through `brand.logoSrcset` into custom branch logos in `CrestLogo` with `sizes="160px"` and updated the exact JSX regex in `crestLogo.test.mjs`.

### App (`mobile/`)
- `src/screens/Events.jsx`: Updated the event sheet photo strip `<img>` to use `src={photo.thumb || photo.url}`.

## `sizes` values chosen for each `<img>` and why

| Location | Element / CSS rule | `sizes` | Reason from `app/globals.css` |
| --- | --- | --- | --- |
| `hero-carousel.js` | `.hero-slide-photo` | `100vw` | Full-bleed banner across the viewport width (specified by T11). |
| `app/(national)/page.js` | `.ministries-grid .ministry-img img` | `(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw` | `.ministries-grid` is `repeat(4, 1fr)` on desktop, `repeat(2, 1fr)` at `<= 1024px`, and `1fr` at `<= 640px`. |
| `app/[branch]/page.js` & `item-board.js` (`Media`) | `.pa-grid .pa-media img` | `(max-width: 700px) 100vw, (max-width: 1050px) 50vw, 33vw` | `.pa-grid` is `repeat(auto-fill, minmax(min(100%, 320px), 1fr))` with `1.5rem` gap: 1 column under ~700px, 2 columns ~700–1050px, 3 columns above 1050px. |
| `app/[branch]/about/page.js` | `.reverend-grid .reverend-portrait-img img` | `(max-width: 1024px) 100vw, 42vw` | `.reverend-grid` is `1fr 1.3fr` on desktop (~43% column minus card padding) and collapses to `1fr` at `<= 1024px`. |
| `item-board.js` (`Gallery` stage) | `.pa-gallery-photo` | `(max-width: 900px) 100vw, 620px` | `.pa-dialog` is `min(1080px, calc(100vw - 2rem))` (`100vw` at `<= 640px`); at `>= 900px`, `.pa-dialog-panel` splits `1.35fr 1fr`, making the gallery stage at most ~620px wide. |
| `item-board.js` (`Gallery` backdrop) | `.pa-gallery-backdrop` | `480px` | Purely decorative background with `filter: blur(28px) brightness(0.55)`, so the 480px copy is always sufficient. |
| `item-board.js` (`Gallery` grid view) | `.pa-grid-view img` | `(max-width: 640px) 45vw, 180px` | `.pa-grid-view ul` is `repeat(auto-fill, minmax(8.5rem, 1fr))` (~136–200px tiles on desktop, ~2 columns on narrow phones). |
| `item-board.js` (`Gallery` thumbs) | `.pa-thumbs img` | `60px` | `.pa-thumbs button` is fixed `width: 3.75rem` (60px). |
| `crest-logo.js` | `.crest-own` | `160px` | `.crest-own` has `height: 80px; width: auto; max-width: 160px;`. |

## Tests seen failing first
- `backend/church_erp/content/tests/test_image_sizes.py`: failed on initial run with `ModuleNotFoundError: No module named 'church_erp.content.image_sizes'` before creating `image_sizes.py`.
- `presbyterian-web/tests/imageSizes.test.mjs`: failed on initial run with `ERR_MODULE_NOT_FOUND` for `Utilities/imageSizes.mjs` before creating it.

## Mutation check
- Temporarily mutated `save_photo` in `backend/church_erp/content/image_sizes.py` to skip the `variant_width >= width` guard when `variant_width == 960` (allowing a 960 copy even when `W <= 960`).
- Ran `python manage.py test church_erp.content.tests.test_image_sizes --settings=church_erp.settings.test`.
- Result: `test_copies_are_never_enlarged` (test 2) failed with `AssertionError: True is not false` on `f"{medium_stem}_960.webp"` (`FAILED (failures=1)`).
- Reverted the mutation and verified all 6 tests pass again.

## Test, migration, lint, and build summary
- Backend tests (`python manage.py test --settings=church_erp.settings.test`): `Ran 930 tests in 58.153s` — `OK`.
- Backend migrations (`python manage.py makemigrations --check --dry-run --settings=church_erp.settings.test`): `No changes detected`.
- Website tests (`npm test`): `340/340` passed (`fail 0`).
- Website lint (`npm run lint`): 0 errors, 28 pre-existing warnings (`@next/next/no-img-element` and `@next/next/no-location-assign-relative-destination`; 0 new warnings).
- App tests (`npm test`): `141/141` passed (`fail 0`).
- App lint (`npm run lint`): clean (0 errors, 0 warnings).
- App build (`npm run build`): clean (`✓ built in 1.46s`, no warnings).

## Acceptance checks not run
- Acceptance checks 2 and 3 (uploading real photos locally via the dashboard and inspecting the browser Network panel at 390 px wide) were not run because no live browser/server session against a running dashboard + API was performed here.

## Deviations & uncertainties
- Branch `hero_image` and `logo` are stored on the `Branch` model (`"store": "branch"` in `page_schema.json`) and served through `BranchSerializer` rather than `PageContent`. Added `hero_image_srcset` and `logo_srcset` to `core/serializers.py` `BranchSerializer` and passed them into `pageFields` on `app/[branch]/page.js` and `app/[branch]/layout.js` so branch hero slides and custom branch logos also get `srcSet`/`sizes`.
- Updated three pre-existing tests whose exact assertions were superseded by T11: filename regexes in `test_page_images.py` and `test_staff_people.py` (new `_<width>.webp` suffix), the exact event photo dict in `test_app_events.py` (added `"thumb"`), and the exact `<CrestLogo ... />` regex in `crestLogo.test.mjs` (added `srcset={brand.logoSrcset}`).

## Review and merge (master)

Approved with no fix round. Backend OK (930 tests), `makemigrations --check` no changes, website 340, app 141, lint clean apart from the existing `no-img-element` warnings. The mutation check (copies made even when not smaller) fails `test_copies_are_never_enlarged`.

Acceptance checks run by the reviewer against a local backend:
- Check 2: a 4032×3024 phone-sized JPEG uploaded through the staff API as an event photo was saved as `<hex>_1600.webp`, `<hex>_1600_480.webp` and `<hex>_1600_960.webp`; as the branch hero, as `<hex>_2000.webp` plus the 480 and 960 copies. Replacing the hero removed the old main file and both copies. (A first test photo over 4 MB was refused with "This photo is too large", as designed; in real use the dashboard shrinks photos in the browser first.)
- Check 3: on the website's branch home page, the hero's chosen file was the 480 copy at 390 px wide, the 960 copy at 390 px on a 2× screen, and the main 2000 px file at 1440 px wide. Older photos without copies still render from their single file.
