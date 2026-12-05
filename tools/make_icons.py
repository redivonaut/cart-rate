"""Generate Cart Rate's PNG icons (no third-party dependencies).

Draws a rounded blue tile with three white price bars. Sub-pixel sampling gives
clean edges at every size. Run from the repo root:

    python3 tools/make_icons.py
"""
import os
import struct
import zlib

BG = (0, 91, 168)
FG = (255, 255, 255)
SS = 4  # samples per axis (16 per pixel)


def inside_rounded(x, y, size, radius):
    cx = min(max(x, radius), size - radius)
    cy = min(max(y, radius), size - radius)
    dx = x - cx
    dy = y - cy
    return dx * dx + dy * dy <= radius * radius


def bar_rects(size):
    radius = size * 0.22
    bar_w = size * 0.16
    gap = size * 0.09
    heights = [0.34, 0.52, 0.72]
    total_w = bar_w * 3 + gap * 2
    start_x = (size - total_w) / 2
    base_y = size * 0.80
    rects = []
    for i, h in enumerate(heights):
        x0 = start_x + i * (bar_w + gap)
        rects.append((x0, base_y - size * h, x0 + bar_w, base_y))
    return radius, rects


def make_rgba(size):
    radius, rects = bar_rects(size)
    pixels = bytearray()

    for y in range(size):
        for x in range(size):
            area = 0
            fg = 0
            for sy in range(SS):
                for sx in range(SS):
                    px = x + (sx + 0.5) / SS
                    py = y + (sy + 0.5) / SS
                    if not inside_rounded(px, py, size, radius):
                        continue
                    area += 1
                    for (x0, y0, x1, y1) in rects:
                        if x0 <= px < x1 and y0 <= py < y1:
                            fg += 1
                            break
            if area == 0:
                pixels.extend((0, 0, 0, 0))
                continue
            coverage = area / (SS * SS)
            fg_ratio = fg / area
            r = round(BG[0] + (FG[0] - BG[0]) * fg_ratio)
            g = round(BG[1] + (FG[1] - BG[1]) * fg_ratio)
            b = round(BG[2] + (FG[2] - BG[2]) * fg_ratio)
            pixels.extend((r, g, b, round(coverage * 255)))
    return bytes(pixels)


def write_png(path, size):
    raw = make_rgba(size)
    stride = size * 4
    scanlines = b''.join(
        b'\x00' + raw[y * stride:(y + 1) * stride] for y in range(size)
    )

    def chunk(tag, data):
        return (
            struct.pack('>I', len(data)) + tag + data +
            struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    png = (
        b'\x89PNG\r\n\x1a\n' +
        chunk(b'IHDR', ihdr) +
        chunk(b'IDAT', zlib.compress(scanlines, 9)) +
        chunk(b'IEND', b'')
    )
    with open(path, 'wb') as fh:
        fh.write(png)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, 'icons')
    os.makedirs(out, exist_ok=True)
    for size in (16, 48, 128):
        path = os.path.join(out, 'icon%d.png' % size)
        write_png(path, size)
        print('wrote', path)


if __name__ == '__main__':
    main()
