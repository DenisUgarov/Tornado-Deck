"""Номер версии Android: 0.5.0-beta.1 -> 50001, 0.5.0 -> 50099. Готовая версия всегда новее своих бета. То же правило в web/src/update.js."""
import re, sys
def code(v):
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?", v)
    if not m or int(m[2]) > 99 or int(m[3]) > 99 or (m[4] and not 0 < int(m[4]) < 99): raise SystemExit(f"неверная версия {v}")
    return int(m[1]) * 1000000 + int(m[2]) * 10000 + int(m[3]) * 100 + (int(m[4]) if m[4] else 99)
if __name__ == "__main__": print(code(sys.argv[1]))
