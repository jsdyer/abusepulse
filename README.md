# AbusePulse

[Open AbusePulse on CoolCode.ca](https://coolcode.ca/abusepulse/)

Explore six-month Canadian Radio-television and Telecommunications Commission (CRTC) snapshots of the Spam Reporting Centre (SRC) and enforcement of Canada’s Anti-Spam Legislation (CASL). The dataset covers April 2018 through March 2026.

<!-- coolcode:guide -->
Choose one of 16 reporting periods to inspect online-form message channels, SMS spam types, ranked scam categories and published enforcement measures. Compare half-years by intake, weekly average, email or text share, notices to produce or preservation demands. See why the latest complaint percentages cover six months while monthly counts end in March 2025. Explore 54 months of complaint reasons in a calendar, inspect a month against the CRTC table and export its series. Download a separate long-form half-year CSV with original category labels, units, qualifiers and official source links. The records panel links to an existing ISED release summary and identifies the missing monthly phishing counts and category definitions for a focused CRTC request.
<!-- /coolcode:guide -->

## Compare two reports

The comparison starts with the preceding report. Choose another half-year under **Compare with** to keep that reference while you explore the bars. Selecting the reference itself restores the previous-report setting. Each figure links to its own CRTC snapshot. The difference subtracts the comparison value from the selected one. For example, [email share in two October–March periods](https://coolcode.ca/abusepulse/#period=2026-03-31&measure=email&compare=2025-03-31) was 60% versus 58%, a gap of two percentage points. Estimates, lower bounds and unavailable figures have no exact difference.

Choose a reason in the monthly calendar and use **Go to peak month** to inspect the first month with the highest count for that reason. The calendar keeps the half-year comparison in the link.

## Sources and interpretation

Each record in [the reviewed dataset](web/data/snapshots.json) links to its originating CRTC snapshot. Period dates are the coverage of the statistics. The review date records when the collection was checked. The entire site builds from the committed snapshot offline.

* Submission totals count reports before validation. A domain, person or incident can appear more than once. Online forms are included in those totals. The dashboard preserves the CRTC’s “over” and “approximately” qualifiers.
* The first four submission thresholds come from the official graphics. The first two reports leave the message-channel denominator unclear, so their published shares appear only in the individual reports and CSV. From April 2019, message-channel and SMS percentages apply to their respective online-form subsets. Rounding can affect totals. The published ranking is ordinal, with no counts or percentages implied.
* The April–September 2025 SMS categories list phishing and scams separately. October 2025–March 2026 combines them. The series preserves those labels and keeps each breakdown in its own period.
* Enforcement figures count the listed regulatory measures. A letter count can include information letters where the CRTC uses a combined label. Missing categories are left unreported. The releases do not connect these actions to particular complaints or domains.
* In two older reports the alternative text for an image disagrees with the accompanying text. The dashboard uses the written narrative and flags the discrepancy for the selected period.
* The completed ATIP record for ISED A-2026-00004 points to a previous release. Only its catalogue summary was reviewed here. Submission-level information and personal data are outside this dataset.

## Monthly reasons

Nine CRTC tables cover October 2020 through March 2025. April–September 2025 has no reasons breakdown. October 2025–March 2026 reports percentages for the whole period. Record those separately under reasonShares, using short labels, and include them in the half-year CSV. Never infer counts from the intake total. The links above the calendar show each report from the last monthly table onward. A person may select several reasons on a form, so summing the five columns gives reason selections. The calendar groups wording variants for consent, sender identification, deceptive marketing, software and malware, and other reasons. It uses counts because the denominator for published percentages varies. Each monthly CSV row includes the report URL. Blank months remain missing.

When a report includes monthly counts, enter each month under `monthlyReasons`, map columns by heading (the order changed in April 2023), and copy the printed total row separately into `publishedReasonTotals`. Tests reconcile every row and column against these totals.

## Maintaining the snapshot

The source check runs monthly on the 11th at 10:29 UTC, or on request through `refresh.yml`. Run `python3 scripts/check_source.py` to check locally. The checker reads the English CRTC index first. If that fails, it checks the [French CRTC index](https://crtc.gc.ca/fra/internet/anti.htm) and keeps the actual French report link when that is the source. Both checks reject reports older than the latest reviewed or previously identified period. If both fail, the workflow reports the failures and leaves the previous check date alone. After independent verification with the same command, run the tests and build, then commit the changed `web/data/source-status.json`. The checker records its reporting period and the check date, and the app links to it if it is newer than the comparison. The figures still receive manual review for changes to definitions, formats and exclusions.

If the automated reader is refused, an independent editorial check can confirm the existing snapshot. Open the official CRTC spam and malware index, follow its current enforcement snapshot, and compare the period and destination URL to both local files. When these agree, record only the UTC check date in `web/data/source-status.json` and identify the index and report in the commit. Keep the earlier workflow failure visible. A changed link, period or inaccessible page needs review before publication.

A second network can independently confirm an unchanged publication period. Pin `scripts/vps_recovery.py` and `scripts/check_source.py` together on the VPS. The collector needs only Python’s standard library and no GitHub credentials. It sends the report’s period end, official host and language. No visitor information or page contents enter the receipt. Incomplete responses cannot confirm an edition. If neither index works, the installed collector can report the last failure category, such as an HTTP 403 or a validation error. Update both pinned scripts before installing the reviewed VPS revision.

[The receiver](.github/workflows/vps-recovery.yml) accepts a first-run watchdog App dispatch on main within 90 minutes. It requires a later UTC date and the exact period already checked and reviewed. The receiver tests and publishes the updated status offline. A different period requires the usual source check and review. A successful independent check leaves the earlier GitHub run result intact.

Start with the [CRTC spam and malware page](https://crtc.gc.ca/eng/internet/anti.htm). For each new six-month release, add a record in chronological order with start and end dates, its official source URL, narrative submission total and qualifier, weekly average and qualifier, and the approximate number of online forms. Copy the official message-channel and SMS percentages, ranked scam categories, and counts of enforcement actions listed in the report. Leave a breakdown empty when absent. Record discrepancies in the period note, review the result, then update the review date and coverage descriptions. Changes to the publication’s methodology should be documented before comparing the affected measures.

## Run locally

Run the following from the repository root:

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000/. To run the browser checks, install the test-only Playwright requirements, install Chromium via Playwright and run `python3 tests/browser_smoke.py`. Set `CHROMIUM_EXECUTABLE_PATH` to use an existing Chromium installation.

The production page processes selections locally and stores their shareable state in the URL fragment or, for calendar links, the query string. The shared CoolCode metrics script can count a page visit. The app sends no filter choices to an API.
