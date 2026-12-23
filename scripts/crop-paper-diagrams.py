"""Crop Cambridge IELTS exam scan diagrams into clean, padded grayscale PNGs."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter


@dataclass(frozen=True)
class DiagramSpec:
    """Specification for cropping a single diagram from a scanned exam page."""

    source: str
    output: str
    x_range: tuple[float, float]
    y_range: tuple[float, float]


DIAGRAMS: tuple[DiagramSpec, ...] = (
    DiagramSpec(
        source="public/papers/cam17/28.jpg",
        output="public/papers/diagrams/cam17-t1-w.png",
        x_range=(0.10, 0.90),
        y_range=(0.385, 0.925),
    ),
    DiagramSpec(
        source="public/papers/cam21/52.jpg",
        output="public/papers/diagrams/cam21-t2-w.png",
        x_range=(0.28, 0.85),
        y_range=(0.505, 0.930),
    ),
    DiagramSpec(
        source="public/papers/cam21/73.jpg",
        output="public/papers/diagrams/cam21-t3-w.png",
        x_range=(0.05, 0.92),
        y_range=(0.515, 0.915),
    ),
    DiagramSpec(
        source="public/papers/cam21/35.jpg",
        output="public/papers/diagrams/cam21-t2-l-map.png",
        x_range=(0.05, 0.80),
        y_range=(0.330, 0.725),
    ),
)

WHITE_THRESHOLD = 245
INK_DETECT_THRESHOLD = 235
PADDING_PX = 24


def compute_ink_bbox(region: Image.Image) -> tuple[int, int, int, int]:
    """Return the tight bounding box of non-noise ink pixels inside a grayscale region."""
    # Build binary mask of clear ink pixels (white=255 for ink, 0 for background)
    # then suppress isolated 1-2px specks via a 3x3 minimum-neighbor check.
    ink_mask = region.point(lambda p: 255 if p < INK_DETECT_THRESHOLD else 0, mode="1").convert("L")
    # Remove single-pixel isolated specks: MaxFilter(3) after MinFilter(3) erodes 1-2px specks
    # while keeping 3px+ strokes; to preserve 1px thin line tips too, only drop pixels
    # whose 5x5 neighborhood has <= 2 ink pixels (detected via BoxBlur(2)).
    neighborhood_density = ink_mask.filter(ImageFilter.BoxBlur(2))
    # BoxBlur(2) averages a 5x5 window (25 pixels). <= 2 ink pixels => <= 2 * 255 / 25 = 20.4.
    cleaned_mask = ImageChops.multiply(
        ink_mask,
        neighborhood_density.point(lambda v: 255 if v > 21 else 0),
    )
    bbox = cleaned_mask.getbbox()
    if bbox is None:
        raise ValueError("No ink pixels detected inside search region.")
    return bbox


def crop_diagram(repo_root: Path, spec: DiagramSpec) -> None:
    """Crop, whiten background, pad, and save one diagram PNG."""
    src_path = repo_root / spec.source
    out_path = repo_root / spec.output
    out_path.parent.mkdir(parents=True, exist_ok=True)

    with Image.open(src_path) as img:
        gray = img.convert("L")
        width, height = gray.size

        rx0 = round(spec.x_range[0] * width)
        ry0 = round(spec.y_range[0] * height)
        rx1 = round(spec.x_range[1] * width)
        ry1 = round(spec.y_range[1] * height)

        search_region = gray.crop((rx0, ry0, rx1, ry1))
        # Normalize near-white background speckles to pure white for clean dark-mode CSS inversion.
        normalized = search_region.point(lambda p: 255 if p >= WHITE_THRESHOLD else p)

        bx0, by0, bx1, by1 = compute_ink_bbox(normalized)
        tight = normalized.crop((bx0, by0, bx1, by1))

        # Absolute crop box in source image coordinates (before padding).
        abs_box = (rx0 + bx0, ry0 + by0, rx0 + bx1, ry0 + by1)

        out_w = tight.width + 2 * PADDING_PX
        out_h = tight.height + 2 * PADDING_PX
        padded = Image.new("L", (out_w, out_h), color=255)
        padded.paste(tight, (PADDING_PX, PADDING_PX))
        padded.save(out_path, format="PNG", optimize=True)

    file_size = out_path.stat().st_size
    print(
        f"{spec.output}: src={width}x{height}, search=({rx0},{ry0},{rx1},{ry1}), "
        f"ink_box={abs_box}, out={out_w}x{out_h}, bytes={file_size}"
    )


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    for spec in DIAGRAMS:
        crop_diagram(repo_root, spec)


if __name__ == "__main__":
    main()
