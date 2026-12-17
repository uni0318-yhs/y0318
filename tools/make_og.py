"""링크 미리보기 그림(images/og.png, 1200×630)을 tools/og.html 에서 만듭니다.

쓰는 법: 앱 서버(python3 tools/serve.py 8123)를 켠 채로
    python3 tools/make_og.py
구글 크롬이 설치되어 있어야 합니다.
"""
import subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
URL = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8123") + "/tools/og.html"
OUT = ROOT / "images" / "og.png"

subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--window-size=1200,630",
                "--virtual-time-budget=8000", f"--screenshot={OUT}", URL],
               check=True, capture_output=True)
print("만듦:", OUT.relative_to(ROOT))
