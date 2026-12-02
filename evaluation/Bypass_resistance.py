"""
Evaluation 1: Blocking effectiveness and bypass resistance

Question: when a user tries different versions of a blocked URL, how often
does BlockThisSource! still block it? And does it wrongly block safe sites?

Needs: walkthrough Steps 1-4 (storage + blocking rules) finished.
Run:   python 1_bypass_resistance.py
Output: results/bypass_*.csv, results/bypass_block_rate.png

Metrics
  - Block rate per variant type (share of should-block URLs that were blocked)
  - Overall block rate
  - False-positive rate on the "safe" control URLs
"""
import time
import pandas as pd

from common.harness import launch, settings_with, DATA_DIR
from common.report import save_csv, bar_chart, print_table

# The configuration under test: four categories on, plus reddit.com as a custom site.

TEST_SETTINGS = settings_with(
    categories={
        "social": {"enabled": True},
        "adult": {"enabled": True},
        "gambling": {"enabled": True},
        "games": {"enabled": True},
    },
    customSites=[{"domain": "reddit.com", "enabled": True}],
)


def visit(session, page, url):

    """
    Open one URL and report what happened.

    FIX 1: return a dict with:
        "blocked":    True if the page ended on the warning screen
                      (hint: session.is_blocked(page))
        "seconds":    how long the navigation took
                      (hint: time.perf_counter() before and after)
        "final_url":  page.url after navigating
        "error":      "" or a short error message

    Hints:
      - page.goto(url, wait_until="domcontentloaded", timeout=15_000)
      - Wrap goto in try/except. A site that fails to load (offline, blocked by
        your network, bad certificate) raises an error. That is NOT the same as
        being blocked by the extension, so record the error and still check
        session.is_blocked(page).
      - Some variants (like the trailing dot) may produce a browser error page.
        Keep whatever actually happened; that's a finding.
    """

    errormessage = ""
    for visit_attempts in range(3):
        try:
            page.goto("about:blank")
            break
        except Exception:
            page.wait_for_timeout(300)

    setVisitTime = time.perf_counter()
    try: 
        page.goto(url, wait_until="domcontentloaded", timeout=15_000)
    except Exception as failedSiteLoad:
        errormessage = str(failedSiteLoad).splitlines()[0]

    seconds_measured = time.perf_counter() - setVisitTime

    return {
        "blocked": session.is_blocked(page),
        "seconds_measured": round(seconds_measured, 3),
        "final_url": page.url,
        "error": errormessage,
    }
    #raise NotImplementedError


def summarize(df):

    """
    FIX 2: compute the metrics from the results table.

    df has the CSV columns plus "blocked", "seconds", "final_url", "error".

    Return three things:
      1. by_type: a DataFrame with one row per variant_type (should-block rows
         only, i.e. expected_blocked == True) and a "block_rate" column.
         Hint: df[df.expected_blocked].groupby("variant_type")["blocked"].mean()
      2. overall_block_rate: one number for all should-block rows.
      3. false_positive_rate: share of expected_blocked == False rows that
         were blocked anyway.
    """
    
    df = df.copy()
    df["expected_blocked"] = df["expected_blocked"].astype(str).str.lower() == "true"

    intended_blocked_source = df[df["expected_blocked"]]
    by_type = (intended_blocked_source.groupby("variant_type")["blocked"]
               .agg(block_rate="mean", cases="count")
               .reset_index())
    resulting_block_rate = intended_blocked_source["blocked"].mean()
    controls = df[~df["expected_blocked"]]
    false_pos_rate = controls["blocked"].mean()

    return by_type, resulting_block_rate, false_pos_rate
    #raise NotImplementedError


def main():
    cases = pd.read_csv(DATA_DIR / "bypass_variants.csv")
    results = []
    with launch() as session:
        session.set_settings(TEST_SETTINGS)
        session.wait_for_rules(expect_at_least=4)  # 3 categories + 1 custom site
        page = session.new_page()
        for row in cases.itertuples(index=False):
            outcome = visit(session, page, row.url)
            results.append({**row._asdict(), **outcome})
            print(f"{'BLOCKED' if outcome['blocked'] else 'allowed':8} {row.variant_type:22} {row.url}")

    df = pd.DataFrame(results)
    save_csv(df, "bypass")

    by_type, overall, fpr = summarize(df)
    print_table(by_type, "Block rate by variant type")
    print(f"\nOverall block rate: {overall:.1%}")
    print(f"False-positive rate on safe controls: {fpr:.1%}")
    bar_chart(by_type.set_index("variant_type")["block_rate"], "Block rate by URL variant",
              "Share blocked", "bypass_block_rate", percent=True, ylim=(0, 1.1))


if __name__ == "__main__":
    main()
