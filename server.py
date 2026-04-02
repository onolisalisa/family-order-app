import json
import socket
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "db.json"
LOCK = threading.Lock()

DEFAULT_INCIDENTS = [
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
        "id": "q1057845",
        "title": "RabbitMQ消息异常",
        "system": "消息中间件",
        "severity": "P1",
        "status": "open",
        "owner": "平台运维",
        "occurredAt": "2023-06-30 13:00",
        "durationMin": 40,
        "summary": "上游数据库到期导致消息积压，后续引发MQ节点宕机。",
        "tags": ["RabbitMQ", "消息积压"],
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
    {
        "id": "q1146371",
        "title": "K8S升级导致打卡异常",
        "system": "助英台",
        "severity": "P0",
        "status": "closed",
        "owner": "任务与工单组",
        "occurredAt": "2023-12-08 21:00",
        "durationMin": 103,
        "summary": "Ingress组件升级后配置同步异常，导致打卡服务异常。",
        "tags": ["K8S", "Ingress"],
    },
    {
        "id": "q1154001",
        "title": "统一收单服务交易异常",
        "system": "统一收单服务",
        "severity": "P0",
        "status": "open",
        "owner": "财资数字化组",
        "occurredAt": "2023-12-17 00:00",
        "durationMin": 695,
        "summary": "定时任务失败叠加高峰交易，影响多业务缴费核销。",
        "tags": ["交易失败", "定时任务"],
    },
]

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
    "incidents": DEFAULT_INCIDENTS,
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
    if not isinstance(data, list):
        return [normalize_incident(item, item["id"]) for item in DEFAULT_INCIDENTS]

    normalized = []
    for index, item in enumerate(data):
        fallback_id = f"q{int(time.time() * 1000)}{index}"
        incident = normalize_incident(item, fallback_id)
        if incident:
            normalized.append(incident)

    if normalized:
        return normalized
    return [normalize_incident(item, item["id"]) for item in DEFAULT_INCIDENTS]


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


def get_local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


def open_browser_later(url, delay=1.0):
    def _open():
        time.sleep(delay)
        try:
            webbrowser.open(url)
        except Exception:
            pass

    threading.Thread(target=_open, daemon=True).start()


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

    def _incident_id_from_path(self):
        path = urlparse(self.path).path
        prefix = "/api/incidents/"
        if not path.startswith(prefix):
            return ""
        return path[len(prefix) :].strip()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send_json(200, {"ok": True})
            return

        if path == "/api/incidents":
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

        if path == "/api/state":
            with LOCK:
                data = load_db()
            self._send_json(200, data)
            return

        return super().do_GET()

    def do_PUT(self):
        path = urlparse(self.path).path
        if path.startswith("/api/incidents/"):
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
    port = 8000
    server = ThreadingHTTPServer((host, port), Handler)

    local_ip = get_local_ip()
    local_url = f"http://127.0.0.1:{port}"
    print("家用点菜系统局域网服务已启动")
    print(f"本机访问: {local_url}")
    print(f"同Wi-Fi访问: http://{local_ip}:{port}")
    print("正在自动打开浏览器...")
    print("按 Ctrl+C 停止服务")

    open_browser_later(local_url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
