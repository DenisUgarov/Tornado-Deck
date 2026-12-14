"""Выпуск версии на GitHub: проверки, сборка, метка, файл. Без --publish только собирает и показывает, что будет выпущено."""
import json, pathlib, re, subprocess, sys
from version import code
W = pathlib.Path(__file__).resolve().parent; REPO = "DenisUgarov/Tornado-Deck"; APK = W / "android/out/Tornado-Deck.apk"
def run(*a, cwd=W, **k): print(">", *a); return subprocess.run(a, cwd=cwd, check=True, text=True, encoding="utf-8", **k)
def out(*a): return run(*a, stdout=subprocess.PIPE).stdout.strip()
v = json.loads((W / "web/package.json").read_text("utf-8"))["version"]; code(v); tag, beta = "v" + v, "-beta." in v
m = re.search(rf"^## {re.escape(v)}\n(.*?)(?=^## |\Z)", (W / "CHANGELOG.md").read_text("utf-8"), re.S | re.M)
if not m: sys.exit(f"в CHANGELOG.md нет раздела {v}")
if out("git", "status", "--porcelain"): sys.exit("есть несохранённые изменения")
if not (W / "android/debug.keystore").exists(): sys.exit("нет ключа подписи: с новым ключом обновление не установится")
run("node", "build.mjs", cwd=W / "web"); run("cmd", "/c", "npm test", cwd=W / "web", stdout=subprocess.DEVNULL); run(sys.executable, "test/ui.py", cwd=W / "web", stdout=subprocess.DEVNULL)
run(r"C:\Program Files\Git\bin\bash.exe", "android/build.sh")
print(f"\n{tag}{' бета' if beta else ''}, {APK.stat().st_size // 1024} КБ\n{m[1].strip()}\n")
if "--publish" not in sys.argv: sys.exit("Проверка пройдена. Выпустить: python release.py --publish")
run("git", "push", "origin", "main"); run("git", "tag", tag); run("git", "push", "origin", tag)
run("gh", "release", "create", tag, str(APK), "--repo", REPO, "--verify-tag", "--title", f"Tornado Deck {v}", "--notes", m[1].strip(), *(["--prerelease"] if beta else ["--latest"]))
