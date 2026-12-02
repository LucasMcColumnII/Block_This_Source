"""
Evaluation 4 involves performing an accessibility audit

Area of Concentration: can the popup, dashboard, and warning screen meet common web content accessibility guidelines (WCAG) in both light and dark themes?
The output of Accessibility.py will contain a .CSV file and a .png file in the results/ folder, providing the details and summary of the page/theme
comparisons of violations occurred & columns explaining the rules which may have failed, impact (critical, serious, moderate, or minor), elements, and help 
across the pages and themes.
"""
import pandas as pd
from axe_playwright_python.sync_playwright import Axe

from common.harness import launch
from common.report import save_csv, bar_chart, print_table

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
    FIX 1: I turned one axe result into table of rows. The axe_results.response["violations"] is the list of dictionaries, 
    where each entails of the id, impact, help and nodes. There should be a list of dictionaries returned for rows that contain
    violations; otherwise, an empty list will be returned, recording that the page had passed.
    """

    app_block_violation_rows = []
    for a in axe_results.response.get("violations", []):
        app_block_violation_rows.append({"page": label, "theme": theme,
                                         "rule": a["id"], "impact": a.get("impact"),
                                         "elements": len(a["nodes"]), "help": a["help"]})
    return app_block_violation_rows


def main():
    axe = Axe()
    rows, checked = [], []
    with launch() as session:
        for theme in THEMES:
            for label, path, w, h in PAGES:
                page = session.new_page(w, h)
                page.emulate_media(color_scheme=theme)
                page.goto(session.ext_url(path))
                page.wait_for_timeout(800)  # Here, I'll let the page render the content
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

    # FIX 2: Here, I needed to summarize the report, which would mean that I would need to find the total amount of violations
    # made by impact; find out what rules had failed the most; create a bar chart considering accessibility violates by impact from the elements
    # used and make a share of page/theme combinations (that had zero violations)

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
