# Learning resources for BlockThisSource!

A path for someone new to JavaScript and Chrome extensions, matched to the
files you'll write: `shared/storage.js` and everything in `background/`.
Each of those files also starts with a short "LEARN FIRST" list for that file.

## A realistic plan

1. One evening: Step 1 below, plus the javascript.info async/await chapter.
2. Then go straight to `shared/storage.js` (Walkthrough Step 1). It's the
   smallest file, and once it works the popup and dashboard start saving.
3. Continue in walkthrough order, reading each file's reference pages first.

## Step 1: Learn how extensions work

Main site: **developer.chrome.com/docs/extensions**

Do this tutorial first (under an hour). You build a tiny extension, load it
locally, and find its logs, which is the workflow you'll use for this project:

- **Hello World extension**:
  https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world

Then read these short pages (search their titles on developer.chrome.com):

- **Debug extensions**: finding errors in the service worker. You'll use this constantly.
- **Extension service worker basics**: what `service-worker.js` is and why it falls asleep.
- **Message passing**: how the dashboard talks to the service worker
  (the `START_STRICT` and `REQUEST_UNLOCK` messages).

Editor tip: the `chrome-types` npm package gives VS Code autocomplete for
Chrome's APIs, so typing `chrome.storage.` shows the available options.

## Step 2: JavaScript

**javascript.info** (The Modern JavaScript Tutorial) goes deeper than
w3schools on the topics these files depend on. Priority chapters:

| Chapter | Why |
|---|---|
| Objects | The settings data is a nested object |
| Array methods | `filter`, `find`, `some`, `map` appear in every file |
| Promises, async/await | Most important: every `chrome.*` call returns a promise |
| Modules | How files share code with `import` / `export` |
| Date and time | The scheduler and usage tracker |
| Error handling, "try...catch" | Strict Mode rejects changes by throwing an error |

**MDN Web Docs** (developer.mozilla.org) is the reference for looking things
up, e.g. "MDN Array.prototype.filter" or "MDN Date.prototype.getDay".

## Step 3: Reference pages per file

Chrome API reference pages follow this pattern:
`developer.chrome.com/docs/extensions/reference/api/<name>`
(for example `.../reference/api/storage`). Each has short code examples near
the top. Use them together with the hints in `docs/WALKTHROUGH.md`.

| File | Walkthrough step | Chrome API pages | JavaScript topics |
|---|---|---|---|
| `shared/storage.js` | 1 | `storage` | async/await, objects, spread syntax |
| `background/rules.js` | 2–4 | `declarativeNetRequest` | arrays, `fetch()` (MDN) |
| `background/service-worker.js` | 5 | `runtime` (onInstalled, onMessage), `alarms` | event listeners, `switch` |
| `background/scheduler.js` | 6 | none, plain JavaScript | Date, `String.split`, comparisons |
| `background/strict-mode.js` | 7 | `alarms` | comparing objects and arrays |
| `background/usage-tracker.js` | 8 | `tabs`, `windows`, `idle`, `storage` (session) | timestamps, `Date.now()` |

## Step 4: Working examples

**github.com/GoogleChrome/chrome-extensions-samples** has official samples:

- `functional-samples`: complete small extensions, including the tutorial ones.
- `api-samples/declarativeNetRequest`: real blocking and redirect rules, the
  closest match to `rules.js`.

Study them for patterns rather than copying; your rule design is different.

## Step 5: Videos and getting unstuck

- **YouTube:** search "Chrome extension Manifest V3 tutorial" or
  "chrome.storage tutorial". Use videos from 2023 or later. Older ones use
  Manifest V2 (background pages instead of service workers), which current
  Chrome no longer runs.
- **Errors:** copy the exact message from the service worker console
  (chrome://extensions, then "service worker" on the extension card) and
  search it. Stack Overflow's `google-chrome-extension` tag covers most
  beginner errors.

## Checking your work

- After each step, use the "Check it" list in `docs/WALKTHROUGH.md`.
- Once Steps 6 and 7 are done, `evaluation/3_feature_correctness.py schedules strict`
  runs automated tests against your scheduler and Strict Mode code
  (see `evaluation/EVALUATION_GUIDE.md`).
