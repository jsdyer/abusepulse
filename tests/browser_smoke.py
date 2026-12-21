"""Exercise the built dashboard at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE_PATH"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.locator("#period").select_option("2026-03-31")
                assert page.locator("#total").inner_text() == "189,908"
                assert "Scams (including phishing)" in page.locator("#sms").inner_text()
                page.locator("#baseline").select_option("2025-03-31")
                assert "lower bound" in page.inner_text("#comparison")
                page.locator("#measure").select_option("email")
                assert "2 percentage points higher" in page.inner_text("#comparison")
                assert page.locator(".secondary a").get_attribute("href").endswith("20250331.htm")
                page.locator("#measure").select_option("demands")
                page.locator("#chart button").filter(has_text="Oct 2023 – Mar 2024").click()
                assert page.locator("#period").input_value() == "2024-03-31"
                assert "Preservation demands" in page.locator("#comparison").inner_text()
                assert "Oct 2023 – Mar 2024" in page.locator("#comparison").inner_text()
                assert page.locator("#source-note").is_visible()
                assert page.locator("#source").get_attribute("href").endswith("20240331.htm")
                page.reload()
                assert page.locator("#period").input_value() == "2024-03-31"
                assert page.locator("#baseline").input_value() == "2025-03-31"
                assert page.locator("#measure").input_value() == "demands"
                with page.expect_download() as download:
                    page.locator("#csv").click()
                assert download.value.suggested_filename.endswith(".csv")
                assert "Scams (including phishing)" in Path(download.value.path()).read_text()
                assert 'Monthly reasons through' in page.inner_text('#calendar-end')
                assert '189,908' in page.inner_text('#reason-scope')
                assert '93%' in page.inner_text('#reason-shares')
                assert page.locator('#reason-dates a[href$="20250930.htm"]').count() == 1
                assert page.locator('#share-source').get_attribute('href').endswith('20260331.htm')
                page.locator("#period").select_option("2020-09-30")
                assert "No breakdown" in page.locator("#sms").inner_text()
                page.locator("#period").select_option("2026-03-31")
                page.locator("#measure").select_option("submissions")
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                page.evaluate("scrollTo(0, 0)")
                assert page.locator("#measure").bounding_box()["y"] < 844
                assert page.locator("#comparison").bounding_box()["y"] < 844
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                page.locator("#to-monthly").click()
                page.locator("#reason").select_option("consent")
                assert "1,223" in page.locator("#peak").inner_text()
                page.locator('#show-peak').click()
                assert page.locator('#calendar button[value="2022-08"]').get_attribute('aria-pressed') == "true"
                page.locator('#calendar button[value="2022-07"]').click()
                page.locator('#calendar button[value="2022-08"]').click()
                page.reload()
                assert "2,596" in page.locator("#month-title").inner_text()
                assert page.locator("#reason").input_value() == "consent"
                assert page.locator("#month-source").get_attribute("href").endswith("20220930.htm")
                page.set_viewport_size({"width": 320, "height": 740})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                with page.expect_download() as monthly:
                    page.locator("#monthly-csv").click()
                assert "2022-08,2596,1223" in Path(monthly.value.path()).read_text()
                assert not errors, errors
                browser.close()
            print("Browser checks passed: project subpath, summary, chart, shared selection, CSV, source and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
