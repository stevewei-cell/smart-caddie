#!/bin/sh
# Every test. Prints only what matters; anything but "errs []", "bad":0/7 and "all match" needs a look.
cd "$(dirname "$0")/.." && python3 build.py && python3 tests/golden.py check 2>&1 | grep -E "golden|^[a-z]+[0-9]+ "
for f in tests/suite/*.py; do echo "== $f"; timeout 200 python3 $f 2>&1 | grep -E 'BAD|worst|framing|errs|Error|FAILED|all greens|label check|expect|No such' | cut -c1-120; done
echo "== tests/courses.py"; timeout 280 python3 tests/courses.py 2>&1 | grep -E 'courses:|FAILED|errs|Error' | cut -c1-200
echo "== engine"; node tools/engine_check.js tests/engine_original.js 2>&1 | tail -1
