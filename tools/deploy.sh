#!/bin/bash
# Sync this project into the two deploy clones (run from project root after `npm run build`).
# Touches ONLY: sirena-bonita-slots (whole repo = source + docs/) and orlandochaidez.github.io/arcade/sirena-bonita-slots/.
set -euo pipefail
P=$(pwd); D=${DEPLOY_DIR:-/workspace/work/sb-deploy}
cd "$D/sirena-bonita-slots"
git rm -rqf --ignore-unmatch . >/dev/null
git -C "$P" archive HEAD | tar -x -C .
rm -rf docs && mkdir docs && cp -r "$P/dist/." docs/ && touch docs/.nojekyll
git add -A
cd "$D/orlandochaidez.github.io"
rm -rf arcade/sirena-bonita-slots && mkdir -p arcade/sirena-bonita-slots && cp -r "$P/dist/." arcade/sirena-bonita-slots/
git add -A arcade/sirena-bonita-slots
OTHER=$(git status --porcelain | grep -v " arcade/sirena-bonita-slots/" || true)
if [ -n "$OTHER" ]; then echo "Refusing: changes outside arcade/sirena-bonita-slots:"; echo "$OTHER"; exit 1; fi
echo synced
