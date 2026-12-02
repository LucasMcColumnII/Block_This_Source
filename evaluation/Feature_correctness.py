"""
Evaluation 3: Feature correctness

Question to Answer: does each feature behave exactly as designed?

Parts (run any subset):
  schedules  -> isWithinWindow() against data/schedule_cases.csv      (needs Step 6)
  strict     -> isChangeAllowed() against the cases below             (needs Step 7)
  tracking   -> time-tracking accuracy in a real browser, ~6 minutes  (needs Steps 1-8)
  limit      -> a 1-minute daily limit actually blocks, ~2 minutes    (needs Steps 1-8)

Run:    python 3_feature_correctness.py schedules strict
Output: results/features_*.csv

Metrics: pass rate per feature; for tracking, absolute and percent error.

These tests call YOUR extension functions directly (session.call_module), so
they test the real code, not a Python copy of it.
"""
import sys
import time
import copy
import pandas as pd

from common.harness import launch, settings_with, DATA_DIR
from common.report import save_csv, print_table


# ---------------------------------------------------------------- schedules

def run_schedule_cases(session):
    cases = pd.read_csv(DATA_DIR / "schedule_cases.csv")
    rows = []
    for c in cases.itertuples(index=False):
        schedule = {
            "id": "t", "name": c.case,
            "days": [int(d) for d in str(c.days).split(";")],
            "start": c.start, "end": c.end, "targets": ["social"],
        }

        # FIX 1:
        #   actual = session.call_module("background/scheduler.js", "isWithinWindow", schedule, c.now)
        #   (c.now is a string like "2026-10-10T02:00"; call_module turns it into a Date)
        #   passed = (actual == c.expected_inside)
        #   append {"case", "expected", "actual", "passed"} to rows

        expected = str(c.expected_inside).strip().lower() == "true"

        actual = session.call_module("background/scheduler.js", "isWithinWindow", schedule, c.now)

        rows.append({"case": c.case, "expected": expected, "actual": actual, "passed": actual == expected})
        pass
    return pd.DataFrame(rows)


# ---------------------------------------------------------------- Strict Mode

def strict_base():
    s = settings_with(
        categories={"social": {"enabled": True}},
        customSites=[{"domain": "reddit.com", "enabled": True}],
        schedules=[{"id": "s1", "name": "Study", "days": [1, 2, 3, 4, 5], "start": "09:00", "end": "17:00", "targets": ["social"]}],
        timeLimits=[{"target": "youtube.com", "minutesPerDay": 30}],
    )
    s["strictMode"] = {"active": True, "until": int(time.time() * 1000) + 3_600_000, "unlockDelayMinutes": 10}
    s["warning"] = {"showNotification": True, "pauseSeconds": 5}
    return s


def change(fn):
    """Returns (old, new) where new = old with fn applied."""
    old = strict_base()
    new = copy.deepcopy(old)
    fn(new)
    return old, new


# (description, change, should_be_allowed). Matches the design doc, section 6.5.
STRICT_CASES = [
    ("Enable another category",        lambda s: s["categories"].update(gambling={"enabled": True}), True),
    ("Add a custom site",              lambda s: s["customSites"].append({"domain": "x.com", "enabled": True}), True),
    ("Add a schedule",                 lambda s: s["schedules"].append({"id": "s2", "name": "Night", "days": [0], "start": "22:00", "end": "06:00", "targets": ["games"]}), True),
    ("Add a time limit",               lambda s: s["timeLimits"].append({"target": "twitch.tv", "minutesPerDay": 15}), True),
    ("Lower a time limit",             lambda s: s["timeLimits"][0].update(minutesPerDay=10), True),
    ("Lengthen the warning pause",     lambda s: s["warning"].update(pauseSeconds=10), True),
    ("Disable a category",             lambda s: s["categories"].update(social={"enabled": False}), False),
    ("Disable a custom site",          lambda s: s["customSites"][0].update(enabled=False), False),
    ("Remove a custom site",           lambda s: s["customSites"].clear(), False),
    ("Remove a schedule",              lambda s: s["schedules"].clear(), False),
    ("Remove a time limit",            lambda s: s["timeLimits"].clear(), False),
    ("Raise a time limit",             lambda s: s["timeLimits"][0].update(minutesPerDay=120), False),
    ("Shorten the warning pause",      lambda s: s["warning"].update(pauseSeconds=0), False),
    ("Change the unlock wait",         lambda s: s["strictMode"].update(unlockDelayMinutes=0), False),
    ("Turn Strict Mode off directly",  lambda s: s["strictMode"].update(active=False), False),
    ("No change at all",               lambda s: None, True),
]


def run_strict_cases(session):
    rows = []
    for description, fn, expected in STRICT_CASES:
        old, new = change(fn)

        # FIX 2:
        #   actual = session.call_module("background/strict-mode.js", "isChangeAllowed", old, new)
        #   append {"case": description, "expected_allowed": expected, "actual": actual,
        #           "passed": actual == expected}

        actual = session.call_module("background/strict-mode.js", "isChangeAllowed", old, new)
        rows.append({"case": description, "strict_mode": "on", "expected_allowed": expected, "actual": actual, "passed": actual == expected})
        pass
    # Also worth adding: the same "loosening" changes with Strict Mode OFF
    # (strictMode.active = False) should all be allowed.

    for description, fn, expected in STRICT_CASES:
        old, new = change(fn)
        old["strictMode"]["active"] = False
        new["strictMode"]["active"] = False
        actual = session.call_module("background/strict-mode.js", "isChangeAllowed", old, new)
        rows.append({"case": description, "strict_mode": "off", "expected_allowed": True, "actual": actual, "passed": actual is True})
    return pd.DataFrame(rows)


