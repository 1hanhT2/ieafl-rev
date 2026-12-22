#!/usr/bin/env python3
"""
Local offline OCR converter for IEAFL scanned exam papers.

Uses Windows' built-in Windows.Media.Ocr engine (via winrt) to extract
structured paragraph text directly from public/papers/{cam17,cam21,nec18,nec25}
into src/data/ocrPages.json.

Edge cases (maps, diagrams, charts, tables, sparse graphic pages) are flagged
with `edgeCase: true` so the UI keeps the original scan visible alongside text.
"""

from __future__ import annotations

import asyncio
import json
import math
import re
import sys
import time
from pathlib import Path

from PIL import Image
from winrt.windows.graphics.imaging import BitmapDecoder
from winrt.windows.media.ocr import OcrEngine
from winrt.windows.storage import StorageFile

ROOT = Path(__file__).resolve().parent.parent
PAPERS_DIR = ROOT / "public" / "papers"
OUT_PATH = ROOT / "src" / "data" / "ocrPages.json"
FOLDERS = ["cam17", "cam21", "nec18", "nec25"]

RUNNING_HEADERS = {
    "reading",
    "listening",
    "writing",
    "speaking",
    "audioscripts",
    "audioscript",
    "test 1",
    "test 2",
    "test 3",
    "test 4",
}

DIAGRAM_KEYWORDS = re.compile(
    r"\b(label the map|label the plan|label the diagram|flow-chart|flowchart|complete the table|"
    r"floor plan|below show|charts? below|maps? below|graph below|table below|sales of five car)\b",
    re.IGNORECASE,
)


def line_geometry(ocr_line) -> tuple[float, float, float, float, str]:
    words = list(ocr_line.words)
    if not words:
        return (0.0, 0.0, 0.0, 0.0, ocr_line.text.strip())
    x0 = min(w.bounding_rect.x for w in words)
    y0 = min(w.bounding_rect.y for w in words)
    x1 = max(w.bounding_rect.x + w.bounding_rect.width for w in words)
    y1 = max(w.bounding_rect.y + w.bounding_rect.height for w in words)
    return (x0, y0, x1, y1, ocr_line.text.strip())


def is_noise_line(text: str, y0: float, y1: float, img_h: int) -> bool:
    s = text.strip()
    if not s:
        return True
    # Bare page number near top or bottom margin
    if re.fullmatch(r"\d{1,3}", s) and (y0 < img_h * 0.12 or y1 > img_h * 0.88):
        return True
    # Running section header / test number near top margin
    if s.lower() in RUNNING_HEADERS and y0 < img_h * 0.14:
        return True
    if re.fullmatch(r"p\.\s*\d+", s, re.IGNORECASE) and y1 > img_h * 0.88:
        return True
    return False


