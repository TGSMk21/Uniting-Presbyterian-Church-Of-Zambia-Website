"""Photos saved in several widths so each screen downloads the smallest one it needs (T11)."""
import re
import uuid

from django.core.files.storage import default_storage
from PIL import Image

from .page_images import delete_quietly, encode_webp, prepared_pil

VARIANT_WIDTHS = (480, 960)
NAME_RE = re.compile(r"^(?P<stem>.+/[0-9a-f]{32})_(?P<width>\d+)\.webp$")


def save_photo(uploaded, max_side, folder):
    """Prepare the upload (prepared_image's checks and clean-up), save the main WebP as
    <folder>/<hex>_<W>.webp and each smaller copy, and return the main file's name.
    If any save fails, delete whatever was saved and re-raise."""
    image = prepared_pil(uploaded, max_side)
    width, height = image.size
    prefix = f"{folder}/{uuid.uuid4().hex}_{width}"
    saved = []
    try:
        main_name = default_storage.save(f"{prefix}.webp", encode_webp(image))
        saved.append(main_name)
        stem = main_name[: -len(".webp")] if main_name.endswith(".webp") else prefix
        for variant_width in VARIANT_WIDTHS:
            if variant_width >= width:
                continue
            variant_height = max(1, round(height * variant_width / width))
            resized = image.resize((variant_width, variant_height), Image.Resampling.LANCZOS)
            resized.info.clear()
            variant_name = default_storage.save(f"{stem}_{variant_width}.webp", encode_webp(resized))
            saved.append(variant_name)
    except Exception:
        for stored in saved:
            delete_quietly(stored)
        raise
    return main_name


def sizes_of(name):
    """[(width, name), ...] smallest first, including the main file, or [] for an old-style name."""
    if not name:
        return []
    match = NAME_RE.match(name)
    if not match:
        return []
    stem = match.group("stem")
    width = int(match.group("width"))
    variants = [(v, f"{stem}_{width}_{v}.webp") for v in VARIANT_WIDTHS if v < width]
    return variants + [(width, name)]


def srcset(name, url_for):
    """"<url> 480w, <url> 960w, <url> <W>w" for a new-style name, "" for an old one or ""."""
    sizes = sizes_of(name)
    if not sizes:
        return ""
    return ", ".join(f"{url_for(variant)} {width}w" for width, variant in sizes)


def thumb(name):
    """The 480 copy's name if it exists, otherwise the name itself ("" stays "")."""
    if not name:
        return ""
    for width, variant in sizes_of(name):
        if width == VARIANT_WIDTHS[0]:
            return variant
    return name


def delete_photo(name):
    """delete_quietly() the main file and every smaller copy."""
    if not name:
        return
    files = [variant for _width, variant in sizes_of(name)] or [name]
    for stored in files:
        delete_quietly(stored)
