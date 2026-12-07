#!/usr/bin/env bash
set -euo pipefail

# Verify zero licensed GRID data or derived database artifacts are tracked in git.
MATCHES=$(git ls-files | grep -Ei '\.(zst|jsonl|parquet|sqlite|sqlite3|duckdb)$|stl-hackathon-2026-grid-starter|^meta/|^data/derived/' || true)

if [ -n "$MATCHES" ]; then
  echo "ERROR: Licensed GRID data or derived files are tracked in git:"
  echo "$MATCHES"
  echo "Remove them from git history before committing or pushing!"
  exit 1
fi

echo "OK: Repository is clean of licensed GRID raw/derived data."
