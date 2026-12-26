#!/usr/bin/env bash
# Build the release zip (files at the zip root, as Foundry expects).
set -euo pipefail
cd "$(dirname "$0")"
rm -f silicon-and-solstice.zip
zip -rq silicon-and-solstice.zip system.json README.md module templates styles lang
echo "Built silicon-and-solstice.zip for v$(python3 -c 'import json;print(json.load(open("system.json"))["version"])')"
