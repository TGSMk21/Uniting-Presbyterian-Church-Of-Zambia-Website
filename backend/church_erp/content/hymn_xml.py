"""Parse Android `strings.xml` hymnbook exports into UPCZ Hymn records.

Handles all three church hymnbooks found in the standard Malawi/Zambia Presbyterian
Android `strings.xml` format:
  - `english`: Hymns For Malawi   (Hymn<N>, hymt<N>, hymn<N>)
  - `chewa`:   Nyimbo Za Mulungu  (Nyimbo<N>, nyit<N>, nyimbo<N>)
  - `tumbuka`: Sumu Za Ukhristu   (Sumu<N>, sumt<N>, sumu<N>)

Each parsed hymn matches `church_erp.content.models.Hymn`:
  - `collection`: "english" | "chewa" | "tumbuka"
  - `number`: positive integer (1..N)
  - `title`: clean title string (<= 300 chars)
  - `verses`: list of verse texts, internal line breaks preserved, leading verse
    numbers stripped (the app and website render verse numbers themselves)
  - `chorus`: shared chorus text (rendered once after verse 1), or ""
  - `notes`: optional tune, composer, or Psalm reference
"""
from dataclasses import dataclass
import re
import xml.etree.ElementTree as ET


COLLECTIONS = {
    "english": {"body": "Hymn", "title": "hymt", "label": "hymn"},
    "chewa": {"body": "Nyimbo", "title": "nyit", "label": "nyimbo"},
    "tumbuka": {"body": "Sumu", "title": "sumt", "label": "sumu"},
}

VERSE_START_RE = re.compile(r"^(?:(\d+)\s*\.?\s+|([IVX]+)\.\s+)")
VERSE_ONE_RE = re.compile(r"^(?:1\s*\.?\s+|I\.\s+)")
INLINE_VERSE_RE = re.compile(r"([.;:!?\)])\s+(\d+)\s+([A-Z\u0174\u2018\u201c'\"])")
HEADER_INLINE_V1_RE = re.compile(r"^(.+?)\s+(1\.?\s+[A-Z\u0174\u2018\u201c'\"].*)$")
PSALM_LABEL_RE = re.compile(r"\((Salmo\s+\d+)\)", re.IGNORECASE)


@dataclass
class ParsedHymn:
    collection: str
    number: int
    title: str
    verses: list[str]
    chorus: str = ""
    notes: str = ""


def unescape_android(text: str) -> str:
    """Decode Android strings.xml backslash escapes without touching real quotes."""
    return (
        (text or "")
        .replace("\r\n", "\n")
        .replace("\r", "\n")
        .replace("\\n", "\n")
        .replace("\\t", "\t")
        .replace("\\'", "'")
        .replace('\\"', '"')
    )


def _clean_line(line: str) -> str:
    line = line.strip()
    # Fix unescaped `\n` typos in Tumbuka source (e.g. "n 1.", "nnnnnnnn 6.", "nn M'ponere", "nnn text").
    line = re.sub(r"^n+(?=\s+\d+\.?)", "", line).strip()
    line = re.sub(r"^n{2,}\s+", "", line).strip()
    if re.fullmatch(r"n{2,}", line):
        return ""
    return line


def _clean_note_line(line: str) -> str:
    """Clean tune/reference lines: replace ASCII `___` and em-dashes with clean punctuation."""
    line = line.strip()
    line = re.sub(r"\s*_{2,}\s*", ": ", line)
    line = re.sub(r"\s*\u2014\s*", ": ", line)
    line = re.sub(r"\s*--\s*", ": ", line)
    line = re.sub(r"\.bb$", ".", line)
    line = re.sub(r"\s{2,}", " ", line)
    # Strip orphan unbalanced closing paren like "Wavigaŵa vitatu)".
    if line.endswith(")") and "(" not in line:
        line = line[:-1].strip()
    return line


def _norm_key(text: str) -> str:
    return re.sub(r"[^a-z0-9\u0175]+", "", text.lower())


