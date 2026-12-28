const UA = "WutongPlayClub/1.0 (support@wutongplay.top)";
const vrcCache = new Map();
const CACHE_TTL_MS = 30 * 60 * 1000;

export function extractVrcEntity(input) {
  const s = String(input || "").trim();
  const m = s.match(/\b(wrld|usr|avtr|grp)_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i);
  if (!m) return null;
  const prefix = m[1].toLowerCase();
  const id = `${prefix}_${m[2].toLowerCase()}`;
  const typeMap = { wrld: "world", usr: "user", avtr: "avatar", grp: "group" };
  return { type: typeMap[prefix], id };
}

export function isAllowedVrcImgUrl(url) {
  const s = String(url || "").trim();
  return (
    s.startsWith("https://api.vrchat.cloud/api/1/image/") ||
    s.startsWith("https://d348imysud55la.cloudfront.net/")
  );
}

function proxyImg(url) {
  if (!url) return "";
  if (isAllowedVrcImgUrl(url)) return `/api/vrc/img?url=${encodeURIComponent(url)}`;
  return url;
}

export async function parseVrcInput(input) {
  const entity = extractVrcEntity(input);
  if (!entity) return { ok: false, error: "未识别到有效的 VRChat ID 或链接（支持 wrld_ / usr_ / avtr_ / grp_）" };

  const cached = vrcCache.get(entity.id);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const web_url = `https://vrchat.com/home/${entity.type}/${entity.id}`;
  const launch_url = entity.type === "world" ? `https://vrchat.com/home/launch?worldId=${entity.id}` : web_url;

  const fallback = {
    ok: true,
    type: entity.type,
    id: entity.id,
    title: entity.type === "world" ? "VRChat 世界" : entity.type === "user" ? "VRChat 玩家" : entity.type === "avatar" ? "VRChat Avatar" : "VRChat 群组",
    description: "点击直达 VRChat 官方页面查看详情",
    author: "",
    cover_url: "",
    platforms: ["PC"],
    capacity: 0,
    visits: 0,
    favorites: 0,
    tags: [],
    web_url,
    launch_url,
    resolved: false,
  };

  try {
    if (entity.type === "world") {
      const res = await fetch(`https://api.vrchat.cloud/api/1/worlds/${entity.id}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        const w = await res.json();
        const plats = new Set();
        for (const pkg of w.unityPackages || []) {
          if (pkg.platform === "standalonewindows") plats.add("PC");
          if (pkg.platform === "android") plats.add("Quest");
        }
        if (!plats.size) plats.add("PC");
        const data = {
          ok: true,
          type: "world",
          id: entity.id,
          title: w.name || fallback.title,
          description: String(w.description || "").slice(0, 220),
          author: w.authorName || "",
          cover_url: proxyImg(w.thumbnailImageUrl || w.imageUrl || ""),
          platforms: [...plats],
          capacity: Number(w.capacity || 0),
          visits: Number(w.visits || 0),
          favorites: Number(w.favorites || 0),
          tags: (w.tags || []).filter((t) => String(t).startsWith("author_tag_")).map((t) => t.replace("author_tag_", "")).slice(0, 5),
          web_url,
          launch_url,
          resolved: true,
        };
        vrcCache.set(entity.id, { ts: Date.now(), data });
        return data;
      }
    } else {
      const res = await fetch(web_url, {
        headers: { "User-Agent": UA, Accept: "text/html" },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const html = await res.text();
        const ogTitle = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i)?.[1];
        const ogDesc = html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i)?.[1];
        const ogImg = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i)?.[1];
        if (ogTitle) {
          const data = {
            ...fallback,
            title: ogTitle.replace(/\s*-\s*VRChat$/i, "").trim(),
            description: (ogDesc || fallback.description).slice(0, 220),
            cover_url: proxyImg(ogImg || ""),
            resolved: true,
          };
          vrcCache.set(entity.id, { ts: Date.now(), data });
          return data;
        }
      }
    }
  } catch {}

  vrcCache.set(entity.id, { ts: Date.now() - CACHE_TTL_MS + 60000, data: fallback });
  return fallback;
}
