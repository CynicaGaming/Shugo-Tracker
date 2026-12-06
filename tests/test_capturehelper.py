"""Nearby's elevated capture helper and the app's end of it (capturehelper.py), over a real localhost socket."""
import socket
import threading
import time
import unittest

from shugotracker import capturehelper as ch


def wait_for(cond, timeout=5.0):
    end = time.time() + timeout
    while time.time() < end:
        if cond():
            return True
        time.sleep(0.02)
    return False


class FakeCapture:
    """Stands in for capture.GameCapture inside the helper."""
    stopped = None

    def __init__(self, on_bytes, log):
        self.on_bytes, self.log = on_bytes, log

    def start(self):
        self.log("capturing 1 game connection(s)")
        self.on_bytes(("1.2.3.4", 13328, "10.0.0.2", 5000), b"\x01\x02game bytes", False)
        self.on_bytes(("1.2.3.4", 13328, "10.0.0.2", 5000), b"after a gap", True)

    def stop(self):
        FakeCapture.stopped = True


class HelperTests(unittest.TestCase):
    def test_bytes_and_status_come_through_and_closing_stops_the_helper(self):
        got, logs, cleaned, helper = [], [], [], []

        def launch(port, token):                         # instead of the permission prompt: a thread
            t = threading.Thread(target=ch.run_helper, args=(port, token, FakeCapture, lambda: cleaned.append(1)))
            t.start()
            helper.append(t)
            return None
        cap = ch.HelperCapture(lambda flow, data, gap: got.append((flow, data, gap)), logs.append,
                               on_declined=lambda: self.fail("declined"), launch=launch)
        cap.start()
        self.assertTrue(wait_for(lambda: len(got) == 2))
        self.assertEqual(got[0], (("1.2.3.4", 13328, "10.0.0.2", 5000), b"\x01\x02game bytes", False))
        self.assertTrue(got[1][2])
        self.assertEqual(logs, ["capturing 1 game connection(s)"])
        cap.stop()                                       # Nearby off: the helper notices and stops
        helper[0].join(5)
        self.assertFalse(helper[0].is_alive())
        self.assertTrue(FakeCapture.stopped)
        self.assertEqual(cleaned, [1])

    def test_declined_prompt(self):
        declined = []
        cap = ch.HelperCapture(lambda *a: None, lambda m: None, on_declined=lambda: declined.append(1),
                               launch=lambda port, token: "declined")
        cap.start()
        self.assertTrue(wait_for(lambda: declined == [1]))

    def test_a_connection_without_the_token_is_turned_away(self):
        got = []

        def launch(port, token):
            def run():
                with socket.create_connection(("127.0.0.1", port)) as s:       # someone else, wrong token
                    s.sendall(b"x" * len(token))
                    s.recv(1)
                ch.run_helper(port, token, FakeCapture, lambda: None)
            threading.Thread(target=run, daemon=True).start()
            return None
        cap = ch.HelperCapture(lambda flow, data, gap: got.append(data), lambda m: None, lambda: None, launch=launch)
        cap.start()
        self.assertTrue(wait_for(lambda: len(got) == 2))
        cap.stop()

    def test_core_main_runs_the_helper_mode(self):
        from unittest import mock
        from shugotracker import core
        with mock.patch("shugotracker.capturehelper.run_helper", return_value=0) as run:
            self.assertEqual(core.main(["--capture", "5555", "abc"]), 0)
        run.assert_called_once_with(5555, "abc")


if __name__ == "__main__":
    unittest.main()
