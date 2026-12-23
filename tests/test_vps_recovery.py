from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import vps_recovery as vps


class SourceChecks(unittest.TestCase):
    def test_index_omits_text_and_sends_only_confirmed_public_identity(self):
        with patch.object(vps,'check',return_value=('2020-03-31','https://crtc.gc.ca/fra/internet/pub/20200331.htm')):
            self.assertEqual(vps.collect(),dict(period='2020-03-31',host='crtc.gc.ca',language='fra'))
        with patch.object(vps,'check',side_effect=RuntimeError('HTTP 403')):
            with self.assertRaises(RuntimeError):vps.collect()

    def test_only_same_reviewed_report_on_a_later_date(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(vps,'DATA',Path(tmp)):
            path=vps.DATA/'source-status.json'
            path.write_text(json.dumps(dict(period_end='2020-03-31',checked_at='2020-12-01')))
            reviewed=vps.DATA/'snapshots.json'
            reviewed.write_text(json.dumps(dict(periods=[dict(end='2020-03-31')])))
            raw=path.read_bytes()
            now=datetime.now(timezone.utc)
            stamp=now.strftime('%Y-%m-%dT%H:%M:%SZ')
            proof=dict(period='2020-03-31',host='crtc.gc.ca',language='fra')
            for change in (dict(language='en'),dict(host='crtc.gc.ca.example'),dict(period='2020-09-30'),
                           dict(period='2019-09-30'),dict(url='elsewhere')):
                with self.assertRaises(ValueError):vps.apply({**proof,**change},stamp)
            for delta in (-120,5):
                at=(now+timedelta(minutes=delta)).strftime('%Y-%m-%dT%H:%M:%SZ')
                with self.assertRaises(ValueError):vps.apply(proof,at)
            self.assertEqual(path.read_bytes(),raw)
            vps.apply(proof,stamp)
            self.assertEqual(json.loads(path.read_text()),dict(checked_at=stamp[:10],period_end='2020-03-31',
                             source='https://crtc.gc.ca/fra/internet/pub/20200331.htm'))
            with self.assertRaises(ValueError):vps.apply(proof,stamp)

class DispatchTests(unittest.TestCase):
    def test_dispatch_is_bound_to_repository_bot_branch_attempt_and_window(self):
        import base64
        import gzip
        import vps_receipt

        now = datetime.now(timezone.utc)
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)/'event.json'
            env = dict(GITHUB_REPOSITORY='jsdyer/abusepulse', GITHUB_EVENT_NAME='workflow_dispatch',
                       GITHUB_REF='refs/heads/main', GITHUB_RUN_ATTEMPT='1', GITHUB_ACTOR=vps_receipt.ACTOR,
                       GITHUB_TRIGGERING_ACTOR=vps_receipt.ACTOR, GITHUB_EVENT_PATH=str(path))
            for age in (0, 91, -1):
                stamp = (now - timedelta(minutes=age)).strftime('%Y-%m-%dT%H:%M:%SZ')
                record = dict(v=1,repo=env['GITHUB_REPOSITORY'],checked_at=stamp,evidence={'test':1})
                payload = base64.b64encode(gzip.compress(json.dumps(record).encode())).decode()
                path.write_text(json.dumps({'inputs':{'receipt':payload}}))
                if age == 0:
                    self.assertEqual(vps_receipt.receive(env,now), (record['evidence'],stamp))
                else:
                    with self.assertRaises(ValueError):vps_receipt.receive(env,now)
                for key,bad in [('GITHUB_REPOSITORY','jsdyer/other'), ('GITHUB_REF','refs/heads/feature'),
                                ('GITHUB_ACTOR','unknown'), ('GITHUB_TRIGGERING_ACTOR','unknown'),
                                ('GITHUB_RUN_ATTEMPT','2'), ('GITHUB_EVENT_NAME','push')]:
                    with self.assertRaises(ValueError):vps_receipt.receive({**env,key:bad},now)
