#!/usr/bin/env python3
"""Rovia telefon simülatörü: Mac'ten Bluetooth LE ile Pusula kartına bağlanır.

Rovia uygulamasının (SemihSamandar/rovia, src/app/walk.tsx) karta yolladıklarını
aynı ikili protokolle (rovia/docs/ble-protocol.md v0.5) taklit eder:
  - ROVIA-xxxx adlı kartı bulur, Theme ve isteğe bağlı View (0x0D) yollar.
  - Her durak için: o anki konumdan durağa giden yürüme rotasını (RouteBegin/RouteData),
    saniyede bir konumu (Pose), dönüşe kalan yolu (Guide) yollar.
  - Durağın yanında (12 m) Haptic(3) "varış" gönderir ve data/anlatim.json'daki mevsimlik
    anlatımı macOS 'say' (Yelda, tr_TR) ile okur; anlatım bitince sıradaki durağa yürür.
  - Kartın düğme bildirimlerini (1 onay, 2 geç, 3 duraklat) gösterir: 2 = durağı geç.
Pilot rota data/route.json; yürüyüş bu rotanın üzerinde ilerler.

Kurulum: python3 -m venv .venv-ble && .venv-ble/bin/pip install bleak
Kullanım: .venv-ble/bin/python tools/rovia_sim.py --hiz 2.5 --gorunum seyir
"""
import argparse, asyncio, datetime, json, math, pathlib, struct
from bleak import BleakClient, BleakScanner

SERVICE = "7a1e0001-5f3c-4b8e-9d2a-0c0f0a0b0001"
NAV = "7a1e0002-5f3c-4b8e-9d2a-0c0f0a0b0001"
BUTTON = "7a1e0003-5f3c-4b8e-9d2a-0c0f0a0b0001"
ROOT = pathlib.Path(__file__).resolve().parents[1]
VIEWS = {"yuruyus": 0, "detay": 1, "genel": 2, "yakin": 1}
# Rovia harita düzlemi (src/lib/cardMap.ts)
LAT0, LNG0, M = 41.011, 28.9675, 111320.0
KX = M * math.cos(math.radians(LAT0))

def season(month):
    return {12: "kis", 1: "kis", 2: "kis", 3: "ilkbahar", 4: "ilkbahar", 5: "ilkbahar",
            6: "yaz", 7: "yaz", 8: "yaz"}.get(month, "sonbahar")

def to_map(lat, lng):
    return (lng - LNG0) * KX, (lat - LAT0) * M

def q(v):  # 0,25 m birim, i16
    return max(-32768, min(32767, round(v / 0.25)))

