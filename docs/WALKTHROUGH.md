# BlockThisSource! build walkthrough

The interface (popup, dashboard window, warning screen) is finished. What's
left is the engine: storage, blocking rules, schedules, time tracking, and
Strict Mode. This guide walks through each one in the order you should build
them. Each step says what the code must do, which Chrome APIs to use, what to
watch out for, and how to check it works. Writing the code is yours.

Keep the official references open while you work:
`developer.chrome.com/docs/extensions/reference/api/` followed by
`declarativeNetRequest`, `storage`, `alarms`, `tabs`, `windows`, `idle`,
`notifications`.

---

## Step 0. Load and debug

1. `chrome://extensions` → Developer mode → Load unpacked → pick the folder.
2. After every code change, click the reload icon on the extension card.
3. Background errors: click **service worker** on the card to open its console.
4. Popup errors: right-click the popup → Inspect.
5. Dashboard and warning page: normal DevTools (F12).

Right now the UI opens and looks complete, but nothing saves and nothing is
blocked. That's expected. Each step below brings a piece to life.

---

## Step 1. Storage (`shared/storage.js`)

Build this first. Every screen depends on it, and once it works the popup and
dashboard start saving for real.

**What to do**

- `getSettings()`: `chrome.storage.local.get(STORAGE_KEYS.SETTINGS)`. The
  result is an object keyed by name, so read `result[STORAGE_KEYS.SETTINGS]`.
  If it's missing, return a copy of `DEFAULT_SETTINGS`.
- Merge saved values over defaults. A plain `{ ...defaults, ...saved }` only
  merges the top level, so a saved `strictMode` object would replace the whole
  default `strictMode` object. Merge the nested objects (`categories`,
  `strictMode`, `warning`) one level deeper.
- `saveSettings(next)`: load the current settings, ask `isChangeAllowed(old, next)`
  (Step 7), throw an `Error` with a readable message if it's not allowed,
  otherwise `chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next })`.
  Until Step 7 is done, `isChangeAllowed` returns `true`, so saves go through.
- `logAttempt(record)`: read the attempts array (or `[]`), push the record, save.
- `addUsageSeconds(domain, seconds)` and `getUsageToday()`: use a date key
  like `"2026-10-01"` built from **local** time. `toISOString()` gives UTC, which
  rolls over at 8 PM in Georgia during daylight time.

**Watch out**

- `storage.js` importing from `background/strict-mode.js`, which imports
  `storage.js`, is a circular import. ES modules allow it as long as neither
  file *calls* the other's functions at load time, only inside functions.
- `chrome.storage.local` holds about 10 MB. Attempts are tiny, but if you log
  a lot during testing, consider `"unlimitedStorage"` in the manifest.

**Check it**

- Toggle a category in the popup, close it, reopen it. The switch should stay on.
- In the service worker console: `await chrome.storage.local.get(null)` shows
  everything saved.

---

## Step 2. Milestone 1: one hardcoded rule (`background/rules.js`)

Before anything clever, prove that redirecting works.

**What to do**

In `rebuildAllRules()`, temporarily ignore settings and register a single
dynamic rule that sends `reddit.com` to the warning page. A rule has four parts:

| Part | Meaning |
|---|---|
| `id` | A unique integer (use `RULE_ID_RANGES.CATEGORY`) |
| `priority` | `1` is fine for now |
| `action` | `type: "redirect"`, with `redirect.extensionPath` pointing to `/pages/blocked.html?...` |
| `condition` | `requestDomains: [...]` and `resourceTypes: ["main_frame"]` |

Register it with `chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules })`.
Call `rebuildAllRules()` from `onInstalled` in the service worker.

**Watch out**

- `requestDomains` matches subdomains too: `reddit.com` also covers
  `old.reddit.com`. You don't need a separate `www.` entry.
- `main_frame` means full page loads only. Without it, you'd also block
  images and scripts that other sites load from those domains.
- The redirect only works because `blocked.html` is listed in
  `web_accessible_resources` in the manifest. Don't remove that.

**Check it**

Reload the extension, visit `reddit.com`. You should land on the warning
screen with the countdown ring. `chrome.declarativeNetRequest.getDynamicRules()`
in the worker console lists your rule.

---

## Step 3. Redirect contract

The warning page already reads these query parameters. Your rules must send
them, or the page falls back to generic wording.

| Param | Values | Example |
|---|---|---|
| `c` | category key, or `custom` | `c=gambling` |
| `d` | domain (custom sites and limits) | `d=reddit.com` |
| `r` | `always`, `schedule`, or `limit` | `r=schedule` |
| `until` | timestamp in ms when the block ends (optional) | `until=1790000000000` |

