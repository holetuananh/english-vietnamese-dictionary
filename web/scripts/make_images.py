"""Generate favicon PNGs and the social preview image into web/public/.

Run once after changing the artwork (requires Pillow and the Segoe UI /
Georgia fonts that ship with Windows):

    python web/scripts/make_images.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "public"
ACCENT = (31, 91, 184)
FONTS = Path("C:/Windows/Fonts")

# Book mark on a 64x64 grid (same geometry as public/favicon.svg)
LEFT = [(31, 21), (13, 17), (13, 45), (31, 49)]
RIGHT = [(33, 21), (51, 17), (51, 45), (33, 49)]


def icon(size: int, pad_ratio: float = 0.0) -> Image.Image:
    scale = 4  # supersample for smooth edges
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = s * pad_ratio
    if pad_ratio:
        d.rectangle([0, 0, s, s], fill=ACCENT)
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 14 / 64, fill=ACCENT)
    k = (s - 2 * pad) / 64
    for poly in (LEFT, RIGHT):
        d.polygon([(pad + x * k, pad + y * k) for x, y in poly], fill="white")
    return img.resize((size, size), Image.LANCZOS)


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / name), size)


def og_image() -> Image.Image:
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), (251, 251, 250))
    d = ImageDraw.Draw(img)
    img.paste(icon(96), (80, 84), icon(96))
    d.text((80, 210), "English–Vietnamese", font=font("segoeuib.ttf", 68), fill=(27, 29, 33))
    d.text((80, 288), "Dictionary", font=font("segoeuib.ttf", 68), fill=(27, 29, 33))
    d.text((80, 384), "Từ điển Anh–Việt", font=font("segoeui.ttf", 40), fill=(93, 100, 112))
    d.text((80, 448), "Vietnamese definitions · IPA · Example sentences",
           font=font("segoeui.ttf", 28), fill=(93, 100, 112))
    d.text((80, 520), "Free online dictionary · Open-source SQLite database",
           font=font("seguisb.ttf", 26), fill=ACCENT)

    # Sample entry card (real data from the database: "beautiful")
    x0, y0, x1, y1 = 760, 150, 1120, 480
    d.rounded_rectangle([x0 + 4, y0 + 8, x1 + 4, y1 + 8], radius=18, fill=(236, 236, 232))
    d.rounded_rectangle([x0, y0, x1, y1], radius=18, fill="white", outline=(227, 227, 223), width=2)
    d.text((x0 + 32, y0 + 28), "beautiful", font=font("georgiab.ttf", 44), fill=(27, 29, 33))
    d.text((x0 + 32, y0 + 92), "/ˈbjuːtɪfl/", font=font("segoeui.ttf", 28), fill=(27, 29, 33))
    d.text((x0 + 32, y0 + 148), "adjective", font=font("georgiai.ttf", 24), fill=ACCENT)
    d.text((x0 + 32, y0 + 188), "1. Đẹp; hay.", font=font("segoeui.ttf", 26), fill=(27, 29, 33))
    d.text((x0 + 32, y0 + 228), "That is a beautiful sunset", font=font("segoeuii.ttf", 21), fill=(93, 100, 112))
    d.text((x0 + 32, y0 + 256), "over the lake.", font=font("segoeuii.ttf", 21), fill=(93, 100, 112))
    return img


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    icon(192).save(OUT / "icon-192.png", optimize=True)
    icon(512).save(OUT / "icon-512.png", optimize=True)
    icon(512, pad_ratio=0.1).save(OUT / "icon-maskable-512.png", optimize=True)
    icon(180, pad_ratio=0.08).convert("RGB").save(OUT / "apple-touch-icon.png", optimize=True)
    og_image().save(OUT / "og-image.png", optimize=True)
    print("written to", OUT)
