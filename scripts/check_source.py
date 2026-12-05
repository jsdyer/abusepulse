#!/usr/bin/env python3
"""Check which six-month CASL enforcement report the CRTC currently lists."""
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

DATA = Path(__file__).resolve().parents[1] / 'web/data'
INDEX = 'https://crtc.gc.ca/eng/internet/anti.htm'
REPORT = re.compile(r'/eng/internet/pub/(20\d\d)(03|09)(31|30)\.htm', re.IGNORECASE)


class Reports(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = {}

    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        url = urlsplit(urljoin(INDEX, dict(attrs).get('href') or ''))
        match = REPORT.fullmatch(url.path)
        if (url.scheme == 'https' and url.netloc in {'crtc.gc.ca', 'www.crtc.gc.ca'}
                and not url.query and not url.fragment and match):
            year, month, day = match.groups()
            if (month, day) in {('03', '31'), ('09', '30')}:
                self.links[f'{year}-{month}-{day}'] = url.geturl()


def latest_report(html):
    parser = Reports()
    parser.feed(html)
    if not parser.links:
        raise ValueError('CRTC source index has no recognizable English six-month report')
    end = max(parser.links)
    return end, parser.links[end]


def main():
    request = Request(INDEX, headers={'User-Agent': 'CoolCode.ca CRTC publication check'})
    with urlopen(request, timeout=35) as response:
        data = response.read(1_000_001)
    if len(data) > 1_000_000:
        raise ValueError('CRTC source index exceeds the expected size')
    end, url = latest_report(data.decode('utf-8'))
    reviewed = json.loads((DATA / 'snapshots.json').read_text(encoding='utf-8'))
    if end < reviewed['periods'][-1]['end']:
        raise ValueError('CRTC source index lists an older report than the reviewed collection')
    status = {'checked_at': datetime.now(timezone.utc).date().isoformat(), 'period_end': end, 'source': url}
    with NamedTemporaryFile('w', encoding='utf-8', dir=DATA, delete=False) as output:
        output.write(json.dumps(status, indent=2) + '\n')
        temporary = Path(output.name)
    temporary.replace(DATA / 'source-status.json')
    print('Latest CRTC report period ends ' + end)


if __name__ == '__main__':
    main()
