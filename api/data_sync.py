"""Keep the hosted API's database current without redeploying.

When DATA_URL is set (on Render), the API:
  * downloads the database at startup (free hosting has no lasting disk),
  * checks a tiny version.txt next to it every 30 minutes and swaps in the
    new database when the nightly job has published one,
  * also checks right away when the nightly job calls /api/admin/refresh.

The new file is downloaded to a temp file, checked, then moved into place in one
step, so a request never sees a half-written database. Locally DATA_URL is unset
and none of this runs.
"""
from __future__ import annotations

import logging
import os
import threading
import time
import urllib.request
from pathlib import Path

import duckdb

log = logging.getLogger("opengrade.sync")
DATA_URL = os.environ.get("DATA_URL", "").strip()
CHECK_EVERY = int(os.environ.get("DATA_CHECK_SECONDS", "1800"))
_lock = threading.Lock()


def _get(url: str, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "opengrade-api", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def version_url() -> str:
    return DATA_URL.rsplit("/", 1)[0] + "/version.txt"


def local_version(db: Path) -> str:
    v = db.with_suffix(".version")
    return v.read_text().strip() if v.exists() else ""


def sync(db: Path, on_swap=None, force: bool = False) -> str:
    """Download a newer database if one is published. Returns what happened."""
    if not DATA_URL:
        return "disabled"
    with _lock:
        remote = _get(version_url(), 20).decode().strip()
        if not force and db.exists() and remote == local_version(db):
            return f"current ({remote})"
        tmp = db.with_suffix(".download")
        db.parent.mkdir(parents=True, exist_ok=True)
        tmp.write_bytes(_get(DATA_URL, 300))
        with duckdb.connect(str(tmp), read_only=True) as c:       # refuse a broken file
            if c.execute("SELECT COUNT(*) FROM ratings").fetchone()[0] == 0:
                raise RuntimeError("downloaded database has no ratings")
        os.replace(tmp, db)
        db.with_suffix(".version").write_text(remote + "\n")
        if on_swap:
            on_swap()
        log.warning("database updated to %s", remote)
        return f"updated ({remote})"


def start(db: Path, on_swap=None) -> None:
    if not DATA_URL:
        return
    try:
        sync(db, on_swap)
    except Exception as e:  # keep serving whatever we have
        log.error("startup sync failed: %s", e)

    def loop():
        while True:
            time.sleep(CHECK_EVERY)
            try:
                sync(db, on_swap)
            except Exception as e:
                log.error("periodic sync failed: %s", e)

    threading.Thread(target=loop, daemon=True).start()
