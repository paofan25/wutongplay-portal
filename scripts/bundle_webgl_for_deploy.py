import json
import shutil
from pathlib import Path

ROOT = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite")
GAMES_JSON = ROOT / "data" / "games.json"
WEBGL_OUT = ROOT / "public" / "webgl"
WEBGL_OUT.mkdir(parents=True, exist_ok=True)


def main() -> None:
    games = json.loads(GAMES_JSON.read_text(encoding="utf-8"))
    bundled = 0
    for g in games:
        if not g.get("webgl_playable"):
            continue
        src = Path(g.get("local_webgl_dir", ""))
        if not src.exists() or not (src / "index.html").exists():
            continue
        dst = WEBGL_OUT / g["slug"]
        if dst.exists():
            shutil.rmtree(dst)
        dst.mkdir(parents=True, exist_ok=True)
        for item in src.iterdir():
            if item.is_file():
                shutil.copy2(item, dst / item.name)
            elif item.is_dir() and item.name in {"Build", "StreamingAssets", "TemplateData"}:
                shutil.copytree(item, dst / item.name)
        g["local_webgl_dir"] = f"public/webgl/{g['slug']}"
        bundled += 1

    GAMES_JSON.write_text(json.dumps(games, ensure_ascii=False, indent=2), encoding="utf-8")
    total_mb = sum(f.stat().st_size for f in WEBGL_OUT.rglob("*") if f.is_file()) / (1024 * 1024)
    print(f"Bundled {bundled} WebGL builds ({total_mb:.2f} MB) -> {WEBGL_OUT}")


if __name__ == "__main__":
    main()
