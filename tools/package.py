"""Build store-ready extension zips from the repo root:

    python tools/package.py

Writes dist/cart-rate-v<version>-chrome.zip and ...-firefox.zip with
manifest.json at the archive root (as the stores require). Only runtime
files are included -- tests/, tools/, docs/, and .git never ship.

The Firefox zip differs from the Chrome zip only in the manifest's
background declaration: Firefox MV3 uses background.scripts, Chrome MV3
uses background.service_worker. Everything else is identical.
"""
import hashlib
import json
import os
import shutil
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

RUNTIME_FILES = [
    "manifest.json",
    "background.js",
    "common.js",
    "content.js",
    "popup.html",
    "popup.js",
    "settings.html",
    "settings.js",
]
ICON_FILES = ["icons/icon16.png", "icons/icon48.png", "icons/icon128.png"]


def load_manifest(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def validate(manifest, base_dir):
    """Fail loudly before zipping if the manifest references missing files."""
    errors = []
    if manifest.get("manifest_version") != 3:
        errors.append("manifest_version must be 3")
    if len(manifest.get("description", "")) > 132:
        errors.append("description exceeds the 132-character store limit")
    referenced = list(RUNTIME_FILES[1:])
    referenced += [manifest["action"]["default_popup"], "settings.html"]
    referenced += list(manifest.get("icons", {}).values())
    referenced += list(manifest.get("action", {}).get("default_icon", {}).values())
    for rel in sorted(set(referenced)):
        if not os.path.isfile(os.path.join(base_dir, rel)):
            errors.append("missing referenced file: %s" % rel)
    if errors:
        raise SystemExit("manifest validation failed:\n  " + "\n  ".join(errors))


def stage(target, manifest):
    if os.path.isdir(target):
        shutil.rmtree(target)
    os.makedirs(os.path.join(target, "icons"))
    for rel in RUNTIME_FILES[1:] + ICON_FILES:
        shutil.copy2(os.path.join(ROOT, rel), os.path.join(target, rel))
    with open(os.path.join(target, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
        fh.write("\n")
    validate(manifest, target)


def zip_dir(src, out):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for dirpath, _dirs, files in os.walk(src):
            for name in sorted(files):
                full = os.path.join(dirpath, name)
                zf.write(full, os.path.relpath(full, src))
    digest = hashlib.sha256(open(out, "rb").read()).hexdigest()
    print("wrote %s (%d bytes, sha256 %s)" % (out, os.path.getsize(out), digest[:16]))
    with zipfile.ZipFile(out) as zf:
        for name in zf.namelist():
            print("  " + name)


def main():
    chrome_manifest = load_manifest(os.path.join(ROOT, "manifest.json"))
    validate(chrome_manifest, ROOT)
    version = chrome_manifest["version"]

    firefox_manifest = json.loads(json.dumps(chrome_manifest))
    firefox_manifest["background"] = {"scripts": ["background.js"]}
    gecko = firefox_manifest.setdefault("browser_specific_settings", {}).setdefault("gecko", {})
    gecko.setdefault("id", "cart-rate@redivonaut.github.io")
    gecko.setdefault("strict_min_version", "128.0")

    build = os.path.join(ROOT, "build")
    dist = os.path.join(ROOT, "dist")
    for label, manifest in (("chrome", chrome_manifest), ("firefox", firefox_manifest)):
        target = os.path.join(build, label)
        stage(target, manifest)
        zip_dir(target, os.path.join(dist, "cart-rate-v%s-%s.zip" % (version, label)))
    print("done — upload the chrome zip to the Chrome Web Store / Edge, the firefox zip to AMO.")


if __name__ == "__main__":
    main()
