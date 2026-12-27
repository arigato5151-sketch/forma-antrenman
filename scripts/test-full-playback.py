"""Check full-speed playback using only local files and a temporary browser."""
import json
import os
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root / 'scripts/animated-exercises.json').read_text('utf8'))
keys = sys.argv[1:] or list(catalog)
if set(keys).difference(catalog):
    raise ValueError("Bilinmeyen hareket")

with tempfile.TemporaryDirectory() as folder, sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 960, "height": 960}, offline=True)
    batch = int(os.environ.get("FORMA_BATCH", "16"))
    assert 1 <= batch <= 16
    for start in range(0, len(keys), batch):
        group = keys[start:start+batch]
        html = Path(folder) / f"{start}.html"
        tags = ['<style>body{margin:0}video{width:25%;height:25%}</style>']
        for key in group:
            url = (root / 'assets/exercise-originals' / f"{key}-kas.mp4").as_uri()
            tags.append(f"""<video muted autoplay playsinline src="{url}"
                onplaying="this.dataset.start ??= performance.now()"
                onended="this.dataset.end=performance.now();
                this.dataset.seconds=this.currentTime;
                this.dataset.drops=this.getVideoPlaybackQuality().droppedVideoFrames;
                this.dataset.frames=this.getVideoPlaybackQuality().totalVideoFrames"></video>""")
        html.write_text(''.join(tags), encoding='utf8')
        page.goto(html.as_uri())
        for index, key in enumerate(group):
            clip = page.locator("video").nth(index)
            clip.locator("xpath=self::*[@data-end]").wait_for(timeout=20000)
            elapsed = float(clip.get_attribute("data-end")) - float(clip.get_attribute("data-start"))
            seconds = float(clip.get_attribute("data-seconds"))
            frames = int(clip.get_attribute("data-frames"))
            drops = int(clip.get_attribute("data-drops"))
            print(key, seconds, frames, drops, round(elapsed), flush=True)
            assert abs(seconds - 4) < .01 and elapsed > 3700 and frames > 0, key
    browser.close()
