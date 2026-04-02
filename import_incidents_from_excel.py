import argparse
import datetime as dt
import html
import json
import re
import time
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def clean_text(value: str) -> str:
    text = str(value or "")
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def excel_serial_to_text(value: str) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""

    try:
        serial = float(raw)
    except ValueError:
        return clean_text(raw)

    base = dt.datetime(1899, 12, 30)
    converted = base + dt.timedelta(days=serial)
    return converted.strftime("%Y-%m-%d %H:%M")


def parse_duration_to_min(value: str) -> int:
    text = clean_text(value)
    if not text:
        return 0

    hour_match = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*h", text, flags=re.IGNORECASE)
    if hour_match:
        return max(0, int(float(hour_match.group(1)) * 60))

    minute_match = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*分", text)
    if minute_match:
        return max(0, int(float(minute_match.group(1))))

    try:
        number = float(text)
        # 历史表里常见 1.5 代表小时，>= 10 视作分钟
        if number < 10:
            return max(0, int(number * 60))
        return max(0, int(number))
    except ValueError:
        return 0


def read_xlsx_rows(path: Path):
    with zipfile.ZipFile(path) as zf:
        shared = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.findall(NS + "si"):
                text = "".join((node.text or "") for node in si.iter() if node.tag == NS + "t")
                shared.append(text)

        workbook = ET.fromstring(zf.read("xl/workbook.xml"))
        first_sheet_id = workbook.find(NS + "sheets").find(NS + "sheet").attrib[
            "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
        ]

        rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        target = None
        for rel in rels.findall("{http://schemas.openxmlformats.org/package/2006/relationships}Relationship"):
            if rel.attrib.get("Id") == first_sheet_id:
                target = rel.attrib.get("Target")
                break

        if not target:
            raise ValueError("无法定位工作表")

        sheet_path = "xl/" + target.replace("\\", "/")
        sheet = ET.fromstring(zf.read(sheet_path))

        rows = []
        for row in sheet.findall(".//" + NS + "sheetData/" + NS + "row"):
            values = []
            for cell in row.findall(NS + "c"):
                t = cell.attrib.get("t")
                v = cell.find(NS + "v")
                if v is None:
                    values.append("")
                    continue
                raw = v.text or ""
                if t == "s":
                    idx = int(raw) if raw.isdigit() else -1
                    values.append(shared[idx] if 0 <= idx < len(shared) else raw)
                else:
                    values.append(raw)
            rows.append(values)
        return rows


def normalize_header(value: str) -> str:
    return re.sub(r"\s+", "", str(value or ""))


def pick(row, index_map, *candidates):
    for name in candidates:
        idx = index_map.get(normalize_header(name))
        if idx is not None and idx < len(row):
            return row[idx]
    return ""


def build_incident(row, index_map):
    work_item_type = clean_text(pick(row, index_map, "工作项类型"))
    if work_item_type and work_item_type not in {"需求", "故障", "Bug", "事故"}:
        return None

    incident_id = clean_text(pick(row, index_map, "ID"))
    title = clean_text(pick(row, index_map, "标题"))
    if not incident_id or not title:
        return None

    owner_raw = clean_text(pick(row, index_map, "指派给"))
    owner = owner_raw.split("<")[0].strip() if owner_raw else "未分配"

    state_text = clean_text(pick(row, index_map, "状态"))
    status = "closed" if state_text in {"已完成", "已关闭", "完成"} else "open"

    severity = clean_text(pick(row, index_map, "事故等级", "问题等级")).upper() or "P2"
    if severity not in {"P0", "P1", "P2", "P3"}:
        severity = "P2"

    occurred_at = excel_serial_to_text(pick(row, index_map, "事故发生时间"))
    summary = clean_text(pick(row, index_map, "事故简述"))
    detail = clean_text(pick(row, index_map, "事故详情"))
    impact = clean_text(pick(row, index_map, "事故影响"))
    incident_type = clean_text(pick(row, index_map, "事故类型"))
    team_name = clean_text(pick(row, index_map, "所属科技团队"))
    duration = parse_duration_to_min(pick(row, index_map, "事故持续时长"))

    text_parts = [part for part in [summary, impact, detail[:300]] if part]
    merged_summary = "；".join(text_parts)[:500]

    return {
        "id": f"q{incident_id}",
        "title": title,
        "system": team_name or incident_type or "质量事故",
        "incidentType": incident_type or "未分类",
        "severity": severity,
        "status": status,
        "owner": owner or "未分配",
        "occurredAt": occurred_at,
        "durationMin": duration,
        "summary": merged_summary or title,
        "tags": [incident_type] if incident_type else [],
        "actions": [],
        "updatedAt": int(time.time() * 1000),
    }


