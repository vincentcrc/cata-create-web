"""Single-user loopback adapter for the Cata Create web editor. Python 3.9+."""

import base64
import binascii
import json
import os
import re
import secrets
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# In source checkouts reuse the reviewed Studio MCP transport.
HERE = Path(__file__).resolve().parent
if not (HERE / "connectors.py").exists():
    sys.path.append(str(HERE.parent / "studio" / "server"))
import capabilities as caps
import connectors
import profiles
import seedance
from store import Problem, require

HOST = "127.0.0.1"
PORT = 4639
ORIGIN = "http://127.0.0.1:4640"
CODE = secrets.token_urlsafe(24)
LIMIT = 42 * 1024**2
QUOTES = {}
TASKS = {}
LOCK = threading.Lock()


def trial(account):
    trial = account.get("free_trial") or {}
    require(
        trial.get("unlim_available") is True and trial.get("unlim_remaining") != 0,
        "此账号当前不可用不限量通道，已停止。",
    )


def models(data):
    require(data.get("provider") == "higgsfield", "仅支持 Higgsfield MCP。")
    mode = data.get("mode", "video")
    require(mode in caps.MODES)
    route = profiles.higgsfield()
    with connectors.Higgsfield(route) as h:
        catalog = caps.index(h, mode, route, refresh=True)
        account = caps.entitlement(h.tool("balance"))
    return {"protocol": 2, "data": list(catalog.values()), "account": account}


def tools_list(data):
    require(data == {"provider": "higgsfield"}, "仅支持 Higgsfield MCP。")
    route = profiles.higgsfield()
    with connectors.Higgsfield(route) as h:
        return {"protocol": 2, "tools": caps.native_tools(h, route)}


def sniff(prefix, medium="video"):
    if prefix.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if prefix.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if prefix.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if prefix.startswith(b"RIFF"):
        return {b"WAVE": "audio/wav", b"WEBP": "image/webp"}.get(prefix[8:12])
    if prefix[4:8] == b"ftyp":
        if prefix[8:12] in (b"avif", b"avis"):
            return "image/avif"
        return "audio/mp4" if medium == "audio" or prefix[8:12] in (b"M4A ", b"M4B ") else "video/mp4"
    if prefix.startswith(b"\x1aE\xdf\xa3"):
        return "video/webm"
    if prefix.startswith(b"OggS"):
        return "audio/ogg"
    if prefix.startswith(b"ID3") or (len(prefix) > 2 and prefix[0] == 255 and prefix[1] & 224 == 224):
        return "audio/mpeg"
    return None


def material(data, count):
    prompt = data.get("prompt")
    require(isinstance(prompt, str) and 0 < len(prompt.strip()) <= 5000, "提示词为空或超过 5000 字。")
    refs = data.get("media", [])
    require(
        isinstance(refs, list) and len(refs) <= count and "images" not in data,
        "素材数量无效或连接器版本过旧。",
    )
    verified = []
    formats = {
        "image/png": "png",
        "image/webp": "webp",
        "image/jpeg": "jpg",
        "audio/mpeg": "mp3",
        "audio/mp4": "m4a",
        "audio/wav": "wav",
        "audio/ogg": "ogg",
        "video/mp4": "mp4",
        "video/webm": "webm",
    }
    total = 0
    for item in refs:
        require(isinstance(item, dict) and set(item) == {"role", "data"} and isinstance(item["data"], str))
        role = item["role"]
        require(role in ("image", "start_image", "end_image", "audio", "video"))
        kind = "image" if role.endswith("image") else role
        head, sep, body = item["data"].partition(",")
        require(
            sep and head.startswith("data:" + kind + "/") and head.endswith(";base64"),
            "参考素材格式不匹配。",
        )
        mime = head[5:-7].replace("audio/x-wav", "audio/wav").replace("audio/x-m4a", "audio/mp4")
        require(mime in formats, "暂不支持此参考素材格式。")
        try:
            raw = base64.b64decode(body, validate=True)
        except (ValueError, binascii.Error):
            raise Problem("无法读取参考素材。") from None
        total += len(raw)
        require(total <= 30 * 1024**2, "本次参考素材总计不能超过 30 MB。")
        require(sniff(raw[:24], kind) == mime, "参考素材内容与格式不匹配。")
        verified.append((role, kind, formats[mime], raw))
    return prompt, verified


def charge(estimate, channel, requested):
    cost = estimate.get("cost") or {}
    values = [cost[k] for k in ("credits_exact", "credits") if k in cost]
    require(
        values and all(caps.numeric(n) and n >= 0 for n in values) and len(set(values)) == 1,
        "没有取得一致的积分报价。",
    )
    credits = values[0]
    require(channel == "credits" or credits == 0, "所选权益未返回零积分报价。已停止，未改用积分。")
    require(
        not any(
            estimate.get(k)
            for k in ("unlim_choice", "free_gens_choice", "choice", "usage_limit", "confirmation_required")
        )
        and not (estimate.get("input_check") or {}).get("missing_roles"),
        "需要重新确认通道、额度或参考素材。",
    )
    resolved = requested
    for key, change in (estimate.get("adjustments") or {}).items():
        require(isinstance(change, dict))
        used = change.get("used")
        if key in ("model", "params.model") and requested == "auto" and caps.model_id(used):
            resolved = used
            continue
        require(
            re.fullmatch(r"(?:params\.)?medias\[\d{1,2}\]\.role", key)
            and (change.get("requested"), used)
            in (
                ("image", "image_references"),
                ("video", "video_references"),
                ("audio", "audio_references"),
            ),
            "平台调整了模型、计费或生成参数，请核对后重新询价。",
        )
    return credits, resolved


