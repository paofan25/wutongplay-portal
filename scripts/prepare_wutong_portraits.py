from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite\public\assets\kawaii")
ROLES_DIR = OUT_DIR / "roles"
ROLES_DIR.mkdir(parents=True, exist_ok=True)

SOURCES = [
    (r"F:\Wutong_Emergent_Worlds\staging\aether_foundry\chars3d\previews\chiffon_02_closeup_talk.png", "#FFE6EE"),
    (r"F:\Wutong_Emergent_Worlds\staging\aether_foundry\chars3d\previews\sapphy_02_closeup_talk.png", "#DFF1FF"),
    (r"F:\Wutong_Emergent_Worlds\staging\aether_foundry\chars3d\previews\iris_02_closeup_talk.png", "#FEF3C7"),
    (r"F:\Wutong_Emergent_Worlds\staging\aether_foundry\chars3d\previews\kikyo_02_closeup_talk.png", "#EDE9FE"),
    (r"F:\Wutong_Emergent_Worlds\staging\aether_foundry\chars3d\previews\snowhavoc_02_closeup_talk.png", "#D1FAE5"),
    (r"F:\Wutong_Emergent_Worlds\staging\ashrain_colony\chars3d\previews\lime_02_closeup_talk.png", "#FCE7F3"),
    (r"F:\Wutong_Emergent_Worlds\staging\ashrain_colony\chars3d\previews\marycia_02_closeup_talk.png", "#E0F2FE"),
    (r"F:\Wutong_Emergent_Worlds\staging\ashrain_colony\chars3d\previews\avzomend_02_closeup_talk.png", "#FFEDD5"),
]


def remove_bg_floodfill(img: Image.Image, tol: int = 34) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    bg = px[0, 0][:3]
    visited = bytearray(w * h)
    q = deque()
    for sx, sy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        q.append((sx, sy))
        visited[sy * w + sx] = 1

    while q:
        x, y = q.popleft()
        r, g, b, _ = px[x, y]
        if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) <= tol:
            px[x, y] = (r, g, b, 0)
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    idx = ny * w + nx
                    if not visited[idx]:
                        visited[idx] = 1
                        q.append((nx, ny))
    return rgba


def main() -> None:
    # 1. Hero Chiffon Cutout
    hero_src = Path(SOURCES[0][0])
    hero_img = Image.open(hero_src)
    hero_cut = remove_bg_floodfill(hero_img, tol=36)
    bbox = hero_cut.getbbox()
    if bbox:
        hero_cut = hero_cut.crop(bbox)
    hero_cut.thumbnail((560, 560), Image.Resampling.LANCZOS)
    hero_cut.save(OUT_DIR / "hero_chiffon_cutout.png")

    # 2. 8 Pastel Role Portraits (320x320)
    for idx, (src_str, hex_bg) in enumerate(SOURCES, start=1):
        src = Path(src_str)
        if not src.exists():
            print(f"MISSING: {src}")
            continue
        im = remove_bg_floodfill(Image.open(src), tol=36)
        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)
        canvas = Image.new("RGBA", (320, 320), hex_bg)
        draw = ImageDraw.Draw(canvas)
        # Subtle halftone-like pastel dots
        for gx in range(16, 320, 28):
            for gy in range(16, 320, 28):
                draw.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill=(255, 255, 255, 110))
        im.thumbnail((296, 296), Image.Resampling.LANCZOS)
        ox = (320 - im.width) // 2
        oy = 320 - im.height
        canvas.alpha_composite(im, (ox, max(0, oy)))
        canvas.convert("RGB").save(ROLES_DIR / f"role_{idx}.png", quality=92)

    print("Prepared hero_chiffon_cutout.png and 8 role PNGs.")


if __name__ == "__main__":
    main()
