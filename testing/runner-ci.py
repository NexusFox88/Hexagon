"""Disposable PostgreSQL and pinned business fixture for native hosted runners."""
import hashlib
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import urlopen

SOURCE = ("https://raw.githubusercontent.com/itsmeavanish/Neo--DevPilot-Agent/"
          "aecb25dd44221dd1df0abdf38ee41ca1ca1864bb/tests/fixture_repo.py")


def download_fixture():
    # Only retry an idempotent read of the pinned, hash-checked fixture.
    for attempt in range(3):
        try:
            with urlopen(SOURCE, timeout=30) as response:
                return response.read()
        except HTTPError as exc:
            exc.close()
            if exc.code not in (502, 503, 504) or attempt == 2:
                raise
            time.sleep(2 ** attempt)


def run(root):
    fixture = download_fixture()
    if hashlib.sha256(fixture).hexdigest() != "4429fce17bf681c6e47ab6bbe49c5d61b6f699ee6d5fe01ece2a812a27355ea3":
        raise ValueError("upstream fixture changed")
    (root / "fixture_repo.py").write_bytes(fixture)
    if os.name == "nt":
        candidates = sorted(Path(os.environ["ProgramFiles"]).glob("PostgreSQL/*/bin/pg_ctl.exe"))
        pg = candidates[-1].parent
        # initdb drops the Administrators group. Grant the hosted worker itself
        # access to only this disposable directory and inherited files.
        account = subprocess.check_output(["whoami"], text=True).strip()
        subprocess.run(["icacls", root, "/grant", account + ":(OI)(CI)F"], check=True,
                       stdout=subprocess.DEVNULL)
    else:
        pg = Path(subprocess.check_output(["pg_config", "--bindir"], text=True).strip())
    db = root / "postgres"
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    password = secrets.token_hex(24)
    secret = root / "init-password"
    secret.write_text(password + "\n")
    subprocess.run([pg / "initdb", "-D", db, "-U", "postgres", "-E", "UTF8", "--locale=C",
                    "-A", "scram-sha-256", "--pwfile", secret], check=True, stdout=subprocess.DEVNULL)
    secret.unlink()
    ctl = [pg / "pg_ctl", "-D", db]
    opts = f"-h 127.0.0.1 -p {port}"
    if os.name != "nt":
        opts += f" -k {root}"
    log = root / "server.log"
    try:
        subprocess.run([*ctl, "-o", opts, "-l", log, "-w", "start"], check=True)
    except subprocess.CalledProcessError:
        if log.is_file():
            print(log.read_text(errors="replace")[-1500:])
        raise
    try:
        env = dict(os.environ, TEST_DATABASE_URL=f"postgresql://postgres:{password}@127.0.0.1:{port}/postgres",
                   HEXAGON_PYTHON=sys.executable, HEXAGON_DEVPILOT_FIXTURE=str(root),
                   HEXAGON_TEST_TS_MODULE=Path("sdk/typescript/dist/index.js").resolve().as_uri())
        subprocess.run(["node", "--import", "tsx", "testing/runner-native.ts"], check=True, env=env, timeout=320)
    finally:
        subprocess.run([*ctl, "-m", "fast", "-w", "stop"], check=True)


if __name__ == "__main__":
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("Use testing/runner-native.ts with an isolated local database.")
    with tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"]) as tmp:
        run(Path(tmp))
