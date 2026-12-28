"""Download nflverse files and load them into the DuckDB warehouse.

Usage:  python -m pipeline.ingest --seasons 2016-2026

Every raw table gets four provenance columns: _source, _source_url,
_license and _ingested_at. A manifest table records the file hash and the
server's Last-Modified time, so we can tell when a file changed upstream.
Files that fail to download are reported, never silently replaced.
"""
from __future__ import annotations

import argparse
import hashlib
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import duckdb

from .sources import SOURCES, Source

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
DB = ROOT / "data" / "warehouse.duckdb"


def download(src: Source, season: int | None) -> tuple[Path, dict]:
    url = src.url(season)
    dest = RAW / src.name / (f"{season}.parquet" if season else "all.parquet")
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "opengrade-pipeline"})
    with urllib.request.urlopen(req, timeout=120) as r:
        body = r.read()
        last_mod = r.headers.get("Last-Modified")
    dest.write_bytes(body)
    meta = {
        "source": src.name, "season": season, "url": url,
        "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body),
        "last_modified": last_mod, "license": src.license,
        "attribution": src.attribution,
        "ingested_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    return dest, meta


def load(con: duckdb.DuckDBPyConnection, src: Source, files: list[tuple[Path, dict]]):
    """Replace the raw table with the downloaded files, adding provenance."""
    parts = []
    for path, m in files:
        parts.append(
            f"SELECT *, '{m['source']}' AS _source, '{m['url']}' AS _source_url, "
            f"'{m['license']}' AS _license, TIMESTAMP '{m['ingested_at'][:19]}' AS _ingested_at "
            f"FROM read_parquet('{path.as_posix()}', union_by_name=true)"
        )
    con.execute(f"CREATE OR REPLACE TABLE raw_{src.name} AS " + " UNION ALL BY NAME ".join(parts))


def main(argv=None):
    ap = argparse.ArgumentParser()
    today = datetime.now(timezone.utc)
    current = today.year if today.month >= 8 else today.year - 1   # NFL season that's underway (or just ended)
    ap.add_argument("--seasons", default=f"2016-{current}")
    ap.add_argument("--only", nargs="*", help="subset of sources")
    a = ap.parse_args(argv)
    lo, hi = (int(x) for x in a.seasons.split("-"))
    DB.parent.mkdir(parents=True, exist_ok=True)   # data/ isn't in the zip or git
    con = duckdb.connect(str(DB))
    con.execute("""CREATE TABLE IF NOT EXISTS manifest (source TEXT, season INT, url TEXT,
        sha256 TEXT, bytes BIGINT, last_modified TEXT, license TEXT, attribution TEXT,
        ingested_at TEXT)""")
    failures = []
    for name, src in SOURCES.items():
        if a.only and name not in a.only:
            continue
        seasons = [None] if src.first_season is None else range(max(lo, src.first_season), hi + 1)
        files = []
        for s in seasons:
            try:
                path, meta = download(src, s)
            except Exception as e:  # report, don't substitute
                failures.append(f"{name} {s}: {e}")
                continue
            files.append((path, meta))
            con.execute("DELETE FROM manifest WHERE source=? AND season IS NOT DISTINCT FROM ?", [name, s])
            con.execute("INSERT INTO manifest VALUES (?,?,?,?,?,?,?,?,?)", list(meta.values()))
            print(f"  {name} {s or ''}: {meta['bytes']/1e6:.1f} MB", flush=True)
        if files:
            load(con, src, files)
    con.close()
    if failures:
        print("FAILED downloads (not loaded):", *failures, sep="\n  ", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
