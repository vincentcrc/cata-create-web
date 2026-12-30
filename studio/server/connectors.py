"""Narrow, user-initiated Ark and Higgsfield transports. No agent turns or credential export."""

import ipaddress
import json
import os
import queue
import re
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import profiles
from profiles import ark_key
from media import ROOT
from store import Problem, require

ARK = "https://ark.cn-beijing.volces.com/api/v3"
MB = 1024**2


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch(request, timeout, limit, target=None):
    """Only the Ark request carries Authorization. Media transfers use separate requests."""
    try:
        with urllib.request.build_opener(NoRedirect).open(request, timeout=timeout) as response:
            require(200 <= response.status < 300, "服务未确认此次请求。")
            require(int(response.headers.get("Content-Length", 0)) <= limit, "返回文件超出本地限制")
            if target is None:
                raw = response.read(limit + 1)
                require(len(raw) <= limit, "返回数据超出限制")
                return raw
            wrote = 0
            with target.open("wb") as out:
                for block in iter(lambda: response.read(MB), b""):
                    wrote += len(block)
                    require(wrote <= limit, "返回文件超出本地限制")
                    out.write(block)
            require(
                wrote
                and (
                    not response.headers.get("Content-Length")
                    or wrote == int(response.headers["Content-Length"])
                ),
                "远端文件下载不完整",
            )
    except urllib.error.HTTPError as e:
        reason = ""
        if request.full_url.startswith(ARK + "/"):
            try:
                raw = json.loads(e.read(32768))
                err = raw.get("error", {})
                code = err.get("code", "")
                if re.fullmatch("[A-Za-z.0-9_-]{1,88}", str(code)):
                    reason = " · " + str(code)
            except Exception:
                pass
        raise Problem(f"远端请求返回 HTTP {e.code}" + reason + "。请核对模型授权、额度和参数。", 422) from None
    except Problem:
        raise
    except Exception:
        raise Problem("网络响应未能确认。若已提交生成，请先查看服务商记录，避免重复收费。", 502) from None


def compatible_text(payload, destination):
    """This adapter only receives a user-approved text request, never Ark credentials."""
    profile = profiles.text_api()
    require(
        profile["base"] == destination and payload["model"] == profile["model"],
        "文字服务设置已变更，请重新预览。",
        409,
    )
    headers = {"Content-Type": "application/json"}
    if profile["key"]:
        headers["Authorization"] = "Bearer " + profile["key"]
    req = urllib.request.Request(
        profile["base"] + "/chat/completions",
        data=json.dumps(payload, ensure_ascii=False).encode(),
        headers=headers,
    )
    try:
        value = json.loads(fetch(req, 240, 4 * MB))
        require(
            isinstance(value, dict) and not value.get("error") and isinstance(value.get("choices"), list),
            "文字接口未返回 Chat Completions 响应，请核对服务端设置。",
        )
        return value
    except (ValueError, UnicodeError):
        raise Problem("文字接口响应格式不符合预期，未自动重试。") from None


def ark(path, payload=None):
    require(
        re.fullmatch(
            r"/(?:models|chat/completions|images/generations|contents/generations/tasks(?:/[\w.-]{1,160})?)",
            path,
        ),
        "不支持的方舟接口",
    )
    body = json.dumps(payload, ensure_ascii=False).encode() if payload is not None else None
    require(not body or len(body) < 64 * MB, "请减少参考素材大小")
    req = urllib.request.Request(
        ARK + path,
        data=body,
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + ark_key()},
    )
    result = fetch(req, 240 if payload else 20, 90 * MB)
    try:
        value = json.loads(result)
        require(isinstance(value, dict) and not value.get("error"), "方舟拒绝了此次请求，请检查模型与参数。")
        return value
    except (ValueError, UnicodeError):
        raise Problem("方舟未返回可识别的结果，未自动重试。") from None


# Some local DNS proxies return virtual IPv4 endpoints. Only exact provider
# hosts on the built-in connection can use these destinations, over verified
# HTTPS with redirects disabled. Custom endpoints still need global addresses.
HF_UPLOAD = "upload.higgsfield.ai"
HF_CDN = "d8j0ntlcm91z4.cloudfront.net"
PROXY_RANGE = ipaddress.ip_network("198.18.0.0/15")


