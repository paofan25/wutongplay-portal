import { amberStore, ticket as amberRef, plan as amberPlan, price as amberPrice } from "./src/amberlake.mjs";
import http from "node:http";
import { cloudrayStore, items as cloudrayItems, catalogueReady, allowCloudrayRequest } from "./src/cloudray.mjs";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import {
  isCloudEnabled,
  isCloudMediaUrl,
  getCloudStatus,
  restoreDatabaseFromCloud,
  syncDatabaseToCloud,
  scheduleCloudSync,
  uploadMediaToCloud,
} from "./src/cloud_sync.mjs";
import { getMailerProvider, isMailerConfigured, sendResetCodeEmail, sendFeedbackEmail, sendRecallEmail } from "./src/mailer.mjs";
import { parseVrcInput, isAllowedVrcImgUrl, fetchLiveVrcUserStatus, clearVrcLiveCache, testVrcAuthCookie, loginVrcServiceAccount } from "./src/vrc_parser.mjs";
import {
  getAfdianConfig,
  getAfdianStatus,
  queryAfdianOrders,
  buildAfdianPayUrl,
  extractLocalOrderNo,
} from "./src/afdian.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "portal.db");

await restoreDatabaseFromCloud(DB_PATH);

const {
  db,
  hashPassword,
  verifyPassword,
  grantBadge,
  BADGE_CATALOG,
  FRAME_CATALOG,
  THEME_CATALOG,
  CHIBI_ROLES,
  TITLE_CATALOG,
  POINTS_CAP_FREE,
  POINTS_CAP_VIP,
  GIFT_CATALOG,
  RECHARGE_PACKS,
  VIP_PLANS,
  INVITE_MILESTONES,
  TASK_CATALOG,
} = await import("./src/db.mjs");
const cloudray = cloudrayStore(db);
const amber = amberStore(db);
const amberOpen = () => process.env.AMBERLAKE_SALES !== "off" && getAfdianStatus().configured &&
  (isCloudEnabled() || process.env.AMBERLAKE_PERSISTENT === "1" || process.env.CLOUDRAY_PERSISTENT === "1");
const cloudrayOpen = () => catalogueReady && process.env.CLOUDRAY_SALES !== "off" &&
  getAfdianStatus().configured && (isCloudEnabled() || process.env.CLOUDRAY_PERSISTENT === "1");

if (isCloudEnabled()) {
  await syncDatabaseToCloud(db, DB_PATH);
}

const PUBLIC_DIR = path.join(ROOT, "public");
const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(PUBLIC_DIR, "uploads");
const CONFIG_PATH = path.join(ROOT, "config", "site.json");
const GAMES_PATH = path.join(ROOT, "data", "games.json");

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const PORT = Number(process.env.PORT || 3080);
const HOST = process.env.HOST || "127.0.0.1";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogg": "video/ogg",
};

const SAFE_USER_COLS = `id, username, email, nickname, avatar_emoji, avatar_bg, avatar_url, avatar_frame, profile_theme, signature, favorite_tags, social_link, badges_json, equipped_title, role, status, bio, points, charm, profile_views, gender, birthday, guild_name, partner_name, playtime_seconds, wins_count, matches_count, COALESCE(xiangqi_elo, 1200) AS xiangqi_elo, COALESCE(swipe_enabled, 1) AS swipe_enabled, swipe_cover_url, swipe_headline, swipe_looking_for, swipe_active_time, swipe_mbti, vrc_name, vrc_rank, vrc_status, vrc_status_desc, vrc_current_world, vrc_device, banner_url, vrc_profile_url, vip_until, invite_code, invited_by, nudge_emoji, nudge_action, COALESCE(email_notify_enabled, 1) AS email_notify_enabled, last_login_at, created_at`;

function isVipUser(u) {
  const today = new Date().toISOString().slice(0, 10);
  return Boolean(u && u.vip_until && u.vip_until > today);
}

function getPointsCap(u) {
  return isVipUser(u) ? POINTS_CAP_VIP : POINTS_CAP_FREE;
}

function addPointsCapped(userId, delta) {
  const u = db.prepare("SELECT points, vip_until FROM users WHERE id = ?").get(userId);
  if (!u) return { added: 0, points: 0, cap: POINTS_CAP_FREE, capped: false };
  const cap = getPointsCap(u);
  const next = Math.min(cap, Math.max(0, Number(u.points || 0) + Number(delta || 0)));
  db.prepare("UPDATE users SET points = ? WHERE id = ?").run(next, userId);
  return { added: next - u.points, points: next, cap, capped: u.points + delta > cap };
}

