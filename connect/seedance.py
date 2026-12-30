"""Opt-in text-to-video routes. A paired browser never receives a provider key."""

import argparse
import getpass
import json
import os
import re
import sys
import threading
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from store import Problem, require

# No generic URL, file, model, or account access. Only these public text endpoints.
ENV = {"fal": "FAL_KEY", "replicate": "REPLICATE_API_TOKEN", "runway": "RUNWAYML_API_SECRET"}
FAL = "https://queue.fal.run/"
REPLICATE = "https://api.replicate.com/v1/"
RUNWAY = "https://api.dev.runwayml.com/v1/"
RATIOS = {"720p": "1280:720", "1080p": "1920:1080", "4k": "3840:2160"}
QUALITY = {
    "runway": {model: tuple(RATIOS) for model in ("seedance2", "seedance2_5", "seedance2_6")},
    "fal": {
        "bytedance/seedance-2.6/text-to-video": ("720p", "1080p", "4k"),
        "bytedance/seedance-2.6/flash/text-to-video": ("720p", "1080p"),
        "bytedance/seedance-2.5/text-to-video": ("720p", "1080p", "4k"),
        "bytedance/seedance-2.0/text-to-video": ("720p", "1080p", "4k"),
    },
    "replicate": {
        "bytedance/seedance-2.6": ("720p", "4k"),
        "bytedance/seedance-2.6-flash": ("720p", "1080p"),
        "bytedance/seedance-2.5": ("720p", "4k"),
        "bytedance/seedance-2.0": ("720p", "1080p", "4k"),
    },
}
KEYS = {}
JOBS = {}
USED = set()
LOCK = threading.Lock()


def setup():
    parser = argparse.ArgumentParser(description="Cata Connect")
    parser.add_argument("--seedance", choices=tuple(ENV), nargs="+", default=[])
    selected = dict.fromkeys(parser.parse_args().seedance)
    # Keep provider credentials out of child processes started by the separate MCP transport.
    values = {name: os.environ.pop(key, "").strip() for name, key in ENV.items()}
    for name in selected:
        value = values[name]
        if not value:
            if not sys.stdin.isatty():
                sys.exit("Run in a terminal or set " + ENV[name] + ".")
            value = getpass.getpass(name + " API key (hidden / 输入时不显示): ").strip()
        if not re.fullmatch(r"[!-~]{1,4096}", value):
            sys.exit("Invalid API key / 密钥格式无效")
        KEYS[name] = value
        print("Seedance · " + name + " 已配置 / configured")


def provider(data):
    name = data.get("provider")
    require(isinstance(name, str) and name in KEYS, "请用新版连接器启用所选平台并输入自己的密钥。")
    return name


def check(data):
    require(set(data) == {"provider"})
    return {"provider": provider(data), "configured": True}


class FixedHost(HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


def api(name, path, payload=None):
    base = {"fal": FAL, "replicate": REPLICATE, "runway": RUNWAY}[name]
    prefix = "Key " if name == "fal" else "Bearer "
    headers = {"Authorization": prefix + KEYS[name], "Content-Type": "application/json"}
    if name == "runway":
        headers["X-Runway-Version"] = "2024-11-06"
    req = Request(
        base + path,
        headers=headers,
        data=json.dumps(payload).encode() if payload is not None else None,
    )
    try:
        with build_opener(FixedHost()).open(req, timeout=60) as response:
            raw = response.read(1024 * 1024 + 1)
            require(len(raw) <= 1024 * 1024, "平台响应过大，请核对任务记录。")
            reply = json.loads(raw)
            require(isinstance(reply, dict))
            return reply
    except HTTPError as exc:
        raise Problem(f"平台返回 HTTP {exc.code}。请核对服务权限和任务记录，未自动重试。") from None
    except (URLError, OSError, ValueError):
        raise Problem("无法确认平台响应。请先核对任务记录，避免重复扣费。") from None


def create(data):
    name = provider(data)
    require(set(data) == {"provider", "model", "prompt", "seconds", "resolution", "nonce", "confirmed"})
    model, prompt, nonce = data["model"], data["prompt"], data["nonce"]
    seconds, quality = data["seconds"], data["resolution"]
    require(data["confirmed"] is True and isinstance(nonce, str) and re.fullmatch("[a-f0-9-]{36}", nonce))
    require(isinstance(model, str) and quality in QUALITY[name].get(model, ()), "请核对模型和画质。")
    limit = 4000 if model == "bytedance/seedance-2.0" else 5000
    require(isinstance(prompt, str) and prompt.strip() and len(prompt) <= limit, "请核对提示词长度。")
    require(
        type(seconds) is int
        and 4 <= seconds <= (15 if "seedance-2.0" in model or model == "seedance2" else 30)
    )
    with LOCK:
        require(nonce not in USED, "该请求已提交，请核对原任务。")
        USED.add(nonce)
    inputs = {
        "prompt": prompt,
        "resolution": quality,
        "duration": str(seconds) if name == "fal" else seconds,
        "aspect_ratio": "16:9",
        "generate_audio": False,
    }
    if name == "fal":
        result = api(name, model, inputs)
        job = result.get("request_id")
    elif name == "runway":
        task = {
            "model": model,
            "promptText": prompt,
            "ratio": RATIOS[quality],
            "duration": seconds,
            "audio": False,
        }
        job = api(name, "text_to_video", task).get("id")
    else:
        result = api(name, "models/" + model + "/predictions", {"input": inputs})
        job = result.get("id")
    require(isinstance(job, str) and re.fullmatch("[a-zA-Z0-9_-]{1,160}", job), "请在平台核对任务编号。")
    # fal queue status/result use owner/app only, not the /flash or /text-to-video path.
    root = {
        "fal": "/".join(model.split("/")[:2]) + "/requests/",
        "replicate": "predictions/",
        "runway": "tasks/",
    }
    path = root[name] + job
    with LOCK:
        JOBS[name, job] = path
    return {"id": job}


def result(data):
    name, job = provider(data), data.get("id")
    require(set(data) == {"provider", "id"} and isinstance(job, str))
    with LOCK:
        path = JOBS.get((name, job))
    require(path, "只能查询由本次连接器会话提交的任务。")
    fal = name == "fal"
    row = api(name, path + "/status" if fal else path)
    state = row.get("status")
    if state in ("IN_QUEUE", "IN_PROGRESS", "starting", "processing", "PENDING", "THROTTLED", "RUNNING"):
        return {"status": "running"}
    success = {"fal": "COMPLETED", "replicate": "succeeded", "runway": "SUCCEEDED"}
    require(state == success[name], "原任务未成功，请核对平台记录。")
    url = (api(name, path).get("video") or {}).get("url") if fal else row.get("output")
    if name == "runway":
        require(isinstance(url, list) and len(url) == 1)
        url = url[0]
    require(isinstance(url, str) and url.startswith("https://"), "请到服务平台取回视频。")
    parsed = urlsplit(url)
    require(parsed.hostname and not parsed.username and not parsed.password)
    # The user explicitly chooses whether to open or import this HTTPS URL. Never fetch it with a key.
    return {"status": "succeeded", "url": url}


ROUTES = {"/seedance/check": check, "/seedance/create": create, "/seedance/result": result}
