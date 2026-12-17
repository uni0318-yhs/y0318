"""인터넷에 올릴 파일만 public/ 폴더에 모읍니다.

    python3 tools/build.py

올리는 것: index.html, css, js, content, locales, audio, images (캐릭터 원본 제외)
올리지 않는 것: PRD.md, README.md, tools/, images/characters/original/ 같은 작업용 파일

public/ 폴더는 매번 새로 만들어집니다. (안의 파일을 직접 고치지 마세요)
"""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public"
INCLUDE = ["index.html", "favicon.ico", "manifest.webmanifest", "css", "js", "content", "locales", "audio", "images"]
SKIP_DIRS = {"original"}  # images/characters/original
SKIP_FILES = {".DS_Store"}


def ignore(folder, names):
    return [n for n in names if n in SKIP_DIRS or n in SKIP_FILES]


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for name in INCLUDE:
        src = ROOT / name
        if src.is_dir():
            shutil.copytree(src, OUT / name, ignore=ignore)
        else:
            shutil.copy2(src, OUT / name)

    files = [p for p in OUT.rglob("*") if p.is_file()]
    size = sum(p.stat().st_size for p in files)
    print(f"public/ 준비 완료: 파일 {len(files)}개, {size / 1024 / 1024:.1f}MB")
    print("이 public 폴더를 그대로 올리면 됩니다.")


if __name__ == "__main__":
    main()
