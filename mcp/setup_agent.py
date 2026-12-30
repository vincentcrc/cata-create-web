#!/usr/bin/env python3
"""Register the stdio tool using the selected client's own command. Run only by the computer owner."""

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

NAME = "cata_create_web"
ENTRY = Path(__file__).resolve().with_name("cata_create_web.py")


def command():
    return [sys.executable, "-I", "-B", str(ENTRY)]


def main():
    parser = argparse.ArgumentParser(
        description="Cata Create MCP · install in one local client or print JSON."
    )
    parser.add_argument("client", choices=("codex", "claude", "json"))
    args = parser.parse_args()
    if not ENTRY.is_file() or sys.version_info < (3, 9):
        parser.error("Extract the whole folder and use Python 3.9+.")
    if args.client == "json":
        print(
            json.dumps(
                {"mcpServers": {NAME: {"command": command()[0], "args": command()[1:]}}},
                indent=2,
                ensure_ascii=False,
            )
        )
        return
    exe = shutil.which(args.client)
    if not exe:
        parser.error("The client CLI was not found. Use the json option to configure your client manually.")
    subprocess_env = dict(os.environ)
    # Detect an existing registration without printing client configs or credentials.
    old = subprocess.run([exe, "mcp", "get", NAME], capture_output=True, env=subprocess_env, check=False)
    if old.returncode == 0:
        if os.fsencode(ENTRY) in old.stdout:
            print("Cata Create MCP is already registered. Start a new client session.")
            return
        parser.error(
            "Another Cata Create web server is registered. Review it in your client before changing it."
        )
    flags = ["--scope", "user", "--transport", "stdio"] if args.client == "claude" else []
    result = subprocess.run(
        [exe, "mcp", "add", *flags, NAME, "--", *command()], env=subprocess_env, check=False
    )
    if result.returncode:
        raise SystemExit(result.returncode)
    print(
        "Registered Cata Create Web. Keep this folder in place. Reopen the client and call start_pairing."
    )


if __name__ == "__main__":
    main()