class Sim:
    def __init__(self, a):
        self.a = a
        r = json.load(open(ROOT / "data/route.json"))
        ox, oy = r["origin"]; ux, uy = r["unitsPerDegree"]
        # route.json noktaları -> enlem/boylam, metre
        self.pts = [((oy + p[1] / uy), (ox + p[0] / ux), p[2]) for p in r["route"]]
        self.story = json.load(open(ROOT / "data/anlatim.json"))["duraklar"]
        self.mevsim = a.mevsim or season(datetime.date.today().month)
        self.skip = asyncio.Event()
        logs = ROOT / "logs"; logs.mkdir(exist_ok=True)
        self.log = open(logs / datetime.datetime.now().strftime("rovia-%Y%m%d-%H%M%S.log"), "w")

    def note(self, kind, text):
        line = f"{datetime.datetime.now():%H:%M:%S.%f}"[:-3] + f" {kind:6} {text}"
        color = {"tx": "\033[36m", "rx": "\033[33m", "ses": "\033[35m", "bilgi": "\033[32m"}.get(kind, "")
        print(color + line + "\033[0m", flush=True)
        self.log.write(line + "\n"); self.log.flush()

    def at(self, s):
        p = self.pts
        for k in range(1, len(p)):
            if p[k][2] >= s:
                a, b = p[k - 1], p[k]
                t = (s - a[2]) / (b[2] - a[2]) if b[2] > a[2] else 0
                return a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
        return p[-1][0], p[-1][1]

    async def w(self, data, label):
        if label:
            self.note("tx", f"{label}  [{data.hex(' ')[:47]}{'…' if len(data) > 16 else ''}]")
        await self.c.write_gatt_char(NAV, data, response=False)

    async def send_route(self, s0, s1):
        # Durağa giden bacak: s0'dan s1'e, 3 m'de bir nokta
        n = max(2, min(320, int((s1 - s0) / 3) + 1))
        pts = [to_map(*self.at(s0 + (s1 - s0) * i / (n - 1))) for i in range(n)]
        stop = pts[-1]
        await self.w(struct.pack("<BBHhh", 0x09, 1, n, q(stop[0]), q(stop[1])), f"RouteBegin {n} nokta, {s1 - s0:.0f} m")
        per = (self.mtu - 3 - 4) // 4
        for i in range(0, n, per):
            chunk = pts[i:i + per]
            body = b"".join(struct.pack("<hh", q(x), q(z)) for x, z in chunk)
            await self.w(struct.pack("<BBH", 0x0A, 1, i) + body, None)

    async def send_places(self):
        # Günün durakları (bayrak 1) ve aralarda önerilen yerler: 0x16
        kinds = [1, 7, 0, 1, 9, 8]
        items = [(st["ad"], self.at(st["m"]), kinds[i], 1) for i, st in enumerate(self.story)]
        items += [("Hafız Mustafa 1864", (41.01452, 28.97640), 4, 0), ("Çay ocağı", (41.0099, 28.9712), 5, 0),
                  ("Hasırcılar Çarşısı", (41.0170, 28.9690), 6, 0)]
        for i, (name, (lat, lng), kind, flags) in enumerate(items):
            x, z = to_map(lat, lng)
            await self.w(struct.pack("<BBBBBhh", 0x16, i, len(items), kind, flags, q(x), q(z)) + name.encode()[:40], f"Place {name}")

    def turn_ahead(self, s, s_end):
        # Rota geometrisinden sıradaki belirgin dönüş: (tür, mesafe)
        for k in range(1, len(self.pts) - 1):
            d = self.pts[k][2]
            if d <= s + 1 or d >= s_end:
                continue
            a, b, c = self.at(d - 7), self.at(d), self.at(d + 7)
            h1 = math.atan2((b[1] - a[1]) * KX / M, b[0] - a[0])
            h2 = math.atan2((c[1] - b[1]) * KX / M, c[0] - b[0])
            ang = math.atan2(math.sin(h2 - h1), math.cos(h2 - h1))
            if abs(ang) > 0.6:
                return (3 if ang > 0 else 6), d - s   # 3 sola, 6 sağa
        return 9, s_end - s  # varış

    def on_button(self, _, data):
        code = data[0]
        self.note("rx", f"düğme {code} ({ {1: 'onay', 2: 'geç', 3: 'duraklat'}.get(code, '?') })")
        if code == 2:
            self.skip.set()

    async def narrate(self, i):
        st = self.story[i]
        text = " ".join([st["giris"][self.mevsim], st["anlatim"], st["ipucu"][self.mevsim]])
        self.note("ses", f"[{st['ad']}] {text[:80]}…")
        await self.w(bytes([0x15, 1]), "Story başladı")   # Şölen haritası: kamera durağın etrafında döner
        try:
            await self.speak(text)
        finally:
            await self.w(bytes([0x15, 0]), "Story bitti")

    async def speak(self, text):
        if self.a.sessiz:
            await asyncio.sleep(8); return
        proc = await asyncio.create_subprocess_exec("say", "-v", "Yelda", "-r", "185", text)
        waiter = asyncio.create_task(self.skip.wait())
        done, _ = await asyncio.wait({asyncio.create_task(proc.wait()), waiter}, return_when=asyncio.FIRST_COMPLETED)
        if waiter in done and proc.returncode is None:
            proc.terminate(); self.note("ses", "anlatım geçildi")
        self.skip.clear()

    async def run(self):
        self.note("bilgi", f"ROVIA kartı aranıyor… (mevsim: {self.mevsim})")
        dev = await BleakScanner.find_device_by_filter(
            lambda d, ad: (ad.local_name or d.name or "").startswith("ROVIA") or SERVICE in [u.lower() for u in ad.service_uuids],
            timeout=20)
        if not dev:
            self.note("bilgi", "Kart bulunamadı (açık mı, başka telefona bağlı mı?)"); return
        async with BleakClient(dev) as c:
            self.c = c
            self.mtu = min(c.mtu_size or 185, 185)
            self.note("bilgi", f"bağlandı: {dev.name} (MTU {self.mtu})")
            await c.start_notify(BUTTON, self.on_button)
            hour = datetime.datetime.now().hour
            theme = {"gunduz": 2, "gece": 1, "aksam": 0}[self.a.isik] if self.a.isik else 2 if 8 <= hour < 17 else 0 if (17 <= hour < 20 or 6 <= hour < 8) else 1
            await self.w(bytes([0x0C, theme]), f"Theme {theme}")
            if self.a.gorunum:
                await self.w(bytes([0x0D, VIEWS[self.a.gorunum]]), f"View {self.a.gorunum}")
            await self.send_places()
            stops = [st["m"] for st in self.story]
            s = max(0.0, stops[self.a.durak] - 120) if self.a.durak else 0.0
            for i, target in enumerate(stops):
                if target < s - 1:
                    continue
                if target > s + 1:
                    await self.send_route(s, target)
                    last_guide = None
                    while s < target - 12 and c.is_connected and not self.skip.is_set():
                        s = min(target, s + self.a.hiz)
                        x, z = to_map(*self.at(s))
                        await self.w(struct.pack("<BBhh", 0x0B, 1, q(x), q(z)), None)
                        a, b = self.at(s), self.at(s + 6)
                        yon = math.degrees(math.atan2((b[1] - a[1]) * KX / M, b[0] - a[0])) % 360
                        await self.w(struct.pack("<BH", 0x08, int(yon)), None)
                        g = self.turn_ahead(s, target)
                        g = (g[0], int(round(g[1] / 5) * 5))
                        if g != last_guide:
                            await self.w(struct.pack("<BBH", 0x07, g[0], g[1]), f"Guide tür {g[0]}, {g[1]} m")
                            last_guide = g
                        await asyncio.sleep(1)
                    self.skip.clear()
                if not c.is_connected:
                    break
                await self.w(bytes([0x02, 3]), f"Haptic varış → {self.story[i]['ad']}")
                await self.narrate(i)
                s = target
            await self.w(bytes([0x03]), "Idle (rota bitti)")
            self.note("bilgi", "rota tamamlandı")

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hiz", type=float, default=2.5, help="metre/saniye (1.4 gerçek yürüyüş, uygulamanın demosu 2.5)")
    ap.add_argument("--durak", type=int, default=0, help="bu durağın 120 m öncesinden başla (0-5)")
    ap.add_argument("--mevsim", choices=["kis", "ilkbahar", "yaz", "sonbahar"])
    ap.add_argument("--isik", choices=["gunduz", "aksam", "gece"], help="harita ışığı (yoksa saate göre)")
    ap.add_argument("--gorunum", choices=list(VIEWS))
    ap.add_argument("--sessiz", action="store_true", help="seslendirme yapma")
    asyncio.run(Sim(ap.parse_args()).run())

if __name__ == "__main__":
    main()
