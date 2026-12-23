"""Screenshot of the board's display over USB.

The firmware answers the serial command 'g' with a line
"SEYIR-SHOT 240 240 <metre> RLE <bytes>" followed by the frame in runs of
3 bytes: count (1..255) and an RGB565 colour, little-endian. A shot takes a
few seconds (about 10 for the eyes) (the board's USB serial port moves ~12 KB/s); the display pauses
meanwhile.

    python3 tools/ekran.py PORT [out.png] [commands]

commands are serial commands sent before the shot, e.g. "e" (next pair of
eyes). Without a phone the board shows only its eyes; start with "h" to see the
demo map, e.g. "hn" (map, next stop). Opening the port restarts the board on macOS, so the script waits for
the walk to start. Needs pyserial. Writes PNG with Pillow, otherwise a PPM
image (any out name ending in .ppm also gives a PPM).
"""
import sys, time
import serial
try:
    from PIL import Image
except ImportError:
    Image = None

port = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else 'ekran.png'
commands = sys.argv[3] if len(sys.argv) > 3 else ''

s = serial.Serial()
s.port, s.baudrate, s.timeout = port, 115200, 0.5
s.dtr = s.rts = False
s.open()
# Wait until the board prints its first status line (it may have restarted).
end = time.time() + 15
buf = b''
while time.time() < end and b'fps ' not in buf:
    buf += s.read(4096)
for c in commands:
    s.write(c.encode())
    time.sleep(.6)


def shoot():
    """One screenshot as a list of RGB565 values, or None if it came damaged."""
    time.sleep(.5)
    s.reset_input_buffer()
    s.write(b'g')
    end = time.time() + 25  # the shaded eyes compress far less than the map
    buf = b''
    while time.time() < end:
        buf += s.read(65536)
        k = buf.find(b'SEYIR-SHOT')
        if k < 0:
            continue
        nl = buf.find(b'\n', k)
        if nl < 0:
            continue
        header = buf[k:nl].decode(errors='replace').split()
        if header[1] == 'eksik:':
            print('board: ' + ' '.join(header[1:]))
            return None
        size = int(header[5])
        if len(buf) >= nl + 1 + size:
            break
    else:
        print('no complete screenshot received')
        return None
    runs = buf[nl + 1:nl + 1 + size]
    pixels = []
    for i in range(0, size, 3):
        pixels += [runs[i + 1] | runs[i + 2] << 8] * runs[i]
    if len(pixels) != 240 * 240:  # bytes lost on the way: runs out of step
        print('damaged screenshot, retrying')
        return None
    return int(header[1]), int(header[2]), header[3], size, pixels


for attempt in range(3):
    shot = shoot()
    if shot:
        break
else:
    sys.exit('no screenshot after 3 attempts')
w, h, metre, size, pixels = shot
rgb = bytearray()
for i, v in enumerate(pixels):
    x, y = i % w, i // w
    if (x - w / 2 + .5) ** 2 + (y - h / 2 + .5) ** 2 > (w / 2) ** 2:
        rgb += b'\0\0\0'  # black outside the round glass, as on the device
        continue
    rgb += bytes(((v >> 11) << 3, ((v >> 5) & 63) << 2, (v & 31) << 3))
if Image is None or out.endswith('.ppm'):
    if not out.endswith('.ppm'):
        out = out.rsplit('.', 1)[0] + '.ppm'
    with open(out, 'wb') as f:
        f.write(b'P6 %d %d 255\n' % (w, h) + rgb)
else:
    Image.frombytes('RGB', (w, h), bytes(rgb)).save(out)
print(f'{out}: {w}x{h}, metre {metre}, {size} bytes')
