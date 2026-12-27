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
        t.get_by_label(label, exact=True).first.fill(value)

    def tap(name):
        t.get_by_role("button", name=name, exact=True).first.click()

    detail = "/exercise/balance-dome-crunch"
    field = "Kişisel egzersiz notu"
    weight = "Kaldırılan ağırlık, kilogram"

    try:
        # Two Mondays across the year boundary, without changing the system clock.
        t.clock.set_fixed_time("2026-12-28T10:00:00Z")
        go(detail)
        show("Bu hareket için henüz notun yok.")
        tap("Not ekle")
        fill(field, "Dengeyi koru")
        tap("Notu kaydet")
        show("Not kaydedildi.")
        t.reload(wait_until="domcontentloaded")
        show("Dengeyi koru")
        t.wait_for_function("document.querySelector('video')?.currentTime > 0.1")
        stale = t.context.new_page()
        stale.goto(url + detail, wait_until="domcontentloaded")
        stale.get_by_text("Notu düzenle", exact=True).click()
        stale.get_by_label(field).fill("Eski taslak")
        tap("Notu düzenle")
        fill(field, "Yavaş in")
        tap("Notu kaydet")
        show("Yavaş in")
        stale.get_by_text("Notu kaydet", exact=True).click()
        stale.get_by_text("Not başka bir ekranda değişti.", exact=False).wait_for()
        assert stale.get_by_label(field).input_value() == "Eski taslak"
        stale.get_by_text("Vazgeç", exact=True).click()
        stale.get_by_text("Yavaş in", exact=True).wait_for()
        stale.close()
        print("Note persistence, concurrent edits and video OK", flush=True)

        go("/programs")
        fill("Program adı", "İlerleme")
        click("Program oluştur")
        fill("Gün adı", "Karın günü")
        click("Günü ekle")
        fill("Egzersiz veya kas ara", "Balance Dome Crunch")
        tap("BOSU topunda mekik ekle")
        click("Antrenmanı başlat  →")
        show("Bu hareket için tamamlanmış antrenman yok.")
        show("Yavaş in")
        tap("Notu düzenle")
        fill(field, "İkinci not")
        tap("Notu kaydet")
        show("İkinci not")
        fill(weight, "7,5")
        fill("Tamamlanan tekrar", "8")
        click("Seti tamamla  ✓")
        click("Dinlenmeyi geç")
        fill(weight, "0")
        fill("Tamamlanan tekrar", "11")
        click("Seti tamamla  ✓")
        click("Dinlenmeyi geç")
        click("Antrenmanı tamamla")
        show("Antrenman tamamlandı")
        print("First session OK", flush=True)

        t.clock.set_fixed_time("2027-01-04T10:00:00Z")
        go("/programs")
        click("İlerleme")
        click("Karın günü")
        t.get_by_role("button",name="Set artır",exact=False).first.click()
        show("4")
        click("Antrenmanı başlat  →")
        show("1. set · 7,5 kg × 8 tekrar")
        show("İkinci not")
        assert t.get_by_label(weight).input_value() == "0"
        click("Seti tamamla  ✓")
        show("2. set · 0 kg × 11 tekrar")
        go("/history")
        show("Kısmi kayıt")
        show("3 set · 30 tekrar")
        show("Tamamlanmış antrenman yok.")
        click("Antrenmana devam et")
        show("2. set · 0 kg × 11 tekrar")
        for _ in range(2):
            click("Dinlenmeyi geç")
            click("Seti tamamla  ✓")
        show("Önceki antrenmanda bu set yok.")
        click("Dinlenmeyi geç")
        click("Antrenmanı tamamla")
        show("Antrenman tamamlandı")
        go("/history")
        show("4 set · 40 tekrar")
        show("3 set · 30 tekrar")
        show("Düz karın kası")
        show("Önceki hafta · 3 set")
        t.reload(wait_until="domcontentloaded")
        show("4 set · 40 tekrar")
        print("Set matching, resume, partial exclusion and weekly totals OK",flush=True)
        go(detail)
        show("İkinci not")
        tap("Notu düzenle")
        fill(field, "")
        tap("Notu sil")
        show("Not silindi.")
        t.reload(wait_until="domcontentloaded")
        show("Bu hareket için henüz notun yok.")
        print("Note deletion OK")
    except Exception:
        print(t.url, body()[-650:])
        raise
    finally:
        b.close()
