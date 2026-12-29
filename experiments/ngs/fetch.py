"""Download your friend's matched Next Gen Stats files into experiments/ngs/data/ (local only).

Needs a GitHub token that can read rj7002/NFL-NGS-Tracking-Data. Put it in a file
named .env in this folder (experiments/ngs/.env), one line:

    GITHUB_TOKEN=your-token-here

.env is in .gitignore, so it never goes to GitHub. Never paste a token into code or chat.

    python -m experiments.ngs.fetch            # 2026 season
    python -m experiments.ngs.fetch 2025 2026  # several seasons
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

import pandas as pd
import requests

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
OWNER, REPO, TAG = "rj7002", "NFL-NGS-Tracking-Data", "data"


def token() -> str:
    env = HERE / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.strip().startswith("GITHUB_TOKEN="):
                return line.split("=", 1)[1].strip().strip('"')
    t = os.environ.get("GITHUB_TOKEN", "")
    if not t:
        sys.exit(f"No token. Create {env} with a line GITHUB_TOKEN=... (see the top of this file).")
    return t


def main() -> None:
    seasons = [int(s) for s in sys.argv[1:]] or [2026]
    h = {"Authorization": f"Bearer {token()}", "Accept": "application/vnd.github+json"}
    rel = requests.get(f"https://api.github.com/repos/{OWNER}/{REPO}/releases/tags/{TAG}", headers=h, timeout=60)
    if rel.status_code in (401, 403, 404):
        sys.exit(f"GitHub said {rel.status_code}. Check the token can read {OWNER}/{REPO}.")
    rel.raise_for_status()
    DATA.mkdir(exist_ok=True)
    want = {f"matched_{k}_{s}.parquet" for k in ("pass", "route", "carry") for s in seasons}
    got = []
    for a in rel.json()["assets"]:
        if a["name"] in want:
            # Private repo assets download through the API URL with an octet-stream Accept header.
            r = requests.get(a["url"], headers={**h, "Accept": "application/octet-stream"}, timeout=300)
            r.raise_for_status()
            (DATA / a["name"]).write_bytes(r.content)
            got.append(a["name"])
            print(f"saved {a['name']} ({len(r.content) / 1e6:.1f} MB)")
    missing = sorted(want - set(got))
    if missing:
        print("not in the release:", ", ".join(missing))
    for name in got:
        if name.startswith("matched_pass_"):
            df = pd.read_parquet(DATA / name)
            print(f"\n{name}: {len(df):,} rows. Columns:\n  " + ", ".join(df.columns))
            print(df.head(3).to_string())
    print("\nNext: python -m experiments.ngs.compare " + " ".join(
        str((DATA / n).relative_to(HERE.parents[1])) for n in got if n.startswith("matched_pass_")))


if __name__ == "__main__":
    main()