def _is_verse_start(line: str) -> bool:
    m = VERSE_START_RE.match(line)
    if not m:
        return False
    if m.group(1):
        # Guard against years like "1599 ..." or "1851 ..." being mistaken for verse numbers.
        return 1 <= int(m.group(1)) <= 30
    return m.group(2) in ("I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X")


def _is_verse_one(line: str) -> bool:
    return bool(VERSE_ONE_RE.match(line))


def _strip_verse_marker(text: str) -> tuple[int | None, str]:
    lines = text.splitlines()
    if not lines:
        return None, ""
    first = lines[0]
    m = VERSE_START_RE.match(first)
    if not m:
        return None, text
    if m.group(1):
        num = int(m.group(1))
        if num > 30:
            return None, text
    else:
        roman_map = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10}
        num = roman_map.get(m.group(2))
        if num is None:
            return None, text
    lines[0] = first[m.end():].lstrip()
    return num, "\n".join(lines).strip()


def _split_paragraphs(raw_body: str) -> list[str]:
    text = unescape_android(raw_body)
    raw_paras = re.split(r"\n[ \t]*\n+", text)
    paras = []
    for raw_p in raw_paras:
        lines = []
        for raw_line in raw_p.splitlines():
            cleaned = _clean_line(raw_line)
            if cleaned:
                lines.append(cleaned)
        if not lines:
            continue
        # Handle mid-paragraph inline verse numbers like "...mkhalemu. 2 Mukonze mtima...".
        rebuilt = []
        for line in lines:
            m = INLINE_VERSE_RE.search(line)
            if m and 2 <= int(m.group(2)) <= 20:
                left = line[:m.start(1) + 1].strip()
                right = line[m.start(2):].strip()
                if left:
                    rebuilt.append(left)
                if rebuilt:
                    paras.append("\n".join(rebuilt))
                    rebuilt = []
                rebuilt.append(right)
            else:
                rebuilt.append(line)
        if rebuilt:
            paras.append("\n".join(rebuilt))
    return paras


def _extract_header_and_stanzas(
    collection: str,
    title: str,
    paras: list[str],
) -> tuple[list[str], list[str]]:
    """Split leading tune/composer/title metadata from sung stanzas."""
    if not paras:
        return [], []

    header_lines: list[str] = []
    stanzas: list[str] = []

    # 1. Find first paragraph containing an explicit verse-1 line.
    v1_para_idx = None
    v1_line_idx = None
    for pi, p in enumerate(paras):
        lines = p.splitlines()
        for li, line in enumerate(lines):
            if _is_verse_one(line):
                v1_para_idx = pi
                v1_line_idx = li
                break
        if v1_para_idx is not None:
            break

    # 2. If no standalone verse-1 line was found, check for inline verse 1 in paragraph 0
    #    (e.g. "Bring them in___S752 1 Hark!...", "W.H. Doane 1. Milimo...", "P.P.Bliss.bb 1. Nkhukondwa...").
    if v1_para_idx is None:
        first_lines = paras[0].splitlines()
        for li, line in enumerate(first_lines):
            m = HEADER_INLINE_V1_RE.match(line)
            if m and not _is_verse_one(line):
                prefix_part, v1_part = m.group(1).strip(), m.group(2).strip()
                header_lines.extend(first_lines[:li])
                header_lines.append(prefix_part)
                stanzas.append("\n".join([v1_part, *first_lines[li + 1:]]))
                stanzas.extend(paras[1:])
                return header_lines, stanzas

    if v1_para_idx is not None:
        for p in paras[:v1_para_idx]:
            header_lines.extend(p.splitlines())
        v1_lines = paras[v1_para_idx].splitlines()
        if v1_line_idx:
            pre_lines = v1_lines[:v1_line_idx]
            # Keep sung opening refrain like "Aleluya! Aleluya! Aleluya!" with verse 1.
            if len(pre_lines) == 1 and "aleluya" in pre_lines[0].lower():
                stanzas.append("\n".join(v1_lines))
            else:
                header_lines.extend(pre_lines)
                stanzas.append("\n".join(v1_lines[v1_line_idx:]))
        else:
            stanzas.append(paras[v1_para_idx])
        stanzas.extend(paras[v1_para_idx + 1:])
        return header_lines, stanzas

    # 3. No numbered verses (single-stanza or non-numbered hymns like Amen, Nkosi sikelel'i Afrika, Sumu107).
    if collection == "chewa":
        return [], list(paras)

    if len(paras) == 1:
        first_lines = paras[0].splitlines()
        m = re.match(r"^(.+?\b1[5-9]\d\d)\s+(.+)$", first_lines[0])
        if m:
            header_lines.append(m.group(1).strip())
            stanzas.append("\n".join([m.group(2).strip(), *first_lines[1:]]))
            return header_lines, stanzas
        return [], list(paras)

    header_lines.extend(paras[0].splitlines())
    stanzas.extend(paras[1:])
    return header_lines, stanzas