function grantVipDays(userId, days) {
  if (days >= 9999) {
    db.prepare("UPDATE users SET vip_until = '2099-12-31' WHERE id = ?").run(userId);
    return "2099-12-31";
  }
  const u = db.prepare("SELECT vip_until FROM users WHERE id = ?").get(userId);
  const today = new Date().toISOString().slice(0, 10);
  const baseStr = u?.vip_until && u.vip_until > today ? u.vip_until : today;
  const d = new Date(`${baseStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(days));
  const nextStr = d.toISOString().slice(0, 10);
  db.prepare("UPDATE users SET vip_until = ? WHERE id = ?").run(nextStr, userId);
  return nextStr;
}

const onlineSessions = new Map();
const nudgeCooldowns = new Map();
const sseClients = new Set();

const randomChatQueue = [];
const randomChatRooms = new Map();
const userRandomRoom = new Map();

const xiangqiQueues = new Map([
  ["blitz_5", []],
  ["rapid_10", []],
  ["classic_20", []],
]);
const xiangqiGames = new Map();
const userXiangqiGame = new Map();
const xiangqiInviteCooldowns = new Map();

function saveXiangqiGame(g) {
  if (!g || !g.id) return;
  try {
    db.prepare(
      `INSERT INTO xiangqi_games (id, red_key, black_key, status, state_json, updated_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET
         red_key = excluded.red_key,
         black_key = excluded.black_key,
         status = excluded.status,
         state_json = excluded.state_json,
         updated_at = CURRENT_TIMESTAMP`
    ).run(g.id, g.red?.actorKey || "", g.black?.actorKey || "", g.status || "playing", JSON.stringify(g));
  } catch {}
}

try {
  const savedGames = db.prepare(
    "SELECT state_json FROM xiangqi_games WHERE status IN ('playing', 'waiting_friend') AND updated_at >= datetime('now', '-24 hours') ORDER BY updated_at DESC LIMIT 50"
  ).all();
  for (const row of savedGames) {
    const g = JSON.parse(row.state_json);
    if (g && g.id) {
      xiangqiGames.set(g.id, g);
      if (g.red?.actorKey) userXiangqiGame.set(g.red.actorKey, g.id);
      if (g.black?.actorKey) userXiangqiGame.set(g.black.actorKey, g.id);
    }
  }
} catch {}

function createInitialXiangqiBoard() {
  return [
    ["r", "n", "b", "a", "k", "a", "b", "n", "r"],
    ["", "", "", "", "", "", "", "", ""],
    ["", "c", "", "", "", "", "", "c", ""],
    ["p", "", "p", "", "p", "", "p", "", "p"],
    ["", "", "", "", "", "", "", "", ""],
    ["", "", "", "", "", "", "", "", ""],
    ["P", "", "P", "", "P", "", "P", "", "P"],
    ["", "C", "", "", "", "", "", "C", ""],
    ["", "", "", "", "", "", "", "", ""],
    ["R", "N", "B", "A", "K", "A", "B", "N", "R"],
  ];
}

function broadcastEvent(eventName, payload) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function getXiangqiActor(req, body = {}) {
  const user = getSessionUser(req);
  if (user) {
    return {
      actorKey: `u:${user.id}`,
      userId: user.id,
      isGuest: false,
      username: user.username,
      nickname: user.nickname,
      avatar_url: user.avatar_url,
      avatar_frame: user.avatar_frame,
      elo: user.xiangqi_elo || 1200,
    };
  }
  const rawCid = String(body.cid || req.headers["x-wt-cid"] || "").trim() || `anon_${crypto.randomBytes(3).toString("hex")}`;
  const cid = rawCid.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "guest";
  return {
    actorKey: `g:${cid}`,
    userId: 0,
    cid,
    isGuest: true,
    username: "",
    nickname: `访客棋友 #${cid.slice(-4).toUpperCase()}`,
    avatar_url: "/assets/kawaii/roles/role_1.png",
    avatar_frame: "",
    elo: 1200,
  };
}

function sendEventToActorKeys(actorKeys, eventName, payload) {
  const keySet = new Set((actorKeys || []).filter(Boolean));
  if (keySet.size === 0) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    const cKey = client.userId ? `u:${client.userId}` : (client.cid ? `g:${client.cid}` : "");
    if (!cKey || !keySet.has(cKey)) continue;
    try {
      client.res.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function sendEventToUsers(userIds, eventName, payload) {
  const targets = new Set((userIds || []).map(Number).filter((x) => x > 0));
  if (!targets.size) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    if (!targets.has(client.userId)) continue;
    try {
      client.res.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function prunePresence() {
  const cutoff = Date.now() - 75000;
  for (const [k, v] of onlineSessions.entries()) {
    if (v.lastSeen < cutoff) onlineSessions.delete(k);
  }
}

function recordPresence(req, user, clientId = "") {
  prunePresence();
  const key = user
    ? `u:${user.id}`
    : `g:${clientId || crypto.createHash("sha256").update(`${req.socket?.remoteAddress || ""}:${req.headers["user-agent"] || ""}`).digest("hex").slice(0, 16)}`;
  onlineSessions.set(key, {
    lastSeen: Date.now(),
    user: user
      ? { id: user.id, username: user.username, nickname: user.nickname, avatar_url: user.avatar_url, avatar_frame: user.avatar_frame, vrc_name: user.vrc_name, vrc_status: user.vrc_status }
      : null,
  });
}

function getPresenceSnapshot() {
  prunePresence();
  const membersMap = new Map();
  let guestCount = 0;
  for (const v of onlineSessions.values()) {
    if (v.user) membersMap.set(v.user.id, v.user);
    else guestCount += 1;
  }
  const onlineMembers = [...membersMap.values()];
  return {
    onlineTotal: Math.max(1, onlineMembers.length + guestCount),
    onlineMembersCount: onlineMembers.length,
    onlineMembers,
  };
}

function isUserOnline(userId) {
  prunePresence();
  return onlineSessions.has(`u:${userId}`);
}

function readSiteConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
  } catch {
    return {
      siteName: "梧桐VRC",
      siteNameEn: "Wutong Play Club",
      tagline: "VRC 跑图与改模 · 同好论坛 · 印迹动态 · 自研 3D/2D 作品分享",
      domain: "yourdomain.com",
      supportEmail: "support@yourdomain.com",
      studioName: "梧桐独立游戏工作室",
      icpNumber: "待备案",
      businessHours: "09:30 - 21:30",
      paymentProvider: "Creem / Stripe / Alipay Ready",
      checkoutUrls: {},
    };
  }
}

function writeSiteConfig(nextCfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(nextCfg, null, 2), "utf-8");
}

function readGamesWithOverrides() {
  let games = [];
  try {
    games = JSON.parse(fs.readFileSync(GAMES_PATH, "utf-8"));
  } catch {
    games = [];
  }
  const overrides = Object.fromEntries(db.prepare("SELECT * FROM game_overrides").all().map((o) => [o.game_slug, o]));
  const dlMap = Object.fromEntries(db.prepare("SELECT game_slug, count FROM game_downloads").all().map((r) => [r.game_slug, r.count]));
  const revStats = Object.fromEntries(
    db
      .prepare("SELECT game_slug, ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS review_count FROM game_reviews GROUP BY game_slug")
      .all()
      .map((r) => [r.game_slug, r])
  );

  return games.map((g) => {
    const ov = overrides[g.slug];
    const rs = revStats[g.slug];
    return {
      ...g,
      price_cny: ov && ov.price_cny != null ? ov.price_cny : g.price_cny,
      price_usd: ov && ov.price_usd != null ? ov.price_usd : g.price_usd,
      external_download_url: ov && ov.external_download_url ? ov.external_download_url : g.external_download_url,
      checkout_url: ov && ov.checkout_url ? ov.checkout_url : "",
      featured: ov && ov.featured != null ? Boolean(ov.featured) : g.featured,
      downloads: dlMap[g.slug] || 0,
      avg_rating: rs ? rs.avg_rating : 5.0,
      review_count: rs ? rs.review_count : 0,
    };
  });
}

function parseCookies(req) {
  const raw = req.headers.cookie || "";
  const out = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies.wt_session;
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.nickname, u.avatar_emoji, u.avatar_bg, u.avatar_url,
              u.avatar_frame, u.profile_theme, u.signature, u.favorite_tags, u.social_link,
              u.badges_json, u.equipped_title, u.role, u.status, u.bio, u.points,
              u.charm, u.profile_views, u.gender, u.birthday, u.guild_name, u.partner_name,
              u.playtime_seconds, u.wins_count, u.matches_count, COALESCE(u.xiangqi_elo, 1200) AS xiangqi_elo, COALESCE(u.swipe_enabled, 1) AS swipe_enabled, u.swipe_cover_url, u.swipe_headline, u.swipe_looking_for, u.swipe_active_time, u.swipe_mbti, u.vrc_name, u.vrc_rank, u.vrc_status, u.vrc_status_desc, u.vrc_current_world, u.vrc_device, u.banner_url, u.vrc_profile_url, u.vip_until, u.invite_code, u.invited_by, u.nudge_emoji, u.nudge_action, COALESCE(u.email_notify_enabled, 1) AS email_notify_enabled, u.last_login_at, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > datetime('now')`
    )
    .get(token);
  if (!row) return null;
  if (row.status === "banned") {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return row;
}

function requireActivePoster(user, res) {
  if (!user) {
    sendJson(res, 401, { error: "请先登录" });
    return false;
  }
  if (user.status === "muted" || user.status === "banned") {
    sendJson(res, 403, { error: "您的账号当前处于禁言状态，无法发表内容" });
    return false;
  }
  return true;
}

function requireAdmin(req, res) {
  const user = getSessionUser(req);
  if (!user) {
    sendJson(res, 401, { error: "请先登录管理员账号" });
    return null;
  }
  if (user.role !== "admin" || user.status !== "active") {
    sendJson(res, 403, { error: "仅管理员可访问此接口" });
    return null;
  }
  return user;
}

function isSafeMediaUrl(url) {
  return typeof url === "string" && (url.startsWith("/uploads/") || isCloudMediaUrl(url));
}

function isSafeExternalUrl(url) {
  try {
    const u = new URL(String(url || "").trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

const gzipFileCache = new Map();
let rankingsCache = { ts: 0, payload: null };

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  };
  let payload = body;
  if (String(res._req?.headers?.["accept-encoding"] || "").includes("gzip") && Buffer.byteLength(body) >= 1024) {
    payload = zlib.gzipSync(body, { level: 6 });
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = "Accept-Encoding";
  }
  if (isCloudEnabled() && res._needsCloudSync && status >= 200 && status < 300) {
    if (res._debounceCloudSync) {
      scheduleCloudSync(db, DB_PATH, 2500);
      res.writeHead(status, headers);
      res.end(payload);
      return;
    }
    syncDatabaseToCloud(db, DB_PATH)
      .catch(() => {})
      .finally(() => {
        res.writeHead(status, headers);
        res.end(payload);
      });
    return;
  }
  res.writeHead(status, headers);
  res.end(payload);
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("上传内容过大，请换一张小一点的图片或视频"), { statusCode: 413 }));
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString("utf-8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function serveFile(res, filePath, method = "GET", req = null) {
  const ext = path.extname(filePath).toLowerCase();
  const headers = {};
  if (filePath.endsWith(".unityweb")) {
    try {
      const fd = fs.openSync(filePath, "r");
      const magic = Buffer.alloc(2);
      fs.readSync(fd, magic, 0, 2, 0);
      fs.closeSync(fd);
      if (magic[0] === 0x1f && magic[1] === 0x8b) {
        headers["Content-Encoding"] = "gzip";
      }
    } catch {}
    const innerExt = path.extname(filePath.slice(0, -".unityweb".length)).toLowerCase();
    headers["Content-Type"] = MIME[innerExt] || "application/octet-stream";
  } else if (filePath.endsWith(".gz")) {
    headers["Content-Encoding"] = "gzip";
    const innerExt = path.extname(filePath.slice(0, -3)).toLowerCase();
    headers["Content-Type"] = MIME[innerExt] || "application/octet-stream";
  } else if (filePath.endsWith(".br")) {
    headers["Content-Encoding"] = "br";
    const innerExt = path.extname(filePath.slice(0, -3)).toLowerCase();
    headers["Content-Type"] = MIME[innerExt] || "application/octet-stream";
  } else {
    headers["Content-Type"] = MIME[ext] || "application/octet-stream";
  }
  const stat = fs.statSync(filePath);
  const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  headers["ETag"] = etag;
  if (path.basename(filePath) === "sw.js" || ext === ".html") {
    headers["Cache-Control"] = "no-cache";
  } else if (ext === ".js" || ext === ".css") {
    headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=86400";
  } else {
    headers["Cache-Control"] = "public, max-age=86400";
  }
  if ((method === "GET" || method === "HEAD") && req?.headers?.["if-none-match"] === etag) {
    res.writeHead(304, { ETag: etag, "Cache-Control": headers["Cache-Control"] });
    res.end();
    return;
  }
  const range = req?.headers?.range;
  if (range && method === "GET" && (ext === ".mp4" || ext === ".webm" || ext === ".ogg")) {
    const m = range.match(/bytes=(\d+)-(\d*)/);
    if (m) {
      const start = Number(m[1]);
      const end = m[2] ? Math.min(stat.size - 1, Number(m[2])) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.writeHead(206, {
          ...headers,
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": end - start + 1,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }
  if (
    !headers["Content-Encoding"] &&
    [".js", ".css", ".html", ".svg", ".json"].includes(ext) &&
    stat.size >= 1024 &&
    stat.size <= 2 * 1024 * 1024 &&
    String(req?.headers?.["accept-encoding"] || "").includes("gzip")
  ) {
    const cacheKey = `${filePath}:${stat.mtimeMs}`;
    let gzBuf = gzipFileCache.get(cacheKey);
    if (!gzBuf) {
      gzBuf = zlib.gzipSync(fs.readFileSync(filePath), { level: 6 });
      if (gzipFileCache.size > 60) gzipFileCache.clear();
      gzipFileCache.set(cacheKey, gzBuf);
    }
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = "Accept-Encoding";
    headers["Content-Length"] = gzBuf.length;
    res.writeHead(200, headers);
    if (method === "HEAD") {
      res.end();
      return;
    }
    res.end(gzBuf);
    return;
  }
  headers["Content-Length"] = stat.size;
  headers["Accept-Ranges"] = "bytes";
  res.writeHead(200, headers);
  if (method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

function escHtml(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function sanitizeHtml(raw) {
  let html = String(raw || "");
  html = html.replace(/<\s*(script|object|embed|form|input|meta|link|base|svg)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "");
  html = html.replace(/<\s*(script|object|embed|form|input|meta|link|base|svg)[^>]*\/?>/gi, "");
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/(href|src|style)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1=$2#$2');
  const allowIframe = /^(https:\/\/player\.bilibili\.com\/|\/\/player\.bilibili\.com\/|https:\/\/www\.youtube\.com\/embed\/|https:\/\/www\.youtube-nocookie\.com\/embed\/|https:\/\/music\.163\.com\/outchain\/|https:\/\/itch\.io\/embed\/|https:\/\/wutongplay\.top\/|\/webgl\/)/i;
  html = html.replace(/<iframe\b([^>]*)>([\s\S]*?)<\/iframe>/gi, (m, attrs) => {
    const srcMatch = attrs.match(/src\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const src = srcMatch ? (srcMatch[1] || srcMatch[2] || "").trim() : "";
    if (!allowIframe.test(src)) return "";
    return `<iframe src="${escHtml(src)}" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" allowfullscreen loading="lazy" style="width:100%;aspect-ratio:16/9;border:1px solid #E8E0D7;border-radius:8px;"></iframe>`;
  });
  html = html.replace(/<video\b([^>]*)>([\s\S]*?)<\/video>/gi, (m, attrs) => {
    const srcMatch = attrs.match(/src\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const src = srcMatch ? (srcMatch[1] || srcMatch[2] || "").trim() : "";
    if (!(/^\/uploads\//i.test(src) || /^https:\/\/[^\s"']+\.(mp4|webm|ogg)(\?.*)?$/i.test(src))) return "";
    return `<video src="${escHtml(src)}" controls playsinline preload="metadata" class="inline-post-video"></video>`;
  });
  return html;
}

function buildSsrBody(pathname, cfg) {
  if (pathname === "/vrc") {
    const worlds = db.prepare("SELECT title, subtitle, description FROM vrc_worlds ORDER BY sort_order ASC").all();
    return `<div class="container ssr-shell"><h1>VRChat 地图馆 - ${escHtml(cfg.siteName)}</h1><ul>${worlds.map((w) => `<li><strong>${escHtml(w.title)}</strong> (${escHtml(w.subtitle)})：${escHtml(w.description)}</li>`).join("")}</ul></div>`;
  }
  const ugMatch = pathname.match(/^\/user-game\/(\d+)$/);
  if (ugMatch) {
    const g = db.prepare("SELECT g.*, u.nickname AS author_name FROM user_games g JOIN users u ON u.id = g.author_id WHERE g.id = ? AND g.status = 'published'").get(Number(ugMatch[1]));
    if (g) {
      const revs = db.prepare("SELECT r.rating, r.content, u.nickname FROM game_reviews r JOIN users u ON u.id = r.user_id WHERE r.game_slug = ? ORDER BY r.id DESC LIMIT 8").all(`cg-${g.id}`);
      return `<div class="container ssr-shell"><h1>${escHtml(g.title)} - 玩家自研免费网页游戏 | ${escHtml(cfg.siteName)}</h1><p>作者：${escHtml(g.author_name)} · ${escHtml(g.dimension)} · ${escHtml(g.tags)}</p><p>${escHtml(g.summary)}</p><ul>${revs.map((r) => `<li>${escHtml(r.nickname)} (${r.rating}★)：${escHtml(r.content)}</li>`).join("")}</ul></div>`;
    }
  }
  const gmMatch = pathname.match(/^\/games\/([^/]+)$/);
  if (gmMatch) {
    const g = readGamesWithOverrides().find((x) => x.slug === gmMatch[1]);
    if (g) {
      const revs = db.prepare("SELECT r.rating, r.content, u.nickname FROM game_reviews r JOIN users u ON u.id = r.user_id WHERE r.game_slug = ? ORDER BY r.id DESC LIMIT 8").all(g.slug);
      return `<div class="container ssr-shell"><h1>${escHtml(g.title_zh)} (${escHtml(g.title_en)}) - ${escHtml(cfg.siteName)}</h1><p>${escHtml(g.summary_zh)}</p><ul>${revs.map((r) => `<li>${escHtml(r.nickname)} (${r.rating}★)：${escHtml(r.content)}</li>`).join("")}</ul></div>`;
    }
  }
  const fmMatch = pathname.match(/^\/forum\/(\d+)$/);
  if (fmMatch) {
    const p = db.prepare("SELECT p.title, p.content, u.nickname FROM forum_posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?").get(Number(fmMatch[1]));
    if (p) {
      return `<div class="container ssr-shell"><h1>${escHtml(p.title)} - ${escHtml(cfg.siteName)}</h1><p>作者：${escHtml(p.nickname)}</p><p>${escHtml(String(p.content || "").replace(/<[^>]+>/g, " ").slice(0, 600))}</p></div>`;
    }
  }
  if (pathname === "/xiangqi") {
    return `<div class="container ssr-shell"><h1>免费在线中国象棋 · 排位匹配与复盘分析 - ${escHtml(cfg.siteName)}</h1><p>支持实时在线天梯匹配、好友约战、5 档人机对弈、胜负统计与天天象棋式复盘分析，免下载打开即玩。</p></div>`;
  }
  if (pathname === "/discover") {
    return `<div class="container ssr-shell"><h1>VRChat 扩列交友 · 偶遇划卡与随机对话 - ${escHtml(cfg.siteName)}</h1><p>寻找 VRChat 跑图搭子、改模同好与独立游戏伙伴，支持划卡配对、互关加好友与实时私信。</p></div>`;
  }
  if (pathname === "/games") {
    const cgs = db.prepare("SELECT id, title, summary FROM user_games WHERE status = 'published' ORDER BY id DESC LIMIT 20").all();
    const games = readGamesWithOverrides().slice(0, 30);
    return `<div class="container ssr-shell"><h1>免费网页独立游戏与玩家自研作品库 - ${escHtml(cfg.siteName)}</h1><ul>${cgs.map((g) => `<li><a href="/user-game/${g.id}">${escHtml(g.title)}</a>：${escHtml(g.summary)}</li>`).join("")}${games.map((g) => `<li><a href="/games/${escHtml(g.slug)}">${escHtml(g.title_zh)}</a>：${escHtml(g.summary_zh)}</li>`).join("")}</ul></div>`;
  }
  const posts = db.prepare("SELECT p.id, p.title, p.content, u.nickname FROM forum_posts p JOIN users u ON u.id = p.author_id ORDER BY p.is_pinned DESC, p.created_at DESC LIMIT 12").all();
  const cgs = db.prepare("SELECT id, title, dimension FROM user_games WHERE status = 'published' ORDER BY id DESC LIMIT 8").all();
  const games = readGamesWithOverrides().slice(0, 8);
  return `
    <div class="container ssr-shell">
      <h1>${escHtml(cfg.siteName)} (${escHtml(cfg.siteNameEn)}) - VRChat地图 · 免费网页独立游戏 · 在线象棋</h1>
      <p>${escHtml(cfg.tagline)}</p>
      <nav><a href="/footprints">印迹广场</a><a href="/discover">偶遇划卡</a><a href="/xiangqi">在线象棋</a><a href="/forum">论坛板块</a><a href="/vrc">VRChat 地图馆</a><a href="/arcade">3D与小游戏</a><a href="/games">全部作品</a></nav>
      <h2>玩家自研网页游戏</h2>
      <ul>${cgs.map((g) => `<li><a href="/user-game/${g.id}">${escHtml(g.title)}</a> (${escHtml(g.dimension)})</li>`).join("")}</ul>
      <h2>最新论坛讨论</h2>
      <ul>${posts.map((p) => `<li><a href="/forum/${p.id}">${escHtml(p.title)}</a> - ${escHtml(p.nickname)}</li>`).join("")}</ul>
      <h2>站内 3D / 2D 作品</h2>
      <ul>${games.map((g) => `<li><a href="/games/${escHtml(g.slug)}">${escHtml(g.title_zh)}</a> (${escHtml(g.dimension)})</li>`).join("")}</ul>
    </div>
  `;
}

function renderIndexWithMeta(pathname) {
  const cfg = readSiteConfig();
  let html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf-8");
  let routeMeta = {
    "/": { title: `${cfg.siteName} (${cfg.siteNameEn}) - VRChat地图 · 免费网页独立游戏 · 在线象棋与同好社区`, desc: cfg.tagline },
    "/games": { title: `免费网页独立游戏与玩家自研作品库 - ${cfg.siteName}`, desc: "免下载在线试玩《数阵对决》等玩家自研游戏与 39+ 款 2D/3D 独立游戏" },
    "/play": { title: `3D 展厅与游乐场 - ${cfg.siteName}`, desc: "即点即玩网页小游戏与 3D WebGL 作品" },
    "/forum": { title: `同好交流论坛 - ${cfg.siteName}`, desc: "VRC 跑图改模、攻略评测与玩家交流" },
    "/discover": { title: `VRChat 扩列交友 · 偶遇划卡 - ${cfg.siteName}`, desc: "划卡交友、匿名随机对话与互关配对" },
    "/xiangqi": { title: `免费在线中国象棋 · 排位匹配与复盘分析 - ${cfg.siteName}`, desc: "在线天梯匹配、好友邀战、5档人机对弈与复盘分析" },
    "/store": { title: `点数中心与邀请有礼 - ${cfg.siteName}`, desc: "点数兑换、邀请好友与独立创作支持" },
    "/support": { title: `联系我们 - ${cfg.siteName}`, desc: `客服邮箱 ${cfg.supportEmail}` },
    "/footprints": { title: `印迹广场与印记图鉴 - ${cfg.siteName}`, desc: "社员动态、每日打卡与印记收集" },
    "/vrc": { title: `VRChat 地图馆 - ${cfg.siteName}`, desc: "自制 VRChat 世界链接与 360° 全景预览" },
    "/arcade": { title: `3D 展厅与游乐场 - ${cfg.siteName}`, desc: "3D WebGL 实机剧场、3D 世界画廊与休闲小游戏" },
    "/rankings": { title: `社区排行榜与成员展示墙 - ${cfg.siteName}`, desc: "社员积分榜、游玩时长榜、魅力人气榜与象棋排位榜" },
    "/live": { title: `视频与直播实况 - ${cfg.siteName}`, desc: "VRC 跑图实况、短视频分享与站内直播" },
    "/messages": { title: `社员私信 - ${cfg.siteName}`, desc: "社员点对点私信交流" },
    "/3d": { title: `3D 展厅与游乐场 - ${cfg.siteName}`, desc: "3D WebGL 实机剧场与 3D 世界画廊" },
    "/admin": { title: `管理员后台 - ${cfg.siteName}`, desc: "账号管理、内容审核与站点配置" },
    "/profile": { title: `个人中心 - ${cfg.siteName}`, desc: "个人简介、萌系装扮与印记" },
    "/forgot-password": { title: `找回密码 - ${cfg.siteName}`, desc: "通过注册邮箱验证码重置账号密码" },
    "/legal/terms": { title: `服务条款 - ${cfg.siteName}`, desc: "平台使用与数字内容条款" },
    "/legal/privacy": { title: `隐私政策 - ${cfg.siteName}`, desc: "用户数据与 Cookie 隐私保护说明" },
    "/legal/refund": { title: `退款政策 - ${cfg.siteName}`, desc: "数字作品退款规则" },
  }[pathname];

  if (!routeMeta) {
    const ugM = pathname.match(/^\/user-game\/(\d+)$/);
    const gmM = pathname.match(/^\/games\/([^/]+)$/);
    const fmM = pathname.match(/^\/forum\/(\d+)$/);
    if (ugM) {
      const g = db.prepare("SELECT title, summary FROM user_games WHERE id = ? AND status = 'published'").get(Number(ugM[1]));
      if (g) routeMeta = { title: `${g.title} - 免费网页游戏在线试玩 | ${cfg.siteName}`, desc: String(g.summary || cfg.tagline).slice(0, 140) };
    } else if (gmM) {
      const g = readGamesWithOverrides().find((x) => x.slug === gmM[1]);
      if (g) routeMeta = { title: `${g.title_zh} (${g.title_en}) - ${cfg.siteName}`, desc: String(g.summary_zh || cfg.tagline).slice(0, 140) };
    } else if (fmM) {
      const p = db.prepare("SELECT title FROM forum_posts WHERE id = ?").get(Number(fmM[1]));
      if (p) routeMeta = { title: `${p.title} - ${cfg.siteName}`, desc: cfg.tagline };
    }
  }
  if (!routeMeta) routeMeta = { title: `${cfg.siteName} - ${cfg.siteNameEn}`, desc: cfg.tagline };

  const canonical = `https://${cfg.domain || "wutongplay.top"}${pathname}`;
  const sv = cfg.seoVerification || {};
  const verifyTags = [
    sv.google ? `<meta name="google-site-verification" content="${escHtml(sv.google)}" />` : "",
    sv.bing ? `<meta name="msvalidate.01" content="${escHtml(sv.bing)}" />` : "",
    sv.baidu ? `<meta name="baidu-site-verification" content="${escHtml(sv.baidu)}" />` : "",
    sv.so360 ? `<meta name="360-site-verification" content="${escHtml(sv.so360)}" />` : "",
  ].filter(Boolean).join("\n  ");

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: cfg.siteName,
    url: `https://${cfg.domain || "wutongplay.top"}/`,
    description: routeMeta.desc,
  });

  const seoHead = `
  <link rel="canonical" href="${escHtml(canonical)}" />
  <meta name="keywords" content="梧桐VRC,wutongplay,VRChat,VRC地图,VRC改模,独立游戏,3D网页游戏,同好论坛" />
  <meta property="og:title" content="${escHtml(routeMeta.title)}" />
  <meta property="og:description" content="${escHtml(routeMeta.desc)}" />
  <meta property="og:url" content="${escHtml(canonical)}" />
  <meta property="og:type" content="website" />
  ${verifyTags}
  <script type="application/ld+json">${jsonLd}</script>
</head>`;

  html = html.replace(/<title>.*?<\/title>/, `<title>${escHtml(routeMeta.title)}</title>`);
  html = html.replace(/<meta name="description" content=".*?" \/>/, `<meta name="description" content="${escHtml(routeMeta.desc)}" />`);
  html = html.replace("</head>", seoHead);
  html = html.replace('<main id="main-content"></main>', `<main id="main-content">${buildSsrBody(pathname, cfg)}</main>`);
  return html;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = decodeURIComponent(urlObj.pathname);
    const method = req.method || "GET";
    res._req = req;
    res._needsCloudSync = method === "POST" || method === "PATCH" || method === "DELETE";
    res._debounceCloudSync = pathname !== "/api/webhooks/afdian" && pathname !== "/api/auth/register";

const STREAK_REWARDS = [15, 20, 35, 40, 60, 75, 150];
const DAILY_POLLS = [
  { question: "今晚打算在梧桐VRC怎么玩？", options: ["去 VRChat 跑图拍照", "来几局象棋排位上分", "试玩站内小游戏 / 自研作品", "在印迹广场摸鱼聊天"] },
  { question: "你最期待站内下一批新增什么内容？", options: ["更多自制 VRChat 世界", "新的联机小游戏 / 棋牌", "长篇剧情向独立游戏", "更多社区活动与徽章"] },
  { question: "平时在 VRC 里最常处于哪种状态？", options: ["Join Me 欢迎来找我", "Ask Me 先问一下", "镜前挂机听歌发呆", "和固定搭子跑恐怖/解密图"] },
  { question: "你更喜欢哪种独立游戏节奏？", options: ["10分钟一局的爽快肉鸽", "烧脑推理与多结局剧情", "轻松治愈的探索收集", "硬核策略或卡牌对战"] },
];
const FORTUNE_POOL = [
  { title: "上上签 · 欧皇附体", points: 66, text: "今日运势爆棚！适合开新图、冲象棋排位" },
  { title: "大吉 · 镜前好运", points: 45, text: "今天在镜前很容易遇到合拍的同好" },
  { title: "中吉 · 跑图顺风", points: 30, text: "宜探索新世界、发一条印迹记录心情" },
  { title: "中吉 · 棋开得胜", points: 28, text: "棋路通畅，适合来一局 10 分钟快棋" },
  { title: "小吉 · 灵感迸发", points: 22, text: "适合逛逛玩家自研作品并留下一条评价" },
  { title: "吉 · 暖茶一刻", points: 18, text: "泡杯热茶，在论坛看看大家的日常分享" },
];
let pulseCache = { ts: 0, events: [] };

function dateOffsetIso(daysOffset = 0) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  return d.toISOString().slice(0, 10);
}

function computeCheckinState(user) {
  if (!user) return null;
  const today = dateOffsetIso(0);
  const yesterday = dateOffsetIso(-1);
  const dayBefore = dateOffsetIso(-2);
  const rows = db.prepare("SELECT checkin_date FROM user_checkins WHERE user_id = ? AND checkin_date >= ? ORDER BY checkin_date DESC").all(user.id, dateOffsetIso(-20));
  const set = new Set(rows.map((r) => r.checkin_date));
  const checkedInToday = set.has(today);
  let streak = 0;
  let cursor = checkedInToday ? 0 : -1;
  while (set.has(dateOffsetIso(cursor))) {
    streak += 1;
    cursor -= 1;
    if (streak >= 30) break;
  }
  const canMakeupYesterday = !set.has(yesterday) && set.has(dayBefore);
  const cycleDone = checkedInToday ? ((streak - 1) % 7) + 1 : (streak % 7);
  const calendar7Days = STREAK_REWARDS.map((reward, idx) => {
    const day = idx + 1;
    return {
      day,
      reward,
      vip: day === 7,
      done: day <= cycleDone,
      isToday: checkedInToday ? day === cycleDone : day === cycleDone + 1,
    };
  });
  const todayDrawn = db.prepare("SELECT fortune_title, reward_points, reward_text FROM daily_fortune_draws WHERE draw_date = ? AND user_id = ?").get(today, user.id) || null;
  return { streak, checkedInToday, dayInCycle: cycleDone, canMakeupYesterday, todayDrawn, calendar7Days };
}

function getDailyPoll(user) {
  const today = dateOffsetIso(0);
  const dayNum = Math.floor(Date.now() / 86400000);
  const tpl = DAILY_POLLS[dayNum % DAILY_POLLS.length];
  const counts = new Array(tpl.options.length).fill(0);
  const rows = db.prepare("SELECT option_idx, COUNT(*) AS c FROM daily_poll_votes WHERE poll_date = ? GROUP BY option_idx").all(today);
  let totalVotes = 0;
  for (const r of rows) {
    if (r.option_idx >= 0 && r.option_idx < counts.length) {
      counts[r.option_idx] = r.c;
      totalVotes += r.c;
    }
  }
  const myRow = user ? db.prepare("SELECT option_idx FROM daily_poll_votes WHERE poll_date = ? AND user_id = ?").get(today, user.id) : null;
  return {
    date: today,
    question: tpl.question,
    totalVotes,
    myVote: myRow ? myRow.option_idx : null,
    options: tpl.options.map((text, idx) => ({
      idx,
      text,
      votes: counts[idx],
      pct: totalVotes ? Math.round((counts[idx] / totalVotes) * 100) : 0,
    })),
  };
}

function getCommunityPulse() {
  const now = Date.now();
  if (pulseCache.events.length && now - pulseCache.ts < 20000) return pulseCache.events;
  const events = [];
  for (const g of db.prepare("SELECT g.id, g.title, g.created_at, u.nickname FROM user_games g JOIN users u ON u.id = g.author_id WHERE g.status = 'published' ORDER BY g.id DESC LIMIT 3").all()) {
    events.push({ text: `${g.nickname} 投稿了自研作品《${g.title}》`, link: `/user-game/${g.id}`, time: String(g.created_at || "").slice(5, 16) });
  }
  for (const p of db.prepare("SELECT p.id, p.title, p.created_at, u.nickname FROM forum_posts p JOIN users u ON u.id = p.author_id ORDER BY p.id DESC LIMIT 4").all()) {
    events.push({ text: `${p.nickname} 发布了新帖《${p.title}》`, link: `/forum/${p.id}`, time: String(p.created_at || "").slice(5, 16) });
  }
  for (const r of db.prepare("SELECT r.game_slug, r.rating, r.created_at, u.nickname FROM game_reviews r JOIN users u ON u.id = r.user_id ORDER BY r.id DESC LIMIT 3").all()) {
    const link = r.game_slug.startsWith("cg-") ? `/user-game/${r.game_slug.slice(3)}` : `/games/${r.game_slug}`;
    events.push({ text: `${r.nickname} 给作品打了 ${r.rating}★ 评价`, link, time: String(r.created_at || "").slice(5, 16) });
  }
  pulseCache = { ts: now, events: events.slice(0, 10) };
  return pulseCache.events;
}

function getRecentNewcomers(viewerId = 0) {
  const rows = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.created_at,
            (SELECT COUNT(*) FROM newcomer_welcomes w WHERE w.newcomer_id = u.id) AS welcome_count
     FROM users u WHERE u.status = 'active' ORDER BY u.id DESC LIMIT 4`
  ).all();
  const mySet = viewerId
    ? new Set(db.prepare("SELECT newcomer_id FROM newcomer_welcomes WHERE welcomer_id = ?").all(viewerId).map((r) => r.newcomer_id))
    : new Set();
  return rows.map((r) => ({ ...r, welcomedByMe: mySet.has(r.id) }));
}

function pushNotification({ userId, actorId = 0, type, title, body = "", link = "/" }) {
  if (!userId || (actorId && Number(userId) === Number(actorId))) return;
  try {
    db.prepare(
      "INSERT INTO user_notifications (user_id, actor_id, type, title, body, link) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(Number(userId), Number(actorId || 0), String(type || "system"), String(title || "").slice(0, 120), String(body || "").slice(0, 240), String(link || "/").slice(0, 200));
    sendEventToUsers([Number(userId)], "notification", { type, title, body, link });
    if (isMailerConfigured() && !isUserOnline(userId) && ["dm", "friend_request", "swipe_match", "review", "reply", "system"].includes(type)) {
      const target = db.prepare("SELECT email, nickname, COALESCE(email_notify_enabled, 1) AS email_notify_enabled, COALESCE(last_recall_email_at, 0) AS last_recall_email_at FROM users WHERE id = ?").get(Number(userId));
      const nowSec = Math.floor(Date.now() / 1000);
      if (target?.email && target.email.includes("@") && Number(target.email_notify_enabled) === 1 && nowSec - Number(target.last_recall_email_at || 0) >= 3600) {
        db.prepare("UPDATE users SET last_recall_email_at = ? WHERE id = ?").run(nowSec, Number(userId));
        sendRecallEmail({ toEmail: target.email, nickname: target.nickname, title, body, link }).catch(() => {});
      }
    }
  } catch {}
}

function fulfillOrderFromAfdian(afdianOrder) {
  if (amber.related(afdianOrder)) return amber.settle(afdianOrder);
  if (cloudray.related(afdianOrder)) return cloudray.settle(afdianOrder);
  if (!afdianOrder || Number(afdianOrder.status) !== 2 || !afdianOrder.out_trade_no) {
    return { ok: false, reason: "not_paid" };
  }
  const tradeNo = String(afdianOrder.out_trade_no).trim();
  const existing = db.prepare("SELECT id, order_no FROM recharge_orders WHERE afdian_trade_no = ?").get(tradeNo);
  if (existing) return { ok: true, alreadyFulfilled: true, order_no: existing.order_no };

  const orderNo = extractLocalOrderNo(afdianOrder);
  if (!orderNo) return { ok: false, reason: "no_order_no" };
  const localOrder = db.prepare("SELECT * FROM recharge_orders WHERE order_no = ?").get(orderNo);
  if (!localOrder) return { ok: false, reason: "order_not_found" };
  if (localOrder.status === "paid") return { ok: true, alreadyFulfilled: true, order_no: orderNo };

  const paidAmt = Number(afdianOrder.total_amount || afdianOrder.show_amount || 0);
  if (paidAmt + 0.01 < Number(localOrder.amount_cny)) {
    db.prepare("UPDATE recharge_orders SET pay_note = ? WHERE id = ?").run(
      `爱发电金额不符: 实付 ¥${paidAmt}, 应付 ¥${localOrder.amount_cny} (${tradeNo})`,
      localOrder.id
    );
    return { ok: false, reason: "amount_mismatch" };
  }

  db.prepare(
    "UPDATE recharge_orders SET status = 'paid', afdian_trade_no = ?, paid_at = CURRENT_TIMESTAMP, pay_note = ? WHERE id = ?"
  ).run(tradeNo, `爱发电自动核销 (${tradeNo})`, localOrder.id);

  if (localOrder.vip_days > 0) grantVipDays(localOrder.user_id, localOrder.vip_days);
  if (localOrder.points_amount > 0) addPointsCapped(localOrder.user_id, localOrder.points_amount);
  pushNotification({
    userId: localOrder.user_id,
    type: "order",
    title: `充值到账：${localOrder.title}`,
    body: `爱发电订单 ${tradeNo} 已核销入账`,
    link: "/store",
  });
  return { ok: true, fulfilled: true, order_no: orderNo, user_id: localOrder.user_id };
}

    if (pathname === "/amberlake" || pathname === "/amberlake/") {
      if (!["GET","HEAD"].includes(method)) return sendJson(res,405,{error:"method"});
      res.setHeader("Referrer-Policy","no-referrer");
      res.setHeader("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'");
      return serveFile(res,path.join(PUBLIC_DIR,"amberlake/index.html"),method,req);
    }
    if (pathname === "/amberlake/s01.txt" && ["GET","HEAD"].includes(method)) {
      const body=amber.feed();
      res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex","Content-Length":Buffer.byteLength(body)});
      return res.end(method==="HEAD" ? undefined : body);
    }
    if (pathname === "/api/amberlake/catalog" && method==="GET") {
      return sendJson(res,200,{open:amberOpen(),currency:"CNY",cents:amberPrice});
    }
    if (["/api/amberlake/start","/api/amberlake/verify"].includes(pathname) && method==="POST") {
      res._needsCloudSync=false;
      if (req.headers["content-type"]?.split(";")[0]!=="application/json" ||
          (req.headers.origin && req.headers.origin!=="https://"+req.headers.host && req.headers.origin!=="http://"+req.headers.host))
        return sendJson(res,403,{error:"origin"});
      if (!allowCloudrayRequest(req)) return sendJson(res,429,{error:"limit"});
      const body=await readBody(req,1024);
      const ref=amberRef(body?.ref);
      if (!ref) return sendJson(res,400,{error:"invalid"});
      if (pathname.endsWith("/start")) {
        if (amber.owns(ref)) return sendJson(res,200,{owned:true});
        if (!amberOpen()) return sendJson(res,503,{error:"closed"});
        return sendJson(res,200,{ref,url:"https://ifdian.net/item/"+amberPlan});
      }
      if (!getAfdianStatus().configured) return sendJson(res,503,{error:"unavailable"});
      const number=String(body?.number ?? "").trim();
      if (!/^\d{10,48}$/.test(number)) return sendJson(res,400,{error:"order"});
      let verified;
      try {
        const orders=await queryAfdianOrders({out_trade_no:number});
        verified=orders.filter(o=>String(o.out_trade_no)===number);
      } catch {return sendJson(res,503,{error:"unavailable"});}
      const order=verified.length===1 && verified[0];
      if (!order || order.plan_id!==amberPlan || amberRef(order.remark)!==ref)
        return sendJson(res,409,{error:"order"});
      const result=amber.settle(order);
      if ((result.ok || result.revoked) && isCloudEnabled() && !await syncDatabaseToCloud(db,DB_PATH))
        return sendJson(res,503,{error:"unavailable"});
      return result.ok ? sendJson(res,200,{owned:true}) : sendJson(res,409,{error:"order"});
    }

    if (pathname === "/cloudray" || pathname === "/cloudray/") {
      if (!["GET", "HEAD"].includes(method)) return sendJson(res,405,{error:"method"});
      res.setHeader("Referrer-Policy","no-referrer");
      res.setHeader("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
      return serveFile(res,path.join(PUBLIC_DIR,"cloudray/index.html"),method,req);
    }
    if (pathname === "/cloudray/v2.txt" && ["GET","HEAD"].includes(method)) {
      const body=cloudray.feed();
      res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store", "X-Robots-Tag":"noindex","Content-Length":Buffer.byteLength(body)});
      return res.end(method==="HEAD" ? undefined : body);
    }
    if (pathname === "/api/cloudray/catalog" && method === "GET") {
      return sendJson(res,200,{open:cloudrayOpen(),currency:"CNY",prices:{P:cloudrayItems.P.cents,L:cloudrayItems.L.cents}});
    }
    if (["/api/cloudray/start","/api/cloudray/verify"].includes(pathname) && method === "POST") {
      res._needsCloudSync=false;
      if (req.headers["content-type"]?.split(";")[0]!=="application/json" ||
          (req.headers.origin && req.headers.origin!=="https://"+req.headers.host && req.headers.origin!=="http://"+req.headers.host))
        return sendJson(res,403,{error:"origin"});
      if (!allowCloudrayRequest(req)) return sendJson(res,429,{error:"limit"});
      if (!getAfdianStatus().configured) return sendJson(res,503,{error:"closed"});
      const body=await readBody(req,2048);
      let output;
      if (pathname.endsWith("/start")) {
        if (!cloudrayOpen()) return sendJson(res,503,{error:"closed"});
        output=cloudray.start(body?.ref,body?.sku);
        if (output.error) return sendJson(res,output.error==="owned"?409:400,output);
      } else {
        const number=String(body?.number || "").trim();
        if (!/^\d{10,48}$/.test(number)) return sendJson(res,400,{error:"order"});
        let verified;
        try {
          const list=await queryAfdianOrders({out_trade_no:number});
          verified=list.filter(o=>String(o.out_trade_no)===number);
        } catch {return sendJson(res,503,{error:"unavailable"});}
        const result=verified.length===1 && cloudray.settle(verified[0]);
        if (!result?.ok) {
          if (result?.revoked && isCloudEnabled()) await syncDatabaseToCloud(db,DB_PATH);
          return sendJson(res,409,{error:"order"});
        }
        output={ok:true};
      }
      // Persist the pass association before the browser offers payment.
      if (isCloudEnabled() && !await syncDatabaseToCloud(db,DB_PATH)) return sendJson(res,503,{error:"unavailable"});
      return sendJson(res,200,output);
    }

    if (pathname === "/healthz" && method === "GET") {
      return sendJson(res, 200, { ok: true, storage: getCloudStatus(), mailer: getMailerProvider(), presence: getPresenceSnapshot(), afdian: getAfdianStatus(readSiteConfig()) });
    }

    if (pathname === "/api/download-apk" && (method === "GET" || method === "HEAD")) {
      res._needsCloudSync = false;
      const localApk = path.join(PUBLIC_DIR, "downloads", "wutongplay-android.apk");
      const cacheApk = path.join(DATA_DIR, "wutongplay-android.apk");
      const remoteUrl = process.env.ANDROID_APK_URL || "https://github.com/paofan25/wutongplay-portal/releases/download/android-latest/wutongplay-android.apk";
      let apkPath = fs.existsSync(localApk) ? localApk : "";
      if (!apkPath) {
        let needFetch = !fs.existsSync(cacheApk);
        if (!needFetch) {
          try {
            const st = fs.statSync(cacheApk);
            if (st.size < 10000 || Date.now() - st.mtimeMs > 10 * 60 * 1000) needFetch = true;
          } catch { needFetch = true; }
        }
        if (needFetch) {
          try {
            const r = await fetch(remoteUrl, { redirect: "follow", signal: AbortSignal.timeout(25000) });
            if (r.ok) {
              const buf = Buffer.from(await r.arrayBuffer());
              if (buf.length > 10000) fs.writeFileSync(cacheApk, buf);
            }
          } catch {}
        }
        if (fs.existsSync(cacheApk) && fs.statSync(cacheApk).size > 10000) apkPath = cacheApk;
      }
      if (!apkPath) {
        return sendJson(res, 503, { error: "安卓 APK 正在打包发布中，请稍候 1 分钟再试" });
      }
      const stat = fs.statSync(apkPath);
      res.writeHead(200, {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Disposition": 'attachment; filename="wutongplay-android.apk"',
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=300",
      });
      if (method === "HEAD") return res.end();
      return fs.createReadStream(apkPath).pipe(res);
    }

    if (pathname === "/api/events/stream" && method === "GET") {
      res._needsCloudSync = false;
      const sseUser = getSessionUser(req);
      const sseCid = String(urlObj.searchParams.get("cid") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
      const client = { res, userId: sseUser ? Number(sseUser.id) : 0, cid: sseCid };
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.write(": connected\n\n");
      sseClients.add(client);
      const keepalive = setInterval(() => {
        try {
          res.write(": ping\n\n");
        } catch {
          clearInterval(keepalive);
          sseClients.delete(client);
        }
      }, 25000);
      req.on("close", () => {
        clearInterval(keepalive);
        sseClients.delete(client);
      });
      return;
    }

    if (pathname === "/api/presence/ping" && method === "POST") {
      res._needsCloudSync = false;
      const body = await readBody(req).catch(() => ({}));
      const user = getSessionUser(req);
      const cid = String(body.cid || "").slice(0, 40);
      recordPresence(req, user, cid);
      try {
        const today = dateOffsetIso(0);
        const vKey = user ? `u:${user.id}` : `g:${cid || getClientIp(req)}`;
        const lastPath = String(body.path || "/").slice(0, 120);
        db.prepare(
          `INSERT INTO site_daily_visits (visit_date, visitor_key, user_id, last_path, hits)
           VALUES (?, ?, ?, ?, 1)
           ON CONFLICT(visit_date, visitor_key) DO UPDATE SET
             user_id = CASE WHEN excluded.user_id > 0 THEN excluded.user_id ELSE site_daily_visits.user_id END,
             last_path = excluded.last_path,
             hits = site_daily_visits.hits + 1`
        ).run(today, vKey, user ? user.id : 0, lastPath);
      } catch {}
      const snap = getPresenceSnapshot();
      if (user) {
        snap.unreadNotifications = db.prepare("SELECT COUNT(*) AS c FROM user_notifications WHERE user_id = ? AND is_read = 0").get(user.id).c;
        snap.unreadMessages = db.prepare("SELECT COUNT(*) AS c FROM direct_messages WHERE receiver_id = ? AND is_read = 0").get(user.id).c;
        snap.pendingFriendRequests = db.prepare("SELECT COUNT(*) AS c FROM friend_requests WHERE to_user_id = ? AND status = 'pending'").get(user.id).c;
      }
      return sendJson(res, 200, snap);
    }

    if (pathname === "/robots.txt" && method === "GET") {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: https://wutongplay.top/sitemap.xml\n");
    }

    const DEFAULT_INDEXNOW_KEY = "wutongplay2026indexnow88a7b6c5d4";
    const getIndexNowKey = (cfg) => String(cfg?.seoVerification?.indexnowKey || DEFAULT_INDEXNOW_KEY).trim();
    const getAllSitemapUrls = (base = "https://wutongplay.top") => {
      const staticPaths = ["/", "/events", "/footprints", "/discover", "/xiangqi", "/forum", "/vrc", "/live", "/arcade", "/games", "/rankings", "/support", "/store", "/legal/terms", "/legal/privacy", "/legal/refund"];
      const gamePaths = readGamesWithOverrides().map((g) => `/games/${g.slug}`);
      const cgPaths = db.prepare("SELECT id FROM user_games WHERE status = 'published' ORDER BY id DESC LIMIT 100").all().map((g) => `/user-game/${g.id}`);
      const postPaths = db.prepare("SELECT id FROM forum_posts ORDER BY id DESC LIMIT 100").all().map((p) => `/forum/${p.id}`);
      const userPaths = db.prepare("SELECT username FROM users WHERE status = 'active' LIMIT 50").all().map((u) => `/user/${u.username}`);
      return [...new Set([...staticPaths, ...gamePaths, ...cgPaths, ...postPaths, ...userPaths])].map((p) => `${base}${p}`);
    };
    const pushUrlsToIndexNow = async (urlList, cfg) => {
      const domain = String(cfg?.domain || "wutongplay.top").trim();
      const key = getIndexNowKey(cfg);
      const keyLocation = `https://${domain}/${key}.txt`;
      const resFetch = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host: domain, key, keyLocation, urlList: (urlList || []).slice(0, 500) }),
        signal: AbortSignal.timeout(10000),
      });
      return { ok: resFetch.ok, status: resFetch.status, keyLocation, pushedCount: Math.min(500, (urlList || []).length) };
    };

    if (pathname === "/sitemap.xml" && method === "GET") {
      const base = `https://${readSiteConfig().domain || "wutongplay.top"}`;
      const allUrls = getAllSitemapUrls(base);
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${allUrls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>`;
      res.writeHead(200, { "Content-Type": "application/xml; charset=utf-8" });
      return res.end(xml);
    }

    if (pathname === "/BingSiteAuth.xml" && method === "GET") {
      const bingCode = String(readSiteConfig().seoVerification?.bing || "").trim();
      if (!bingCode) { res.writeHead(404); return res.end("Not configured"); }
      res.writeHead(200, { "Content-Type": "application/xml; charset=utf-8" });
      return res.end(`<?xml version="1.0"?>\n<users>\n\t<user>${escHtml(bingCode)}</user>\n</users>\n`);
    }

    {
      const cfgNow = readSiteConfig();
      const ikey = getIndexNowKey(cfgNow);
      if (pathname === `/${ikey}.txt` && method === "GET") {
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end(ikey);
      }
      const bFile = String(cfgNow.seoVerification?.baiduVerifyFile || "").trim().replace(/^\/+/, "");
      if (bFile && pathname === `/${bFile}` && method === "GET") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(String(cfgNow.seoVerification?.baiduVerifyContent || bFile));
      }
    }

    // 1. Bootstrap
    if (pathname === "/api/bootstrap" && method === "GET") {
      const cfg = readSiteConfig();
      const games = readGamesWithOverrides();
      const user = getSessionUser(req);
      const userCount = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
      const postCount = db.prepare("SELECT COUNT(*) AS c FROM forum_posts").get().c;
      const dlSum = db.prepare("SELECT COALESCE(SUM(count), 0) AS c FROM game_downloads").get().c;

      const announcements = db
        .prepare(
          `SELECT p.id, p.title, p.board_slug, p.is_pinned, p.views, p.likes_count, p.replies_count, p.created_at,
                  u.nickname AS author_name, u.avatar_emoji, u.avatar_url
           FROM forum_posts p JOIN users u ON u.id = p.author_id
           ORDER BY p.is_pinned DESC, p.created_at DESC LIMIT 12`
        )
        .all();

      const topScores = db
        .prepare("SELECT game_id, player_name, score, detail_text, created_at FROM game_scores ORDER BY score DESC LIMIT 10")
        .all();

      const galleryPosts = db
        .prepare("SELECT id, title, images_json FROM forum_posts WHERE images_json != '[]' ORDER BY created_at DESC LIMIT 8")
        .all();
      const recentGallery = [];
      for (const gp of galleryPosts) {
        try {
          const imgs = JSON.parse(gp.images_json || "[]");
          for (const url of imgs) {
            if (recentGallery.length < 4) recentGallery.push({ url, postId: gp.id, title: gp.title });
          }
        } catch {}
      }

      const boards = db
        .prepare(
          `SELECT b.*, COUNT(p.id) AS post_count
           FROM forum_boards b LEFT JOIN forum_posts p ON p.board_slug = b.slug
           GROUP BY b.slug ORDER BY b.sort_order ASC`
        )
        .all();

      const recentFootprints = db
        .prepare(
          `SELECT f.*, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title
           FROM footprints f JOIN users u ON u.id = f.user_id
           ORDER BY f.created_at DESC LIMIT 6`
        )
        .all();

      const vrcWorlds = db.prepare("SELECT * FROM vrc_worlds ORDER BY sort_order ASC, id ASC").all();
      const today = new Date().toISOString().slice(0, 10);
      const checkedInToday = user
        ? Boolean(db.prepare("SELECT 1 FROM user_checkins WHERE user_id = ? AND checkin_date = ?").get(user.id, today))
        : false;

      return sendJson(res, 200, {
        siteConfig: cfg,
        user,
        checkedInToday,
        checkinState: computeCheckinState(user),
        dailyPoll: getDailyPoll(user),
        pulse: getCommunityPulse(),
        newcomers: getRecentNewcomers(user ? user.id : 0),
        upcomingEvents: db.prepare("SELECT id, title, category, event_time, location, reward_points, (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = community_events.id) AS attendees_count FROM community_events WHERE status = 'open' ORDER BY id DESC LIMIT 4").all(),
        stats: {
          totalGames: games.length,
          webglGames: games.filter((g) => g.webgl_playable).length,
          users: userCount,
          posts: postCount,
          downloads: dlSum,
        },
        boards,
        announcements,
        recentFootprints,
        vrcWorlds,
        topScores,
        recentGallery,
        chibiRoles: CHIBI_ROLES,
        badgesCatalog: BADGE_CATALOG,
        framesCatalog: FRAME_CATALOG,
        themesCatalog: THEME_CATALOG,
        titlesCatalog: TITLE_CATALOG,
        giftCatalog: GIFT_CATALOG,
        pointsCap: user ? getPointsCap(user) : POINTS_CAP_FREE,
        isVip: user ? isVipUser(user) : false,
        ownedGames: user ? db.prepare("SELECT game_slug FROM user_owned_games WHERE user_id = ?").all(user.id).map((r) => r.game_slug) : [],
        unreadNotifications: user ? db.prepare("SELECT COUNT(*) AS c FROM user_notifications WHERE user_id = ? AND is_read = 0").get(user.id).c : 0,
        unreadMessages: user ? db.prepare("SELECT COUNT(*) AS c FROM direct_messages WHERE receiver_id = ? AND is_read = 0").get(user.id).c : 0,
        pendingFriendRequests: user ? db.prepare("SELECT COUNT(*) AS c FROM friend_requests WHERE to_user_id = ? AND status = 'pending'").get(user.id).c : 0,
        followCounts: user ? {
          followers_count: db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE following_id = ?").get(user.id).c,
          following_count: db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE follower_id = ?").get(user.id).c,
        } : { followers_count: 0, following_count: 0 },
        presence: getPresenceSnapshot(),
        profileCompletion: user ? evaluateAndAwardProfileMilestones(user.id, false) : null,
        vrcMembers: db.prepare(
          `SELECT id, username, nickname, avatar_url, avatar_frame, vrc_name, vrc_rank, vrc_status, vrc_status_desc, vrc_current_world, vrc_device
           FROM users WHERE status = 'active' AND (vrc_name != '' OR vrc_profile_url != '')
           ORDER BY last_login_at DESC LIMIT 8`
        ).all().map((m) => {
          const on = isUserOnline(m.id);
          return {
            ...m,
            is_online: on,
            vrc_online: on,
            state: on ? "online" : "offline",
            status_label: on ? (m.vrc_status === "Do Not Disturb" ? "勿扰" : (m.vrc_status || "在线")) : "不在线",
            status_color_key: on ? String(m.vrc_status || "active").toLowerCase() : "offline",
          };
        }),
        communityGames: db.prepare(
          `SELECT g.*, u.username, u.nickname AS author_name, u.avatar_url AS author_avatar, u.avatar_frame AS author_frame
           FROM user_games g JOIN users u ON u.id = g.author_id
           WHERE g.status = 'published' ORDER BY g.id DESC LIMIT 12`
        ).all(),
        miniRankings: {
          points: db.prepare("SELECT username, nickname, avatar_url, avatar_frame, points FROM users WHERE status = 'active' ORDER BY points DESC LIMIT 5").all(),
          playtime: db.prepare("SELECT username, nickname, avatar_url, avatar_frame, playtime_seconds FROM users WHERE status = 'active' ORDER BY playtime_seconds DESC LIMIT 5").all(),
          charm: db.prepare("SELECT username, nickname, avatar_url, avatar_frame, charm FROM users WHERE status = 'active' ORDER BY charm DESC LIMIT 5").all(),
        },
      });
    }

    // 2. Auth
    if (pathname === "/api/auth/register" && method === "POST") {
      const body = await readBody(req);
      const username = String(body.username || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const vrcInput = String(body.vrc_input || "").trim().slice(0, 240);
      let parsedVrc = null;
      if (vrcInput && (/usr_[0-9a-f-]{36}/i.test(vrcInput) || /vrchat\.com\//i.test(vrcInput))) {
        parsedVrc = await parseVrcInput(vrcInput).catch(() => null);
      }

      const vrc_name = String(body.vrc_name || (parsedVrc?.ok ? parsedVrc.name : "") || (!parsedVrc && vrcInput ? vrcInput : "")).trim().slice(0, 40);
      const nickname = String(body.nickname || vrc_name || username).trim().slice(0, 40);
      const rawVrcUrl = String(body.vrc_profile_url || (parsedVrc?.ok ? parsedVrc.web_url : "") || "").trim().slice(0, 200);
      const vrc_profile_url = rawVrcUrl.startsWith("https://vrchat.com/") ? rawVrcUrl : "";
      const rawRank = String(body.vrc_rank || (parsedVrc?.ok && parsedVrc.rank ? parsedVrc.rank : "") || "User");
      const vrc_rank = ["Visitor", "New User", "User", "Known", "Known User", "Trusted", "Trusted User"].includes(rawRank) ? rawRank : "User";
      const vrc_status = ["Join Me", "Active", "Ask Me", "Do Not Disturb"].includes(body.vrc_status) ? body.vrc_status : "Join Me";
      const vrc_device = String(body.vrc_device || "PCVR").trim().slice(0, 24);
      const bio = String(body.bio || (parsedVrc?.ok ? parsedVrc.description : "") || "热爱 VRChat 与独立游戏的探索者").trim().slice(0, 200);

      const rawInvite = String(body.invite_code || "").trim().toUpperCase();
      const inviter = rawInvite ? db.prepare("SELECT id, vip_until FROM users WHERE UPPER(invite_code) = ?").get(rawInvite) : null;
      const myInviteCode = `WT${crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5)}`;

      const rolePick = CHIBI_ROLES[Math.floor(Math.random() * CHIBI_ROLES.length)];
      const rawAvatar = String(body.avatar_url || (parsedVrc?.ok ? parsedVrc.image_url : "") || "").trim();
      const avatar_url = (rawAvatar.startsWith("/api/vrc/img?url=") || isSafeMediaUrl(rawAvatar)) ? rawAvatar : rolePick.url;
      const info = db
        .prepare(
          `INSERT INTO users (username, email, password_hash, nickname, avatar_url, avatar_frame, vrc_name, vrc_profile_url, vrc_rank, vrc_status, vrc_device, bio, invite_code, invited_by, last_login_at)
           VALUES (?, ?, ?, ?, ?, 'starlight', ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .run(username, email, hashPassword(password), nickname, avatar_url, vrc_name, vrc_profile_url, vrc_rank, vrc_status, vrc_device, bio, myInviteCode, inviter ? inviter.id : 0);

      if (inviter) {
        addPointsCapped(Number(info.lastInsertRowid), 80);
        const invReward = isVipUser(inviter) ? 220 : 150;
        addPointsCapped(inviter.id, invReward);
        db.prepare("INSERT OR IGNORE INTO invite_records (inviter_id, invitee_id, reward_points) VALUES (?, ?, ?)").run(
          inviter.id, Number(info.lastInsertRowid), invReward
        );
      }

      const token = crypto.randomBytes(32).toString("hex");
      db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))").run(
        token,
        info.lastInsertRowid
      );

      const newUid = Number(info.lastInsertRowid);
      const adminUser = db.prepare("SELECT id, username, nickname FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get();
      const welcomeText = String(
        readSiteConfig().welcomeDmText ??
          "欢迎来梧桐VRC玩呀～我是站长，刚注册完可以先去个人主页换个头像和头图，右边的新手任务和免费试玩小游戏也能顺手领点积分。平时跑 VRC 地图或者玩游戏碰到任何问题，直接在这条私信回我就行！"
      ).trim().slice(0, 600);
      if (adminUser && adminUser.id !== newUid && welcomeText) {
        db.prepare(
          "INSERT INTO direct_messages (sender_id, receiver_id, content, image_url, msg_type) VALUES (?, ?, ?, '', 'text')"
        ).run(adminUser.id, newUid, welcomeText);
        pushNotification({
          userId: newUid,
          actorId: adminUser.id,
          type: "dm",
          title: `${adminUser.nickname} 给你发来欢迎私信`,
          body: welcomeText.slice(0, 80),
          link: `/messages/${adminUser.username}`,
        });
      }
      try {
        db.prepare("INSERT INTO footprints (user_id, mood, content) VALUES (?, ?, ?)").run(
          newUid,
          "🌸 新人报到",
          `大家好！我是刚入社的 ${nickname}，欢迎一起跑图、下棋或聊聊喜欢的游戏~`
        );
      } catch {}

      const user = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(info.lastInsertRowid);
      return sendJson(res, 201, { user }, {
        "Set-Cookie": `wt_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`,
      });
    }

    if (pathname === "/api/auth/login" && method === "POST") {
      const body = await readBody(req);
      const account = String(body.account || body.username || "").trim();
      const password = String(body.password || "");
      const userRow = db
        .prepare("SELECT * FROM users WHERE username = ? OR email = ?")
        .get(account, account.toLowerCase());

      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        return sendJson(res, 401, { error: "账号或密码错误" });
      }
      if (userRow.status === "banned") {
        return sendJson(res, 403, { error: "该账号已被管理员封禁，请联系客服" });
      }

      db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(userRow.id);
      const token = crypto.randomBytes(32).toString("hex");
      db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))").run(
        token,
        userRow.id
      );

      const { password_hash, ...safeUser } = userRow;
      return sendJson(res, 200, { user: safeUser }, {
        "Set-Cookie": `wt_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`,
      });
    }

    if (pathname === "/api/auth/logout" && method === "POST") {
      const cookies = parseCookies(req);
      if (cookies.wt_session) db.prepare("DELETE FROM sessions WHERE token = ?").run(cookies.wt_session);
      return sendJson(res, 200, { ok: true }, {
        "Set-Cookie": "wt_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0",
      });
    }

    if (pathname === "/api/auth/change-password" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      if (newPassword.length < 8) return sendJson(res, 400, { error: "新密码至少 8 位" });
      const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id);
      if (!row || !verifyPassword(currentPassword, row.password_hash)) {
        return sendJson(res, 400, { error: "当前密码不正确" });
      }
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(newPassword), user.id);
      const curToken = parseCookies(req).wt_session || "";
      db.prepare("DELETE FROM sessions WHERE user_id = ? AND token != ?").run(user.id, curToken);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/auth/forgot-password/send" && method === "POST") {
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      if (!email.includes("@") || email.length < 5) {
        return sendJson(res, 400, { error: "请输入有效的注册邮箱" });
      }
      const user = db.prepare("SELECT id, email, nickname, status FROM users WHERE LOWER(email) = ?").get(email);
      if (!user) return sendJson(res, 404, { error: "该邮箱尚未注册，请核对邮箱或联系站长" });
      if (user.status === "banned") return sendJson(res, 403, { error: "该账号已被封禁，无法重置密码" });

      const nowSec = Math.floor(Date.now() / 1000);
      const last = db.prepare("SELECT created_at FROM password_reset_codes WHERE LOWER(email) = ? ORDER BY id DESC LIMIT 1").get(email);
      if (last && nowSec - last.created_at < 60) {
        const retry = 60 - (nowSec - last.created_at);
        return sendJson(res, 429, { error: `发送太频繁，请 ${retry} 秒后再试`, retry_after_sec: retry });
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = crypto.createHash("sha256").update(`${email}:${code}`).digest("hex");
      db.prepare("UPDATE password_reset_codes SET used = 1 WHERE user_id = ? AND used = 0").run(user.id);
      const info = db.prepare(
        "INSERT INTO password_reset_codes (user_id, email, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
      ).run(user.id, email, codeHash, nowSec + 600, nowSec);

      try {
        await sendResetCodeEmail(user.email, user.nickname, code);
      } catch (err) {
        db.prepare("UPDATE password_reset_codes SET used = 1 WHERE id = ?").run(info.lastInsertRowid);
        return sendJson(res, 503, { error: err.message });
      }
      return sendJson(res, 200, { ok: true, message: "验证码已发送至您的邮箱，10 分钟内有效", retry_after_sec: 60 });
    }

    if (pathname === "/api/auth/forgot-password/reset" && method === "POST") {
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const code = String(body.code || "").trim();
      const newPassword = String(body.newPassword || "");
      if (!email.includes("@")) return sendJson(res, 400, { error: "请输入有效邮箱" });
      if (!/^\d{6}$/.test(code)) return sendJson(res, 400, { error: "请输入 6 位数字验证码" });
      if (newPassword.length < 8) return sendJson(res, 400, { error: "新密码至少 8 位" });

      const nowSec = Math.floor(Date.now() / 1000);
      const row = db.prepare("SELECT * FROM password_reset_codes WHERE LOWER(email) = ? AND used = 0 ORDER BY id DESC LIMIT 1").get(email);
      if (!row || row.expires_at < nowSec) {
        return sendJson(res, 400, { error: "验证码已过期或不存在，请重新获取" });
      }
      if (row.attempts >= 5) {
        db.prepare("UPDATE password_reset_codes SET used = 1 WHERE id = ?").run(row.id);
        return sendJson(res, 429, { error: "错误次数过多，该验证码已作废，请重新获取" });
      }
      const expectedHash = crypto.createHash("sha256").update(`${email}:${code}`).digest("hex");
      const match = crypto.timingSafeEqual(Buffer.from(row.code_hash, "hex"), Buffer.from(expectedHash, "hex"));
      if (!match) {
        db.prepare("UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = ?").run(row.id);
        return sendJson(res, 400, { error: `验证码不正确，还可尝试 ${Math.max(0, 4 - row.attempts)} 次` });
      }

      db.prepare("UPDATE password_reset_codes SET used = 1 WHERE id = ?").run(row.id);
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(newPassword), row.user_id);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.user_id);
      return sendJson(res, 200, { ok: true, message: "密码重置成功，请使用新密码登录" });
    }

