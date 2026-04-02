import json
import mimetypes
import os
import threading
import time
import webbrowser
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
    "incidents": [
        {
            "id": "q1048693",
            "title": "IoT PaaS设备离线异常",
            "system": "IoT PaaS",
            "severity": "P1",
            "status": "open",
            "owner": "IoT产品组",
            "occurredAt": "2023-07-12 09:30",
            "durationMin": 90,
            "summary": "系统迁移期间跨云访问存储延时，导致部分硬件设备离线。",
            "tags": ["设备离线", "跨云访问"],
        },
        {
            "id": "q1131951",
            "title": "Access KEY泄露至外网",
            "system": "客服工作台",
            "severity": "P0",
            "status": "mitigated",
            "owner": "产品技术部",
            "occurredAt": "2023-11-24 11:05",
            "durationMin": 20,
            "summary": "开发测试密钥误提交到开源仓库，造成敏感信息外泄。",
            "tags": ["安全", "密钥泄露"],
        },
    ],
    "updatedAt": int(time.time() * 1000),
}


def normalize_incident(item, fallback_id):
    if not isinstance(item, dict):
        return None

    title = str(item.get("title", "")).strip()
    if not title:
        return None

    tags = item.get("tags", [])
    if isinstance(tags, str):
        tags = [part.strip() for part in tags.split(",") if part.strip()]
    elif isinstance(tags, list):
        tags = [str(part).strip() for part in tags if str(part).strip()]
    else:
        tags = []

    actions = item.get("actions", [])
    normalized_actions = []
    if isinstance(actions, list):
        for index, action in enumerate(actions):
            if not isinstance(action, dict):
                continue
            title = str(action.get("title", "")).strip()
            if not title:
                continue
            normalized_actions.append(
                {
                    "id": str(action.get("id") or f"t{fallback_id}{index}"),
                    "title": title,
                    "owner": str(action.get("owner", "未分配")).strip() or "未分配",
                    "status": "done" if str(action.get("status", "")).strip().lower() == "done" else "todo",
                    "closedAt": str(action.get("closedAt", "")).strip(),
                }
            )

    return {
        "id": str(item.get("id") or fallback_id),
        "title": title,
        "system": str(item.get("system", "未分类系统")).strip() or "未分类系统",
        "incidentType": str(item.get("incidentType", "未分类")).strip() or "未分类",
        "severity": str(item.get("severity", "P2")).strip().upper() or "P2",
        "status": str(item.get("status", "open")).strip().lower() or "open",
        "owner": str(item.get("owner", "未分配")).strip() or "未分配",
        "occurredAt": str(item.get("occurredAt", "")).strip(),
        "durationMin": max(0, int(float(item.get("durationMin", 0) or 0))),
        "summary": str(item.get("summary", "")).strip(),
        "tags": tags,
        "actions": normalized_actions,
        "updatedAt": int(item.get("updatedAt") or int(time.time() * 1000)),
    }


def normalize_incidents(data):
    defaults = [normalize_incident(item, item["id"]) for item in DEFAULT_DB["incidents"]]
    if not isinstance(data, list):
        return defaults

    normalized = []
    for index, item in enumerate(data):
        fallback_id = f"q{int(time.time() * 1000)}{index}"
        incident = normalize_incident(item, fallback_id)
        if incident:
            normalized.append(incident)

    return normalized or defaults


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
    data["incidents"] = normalize_incidents(data.get("incidents"))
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


def should_open_browser():
    return not os.getenv("PORT") and os.getenv("OPEN_BROWSER", "1") != "0"


