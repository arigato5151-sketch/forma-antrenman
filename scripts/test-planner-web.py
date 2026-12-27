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
        go("/programs")
        click("Bana program hazırla")
        assert "planner" not in body().splitlines()
        tap("Orta")
        tap("Halter ve plakalar")
        tap("1 gün")
        tap("Taslağı göster")
        show("Eğilerek halterle kürek çekişi")
        assert "Halterle arka çömelme" not in body()
        assert "Bükülü kolla halterle baş arkası çekiş" not in body()
        tap("Taslağı bırak ve ayarla")
        tap("Düz sehpa")
        tap("Taslağı göster")
        for _ in range(3):
            tap("1. gün · Tüm vücut Çekiş hareketini değiştir")
        show("Bükülü kolla halterle baş arkası çekiş")
        show("Orta seviye · Halter ve plakalar + Düz sehpa")
        assert "Yatarak halter göğüs presi" not in body()
        fill("Taslak adı", "Sehpalı plan")
        tap("Taslağı kaydet")
        t.wait_for_url("**/program/plan-*")
        show("1. gün · Tüm vücut")
        t.reload(wait_until="domcontentloaded")
        click("1. gün · Tüm vücut")
        show("Bükülü kolla halterle baş arkası çekiş")
        print("barbell and bench saved, reload OK")
        go("/planner")
        tap("5 gün")
        tap("Barfiks demiri")
        tap("Kürek kemiği barfiksi ekle")
        tap("Taslağı göster")
        show("5. gün · Tüm vücut")
        show("Kürek kemiği barfiksi")
        assert "Eksik grup · Çekiş" in body()
        show("Eksik taslağı kaydet")
        tap("‹ Programlar")
        show("Programlarım · 1")
        click("Bana program hazırla")
        tap("1 gün")
        tap("Orta")
        tap("Kuvvet")
        tap("Dambıl çifti")
        tap("Taslağı göster")
        show("Dambılla öne adım")
        show("Tekrar · 6")
        show("Dinlenme (sn) · 120")
        for _ in range(10):
            if "Göğüste tek dambılla çömelme" in body():
                break
            tap("1. gün · Tüm vücut Diz hareketini değiştir")
        show("Göğüste tek dambılla çömelme")
        tap("1. gün · Tüm vücut Diz Set artır")
        tap("1. gün · Tüm vücut Diz Tekrar artır")
        tap("1. gün · Tüm vücut Diz Dinlenme (sn) azalt")
        show("Dinlenme (sn) · 105")
        fill("Taslak adı", "   ")
        assert t.get_by_role("button", name="Taslağı kaydet").is_disabled()
        fill("Taslak adı", "Plan A")
        tap("1. gün · Tüm vücut ek hareket seç")
        fill("Ek hareket veya kas ara", "gövde sabit")
        tap("Dambılla gövde sabit kol bükme ekle · Dambıl çifti")
        for attempt in range(2):
            tap("1. gün · Tüm vücut ek hareket seç")
            fill("Ek hareket veya kas ara", "zzzz")
            show("Eklenebilecek eşleşme yok.")
            fill("Ek hareket veya kas ara", "kol bükme")
            tap("Dambılla kol bükme ekle · Dambıl çifti")
            show("Dambılla kol bükme")
            if not attempt:
                tap("1. gün · Tüm vücut Ek Dambılla kol bükme kaldır")
        tap("1. gün · Tüm vücut Ek Dambılla kol bükme Set artır")
        other = t.context.new_page()
        other.goto(url + "/programs", wait_until="domcontentloaded")
        other.get_by_text("Programlarım · 1", exact=True).wait_for()
        other.get_by_text("Bana program hazırla", exact=True).click()
        for label in ["Kas gelişimi", "Direnç bandı ve sabitleme noktası", "Taslağı göster"]:
            other.get_by_role("button", name=label, exact=True).click()
        other.get_by_text("Ayakta direnç bandıyla kürek çekişi", exact=True).first.wait_for()
        other.get_by_label("Taslak adı").fill("Plan B")
        print("missing pull, cancel, goal, level, swap, controls, no implicit write OK")
        for page in [other,t]:
            page.get_by_role("button", name="Taslağı kaydet", exact=True).click()
        other.wait_for_url("**/program/plan-*")
        other.get_by_text("3. gün · Tüm vücut", exact=True).wait_for()
        t.wait_for_url("**/program/plan-*")
        show("1. gün · Tüm vücut")
        go("/programs")
        show("Programlarım · 3")
        show("3 gün · 15 hareket")
        show("1 gün · 7 hareket")
        click("Plan A")
        click("1. gün · Tüm vücut")
        show("Göğüste tek dambılla çömelme")
        t.reload(wait_until="domcontentloaded")
        show("Dambılla kol bükme")
        show("Dambılla gövde sabit kol bükme")
        print("Ek hareket, arama, kaldırma, kayıt ve yenileme OK")
        print(body()[:300])
        click("Antrenmanı başlat  →")
        show("SET 1 / 4")
        assert t.get_by_label("Tamamlanan tekrar").input_value() == "7"
        print("two tabs, persisted counts, workout OK")
    finally:
        print(body()[:420])
        b.close()
