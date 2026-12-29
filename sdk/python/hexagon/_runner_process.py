"""Launch a locally configured task in a bounded OS process tree."""
import ctypes
import hashlib
import os
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path


class WindowsJob:
    """Assign a blocked launcher to a kill-on-close Job before releasing it."""

    def __init__(self, proc):
        from ctypes import wintypes as w
        lib = ctypes.WinDLL("kernel32", use_last_error=True)

        class Limits(ctypes.Structure):
            _fields_ = [
                ("process", ctypes.c_int64), ("job", ctypes.c_int64), ("flags", w.DWORD),
                ("min_ws", ctypes.c_size_t), ("max_ws", ctypes.c_size_t), ("active", w.DWORD),
                ("affinity", ctypes.c_size_t), ("priority", w.DWORD), ("scheduling", w.DWORD),
                ("io", ctypes.c_uint64 * 6), ("memory", ctypes.c_size_t * 4),
            ]

        class Accounting(ctypes.Structure):
            _fields_ = [("times", ctypes.c_int64 * 4), ("faults", w.DWORD), ("total", w.DWORD),
                        ("active", w.DWORD), ("terminated", w.DWORD)]

        def call(name, args, result=w.BOOL):
            func = getattr(lib, name)
            func.argtypes, func.restype = args, result
            return func

        self._stop = call("TerminateJobObject", [w.HANDLE, w.UINT])
        self._close = call("CloseHandle", [w.HANDLE])
        self._query = call("QueryInformationJobObject", [w.HANDLE, w.INT, w.LPVOID, w.DWORD, w.LPVOID])
        self._account = Accounting()
        self.handle = call("CreateJobObjectW", [w.LPVOID, w.LPCWSTR], w.HANDLE)(None, None)
        if not self.handle:
            raise ctypes.WinError(ctypes.get_last_error())
        limits = Limits()
        limits.flags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        configure = call("SetInformationJobObject", [w.HANDLE, w.INT, w.LPVOID, w.DWORD])
        assign = call("AssignProcessToJobObject", [w.HANDLE, w.HANDLE])
        if (not configure(self.handle, 9, ctypes.byref(limits), ctypes.sizeof(limits))
                or not assign(self.handle, int(proc._handle))):
            error = ctypes.get_last_error()
            self.close()
            raise ctypes.WinError(error)

    def stop(self):
        if not self._stop(self.handle, 1):
            raise ctypes.WinError(ctypes.get_last_error())

    def alive(self):
        a = self._account
        if not self._query(self.handle, 1, ctypes.byref(a), ctypes.sizeof(a), None):
            raise ctypes.WinError(ctypes.get_last_error())
        return a.active != 0

    def close(self):
        self._close(self.handle)


class ProcessGroup:
    def __init__(self, proc):
        self.group = proc.pid

    def stop(self):
        try:
            os.killpg(self.group, signal.SIGKILL)
        except ProcessLookupError:
            pass

    def alive(self):
        try:
            os.killpg(self.group, 0)
        except ProcessLookupError:
            return False
        if sys.platform == "linux":
            # Orphaned zombies may wait for init. They can no longer execute.
            for path in Path("/proc").glob("[0-9]*/stat"):
                try:
                    info = path.read_bytes().rsplit(b") ", 1)[1].split()
                    if int(info[2]) == self.group and info[0] != b"Z":
                        return True
                except (FileNotFoundError, ProcessLookupError):
                    continue
            return False
        return True

    def close(self):
        pass


def execute(argv, cwd, timeout, heartbeat, capture=None):
    # Do not inherit SDK, provider, deployment or CI identity variables.
    env = {key: os.environ[key] for key in ("PATH", "SYSTEMROOT", "WINDIR", "TMP", "TEMP",
           "TMPDIR", "LANG", "LC_ALL", "PATHEXT") if key in os.environ}
    env.update(PYTEST_DISABLE_PLUGIN_AUTOLOAD="1", PYTHONDONTWRITEBYTECODE="1")
    started = time.monotonic()
    windows = os.name == "nt"
    gate = ("import subprocess,sys\n"
            "if sys.stdin.buffer.read(1)==b'1':\n"
            " sys.exit(subprocess.call(sys.argv[1:],stdin=subprocess.DEVNULL))\n"
            "sys.exit(125)")
    command = [sys.executable, "-I", "-c", gate, *argv] if windows else argv
    with tempfile.TemporaryFile() as output:
        proc = subprocess.Popen(command, cwd=cwd, env=env, stdout=output, stderr=output,
                                stdin=subprocess.PIPE if windows else subprocess.DEVNULL,
                                start_new_session=not windows)
        group = None
        reason = "exit"
        try:
            group = WindowsJob(proc) if windows else ProcessGroup(proc)
            if windows:
                proc.stdin.write(b"1")
                proc.stdin.close()
            while proc.poll() is None:
                if time.monotonic() - started >= timeout:
                    reason = "timeout"
                    break
                permission = heartbeat()
                if permission != "continue":
                    reason = permission
                    break
                try:
                    proc.wait(timeout=0.25)
                except subprocess.TimeoutExpired:
                    pass
        finally:
            try:
                if not group:
                    proc.kill()
                elif group.alive():
                    group.stop()
                proc.wait(timeout=5)
                deadline = time.monotonic() + 5
                while group and group.alive():
                    if time.monotonic() > deadline:
                        raise RuntimeError("tree_stop_unconfirmed")
                    time.sleep(0.05)
            finally:
                if group:
                    group.close()
        output.seek(0)
        if capture is not None:
            capture(output.read(16384))
            output.seek(0)
        digest = hashlib.sha256()
        for chunk in iter(lambda: output.read(65536), b""):
            digest.update(chunk)
        state = "cancelled" if reason == "cancel" else (
            "succeeded" if reason == "exit" and proc.returncode == 0 else "failed")
        return {"state": state, "reason": reason, "exit_code": proc.returncode, "stopped": True,
                "duration_ms": int(1000 * (time.monotonic() - started)), "output_sha256": digest.hexdigest()}