def _format_notes(collection: str, title: str, label: str, header_lines: list[str]) -> str:
    cleaned = []
    norm_title = _norm_key(title)
    for idx, line in enumerate(header_lines):
        # Tumbuka headers repeat the title on line 1 (either alone or glued to the composer).
        if collection == "tumbuka" and idx == 0 and norm_title:
            if _norm_key(line) == norm_title:
                continue
            if title and line.lower().startswith(title.lower() + " "):
                line = line[len(title):].strip()
        # Drop bare trailing "Salmo" with no number (e.g. Sumu 100).
        if re.fullmatch(r"Salmo\.?", line, re.IGNORECASE):
            continue
        note_line = _clean_note_line(line)
        if note_line and note_line not in cleaned:
            cleaned.append(note_line)

    # Pull Psalm reference from label if not already present (e.g. "Sumu 8 (Salmo 90)").
    psalm = PSALM_LABEL_RE.search(label or "")
    if psalm:
        ref = psalm.group(1)
        if not any(ref.lower() in c.lower() for c in cleaned):
            cleaned.append(ref)

    return "\n".join(cleaned).strip()


def _split_verses_and_chorus(stanzas: list[str]) -> tuple[list[str], str]:
    """Separate numbered verses from chorus/refrain stanzas without losing any lyrics."""
    if not stanzas:
        return [], ""

    # Further split any stanza that accidentally contains a numbered verse mid-stanza on a new line.
    split_stanzas: list[str] = []
    for stanza in stanzas:
        lines = stanza.splitlines()
        current: list[str] = []
        for idx, line in enumerate(lines):
            if idx > 0 and _is_verse_start(line):
                if current:
                    split_stanzas.append("\n".join(current))
                current = [line]
            else:
                current.append(line)
        if current:
            split_stanzas.append("\n".join(current))

    tagged: list[tuple[int | None, str]] = [_strip_verse_marker(s) for s in split_stanzas]
    numbered_count = sum(1 for num, _ in tagged if num is not None)

    # Non-numbered hymn (e.g. Amen, Nkosi sikelel'i Afrika): keep every stanza as a verse.
    if numbered_count == 0:
        return [text for _, text in tagged if text], ""

    unnumbered_after = [
        (idx, text)
        for idx, (num, text) in enumerate(tagged)
        if num is None and idx > 0 and text
    ]

    chorus = ""
    chorus_norm = ""
    first_unnum_is_after_v1 = (
        len(tagged) >= 2 and tagged[0][0] == 1 and tagged[1][0] is None and bool(tagged[1][1])
    )
    if first_unnum_is_after_v1:
        candidate = tagged[1][1]
        cand_norm = _norm_key(candidate)
        others = [(idx, txt) for idx, txt in unnumbered_after if idx != 1]
        if not others:
            chorus, chorus_norm = candidate, cand_norm
        elif all(_norm_key(txt) == cand_norm for _, txt in others):
            chorus, chorus_norm = candidate, cand_norm
        elif (
            len(others) == 1
            and others[0][0] == len(tagged) - 1
            and re.search(r"\b(amen|aleluya|hallelujah|glory)\b", others[0][1], re.IGNORECASE)
        ):
            chorus, chorus_norm = candidate, cand_norm

    verses: list[str] = []
    for idx, (num, text) in enumerate(tagged):
        if not text:
            continue
        if num is not None:
            verses.append(text)
            continue
        if chorus and (idx == 1 or _norm_key(text) == chorus_norm):
            continue
        if verses:
            verses[-1] = f"{verses[-1]}\n\n{text}"
        else:
            verses.append(text)

    return verses, chorus