def media_url(url, *, official_upload=False, official_download=False):
    # URLs are accepted only from the connected provider's structured response.
    try:
        u = urllib.parse.urlsplit(url)
        require(
            u.scheme == "https"
            and u.hostname
            and not (u.username or u.password or u.fragment)
            and u.port in (None, 443),
            "远端返回的媒体地址无效",
        )
        addresses = socket.getaddrinfo(u.hostname, 443, type=socket.SOCK_STREAM)
        ips = [ipaddress.ip_address(a[4][0]) for a in addresses]
        proxy_upload = (
            official_upload
            and u.netloc == HF_UPLOAD
            and "X-Amz-Signature=" in u.query
            and all(ip in PROXY_RANGE for ip in ips)
        )
        proxy_download = official_download and u.netloc == HF_CDN and all(ip in PROXY_RANGE for ip in ips)
        require(
            ips and (all(ip.is_global and not ip.is_multicast for ip in ips) or proxy_upload or proxy_download),
            "媒体地址未通过检查",
        )
        return url
    except (OSError, ValueError, TypeError):
        raise Problem("媒体地址解析失败，请稍后重新取回原任务。") from None


def transfer_curl(binary, url, *, source=None, content_type=None, fresh=False, target=None):
    """Use a single HTTPS transfer. Keep the signed address off argv and out of logs."""
    require(
        (source is None) != (target is None)
        and not any(c in url for c in ['"', "\\"])
        and all(32 < ord(c) < 127 for c in url),
        "媒体地址格式无效",
    )
    args = [
        binary,
        "-q",
        "--silent",
        "--globoff",
        "--proto",
        "=https",
        "--connect-timeout",
        "20",
        "--max-time",
        "180",
        "--write-out",
        "%{http_code}",
        "--output",
        str(target) if target else os.devnull,
    ]
    if source:
        require(re.fullmatch(r"(?:image|video|audio)/[A-Za-z0-9.+-]+", content_type), "上传类型无效")
        args += ["-X", "PUT", "-H", "Content-Type: " + content_type]
        if fresh:
            args += ["-H", "If-None-Match: *"]
        args += ["--data-binary", "@" + str(source)]
    else:
        args += ["--max-filesize", str(1024 * MB)]
    try:
        result = subprocess.run(
            [*args, "--config", "-"],
            input=('url = "' + url + '"\n').encode("ascii"),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=190,
            env=codex_env(),
        )
    except (OSError, subprocess.TimeoutExpired):
        raise Problem("媒体传输失败，未自动重试。") from None
    require(result.returncode == 0 and result.stdout == b"200", "媒体传输未确认，未自动重试。")
    if target:
        require(target.is_file() and 0 < target.stat().st_size <= 1024 * MB, "媒体文件为空或过大。")


def download(url, output):
    fetch(urllib.request.Request(media_url(url)), 180, 1024 * MB, output)


def download_higgsfield(url, output, route):
    # An alternate MCP server must never acquire the built-in provider exception.
    if (
        route == profiles.mcp_options("codex_apps")
        and isinstance(url, str)
        and url.startswith("https://" + HF_CDN + "/")
    ):
        binary = shutil.which("curl")
        checked = media_url(url, official_download=True)
        if binary:
            return transfer_curl(binary, checked, target=output)
        return fetch(urllib.request.Request(checked), 180, 1024 * MB, output)
    return download(url, output)


def codex_env():
    return {
        k: v
        for k, v in os.environ.items()
        if k not in ("BC_DATA", "BC_RUNTIME", "BC_PORT")
        and not k.startswith(("ARK_", "DOUBAO_", "VOLCENGINE_", "CATA_TEXT_", "CATA_MCP_"))
    }


def codex_binary():
    home = Path.home()
    cmd = shutil.which("codex")
    if cmd:
        return Path(cmd)
    binaries = [
        home / ".local/bin/codex",
        Path("/opt/homebrew/bin/codex"),
        Path("/Applications/Codex.app/Contents/Resources/codex"),
    ]
    binaries += sorted((home / ".nvm/versions/node").glob("*/bin/codex"), reverse=True)
    binaries.append(
        Path("/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex")
    )
    return next((b for b in binaries if b.is_file() and os.access(b, os.X_OK)), None)


