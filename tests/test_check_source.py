import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from check_source import latest_report


class SourceCheckTest(unittest.TestCase):
    def test_uses_the_latest_official_half_year_link(self):
        html = '''<a href="pub/20260331.htm">March</a>
                  <a href="/eng/internet/pub/20260930.htm">September</a>
                  <a href="https://example.com/eng/internet/pub/20270331.htm">Other site</a>
                  <a href="/eng/internet/pub/20270330.htm">Invalid period</a>'''
        self.assertEqual(latest_report(html),
                         ('2026-09-30', 'https://crtc.gc.ca/eng/internet/pub/20260930.htm'))

    def test_missing_report_fails_the_check(self):
        with self.assertRaisesRegex(ValueError, 'no recognizable English'):
            latest_report('<p>Service temporarily unavailable</p>')
