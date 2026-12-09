from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class PlatformReadinessTests(unittest.TestCase):
    def test_pwa_shell_and_brand_assets_exist(self):
        self.assertTrue((ROOT / "manifest.webmanifest").is_file())
        self.assertTrue((ROOT / "sw.js").is_file())
        self.assertTrue((ROOT / "assets/logo.svg").is_file())

    def test_html_references_responsive_pwa_resources(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        for expected in ('name="viewport"', 'rel="manifest"', 'assets/logo.svg', 'id="live-chart"'):
            with self.subTest(expected=expected):
                self.assertIn(expected, html)

    def test_frontend_has_mobile_pointer_and_offline_fallback(self):
        script = (ROOT / "app.js").read_text(encoding="utf-8")
        for expected in ("pointermove", "localStorage", "REFRESH_INTERVAL = 60_000", "serviceWorker.register"):
            with self.subTest(expected=expected):
                self.assertIn(expected, script)

    def test_native_launchers_cover_windows_and_unix(self):
        self.assertTrue((ROOT / "scripts/start-windows.ps1").is_file())
        self.assertTrue((ROOT / "scripts/start-unix.sh").is_file())


if __name__ == "__main__":
    unittest.main()
