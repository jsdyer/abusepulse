import { difference, reasons, monthlyRows, monthlyCsv, displayValue, measures, observationsCsv, periodLabel, readSelection, valueFor } from './model.mjs';

const byId = id => document.getElementById(id);
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function breakdown(target, entries, percent = false) {
  const container = byId(target);
  container.replaceChildren();
  if (entries.length === 0) {
    container.append(element('p', 'No breakdown listed in this snapshot.', 'missing'));
    return;
  }
  const list = element('dl', undefined, 'breakdown');
  for (const [label, value] of entries) {
    const row = element('div');
    row.append(element('dt', label), element('dd', percent ? value + '%' : value));
    if (percent) row.style.setProperty('--share', value + '%');
    list.append(row);
  }
  container.append(list);
}

async function showSourceCheck(coveredThrough) {
  try {
    const response = await fetch(new URL('./data/source-status.json', import.meta.url));
    if (!response.ok) return;
    const {checked_at, period_end, source} = await response.json();
    const status = byId('source-check');
    status.textContent = 'CRTC checked ' + checked_at;
    status.hidden = false;
    if (period_end > coveredThrough) {
      const report = new URL(source);
      if (!['https://crtc.gc.ca', 'https://www.crtc.gc.ca'].includes(report.origin)) return;
      const notice = byId('new-report');
      notice.querySelector('a').href = report.href;
      notice.hidden = false;
    }
  } catch {
    // The comparison is usable independently of the latest publisher check.
  }
}

function monthLabel(month) {
  return new Date(month + '-01T00:00:00Z').toLocaleDateString('en-CA', {month:'long', year:'numeric', timeZone:'UTC'});
}

function explainDates(periods, last) {
  const report = periods.findLast(p => p.reasonShares);
  byId('calendar-end').textContent = 'Monthly reasons through ' + monthLabel(last);
  byId('share-period').textContent = periodLabel(report);
  breakdown('reason-shares', Object.entries(report.reasonShares), true);
  byId('share-source').href = report.source;
  byId('share-note').textContent = 'People could choose several reasons, so these percentages can add up to more than 100%.';
  byId('reason-scope').textContent = 'The CRTC kept reporting spam totals. Its last monthly table here ends in ' +
    monthLabel(last) + '. A missing month means we have no count. In ' + periodLabel(report) +
    ' the centre received ' + displayValue(report,'submissions') + ' submissions, including about ' +
    report.onlineForms.toLocaleString('en-CA') + ' detailed online forms. Applying these percentages to all submissions would give misleading counts.';
  for (const p of periods.filter(p => p.end.slice(0,7) >= last)) {
    const li = element('li'), a = element('a',periodLabel(p));
    a.href = p.source;
    li.append(a, ' · ' + (p.monthlyReasons ? 'Monthly counts available' :
      p.reasonShares ? 'Percentages for the whole period only' : 'No reason breakdown in this report'));
    byId('reason-dates').append(li);
  }
}

function saveReport(url) {
  for (const key of ['period', 'measure']) url.searchParams.set(key, byId(key).value);
  const custom = byId('baseline').value;
  if (custom) url.searchParams.set('compare', custom);
  else url.searchParams.delete('compare');
}

