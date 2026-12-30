"""Package a verified local build. No user projects, Git history or dependencies."""
import hashlib
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
OUTPUT = ROOT / "release"
PREFIX = "Cata-Create-Web/"

def write_file(archive, name, data):
    # Fixed metadata keeps checksums stable when re-packaging the same build.
    info = zipfile.ZipInfo(PREFIX + name, date_time=(2026, 12, 30, 0, 0, 0))
    info.create_system = 3
    info.external_attr = 0o100644 << 16
    archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)


def main():
    subprocess.run(["node", "scripts/audit.mjs"], cwd=WEB, check=True)
    dist = WEB / "dist"
    fields = {file.relative_to(dist).as_posix(): file for file in dist.rglob("*") if file.is_file()}
    for name in ("downloads/Cata-Connect.zip", "downloads/Cata-Create-MCP.zip"):
        with zipfile.ZipFile(fields[name]) as bundle:
            code = next(f for f in bundle.namelist() if f.endswith(("/bridge.py", "/cata_create_web.py")))
            if b'ORIGIN = "http://127.0.0.1:4640"' not in bundle.read(code).splitlines():
                raise ValueError("Rebuild with the default local companion origin before packaging.")
    assets = {"site/" + key: file for key, file in fields.items()}
    assets.update({
        "site/editions.json": ROOT / "newsroom/editions.json",
        "start.py": ROOT / "scripts/start.py",
        "README.txt": ROOT / "scripts/QUICKSTART.txt",
        "LICENSE": ROOT / "LICENSE",
        "docs/BRAND.md": ROOT / "studio/docs/BRAND.md",
        "docs/images/brand.png": ROOT / "studio/docs/images/brand.png",
    })
    for variant in ("wordmark-light", "wordmark-dark", "wordmark-black", "wordmark-white", "symbol-dark", "symbol-light", "app"):
        entry = f"public/brand/{variant}.svg"
        assets[entry] = ROOT / "studio" / entry
    OUTPUT.mkdir(exist_ok=True)
    target = OUTPUT / "Cata-Create-Web.zip"
    sums = []
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for name, path in sorted(assets.items()):
            if not path.is_file() or path.resolve() != path:
                raise ValueError(name)
            data = path.read_bytes()
            sums.append(hashlib.sha256(data).hexdigest() + "  " + name + "\n")
            write_file(archive, name, data)
        write_file(archive, "SHA256SUMS", "".join(sums))
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    (OUTPUT / "Cata-Create-Web.zip.sha256").write_text(f"{digest}  {target.name}\n", encoding="ascii")
    print(f"{target.name} · {target.stat().st_size / 1024**2:.1f} MiB")

if __name__ == "__main__":
    main()
