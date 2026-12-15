#!/usr/bin/env python3
"""Inline the built JS/CSS into one HTML file.

Browsers block ES-module scripts loaded from file://, so the normal Vite
output shows a blank page when double-clicked. This produces a single
self-contained HTML that opens directly with no server.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
dist = ROOT / "dist/apps/easy-frontend"
html = (dist / "index.html").read_text()

js_match = re.search(r'<script type="module"[^>]*src="\./(assets/[^"]+\.js)"></script>', html)
css_match = re.search(r'<link rel="stylesheet"[^>]*href="\./(assets/[^"]+\.css)">', html)
if not js_match or not css_match:
    sys.exit("Could not find built JS/CSS references in dist index.html")

js = (dist / js_match.group(1)).read_text().replace("</script", "<\\/script")
css = (dist / css_match.group(1)).read_text()
# Script must run after #root exists: remove from <head>, append to <body>.
html = html.replace(js_match.group(0), "")
html = html.replace("</body>", f"<script>\n{js}\n</script></body>")
html = html.replace(css_match.group(0), f"<style>\n{css}\n</style>")

out = dist / "genshin-optimizer-easy.html"
out.write_text(html)
print(f"{out} ({out.stat().st_size // 1024} KiB) - double-click to open, no server needed")
