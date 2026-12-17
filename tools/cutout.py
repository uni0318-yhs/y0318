"""캐릭터 그림의 바탕(종이색)을 투명하게 만들어 앱용 그림을 만듭니다.

images/characters/original/ 의 원본은 그대로 두고,
images/characters/<이름>.webp 로 투명 배경 + 작은 크기 그림을 저장합니다.

사용법 (이 폴더에서):
    python3 tools/cutout.py

원리: 그림 가장자리와 이어져 있으면서 바탕색과 비슷한 부분만 지웁니다.
     (그래서 흰 양말, 흰 옷깃처럼 안쪽에 있는 밝은 부분은 지워지지 않습니다.)
"""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "images" / "characters" / "original"
OUT = ROOT / "images" / "characters"
HEIGHT = 720  # 앱에서 쓰는 그림 높이(px)
TOLERANCE = 26  # 바탕색과 얼마나 비슷하면 지울지 (작을수록 조심스럽게)


def cutout(path: Path) -> None:
    im = Image.open(path).convert("RGB")
    scale = HEIGHT / im.height
    im = im.resize((round(im.width * scale), HEIGHT), Image.LANCZOS)
    rgb = np.asarray(im).astype(np.float32)

    # 네 모서리 색의 평균을 바탕색으로 봅니다.
    corners = np.concatenate([rgb[:12, :12], rgb[:12, -12:], rgb[-12:, :12], rgb[-12:, -12:]]).reshape(-1, 3)
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))

    near = dist < TOLERANCE
    labels, _ = ndimage.label(near)
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    background = np.isin(labels, edge[edge > 0])

    # 가장자리를 부드럽게: 바탕 근처는 바탕과의 거리만큼 살짝 투명하게
    alpha = np.where(background, 0.0, 1.0)
    grown = ndimage.binary_dilation(background, iterations=2) & ~background
    soft = np.clip((dist - TOLERANCE * 0.6) / (TOLERANCE * 1.4), 0, 1)
    alpha = np.where(grown, np.maximum(soft, 0.35), alpha)
    alpha = ndimage.gaussian_filter(alpha, 0.6)

    rgba = np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8)
    out_img = Image.fromarray(rgba, "RGBA")
    box = out_img.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
    if box:
        out_img = out_img.crop(box)
    out = OUT / f"{path.stem}.webp"
    out_img.save(out, "WEBP", quality=88, method=6)
    print(f"만듦: {out.relative_to(ROOT)}  {out_img.size}  {out.stat().st_size // 1024}KB")


if __name__ == "__main__":
    for f in sorted(SRC.iterdir()):
        if f.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            cutout(f)
