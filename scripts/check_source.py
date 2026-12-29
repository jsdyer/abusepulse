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
FRENCH = 'https://crtc.gc.ca/fra/internet/anti.htm'
REPORT = re.compile(r'/internet/pub/(20\d\d)(03|09)(31|30)\.htm', re.IGNORECASE)


class Reports(HTMLParser):
    def __init__(self, index):
        super().__init__()
        self.index = index
        self.language = '/' + urlsplit(index).path.split('/')[1]
        self.links = {}

    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        url = urlsplit(urljoin(self.index, dict(attrs).get('href') or ''))
        if not url.path.startswith(self.language + '/'):
            return
        match = REPORT.fullmatch(url.path.removeprefix(self.language))
        if (url.scheme == 'https' and url.netloc in {'crtc.gc.ca', 'www.crtc.gc.ca'}
                and not url.query and not url.fragment and match):
            year, month, day = match.groups()
            if (month, day) in {('03', '31'), ('09', '30')}:
                self.links[f'{year}-{month}-{day}'] = url.geturl()


def latest_report(html, index=INDEX):
    parser = Reports(index)
    parser.feed(html)
    if not parser.links:
        raise ValueError('CRTC source index has no recognizable official six-month report')
    end = max(parser.links)
    return end, parser.links[end]


def read_index(index):
    request = Request(index, headers={'User-Agent': 'CoolCode.ca CRTC publication check (+https://coolcode.ca/abusepulse/)'})
    with urlopen(request, timeout=35) as response:
        final = urlsplit(response.geturl())
        if response.status != 200:
            raise ValueError('Expected a complete CRTC publication index')
        if (final.scheme != 'https' or final.netloc not in {'crtc.gc.ca', 'www.crtc.gc.ca'}
                or final.path != urlsplit(index).path):
            raise ValueError('Unexpected CRTC index redirect')
        data = response.read(1_000_001)
        size = response.headers.get('Content-Length')
        if size is not None and int(size) != len(data):
            raise ValueError('Incomplete CRTC publication index')
    if len(data) > 1_000_000:
        raise ValueError('CRTC source index exceeds the expected size')
    return latest_report(data.decode('utf-8'), index)


def check(minimum):
    failures = []
    last_error = None
    for index in (INDEX, FRENCH):
        try:
            end, url = read_index(index)
            if end < minimum:
                raise ValueError('Index predates a previously identified report')
            print('Verified CRTC index ' + index)
            return end, url
        except (OSError, ValueError) as error:
            last_error = error
            failures.append(f'{index}: {error}')
            print(failures[-1])
    # The VPS reports only an allowlisted category from the cause chain.
    # Preserve the final failure without parsing or relaying response text.
    raise RuntimeError('Neither official CRTC index passed. ' + ' | '.join(failures)) from last_error


def main():
    reviewed = json.loads((DATA / 'snapshots.json').read_text(encoding='utf-8'))
    previous = DATA / 'source-status.json'
    minimum = reviewed['periods'][-1]['end']
    if previous.exists():
        minimum = max(minimum, json.loads(previous.read_text(encoding='utf-8'))['period_end'])
    end, url = check(minimum)
    status = {'checked_at': datetime.now(timezone.utc).date().isoformat(), 'period_end': end, 'source': url}
    with NamedTemporaryFile('w', encoding='utf-8', dir=DATA, delete=False) as output:
        output.write(json.dumps(status, indent=2) + '\n')
        temporary = Path(output.name)
    temporary.replace(DATA / 'source-status.json')
    print('Latest CRTC report period ends ' + end)


if __name__ == '__main__':
    main()
