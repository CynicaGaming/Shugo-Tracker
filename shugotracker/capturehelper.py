"""
Nearby's capture in its own small process, the only part of Shugo Tracker that runs as administrator.

Windows only lets an administrator read network traffic (capture.py). Instead of the whole app (the window, its
Chromium and everything it shows) running elevated, the core asks Windows to start one more copy of itself as
administrator in capture mode (`shugo-core --capture PORT TOKEN`, Windows shows its permission prompt), and that
copy does nothing but capture and pass the game's bytes back:

  app (normal rights)                                     helper (administrator)
  HelperCapture: listens on 127.0.0.1:PORT      <-- TCP   run_helper: connects, says TOKEN, then sends
                                                          D frames (game bytes) and L frames (status lines)

The helper only ever sends. It reads nothing from the app except the connection closing, which is how it is told
to stop (Nearby off, the app quitting or crashing). The token makes sure the connection is the helper we started.
"""
from __future__ import annotations

import os
import secrets
import socket
import struct
import sys
import threading
from typing import Callable

ACCEPT_TIMEOUT_S = 90          # the permission prompt, then the helper starting up
_HEAD = struct.Struct("<cI")   # kind, payload length
_DATA = struct.Struct("<HB")   # flow key length, gap


def _frame(kind: bytes, payload: bytes) -> bytes:
    return _HEAD.pack(kind, len(payload)) + payload


def data_frame(flow, data: bytes, gap: bool) -> bytes:
    key = "|".join(str(x) for x in flow).encode()
    return _frame(b"D", _DATA.pack(len(key), 1 if gap else 0) + key + bytes(data))


def log_frame(msg: str) -> bytes:
    return _frame(b"L", msg.encode("utf-8", "replace"))


def _recv_exact(sock: socket.socket, n: int) -> bytes | None:
    buf = bytearray()
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            return None
        buf += chunk
    return bytes(buf)


def read_frames(sock: socket.socket, on_bytes: Callable, log: Callable[[str], None]) -> None:
    """The app's side: hand each frame on until the helper goes away."""
    while True:
        head = _recv_exact(sock, _HEAD.size)
        if head is None:
            return
        kind, size = _HEAD.unpack(head)
        if size > 16 * 1024 * 1024:
            raise ValueError("frame too large")
        body = _recv_exact(sock, size)
        if body is None:
            return
        if kind == b"D":
            klen, gap = _DATA.unpack_from(body)
            src, sport, dst, dport = body[_DATA.size:_DATA.size + klen].decode().split("|")
            on_bytes((src, int(sport), dst, int(dport)), body[_DATA.size + klen:], bool(gap))
        elif kind == b"L":
            log(body.decode("utf-8", "replace"))


def _helper_command() -> tuple[str, list[str]]:
    """This program again: shugo-core.exe when built, `python -m shugotracker.core` from source."""
    if getattr(sys, "frozen", False):
        return sys.executable, []
    return sys.executable, ["-m", "shugotracker.core"]


def launch_elevated(port: int, token: str) -> str | None:
    """Start the helper as administrator (Windows asks). None: it started; "declined": you said no; else why not."""
    import ctypes
    import subprocess
    exe, pre = _helper_command()
    args = subprocess.list2cmdline([*pre, "--capture", str(port), token])
    shell32 = ctypes.WinDLL("shell32", use_last_error=True)
    code = int(shell32.ShellExecuteW(None, "runas", exe, args, os.getcwd(), 0))      # 0: SW_HIDE
    if code > 32:
        return None
    if code == 5 or ctypes.get_last_error() == 1223:     # SE_ERR_ACCESSDENIED / ERROR_CANCELLED: the prompt's No
        return "declined"
    return f"ShellExecute {code}"


class HelperCapture:
    """The app's end: the same start() / stop() as capture.GameCapture, with the capture in the elevated helper."""

    def __init__(self, on_bytes: Callable, log: Callable[[str], None], on_declined: Callable[[], None],
                 launch: Callable[[int, str], str | None] = launch_elevated):
        self.on_bytes, self.log, self.on_declined, self.launch = on_bytes, log, on_declined, launch
        self.status = "starting"
        self._stop = threading.Event()
        self._sock: socket.socket | None = None
        self._listener = socket.create_server(("127.0.0.1", 0))
        self._listener.settimeout(ACCEPT_TIMEOUT_S)
        self.port = self._listener.getsockname()[1]
        self._token = secrets.token_hex(16)
        self._thread = threading.Thread(target=self._run, name="capture-helper", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        for s in (self._sock, self._listener):
            if s is None:
                continue
            try:
                s.shutdown(socket.SHUT_RDWR)            # (wakes the reading thread, and tells the helper to stop)
            except OSError:
                pass
            try:
                s.close()
            except OSError:
                pass

    def _run(self) -> None:
        try:
            err = self.launch(self.port, self._token)
        except Exception as e:  # noqa: BLE001
            err = f"{e.__class__.__name__}: {e}"
        if self._stop.is_set():
            return
        if err:
            self._listener.close()
            if err == "declined":
                self.on_declined()
            else:
                self.log(f"capture error: couldn't start the capture helper ({err})")
            return
        try:
            while True:
                sock, _addr = self._listener.accept()
                sock.settimeout(10)
                if secrets.compare_digest(_recv_exact(sock, len(self._token)) or b"", self._token.encode()):
                    break
                sock.close()                            # not ours
            sock.settimeout(None)
        except OSError:
            if not self._stop.is_set():
                self.log("capture error: the capture helper didn't start")
            return
        finally:
            try:
                self._listener.close()
            except OSError:
                pass
        self._sock = sock
        if self._stop.is_set():
            sock.close()
            return
        try:
            read_frames(sock, self.on_bytes, self.log)
        except (OSError, ValueError) as e:
            if not self._stop.is_set():
                self.log(f"capture error: {e}")
            return
        if not self._stop.is_set():
            self.log("capture error: the capture helper stopped")


def run_helper(port: int, token: str, capture_factory=None, cleanup=None) -> int:
    """The elevated side (`shugo-core --capture PORT TOKEN`): capture, send, stop when the app hangs up."""
    sock = socket.create_connection(("127.0.0.1", port), timeout=10)
    sock.settimeout(None)
    lock = threading.Lock()
    gone = threading.Event()

    def send(frame: bytes) -> None:
        if gone.is_set():
            return
        try:
            with lock:
                sock.sendall(frame)
        except OSError:
            gone.set()

    send(token.encode())
    if capture_factory is None:
        from .capture import GameCapture, remove_firewall_rule
        capture_factory = GameCapture
        cleanup = cleanup or (lambda: remove_firewall_rule(lambda m: None))
    cap = capture_factory(lambda flow, data, gap: send(data_frame(flow, data, gap)), log=lambda m: send(log_frame(m)))
    cap.start()
    try:
        while not gone.is_set() and sock.recv(1):       # the app never sends: this returns when it hangs up
            pass
    except OSError:
        pass
    finally:
        cap.stop()
        if cleanup:
            cleanup()
        try:
            sock.close()
        except OSError:
            pass
    return 0
