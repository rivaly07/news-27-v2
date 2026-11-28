#!/usr/bin/env python3
"""Independent checks on out/entry.png: it re-renders the page twice and asserts
what the competition gate asserts (real PNG, 1024x1024, <= 1 MiB) plus that the
two renders are byte-identical. Usage: python3 verify.py"""
import hashlib
import os
import struct
import subprocess
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
LIMIT = 1024 * 1024


def render(out_dir: str) -> bytes:
    os.makedirs(out_dir, exist_ok=True)
    env = dict(os.environ, MAKEFUN_OUTPUT_DIR=out_dir)
    subprocess.run(
        ["node", "--experimental-strip-types", "main.ts"],
        cwd=HERE,
        env=env,
        check=True,
        stdout=subprocess.DEVNULL,
    )
    with open(os.path.join(out_dir, "entry.png"), "rb") as fh:
        return fh.read()


def check_png(data: bytes) -> tuple[int, int]:
    assert data[:8] == bytes([137, 80, 78, 71, 13, 10, 26, 10]), "not a PNG signature"
    off, idat, size = 8, b"", (0, 0)
    while off < len(data):
        (length,) = struct.unpack(">I", data[off : off + 4])
        kind = data[off + 4 : off + 8]
        body = data[off + 8 : off + 8 + length]
        (crc,) = struct.unpack(">I", data[off + 8 + length : off + 12 + length])
        assert zlib.crc32(kind + body) & 0xFFFFFFFF == crc, f"bad CRC in {kind!r}"
        if kind == b"IHDR":
            size = struct.unpack(">II", body[:8])
        elif kind == b"IDAT":
            idat += body
        off += 12 + length
    assert size == (1024, 1024), f"IHDR says {size}"
    raw = zlib.decompress(idat)
    assert len(raw) == 1024 * (1024 * 3 + 1), "scanlines do not add up"
    return size


def main() -> int:
    a = render(os.path.join(HERE, "out"))
    b = render("/tmp/news27-run2")
    size = check_png(a)
    print(f"png ok: {size[0]}x{size[1]}, {len(a)} bytes, cap {LIMIT}")
    print(f"sha256 {hashlib.sha256(a).hexdigest()}")
    assert a == b, "two runs differ"
    assert len(a) <= LIMIT, "over 1 MiB"
    print("deterministic: yes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
