# BlockThisSource! ~ How to execute the evaluation tests

Five Python evaluations that measure the extension itself, with no study
participants needed. They replace the small usability test.

| Script | Measures | Proposal outcome | Needs walkthrough steps | Runs today? |
|---|---|---|---|---|
| `1_bypass_resistance.py` | Block rate across URL variants; false positives | O1 (functional blocker), security | 1–4 | No |
| `2_performance.py` | Browsing slowdown, redirect speed, rule rebuild time | O5 (functionality) | 1–4 | No |
| `3_feature_correctness.py` | Schedules, Strict Mode, time tracking, daily limits | O3 (custom controls) | 6, 7 (8 for live tests) | No |
| `4_accessibility.py` | WCAG violations on every screen, light and dark | O5 (accessibility) | none | **Yes** |
| `5_list_coverage.py` | Share of popular category sites the lists cover | O1, RQ2 support | none | **Yes** |

The older `compute_metrics.py` (precision, recall, false-positive rate on your
labeled URL set) is still your main detection-accuracy result, and
`analyze_logs.py` can analyze your own attempt logs if you do the optional
one-person self-study.

## How the files are split

- **`common/harness.py` and `common/report.py` are complete.** They launch
  Chromium with the extension loaded, set its settings, wait for its rules,
  call your extension's JavaScript functions from Python, and save CSVs and
  charts. You shouldn't need to edit them.
- **`data/` holds the test cases**: URL variants, performance sites, schedule
  cases, and a games reference list. Add rows freely; more cases make stronger
  results.
- **Each numbered script is set up and wired**, with the measurement core left
  as `TODO`s. Each TODO says what to return and which function to use. They
  mostly need loops, `try`/`except`, `time.perf_counter()`, and pandas
  `groupby`/`mean`. In w3schools' Python tutorial that's Functions, Lists,
  Dictionaries, For Loops, Try Except; in its Pandas tutorial, DataFrames and
  Analyzing Data.

## Setup (once)

```
cd evaluation
pip install -r requirements.txt
python -m playwright install chromium
```

Always run scripts from inside the `evaluation` folder. The harness uses
Playwright's own Chromium, not your installed Chrome, because recent Chrome
versions refuse to load unpacked extensions from the command line.

## Recommended order

1. **`4_accessibility.py`**: one small TODO, runs now. A good first win.
2. **`5_list_coverage.py`**: three short functions, runs now. `is_covered` is
   the same rule you'll need in `compute_metrics.py`, so write it once and reuse it.
3. After walkthrough Steps 1–4: **`1_bypass_resistance.py`**, then **`2_performance.py`**.
4. After Steps 6–7: **`3_feature_correctness.py schedules strict`**.
5. After Step 8: **`3_feature_correctness.py tracking limit`** (takes several minutes; opens a visible browser).

## Notes per script

**1. Bypass resistance.** A failed page load is not a block. If your network
blocks a site, `visit()` should record the error and still check whether the
warning screen appeared. Expect some variants to get through (web archives,
translation proxies, alternate short domains like `redd.it` unless they're in
your list). Those are real findings for the limitations section, not failures
of the evaluation. To test URL shorteners, add a row with a short link you
create yourself that points to a blocked site; DNR checks every step of a
redirect chain, so it should be blocked.

**2. Performance.**
- Part A: report mean and median load time with and without the extension,
  and the Welch t-test p-value.
- Part B: report mean and maximum time to the warning screen.
- Part C: before running it, check the current limit on "unsafe" dynamic rules
  in the declarativeNetRequest docs (redirect rules count as unsafe). If each
  custom site is its own rule, that limit caps custom sites, which conflicts
  with the proposal's "no limit" goal. Putting all custom sites in one rule,
  the same way categories work, avoids it. Part C shows which design holds up.

**3. Feature correctness.** These call your real JavaScript through
`session.call_module(...)`, so a passing test means the extension's own code
is right. The Strict Mode cases follow the design doc (section 6.5); if you
change a rule, update the case list to match.

**4. Accessibility.** State in the report that automated tools catch only part
of accessibility problems, and add a short keyboard-only check you do yourself
(Tab through every screen, confirm everything can be reached and operated).

**5. List coverage.** Record the Tranco list ID and download date for your
methods section. The games reference list is hand-made; extend it and explain
how you chose the sites. `coverage_top_misses_*.csv` lists the most popular
sites your lists miss, which is an easy way to improve the lists before
running the other evaluations.

## Reporting template

| Evaluation | Headline number | Where it comes from |
|---|---|---|
| Detection accuracy | Precision, recall, F1, false-positive rate | `compute_metrics.py` |
| Bypass resistance | Overall block rate; false-positive rate on controls | Script 1 |
| Performance | Load-time difference (ms, p-value); mean redirect time | Script 2 |
| Feature correctness | Pass rate per feature; tracking error (%) | Script 3 |
| Accessibility | Violations by impact; share of screens with zero | Script 4 |
| List coverage | Coverage of the top 100 sites per category | Script 5 |

## Limitations to state

- No human participants: acceptability (RQ1) is argued from the literature
  and design, not measured.
- Results depend on the test sets you built; list how you built each one.
- Performance numbers depend on your machine and network; report both.
- Accessibility automation covers only part of WCAG.
