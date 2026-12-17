"""앱 주소로 QR코드를 만듭니다. (맥 전용: 맥에 들어 있는 QR 기능을 씁니다)

    python3 tools/make_qr.py https://주소

만들어지는 파일:
    qr/qr.png       QR코드만 (화면·문서에 넣기용)
    qr/qr-card.png  QR코드 + 앱 이름 + 주소 (인쇄용 카드)
"""

import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "qr"
APP_NAME = "한국어 배우기"
FONT = "/System/Library/Fonts/AppleSDGothicNeo.ttc"

# 맥의 CoreImage QR 생성기를 부르는 작은 스크립트 (JavaScript for Automation)
JXA = r"""
ObjC.import('CoreImage'); ObjC.import('AppKit');
function run(argv) {
  const data = $(argv[0]).dataUsingEncoding($.NSUTF8StringEncoding);
  const f = $.CIFilter.filterWithName('CIQRCodeGenerator');
  f.setValueForKey(data, 'inputMessage');
  f.setValueForKey($('M'), 'inputCorrectionLevel');
  const rep = $.NSBitmapImageRep.alloc.initWithCIImage(f.outputImage);
  const png = rep.representationUsingTypeProperties(4, $());  // 4 = PNG
  png.writeToFileAtomically(argv[1], true);
}
"""


def raw_qr(url: str) -> Image.Image:
    with tempfile.TemporaryDirectory() as tmp:
        script = Path(tmp) / "qr.js"
        out = Path(tmp) / "raw.png"
        script.write_text(JXA)
        subprocess.run(["osascript", "-l", "JavaScript", str(script), url, str(out)], check=True)
        return Image.open(out).convert("L").copy()


def main() -> None:
    if len(sys.argv) < 2 or not sys.argv[1].startswith(("http://", "https://")):
        sys.exit("사용법: python3 tools/make_qr.py https://주소")
    url = sys.argv[1]
    OUT.mkdir(exist_ok=True)

    raw = raw_qr(url)  # 한 칸 = 1px (가장자리 여백 포함)
    scale = max(1, 900 // raw.width)
    qr = raw.resize((raw.width * scale, raw.height * scale), Image.NEAREST).convert("RGB")
    qr.save(OUT / "qr.png")

    # 인쇄용 카드
    pad = 70
    W = qr.width + pad * 2
    H = qr.height + 430
    card = Image.new("RGB", (W, H), (241, 237, 230))
    d = ImageDraw.Draw(card)
    d.rectangle([0, 0, W - 1, H - 1], outline=(30, 28, 26), width=4)
    title = ImageFont.truetype(FONT, 86, index=6)  # Bold
    sub = ImageFont.truetype(FONT, 40, index=6)
    small = ImageFont.truetype(FONT, 30, index=2)
    d.rectangle([pad, 60, pad + 300, 120], fill=(243, 193, 58), outline=(30, 28, 26), width=2)
    d.text((pad + 150, 90), "1학년 한국어", font=sub, fill=(30, 28, 26), anchor="mm")
    d.text((pad, 150), APP_NAME, font=title, fill=(30, 28, 26))
    card.paste(qr, (pad, 270))
    y = 270 + qr.height + 20
    d.text((W // 2, y + 10), "카메라로 찍어 보세요", font=sub, fill=(30, 28, 26), anchor="mt")
    d.text((W // 2, y + 70), url, font=small, fill=(107, 100, 91), anchor="mt")
    card.save(OUT / "qr-card.png")
    print(f"만듦: qr/qr.png, qr/qr-card.png  ←  {url}")


if __name__ == "__main__":
    main()
