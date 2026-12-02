# BlockThisSource! ~ How to execute the evaluation tests

Five Python evaluations that measure the extension itself, with no study
participants needed. They replace the small usability test.

| Script | Measures | Proposal outcome | Needs walkthrough steps | Runs today? |
|---|---|---|---|---|
| `Bypass_resistance.py` | Block rate across URL variants; false positives | O1 (functional blocker), security | 1–4 | No |
| `Performance.py` | Browsing slowdown, redirect speed, rule rebuild time | O5 (functionality) | 1–4 | No |
| `Feature_correctness.py` | Schedules, Strict Mode, time tracking, daily limits | O3 (custom controls) | 6, 7 (8 for live tests) | No |
| `Accessibility.py` | WCAG violations on every screen, light and dark | O5 (accessibility) | none | **Yes** |
| `List_coverage.py` | Share of popular category sites the lists cover | O1, RQ2 support | none | **Yes** |

The older `compute_metrics.py` (precision, recall, false-positive rate on your
labeled URL set) is still your main detection-accuracy result, and
`analyze_logs.py` can analyze your own attempt logs if you do the optional
one-person self-study.

## How to Setup the Python Evaluation Scripts

Execute the following commands, below, once

```
cd evaluation
pip install -r requirements.txt
python -m playwright install chromium
```

Always run scripts from inside the `evaluation` folder. The harness uses
Playwright's own Chromium, not your installed Chrome, because recent Chrome
versions refuse to load unpacked extensions from the command line.


## Reporting template

| Evaluation | Headline number |
|---|---|---|
| Detection accuracy | Precision, recall, F1, false-positive rate |
| Bypass resistance | Overall block rate; false-positive rate on controls |
| Performance | Load-time difference (ms, p-value); mean redirect time |
| Feature correctness | Pass rate per feature; tracking error (%) |
| Accessibility | Violations by impact; share of screens with zero |
| List coverage | Coverage of the top 100 sites per category |