So a scheduled social-media block redirects to something like
`/pages/blocked.html?c=social&r=schedule&until=...`.

Since `until` changes, rebuild the rules whenever a schedule starts or ends
(Step 5 does this every minute).

---

## Step 4. The full rule builder (`background/rules.js`)

Now replace the hardcoded rule with rules built from settings.

**Algorithm for `rebuildAllRules()`**

1. Load settings, today's usage, and the current time.
2. Work out the set of **active targets** (categories and domains that should
   be blocked right now):
   - A target that's enabled and appears in **no** schedule is always active
     (`r=always`).
   - A target that appears in a schedule is active only while
     `isTargetScheduledNow()` is true (`r=schedule`, `until` = that window's end).
   - A target over its daily limit is active until midnight (`r=limit`).
     For category limits, add up usage for every domain in that category's list.
3. For each active category: `loadCategoryList(cat)` → `buildCategoryRule(...)`.
   One rule per category, with all its domains in `requestDomains`.
4. For each active custom domain or limited domain: `buildCustomSiteRule(...)`.
   Use the ID ranges in `RULE_ID_RANGES` so IDs never collide.
5. Fetch the existing rules, then in **one** `updateDynamicRules` call remove
   all their IDs and add the new list. Rebuilding everything is simpler and
   safer than editing individual rules.

**Watch out**

- A domain can be both in a category and custom. Two rules matching the same
  page is fine; the higher `priority` wins, which decides which reason the
  warning page shows. Give custom and limit rules a higher priority than
  category rules so the message is more specific.
- Check Chrome's current limit on dynamic rules in the declarativeNetRequest
  reference. One rule per category keeps you far below it.

**Check it**

- Turn Gambling on in the popup, visit `draftkings.com` → warning page says
  "Gambling is blocked".
- Turn it off → the site loads.
- Add `reddit.com` under Blocked sites → warning page names reddit.com.

---

## Step 5. Service worker wiring (`background/service-worker.js`)

**What to do**

- `onInstalled`: save defaults if nothing is saved, create alarms, rebuild rules.
- Alarms:
  - `SCHEDULE_CHECK`: `chrome.alarms.create(name, { periodInMinutes: 1 })`.
    On each tick, call `evaluateSchedules()` and rebuild if it returns `true`.
  - `DAILY_RESET`: `when` = the next local midnight as a timestamp,
    `periodInMinutes: 1440`. Build that timestamp with a `Date` set to
    tomorrow at `00:00:00`.
- `storage.onChanged`: if `changes[STORAGE_KEYS.SETTINGS]` exists and the
  area is `"local"`, rebuild rules. This is what makes the popup and
  dashboard "just work": they only save settings, and the worker reacts.
- `onMessage`: the dashboard sends two messages and expects a reply.

| Message | Do | Reply |
|---|---|---|
| `{ type: "START_STRICT", minutes }` | `startStrictMode(minutes)` | `{ ok: true }` |
| `{ type: "REQUEST_UNLOCK" }` | create `STRICT_UNLOCK` alarm at now + `unlockDelayMinutes` | `{ ok: true }` |

**Watch out**

- Chrome stops idle service workers after about 30 seconds. Register every
  listener at the **top level** of the file (as the skeleton does), never
  inside an `await` or callback, or Chrome won't wake the worker for events.
- When replying asynchronously in `onMessage`, return `true` from the
  listener, then call `sendResponse` later.

**Check it**

- Close all Chrome windows, reopen. Blocking still works.
- In Strict Mode page, clicking Start no longer shows the "didn't start" toast.

---

## Step 6. Scheduler (`background/scheduler.js`)

**`isWithinWindow(schedule, now)`**

1. Convert `"HH:MM"` strings and the current time to minutes since midnight.
2. If `start < end` (normal window, e.g. 09:00–17:00): inside when
   `start <= now < end`, and today's weekday is in `days`.
3. If `start > end` (crosses midnight, e.g. 22:00–06:00): the window has two
   parts. `now >= start` counts if **today** is in `days`. `now < end` counts
   if **yesterday** is in `days`, because that early-morning slice belongs to
   the previous night's window.

**`evaluateSchedules()`**

Compute the set of active schedule IDs, compare with the set saved from the
last check (keep it in `chrome.storage.session`), save the new set, and
return whether it changed.

**Test cases to run by hand** (worth putting in your report as a table)

| Schedule | Now | Expected |
|---|---|---|
| Mon–Fri 09:00–17:00 | Tue 10:00 | inside |
| Mon–Fri 09:00–17:00 | Tue 17:00 | outside (end is exclusive) |
| Mon–Fri 09:00–17:00 | Sat 10:00 | outside |
| Fri 22:00–06:00 | Fri 23:30 | inside |
| Fri 22:00–06:00 | Sat 02:00 | inside |
| Fri 22:00–06:00 | Fri 02:00 | outside |

Since `isWithinWindow` takes `now` as a parameter, you can test it by passing
`new Date("2026-10-06T10:00")` in the worker console.

---

## Step 7. Strict Mode (`background/strict-mode.js`)

**What to do**

- `startStrictMode(minutes)`: set `active: true`, `until: Date.now() + minutes * 60000`,
  save directly with `chrome.storage.local.set` (not `saveSettings`, since
  turning Strict Mode on is always allowed), and create the `STRICT_EXPIRY`
  alarm with `when: until`.
- `handleStrictExpiry()` and the `STRICT_UNLOCK` alarm: set `active: false`,
  clear `until`, clear the other alarm, and optionally show a notification.
- `isChangeAllowed(old, next)`: if Strict Mode isn't active, allow everything.
  If it is, reject when any of these is true:
  - a category went from enabled to disabled
  - a custom site was removed or disabled
  - a schedule was removed
  - a time limit was removed or its minutes increased
  - `warning.pauseSeconds` decreased, or `unlockDelayMinutes` changed
  - `strictMode` itself was edited (other than by `startStrictMode`)

  Everything else (adding sites, turning categories on) is allowed.

**Watch out**

The UI already disables loosening controls during Strict Mode, but a UI lock
isn't enforcement: someone could edit storage from DevTools. `isChangeAllowed`
is the real check. That difference is a good point for your paper.

**Check it**

Start a 30-minute Strict Mode, then try to turn off a category from both the
popup and dashboard. The switch is disabled, and a direct `saveSettings` call
from the console throws your error.

---

## Step 8. Time tracking (`background/usage-tracker.js`)

This is the trickiest piece. Think of it as a small state machine with one
question: "which domain is the user looking at right now, and since when?"

**Events that change the answer**

| Event | Meaning |
|---|---|
| `tabs.onActivated` | switched tabs |
| `tabs.onUpdated` (with `changeInfo.url`) | same tab, new site |
| `windows.onFocusChanged` (`WINDOW_ID_NONE`) | Chrome lost focus |
| `idle.onStateChanged` (`idle` or `locked`) | user stepped away |

**On every event**

1. Load `{ domain, since }` from `chrome.storage.session`.
2. If there was a domain, add `(now - since) / 1000` seconds with
   `addUsageSeconds()`.
3. Figure out the new foreground domain (or none), save `{ domain, since: now }`.
4. If the domain you just credited has a limit, check whether it went over.
   If so, rebuild rules so the next page load is blocked.

**Watch out**

- Also credit time on the `SCHEDULE_CHECK` alarm (every minute). Otherwise
  someone watching one video for an hour, with no events, never goes over
  until they switch tabs.
- `chrome.idle.setDetectionInterval(60)` sets how long before "idle".
- Only count `http`/`https` pages, never `chrome://` or your own pages.
- Tracking is an estimate. Say so in your methodology.

**Check it**

Set a 1-minute limit on a site, keep it open for about 2 minutes, then
refresh. It should hit the warning page with "You've used today's time".

---

## Step 9. Notifications (optional polish)

The warning page is already the main alert, so a notification on every block
is redundant. Better moments for `chrome.notifications.create`:

- 5 minutes left on a daily limit (check in the usage tracker)
- Strict Mode ended
- A schedule is about to start

Respect `settings.warning.showNotification`. You'll need an icon file for
notifications (`iconUrl`), so add a 128×128 PNG to the project.

---

## Step 10. Evaluation pipeline

1. Fill in `evaluation/compute_metrics.py`. The key rule: `predict_category`
   must match exactly the way `requestDomains` does (exact domain or any
   subdomain), or your precision/recall won't describe the real extension.
2. Build the labeled URL set (a few hundred rows). Include hard cases:
   subdomains, look-alike domains, safe pages *about* a category (a Wikipedia
   article on gambling), and mixed sites.
3. For the user study, participants export their CSV from **Your data**, and
   `analyze_logs.py` reads the folder of exports.
4. Pair it with the System Usability Scale questionnaire for the usability part.

---

## Final testing checklist

- [ ] Settings persist after closing and reopening the popup
- [ ] Each category blocks a site from its list
- [ ] Custom site blocks, including a subdomain
- [ ] Schedule blocks only inside its window, including a midnight-crossing one
- [ ] Daily limit blocks after the time runs out and unblocks after midnight
- [ ] Strict Mode prevents loosening from popup, dashboard, and console
- [ ] Early unlock waits the set delay
- [ ] Warning page shows the right reason and attempt count
- [ ] CSV export opens correctly in Python
- [ ] Works after a full browser restart
- [ ] Spot-checked in Edge and Brave