function areMutualFollowers(uidA, uidB) {
  if (!uidA || !uidB || uidA === uidB) return false;
  return Boolean(
    db.prepare("SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?").get(uidA, uidB) &&
    db.prepare("SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?").get(uidB, uidA)
  );
}

function getCombinedFriends(userId) {
  const mutualRows = db.prepare(
    `SELECT u.id AS uid, u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title, u.bio,
            u.vrc_name, u.vrc_rank, u.vrc_status, u.vrc_profile_url
     FROM user_follows f1
     JOIN user_follows f2 ON f2.follower_id = f1.following_id AND f2.following_id = f1.follower_id
     JOIN users u ON u.id = f1.following_id
     WHERE f1.follower_id = ?
     ORDER BY f1.created_at DESC`
  ).all(userId);
  const reqRows = db.prepare(
    `SELECT u.id AS uid, u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title, u.bio,
            u.vrc_name, u.vrc_rank, u.vrc_status, u.vrc_profile_url
     FROM friend_requests fr
     JOIN users u ON u.id = CASE WHEN fr.from_user_id = ? THEN fr.to_user_id ELSE fr.from_user_id END
     WHERE fr.status = 'accepted' AND (fr.from_user_id = ? OR fr.to_user_id = ?)
     ORDER BY fr.id DESC`
  ).all(userId, userId, userId);

  const map = new Map();
  for (const r of mutualRows) {
    map.set(r.uid, { ...r, friend_source: "mutual", is_mutual: true, is_online: isUserOnline(r.uid) });
  }
  for (const r of reqRows) {
    if (!map.has(r.uid)) {
      map.set(r.uid, { ...r, friend_source: "request", is_mutual: false, is_online: isUserOnline(r.uid) });
    }
  }
  return [...map.values()];
}

function isBlockedEitherWay(uidA, uidB) {
  if (!uidA || !uidB || uidA === uidB) return false;
  return Boolean(
    db.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)").get(uidA, uidB, uidB, uidA)
  );
}

function getBlockedIdsSet(uid) {
  if (!uid) return new Set();
  return new Set(db.prepare("SELECT blocked_id FROM user_blocks WHERE blocker_id = ?").all(uid).map((r) => r.blocked_id));
}

function buildUserProfilePayload(targetId, viewerId = null) {
  const user = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(targetId);
  if (!user) return null;
  const level = Math.max(1, Math.floor(Math.sqrt(Math.max(0, user.points) / 40)) + 1);
  const next_level_points = level * level * 40;
  const rank_points = 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND points > ?").get(user.points).c;
  const rank_playtime = 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND playtime_seconds > ?").get(user.playtime_seconds || 0).c;
  const rank_charm = 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND charm > ?").get(user.charm || 0).c;
  const rank_xiangqi = 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND COALESCE(xiangqi_elo, 1200) > ?").get(user.xiangqi_elo ?? 1200).c;
  const followers_count = db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE following_id = ?").get(targetId).c;
  const following_count = db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE follower_id = ?").get(targetId).c;
  const is_following = viewerId && viewerId !== targetId
    ? Boolean(db.prepare("SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?").get(viewerId, targetId))
    : false;
  const is_mutual = is_following
    ? Boolean(db.prepare("SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?").get(targetId, viewerId))
    : false;
  let gift_cooldown_sec = 0;
  if (viewerId && viewerId !== targetId) {
    const lastGift = db.prepare("SELECT created_at FROM user_gifts_log WHERE sender_id = ? AND target_id = ? ORDER BY created_at DESC LIMIT 1").get(viewerId, targetId);
    if (lastGift) {
      const elapsed = Math.floor(Date.now() / 1000) - lastGift.created_at;
      if (elapsed < 3600) gift_cooldown_sec = 3600 - elapsed;
    }
  }
  const friends = getCombinedFriends(targetId);
  const friends_count = friends.length;
  let friend_status = "none";
  let pending_request_id = 0;
  if (viewerId && viewerId !== targetId) {
    if (is_mutual) {
      friend_status = "friends";
    } else {
      const fr = db.prepare(
        "SELECT id, from_user_id, to_user_id, status FROM friend_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?) ORDER BY id DESC LIMIT 1"
      ).get(viewerId, targetId, targetId, viewerId);
      if (fr) {
        if (fr.status === "accepted") friend_status = "friends";
        else if (fr.status === "pending") {
          friend_status = fr.from_user_id === viewerId ? "pending_sent" : "pending_received";
          if (fr.to_user_id === viewerId) pending_request_id = fr.id;
        }
      }
    }
  }

  const gameStats = db.prepare(
    `SELECT game_id, game_title, SUM(duration_sec) AS total_sec, COUNT(*) AS matches,
            SUM(CASE WHEN result = 'win' THEN 1 ELSE 0 END) AS wins,
            MAX(score) AS best_score, MAX(created_at) AS last_played
     FROM game_play_sessions WHERE user_id = ? GROUP BY game_id ORDER BY total_sec DESC`
  ).all(targetId);
  const recentMatches = db.prepare(
    "SELECT id, game_id, game_title, duration_sec, score, result, detail_text, created_at FROM game_play_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 15"
  ).all(targetId);
  const scores = db.prepare(
    "SELECT game_id, score, detail_text, created_at FROM game_scores WHERE user_id = ? ORDER BY score DESC LIMIT 10"
  ).all(targetId);
  const posts = db.prepare(
    "SELECT id, board_slug, title, likes_count, replies_count, created_at FROM forum_posts WHERE author_id = ? ORDER BY created_at DESC LIMIT 15"
  ).all(targetId);
  const footprints = db.prepare(
    "SELECT id, mood, content, image_url, location_tag, likes_count, replies_count, created_at FROM footprints WHERE user_id = ? ORDER BY created_at DESC LIMIT 12"
  ).all(targetId);
  const reviews = db.prepare(
    "SELECT id, game_slug, rating, content, created_at FROM game_reviews WHERE user_id = ? ORDER BY created_at DESC LIMIT 12"
  ).all(targetId);
  const guestbook = db.prepare(
    `SELECT g.id, g.profile_user_id, g.author_id, g.content, g.gift_type, g.created_at,
            u.username AS author_username, u.nickname AS author_name, u.avatar_url AS author_avatar, u.avatar_frame AS author_frame
     FROM profile_guestbook g JOIN users u ON u.id = g.author_id
     WHERE g.profile_user_id = ? ORDER BY g.created_at DESC LIMIT 20`
  ).all(targetId);
  const visitors = db.prepare(
    `SELECT v.visitor_id, v.visited_at, u.username, u.nickname, u.avatar_url, u.avatar_frame
     FROM profile_visitors v JOIN users u ON u.id = v.visitor_id
     WHERE v.profile_user_id = ? ORDER BY v.visited_at DESC LIMIT 8`
  ).all(targetId);
  const rawFollowers = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title, u.vrc_name, u.bio FROM user_follows f JOIN users u ON u.id = f.follower_id WHERE f.following_id = ? ORDER BY f.created_at DESC LIMIT 50`
  ).all(targetId);
  const rawFollowing = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title, u.vrc_name, u.bio FROM user_follows f JOIN users u ON u.id = f.following_id WHERE f.follower_id = ? ORDER BY f.created_at DESC LIMIT 50`
  ).all(targetId);
  const viewerFollowSet = viewerId
    ? new Set(db.prepare("SELECT following_id FROM user_follows WHERE follower_id = ?").all(viewerId).map((r) => r.following_id))
    : new Set();
  const viewerFollowedBySet = viewerId
    ? new Set(db.prepare("SELECT follower_id FROM user_follows WHERE following_id = ?").all(viewerId).map((r) => r.follower_id))
    : new Set();
  const followers = rawFollowers.map((r) => ({
    ...r,
    viewer_following: viewerFollowSet.has(r.id),
    viewer_mutual: viewerFollowSet.has(r.id) && viewerFollowedBySet.has(r.id),
  }));
  const following = rawFollowing.map((r) => ({
    ...r,
    viewer_following: viewerFollowSet.has(r.id),
    viewer_mutual: viewerFollowSet.has(r.id) && viewerFollowedBySet.has(r.id),
  }));
  const favoritePosts = db.prepare(
    `SELECT p.id, p.title, p.likes_count, p.favorites_count, p.replies_count, p.created_at, u.nickname AS author_name, b.name AS board_name
     FROM post_favorites pf JOIN forum_posts p ON p.id = pf.post_id JOIN users u ON u.id = p.author_id JOIN forum_boards b ON b.slug = p.board_slug
     WHERE pf.user_id = ? ORDER BY pf.created_at DESC LIMIT 20`
  ).all(targetId);
  const favoriteFootprints = db.prepare(
    `SELECT fp.id, fp.mood, fp.content, fp.created_at, u.nickname, u.username
     FROM footprint_favorites ff JOIN footprints fp ON fp.id = ff.footprint_id JOIN users u ON u.id = fp.user_id
     WHERE ff.user_id = ? ORDER BY ff.created_at DESC LIMIT 20`
  ).all(targetId);

  return {
    user: {
      ...user,
      uid_code: 100000 + user.id,
      level,
      next_level_points,
      rank_points,
      rank_playtime,
      rank_charm,
      rank_xiangqi,
      followers_count,
      following_count,
      is_following,
      is_mutual,
      is_blocked: viewerId && viewerId !== targetId ? Boolean(db.prepare("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").get(viewerId, targetId)) : false,
      blocked_by_target: viewerId && viewerId !== targetId ? Boolean(db.prepare("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").get(targetId, viewerId)) : false,
      gift_cooldown_sec,
      friend_status,
      pending_request_id,
      friends_count,
      is_online: isUserOnline(targetId),
      is_vip: isVipUser(user),
      points_cap: getPointsCap(user),
    },
    ownedGames: db.prepare("SELECT game_slug, cost_points, redeemed_at FROM user_owned_games WHERE user_id = ? ORDER BY redeemed_at DESC").all(targetId),
    receivedGifts: db.prepare(
      `SELECT g.gift_name, g.charm_gain, g.note, g.created_at, u.username AS sender_username, u.nickname AS sender_name
       FROM gift_transactions g JOIN users u ON u.id = g.sender_id WHERE g.target_id = ? ORDER BY g.id DESC LIMIT 12`
    ).all(targetId),
    gameStats,
    recentMatches,
    scores,
    posts,
    footprints,
    reviews,
    guestbook,
    visitors,
    friends: friends.slice(0, 50),
    followers,
    following,
    favoritePosts,
    favoriteFootprints,
  };
}

    if (pathname === "/api/auth/me" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "未登录" });
      return sendJson(res, 200, buildUserProfilePayload(user.id, user.id));
    }

function getVrcAuthCookie() {
  const envC = (process.env.VRCHAT_AUTH_COOKIE || "").trim();
  if (envC) return envC;
  try {
    const row = db.prepare("SELECT v FROM site_secrets WHERE k = 'vrchat_auth_cookie'").get();
    return row ? String(row.v || "").trim() : "";
  } catch {
    return "";
  }
}

