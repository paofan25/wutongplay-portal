from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite")
ROLES_DIR = ROOT / "public" / "assets" / "kawaii" / "roles"
OUT_DIR = ROOT / "public" / "assets" / "stickers"
OUT_DIR.mkdir(parents=True, exist_ok=True)
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

STICKERS = [
    ("stk_1.png", "role_1.png", "收到 OK~", "#E84A7F"),
    ("stk_2.png", "role_2.png", "细思极恐", "#2B8CE6"),
    ("stk_3.png", "role_3.png", "好厉害！", "#F5A623"),
    ("stk_4.png", "role_4.png", "喝茶吃瓜", "#10B981"),
    ("stk_5.png", "role_5.png", "你在说谎", "#6366F1"),
    ("stk_6.png", "role_6.png", "贴贴开心", "#EC4899"),
    ("stk_7.png", "role_7.png", "摸鱼中…", "#0EA5E9"),
    ("stk_8.png", "role_8.png", "破案啦！", "#EA580C"),
]


def main() -> None:
    f = ImageFont.truetype(FONT_BOLD, 22)
    for out_name, role_name, caption, color in STICKERS:
        src = ROLES_DIR / role_name
        canvas = Image.new("RGBA", (180, 180), (255, 255, 255, 0))
        with Image.open(src) as im:
            sq = im.convert("RGBA").resize((164, 164), Image.Resampling.LANCZOS)
            canvas.alpha_composite(sq, (8, 4))
        d = ImageDraw.Draw(canvas)
        d.rounded_rectangle((6, 2, 174, 174), radius=24, outline=color, width=4)
        d.rounded_rectangle((14, 134, 166, 170), radius=14, fill=color, outline="#FFFFFF", width=2)
        bbox = d.textbbox((0, 0), caption, font=f)
        tw = bbox[2] - bbox[0]
        d.text((90 - tw // 2, 138), caption, font=f, fill="#FFFFFF")
        canvas.save(OUT_DIR / out_name)
    print("Generated 8 kawaii stickers.")


if __name__ == "__main__":
    main()
