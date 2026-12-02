# BlockThisSource!

A Chrome (Manifest V3) extension that blocks distracting and harmful websites
by category, with schedules, daily limits, Strict Mode, and a warning screen
that logs every attempt for evaluation.

## What's done and what's yours

| Part | Status |
|---|---|
| Toolbar popup (`pages/popup.*`) | Finished |
| Dashboard window (`pages/dashboard.*`) | Finished |
| Warning screen (`pages/blocked.*`) | Finished |
| Shared UI helpers and theme (`pages/ui.js`, `pages/theme.css`) | Finished |
| Storage (`shared/storage.js`) | Stubbed: Step 1 |
| Blocking rules (`background/rules.js`) | Stubbed: Steps 2–4 |
| Service worker wiring (`background/service-worker.js`) | Stubbed: Step 5 |
| Scheduler (`background/scheduler.js`) | Stubbed: Step 6 |
| Strict Mode (`background/strict-mode.js`) | Stubbed: Step 7 |
| Time tracking (`background/usage-tracker.js`) | Stubbed: Step 8 |
| Evaluation harness (`evaluation/common/`) | Finished |
| Evaluation scripts (`evaluation/1_…` to `5_…`) | Set up; measurement TODOs |

## Where to start

| Document | Use it for |
|---|---|
| `docs/LEARNING_RESOURCES.md` | **Read first.** Tutorials and reference pages, matched to each file |
| `docs/WALKTHROUGH.md` | Step-by-step instructions for the background code and `storage.js` |
| `evaluation/EVALUATION_GUIDE.md` | Running and finishing the five Python evaluations |

Each file you'll write also starts with a short "LEARN FIRST" list.

## Load it

1. `chrome://extensions` → turn on Developer mode.
2. Load unpacked → choose this folder.
3. Click the toolbar icon for the popup; "Open dashboard" opens the full
   settings window.

Until Step 1 is done, the UI displays but doesn't save.

## Proposal features → files

| Proposal feature | Where |
|---|---|
| Block a set list of sources, no subscription or cap | `background/rules.js`, `lists/`, Blocked sites page |
| Category-based blocking | `lists/*.json`, popup switches, Categories page |
| Warning / notification system | `pages/blocked.*`, Warning screen page, `chrome.notifications` |
| Block scheduling | `background/scheduler.js`, Schedules page |
| Daily time limits | `background/usage-tracker.js`, Daily limits page |
| Strict Mode | `background/strict-mode.js`, Strict Mode page |
| Measurable reduction in access attempts | `logAttempt` on the warning page, Overview page, CSV export |
| Detection accuracy | `evaluation/compute_metrics.py`, `evaluation/5_list_coverage.py` |
| Functionality, accessibility, security evaluation | `evaluation/1_…` to `5_…` (automated, no participants) |

## How the pieces talk

```
popup / dashboard ──saveSettings()──▶ chrome.storage ──onChanged──▶ service worker
                                                                        │
                                                            rebuildAllRules()
                                                                        ▼
user opens a blocked site ──▶ declarativeNetRequest ──redirect──▶ blocked.html
                                                                        │
                                                                 logAttempt()
                                                                        ▼
                                        Overview page / CSV export ──▶ Python
```

## Known limitations (for your report)

- The extension can be disabled or removed from `chrome://extensions`.
- It runs in Incognito only if the user allows it.
- It covers only the browser it's installed in.
- Time tracking is an estimate based on tab focus and idle state.
- `lists/adult.json` is empty on purpose: import a maintained list (e.g. from
  the StevenBlack/hosts project) with a short Python script and cite it.
