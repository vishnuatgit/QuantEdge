"""Hardened Python Strategy Sandbox Runner (Subprocess + Optional Ephemeral Container).

Security layers:
  1. Defense-in-depth AST check (explicit allowlist `pandas`/`numpy`/`math`, source size &
     AST complexity caps, blocked dunder/frame escapes & dangerous builtins).
  2. When Docker or Podman is configured and reachable, runs inside an ephemeral unprivileged
     container (`--network=none --memory=256m --cpus=0.5 --pids-limit=64 --read-only
     --cap-drop=ALL --security-opt=no-new-privileges --user 65534:65534`).
  3. Otherwise runs inside an isolated child `python -I` subprocess with stripped environment,
     POSIX `resource` limits (when supported by OS), restricted builtins, and hard timeout.
  4. Never shares memory, DB sessions, or environment secrets with the FastAPI API process.
"""

import json
import os
import shutil
import subprocess
import sys
import time
import pandas as pd

from app.core.config import get_settings
from app.strategies.catalogue import (
    ALLOWED_STRATEGY_IMPORTS,
    MAX_STRATEGY_AST_NODES,
    MAX_STRATEGY_SOURCE_BYTES,
    validate_python_strategy_code,
)

CONTAINER_HARDENING_FLAGS = [
    "--rm",
    "-i",
    "--network=none",
    "--cpus=0.5",
    "--pids-limit=64",
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--user",
    "65534:65534",
]

