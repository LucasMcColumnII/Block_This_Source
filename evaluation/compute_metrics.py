"""
Detection accuracy: Can each list flag the right amount of sites blocked?

This program aims to open the labeled CSVs and refer to the category lists ("Social media", "Adult content", "Gambling" and "Video Games"). 
The goal is to measure the precision, recall and false positive rate for each category and provide an overall estimation.

The following command(s) will provide the list of given metrics:  
python compute_metrics.py labeled_urls_short_list.csv ../lists
python compute_metrics.py labeled_urls_long_list.csv ../lists
"""
import sys
import json
from pathlib import Path
from urllib.parse import urlparse

import pandas as pd


def load_lists(lists_dir: Path) -> dict[str, set[str]]:
    # FIX 1: read every lists/*.json into {category: set_of_domains}.

    domain_source_list = {}
    for source_path in sorted(Path(lists_dir).glob("*.json")):
        domain_source_list[source_path.stem] = set(json.loads(source_path.read_text()))
    #return {}
    return domain_source_list

CATEGORIES = ["social", "adult", "gambling", "games"]

def match_detected(host, web_domains):
    host_parts = host.split(".")
    return any(".".join(host_parts[i:]) in web_domains for i in range(len(host_parts) - 1))

def predict_category(url: str, lists: dict[str, set[str]]) -> str:
    # FIX 2: mirror the extension's matching logic exactly:
    # a domain rule also matches its subdomains (m.reddit.com -> reddit.com).
    # Return the matched category, or "safe".

    obtain_host = urlparse(url).hostname.lower()
    for category in CATEGORIES:
        if category in lists and match_detected(obtain_host, lists[category]):
            return category
    return "safe"

def detecting_division_by_zero_error(numerator, denominator):
    return numerator / denominator if denominator else float("nan")

def compute_metrics(df: pd.DataFrame) -> pd.DataFrame:
    # Expected code names and their meaning
    # TP: true positive
    # FP: false positive
    # FN: false negative
    # TN: true negative

    # FIX 3: for each category, count TP / FP / FN / TN, then compute
    #   precision = TP / (TP + FP)
    #   recall    = TP / (TP + FN)
    #   FPR       = FP / (FP + TN)
    # Guard against division by zero.

    category_rows = []
    for category in CATEGORIES:
        finding_truth = df["true_category"] == category
        finding_prediction = df["predicted"] == category
        true_positive = int((finding_truth & finding_prediction).sum())
        false_positive = int((~finding_truth & finding_prediction).sum())
        false_negative = int((finding_truth & ~finding_prediction).sum())
        true_negative = int((~finding_truth & ~finding_prediction).sum())
        category_rows.append({
            "category": category,
            "support_true_URL_label": int(finding_truth.sum()),
            "TP": true_positive, 
            "FP": false_positive,
            "FN": false_negative,
            "TN": true_negative,
            "precision_calc": detecting_division_by_zero_error(true_positive, (true_positive + false_positive)),
            "recall_calc": detecting_division_by_zero_error(true_positive, (true_positive + false_negative)),
            "FPR_calc": detecting_division_by_zero_error(false_positive, (false_positive + true_negative))
        })

    #precision_calc = detecting_division_by_zero_error(true_positive, (true_positive + false_positive))
    #recall_calc = detecting_division_by_zero_error(true_positive, (true_positive + false_negative))
    #fpr_calc = detecting_division_by_zero_error(false_positive, (false_positive + true_negative))

    #print(f"Precision: {precision_calc}, Recall: {recall_calc}, and FPR: {fpr_calc}")

    return pd.DataFrame(category_rows)


if __name__ == "__main__":
    # To maintain the metrics data, the ideal thing was to do the following: 
    # parse the args, load CSV, add a "predicted" column, and print/save results
    df = pd.read_csv(sys.argv[1])
    source_list = load_lists(Path(sys.argv[2]))
    df["predicted"] = [predict_category(u, source_list) for u in df["url"]]
    appblocking_metrics = compute_metrics(df)
    print(appblocking_metrics.to_string(index=False))
    pass
