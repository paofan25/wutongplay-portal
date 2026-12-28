const ALLOWED_VRC_IMG_HOSTS = new Set([
  "api.vrchat.cloud",
  "files.vrchat.cloud",
  "d348imysud55la.cloudfront.net",
  "assets.vrchat.com",
  "vrchat.com",
]);

const ENTITY_RE = /\b(wrld|usr|avtr|grp)_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const GROUP_SHORT_RE = /vrc\.group\/([A-Za-z0-9._-]{3,32})/i;

export function extractVrcEntity(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  const m = raw.match(ENTITY_RE);
  if (m) {
    const id = m[0];
    const prefix = m[1].toLowerCase();
    const type =
      prefix === "wrld" ? "world" : prefix === "usr" ? "user" : prefix === "avtr" ? "avatar" : "group";
    return { type, id };
  }
  const g = raw.match(GROUP_SHORT_RE);
  if (g) {
    return { type: "group_short", id: g[1] };
  }
  return null;
}

export function parseTrustRank(tags) {
  if (!Array.isArray(tags)) return "User";
  const set = new Set(tags.map((t) => String(t).toLowerCase()));
  if (set.has("system_trust_veteran")) return "Trusted";
  if (set.has("system_trust_trusted")) return "Known";
  if (set.has("system_trust_known")) return "User";
  if (set.has("system_trust_basic")) return "New User";
  return "Visitor";
}

export function isAllowedVrcImgUrl(url) {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "https:" && ALLOWED_VRC_IMG_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function proxyImg(url) {
  return isAllowedVrcImgUrl(url) ? `/api/vrc/img?url=${encodeURIComponent(url)}` : "";
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function extractMeta(html, names) {
  for (const name of names) {
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']*)["']`,
      "i"
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${name}["']`,
      "i"
    );
    const m = html.match(re1) || html.match(re2);
    if (m && m[1]) return decodeHtml(m[1]).trim();
  }
  return "";
}

const GENERIC_TITLES = new Set(["vrchat", "login", "vrchat - home", "sign in"]);

async function fetchHtmlMeta(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; WutongPlayBot/1.0; +https://wutongplay.top)",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const html = await res.text();
  const rawTitle = extractMeta(html, ["og:title", "twitter:title"]);
  const title = rawTitle && !GENERIC_TITLES.has(rawTitle.toLowerCase()) ? rawTitle : "";
  const description = extractMeta(html, ["og:description", "twitter:description", "description"]);
  const image = extractMeta(html, ["og:image", "twitter:image"]);
  return { title, description, image, finalUrl: res.url || url };
}

