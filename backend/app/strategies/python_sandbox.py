"""
Isolated Subprocess Python Strategy Sandbox Runner.

Security design (Demo-ready isolated process):
  1. Static AST policy check runs BEFORE spawning any process (`os`, `sys`, `subprocess`,
     `socket`, `requests`, `eval`, `exec`, `open`, etc. are strictly blocked).
  2. Executes inside a separate child Python process with a hard wall-clock timeout.
  3. Restricted `__builtins__` and whitelisted `__import__` permitting ONLY `pandas`,
     `numpy`, and `math` (and their submodules).
  4. Never shares memory, DB sessions, or environment secrets with the FastAPI API process.
"""

import json
import os
import subprocess
import sys
import time
import pandas as pd

from app.strategies.catalogue import validate_python_strategy_code

_SANDBOX_HARNESS = r"""
import io
import json
import sys
import contextlib

ALLOWED_ROOTS = {"pandas", "numpy", "math"}

def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = name.split(".")[0]
    if root not in ALLOWED_ROOTS:
        raise ImportError(f"Module '{name}' is not permitted in QuantEdge sandbox.")
    return __import__(name, globals, locals, fromlist, level)

payload = json.loads(sys.stdin.read())
import pandas as pd
import numpy as np

df = pd.DataFrame(payload["rows"])
params = payload.get("params") or {}
source = payload["source_code"]

safe_builtins = {
    "abs": abs, "all": all, "any": any, "bool": bool, "dict": dict,
    "enumerate": enumerate, "float": float, "int": int, "len": len,
    "list": list, "max": max, "min": min, "range": range, "round": round,
    "set": set, "sorted": sorted, "str": str, "sum": sum, "tuple": tuple,
    "zip": zip, "print": print, "Exception": Exception,
    "ValueError": ValueError, "TypeError": TypeError, "KeyError": KeyError,
    "__import__": _safe_import,
}

ns = {"__builtins__": safe_builtins, "pd": pd, "np": np}
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    exec(compile(source, "<quantedge_user_strategy>", "exec"), ns, ns)
    fn = ns.get("generate_signals")
    if not callable(fn):
        raise ValueError("Missing callable generate_signals(df, params)")
    out = fn(df.copy(), params)

if not hasattr(out, "__len__") or len(out) != len(df):
    raise ValueError(f"generate_signals must return length {len(df)}, got {len(out) if hasattr(out, '__len__') else 'scalar'}")

signals = []
for v in list(out):
    try:
        iv = int(round(float(v)))
    except Exception:
        iv = 0
    if iv > 0:
        signals.append(1)
    elif iv < 0:
        signals.append(-1)
    else:
        signals.append(0)

logs = [ln for ln in buf.getvalue().splitlines() if ln.strip()][:25]
sys.stdout.write(json.dumps({"signals": signals, "logs": logs}))
"""


def execute_python_strategy_sandboxed(
    source_code: str,
    df: pd.DataFrame,
    params: dict | None = None,
    timeout_sec: float = 6.0,
) -> dict:
    """Validate and execute user Python strategy code in an isolated child process."""
    ast_check = validate_python_strategy_code(source_code)
    if not ast_check["valid"]:
        raise ValueError("AST security check failed: " + " | ".join(ast_check["errors"]))

    rows = [
        {
            "date": str(r["date"]),
            "open": float(r["open"]),
            "high": float(r["high"]),
            "low": float(r["low"]),
            "close": float(r["close"]),
            "volume": int(r.get("volume", 0)),
        }
        for _, r in df.iterrows()
    ]
    payload = json.dumps({"source_code": source_code, "rows": rows, "params": params or {}})

    minimal_env = {
        "PATH": os.environ.get("PATH", ""),
        "SYSTEMROOT": os.environ.get("SYSTEMROOT", ""),
        "TEMP": os.environ.get("TEMP", ""),
        "TMP": os.environ.get("TMP", ""),
        "PYTHONNOUSERSITE": "1",
    }

    t0 = time.perf_counter()
    try:
        proc = subprocess.run(
            [sys.executable, "-I", "-c", _SANDBOX_HARNESS],
            input=payload,
            capture_output=True,
            text=True,
            timeout=timeout_sec,
            env=minimal_env,
        )
    except subprocess.TimeoutExpired as exc:
        raise ValueError(f"Strategy execution timed out after {timeout_sec:.1f}s.") from exc

    runtime_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    if proc.returncode != 0:
        err_msg = (proc.stderr or proc.stdout or "Unknown sandbox execution error").strip()
        raise ValueError(f"Sandbox runtime error: {err_msg[-400:]}")

    data = json.loads(proc.stdout)
    signals = data["signals"]
    return {
        "signals": signals,
        "runtime_ms": runtime_ms,
        "buy_signals": sum(1 for s in signals if s == 1),
        "sell_signals": sum(1 for s in signals if s == -1),
        "logs": data.get("logs", []),
        "isolation": "Subprocess (-I) · Restricted Builtins · Whitelisted imports (pandas, numpy, math) · 6s timeout",
    }
