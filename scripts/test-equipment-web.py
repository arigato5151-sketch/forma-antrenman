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
        t.get_by_label(label, exact=True).first.fill(value)

    def tap(name):
        t.get_by_role("button", name=name, exact=True).first.click()

    try:
        press = "Yatarak halter göğüs presi"
        bench = "Halter ve plakalar + Düz sehpa"
        setup = bench + " + Squat ve bench press için ayarlanabilir raf"
        go("/")
        show("523 sonuç")
        fill("Egzersiz ara", "bent arm barbell pullover")
        title = "Bükülü kolla halterle baş arkası çekiş"
        show(title)
        show(bench)
        tap("Düz sehpa")
        show(title)
        tap("Vücut ağırlığı")
        show("Hareket bulunamadı")
        tap("Düz sehpa")
        show(title)
        print("full equipment filters OK")
        click(title)
        t.wait_for_url("**/exercise/bent-arm-barbell-pullover")
        show("EKİPMAN")
        show(bench)
        print("card and detail OK")
        t.wait_for_timeout(400)
        go("/exercise/lat-pulldown")
        show("EKİPMAN")
        show("Diz pedli üstten çekiş istasyonu + Geniş düz makara barı")
        go("/exercise/band-assisted-pull-ups")
        show("EKİPMAN")
        show("Barfikse uygun kapalı destek bandı + Barfiks demiri")
        go("/exercise/scapular-pull-ups")
        show("EKİPMAN")
        show("Barfiks demiri")
        go("/exercise/barbell-curl")
        show("EKİPMAN")
        show("Halter ve plakalar")
        go("/exercise/strict-curl")
        show("EKİPMAN")
        show("Dambıl çifti")
        show("Dambılla gövde sabit kol bükme")
        go("/exercise/plate-pinch")
        show("İki ince ağırlık plakası + İkinci ince plaka çifti")
        go("/exercise/jump-squat")
        show("Vücut ağırlığı")
        go("/exercise/captains-chair-knee-raise")
        show("Sırt ve ön kol destekli karın istasyonu")
        go("/exercise/flutter-kicks")
        show("Vücut ağırlığı")
        show("Sırtüstü dikey ayak çırpma")
        go("/exercise/ez-bar-bench-press")
        show("Z bar ve uyumlu plakalar + Düz sehpa")
        print("reviewed setups OK")
        go("/planner")
        tap("Diz pedli üstten çekiş istasyonu")
        tap("Taslağı göster")
        assert "Eksik grup · Çekiş" in body()
        assert "Geniş tutuş üstten göğse çekiş" not in body()
        tap("Taslağı bırak ve ayarla")
        tap("Geniş düz makara barı")
        tap("Taslağı göster")
        show("Geniş tutuş üstten göğse çekiş")
        fill("Taslak adı", "İstasyon denemesi")
        tap("Taslağı kaydet")
        t.wait_for_url("**/program/plan-*")
        t.reload(wait_until="domcontentloaded")
        click("1. gün · Tüm vücut")
        show("Geniş tutuş üstten göğse çekiş")
        show("Diz pedli üstten çekiş istasyonu + Geniş düz makara barı")
        print("station alone excluded, bar added, reload OK")
        go("/planner")
        for option in ["Kas gelişimi", "Orta", "Halter ve plakalar", "Düz sehpa",
                       "Squat ve bench press için ayarlanabilir raf", "Taslağı göster"]:
            tap(option)
        show(press)
        targets = "Birincil · Göğüs İkincil · Ön omuz, Triseps"
        t.get_by_text(targets, exact=False).first.wait_for()
        show("Orta seviye · " + setup)
        for field in ["Set artır", "Tekrar artır", "Dinlenme (sn) azalt"]:
            tap("1. gün · Tüm vücut Diz " + field)
        fill("Taslak adı", "Üç günlük deneme")
        tap("Taslağı kaydet")
        t.wait_for_url("**/program/plan-*")
        show("3. gün · Tüm vücut")
        t.reload(wait_until="domcontentloaded")
        show("3. gün · Tüm vücut")
        click("1. gün · Tüm vücut")
        show(setup)
        show("75 sn")
        click("Antrenmanı başlat  →")
        show("Bu antrenman · 4 set × 11 tekrar · set arası 75 sn")
        print("3 days, rack and bench, 4 x 11 / 75 OK")
        go("/programs")
        fill("Program adı", "Geçici kontrol")
        click("Program oluştur")
        fill("Gün adı", "Göğüs günü")
        click("Günü ekle")
        fill("Egzersiz veya kas ara", "Yatarak halter göğüs presi")
        show(setup)
        tap(press + " ekle")
        show("Antrenmanı başlat  →")
        t.reload(wait_until="domcontentloaded")
        show("Antrenmanı başlat  →")
        show(setup)
        show(targets)
        click("Antrenmanı başlat  →")
        show("SET 1 / 3")
        show(setup)
        t.reload(wait_until="domcontentloaded")
        show("SET 1 / 3")
        show(setup)
        show(targets)
        print("saved day and workout reload OK")
    finally:
        print(body()[:370])
        b.close()