def build_visual_rows(
    lines_geo: list[tuple[float, float, float, float, str]],
    img_h: int,
    text_angle_deg: float | None = None,
) -> list[tuple[float, float, float, float, str]]:
    """Deskew by OCR text_angle, cluster same-baseline fragments into visual rows, sort each row L→R."""
    cleaned = [
        item for item in lines_geo
        if not is_noise_line(item[4], item[1], item[3], img_h)
    ]
    if not cleaned:
        return []

    rad = math.radians(-(text_angle_deg or 0.0))
    ca, sa = math.cos(rad), math.sin(rad)
    heights = sorted((it[3] - it[1]) for it in cleaned if (it[3] - it[1]) > 0)
    median_h = heights[len(heights) // 2] if heights else 18.0

    enriched = []
    for it in cleaned:
        x0, y0, x1, y1, text = it
        cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
        rx = cx * ca - cy * sa
        ry = cx * sa + cy * ca
        enriched.append((x0, y0, x1, y1, rx, ry, text))

    enriched.sort(key=lambda e: e[5])
    rows: list[dict] = []
    for e in enriched:
        if rows and abs(e[5] - rows[-1]["ry"]) <= median_h * 0.58:
            rows[-1]["items"].append(e)
            n = len(rows[-1]["items"])
            rows[-1]["ry"] = (rows[-1]["ry"] * (n - 1) + e[5]) / n
        else:
            rows.append({"ry": e[5], "items": [e]})

    merged_rows: list[tuple[float, float, float, float, str]] = []
    for r in rows:
        items = sorted(r["items"], key=lambda e: e[0])
        x0 = min(e[0] for e in items)
        y0 = min(e[1] for e in items)
        x1 = max(e[2] for e in items)
        y1 = max(e[3] for e in items)
        parts = [e[6] for e in items]
        row_text = re.sub(r"\s{2,}", " ", " ".join(parts)).strip()
        if row_text:
            merged_rows.append((x0, y0, x1, y1, row_text))
    return merged_rows


def group_lines_into_paragraphs(
    lines_geo: list[tuple[float, float, float, float, str]],
    img_w: int,
    img_h: int,
    text_angle_deg: float | None = None,
) -> list[str]:
    cleaned = build_visual_rows(lines_geo, img_h, text_angle_deg)
    if not cleaned:
        return []

    heights = sorted((it[3] - it[1]) for it in cleaned if (it[3] - it[1]) > 0)
    median_h = heights[len(heights) // 2] if heights else 18.0
    para_gap = max(14.0, median_h * 0.92)
    min_left = min(it[0] for it in cleaned)

    paragraphs: list[str] = []
    cur: list[str] = []
    prev: tuple[float, float, float, float, str] | None = None

    def flush() -> None:
        if not cur:
            return
        joined = " ".join(cur)
        # Rejoin soft hyphenation across line breaks
        joined = re.sub(r"(\w)-\s+([a-z])", r"\1\2", joined)
        joined = re.sub(r"\s{2,}", " ", joined).strip()
        if joined:
            paragraphs.append(joined)
        cur.clear()

    heading_like = re.compile(
        r"^(PART\s+\d|Questions?\s+\d|READING PASSAGE\s+\d|SECTION\s+[IVX\d]+|[A-Z][A-Z0-9\s:&\-]{3,28}$|TEST\s+\d|Part\s+\d\.)"
    )
    bullet_like = re.compile(r"^(?:[•●▪\-–—]|\d{1,2}\.)\s+")
    speaker_like = re.compile(r"^[A-Z][A-Z0-9 ']{1,18}\s*(?::|•|'\.)\s*")
    mcq_row_like = re.compile(r"^\d{1,2}\.\s+A\.")
    answer_grid_like = re.compile(r"^Your answers\s*:", re.IGNORECASE)

    for it in cleaned:
        x0, y0, x1, y1, text = it
        if prev is None:
            cur.append(text)
            prev = it
            continue

        gap = y0 - prev[3]
        prev_text = prev[4]
        prev_short = (prev[2] - prev[0]) < img_w * 0.56
        new_block = (
            gap > para_gap
            or bool(heading_like.match(text))
            or bool(heading_like.match(prev_text))
            or bool(bullet_like.match(text))
            or bool(speaker_like.match(text))
            or bool(mcq_row_like.match(text))
            or bool(mcq_row_like.match(prev_text))
            or bool(answer_grid_like.match(text))
            or (x0 - min_left > median_h * 2.2 and prev_short)
            or (re.search(r"[.?!:]$", prev_text) and prev_short and gap > median_h * 0.45)
        )
        if new_block:
            flush()
        cur.append(text)
        prev = it

    flush()
    return paragraphs


def detect_edge_case(paragraphs: list[str], raw_lines: int) -> tuple[bool, str]:
    joined = "\n".join(paragraphs)
    m = DIAGRAM_KEYWORDS.search(joined)
    if m:
        return True, f"keyword:{m.group(0).lower()}"
    if raw_lines <= 6:
        return True, "sparse-visual"
    # Very high ratio of tiny labels often indicates a map/diagram/chart
    if paragraphs:
        tiny = sum(1 for p in paragraphs if len(p) <= 14)
        if len(paragraphs) >= 6 and (tiny / len(paragraphs)) > 0.58:
            return True, "label-heavy"
    return False, ""


async def ocr_file(engine: OcrEngine, path: Path) -> dict:
    with Image.open(path) as im:
        img_w, img_h = im.size
    sf = await StorageFile.get_file_from_path_async(str(path))
    stream = await sf.open_async(0)
    dec = await BitmapDecoder.create_async(stream)
    bmp = await dec.get_software_bitmap_async()
    res = await engine.recognize_async(bmp)
    lines = list(res.lines)
    geo = [line_geometry(l) for l in lines]
    paragraphs = group_lines_into_paragraphs(geo, img_w, img_h, getattr(res, "text_angle", None))
    edge_case, reason = detect_edge_case(paragraphs, len(lines))
    entry: dict = {
        "w": img_w,
        "h": img_h,
        "paragraphs": paragraphs,
    }
    if edge_case:
        entry["edgeCase"] = True
        entry["edgeReason"] = reason
    return entry


async def main() -> None:
    engine = OcrEngine.try_create_from_user_profile_languages()
    if engine is None:
        print("ERROR: Windows OCR engine unavailable.", file=sys.stderr)
        sys.exit(1)

    print(f"Using Windows OCR ({engine.recognizer_language.language_tag})")
    t0 = time.time()
    result: dict[str, dict] = {}
    total = 0
    edge_count = 0

    for folder in FOLDERS:
        fdir = PAPERS_DIR / folder
        if not fdir.is_dir():
            continue
        files = sorted(
            [p for p in fdir.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}],
            key=lambda p: (int(p.stem) if p.stem.isdigit() else 999999, p.name),
        )
        print(f"  {folder}: {len(files)} pages...")
        for p in files:
            key = f"/papers/{folder}/{p.name}"
            entry = await ocr_file(engine, p)
            result[key] = entry
            total += 1
            if entry.get("edgeCase"):
                edge_count += 1

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"Done: {total} pages OCR'd ({edge_count} edge-case visuals) in {time.time() - t0:.1f}s -> {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    asyncio.run(main())
