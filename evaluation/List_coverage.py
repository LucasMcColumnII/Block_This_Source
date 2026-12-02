"""
Evaluation 5: Category list coverage

Question: of the most popular websites in each category, what share do the
extension's category lists actually cover?

Approach
  - Reference lists (what "belongs" in a category):
      social, gambling, adult -> StevenBlack/hosts category lists (downloaded)
      games                   -> data/games_reference.csv (hand-built; extend it
                                 and describe how you chose sites in the report)
  - Popularity: the Tranco list (research-grade ranking of the top 1M sites).
  - Metric: coverage@K = share of the K most popular reference sites that the
    extension's list would block, for K = 25, 100, 500.

Needs: nothing extra (reads lists/*.json directly). Runs today.
Run:    python 5_list_coverage.py
Output: results/coverage_*.csv, results/coverage_top100.png

Cite in the report: the Tranco list (Le Pochat et al., NDSS 2019) with the
list ID/date you downloaded, and the StevenBlack/hosts repository.
"""

import io
import json
import zipfile
import urllib.request
from pathlib import Path
import pandas as pd

from common.harness import EXTENSION_DIR, DATA_DIR
from common.report import save_csv, bar_chart, print_table

CACHE = DATA_DIR / "cache"
CACHE.mkdir(exist_ok=True)

TRANCO_URL = "https://tranco-list.eu/top-1m.csv.zip"
STEVENBLACK = {
    "social": "https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/social-only/hosts",
    "gambling": "https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/gambling-only/hosts",
    "adult": "https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/porn-only/hosts",
}
K_VALUES = [25, 100, 500]


# ---------------------------------------------------------------- loading (complete)

def download(url, filename):
    path = CACHE / filename
    if not path.exists():
        print(f"Downloading {url}")
        urllib.request.urlretrieve(url, path)
    return path


def load_tranco():
    """DataFrame with columns rank, domain."""
    with zipfile.ZipFile(download(TRANCO_URL, "tranco.zip")) as z:
        with z.open(z.namelist()[0]) as f:
            return pd.read_csv(f, names=["rank", "domain"])


def load_hosts(url, name):
    """Domains from a hosts file ('0.0.0.0 example.com' lines), without www."""
    text = download(url, f"{name}.hosts").read_text(encoding="utf-8", errors="ignore")
    domains = set()
    for line in text.splitlines():
        parts = line.split("#")[0].split()
        if len(parts) >= 2 and parts[0] in ("0.0.0.0", "127.0.0.1") and parts[1] not in ("0.0.0.0", "localhost"):
            domains.add(parts[1].lower().removeprefix("www."))
    return domains


def load_extension_list(category):
    return set(json.loads((EXTENSION_DIR / "lists" / f"{category}.json").read_text()))


def load_reference(category):
    if category == "games":
        return set(pd.read_csv(DATA_DIR / "games_reference.csv")["domain"].str.lower())
    return load_hosts(STEVENBLACK[category], category)


# ---------------------------------------------------------------- your part

def is_covered(domain, blocklist):

    """
    FIX 1: True if the extension would block `domain` with this blocklist.

    Must match how declarativeNetRequest's requestDomains works: a list entry
    blocks that exact domain AND every subdomain of it.
        is_covered("m.facebook.com", {"facebook.com"})  -> True
        is_covered("facebook.com", {"m.facebook.com"})  -> False
        is_covered("notfacebook.com", {"facebook.com"}) -> False   (careful!)

    Hint: check the domain itself, then each parent: for "a.b.c.com" check
    "a.b.c.com", "b.c.com", "c.com".
    """

    website_sections = domain.lower().split(".")
    for piece in range (len(website_sections) - 1):
        web_candidate = ".".join(website_sections[piece:])
        if web_candidate in blocklist:
            return True
    return False
    #raise NotImplementedError


def popular_reference(reference, tranco):

    """
    FIX 2: the reference domains that appear in the Tranco list, sorted by
    popularity (lowest rank number first). Return a DataFrame [rank, domain].

    Hint: tranco[tranco["domain"].isin(reference)].sort_values("rank")
    Note: Tranco lists mostly registrable domains (facebook.com, not
    m.facebook.com), so some reference entries won't match. That's fine; say
    so in the method description.
    """

    ref = tranco[tranco["domain"].isin(reference)].sort_values("rank")
    # not needed: df = pd.DataFrame(ref)
    return ref[["rank", "domain"]].reset_index(drop=True)
    #raise NotImplementedError


def coverage_at_k(ranked, blocklist, k):

    """
    FIX 3: share of the top-k ranked reference domains that is_covered() says
    are blocked. Return (coverage, n_used) where n_used = min(k, len(ranked)),
    since a small reference list may have fewer than k popular sites.
    """

    the_pinnacle = ranked.head(k)
    num_of_refs_used = len(the_pinnacle)
    if num_of_refs_used == 0:
        return 0.0, 0

    is_K_covered = sum(is_covered(b, blocklist) for b in the_pinnacle["domain"])
    return (is_K_covered / num_of_refs_used, num_of_refs_used)
    #raise NotImplementedError


def main():
    tranco = load_tranco()
    rows, missed = [], []
    for category in ["social", "gambling", "games", "adult"]:
        ours = load_extension_list(category)
        reference = load_reference(category)
        ranked = popular_reference(reference, tranco)
        row = {"category": category, "our_list_size": len(ours),
               "reference_size": len(reference), "reference_in_tranco": len(ranked)}
        for k in K_VALUES:
            cov, n = coverage_at_k(ranked, ours, k)
            row[f"coverage@{k}"] = cov
            row[f"n@{k}"] = n
        rows.append(row)
        # The most popular sites the list misses: useful for improving the lists
        top = ranked.head(100)
        missed += [{"category": category, "rank": r, "domain": d}
                   for r, d in zip(top["rank"], top["domain"]) if not is_covered(d, ours)][:20]

    df = pd.DataFrame(rows)
    save_csv(df, "coverage")
    save_csv(pd.DataFrame(missed), "coverage_top_misses")
    print_table(df, "Category list coverage")
    bar_chart(df.set_index("category")["coverage@100"], "Coverage of the 100 most popular sites per category",
              "Share covered", "coverage_top100", percent=True, ylim=(0, 1.1))


if __name__ == "__main__":
    main()
