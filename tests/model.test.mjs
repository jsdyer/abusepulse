import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {difference, monthlyRows, monthlyCsv, reasons, displayValue, observationsCsv, periodLabel, readSelection, valueFor} from '../web/model.mjs';
const snapshot = JSON.parse(readFileSync(new URL('../web/data/snapshots.json', import.meta.url)));
const {periods} = snapshot;

test('published periods are consecutive and carry traceable counts', () => {
  assert.ok(periods.length >= 16);
  let previous;
  for (const row of periods) {
    assert.match(row.source, /^https:\/\/crtc\.gc\.ca\/eng\/internet\/pub\/\d{8}\.htm$/);
    assert.ok(row.source.endsWith(row.end.replaceAll('-', '') + '.htm'));
    assert.ok(row.end <= snapshot.reviewed && row.end > row.start);
    if (previous) assert.equal(Date.parse(row.start) - Date.parse(previous.end), 86400000);
    previous = row;
    assert.ok(row.submissions > row.onlineForms && row.onlineForms > 0);
    // The first report gives two independently rounded lower bounds.
    if (row.end === '2018-09-30') {
      assert.equal(displayValue(row, 'weekly'), '>5,000');
      assert.equal(displayValue(row, 'submissions'), '>137,000');
    } else {
      assert.ok(Math.abs(row.weekly * 26 - row.submissions) / row.submissions < 0.04);
    }
    for (const shares of [row.channels, row.sms]) {
      if (Object.keys(shares).length) {
        const total = Object.values(shares).reduce((a,b) => a + b, 0);
        assert.ok(total >= 97 && total <= 103, String(total));
      }
    }
  }
});
test('preserves changed SMS categories and imprecision', () => {
  const earlier = periods.find(row => row.end === '2025-09-30');
  const later = periods.find(row => row.end === '2026-03-31');
  assert.equal(earlier.sms.Phishing, 18);
  assert.equal(later.sms.Phishing, undefined);
  assert.equal(later.sms['Scams (including phishing)'], 29);
  assert.equal(displayValue(later,'onlineForms'), '≈4,545');
  assert.equal(displayValue(periods[0], 'submissions'), '>137,000');
  assert.equal(valueFor(periods.find(row => row.end === '2024-03-31'), 'demands'), 1);
  assert.equal(valueFor({actions: {}}, 'demands'), null);
});
test('share links restore the selection and handle unrecognized input', () => {
  assert.equal(readSelection('#period=2024-03-31&measure=notices', periods).period.end, '2024-03-31');
  assert.deepEqual(readSelection('#period=bad&measure=__proto__', periods), {period:periods.at(-1),measure:'submissions'});
  assert.equal(periodLabel(periods[0]), 'Apr – Sep 2018');
});
test('export includes observation units, qualifiers and original categories', () => {
  const csv = observationsCsv(periods);
  assert.match(csv,/"SMS spam type reported via online form","Scams \(including phishing\)","29","percent"/);
  assert.match(csv,/"Intake","Online forms","4545","complaints","approximately"/);
  assert.match(csv,/"CASL enforcement","Warning or Information Letters","11","measures"/);
  assert.match(csv,/"2025-10-01","2026-03-31"/);
});

test('historic channel scope, qualifiers and action spelling survive comparison', () => {
  assert.equal(displayValue(periods[0], 'onlineForms'), '4,000');
  assert.equal(valueFor(periods[1], 'notices'), 57);
  assert.equal(valueFor(periods[1], 'demands'), 1);
  assert.equal(valueFor(periods[1], 'text'), null);
  assert.equal(displayValue(periods[2], 'text'), '42.1%');
  assert.equal(displayValue(periods.find(p => p.end === '2023-09-30'), 'text'), '25%');
  assert.match(observationsCsv(periods), /denominator unspecified/);
});

test('each monthly table reconciles to its published row and column totals', () => {
  for (const row of periods.filter(p => p.monthlyReasons)) {
    const entries = Object.entries(row.monthlyReasons);
    assert.equal(entries.length, 6);
    for (const [month, counts] of entries) {
      assert.match(month, /^20\d\d-(0[1-9]|1[012])$/);
      assert.ok(month >= row.start.slice(0,7) && month <= row.end.slice(0,7));
      assert.ok(Object.values(counts).every(v => Number.isInteger(v) && v >= 0));
      assert.equal(counts.total, Object.keys(reasons).slice(1).reduce((sum,k) => sum + counts[k],0));
    }
    for (const key of Object.keys(reasons)) {
      assert.equal(entries.reduce((sum,[,counts]) => sum + counts[key],0), row.publishedReasonTotals[key]);
    }
  }
  const months = monthlyRows(periods);
  assert.equal(months.filter(m => m.month <= '2025-03').length, 54);
  assert.equal(months.find(m => m.month === '2022-08').counts.consent, 1223);
  assert.equal(months.find(m => m.month === '2023-04').counts.marketing, 215);
  assert.match(monthlyCsv(months), /2025-03,2638,1156,556,581,11,334,https:.*20250331.htm/);
});

test('period percentages stay separate from monthly counts and missing reports', () => {
  const report = periods.find(p => p.end === '2026-03-31');
  assert.deepEqual(Object.values(report.reasonShares), [93,48,46,23,15]);
  assert.equal(periods.find(p => p.end === '2025-09-30').reasonShares, undefined);
  assert.match(observationsCsv([report]), /"No consent","93","percent","multiple selections allowed"/);
  assert.deepEqual(monthlyRows([report]), []);
});

test('a second report is optional, distinct and present in the snapshot', () => {
  const state = '#period=2026-03-31&measure=email&compare=';
  assert.equal(readSelection(state + '2025-03-31', periods).compare.end, '2025-03-31');
  assert.equal(readSelection(state + '2026-03-31', periods).compare, undefined);
  assert.equal(readSelection(state + '2024-08-09', periods).compare, undefined);
});

test('differences preserve the precision and meaning of CRTC figures', () => {
  const get = end => periods.find(p => p.end === end);
  const a = get('2026-03-31'), b = get('2025-09-30');
  assert.equal(difference(a, b, 'submissions'), '37,305 higher');
  assert.equal(difference(a, b, 'email'), '8 percentage points lower');
  assert.equal(difference(get('2019-09-30'), a, 'email'), '18.9 percentage points lower');
  assert.match(difference(a, periods[0], 'email'), /No comparable/);
  assert.match(difference(a, periods[0], 'submissions'), /lower bound/);
  assert.match(difference(a, b, 'onlineForms'), /estimate/);
  assert.match(difference(a, undefined, 'weekly'), /first report/);
});
