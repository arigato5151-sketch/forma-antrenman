"""Run against local Expo web. All writes use a disposable browser profile."""

from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch()
    t = b.new_context(viewport={"width": 360, "height": 640}).new_page()
    t.context.route(
        "**/*",
        lambda r: (
            r.continue_()
            if r.request.url.startswith(("http://localhost:8081/", "blob:", "data:"))
            else r.abort()
        ),
    )
    url = "http://localhost:8081"

    def go(path):
        t.goto(url + path, wait_until="domcontentloaded", timeout=45000)

    def click(name):
        t.get_by_text(name, exact=True).filter(visible=True).last.click()

    def body():
        return t.locator("body").inner_text()

    t.set_default_timeout(20000)

    def show(name):
        t.get_by_text(name, exact=True).filter(visible=True).first.wait_for()

    def fill(label, value):
        t.get_by_label(label, exact=True).first.fill(value)

    def tap(name):
        t.get_by_role("button", name=name, exact=True).first.click()

    try:
        for path in ["/", "/programs", "/"]:
            if t.is_closed():
                t = b.new_context().new_page()
                t.context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(
                    (url + "/", "blob:", "data:")) else r.abort())
            errors = []
            t.on("pageerror", lambda e: errors.append(str(e)))
            go(path)
            for attempt in range(2):
                if path == "/programs":
                    show("Bana program hazırla")
                    click("Egzersizler")
                t.wait_for_url(url + "/")
                show("523 sonuç")
                click("Programlar")
                show("Bana program hazırla")
                t.wait_for_url(url + "/programs")
                assert "Veritabanı bağlantısı hazır değil" not in body()
                assert not errors, errors
                if attempt == 0:
                    if path == "/":
                        click("Egzersizler")
                        show("523 sonuç")
                    t.wait_for_url(url + path)
                    t.wait_for_timeout(450)
                    t.reload(wait_until="domcontentloaded")
            print(path, "cold start and reload OK")
            t.context.close()
    finally:
        b.close()
