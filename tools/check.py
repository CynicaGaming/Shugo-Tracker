"""
Every offline test, in the order CI runs them: python tools/check.py   (--fast: skip the window click-through)

  1. core      Python tests: the core, its contract with the window, Nearby replays of real recordings, Android
  2. window    node --test: the window's helpers, the updater, which pages count as the app's own
  3. ui        the real app clicked through in demo mode (needs `npm install` and Playwright in desktop/;
               on Linux it runs under xvfb-run)

Live NCSOFT checks, the exe build and the Windows-only checks run in CI (docs/TESTING.md).
"""
import os
import shutil
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DESKTOP = os.path.join(ROOT, "desktop")


def run(name, cmd, cwd=ROOT):
    t = time.time()
    print(f"\n── {name}: {' '.join(cmd)}", flush=True)
    ok = subprocess.run(cmd, cwd=cwd, shell=os.name == "nt").returncode == 0
    print(f"── {name}: {'passed' if ok else 'FAILED'} ({time.time() - t:.0f} s)", flush=True)
    return ok


def main() -> int:
    results = {"core": run("core", [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."]),
               "window": run("window", ["npm", "test"], DESKTOP)}
    if "--fast" not in sys.argv:
        if not os.path.isdir(os.path.join(DESKTOP, "node_modules", "playwright")):
            print("\n── ui: skipped (cd desktop && npm install && npm install --no-save playwright@1.65.1)")
            results["ui"] = None
        else:
            shutil.rmtree(os.path.join(ROOT, ".dev-app"), ignore_errors=True)       # a clean demo app folder
            cmd = ["npm", "run", "test:ui"]
            if sys.platform.startswith("linux") and not os.environ.get("DISPLAY"):
                cmd = ["xvfb-run", "-a", *cmd]
            results["ui"] = run("ui", cmd, DESKTOP)
    print("\n" + "  ".join(f"{k}: {'ok' if v else 'skipped' if v is None else 'FAILED'}" for k, v in results.items()))
    return 0 if all(v is not False for v in results.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
