"""Sanitized, read-only Higgsfield catalog. Tool names here are never executable HTTP inputs."""

import json
import math
import re
import threading
import time

from store import require

MODES = ("image", "video", "audio", "3d")
CHANNELS = ("unlimited", "credits", "free")
CACHE = {}
MUTEX = threading.Lock()
# Transport, billing, safety and batch fields are never editable model settings.
RESERVED = {
    "aspect_ratio",
    "model",
    "medias",
    "prompt",
    "folder_id",
    "batch_size",
    "count",
    "num_variants",
    "continue_usage_limit",
    "ref",
    "get_cost",
    "use_case",
    "run_id",
    "credit_limit",
    "budget",
    "enable_safety_checker",
    "api_key",
    "authorization",
    "token",
    "context",
    "credentials",
}
ALLOWED_TYPES = {"string", "number", "bool"}


def numeric(v):
    return type(v) in (int, float) and abs(v) <= 9_007_199_254_740_991 and math.isfinite(v)


def model_id(value):
    return isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_./-]{0,149}", value)


def get_controls(raw, mode):
    """Only advertise scalar controls supported by this model on the private MCP connection."""
    controls = {}
    for item in raw.get("parameters") or []:
        key = item.get("name", "")
        kind = item.get("type")
        if (
            not re.fullmatch(r"[a-z][a-z0-9_]{0,69}", key)
            or key in RESERVED
            or re.search(
                r"^(use_(?:free|credits|unlim)|.*(?:nsfw|safety|moderation|filter|url|secret))", key
            )
        ):
            continue
        if kind not in ALLOWED_TYPES:
            if key == "style" and raw["id"] == "animation_studio_video":
                controls[key] = {"name": key, "type": "string", "options": ["film"]}
            continue
        entry = {"name": key, "type": kind, "required": item.get("required") == "required"}
        for field in ("min", "max", "default"):
            val = item.get(field)
            if numeric(val) or (
                field == "default" and (isinstance(val, bool) or (isinstance(val, str) and len(val) <= 160))
            ):
                entry[field] = val
        opts = [
            v for v in (item.get("options") or []) if numeric(v) or (isinstance(v, str) and len(v) <= 180)
        ]
        if opts:
            entry["options"] = opts[:300]
        controls[key] = entry
    if raw.get("aspect_ratios"):
        options = [
            s
            for s in raw["aspect_ratios"]
            if isinstance(s, str) and re.fullmatch(r"(?:\d{1,3}:\d{1,3}|auto)", s)
        ]
        if options:
            controls["aspect_ratio"] = {"name": "aspect_ratio", "type": "string", "options": options}
    if raw["id"] == "auto" and mode == "3d":
        controls["use_case"] = {
            "name": "use_case",
            "type": "string",
            "options": ["text", "fast", "image", "high_poly", "low_poly", "multiview"],
        }
    if raw["id"] == "auto" and mode == "image":
        controls["use_case"] = {
            "name": "use_case",
            "type": "string",
            "options": [
                "illustration",
                "edit",
                "product",
                "characters",
                "portrait_fashion",
                "ads_social",
                "ugc",
                "film_story",
                "people_lifestyle",
                "places",
                "nature_animals",
                "info_ui",
                "other",
            ],
        }
    return list(controls.values())


def entry(item, mode):
    roles = {
        r for spec in item.get("medias") or [] for r in (spec.get("roles") or []) if isinstance(r, str)
    }
    formats = []
    for key in ("image", "start_image", "end_image", "video", "audio"):
        if key in roles or (key in ("image", "audio", "video") and any(key in role for role in roles)):
            formats.append(key)
    if mode == "3d" and item["id"] == "auto":
        formats = ["image"]
    return {
        "id": item["id"],
        "name": str(item.get("name") or item["id"])[:100],
        "controls": get_controls(item, mode),
        "roles": formats,
        "unlimited": item.get("supports_unlim") is True and mode != "3d",
        "free": item.get("supports_free_gens") is True,
    }


