"""Cata Create Web offline preview. Run from the extracted release with Python 3.9+."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import urlsplit
import webbrowser

HOST, PORT = "127.0.0.1", 4640
ADDRESS = f"{HOST}:{PORT}"
ROOT = Path(__file__).resolve().parent / "site"
MIME = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml",
    ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
    ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".m4a": "audio/mp4",
    ".zip": "application/zip", ".woff2": "font/woff2", ".sha256": "text/plain",
    ".txt": "text/plain; charset=utf-8",
}

def interval(header, size):
    if not header:
        return 0, size - 1
    match = re.fullmatch(r"bytes=(\d{0,16})-(\d{0,16})", header)
    if match:
        first, last = match.groups()
        if not first and last and int(last):
            return max(0, size - int(last)), size - 1
        if first:
            end = min(size - 1, int(last)) if last else size - 1
            if int(first) <= end:
                return int(first), end
    return None

class Preview(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_asset(True)

    def do_HEAD(self):
        self.send_asset(False)

    def send_asset(self, body):
        if self.headers.get_all("Host") != [ADDRESS]:
            return self.send_error(403)
        route = urlsplit(self.path).path
        if route == "/":
            route = "/index.html"
        if route == "/.netlify/functions/model-news":
            route = "/editions.json"
        if route not in self.server.files:
            return self.send_error(404)
        file = ROOT / route[1:]
        if not file.is_file() or file.resolve() != file or file.suffix not in MIME:
            return self.send_error(404)
        length = file.stat().st_size
        want = self.headers.get("Range")
        part = interval(want, length)
        if not part:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{length}")
            self.end_headers()
            return
        start, end = part
        self.send_response(206 if want else 200)
        if want:
            self.send_header("Content-Range", f"bytes {start}-{end}/{length}")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Type", MIME[file.suffix])
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", self.server.policy)
        self.end_headers()
        if not body:
            return
        try:
            with file.open("rb") as stream:
                stream.seek(start)
                remaining = end - start + 1
                while remaining:
                    data = stream.read(min(65536, remaining))
                    if not data:
                        break
                    self.wfile.write(data)
                    remaining -= len(data)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-open", action="store_true", help="Do not launch the default browser")
    options = parser.parse_args()
    if not (ROOT / "index.html").is_file():
        parser.error("Extract the whole release archive first. 请先完整解压体验包。")
    try:
        server = ThreadingHTTPServer((HOST, PORT), Preview)
    except OSError:
        parser.error("Port 4640 is in use. Close the other preview and restart. 请先关闭占用 4640 的预览。")
    with server:
        manifest = ROOT.parent / "SHA256SUMS"
        server.files = set()
        for line in manifest.read_text(encoding="utf-8").splitlines():
            name = line.partition("  ")[2]
            if name.startswith("site/") and re.fullmatch(r"site/[A-Za-z0-9_./-]+", name) and ".." not in name:
                server.files.add("/" + name[5:])
        headers = (ROOT / "_headers").read_text(encoding="utf-8")
        server.policy = next(s.split(": ", 1)[1] for s in headers.splitlines() if s.strip().startswith("Content-Security-Policy:"))
        url = f"http://{ADDRESS}/"
        print(f"Cata Create Web · {url} · Ctrl+C to stop / 按 Ctrl+C 停止", flush=True)
        if not options.no_open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == "__main__":
    main()
