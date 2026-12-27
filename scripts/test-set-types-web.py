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
        t.get_by_text(name, exact=True).filter(visible=True).first.click()

    def body():
        return t.locator("body").inner_text()

    t.set_default_timeout(20000)

    def show(name):
        t.get_by_text(name, exact=True).filter(visible=True).first.wait_for()

    def fill(label, value):
        t.get_by_label(label, exact=True).filter(visible=True).first.fill(value)

    def tap(name):
        t.get_by_role("button", name=name, exact=True).first.click()

    def choose(kind):
        button = t.get_by_role("radio", name=kind, exact=True)
        button.click()
        t.get_by_role("radio", name=kind, checked=True).wait_for()

    def second_tab():
        page = t.context.new_page()
        page.goto(t.url, wait_until="domcontentloaded")
        return page

    try:
        go("/programs")
        fill("Program adı", "Set denemesi")
        click("Program oluştur")
        fill("Gün adı", "Set günü")
        click("Günü ekle")
        fill("Egzersiz veya kas ara", "Balance Dome Crunch")
        tap("BOSU topunda mekik ekle")
        click("Antrenmanı başlat  →")
        show("SET 1 / 3")
        other = second_tab()
        other.get_by_text("SET 1 / 3").wait_for()
        choose("Drop")
        choose("Isınma")
        other.get_by_role("radio", name="Drop").click()
        other.get_by_text("Set değişikliği doğrulanamadı.", exact=False).wait_for()
        other.close()
        t.reload(wait_until="domcontentloaded")
        t.get_by_role("radio", name="Isınma", checked=True).wait_for()
        print("Saved selection and stale type edit OK", flush=True)
        fill("Kaldırılan ağırlık, kilogram", "99")
        fill("Tamamlanan tekrar", "5")
        click("Seti tamamla  ✓")
        show("SET 2 / 3")
        click("Dinlenmeyi geç")
        fill("Kaldırılan ağırlık, kilogram", "12")
        fill("Tamamlanan tekrar", "10")
        click("Seti tamamla  ✓")
        show("SET 3 / 3")
        click("Dinlenmeyi geç")
        other = second_tab()
        other.get_by_text("SET 3 / 3").wait_for()
        tap("Ek set ekle")
        show("SET 3 / 4")
        other.get_by_text("Dinlenmeyi geç").click()
        other.get_by_text("Antrenmanı tamamla").click()
        other.get_by_text("Kayıt doğrulanamadı.", exact=False).wait_for()
        other.close()
        print("Stale completion blocked OK", flush=True)
        click("Seti tamamla  ✓")
        show("SET 4 / 4")
        show("EK SET")
        choose("Drop")
        click("‹  Antrenmandan çık")
        click("Geçmiş")
        show("Kısmi kayıt")
        show("2 normal · 1 ısınma · 0 drop")
        show("Tamamlanmış antrenman yok.")
        click("Antrenmana devam et")
        show("SET 4 / 4")
        t.get_by_role("radio", name="Drop", checked=True).wait_for()
        click("Dinlenmeyi geç")
        fill("Kaldırılan ağırlık, kilogram", "8")
        fill("Tamamlanan tekrar", "6")
        click("Antrenmanı tamamla")
        show("Antrenman tamamlandı")
        t.reload(wait_until="domcontentloaded")
        show("Antrenman tamamlandı")
        go("/history")
        show("4 set")
        show("2 normal · 1 ısınma · 1 drop · 1 ek set dahil")
        show("3 set · 26 tekrar")
        show("Ayrıca 1 ısınma seti")
        show("3 set")
        show("12 kg")
        print("Resume, completed counts, muscle totals and max weight OK", flush=True)
        go("/programs")
        click("Set denemesi")
        click("Set günü")
        click("Antrenmanı başlat  →")
        show("SET 1 / 3")
        t.get_by_role("radio", name="Normal", checked=True).wait_for()
        show("1. set · 99 kg × 5 tekrar")
        show("4. set · 8 kg × 6 tekrar · Drop · Ek set")
        other = second_tab()
        other.get_by_text("SET 1 / 3").wait_for()
        tap("Ek set ekle")
        show("SET 1 / 4")
        other.get_by_label("Ek set ekle").click()
        other.get_by_text("Set değişikliği doğrulanamadı.", exact=False).wait_for()
        other.close()
        go("/history")
        show("Taslak")
        click("Antrenmana devam et")
        show("SET 1 / 4")
        print("Plan unchanged, previous types, concurrent add and draft OK")
        # A fresh profile has no previous session or chart. A warmup-only
        # session counts as training activity but not as working volume.
        t = b.new_context(viewport={"width": 360, "height": 640}).new_page()
        t.context.route(
            "**/*",
            lambda route: (
                route.continue_()
                if route.request.url.startswith(
                    ("http://localhost:8081/", "blob:", "data:")
                )
                else route.abort()
            ),
        )
        go("/programs")
        fill("Program adı", "Isınma testi")
        click("Program oluştur")
        fill("Gün adı", "İki hareket")
        click("Günü ekle")
        for query, name in [
            ("Balance Dome Crunch", "BOSU topunda mekik"),
            ("Weighted Pull-Up", "Ağırlıklı barfiks"),
        ]:
            fill("Egzersiz veya kas ara", query)
            tap(name + " ekle")
            for count in [3, 2]:
                t.get_by_role("button", name=f"Set azalt, mevcut değer {count}").click()
            t.get_by_role("button", name="Set azalt, mevcut değer 1").last.wait_for()
        click("Antrenmanı başlat  →")
        show("HAREKET 1 / 2")
        tap("Ek set ekle")
        show("SET 1 / 2")
        for number in [1, 2]:
            choose("Isınma")
            click("Seti tamamla  ✓")
            click("Dinlenmeyi geç")
            if number == 1:
                show("HAREKET 1 / 2")
                show("EK SET")
        show("HAREKET 2 / 2")
        show("SET 1 / 1")
        choose("Isınma")
        click("Antrenmanı tamamla")
        show("Antrenman tamamlandı")
        go("/history")
        show("0 set · 0 tekrar")
        show("Ayrıca 3 ısınma seti")
        show("Henüz ilerleme verisi yok")
        print("Multiple exercises and warmup-only session OK")
    except Exception:
        print(t.url, body()[-1000:])
        raise
    finally:
        b.close()
