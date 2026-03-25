import json
import socket
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "db.json"
LOCK = threading.Lock()

DEFAULT_DB = {
    "menu": [
        {"id": "m1", "name": "红烧肉", "category": "热菜", "price": 48, "desc": "肥瘦相间，咸甜下饭", "available": True},
        {"id": "m2", "name": "番茄炒蛋", "category": "热菜", "price": 22, "desc": "家常经典", "available": True},
        {"id": "m3", "name": "蒜蓉西兰花", "category": "素菜", "price": 18, "desc": "清爽少油", "available": True},
        {"id": "m4", "name": "紫菜蛋花汤", "category": "汤类", "price": 16, "desc": "暖胃清淡", "available": True},
        {"id": "m5", "name": "可乐", "category": "饮品", "price": 8, "desc": "冰镇", "available": True},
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


def get_local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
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

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send_json(200, {"ok": True})
            return

        if path == "/api/state":
            with LOCK:
                data = load_db()
            self._send_json(200, data)
            return

        return super().do_GET()

    def do_PUT(self):
        path = urlparse(self.path).path
        if path != "/api/state":
            self._send_json(404, {"error": "Not Found"})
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
    port = 8000
    server = ThreadingHTTPServer((host, port), Handler)

    local_ip = get_local_ip()
    print("家用点菜系统局域网服务已启动")
    print(f"本机访问: http://127.0.0.1:{port}")
    print(f"同Wi-Fi访问: http://{local_ip}:{port}")
    print("按 Ctrl+C 停止服务")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
