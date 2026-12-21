// A blank value means the snapshot did not publish the measure under this label.
export const measures = {
  submissions: {label: 'All submissions', note: 'Reports received by the Spam Reporting Centre through all intake channels.'},
  onlineForms: {label: 'Online forms', note: 'Approximate number of complaints filed through the detailed online form.'},
  weekly: {label: 'Weekly average', note: 'Weekly average stated by the CRTC for each six-month period.'},
  email: {label: 'Email share', note: 'Share of online-form reports about email. The first two reports leave the channel denominator unclear and are excluded here.', percent: true},
  text: {label: 'Text message share', note: 'Share of online-form reports about text messages. The first two reports leave the channel denominator unclear and are excluded here.', percent: true},
  notices: {label: 'Notices to produce', note: 'CRTC notices requesting information in CASL investigations.'},
  demands: {label: 'Preservation demands', note: 'CRTC demands to preserve information in CASL investigations.'},
};

export function valueFor(row, key) {
  if (key === 'email') return row.channelScopeUnknown ? null : row.channels.Email ?? null;
  if (key === 'text') return row.channelScopeUnknown ? null : row.channels['Text message (SMS)'] ?? row.channels['Text message'] ?? null;
  if (key === 'notices' || key === 'demands') {
    const pattern = key === 'notices' ? /^notices? to produce$/i : /^preservation demands?$/i;
    return Object.entries(row.actions).find(([name]) => pattern.test(name))?.[1] ?? null;
  }
  return row[key] ?? null;
}

export function displayValue(row, key) {
  const value = valueFor(row, key);
  if (value === null) return 'Unlisted';
  if (measures[key]?.percent) return value + '%';
  const over = (key === 'submissions' && row.submissionQualifier === 'over') ||
    (key === 'weekly' && row.weeklyQualifier === 'over');
  const prefix = over ? '>' : key === 'onlineForms' && row.formQualifier !== 'as published' ? '≈' : '';
  return prefix + value.toLocaleString('en-CA');
}

export function difference(period, baseline, key) {
  if (!baseline) return 'This is the first report in the series.';
  const values = [period, baseline].map(row => valueFor(row, key));
  if (values.includes(null)) return 'No comparable figure for one or both periods.';
  if ([period, baseline].some(row => /^[>≈]/.test(displayValue(row, key)))) {
    return 'An estimate or lower bound prevents an exact comparison.';
  }
  const delta = values[0] - values[1];
  if (delta === 0) return 'Same published value';
  const points = measures[key].percent ? ' percentage point' + (Math.abs(delta) === 1 ? '' : 's') : '';
  return Math.abs(delta).toLocaleString('en-CA') + points + (delta > 0 ? ' higher' : ' lower');
}

export function periodLabel(row) {
  const startYear = row.start.slice(0, 4);
  const endYear = row.end.slice(0, 4);
  return row.start.slice(5, 7) === '10' ? `Oct ${startYear} – Mar ${endYear}` : `Apr – Sep ${endYear}`;
}

export function readSelection(hash, periods) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const period = periods.find(row => row.end === params.get('period')) ?? periods.at(-1);
  const compare = periods.find(row => row.end === params.get('compare') && row !== period);
  return {
    period,
    ...(compare && {compare}),
    measure: Object.hasOwn(measures, params.get('measure')) ? params.get('measure') : 'submissions',
  };
}

export function observationsCsv(periods) {
  const rows = [['period_start','period_end','series','measure','value','unit','qualifier','source']];
  for (const row of periods) {
    const add = (series, measure, value, unit, qualifier = 'as published') =>
      rows.push([row.start, row.end, series, measure, value, unit, qualifier, row.source]);
    add('Intake','Submissions',row.submissions,'submissions',row.submissionQualifier);
    add('Intake','Weekly average',row.weekly,'submissions per week',row.weeklyQualifier);
    add('Intake','Online forms',row.onlineForms,'complaints',row.formQualifier ?? 'approximately');
    for (const [label, value] of Object.entries(row.channels)) add(row.channelScopeUnknown ? 'Spam source (denominator unspecified)' : 'Spam source reported via online form',label,value,'percent');
    for (const [label, value] of Object.entries(row.sms)) add('SMS spam type reported via online form',label,value,'percent');
    for (const [label, value] of Object.entries(row.actions)) add('CASL enforcement',label,value,'measures');
    for (const [label, value] of Object.entries(row.reasonShares ?? {}))
      add('Complaint reasons over six months',label,value,'percent','multiple selections allowed');
    row.scamRanks.forEach((label, i) => add('Scam categories reported via online form',label,i + 1,'rank'));
  }
  return rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(',')).join('\r\n') + '\r\n';
}

export const reasons = {
  total: 'All reasons', consent: 'Consent', sender: 'Sender identification',
  marketing: 'Deceptive marketing', software: 'Software and malware', other: 'Other',
};

export function monthlyRows(periods) {
  return periods.flatMap(row => Object.entries(row.monthlyReasons ?? {}).map(([month, counts]) =>
    ({month, counts, source: row.source})));
}

export function monthlyCsv(months) {
  const lines = [['month', ...Object.keys(reasons), 'source']];
  for (const row of months) lines.push([row.month, ...Object.keys(reasons).map(k => row.counts[k]), row.source]);
  return lines.map(line => line.join(',')).join('\r\n') + '\r\n';
}
