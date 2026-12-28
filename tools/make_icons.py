#!/usr/bin/env python3
"""Regenerate Seclusa Calendar icons.

    python3 tools/make_icons.py

Needs Pillow. White tile, black 31 — same palette as Notes.
SVG uses drawn paths (no <text>), so favicons do not depend on fonts.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

SIZE = 1024
BG = (255, 255, 255, 255)
FG = (10, 10, 10, 255)
MARK = "31"
FONTS = (
    "/usr/share/fonts/julietaula-montserrat-fonts/Montserrat-Black.otf",
    "/usr/share/fonts/julietaula-montserrat-fonts/Montserrat-ExtraBold.otf",
    "/usr/share/fonts/open-sans/OpenSans-ExtraBold.ttf",
    "/usr/share/fonts/google-droid-sans-fonts/DroidSans-Bold.ttf",
)


def load_font(px):
    for path in FONTS:
        try:
            return ImageFont.truetype(path, px)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_mark(draw, size):
    font = load_font(int(size * 0.58))
    box = draw.textbbox((0, 0), MARK, font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    x = (size - tw) / 2 - box[0]
    y = (size - th) / 2 - box[1] - size * 0.02
    draw.text((x, y), MARK, font=font, fill=FG)


def render():
    # Opaque white field — some install checks dislike transparent corners.
    image = Image.new("RGBA", (SIZE, SIZE), BG)
    draw_mark(ImageDraw.Draw(image), SIZE)
    return image


def write_svg(path, maskable=False):
    # Outlines of the same 31 as the PNG icons (no fonts). Coordinates in a 1024 box.
    rx = "0" if maskable else "200"
    path.write_text(
        f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="Seclusa Calendar">
  <rect width="1024" height="1024" rx="{rx}" fill="#ffffff"/>
  <!-- 3 -->
  <path fill="#0a0a0a" d="M368.11 704C500.94 704 557.88 632.85 557.88 561.69C557.88 504.16 523.47 459.69 458.25 443.68L535.34 365.41L535.34 279.43L225.8 279.43L225.8 384.97L374.05 384.97L312.97 447.24L312.97 533.22L368.11 533.22C403.69 533.22 417.33 543.89 417.33 561.69C417.33 583.04 394.8 593.71 363.36 593.71C328.38 593.71 287.47 584.22 251.88 563.47L204.44 666.64C248.92 691.55 311.19 704 368.11 704Z"/>
  <!-- 1 -->
  <path fill="#0a0a0a" d="M646.12 694.52L786.08 694.52L786.08 279.43L574.97 279.43L574.97 384.97L646.12 384.97Z"/>
</svg>
''',
        encoding="utf-8",
    )


def main():
    master = render()
    for size in (192, 512):
        master.resize((size, size), Image.Resampling.LANCZOS).save(ROOT / f"icon-{size}.png")
    master.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "icon-maskable-512.png")
    write_svg(ROOT / "icon.svg", maskable=False)
    write_svg(ROOT / "icon-maskable.svg", maskable=True)
    for name in (
        "icon-192.png",
        "icon-512.png",
        "icon-maskable-512.png",
        "icon.svg",
        "icon-maskable.svg",
    ):
        print(name)


if __name__ == "__main__":
    main()
