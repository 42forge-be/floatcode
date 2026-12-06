"""Draws FloatCode's app icon and menu-bar (tray) icons into build/.

Run: python3 scripts/make-icons.py   (needs Pillow; on macOS also builds icon.icns with iconutil)
"""
import os
import shutil
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, "build")
os.makedirs(BUILD, exist_ok=True)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))


def app_icon(size=1024):
    S = 4  # supersample
    W = size * S
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))

    # macOS icon grid: 824px body centred on a 1024 canvas
    inset = int(W * 100 / 1024)
    body = (inset, inset, W - inset, W - inset)
    radius = int((body[2] - body[0]) * 0.225)

    # gradient background
    grad = Image.new("RGBA", (W, W))
    gd = ImageDraw.Draw(grad)
    top, bottom = (84, 120, 255, 255), (125, 84, 240, 255)
    for y in range(W):
        gd.line([(0, y), (W, y)], fill=lerp(top, bottom, y / W))
    mask = Image.new("L", (W, W), 0)
    ImageDraw.Draw(mask).rounded_rectangle(body, radius, fill=255)
    img.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(img)
    bw = body[2] - body[0]

    def box(x0, y0, x1, y1):
        return (body[0] + bw * x0, body[1] + bw * y0, body[0] + bw * x1, body[1] + bw * y1)

    # the "page" being read, behind
    page = box(0.12, 0.14, 0.62, 0.80)
    d.rounded_rectangle(page, int(bw * 0.04), fill=(250, 246, 236, 255))
    for i in range(7):
        y = 0.24 + i * 0.075
        x1 = 0.54 if i % 3 != 2 else 0.42
        d.rounded_rectangle(box(0.19, y, x1, y + 0.025), int(bw * 0.012), fill=(196, 190, 176, 255))

    # floating code window, in front, with a soft shadow
    win = box(0.34, 0.36, 0.90, 0.86)
    shadow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        (win[0] + bw * 0.01, win[1] + bw * 0.03, win[2] + bw * 0.01, win[3] + bw * 0.03),
        int(bw * 0.06), fill=(20, 10, 60, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(bw * 0.035))
    img.alpha_composite(shadow)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle(win, int(bw * 0.06), fill=(30, 33, 43, 255))
    # title bar dots
    for i, col in enumerate([(255, 95, 87), (254, 188, 46), (40, 200, 64)]):
        cx, cy = win[0] + bw * (0.065 + i * 0.055), win[1] + bw * 0.06
        r = bw * 0.018
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col + (255,))
    # </> glyph
    lw = int(bw * 0.04)
    cx, cy = (win[0] + win[2]) / 2, win[1] + (win[3] - win[1]) * 0.58
    h = bw * 0.11
    green, cyan = (110, 231, 160, 255), (120, 200, 255, 255)
    d.line([(cx - bw * 0.10, cy - h), (cx - bw * 0.19, cy), (cx - bw * 0.10, cy + h)], fill=cyan, width=lw, joint="curve")
    d.line([(cx + bw * 0.10, cy - h), (cx + bw * 0.19, cy), (cx + bw * 0.10, cy + h)], fill=cyan, width=lw, joint="curve")
    d.line([(cx + bw * 0.04, cy - h * 1.05), (cx - bw * 0.04, cy + h * 1.05)], fill=green, width=lw)
    for (x, y) in [(cx - bw * 0.19, cy), (cx + bw * 0.19, cy)]:
        r = lw / 2
        d.ellipse((x - r, y - r, x + r, y + r), fill=cyan)

    return img.resize((size, size), Image.LANCZOS)


def tray_icon(px, color=(0, 0, 0, 255)):
    """Monochrome icon: a small window outline with </> inside."""
    S = 8
    W = px * S
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    lw = max(S, int(W * 0.085))
    pad = W * 0.08
    d.rounded_rectangle((pad, W * 0.14, W - pad, W * 0.86), int(W * 0.14), outline=color, width=lw)
    cy = W * 0.5
    h = W * 0.15
    d.line([(W * 0.40, cy - h), (W * 0.28, cy), (W * 0.40, cy + h)], fill=color, width=lw, joint="curve")
    d.line([(W * 0.60, cy - h), (W * 0.72, cy), (W * 0.60, cy + h)], fill=color, width=lw, joint="curve")
    return img.resize((px, px), Image.LANCZOS)


def main():
    icon = app_icon(1024)
    icon.save(os.path.join(BUILD, "icon.png"))

    tray_icon(18).save(os.path.join(BUILD, "trayTemplate.png"))
    tray_icon(36).save(os.path.join(BUILD, "trayTemplate@2x.png"))
    tray_icon(32, (230, 232, 238, 255)).save(os.path.join(BUILD, "tray.png"))

    if sys.platform == "darwin" and shutil.which("iconutil"):
        iconset = os.path.join(BUILD, "icon.iconset")
        os.makedirs(iconset, exist_ok=True)
        for s in [16, 32, 128, 256, 512]:
            icon.resize((s, s), Image.LANCZOS).save(os.path.join(iconset, f"icon_{s}x{s}.png"))
            icon.resize((s * 2, s * 2), Image.LANCZOS).save(os.path.join(iconset, f"icon_{s}x{s}@2x.png"))
        subprocess.run(["iconutil", "-c", "icns", iconset, "-o", os.path.join(BUILD, "icon.icns")], check=True)
        shutil.rmtree(iconset)
    print("icons written to", BUILD)


if __name__ == "__main__":
    main()
