"""앱을 내 컴퓨터에서 켜는 작은 서버

    python3 tools/serve.py          # http://localhost:8123
    python3 tools/serve.py 9000     # 다른 번호로

파일을 고친 뒤 새로고침하면 항상 새 파일을 보여 주도록(예전 파일을 기억하지 않도록) 합니다.
같은 와이파이의 태블릿·핸드폰에서도 http://(이 컴퓨터 IP):8123 으로 들어올 수 있습니다.
"""

import functools
import http.server
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".m4a": "audio/mp4",
        ".webp": "image/webp",
        ".json": "application/json; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("0.0.0.0", port), handler) as httpd:
        print(f"앱 주소: http://localhost:{port}  (끄려면 Ctrl+C)")
        httpd.serve_forever()
