import json
from pathlib import Path
from PIL import Image

ROOT = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite")
GAMES_JSON = ROOT / "data" / "games.json"
GAMES_ASSETS = ROOT / "public" / "assets" / "games"

def main() -> None:
    converted = 0
    for png in GAMES_ASSETS.rglob("*.png"):
        jpg = png.with_suffix(".jpg")
        with Image.open(png) as im:
            rgb = im.convert("RGB")
            if rgb.width > 960:
                new_h = int(rgb.height * 960 / rgb.width)
                rgb = rgb.resize((960, new_h), Image.Resampling.LANCZOS)
            rgb.save(jpg, "JPEG", quality=82, optimize=True)
        png.unlink()
        converted += 1

    games = json.loads(GAMES_JSON.read_text(encoding="utf-8"))
    for g in games:
        if g.get("cover_url", "").endswith(".png"):
            g["cover_url"] = g["cover_url"][:-4] + ".jpg"
        g["screenshots"] = [
            (s[:-4] + ".jpg" if s.endswith(".png") else s)
            for s in g.get("screenshots", [])
        ]
    GAMES_JSON.write_text(json.dumps(games, ensure_ascii=False, indent=2), encoding="utf-8")

    scratch = ROOT / "home_grayscale_check.png"
    if scratch.exists():
        scratch.unlink()

    print(f"Optimized {converted} PNGs -> JPGs and updated games.json")

if __name__ == "__main__":
    main()
