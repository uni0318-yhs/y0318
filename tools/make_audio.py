"""임시 한국어 소리 파일 만들기 (맥 전용)

맥에 들어 있는 한국어 음성(Yuna)으로 단어·문장마다 소리 파일(.m4a)을 만들고,
주제 파일(content/topics/*.json)의 "audio" 칸에 파일 위치를 적어 넣습니다.

사용법 (이 폴더에서):
    python3 tools/make_audio.py           # 소리가 없는 것만 새로 만들기
    python3 tools/make_audio.py --all     # 모두 다시 만들기

※ 테스트용 임시 소리입니다. 학생들에게 배포하기 전에는 PRD 8-2 에 따라
  고른 AI 음성 서비스의 파일로 바꿉니다. 바꿀 때는 같은 위치에 같은 이름으로
  덮어쓰거나, "audio" 칸의 파일 이름을 바꾸면 됩니다.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOICE = "Yuna"
RATE = "140"  # 말하기 속도 (1학년용으로 조금 천천히)

# 화면 공통으로 쓰는 한국어 소리
COMMON = {
    "great": "잘했어요!",
    "good": "참 잘했어요!",
    "hello": "안녕! 한국어 같이 배워요.",
    "slow": "천천히 해도 괜찮아요.",
}


def make(text: str, out: Path) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        aiff = Path(tmp) / "x.aiff"
        subprocess.run(["say", "-v", VOICE, "-r", RATE, "-o", str(aiff), text], check=True)
        subprocess.run(
            ["afconvert", "-f", "m4af", "-d", "aac", "-b", "64000", str(aiff), str(out)],
            check=True,
        )
    print(f"  만듦: {out.relative_to(ROOT)}  ←  {text}")


def need(item: dict, rebuild: bool) -> bool:
    path = item.get("audio")
    return rebuild or not path or not (ROOT / path).exists()


def main() -> None:
    rebuild = "--all" in sys.argv

    for key, text in COMMON.items():
        out = ROOT / "audio" / "common" / f"{key}.m4a"
        if rebuild or not out.exists():
            make(text, out)

    for topic_file in sorted((ROOT / "content" / "topics").glob("*.json")):
        topic = json.loads(topic_file.read_text(encoding="utf-8"))
        tid = topic["id"]
        print(f"[{tid}]")

        for w in topic.get("words", []):
            if need(w, rebuild):
                rel = f"audio/{tid}/{w['id']}.m4a"
                make(w["ko"], ROOT / rel)
                w["audio"] = rel

        for s in topic.get("situations", []):
            for n, o in enumerate(s.get("options", []), start=1):
                if need(o, rebuild):
                    rel = f"audio/{tid}/{s['id']}-{n}.m4a"
                    make(o["ko"], ROOT / rel)
                    o["audio"] = rel

        topic_file.write_text(json.dumps(topic, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("끝!")


if __name__ == "__main__":
    main()
