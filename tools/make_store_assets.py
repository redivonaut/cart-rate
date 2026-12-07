"""Generate placeholder store-listing screenshots from mock pages in
tools/store-assets-src/, using headless Edge or Chrome.

    python tools/make_store_assets.py

Outputs to store-assets/:
  screenshot-1-product-page.png       1280x800 (Chrome/Edge/Firefox)
  screenshot-2-popup-history.png      1280x800
  screenshot-3-settings.png           1280x800
  promo-tile-440x280.png              440x280  (optional small promo tile)
  icon-300x300.png                    300x300  (Edge logo, recommended size)

These are ILLUSTRATIVE placeholders built from mock pages (badge colours and
popup/settings layout match the real extension). Replace them with captures
of real grocery product pages before submitting, if possible.
"""
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "store-assets-src")
OUT = os.path.join(ROOT, "store-assets")

CANDIDATES = [
    os.environ.get("EDGE_PATH", ""),
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    shutil.which("msedge") or "",
    shutil.which("google-chrome") or "",
    shutil.which("chromium") or "",
]

SHOTS = [
    ("product.html", "screenshot-1-product-page.png", 1280, 800),
    ("popup.html", "screenshot-2-popup-history.png", 1280, 800),
    ("settings.html", "screenshot-3-settings.png", 1280, 800),
    ("promo-tile.html", "promo-tile-440x280.png", 440, 280),
]


def find_browser():
    for path in CANDIDATES:
        if path and os.path.isfile(path):
            return path
    raise SystemExit("no Edge/Chrome found; install one or set EDGE_PATH")


def png_size(path):
    with open(path, "rb") as fh:
        header = fh.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit("not a PNG: %s" % path)
    import struct
    return struct.unpack(">II", header[16:24])


def shoot(browser, html_rel, out_name, width, height):
    out = os.path.join(OUT, out_name)
    url = "file:///" + os.path.join(SRC, html_rel).replace("\\", "/")
    cmd = [
        browser, "--headless", "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--allow-file-access-from-files",
        "--window-size=%d,%d" % (width, height),
        "--screenshot=" + out, url,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    got = png_size(out)
    if got != (width, height):
        raise SystemExit("%s: expected %sx%s, got %s" % (out_name, width, height, got))
    print("wrote %s (%sx%s)" % (out, width, height))


def make_icon300():
    try:
        from PIL import Image
    except ImportError:
        print("skipped icon-300x300.png (Pillow not installed; the 128px icon works as a logo)")
        return
    src = Image.open(os.path.join(ROOT, "icons", "icon128.png")).convert("RGBA")
    dst = src.resize((300, 300), Image.LANCZOS)
    out = os.path.join(OUT, "icon-300x300.png")
    dst.save(out)
    print("wrote %s (300x300)" % out)


def main():
    os.makedirs(OUT, exist_ok=True)
    browser = find_browser()
    print("browser: %s" % browser)
    for html_rel, out_name, w, h in SHOTS:
        shoot(browser, html_rel, out_name, w, h)
    make_icon300()
    print("done — review store-assets/, then replace placeholders with real captures if you can.")


if __name__ == "__main__":
    main()
