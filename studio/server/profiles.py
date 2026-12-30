"""User-owned profiles. Never read credentials or endpoints from a project or its ZIP."""

import json
import os
import re
import stat
import tempfile
import urllib.parse
from pathlib import Path

from store import Problem, require


def home():
    return Path.home() / ".config" / "cata-create"


def read_private(path):
    """Use the same opened file for the permission check and read."""
    try:
        fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
        with os.fdopen(fd, "rb") as stream:
            info = os.fstat(stream.fileno())
            require(
                stat.S_ISREG(info.st_mode)
                and info.st_size <= 16384
                and (os.name != "posix" or info.st_uid == os.getuid() and not info.st_mode & 0o077),
                "请检查服务配置文件的所属用户和权限。仅允许当前用户读写。",
            )
            return stream.read(16384).decode("utf-8").strip()
    except FileNotFoundError:
        return None
    except (OSError, UnicodeError):
        raise Problem("无法读取服务配置。请用配置向导重新保存。") from None


def save(name, data):
    """Atomic local-only write, never via HTTP, never in the source tree."""
    require(name in {"ark_api_key", "higgsfield.json", "text.json", "writer.json"})
    folder = home()
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    info = folder.lstat()
    require(
        stat.S_ISDIR(info.st_mode)
        and (os.name != "posix" or info.st_uid == os.getuid() and not info.st_mode & 0o022),
        "请检查服务配置目录权限。",
    )
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=".config-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            stream.write((data if isinstance(data, str) else json.dumps(data, indent=2)) + "\n")
        os.replace(tmp, folder / name)
    finally:
        Path(tmp).unlink(missing_ok=True)


def settings(name):
    raw = read_private(home() / name)
    if raw is None:
        return {}
    try:
        profile = json.loads(raw)
        require(
            isinstance(profile, dict) and all(isinstance(v, str) for v in profile.values()),
            "配置内容无效，请用向导重新保存。",
        )
        return profile
    except ValueError:
        raise Problem("配置格式无效，请用向导重新保存。") from None


def token(value):
    require(
        isinstance(value, str) and re.fullmatch(r"[!-~]{1,4096}", value), "请检查密钥格式，不能有空格或换行。"
    )
    return value


def ark_key():
    key = os.getenv("ARK_API_KEY", "").strip()
    if not key:
        key = read_private(home() / "ark_api_key")
    if key is None:
        key = read_private(Path.home() / ".config/ark/api_key")
    require(key, "未设置方舟密钥。请运行「配置服务.command」或设置 ARK_API_KEY。")
    return token(key)


def mcp_options(server, prefix=None):
    if prefix is None:
        prefix = "higgsfield." if server == "codex_apps" else ""
    require(
        re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", server)
        and server != "cata_create"
        and re.fullmatch(r"[a-zA-Z0-9_.-]{0,80}", prefix),
        "请填写 Codex 中已授权的 MCP 服务名和工具前缀，不能填写 URL、命令或密钥。",
    )
    return {"server": server, "prefix": prefix}


def higgsfield():
    if "CATA_MCP_SERVER" in os.environ or "CATA_MCP_PREFIX" in os.environ:
        return mcp_options(os.environ.get("CATA_MCP_SERVER", "codex_apps"), os.environ.get("CATA_MCP_PREFIX"))
    data = settings("higgsfield.json")
    require(data.keys() <= {"server", "prefix"}, "MCP 配置含未知字段。")
    return mcp_options(data.get("server", "codex_apps"), data.get("prefix"))


def writer_options(server, tool, field="prompt"):
    mcp_options(server)
    require(
        re.fullmatch(r"[a-zA-Z0-9_.-]{1,120}", tool) and field in ("prompt", "text", "messages"),
        "请配置只接收 prompt、text 或 messages 的文字创作工具。",
    )
    return {"server": server, "tool": tool, "field": field}


def writer():
    route = settings("writer.json")
    require(route.keys() == {"server", "tool", "field"}, "请先在配置向导中指定一个已授权的文字 MCP 工具。")
    return writer_options(**route)


def text_options(base, model, key):
    base = base.rstrip("/")
    try:
        url = urllib.parse.urlsplit(base)
        local = url.hostname in ("localhost", "127.0.0.1", "::1")
        require(
            0 < len(base) < 512
            and base.isascii()
            and not re.search(r"[\\\s\x00-\x1f\x7f?#@]", base)
            and url.hostname
            and (url.port is None or url.port > 0)
            and not url.username
            and not url.password
            and (url.scheme == "https" or url.scheme == "http" and local)
            and re.fullmatch(r"[a-zA-Z0-9_./~-]*", url.path)
            and ".." not in url.path
            and not url.path.endswith("/chat/completions"),
            "请填写 HTTPS API 根地址，例如 https://api.example.org/v1。本机服务可用 HTTP。",
        )
    except ValueError:
        raise Problem("请检查 API 根地址。") from None
    require(re.fullmatch(r"[a-zA-Z0-9_./:@+-]{1,180}", model), "请检查文字模型 ID。")
    return {"base": base, "model": model, "key": "" if not key and local else token(key)}


def text_api():
    # URL, key and model are one unit. Never reuse a key at an environment override URL.
    env = ("CATA_TEXT_BASE_URL", "CATA_TEXT_MODEL", "CATA_TEXT_API_KEY")
    if any(e in os.environ for e in env):
        return text_options(*(os.environ.get(e, "").strip() for e in env))
    data = settings("text.json")
    require(
        data and data.keys() == {"base", "model", "key"},
        "未设置兼容的文字接口。请运行「配置服务.command」配置服务地址和模型。",
    )
    return text_options(**data)


def status():
    """Configuration indicators only, never return tokens, paths or account identifiers."""
    info = {"ark": False, "mcp": False, "text": False, "writer": False}
    for name, reader in (("ark", ark_key), ("mcp", higgsfield), ("text", text_api), ("writer", writer)):
        try:
            value = reader()
            info[name] = True
            if name == "mcp":
                info["mcpServer"] = value["server"]
            if name == "writer":
                info["writerServer"] = value["server"]
            if name == "text":
                info["textHost"] = urllib.parse.urlsplit(value["base"]).netloc
        except Problem:
            pass
    return info
