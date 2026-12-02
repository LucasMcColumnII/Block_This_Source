"""
Saving results and charts. Complete; import what you need.
"""
from datetime import datetime
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

from .harness import RESULTS_DIR

NAVY, GOLD, GREY = "#0A2240", "#A88C4F", "#9AA5B3"


def save_csv(df: pd.DataFrame, name: str):
    path = RESULTS_DIR / f"{name}_{datetime.now():%Y%m%d_%H%M}.csv"
    df.to_csv(path, index=False)
    print(f"Saved {path}")
    return path


def bar_chart(series: pd.Series, title: str, ylabel: str, name: str, percent=False, ylim=None):
    fig, ax = plt.subplots(figsize=(7, 4))
    series.plot.bar(ax=ax, color=NAVY)
    ax.set_title(title, loc="left", fontsize=12, fontweight="bold")
    ax.set_ylabel(ylabel)
    ax.set_xlabel("")
    if ylim:
        ax.set_ylim(*ylim)
    for spine in ("top", "right"):
        ax.spines[spine].set_visible(False)
    for bar, value in zip(ax.patches, series.values):
        label = f"{value:.0%}" if percent else f"{value:.3g}"
        ax.annotate(label, (bar.get_x() + bar.get_width() / 2, bar.get_height()),
                    ha="center", va="bottom", fontsize=9)
    plt.xticks(rotation=30, ha="right")
    plt.tight_layout()
    path = RESULTS_DIR / f"{name}.png"
    fig.savefig(path, dpi=200)
    plt.close(fig)
    print(f"Saved {path}")
    return path


def print_table(df: pd.DataFrame, title: str):
    print(f"\n{title}\n" + "-" * len(title))
    print(df.to_string(index=False))
