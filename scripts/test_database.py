"""Run only against an explicitly selected isolated local LostLink instance."""

import os
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
subprocess.run(
    [
        "uv",
        "run",
        "--project",
        str(root / "services/ai"),
        "pytest",
        str(root / "supabase/tests"),
        "-q",
    ],
    cwd=root,
    env={**os.environ, "RUN_LOSTLINK_INTEGRATION": "1"},
    check=True,
)