function startCalendar(periods) {
  const months = monthlyRows(periods);
  const indexed = new Map(months.map(row => [row.month, row]));
  const params = new URLSearchParams(location.search);
  let selected = indexed.get(params.get('month')) ?? months.at(-1);
  const input = byId('reason');
  for (const [key, label] of Object.entries(reasons)) input.add(new Option(label, key));
  if (Object.hasOwn(reasons, params.get('reason'))) input.value = params.get('reason');
  const first = months[0].month, last = months.at(-1).month;
  explainDates(periods,last);
  byId('monthly-coverage').textContent = months.length + ' months from ' + monthLabel(first) + ' through ' +
    monthLabel(last) + '. A dash marks an unavailable month.';
  byId('monthly-csv').href = URL.createObjectURL(new Blob([monthlyCsv(months)], {type:'text/csv;charset=utf-8'}));

  function inspect(save) {
    for (const button of byId('calendar').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.value === selected.month));
    }
    const detail = byId('month-title').parentElement;
    byId('calendar').querySelector('[aria-pressed="true"]').parentElement.after(detail);
    byId('month-title').textContent = monthLabel(selected.month) + ' · ' + selected.counts.total.toLocaleString('en-CA') + ' reasons';
    breakdown('reason-counts', Object.keys(reasons).slice(1).map(key =>
      [reasons[key], selected.counts[key].toLocaleString('en-CA')]));
    byId('month-source').href = selected.source;
    if (save) {
      const url = new URL(location.href);
      url.searchParams.set('month', selected.month);
      url.searchParams.set('reason', input.value);
      saveReport(url);
      url.hash = 'monthly';
      history.replaceState(null, '', url);
    }
  }

  function draw(save) {
    const key = input.value;
    const peak = months.reduce((a,b) => b.counts[key] > a.counts[key] ? b : a);
    const max = peak.counts[key];
    byId('peak').textContent = 'Highest monthly count for ' + reasons[key].toLowerCase() + ' · ' +
      max.toLocaleString('en-CA') + ' in ' + monthLabel(peak.month) + '.';
    const calendar = byId('calendar');
    byId('show-peak').onclick = () => {
      selected = peak;
      inspect(true);
      const button = calendar.querySelector('[aria-pressed=true]');
      button.focus({preventScroll:true});
      button.scrollIntoView({block:'center'});
    };
    calendar.replaceChildren(byId('month-title').parentElement);
    calendar.parentElement.style.setProperty('--years', Number(last.slice(0,4)) - Number(first.slice(0,4)) + 1);
    for (let year = Number(first.slice(0,4)); year <= Number(last.slice(0,4)); year++) {
      const group = element('div', undefined, 'year');
      group.append(element('strong', year));
      for (let i = 1; i <= 12; i++) {
        const month = year + '-' + String(i).padStart(2,'0');
        const row = indexed.get(month);
        if (!row) {
          group.append(element('span', '–', 'empty-month'));
          continue;
        }
        const button = element('button');
        button.type = 'button';
        button.value = month;
        const value = row.counts[key].toLocaleString('en-CA');
        button.append(element('span', monthLabel(month).slice(0,3)), element('b', value));
        button.setAttribute('aria-label', monthLabel(month) + ', ' + reasons[key] + ', ' + value);
        const fraction = row.counts[key] / Math.max(1,max);
        const lightness = fraction >= .6 ? 67 - 44 * fraction : 98 - 48 * fraction;
        button.style.backgroundColor = 'hsl(254 52% ' + lightness + '%)';
        button.style.color = fraction >= .6 ? 'white' : '#1d1437';
        button.addEventListener('click', () => { selected = row; inspect(true); });
        group.append(button);
      }
      calendar.append(group);
    }
    inspect(save);
  }
  input.addEventListener('change', () => draw(true));
  draw(false);
}

