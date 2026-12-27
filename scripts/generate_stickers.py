from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite")
ROLES_DIR = ROOT / "public" / "assets" / "kawaii" / "roles"
OUT_DIR = ROOT / "public" / "assets" / "stickers"
OUT_DIR.mkdir(parents=True, exist_ok=True)
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

STICKERS = [
    # Pack 1: 日常互动 (1..8)
    ("stk_1.png", "role_1.png", "收到 OK~", "#E84A7F", False, False),
    ("stk_2.png", "role_2.png", "细思极恐", "#2B8CE6", False, False),
    ("stk_3.png", "role_3.png", "好厉害！", "#F5A623", False, False),
    ("stk_4.png", "role_4.png", "喝茶吃瓜", "#10B981", False, False),
    ("stk_5.png", "role_5.png", "你在说谎", "#6366F1", False, False),
    ("stk_6.png", "role_6.png", "贴贴开心", "#EC4899", False, False),
    ("stk_7.png", "role_7.png", "摸鱼中…", "#0EA5E9", False, False),
    ("stk_8.png", "role_8.png", "破案啦！", "#EA580C", False, False),
    # Pack 2: 推理吃瓜 (9..16)
    ("stk_9.png", "role_1.png", "暗中观察", "#D95B7A", True, False),
    ("stk_10.png", "role_2.png", "有破绽！", "#3B82F6", True, False),
    ("stk_11.png", "role_3.png", "投他出局", "#E11D48", True, False),
    ("stk_12.png", "role_4.png", "我真是好人", "#059669", True, False),
    ("stk_13.png", "role_5.png", "时间线不对", "#7C3AED", True, False),
    ("stk_14.png", "role_6.png", "大佬带带", "#DB2777", True, False),
    ("stk_15.png", "role_7.png", "问号？？？", "#0284C7", True, False),
    ("stk_16.png", "role_8.png", "复盘一下", "#D97706", True, False),
    # Pack 3: 趣味反应 (17..24)
    ("stk_17.png", "role_1.png", "冲鸭！", "#F43F5E", False, True),
    ("stk_18.png", "role_2.png", "社死现场", "#6366F1", False, True),
    ("stk_19.png", "role_3.png", "真香！", "#F59E0B", False, True),
    ("stk_20.png", "role_4.png", "笑死我了", "#10B981", False, True),
    ("stk_21.png", "role_5.png", "比心心", "#EC4899", False, True),
    ("stk_22.png", "role_6.png", "晚安好梦", "#8B5CF6", False, True),
    ("stk_23.png", "role_7.png", "干杯！", "#0EA5E9", False, True),
    ("stk_24.png", "role_8.png", "打卡成功", "#EA580C", False, True),
]


def main() -> None:
    f = ImageFont.truetype(FONT_BOLD, 21)
    for out_name, role_name, caption, color, flip, zoom in STICKERS:
        src = ROLES_DIR / role_name
        canvas = Image.new("RGBA", (180, 180), (255, 255, 255, 0))
        with Image.open(src) as im:
            sq = im.convert("RGBA")
            if flip:
                sq = sq.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            if zoom:
                w, h = sq.size
                sq = sq.crop((int(w * 0.1), int(h * 0.05), int(w * 0.9), int(h * 0.85)))
            sq = sq.resize((164, 164), Image.Resampling.LANCZOS)
            canvas.alpha_composite(sq, (8, 4))
        d = ImageDraw.Draw(canvas)
        d.rounded_rectangle((6, 2, 174, 174), radius=24, outline=color, width=4)
        d.rounded_rectangle((14, 134, 166, 170), radius=14, fill=color, outline="#FFFFFF", width=2)
        bbox = d.textbbox((0, 0), caption, font=f)
        tw = bbox[2] - bbox[0]
        d.text((90 - tw // 2, 138), caption, font=f, fill="#FFFFFF")
        canvas.save(OUT_DIR / out_name)
    print(f"Generated {len(STICKERS)} kawaii stickers.")


if __name__ == "__main__":
    main()
