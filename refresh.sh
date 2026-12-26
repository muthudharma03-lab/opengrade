#!/usr/bin/env bash
# Nightly refresh: pull data, rebuild analytics, run quality gates, rebuild site.
set -euo pipefail
cd "$(dirname "$0")"
python -m pipeline.ingest --seasons 2016-$(date +%Y)
python -m analytics.run
python -m pytest -q tests           # stop here if any data check fails
cd web && rm -rf .next/cache && npx next build