def index(h, mode, route, refresh=False):
    require(mode in MODES, "请选择图片、视频、音频或 3D。")
    key = (route["server"], route["prefix"], mode)
    with MUTEX:
        cached = CACHE.get(key)
        if not refresh and cached and time.monotonic() < cached[0]:
            return cached[1]
    catalog = {}
    after = None
    for _ in range(12):
        page = h.tool("models_list", type=mode, limit=100, **({"after": after} if after else {}))
        for item in page.get("items") or []:
            if isinstance(item, dict) and model_id(item.get("id")):
                catalog[item["id"]] = entry(item, mode)
        if not page.get("has_more"):
            break
        token = page.get("next_page_token") or page.get("next_cursor")
        if not token or token == after:
            break
        after = token
    require(catalog, "该用途暂无可用模型。请检查 MCP 权限。")
    with MUTEX:
        CACHE[key] = (time.monotonic() + 300, catalog)
    return catalog


def validate_settings(raw, model):
    require(
        isinstance(raw, dict) and len(raw) <= 48 and len(json.dumps(raw, ensure_ascii=False)) <= 12000,
        "设置参数无效或过长。",
    )
    controls = {v["name"]: v for v in model["controls"]}
    result = {}
    for key, v in raw.items():
        param = controls.get(key)
        require(param, "当前模型没有此项设置。请重新读取模型。")
        kind = param["type"]
        valid = (
            kind == "number"
            and numeric(v)
            and param.get("min", -1e12) <= v <= param.get("max", 1e12)
            or kind == "bool"
            and isinstance(v, bool)
            or kind == "string"
            and isinstance(v, str)
            and 0 < len(v.strip()) <= 3000
            and "\x00" not in v
        )
        require(
            valid and ("options" not in param or v in param["options"]),
            "请检查模型参数 " + key + " 的范围和格式。",
        )
        if key == "style" and model["id"] == "animation_studio_video":
            require(v == "film")
            v = {"source": "higgsfield", "id": "film"}
        result[key] = v
    for key, item in controls.items():
        require(
            not item.get("required") or key in result or "default" in item, "缺少必要参数 " + key + "。"
        )
    return result


def native_tools(h, route):
    """Return the public Higgsfield tool directory, without app metadata, server state or secrets."""
    prefix = route["prefix"]
    require(route["server"] != "codex_apps" or prefix == "higgsfield.", "请检查 Higgsfield MCP 工具前缀。")
    result = {}
    cursor = None
    for _ in range(32):
        batch = h.call("mcpServerStatus/list", {"limit": 50, **({"cursor": cursor} if cursor else {})})
        for srv in batch.get("data", []):
            if srv.get("name") != route["server"]:
                continue
            for key, meta in (srv.get("tools") or {}).items():
                if not key.startswith(prefix):
                    continue
                name = key[len(prefix) :]
                if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,149}", name):
                    continue
                props = (meta.get("inputSchema") or {}).get("properties") or {}
                fields = [
                    k for k in props if re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_-]{0,70}", k) and k != "context"
                ]
                title = meta.get("title")
                result[name] = {
                    "name": name,
                    "title": title[:96] if isinstance(title, str) else "",
                    "fields": fields[:20],
                    "readOnly": (meta.get("annotations") or {}).get("readOnlyHint") is True,
                }
            break
        if result:
            break
        cursor = batch.get("nextCursor")
        if not cursor:
            break
    require(result, "请核对本机已授权的 Higgsfield MCP。")
    return [result[k] for k in sorted(result)]


def entitlement(account):
    trial = account.get("free_trial") or {}
    chances = account.get("free_gens") or []
    credits = account.get("credits")
    plan = account.get("subscription_plan_type")
    return {
        "credits": credits if numeric(credits) else None,
        "plan": plan[:60] if isinstance(plan, str) else "",
        "unlimited": trial.get("unlim_available") is True and trial.get("unlim_remaining") != 0,
        "grants": sum(
            1 for x in chances if isinstance(x, dict) and numeric(x.get("remaining")) and x["remaining"] > 0
        ),
    }