def estimate_once(h, mode, params):
    extra = {"context": "Check one sound request before the creator confirms."} if mode == "audio" else {}
    return h.tool("estimate_" + mode + "_cost", params=params, **extra)


def quote(data):
    require(
        set(data) <= {"mode", "model", "channel", "settings", "maxCredits", "prompt", "media"},
        "询价格式已更新。请重新下载连接器。",
    )
    mode = data.get("mode")
    channel = data.get("channel")
    model = data.get("model")
    ceiling = data.get("maxCredits")
    require(
        channel in caps.CHANNELS and mode in caps.MODES and caps.model_id(model),
        "请明确选择模型和本次要使用的通道。",
    )
    require(ceiling is None or caps.numeric(ceiling) and ceiling >= 0, "最高积分无效。")
    prompt, files = material(data, 16)
    route = profiles.higgsfield()
    with tempfile.TemporaryDirectory() as td, connectors.Higgsfield(route) as h:
        item = caps.index(h, mode, route).get(model)
        require(item, "当前模型未列在此用途下。请重新读取模型。")
        params = caps.validate_settings(data.get("settings", {}), item)
        params.update({"model": model, "prompt": prompt, "count": 1})
        if channel == "unlimited":
            require(item["unlimited"], "此模型未提供不限量通道。")
            trial(h.tool("balance"))
            params.update(use_unlim=True, use_credits=False)
        elif channel == "free":
            require(item["free"], "当前模型未列出免费次数权益。")
            params.update(use_free_gens=True, use_credits=False)
            if item["unlimited"]:
                params.update(use_unlim=False)
        else:
            if mode != "3d" or model != "auto":
                params.update(use_credits=True)
            if item["unlimited"]:
                params.update(use_unlim=False)
        if model == "auto" and mode == "image":
            params.setdefault("use_case", "other")
        if model == "auto" and mode == "3d":
            params.setdefault("use_case", "multiview" if len(files) > 1 else "image" if files else "text")
        require(all(role in item["roles"] for role, _, _, _ in files), "此模型没有列出所选素材的用途。")
        if files:
            refs = []
            for i, (role, kind, ext, raw) in enumerate(files, 1):
                f = Path(td) / ("ref-" + str(i) + "." + ext)
                f.write_bytes(raw)
                refs.append({"role": role, "value": h.upload(f, kind, i)})
            params["medias"] = refs
        result = estimate_once(h, mode, params)
        credits, resolved = charge(result, channel, model)
        require(ceiling is None or credits <= ceiling, "本次估价高于指定积分上限，未提交。")
        ref = result.get("quote_ref")
        locked = isinstance(ref, str) and bool(ref.strip())
        require(locked or mode == "3d" and channel == "credits", "服务未返回可确认的报价。")
        require(locked or ceiling is None, "此 3D 接口只提供估价，无法锁定积分上限。已停止。")
    token = secrets.token_urlsafe(22)
    receipt = {
        "ticket": token,
        "mode": mode,
        "model": model,
        "resolved": resolved,
        "credits": credits,
        "channel": channel,
        "locked": locked,
    }
    with LOCK:
        now = time.monotonic()
        for k in [k for k, v in QUOTES.items() if now >= v[0]]:
            del QUOTES[k]
        require(len(QUOTES) < 100, "报价过多，请稍后重试。")
        QUOTES[token] = (now + 240, receipt.copy(), {"ref": ref} if locked else params, route)
    return receipt


def remember(job, provider, route=None, mode="video"):
    require(
        isinstance(job, str) and re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]{0,159}", job),
        "服务未确认编号，未自动重提。",
    )
    with LOCK:
        TASKS[(provider, job)] = (route, mode)
    return {"id": job}


def submit(data):
    require(
        isinstance(data.get("ticket"), str)
        and data.get("confirmed") is True
        and caps.numeric(data.get("credits"))
        and isinstance(data.get("locked"), bool),
        "请先阅读报价并确认本次生成。",
    )
    with LOCK:
        saved = QUOTES.pop(data["ticket"], None)
    require(saved and time.monotonic() < saved[0], "报价已用过或已过期。请重新询价。")
    _, receipt, params, route = saved
    require(data == dict(receipt, confirmed=True), "模型、通道或价格已变化，请重新询价。")
    mode = receipt["mode"]
    with connectors.Higgsfield(route) as h:
        if receipt["channel"] == "unlimited":
            trial(h.tool("balance"))
        if not receipt["locked"]:
            # The 3D interface may not issue a ref. Check identical parameters and
            # price one final time. The UI explicitly calls out non-binding estimates.
            last = estimate_once(h, mode, params)
            current = charge(last, receipt["channel"], receipt["model"])
            require(
                current == (receipt["credits"], receipt["resolved"]), "平台估价或模型已变更，未提交生成。"
            )
        reply = h.tool("generate_" + mode, params=params)
    items = reply.get("results") or []
    require(
        len(items) == 1 and not reply.get("unlim_choice"), "服务没有确认单次提交，请先在服务方查看记录。"
    )
    return remember(items[0].get("id"), "higgsfield", route, mode)