def build_action(row, index_map):
    work_item_type = clean_text(pick(row, index_map, "工作项类型"))
    if work_item_type != "任务":
        return None

    parent = clean_text(pick(row, index_map, "父级"))
    task_id = clean_text(pick(row, index_map, "ID"))
    title = clean_text(pick(row, index_map, "标题"))
    if not parent or not task_id or not title:
        return None

    assignee_raw = clean_text(pick(row, index_map, "指派给"))
    assignee = assignee_raw.split("<")[0].strip() if assignee_raw else "未分配"
    state_text = clean_text(pick(row, index_map, "状态"))
    status = "done" if state_text in {"已关闭", "已完成", "完成"} else "todo"
    closed_at = excel_serial_to_text(pick(row, index_map, "关闭日期"))

    return {
        "parentId": f"q{parent}",
        "id": f"t{task_id}",
        "title": title,
        "owner": assignee or "未分配",
        "status": status,
        "closedAt": closed_at,
    }


def import_incidents(xlsx_path: Path, db_path: Path):
    rows = read_xlsx_rows(xlsx_path)
    if not rows:
        raise ValueError("Excel为空")

    header = rows[0]
    index_map = {normalize_header(name): idx for idx, name in enumerate(header)}

    incidents = []
    actions = []
    seen_ids = set()
    for row in rows[1:]:
        incident = build_incident(row, index_map)
        if incident:
            if incident["id"] in seen_ids:
                continue
            seen_ids.add(incident["id"])
            incidents.append(incident)
            continue

        action = build_action(row, index_map)
        if action:
            actions.append(action)

    incident_map = {item["id"]: item for item in incidents}
    for action in actions:
        parent = incident_map.get(action["parentId"])
        if not parent:
            continue
        parent.setdefault("actions", []).append(
            {
                "id": action["id"],
                "title": action["title"],
                "owner": action["owner"],
                "status": action["status"],
                "closedAt": action["closedAt"],
            }
        )

    incidents.sort(key=lambda item: (item["status"] != "open", item["severity"], item["id"]))

    if db_path.exists():
        with db_path.open("r", encoding="utf-8") as f:
            db = json.load(f)
    else:
        db = {}

    db.setdefault("menu", [])
    db.setdefault("orders", [])
    db.setdefault("fridge", [])
    db["incidents"] = incidents
    db["updatedAt"] = int(time.time() * 1000)

    with db_path.open("w", encoding="utf-8") as f:
        json.dump(db, f, ensure_ascii=False, indent=2)

    task_count = sum(len(item.get("actions", [])) for item in incidents)
    return len(incidents), task_count


def main():
    parser = argparse.ArgumentParser(description="从Excel导入质量事故到db.json")
    parser.add_argument("xlsx", help="Excel文件路径")
    parser.add_argument("--db", default="db.json", help="目标数据库路径，默认 db.json")
    args = parser.parse_args()

    count, task_count = import_incidents(Path(args.xlsx), Path(args.db))
    print(f"已导入 {count} 条事故记录，挂载 {task_count} 条整改任务")


if __name__ == "__main__":
    main()
