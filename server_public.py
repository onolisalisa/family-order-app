import json
import mimetypes
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "db-public.json"
LOCK = threading.Lock()
APP_TOKEN = os.getenv("APP_TOKEN", "")
STATIC_FILES = {
    "index.html",
    "styles.css",
    "app-cloud.js",
    "firebase-config.js",
    "public-api-config.js",
}

DEFAULT_DB = {
    "menu": [
        {"id": "m1", "name": "白切鸡", "category": "热菜", "price": 58, "desc": "皮爽肉嫩，蘸姜葱汁", "available": True},
        {"id": "m2", "name": "清蒸鲈鱼", "category": "热菜", "price": 68, "desc": "鲜嫩少油", "available": True},
        {"id": "m3", "name": "豉汁蒸排骨", "category": "热菜", "price": 42, "desc": "豉香浓郁，嫩滑下饭", "available": True},
        {"id": "m4", "name": "叉烧", "category": "热菜", "price": 46, "desc": "广式蜜汁，焦香软嫩", "available": True},
        {"id": "m5", "name": "咕噜肉", "category": "热菜", "price": 40, "desc": "酸甜开胃，孩子爱吃", "available": True},
        {"id": "m6", "name": "蒜蓉菜心", "category": "素菜", "price": 18, "desc": "脆嫩清甜", "available": True},
        {"id": "m7", "name": "上汤娃娃菜", "category": "素菜", "price": 22, "desc": "清甜鲜香", "available": True},
        {"id": "m8", "name": "广东腊味煲仔饭", "category": "主食", "price": 32, "desc": "锅巴焦香", "available": True},
        {"id": "m9", "name": "老火玉米胡萝卜排骨汤", "category": "汤类", "price": 30, "desc": "家常老火靓汤", "available": True},
        {"id": "m10", "name": "紫菜蛋花汤", "category": "汤类", "price": 16, "desc": "暖胃清淡", "available": True},
        {"id": "m11", "name": "冻柠茶", "category": "饮品", "price": 10, "desc": "广式茶餐厅风味", "available": True},
        {"id": "m12", "name": "可乐", "category": "饮品", "price": 8, "desc": "冰镇", "available": True},
    ],
    "orders": [],
    "fridge": [],
    "updatedAt": int(time.time() * 1000),
}


def load_db():
    if not DB_PATH.exists():
        save_db(DEFAULT_DB)
        return dict(DEFAULT_DB)

    try:
        with DB_PATH.open("r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        save_db(DEFAULT_DB)
        return dict(DEFAULT_DB)

    if not isinstance(data, dict):
        save_db(DEFAULT_DB)
        return dict(DEFAULT_DB)

    data.setdefault("menu", DEFAULT_DB["menu"])
    data.setdefault("orders", [])
    data.setdefault("fridge", [])
    data.setdefault("updatedAt", int(time.time() * 1000))
    return data


def save_db(data):
    with DB_PATH.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def check_token(headers):
    if not APP_TOKEN:
        return True
    auth = headers.get("Authorization", "")
    return auth == f"Bearer {APP_TOKEN}"


class Handler(BaseHTTPRequestHandler):
    def _safe_path(self, path):
        clean = path.lstrip("/")
        if not clean:
            clean = "index.html"

        # Only serve explicit frontend assets to avoid exposing backend source/data files.
        if clean not in STATIC_FILES:
            return None

        target = (ROOT / clean).resolve()
        try:
            target.relative_to(ROOT)
        except ValueError:
            return None
        return target

    def _set_common_headers(self, status=200, content_type="application/json; charset=utf-8", length=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Cache-Control", "no-store")
        if length is not None:
            self.send_header("Content-Length", str(length))
        self.end_headers()

    def _send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._set_common_headers(status=status, length=len(body))
        self.wfile.write(body)

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b""
        if not raw:
            return None
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return None

    def do_OPTIONS(self):
        self._set_common_headers(status=204, content_type="text/plain; charset=utf-8", length=0)

    def do_GET(self):
        path = urlparse(self.path).path

        if path == "/api/health":
            self._send_json(200, {"ok": True})
            return

        if path == "/api":
            self._send_json(200, {"ok": True, "service": "family-order-public-api"})
            return

        if path == "/api/state":
            if not check_token(self.headers):
                self._send_json(401, {"error": "Unauthorized"})
                return
            with LOCK:
                data = load_db()
            self._send_json(200, data)
            return

        target = self._safe_path(path)

        if target and target.is_file():
            content_type, _ = mimetypes.guess_type(str(target))
            if not content_type:
                content_type = "application/octet-stream"
            body = target.read_bytes()
            self._set_common_headers(status=200, content_type=content_type, length=len(body))
            self.wfile.write(body)
            return

        # SPA fallback for routes like /family or /admin
        fallback = ROOT / "index.html"
        if fallback.is_file():
            body = fallback.read_bytes()
            self._set_common_headers(status=200, content_type="text/html; charset=utf-8", length=len(body))
            self.wfile.write(body)
            return

        self._send_json(404, {"error": "Not Found"})

    def do_PUT(self):
        path = urlparse(self.path).path
        if path != "/api/state":
            self._send_json(404, {"error": "Not Found"})
            return

        if not check_token(self.headers):
            self._send_json(401, {"error": "Unauthorized"})
            return

        body = self._read_json_body()
        if not isinstance(body, dict):
            self._send_json(400, {"error": "Invalid JSON"})
            return

        menu = body.get("menu")
        orders = body.get("orders")
        fridge = body.get("fridge")
        if not isinstance(menu, list) or not isinstance(orders, list):
            self._send_json(400, {"error": "menu/orders must be arrays"})
            return

        if fridge is not None and not isinstance(fridge, list):
            self._send_json(400, {"error": "fridge must be an array"})
            return

        with LOCK:
            data = load_db()
            data["menu"] = menu
            data["orders"] = orders
            data["fridge"] = fridge if fridge is not None else data.get("fridge", [])
            data["updatedAt"] = int(time.time() * 1000)
            save_db(data)

        self._send_json(200, {"ok": True, "updatedAt": data["updatedAt"]})


def run():
    host = "0.0.0.0"
    port = int(os.getenv("PORT", "8000"))
    server = ThreadingHTTPServer((host, port), Handler)

    print("公网 API 服务已启动")
    print(f"监听端口: {port}")
    print("端点: /api/health, /api/state")
    if APP_TOKEN:
        print("鉴权: 已启用 Bearer Token")
    else:
        print("鉴权: 未启用（建议设置 APP_TOKEN）")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