def status(data):
    provider, job = data.get("provider"), data.get("id")
    require(isinstance(job, str) and provider == "higgsfield")
    with LOCK:
        require((provider, job) in TASKS, "只能查询本次连接器会话创建的任务。")
        route, mode = TASKS[(provider, job)]
    jobs = [{"index": 0, "job_id": job}]
    with connectors.Higgsfield(route) as h:
        reply = h.tool("jobs_wait", jobs=jobs, timeout_seconds=12)
        row = next((j for j in reply.get("jobs", []) if j.get("job_id") == job), {})
        if row.get("status") != "completed":
            require(
                row
                and not reply.get("all_terminal")
                and row.get("status") not in ("failed", "nsfw", "ip_detected", "canceled"),
                "原任务未完成，请在服务方查看。",
            )
            return {"status": "running"}
        url = row.get("result_url")
        if not url:
            rows = h.tool("show_generation_by_ids", jobs=jobs).get("items") or []
            url = next(((r.get("results") or {}).get("rawUrl") for r in rows if r.get("id") == job), None)
    require(isinstance(url, str) and url.startswith("https://"), "没有可用的媒体地址。")
    if mode == "3d":
        return {"url": url, "status": "succeeded"}
    with tempfile.TemporaryDirectory() as td:
        target = Path(td) / "output"
        try:
            connectors.download_higgsfield(url, target, route)
        except Problem:
            return {"url": url, "status": "succeeded"}
        require(0 < target.stat().st_size < 350 * 1024**2, "请到服务平台下载大文件。")
        with target.open("rb") as stream:
            prefix = stream.read(16)
        mime = sniff(prefix, mode)
        if not mime or not mime.startswith(mode + "/"):
            return {"url": url, "status": "succeeded"}
        return (mime, target.read_bytes())


ROUTES = {"/models": models, "/tools": tools_list, "/quote": quote, "/generate": submit, "/result": status, **seedance.ROUTES}


class Handler(BaseHTTPRequestHandler):
    server_version = "CataConnect"
    sys_version = ""

    def setup(self):
        super().setup()
        self.connection.settimeout(20)

    def log_message(self, *args):
        pass

    def allowed(self):
        return (
            self.path in ROUTES
            and self.headers.get_all("Host") == [f"{HOST}:{PORT}"]
            and self.headers.get_all("Origin") == [ORIGIN]
        )

    def reply(self, code, data=None):
        binary = isinstance(data, tuple)
        if binary:
            mime, data = data
        body = (
            data
            if binary
            else json.dumps(data, ensure_ascii=False).encode("utf-8")
            if data is not None
            else b""
        )
        self.send_response(code)
        if self.allowed():
            self.send_header("Access-Control-Allow-Origin", ORIGIN)
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Vary", "Origin")
        self.send_header("Content-Type", mime if binary else "application/json; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_OPTIONS(self):
        self.reply(204 if self.allowed() else 403)

    def do_POST(self):
        if not self.allowed():
            return self.reply(403)
        header = self.headers.get("Authorization", "")
        if not secrets.compare_digest(header.encode("utf-8"), ("Bearer " + CODE).encode()):
            return self.reply(401, {"message": "配对码不正确或已失效。"})
        try:
            require(
                self.headers.get_content_type() == "application/json"
                and not self.headers.get("Transfer-Encoding")
            )
            length = int(self.headers.get("Content-Length", "0"))
            require(0 < length <= LIMIT, "提交的内容过大。")
            body = json.loads(self.rfile.read(length))
            require(isinstance(body, dict))
            output = ROUTES[self.path](body)
        except Problem as e:
            return self.reply(e.status, {"message": e.message})
        except Exception:  # noqa: BLE001 - Never expose provider exceptions or local paths over HTTP.
            return self.reply(400, {"message": "没有确认响应，未自动重试。请核对连接器和服务记录。"})
        self.reply(200, output)


if __name__ == "__main__":
    if os.name == "posix":
        os.umask(0o077)
    seedance.setup()
    try:
        with ThreadingHTTPServer((HOST, PORT), Handler) as server:
            print("Cata Connect · 只在本机运行 / Loopback only")
            print("仅在 " + ORIGIN + " 的模型连接页输入下方配对码。")
            print("Higgsfield MCP · 选择通道，核对报价，单次确认。按 Ctrl+C 退出并使配对码失效。")
            print(
                "Only enter this code at "
                + ORIGIN
                + ". Select a channel and confirm each quote. Ctrl+C to quit."
            )
            print(CODE, flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    except OSError:
        sys.exit("无法监听 127.0.0.1:4639，请先退出已打开的 Cata Connect。")
