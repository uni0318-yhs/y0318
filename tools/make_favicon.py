"""앱 로고와 같은 파비콘을 만듭니다 (tools/favicon.html → images/icons/).

쓰는 법: 앱 서버(python3 tools/serve.py 8123)를 켠 채로
    python3 tools/make_favicon.py
구글 크롬과 Pillow가 필요합니다.
"""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8123") + "/tools/favicon.html"
OUT = ROOT / "images" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

def shot(query, path):
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--window-size=512,512",
                    "--default-background-color=00000000", "--virtual-time-budget=8000",
                    f"--screenshot={path}", BASE + query], check=True, capture_output=True)
    return Image.open(path).convert("RGBA")

with tempfile.TemporaryDirectory() as tmp:
    clear = shot("", f"{tmp}/clear.png")
    filled = shot("?bg=1", f"{tmp}/filled.png")

def save(img, size, name):
    img.resize((size, size), Image.LANCZOS).save(OUT / name)
    print("만듦:", (OUT / name).relative_to(ROOT))

save(clear, 32, "favicon-32.png")
save(clear, 16, "favicon-16.png")
save(clear, 512, "icon-512.png")
save(filled, 180, "apple-touch-icon.png")   # 아이폰 홈 화면 (투명이면 검게 보여서 바탕을 넣음)
save(filled, 192, "icon-192.png")
clear.save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print("만듦: favicon.ico")
