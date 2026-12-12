#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

test -f LICENSE
test -f NOTICE
test -f public/THIRD_PARTY_NOTICES.txt
grep -q "Apache License" LICENSE
grep -q "5d2d3458fdf06b47d9a7a6b5ffebed99c210d554" NOTICE
grep -q '"license": "Apache-2.0"' package.json
grep -q '"name": "ticity"' package.json
grep -q 'https://github.com/penguin425/TiCity.git' package.json
grep -q '<h1>Ti<span>City</span></h1>' index.html
grep -q 'Copyright © 2010-2026 three.js authors' public/THIRD_PARTY_NOTICES.txt
grep -q "legalFileNames = \['LICENSE', 'NOTICE'\]" vite.config.ts
grep -q "href: './LICENSE'" src/tidb/ui/legal.ts
grep -q "href: './NOTICE'" src/tidb/ui/legal.ts

# grep returns 1 for no matches. A missing tool or unreadable input must
# fail this check, even inside a shell conditional.
reject_matches() {
  local message="$1" status=0
  shift
  git grep -InE --untracked --exclude-standard "$@" || status=$?
  case "$status" in
    1) return 0 ;;
    0) echo "$message" >&2; exit 1 ;;
    *) echo "Offline boundary check failed (git grep $status)." >&2; exit "$status" ;;
  esac
}

reject_matches 'A legacy product identifier is still referenced.' \
  'TiDB City|TiDB-City|tidb-city|TIDBCITY|TiDBCity|TIDB_CITY' \
  -- . ':!CHANGELOG.md' ':!tools/verify-license-files.sh'

reject_matches 'Removed runtime or analytics dependency is still referenced.' \
  '@electric-sql/pglite|plausible\.io|window\.plausible' \
  -- package.json package-lock.json index.html machine diagnose src/tidb

reject_matches 'Unexpected runtime network path found in a static surface.' \
  '<script[^>]+src=["'\'']https?://|navigator\.sendBeacon|XMLHttpRequest|fetch\(' \
  -- index.html machine/index.html diagnose/index.html src/tidb

echo "License, attribution, dependency, and offline-runtime checks passed."