class CodexClient:
    """Local Codex stdio connection. No chat turn is started."""

    def __init__(self):
        self.proc = None
        self.events = queue.Queue()
        self.counter = 0

    def __enter__(self):
        binary = codex_binary()
        require(binary, "请先安装 Codex。")
        env = codex_env()
        env["PATH"] = str(binary.parent) + os.pathsep + env.get("PATH", "/usr/bin:/bin")
        try:
            self.proc = subprocess.Popen(
                [str(binary), "app-server", "--stdio"],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
                cwd=ROOT,
                env=env,
                bufsize=-1,
            )
            threading.Thread(target=self.reader, daemon=True).start()
            self.call(
                "initialize",
                dict(
                    clientInfo=dict(name="cata_create", version="1.2.1", title="Cata Create"),
                    capabilities={"experimentalApi": True},
                ),
            )
            self.send({"method": "initialized"})
            return self
        except Exception:
            self.close()
            raise Problem("Codex 连接未就绪，请检查本机客户端版本及登录。") from None

    def reader(self):
        try:
            for line in self.proc.stdout:
                try:
                    msg = json.loads(line)
                    if isinstance(msg, dict) and "id" in msg:
                        self.events.put(msg)
                except ValueError:
                    continue
        finally:
            self.events.put(None)

    def send(self, msg):
        self.proc.stdin.write((json.dumps(msg, ensure_ascii=False, separators=(",", ":")) + "\n").encode())
        self.proc.stdin.flush()

    def call(self, method, params, timeout=40):
        self.counter += 1
        deadline = time.monotonic() + timeout
        try:
            self.send(dict(method=method, id=self.counter, params=params))
            while True:
                msg = self.events.get(timeout=max(0, deadline - time.monotonic()))
                require(msg is not None, "Codex MCP 通道已关闭")
                if "method" in msg:
                    self.send(
                        {
                            "id": msg["id"],
                            "error": {"code": -32601, "message": "Interactive authorization required"},
                        }
                    )
                    raise Problem("服务要求额外授权，请在 Codex 中完成授权后再试。")
                if msg.get("id") == self.counter:
                    require("result" in msg, "Codex 未接受请求，请检查配置版本和授权。")
                    return msg["result"]
        except (queue.Empty, OSError):
            raise Problem("Codex 连接中断，未自动重试。若已提交生成，请先检查服务商任务。", 502) from None

    def close(self):
        p = self.proc
        if p:
            try:
                p.stdin.close()
            except OSError:
                pass
            try:
                p.wait(timeout=3)
            except subprocess.TimeoutExpired:
                p.terminate()
                try:
                    p.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    p.kill()
                    p.wait()
            p.stdout.close()

    def __exit__(self, *args):
        self.close()


def mcp_text(messages, destination):
    """Only the machine owner selects the target. Neither the project nor a web request names a tool."""
    route = profiles.writer()
    require(route == destination, "MCP 文字服务已更改，请重新预览。", 409)
    field = route["field"]
    value = messages if field == "messages" else "\n\n".join(m["content"] for m in messages)
    with CodexClient() as client:
        start = client.call("thread/start", dict(cwd=str(ROOT), ephemeral=True, sandbox="read-only"))
        params = dict(
            threadId=start["thread"]["id"],
            server=route["server"],
            tool=route["tool"],
            arguments={field: value},
        )
        response = client.call("mcpServer/tool/call", params, 240)
    require(isinstance(response, dict) and not response.get("isError"), "MCP 文字工具未接受请求。")
    structured = response.get("structuredContent")
    text = structured.get("text") if isinstance(structured, dict) else None
    if not isinstance(text, str):
        text = "\n".join(
            item["text"]
            for item in response.get("content", [])
            if isinstance(item, dict) and item.get("type") == "text" and isinstance(item.get("text"), str)
        )
    require(text.strip() and len(text.encode("utf-8")) <= 2 * MB, "MCP 需要返回非空文字，最多 2 MB。")
    return {"choices": [{"message": {"content": text}}]}


