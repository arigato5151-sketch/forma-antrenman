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

    try:
        go("/")
        show("523 sonuç")
        fill("Egzersiz ara", "balance dome crunch")
        show("BOSU topunda mekik")
        tap("BOSU topunda mekik favorilere ekle")
        t.get_by_label("BOSU topunda mekik favorilerden çıkar").wait_for()
        tap("Favoriler")
        show("1 sonuç")
        fill("Egzersiz ara", "testbulunmaz")
        show("Hareket bulunamadı")
        tap("Aramayı ve filtreleri temizle")
        show("523 sonuç")
        print("library OK")
        click("Programlar")
        fill("Program adı", "Deneme programı")
        click("Program oluştur")
        fill("Gün adı", "Deneme günü")
        click("Günü ekle")
        fill("Egzersiz veya kas ara", "Balance Dome Crunch")
        tap("BOSU topunda mekik ekle")
        click("Antrenmanı başlat  →")
        show("SET 1 / 3")
        stale = t.context.new_page()
        stale.goto(t.url, wait_until="domcontentloaded")
        stale.get_by_text("SET 1 / 3", exact=True).wait_for()
        fill("Kaldırılan ağırlık, kilogram", "-3")
        click("Seti tamamla  ✓")
        show("Ağırlığı 0 veya pozitif bir sayı olarak gir. Örneğin 12,5.")
        fill("Kaldırılan ağırlık, kilogram", "12,5")
        fill("Tamamlanan tekrar", "2,5")
        click("Seti tamamla  ✓")
        show("Tekrar sayısını en az 1 olacak şekilde tam sayı olarak gir.")
        fill("Tamamlanan tekrar", "8")
        click("Seti tamamla  ✓")
        show("SET 2 / 3")
        stale.get_by_label("Kaldırılan ağırlık, kilogram").fill("100")
        stale.get_by_text("Seti tamamla  ✓", exact=True).click()
        stale.get_by_text("Kayıt doğrulanamadı.", exact=False).wait_for()
        stale.get_by_text("Yeniden yükle", exact=True).click()
        stale.get_by_text("SET 2 / 3", exact=True).wait_for()
        assert (
            stale.get_by_label("Kaldırılan ağırlık, kilogram").input_value() == "12,5"
        )
        stale.close()
        print("stale write blocked")
        t.reload(wait_until="domcontentloaded")
        show("SET 2 / 3")
        assert t.get_by_label("Kaldırılan ağırlık, kilogram").input_value() == "12,5"
        show("Dinlenmeyi geç")
        print("reload OK")
        click("‹  Antrenmandan çık")
        click("Geçmiş")
        click("Antrenmana devam et")
        show("SET 2 / 3")
        click("Dinlenmeyi geç")
        click("Seti tamamla  ✓")
        show("SET 3 / 3")
        click("Dinlenmeyi geç")
        click("Antrenmanı tamamla")
        show("Antrenman tamamlandı")
        t.reload(wait_until="domcontentloaded")
        show("Antrenman tamamlandı")
        click("Programlarıma dön")
        click("Geçmiş")
        show("Tamamlandı")
        show("12.5 kg")
        show("3 set")
        print("history OK")
        go("/workout/missing")
        show("Antrenman bulunamadı veya programda hareket kalmadı.")
        print("missing OK")
    finally:
        b.close()

