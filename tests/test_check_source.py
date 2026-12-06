import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from unittest.mock import patch
from check_source import latest_report, check, FRENCH


class SourceCheckTest(unittest.TestCase):
    def test_uses_the_latest_official_half_year_link(self):
        html = '''<a href="pub/20260331.htm">March</a>
                  <a href="/eng/internet/pub/20260930.htm">September</a>
                  <a href="https://example.com/eng/internet/pub/20270331.htm">Other site</a>
                  <a href="/eng/internet/pub/20270330.htm">Invalid period</a>'''
        self.assertEqual(latest_report(html),
                         ('2026-09-30', 'https://crtc.gc.ca/eng/internet/pub/20260930.htm'))

    def test_missing_report_fails_the_check(self):
        with self.assertRaisesRegex(ValueError, 'no recognizable official'):
            latest_report('<p>Service temporarily unavailable</p>')

    def test_french_index_is_an_independent_official_source(self):
        page = '<a href="pub/20260331.htm">Mars</a><a href="/eng/internet/pub/20260930.htm">Other language</a>'
        result = latest_report(page, FRENCH)
        self.assertEqual(result, ('2026-03-31', 'https://crtc.gc.ca/fra/internet/pub/20260331.htm'))
        with patch('check_source.read_index', side_effect=[OSError('403'), result]):
            self.assertEqual(check('2026-03-31'), result)

    def test_do_not_roll_back_a_report_waiting_for_review(self):
        with patch('check_source.read_index', side_effect=[ValueError('missing'), ('2026-03-31', 'old')]):
            with self.assertRaisesRegex(RuntimeError, 'predates'):
                check('2026-09-30')