function start(data) {
  const periods = data.periods;
  const periodInput = byId('period');
  const measureInput = byId('measure');
  const baselineInput = byId('baseline');
  for (const period of periods.slice().reverse()) {
    periodInput.add(new Option(periodLabel(period), period.end));
    baselineInput.add(new Option(periodLabel(period), period.end));
  }
  for (const [key, measure] of Object.entries(measures)) measureInput.add(new Option(measure.label, key));
  byId('coverage').textContent = 'Through ' + monthLabel(periods.at(-1).end.slice(0,7));
  byId('reviewed').textContent = periods.length + ' half-year reports · reviewed ' + data.reviewed;
  showSourceCheck(periods.at(-1).end);
  byId('csv').href = URL.createObjectURL(new Blob([observationsCsv(periods)], {type: 'text/csv;charset=utf-8'}));

  function select(period, measure) {
    const compare = periods.find(p => p.end === baselineInput.value && p !== period);
    const params = new URLSearchParams({period: period.end, measure});
    if (compare) params.set('compare', compare.end);
    history.replaceState(null, '', '#' + params);
    render(period, measure, compare);
  }

  function reportFigure(row, measure, label, className) {
    const box = element('div', undefined, className);
    box.append(element('span', label));
    if (row) {
      const report = element('a', periodLabel(row) + ' ↗');
      report.href = row.source;
      report.setAttribute('aria-label', 'CRTC report for ' + periodLabel(row));
      box.append(element('strong', displayValue(row, measure)), report);
    } else {
      box.append(element('strong', '—'), element('small', 'Choose a later report.'));
    }
    return box;
  }

  function render(period, measure, compare) {
    periodInput.value = period.end;
    measureInput.value = measure;
    baselineInput.value = compare?.end ?? '';
    for (const option of baselineInput.options) option.disabled = option.value === period.end;
    const baseline = compare ?? periods[periods.indexOf(period) - 1];
    const measureName = measures[measure].label;
    byId('trend-title').textContent = measureName + ' by period';
    const change = element('div', undefined, 'delta');
    change.append(element('span', 'Reporting period minus comparison'),
      element('strong', difference(period, baseline, measure)));
    byId('comparison').replaceChildren(
      reportFigure(period, measure, measureName, 'primary'),
      reportFigure(baseline, measure, compare ? 'Comparison report' : 'Previous report', 'secondary'),
      change
    );
    byId('total').textContent = displayValue(period, 'submissions');
    byId('weekly').textContent = displayValue(period, 'weekly');
    byId('forms').textContent = displayValue(period, 'onlineForms');
    byId('detail-title').textContent = periodLabel(period);
    byId('source').href = period.source;
    byId('metric-note').textContent = measures[measure].note;
    const chart = byId('chart');
    const focused = chart.contains(document.activeElement);
    chart.replaceChildren();
    const largest = measures[measure].percent ? 100 : Math.max(1, ...periods.map(row => valueFor(row, measure) ?? 0));
    for (const row of periods) {
      const button = element('button', undefined, 'chart-row');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(row.end === period.end));
      if (row === baseline) {
        button.classList.add('reference');
        button.setAttribute('aria-description', 'Comparison report');
      }
      button.append(element('span', periodLabel(row), 'label'));
      const track = element('span', undefined, 'track');
      track.setAttribute('aria-hidden', 'true');
      const bar = element('span', undefined, 'bar');
      bar.style.width = ((valueFor(row, measure) ?? 0) / largest * 100) + '%';
      track.append(bar);
      button.append(track, element('span', displayValue(row, measure), 'count'));
      button.addEventListener('click', () => select(row, measure));
      chart.append(button);
      if (focused && row.end === period.end) button.focus({preventScroll: true});
    }
    byId('channel-note').textContent = period.channelScopeUnknown
      ? 'The CRTC lists these shares without clearly specifying the denominator. The online-form trend excludes this period.'
      : 'Share of spam reported through the online form, by how the message reached the person.';
    breakdown('channels', Object.entries(period.channels), true);
    breakdown('sms', Object.entries(period.sms), true);
    breakdown('actions', Object.entries(period.actions));
    const ranks = byId('ranks');
    ranks.replaceChildren();
    if (period.scamRanks.length) {
      const list = element('ol');
      for (const name of period.scamRanks) list.append(element('li', name));
      ranks.append(list);
    } else {
      ranks.append(element('p', 'No ranked list of scam categories in this snapshot.', 'missing'));
    }
    byId('source-note').hidden = !period.note;
    byId('source-note').textContent = period.note;
  }

  function fromLocation() {
    const state = ['#monthly','#calendar-title'].includes(location.hash) ? location.search.slice(1) : location.hash;
    const {period, measure, compare} = readSelection(state, periods);
    render(period, measure, compare);
  }
  for (const input of [periodInput, measureInput, baselineInput]) {
    input.addEventListener('change', () => select(periods.find(row => row.end === periodInput.value), measureInput.value));
  }
  for (const link of document.querySelectorAll('#to-monthly, a[href="#calendar-title"]')) link.addEventListener('click', () => {
    const url = new URL(location.href);
    saveReport(url);
    history.replaceState(null, '', url);
  });
  window.addEventListener('hashchange', fromLocation);
  fromLocation();
  startCalendar(periods);
  byId('loading').hidden = true;
  byId('explorer').hidden = false;
  if (['#monthly','#calendar-title'].includes(location.hash)) byId(location.hash.slice(1)).scrollIntoView();
}

try {
  const response = await fetch(new URL('./data/snapshots.json', import.meta.url));
  if (!response.ok) throw new Error('Failed to load snapshots.');
  start(await response.json());
} catch {
  byId('coverage').textContent = 'Unavailable';
  byId('loading').textContent = 'The snapshot could not be loaded. Reload this page to try again.';
}
