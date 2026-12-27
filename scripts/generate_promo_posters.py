from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite")
OUT_DIR = ROOT / "promo_posters"
OUT_DIR.mkdir(parents=True, exist_ok=True)

FONT_DISPLAY = r"C:\Windows\Fonts\STZHONGS.TTF"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_BODY = r"C:\Windows\Fonts\msyh.ttc"
FONT_MONO = r"C:\Windows\Fonts\CascadiaMono.ttf"

PAPER = "#FBF8F3"
PAPER_ALT = "#F3ECE6"
INK = "#1F2438"
INK_SOFT = "#5A6075"
SKY = "#2B8CE6"
SKY_SOFT = "#DFF1FF"
BERRY = "#E84A7F"
BERRY_SOFT = "#FFE8F0"
AMBER = "#F5A623"


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def remove_bg_floodfill(img: Image.Image, tol: int = 34) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    bg = px[0, 0][:3]
    visited = bytearray(w * h)
    q = deque([(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)])
    for sx, sy in list(q):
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
    bbox = rgba.getbbox()
    return rgba.crop(bbox) if bbox else rgba


def draw_paper_base(w: int, h: int, wm_text: str) -> Image.Image:
    im = Image.new("RGBA", (w, h), PAPER)
    d = ImageDraw.Draw(im)
    for x in range(28, w, 32):
        for y in range(28, h, 32):
            d.ellipse((x - 1, y - 1, x + 1, y + 1), fill=(31, 36, 56, 22))
    # Watermark
    wm_font = font(FONT_DISPLAY, int(min(w, h) * 0.24))
    d.text((w - 280, 20), wm_text, font=wm_font, fill=(31, 36, 56, 14))
    return im


def draw_panel(d: ImageDraw.ImageDraw, xy: tuple[int, int, int, int], fill="#FFFFFF", shadow=(31, 36, 56, 28), offset=8):
    x1, y1, x2, y2 = xy
    d.rectangle((x1 + offset, y1 + offset, x2 + offset, y2 + offset), fill=shadow)
    d.rectangle((x1, y1, x2, y2), fill=fill, outline=INK, width=3)


