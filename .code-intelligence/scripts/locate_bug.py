#!/usr/bin/env python3
"""
locate_bug.py — bug localization workflow interface.

Delegates to `locate_bug.mjs` (zero-dependency Node.js). Accepts the same
arguments:

    python .code-intelligence/scripts/locate_bug.py --report "stack trace / error / symptom"
    cat trace.txt | python .code-intelligence/scripts/locate_bug.py
    python .code-intelligence/scripts/locate_bug.py --report-file trace.txt
    python .code-intelligence/scripts/locate_bug.py --top 15

Output: .code-intelligence/bug-investigation/ (report.md, relevant-files.txt,
relevant-symbols.json, relevant-subgraph.json, context.md, verification-plan.md)

Requirements: Python 3.6+ and Node.js >= 22.5.
"""

import os
import shutil
import subprocess
import sys


def _node_path():
    exe = os.environ.get("CI_NODE_BIN") or shutil.which("node")
    if not exe:
        sys.stderr.write(
            "error: Node.js >= 22.5 not found on PATH (required by the index engine).\n"
        )
        sys.exit(2)
    return exe


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    engine = os.path.join(script_dir, "locate_bug.mjs")
    node = _node_path()
    argv = [node, engine] + sys.argv[1:]
    proc = subprocess.run(argv, cwd=os.getcwd())
    sys.exit(proc.returncode)


if __name__ == "__main__":
    main()
