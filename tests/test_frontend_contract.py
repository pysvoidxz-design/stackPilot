from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class FrontendContractTests(unittest.TestCase):
    def test_dashboard_declares_chart_and_api_controls(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        for marker in ('id="live-chart"', 'id="period-select"', 'id="refresh-button"', 'id="quotes-body"'):
            with self.subTest(marker=marker):
                self.assertIn(marker, html)

    def test_frontend_uses_backend_and_official_fallback(self):
        script = (ROOT / "app.js").read_text(encoding="utf-8")
        self.assertIn("/api/quotes?days=", script)
        self.assertIn("CotacaoDolarPeriodo", script)
        self.assertIn("REFRESH_INTERVAL_MS = 60_000", script)

    def test_all_backend_contracts_exist(self):
        sources = {
            "Python": ROOT / "backend/python/app.py",
            "C++": ROOT / "backend/cpp/src/main.cpp",
            "Rust": ROOT / "backend/rust/src/main.rs",
        }
        for language, path in sources.items():
            with self.subTest(language=language):
                self.assertTrue(path.is_file())
                self.assertIn("/api/quotes", path.read_text(encoding="utf-8"))
                self.assertIn("/api/health", path.read_text(encoding="utf-8"))

    def test_readme_lists_all_requested_languages(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        for language in ("Python", "C++", "Rust", "JavaScript", "HTML5", "CSS3"):
            with self.subTest(language=language):
                self.assertIn(language, readme)


if __name__ == "__main__":
    unittest.main()
