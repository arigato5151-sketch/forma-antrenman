"""Run with Expo web on localhost:8081 in an isolated test browser."""

import asyncio
import sys
import json
from pathlib import Path

from playwright.async_api import async_playwright

root = Path(__file__).resolve().parents[1]
ids = list(
    json.loads((root / "scripts/animated-exercises.json").read_text(encoding="utf8"))
)


if sys.argv[1:]:
    requested = sys.argv[1:]
    if set(requested).difference(ids):
        raise ValueError("Bilinmeyen hareket")
    ids = requested


async def check(page, keys):
    for key in keys:
        await page.goto(
            "http://localhost:8081/exercise/" + key,
            wait_until="domcontentloaded",
            timeout=50000,
        )
        print(key, "loaded",flush=True)
        await page.wait_for_function(
            """key=>{
            const video=document.querySelector('video');
            return video && video.currentSrc.includes(key+'-kas.mp4') && video.loop &&
                video.currentTime>0 && !video.paused && video.videoWidth===640
        }""",
            arg=key,
            timeout=35000,
        )
        print(key, "OK", flush=True)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context(viewport={"width": 390, "height": 844})
        await context.route(
            "**/*",
            lambda route: route.continue_() if route.request.url.startswith(
                ("http://localhost:8081/", "blob:", "data:")
            ) else route.abort(),
        )
        errors = []
        pages = [await context.new_page() for _ in range(3)]
        for page in pages:
            page.on("pageerror", lambda error: (print(error, flush=True), errors.append(str(error))))
        # Keep the first database connection available while other tabs navigate.
        await check(pages[0], ids[:1])
        await asyncio.gather(check(pages[1], ids[1::2]), check(pages[2], ids[2::2]))
        await browser.close()
        if errors:
            raise RuntimeError(errors)
        print(len(ids), "OK")


asyncio.run(main())

