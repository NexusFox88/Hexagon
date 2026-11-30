"""Prepare the shared Tool engine without modifying the Harness environment."""
import hashlib
import os
from pathlib import Path
import platform
import shutil
import subprocess
import tarfile
import tempfile
from urllib.request import urlopen

ROOT = Path('/tmp/hexagon-runtime/node')
VERSION = '22.23.4'
ARCHIVES = {
    'x86_64': ('x64', '1805bcd35e6815559bd2eb97db438d3fdb0eb3a5e6a977b7c1badca76337e9ce'),
    'aarch64': ('arm64', '6287aa46b6c375d816e63ae66d024fbbfd70404825aabdfdf898a970871d2f4b'),
}


def archive_target(machine, musl):
    if musl:
        if machine != 'x86_64':
            raise ValueError('tool_runtime_platform_unsupported')
        return 'x64-musl', '38355b952f0392b91703d38a0d9af84eb0ff77d69828ca4bc8cc3bc3af80a720'
    if machine not in ARCHIVES:
        raise ValueError('tool_runtime_platform_unsupported')
    return ARCHIVES[machine]


def compatible(path):
    if not path:
        return False
    try:
        return subprocess.run([str(path), '-e', "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22||(major===22&&minor>=19)?0:1)"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def prepare():
    target = ROOT / 'bin/node'
    if compatible(target):
        return
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    for candidate in ['/tmp/hexagon-pi/node_modules/node/bin/node', shutil.which('node')]:
        if compatible(candidate):
            temporary = target.with_name('node.new')
            temporary.unlink(missing_ok=True)
            temporary.symlink_to(Path(candidate).resolve())
            os.replace(temporary, target)
            return
    arch, expected = archive_target(platform.machine(), bool(list(Path('/lib').glob('ld-musl-*.so.1'))))
    filename = f'node-v{VERSION}-linux-{arch}.tar.xz'
    with tempfile.TemporaryDirectory(dir=ROOT) as directory:
        archive = Path(directory) / filename
        digest = hashlib.sha256()
        with urlopen(f'https://nodejs.org/dist/v{VERSION}/{filename}', timeout=60) as response, archive.open('wb') as out:
            total = 0
            while chunk := response.read(1024 * 1024):
                total += len(chunk)
                if total > 64 * 1024 * 1024:
                    raise ValueError('tool_runtime_download_too_large')
                digest.update(chunk)
                out.write(chunk)
        if digest.hexdigest() != expected:
            raise ValueError('tool_runtime_integrity_failed')
        executable = Path(directory) / 'node'
        with tarfile.open(archive, 'r:xz') as bundle:
            member = bundle.getmember(f'node-v{VERSION}-linux-{arch}/bin/node')
            if not member.isfile() or member.size > 160 * 1024 * 1024:
                raise ValueError('tool_runtime_archive_invalid')
            with bundle.extractfile(member) as source, executable.open('wb') as out:
                shutil.copyfileobj(source, out)
        executable.chmod(0o700)
        if not compatible(executable):
            raise ValueError('tool_runtime_platform_unsupported')
        os.replace(executable, target)


if __name__ == '__main__':
    prepare()
