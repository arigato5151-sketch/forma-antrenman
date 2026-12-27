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

    t.set_default_timeout(45000)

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
        fill("Program adı", "Zaman")
        click("Program oluştur")
        fill("Gün adı", "Süre günü")
        click("Günü ekle")
        fill("Egzersiz veya kas ara", "jumping jacks")
        tap("Kolları ve bacakları açarak sıçrama ekle")
        show("30 sn")
        tap("Süre artır, mevcut değer 30 sn")
        show("35 sn")
        t.reload(wait_until="domcontentloaded")
        show("35 sn")
        click("Antrenmanı başlat  →")
        show("Bu antrenman · 3 set × 35 sn · set arası 45 sn")
        other = second_tab()
        other.get_by_text("SET 1 / 3").wait_for()
        tap("Sayacı başlat")
        show("Sayacı durdur")
        other.get_by_text("Seti tamamla  ✓", exact=True).click()
        other.get_by_text("Kayıt doğrulanamadı.", exact=False).wait_for()
        other.close()
        go("/history")
        click("Antrenmana devam et")
        show("Sayacı durdur")
        t.reload(wait_until="domcontentloaded")
        show("Sayacı durdur")
        t.wait_for_timeout(1100)
        tap("Sayacı durdur")
        show("Sayacı başlat")
        seconds = "Tamamlanan süre, saniye"
        measured = t.get_by_label(seconds).input_value()
        assert int(measured) >= 1
        t.reload(wait_until="domcontentloaded")
        show("SET 1 / 3")
        assert t.get_by_label(seconds).input_value() == measured
        print("Running and stopped timer reload + stale save blocked OK", flush=True)
        fill(seconds, "0")
        click("Seti tamamla  ✓")
        show("Süreyi en az 1 saniye olacak şekilde tam sayı olarak gir.")
        fill(seconds, "22")
        click("Seti tamamla  ✓")
        show("SET 2 / 3")
        click("Dinlenmeyi geç")
        choose("Isınma")
        fill(seconds,"11")
        click("Seti tamamla  ✓")
        show("SET 3 / 3")
        click("Dinlenmeyi geç")
        tap("Ek set ekle")
        show("SET 3 / 4")
        fill(seconds,"20")
        click("Seti tamamla  ✓")
        show("SET 4 / 4")
        click("Dinlenmeyi geç")
        fill(seconds,"8")
        click("Antrenmanı tamamla")
        show("Antrenman tamamlandı")
        go("/history")
        show("3 set · 50 sn")
        show("50 sn")
        show("Ayrıca 1 ısınma seti")
        go("/programs")
        click("Zaman")
        click("Süre günü")
        click("Antrenmanı başlat  →")
        show("1. set · 22 sn")
        print("Manual duration, extra, warmup exclusion, progress and previous OK",flush=True)
        go("/planner")
        tap("1 gün")
        tap("Taslağı göster")
        tap("1. gün · Tüm vücut ek hareket seç")
        fill("Ek hareket veya kas ara","Kardiyo")
        tap("Dağ tırmanışı ekle · Vücut ağırlığı")
        show("Süre (sn) · 30")
        tap("1. gün · Tüm vücut Ek Dağ tırmanışı Süre (sn) artır")
        fill("Taslak adı","Zamanlı taslak")
        tap("Eksik taslağı kaydet")
        t.wait_for_url("**/program/plan-*")
        show("Program günleri · 1")
        click("1. gün · Tüm vücut")
        t.wait_for_url("**/program/day/*")
        show("35 sn")
        t.reload(wait_until="domcontentloaded")
        show("35 sn")
        print("Timed planner draft save and reload OK")
    finally:
        print(body()[:530])
        b.close()