_SANDBOX_HARNESS = r"""
import contextlib
import io
import json
import os
import sys

# Apply POSIX resource caps when running on Linux/macOS
# (minimum 512 MB virtual address floor allows OpenBLAS/NumPy virtual mappings while blocking memory bombs)
try:
    import resource
    cfg_mb = int(os.environ.get("QE_SANDBOX_MEM_MB", "512"))
    mem_bytes = max(512, cfg_mb) * 1024 * 1024
    resource.setrlimit(resource.RLIMIT_CPU, (5, 5))
    resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
except Exception:
    pass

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
    raise ValueError(
        f"generate_signals must return length {len(df)}, got "
        f"{len(out) if hasattr(out, '__len__') else 'scalar'}"
    )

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


def detect_container_runtime() -> str | None:
    """Return 'docker' or 'podman' if the CLI binary is present on PATH, else None."""
    for candidate in ("docker", "podman"):
        if shutil.which(candidate):
            return candidate
    return None


def _is_runtime_responsive(runtime: str) -> bool:
    try:
        res = subprocess.run(
            [runtime, "info"],
            capture_output=True,
            timeout=1.5,
            check=False,
        )
        return res.returncode == 0
    except Exception:
        return False


def _is_container_image_ready(runtime: str, image: str) -> bool:
    """Verify the sandbox image is already present locally before auto-selecting container mode."""
    try:
        res = subprocess.run(
            [runtime, "image", "inspect", image],
            capture_output=True,
            timeout=1.5,
            check=False,
        )
        return res.returncode == 0
    except Exception:
        return False


def build_container_sandbox_cmd(
    runtime: str,
    image: str = "python:3.11-slim",
    memory_mb: int = 256,
) -> list[str]:
    """Build hardened unprivileged ephemeral container command for isolated execution."""
    mem = max(64, int(memory_mb))
    return [
        runtime,
        "run",
        "--rm",
        "-i",
        "--network=none",
        f"--memory={mem}m",
        "--memory-swap",
        f"{mem}m",
        "--cpus=0.5",
        "--pids-limit=64",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--user",
        "65534:65534",
        "--tmpfs",
        "/tmp:rw,noexec,nosuid,size=32m",
        image,
        "python",
        "-I",
        "-c",
        _SANDBOX_HARNESS,
    ]


def get_sandbox_capabilities() -> dict:
    """Return truthful sandbox isolation configuration and runtime availability."""
    settings = get_settings()
    configured = settings.sandbox_runner_mode.strip().lower()
    detected = detect_container_runtime()
    active_backend = "subprocess"
    if configured in {"docker", "podman"}:
        active_backend = configured
    elif (
        configured == "auto"
        and detected
        and _is_runtime_responsive(detected)
        and _is_container_image_ready(detected, settings.sandbox_container_image)
    ):
        active_backend = detected

    return {
        "configured_mode": configured,
        "container_runtime_detected": detected,
        "active_backend": active_backend,
        "container_image": settings.sandbox_container_image,
        "memory_limit_mb": settings.sandbox_memory_limit_mb,
        "timeout_seconds": settings.sandbox_timeout_seconds,
        "allowed_imports": sorted(ALLOWED_STRATEGY_IMPORTS),
        "max_source_bytes": MAX_STRATEGY_SOURCE_BYTES,
        "max_ast_nodes": MAX_STRATEGY_AST_NODES,
        "container_hardening_flags": CONTAINER_HARDENING_FLAGS,
    }


def execute_python_strategy_sandboxed(
    source_code: str,
    df: pd.DataFrame,
    params: dict | None = None,
    timeout_sec: float | None = None,
) -> dict:
    """Validate and execute user Python strategy code inside an isolated runtime."""
    ast_check = validate_python_strategy_code(source_code)
    if not ast_check["valid"]:
        raise ValueError("AST security check failed: " + " | ".join(ast_check["errors"]))

    settings = get_settings()
    eff_timeout = timeout_sec if timeout_sec is not None else settings.sandbox_timeout_seconds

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
        "OPENBLAS_NUM_THREADS": "1",
        "OMP_NUM_THREADS": "1",
        "MKL_NUM_THREADS": "1",
        "QE_SANDBOX_MEM_MB": str(max(512, int(settings.sandbox_memory_limit_mb))),
    }

    mode = settings.sandbox_runner_mode.strip().lower()
    runner_mode = "subprocess"
    cmd = [sys.executable, "-I", "-c", _SANDBOX_HARNESS]

    if mode in {"docker", "podman"}:
        if not shutil.which(mode):
            raise ValueError(f"Configured sandbox runtime '{mode}' is not installed on this host.")
        runner_mode = mode
        cmd = build_container_sandbox_cmd(
            mode,
            image=settings.sandbox_container_image,
            memory_mb=settings.sandbox_memory_limit_mb,
        )
    elif mode == "auto":
        detected = detect_container_runtime()
        if (
            detected
            and _is_runtime_responsive(detected)
            and _is_container_image_ready(detected, settings.sandbox_container_image)
        ):
            runner_mode = detected
            cmd = build_container_sandbox_cmd(
                detected,
                image=settings.sandbox_container_image,
                memory_mb=settings.sandbox_memory_limit_mb,
            )

    t0 = time.perf_counter()
    try:
        proc = subprocess.run(
            cmd,
            input=payload,
            capture_output=True,
            text=True,
            timeout=eff_timeout,
            env=minimal_env,
        )
    except subprocess.TimeoutExpired as exc:
        raise ValueError(f"Strategy execution timed out after {eff_timeout:.1f}s.") from exc

    runtime_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    if proc.returncode != 0:
        err_msg = (proc.stderr or proc.stdout or "Unknown sandbox execution error").strip()
        raise ValueError(f"Sandbox runtime error: {err_msg[-400:]}")

    data = json.loads(proc.stdout)
    signals = data["signals"]
    isolation_desc = (
        f"Ephemeral {runner_mode} container (--network=none --memory={settings.sandbox_memory_limit_mb}m "
        f"--read-only --cap-drop=ALL --user 65534:65534) · {eff_timeout:.0f}s timeout"
        if runner_mode in {"docker", "podman"}
        else f"Subprocess (-I) · AST allowlist & dunder guard · Restricted Builtins · {eff_timeout:.0f}s timeout"
    )
    return {
        "signals": signals,
        "runtime_ms": runtime_ms,
        "buy_signals": sum(1 for s in signals if s == 1),
        "sell_signals": sum(1 for s in signals if s == -1),
        "logs": data.get("logs", []),
        "runner_mode": runner_mode,
        "isolation": isolation_desc,
    }