export async function parseVrcInput(input) {
  const entity = extractVrcEntity(input);
  if (!entity) {
    return {
      ok: false,
      error: "未识别到有效的 VRChat 链接或 ID（支持 wrld_ / usr_ / avtr_ / grp_ / vrc.group/...）",
    };
  }

  const { type, id } = entity;
  const webUrl =
    type === "world"
      ? `https://vrchat.com/home/world/${id}`
      : type === "user"
      ? `https://vrchat.com/home/user/${id}`
      : type === "avatar"
      ? `https://vrchat.com/home/avatar/${id}`
      : type === "group_short"
      ? `https://vrc.group/${id}`
      : `https://vrchat.com/home/group/${id}`;

  try {
    if (type === "world") {
      const res = await fetch(`https://api.vrchat.cloud/api/1/worlds/${encodeURIComponent(id)}`, {
        headers: { "User-Agent": "WutongPlayPortal/1.0 (+https://wutongplay.top)" },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const w = await res.json();
        return {
          ok: true,
          type: "world",
          id: w.id || id,
          name: w.name || id,
          author_name: w.authorName || "",
          description: w.description || "",
          image_url: proxyImg(w.thumbnailImageUrl || w.imageUrl || ""),
          capacity: Number(w.capacity || 0),
          occupants: Number(w.occupants || 0),
          tags: Array.isArray(w.tags) ? w.tags.slice(0, 8) : [],
          web_url: webUrl,
        };
      }
    }

    if (type === "user" && process.env.VRCHAT_AUTH_COOKIE) {
      const res = await fetch(`https://api.vrchat.cloud/api/1/users/${encodeURIComponent(id)}`, {
        headers: {
          "User-Agent": "WutongPlayPortal/1.0 (+https://wutongplay.top)",
          Cookie: process.env.VRCHAT_AUTH_COOKIE,
        },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const u = await res.json();
        return {
          ok: true,
          type: "user",
          id: u.id || id,
          name: u.displayName || id,
          description: u.bio || "",
          image_url: proxyImg(u.userIcon || u.currentAvatarThumbnailImageUrl || u.profilePicOverride || ""),
          rank: parseTrustRank(u.tags),
          status: u.statusDescription || u.status || "",
          web_url: webUrl,
        };
      }
    }

    const meta = await fetchHtmlMeta(webUrl);
    if (meta && (meta.title || meta.description || meta.image)) {
      const resolvedIdMatch = meta.finalUrl ? meta.finalUrl.match(ENTITY_RE) : null;
      return {
        ok: true,
        type: type === "group_short" ? "group" : type,
        id: resolvedIdMatch ? resolvedIdMatch[0] : id,
        name: meta.title || id,
        description: meta.description || "",
        image_url: proxyImg(meta.image || ""),
        rank: type === "user" ? "User" : undefined,
        web_url: meta.finalUrl || webUrl,
      };
    }

    return {
      ok: true,
      type: type === "group_short" ? "group" : type,
      id,
      name: "",
      description: "",
      image_url: "",
      rank: type === "user" ? "User" : undefined,
      web_url: webUrl,
    };
  } catch {
    return {
      ok: true,
      type: type === "group_short" ? "group" : type,
      id,
      name: "",
      description: "",
      image_url: "",
      rank: type === "user" ? "User" : undefined,
      web_url: webUrl,
    };
  }
}

const vrcLiveCache = new Map();

export function clearVrcLiveCache() {
  vrcLiveCache.clear();
}

export async function fetchLiveVrcUserStatus(vrcProfileUrl, authCookie = "") {
  const cookie = String(authCookie || process.env.VRCHAT_AUTH_COOKIE || "").trim();
  const ent = extractVrcEntity(vrcProfileUrl);
  if (!ent || ent.type !== "user" || !cookie) {
    return { liveApi: false };
  }
  const cached = vrcLiveCache.get(ent.id);
  if (cached && Date.now() - cached.ts < 45000) {
    return cached.data;
  }
  try {
    const res = await fetch(`https://api.vrchat.cloud/api/1/users/${encodeURIComponent(ent.id)}`, {
      headers: {
        "User-Agent": "WutongPlayPortal/1.0 (+https://wutongplay.top)",
        Cookie: cookie,
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return { liveApi: false };
    const u = await res.json();
    const rawState = String(u.state || "offline").toLowerCase();
    const rawStatus = String(u.status || "offline").toLowerCase();
    const rawLoc = String(u.location || "offline").trim();
    const isInGame = (rawState === "online" || rawState === "traveling") && rawStatus !== "offline" && rawLoc.toLowerCase() !== "offline";
    const isWebActive = !isInGame && rawState === "active" && rawStatus !== "offline";
    const vrcOnline = isInGame || isWebActive;

    const statusMap = {
      "join me": "Join Me",
      active: "Active",
      "ask me": "Ask Me",
      busy: "勿扰",
    };
    const statusLabel = isInGame
      ? (statusMap[rawStatus] || "在线")
      : isWebActive
      ? "网页在线"
      : "不在线";
    const statusColorKey = isInGame ? rawStatus : isWebActive ? "web" : "offline";

    let worldName = "";
    let worldUrl = "";
    const widMatch = rawLoc.match(/wrld_[0-9a-f-]{36}/i) || (u.worldId && String(u.worldId).match(/wrld_[0-9a-f-]{36}/i));
    if (isInGame && widMatch) {
      const wid = widMatch[0];
      worldUrl = `https://vrchat.com/home/world/${wid}`;
      try {
        const wRes = await fetch(`https://api.vrchat.cloud/api/1/worlds/${encodeURIComponent(wid)}`, {
          headers: { "User-Agent": "WutongPlayPortal/1.0 (+https://wutongplay.top)" },
          signal: AbortSignal.timeout(5000),
        });
        if (wRes.ok) {
          const w = await wRes.json();
          worldName = w.name || "";
        }
      } catch {}
    } else if (isInGame && rawLoc.toLowerCase() === "private") {
      worldName = "私密房间中";
    }

    const data = {
      liveApi: true,
      vrcOnline,
      isInGame,
      isWebActive,
      state: isInGame ? "online" : isWebActive ? "active" : "offline",
      statusLabel,
      statusColorKey,
      statusDescription: u.statusDescription || "",
      displayName: u.displayName || "",
      platformLabel: u.last_platform === "android" ? "Quest" : "PCVR",
      worldName,
      worldUrl,
    };
    vrcLiveCache.set(ent.id, { ts: Date.now(), data });
    return data;
  } catch {
    return { liveApi: false };
  }
}

export async function testVrcAuthCookie(cookie) {
  const c = String(cookie || "").trim();
  if (!c) return { ok: false, error: "Cookie 不能为空" };
  try {
    const res = await fetch("https://api.vrchat.cloud/api/1/auth/user", {
      headers: {
        "User-Agent": "WutongPlayPortal/1.0 (+https://wutongplay.top)",
        Cookie: c,
      },
      signal: AbortSignal.timeout(8000),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.id) {
      return { ok: false, error: j?.error?.message || `VRChat 验证失败 (HTTP ${res.status})` };
    }
    return { ok: true, id: j.id, displayName: j.displayName || j.username || "VRChat" };
  } catch (err) {
    return { ok: false, error: err?.message || "连接 VRChat 失败" };
  }
}

export async function loginVrcServiceAccount({ username = "", password = "", twoFactorCode = "", twoFactorType = "", existingCookie = "" }) {
  try {
    if (twoFactorCode && existingCookie) {
      const ep = String(twoFactorType || "").toLowerCase().includes("email") ? "emailotp" : "totp";
      const vRes = await fetch(`https://api.vrchat.cloud/api/1/auth/twofactorauth/${ep}/verify`, {
        method: "POST",
        headers: {
          "User-Agent": "WutongPlayPortal/1.0 (+https://wutongplay.top)",
          "Content-Type": "application/json",
          Cookie: existingCookie,
        },
        body: JSON.stringify({ code: String(twoFactorCode).trim() }),
        signal: AbortSignal.timeout(8000),
      });
      const vj = await vRes.json().catch(() => ({}));
      if (!vRes.ok || !vj.verified) {
        return { ok: false, error: vj?.error?.message || "两步验证码错误" };
      }
      const setCookies = typeof vRes.headers.getSetCookie === "function" ? vRes.headers.getSetCookie() : [];
      const merged = [existingCookie, ...setCookies.map((s) => s.split(";")[0])].filter(Boolean).join("; ");
      const check = await testVrcAuthCookie(merged);
      if (!check.ok) return { ok: false, error: check.error };
      return { ok: true, cookie: merged, displayName: check.displayName };
    }

    const authHeader = "Basic " + Buffer.from(`${encodeURIComponent(username)}:${encodeURIComponent(password)}`).toString("base64");
    const res = await fetch("https://api.vrchat.cloud/api/1/auth/user", {
      headers: {
        "User-Agent": "WutongPlayPortal/1.0 (+https://wutongplay.top)",
        Authorization: authHeader,
      },
      signal: AbortSignal.timeout(8000),
    });
    const j = await res.json().catch(() => ({}));
    const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    const cookieStr = setCookies.map((s) => s.split(";")[0]).join("; ");
    if (res.ok && Array.isArray(j.requiresTwoFactorAuth) && j.requiresTwoFactorAuth.length) {
      return { ok: false, needs2fa: true, twoFactorTypes: j.requiresTwoFactorAuth, cookie: cookieStr };
    }
    if (!res.ok || !j.id) {
      return { ok: false, error: j?.error?.message || `VRChat 登录失败 (HTTP ${res.status})` };
    }
    return { ok: true, cookie: cookieStr, displayName: j.displayName || j.username || "VRChat" };
  } catch (err) {
    return { ok: false, error: err?.message || "VRChat 登录请求失败" };
  }
}
