from pathlib import Path
from PIL import Image

OUT = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite\public\assets\vrc")
OUT.mkdir(parents=True, exist_ok=True)


def make_svg(filename: str, title: str, subtitle: str, bg: str, accent: str):
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <rect width="640" height="400" fill="{bg}"/>
  <circle cx="510" cy="95" r="85" fill="{accent}" fill-opacity="0.18"/>
  <circle cx="120" cy="320" r="110" fill="{accent}" fill-opacity="0.12"/>
  <rect x="36" y="36" width="150" height="30" fill="#1F2438"/>
  <text x="111" y="56" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="700">VRChat World</text>
  <text x="36" y="190" fill="#1F2438" font-family="serif" font-size="34" font-weight="900">{title}</text>
  <text x="36" y="235" fill="#5A6075" font-family="sans-serif" font-size="18">{subtitle}</text>
  <rect x="36" y="280" width="120" height="5" fill="{accent}"/>
  <text x="36" y="340" fill="#1F2438" font-family="monospace" font-size="14">WUTONGPLAY.TOP // VRC</text>
</svg>'''
    (OUT / filename).write_text(svg, encoding="utf-8")


def main():
    dorm_cover = Path(r"F:\Dorm_Reconstruction\Room_01.png")
    if not dorm_cover.exists():
        dorm_cover = Path(r"F:\Dorm_Reconstruction\Previews\Room_01.png")
    if dorm_cover.exists():
        with Image.open(dorm_cover) as im:
            rgb = im.convert("RGB")
            if rgb.width > 960:
                rgb = rgb.resize((960, int(rgb.height * 960 / rgb.width)), Image.Resampling.LANCZOS)
            rgb.save(OUT / "dorm_cover.jpg", "JPEG", quality=82, optimize=True)

    dorm_360 = Path(r"F:\Dorm_Reconstruction\Room_360.jpg")
    if dorm_360.exists():
        with Image.open(dorm_360) as im:
            rgb = im.convert("RGB")
            if rgb.width > 2048:
                rgb = rgb.resize((2048, int(rgb.height * 2048 / rgb.width)), Image.Resampling.LANCZOS)
            rgb.save(OUT / "dorm_360.jpg", "JPEG", quality=80, optimize=True)

    make_svg("amberlake.svg", "琥珀湖畔暖锅小屋", "Amberlake Fondue · 休闲聚会", "#DFF1FF", "#2B8CE6")
    make_svg("cattree.svg", "猫爬架树屋世界", "ModelWorldCatTree · 奇幻探索", "#FFE8F0", "#E84A7F")
    make_svg("liminal.svg", "阈限空间回廊", "Liminal Space Room · 梦核探索", "#F3ECE6", "#1F2438")
    make_svg("bilibilihouse.svg", "2025 同好小屋", "Bilibili House · 温馨居所", "#E6F3FF", "#2B8CE6")
    make_svg("roko.svg", "ROKO 王国", "ROKO Kingdom · 奇幻探索", "#FEF3C7", "#F5A623")
    print("Prepared VRC assets.")


if __name__ == "__main__":
    main()
