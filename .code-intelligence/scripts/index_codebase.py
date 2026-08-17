#!/usr/bin/env python3
"""
index_codebase.py — Code Intelligence indexer interface.

The analysis engine is implemented in `index_codebase.mjs` (zero-dependency
Node.js, uses only the built-in `node:sqlite`). This wrapper locates the Node
runtime and forwards all arguments, so the documented CLI works identically:

    python .code-intelligence/scripts/index_codebase.py full
    python .code-intelligence/scripts/index_codebase.py incremental
    python .code-intelligence/scripts/index_codebase.py validate
    python .code-intelligence/scripts/index_codebase.py query --symbol NAME
    python .code-intelligence/scripts/index_codebase.py query --file PATH
    python .code-intelligence/scripts/index_codebase.py impact --symbol NAME
    python .code-intelligence/scripts/index_codebase.py trace --from NODE --to NODE
    python .code-intelligence/scripts/index_codebase.py routes
    python .code-intelligence/scripts/index_codebase.py stats

Requirements: Python 3.6+ (any platform) and Node.js >= 22.5 (the project's
own runtime). No pip packages are needed.
"""

import os
import shutil
import subprocess
import sys


def _node_path():
    exe = os.environ.get("CI_NODE_BIN") or shutil.which("node")
    if not exe:
        sys.stderr.write(
            "error: Node.js >= 22.5 not found on PATH.\n"
            "This indexer is a Node.js tool (it uses the built-in node:sqlite).\n"
            "Install Node.js or set CI_NODE_BIN to the node executable.\n"
        )
        sys.exit(2)
    return exe


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    engine = os.path.join(script_dir, "index_codebase.mjs")
    node = _node_path()
    # Accept an explicit command ("full", "incremental", ...) or pass everything through.
    argv = [node, engine] + sys.argv[1:]
    proc = subprocess.run(argv, cwd=os.getcwd())
    sys.exit(proc.returncode)


if __name__ == "__main__":
    main()