async function resolveMemberVrcLive(u) {
  const cookie = getVrcAuthCookie();
  const live = await fetchLiveVrcUserStatus(u.vrc_profile_url, cookie).catch(() => ({ liveApi: false }));
  if (live.liveApi) {
    return {
      ok: true,
      is_online: isUserOnline(u.id),
      vrc_online: Boolean(live.vrcOnline),
      state: live.state,
      status_label: live.statusLabel,
      status_color_key: live.statusColorKey,
      vrc_name: live.displayName || u.vrc_name || "",
      vrc_rank: u.vrc_rank || "User",
      vrc_status: live.statusLabel,
      vrc_status_desc: live.statusDescription || u.vrc_status_desc || "",
      vrc_device: live.platformLabel || u.vrc_device || "PCVR",
      vrc_current_world: live.worldName || "",
      vrc_world_url: live.worldUrl || "",
      live_source: "vrchat_api",
    };
  }
  const siteOnline = isUserOnline(u.id);
  let worldName = u.vrc_current_world || "";
  let worldUrl = "";
  if (siteOnline && /wrld_[0-9a-f-]{36}/i.test(worldName)) {
    const w = await parseVrcInput(worldName).catch(() => null);
    if (w?.ok && w.name) {
      worldName = w.name;
      worldUrl = w.web_url || "";
    }
  }
  const statusLabel = !siteOnline
    ? "不在线"
    : u.vrc_status === "Do Not Disturb"
    ? "勿扰"
    : (u.vrc_status || "在线");
  return {
    ok: true,
    is_online: siteOnline,
    vrc_online: siteOnline,
    state: siteOnline ? "online" : "offline",
    status_label: statusLabel,
    status_color_key: siteOnline ? String(u.vrc_status || "active").toLowerCase() : "offline",
    vrc_name: u.vrc_name || "",
    vrc_rank: u.vrc_rank || "User",
    vrc_status: statusLabel,
    vrc_status_desc: siteOnline ? (u.vrc_status_desc || "") : "",
    vrc_device: u.vrc_device || "PCVR",
    vrc_current_world: siteOnline ? worldName : "",
    vrc_world_url: worldUrl,
    live_source: "portal_live",
  };
}

    if (pathname === "/api/vrc/live-status" && method === "GET") {
      res._needsCloudSync = false;
      const uname = String(urlObj.searchParams.get("username") || "").trim();
      const u = uname ? db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE username = ?`).get(uname) : null;
      if (!u) return sendJson(res, 404, { error: "用户不存在" });
      return sendJson(res, 200, await resolveMemberVrcLive(u));
    }

    if (pathname === "/api/vrc/members-live" && method === "GET") {
      res._needsCloudSync = false;
      const rows = db.prepare(
        `SELECT ${SAFE_USER_COLS} FROM users WHERE status = 'active' AND (vrc_name != '' OR vrc_profile_url != '')
         ORDER BY last_login_at DESC LIMIT 10`
      ).all();
      const members = await Promise.all(
        rows.map(async (u) => {
          const live = await resolveMemberVrcLive(u);
          return {
            username: u.username,
            nickname: u.nickname,
            avatar_url: u.avatar_url,
            avatar_frame: u.avatar_frame,
            ...live,
          };
        })
      );
      members.sort((a, b) => Number(b.vrc_online) - Number(a.vrc_online));
      return sendJson(res, 200, { ok: true, apiConnected: Boolean(getVrcAuthCookie()), members });
    }

    if (pathname === "/api/admin/vrc/auth-status" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      const envC = (process.env.VRCHAT_AUTH_COOKIE || "").trim();
      const dbRow = db.prepare("SELECT updated_at FROM site_secrets WHERE k = 'vrchat_auth_cookie'").get();
      return sendJson(res, 200, {
        connected: Boolean(envC || dbRow),
        source: envC ? "env" : dbRow ? "db" : "none",
      });
    }

    if (pathname === "/api/admin/vrc/auth" && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const body = await readBody(req);
      let finalCookie = "";
      let displayName = "";
      if (body.cookie) {
        const chk = await testVrcAuthCookie(body.cookie);
        if (!chk.ok) return sendJson(res, 400, { error: chk.error });
        finalCookie = String(body.cookie).trim();
        displayName = chk.displayName;
      } else {
        const lr = await loginVrcServiceAccount({
          username: body.username,
          password: body.password,
          twoFactorCode: body.twoFactorCode,
          twoFactorType: body.twoFactorType,
          existingCookie: body.tempCookie,
        });
        if (lr.needs2fa) {
          return sendJson(res, 200, { ok: false, needs2fa: true, twoFactorTypes: lr.twoFactorTypes, tempCookie: lr.cookie });
        }
        if (!lr.ok) return sendJson(res, 400, { error: lr.error || "VRChat 登录失败" });
        finalCookie = lr.cookie;
        displayName = lr.displayName;
      }
      db.prepare(
        "INSERT INTO site_secrets (k, v, updated_at) VALUES ('vrchat_auth_cookie', ?, CURRENT_TIMESTAMP) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = CURRENT_TIMESTAMP"
      ).run(finalCookie);
      clearVrcLiveCache();
      return sendJson(res, 200, { ok: true, connected: true, displayName });
    }

    if (pathname === "/api/admin/vrc/auth" && method === "DELETE") {
      if (!requireAdmin(req, res)) return;
      db.prepare("DELETE FROM site_secrets WHERE k = 'vrchat_auth_cookie'").run();
      clearVrcLiveCache();
      return sendJson(res, 200, { ok: true, connected: false });
    }

    if (pathname === "/api/auth/vrc-status" && method === "PATCH") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      res._debounceCloudSync = true;
      const body = await readBody(req);
      const vrc_status = ["Join Me", "Active", "Ask Me", "Do Not Disturb"].includes(body.vrc_status)
        ? body.vrc_status
        : (user.vrc_status || "Join Me");
      const vrc_status_desc = body.vrc_status_desc !== undefined
        ? String(body.vrc_status_desc).trim().slice(0, 60)
        : (user.vrc_status_desc || "");
      const vrc_current_world = body.vrc_current_world !== undefined
        ? String(body.vrc_current_world).trim().slice(0, 120)
        : (user.vrc_current_world || "");
      const vrc_device = body.vrc_device !== undefined
        ? String(body.vrc_device).trim().slice(0, 24)
        : (user.vrc_device || "PCVR");
      db.prepare(
        "UPDATE users SET vrc_status = ?, vrc_status_desc = ?, vrc_current_world = ?, vrc_device = ? WHERE id = ?"
      ).run(vrc_status, vrc_status_desc, vrc_current_world, vrc_device, user.id);
      const updated = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(user.id);
      broadcastEvent("vrc_status_update", {
        username: updated.username,
        nickname: updated.nickname,
        avatar_url: updated.avatar_url,
        vrc_name: updated.vrc_name,
        vrc_status: updated.vrc_status,
        vrc_status_desc: updated.vrc_status_desc,
        vrc_current_world: updated.vrc_current_world,
        vrc_device: updated.vrc_device,
      });
      return sendJson(res, 200, { ok: true, user: updated });
    }

function evaluateAndAwardProfileMilestones(userId, doAward = false) {
  const u = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(userId);
  if (!u) return { pct: 0, doneCount: 0, totalCount: 5, earnedPoints: 0, maxPoints: 180, items: [], rewardsGranted: [], totalRewardAdded: 0 };
  const claimedSet = new Set(
    db.prepare("SELECT task_key FROM user_task_claims WHERE user_id = ? AND period_key = 'profile'").all(userId).map((r) => r.task_key)
  );
  const baseDone = {
    prof_avatar: Boolean(u.avatar_url && !u.avatar_url.endsWith("/role_1.png")),
    prof_banner: Boolean(u.banner_url || u.swipe_cover_url),
    prof_bio: Boolean((u.bio || "").trim().length >= 6 || (u.signature || "").trim().length >= 4),
    prof_vrc: Boolean((u.vrc_name || "").trim() || (u.vrc_profile_url || "").trim()),
    prof_swipe_card: Boolean((u.swipe_headline || "").trim().length >= 4 && (u.swipe_looking_for || "").trim().length >= 2),
  };
  const allFive = Object.values(baseDone).every(Boolean);
  const defs = [
    { key: "prof_avatar", title: "自定义头像", reward: 25, done: baseDone.prof_avatar },
    { key: "prof_banner", title: "头图 / 划卡封面", reward: 30, done: baseDone.prof_banner },
    { key: "prof_bio", title: "简介与签名", reward: 25, done: baseDone.prof_bio },
    { key: "prof_vrc", title: "绑定 VRC 信息", reward: 30, done: baseDone.prof_vrc },
    { key: "prof_swipe_card", title: "设置划卡名片", reward: 40, done: baseDone.prof_swipe_card },
    { key: "prof_all_done", title: "全满额外大奖", reward: 30, done: allFive },
  ];
  const rewardsGranted = [];
  let totalRewardAdded = 0;
  if (doAward) {
    for (const m of defs) {
      if (m.done && !claimedSet.has(m.key)) {
        db.prepare("INSERT OR IGNORE INTO user_task_claims (user_id, task_key, period_key, reward_points) VALUES (?, ?, 'profile', ?)").run(userId, m.key, m.reward);
        const pts = addPointsCapped(userId, m.reward);
        claimedSet.add(m.key);
        rewardsGranted.push({ key: m.key, title: m.title, reward: m.reward });
        totalRewardAdded += pts.added;
      }
    }
  }
  const doneCount = defs.slice(0, 5).filter((m) => m.done).length;
  const earnedPoints = defs.filter((m) => claimedSet.has(m.key)).reduce((s, m) => s + m.reward, 0);
  return {
    pct: Math.round((doneCount / 5) * 100),
    doneCount,
    totalCount: 5,
    earnedPoints,
    maxPoints: 180,
    items: defs.map((m) => ({ ...m, claimed: claimedSet.has(m.key) })),
    rewardsGranted,
    totalRewardAdded,
  };
}

    if (pathname === "/api/profile/completion" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 200, { pct: 0, doneCount: 0, totalCount: 5, earnedPoints: 0, maxPoints: 180, items: [] });
      return sendJson(res, 200, evaluateAndAwardProfileMilestones(user.id, false));
    }

    if (pathname === "/api/auth/profile" && method === "PATCH") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      let nextUsername = user.username;
      if (body.username !== undefined) {
        const rawU = String(body.username || "").trim();
        if (rawU && rawU !== user.username) {
          if (!/^[a-zA-Z0-9_]{2,20}$/.test(rawU)) {
            return sendJson(res, 400, { error: "用户名需为 2-20 位字母、数字或下划线" });
          }
          const dupU = db.prepare("SELECT id FROM users WHERE LOWER(username) = ? AND id != ?").get(rawU.toLowerCase(), user.id);
          if (dupU) return sendJson(res, 409, { error: "该用户名已被占用" });
          nextUsername = rawU;
        }
      }
      const nickname = String(body.nickname ?? user.nickname).trim().slice(0, 24);
      const bio = String(body.bio ?? user.bio).trim().slice(0, 200);
      const signature = String(body.signature ?? user.signature).trim().slice(0, 120);
      const favorite_tags = String(body.favorite_tags ?? user.favorite_tags).trim().slice(0, 80);
      const social_link = String(body.social_link ?? user.social_link).trim().slice(0, 120);
      const rawAvatar = body.avatar_url !== undefined ? String(body.avatar_url).trim().slice(0, 500) : (user.avatar_url || "");
      const avatar_url = (rawAvatar.startsWith("/assets/") || rawAvatar.startsWith("/api/vrc/img?url=") || isSafeMediaUrl(rawAvatar))
        ? rawAvatar
        : (user.avatar_url || "/assets/kawaii/roles/role_1.png");
      const avatar_frame = String(body.avatar_frame ?? user.avatar_frame).trim().slice(0, 40);
      const profile_theme = String(body.profile_theme ?? user.profile_theme).trim().slice(0, 40);
      const equipped_title = String(body.equipped_title ?? user.equipped_title).trim().slice(0, 24);
      const gender = String(body.gender ?? user.gender ?? "保密").trim().slice(0, 10);
      const birthday = String(body.birthday ?? user.birthday ?? "").trim().slice(0, 20);
      const guild_name = String(body.guild_name ?? user.guild_name ?? "梧桐VRC").trim().slice(0, 24);
      const partner_name = String(body.partner_name ?? user.partner_name ?? "").trim().slice(0, 24);
      const vrc_name = String(body.vrc_name ?? user.vrc_name ?? "").trim().slice(0, 40);
      const vrc_rank = ["Visitor", "New User", "User", "Known", "Known User", "Trusted", "Trusted User"].includes(body.vrc_rank) ? body.vrc_rank : (user.vrc_rank || "User");
      const vrc_status = ["Join Me", "Active", "Ask Me", "Do Not Disturb"].includes(body.vrc_status) ? body.vrc_status : (user.vrc_status || "Join Me");
      const vrc_device = String(body.vrc_device ?? user.vrc_device ?? "PCVR").trim().slice(0, 24);
      const rawBanner = body.banner_url !== undefined ? String(body.banner_url).trim() : (user.banner_url || "");
      const banner_url = rawBanner === "" ? "" : (isSafeMediaUrl(rawBanner) ? rawBanner : (user.banner_url || ""));
      const rawVrcUrl = body.vrc_profile_url !== undefined ? String(body.vrc_profile_url).trim().slice(0, 200) : (user.vrc_profile_url || "");
      const vrc_profile_url = rawVrcUrl.startsWith("https://vrchat.com/") ? rawVrcUrl : (rawVrcUrl === "" ? "" : (user.vrc_profile_url || ""));
      const nudge_emoji = body.nudge_emoji !== undefined ? String(body.nudge_emoji).trim().slice(0, 32) : (user.nudge_emoji || "🐾");
      const nudge_action = body.nudge_action !== undefined ? String(body.nudge_action).trim().slice(0, 20) : (user.nudge_action || "戳了戳");
      const swipe_enabled = body.swipe_enabled !== undefined ? (body.swipe_enabled ? 1 : 0) : (user.swipe_enabled ?? 1);
      const rawSwipeCover = body.swipe_cover_url !== undefined ? String(body.swipe_cover_url).trim() : (user.swipe_cover_url || "");
      const swipe_cover_url = rawSwipeCover === "" ? "" : (isSafeMediaUrl(rawSwipeCover) ? rawSwipeCover : (user.swipe_cover_url || ""));
      const swipe_headline = String(body.swipe_headline ?? user.swipe_headline ?? "").trim().slice(0, 120);
      const swipe_looking_for = String(body.swipe_looking_for ?? user.swipe_looking_for ?? "").trim().slice(0, 120);
      const swipe_active_time = String(body.swipe_active_time ?? user.swipe_active_time ?? "").trim().slice(0, 32);
      const swipe_mbti = String(body.swipe_mbti ?? user.swipe_mbti ?? "").trim().slice(0, 24);
      const email = body.email !== undefined ? String(body.email).trim().toLowerCase().slice(0, 120) : user.email;
      if (!email.includes("@") || email.length < 5) return sendJson(res, 400, { error: "请输入有效邮箱地址" });
      const emailDup = db.prepare("SELECT id FROM users WHERE LOWER(email) = ? AND id != ?").get(email, user.id);
      if (emailDup) return sendJson(res, 409, { error: "该邮箱已被其他账号使用" });

      const email_notify_enabled = body.email_notify_enabled !== undefined ? (body.email_notify_enabled ? 1 : 0) : Number(user.email_notify_enabled ?? 1);
      db.prepare(
        `UPDATE users SET username = ?, nickname = ?, bio = ?, signature = ?, favorite_tags = ?, social_link = ?,
         avatar_url = ?, avatar_frame = ?, profile_theme = ?, equipped_title = ?,
         gender = ?, birthday = ?, guild_name = ?, partner_name = ?, email = ?,
         vrc_name = ?, vrc_rank = ?, vrc_status = ?, vrc_device = ?, banner_url = ?, vrc_profile_url = ?, nudge_emoji = ?, nudge_action = ?,
         swipe_enabled = ?, swipe_cover_url = ?, swipe_headline = ?, swipe_looking_for = ?, swipe_active_time = ?, swipe_mbti = ?, email_notify_enabled = ? WHERE id = ?`
      ).run(nextUsername, nickname, bio, signature, favorite_tags, social_link, avatar_url, avatar_frame, profile_theme, equipped_title, gender, birthday, guild_name, partner_name, email, vrc_name, vrc_rank, vrc_status, vrc_device, banner_url, vrc_profile_url, nudge_emoji || "🐾", nudge_action || "戳了戳", swipe_enabled, swipe_cover_url, swipe_headline, swipe_looking_for, swipe_active_time, swipe_mbti, email_notify_enabled, user.id);

      const profileCompletion = evaluateAndAwardProfileMilestones(user.id, true);
      const updated = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(user.id);
      return sendJson(res, 200, {
        user: updated,
        rewardsGranted: profileCompletion.rewardsGranted,
        totalRewardAdded: profileCompletion.totalRewardAdded,
        profileCompletion,
      });
    }

    // Public User Profile, Gift (5-tier shop + cooldown), Follow & Guestbook
    const userGiftMatch = pathname.match(/^\/api\/users\/([^/]+)\/gift$/);
    if (userGiftMatch && method === "POST") {
      const sender = getSessionUser(req);
      if (!requireActivePoster(sender, res)) return;
      const target = db.prepare("SELECT id, nickname, charm FROM users WHERE username = ?").get(userGiftMatch[1]);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      if (sender.id === target.id) return sendJson(res, 400, { error: "不能给自己送礼物哦，去给其他社员送礼物吧~" });
      const body = await readBody(req);
      const giftId = String(body.gift_id || body.gift_type || "flower").trim();
      const gift = GIFT_CATALOG.find((g) => g.id === giftId) || GIFT_CATALOG[0];
      const nowSec = Math.floor(Date.now() / 1000);

      if (gift.cooldownSec > 0) {
        const lastGift = db.prepare("SELECT created_at FROM user_gifts_log WHERE sender_id = ? AND target_id = ? ORDER BY created_at DESC LIMIT 1").get(sender.id, target.id);
        if (lastGift && nowSec - lastGift.created_at < gift.cooldownSec) {
          const remaining = gift.cooldownSec - (nowSec - lastGift.created_at);
          return sendJson(res, 429, { error: `${gift.name}冷却中，还需等待 ${Math.ceil(remaining / 60)} 分钟后再送`, retry_after_sec: remaining });
        }
      }
      if (gift.cost > 0 && sender.points < gift.cost) {
        return sendJson(res, 400, { error: `点数不足（需要 ${gift.cost} 点），请前往点数中心充值或邀请好友获取` });
      }
      if (gift.cooldownSec > 0) {
        db.prepare("INSERT INTO user_gifts_log (sender_id, target_id, gift_type, created_at) VALUES (?, ?, ?, ?)").run(sender.id, target.id, gift.id, nowSec);
      }
      if (gift.cost > 0) {
        db.prepare("UPDATE users SET points = points - ? WHERE id = ?").run(gift.cost, sender.id);
      }
      db.prepare("UPDATE users SET charm = charm + ? WHERE id = ?").run(gift.charm, target.id);
      addPointsCapped(target.id, gift.backPoints);
      const note = String(body.note || `送给你一份「${gift.name}」~`).trim().slice(0, 160);
      db.prepare("INSERT INTO gift_transactions (sender_id, target_id, gift_id, gift_name, cost_points, charm_gain, note) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
        sender.id, target.id, gift.id, gift.name, gift.cost, gift.charm, note
      );
      db.prepare("INSERT INTO profile_guestbook (profile_user_id, author_id, content, gift_type) VALUES (?, ?, ?, ?)").run(target.id, sender.id, note, gift.id);
      const updated = db.prepare("SELECT charm FROM users WHERE id = ?").get(target.id);
      const senderAfter = db.prepare("SELECT points FROM users WHERE id = ?").get(sender.id);
      return sendJson(res, 200, { ok: true, charm: updated.charm, sender_points: senderAfter.points, retry_after_sec: gift.cooldownSec });
    }

    const userFollowMatch = pathname.match(/^\/api\/users\/([^/]+)\/follow$/);
    if (userFollowMatch && method === "POST") {
      const sender = getSessionUser(req);
      if (!sender) return sendJson(res, 401, { error: "请先登录" });
      const target = db.prepare("SELECT id FROM users WHERE username = ?").get(userFollowMatch[1]);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      if (sender.id === target.id) return sendJson(res, 400, { error: "不能关注自己" });
      const exists = db.prepare("SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?").get(sender.id, target.id);
      let is_mutual = false;
      if (exists) {
        db.prepare("DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?").run(sender.id, target.id);
      } else {
        db.prepare("INSERT INTO user_follows (follower_id, following_id) VALUES (?, ?)").run(sender.id, target.id);
        is_mutual = areMutualFollowers(sender.id, target.id);
        if (is_mutual) {
          db.prepare(
            "UPDATE friend_requests SET status = 'accepted' WHERE status = 'pending' AND ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))"
          ).run(sender.id, target.id, target.id, sender.id);
          pushNotification({ userId: target.id, actorId: sender.id, type: "friend", title: `${sender.nickname} 回关了你，你们已成为好友！`, link: `/user/${sender.username}` });
        } else {
          pushNotification({ userId: target.id, actorId: sender.id, type: "follow", title: `${sender.nickname} 关注了你`, link: `/user/${sender.username}` });
        }
      }
      const followers_count = db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE following_id = ?").get(target.id).c;
      const following_count = db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE follower_id = ?").get(target.id).c;
      return sendJson(res, 200, { following: !exists, is_mutual, became_friends: !exists && is_mutual, followers_count, following_count });
    }

    const userGbMatch = pathname.match(/^\/api\/users\/([^/]+)\/guestbook$/);
    if (userGbMatch && method === "POST") {
      const sender = getSessionUser(req);
      if (!requireActivePoster(sender, res)) return;
      const target = db.prepare("SELECT id FROM users WHERE username = ?").get(userGbMatch[1]);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      const body = await readBody(req);
      const content = String(body.content || "").trim().slice(0, 300);
      if (content.length < 1) return sendJson(res, 400, { error: "留言内容不能为空" });
      db.prepare("INSERT INTO profile_guestbook (profile_user_id, author_id, content, gift_type) VALUES (?, ?, ?, '')").run(target.id, sender.id, content);
      return sendJson(res, 201, { ok: true });
    }

    const delGbMatch = pathname.match(/^\/api\/guestbook\/(\d+)$/);
    if (delGbMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const row = db.prepare("SELECT * FROM profile_guestbook WHERE id = ?").get(Number(delGbMatch[1]));
      if (!row) return sendJson(res, 404, { error: "留言不存在" });
      if (row.profile_user_id !== user.id && row.author_id !== user.id && user.role !== "admin") {
        return sendJson(res, 403, { error: "无权删除该留言" });
      }
      db.prepare("DELETE FROM profile_guestbook WHERE id = ?").run(row.id);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname.startsWith("/api/users/") && method === "GET") {
      const uname = pathname.slice("/api/users/".length);
      const target = db.prepare("SELECT id FROM users WHERE username = ?").get(uname);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      db.prepare("UPDATE users SET profile_views = profile_views + 1 WHERE id = ?").run(target.id);
      const viewer = getSessionUser(req);
      if (viewer && viewer.id !== target.id) {
        db.prepare(
          `INSERT INTO profile_visitors (profile_user_id, visitor_id, visited_at) VALUES (?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(profile_user_id, visitor_id) DO UPDATE SET visited_at = CURRENT_TIMESTAMP`
        ).run(target.id, viewer.id);
      }
      return sendJson(res, 200, buildUserProfilePayload(target.id, viewer ? viewer.id : null));
    }

    // 2.5 Direct Messages
    if (pathname === "/api/messages/conversations" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const peers = db.prepare(
        `SELECT DISTINCT CASE WHEN sender_id = ? THEN receiver_id ELSE sender_id END AS peer_id
         FROM direct_messages WHERE sender_id = ? OR receiver_id = ?`
      ).all(user.id, user.id, user.id);
      const conversations = peers.map((p) => {
        const u = db.prepare("SELECT id, username, nickname, avatar_url, avatar_frame, equipped_title FROM users WHERE id = ?").get(p.peer_id);
        if (!u) return null;
        const last = db.prepare(
          `SELECT content, image_url, created_at FROM direct_messages
           WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
           ORDER BY id DESC LIMIT 1`
        ).get(user.id, u.id, u.id, user.id);
        const unread = db.prepare("SELECT COUNT(*) AS c FROM direct_messages WHERE sender_id = ? AND receiver_id = ? AND is_read = 0").get(u.id, user.id).c;
        return { ...u, last_content: last?.content || (last?.image_url ? "[图片]" : ""), last_at: last?.created_at || "", unread_count: unread };
      }).filter(Boolean).sort((a, b) => (b.last_at > a.last_at ? 1 : -1));
      const total_unread = conversations.reduce((s, c) => s + c.unread_count, 0);
      const suggestedUsers = db.prepare("SELECT username, nickname, avatar_url, avatar_frame FROM users WHERE status = 'active' AND id != ? ORDER BY points DESC LIMIT 15").all(user.id);
      return sendJson(res, 200, { conversations, total_unread, suggestedUsers });
    }

    const dmMatch = pathname.match(/^\/api\/messages\/([^/]+)$/);
    if (dmMatch && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const partner = db.prepare("SELECT id, username, nickname, avatar_url, avatar_frame, equipped_title, vrc_name, vrc_status FROM users WHERE username = ?").get(dmMatch[1]);
      if (!partner) return sendJson(res, 404, { error: "用户不存在" });
      db.prepare("UPDATE direct_messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0").run(partner.id, user.id);
      const messages = db.prepare(
        `SELECT * FROM direct_messages
         WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
         ORDER BY id ASC LIMIT 80`
      ).all(user.id, partner.id, partner.id, user.id);
      return sendJson(res, 200, { partner: { ...partner, is_online: isUserOnline(partner.id) }, messages });
    }

    if (dmMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const partner = db.prepare("SELECT id, username, nickname FROM users WHERE username = ?").get(dmMatch[1]);
      if (!partner) return sendJson(res, 404, { error: "用户不存在" });
      if (partner.id === user.id) return sendJson(res, 400, { error: "不能给自己发私信" });
      const body = await readBody(req);
      const msg_type = body.msg_type === "nudge" ? "nudge" : "text";
      let content = String(body.content || "").trim().slice(0, 600);
      const image_url = isSafeMediaUrl(body.image_url) ? body.image_url : "";
      let reply_to_id = Number(body.reply_to_id || 0) || 0;
      let reply_preview = "";

      if (msg_type === "nudge") {
        const nk = `dm:${user.id}:${partner.id}`;
        const lastN = nudgeCooldowns.get(nk) || 0;
        if (Date.now() - lastN < 5000) return sendJson(res, 429, { error: "戳得太快啦，5 秒后再戳~" });
        nudgeCooldowns.set(nk, Date.now());
        const nudgeEmoji = String(body.nudge_emoji || user.nudge_emoji || "🐾").trim().slice(0, 32);
        const nudgeAction = String(body.nudge_action || user.nudge_action || "戳了戳").trim().slice(0, 20);
        if (body.save_default) {
          db.prepare("UPDATE users SET nudge_emoji = ?, nudge_action = ? WHERE id = ?").run(nudgeEmoji, nudgeAction, user.id);
        }
        content = content || `${nudgeEmoji} ${user.nickname} ${nudgeAction} ${partner.nickname}`.trim();
      } else if (!content && !image_url) {
        return sendJson(res, 400, { error: "私信内容不能为空" });
      }

      if (reply_to_id > 0) {
        const ref = db.prepare(
          `SELECT d.content, d.image_url, u.nickname FROM direct_messages d JOIN users u ON u.id = d.sender_id
           WHERE d.id = ? AND ((d.sender_id = ? AND d.receiver_id = ?) OR (d.sender_id = ? AND d.receiver_id = ?))`
        ).get(reply_to_id, user.id, partner.id, partner.id, user.id);
        if (ref) {
          const short = (ref.content || (ref.image_url ? "[图片]" : "")).replace(/\s+/g, " ").slice(0, 48);
          reply_preview = `${ref.nickname}：${short}`;
        } else {
          reply_to_id = 0;
        }
      }

      res._debounceCloudSync = true;
      const info = db.prepare(
        "INSERT INTO direct_messages (sender_id, receiver_id, content, image_url, msg_type, reply_to_id, reply_preview) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(user.id, partner.id, content, image_url, msg_type, reply_to_id, reply_preview);
      pushNotification({
        userId: partner.id,
        actorId: user.id,
        type: "dm",
        title: msg_type === "nudge" ? `${user.nickname} 戳了戳你` : `${user.nickname} 给你发来私信`,
        body: content || "[图片]",
        link: `/messages/${user.username}`,
      });
      const message = db.prepare("SELECT * FROM direct_messages WHERE id = ?").get(info.lastInsertRowid);
      sendEventToUsers([user.id, partner.id], "dm_message", { usernames: [user.username, partner.username], message });
      return sendJson(res, 201, { message });
    }

    // 2.6 VRC Friends & Requests
    if (pathname === "/api/friends" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const accepted = getCombinedFriends(user.id);
      const incoming = db.prepare(
        `SELECT fr.id, fr.message, fr.vrc_id_snapshot, fr.created_at, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.vrc_name, u.vrc_rank
         FROM friend_requests fr JOIN users u ON u.id = fr.from_user_id
         WHERE fr.to_user_id = ? AND fr.status = 'pending' ORDER BY fr.id DESC`
      ).all(user.id);
      const outgoing = db.prepare(
        `SELECT fr.id, fr.message, fr.created_at, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.vrc_name
         FROM friend_requests fr JOIN users u ON u.id = fr.to_user_id
         WHERE fr.from_user_id = ? AND fr.status = 'pending' ORDER BY fr.id DESC`
      ).all(user.id);
      return sendJson(res, 200, { friends: accepted, incoming, outgoing });
    }

    if (pathname === "/api/friends/request" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const target = db.prepare("SELECT id, username FROM users WHERE username = ?").get(String(body.to_username || "").trim());
      if (!target) return sendJson(res, 404, { error: "目标用户不存在" });
      if (target.id === user.id) return sendJson(res, 400, { error: "不能加自己为好友" });
      if (areMutualFollowers(user.id, target.id)) return sendJson(res, 409, { error: "你们已互相关注，已经是好友了" });
      const existing = db.prepare(
        "SELECT id, status FROM friend_requests WHERE ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)) AND status IN ('pending', 'accepted')"
      ).get(user.id, target.id, target.id, user.id);
      if (existing) {
        return sendJson(res, 409, { error: existing.status === "accepted" ? "你们已经是好友了" : "已有待处理的好友申请" });
      }
      const message = String(body.message || `我是 ${user.nickname}，想加你为 VRC 好友~`).trim().slice(0, 120);
      const info = db.prepare(
        "INSERT INTO friend_requests (from_user_id, to_user_id, message, vrc_id_snapshot, status) VALUES (?, ?, ?, ?, 'pending')"
      ).run(user.id, target.id, message, user.vrc_name || user.nickname);
      return sendJson(res, 201, { id: info.lastInsertRowid });
    }

    const frRespMatch = pathname.match(/^\/api\/friends\/requests\/(\d+)\/respond$/);
    if (frRespMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const reqRow = db.prepare("SELECT * FROM friend_requests WHERE id = ? AND to_user_id = ? AND status = 'pending'").get(Number(frRespMatch[1]), user.id);
      if (!reqRow) return sendJson(res, 404, { error: "好友申请不存在或已处理" });
      const body = await readBody(req);
      const nextStatus = body.action === "accept" ? "accepted" : "rejected";
      db.prepare("UPDATE friend_requests SET status = ? WHERE id = ?").run(nextStatus, reqRow.id);
      return sendJson(res, 200, { ok: true, status: nextStatus });
    }

    const frDelMatch = pathname.match(/^\/api\/friends\/([^/]+)$/);
    if (frDelMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const target = db.prepare("SELECT id FROM users WHERE username = ?").get(frDelMatch[1]);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      db.prepare(
        "DELETE FROM friend_requests WHERE status = 'accepted' AND ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))"
      ).run(user.id, target.id, target.id, user.id);
      db.prepare("DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?").run(user.id, target.id);
      return sendJson(res, 200, { ok: true });
    }

    // 2.7 Group Chat
    if (pathname === "/api/groups" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const groups = db.prepare(
        `SELECT g.*, u.nickname AS owner_name,
                (SELECT COUNT(*) FROM chat_group_members m WHERE m.group_id = g.id) AS members_count,
                (SELECT 1 FROM chat_group_members m2 WHERE m2.group_id = g.id AND m2.user_id = ?) AS is_member,
                (SELECT content FROM chat_group_messages gm WHERE gm.group_id = g.id ORDER BY gm.id DESC LIMIT 1) AS last_message,
                (SELECT created_at FROM chat_group_messages gm2 WHERE gm2.group_id = g.id ORDER BY gm2.id DESC LIMIT 1) AS last_at
         FROM chat_groups g JOIN users u ON u.id = g.owner_id
         ORDER BY COALESCE(last_at, g.created_at) DESC`
      ).all(user.id);
      return sendJson(res, 200, { groups });
    }

    if (pathname === "/api/groups" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const name = String(body.name || "").trim().slice(0, 24);
      const description = String(body.description || "").trim().slice(0, 120);
      if (name.length < 2) return sendJson(res, 400, { error: "群名称至少 2 个字" });
      const info = db.prepare("INSERT INTO chat_groups (name, description, owner_id) VALUES (?, ?, ?)").run(name, description, user.id);
      const gid = Number(info.lastInsertRowid);
      db.prepare("INSERT INTO chat_group_members (group_id, user_id, role) VALUES (?, ?, 'owner')").run(gid, user.id);
      const invites = Array.isArray(body.invite_usernames) ? body.invite_usernames : [];
      for (const uname of invites.slice(0, 20)) {
        const u = db.prepare("SELECT id FROM users WHERE username = ?").get(String(uname || "").trim());
        if (u && u.id !== user.id) db.prepare("INSERT OR IGNORE INTO chat_group_members (group_id, user_id, role) VALUES (?, ?, 'member')").run(gid, u.id);
      }
      db.prepare("INSERT INTO chat_group_messages (group_id, sender_id, content, msg_type) VALUES (?, ?, ?, 'text')").run(
        gid, user.id, `${user.nickname} 创建了群组「${name}」`
      );
      const group = db.prepare("SELECT * FROM chat_groups WHERE id = ?").get(gid);
      return sendJson(res, 201, { group });
    }

    const grpMatch = pathname.match(/^\/api\/groups\/(\d+)$/);
    if (grpMatch && method === "PATCH") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const gid = Number(grpMatch[1]);
      const g = db.prepare("SELECT * FROM chat_groups WHERE id = ?").get(gid);
      if (!g) return sendJson(res, 404, { error: "群组不存在" });
      if (g.owner_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "仅群主或管理员可修改群资料" });
      const body = await readBody(req);
      const name = String(body.name ?? g.name).trim().slice(0, 24);
      const description = String(body.description ?? g.description).trim().slice(0, 120);
      if (name.length < 2) return sendJson(res, 400, { error: "群名称至少 2 个字" });
      db.prepare("UPDATE chat_groups SET name = ?, description = ? WHERE id = ?").run(name, description, gid);
      return sendJson(res, 200, { ok: true });
    }

    const grpJoinMatch = pathname.match(/^\/api\/groups\/(\d+)\/join$/);
    if (grpJoinMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const gid = Number(grpJoinMatch[1]);
      if (!db.prepare("SELECT 1 FROM chat_groups WHERE id = ?").get(gid)) return sendJson(res, 404, { error: "群组不存在" });
      db.prepare("INSERT OR IGNORE INTO chat_group_members (group_id, user_id, role) VALUES (?, ?, 'member')").run(gid, user.id);
      return sendJson(res, 200, { ok: true });
    }

    const grpLeaveMatch = pathname.match(/^\/api\/groups\/(\d+)\/leave$/);
    if (grpLeaveMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const gid = Number(grpLeaveMatch[1]);
      db.prepare("DELETE FROM chat_group_members WHERE group_id = ? AND user_id = ?").run(gid, user.id);
      return sendJson(res, 200, { ok: true });
    }

    const grpInviteMatch = pathname.match(/^\/api\/groups\/(\d+)\/invite$/);
    if (grpInviteMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const gid = Number(grpInviteMatch[1]);
      if (!db.prepare("SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?").get(gid, user.id)) {
        return sendJson(res, 403, { error: "请先加入群组" });
      }
      const body = await readBody(req);
      const target = db.prepare("SELECT id, nickname FROM users WHERE username = ?").get(String(body.username || "").trim());
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      db.prepare("INSERT OR IGNORE INTO chat_group_members (group_id, user_id, role) VALUES (?, ?, 'member')").run(gid, target.id);
      return sendJson(res, 200, { ok: true, nickname: target.nickname });
    }

    const grpMsgMatch = pathname.match(/^\/api\/groups\/(\d+)\/messages$/);
    if (grpMsgMatch && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const gid = Number(grpMsgMatch[1]);
      const group = db.prepare("SELECT * FROM chat_groups WHERE id = ?").get(gid);
      if (!group) return sendJson(res, 404, { error: "群组不存在" });
      const is_member = Boolean(db.prepare("SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?").get(gid, user.id));
      const members = db.prepare(
        `SELECT u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.vrc_name, m.role
         FROM chat_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? ORDER BY m.joined_at ASC`
      ).all(gid).map((m) => ({ ...m, is_online: isUserOnline(m.id) }));
      const messages = is_member
        ? db.prepare(
            `SELECT gm.*, u.username, u.nickname, u.avatar_url, u.avatar_frame
             FROM chat_group_messages gm JOIN users u ON u.id = gm.sender_id
             WHERE gm.group_id = ? ORDER BY gm.id ASC LIMIT 80`
          ).all(gid)
        : [];
      return sendJson(res, 200, { group, is_member, members, messages });
    }

    if (grpMsgMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const gid = Number(grpMsgMatch[1]);
      if (!db.prepare("SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?").get(gid, user.id)) {
        return sendJson(res, 403, { error: "请先加入该群组后再发言" });
      }
      const body = await readBody(req);
      const msg_type = body.msg_type === "nudge" ? "nudge" : "text";
      let content = String(body.content || "").trim().slice(0, 600);
      const image_url = isSafeMediaUrl(body.image_url) ? body.image_url : "";
      let reply_to_id = Number(body.reply_to_id || 0) || 0;
      let reply_preview = "";

      if (msg_type === "nudge") {
        const nk = `grp:${user.id}:${gid}`;
        const lastN = nudgeCooldowns.get(nk) || 0;
        if (Date.now() - lastN < 5000) return sendJson(res, 429, { error: "戳得太快啦，5 秒后再戳~" });
        nudgeCooldowns.set(nk, Date.now());
        const targetNick = String(body.target_nickname || "大家").trim().slice(0, 24);
        const nudgeEmoji = String(body.nudge_emoji || user.nudge_emoji || "🐾").trim().slice(0, 32);
        const nudgeAction = String(body.nudge_action || user.nudge_action || "戳了戳").trim().slice(0, 20);
        if (body.save_default) {
          db.prepare("UPDATE users SET nudge_emoji = ?, nudge_action = ? WHERE id = ?").run(nudgeEmoji, nudgeAction, user.id);
        }
        content = `${nudgeEmoji} ${user.nickname} ${nudgeAction} ${targetNick}`.trim();
      } else if (!content && !image_url) {
        return sendJson(res, 400, { error: "群消息不能为空" });
      }

      if (reply_to_id > 0) {
        const ref = db.prepare(
          `SELECT gm.content, gm.image_url, u.nickname FROM chat_group_messages gm JOIN users u ON u.id = gm.sender_id
           WHERE gm.id = ? AND gm.group_id = ?`
        ).get(reply_to_id, gid);
        if (ref) {
          const short = (ref.content || (ref.image_url ? "[图片]" : "")).replace(/\s+/g, " ").slice(0, 48);
          reply_preview = `${ref.nickname}：${short}`;
        } else {
          reply_to_id = 0;
        }
      }

      res._debounceCloudSync = true;
      const info = db.prepare(
        "INSERT INTO chat_group_messages (group_id, sender_id, content, image_url, msg_type, reply_to_id, reply_preview) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(gid, user.id, content, image_url, msg_type, reply_to_id, reply_preview);
      const message = db.prepare(
        `SELECT gm.*, u.username, u.nickname, u.avatar_url, u.avatar_frame
         FROM chat_group_messages gm JOIN users u ON u.id = gm.sender_id WHERE gm.id = ?`
      ).get(info.lastInsertRowid);
      const memberIds = db.prepare("SELECT user_id FROM chat_group_members WHERE group_id = ?").all(gid).map((r) => r.user_id);
      sendEventToUsers(memberIds, "group_message", { group_id: gid, message });
      return sendJson(res, 201, { message });
    }

    // 3. Image & Video Upload
    if (pathname === "/api/upload/video" && method === "POST") {
      res._needsCloudSync = false;
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录后再上传视频" });
      const body = await readBody(req, 22 * 1024 * 1024);
      const dataUrl = String(body.dataUrl || "");
      const m = dataUrl.match(/^data:video\/(mp4|webm|ogg);base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return sendJson(res, 400, { error: "仅支持 MP4 / WEBM / OGG 视频" });
      const buf = Buffer.from(m[2], "base64");
      if (buf.length > 15 * 1024 * 1024) return sendJson(res, 413, { error: "视频大小不能超过 15MB" });
      const fname = `vid_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${m[1]}`;
      if (isCloudEnabled()) {
        try {
          const url = await uploadMediaToCloud(fname, buf, `video/${m[1]}`);
          return sendJson(res, 201, { url });
        } catch (err) {
          console.error("[UPLOAD]", err);
          return sendJson(res, 502, { error: err.message || "云存储上传失败" });
        }
      }
      fs.writeFileSync(path.join(UPLOADS_DIR, fname), buf);
      return sendJson(res, 201, { url: `/uploads/${fname}` });
    }

    if (pathname === "/api/upload/image" && method === "POST") {
      res._needsCloudSync = false;
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录后再上传图片" });
      const body = await readBody(req, 12 * 1024 * 1024);
      const dataUrl = String(body.dataUrl || "");
      const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return sendJson(res, 400, { error: "仅支持 PNG / JPG / WEBP / GIF 图片" });
      const ext = m[1] === "jpeg" ? "jpg" : m[1];
      const buf = Buffer.from(m[2], "base64");
      if (buf.length > 8 * 1024 * 1024) return sendJson(res, 413, { error: "图片大小不能超过 8MB" });

      const fname = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
      if (isCloudEnabled()) {
        try {
          const url = await uploadMediaToCloud(fname, buf, `image/${ext === "jpg" ? "jpeg" : ext}`);
          return sendJson(res, 201, { url });
        } catch (err) {
          console.error("[UPLOAD]", err);
          return sendJson(res, 502, { error: err.message || "云存储上传失败" });
        }
      }
      fs.writeFileSync(path.join(UPLOADS_DIR, fname), buf);
      return sendJson(res, 201, { url: `/uploads/${fname}` });
    }

    if (pathname === "/api/upload/game-file" && method === "POST") {
      res._needsCloudSync = false;
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req, 22 * 1024 * 1024);
      const rawName = String(body.filename || "game.zip").trim();
      const ext = path.extname(rawName).toLowerCase().replace(/^\./, "");
      if (!["html", "htm", "zip", "apk", "7z", "rar"].includes(ext)) {
        return sendJson(res, 400, { error: "仅支持 .html / .htm / .zip / .apk / .7z / .rar 文件" });
      }
      const rawB64 = String(body.base64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!rawB64) return sendJson(res, 400, { error: "文件内容不能为空" });
      const buf = Buffer.from(rawB64, "base64");
      if (buf.length === 0 || buf.length > 15 * 1024 * 1024) {
        return sendJson(res, 413, { error: "游戏文件大小需在 15MB 以内" });
      }
      const fname = `ug_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
      const size_mb = Number((buf.length / (1024 * 1024)).toFixed(2));
      if (isCloudEnabled()) {
        try {
          const url = await uploadMediaToCloud(fname, buf, "application/octet-stream");
          return sendJson(res, 201, { url, ext, size_mb });
        } catch (err) {
          console.error("[UPLOAD_GAME]", err);
          return sendJson(res, 502, { error: err.message || "云存储上传失败" });
        }
      }
      fs.writeFileSync(path.join(UPLOADS_DIR, fname), buf);
      return sendJson(res, 201, { url: `/uploads/${fname}`, ext, size_mb });
    }

    // 3.5 Community Player-Uploaded Games
    if (pathname === "/api/community-games" && method === "GET") {
      const user = getSessionUser(req);
      const rows = db.prepare(
        `SELECT g.*, u.username, u.nickname AS author_name, u.avatar_url AS author_avatar, u.avatar_frame AS author_frame
         FROM user_games g JOIN users u ON u.id = g.author_id
         WHERE g.status = 'published' ORDER BY g.id DESC LIMIT 30`
      ).all();
      const likedSet = user
        ? new Set(db.prepare("SELECT game_id FROM user_game_likes WHERE user_id = ?").all(user.id).map((r) => r.game_id))
        : new Set();
      const revMap = new Map(
        db.prepare("SELECT game_slug, ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS review_count FROM game_reviews WHERE game_slug LIKE 'cg-%' GROUP BY game_slug")
          .all()
          .map((r) => [r.game_slug, r])
      );
      return sendJson(res, 200, {
        ok: true,
        games: rows.map((r) => {
          const st = revMap.get(`cg-${r.id}`);
          return {
            ...r,
            likedByMe: likedSet.has(r.id),
            avg_rating: st ? st.avg_rating : 5.0,
            review_count: st ? st.review_count : 0,
          };
        }),
      });
    }

    const cgDetailMatch = pathname.match(/^\/api\/community-games\/(\d+)$/);
    if (cgDetailMatch && method === "GET") {
      const gid = Number(cgDetailMatch[1]);
      const g = db.prepare(
        `SELECT g.*, u.username, u.nickname AS author_name, u.avatar_url AS author_avatar, u.avatar_frame AS author_frame, u.equipped_title AS author_title
         FROM user_games g JOIN users u ON u.id = g.author_id
         WHERE g.id = ? AND g.status = 'published'`
      ).get(gid);
      if (!g) return sendJson(res, 404, { error: "未找到该作品" });
      const user = getSessionUser(req);
      const likedByMe = user ? Boolean(db.prepare("SELECT 1 FROM user_game_likes WHERE game_id = ? AND user_id = ?").get(gid, user.id)) : false;
      const gameSlug = `cg-${gid}`;
      const reviews = db
        .prepare(
          `SELECT r.*, u.username, u.nickname, u.avatar_url, u.avatar_emoji, u.avatar_bg, u.avatar_frame, u.equipped_title
           FROM game_reviews r JOIN users u ON u.id = r.user_id
           WHERE r.game_slug = ? ORDER BY r.created_at DESC`
        )
        .all(gameSlug);
      const relatedPosts = db
        .prepare(
          `SELECT p.id, p.title, p.content, p.content_format, p.board_slug, p.images_json, p.replies_count, p.likes_count, p.created_at,
                  u.username, u.nickname AS author_name, u.avatar_url AS author_avatar, u.avatar_frame AS author_frame
           FROM forum_posts p JOIN users u ON u.id = p.author_id
           WHERE p.game_slug = ? ORDER BY p.created_at DESC LIMIT 30`
        )
        .all(gameSlug);
      const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      let sum = 0;
      for (const r of reviews) {
        const k = Math.max(1, Math.min(5, Number(r.rating || 5)));
        dist[k] += 1;
        sum += k;
      }
      const total = reviews.length;
      const avg_rating = total ? Number((sum / total).toFixed(1)) : 5.0;
      const score_10 = total ? Number((avg_rating * 2).toFixed(1)) : 10.0;
      return sendJson(res, 200, {
        ok: true,
        game: { ...g, likedByMe, slug: gameSlug },
        reviews,
        relatedPosts,
        ratingStats: { avg_rating, score_10, total, dist },
      });
    }

    if (pathname === "/api/community-games" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const title = String(body.title || "").trim().slice(0, 40);
      const summary = String(body.summary || "").trim().slice(0, 400);
      const dimension = ["2D", "3D", "网页小游戏", "VRC 世界", "视觉小说"].includes(body.dimension) ? body.dimension : "2D";
      const tags = String(body.tags || "").trim().slice(0, 80);
      const rawCover = String(body.cover_url || "").trim();
      const cover_url = (rawCover.startsWith("/assets/") || isSafeMediaUrl(rawCover)) ? rawCover : "/assets/kawaii/roles/role_1.png";
      const rawPlay = String(body.play_url || "").trim();
      const play_url = (isSafeMediaUrl(rawPlay) || isSafeExternalUrl(rawPlay)) ? rawPlay : "";
      const rawDl = String(body.download_url || "").trim();
      const download_url = (isSafeMediaUrl(rawDl) || isSafeExternalUrl(rawDl)) ? rawDl : "";
      const is_html_sandbox = body.is_html_sandbox ? 1 : 0;
      const file_size_mb = Math.max(0, Number(body.file_size_mb || 0));
      const price_cny = Math.max(0, Math.min(9999, Number((Number(body.price_cny || 0) || 0).toFixed(2))));
      const rawPayUrl = String(body.pay_url || "").trim();
      const pay_url = isSafeExternalUrl(rawPayUrl) ? rawPayUrl : "";
      const rawPayQr = String(body.pay_qr_url || "").trim();
      const pay_qr_url = isSafeMediaUrl(rawPayQr) ? rawPayQr : "";
      const pay_note = String(body.pay_note || "").trim().slice(0, 120);

      if (title.length < 2 || summary.length < 4) {
        return sendJson(res, 400, { error: "游戏名称至少 2 个字，简介至少 4 个字" });
      }
      if (price_cny > 0 && !pay_url && !pay_qr_url) {
        return sendJson(res, 400, { error: "设置标价后，请填写收款链接或上传收款二维码" });
      }
      if (!play_url && !download_url && !pay_url && !pay_qr_url) {
        return sendJson(res, 400, { error: "请上传游戏文件、填写试玩/下载链接或设置购买收款方式" });
      }
      const info = db.prepare(
        `INSERT INTO user_games (author_id, title, dimension, summary, tags, cover_url, play_url, download_url, file_size_mb, is_html_sandbox, price_cny, pay_url, pay_qr_url, pay_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(user.id, title, dimension, summary, tags, cover_url, play_url, download_url, file_size_mb, is_html_sandbox, price_cny, pay_url, pay_qr_url, pay_note);
      const ptsRes = addPointsCapped(user.id, 25);
      const game = db.prepare(
        `SELECT g.*, u.username, u.nickname AS author_name, u.avatar_url AS author_avatar, u.avatar_frame AS author_frame
         FROM user_games g JOIN users u ON u.id = g.author_id WHERE g.id = ?`
      ).get(info.lastInsertRowid);
      broadcastEvent("new_community_game", game);
      return sendJson(res, 201, { game, points: ptsRes.points });
    }

    const cgPlayHtmlMatch = pathname.match(/^\/api\/community-games\/(\d+)\/play-html$/);
    if (cgPlayHtmlMatch && method === "GET") {
      res._needsCloudSync = false;
      const g = db.prepare("SELECT * FROM user_games WHERE id = ? AND status = 'published'").get(Number(cgPlayHtmlMatch[1]));
      if (!g || !g.is_html_sandbox || !isSafeMediaUrl(g.play_url)) {
        res.writeHead(404);
        return res.end("Game not found");
      }
      let htmlBuf = null;
      if (g.play_url.startsWith("/uploads/")) {
        const fp = path.join(UPLOADS_DIR, path.basename(g.play_url));
        if (fs.existsSync(fp)) htmlBuf = fs.readFileSync(fp);
      } else {
        const r = await fetch(g.play_url, { signal: AbortSignal.timeout(10000) }).catch(() => null);
        if (r && r.ok) htmlBuf = Buffer.from(await r.arrayBuffer());
      }
      if (!htmlBuf) {
        res.writeHead(404);
        return res.end("Game file missing");
      }
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "sandbox allow-scripts allow-pointer-lock;",
        "Cache-Control": "public, max-age=300",
      });
      return res.end(htmlBuf);
    }

    const cgLikeMatch = pathname.match(/^\/api\/community-games\/(\d+)\/like$/);
    if (cgLikeMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const gid = Number(cgLikeMatch[1]);
      const g = db.prepare("SELECT * FROM user_games WHERE id = ?").get(gid);
      if (!g) return sendJson(res, 404, { error: "作品不存在" });
      const exists = db.prepare("SELECT 1 FROM user_game_likes WHERE game_id = ? AND user_id = ?").get(gid, user.id);
      if (exists) {
        db.prepare("DELETE FROM user_game_likes WHERE game_id = ? AND user_id = ?").run(gid, user.id);
        db.prepare("UPDATE user_games SET likes_count = MAX(0, likes_count - 1) WHERE id = ?").run(gid);
      } else {
        db.prepare("INSERT INTO user_game_likes (game_id, user_id) VALUES (?, ?)").run(gid, user.id);
        db.prepare("UPDATE user_games SET likes_count = likes_count + 1 WHERE id = ?").run(gid);
        pushNotification({ userId: g.author_id, actorId: user.id, type: "like", title: `${user.nickname} 赞了你的游戏《${g.title}》`, link: "/" });
      }
      const updated = db.prepare("SELECT likes_count FROM user_games WHERE id = ?").get(gid);
      return sendJson(res, 200, { liked: !exists, likes_count: updated.likes_count });
    }

    const cgPlayMatch = pathname.match(/^\/api\/community-games\/(\d+)\/play$/);
    if (cgPlayMatch && method === "POST") {
      res._debounceCloudSync = true;
      const gid = Number(cgPlayMatch[1]);
      db.prepare("UPDATE user_games SET plays_count = plays_count + 1 WHERE id = ?").run(gid);
      return sendJson(res, 200, { ok: true });
    }

    const cgDelMatch = pathname.match(/^\/api\/community-games\/(\d+)$/);
    if (cgDelMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const gid = Number(cgDelMatch[1]);
      const g = db.prepare("SELECT * FROM user_games WHERE id = ?").get(gid);
      if (!g) return sendJson(res, 404, { error: "作品不存在" });
      if (g.author_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "无权删除该作品" });
      db.prepare("DELETE FROM user_games WHERE id = ?").run(gid);
      return sendJson(res, 200, { ok: true });
    }

    // 4. Games & Reviews
    if (pathname === "/api/games" && method === "GET") {
      let games = readGamesWithOverrides();
      const collection = urlObj.searchParams.get("collection") || "";
      const dimension = urlObj.searchParams.get("dimension") || "";
      const q = (urlObj.searchParams.get("q") || "").trim().toLowerCase();
      const playable = urlObj.searchParams.get("playable") || "";

      if (collection) games = games.filter((g) => g.collection === collection);
      if (dimension) games = games.filter((g) => g.dimension === dimension);
      if (playable === "1") games = games.filter((g) => g.webgl_playable);
      if (q) {
        games = games.filter(
          (g) =>
            g.title_zh.toLowerCase().includes(q) ||
            g.title_en.toLowerCase().includes(q) ||
            g.genre.toLowerCase().includes(q) ||
            g.slug.toLowerCase().includes(q)
        );
      }
      return sendJson(res, 200, { games, total: games.length });
    }

    const gameRevMatch = pathname.match(/^\/api\/games\/([^/]+)\/reviews$/);
    if (gameRevMatch && method === "GET") {
      const slug = gameRevMatch[1];
      const reviews = db
        .prepare(
          `SELECT r.*, u.username, u.nickname, u.avatar_url, u.avatar_emoji, u.avatar_bg, u.avatar_frame, u.equipped_title, u.role
           FROM game_reviews r JOIN users u ON u.id = r.user_id
           WHERE r.game_slug = ? ORDER BY r.created_at DESC`
        )
        .all(slug);
      return sendJson(res, 200, { reviews });
    }

    if (gameRevMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const slug = gameRevMatch[1];
      const body = await readBody(req);
      const rating = Number(body.rating || 5);
      const content = String(body.content || "").trim();
      const images = Array.isArray(body.images)
        ? body.images.filter((x) => isSafeMediaUrl(x)).slice(0, 4)
        : (isSafeMediaUrl(body.image_url) ? [body.image_url] : []);
      const image_url = images[0] || "";
      const video_url = isSafeMediaUrl(body.video_url) ? body.video_url : "";
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return sendJson(res, 400, { error: "评分需为 1-5 星" });
      }
      if (content.length < 1 && !images.length && !video_url) {
        return sendJson(res, 400, { error: "请填写评价内容或上传图片/视频" });
      }

      const info = db
        .prepare("INSERT INTO game_reviews (game_slug, user_id, rating, content, image_url, images_json, video_url) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(slug, user.id, rating, content, image_url, JSON.stringify(images), video_url);
      db.prepare("UPDATE users SET points = points + 5 WHERE id = ?").run(user.id);
      grantBadge(user.id, "reviewer");
      if (slug.startsWith("cg-")) {
        const gid = Number(slug.slice(3));
        const cg = db.prepare("SELECT author_id, title FROM user_games WHERE id = ?").get(gid);
        if (cg) {
          pushNotification({ userId: cg.author_id, actorId: user.id, type: "review", title: `${user.nickname} 评价了你的作品《${cg.title}》(${rating}★)`, link: `/user-game/${gid}` });
        }
      }
      const review = db
        .prepare(
          `SELECT r.*, u.username, u.nickname, u.avatar_url, u.avatar_emoji, u.avatar_bg, u.avatar_frame, u.equipped_title
           FROM game_reviews r JOIN users u ON u.id = r.user_id WHERE r.id = ?`
        )
        .get(info.lastInsertRowid);
      return sendJson(res, 201, { review });
    }

    const delRevMatch = pathname.match(/^\/api\/games\/([^/]+)\/reviews\/(\d+)$/);
    if (delRevMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "未登录" });
      const id = Number(delRevMatch[2]);
      const rev = db.prepare("SELECT user_id FROM game_reviews WHERE id = ?").get(id);
      if (!rev) return sendJson(res, 404, { error: "评论不存在" });
      if (rev.user_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "无权删除" });
      db.prepare("DELETE FROM game_reviews WHERE id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname.startsWith("/api/games/") && method === "GET") {
      const slug = pathname.slice("/api/games/".length);
      const game = readGamesWithOverrides().find((g) => g.slug === slug);
      if (!game) return sendJson(res, 404, { error: "未找到该游戏" });
      const reviews = db
        .prepare(
          `SELECT r.*, u.username, u.nickname, u.avatar_url, u.avatar_emoji, u.avatar_bg, u.avatar_frame, u.equipped_title
           FROM game_reviews r JOIN users u ON u.id = r.user_id
           WHERE r.game_slug = ? ORDER BY r.created_at DESC`
        )
        .all(slug);
      const relatedPosts = db
        .prepare(
          `SELECT p.id, p.title, p.content, p.content_format, p.board_slug, p.images_json, p.replies_count, p.likes_count, p.created_at,
                  u.username, u.nickname AS author_name, u.avatar_url AS author_avatar, u.avatar_frame AS author_frame
           FROM forum_posts p JOIN users u ON u.id = p.author_id
           WHERE p.game_slug = ? ORDER BY p.created_at DESC LIMIT 30`
        )
        .all(slug);
      const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      let sum = 0;
      for (const r of reviews) {
        const k = Math.max(1, Math.min(5, Number(r.rating || 5)));
        dist[k] += 1;
        sum += k;
      }
      const total = reviews.length;
      const avg_rating = total ? Number((sum / total).toFixed(1)) : 5.0;
      const score_10 = total ? Number((avg_rating * 2).toFixed(1)) : 10.0;
      return sendJson(res, 200, { game, reviews, relatedPosts, ratingStats: { avg_rating, score_10, total, dist } });
    }

    if (pathname.startsWith("/api/download/") && (method === "GET" || method === "HEAD")) {
      const slug = pathname.slice("/api/download/".length);
      const game = readGamesWithOverrides().find((g) => g.slug === slug);
      if (!game) return sendJson(res, 404, { error: "未找到该游戏安装包" });
      if (method === "GET") {
        db.prepare("INSERT INTO game_downloads (game_slug, count) VALUES (?, 1) ON CONFLICT(game_slug) DO UPDATE SET count = count + 1").run(slug);
      }
      if (game.external_download_url) {
        res.writeHead(302, { Location: game.external_download_url });
        res.end();
        return;
      }
      if (!game.local_zip_path || !fs.existsSync(game.local_zip_path)) {
        return sendJson(res, 404, { error: "本地构建包暂未就绪" });
      }
      const stat = fs.statSync(game.local_zip_path);
      const filename = path.basename(game.local_zip_path);
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Length": stat.size,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
      });
      if (method === "HEAD") return res.end();
      fs.createReadStream(game.local_zip_path).pipe(res);
      return;
    }

    // 5. Forum
    if (pathname === "/api/forum/boards" && method === "GET") {
      const boards = db
        .prepare(
          `SELECT b.*, COUNT(p.id) AS post_count
           FROM forum_boards b LEFT JOIN forum_posts p ON p.board_slug = b.slug
           GROUP BY b.slug ORDER BY b.sort_order ASC`
        )
        .all();
      return sendJson(res, 200, { boards });
    }

    if (pathname === "/api/forum/posts" && method === "GET") {
      const board = urlObj.searchParams.get("board") || "";
      const q = (urlObj.searchParams.get("q") || "").trim();
      const sort = urlObj.searchParams.get("sort") || "latest";
      const where = [];
      const params = [];
      if (board) { where.push("p.board_slug = ?"); params.push(board); }
      if (q) { where.push("(p.title LIKE ? OR p.content LIKE ? OR p.tags LIKE ?)"); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const orderSql = sort === "hot"
        ? "ORDER BY p.is_pinned DESC, (p.likes_count * 3 + p.replies_count * 2 + p.views) DESC"
        : "ORDER BY p.id DESC";

      const posts = db
        .prepare(
          `SELECT p.*, u.username, u.nickname AS author_name, u.avatar_emoji, u.avatar_bg, u.avatar_url, u.avatar_frame, u.equipped_title, b.name AS board_name
           FROM forum_posts p JOIN users u ON u.id = p.author_id JOIN forum_boards b ON b.slug = p.board_slug
           ${whereSql} ${orderSql} LIMIT 60`
        )
        .all(...params);
      return sendJson(res, 200, { posts });
    }

    if (pathname === "/api/forum/posts" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const board_slug = String(body.board_slug || "deduction").trim();
      const title = String(body.title || "").trim();
      const content_format = body.content_format === "html" ? "html" : "text";
      const rawContent = String(body.content || "").trim();
      const content = content_format === "html" ? sanitizeHtml(rawContent) : rawContent;
      const tags = String(body.tags || "").trim();
      const game_slug = String(body.game_slug || "").trim();
      const images = Array.isArray(body.images)
        ? body.images.filter((x) => isSafeMediaUrl(x)).slice(0, 4)
        : [];

      if (title.length < 2 || content.length < 2) {
        return sendJson(res, 400, { error: "标题至少 2 个字，正文至少 2 个字" });
      }
      const info = db
        .prepare(
          `INSERT INTO forum_posts (board_slug, author_id, game_slug, title, content, content_format, tags, images_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(board_slug, user.id, game_slug, title, content, content_format, tags, JSON.stringify(images));
      db.prepare("UPDATE users SET points = points + 10 WHERE id = ?").run(user.id);
      grantBadge(user.id, "poster_1");
      const post = db
        .prepare(
          `SELECT p.*, u.username, u.nickname AS author_name, u.avatar_emoji, u.avatar_bg, u.avatar_url, u.avatar_frame, u.equipped_title, b.name AS board_name
           FROM forum_posts p JOIN users u ON u.id = p.author_id JOIN forum_boards b ON b.slug = p.board_slug
           WHERE p.id = ?`
        )
        .get(info.lastInsertRowid);
      broadcastEvent("new_post", post);
      return sendJson(res, 201, { post });
    }

    const postMatch = pathname.match(/^\/api\/forum\/posts\/(\d+)$/);
    if (postMatch && method === "GET") {
      const id = Number(postMatch[1]);
      db.prepare("UPDATE forum_posts SET views = views + 1 WHERE id = ?").run(id);
      const post = db
        .prepare(
          `SELECT p.*, u.username, u.nickname AS author_name, u.avatar_emoji, u.avatar_bg, u.avatar_url, u.avatar_frame, u.equipped_title, u.signature, u.role AS author_role, b.name AS board_name
           FROM forum_posts p JOIN users u ON u.id = p.author_id JOIN forum_boards b ON b.slug = p.board_slug
           WHERE p.id = ?`
        )
        .get(id);
      if (!post) return sendJson(res, 404, { error: "帖子不存在" });
      const user = getSessionUser(req);
      const likedByMe = user ? Boolean(db.prepare("SELECT 1 FROM post_likes WHERE user_id = ? AND post_id = ?").get(user.id, id)) : false;
      const favoritedByMe = user ? Boolean(db.prepare("SELECT 1 FROM post_favorites WHERE user_id = ? AND post_id = ?").get(user.id, id)) : false;
      const replies = db
        .prepare(
          `SELECT r.*, u.username, u.nickname AS author_name, u.avatar_emoji, u.avatar_bg, u.avatar_url, u.avatar_frame, u.equipped_title, u.role AS author_role
           FROM forum_replies r JOIN users u ON u.id = r.author_id WHERE r.post_id = ? ORDER BY r.created_at ASC`
        )
        .all(id);
      return sendJson(res, 200, { post: { ...post, likedByMe, favoritedByMe }, replies });
    }

    if (postMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "未登录" });
      const id = Number(postMatch[1]);
      const post = db.prepare("SELECT author_id FROM forum_posts WHERE id = ?").get(id);
      if (!post) return sendJson(res, 404, { error: "帖子不存在" });
      if (post.author_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "无权删除他人帖子" });
      db.prepare("DELETE FROM forum_posts WHERE id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }

    const replyMatch = pathname.match(/^\/api\/forum\/posts\/(\d+)\/replies$/);
    if (replyMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const id = Number(replyMatch[1]);
      const body = await readBody(req);
      const content = String(body.content || "").trim();
      const image_url = isSafeMediaUrl(body.image_url) ? body.image_url : "";
      if (content.length < 1 && !image_url) return sendJson(res, 400, { error: "请输入回复内容或上传图片" });

      const replyToId = Number(body.reply_to_id || body.parent_id || 0);
      let parent_id = 0;
      let reply_to_user_id = 0;
      let reply_to_name = "";
      if (replyToId > 0) {
        const target = db.prepare(
          "SELECT r.id, r.parent_id, r.author_id, u.nickname FROM forum_replies r JOIN users u ON u.id = r.author_id WHERE r.id = ? AND r.post_id = ?"
        ).get(replyToId, id);
        if (target) {
          parent_id = Number(target.parent_id || 0) > 0 ? Number(target.parent_id) : Number(target.id);
          reply_to_user_id = Number(target.author_id);
          reply_to_name = String(target.nickname || "");
        }
      }

      const info = db
        .prepare("INSERT INTO forum_replies (post_id, author_id, content, image_url, parent_id, reply_to_user_id, reply_to_name) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(id, user.id, content, image_url, parent_id, reply_to_user_id, reply_to_name);
      db.prepare("UPDATE forum_posts SET replies_count = replies_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
      db.prepare("UPDATE users SET points = points + 3 WHERE id = ?").run(user.id);
      const post = db.prepare("SELECT author_id, title FROM forum_posts WHERE id = ?").get(id);
      if (reply_to_user_id > 0 && reply_to_user_id !== user.id) {
        pushNotification({ userId: reply_to_user_id, actorId: user.id, type: "reply", title: `${user.nickname} 回复了你的评论`, body: content.slice(0, 80) || "[图片]", link: `/forum/${id}` });
      }
      if (post && post.author_id !== user.id && post.author_id !== reply_to_user_id) {
        pushNotification({ userId: post.author_id, actorId: user.id, type: "reply", title: `${user.nickname} 回复了你的帖子《${post.title}》`, body: content.slice(0, 80) || "[图片]", link: `/forum/${id}` });
      }
      const reply = db
        .prepare(
          `SELECT r.*, u.username, u.nickname AS author_name, u.avatar_emoji, u.avatar_bg, u.avatar_url, u.avatar_frame, u.equipped_title
           FROM forum_replies r JOIN users u ON u.id = r.author_id WHERE r.id = ?`
        )
        .get(info.lastInsertRowid);
      return sendJson(res, 201, { reply });
    }

    const likeMatch = pathname.match(/^\/api\/forum\/posts\/(\d+)\/like$/);
    if (likeMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const id = Number(likeMatch[1]);
      const exists = db.prepare("SELECT 1 FROM post_likes WHERE user_id = ? AND post_id = ?").get(user.id, id);
      if (exists) {
        db.prepare("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?").run(user.id, id);
        db.prepare("UPDATE forum_posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?").run(id);
      } else {
        db.prepare("INSERT INTO post_likes (user_id, post_id) VALUES (?, ?)").run(user.id, id);
        db.prepare("UPDATE forum_posts SET likes_count = likes_count + 1 WHERE id = ?").run(id);
      }
      const row = db.prepare("SELECT likes_count FROM forum_posts WHERE id = ?").get(id);
      return sendJson(res, 200, { liked: !exists, likes_count: row?.likes_count || 0 });
    }

    const favPostMatch = pathname.match(/^\/api\/forum\/posts\/(\d+)\/favorite$/);
    if (favPostMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const id = Number(favPostMatch[1]);
      const exists = db.prepare("SELECT 1 FROM post_favorites WHERE user_id = ? AND post_id = ?").get(user.id, id);
      if (exists) {
        db.prepare("DELETE FROM post_favorites WHERE user_id = ? AND post_id = ?").run(user.id, id);
      } else {
        db.prepare("INSERT INTO post_favorites (user_id, post_id) VALUES (?, ?)").run(user.id, id);
      }
      const cnt = db.prepare("SELECT COUNT(*) AS c FROM post_favorites WHERE post_id = ?").get(id).c;
      db.prepare("UPDATE forum_posts SET favorites_count = ? WHERE id = ?").run(cnt, id);
      return sendJson(res, 200, { favorited: !exists, favorites_count: cnt });
    }

    // 6. Scores & Support
    if (pathname === "/api/scores" && method === "GET") {
      const game_id = urlObj.searchParams.get("game_id") || "";
      const rows = game_id
        ? db.prepare("SELECT * FROM game_scores WHERE game_id = ? ORDER BY score DESC LIMIT 15").all(game_id)
        : db.prepare("SELECT * FROM game_scores ORDER BY score DESC LIMIT 20").all();
      return sendJson(res, 200, { scores: rows });
    }

    if (pathname === "/api/scores" && method === "POST") {
      const user = getSessionUser(req);
      const body = await readBody(req);
      const game_id = String(body.game_id || "").trim();
      const game_title = String(body.game_title || game_id).trim().slice(0, 60);
      const score = Number(body.score || 0);
      const detail_text = String(body.detail_text || "").slice(0, 120);
      const duration_sec = Math.min(3600, Math.max(0, Math.round(Number(body.duration_sec || 0))));
      const result = ["win", "loss", "completed"].includes(body.result) ? body.result : (score >= 100 ? "win" : "completed");
      const player_name = user ? user.nickname : String(body.player_name || "匿名侦探").trim().slice(0, 20);
      if (!game_id || !Number.isFinite(score)) return sendJson(res, 400, { error: "无效成绩" });
      db.prepare("INSERT INTO game_scores (game_id, user_id, player_name, score, detail_text) VALUES (?, ?, ?, ?, ?)").run(
        game_id, user ? user.id : null, player_name, Math.round(score), detail_text
      );
      if (user) {
        db.prepare("UPDATE users SET points = points + 5, matches_count = matches_count + 1, wins_count = wins_count + ?, playtime_seconds = playtime_seconds + ? WHERE id = ?").run(
          result === "win" ? 1 : 0, duration_sec, user.id
        );
        db.prepare("INSERT INTO game_play_sessions (user_id, game_id, game_title, duration_sec, score, result, detail_text) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
          user.id, game_id, game_title, duration_sec, Math.round(score), result, detail_text
        );
        grantBadge(user.id, "arcade_ace");
      }
      return sendJson(res, 201, { ok: true });
    }

    if (pathname === "/api/playtime/heartbeat" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 200, { ok: false });
      const body = await readBody(req);
      const game_id = String(body.game_id || "").trim().slice(0, 60);
      const game_title = String(body.game_title || game_id).trim().slice(0, 60);
      const delta_sec = Math.min(120, Math.max(5, Math.round(Number(body.delta_sec || 30))));
      if (!game_id) return sendJson(res, 400, { error: "缺少游戏ID" });
      db.prepare("UPDATE users SET playtime_seconds = playtime_seconds + ? WHERE id = ?").run(delta_sec, user.id);
      const latest = db.prepare("SELECT id FROM game_play_sessions WHERE user_id = ? AND game_id = ? AND created_at > datetime('now', '-20 minutes') ORDER BY id DESC LIMIT 1").get(user.id, game_id);
      if (latest) {
        db.prepare("UPDATE game_play_sessions SET duration_sec = duration_sec + ? WHERE id = ?").run(delta_sec, latest.id);
      } else {
        db.prepare("INSERT INTO game_play_sessions (user_id, game_id, game_title, duration_sec, score, result, detail_text) VALUES (?, ?, ?, ?, 0, 'completed', '在线游玩')").run(
          user.id, game_id, game_title, delta_sec
        );
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/profile/claim-milestones" && method === "POST") {
      const me = getSessionUser(req);
      if (!me) return sendJson(res, 401, { error: "请先登录" });
      const profileCompletion = evaluateAndAwardProfileMilestones(me.id, true);
      const freshUser = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(me.id);
      return sendJson(res, 200, {
        ok: true,
        profileCompletion,
        user: freshUser,
        totalRewardAdded: profileCompletion.totalRewardAdded,
        rewardsGranted: profileCompletion.rewardsGranted,
      });
    }

    if (pathname === "/api/rankings" && method === "GET") {
      const nowMs = Date.now();
      let cached = rankingsCache.payload && nowMs - rankingsCache.ts < 15000 ? rankingsCache.payload : null;
      if (!cached) {
        const baseCols = `u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title,
                          u.banner_url, u.swipe_cover_url, u.swipe_headline, u.signature, u.bio,
                          u.favorite_tags, u.swipe_looking_for, u.swipe_mbti, u.swipe_active_time,
                          u.vrc_name, u.vrc_rank, u.xiangqi_elo,
                          u.points, u.playtime_seconds, u.charm, u.wins_count, u.matches_count, u.badges_json, u.guild_name`;
        const postsMap = new Map(db.prepare("SELECT author_id, COUNT(*) AS c FROM forum_posts GROUP BY author_id").all().map((r) => [r.author_id, r.c]));
        const fpMap = new Map(db.prepare("SELECT user_id, COUNT(*) AS c FROM footprints GROUP BY user_id").all().map((r) => [r.user_id, r.c]));
        const followersMap = new Map(db.prepare("SELECT following_id, COUNT(*) AS c FROM user_follows GROUP BY following_id").all().map((r) => [r.following_id, r.c]));
        const enrich = (rows) =>
          rows.map((u) => ({
            ...u,
            posts_count: postsMap.get(u.id) || 0,
            footprints_count: fpMap.get(u.id) || 0,
            followers_count: followersMap.get(u.id) || 0,
            is_online: isUserOnline(u.id),
          }));
        const allActive = enrich(db.prepare(`SELECT ${baseCols} FROM users u WHERE u.status = 'active'`).all());
        const pointsBoard = [...allActive].sort((a, b) => b.points - a.points).slice(0, 20);
        const playtimeBoard = [...allActive].sort((a, b) => (b.playtime_seconds || 0) - (a.playtime_seconds || 0)).slice(0, 20);
        const charmBoard = [...allActive].sort((a, b) => (b.charm || 0) - (a.charm || 0)).slice(0, 20);
        const activityBoard = [...allActive]
          .sort((a, b) => (b.posts_count * 5 + b.footprints_count * 3 + b.points / 20) - (a.posts_count * 5 + a.footprints_count * 3 + a.points / 20))
          .slice(0, 20);
        const xiangqiBoard = [...allActive]
          .sort((a, b) => (b.xiangqi_elo ?? 1200) - (a.xiangqi_elo ?? 1200) || (b.wins_count || 0) - (a.wins_count || 0))
          .slice(0, 20);
        const scoreBoards = db.prepare(
          `SELECT s.*, u.username, u.avatar_url, u.avatar_frame
           FROM game_scores s LEFT JOIN users u ON u.id = s.user_id
           ORDER BY s.score DESC LIMIT 40`
        ).all();
        cached = { pointsBoard, playtimeBoard, charmBoard, activityBoard, xiangqiBoard, scoreBoards };
        rankingsCache = { ts: nowMs, payload: cached };
      }
      const me = getSessionUser(req);
      const myRanks = me
        ? {
            points: 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND points > ?").get(me.points).c,
            playtime: 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND playtime_seconds > ?").get(me.playtime_seconds || 0).c,
            charm: 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND charm > ?").get(me.charm || 0).c,
            xiangqi: 1 + db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND COALESCE(xiangqi_elo, 1200) > ?").get(me.xiangqi_elo ?? 1200).c,
          }
        : null;
      return sendJson(res, 200, { ...cached, myRanks });
    }

    if (pathname === "/api/support" && method === "POST") {
      const user = getSessionUser(req);
      const body = await readBody(req);
      const name = String(body.name || user?.nickname || "热心访客").trim().slice(0, 40);
      const rawEmail = String(body.email || user?.email || "feedback@wutongplay.top").trim().slice(0, 120);
      const email = rawEmail.includes("@") ? rawEmail : "feedback@wutongplay.top";
      const category = String(body.category || "网站报错 / Bug").trim().slice(0, 30);
      const rawMsg = String(body.message || "").trim().slice(0, 1200);
      if (rawMsg.length < 2) {
        return sendJson(res, 400, { error: "请填写至少 2 个字的反馈或报错描述" });
      }
      const extras = [];
      if (body.page_url) extras.push(`[页面: ${String(body.page_url).slice(0, 160)}]`);
      if (isSafeMediaUrl(body.screenshot_url)) extras.push(`[截图: ${body.screenshot_url}]`);
      if (body.error_log) extras.push(`[报错日志: ${String(body.error_log).slice(0, 400)}]`);
      const fullMsg = extras.length ? `${rawMsg}\n\n${extras.join("\n")}` : rawMsg;
      db.prepare("INSERT INTO support_tickets (name, email, category, message) VALUES (?, ?, ?, ?)").run(name, email, category, fullMsg);
      const adminRow = db.prepare("SELECT id, email FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get();
      if (adminRow) {
        pushNotification({ userId: adminRow.id, actorId: user?.id || 0, type: "system", title: `收到新反馈：${category}`, body: rawMsg.slice(0, 80), link: "/admin" });
      }
      const cfg = readSiteConfig();
      const toEmails = [
        cfg.feedbackEmail,
        adminRow?.email && !adminRow.email.endsWith("@wutongplay.top") ? adminRow.email : "",
        rawEmail && rawEmail !== "feedback@wutongplay.top" && !rawEmail.endsWith("@wutongplay.top") ? rawEmail : "",
      ].filter(Boolean);
      let emailSent = false;
      if (isMailerConfigured() && toEmails.length > 0) {
        try {
          const mr = await sendFeedbackEmail({
            toEmails,
            category,
            name,
            replyEmail: rawEmail,
            message: rawMsg,
            pageUrl: body.page_url || "",
            screenshotUrl: body.screenshot_url || "",
            errorLog: body.error_log || "",
          });
          emailSent = Boolean(mr?.ok);
          if (!mr?.ok) console.warn("[SUPPORT_MAIL]", mr?.error);
        } catch (err) {
          console.warn("[SUPPORT_MAIL]", err?.message || err);
        }
      }
      return sendJson(res, 201, { ok: true, emailSent, message: emailSent ? "反馈已收到并已同步发送至邮箱！" : "反馈已收到！站长将在后台第一时间查看处理~" });
    }

function evaluateUserTasks(user) {
  const today = new Date().toISOString().slice(0, 10);
  const totalPossiblePoints = TASK_CATALOG.reduce((s, t) => s + t.reward, 0);
  if (!user) {
    return {
      tasks: TASK_CATALOG.map((t) => ({ ...t, completed: false, claimed: false, canClaim: false, status: "guest" })),
      completedCount: 0,
      claimableCount: 0,
      totalCount: TASK_CATALOG.length,
      totalPossiblePoints,
    };
  }
  const hasProfile = Boolean(
    user.banner_url ||
      user.vrc_name ||
      (user.avatar_url && !user.avatar_url.startsWith("/assets/kawaii/roles/"))
  );
  const hasPost = Boolean(db.prepare("SELECT 1 FROM forum_posts WHERE author_id = ? LIMIT 1").get(user.id));
  const hasFp = Boolean(db.prepare("SELECT 1 FROM footprints WHERE user_id = ? LIMIT 1").get(user.id));
  const hasPlay = Boolean(
    Number(user.playtime_seconds || 0) > 0 ||
      String(user.badges_json || "").includes("explorer_3d")
  );
  const hasCheckin = Boolean(
    db.prepare("SELECT 1 FROM user_checkins WHERE user_id = ? AND checkin_date = ?").get(user.id, today)
  );
  const hasDailyPost = Boolean(
    db.prepare("SELECT 1 FROM forum_posts WHERE author_id = ? AND date(created_at) = date('now') LIMIT 1").get(user.id)
  );
  const hasDailyReply = Boolean(
    db.prepare("SELECT 1 FROM forum_replies WHERE author_id = ? AND date(created_at) = date('now') LIMIT 1").get(user.id) ||
      db.prepare("SELECT 1 FROM footprint_comments WHERE user_id = ? AND date(created_at) = date('now') LIMIT 1").get(user.id)
  );
  const completionMap = {
    first_profile: hasProfile,
    first_post: hasPost,
    first_footprint: hasFp,
    first_play: hasPlay,
    daily_checkin: hasCheckin,
    daily_post: hasDailyPost,
    daily_reply: hasDailyReply,
  };
  const claims = new Set(
    db
      .prepare("SELECT task_key, period_key FROM user_task_claims WHERE user_id = ? AND (period_key = 'once' OR period_key = ?)")
      .all(user.id, today)
      .map((r) => `${r.task_key}:${r.period_key}`)
  );
  let completedCount = 0;
  let claimableCount = 0;
  const tasks = TASK_CATALOG.map((t) => {
    const completed = Boolean(completionMap[t.key]);
    const periodKey = t.period === "daily" ? today : "once";
    const claimed = t.key === "daily_checkin" ? completed : claims.has(`${t.key}:${periodKey}`);
    const canClaim = completed && !claimed;
    if (completed) completedCount += 1;
    if (canClaim) claimableCount += 1;
    const status = claimed ? "claimed" : canClaim ? "claimable" : "pending";
    return { ...t, completed, claimed, canClaim, status };
  });
  return { tasks, completedCount, claimableCount, totalCount: TASK_CATALOG.length, totalPossiblePoints };
}

    // 6.5 Check-in, Seals, Footprints & VRChat Worlds
    if (pathname === "/api/tasks" && method === "GET") {
      return sendJson(res, 200, evaluateUserTasks(getSessionUser(req)));
    }

    if (pathname === "/api/tasks/claim" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录后再领取任务奖励" });
      const body = await readBody(req);
      const taskKey = String(body.task_key || "").trim();
      const task = TASK_CATALOG.find((t) => t.key === taskKey);
      if (!task || task.key === "daily_checkin") {
        return sendJson(res, 400, { error: "无效的任务或请使用签到按钮领取" });
      }
      const evalRes = evaluateUserTasks(user);
      const item = evalRes.tasks.find((t) => t.key === taskKey);
      if (!item || !item.completed) return sendJson(res, 400, { error: "尚未满足该任务的完成条件" });
      if (item.claimed) return sendJson(res, 409, { error: "该任务奖励已领取过啦" });
      const today = new Date().toISOString().slice(0, 10);
      const periodKey = task.period === "daily" ? today : "once";
      db.prepare("INSERT INTO user_task_claims (user_id, task_key, period_key, reward_points) VALUES (?, ?, ?, ?)").run(
        user.id,
        taskKey,
        periodKey,
        task.reward
      );
      const ptsRes = addPointsCapped(user.id, task.reward);
      const updatedUser = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(user.id);
      return sendJson(res, 200, {
        ok: true,
        added: ptsRes.added,
        points: ptsRes.points,
        cap: ptsRes.cap,
        task_key: taskKey,
        tasks: evaluateUserTasks(updatedUser),
      });
    }

    if (pathname === "/api/checkin" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录后再签到" });
      const today = dateOffsetIso(0);
      const exists = db.prepare("SELECT 1 FROM user_checkins WHERE user_id = ? AND checkin_date = ?").get(user.id, today);
      if (exists) return sendJson(res, 200, { ok: true, alreadyCheckedIn: true, points: user.points, checkinState: computeCheckinState(user) });
      db.prepare("INSERT INTO user_checkins (user_id, checkin_date) VALUES (?, ?)").run(user.id, today);
      const cs = computeCheckinState(user);
      const dayIdx = Math.max(0, Math.min(6, (cs.dayInCycle || 1) - 1));
      const baseBonus = STREAK_REWARDS[dayIdx] || 15;
      const bonus = isVipUser(user) ? baseBonus + 15 : baseBonus;
      let vipBonusDays = 0;
      if (cs.dayInCycle === 7) {
        grantVipDays(user.id, 1);
        vipBonusDays = 1;
      }
      const resPts = addPointsCapped(user.id, bonus);
      const newlyUnlocked = grantBadge(user.id, "checkin_1") ? ["checkin_1"] : [];
      return sendJson(res, 200, {
        ok: true,
        alreadyCheckedIn: false,
        points: resPts.points,
        added: resPts.added,
        capped: resPts.capped,
        streak: cs.streak,
        dayInCycle: cs.dayInCycle,
        vipBonusDays,
        newlyUnlocked,
        checkinState: cs,
      });
    }

    if (pathname === "/api/checkin/makeup" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const cs = computeCheckinState(user);
      if (!cs.canMakeupYesterday) return sendJson(res, 400, { error: "当前无需补签或已断签超过 1 天" });
      if (user.points < 30) return sendJson(res, 400, { error: "积分不足 30 点，无法补签" });
      db.prepare("UPDATE users SET points = points - 30 WHERE id = ?").run(user.id);
      db.prepare("INSERT OR IGNORE INTO user_checkins (user_id, checkin_date) VALUES (?, ?)").run(user.id, dateOffsetIso(-1));
      const updated = db.prepare("SELECT points FROM users WHERE id = ?").get(user.id);
      return sendJson(res, 200, { ok: true, points: updated.points, checkinState: computeCheckinState(user) });
    }

    if (pathname === "/api/fortune/draw" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const today = dateOffsetIso(0);
      const existing = db.prepare("SELECT fortune_title, reward_points, reward_text FROM daily_fortune_draws WHERE draw_date = ? AND user_id = ?").get(today, user.id);
      if (existing) return sendJson(res, 409, { error: "今天已经抽过运势签啦", draw: existing });
      const pick = FORTUNE_POOL[Math.floor(Math.random() * FORTUNE_POOL.length)];
      db.prepare("INSERT INTO daily_fortune_draws (draw_date, user_id, fortune_title, reward_points, reward_text) VALUES (?, ?, ?, ?, ?)").run(
        today, user.id, pick.title, pick.points, pick.text
      );
      const resPts = addPointsCapped(user.id, pick.points);
      return sendJson(res, 200, {
        ok: true,
        draw: { fortune_title: pick.title, reward_points: pick.points, reward_text: pick.text },
        points: resPts.points,
        added: resPts.added,
      });
    }

    if (pathname === "/api/daily-poll" && method === "GET") {
      return sendJson(res, 200, { poll: getDailyPoll(getSessionUser(req)) });
    }

    if (pathname === "/api/daily-poll/vote" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录后再投票" });
      const body = await readBody(req);
      const optIdx = Number(body.option_idx);
      const today = dateOffsetIso(0);
      const curPoll = getDailyPoll(user);
      if (!Number.isInteger(optIdx) || optIdx < 0 || optIdx >= curPoll.options.length) {
        return sendJson(res, 400, { error: "无效的投票选项" });
      }
      const already = db.prepare("SELECT 1 FROM daily_poll_votes WHERE poll_date = ? AND user_id = ?").get(today, user.id);
      db.prepare(
        "INSERT INTO daily_poll_votes (poll_date, user_id, option_idx) VALUES (?, ?, ?) ON CONFLICT(poll_date, user_id) DO UPDATE SET option_idx = excluded.option_idx"
      ).run(today, user.id, optIdx);
      let added = 0;
      let points = user.points;
      if (!already) {
        const resPts = addPointsCapped(user.id, 10);
        added = resPts.added;
        points = resPts.points;
      }
      return sendJson(res, 200, { ok: true, poll: getDailyPoll(user), points, added });
    }

    if (pathname === "/api/pulse" && method === "GET") {
      return sendJson(res, 200, { events: getCommunityPulse() });
    }

    const welcomeMatch = pathname.match(/^\/api\/newcomers\/(\d+)\/welcome$/);
    if (welcomeMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const newcomerId = Number(welcomeMatch[1]);
      if (newcomerId === user.id) return sendJson(res, 400, { error: "不能欢迎自己哦" });
      const target = db.prepare("SELECT id, nickname FROM users WHERE id = ? AND status = 'active'").get(newcomerId);
      if (!target) return sendJson(res, 404, { error: "未找到该社员" });
      const exists = db.prepare("SELECT 1 FROM newcomer_welcomes WHERE newcomer_id = ? AND welcomer_id = ?").get(newcomerId, user.id);
      if (exists) return sendJson(res, 409, { error: "你已经欢迎过 TA 啦" });
      db.prepare("INSERT INTO newcomer_welcomes (newcomer_id, welcomer_id) VALUES (?, ?)").run(newcomerId, user.id);
      const myPts = addPointsCapped(user.id, 5);
      addPointsCapped(newcomerId, 5);
      db.prepare("UPDATE users SET charm = charm + 1 WHERE id = ?").run(newcomerId);
      pushNotification({
        userId: newcomerId,
        actorId: user.id,
        type: "system",
        title: `${user.nickname} 欢迎你加入梧桐VRC！`,
        body: "对方送了你一点小心意（+5 积分 · +1 魅力），快去回访一下吧~",
        link: `/user/${user.username}`,
      });
      return sendJson(res, 200, { ok: true, points: myPts.points, added: myPts.added });
    }

    // 6.6 Economy (Game Redeem, Card Codes, Orders, VIP, Invites)
    if (pathname === "/api/economy/overview" && method === "GET") {
      const user = getSessionUser(req);
      const cfg = readSiteConfig();
      let ownedGames = [];
      let invite = { code: "", count: 0, invitees: [], claimedMilestones: [] };
      let orders = [];
      if (user) {
        ownedGames = db.prepare("SELECT game_slug, cost_points, redeemed_at FROM user_owned_games WHERE user_id = ?").all(user.id);
        const invitees = db.prepare(
          `SELECT r.reward_points, r.created_at, u.username, u.nickname, u.avatar_url, u.avatar_frame
           FROM invite_records r JOIN users u ON u.id = r.invitee_id WHERE r.inviter_id = ? ORDER BY r.id DESC LIMIT 30`
        ).all(user.id);
        const claimedMilestones = db.prepare("SELECT milestone_count FROM invite_milestone_claims WHERE user_id = ?").all(user.id).map((m) => m.milestone_count);
        const inviterRow = user.invited_by
          ? db.prepare("SELECT id, username, nickname, invite_code FROM users WHERE id = ?").get(user.invited_by)
          : null;
        invite = { code: user.invite_code, count: invitees.length, invitees, claimedMilestones, invitedBy: inviterRow || null };
        orders = db.prepare("SELECT * FROM recharge_orders WHERE user_id = ? ORDER BY id DESC LIMIT 15").all(user.id);
      }
      return sendJson(res, 200, {
        userStats: user ? { points: user.points, cap: getPointsCap(user), isVip: isVipUser(user), vip_until: user.vip_until || "" } : null,
        ownedGames,
        giftCatalog: GIFT_CATALOG,
        rechargePacks: RECHARGE_PACKS,
        vipPlans: VIP_PLANS,
        inviteMilestones: INVITE_MILESTONES,
        invite,
        orders,
        checkoutUrls: cfg.checkoutUrls || {},
        afdian: getAfdianStatus(cfg),
      });
    }

    if (pathname === "/api/economy/redeem-game" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const slug = String(body.game_slug || "").trim();
      const game = readGamesWithOverrides().find((g) => g.slug === slug);
      if (!game) return sendJson(res, 404, { error: "未找到该作品" });
      const owned = db.prepare("SELECT 1 FROM user_owned_games WHERE user_id = ? AND game_slug = ?").get(user.id, slug);
      if (owned) return sendJson(res, 409, { error: "你已经兑换过该作品啦" });
      const cost = Number(game.price_cny) === 0 ? 0 : Math.max(120, Math.round((Number(game.price_cny) || 18) * 15));
      if (user.points < cost) return sendJson(res, 400, { error: `点数不足，兑换《${game.title_zh}》需要 ${cost} 点` });
      db.prepare("UPDATE users SET points = points - ? WHERE id = ?").run(cost, user.id);
      db.prepare("INSERT INTO user_owned_games (user_id, game_slug, cost_points) VALUES (?, ?, ?)").run(user.id, slug, cost);
      const updated = db.prepare("SELECT points FROM users WHERE id = ?").get(user.id);
      return sendJson(res, 200, { ok: true, points: updated.points, cost });
    }

    if (pathname === "/api/economy/redeem-code" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const code = String(body.code || "").trim().toUpperCase();
      const row = db.prepare("SELECT * FROM redeem_codes WHERE UPPER(code) = ?").get(code);
      if (!row) return sendJson(res, 404, { error: "兑换码无效或不存在" });
      if (row.used_count >= row.max_uses) return sendJson(res, 400, { error: "该兑换码已被领完" });
      const claimed = db.prepare("SELECT 1 FROM redeem_code_claims WHERE code = ? AND user_id = ?").get(row.code, user.id);
      if (claimed) return sendJson(res, 409, { error: "你已经使用过该兑换码了" });
      db.prepare("INSERT INTO redeem_code_claims (code, user_id) VALUES (?, ?)").run(row.code, user.id);
      db.prepare("UPDATE redeem_codes SET used_count = used_count + 1 WHERE code = ?").run(row.code);
      if (row.vip_days > 0) grantVipDays(user.id, row.vip_days);
      const resPts = row.points_amount > 0 ? addPointsCapped(user.id, row.points_amount) : { added: 0, points: user.points, capped: false };
      return sendJson(res, 200, { ok: true, points: resPts.points, added: resPts.added, vip_days: row.vip_days, capped: resPts.capped });
    }

    // Notifications (erp.sex-style top-right bell)
    if (pathname === "/api/notifications" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const list = db
        .prepare(
          `SELECT n.*, u.username AS actor_username, u.nickname AS actor_name, u.avatar_url AS actor_avatar, u.avatar_frame AS actor_frame
           FROM user_notifications n LEFT JOIN users u ON u.id = n.actor_id
           WHERE n.user_id = ? ORDER BY n.id DESC LIMIT 30`
        )
        .all(user.id);
      const unreadCount = db.prepare("SELECT COUNT(*) AS c FROM user_notifications WHERE user_id = ? AND is_read = 0").get(user.id).c;
      const unreadMessages = db.prepare("SELECT COUNT(*) AS c FROM direct_messages WHERE receiver_id = ? AND is_read = 0").get(user.id).c;
      const pendingFriendRequests = db.prepare("SELECT COUNT(*) AS c FROM friend_requests WHERE to_user_id = ? AND status = 'pending'").get(user.id).c;
      return sendJson(res, 200, {
        notifications: list,
        unreadCount,
        unreadMessages,
        pendingFriendRequests,
        totalUnread: unreadCount + unreadMessages + pendingFriendRequests,
      });
    }

    if (pathname === "/api/notifications/read" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req).catch(() => ({}));
      if (body.all) {
        db.prepare("UPDATE user_notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0").run(user.id);
      } else if (body.id) {
        db.prepare("UPDATE user_notifications SET is_read = 1 WHERE id = ? AND user_id = ?").run(Number(body.id), user.id);
      }
      const unreadCount = db.prepare("SELECT COUNT(*) AS c FROM user_notifications WHERE user_id = ? AND is_read = 0").get(user.id).c;
      return sendJson(res, 200, { ok: true, unreadCount });
    }

    // Afdian (爱发电) Webhook
    if (pathname === "/api/webhooks/afdian" && method === "POST") {
      res._needsCloudSync = false;
      const cfg = readSiteConfig();
      const afCfg = getAfdianConfig(cfg);
      if (afCfg.webhookSecret && urlObj.searchParams.get("secret") !== afCfg.webhookSecret) {
        return sendJson(res, 200, { ec: 200, em: "" });
      }
      const body = await readBody(req).catch(() => ({}));
      const incomingOrder = body?.data?.order;
      if (incomingOrder?.out_trade_no) {
        if (afCfg.userId && afCfg.token) {
          try {
            const list = await queryAfdianOrders({ out_trade_no: incomingOrder.out_trade_no, siteCfg: cfg });
            const verified = list.find((o) => String(o.out_trade_no) === String(incomingOrder.out_trade_no));
            if (verified) {
              const resFulfill = fulfillOrderFromAfdian(verified);
              if (resFulfill.fulfilled || resFulfill.revoked) res._needsCloudSync = true;
            }
          } catch (err) {
            console.warn("[AFDIAN] Webhook verify failed:", err.message);
          }
        } else {
          console.warn("[AFDIAN] Webhook ignored: AFDIAN_USER_ID / AFDIAN_TOKEN not configured");
        }
      }
      return sendJson(res, 200, { ec: 200, em: "" });
    }

    if (pathname === "/api/economy/order" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const item_type = body.item_type === "vip" ? "vip" : "points";
      const item_key = String(body.item_key || "").trim();
      const item = item_type === "vip" ? VIP_PLANS.find((v) => v.key === item_key) : RECHARGE_PACKS.find((p) => p.key === item_key);
      if (!item) return sendJson(res, 400, { error: "无效的商品套餐" });
      const order_no = `WT${Date.now().toString().slice(-8)}${crypto.randomInt(100, 999)}`;
      const pts = item_type === "vip" ? item.bonus_points : item.points;
      const vdays = item_type === "vip" ? item.vip_days : 0;
      const pay_note = String(body.pay_note || "").trim().slice(0, 120);
      db.prepare(
        "INSERT INTO recharge_orders (order_no, user_id, item_type, item_key, title, amount_cny, points_amount, vip_days, status, pay_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
      ).run(order_no, user.id, item_type, item_key, item.title, item.amount_cny, pts, vdays, pay_note);
      const order = db.prepare("SELECT * FROM recharge_orders WHERE order_no = ?").get(order_no);
      const cfg = readSiteConfig();
      const afCfg = getAfdianConfig(cfg);
      const afdianPayUrl = buildAfdianPayUrl({ orderNo: order_no, creatorSlug: afCfg.creatorSlug, planId: afCfg.planId });
      return sendJson(res, 201, {
        order,
        checkoutUrl: afdianPayUrl || cfg.checkoutUrls?.pass || "",
        afdianPayUrl,
        afdian: getAfdianStatus(cfg),
      });
    }

    const verifyAfdianMatch = pathname.match(/^\/api\/economy\/order\/([A-Za-z0-9_-]+)\/verify-afdian$/);
    if (verifyAfdianMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const orderNo = verifyAfdianMatch[1];
      const localOrder = db.prepare("SELECT * FROM recharge_orders WHERE order_no = ? AND user_id = ?").get(orderNo, user.id);
      if (!localOrder) return sendJson(res, 404, { error: "未找到该订单" });
      if (localOrder.status === "paid") {
        return sendJson(res, 200, { ok: true, paid: true, status: "paid", points: user.points });
      }
      const cfg = readSiteConfig();
      const afCfg = getAfdianConfig(cfg);
      if (!afCfg.userId || !afCfg.token) {
        return sendJson(res, 400, { error: "站长尚未在服务器配置爱发电 API 密钥，请联系站长人工核销" });
      }
      const list = await queryAfdianOrders({ page: 1, siteCfg: cfg });
      const match = list.find((o) => extractLocalOrderNo(o) === orderNo.toUpperCase());
      const fRes = match ? fulfillOrderFromAfdian(match) : null;
      const updatedUser = db.prepare("SELECT points FROM users WHERE id = ?").get(user.id);
      return sendJson(res, 200, {
        ok: true,
        paid: Boolean(fRes?.fulfilled || fRes?.alreadyFulfilled),
        status: fRes?.fulfilled || fRes?.alreadyFulfilled ? "paid" : "pending",
        points: updatedUser.points,
        reason: fRes?.reason || (match ? "" : "not_found_yet"),
      });
    }

    // 6.8 Community Events & Meetups
    if (pathname === "/api/events" && method === "GET") {
      const user = getSessionUser(req);
      const rows = db.prepare(
        `SELECT e.*, u.username AS host_username, u.nickname AS host_name, u.avatar_url AS host_avatar, u.avatar_frame AS host_frame
         FROM community_events e JOIN users u ON u.id = e.host_id
         WHERE e.status = 'open' ORDER BY e.id DESC LIMIT 30`
      ).all();
      const events = rows.map((ev) => {
        const attendees = db.prepare(
          "SELECT u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame FROM event_rsvps r JOIN users u ON u.id = r.user_id WHERE r.event_id = ? ORDER BY r.created_at DESC LIMIT 20"
        ).all(ev.id);
        const comments = db.prepare(
          "SELECT c.*, u.username, u.nickname FROM event_comments c JOIN users u ON u.id = c.user_id WHERE c.event_id = ? ORDER BY c.id ASC LIMIT 20"
        ).all(ev.id);
        const joinedByMe = user ? Boolean(db.prepare("SELECT 1 FROM event_rsvps WHERE event_id = ? AND user_id = ?").get(ev.id, user.id)) : false;
        return { ...ev, attendees, attendees_count: attendees.length, comments, joinedByMe };
      });
      return sendJson(res, 200, { ok: true, events });
    }

    if (pathname === "/api/events" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const title = String(body.title || "").trim().slice(0, 50);
      const category = ["VRC跑图", "象棋比赛", "游戏派对", "新人茶话", "其他聚会"].includes(body.category) ? body.category : "其他聚会";
      const event_time = String(body.event_time || "").trim().slice(0, 40);
      const location = String(body.location || "").trim().slice(0, 60);
      const vrc_world_url = String(body.vrc_world_url || "").trim().slice(0, 200);
      const description = String(body.description || "").trim().slice(0, 400);
      if (title.length < 3 || !event_time || !location || description.length < 4) {
        return sendJson(res, 400, { error: "请完整填写活动标题、时间、地点与说明" });
      }
      const info = db.prepare(
        "INSERT INTO community_events (host_id, title, category, event_time, location, vrc_world_url, description, reward_points) VALUES (?, ?, ?, ?, ?, ?, ?, 10)"
      ).run(user.id, title, category, event_time, location, vrc_world_url, description);
      const eid = Number(info.lastInsertRowid);
      db.prepare("INSERT OR IGNORE INTO event_rsvps (event_id, user_id) VALUES (?, ?)").run(eid, user.id);
      const ptsRes = addPointsCapped(user.id, 15);
      const ev = db.prepare(
        `SELECT e.*, u.username AS host_username, u.nickname AS host_name, u.avatar_url AS host_avatar, u.avatar_frame AS host_frame
         FROM community_events e JOIN users u ON u.id = e.host_id WHERE e.id = ?`
      ).get(eid);
      return sendJson(res, 201, {
        ok: true,
        points: ptsRes.points,
        event: { ...ev, attendees: [{ id: user.id, username: user.username, nickname: user.nickname, avatar_url: user.avatar_url, avatar_frame: user.avatar_frame }], attendees_count: 1, comments: [], joinedByMe: true },
      });
    }

    const evRsvpMatch = pathname.match(/^\/api\/events\/(\d+)\/rsvp$/);
    if (evRsvpMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const eid = Number(evRsvpMatch[1]);
      const ev = db.prepare("SELECT * FROM community_events WHERE id = ?").get(eid);
      if (!ev) return sendJson(res, 404, { error: "活动不存在" });
      const exists = db.prepare("SELECT 1 FROM event_rsvps WHERE event_id = ? AND user_id = ?").get(eid, user.id);
      if (exists) {
        db.prepare("DELETE FROM event_rsvps WHERE event_id = ? AND user_id = ?").run(eid, user.id);
        return sendJson(res, 200, { ok: true, joined: false, points: user.points, added: 0 });
      }
      db.prepare("INSERT INTO event_rsvps (event_id, user_id) VALUES (?, ?)").run(eid, user.id);
      const ptsRes = addPointsCapped(user.id, ev.reward_points || 10);
      pushNotification({ userId: ev.host_id, actorId: user.id, type: "system", title: `${user.nickname} 报名了你的聚会《${ev.title}》`, link: "/events" });
      return sendJson(res, 200, { ok: true, joined: true, points: ptsRes.points, added: ptsRes.added });
    }

    const evCommentMatch = pathname.match(/^\/api\/events\/(\d+)\/comments$/);
    if (evCommentMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const eid = Number(evCommentMatch[1]);
      const body = await readBody(req);
      const content = String(body.content || "").trim().slice(0, 240);
      if (!content) return sendJson(res, 400, { error: "留言不能为空" });
      db.prepare("INSERT INTO event_comments (event_id, user_id, content) VALUES (?, ?, ?)").run(eid, user.id, content);
      return sendJson(res, 201, { ok: true });
    }

    const evDelMatch = pathname.match(/^\/api\/events\/(\d+)$/);
    if (evDelMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const eid = Number(evDelMatch[1]);
      const ev = db.prepare("SELECT * FROM community_events WHERE id = ?").get(eid);
      if (!ev) return sendJson(res, 404, { error: "活动不存在" });
      if (ev.host_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "无权删除" });
      db.prepare("DELETE FROM community_events WHERE id = ?").run(eid);
      return sendJson(res, 200, { ok: true });
    }

    const blockMatch = pathname.match(/^\/api\/users\/([^/]+)\/block$/);
    if (blockMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const target = db.prepare("SELECT id, username, nickname FROM users WHERE username = ?").get(blockMatch[1]);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      if (target.id === user.id) return sendJson(res, 400, { error: "不能拉黑自己" });
      const exists = db.prepare("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").get(user.id, target.id);
      if (exists) {
        db.prepare("DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").run(user.id, target.id);
        return sendJson(res, 200, { ok: true, blocked: false });
      }
      db.prepare("INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)").run(user.id, target.id);
      db.prepare("DELETE FROM user_follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)").run(user.id, target.id, target.id, user.id);
      db.prepare("DELETE FROM friend_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)").run(user.id, target.id, target.id, user.id);
      return sendJson(res, 200, { ok: true, blocked: true });
    }

    if (pathname === "/api/blocks" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const list = db.prepare(
        `SELECT u.id, u.username, u.nickname, u.avatar_url, u.avatar_frame, b.created_at
         FROM user_blocks b JOIN users u ON u.id = b.blocked_id
         WHERE b.blocker_id = ? ORDER BY b.created_at DESC`
      ).all(user.id);
      return sendJson(res, 200, { ok: true, blocks: list });
    }

    if (pathname === "/api/invites/bind" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const code = String(body.invite_code || "").trim().toUpperCase();
      if (!code) return sendJson(res, 400, { error: "请输入邀请码" });
      const alreadyInvited = Number(user.invited_by || 0) > 0 || Boolean(db.prepare("SELECT 1 FROM invite_records WHERE invitee_id = ?").get(user.id));
      if (alreadyInvited) return sendJson(res, 409, { error: "你已经绑定过邀请人，无法重复补填" });
      const inviter = db.prepare("SELECT id, username, nickname, invite_code, invited_by, vip_until FROM users WHERE UPPER(invite_code) = ? AND status = 'active'").get(code);
      if (!inviter) return sendJson(res, 404, { error: "未找到该邀请码，请核对后再试" });
      if (inviter.id === user.id) return sendJson(res, 400, { error: "不能填写自己的邀请码哦" });
      if (Number(inviter.invited_by || 0) === user.id) return sendJson(res, 400, { error: "不能与你邀请过的好友互相补填邀请码" });

      db.prepare("UPDATE users SET invited_by = ? WHERE id = ?").run(inviter.id, user.id);
      const myPts = addPointsCapped(user.id, 80);
      const invReward = isVipUser(inviter) ? 220 : 150;
      addPointsCapped(inviter.id, invReward);
      db.prepare("INSERT OR IGNORE INTO invite_records (inviter_id, invitee_id, reward_points) VALUES (?, ?, ?)").run(inviter.id, user.id, invReward);
      pushNotification({
        userId: inviter.id,
        actorId: user.id,
        type: "system",
        title: `${user.nickname} 补填了你的邀请码！`,
        body: `你已获得 +${invReward} 点邀请奖励`,
        link: "/store?tab=invite",
      });
      return sendJson(res, 200, {
        ok: true,
        inviter: { id: inviter.id, username: inviter.username, nickname: inviter.nickname, invite_code: inviter.invite_code },
        points: myPts.points,
        added: myPts.added,
        inviterReward: invReward,
      });
    }

    if (pathname === "/api/invites/claim" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const mCount = Number(body.milestone || 0);
      const ms = INVITE_MILESTONES.find((m) => m.count === mCount);
      if (!ms) return sendJson(res, 400, { error: "无效的里程碑" });
      const curCount = db.prepare("SELECT COUNT(*) AS c FROM invite_records WHERE inviter_id = ?").get(user.id).c;
      if (curCount < ms.count) return sendJson(res, 400, { error: `还需邀请 ${ms.count - curCount} 位好友才能领取` });
      const claimed = db.prepare("SELECT 1 FROM invite_milestone_claims WHERE user_id = ? AND milestone_count = ?").get(user.id, ms.count);
      if (claimed) return sendJson(res, 409, { error: "该里程碑奖励已领取" });
      db.prepare("INSERT INTO invite_milestone_claims (user_id, milestone_count, reward_points) VALUES (?, ?, ?)").run(user.id, ms.count, ms.points);
      if (ms.vipDays > 0) grantVipDays(user.id, ms.vipDays);
      const resPts = addPointsCapped(user.id, ms.points);
      return sendJson(res, 200, { ok: true, points: resPts.points, added: resPts.added, vipDays: ms.vipDays });
    }

    // 6.7 Zero-Cost Video & Live Stream Hub
    if (pathname === "/api/live" && method === "GET") {
      const streams = db.prepare(
        `SELECT l.*, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.vrc_name
         FROM live_streams l JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 30`
      ).all();
      return sendJson(res, 200, { streams });
    }

    if (pathname === "/api/live" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const title = String(body.title || "").trim().slice(0, 60);
      const stream_url = String(body.stream_url || "").trim().slice(0, 260);
      const vrc_world_url = String(body.vrc_world_url || "").trim().slice(0, 200);
      const cover_url = isSafeMediaUrl(body.cover_url) ? body.cover_url : "/assets/vrc/dorm_cover.jpg";
      if (title.length < 2 || !stream_url.startsWith("https://")) {
        return sendJson(res, 400, { error: "请填写直播标题与有效的 https:// 直播间链接" });
      }
      let platform = "external";
      let embed_url = "";
      if (stream_url.includes("bilibili.com")) platform = "bilibili";
      else if (stream_url.includes("twitch.tv/")) {
        platform = "twitch";
        const ch = stream_url.split("twitch.tv/")[1]?.split(/[/?#]/)[0];
        if (ch) embed_url = `https://player.twitch.tv/?channel=${encodeURIComponent(ch)}&parent=wutongplay.top&parent=127.0.0.1`;
      } else if (stream_url.includes("youtube.com") || stream_url.includes("youtu.be")) {
        platform = "youtube";
        const yt = stream_url.match(/(?:v=|youtu\.be\/|live\/)([0-9A-Za-z_-]{6,20})/);
        if (yt) embed_url = `https://www.youtube-nocookie.com/embed/${yt[1]}`;
      }
      const info = db.prepare(
        "INSERT INTO live_streams (user_id, title, platform, stream_url, embed_url, vrc_world_url, cover_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'live')"
      ).run(user.id, title, platform, stream_url, embed_url, vrc_world_url, cover_url);
      const stream = db.prepare("SELECT * FROM live_streams WHERE id = ?").get(info.lastInsertRowid);
      return sendJson(res, 201, { stream });
    }

    const liveDelMatch = pathname.match(/^\/api\/live\/(\d+)$/);
    if (liveDelMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const row = db.prepare("SELECT user_id FROM live_streams WHERE id = ?").get(Number(liveDelMatch[1]));
      if (!row) return sendJson(res, 404, { error: "直播间不存在" });
      if (row.user_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "无权删除" });
      db.prepare("DELETE FROM live_streams WHERE id = ?").run(Number(liveDelMatch[1]));
      return sendJson(res, 200, { ok: true });
    }

    // 6.8 VRChat Auto-Parser & Image Proxy
    if (pathname === "/api/vrc/parse" && method === "GET") {
      res._needsCloudSync = false;
      const input = urlObj.searchParams.get("input") || "";
      const parsed = await parseVrcInput(input);
      return sendJson(res, parsed.ok ? 200 : 400, parsed);
    }

    if (pathname === "/api/vrc/img" && method === "GET") {
      const targetUrl = urlObj.searchParams.get("url") || "";
      if (!isAllowedVrcImgUrl(targetUrl)) {
        res.writeHead(400);
        return res.end("Invalid VRC image URL");
      }
      try {
        const imgRes = await fetch(targetUrl, {
          headers: { "User-Agent": "WutongPlayClub/1.0 (support@wutongplay.top)" },
          signal: AbortSignal.timeout(7000),
        });
        if (!imgRes.ok) {
          res.writeHead(imgRes.status);
          return res.end();
        }
        const buf = Buffer.from(await imgRes.arrayBuffer());
        res.writeHead(200, {
          "Content-Type": imgRes.headers.get("content-type") || "image/png",
          "Cache-Control": "public, max-age=86400",
          "Content-Length": buf.length,
        });
        return res.end(buf);
      } catch {
        res.writeHead(502);
        return res.end();
      }
    }

    if (pathname === "/api/vrc/submit" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const parsed = await parseVrcInput(body.input || "");
      if (!parsed.ok || parsed.type !== "world") {
        return sendJson(res, 400, { error: "请输入有效的 VRChat 世界链接或 wrld_ ID" });
      }
      const existing = db.prepare("SELECT id FROM vrc_worlds WHERE world_id = ?").get(parsed.id);
      if (existing) return sendJson(res, 409, { error: "该 VRC 世界已经被收录到地图馆啦" });
      const category = String(body.category || "休闲聚会").trim().slice(0, 20);
      const info = db.prepare(
        `INSERT INTO vrc_worlds (title, subtitle, world_url, world_id, category, cover_url, description, tags)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        parsed.title,
        parsed.author ? `by ${parsed.author}` : "VRChat World",
        parsed.web_url,
        parsed.id,
        category,
        parsed.cover_url || "/assets/vrc/amberlake.svg",
        parsed.description || "自动解析收录的 VRChat 世界",
        (parsed.platforms || ["PC"]).join(",")
      );
      const world = db.prepare("SELECT * FROM vrc_worlds WHERE id = ?").get(info.lastInsertRowid);
      return sendJson(res, 201, { world });
    }

    if (pathname === "/api/seals/unlock" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 200, { ok: false });
      const body = await readBody(req);
      const seal = String(body.seal || "");
      if (["vrc_traveler", "explorer_3d", "arcade_ace"].includes(seal)) {
        grantBadge(user.id, seal);
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/footprints" && method === "GET") {
      const user = getSessionUser(req);
      const uname = (urlObj.searchParams.get("user") || "").trim();
      const tab = (urlObj.searchParams.get("tab") || "latest").trim();
      const rows = uname
        ? db.prepare(`SELECT f.*, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title, u.badges_json FROM footprints f JOIN users u ON u.id = f.user_id WHERE u.username = ? ORDER BY f.id DESC LIMIT 80`).all(uname)
        : db.prepare(`SELECT f.*, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title, u.badges_json FROM footprints f JOIN users u ON u.id = f.user_id ORDER BY f.id DESC LIMIT 100`).all();

      const friendIds = user ? new Set(getCombinedFriends(user.id).map((x) => x.uid)) : new Set();
      const followingIds = user
        ? new Set(db.prepare("SELECT following_id FROM user_follows WHERE follower_id = ?").all(user.id).map((r) => r.following_id))
        : new Set();

      let filtered = rows.filter((f) => {
        const vis = f.visibility || "public";
        if (vis === "public") return true;
        if (!user) return false;
        if (f.user_id === user.id || user.role === "admin") return true;
        if (vis === "friends") return friendIds.has(f.user_id);
        return false;
      });

      if (!uname) {
        if (tab === "following") {
          filtered = user ? filtered.filter((f) => followingIds.has(f.user_id) || f.user_id === user.id) : [];
        } else if (tab === "mine") {
          filtered = user ? filtered.filter((f) => f.user_id === user.id) : [];
        } else if (tab === "hot") {
          filtered = [...filtered].sort((a, b) => ((b.likes_count * 2 + b.replies_count) - (a.likes_count * 2 + a.replies_count)) || (b.id - a.id));
        }
      }

      const footprints = filtered.slice(0, 50).map((f) => {
        const likedByMe = user ? Boolean(db.prepare("SELECT 1 FROM footprint_likes WHERE user_id = ? AND footprint_id = ?").get(user.id, f.id)) : false;
        const comments = db.prepare(`SELECT c.*, u.username, u.nickname, u.avatar_url FROM footprint_comments c JOIN users u ON u.id = c.user_id WHERE c.footprint_id = ? ORDER BY c.created_at ASC`).all(f.id);
        return { ...f, likedByMe, comments };
      });

      const myStats = user
        ? {
            footprints_count: db.prepare("SELECT COUNT(*) AS c FROM footprints WHERE user_id = ?").get(user.id).c,
            following_count: db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE follower_id = ?").get(user.id).c,
            followers_count: db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE following_id = ?").get(user.id).c,
          }
        : { footprints_count: 0, following_count: 0, followers_count: 0 };

      const recommendedUsers = db.prepare(
        `SELECT id, username, nickname, avatar_url, avatar_frame, equipped_title, banner_url
         FROM users WHERE status = 'active' ORDER BY points DESC, id DESC LIMIT 20`
      ).all()
        .filter((u) => (!user || (u.id !== user.id && !followingIds.has(u.id))))
        .slice(0, 6)
        .map((u) => ({ ...u, viewer_following: false }));

      return sendJson(res, 200, { footprints, myStats, recommendedUsers });
    }

    if (pathname === "/api/footprints" && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const body = await readBody(req);
      const mood = String(body.mood || "日常").trim().slice(0, 20);
      const content = String(body.content || "").trim().slice(0, 420);
      const location_tag = String(body.location_tag || "").trim().slice(0, 40);
      const visibility = ["public", "friends", "private"].includes(body.visibility) ? body.visibility : "public";
      const images = Array.isArray(body.images)
        ? body.images.filter((x) => isSafeMediaUrl(x)).slice(0, 4)
        : [];
      const singleImg = isSafeMediaUrl(body.image_url) ? body.image_url : "";
      const image_url = images[0] || singleImg;
      const images_json = JSON.stringify(images.length ? images : (singleImg ? [singleImg] : []));
      if (content.length < 1 && !image_url) return sendJson(res, 400, { error: "请输入印迹内容或上传图片" });

      const info = db.prepare("INSERT INTO footprints (user_id, mood, content, image_url, images_json, location_tag, visibility) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
        user.id, mood, content, image_url, images_json, location_tag, visibility
      );
      db.prepare("UPDATE users SET points = points + 5 WHERE id = ?").run(user.id);
      grantBadge(user.id, "footprint_1");
      const fp = db.prepare("SELECT f.*, u.username, u.nickname, u.avatar_url, u.avatar_frame, u.equipped_title, u.badges_json FROM footprints f JOIN users u ON u.id = f.user_id WHERE f.id = ?").get(info.lastInsertRowid);
      return sendJson(res, 201, { footprint: { ...fp, likedByMe: false, comments: [] } });
    }

    const fpVisMatch = pathname.match(/^\/api\/footprints\/(\d+)\/visibility$/);
    if (fpVisMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const id = Number(fpVisMatch[1]);
      const fp = db.prepare("SELECT user_id FROM footprints WHERE id = ?").get(id);
      if (!fp) return sendJson(res, 404, { error: "印迹不存在" });
      if (fp.user_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "无权修改" });
      const body = await readBody(req);
      const visibility = ["public", "friends", "private"].includes(body.visibility) ? body.visibility : "public";
      db.prepare("UPDATE footprints SET visibility = ? WHERE id = ?").run(visibility, id);
      return sendJson(res, 200, { ok: true, visibility });
    }

    const fpLikeMatch = pathname.match(/^\/api\/footprints\/(\d+)\/like$/);
    if (fpLikeMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const id = Number(fpLikeMatch[1]);
      const exists = db.prepare("SELECT 1 FROM footprint_likes WHERE user_id = ? AND footprint_id = ?").get(user.id, id);
      if (exists) {
        db.prepare("DELETE FROM footprint_likes WHERE user_id = ? AND footprint_id = ?").run(user.id, id);
        db.prepare("UPDATE footprints SET likes_count = MAX(0, likes_count - 1) WHERE id = ?").run(id);
      } else {
        db.prepare("INSERT INTO footprint_likes (user_id, footprint_id) VALUES (?, ?)").run(user.id, id);
        db.prepare("UPDATE footprints SET likes_count = likes_count + 1 WHERE id = ?").run(id);
      }
      const row = db.prepare("SELECT likes_count FROM footprints WHERE id = ?").get(id);
      return sendJson(res, 200, { liked: !exists, likes_count: row?.likes_count || 0 });
    }

    const favFpMatch = pathname.match(/^\/api\/footprints\/(\d+)\/favorite$/);
    if (favFpMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const id = Number(favFpMatch[1]);
      const exists = db.prepare("SELECT 1 FROM footprint_favorites WHERE user_id = ? AND footprint_id = ?").get(user.id, id);
      if (exists) {
        db.prepare("DELETE FROM footprint_favorites WHERE user_id = ? AND footprint_id = ?").run(user.id, id);
      } else {
        db.prepare("INSERT INTO footprint_favorites (user_id, footprint_id) VALUES (?, ?)").run(user.id, id);
      }
      const cnt = db.prepare("SELECT COUNT(*) AS c FROM footprint_favorites WHERE footprint_id = ?").get(id).c;
      db.prepare("UPDATE footprints SET favorites_count = ? WHERE id = ?").run(cnt, id);
      return sendJson(res, 200, { favorited: !exists, favorites_count: cnt });
    }

    const fpCommentMatch = pathname.match(/^\/api\/footprints\/(\d+)\/comments$/);
    if (fpCommentMatch && method === "POST") {
      const user = getSessionUser(req);
      if (!requireActivePoster(user, res)) return;
      const id = Number(fpCommentMatch[1]);
      const body = await readBody(req);
      const content = String(body.content || "").trim();
      const image_url = isSafeMediaUrl(body.image_url) ? body.image_url : "";
      if (content.length < 1 && !image_url) return sendJson(res, 400, { error: "评论内容或图片不能为空" });
      const replyToId = Number(body.reply_to_id || body.parent_id || 0);
      let parent_id = 0;
      let reply_to_user_id = 0;
      let reply_to_name = "";
      if (replyToId > 0) {
        const target = db.prepare(
          "SELECT c.id, c.parent_id, c.user_id, u.nickname FROM footprint_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.footprint_id = ?"
        ).get(replyToId, id);
        if (target) {
          parent_id = Number(target.parent_id || 0) > 0 ? Number(target.parent_id) : Number(target.id);
          reply_to_user_id = Number(target.user_id);
          reply_to_name = String(target.nickname || "");
        }
      }
      db.prepare("INSERT INTO footprint_comments (footprint_id, user_id, content, image_url, parent_id, reply_to_user_id, reply_to_name) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
        id, user.id, content, image_url, parent_id, reply_to_user_id, reply_to_name
      );
      db.prepare("UPDATE footprints SET replies_count = replies_count + 1 WHERE id = ?").run(id);
      db.prepare("UPDATE users SET points = points + 2 WHERE id = ?").run(user.id);
      const fp = db.prepare("SELECT user_id FROM footprints WHERE id = ?").get(id);
      if (reply_to_user_id > 0 && reply_to_user_id !== user.id) {
        pushNotification({ userId: reply_to_user_id, actorId: user.id, type: "reply", title: `${user.nickname} 回复了你的印迹评论`, body: content.slice(0, 80) || "[图片]", link: "/footprints" });
      }
      if (fp && fp.user_id !== user.id && fp.user_id !== reply_to_user_id) {
        pushNotification({ userId: fp.user_id, actorId: user.id, type: "reply", title: `${user.nickname} 评论了你的印迹`, body: content.slice(0, 80) || "[图片]", link: "/footprints" });
      }
      return sendJson(res, 201, { ok: true });
    }

    // 4.5 Swipe Cards (偶遇划卡)
    if (pathname === "/api/discover/cards" && method === "GET") {
      const user = getSessionUser(req);
      if (user && urlObj.searchParams.get("reset") === "1") {
        db.prepare("DELETE FROM user_swipes WHERE user_id = ? AND action = 'pass'").run(user.id);
      }
      const swipedSet = user
        ? new Set(db.prepare("SELECT target_id FROM user_swipes WHERE user_id = ?").all(user.id).map((r) => r.target_id))
        : new Set();
      const followSet = user
        ? new Set(db.prepare("SELECT following_id FROM user_follows WHERE follower_id = ?").all(user.id).map((r) => r.following_id))
        : new Set();
      const rows = db.prepare(
        `SELECT id, username, nickname, avatar_url, avatar_frame, banner_url, bio, signature, equipped_title, vrc_name, vrc_rank, favorite_tags, points,
                COALESCE(swipe_enabled, 1) AS swipe_enabled, swipe_cover_url, swipe_headline, swipe_looking_for, swipe_active_time, swipe_mbti
         FROM users WHERE status = 'active' AND COALESCE(swipe_enabled, 1) = 1 ORDER BY points DESC, id DESC LIMIT 60`
      ).all();
      const cards = rows
        .filter((u) => (!user || (u.id !== user.id && !swipedSet.has(u.id) && !followSet.has(u.id))))
        .sort((a, b) => Number(Boolean(b.swipe_headline || b.swipe_cover_url)) - Number(Boolean(a.swipe_headline || a.swipe_cover_url)))
        .slice(0, 20)
        .map((u) => ({
          ...u,
          followers_count: db.prepare("SELECT COUNT(*) AS c FROM user_follows WHERE following_id = ?").get(u.id).c,
          is_online: isUserOnline(u.id),
        }));
      return sendJson(res, 200, { ok: true, cards });
    }

    if (pathname === "/api/discover/swipe" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const target = db.prepare("SELECT id, username, nickname, avatar_url, avatar_frame FROM users WHERE username = ?").get(String(body.target_username || "").trim());
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      if (target.id === user.id) return sendJson(res, 400, { error: "不能划自己" });
      const action = body.action === "like" ? "like" : "pass";
      db.prepare("INSERT INTO user_swipes (user_id, target_id, action) VALUES (?, ?, ?) ON CONFLICT(user_id, target_id) DO UPDATE SET action = excluded.action").run(
        user.id, target.id, action
      );
      let matched = false;
      if (action === "like") {
        db.prepare("INSERT OR IGNORE INTO user_follows (follower_id, following_id) VALUES (?, ?)").run(user.id, target.id);
        matched = areMutualFollowers(user.id, target.id);
        if (matched) {
          db.prepare("UPDATE friend_requests SET status = 'accepted' WHERE status = 'pending' AND ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))").run(user.id, target.id, target.id, user.id);
          pushNotification({ userId: target.id, actorId: user.id, type: "friend", title: `${user.nickname} 在划卡中与你配对成功，已成为好友！`, link: `/user/${user.username}` });
        } else {
          pushNotification({ userId: target.id, actorId: user.id, type: "follow", title: `${user.nickname} 在划卡中关注了你`, link: `/user/${user.username}` });
        }
      }
      return sendJson(res, 200, { ok: true, matched, partner: matched ? target : null });
    }

    // 4.6 Random Chat (随机匿名对话)
    function formatRandomRoomFor(room, viewerId) {
      const partner = room.users.find((u) => u.userId !== viewerId);
      const bothRevealed = room.revealed.size >= 2;
      const maskId = String((partner?.userId || 1) * 137 % 9000 + 1000);
      return {
        id: room.id,
        topic: room.topic || "随便聊聊",
        bothRevealed,
        iRevealed: room.revealed.has(viewerId),
        partner: bothRevealed && partner
          ? { username: partner.username, nickname: partner.nickname, avatar_url: partner.avatar_url, avatar_frame: partner.avatar_frame }
          : { username: "", nickname: `神秘社员 #${maskId}`, avatar_url: "/assets/kawaii/roles/role_2.png", avatar_frame: "" },
        messages: room.messages.map((m) => ({ ...m, isMe: m.senderId === viewerId })),
      };
    }

    if (pathname === "/api/random-chat/state" && method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 200, { status: "idle", waitingCount: randomChatQueue.length, room: null });
      const rid = userRandomRoom.get(user.id);
      if (rid && randomChatRooms.has(rid)) {
        return sendJson(res, 200, { status: "matched", waitingCount: randomChatQueue.length, room: formatRandomRoomFor(randomChatRooms.get(rid), user.id) });
      }
      const inQ = randomChatQueue.some((q) => q.userId === user.id);
      return sendJson(res, 200, { status: inQ ? "waiting" : "idle", waitingCount: randomChatQueue.length, room: null });
    }

    if (pathname === "/api/random-chat/join" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const body = await readBody(req);
      const topic = String(body.topic || "随便聊聊").trim().slice(0, 20);
      const existingRid = userRandomRoom.get(user.id);
      if (existingRid && randomChatRooms.has(existingRid)) {
        return sendJson(res, 200, { status: "matched", room: formatRandomRoomFor(randomChatRooms.get(existingRid), user.id) });
      }
      for (let i = randomChatQueue.length - 1; i >= 0; i--) {
        if (randomChatQueue[i].userId === user.id) randomChatQueue.splice(i, 1);
      }
      const peerIdx = randomChatQueue.findIndex((q) => q.userId !== user.id);
      if (peerIdx >= 0) {
        const peer = randomChatQueue.splice(peerIdx, 1)[0];
        const roomId = `rc_${crypto.randomBytes(4).toString("hex")}`;
        const meObj = { userId: user.id, username: user.username, nickname: user.nickname, avatar_url: user.avatar_url, avatar_frame: user.avatar_frame };
        const room = { id: roomId, topic: peer.topic || topic, users: [peer, meObj], revealed: new Set(), messages: [], createdAt: Date.now() };
        randomChatRooms.set(roomId, room);
        userRandomRoom.set(peer.userId, roomId);
        userRandomRoom.set(user.id, roomId);
        sendEventToUsers([peer.userId], "random_chat_matched", { room: formatRandomRoomFor(room, peer.userId) });
        sendEventToUsers([user.id], "random_chat_matched", { room: formatRandomRoomFor(room, user.id) });
        return sendJson(res, 200, { status: "matched", room: formatRandomRoomFor(room, user.id) });
      }
      randomChatQueue.push({ userId: user.id, username: user.username, nickname: user.nickname, avatar_url: user.avatar_url, avatar_frame: user.avatar_frame, topic, joinedAt: Date.now() });
      return sendJson(res, 200, { status: "waiting", waitingCount: randomChatQueue.length });
    }

    if (pathname === "/api/random-chat/leave" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      for (let i = randomChatQueue.length - 1; i >= 0; i--) {
        if (randomChatQueue[i].userId === user.id) randomChatQueue.splice(i, 1);
      }
      const rid = userRandomRoom.get(user.id);
      if (rid && randomChatRooms.has(rid)) {
        const room = randomChatRooms.get(rid);
        const peer = room.users.find((u) => u.userId !== user.id);
        randomChatRooms.delete(rid);
        for (const u of room.users) userRandomRoom.delete(u.userId);
        if (peer) sendEventToUsers([peer.userId], "random_chat_ended", { roomId: rid });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/random-chat/message" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const rid = userRandomRoom.get(user.id);
      const room = rid ? randomChatRooms.get(rid) : null;
      if (!room) return sendJson(res, 404, { error: "当前不在随机对话中" });
      const body = await readBody(req);
      const content = String(body.content || "").trim().slice(0, 400);
      if (!content) return sendJson(res, 400, { error: "消息不能为空" });
      const msg = { id: Date.now(), senderId: user.id, content, createdAt: new Date().toISOString().slice(11, 16) };
      room.messages.push(msg);
      if (room.messages.length > 100) room.messages.shift();
      for (const u of room.users) {
        sendEventToUsers([u.userId], "random_chat_message", { roomId: rid, message: { ...msg, isMe: msg.senderId === u.userId } });
      }
      return sendJson(res, 201, { ok: true });
    }

    if (pathname === "/api/random-chat/reveal" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const rid = userRandomRoom.get(user.id);
      const room = rid ? randomChatRooms.get(rid) : null;
      if (!room) return sendJson(res, 404, { error: "当前不在随机对话中" });
      room.revealed.add(user.id);
      if (room.revealed.size >= 2) {
        const [u1, u2] = room.users;
        db.prepare("INSERT OR IGNORE INTO user_follows (follower_id, following_id) VALUES (?, ?)").run(u1.userId, u2.userId);
        db.prepare("INSERT OR IGNORE INTO user_follows (follower_id, following_id) VALUES (?, ?)").run(u2.userId, u1.userId);
      }
      for (const u of room.users) {
        sendEventToUsers([u.userId], "random_chat_revealed", { room: formatRandomRoomFor(room, u.userId) });
      }
      return sendJson(res, 200, { ok: true, room: formatRandomRoomFor(room, user.id) });
    }

    // 4.7 Xiangqi (相弈象棋 · 在线匹配与对弈)
    function sanitizeXiangqiGame(g) {
      let redMs = g.redMs;
      let blackMs = g.blackMs;
      if (g.status === "playing" && g.lastMoveAt) {
        const elapsed = Date.now() - g.lastMoveAt;
        if (g.turn === "red") redMs = Math.max(0, redMs - elapsed);
        else blackMs = Math.max(0, blackMs - elapsed);
      }
      return { ...g, redMs, blackMs };
    }

    function getXiangqiTier(elo = 1200) {
      const e = Number(elo || 1200);
      if (e >= 1800) return { name: "特级大师", badge: "王者", color: "#B91C1C" };
      if (e >= 1600) return { name: "地方大师", badge: "钻石", color: "#1D4ED8" };
      if (e >= 1400) return { name: "业余六段", badge: "铂金", color: "#0F766E" };
      if (e >= 1250) return { name: "业余三段", badge: "黄金", color: "#B45309" };
      if (e >= 1100) return { name: "业余一级", badge: "白银", color: "#475569" };
      return { name: "初学九级", badge: "青铜", color: "#92400E" };
    }

    function finishXiangqiGame(g, winnerSide, reason) {
      if (g.status === "finished") return;
      g.status = "finished";
      g.winner = winnerSide;
      g.reason = reason;
      const winActor = winnerSide === "red" ? g.red : g.black;
      const loseActor = winnerSide === "red" ? g.black : g.red;
      let redNewElo = g.red?.elo || 1200;
      let blackNewElo = g.black?.elo || 1200;
      let redPointsDelta = 0;
      let blackPointsDelta = 0;

      if (winActor?.userId && loseActor?.userId && winActor.userId !== loseActor.userId) {
        db.prepare("UPDATE users SET xiangqi_elo = COALESCE(xiangqi_elo, 1200) + 25, wins_count = wins_count + 1, matches_count = matches_count + 1 WHERE id = ?").run(winActor.userId);
        db.prepare("UPDATE users SET xiangqi_elo = MAX(800, COALESCE(xiangqi_elo, 1200) - 15), matches_count = matches_count + 1 WHERE id = ?").run(loseActor.userId);
        addPointsCapped(winActor.userId, 20);
        addPointsCapped(loseActor.userId, 8);
        const wRow = db.prepare("SELECT COALESCE(xiangqi_elo, 1200) AS e FROM users WHERE id = ?").get(winActor.userId);
        const lRow = db.prepare("SELECT COALESCE(xiangqi_elo, 1200) AS e FROM users WHERE id = ?").get(loseActor.userId);
        db.prepare("INSERT INTO game_play_sessions (user_id, game_id, game_title, duration_sec, score, result, detail_text) VALUES (?, 'xiangqi', '相弈象棋排位', 120, ?, 'win', ?)").run(winActor.userId, wRow?.e || 1225, reason);
        db.prepare("INSERT INTO game_play_sessions (user_id, game_id, game_title, duration_sec, score, result, detail_text) VALUES (?, 'xiangqi', '相弈象棋排位', 120, ?, 'lose', ?)").run(loseActor.userId, lRow?.e || 1185, reason);
        if (winnerSide === "red") {
          redNewElo = wRow?.e || redNewElo + 25;
          blackNewElo = lRow?.e || Math.max(800, blackNewElo - 15);
          redPointsDelta = 20; blackPointsDelta = 8;
        } else {
          blackNewElo = wRow?.e || blackNewElo + 25;
          redNewElo = lRow?.e || Math.max(800, redNewElo - 15);
          blackPointsDelta = 20; redPointsDelta = 8;
        }
      }
      g.settlement = { winnerSide, reason, winEloDelta: 25, loseEloDelta: -15, winPoints: 20, losePoints: 8, redNewElo, blackNewElo, redPointsDelta, blackPointsDelta };
    }

    if (pathname === "/api/xiangqi/lobby" && method === "GET") {
      const actor = getXiangqiActor(req, { cid: urlObj.searchParams.get("cid") || "" });
      let myQueue = "";
      for (const [tc, q] of xiangqiQueues.entries()) {
        if (q.some((x) => x.actorKey === actor.actorKey)) myQueue = tc;
      }
      const myGid = userXiangqiGame.get(actor.actorKey) || "";
      const activeGame = myGid && xiangqiGames.has(myGid) && xiangqiGames.get(myGid).status !== "finished" ? myGid : "";
      const topPlayers = db.prepare(
        "SELECT username, nickname, avatar_url, avatar_frame, COALESCE(xiangqi_elo, 1200) AS xiangqi_elo FROM users WHERE status = 'active' ORDER BY xiangqi_elo DESC, id ASC LIMIT 10"
      ).all().map((u) => ({ ...u, tier: getXiangqiTier(u.xiangqi_elo) }));
      const cutoff = Date.now() - 2 * 60 * 1000;
      for (const [k, v] of onlineSessions.entries()) {
        if (v.lastSeen < cutoff) onlineSessions.delete(k);
      }
      const onlineActors = [];
      for (const [k, v] of onlineSessions.entries()) {
        if (k === actor.actorKey) continue;
        if (v.userId) {
          onlineActors.push({ actorKey: k, isGuest: false, username: v.username, nickname: v.nickname, avatar_url: v.avatar_url });
        } else {
          const shortId = k.replace(/^g:/, "").slice(-4).toUpperCase();
          onlineActors.push({ actorKey: k, isGuest: true, username: "", nickname: `访客棋友 #${shortId}`, avatar_url: "/assets/kawaii/roles/role_1.png" });
        }
      }
      return sendJson(res, 200, {
        ok: true,
        queues: {
          blitz_5: (xiangqiQueues.get("blitz_5") || []).length,
          rapid_10: (xiangqiQueues.get("rapid_10") || []).length,
          classic_20: (xiangqiQueues.get("classic_20") || []).length,
        },
        activeGamesCount: [...xiangqiGames.values()].filter((g) => g.status === "playing").length,
        myGameId: activeGame,
        myQueue,
        myElo: actor.elo || 1200,
        myTier: getXiangqiTier(actor.elo || 1200),
        topPlayers,
        onlineActors: onlineActors.slice(0, 30),
      });
    }

    if (pathname === "/api/xiangqi/ai-finish" && method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 200, { ok: true, isGuest: true, pointsDelta: 0, eloDelta: 0 });
      const body = await readBody(req);
      const isWin = body.result === "win";
      const level = Math.max(1, Math.min(5, Number(body.level || body.depth || 3)));
      const pointsDelta = isWin ? [10, 12, 15, 18, 22][level - 1] : [5, 6, 7, 8, 10][level - 1];
      const eloDelta = isWin ? [6, 9, 12, 16, 20][level - 1] : -5;
      if (isWin) {
        db.prepare("UPDATE users SET xiangqi_elo = COALESCE(xiangqi_elo, 1200) + ?, wins_count = wins_count + 1, matches_count = matches_count + 1 WHERE id = ?").run(eloDelta, user.id);
      } else {
        db.prepare("UPDATE users SET xiangqi_elo = MAX(800, COALESCE(xiangqi_elo, 1200) - 5), matches_count = matches_count + 1 WHERE id = ?").run(user.id);
      }
      const ptsRes = addPointsCapped(user.id, pointsDelta);
      const row = db.prepare("SELECT COALESCE(xiangqi_elo, 1200) AS e FROM users WHERE id = ?").get(user.id);
      const newElo = row?.e || 1200;
      db.prepare("INSERT INTO game_play_sessions (user_id, game_id, game_title, duration_sec, score, result, detail_text) VALUES (?, 'xiangqi', '相弈象棋人机', 90, ?, ?, ?)").run(
        user.id, newElo, isWin ? "win" : "lose", `AI难度${level}档`
      );
      return sendJson(res, 200, { ok: true, pointsDelta, eloDelta, newElo, newPoints: ptsRes.points, tier: getXiangqiTier(newElo) });
    }

    if (pathname === "/api/xiangqi/match/join" && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      const tc = ["blitz_5", "rapid_10", "classic_20"].includes(body.timeControl) ? body.timeControl : "rapid_10";
      const tcMap = { blitz_5: [300, 0], rapid_10: [600, 5], classic_20: [1200, 0] };
      const [baseSec, incSec] = tcMap[tc];

      for (const q of xiangqiQueues.values()) {
        for (let i = q.length - 1; i >= 0; i--) {
          if (q[i].actorKey === actor.actorKey) q.splice(i, 1);
        }
      }
      const q = xiangqiQueues.get(tc);
      const peerIdx = q.findIndex((x) => x.actorKey !== actor.actorKey);
      const meObj = { ...actor, joinedAt: Date.now() };
      if (peerIdx >= 0) {
        const peer = q.splice(peerIdx, 1)[0];
        const gameId = `xq_${crypto.randomBytes(4).toString("hex")}`;
        const redFirst = Math.random() < 0.5;
        const game = {
          id: gameId,
          timeControl: tc,
          baseSec,
          incSec,
          red: redFirst ? meObj : peer,
          black: redFirst ? peer : meObj,
          board: createInitialXiangqiBoard(),
          turn: "red",
          moves: [],
          redMs: baseSec * 1000,
          blackMs: baseSec * 1000,
          lastMoveAt: Date.now(),
          status: "playing",
          winner: "",
          reason: "",
          chat: [],
          createdAt: Date.now(),
        };
        xiangqiGames.set(gameId, game);
        userXiangqiGame.set(peer.actorKey, gameId);
        userXiangqiGame.set(actor.actorKey, gameId);
        saveXiangqiGame(game);
        sendEventToActorKeys([peer.actorKey, actor.actorKey], "xiangqi_matched", { game: sanitizeXiangqiGame(game) });
        if (peer.userId > 0) pushNotification({ userId: peer.userId, actorId: actor.userId || 0, type: "system", title: "象棋匹配成功！对手已就位", body: `对手：${actor.nickname}，点击立即进入棋局对弈`, link: `/xiangqi?room=${gameId}` });
        if (actor.userId > 0) pushNotification({ userId: actor.userId, actorId: peer.userId || 0, type: "system", title: "象棋匹配成功！对手已就位", body: `对手：${peer.nickname}，点击立即进入棋局对弈`, link: `/xiangqi?room=${gameId}` });
        return sendJson(res, 200, { status: "matched", game: sanitizeXiangqiGame(game) });
      }
      q.push(meObj);
      return sendJson(res, 200, { status: "waiting", timeControl: tc });
    }

    if (pathname === "/api/xiangqi/match/cancel" && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      for (const q of xiangqiQueues.values()) {
        for (let i = q.length - 1; i >= 0; i--) {
          if (q[i].actorKey === actor.actorKey) q.splice(i, 1);
        }
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/xiangqi/invite" && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      const targetKey = String(body.targetActorKey || "").trim();
      if (!targetKey || targetKey === actor.actorKey) return sendJson(res, 400, { error: "请选择有效的在线棋友" });
      const cdKey = `${actor.actorKey}->${targetKey}`;
      const lastTs = xiangqiInviteCooldowns.get(cdKey) || 0;
      const elapsed = Date.now() - lastTs;
      if (elapsed < 15000) {
        const retry = Math.ceil((15000 - elapsed) / 1000);
        return sendJson(res, 429, { error: `邀请已发送，请 ${retry} 秒后再试`, retry_after_sec: retry });
      }
      xiangqiInviteCooldowns.set(cdKey, Date.now());
      const gameId = `xq_${crypto.randomBytes(4).toString("hex")}`;
      const game = {
        id: gameId,
        timeControl: "rapid_10",
        baseSec: 600,
        incSec: 5,
        red: actor,
        black: null,
        board: createInitialXiangqiBoard(),
        turn: "red",
        moves: [],
        redMs: 600000,
        blackMs: 600000,
        lastMoveAt: 0,
        status: "waiting_friend",
        winner: "",
        reason: "",
        chat: [],
        createdAt: Date.now(),
      };
      xiangqiGames.set(gameId, game);
      userXiangqiGame.set(actor.actorKey, gameId);
      saveXiangqiGame(game);
      sendEventToActorKeys([targetKey], "xiangqi_invite", {
        gameId,
        fromNickname: actor.nickname,
        fromAvatar: actor.avatar_url,
        fromElo: actor.elo,
      });
      if (targetKey.startsWith("u:")) {
        const tid = Number(targetKey.slice(2));
        if (tid > 0) pushNotification({ userId: tid, actorId: actor.userId || 0, type: "system", title: `${actor.nickname} 邀请你下象棋`, body: "点击直接进入棋桌接受对弈", link: `/xiangqi?room=${gameId}` });
      }
      return sendJson(res, 201, { ok: true, cooldown_sec: 15, game: sanitizeXiangqiGame(game) });
    }

    if (pathname === "/api/xiangqi/room/create" && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      const gameId = `xq_${crypto.randomBytes(4).toString("hex")}`;
      const game = {
        id: gameId,
        timeControl: "rapid_10",
        baseSec: 600,
        incSec: 5,
        red: actor,
        black: null,
        board: createInitialXiangqiBoard(),
        turn: "red",
        moves: [],
        redMs: 600000,
        blackMs: 600000,
        lastMoveAt: 0,
        status: "waiting_friend",
        winner: "",
        reason: "",
        chat: [],
        createdAt: Date.now(),
      };
      xiangqiGames.set(gameId, game);
      userXiangqiGame.set(actor.actorKey, gameId);
      saveXiangqiGame(game);
      return sendJson(res, 201, { game: sanitizeXiangqiGame(game) });
    }

    const xqJoinMatch = pathname.match(/^\/api\/xiangqi\/room\/([^/]+)\/join$/);
    if (xqJoinMatch && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      const g = xiangqiGames.get(xqJoinMatch[1]);
      if (!g) return sendJson(res, 404, { error: "棋局不存在" });
      if (g.status !== "waiting_friend" || g.black) return sendJson(res, 409, { error: "该棋局已满员或已开始" });
      if (g.red.actorKey === actor.actorKey) return sendJson(res, 200, { game: sanitizeXiangqiGame(g) });
      g.black = actor;
      g.status = "playing";
      g.lastMoveAt = Date.now();
      userXiangqiGame.set(actor.actorKey, g.id);
      saveXiangqiGame(g);
      sendEventToActorKeys([g.red.actorKey, g.black.actorKey], "xiangqi_matched", { game: sanitizeXiangqiGame(g) });
      if (g.red?.userId > 0) {
        pushNotification({ userId: g.red.userId, actorId: g.black?.userId || 0, type: "system", title: `${g.black.nickname} 已接受你的象棋邀战！`, body: "点击立即回到棋桌开始对弈", link: `/xiangqi?room=${g.id}` });
      }
      return sendJson(res, 200, { game: sanitizeXiangqiGame(g) });
    }

    const xqGameMatch = pathname.match(/^\/api\/xiangqi\/game\/([^/]+)$/);
    if (xqGameMatch && method === "GET") {
      let g = xiangqiGames.get(xqGameMatch[1]);
      if (!g) {
        const row = db.prepare("SELECT state_json FROM xiangqi_games WHERE id = ?").get(xqGameMatch[1]);
        if (row) {
          try {
            g = JSON.parse(row.state_json);
            if (g && g.id) xiangqiGames.set(g.id, g);
          } catch {}
        }
      }
      if (!g) return sendJson(res, 404, { error: "棋局不存在" });
      return sendJson(res, 200, { game: sanitizeXiangqiGame(g) });
    }

    const xqMoveMatch = pathname.match(/^\/api\/xiangqi\/game\/([^/]+)\/move$/);
    if (xqMoveMatch && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      const g = xiangqiGames.get(xqMoveMatch[1]);
      if (!g || g.status !== "playing") return sendJson(res, 404, { error: "棋局未在进行中" });
      const mySide = g.red?.actorKey === actor.actorKey ? "red" : g.black?.actorKey === actor.actorKey ? "black" : "";
      if (!mySide || mySide !== g.turn) return sendJson(res, 403, { error: "当前不是你的回合" });
      if (!Array.isArray(body.nextBoard) || body.nextBoard.length !== 10) return sendJson(res, 400, { error: "棋盘数据无效" });
      const now = Date.now();
      const elapsed = g.lastMoveAt ? now - g.lastMoveAt : 0;
      if (mySide === "red") {
        g.redMs = Math.max(0, g.redMs - elapsed) + (g.incSec * 1000);
      } else {
        g.blackMs = Math.max(0, g.blackMs - elapsed) + (g.incSec * 1000);
      }
      g.lastMoveAt = now;
      g.board = body.nextBoard;
      g.moves.push({
        side: mySide,
        fromR: Number(body.fromR),
        fromC: Number(body.fromC),
        toR: Number(body.toR),
        toC: Number(body.toC),
        notation: String(body.notation || "").slice(0, 20),
        inCheck: Boolean(body.inCheck),
      });
      g.turn = mySide === "red" ? "black" : "red";
      if (body.checkmate) {
        finishXiangqiGame(g, mySide, String(body.winPattern || "绝杀").trim().slice(0, 28) || "绝杀");
      }
      saveXiangqiGame(g);
      const snap = sanitizeXiangqiGame(g);
      sendEventToActorKeys([g.red?.actorKey, g.black?.actorKey].filter(Boolean), "xiangqi_update", { game: snap });
      return sendJson(res, 200, { game: snap });
    }

    const xqResignMatch = pathname.match(/^\/api\/xiangqi\/game\/([^/]+)\/resign$/);
    if (xqResignMatch && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      const g = xiangqiGames.get(xqResignMatch[1]);
      if (!g || g.status !== "playing") return sendJson(res, 404, { error: "棋局未在进行中" });
      const mySide = g.red?.actorKey === actor.actorKey ? "red" : g.black?.actorKey === actor.actorKey ? "black" : "";
      if (!mySide) return sendJson(res, 403, { error: "你不是该局棋手" });
      finishXiangqiGame(g, mySide === "red" ? "black" : "red", "认输");
      saveXiangqiGame(g);
      const snap = sanitizeXiangqiGame(g);
      sendEventToActorKeys([g.red?.actorKey, g.black?.actorKey].filter(Boolean), "xiangqi_update", { game: snap });
      return sendJson(res, 200, { game: snap });
    }

    const xqChatMatch = pathname.match(/^\/api\/xiangqi\/game\/([^/]+)\/chat$/);
    if (xqChatMatch && method === "POST") {
      const body = await readBody(req);
      const actor = getXiangqiActor(req, body);
      const g = xiangqiGames.get(xqChatMatch[1]);
      if (!g) return sendJson(res, 404, { error: "棋局不存在" });
      const text = String(body.text || "").trim().slice(0, 120);
      if (!text) return sendJson(res, 400, { error: "消息不能为空" });
      g.chat.push({ sender: actor.nickname, text, ts: new Date().toISOString().slice(11, 16) });
      if (g.chat.length > 50) g.chat.shift();
      saveXiangqiGame(g);
      const snap = sanitizeXiangqiGame(g);
      sendEventToActorKeys([g.red?.actorKey, g.black?.actorKey].filter(Boolean), "xiangqi_update", { game: snap });
      return sendJson(res, 200, { game: snap });
    }

    const fpDelMatch = pathname.match(/^\/api\/footprints\/(\d+)$/);
    if (fpDelMatch && method === "DELETE") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "未登录" });
      const id = Number(fpDelMatch[1]);
      const fp = db.prepare("SELECT user_id FROM footprints WHERE id = ?").get(id);
      if (!fp) return sendJson(res, 404, { error: "印迹不存在" });
      if (fp.user_id !== user.id && user.role !== "admin") return sendJson(res, 403, { error: "无权删除" });
      db.prepare("DELETE FROM footprints WHERE id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/vrc" && method === "GET") {
      return sendJson(res, 200, { worlds: db.prepare("SELECT * FROM vrc_worlds ORDER BY sort_order ASC, id ASC").all() });
    }

    const vrcVisitMatch = pathname.match(/^\/api\/vrc\/(\d+)\/visit$/);
    if (vrcVisitMatch && method === "POST") {
      const id = Number(vrcVisitMatch[1]);
      db.prepare("UPDATE vrc_worlds SET visits_count = visits_count + 1 WHERE id = ?").run(id);
      const user = getSessionUser(req);
      if (user) grantBadge(user.id, "vrc_traveler");
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/vrc" && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const b = await readBody(req);
      const info = db.prepare(`INSERT INTO vrc_worlds (title, subtitle, world_url, world_id, category, cover_url, panorama_url, description, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        String(b.title || "").trim(), String(b.subtitle || "").trim(), String(b.world_url || "https://vrchat.com/home/worlds").trim(),
        String(b.world_id || "").trim(), String(b.category || "温馨居所").trim(), String(b.cover_url || "/assets/vrc/dorm_cover.jpg").trim(),
        String(b.panorama_url || "").trim(), String(b.description || "").trim(), String(b.tags || "").trim()
      );
      return sendJson(res, 201, { id: info.lastInsertRowid });
    }

    const adminVrcMatch = pathname.match(/^\/api\/admin\/vrc\/(\d+)$/);
    if (adminVrcMatch && method === "PATCH") {
      if (!requireAdmin(req, res)) return;
      const id = Number(adminVrcMatch[1]);
      const cur = db.prepare("SELECT * FROM vrc_worlds WHERE id = ?").get(id);
      if (!cur) return sendJson(res, 404, { error: "地图不存在" });
      const b = await readBody(req);
      db.prepare(`UPDATE vrc_worlds SET title = ?, subtitle = ?, world_url = ?, category = ?, cover_url = ?, description = ?, tags = ? WHERE id = ?`).run(
        String(b.title ?? cur.title).trim(), String(b.subtitle ?? cur.subtitle).trim(), String(b.world_url ?? cur.world_url).trim(),
        String(b.category ?? cur.category).trim(), String(b.cover_url ?? cur.cover_url).trim(), String(b.description ?? cur.description).trim(),
        String(b.tags ?? cur.tags).trim(), id
      );
      return sendJson(res, 200, { ok: true });
    }

    if (adminVrcMatch && method === "DELETE") {
      if (!requireAdmin(req, res)) return;
      db.prepare("DELETE FROM vrc_worlds WHERE id = ?").run(Number(adminVrcMatch[1]));
      return sendJson(res, 200, { ok: true });
    }

    // 7. ADMIN APIs
    if (pathname === "/api/admin/overview" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      const games = readGamesWithOverrides();
      const days7 = [];
      for (let i = 6; i >= 0; i--) {
        const d = dateOffsetIso(-i);
        const uv = db.prepare("SELECT COUNT(*) AS c FROM site_daily_visits WHERE visit_date = ?").get(d).c;
        const dau = db.prepare("SELECT COUNT(DISTINCT user_id) AS c FROM site_daily_visits WHERE visit_date = ? AND user_id > 0").get(d).c;
        const newUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE date(created_at) = ?").get(d).c;
        const checkins = db.prepare("SELECT COUNT(*) AS c FROM user_checkins WHERE checkin_date = ?").get(d).c;
        const pollVotes = db.prepare("SELECT COUNT(*) AS c FROM daily_poll_votes WHERE poll_date = ?").get(d).c;
        days7.push({ date: d, uv, dau, newUsers, checkins, pollVotes });
      }
      const yesterday = dateOffsetIso(-1);
      const today = dateOffsetIso(0);
      const yUsers = db.prepare("SELECT COUNT(DISTINCT user_id) AS c FROM site_daily_visits WHERE visit_date = ? AND user_id > 0").get(yesterday).c;
      const retained = db.prepare(
        `SELECT COUNT(DISTINCT a.user_id) AS c FROM site_daily_visits a
         JOIN site_daily_visits b ON a.user_id = b.user_id
         WHERE a.visit_date = ? AND b.visit_date = ? AND a.user_id > 0`
      ).get(yesterday, today).c;
      const d1RetentionPct = yUsers > 0 ? Math.round((retained / yUsers) * 100) : 0;
      const topPaths = db.prepare(
        "SELECT last_path, SUM(hits) AS hits FROM site_daily_visits WHERE visit_date >= ? GROUP BY last_path ORDER BY hits DESC LIMIT 8"
      ).all(dateOffsetIso(-6));

      return sendJson(res, 200, {
        stats: {
          usersTotal: db.prepare("SELECT COUNT(*) AS c FROM users").get().c,
          usersActive: db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active'").get().c,
          usersMuted: db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'muted'").get().c,
          usersBanned: db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'banned'").get().c,
          postsTotal: db.prepare("SELECT COUNT(*) AS c FROM forum_posts").get().c,
          reviewsTotal: db.prepare("SELECT COUNT(*) AS c FROM game_reviews").get().c,
          downloadsTotal: db.prepare("SELECT COALESCE(SUM(count), 0) AS c FROM game_downloads").get().c,
          ticketsOpen: db.prepare("SELECT COUNT(*) AS c FROM support_tickets WHERE status = 'open'").get().c,
          gamesTotal: games.length,
        },
        retention: {
          days7,
          todayUv: days7[6]?.uv || 0,
          todayDau: days7[6]?.dau || 0,
          todayCheckins: days7[6]?.checkins || 0,
          d1RetentionPct,
          topPaths,
        },
        recentUsers: db.prepare(`SELECT ${SAFE_USER_COLS} FROM users ORDER BY created_at DESC LIMIT 8`).all(),
        openTickets: db.prepare("SELECT * FROM support_tickets WHERE status = 'open' ORDER BY created_at DESC LIMIT 8").all(),
      });
    }

    if (pathname === "/api/admin/users" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      const q = (urlObj.searchParams.get("q") || "").trim();
      const role = urlObj.searchParams.get("role") || "";
      const status = urlObj.searchParams.get("status") || "";
      const where = [];
      const params = [];
      if (q) { where.push("(u.username LIKE ? OR u.nickname LIKE ? OR u.email LIKE ?)"); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
      if (role) { where.push("u.role = ?"); params.push(role); }
      if (status) { where.push("u.status = ?"); params.push(status); }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const users = db
        .prepare(
          `SELECT u.id, u.username, u.email, u.nickname, u.avatar_emoji, u.avatar_bg, u.avatar_url, u.avatar_frame,
                  u.equipped_title, u.badges_json, u.role, u.status, u.bio, u.points, u.last_login_at, u.created_at,
                  (SELECT COUNT(*) FROM forum_posts p WHERE p.author_id = u.id) AS posts_count,
                  (SELECT COUNT(*) FROM game_reviews r WHERE r.user_id = u.id) AS reviews_count,
                  (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > datetime('now')) AS active_sessions
           FROM users u ${whereSql} ORDER BY u.id DESC`
        )
        .all(...params);
      return sendJson(res, 200, { users });
    }

    if (pathname === "/api/admin/users" && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const body = await readBody(req);
      const username = String(body.username || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const nickname = String(body.nickname || username).trim();
      const role = body.role === "admin" ? "admin" : "member";
      const points = Number(body.points ?? 100);
      const equipped_title = String(body.equipped_title || "见习小侦探").trim();
      const bio = String(body.bio || "欢迎来到梧桐VRC").trim();

      if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) return sendJson(res, 400, { error: "用户名格式不合法" });
      if (!email.includes("@")) return sendJson(res, 400, { error: "邮箱格式不合法" });
      if (password.length < 6) return sendJson(res, 400, { error: "密码至少 6 位" });
      const exists = db.prepare("SELECT id FROM users WHERE username = ? OR email = ?").get(username, email);
      if (exists) return sendJson(res, 409, { error: "用户名或邮箱已存在" });

      const info = db
        .prepare(
          `INSERT INTO users (username, email, password_hash, nickname, avatar_url, role, points, equipped_title, bio)
           VALUES (?, ?, ?, ?, '/assets/kawaii/roles/role_1.png', ?, ?, ?, ?)`
        )
        .run(username, email, hashPassword(password), nickname, role, points, equipped_title, bio);
      const user = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(info.lastInsertRowid);
      return sendJson(res, 201, { user });
    }

    const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (adminUserMatch && method === "PATCH") {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      const id = Number(adminUserMatch[1]);
      const target = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });

      const body = await readBody(req);
      const nextRole = body.role !== undefined ? (body.role === "admin" ? "admin" : "member") : target.role;
      const nextStatus = body.status !== undefined && ["active", "muted", "banned"].includes(body.status) ? body.status : target.status;

      if (id === admin.id && (nextRole !== "admin" || nextStatus !== "active")) {
        return sendJson(res, 400, { error: "不能降级或封禁当前登录的管理员自己" });
      }

      db.prepare(
        `UPDATE users SET nickname = ?, email = ?, role = ?, status = ?, points = ?, bio = ?, equipped_title = ?, avatar_frame = ?, badges_json = ? WHERE id = ?`
      ).run(
        String(body.nickname ?? target.nickname).trim(),
        String(body.email ?? target.email).trim().toLowerCase(),
        nextRole,
        nextStatus,
        Number(body.points ?? target.points),
        String(body.bio ?? target.bio).trim(),
        String(body.equipped_title ?? target.equipped_title).trim(),
        String(body.avatar_frame ?? target.avatar_frame).trim(),
        body.badges_json !== undefined ? (typeof body.badges_json === "string" ? body.badges_json : JSON.stringify(body.badges_json)) : target.badges_json,
        id
      );

      if (nextStatus === "banned") {
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
      }
      const user = db.prepare(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = ?`).get(id);
      return sendJson(res, 200, { user });
    }

    if (adminUserMatch && method === "DELETE") {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      const id = Number(adminUserMatch[1]);
      if (id === admin.id) return sendJson(res, 400, { error: "不能删除当前登录的管理员自己" });
      const target = db.prepare("SELECT role FROM users WHERE id = ?").get(id);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      if (target.role === "admin") {
        const adminCount = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'").get().c;
        if (adminCount <= 1) return sendJson(res, 400, { error: "必须至少保留一名管理员" });
      }
      db.prepare("DELETE FROM users WHERE id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }

    const adminResetPwMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/reset-password$/);
    if (adminResetPwMatch && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const id = Number(adminResetPwMatch[1]);
      const body = await readBody(req);
      const password = String(body.password || "");
      if (password.length < 6) return sendJson(res, 400, { error: "新密码至少 6 位" });
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), id);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }

    const adminKickMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/kick$/);
    if (adminKickMatch && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const id = Number(adminKickMatch[1]);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/posts" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      const posts = db
        .prepare(
          `SELECT p.*, u.username, u.nickname AS author_name, b.name AS board_name
           FROM forum_posts p JOIN users u ON u.id = p.author_id JOIN forum_boards b ON b.slug = p.board_slug
           ORDER BY p.is_pinned DESC, p.created_at DESC LIMIT 100`
        )
        .all();
      return sendJson(res, 200, { posts });
    }

    const adminPostMatch = pathname.match(/^\/api\/admin\/posts\/(\d+)$/);
    if (adminPostMatch && method === "PATCH") {
      if (!requireAdmin(req, res)) return;
      const id = Number(adminPostMatch[1]);
      const post = db.prepare("SELECT * FROM forum_posts WHERE id = ?").get(id);
      if (!post) return sendJson(res, 404, { error: "帖子不存在" });
      const body = await readBody(req);
      db.prepare("UPDATE forum_posts SET is_pinned = ?, is_featured = ?, board_slug = ? WHERE id = ?").run(
        body.is_pinned !== undefined ? (body.is_pinned ? 1 : 0) : post.is_pinned,
        body.is_featured !== undefined ? (body.is_featured ? 1 : 0) : post.is_featured,
        body.board_slug || post.board_slug,
        id
      );
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/reviews" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      const reviews = db
        .prepare(
          `SELECT r.*, u.username, u.nickname
           FROM game_reviews r JOIN users u ON u.id = r.user_id ORDER BY r.created_at DESC LIMIT 100`
        )
        .all();
      return sendJson(res, 200, { reviews });
    }

    const adminRevMatch = pathname.match(/^\/api\/admin\/reviews\/(\d+)$/);
    if (adminRevMatch && method === "DELETE") {
      if (!requireAdmin(req, res)) return;
      db.prepare("DELETE FROM game_reviews WHERE id = ?").run(Number(adminRevMatch[1]));
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/tickets" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      const tickets = db.prepare("SELECT * FROM support_tickets ORDER BY status ASC, created_at DESC LIMIT 100").all();
      return sendJson(res, 200, { tickets });
    }

    const adminTicketMatch = pathname.match(/^\/api\/admin\/tickets\/(\d+)$/);
    if (adminTicketMatch && method === "PATCH") {
      if (!requireAdmin(req, res)) return;
      const id = Number(adminTicketMatch[1]);
      const body = await readBody(req);
      db.prepare("UPDATE support_tickets SET status = ?, admin_note = ? WHERE id = ?").run(
        body.status === "resolved" ? "resolved" : "open",
        String(body.admin_note || "").trim(),
        id
      );
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/site-config" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      return sendJson(res, 200, { siteConfig: readSiteConfig() });
    }

    if (pathname === "/api/admin/site-config" && method === "PATCH") {
      if (!requireAdmin(req, res)) return;
      const body = await readBody(req);
      const cur = readSiteConfig();
      const next = {
        ...cur,
        siteName: String(body.siteName ?? cur.siteName).trim(),
        siteNameEn: String(body.siteNameEn ?? cur.siteNameEn).trim(),
        tagline: String(body.tagline ?? cur.tagline).trim(),
        domain: String(body.domain ?? cur.domain).trim(),
        supportEmail: String(body.supportEmail ?? cur.supportEmail).trim(),
        studioName: String(body.studioName ?? cur.studioName).trim(),
        icpNumber: String(body.icpNumber ?? cur.icpNumber).trim(),
        businessHours: String(body.businessHours ?? cur.businessHours).trim(),
        paymentProvider: String(body.paymentProvider ?? cur.paymentProvider).trim(),
        checkoutUrls: {
          ...(cur.checkoutUrls || {}),
          ...(body.checkoutUrls || {}),
        },
        afdian: {
          ...(cur.afdian || {}),
          ...(body.afdian || {}),
        },
        seoVerification: {
          ...(cur.seoVerification || {}),
          ...(body.seoVerification || {}),
        },
        welcomeDmText: body.welcomeDmText !== undefined ? String(body.welcomeDmText).trim().slice(0, 600) : (cur.welcomeDmText ?? ""),
      };
      writeSiteConfig(next);
      return sendJson(res, 200, { siteConfig: next });
    }

    if (pathname === "/api/admin/seo/push-bing" && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const cfg = readSiteConfig();
      const base = `https://${cfg.domain || "wutongplay.top"}`;
      try {
        const result = await pushUrlsToIndexNow(getAllSitemapUrls(base), cfg);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err?.message || "IndexNow 推送失败" });
      }
    }

    if (pathname === "/api/admin/seo/push-baidu" && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const body = await readBody(req).catch(() => ({}));
      const cfg = readSiteConfig();
      const token = String(body.token || cfg.seoVerification?.baiduPushToken || "").trim();
      if (!token) return sendJson(res, 400, { error: "请先填写百度主动推送 Token" });
      const base = `https://${cfg.domain || "wutongplay.top"}`;
      const batch = getAllSitemapUrls(base).slice(0, 10);
      try {
        const r = await fetch(`http://data.zz.baidu.com/urls?site=${encodeURIComponent(base)}&token=${encodeURIComponent(token)}`, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: batch.join("\n"),
          signal: AbortSignal.timeout(10000),
        });
        const result = await r.json().catch(() => ({}));
        const rawMsg = String(result?.message || "");
        let message = rawMsg;
        if (!r.ok) {
          if (/over quota/i.test(rawMsg)) message = "今日百度推送配额已用完（新站每日 10 条，今日已推满），明天 0 点自动恢复";
          else if (/site error|token/i.test(rawMsg)) message = "站点域名或百度 Token 不匹配，请核对";
          else message = rawMsg || `百度返回 HTTP ${r.status}`;
        }
        return sendJson(res, 200, { ok: r.ok, status: r.status, result, pushedCount: batch.length, message });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err?.message || "百度推送失败" });
      }
    }

    if (pathname === "/api/admin/games" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      return sendJson(res, 200, { games: readGamesWithOverrides() });
    }

    if (pathname.startsWith("/api/admin/games/") && method === "PATCH") {
      if (!requireAdmin(req, res)) return;
      const slug = pathname.slice("/api/admin/games/".length);
      const body = await readBody(req);
      const cur = db.prepare("SELECT * FROM game_overrides WHERE game_slug = ?").get(slug) || {};
      db.prepare(
        `INSERT INTO game_overrides (game_slug, price_cny, price_usd, external_download_url, checkout_url, featured)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(game_slug) DO UPDATE SET
           price_cny = excluded.price_cny,
           price_usd = excluded.price_usd,
           external_download_url = excluded.external_download_url,
           checkout_url = excluded.checkout_url,
           featured = excluded.featured`
      ).run(
        slug,
        body.price_cny !== undefined ? Number(body.price_cny) : cur.price_cny ?? null,
        body.price_usd !== undefined ? Number(body.price_usd) : cur.price_usd ?? null,
        body.external_download_url !== undefined ? String(body.external_download_url).trim() : cur.external_download_url ?? "",
        body.checkout_url !== undefined ? String(body.checkout_url).trim() : cur.checkout_url ?? "",
        body.featured !== undefined ? (body.featured ? 1 : 0) : cur.featured ?? null
      );
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/economy" && method === "GET") {
      if (!requireAdmin(req, res)) return;
      const orders = db.prepare(
        `SELECT o.*, u.username, u.nickname FROM recharge_orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 50`
      ).all();
      const codes = db.prepare("SELECT * FROM redeem_codes ORDER BY created_at DESC LIMIT 50").all();
      return sendJson(res, 200, { orders, codes, afdian: getAfdianStatus(readSiteConfig()) });
    }

    if (pathname === "/api/admin/afdian/sync" && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const cfg = readSiteConfig();
      const list = await queryAfdianOrders({ page: 1, siteCfg: cfg });
      let fulfilledCount = 0;
      for (const o of list) {
        const r = fulfillOrderFromAfdian(o);
        if (r?.fulfilled) fulfilledCount += 1;
      }
      return sendJson(res, 200, { ok: true, scanned: list.length, fulfilledCount });
    }

    if (pathname === "/api/admin/redeem-codes" && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const body = await readBody(req);
      const code = String(body.code || `WT${crypto.randomBytes(3).toString("hex").toUpperCase()}`).trim().toUpperCase().slice(0, 24);
      const points_amount = Math.max(0, Math.round(Number(body.points_amount || 0)));
      const vip_days = Math.max(0, Math.round(Number(body.vip_days || 0)));
      const max_uses = Math.max(1, Math.round(Number(body.max_uses || 1)));
      db.prepare("INSERT INTO redeem_codes (code, points_amount, vip_days, max_uses) VALUES (?, ?, ?, ?)").run(
        code, points_amount, vip_days, max_uses
      );
      return sendJson(res, 201, { code });
    }

    const admOrderApprove = pathname.match(/^\/api\/admin\/orders\/(\d+)\/approve$/);
    if (admOrderApprove && method === "POST") {
      if (!requireAdmin(req, res)) return;
      const order = db.prepare("SELECT * FROM recharge_orders WHERE id = ?").get(Number(admOrderApprove[1]));
      if (!order) return sendJson(res, 404, { error: "订单不存在" });
      if (order.status === "paid") return sendJson(res, 409, { error: "该订单已确认充值" });
      db.prepare("UPDATE recharge_orders SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = ?").run(order.id);
      if (order.vip_days > 0) grantVipDays(order.user_id, order.vip_days);
      if (order.points_amount > 0) addPointsCapped(order.user_id, order.points_amount);
      pushNotification({ userId: order.user_id, type: "order", title: `充值到账：${order.title}`, body: "站长已确认到账", link: "/store" });
      return sendJson(res, 200, { ok: true });
    }

    // 8. Unity WebGL Proxy
    if (pathname.startsWith("/webgl/")) {
      const parts = pathname.slice("/webgl/".length).split("/");
      const slug = parts.shift();
      const rel = parts.join("/") || "index.html";
      const bundledDir = path.join(PUBLIC_DIR, "webgl", slug);
      let base = null;
      if (fs.existsSync(path.join(bundledDir, "index.html"))) {
        base = bundledDir;
      } else {
        const game = readGamesWithOverrides().find((g) => g.slug === slug && g.local_webgl_dir);
        if (game) {
          base = path.isAbsolute(game.local_webgl_dir)
            ? path.resolve(game.local_webgl_dir)
            : path.resolve(ROOT, game.local_webgl_dir);
        }
      }
      if (!base) { res.writeHead(404); return res.end("WebGL build not found"); }
      const target = path.resolve(base, rel);
      if (!target.startsWith(base) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404);
        return res.end("File not found");
      }
      return serveFile(res, target, method);
    }

    // 9. Static Assets
    const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
    const staticFile = path.join(PUBLIC_DIR, safeRel);
    if (pathname !== "/" && fs.existsSync(staticFile) && fs.statSync(staticFile).isFile()) {
      return serveFile(res, staticFile, method, req);
    }

    // 10. HTML Fallback
    const html = renderIndexWithMeta(pathname);
    const htmlHeaders = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" };
    if (String(req.headers["accept-encoding"] || "").includes("gzip")) {
      const gzHtml = zlib.gzipSync(html, { level: 6 });
      res.writeHead(200, { ...htmlHeaders, "Content-Encoding": "gzip", Vary: "Accept-Encoding", "Content-Length": gzHtml.length });
      if (method === "HEAD") return res.end();
      res.end(gzHtml);
      return;
    }
    res.writeHead(200, htmlHeaders);
    if (method === "HEAD") return res.end();
    res.end(html);
  } catch (err) {
    console.error(err);
    const code = Number(err?.statusCode) || 500;
    const msg = err?.statusCode ? err.message : (err?.message?.startsWith("云存储") ? err.message : "服务器内部错误");
    sendJson(res, code, { error: msg });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Wutong GamePortalSite running at http://${HOST}:${PORT} (storage: ${getCloudStatus().mode})`);
});

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, async () => {
    if (isCloudEnabled()) {
      await syncDatabaseToCloud(db, DB_PATH).catch(() => {});
    }
    process.exit(0);
  });
}