def draw_stamp(base: Image.Image, cx: int, cy: int, line1: str, line2: str, angle: int = -8):
    s = Image.new("RGBA", (200, 200), (0, 0, 0, 0))
    sd = ImageDraw.Draw(s)
    sd.ellipse((14, 14, 186, 186), fill="#FFFFFF", outline=BERRY, width=4)
    sd.ellipse((24, 24, 176, 176), outline=BERRY, width=2)
    f1 = font(FONT_BOLD, 22)
    f2 = font(FONT_MONO, 18)
    b1 = sd.textbbox((0, 0), line1, font=f1)
    b2 = sd.textbbox((0, 0), line2, font=f2)
    sd.text((100 - (b1[2] - b1[0]) // 2, 68), line1, font=f1, fill=BERRY)
    sd.text((100 - (b2[2] - b2[0]) // 2, 102), line2, font=f2, fill=INK)
    rot = s.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    base.alpha_composite(rot, (cx - rot.width // 2, cy - rot.height // 2))


def paste_cover(base: Image.Image, path: Path, xy: tuple[int, int, int, int]):
    x1, y1, x2, y2 = xy
    tw, th = x2 - x1, y2 - y1
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        scale = max(tw / rgb.width, th / rgb.height)
        nw, nh = int(rgb.width * scale), int(rgb.height * scale)
        rgb = rgb.resize((nw, nh), Image.Resampling.LANCZOS)
        left = (nw - tw) // 2
        top = (nh - th) // 2
        crop = rgb.crop((left, top, left + tw, top + th)).convert("RGBA")
        base.alpha_composite(crop, (x1, y1))


def collect_covers() -> list[Path]:
    games_dir = ROOT / "public" / "assets" / "games"
    preferred = [
        "ember-clock-survivor/cover.jpg",
        "sunstone-vault-dash/cover.jpg",
        "tidelantern-deckrun/cover.jpg",
        "mosstea-apothecary/cover.jpg",
        "001_abyssbistro/cover.jpg",
        "clockworkisles/cover.jpg",
        "aetherfoundry/cover.jpg",
        "velvet-rail-deck/cover.jpg",
    ]
    out = [games_dir / p for p in preferred if (games_dir / p).exists()]
    for p in sorted(games_dir.rglob("cover.jpg")):
        if p not in out:
            out.append(p)
        if len(out) >= 8:
            break
    return out


def main() -> None:
    covers = collect_covers()
    chiffon_cut = Image.open(ROOT / "public" / "assets" / "kawaii" / "hero_chiffon_cutout.png").convert("RGBA")
    sapphy_src = Path(r"F:\Wutong_Emergent_Worlds\staging\aether_foundry\chars3d\previews\sapphy_01_front_idle.png")
    sapphy_cut = remove_bg_floodfill(Image.open(sapphy_src), tol=36) if sapphy_src.exists() else chiffon_cut

    roles = [Image.open(ROOT / "public" / "assets" / "kawaii" / "roles" / f"role_{i}.png").convert("RGBA") for i in range(1, 9)]

    # 1. 01_banner_bilibili_1920x1080.png
    p1 = draw_paper_base(1920, 1080, "01")
    d1 = ImageDraw.Draw(p1)
    d1.text((80, 64), "ISSUE 01 // WUTONGPLAY.TOP OFFICIAL PORTAL", font=font(FONT_MONO, 24), fill=SKY)
    d1.text((80, 114), "聪明人的萌系游戏厅", font=font(FONT_DISPLAY, 86), fill=INK)
    d1.rectangle((80, 224, 520, 232), fill=BERRY)
    d1.text((80, 256), "39 款自研 2D/3D 独立游戏分发  ·  11 款 Unity WebGL 即点即玩", font=font(FONT_BOLD, 30), fill=INK_SOFT)
    d1.text((80, 304), "4 款内置网页推理派对  ·  玩家社区论坛  ·  萌系角色装扮", font=font(FONT_BODY, 28), fill=INK_SOFT)

    draw_panel(d1, (80, 380, 1040, 880), fill="#FFFFFF", shadow=(43, 140, 230, 55), offset=10)
    paste_cover(p1, covers[0], (83, 383, 1037, 810))
    d1.text((108, 828), "FEATURED // 余烬钟表匠 · 日耀石窟 · 潮灯牌律 · 苔茗药铺", font=font(FONT_BOLD, 24), fill=INK)

    draw_panel(d1, (80, 920, 540, 1005), fill=AMBER, offset=6)
    d1.text((120, 943), "立即访问  HTTPS://WUTONGPLAY.TOP", font=font(FONT_BOLD, 24), fill=INK)

    draw_panel(d1, (1120, 110, 1840, 980), fill=SKY_SOFT, shadow=(232, 74, 127, 45), offset=12)
    ch = chiffon_cut.copy()
    ch.thumbnail((740, 740), Image.Resampling.LANCZOS)
    p1.alpha_composite(ch, (1480 - ch.width // 2, 976 - ch.height))
    draw_stamp(p1, 1210, 210, "萌系推理社", "2026 LIVE")
    p1.convert("RGB").save(OUT_DIR / "01_banner_bilibili_1920x1080.png", quality=95)

    # 2. 02_poster_xiaohongshu_1200x1600.png
    p2 = draw_paper_base(1200, 1600, "02")
    d2 = ImageDraw.Draw(p2)
    d2.text((72, 64), "WUTONGPLAY.TOP // 独立游戏 × 推理派对", font=font(FONT_BOLD, 22), fill=BERRY)
    d2.text((72, 108), "把 39 款自研游戏", font=font(FONT_DISPLAY, 72), fill=INK)
    d2.text((72, 196), "装进萌系推理手账", font=font(FONT_DISPLAY, 72), fill=SKY)

    draw_panel(d2, (72, 310, 1128, 920), fill=BERRY_SOFT, offset=10)
    sp = sapphy_cut.copy()
    sp.thumbnail((560, 560), Image.Resampling.LANCZOS)
    p2.alpha_composite(sp, (850 - sp.width // 2, 916 - sp.height))
    d2.text((110, 360), "01 / 网页免下载即玩", font=font(FONT_BOLD, 34), fill=INK)
    d2.text((110, 415), "《午夜庄园：谁是卧底》", font=font(FONT_BODY, 26), fill=INK_SOFT)
    d2.text((110, 455), "《余烬钟表：60秒极速幸存》", font=font(FONT_BODY, 26), fill=INK_SOFT)
    d2.text((110, 530), "02 / 萌系角色档案志", font=font(FONT_BOLD, 34), fill=INK)
    d2.text((110, 585), "8 位梧桐角色头像 + 动态头像框", font=font(FONT_BODY, 26), fill=INK_SOFT)
    d2.text((110, 660), "03 / 玩家社区与晒图", font=font(FONT_BOLD, 34), fill=INK)
    d2.text((110, 715), "攻略评测 · 案件讨论 · 排行榜", font=font(FONT_BODY, 26), fill=INK_SOFT)

    for i in range(3):
        x1 = 72 + i * 362
        draw_panel(d2, (x1, 970, x1 + 332, 1280), fill="#FFFFFF", offset=6)
        paste_cover(p2, covers[i + 1], (x1 + 3, 973, x1 + 329, 1210))
        d2.text((x1 + 16, 1226), f"NO.0{i+1} // 实机精选", font=font(FONT_BOLD, 20), fill=INK)

    draw_panel(d2, (72, 1340, 1128, 1510), fill=INK, offset=8)
    d2.text((116, 1385), "WUTONGPLAY.TOP", font=font(FONT_MONO, 48), fill=AMBER)
    d2.text((116, 1448), "浏览器打开即玩 · 欢迎来推理论坛交流", font=font(FONT_BODY, 24), fill="#FFFFFF")
    draw_stamp(p2, 1020, 1340, "免费试玩", "NO.39")
    p2.convert("RGB").save(OUT_DIR / "02_poster_xiaohongshu_1200x1600.png", quality=95)

    # 3. 03_arcade_party_1920x1080.png
    p3 = draw_paper_base(1920, 1080, "03")
    d3 = ImageDraw.Draw(p3)
    d3.text((80, 60), "ARCADE & DEDUCTION // 打开浏览器就能玩", font=font(FONT_BOLD, 24), fill=BERRY)
    d3.text((80, 106), "在线游乐场 × 梧桐角色志", font=font(FONT_DISPLAY, 76), fill=INK)

    cards = [
        ("01", "午夜庄园：谁是卧底", "经典阵营推理 · 排查不在场证明", SKY_SOFT),
        ("02", "余烬钟表：极速幸存", "60秒动作肉鸽 · 排行榜冲榜", BERRY_SOFT),
        ("03", "潮灯牌律：深海速局", "回合制策略卡牌 · 三关连战", PAPER_ALT),
        ("04", "推理终端：密匙破译", "逻辑密码破译 · 8步极限挑战", SKY_SOFT),
    ]
    for idx, (num, title, desc, bg) in enumerate(cards):
        col, row = idx % 2, idx // 2
        x1, y1 = 80 + col * 550, 240 + row * 280
        draw_panel(d3, (x1, y1, x1 + 520, y1 + 250), fill=bg, offset=8)
        d3.text((x1 + 28, y1 + 28), f"GAME {num}", font=font(FONT_MONO, 22), fill=BERRY)
        d3.text((x1 + 28, y1 + 72), title, font=font(FONT_DISPLAY, 36), fill=INK)
        d3.text((x1 + 28, y1 + 136), desc, font=font(FONT_BODY, 24), fill=INK_SOFT)
        d3.text((x1 + 28, y1 + 190), ">> 网页免下载 · 支持成绩上传", font=font(FONT_BOLD, 20), fill=SKY)

    draw_panel(d3, (1210, 240, 1840, 990), fill="#FFFFFF", offset=10)
    d3.text((1250, 274), "8 位梧桐看板角色", font=font(FONT_DISPLAY, 34), fill=INK)
    for i, r in enumerate(roles):
        c, row = i % 2, i // 2
        rx, ry = 1265 + c * 280, 345 + row * 150
        p3.alpha_composite(r.resize((124, 124), Image.Resampling.LANCZOS), (rx, ry))
        d3.text((rx + 138, ry + 45), f"ROLE 0{i+1}", font=font(FONT_MONO, 20), fill=INK_SOFT)

    draw_panel(d3, (80, 830, 1150, 990), fill=INK, offset=8)
    d3.text((120, 872), "HTTPS://WUTONGPLAY.TOP/PLAY", font=font(FONT_MONO, 38), fill=AMBER)
    d3.text((120, 928), "更有 11 款自研 Unity WebGL 作品直接在线试玩", font=font(FONT_BODY, 24), fill="#FFFFFF")
    p3.convert("RGB").save(OUT_DIR / "03_arcade_party_1920x1080.png", quality=95)

    # 4. 04_game_matrix_1600x900.png
    p4 = draw_paper_base(1600, 900, "04")
    d4 = ImageDraw.Draw(p4)
    d4.text((64, 48), "WUTONG INDIE STUDIO // 39 GAMES DISTRIBUTION", font=font(FONT_MONO, 22), fill=SKY)
    d4.text((64, 88), "梧桐独立游戏分发矩阵", font=font(FONT_DISPLAY, 64), fill=INK)
    d4.text((64, 172), "1小时精品矩阵 · 长篇剧情殿堂 · 涌现无限世界 · 牌组与阈限空间", font=font(FONT_BODY, 26), fill=INK_SOFT)

    for i in range(6):
        c, row = i % 3, i // 3
        x1, y1 = 64 + c * 498, 240 + row * 270
        draw_panel(d4, (x1, y1, x1 + 472, y1 + 246), fill="#FFFFFF", offset=6)
        paste_cover(p4, covers[i % len(covers)], (x1 + 3, y1 + 3, x1 + 469, y1 + 243))

    draw_panel(d4, (64, 792, 1536, 862), fill=INK, offset=6)
    d4.text((96, 812), "WUTONGPLAY.TOP   |   SUPPORT@WUTONGPLAY.TOP   |   正版数字分发", font=font(FONT_BOLD, 24), fill="#FFFFFF")
    draw_stamp(p4, 1450, 120, "正版分发", "39 WORKS")
    p4.convert("RGB").save(OUT_DIR / "04_game_matrix_1600x900.png", quality=95)

    print("Generated all 4 promo posters.")


if __name__ == "__main__":
    main()