def open_browser_later(url, delay=1.0):
    def _open():
        time.sleep(delay)
        try:
            webbrowser.open(url)
        except Exception:
            pass

    threading.Thread(target=_open, daemon=True).start()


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
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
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

    def _incident_id_from_path(self):
        path = urlparse(self.path).path
        prefix = "/api/incidents/"
        if not path.startswith(prefix):
            return ""
        return path[len(prefix) :].strip()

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

        if path == "/api/incidents":
            if not check_token(self.headers):
                self._send_json(401, {"error": "Unauthorized"})
                return
            with LOCK:
                data = load_db()
            self._send_json(
                200,
                {
                    "incidents": data.get("incidents", []),
                    "updatedAt": data.get("updatedAt", int(time.time() * 1000)),
                },
            )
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
        if path.startswith("/api/incidents/"):
            if not check_token(self.headers):
                self._send_json(401, {"error": "Unauthorized"})
                return

            incident_id = self._incident_id_from_path()
            if not incident_id:
                self._send_json(400, {"error": "Invalid incident id"})
                return

            body = self._read_json_body()
            if not isinstance(body, dict):
                self._send_json(400, {"error": "Invalid JSON"})
                return

            with LOCK:
                data = load_db()
                incidents = data.get("incidents", [])
                for index, incident in enumerate(incidents):
                    if incident.get("id") == incident_id:
                        merged = dict(incident)
                        merged.update(body)
                        normalized = normalize_incident(merged, incident_id)
                        if not normalized:
                            self._send_json(400, {"error": "Invalid incident payload"})
                            return
                        normalized["id"] = incident_id
                        normalized["updatedAt"] = int(time.time() * 1000)
                        incidents[index] = normalized
                        data["incidents"] = incidents
                        data["updatedAt"] = int(time.time() * 1000)
                        save_db(data)
                        self._send_json(200, {"ok": True, "updatedAt": data["updatedAt"], "incident": normalized})
                        return

            self._send_json(404, {"error": "Incident not found"})
            return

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
            data["incidents"] = normalize_incidents(data.get("incidents"))
            data["updatedAt"] = int(time.time() * 1000)
            save_db(data)

        self._send_json(200, {"ok": True, "updatedAt": data["updatedAt"]})

    def do_POST(self):
        path = urlparse(self.path).path
        if path != "/api/incidents":
            self._send_json(404, {"error": "Not Found"})
            return

        if not check_token(self.headers):
            self._send_json(401, {"error": "Unauthorized"})
            return

        body = self._read_json_body()
        if not isinstance(body, dict):
            self._send_json(400, {"error": "Invalid JSON"})
            return

        incident_id = str(body.get("id") or f"q{int(time.time() * 1000)}")
        incident = normalize_incident(body, incident_id)
        if not incident:
            self._send_json(400, {"error": "Invalid incident payload"})
            return

        with LOCK:
            data = load_db()
            incidents = data.get("incidents", [])
            incident["id"] = incident_id
            incident["updatedAt"] = int(time.time() * 1000)
            incidents.insert(0, incident)
            data["incidents"] = incidents
            data["updatedAt"] = int(time.time() * 1000)
            save_db(data)

        self._send_json(201, {"ok": True, "updatedAt": data["updatedAt"], "incident": incident})

    def do_DELETE(self):
        path = urlparse(self.path).path
        if not path.startswith("/api/incidents/"):
            self._send_json(404, {"error": "Not Found"})
            return

        if not check_token(self.headers):
            self._send_json(401, {"error": "Unauthorized"})
            return

        incident_id = self._incident_id_from_path()
        if not incident_id:
            self._send_json(400, {"error": "Invalid incident id"})
            return

        with LOCK:
            data = load_db()
            incidents = data.get("incidents", [])
            new_incidents = [item for item in incidents if item.get("id") != incident_id]
            if len(new_incidents) == len(incidents):
                self._send_json(404, {"error": "Incident not found"})
                return

            data["incidents"] = new_incidents
            data["updatedAt"] = int(time.time() * 1000)
            save_db(data)

        self._send_json(200, {"ok": True, "updatedAt": data["updatedAt"]})


def run():
    host = "0.0.0.0"
    port = int(os.getenv("PORT", "8000"))
    server = ThreadingHTTPServer((host, port), Handler)
    local_url = f"http://127.0.0.1:{port}"

    print("公网 API 服务已启动")
    print(f"监听端口: {port}")
    print(f"本机访问: {local_url}")
    print("端点: /api/health, /api/state")
    if APP_TOKEN:
        print("鉴权: 已启用 Bearer Token")
    else:
        print("鉴权: 未启用（建议设置 APP_TOKEN）")

    if should_open_browser():
        print("正在自动打开浏览器...")
        open_browser_later(local_url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
