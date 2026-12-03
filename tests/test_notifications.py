"""The notifications log: newest first, once per key, read / remove / clear, kept between starts."""
import os
import tempfile
import unittest

from shugotracker.notifications import KEEP, Notifications


class NotificationsTests(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.path = os.path.join(self.dir, "notifications.json")
        self.events = []
        self.n = Notifications(self.path, lambda e, d: self.events.append((e, d)))

    def test_newest_first_unread_count_and_once_per_key(self):
        self.n.add("patch", "New Patch Note", "Update 1.2", {"board": "update_en", "id": "a1"}, key="update_en:a1")
        self.n.add("enemy", "Enemy Nearby", "Kraeg")
        self.assertIsNone(self.n.add("patch", "New Patch Note", "Update 1.2", key="update_en:a1"))
        self.assertIsNone(self.n.add("bogus", "x"))
        st = self.n.state()
        self.assertEqual([i["kind"] for i in st["items"]], ["enemy", "patch"])
        self.assertEqual(st["unread"], 2)
        self.assertEqual(self.events[-1], ("notifications", st))

    def test_read_remove_clear_and_kept_between_starts(self):
        a = self.n.add("update", "Update Available", "v2.11.0", key="update:2.11.0")
        self.n.add("news", "New Announcement", "Maintenance")
        self.assertEqual(self.n.read_all()["unread"], 0)
        self.assertEqual(len(self.n.remove(a["id"])["items"]), 1)
        again = Notifications(self.path, lambda e, d: None)
        self.assertEqual([i["title"] for i in again.state()["items"]], ["New Announcement"])
        self.assertEqual(self.n.clear()["items"], [])

    def test_keeps_the_last_hundred(self):
        for i in range(KEEP + 20):
            self.n.add("enemy", f"Enemy {i}")
        items = self.n.state()["items"]
        self.assertEqual((len(items), items[0]["title"]), (KEEP, f"Enemy {KEEP + 19}"))


if __name__ == "__main__":
    unittest.main()