class Higgsfield(CodexClient):
    """Use the existing Codex MCP connection via its official local stdio protocol.
    An ephemeral channel scopes tool calls. No turn/start, model invocation or session file.
    """

    TOOLS = {
        "models_list",
        "balance",
        "models_get",
        "estimate_image_cost",
        "estimate_video_cost",
        "estimate_audio_cost",
        "estimate_3d_cost",
        "generate_3d",
        "generate_audio",
        "generate_video",
        "generate_image",
        "jobs_wait",
        "show_generation_by_ids",
        "media_upload",
        "media_confirm",
    }

    def __init__(self, destination=None):
        super().__init__()
        self.route = profiles.higgsfield()
        require(not destination or self.route == destination, "MCP 服务已更改，请重新核对发送内容。", 409)

    def __enter__(self):
        super().__enter__()
        try:
            start = self.call("thread/start", dict(cwd=str(ROOT), ephemeral=True, sandbox="read-only"))
            self.thread = start["thread"]["id"]
            return self
        except Exception:
            self.close()
            raise Problem("Higgsfield 通道未就绪，请检查本机 Codex 登录及插件。") from None

    def tool(self, name, **args):
        require(name in self.TOOLS, "此工具不在工作台调用范围内")
        params = dict(
            threadId=self.thread,
            server=self.route["server"],
            tool=self.route["prefix"] + name,
            arguments=args,
        )
        res = self.call("mcpServer/tool/call", params, 90)
        data = res.get("structuredContent")
        if not isinstance(data, dict):
            for item in res.get("content", []):
                if item.get("type") == "text":
                    try:
                        data = json.loads(item["text"])
                        if isinstance(data, dict):
                            break
                    except ValueError:
                        pass
        require(
            isinstance(data, dict) and not res.get("isError") and not data.get("error"),
            "Higgsfield 未接受此次请求。请核对插件、模型、素材及额度。",
            422,
        )
        return data

    def upload(self, path, kind, index):
        ext = path.suffix.lower()
        req = self.tool("media_upload", filename=f"reference-{index}" + ext, method="upload_url")
        files = req.get("uploads") or []
        require(
            len(files) == 1 and files[0].get("media_id") and files[0].get("upload_url"),
            "Higgsfield 未签发素材上传地址。",
        )
        row = files[0]
        url = media_url(row["upload_url"], official_upload=self.route == profiles.mcp_options("codex_apps"))
        headers = {"Content-Type": row["content_type"], "Content-Length": str(path.stat().st_size)}
        fields = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).get("X-Amz-SignedHeaders", [""])[0]
        if "if-none-match" in fields.lower().split(";"):
            headers["If-None-Match"] = "*"
        binary = shutil.which("curl") if self.route == profiles.mcp_options("codex_apps") else None
        if binary and urllib.parse.urlsplit(url).netloc == HF_UPLOAD:
            transfer_curl(
                binary, url, source=path, content_type=row["content_type"], fresh="If-None-Match" in headers
            )
        else:
            with path.open("rb") as src:
                put = urllib.request.Request(url, data=src, method="PUT", headers=headers)
                fetch(put, 150, MB)
        ack = self.tool("media_confirm", media_id=row["media_id"], type=kind)
        require(
            any(
                v.get("media_id") == row["media_id"]
                and v.get("status") not in ("error", "failed", "rejected", "pending")
                for v in ack.get("results", [])
            ),
            "Higgsfield 未确认素材，未提交生成。",
        )
        return row["media_id"]


def registered():
    """Inspect only the current local studio's MCP registration, never return credentials."""
    binary = codex_binary()
    if not binary:
        return False
    try:
        env = {
            **codex_env(),
            "PATH": str(binary.parent) + os.pathsep + os.environ.get("PATH", "/usr/bin:/bin"),
        }
        out = subprocess.run(
            [str(binary), "mcp", "get", "cata_create", "--json"],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            cwd=ROOT,
            env=env,
            timeout=10,
        )
        if out.returncode:
            return False
        spec = json.loads(out.stdout)
        return (
            bool(spec.get("enabled")) and str(ROOT / "scripts/cata_create_mcp.py") in spec["transport"]["args"]
        )
    except (OSError, subprocess.SubprocessError, KeyError, ValueError, TypeError):
        return False
