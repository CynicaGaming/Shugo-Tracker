import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import fetch_skills  # noqa: E402

FIXTURE = os.path.join(os.path.dirname(__file__), "fixtures", "shugogg_skill.html")


class FetchSkillsTest(unittest.TestCase):
    def test_skill_page(self):
        with open(FIXTURE, encoding="utf-8") as f:
            e = fetch_skills.parse_skill_page(f.read(), "fighter")
        self.assertEqual((e["name"], e["class"]), ("Exploding Fist", "Brawler"))
        self.assertEqual(len(e["text"]), 40)
        self.assertEqual((e["cd"][0], e["mp"][0]), ("10s", ""))
        self.assertTrue(e["text"][0].startswith("Deals 356-1,069 damage"))
        self.assertTrue(e["text"][39].startswith("Deals 3,272-9,825 damage"))   # range scaled with level
        self.assertIn("\n\n[Rampage]\n", e["text"][0])
        self.assertEqual(len(e["specs"]), 5)
        self.assertEqual(e["specs"][0], [8, "+20% Rage restored"])
        self.assertEqual(e["specs"][4], [16, "Extra damage after 3s"])

    def test_no_damage_table_is_one_level(self):
        page = "<h1>Hold</h1><p>Hold: x</p><p>learned at level 6, 120 MP, Gauntlet</p><p>Block +200.</p>"
        self.assertEqual(fetch_skills.parse_skill_page(page, "fighter"),
                         {"name": "Hold", "class": "Brawler", "text": ["Block +200."], "cd": [""], "mp": ["120"]})

    def test_not_a_skill(self):
        self.assertIsNone(fetch_skills.parse_skill_page("<h1>Skill not found</h1><p>a</p><p>b</p>", "cleric"))

    def test_sitemap(self):
        xml = ("<loc>https://shugo.gg/skills/fighter</loc><loc>https://shugo.gg/skills/fighter/19010000</loc>"
               "<loc>https://shugo.gg/skills/cleric/16010000</loc><loc>https://shugo.gg/skills/fighter/19010000</loc>")
        self.assertEqual(fetch_skills.skill_pages(xml), [("fighter", "19010000"), ("cleric", "16010000")])
        self.assertEqual(fetch_skills.skill_pages(xml, ["cleric"]), [("cleric", "16010000")])


if __name__ == "__main__":
    unittest.main()
