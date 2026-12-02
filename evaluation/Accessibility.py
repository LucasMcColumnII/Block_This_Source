"""
Evaluation 4: Accessibility audit (replaces part of the usability evaluation)

Question: do the popup, dashboard, and warning screen meet common
accessibility rules (WCAG) in both light and dark mode?

Needs: nothing extra. The interface is finished, so this runs today.
Run:    python 4_accessibility.py
Output: results/a11y_*.csv, results/a11y_by_impact.png

Metrics: number of violations per page and theme, grouped by impact
(critical, serious, moderate, minor), plus which rules failed.

Uses axe-core (the engine behind many accessibility checkers) through the
axe-playwright-python package. Automated checks find roughly a third to half
of accessibility problems; say so in the report, and pair this with a
keyboard-only walkthrough you do yourself.
"""
import pandas as pd
from axe_playwright_python.sync_playwright import Axe

from common.harness import launch
from common.report import save_csv, bar_chart, print_table

# (label, path, viewport width, viewport height)

PAGES = [
    ("Popup", "pages/popup.html", 340, 600),
    ("Dashboard: Overview", "pages/dashboard.html#overview", 1040, 760),
    ("Dashboard: Categories", "pages/dashboard.html#categories", 1040, 760),
    ("Dashboard: Blocked sites", "pages/dashboard.html#sites", 1040, 760),
    ("Dashboard: Schedules", "pages/dashboard.html#schedules", 1040, 900),
    ("Dashboard: Daily limits", "pages/dashboard.html#limits", 1040, 760),
    ("Dashboard: Strict Mode", "pages/dashboard.html#strict", 1040, 760),
    ("Dashboard: Warning screen", "pages/dashboard.html#warning", 1040, 760),
    ("Dashboard: Your data", "pages/dashboard.html#data", 1040, 760),
    ("Warning screen", "pages/blocked.html?c=social&r=schedule&until=1790000000000", 1040, 760),
]
THEMES = ["light", "dark"]


def violations_to_rows(label, theme, axe_results):

    """
    FIX 1: turn one axe result into table rows.

    axe_results.response["violations"] is a list of dicts. Each has:
        "id"      rule name, e.g. "color-contrast"
        "impact"  "critical" | "serious" | "moderate" | "minor"
        "help"    one-line description
        "nodes"   list of elements that failed (use len(...) for a count)

    Return a list of dicts: {"page": label, "theme": theme, "rule": ...,
    "impact": ..., "elements": ..., "help": ...}. Return an empty list if there
    are no violations (a good result, but still record that the page passed).
    """

    app_block_violation_rows = []
    for a in axe_results.response.get("violations", []):
        app_block_violation_rows.append({"page": label, "theme": theme,
                                         "rule": a["id"], "impact": a.get("impact"),
                                         "elements": len(a["nodes"]), "help": a["help"]})
    return app_block_violation_rows
    #raise NotImplementedError


def main():
    axe = Axe()
    rows, checked = [], []
    with launch() as session:
        for theme in THEMES:
            for label, path, w, h in PAGES:
                page = session.new_page(w, h)
                page.emulate_media(color_scheme=theme)
                page.goto(session.ext_url(path))
                page.wait_for_timeout(800)  # let the page render its content
                result = axe.run(page)
                found = violations_to_rows(label, theme, result)
                rows.extend(found)
                checked.append({"page": label, "theme": theme, "violations": len(found)})
                print(f"{theme:5} {label:28} {len(found)} violation types")
                page.close()

    summary = pd.DataFrame(checked)
    details = pd.DataFrame(rows, columns=["page", "theme", "rule", "impact", "elements", "help"])
    save_csv(summary, "a11y_summary")
    save_csv(details, "a11y_details")
    print_table(summary, "Violations per page")

    # FIX 2: summarize for the report:
    #   - total violations by impact (details.groupby("impact")["elements"].sum())
    #   - which rules failed most often
    #   - bar_chart(<by impact series>, "Accessibility violations by impact", "Elements", "a11y_by_impact")
    #   - share of page/theme combinations with zero violations

    organized_dist_share = (summary["violations"] == 0).mean() #Trying to find values that share True
    print(f"Combination of Page and theme with zero violations: {organized_dist_share:.0%}")

    if details.empty is True:
        print("No violations were established, so no chart was created")
        return

    total_vltns_by_impact = details.groupby("impact")["elements"].sum()
    bar_chart(total_vltns_by_impact, "Accessibility Violations from impact", "Elements", "a11y_by_impact")
    details.grouby("rule")["page"].nunique()

if __name__ == "__main__":
    main()
