"""Generate the warm editorial app icon for 我的衣柜 / 衣间."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
BUILD.mkdir(parents=True, exist_ok=True)

SIZE = 1024
canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))

# Soft paper-like drop shadow.
shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
shadow_draw = ImageDraw.Draw(shadow)
shadow_draw.rounded_rectangle((120, 138, 906, 936), radius=205, fill=(31, 23, 17, 115))
shadow = shadow.filter(ImageFilter.GaussianBlur(34))
canvas.alpha_composite(shadow)

# Ink rounded tile.
tile = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
tile_draw = ImageDraw.Draw(tile)
tile_draw.rounded_rectangle((96, 84, 928, 916), radius=205, fill=(31, 27, 23, 255))

# Warm radial glow in the upper-left.
glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
glow_draw = ImageDraw.Draw(glow)
glow_draw.ellipse((-150, -220, 650, 590), fill=(216, 80, 60, 125))
glow = glow.filter(ImageFilter.GaussianBlur(125))
glow_mask = Image.new("L", (SIZE, SIZE), 0)
ImageDraw.Draw(glow_mask).rounded_rectangle((96, 84, 928, 916), radius=205, fill=255)
tile.alpha_composite(Image.composite(glow, Image.new("RGBA", (SIZE, SIZE)), glow_mask))

# Fine editorial double frame.
frame = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
frame_draw = ImageDraw.Draw(frame)
frame_draw.rounded_rectangle(
    (145, 133, 879, 867), radius=164, outline=(255, 246, 233, 38), width=5
)
tile.alpha_composite(frame)

# Coral seal block with subtle highlight.
seal = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
seal_draw = ImageDraw.Draw(seal)
seal_draw.rounded_rectangle((275, 228, 749, 702), radius=126, fill=(214, 74, 53, 255))
seal_glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
ImageDraw.Draw(seal_glow).ellipse((260, 195, 710, 540), fill=(244, 143, 102, 115))
seal_glow = seal_glow.filter(ImageFilter.GaussianBlur(60))
seal.alpha_composite(
    Image.composite(seal_glow, Image.new("RGBA", (SIZE, SIZE)), seal.getchannel("A"))
)
seal_draw = ImageDraw.Draw(seal)
seal_draw.rounded_rectangle(
    (275, 228, 749, 702), radius=126, outline=(255, 245, 232, 54), width=5
)
seal_draw.rounded_rectangle((296, 249, 728, 681), radius=105, outline=(255, 245, 232, 35), width=3)
tile.alpha_composite(seal)

# Large Songti 衣.
font_path = "/System/Library/Fonts/Supplemental/Songti.ttc"
font = ImageFont.truetype(font_path, 338)
font_draw = ImageDraw.Draw(tile)
character = "衣"
bbox = font_draw.textbbox((0, 0), character, font=font)
char_w = bbox[2] - bbox[0]
char_h = bbox[3] - bbox[1]
x = (SIZE - char_w) / 2 - bbox[0]
y = 448 - char_h / 2 - bbox[1]
font_draw.text((x + 4, y + 8), character, font=font, fill=(93, 24, 19, 85))
font_draw.text((x, y), character, font=font, fill=(255, 247, 235, 255))

# Small caption dots / rule reminiscent of a clothing label.
label = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
label_draw = ImageDraw.Draw(label)
label_draw.line((345, 760, 679, 760), fill=(255, 246, 233, 45), width=3)
for cx in (408, 512, 616):
    label_draw.ellipse((cx - 4, 801 - 4, cx + 4, 801 + 4), fill=(255, 246, 233, 90))
tile.alpha_composite(label)

canvas.alpha_composite(tile)
canvas.save(BUILD / "icon.png")

# Complete macOS iconset for iconutil.
iconset = BUILD / "icon.iconset"
iconset.mkdir(parents=True, exist_ok=True)
icon_specs = {
    "icon_16x16.png": 16,
    "icon_16x16@2x.png": 32,
    "icon_32x32.png": 32,
    "icon_32x32@2x.png": 64,
    "icon_128x128.png": 128,
    "icon_128x128@2x.png": 256,
    "icon_256x256.png": 256,
    "icon_256x256@2x.png": 512,
    "icon_512x512.png": 512,
    "icon_512x512@2x.png": 1024,
}
for filename, dimension in icon_specs.items():
    resized = canvas.resize((dimension, dimension), Image.Resampling.LANCZOS)
    resized.save(iconset / filename, format="PNG", optimize=True)

# Mobile icon, adaptive icon and splash sources for Capacitor Assets.
assets = ROOT / "assets"
assets.mkdir(parents=True, exist_ok=True)
canvas.save(assets / "icon-only.png")

foreground = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
foreground_seal = seal.resize((640, 640), Image.Resampling.LANCZOS)
foreground.alpha_composite(foreground_seal, (192, 192))
foreground.save(assets / "icon-foreground.png")

background = Image.new("RGBA", (SIZE, SIZE), (31, 27, 23, 255))
background.save(assets / "icon-background.png")


def make_splash(bg_color: tuple[int, int, int], output: Path) -> None:
    splash = Image.new("RGB", (2732, 2732), bg_color)
    logo = canvas.resize((650, 650), Image.Resampling.LANCZOS)
    splash.paste(logo, ((2732 - 650) // 2, (2732 - 650) // 2), logo)
    splash.save(output, format="PNG", optimize=True)


make_splash((243, 237, 227), assets / "splash.png")
make_splash((31, 27, 23), assets / "splash-dark.png")

print(BUILD / "icon.png")
