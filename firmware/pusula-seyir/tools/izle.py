#!/usr/bin/env python3
"""Pusula olay izleyici: kartın USB seri çıktısını canlı ve renkli gösterir.

Telefonla (Rovia) cihaz arasındaki her mesaj kartta "EV rx/tx ..." satırı olarak
basılır. Bu araç onları zaman damgasıyla gösterir ve logs/ altına kaydeder.
Klavyeden yazılan JSON satırları karta gönderilir (ör. {"t":"view","v":"seyir"}).

Not: macOS'ta seri port açılınca kart yeniden başlar; izlemeyi demodan önce açın.
Kullanım: .venv-ble/bin/python tools/izle.py /dev/cu.usbmodem... [--hepsi]
"""
import datetime, pathlib, sys, threading
import serial

ROOT = pathlib.Path(__file__).resolve().parents[1]
COLORS = {"rx": "\033[36m", "tx": "\033[33m", "link": "\033[32m", "mem": "\033[90m"}

def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    show_all = "--hepsi" in sys.argv
    port = serial.Serial(sys.argv[1], 115200, timeout=0.2)
    port.dtr = False; port.rts = False
    (ROOT / "logs").mkdir(exist_ok=True)
    log = open(ROOT / "logs" / datetime.datetime.now().strftime("pusula-%Y%m%d-%H%M%S.log"), "w")

    def typing():
        for line in sys.stdin:
            line = line.strip()
            if line:
                port.write((line + "\n").encode())

    threading.Thread(target=typing, daemon=True).start()
    while True:
        raw = port.readline()
        if not raw:
            continue
        text = raw.decode("utf8", "replace").rstrip()
        stamp = f"{datetime.datetime.now():%H:%M:%S.%f}"[:-3]
        log.write(f"{stamp} {text}\n"); log.flush()
        if text.startswith("EV "):
            kind = text.split()[1]
            if kind == "tx" and '"t":"status"' in text and not show_all:
                continue
            print(f"{COLORS.get(kind, '')}{stamp} {text[3:]}\033[0m", flush=True)
        elif show_all or text.startswith("fps"):
            print(f"\033[90m{stamp} {text}\033[0m", flush=True)

if __name__ == "__main__":
    main()