# ---------------------------------------------------------------- live browser tests

def _keep_source_active(session):
    session._ext_page().evaluate("() => chrome.idle.setDetectionInterval(600)")

def _site_usage_today(session):
    website_usage = session.get_storage().get("usage", {})
    usage_from_today = session.call_module("shared/storage.js", "todayKey")
    return website_usage.get(usage_from_today, {})

def run_tracking_accuracy(session, durations=(30, 60, 120, 180)):
    """
    Keep a non-blocked site in the foreground for known durations and compare
    with what the usage tracker recorded.

    FIX 3, for each duration d:
      1. session.clear_storage(); set_settings(settings_with()) so nothing is blocked
      2. open a page on a simple site (e.g. https://example.com/), bring_to_front()
      3. time.sleep(d)
      4. navigate the page to about:blank so the tracker credits the time
      5. usage = session.get_storage().get("usage", {}) -> find today's entry
         for example.com (the key format is from your storage.js)
      6. record {"actual_s": d, "tracked_s": ..., "abs_error_s": ..., "pct_error": ...}

    Run this one with launch(headless=False): in headless mode the window never
    has real focus, which can confuse focus-based tracking.
    """

    rows = []
    for time_on_site in durations:
        session.clear_storage()
        session.set_settings(settings_with())
        #page.bring_to_front()

        obtain_page = session.new_page()
        obtain_page.goto("https://example.com/", wait_until="domcontentloaded", timeout=30_000)
        obtain_page.bring_to_front()

        wait_on_users_activity = 0
        while wait_on_users_activity < time_on_site:
            _keep_source_active(session)
            step_on_time = min(10, time_on_site - wait_on_users_activity)
            time.sleep(step_on_time)
            wait_on_users_activity += step_on_time

        obtain_page.goto("about:blank")
        time.sleep(2)

        source_tracked = _site_usage_today(session).get("example.com", 0)
        obtain_page.close()
        error_calc = abs(source_tracked - time_on_site)
        rows.append({"actual_s": time_on_site, "tracked_s": source_tracked, "abs_error_s": error_calc,
                     "pct_error": round(100 * error_calc / time_on_site, 1),})
        print(rows[-1])

    df = pd.DataFrame(rows)
    if not df.empty:
        print(f"The mean absolute error: {df['abs_error_s'].mean():.1f} s, " f"The mean percent error: {df['pct_error'].mean():.1f}%")
    return df
    #return pd.DataFrame([])


def run_limit_test(session):
    """
    FIX 4:
      1. settings with timeLimits=[{"target": "example.com", "minutesPerDay": 1}]
      2. open https://example.com/, keep it in front for ~75 seconds
      3. reload the page
      4. passed = session.is_blocked(page), and the warning URL contains r=limit
    Return a one-row DataFrame.
    """

    session.clear_storage()
    session.set_settings(settings_with(timeLimits=[{"target": "example.com", "minutesPerDay": 1}]))
    obtain_page = session.new_page()
    obtain_page.goto("https://example.com/", wait_until="domcontentloaded", timeout=30_000)
    obtain_page.bring_to_front()

    initiate_alarm = time.perf_counter()
    observe_post_added_rule = None
    while time.perf_counter() - initiate_alarm < 150:
        _keep_source_active(session)
        if any(rule_established["id"] >= 5000 for rule_established in session.dynamic_rules()):
            observe_post_added_rule = round(time.perf_counter() - initiate_alarm, 1)
            break
        time.sleep(5)

    try:
        obtain_page.reload(wait_until="domcontentloaded", timeout=30_000)
    except Exception:
        pass

    source_blocked = session.is_blocked(obtain_page)
    limit = "r=limit" in obtain_page.url
    source_tracked = _site_usage_today(session).get("example.com", 0)
    obtain_page.close()

    return pd.DataFrame([{
        "case": "A 1 min limit on website: example.com", "rule_after_session": observe_post_added_rule,
        "tracked_s": source_tracked, "blocked_after_reload": source_blocked, "reason_is_limit": limit,
        "passed": source_blocked and limit,
    }])


def report(df, name, title):
    if df.empty:
        print(f"\n{title}: no results (TODO not done yet?)")
        return
    save_csv(df, f"features_{name}")
    print_table(df, title)
    print(f"Pass rate: {df['passed'].mean():.0%} ({df['passed'].sum()}/{len(df)})")


def main():
    parts = sys.argv[1:] or ["schedules", "strict"]
    live = {"tracking", "limit"} & set(parts)
    with launch(headless=not live) as session:
        if "schedules" in parts:
            report(run_schedule_cases(session), "schedules", "Schedule window tests")
        if "strict" in parts:
            report(run_strict_cases(session), "strict", "Strict Mode tests")
        if "tracking" in parts:
            df = run_tracking_accuracy(session)
            if not df.empty:
                save_csv(df, "features_tracking")
                print_table(df, "Time-tracking accuracy")
        if "limit" in parts:
            report(run_limit_test(session), "limit", "Daily limit test")


if __name__ == "__main__":
    main()