def parse_hymns_xml(source, collections=None) -> tuple[list[ParsedHymn], list[str]]:
    """Parse an Android `strings.xml` path or XML string into ordered `ParsedHymn` objects.

    Returns `(hymns, warnings)`.
    """
    if isinstance(source, str) and source.lstrip().startswith("<"):
        root = ET.fromstring(source)
    else:
        root = ET.parse(source).getroot()

    entries = {el.attrib["name"]: (el.text or "") for el in root if "name" in el.attrib}
    wanted = list(collections) if collections else list(COLLECTIONS.keys())
    hymns: list[ParsedHymn] = []
    warnings: list[str] = []

    for collection in wanted:
        spec = COLLECTIONS[collection]
        body_prefix = spec["body"]
        title_prefix = spec["title"]
        label_prefix = spec["label"]

        numbers = []
        pattern = re.compile(rf"^{re.escape(body_prefix)}(\d+)$")
        for key in entries:
            m = pattern.match(key)
            if m:
                numbers.append(int(m.group(1)))
        numbers.sort()

        # Count raw titles in this collection to spot accidental copy-paste duplicates (e.g. hymt99 == hymt199).
        title_counts: dict[str, int] = {}
        for num in numbers:
            norm_t = _norm_key(" ".join(unescape_android(entries.get(f"{title_prefix}{num}", "")).split()))
            if norm_t:
                title_counts[norm_t] = title_counts.get(norm_t, 0) + 1

        for num in numbers:
            raw_body = entries.get(f"{body_prefix}{num}", "")
            raw_title = entries.get(f"{title_prefix}{num}", "")
            raw_label = entries.get(f"{label_prefix}{num}", "")

            title = " ".join(unescape_android(raw_title).split())
            label = " ".join(unescape_android(raw_label).split())
            paras = _split_paragraphs(raw_body)
            header_lines, stanzas = _extract_header_and_stanzas(collection, title, paras)
            verses, chorus = _split_verses_and_chorus(stanzas)
            notes = _format_notes(collection, title, label, header_lines)

            # Fix copy-pasted duplicate title when none of its words match this hymn's text.
            if not title and verses:
                title = verses[0].splitlines()[0].rstrip(",.;:").strip()
            elif title and verses and title_counts.get(_norm_key(title), 0) > 1:
                title_words = [w.lower() for w in re.findall(r"[A-Za-z\u0174\u0175']{3,}", title)]
                full_text = ("\n".join(verses) + "\n" + chorus).lower()
                if title_words and not any(w in full_text for w in title_words[:2]):
                    first_line = verses[0].splitlines()[0].rstrip(",.;:").strip()
                    warnings.append(
                        f"{collection} #{num}: duplicate title {title!r} did not match lyrics; "
                        f"used first line {first_line!r}"
                    )
                    title = first_line

            if not verses and chorus:
                verses, chorus = [chorus], ""

            if not verses:
                warnings.append(f"{collection} #{num}: skipped because no verse text was found")
                continue

            hymns.append(
                ParsedHymn(
                    collection=collection,
                    number=num,
                    title=title[:300],
                    verses=verses,
                    chorus=chorus,
                    notes=notes,
                )
            )

    return hymns, warnings
