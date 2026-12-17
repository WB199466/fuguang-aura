#!/usr/bin/env python3
"""Subset the bundled fonts to the glyphs the site actually uses.

Keeps the full Latin/punctuation ranges, adds every character found in the
user-facing source tree, then writes WOFF2 files to public/v2/fonts.
Full source fonts live in assets/fonts-src/ (not served) so this can be re-run
whenever visible copy changes.

    python scripts/subset-fonts.py
    python scripts/subset-fonts.py --check   # report coverage without writing
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "public" / "v2" / "fonts"
SRC_FONT_DIR = ROOT / "assets" / "fonts-src"

FONT_FILES = [
    ("NotoSerifSC-VF.ttf", "NotoSerifSC-VF.woff2"),
    ("NotoSansSC-VF.ttf", "NotoSansSC-VF.woff2"),
    ("zcool-qingke-huangyou.ttf", "zcool-qingke-huangyou.woff2"),
    ("ma-shan-zheng.woff2", "ma-shan-zheng.woff2"),
]

TEXT_GLOBS = [
    "app/**/*.tsx",
    "app/**/*.ts",
    "app/**/*.css",
    "components/fuguang/**/*.tsx",
    "components/fuguang/**/*.ts",
    "components/fuguang/**/*.css",
    "lib/fuguang/**/*.ts",
    "lib/fuguang/**/*.tsx",
    "lib/fuguang/**/*.json",
    "data/fuguang/*.json",
]

UNICODE_RANGES = (
    "U+0020-007E,U+00A0-00FF,U+2000-206F,U+3000-303F,U+FF00-FFEF"
)


def collect_chars() -> str:
    files: set[Path] = set()
    for pattern in TEXT_GLOBS:
        files.update(p for p in ROOT.glob(pattern) if p.is_file())
    chars: set[str] = set()
    for path in sorted(files):
        try:
            chars.update(path.read_text(encoding="utf-8"))
        except (UnicodeDecodeError, OSError):
            continue
    # Guarantee characters that appear in generated or assistant-side labels.
    chars.update(
        "浮光宇宙进入星空银河壁纸手机电脑全部图标分类筛选首页"
        "←→↑↓↗↘·×…—–「」『』《》〈〉【】（）“”‘’！？：；，。、"
    )
    return "".join(sorted(c for c in chars if not c.isspace() or c == " "))


def run_subset(src: Path, dst: Path, text_file: Path) -> None:
    cmd = [
        sys.executable,
        "-m",
        "fontTools.subset",
        str(src),
        f"--text-file={text_file}",
        f"--unicodes={UNICODE_RANGES}",
        f"--output-file={dst}",
        "--flavor=woff2",
        "--layout-features=*",
        "--name-IDs=1,2,3,4,5,6,13,14",
        "--no-hinting",
    ]
    subprocess.run(cmd, check=True)


def check_coverage(woff: Path, chars: str) -> list[str]:
    from fontTools.ttLib import TTFont

    font = TTFont(woff)
    cmap = set()
    for table in font["cmap"].tables:
        if table.isUnicode():
            cmap.update(table.cmap.keys())
    font.close()
    return [c for c in chars if ord(c) > 0x7F and 0x2E80 <= ord(c) <= 0x9FFF and ord(c) not in cmap]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="report coverage without writing")
    args = parser.parse_args()

    chars = collect_chars()
    print(f"text characters: {len(chars)}")
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".txt", delete=False) as fh:
        fh.write(chars)
        text_file = Path(fh.name)
    try:
        for src_name, dst_name in FONT_FILES:
            src = SRC_FONT_DIR / src_name
            dst = FONT_DIR / dst_name
            if not src.exists():
                print(f"MISSING source: {src}", file=sys.stderr)
                return 1
            if not args.check:
                temp_out = dst.with_suffix(dst.suffix + ".tmp")
                run_subset(src, temp_out, text_file)
                os.replace(temp_out, dst)
            missing = check_coverage(dst, chars)
            size = dst.stat().st_size / 1024
            print(f"{dst_name}: {size:.1f} KB; CJK missing={len(missing)}" + (f" ({''.join(missing[:20])})" if missing else ""))
    finally:
        text_file.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
