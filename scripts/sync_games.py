import json
import os
import re
import shutil
from pathlib import Path

PORTAL_DIR = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite")
DATA_DIR = PORTAL_DIR / "data"
ASSETS_DIR = PORTAL_DIR / "public" / "assets" / "games"

DATA_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_DIR.mkdir(parents=True, exist_ok=True)


def clean_text(s: str) -> str:
    return re.sub(r"[`*_]", "", s or "").strip()


def make_svg_cover(slug: str, title: str, collection: str, dimension: str, dest: Path) -> None:
    palette = {
        "1小时精品矩阵": ("#1e293b", "#f97316", "#fbbf24"),
        "长篇剧情殿堂": ("#1e1b4b", "#8b5cf6", "#38bdf8"),
        "涌现无限世界": ("#0f172a", "#10b981", "#34d399"),
        "牌组与阈限空间": ("#18181b", "#ec4899", "#f43f5e"),
        "2D百变剧场": ("#271722", "#e11d48", "#fb7185"),
        "梧桐独立大世界": ("#0c192c", "#0ea5e9", "#38bdf8"),
        "经典重制典藏": ("#1c1917", "#eab308", "#facc15"),
    }.get(collection, ("#0f172a", "#3b82f6", "#60a5fa"))
    bg, c1, c2 = palette
    safe_title = title.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    safe_col = collection.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="{bg}"/>
      <stop offset="100%" stop-color="#090d16"/>
    </linearGradient>
    <radialGradient id="glow" cx="75%" cy="25%" r="60%">
      <stop offset="0%" stop-color="{c1}" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="{bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="400" fill="url(#g)"/>
  <rect width="640" height="400" fill="url(#glow)"/>
  <circle cx="520" cy="90" r="95" fill="{c1}" fill-opacity="0.16"/>
  <circle cx="110" cy="330" r="120" fill="{c2}" fill-opacity="0.1"/>
  <rect x="36" y="36" width="140" height="30" rx="15" fill="{c1}" fill-opacity="0.9"/>
  <text x="106" y="56" text-anchor="middle" fill="#fff" font-family="system-ui, sans-serif" font-size="13" font-weight="700">{safe_col}</text>
  <rect x="530" y="36" width="74" height="30" rx="8" fill="#ffffff" fill-opacity="0.15"/>
  <text x="567" y="56" text-anchor="middle" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="13" font-weight="700">{dimension}</text>
  <text x="36" y="210" fill="#ffffff" font-family="system-ui, sans-serif" font-size="30" font-weight="800">{safe_title[:18]}</text>
  <text x="36" y="250" fill="#cbd5e1" font-family="system-ui, sans-serif" font-size="16">{slug}</text>
  <rect x="36" y="318" width="160" height="4" rx="2" fill="{c2}"/>
  <text x="36" y="352" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="13">Wutong Indie Studio · Official Build</text>
</svg>'''
    dest.write_text(svg, encoding="utf-8")


def copy_media(slug: str, title: str, collection: str, dimension: str, candidates: list[Path]) -> tuple[str, list[str]]:
    game_asset_dir = ASSETS_DIR / slug
    game_asset_dir.mkdir(parents=True, exist_ok=True)
    valid = [p for p in candidates if p and p.exists() and p.is_file() and p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}]
    seen = set()
    unique = []
    for p in valid:
        rp = str(p.resolve())
        if rp not in seen:
            seen.add(rp)
            unique.append(p)
        if len(unique) >= 4:
            break

    if not unique:
        svg_path = game_asset_dir / "cover.svg"
        make_svg_cover(slug, title, collection, dimension, svg_path)
        url = f"/assets/games/{slug}/cover.svg"
        return url, [url]

    urls = []
    for idx, src in enumerate(unique):
        ext = src.suffix.lower()
        name = f"cover{ext}" if idx == 0 else f"shot_{idx}{ext}"
        dst = game_asset_dir / name
        if not dst.exists() or dst.stat().st_size != src.stat().st_size:
            shutil.copy2(src, dst)
        urls.append(f"/assets/games/{slug}/{name}")
    return urls[0], urls


def parse_md_table(path: Path) -> list[list[str]]:
    if not path.exists():
        return []
    rows = []
    for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = line.strip()
        if not line.startswith("|") or line.startswith("| ---") or line.startswith("|---") or line.startswith("| :---"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        rows.append(cells)
    return rows[1:] if len(rows) > 1 else []


def find_zip_size_mb(zip_path: Path | None) -> float:
    if zip_path and zip_path.exists() and zip_path.is_file():
        return round(zip_path.stat().st_size / (1024 * 1024), 2)
    return 0.0


def first_existing(paths: list[Path]) -> Path | None:
    for p in paths:
        if p.exists():
            return p
    return None


def main() -> None:
    games = []

    # 1. Indie_1h_Matrix_Factory
    f1 = Path(r"F:\Indie_1h_Matrix_Factory")
    for row in parse_md_table(f1 / "CATALOG.md"):
        if len(row) < 12:
            continue
        gid, slug, mode, genre, title_zh, title_en, _, target_len, qa_status, _, updated, notes = row[:12]
        if "held" in row[9].lower():
            continue
        gdir = f1 / "games" / f"{gid}_{slug}"
        media_dir = gdir / "media"
        qa_dir = gdir / "qa_captures"
        candidates = [
            media_dir / "itch_cover_630x500.png",
            media_dir / "bilibili_cover_1920x1080.png",
            media_dir / "square_icon_512x512.png",
        ]
        if qa_dir.exists():
            candidates.extend(sorted(qa_dir.glob("*.png"))[:4])
        cover_url, shots = copy_media(slug, title_zh, "1小时精品矩阵", mode, candidates)

        zip_candidates = list((gdir / "dist" / "cn_direct").glob("*.zip")) if (gdir / "dist" / "cn_direct").exists() else []
        if not zip_candidates and (gdir / "dist" / "itch").exists():
            zip_candidates = list((gdir / "dist" / "itch").glob("*.zip"))
        zip_path = zip_candidates[0] if zip_candidates else None
        webgl_dir = gdir / "builds" / "webgl_mobile"
        if not (webgl_dir / "index.html").exists():
            webgl_dir = gdir / "builds" / "webgl_base"
        webgl_ok = (webgl_dir / "index.html").exists()

        games.append({
            "id": f"1h-{gid}",
            "slug": slug,
            "title_zh": clean_text(title_zh),
            "title_en": clean_text(title_en),
            "collection": "1小时精品矩阵",
            "dimension": mode,
            "genre": clean_text(genre),
            "playtime": "60 分钟精选",
            "summary_zh": f"{clean_text(title_zh)} 是一款节奏紧凑的 {mode} {clean_text(genre)} 独立游戏，完整单局约 1 小时，支持 Windows 64位离线畅玩与 WebGL 网页试玩。",
            "summary_en": f"{clean_text(title_en)} is a focused 60-minute {mode} {clean_text(genre)} indie game.",
            "tags": [mode, "60分钟精品", "WebGL可玩" if webgl_ok else "单机买断"],
            "cover_url": cover_url,
            "screenshots": shots,
            "price_cny": 0 if webgl_ok else 12,
            "price_usd": 0 if webgl_ok else 2.99,
            "free_trial": bool(webgl_ok),
            "file_size_mb": find_zip_size_mb(zip_path) or 29.5,
            "sha256": "",
            "local_zip_path": str(zip_path) if zip_path else "",
            "external_download_url": "",
            "local_webgl_dir": str(webgl_dir) if webgl_ok else "",
            "webgl_playable": webgl_ok,
            "featured": gid in {"001", "002", "003", "005"},
            "updated_at": updated,
        })

    # 2. Itch_Story_Pipeline
    f2 = Path(r"F:\Itch_Story_Pipeline")
    for row in parse_md_table(f2 / "CATALOG.md"):
        if len(row) < 10:
            continue
        completed, gid, dim, title_zh, title_en, slug, volume, _, _, _ = row[:10]
        slug_clean = clean_text(slug)
        gdir = f2 / "games" / slug_clean
        candidates = []
        for sub in ["blender/renders", "visual_art", "media", "qa_screenshots", "screenshots"]:
            sd = gdir / sub
            if sd.exists():
                candidates.extend(sorted(sd.glob("*.png"))[:4])
        cover_url, shots = copy_media(slug_clean.lower(), clean_text(title_zh), "长篇剧情殿堂", dim, candidates)
        zip_candidates = list((gdir / "dist").glob("*win64*.zip")) if (gdir / "dist").exists() else []
        if not zip_candidates:
            zip_candidates = list(gdir.glob("*win64*.zip"))
        zip_path = zip_candidates[0] if zip_candidates else None
        webgl_dir = gdir / "builds" / "webgl"
        if not (webgl_dir / "index.html").exists():
            webgl_dir = gdir / "builds" / "webgl_base"
        webgl_ok = (webgl_dir / "index.html").exists()

        games.append({
            "id": f"story-{gid}",
            "slug": slug_clean.lower(),
            "title_zh": clean_text(title_zh).strip("《》"),
            "title_en": clean_text(title_en),
            "collection": "长篇剧情殿堂",
            "dimension": dim,
            "genre": "长篇叙事 / 悬疑剧情",
            "playtime": "4.5 - 5.2 小时",
            "summary_zh": f"长篇多结局叙事作品（{clean_text(volume)}），包含 8 幕主线、4 大结局与精美场景演出。",
            "summary_en": f"Long-form narrative adventure ({clean_text(title_en)}) with 8 acts and 4 endings.",
            "tags": [dim, "长篇剧情", "多结局"],
            "cover_url": cover_url,
            "screenshots": shots,
            "price_cny": 28,
            "price_usd": 4.99,
            "file_size_mb": find_zip_size_mb(zip_path) or 75.0,
            "sha256": "",
            "local_zip_path": str(zip_path) if zip_path else "",
            "external_download_url": "",
            "local_webgl_dir": str(webgl_dir) if webgl_ok else "",
            "webgl_playable": webgl_ok,
            "featured": gid in {"01", "02"},
            "updated_at": completed,
        })

    # 3. Wutong_Emergent_Worlds
    f3 = Path(r"F:\Wutong_Emergent_Worlds")
    for row in parse_md_table(f3 / "CATALOG.md"):
        if len(row) < 12:
            continue
        gid, title_zh, slug, archetype, inspired, scenes, rules, cast, qa, zip_rel, size_str, sha = row[:12]
        slug_clean = clean_text(slug)
        zip_path = f3 / clean_text(zip_rel)
        cache_dir = Path(r"F:\Wutong_Story_Worlds\dashboard\data\exe_cache\wutong_emergent") / gid / "预览截图"
        staging_dir = f3 / "staging" / slug_clean
        candidates = []
        if cache_dir.exists():
            candidates.extend(sorted(cache_dir.glob("*.png"))[:4])
        if staging_dir.exists():
            candidates.extend(sorted(staging_dir.rglob("*.png"))[:4])
        cover_url, shots = copy_media(slug_clean, clean_text(title_zh), "涌现无限世界", "3D", candidates)
        games.append({
            "id": f"emergent-{gid}",
            "slug": slug_clean,
            "title_zh": clean_text(title_zh),
            "title_en": slug_clean.replace("_", " ").title(),
            "collection": "涌现无限世界",
            "dimension": "3D",
            "genre": f"涌现沙盒 ({clean_text(inspired)})",
            "playtime": "无限重玩 / 沙盒",
            "summary_zh": f"灵感源自 {clean_text(inspired)}，内置 {rules} 条涌现规则与 5 位梧桐角色，100% 纯离线零内购。",
            "summary_en": f"Emergent sandbox inspired by {clean_text(inspired)} with {rules} systemic rules.",
            "tags": ["3D", "涌现沙盒", "纯离线"],
            "cover_url": cover_url,
            "screenshots": shots,
            "price_cny": 36,
            "price_usd": 6.99,
            "file_size_mb": find_zip_size_mb(zip_path) or 450.0,
            "sha256": clean_text(sha),
            "local_zip_path": str(zip_path) if zip_path.exists() else "",
            "external_download_url": "",
            "local_webgl_dir": "",
            "webgl_playable": False,
            "featured": True,
            "updated_at": row[12] if len(row) > 12 else "",
        })

    # 4. Liminal_Deck_Mirror_Factory
    f4 = Path(r"F:\Liminal_Deck_Mirror_Factory")
    for row in parse_md_table(f4 / "CATALOG.md"):
        if len(row) < 10:
            continue
        gid, slug, theme, titles, unity_ver, qa, zip_str, size_bytes, sha, completed = row[:10]
        slug_clean = clean_text(slug)
        title_zh = clean_text(titles).split("/")[0].strip("《》 ")
        title_en = clean_text(titles).split("/")[1].strip() if "/" in titles else slug_clean
        zip_path = Path(clean_text(zip_str))
        qa_dir = f4 / "artifacts" / slug_clean / "qa_screenshots"
        candidates = sorted(qa_dir.glob("*.png"))[:4] if qa_dir.exists() else []
        cover_url, shots = copy_media(slug_clean, title_zh, "牌组与阈限空间", "3D", candidates)
        games.append({
            "id": f"liminal-{gid}",
            "slug": slug_clean,
            "title_zh": title_zh,
            "title_en": title_en,
            "collection": "牌组与阈限空间",
            "dimension": "3D",
            "genre": clean_text(theme),
            "playtime": "1.5 - 2.5 小时",
            "summary_zh": f"融合牌组构筑、超阈限错视或镜面穿梭机制的独立作品（Unity {clean_text(unity_ver)} 实机验证）。",
            "summary_en": f"{title_en} — experimental deckbuilder / liminal space game.",
            "tags": ["3D", "阈限空间", "牌组构筑"],
            "cover_url": cover_url,
            "screenshots": shots,
            "price_cny": 18,
            "price_usd": 3.99,
            "file_size_mb": find_zip_size_mb(zip_path) or 55.0,
            "sha256": clean_text(sha),
            "local_zip_path": str(zip_path) if zip_path.exists() else "",
            "external_download_url": "",
            "local_webgl_dir": "",
            "webgl_playable": False,
            "featured": gid in {"001", "002"},
            "updated_at": completed,
        })

    # 5. Slaughter2D_Unity_Pipeline
    f5 = Path(r"F:\Slaughter2D_Unity_Pipeline")
    for row in parse_md_table(f5 / "CATALOG.md"):
        if len(row) < 10:
            continue
        gid, titles, tone, chapters, playtime, qa, zip_str, size_bytes, sha, completed = row[:10]
        title_zh = clean_text(titles).split("/")[0].strip("《》 ")
        title_en = clean_text(titles).split("/")[1].strip() if "/" in titles else f"Slaughter2D-{gid}"
        zip_path = Path(clean_text(zip_str))
        slug_clean = zip_path.stem.split("_Win64")[0].lower()
        art_dir = f5 / "artifacts" / slug_clean
        candidates = sorted(art_dir.rglob("*.png"))[:4] if art_dir.exists() else []
        cover_url, shots = copy_media(slug_clean, title_zh, "2D百变剧场", "2D", candidates)
        games.append({
            "id": f"sl2d-{gid}",
            "slug": slug_clean,
            "title_zh": title_zh,
            "title_en": title_en,
            "collection": "2D百变剧场",
            "dimension": "2D",
            "genre": f"2D 解谜探索 ({clean_text(tone)})",
            "playtime": clean_text(playtime),
            "summary_zh": f"包含 {clean_text(chapters)} 的完整 2D 主题探索解谜作品。",
            "summary_en": f"{title_en} — 2D atmospheric puzzle adventure.",
            "tags": ["2D", "解谜探索", clean_text(tone)],
            "cover_url": cover_url,
            "screenshots": shots,
            "price_cny": 18,
            "price_usd": 3.99,
            "file_size_mb": find_zip_size_mb(zip_path) or 72.0,
            "sha256": clean_text(sha),
            "local_zip_path": str(zip_path) if zip_path.exists() else "",
            "external_download_url": "",
            "local_webgl_dir": "",
            "webgl_playable": False,
            "featured": False,
            "updated_at": completed,
        })

    # 6. Wutong_Indie_Worlds
    f6 = Path(r"F:\Wutong_Indie_Worlds")
    for row in parse_md_table(f6 / "CATALOG.md"):
        if len(row) < 9:
            continue
        gid, title_zh, proto, mechs, scenes, mins, cast, status, sha = row[:9]
        if "待制作" in status:
            continue
        m = re.search(r"\((file:///[^)]+)\)", status)
        zip_path = Path(m.group(1).replace("file:///", "")) if m else None
        slug_clean = zip_path.stem.lower() if zip_path else f"wutong-indie-{gid}"
        qa_dir = f6 / "staging" / ("abyss_bistro" if gid == "001" else "parallax_belfry") / "qa_screenshots"
        candidates = sorted(qa_dir.glob("*.png"))[:4] if qa_dir.exists() else []
        cover_url, shots = copy_media(slug_clean, clean_text(title_zh), "梧桐独立大世界", "3D", candidates)
        games.append({
            "id": f"windie-{gid}",
            "slug": slug_clean,
            "title_zh": clean_text(title_zh),
            "title_en": slug_clean.replace("_", " ").title(),
            "collection": "梧桐独立大世界",
            "dimension": "3D",
            "genre": "3D 复合玩法大世界",
            "playtime": f"{clean_text(mins)} 分钟",
            "summary_zh": f"融合 {clean_text(proto)} 的 4 小时以上体量 3D 独立大世界。",
            "summary_en": f"{clean_text(title_zh)} — 4+ hour 3D indie world.",
            "tags": ["3D", "大世界", "纯离线"],
            "cover_url": cover_url,
            "screenshots": shots,
            "price_cny": 42,
            "price_usd": 7.99,
            "file_size_mb": find_zip_size_mb(zip_path) or 800.0,
            "sha256": clean_text(sha),
            "local_zip_path": str(zip_path) if zip_path and zip_path.exists() else "",
            "external_download_url": "",
            "local_webgl_dir": "",
            "webgl_playable": False,
            "featured": True,
            "updated_at": "2026-12-27",
        })

    # 7. Wutong_Story_Worlds
    f7 = Path(r"F:\Wutong_Story_Worlds")
    for row in parse_md_table(f7 / "CATALOG.md"):
        if len(row) < 11:
            continue
        gid, title_zh, genre, scenes, playtime, cast, qa, zip_str, size_str, sha, completed = row[:11]
        zip_path = Path(clean_text(zip_str))
        slug_clean = zip_path.stem.lower()
        cover_url, shots = copy_media(slug_clean, clean_text(title_zh), "长篇剧情殿堂", "3D", [])
        games.append({
            "id": f"wstory-{gid}",
            "slug": slug_clean,
            "title_zh": clean_text(title_zh),
            "title_en": "Clockwork Lantern Pavilion",
            "collection": "长篇剧情殿堂",
            "dimension": "3D",
            "genre": clean_text(genre),
            "playtime": "6 小时+",
            "summary_zh": f"62,892 字长篇悬疑奇谭，6 位梧桐角色出演，支持多周目探索。",
            "summary_en": "Clockwork Lantern Pavilion — 6-hour mystery adventure.",
            "tags": ["3D", "悬疑奇谭", "长篇剧情"],
            "cover_url": cover_url,
            "screenshots": shots,
            "price_cny": 38,
            "price_usd": 6.99,
            "file_size_mb": find_zip_size_mb(zip_path) or 500.15,
            "sha256": clean_text(sha),
            "local_zip_path": str(zip_path) if zip_path.exists() else "",
            "external_download_url": "",
            "local_webgl_dir": "",
            "webgl_playable": False,
            "featured": True,
            "updated_at": completed,
        })

    out_path = DATA_DIR / "games.json"
    out_path.write_text(json.dumps(games, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Synced {len(games)} games -> {out_path}")


if __name__ == "__main__":
    main()
