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

    try:
        go("/planner")
        tap("Orta")
        tap("1 gün")
        tap("Kettlebell (tek)")
        tap("İki ince ağırlık plakası")
        tap("Taslağı göster")
        def pick(query):
            tap("1. gün · Tüm vücut ek hareket seç")
            fill("Ek hareket veya kas ara",query)

        for q in ("Yerden çift kulplu ağırlıkla omuzlama", "İki elde plaka"):
            pick(q)
            show("Eklenebilecek eşleşme yok.")
            tap("1. gün · Tüm vücut seçimi kapat")
        tap("Taslağı bırak ve ayarla")
        tap("İkinci kettlebell")
        tap("İkinci ince plaka çifti")
        tap("Taslağı göster")
        pick("Süreli tutuş")
        tap("İki elde plaka sıkıştırma ekle · İki ince ağırlık plakası + İkinci ince plaka çifti")
        show("Süre (sn) · 20")
        pick("Olimpik")
        tap("Yerden çift kulplu ağırlıkla omuzlama ekle · Kettlebell (tek) + İkinci kettlebell")
        show("Tekrar · 2")
        show("Dinlenme (sn) · 150")
        pick("Patlayıcı")
        tap("Sıçramalı çömelme ekle · Vücut ağırlığı")
        show("Tekrar · 4")
        pick("dinamik esneme")
        tap("Ayakta yana esneme ekle · Vücut ağırlığı")
        show("Tekrar · 6")
        fill("Taslak adı","Kategoriler")
        tap("Eksik taslağı kaydet" if "Eksik taslağı kaydet" in body() else "Taslağı kaydet")
        t.wait_for_url("**/program/plan-*")
        show("Program günleri · 1")
        click("1. gün · Tüm vücut")
        t.wait_for_url("**/program/day/*")
        show("20 sn")
        t.reload(wait_until="domcontentloaded")
        show("20 sn")
        content=body()
        assert content.index("Ayakta yana esneme") < content.index("Yerden çift kulplu ağırlıkla omuzlama") < content.index("Sıçramalı çömelme") < content.index("İki elde plaka sıkıştırma")
        click("Antrenmanı başlat  →")
        show("Bu antrenman · 1 set × 6 tekrar · set arası 30 sn")
        click("Seti tamamla  ✓")
        show("Bu antrenman · 3 set × 2 tekrar · set arası 150 sn")
        print("Category templates, required pairs, order, saved targets OK")
    finally:
        print(body()[:450])
        b.close()
