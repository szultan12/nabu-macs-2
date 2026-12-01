"""Syntax validation only: does not import Home Assistant or write bytecode."""
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "custom_components" / "nabu_macs"
files = sorted(root.glob("*.py"))
for source in files:
    compile(source.read_text(encoding="utf-8-sig"), str(source), "exec")
print(f"Python syntax OK: {len(files)} files (Home Assistant runtime not tested)")
