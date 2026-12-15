from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "android" / "play"
ICON = OUT / "icon-512.png"
W, H = 1024, 500
CSS = "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"
SUB = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
HEAD = "/System/Library/Fonts/Supplemental/Arial Black.ttf"

def font(path, size):
    return ImageFont.truetype(path, size)

# Navy gradient background
bg = Image.new("RGB", (W, H))
pix = bg.load()
for y in range(H):
    for x in range(W):
        t = x / W
        pix[x, y] = (int(10 + 4 * t), int(38 + 26 * t), int(94 + 42 * t))

d = ImageDraw.Draw(bg, "RGBA")
# Decorative shapes
d.ellipse((735, -150, 1160, 275), fill=(255, 255, 255, 10))
d.ellipse((790, 330, 1130, 670), fill=(239, 83, 34, 28))
d.ellipse((-110, 300, 220, 630), fill=(255, 255, 255, 8))
d.line((64, 398, 720, 398), fill=(255, 255, 255, 38), width=2)

# Text
orange = (255, 111, 52)
white = (255, 255, 255)
soft = (208, 221, 255)
d.text((64, 62), "SISU 2026  ·  ENEM", font=font(SUB, 22), fill=orange)
d.text((62, 106), "Descubra onde", font=font(HEAD, 60), fill=white)
# Draw "sua nota " and "passa." in different colors
line2_y = 182
w1 = d.textlength("sua nota ", font=font(HEAD, 60))
d.text((62, line2_y), "sua nota ", font=font(HEAD, 60), fill=white)
d.text((62 + w1, line2_y), "passa.", font=font(HEAD, 60), fill=orange)
d.text((66, 276), "Simule suas notas do ENEM e compare", font=font(SUB, 24), fill=soft)
d.text((66, 310), "com a nota de corte de cada curso.", font=font(SUB, 24), fill=soft)
d.text((66, 424), "Simulação gratuita  ·  Android", font=font(SUB, 20), fill=(180, 198, 240))

# App icon with rounded corners and soft shadow
icon = Image.open(ICON).convert("RGB").resize((244, 244), Image.LANCZOS)
mask = Image.new("L", (244, 244), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, 243, 243), radius=46, fill=255)
shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle((760, 140, 1004, 384), radius=46, fill=(0, 0, 0, 110))
shadow = shadow.filter(ImageFilter.GaussianBlur(18))
bg = Image.alpha_composite(bg.convert("RGBA"), shadow)
bg.paste(icon, (760, 140), mask)
d = ImageDraw.Draw(bg, "RGBA")
d.rounded_rectangle((760, 140, 1003, 383), radius=46, outline=(255, 255, 255, 90), width=2)

bg.convert("RGB").save(OUT / "feature-graphic-1024x500.png", optimize=True)
print("saved", OUT / "feature-graphic-1024x500.png")
