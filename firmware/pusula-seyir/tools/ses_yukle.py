#!/usr/bin/env python3
"""Pusula'ya Bluetooth LE ile anlatım dosyası (MP3) yükler ve çaldırır.

Rovia uygulamasının yapacağı aktarımı (docs/ble-protocol.md v0.7) taklit eder:
  FileBegin (0x0E) → FileData (0x0F) parçaları, kartın STATUS onaylarıyla → FileEnd (0x10, CRC32)
  ardından isteğe bağlı Play (0x11).
Kart dosyayı SD kartta /rovia/<ad> olarak saklar; aynı ad ve boyutta dosya varsa aktarım atlanır.

Kullanım:
  .venv-ble/bin/python tools/ses_yukle.py anlatim.mp3 --ad ayasofya_tr.mp3 --cal
  .venv-ble/bin/python tools/ses_yukle.py --cal-sadece ayasofya_tr.mp3
"""
import argparse, asyncio, pathlib, struct, time, zlib
from bleak import BleakClient, BleakScanner

NAV = "7a1e0002-5f3c-4b8e-9d2a-0c0f0a0b0001"
STATUS = "7a1e0004-5f3c-4b8e-9d2a-0c0f0a0b0001"
WINDOW = 8  # onay beklemeden gönderilen parça sayısı


async def main(a):
    dev = await BleakScanner.find_device_by_filter(lambda d, ad: (d.name or "").startswith("ROVIA"), timeout=15)
    if not dev:
        raise SystemExit("ROVIA kartı bulunamadı")
    print("bağlanılıyor:", dev.name)
    async with BleakClient(dev) as c:
        acked = 0
        events: asyncio.Queue = asyncio.Queue()

        def on_status(_, data: bytearray):
            nonlocal acked
            kind, code, val = data[0], data[1], struct.unpack_from("<I", data, 2)[0]
            if kind == 0x82:
                acked = max(acked, val)
            else:
                events.put_nowait((kind, code, val))

        await c.start_notify(STATUS, on_status)

        async def wait(kind, timeout=10):
            end = time.time() + timeout
            while time.time() < end:
                try:
                    k, code, val = await asyncio.wait_for(events.get(), end - time.time())
                except asyncio.TimeoutError:
                    break
                if k == kind:
                    return code, val
            raise SystemExit(f"kart yanıt vermedi (0x{kind:02x})")

        name = a.cal_sadece
        if a.dosya:
            data = pathlib.Path(a.dosya).read_bytes()
            if a.kes:
                data = data[: a.kes * 1024]
            name = a.ad or pathlib.Path(a.dosya).name
            nb = name.encode()
            await c.write_gatt_char(NAV, bytes([0x0E]) + struct.pack("<IB", len(data), len(nb)) + nb, response=True)
            code, _ = await wait(0x81)
            if code == 2:
                print(f"{name}: kartta zaten var, aktarım atlandı")
            elif code != 0:
                raise SystemExit(f"FileBegin hatası {code} (SD kart takılı mı?)")
            else:
                per = max(20, c.mtu_size - 3 - 5)
                t0, sent, last_print = time.time(), 0, 0
                seen, moved = 0, time.time()
                while acked < len(data):
                    if acked != seen:
                        seen, moved = acked, time.time()
                    elif time.time() - moved > 1.0:  # onay gelmiyor: son onaydan tekrar
                        sent, moved = acked, time.time()
                    if sent < len(data) and sent - acked < per * WINDOW:
                        chunk = data[sent: sent + per]
                        await c.write_gatt_char(NAV, bytes([0x0F]) + struct.pack("<I", sent) + chunk, response=False)
                        sent += len(chunk)
                    else:
                        await asyncio.sleep(0.005)
                    if acked - last_print > 16384:
                        last_print = acked
                        print(f"  {acked // 1024} / {len(data) // 1024} KB  ({acked / 1024 / (time.time() - t0):.1f} KB/s)")
                await c.write_gatt_char(NAV, bytes([0x10]) + struct.pack("<I", zlib.crc32(data) & 0xFFFFFFFF), response=True)
                code, _ = await wait(0x83)
                dt = time.time() - t0
                print(f"{name}: {'tamam' if code == 0 else f'HATA {code}'} — {len(data) // 1024} KB, {dt:.1f} sn, {len(data) / 1024 / dt:.1f} KB/s")
                if code:
                    raise SystemExit(1)
        if (a.cal or a.cal_sadece) and name:
            if a.ses is not None:
                await c.write_gatt_char(NAV, bytes([0x13, a.ses]), response=True)
            await c.write_gatt_char(NAV, bytes([0x11]) + name.encode(), response=True)
            code, size = await wait(0x84)
            if code:
                raise SystemExit(f"çalınamadı (kod {code})")
            print(f"çalıyor: {name}")
            code, _ = await wait(0x85, timeout=600)
            print("bitti" if code == 0 else "durduruldu")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("dosya", nargs="?")
    p.add_argument("--ad", help="karttaki dosya adı (örn. ayasofya_tr.mp3)")
    p.add_argument("--kes", type=int, help="yalnız ilk N KB'ı gönder (test)")
    p.add_argument("--cal", action="store_true", help="yükledikten sonra çal")
    p.add_argument("--cal-sadece", help="yüklemeden, karttaki dosyayı çal")
    p.add_argument("--ses", type=int, help="ses düzeyi 0-100")
    asyncio.run(main(p.parse_args()))
