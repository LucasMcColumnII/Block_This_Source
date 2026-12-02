"""
Evaluation: Performance

Questions to Consider:
A. Does the extension slow down normal (non-blocked) browsing?
B. How fast does a blocked site reach the warning screen?
C. How long does rebuilding rules take as the blocklist grows?

"""
import sys
import time
import pandas as pd
from scipy import stats

from common.harness import launch, settings_with, DATA_DIR
from common.report import save_csv, bar_chart, print_table

REPEATS = 5

def page_load_ms(page, url):
    """
    (For Part A): load url and return the page load time in milliseconds, or None if it failed.
    """
    try:
        page.goto(url, wait_until="load", timeout=30_000)
        load_time = page.evaluate(
            "() => { const nv = performance.getEntriesByType('navigation')[0]; "
            " return nv.loadEventEnd - nv.startTime; }"
        )
        return round(load_time, 1) if load_time and load_time > 0 else None
    except Exception:
        return None
    #raise NotImplementedError


def part_a_overhead():
    sites = pd.read_csv(DATA_DIR / "perf_sites.csv")["url"].tolist()
    rows = []
    for with_ext in (False, True):
        with launch(with_extension=with_ext) as session:
            if with_ext:
                # Blocking on, but none of these sites are in any list.
                session.set_settings(settings_with(categories={"social": {"enabled": True}}))
                session.wait_for_rules()
            for url in sites:
                for i in range(REPEATS):
                    page = session.new_page()
                    ms = page_load_ms(page, url)
                    page.close()
                    rows.append({"condition": "with extension" if with_ext else "without", "url": url, "run": i, "ms": ms})
                    print(f"{rows[-1]['condition']:15} {url} {ms}")
    df = pd.DataFrame(rows).dropna()
    save_csv(df, "perf_overhead")
    
    summary = df.groupby("condition")["ms"].agg(["mean", "median", "std", "count"]).round(1)
    print_table(summary.reset_index(), "Mean & Median from Each Condition")

    exclusion = df.loc[df["condition"] == "without", "ms"]
    include_extension = df.loc[df["condition"] == "with extension", "ms"]
    t, prob = stats.ttest_ind(exclusion, include_extension, equal_var=False)
    bar_chart(summary["mean"], "mean page load time", "milliseconds", "perf_overhead")

    difference_value = include_extension.mean() - exclusion.mean()
    print(f"Difference (means): {difference_value:+.1f} ms")
    print(f"T-test: t = {t:.3f}, p = {prob:.3f}")

def part_b_redirect_latency():
    blocked_urls = ["https://www.facebook.com/", "https://www.instagram.com/", "https://www.draftkings.com/",
                    "https://www.roblox.com/", "https://www.reddit.com/"]
    rows = []
    with launch() as session:
        session.set_settings(settings_with(
            categories={"social": {"enabled": True}, "adult": {"enabled": True}, "gambling": {"enabled": True}, "games": {"enabled": True}},
            customSites=[{"domain": "reddit.com", "enabled": True}],
        ))
        session.wait_for_rules(expect_at_least=4)


        for url in blocked_urls:
            for i in range(REPEATS):
                obtain_page = session.new_page()
                initiate_time = time.perf_counter()
                try:
                    obtain_page.goto(url, wait_until="load")
                except Exception:
                    pass
                load_time = (time.perf_counter() - initiate_time) * 1000
                rows.append({"url": url, "run": i, "ms": round(load_time, 1), "blocked": session.is_blocked(obtain_page)})
                obtain_page.close()
    df = pd.DataFrame(rows)
    save_csv(df, "perf_redirect")

    if not df.empty:
        data_reached = df[df["blocked"]]
        print(f"\nNumber of redirects that reached the warning screen: {len(data_reached)}/{len(df)}")
        if len(data_reached):
            print(f"Time to reach the warning screen: Mean: {data_reached['ms'].mean():.0f} ms, "
                  f"Median: {data_reached['ms'].median():.0f} ms, Maximum: {data_reached['ms'].max():.0f}")


def part_c_rule_rebuild():
    """
    How long from saving settings to the rules being active, as the number of custom sites grows. Uses fake .test domains, so nothing is visited.

    Check the declarativeNetRequest docs for the current limit on "unsafe" dynamic rules (redirect rules count as unsafe). If each custom site is its
    own rule, that limit caps how many custom sites the extension can hold, which matters for the proposal's "no limit" goal. Grouping all custom sites
    into one rule is a design fix worth testing here.
    """
    sizes = [10, 100, 500, 1000, 2500, 4000, 5000, 6000]
    rows = []
    with launch() as session:
        for n in sizes:
            sites = [{"domain": f"site{i:05d}.test", "enabled": True} for i in range(n)]


            session.clear_storage()
            time_deadline = time.perf_counter() + 10
            while session.dynamic_rules() and time.perf_counter() < time_deadline:
                time.sleep(0.05)
            try:
                initiate_time = time.perf_counter()
                session.set_settings(settings_with(customSites=sites))
                session.wait_for_rules(expect_at_least=n, timeout_s=60)
                seconds = time.perf_counter() - initiate_time
                rows.append({"custom_sites": n, "rules": len(session.dynamic_rules()), "seconds": round(seconds, 3), "error": ""})
            except Exception:
                rows.append({"custom_sites": n, "rules": len(session.dynamic_rules()), "seconds": None, "error": "rule limit has been exceeded"})
            print(rows[-1])
            pass
    df = pd.DataFrame(rows)
    save_csv(df, "perf_rebuild")
    if not df.empty:
        #print_table(df, "Rule rebuild time by blocklist size")
        timed = df.dropna(subset=['seconds'])
        bar_chart(timed.set_index("custom_sites")["seconds"], "Rule rebuild time", "Seconds", "perf_rebuild")


if __name__ == "__main__":
    parts = sys.argv[1:] or ["A", "B", "C"]
    if "A" in parts: part_a_overhead() # When executed, run command: python Performance.py A
    if "B" in parts: part_b_redirect_latency() # When executed, run command: python Performance.py B
    if "C" in parts: part_c_rule_rebuild() # When executed, run command: python Performance.py C
