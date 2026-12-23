"""Confirm the existing CRTC report from the two official publication indexes."""
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
from urllib.parse import urlsplit

from check_source import check

DATA = Path(__file__).resolve().parents[1]/'web/data'


def collect():
    # The collector downloads only the public index. The repository receiver
    # applies its current minimum period and reconstructs the official URL.
    period, url = check('2000-01-01')
    official = urlsplit(url)
    return {'period': period, 'language': official.path.split('/')[1], 'host': official.netloc}


def apply(evidence, checked_at):
    if (not isinstance(evidence, dict) or set(evidence) != {'period', 'host', 'language'}
            or evidence['language'] not in ('eng','fra')
            or evidence['host'] not in ('crtc.gc.ca', 'www.crtc.gc.ca')
            or not isinstance(evidence['period'], str) or not isinstance(checked_at, str)):
        raise ValueError('Unexpected CRTC evidence')
    at = datetime.strptime(checked_at, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
    now = datetime.now(timezone.utc)
    if at.strftime('%Y-%m-%dT%H:%M:%SZ') != checked_at or not now - timedelta(minutes=90) <= at <= now:
        raise ValueError('CRTC check outside the receipt window')
    path = DATA/'source-status.json'
    previous = json.loads(path.read_text())
    reviewed = json.loads((DATA/'snapshots.json').read_text())['periods'][-1]['end']
    period = date.fromisoformat(evidence['period'])
    if (period.isoformat() != evidence['period'] or (period.month, period.day) not in ((3,31),(9,30))
            or period > at.date() or evidence['period'] != previous['period_end'] or reviewed != evidence['period']):
        raise ValueError('CRTC report changed. Review the new period separately.')
    if at.date() <= date.fromisoformat(previous['checked_at']):
        raise ValueError('A same-day or later CRTC check is already saved')
    source = f"https://{evidence['host']}/{evidence['language']}/internet/pub/{period:%Y%m%d}.htm"
    status = dict(checked_at=at.date().isoformat(), period_end=period.isoformat(), source=source)
    path.write_text(json.dumps(status, indent=2) + '\n')
    print('Confirmed the CRTC index for the reviewed period', period)
