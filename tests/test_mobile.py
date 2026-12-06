"""The Android app's core (mobile.py): the page's requests, and the APK updater (GitHub faked, no network)."""
import hashlib
import json
import os
import tempfile
import threading
import time
import unittest
from unittest import mock

from shugotracker import mobile


class FakeJs:
    def __init__(self):
        self.lines, self.installed = [], []

    def post(self, line):
        self.lines.append(json.loads(line))

    def install(self, path):
        self.installed.append(path)


class Resp:
    def __init__(self, status=200, body=None, text="", chunks=()):
        self.status_code, self._body, self.text, self._chunks = status, body, text, chunks
        self.headers = {"content-length": str(sum(len(c) for c in chunks))}

    def json(self):
        return self._body

    def raise_for_status(self):
        pass

    def iter_content(self, _n):
        return iter(self._chunks)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


APK = b"apk bytes " * 1000


def release(version="99.0.0", sha=None, apk=True):
    assets = []
    if apk:
        name = f"Shugo-Tracker-{version}-Android.apk"
        assets = [{"name": name, "browser_download_url": "https://x/apk", "size": len(APK)},
                  {"name": name + ".sha256", "browser_download_url": "https://x/sha"}]
    return {"tag_name": f"v{version}", "body": "- Fixed: a thing\n- Added [a link](https://x)\n**Full Changelog**: x",
            "assets": assets}, (sha or hashlib.sha256(APK).hexdigest()) + "  file.apk\n"


def fake_get(rel, sha):
    def get(url, **_kw):
        if "releases/latest" in url:
            return Resp(body=rel)
        if url.endswith("/sha"):
            return Resp(text=sha)
        return Resp(chunks=[APK[:4000], APK[4000:]])
    return get


class HelperTests(unittest.TestCase):
    def test_versions_notes_and_asset_choice(self):
        self.assertTrue(mobile.newer("2.12.6", "2.12.5"))
        self.assertTrue(mobile.newer("v3.0", "2.99.99"))
        self.assertFalse(mobile.newer("2.12.5", "2.12.5"))
        self.assertFalse(mobile.newer("junk", "1.0.0"))
        self.assertEqual(mobile.bullets(release()[0]["body"]), ["Fixed: a thing", "Added a link"])
        self.assertEqual(mobile._apk({"assets": [{"name": "ShugoTracker.apk"}]})["name"], "ShugoTracker.apk")
        self.assertIsNone(mobile._apk({"assets": [{"name": "Shugo-Tracker-1.0.0-Windows.exe"}]}))


class UpdaterTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.events, self.js = [], FakeJs()
        self.u = mobile.Updater(self.tmp.name, self.events.append, self.js)
        self.u.dev = False
        patch = mock.patch.object(mobile, "__version__", "2.0.0")          # (a source checkout is 0.0.0-dev)
        patch.start()
        self.addCleanup(patch.stop)

    def tearDown(self):
        self.tmp.cleanup()

    def run_with(self, rel, sha, *actions):
        with mock.patch("requests.get", fake_get(rel, sha)):
            for a in actions:
                self.u.handle({"id": 1, "params": {"action": a}}, lambda m: None)
        return self.u.state

    def test_check_download_and_install(self):
        rel, sha = release()
        st = self.run_with(rel, sha, "check")
        self.assertEqual((st["state"], st["latest"]), ("available", "99.0.0"))
        st = self.run_with(rel, sha, "download")
        self.assertEqual(st["state"], "ready")
        self.assertTrue(os.path.exists(self.u.apk))
        self.run_with(rel, sha, "restart")
        self.assertEqual(self.js.installed, [self.u.apk])

    def test_checksum_mismatch_never_leaves_an_apk(self):
        rel, sha = release(sha="0" * 64)
        st = self.run_with(rel, sha, "check", "download")
        self.assertEqual((st["state"], st["error"]), ("error", "checksum mismatch"))
        self.assertFalse(os.path.exists(self.u.apk))
        self.run_with(rel, sha, "restart")
        self.assertEqual(self.js.installed, [])

    def test_no_apk_yet_is_up_to_date_and_older_is_up_to_date(self):
        self.assertEqual(self.run_with(release(apk=False)[0], "", "check")["state"], "uptodate")
        self.assertEqual(self.run_with(*release(version="0.0.1"), "check")["state"], "uptodate")

    def test_github_error(self):
        with mock.patch("requests.get", lambda *a, **k: Resp(status=403)):
            self.u.check()
        self.assertEqual((self.u.state["state"], self.u.state["error"]), ("error", "GitHub 403"))


class PageTests(unittest.TestCase):
    def test_requests_from_the_page_are_answered(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as root, mock.patch.object(mobile.Updater, "start", lambda self, s: None):
            js = FakeJs()
            mobile.start(root, js)
            try:
                mobile.send("not json")                                      # ignored
                mobile.send(json.dumps({"id": 1, "method": "config.set", "params": {"key": "clock", "value": "LT"}}))
                mobile.send(json.dumps({"id": 2, "method": "init", "params": {}}))
                mobile.send(json.dumps({"id": 3, "method": "app.update", "params": {"action": "status"}}))
                end = time.time() + 10
                while time.time() < end and len({m.get("id") for m in js.lines} & {1, 2, 3}) < 3:
                    time.sleep(0.05)
                by_id = {m["id"]: m for m in js.lines if "id" in m}
                self.assertTrue(by_id[1]["result"])
                init = by_id[2]["result"]
                self.assertEqual(init["config"]["clock"], "LT")
                self.assertFalse(init["config"]["nearby_enabled"], "no Nearby on a phone")
                self.assertIn("state", by_id[3]["result"])
                js2 = FakeJs()
                mobile.start(root, js2)                                      # page reload: same core, new page
                mobile.send(json.dumps({"id": 4, "method": "servers", "params": {}}))
                end = time.time() + 10
                while time.time() < end and not js2.lines:
                    time.sleep(0.05)
                self.assertEqual(js2.lines[-1]["id"], 4)
            finally:
                mobile._core.close()
                mobile._core = None
                mobile._pool.shutdown(wait=False)


if __name__ == "__main__":
    unittest.main()
