import {
  BUILTIN_GAMES,
  mountNightfall,
  mountEmberSurvivor,
  mountTidelanternDuel,
  mountCipherBreaker,
  sfx,
} from "./games/arcade.js";
import { renderAdminPage } from "./admin.js";
import { renderRichContent, mountStickerPopover, insertAtCursor, formatPreviewText, hydrateVrcCards } from "./stickers.js";
import { svgIcon, stripEmoji } from "./icons.js";
import { renderChatCenter } from "./chat.js";
import { openGiftShopModal, renderStoreHub, renderLiveHub } from "./economy.js";
import { renderDiscoverPage } from "./social_match.js";
import { renderXiangqiPage, renderXiangqiHomeCard } from "./xiangqi.js";
import { renderEventsPage } from "./events.js";
import {
  openQuickAuthModal,
  mountGuestRewardBar,
  renderCheckinStreakCard,
  bindCheckinStreakEvents,
  renderDailyPollCard,
  bindDailyPollEvents,
  renderCommunityPulseBar,
  bindPulseBarEvents,
  renderNewcomerWelcomeCard,
  bindNewcomerWelcomeEvents,
  mountPwaInstallBanner,
} from "./retention.js";
import { getLang, LANG_OPTIONS, renderLangSwitcherHtml, bindLangSwitcher, initI18n } from "./i18n.js";

const state = {
  siteConfig: {},
  user: null,
  checkedInToday: false,
  stats: {},
  boards: [],
  announcements: [],
  recentFootprints: [],
  vrcWorlds: [],
  topScores: [],
  chibiRoles: [],
  badgesCatalog: [],
  framesCatalog: [],
  themesCatalog: [],
  titlesCatalog: [],
  giftCatalog: [],
  pointsCap: 5000,
  isVip: false,
  ownedGames: [],
  unreadNotifications: 0,
  unreadMessages: 0,
  pendingFriendRequests: 0,
  followCounts: { followers_count: 0, following_count: 0 },
  presence: { onlineTotal: 1, onlineMembersCount: 0, onlineMembers: [] },
  vrcMembers: [],
  communityGames: [],
  miniRankings: { points: [], playtime: [], charm: [] },
  games: [],
};

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
  return data;
}

function toast(msg) {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function navigate(path) {
  if (window.__wtPlayTimer) {
    clearInterval(window.__wtPlayTimer);
    window.__wtPlayTimer = null;
  }
  if (window.__wtChatPoll) {
    clearInterval(window.__wtChatPoll);
    window.__wtChatPoll = null;
  }
  if ((window.location.pathname + window.location.search) !== path) history.pushState({}, "", path);
  renderRoute();

  if (typeof EventSource !== "undefined" && !window.__wtSse) {
    try {
      const es = new EventSource(`/api/events/stream?cid=${encodeURIComponent(localStorage.getItem("wt_cid") || "")}`);
      window.__wtSse = es;
      es.addEventListener("new_post", (ev) => {
        try {
          const post = JSON.parse(ev.data);
          window.dispatchEvent(new CustomEvent("wt:new_post", { detail: post }));
        } catch {}
      });
    } catch {}
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function formatPlaytime(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s < 60) return `${s}秒`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}分钟`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}小时 ${rm}分` : `${h}小时`;
}

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function avatarHtml(u, size = 38) {
  const frameClass = `frame-${u?.avatar_frame || "starlight"}`;
  const src = u?.avatar_url || "/assets/kawaii/roles/role_1.png";
  return `<span class="avatar-img-wrap ${frameClass}" style="width:${size}px;height:${size}px;"><img src="${esc(src)}" alt="avatar" /></span>`;
}

function openLightbox(url) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-backdrop" id="lb-bg"><img src="${esc(url)}" style="max-width:92vw;max-height:88vh;border-radius:10px;box-shadow:0 20px 50px rgba(0,0,0,0.6);" /></div>`;
  document.getElementById("lb-bg").onclick = () => (root.innerHTML = "");
}

function openPanoramaModal(title, panoUrl) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-backdrop" id="pano-bg">
      <div class="modal-box" style="max-width:900px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="margin:0;display:flex;align-items:center;gap:6px;">${svgIcon("globe", 18)} 360° 全景沉浸预览 · ${esc(title)}（鼠标左右拖拽旋转视角）</h3>
          <button class="btn btn-sm btn-outline" id="pano-close">${svgIcon("close", 14)} 关闭</button>
        </div>
        <div class="pano-viewer" id="pano-box" style="background-image:url('${esc(panoUrl)}');background-position:0px 50%;"></div>
      </div>
    </div>
  `;
  document.getElementById("pano-close").onclick = () => (root.innerHTML = "");
  const box = document.getElementById("pano-box");
  let dragging = false, startX = 0, posX = 0;
  box.onmousedown = (e) => { dragging = true; startX = e.clientX; };
  window.onmouseup = () => { dragging = false; };
  window.onmousemove = (e) => {
    if (!dragging) return;
    posX += e.clientX - startX;
    startX = e.clientX;
    box.style.backgroundPosition = `${posX}px 50%`;
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUrl(file, { maxWidth = 1920, maxHeight = 1920, quality = 0.86 } = {}) {
  if (file.type === "image/gif" && file.size <= 5 * 1024 * 1024) {
    return readFileAsDataUrl(file);
  }
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("图片解码失败"));
      el.src = objUrl;
    });
    let { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return readFileAsDataUrl(file);
    const ratio = Math.min(1, maxWidth / w, maxHeight / h);
    const tw = Math.max(1, Math.round(w * ratio));
    const th = Math.max(1, Math.round(h * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, tw, th);
    let out = canvas.toDataURL("image/webp", quality);
    if (!out.startsWith("data:image/webp")) {
      out = canvas.toDataURL("image/jpeg", quality);
    }
    return out;
  } catch {
    return readFileAsDataUrl(file);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

async function uploadImageFile(file, opts = {}) {
  const dataUrl = await compressImageToDataUrl(file, opts);
  const res = await api("/api/upload/image", {
    method: "POST",
    body: JSON.stringify({ dataUrl, filename: file.name }),
  });
  return res.url;
}

async function uploadVideoFile(file) {
  if (file.size > 15 * 1024 * 1024) throw new Error("视频大小不能超过 15MB");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api("/api/upload/video", {
          method: "POST",
          body: JSON.stringify({ dataUrl: reader.result, filename: file.name }),
        });
        resolve(res.url);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("读取视频失败"));
    reader.readAsDataURL(file);
  });
}

function openVideoInsertModal(textarea) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-backdrop" id="vid-bg">
      <div class="modal-box" style="max-width:500px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;display:flex;align-items:center;gap:6px;">${svgIcon("video", 17)} 插入视频</h3>
          <button class="btn btn-sm btn-outline" id="vid-close">${svgIcon("close", 14)}</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <label style="font-size:13px;">方式一：粘贴 B站链接 / BV号 / YouTube / MP4 链接
            <input class="input-field" id="vid-url-in" placeholder="如 https://www.bilibili.com/video/BV1xx411c7mD 或 BV1xx..." style="margin-top:4px;" />
          </label>
          <button class="btn btn-sm btn-primary" id="vid-url-btn" style="align-self:flex-start;">插入链接视频</button>
          <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;" />
          <label style="font-size:13px;">方式二：上传本地视频 (MP4 / WEBM，15MB 以内)
            <input type="file" id="vid-file-in" accept="video/mp4,video/webm,video/ogg" style="margin-top:6px;display:block;" />
          </label>
        </div>
      </div>
    </div>
  `;
  document.getElementById("vid-close").onclick = () => (root.innerHTML = "");
  document.getElementById("vid-url-btn").onclick = () => {
    const raw = document.getElementById("vid-url-in").value.trim();
    if (!raw) return;
    const bv = raw.match(/BV[0-9A-Za-z]+/i);
    const yt = raw.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([0-9A-Za-z_-]{6,20})/i);
    let tag = `[video:${raw}]`;
    if (bv) tag = `[bili:${bv[0]}]`;
    else if (yt) tag = `[yt:${yt[1]}]`;
    insertAtCursor(textarea, `\n${tag}\n`);
    root.innerHTML = "";
  };
  document.getElementById("vid-file-in").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      toast("正在上传视频，请稍候...");
      const url = await uploadVideoFile(f);
      insertAtCursor(textarea, `\n[video:${url}]\n`);
      root.innerHTML = "";
      toast("视频已插入正文！");
    } catch (err) { toast(err.message); }
  };
}

function renderHeader() {
  const p = window.location.pathname;
  const navLeft = [
    { path: "/", label: "社区主页" },
    { path: "/footprints", label: "印迹广场" },
    { path: "/discover", label: "偶遇划卡" },
    { path: "/xiangqi", label: "象棋" },
    { path: "/forum", label: "论坛板块" },
    { path: "/events", label: "聚会活动" },
    { path: "/rankings", label: "排行榜" },
  ];
  const navRight = [
    { path: "/vrc", label: "VRC 地图" },
    { path: "/live", label: "视频直播" },
    { path: "/arcade", label: "3D与小游戏" },
    { path: "/store", label: "点数与邀请" },
  ];
  if (state.user && state.user.role === "admin") {
    navRight.push({ path: "/admin", label: `${svgIcon("shield", 14)} 后台` });
  }

  document.getElementById("site-header").innerHTML = `
    <div class="container nav-inner">
      <div class="nav-group">
        <a href="/" data-nav class="brand-emblem">
          <span class="brand-title">${esc(state.siteConfig.siteName || "梧桐VRC")}</span>
          <span class="brand-sub">VRC · 同好社区</span>
        </a>
        ${navLeft.map((n) => `<a href="${n.path}" data-nav class="nav-link desktop-only-nav ${p === n.path ? "active" : ""}">${n.label}</a>`).join("")}
      </div>
      <div class="nav-group">
        <div class="notif-wrap">
          <button type="button" class="online-pill" id="btn-online-pill" title="点击查看当前在线社员" style="cursor:pointer;"><span class="online-dot"></span><span class="online-label-text">实时在线 </span><span class="online-count-num">${state.presence?.onlineTotal || 1}</span><span class="online-label-text"> 人</span></button>
          <div class="notif-popover" id="online-popover" style="display:none;width:300px;"></div>
        </div>
        ${navRight.map((n) => `<a href="${n.path}" data-nav class="nav-link desktop-only-nav ${p.startsWith(n.path) ? "active" : ""}">${n.label}</a>`).join("")}
        ${renderLangSwitcherHtml()}
        ${
          state.user
            ? `<div class="notif-wrap">
                 <button type="button" class="notif-bell-btn" id="btn-notif-bell" title="消息与动态提醒">
                   ${svgIcon("bell", 16)}
                   ${(state.unreadNotifications + state.unreadMessages + state.pendingFriendRequests) > 0 ? `<span class="notif-badge" id="notif-bell-badge">${state.unreadNotifications + state.unreadMessages + state.pendingFriendRequests}</span>` : `<span class="notif-badge" id="notif-bell-badge" style="display:none;">0</span>`}
                 </button>
                 <div class="notif-popover" id="notif-popover" style="display:none;"></div>
               </div>
               <a href="/messages" data-nav class="nav-link desktop-only-nav ${p.startsWith("/messages") ? "active" : ""}">${svgIcon("mail", 14)} 消息${(state.unreadMessages + state.pendingFriendRequests) > 0 ? ` <span class="unread-dot">${state.unreadMessages + state.pendingFriendRequests}</span>` : ""}</a>
               <a href="/profile" data-nav class="nav-link desktop-only-nav ${p === "/profile" ? "active" : ""}" style="display:inline-flex;align-items:center;gap:6px;">${avatarHtml(state.user, 24)} ${esc(state.user.nickname)}</a>`
            : `<a href="/login" data-nav class="nav-link desktop-only-nav ${p === "/login" ? "active" : ""}">登录</a><a href="/register" data-nav class="btn btn-sm btn-primary desktop-only-nav">加入社团</a>`
        }
        <button type="button" class="mobile-menu-btn" id="btn-mobile-menu" aria-label="展开导航菜单">☰</button>
      </div>
    </div>
    <div class="mobile-nav-drawer" id="mobile-nav-drawer" style="display:none;">
      <div class="container">
        <div class="mobile-drawer-grid">
          <a href="/forum" data-nav class="mobile-drawer-link ${p.startsWith("/forum") ? "active" : ""}">💬 论坛板块</a>
          <a href="/events" data-nav class="mobile-drawer-link ${p.startsWith("/events") ? "active" : ""}">🎉 聚会活动</a>
          <a href="/xiangqi" data-nav class="mobile-drawer-link ${p.startsWith("/xiangqi") ? "active" : ""}">♟️ 象棋对弈</a>
          <a href="/rankings" data-nav class="mobile-drawer-link ${p.startsWith("/rankings") ? "active" : ""}">🏆 排行榜</a>
          <a href="/games" data-nav class="mobile-drawer-link ${p.startsWith("/games") || p.startsWith("/user-game") ? "active" : ""}">🎮 全部作品</a>
          <a href="/vrc" data-nav class="mobile-drawer-link ${p.startsWith("/vrc") ? "active" : ""}">🌐 VRC 地图</a>
          <a href="/live" data-nav class="mobile-drawer-link ${p.startsWith("/live") ? "active" : ""}">📺 视频直播</a>
          <a href="/arcade" data-nav class="mobile-drawer-link ${p.startsWith("/arcade") || p.startsWith("/3d") ? "active" : ""}">🕹️ 3D与小游戏</a>
          <a href="/store" data-nav class="mobile-drawer-link ${p.startsWith("/store") ? "active" : ""}">✨ 点数与邀请</a>
          ${state.user && state.user.role === "admin" ? `<a href="/admin" data-nav class="mobile-drawer-link ${p.startsWith("/admin") ? "active" : ""}">🛡️ 站长后台</a>` : ""}
          ${!state.user ? `<a href="/login" data-nav class="mobile-drawer-link">🔑 登录</a><a href="/register" data-nav class="mobile-drawer-link" style="background:var(--accent-soft);color:var(--accent);font-weight:700;">🌸 加入社团</a>` : ""}
        </div>
        <div class="mobile-lang-row" data-no-i18n>
          ${LANG_OPTIONS.map((o) => `<button type="button" class="mobile-lang-btn ${getLang() === o.code ? "active" : ""}" data-set-lang="${o.code}">${o.label}</button>`).join("")}
        </div>
      </div>
    </div>
  `;
  bindLangSwitcher(document.getElementById("site-header"));

  const mbn = document.getElementById("mobile-bottom-nav");
  if (mbn) {
    const msgBadge = (state.unreadMessages || 0) + (state.pendingFriendRequests || 0);
    mbn.innerHTML = `
      <a href="/" data-nav class="mbn-item ${p === "/" ? "active" : ""}">${svgIcon("home", 19)}<span>主页</span></a>
      <a href="/footprints" data-nav class="mbn-item ${p.startsWith("/footprints") ? "active" : ""}">${svgIcon("sparkles", 19)}<span>印迹</span></a>
      <a href="/discover" data-nav class="mbn-item ${p.startsWith("/discover") ? "active" : ""}">${svgIcon("heart", 19)}<span>偶遇</span></a>
      <a href="/messages" data-nav class="mbn-item ${p.startsWith("/messages") ? "active" : ""}">
        ${svgIcon("mail", 19)}
        ${msgBadge > 0 ? `<span class="mbn-badge">${msgBadge > 99 ? "99+" : msgBadge}</span>` : ""}
        <span>消息</span>
      </a>
      <a href="${state.user ? "/profile" : "/login"}" data-nav class="mbn-item ${p === "/profile" || p === "/login" ? "active" : ""}">${svgIcon("user", 19)}<span>${state.user ? "我的" : "登录"}</span></a>
    `;
  }

  const mMenuBtn = document.getElementById("btn-mobile-menu");
  const mDrawer = document.getElementById("mobile-nav-drawer");
  if (mMenuBtn && mDrawer) {
    mMenuBtn.onclick = (e) => {
      e.stopPropagation();
      const open = mDrawer.style.display === "block";
      mDrawer.style.display = open ? "none" : "block";
      mMenuBtn.textContent = open ? "☰" : "✕";
    };
    mDrawer.querySelectorAll("[data-nav]").forEach((a) => {
      a.addEventListener("click", () => {
        mDrawer.style.display = "none";
        mMenuBtn.textContent = "☰";
      });
    });
  }

  const onlineBtn = document.getElementById("btn-online-pill");
  const onlinePop = document.getElementById("online-popover");
  if (onlineBtn && onlinePop) {
    const renderOnlinePopover = () => {
      const pr = state.presence || { onlineTotal: 1, onlineMembersCount: 0, onlineMembers: [] };
      const members = pr.onlineMembers || [];
      const guests = Math.max(0, (pr.onlineTotal || 1) - members.length);
      onlinePop.innerHTML = `
        <div class="notif-pop-head">
          <strong style="font-size:13px;">当前在线 ${pr.onlineTotal || 1} 人</strong>
          <span style="font-size:11.5px;color:var(--ink-muted);">社员 ${members.length} · 访客 ${guests}</span>
        </div>
        <div class="notif-pop-list">
          ${members.length ? members.map((m) => `
            <div class="notif-item" data-online-user="${esc(m.username)}">
              ${avatarHtml(m, 30)}
              <div style="min-width:0;flex:1;">
                <div style="font-size:12.5px;font-weight:700;color:var(--ink);">${esc(m.nickname)}</div>
                <div style="font-size:11px;color:var(--ink-muted);">@${esc(m.username)}${m.vrc_name ? ` · VRC: ${esc(m.vrc_name)}` : ""}</div>
              </div>
              ${state.user && state.user.username !== m.username ? `<a href="/messages/${esc(m.username)}" data-nav class="btn btn-sm btn-outline" style="padding:2px 7px;font-size:11px;flex-shrink:0;" onclick="event.stopPropagation()">私信</a>` : ""}
              <button type="button" class="btn btn-sm btn-outline" data-user-card="${esc(m.username)}" style="padding:2px 7px;font-size:11px;flex-shrink:0;">名片</button>
            </div>
          `).join("") : `<div style="padding:16px;text-align:center;font-size:12.5px;color:var(--ink-muted);">当前仅有访客在线，登录后可显示在这里~</div>`}
        </div>
      `;
      onlinePop.querySelectorAll("[data-online-user]").forEach((el) => {
        el.onclick = () => {
          onlinePop.style.display = "none";
          navigate(`/user/${el.dataset.onlineUser}`);
        };
      });
    };
    onlineBtn.onclick = async (e) => {
      e.stopPropagation();
      const notifPop = document.getElementById("notif-popover");
      if (notifPop) notifPop.style.display = "none";
      const open = onlinePop.style.display === "block";
      onlinePop.style.display = open ? "none" : "block";
      if (!open) {
        renderOnlinePopover();
        try {
          const p = await api("/api/presence/ping", { method: "POST", body: JSON.stringify({ cid: localStorage.getItem("wt_cid") || "" }) });
          state.presence = p;
          document.querySelectorAll(".online-count-num").forEach((el) => (el.textContent = String(p.onlineTotal || 1)));
          renderOnlinePopover();
        } catch {}
      }
    };
  }
  if (!window.__wtOnlineOutsideBound) {
    window.__wtOnlineOutsideBound = true;
    document.addEventListener("click", (ev) => {
      const oPop = document.getElementById("online-popover");
      const oBtn = document.getElementById("btn-online-pill");
      if (oPop && oPop.style.display === "block" && !oPop.contains(ev.target) && !oBtn?.contains(ev.target)) {
        oPop.style.display = "none";
      }
    });
  }

  if (state.user) {
    const bellBtn = document.getElementById("btn-notif-bell");
    const popEl = document.getElementById("notif-popover");
    let popFilter = "all";
    const loadNotifPopover = async () => {
      popEl.innerHTML = `<div style="padding:16px;text-align:center;font-size:12.5px;color:var(--ink-muted);">加载提醒中...</div>`;
      try {
        const res = await api("/api/notifications");
        state.unreadNotifications = res.unreadCount || 0;
        state.unreadMessages = res.unreadMessages || 0;
        state.pendingFriendRequests = res.pendingFriendRequests || 0;
        const badge = document.getElementById("notif-bell-badge");
        const tot = state.unreadNotifications + state.unreadMessages + state.pendingFriendRequests;
        if (badge) {
          badge.textContent = String(tot);
          badge.style.display = tot > 0 ? "inline-block" : "none";
        }
        const items = popFilter === "unread" ? (res.notifications || []).filter((n) => !n.is_read) : (res.notifications || []);
        popEl.innerHTML = `
          <div class="notif-pop-head">
            <div style="display:flex;gap:6px;align-items:center;">
              <strong style="font-size:13px;">消息提醒</strong>
              <button type="button" class="tab-pill ${popFilter === "all" ? "active" : ""}" data-nfilter="all" style="padding:2px 8px;font-size:11px;">全部</button>
              <button type="button" class="tab-pill ${popFilter === "unread" ? "active" : ""}" data-nfilter="unread" style="padding:2px 8px;font-size:11px;">未读 (${res.unreadCount || 0})</button>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="btn btn-sm btn-outline" id="btn-notif-read-all" style="padding:2px 7px;font-size:11px;">全部已读</button>
              <a href="/messages" data-nav style="font-size:11.5px;color:var(--accent);font-weight:700;">私信箱</a>
            </div>
          </div>
          <div class="notif-pop-list">
            ${items.length ? items.map((n) => `
              <div class="notif-item ${n.is_read ? "" : "unread"}" data-nid="${n.id}" data-nlink="${esc(n.link || "/")}">
                ${n.actor_avatar ? avatarHtml({ avatar_url: n.actor_avatar, avatar_frame: n.actor_frame }, 30) : `<div style="width:30px;height:30px;border-radius:50%;background:var(--blush);color:var(--accent);display:flex;align-items:center;justify-content:center;flex-shrink:0;">${svgIcon("bell", 14)}</div>`}
                <div style="min-width:0;flex:1;">
                  <div style="font-size:12.5px;font-weight:${n.is_read ? "500" : "700"};color:var(--ink);">${esc(n.title)}</div>
                  ${n.body ? `<div style="font-size:11.5px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(n.body)}</div>` : ""}
                  <div style="font-size:11px;color:var(--ink-muted);margin-top:2px;">${esc((n.created_at || "").slice(0, 16))}</div>
                </div>
              </div>
            `).join("") : `<div style="padding:22px;text-align:center;font-size:12.5px;color:var(--ink-muted);">暂无${popFilter === "unread" ? "未读" : ""}消息提醒</div>`}
          </div>
        `;
        popEl.querySelectorAll("[data-nfilter]").forEach((b) => {
          b.onclick = (ev) => { ev.stopPropagation(); popFilter = b.dataset.nfilter; loadNotifPopover(); };
        });
        document.getElementById("btn-notif-read-all").onclick = async (ev) => {
          ev.stopPropagation();
          await api("/api/notifications/read", { method: "POST", body: JSON.stringify({ all: true }) });
          loadNotifPopover();
        };
        popEl.querySelectorAll("[data-nid]").forEach((el) => {
          el.onclick = async () => {
            await api("/api/notifications/read", { method: "POST", body: JSON.stringify({ id: Number(el.dataset.nid) }) }).catch(() => {});
            popEl.style.display = "none";
            navigate(el.dataset.nlink || "/");
          };
        });
      } catch {
        popEl.innerHTML = `<div style="padding:16px;text-align:center;font-size:12.5px;color:var(--ink-muted);">加载失败</div>`;
      }
    };
    bellBtn.onclick = (e) => {
      e.stopPropagation();
      const open = popEl.style.display === "block";
      popEl.style.display = open ? "none" : "block";
      if (!open) loadNotifPopover();
    };
    if (!window.__wtNotifOutsideBound) {
      window.__wtNotifOutsideBound = true;
      document.addEventListener("click", (ev) => {
        const pEl = document.getElementById("notif-popover");
        const bEl = document.getElementById("btn-notif-bell");
        if (pEl && pEl.style.display === "block" && !pEl.contains(ev.target) && !bEl?.contains(ev.target)) {
          pEl.style.display = "none";
        }
      });
    }
  }
}

function renderFooter() {
  const cfg = state.siteConfig;
  document.getElementById("site-footer").innerHTML = `
    <div class="container">
      <div>${esc(cfg.tagline || "VRC 跑图与改模 · 同好论坛 · 印迹动态 · 自研 3D/2D 作品分享")}</div>
      <div class="footer-links">
        <a href="/api/download-apk">安卓客户端 (.apk)</a>
        <span>|</span>
        <a href="/store" data-nav>支持创作与作品合集</a>
        <span>|</span>
        <a href="/legal/terms" data-nav>服务条款</a>
        <span>|</span>
        <a href="/legal/privacy" data-nav>隐私政策</a>
        <span>|</span>
        <a href="/legal/refund" data-nav>退款政策</a>
        <span>|</span>
        <a href="/support" data-nav>联系我们 (${esc(cfg.supportEmail || "support@wutongplay.top")})</a>
      </div>
      <div>${esc(cfg.studioName || "梧桐独立游戏工作室")} · ${esc(cfg.domain || "wutongplay.top")}</div>
    </div>
  `;
}

function openUploadGameModal(onCreated) {
  const root = document.getElementById("modal-root");
  let coverUrl = "";
  let uploadedPlayUrl = "";
  let uploadedDlUrl = "";
  let isHtmlSandbox = 0;
  let fileSizeMb = 0;
  let selectedDim = "2D";
  let buildMode = "upload";
  let pricingMode = "free";
  let payQrUrl = "";
  const dims = ["2D", "3D", "网页小游戏", "VRC 世界", "视觉小说"];
  const quickTags = ["像素", "解谜", "肉鸽", "剧情", "动作", "恐怖", "休闲", "实验"];

  root.innerHTML = `
    <div class="modal-backdrop" id="ug-bg">
      <div class="modal-box gc-up-modal">
        <div class="gc-up-header">
          <div>
            <div class="gc-up-kicker">BOOOM STUDIO · 作品投稿</div>
            <h3 class="gc-up-title">发布你的自研游戏</h3>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="gc-up-reward">+25 社员积分</span>
            <button type="button" class="gc-up-close" id="ug-close" title="关闭">${svgIcon("close", 15)}</button>
          </div>
        </div>
        <form id="ug-form" style="display:flex;flex-direction:column;flex:1;min-height:0;">
          <div class="gc-up-body">
            <div class="gc-up-form-pane">
              <div class="gc-up-sec">
                <div class="gc-up-sec-head">
                  <span><span class="gc-up-num">01 /</span> <span class="gc-up-sec-title">作品档案</span></span>
                  <span class="gc-up-counter" id="ug-title-cnt">0 / 40</span>
                </div>
                <input class="input-field" name="title" id="ug-title-in" minlength="2" maxlength="40" placeholder="作品标题（如：时钟塔的回响）" required />
                <div class="gc-seg-group" id="ug-dim-group">
                  ${dims.map((d, i) => `<button type="button" class="gc-seg-btn ${i === 0 ? "active" : ""}" data-dim="${esc(d)}">${esc(d)}</button>`).join("")}
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px;">
                  <span style="font-size:12px;color:var(--ink-muted);">玩法简介</span>
                  <span class="gc-up-counter" id="ug-sum-cnt">0 / 400</span>
                </div>
                <textarea class="input-field" name="summary" id="ug-sum-in" rows="3" minlength="4" maxlength="400" placeholder="用 1-3 句话介绍核心玩法、操作方式或创作灵感..." required></textarea>
                <div class="gc-tag-chips" id="ug-tag-chips">
                  ${quickTags.map((t) => `<button type="button" class="gc-tag-chip" data-tag="${esc(t)}"># ${esc(t)}</button>`).join("")}
                </div>
                <input class="input-field" name="tags" id="ug-tags-in" maxlength="80" placeholder="自定义标签（可选，逗号分隔，如：像素,解谜）" />
              </div>

              <div class="gc-up-sec">
                <div class="gc-up-sec-head">
                  <span><span class="gc-up-num">02 /</span> <span class="gc-up-sec-title">封面视觉 (16:9)</span></span>
                  <span class="gc-up-counter">支持拖拽或点击上传</span>
                </div>
                <div class="gc-cover-dropzone" id="ug-cover-drop">
                  <div id="ug-cover-empty" style="padding:18px;">
                    <div style="font-size:13.5px;font-weight:700;color:var(--ink);margin-bottom:4px;">${svgIcon("image", 16)} 点击或拖拽 16:9 封面图到此处</div>
                    <div style="font-size:11.5px;color:var(--ink-muted);">建议 960×540 以上 · 自动压缩上传（不传将使用默认立绘）</div>
                  </div>
                  <img id="ug-cover-prev" style="display:none;" alt="封面预览" />
                  <div class="gc-cover-actions" id="ug-cover-actions" style="display:none;">
                    <button type="button" class="btn btn-sm btn-outline" id="ug-cover-replace" style="background:#FFF;">更换封面</button>
                    <button type="button" class="btn btn-sm btn-outline" id="ug-cover-clear" style="background:#FFF;color:var(--danger);">清除</button>
                  </div>
                  <input type="file" id="ug-cover-file" accept="image/*" style="display:none;" />
                </div>
              </div>

              <div class="gc-up-sec">
                <div class="gc-up-sec-head">
                  <span><span class="gc-up-num">03 /</span> <span class="gc-up-sec-title">构建与分发</span></span>
                  <span class="gc-up-counter">至少提供一种试玩或下载源</span>
                </div>
                <div class="gc-mode-tabs">
                  <button type="button" class="gc-mode-tab active" data-bmode="upload">上传本地构建包 (≤ 15MB)</button>
                  <button type="button" class="gc-mode-tab" data-bmode="links">填写外部试玩 / 下载链接</button>
                </div>
                <div id="ug-mode-upload">
                  <div class="gc-pkg-grid">
                    <div class="gc-pkg-card" id="ug-html-drop">
                      <div style="font-size:12.5px;font-weight:700;color:var(--ink);">${svgIcon("code", 14)} HTML5 单文件</div>
                      <div style="font-size:11.5px;color:var(--ink-muted);">上传 .html / .htm，支持站内沙盒直接试玩</div>
                      <input type="file" id="ug-html-file" accept=".html,.htm" style="display:none;" />
                    </div>
                    <div class="gc-pkg-card" id="ug-pkg-drop">
                      <div style="font-size:12.5px;font-weight:700;color:var(--ink);">${svgIcon("download", 14)} 离线包 / APK</div>
                      <div style="font-size:11.5px;color:var(--ink-muted);">上传 .zip / .apk / .7z / .rar 供社员下载</div>
                      <input type="file" id="ug-pkg-file" accept=".zip,.apk,.7z,.rar" style="display:none;" />
                    </div>
                  </div>
                  <div id="ug-file-status" style="display:none;margin-top:8px;padding:8px 12px;border-radius:8px;background:var(--mint-soft);border:1px solid var(--mint);font-size:12px;color:#1D6E55;justify-content:space-between;align-items:center;gap:8px;">
                    <span id="ug-file-status-text"></span>
                    <button type="button" class="btn btn-sm btn-outline" id="ug-file-clear" style="padding:2px 8px;font-size:11px;">移除</button>
                  </div>
                </div>
                <div id="ug-mode-links" style="display:none;flex-direction:column;gap:8px;">
                  <input class="input-field" name="play_url" id="ug-play-url" placeholder="在线试玩链接（可选，如 https://...）" />
                  <input class="input-field" name="download_url" id="ug-dl-url" placeholder="网盘 / GitHub / itch.io 下载链接（可选）" />
                </div>
              </div>

              <div class="gc-up-sec">
                <div class="gc-up-sec-head">
                  <span><span class="gc-up-num">04 /</span> <span class="gc-up-sec-title">定价与收款（可选）</span></span>
                  <span class="gc-up-counter">款项直达创作者本人，站点不抽成</span>
                </div>
                <div class="gc-mode-tabs">
                  <button type="button" class="gc-mode-tab active" data-pmode="free">免费分享 / 随心赞助</button>
                  <button type="button" class="gc-mode-tab" data-pmode="paid">自定义标价 (¥)</button>
                </div>
                <div id="ug-paid-row" style="display:none;align-items:center;gap:8px;flex-wrap:wrap;">
                  <input type="number" step="0.01" min="0" max="9999" id="ug-price-in" class="input-field" placeholder="价格如 6 或 12.9" style="max-width:140px;" />
                  <div class="gc-tag-chips">
                    ${[3, 6, 12, 18, 30].map((p) => `<button type="button" class="gc-tag-chip" data-qprice="${p}">¥${p}</button>`).join("")}
                  </div>
                </div>
                <input class="input-field" id="ug-pay-url" placeholder="收款 / 购买 / 赞助链接（可选，如爱发电、面包多、itch.io）" />
                <div class="gc-qr-row">
                  <div class="gc-qr-box" id="ug-qr-drop">
                    <span id="ug-qr-empty">点击或拖入<br/>收款二维码</span>
                    <img id="ug-qr-prev" style="display:none;" alt="收款二维码" />
                    <input type="file" id="ug-qr-file" accept="image/*" style="display:none;" />
                  </div>
                  <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">
                    <div style="font-size:12px;color:var(--ink-soft);">支持微信 / 支付宝收款码或赞赏码（免费作品也可留赞助码，标价作品需填链接或二维码）</div>
                    <div>
                      <button type="button" class="btn btn-sm btn-outline" id="ug-qr-clear" style="display:none;padding:2px 8px;font-size:11px;color:var(--danger);">移除二维码</button>
                    </div>
                  </div>
                </div>
                <input class="input-field" id="ug-pay-note" maxlength="120" placeholder="收款/交付说明（可选，如：付款后私信作者发提取码 / 感谢投喂~）" />
              </div>
            </div>

            <div class="gc-up-preview-pane">
              <div class="gc-preview-sticky">
                <div class="gc-up-kicker" style="color:var(--ink-soft);">LIVE PREVIEW · 首页与游戏库实时卡片</div>
                <div id="ug-live-card"></div>
                <div class="gc-checklist" id="ug-checklist">
                  <div class="gc-check-row" id="ug-chk-title"><span class="gc-check-dot">✓</span><span>作品名称（≥ 2 字）</span></div>
                  <div class="gc-check-row" id="ug-chk-sum"><span class="gc-check-dot">✓</span><span>玩法简介（≥ 4 字）</span></div>
                  <div class="gc-check-row" id="ug-chk-cover"><span class="gc-check-dot">✓</span><span>16:9 封面视觉（可选）</span></div>
                  <div class="gc-check-row" id="ug-chk-src"><span class="gc-check-dot">✓</span><span>试玩或下载源（至少一项）</span></div>
                </div>
              </div>
            </div>
          </div>

          <div class="gc-up-footer">
            <span id="ug-footer-hint" style="font-size:12px;color:var(--ink-muted);">请完善作品信息与分发源</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-sm btn-outline" id="ug-cancel">取消</button>
              <button type="submit" class="gc-submit-btn" id="ug-submit-btn">发布作品 (+25点)</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;

  const closeModal = () => {
    document.removeEventListener("keydown", onEsc);
    root.innerHTML = "";
  };
  const onEsc = (ev) => { if (ev.key === "Escape") closeModal(); };
  document.addEventListener("keydown", onEsc);
  document.getElementById("ug-close").onclick = closeModal;
  document.getElementById("ug-cancel").onclick = closeModal;
  document.getElementById("ug-bg").onclick = (e) => { if (e.target.id === "ug-bg") closeModal(); };

  const titleIn = document.getElementById("ug-title-in");
  const sumIn = document.getElementById("ug-sum-in");
  const tagsIn = document.getElementById("ug-tags-in");
  const playIn = document.getElementById("ug-play-url");
  const dlIn = document.getElementById("ug-dl-url");
  const priceIn = document.getElementById("ug-price-in");
  const payUrlIn = document.getElementById("ug-pay-url");
  const payNoteIn = document.getElementById("ug-pay-note");

  function syncPreview() {
    const tVal = titleIn.value.trim();
    const sVal = sumIn.value.trim();
    const tagList = tagsIn.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
    const hasPlay = Boolean(uploadedPlayUrl || playIn.value.trim());
    const hasDl = Boolean(uploadedDlUrl || dlIn.value.trim());
    const priceVal = pricingMode === "paid" ? Math.max(0, Math.min(9999, Number((Number(priceIn.value || 0) || 0).toFixed(2)))) : 0;
    const payUrlVal = payUrlIn.value.trim();
    const hasPaySrc = Boolean(payUrlVal || payQrUrl);

    document.getElementById("ug-title-cnt").textContent = `${titleIn.value.length} / 40`;
    document.getElementById("ug-sum-cnt").textContent = `${sumIn.value.length} / 400`;

    document.getElementById("ug-chk-title").classList.toggle("ok", tVal.length >= 2);
    document.getElementById("ug-chk-sum").classList.toggle("ok", sVal.length >= 4);
    document.getElementById("ug-chk-cover").classList.toggle("ok", Boolean(coverUrl));
    document.getElementById("ug-chk-src").classList.toggle("ok", hasPlay || hasDl || hasPaySrc);

    const paidMissingPay = priceVal > 0 && !hasPaySrc;
    const ready = tVal.length >= 2 && sVal.length >= 4 && (hasPlay || hasDl || hasPaySrc) && !paidMissingPay;
    const hintEl = document.getElementById("ug-footer-hint");
    hintEl.textContent = paidMissingPay
      ? "标价作品请补充收款链接或收款二维码"
      : ready
      ? "READY TO PUBLISH · 已满足发布条件"
      : "请完善作品名称、简介与试玩/下载/收款方式";
    hintEl.style.color = paidMissingPay ? "var(--danger)" : ready ? "var(--mint)" : "var(--ink-muted)";

    const previewCard = renderCommunityGameCard({
      id: 0,
      title: tVal || "未命名作品",
      dimension: selectedDim,
      tags: tagList.join(","),
      summary: sVal || "在这里展示你的玩法简介、操作说明或创作灵感...",
      cover_url: coverUrl || "/assets/kawaii/roles/role_1.png",
      play_url: hasPlay ? "#preview" : "",
      download_url: hasDl ? "#preview" : "",
      price_cny: priceVal,
      pay_url: payUrlVal,
      pay_qr_url: payQrUrl,
      pay_note: payNoteIn.value.trim(),
      username: state.user?.username || "creator",
      author_name: state.user?.nickname || "社员创作者",
      author_avatar: state.user?.avatar_url || "",
      author_frame: state.user?.avatar_frame || "",
      likes_count: 0,
      likedByMe: false,
      author_id: -1,
    });
    document.getElementById("ug-live-card").innerHTML = previewCard;
    document.getElementById("ug-live-card").querySelectorAll("a, button").forEach((el) => {
      el.onclick = (ev) => ev.preventDefault();
    });
  }

  document.querySelectorAll("#ug-dim-group .gc-seg-btn").forEach((b) => {
    b.onclick = () => {
      selectedDim = b.dataset.dim;
      document.querySelectorAll("#ug-dim-group .gc-seg-btn").forEach((x) => x.classList.toggle("active", x === b));
      syncPreview();
    };
  });

  document.querySelectorAll("#ug-tag-chips .gc-tag-chip").forEach((b) => {
    b.onclick = () => {
      const tag = b.dataset.tag;
      const cur = tagsIn.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
      const idx = cur.indexOf(tag);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(tag);
      tagsIn.value = cur.join(", ");
      b.classList.toggle("active", idx < 0);
      syncPreview();
    };
  });

  document.querySelectorAll(".gc-mode-tab").forEach((b) => {
    b.onclick = () => {
      buildMode = b.dataset.bmode;
      document.querySelectorAll(".gc-mode-tab").forEach((x) => x.classList.toggle("active", x === b));
      document.getElementById("ug-mode-upload").style.display = buildMode === "upload" ? "block" : "none";
      document.getElementById("ug-mode-links").style.display = buildMode === "links" ? "flex" : "none";
    };
  });

  [titleIn, sumIn, tagsIn, playIn, dlIn, priceIn, payUrlIn, payNoteIn].forEach((el) => (el.oninput = syncPreview));

  document.querySelectorAll("[data-pmode]").forEach((b) => {
    b.onclick = () => {
      pricingMode = b.dataset.pmode;
      document.querySelectorAll("[data-pmode]").forEach((x) => x.classList.toggle("active", x === b));
      document.getElementById("ug-paid-row").style.display = pricingMode === "paid" ? "flex" : "none";
      syncPreview();
    };
  });
  document.querySelectorAll("[data-qprice]").forEach((b) => {
    b.onclick = () => {
      priceIn.value = b.dataset.qprice;
      syncPreview();
    };
  });

  const qrDrop = document.getElementById("ug-qr-drop");
  const qrFile = document.getElementById("ug-qr-file");
  const handleQrFile = async (f) => {
    if (!f) return;
    try {
      payQrUrl = await uploadImageFile(f, { maxWidth: 640, maxHeight: 640, quality: 0.88 });
      document.getElementById("ug-qr-prev").src = payQrUrl;
      document.getElementById("ug-qr-prev").style.display = "block";
      document.getElementById("ug-qr-empty").style.display = "none";
      document.getElementById("ug-qr-clear").style.display = "inline-block";
      toast("收款二维码已上传");
      syncPreview();
    } catch (err) { toast("二维码上传失败：" + err.message); }
  };
  qrDrop.onclick = () => qrFile.click();
  qrDrop.ondragover = (e) => { e.preventDefault(); qrDrop.classList.add("dragover"); };
  qrDrop.ondragleave = () => qrDrop.classList.remove("dragover");
  qrDrop.ondrop = (e) => {
    e.preventDefault();
    qrDrop.classList.remove("dragover");
    handleQrFile(e.dataTransfer?.files?.[0]);
  };
  qrFile.onchange = (e) => { handleQrFile(e.target.files?.[0]); e.target.value = ""; };
  document.getElementById("ug-qr-clear").onclick = () => {
    payQrUrl = "";
    qrFile.value = "";
    document.getElementById("ug-qr-prev").style.display = "none";
    document.getElementById("ug-qr-empty").style.display = "block";
    document.getElementById("ug-qr-clear").style.display = "none";
    syncPreview();
  };

  const coverDrop = document.getElementById("ug-cover-drop");
  const coverFile = document.getElementById("ug-cover-file");
  const handleCoverFile = async (f) => {
    if (!f) return;
    try {
      coverUrl = await uploadImageFile(f, { maxWidth: 960, maxHeight: 540, quality: 0.85 });
      document.getElementById("ug-cover-prev").src = coverUrl;
      document.getElementById("ug-cover-prev").style.display = "block";
      document.getElementById("ug-cover-empty").style.display = "none";
      document.getElementById("ug-cover-actions").style.display = "flex";
      toast("封面图已上传");
      syncPreview();
    } catch (err) { toast("封面上传失败：" + err.message); }
  };
  coverDrop.onclick = (e) => {
    if (e.target.id === "ug-cover-clear") return;
    coverFile.click();
  };
  document.getElementById("ug-cover-replace").onclick = (e) => { e.stopPropagation(); coverFile.click(); };
  document.getElementById("ug-cover-clear").onclick = (e) => {
    e.stopPropagation();
    coverUrl = "";
    coverFile.value = "";
    document.getElementById("ug-cover-prev").style.display = "none";
    document.getElementById("ug-cover-empty").style.display = "block";
    document.getElementById("ug-cover-actions").style.display = "none";
    syncPreview();
  };
  coverDrop.ondragover = (e) => { e.preventDefault(); coverDrop.classList.add("dragover"); };
  coverDrop.ondragleave = () => coverDrop.classList.remove("dragover");
  coverDrop.ondrop = (e) => {
    e.preventDefault();
    coverDrop.classList.remove("dragover");
    handleCoverFile(e.dataTransfer?.files?.[0]);
  };
  coverFile.onchange = (e) => { handleCoverFile(e.target.files?.[0]); e.target.value = ""; };

  const uploadGamePkg = async (file, isHtml) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) throw new Error("文件大小不能超过 15MB");
    const dataUrl = await readFileAsDataUrl(file);
    const res = await api("/api/upload/game-file", {
      method: "POST",
      body: JSON.stringify({ base64: dataUrl, filename: file.name }),
    });
    fileSizeMb = res.size_mb || 0;
    const st = document.getElementById("ug-file-status");
    const stTxt = document.getElementById("ug-file-status-text");
    st.style.display = "flex";
    document.getElementById("ug-html-drop").classList.toggle("ready", isHtml);
    document.getElementById("ug-pkg-drop").classList.toggle("ready", !isHtml);
    if (isHtml) {
      uploadedPlayUrl = res.url;
      isHtmlSandbox = 1;
      stTxt.textContent = `HTML5 网页游戏就绪：${file.name} (${fileSizeMb} MB · 支持站内沙盒试玩)`;
    } else {
      uploadedDlUrl = res.url;
      stTxt.textContent = `游戏安装包就绪：${file.name} (${fileSizeMb} MB)`;
    }
    syncPreview();
  };

  const bindPkgDrop = (dropId, inputId, isHtml) => {
    const box = document.getElementById(dropId);
    const inp = document.getElementById(inputId);
    box.onclick = () => inp.click();
    box.ondragover = (e) => { e.preventDefault(); box.classList.add("dragover"); };
    box.ondragleave = () => box.classList.remove("dragover");
    box.ondrop = async (e) => {
      e.preventDefault();
      box.classList.remove("dragover");
      try { await uploadGamePkg(e.dataTransfer?.files?.[0], isHtml); toast("构建包上传成功！"); }
      catch (err) { toast(err.message); }
    };
    inp.onchange = async (e) => {
      try { await uploadGamePkg(e.target.files?.[0], isHtml); toast("构建包上传成功！"); }
      catch (err) { toast(err.message); }
      finally { e.target.value = ""; }
    };
  };
  bindPkgDrop("ug-html-drop", "ug-html-file", true);
  bindPkgDrop("ug-pkg-drop", "ug-pkg-file", false);

  document.getElementById("ug-file-clear").onclick = () => {
    uploadedPlayUrl = "";
    uploadedDlUrl = "";
    isHtmlSandbox = 0;
    fileSizeMb = 0;
    document.getElementById("ug-file-status").style.display = "none";
    document.getElementById("ug-html-drop").classList.remove("ready");
    document.getElementById("ug-pkg-drop").classList.remove("ready");
    syncPreview();
  };

  syncPreview();

  document.getElementById("ug-form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = document.getElementById("ug-submit-btn");
    const play_url = uploadedPlayUrl || playIn.value.trim();
    const download_url = uploadedDlUrl || dlIn.value.trim();
    btn.disabled = true;
    btn.textContent = "发布中...";
    try {
      const res = await api("/api/community-games", {
        method: "POST",
        body: JSON.stringify({
          title: titleIn.value.trim(),
          dimension: selectedDim,
          summary: sumIn.value.trim(),
          tags: tagsIn.value.trim(),
          cover_url: coverUrl,
          play_url,
          download_url,
          is_html_sandbox: isHtmlSandbox,
          file_size_mb: fileSizeMb,
          price_cny: pricingMode === "paid" ? Math.max(0, Math.min(9999, Number((Number(priceIn.value || 0) || 0).toFixed(2)))) : 0,
          pay_url: payUrlIn.value.trim(),
          pay_qr_url: payQrUrl,
          pay_note: payNoteIn.value.trim(),
        }),
      });
      if (state.user && res.points !== undefined) state.user.points = res.points;
      if (!Array.isArray(state.communityGames)) state.communityGames = [];
      if (!state.communityGames.some((x) => x.id === res.game.id)) state.communityGames.unshift(res.game);
      closeModal();
      toast("作品发布成功！已同步至主页与游戏库，积分 +25");
      renderHeader();
      if (onCreated) onCreated();
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
      btn.textContent = "发布作品 (+25点)";
    }
  };
}

function openCommunityGamePlayerModal(game) {
  api(`/api/community-games/${game.id}/play`, { method: "POST" }).catch(() => {});
  if (!game.is_html_sandbox) {
    window.open(game.play_url, "_blank", "noopener");
    return;
  }
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-backdrop" id="cgp-bg">
      <div class="modal-box" style="max-width:960px;width:95vw;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div>
            <strong style="font-size:16px;">${esc(game.title)}</strong>
            <span style="font-size:12px;color:var(--ink-muted);margin-left:8px;">作者：${esc(game.author_name)}</span>
          </div>
          <button class="btn btn-sm btn-outline" id="cgp-close">${svgIcon("close", 14)}</button>
        </div>
        <iframe sandbox="allow-scripts allow-pointer-lock" src="/api/community-games/${game.id}/play-html" style="width:100%;height:70vh;border:1px solid var(--border);border-radius:8px;background:#000;"></iframe>
      </div>
    </div>
  `;
  document.getElementById("cgp-close").onclick = () => (root.innerHTML = "");
  document.getElementById("cgp-bg").onclick = (e) => { if (e.target.id === "cgp-bg") root.innerHTML = ""; };
}

function openCommunityGamePayModal(game) {
  const root = document.getElementById("modal-root");
  const price = Number(game.price_cny || 0);
  root.innerHTML = `
    <div class="modal-backdrop" id="cgpay-bg">
      <div class="modal-box gc-pay-modal">
        <div class="gc-up-header" style="padding:14px 20px;">
          <div>
            <div class="gc-up-kicker">CREATOR DIRECT · 创作者直连收款</div>
            <h3 class="gc-up-title" style="font-size:16px;">${esc(game.title)}</h3>
          </div>
          <button type="button" class="gc-up-close" id="cgpay-close">${svgIcon("close", 14)}</button>
        </div>
        <div style="padding:20px;display:flex;flex-direction:column;gap:14px;align-items:center;text-align:center;">
          <div style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-soft);">
            ${avatarHtml({ avatar_url: game.author_avatar, avatar_frame: game.author_frame }, 24)}
            <strong>${esc(game.author_name)}</strong>
            ${price > 0 ? `<span class="price-badge-paid">标价 ¥${price}</span>` : `<span class="free-badge">免费作品 · 随心赞助</span>`}
          </div>
          ${game.pay_qr_url ? `
            <div>
              <img src="${esc(game.pay_qr_url)}" data-lightbox="${esc(game.pay_qr_url)}" alt="收款二维码" style="width:220px;height:220px;object-fit:contain;border:1px solid var(--border);border-radius:10px;background:#FFF;padding:6px;cursor:pointer;" />
              <div style="font-size:11.5px;color:var(--ink-muted);margin-top:6px;">长按或扫码直接支付给创作者（点击可放大）</div>
            </div>
          ` : ""}
          ${game.pay_url ? `<a href="${esc(game.pay_url)}" target="_blank" rel="noopener" class="btn btn-primary" style="width:100%;">前往创作者收款 / 购买页 ↗</a>` : ""}
          ${game.pay_note ? `<div style="width:100%;padding:10px 12px;background:var(--paper);border:1px solid var(--border);border-radius:8px;font-size:12.5px;color:var(--ink-soft);text-align:left;">${esc(game.pay_note)}</div>` : ""}
          <div style="width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:8px;border-top:1px solid var(--border);font-size:11.5px;color:var(--ink-muted);">
            <span>款项直达创作者本人，站点不抽成</span>
            <a href="/messages/${esc(game.username)}" data-nav class="btn btn-sm btn-outline" onclick="document.getElementById('modal-root').innerHTML=''">私信作者</a>
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById("cgpay-close").onclick = () => (root.innerHTML = "");
  document.getElementById("cgpay-bg").onclick = (e) => { if (e.target.id === "cgpay-bg") root.innerHTML = ""; };
}

function vrcStatusColor(colorKey, label = "") {
  const k = String(colorKey || "").toLowerCase();
  const l = String(label || "");
  if (k === "offline" || l === "不在线") return "#9CA3AF";
  if (k === "join me" || l === "Join Me") return "#2BB8E8";
  if (k === "active" || k === "site_online" || l === "Active" || l === "在线") return "#2E8B6E";
  if (k === "ask me" || k === "web" || l === "Ask Me" || l === "网页在线") return "#D9822B";
  if (k === "busy" || k === "do not disturb" || l === "勿扰") return "#C94040";
  return "#9CA3AF";
}

async function renderHome() {
  let activeBoard = "";
  let sortMode = "latest";
  let showComposer = false;
  const [postsRes, tasksRes] = await Promise.all([
    api("/api/forum/posts"),
    api("/api/tasks").catch(() => ({ tasks: [], completedCount: 0, claimableCount: 0, totalCount: 7, totalPossiblePoints: 175 })),
  ]);
  let allPosts = postsRes.posts;
  let taskState = tasksRes;

  let myBadges = [];
  if (state.user) {
    try { myBadges = JSON.parse(state.user.badges_json || "[]"); } catch {}
  }

  const loginCardHtml = state.user
    ? `
      <div class="panel">
        <div class="panel-head" style="margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${avatarHtml(state.user, 42)}
            <div>
              <div style="font-weight:700;">${esc(state.user.nickname)} <span class="title-chip">${esc(state.user.equipped_title || "见习小侦探")}</span></div>
              <small style="color:var(--ink-muted);font-family:var(--font-mono);">积分 ${state.user.points} · 印记 ${myBadges.length}/10</small>
              <div style="font-size:12px;margin-top:2px;">
                <a href="/profile?tab=following" data-nav style="color:var(--ink-soft);font-weight:600;">关注 ${state.followCounts?.following_count || 0}</a>
                <span style="margin:0 4px;color:var(--ink-muted);">·</span>
                <a href="/profile?tab=followers" data-nav style="color:var(--ink-soft);font-weight:600;">粉丝 ${state.followCounts?.followers_count || 0}</a>
              </div>
              ${state.profileCompletion && state.profileCompletion.pct < 100 ? `<a href="/profile?tab=settings" data-nav style="display:inline-block;margin-top:4px;font-size:11.5px;color:var(--accent);font-weight:700;">完善主页/划卡领积分 (${state.profileCompletion.pct}% · 还差 +${state.profileCompletion.maxPoints - state.profileCompletion.earnedPoints}点) →</a>` : ""}
            </div>
          </div>
        </div>
        <div class="login-actions-row">
          <button class="btn btn-sm ${state.checkedInToday ? "btn-outline" : "btn-primary"}" id="btn-checkin">${svgIcon("sun", 14)} ${state.checkedInToday ? "今日已签到" : "今日签到 +15"}</button>
          <a href="/profile" data-nav class="btn btn-sm btn-outline">${svgIcon("user", 14)} 个人主页</a>
        </div>
      </div>
    `
    : `
      <div class="reg-highlight-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:15.5px;color:var(--ink);">还没账号？来报个到</strong>
          <span class="task-reward-pill">送 100 点</span>
        </div>
        <ul class="reg-perk-list">
          <li>贴 VRC 主页链接直接识别名片</li>
          <li>发帖、签到、试玩顺手攒点数</li>
          <li>可自定义头像、头图和互关加好友</li>
        </ul>
        <a href="/register" data-nav class="btn btn-primary" style="width:100%;justify-content:center;">30 秒免费注册</a>
      </div>
      <div class="panel">
        <div class="panel-head" style="margin-bottom:8px;">
          <h3 class="panel-title">已有账号？直接登录</h3>
        </div>
        <form id="home-login-form" class="login-form-stack">
          <input class="input-field" name="account" placeholder="用户名或邮箱" required />
          <input class="input-field" name="password" type="password" placeholder="密码" required />
          <button type="submit" class="btn btn-outline" style="width:100%;">登录</button>
          <div style="text-align:right;"><a href="/forgot-password" data-nav style="font-size:12px;color:var(--ink-soft);">忘记密码？</a></div>
        </form>
      </div>
    `;

  function drawHome() {
    const shownPosts = activeBoard ? allPosts.filter((p) => p.board_slug === activeBoard) : allPosts;
    const sortedPosts = sortMode === "hot"
      ? [...shownPosts].sort((a, b) => (b.likes_count * 3 + b.replies_count * 2) - (a.likes_count * 3 + a.replies_count * 2))
      : shownPosts;
    const freeTrialGames = state.games.filter((g) => g.webgl_playable && Number(g.price_cny) === 0).slice(0, 4);
    const pct = taskState.totalCount ? Math.round((taskState.completedCount / taskState.totalCount) * 100) : 0;

    document.getElementById("main-content").innerHTML = `
      <div class="container">
        <section class="community-banner">
          <div class="banner-copy">
            <h1 class="banner-title">梧桐VRC</h1>
            <p class="banner-desc">${!state.user ? "平时一起跑 VRC 地图、聊改模，顺便玩玩自己做的几款小游戏。注册账号就能发帖打卡领点数，也可以先点开免费小游戏直接玩。" : "看看大家今天发了什么新帖和日常，顺手签个到、发帖攒点积分。"}</p>
            <div class="banner-actions">
              ${!state.user
                ? `<a href="/register" data-nav class="btn btn-primary">${svgIcon("userPlus", 15)} 30 秒注册账号（送 100 点）</a>
                   <a href="/arcade" data-nav class="btn btn-outline">${svgIcon("play", 15)} 先试玩免费游戏</a>
                   <a href="/api/download-apk" class="btn btn-outline">${svgIcon("smartphone", 15)} 下载安卓 App</a>
                   <a href="/login" data-nav class="btn btn-outline">登录</a>`
                : `<button class="btn btn-primary" id="btn-toggle-compose">${svgIcon("pen", 15)} 发新帖 (+10点)</button>
                   <a href="/arcade" data-nav class="btn btn-outline">${svgIcon("play", 15)} 免费试玩游戏</a>
                   <a href="/api/download-apk" class="btn btn-outline">${svgIcon("smartphone", 15)} 下载安卓 App</a>
                   <a href="/vrc" data-nav class="btn btn-outline">${svgIcon("globe", 15)} VRC 地图馆</a>
                   <a href="/discover" data-nav class="btn btn-outline">划卡 / 随机对话</a>
                   <a href="/xiangqi" data-nav class="btn btn-outline">相弈象棋</a>
                   <a href="/footprints" data-nav class="btn btn-outline">${svgIcon("footprint", 15)} 写一条印迹</a>`}
            </div>
          </div>
          <img src="/assets/kawaii/hero_chiffon_cutout.png" alt="戚风看板娘" class="banner-mascot" />
        </section>

        <div id="home-pulse-wrap" style="margin-top:14px;">${renderCommunityPulseBar(state.pulse, esc)}</div>
        ${(state.upcomingEvents || []).length ? `
          <div class="panel" style="margin-bottom:14px;">
            <div class="panel-head" style="margin-bottom:8px;">
              <h3 class="panel-title">🎉 近期社团聚会与联机活动</h3>
              <a href="/events" data-nav class="panel-more">全部活动 / 发起聚会 ${svgIcon("arrowRight", 13)}</a>
            </div>
            <div class="ev-home-strip">
              ${(state.upcomingEvents || []).map((ev) => `
                <a href="/events" data-nav class="ev-home-chip">
                  <div style="font-weight:700;font-size:13px;color:var(--ink);">${esc(ev.title)}</div>
                  <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(ev.event_time)} · ${ev.attendees_count || 0}人已报名 · <span style="color:var(--accent);font-weight:700;">+${ev.reward_points || 10}点</span></div>
                </a>
              `).join("")}
            </div>
          </div>
        ` : ""}
        <div id="home-xiangqi-widget" style="margin-bottom:16px;"></div>

        <div class="forum-main-grid">
          <div class="main-col">
            ${renderDailyPollCard({ poll: state.dailyPoll, esc })}
            <div class="panel">
              <div class="tab-bar">
                <div class="tab-pills">
                  <button class="tab-pill ${activeBoard === "" ? "active" : ""}" data-hboard="">全部 (${allPosts.length})</button>
                  ${state.boards.map((b) => `<button class="tab-pill ${activeBoard === b.slug ? "active" : ""}" data-hboard="${esc(b.slug)}">${esc(b.name)}</button>`).join("")}
                </div>
                <div class="tab-pills">
                  <button class="tab-pill ${sortMode === "latest" ? "active" : ""}" data-hsort="latest">最新</button>
                  <button class="tab-pill ${sortMode === "hot" ? "active" : ""}" data-hsort="hot">热门</button>
                </div>
              </div>

              ${
                showComposer
                  ? `
                <form id="inline-post-form" style="background:var(--paper);padding:14px;border:1px solid var(--border);border-radius:var(--radius-sm);margin:12px 0;display:flex;flex-direction:column;gap:8px;">
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <select class="input-field" name="board_slug" style="max-width:170px;">${state.boards.map((b) => `<option value="${esc(b.slug)}">${esc(b.name)}</option>`).join("")}</select>
                    <input class="input-field" name="title" placeholder="帖子标题..." required style="flex:1;min-width:180px;" />
                    <select class="input-field" id="inline-post-fmt" name="content_format" style="max-width:140px;">
                      <option value="text">普通文本</option>
                      <option value="html">HTML 嵌入</option>
                    </select>
                  </div>
                  <div id="html-snippets-bar" style="display:none;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm btn-outline" data-snip="bili">插入B站视频</button>
                    <button type="button" class="btn btn-sm btn-outline" data-snip="details">插入折叠剧透</button>
                    <button type="button" class="btn btn-sm btn-outline" data-snip="card">插入彩色便签</button>
                  </div>
                  <textarea class="input-field" id="inline-post-ta" name="content" rows="4" placeholder="写下你的想法、VRC 跑图日常或 HTML 嵌入代码..." required></textarea>
                  <div id="inline-html-preview" class="forum-html-body" style="display:none;background:#fff;padding:10px;border:1px dashed var(--border-strong);border-radius:var(--radius-sm);"></div>
                  <div class="composer-toolbar" style="justify-content:space-between;">
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                      <button type="button" class="btn btn-sm btn-outline" id="btn-home-post-stk">${svgIcon("smile", 14)} 表情包</button>
                      <label class="upload-chip">${svgIcon("image", 14)} 插图片 <input type="file" id="inline-post-img" accept="image/*" multiple style="display:none;" /></label>
                      <button type="button" class="btn btn-sm btn-outline" id="btn-home-post-vid">${svgIcon("video", 14)} 插视频</button>
                      <button type="button" class="btn btn-sm btn-outline" id="btn-home-html-prev">${svgIcon("eye", 14)} 预览</button>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-sm btn-primary" type="submit">发布帖子 (+10点 · 可领任务奖)</button>
                      <button class="btn btn-sm btn-outline" type="button" id="cancel-inline-post">收起</button>
                    </div>
                  </div>
                </form>`
                  : ""
              }

              <div id="home-posts-list">
                ${sortedPosts
                  .slice(0, 14)
                  .map(
                    (p) => `
                  <div class="post-row ${p._justArrived ? "post-row-fresh" : ""}" data-open-post="${p.id}">
                    <span data-user-card="${esc(p.username)}" title="查看 ${esc(p.author_name)} 名片" style="cursor:pointer;display:inline-flex;flex-shrink:0;">${avatarHtml(p, 38)}</span>
                    <div class="post-row-body">
                      <div class="post-row-title">
                        ${p._justArrived ? `<span class="live-new-tag">刚刚</span>` : ""}
                        ${p.is_pinned ? `<span class="pin-tag">置顶</span>` : ""}
                        <span>${esc(p.title)}</span>
                        <span class="board-tag">${esc(p.board_name)}</span>
                      </div>
                      <div class="post-row-preview">${esc(formatPreviewText(p.content).slice(0, 90))}${formatPreviewText(p.content).length > 90 ? "..." : ""}</div>
                      <div class="post-row-meta">
                        <span>${esc(p.author_name)}</span>
                        <span class="title-chip">${esc(p.equipped_title || "社员")}</span>
                        <span>${esc(p.created_at)}</span>
                      </div>
                    </div>
                    <div class="post-row-stats">
                      <span class="post-stat" title="点赞">${svgIcon("heart", 13)} ${p.likes_count}</span>
                      <span class="post-stat" title="收藏">${svgIcon("bookmark", 13)} ${p.favorites_count || 0}</span>
                      <span class="post-stat" title="回复">${svgIcon("comment", 13)} ${p.replies_count}</span>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>
            </div>

            ${freeTrialGames.length ? `
              <div class="panel" style="margin-top:16px;">
                <div class="panel-head">
                  <h3 class="panel-title">免费试玩 · 点开就能玩</h3>
                  <a href="/arcade" data-nav class="panel-more">全部 15 款免费试玩 ${svgIcon("arrowRight", 13)}</a>
                </div>
                <div class="free-trial-grid">
                  ${freeTrialGames.map((g) => `
                    <div class="game-card">
                      <div class="game-cover-wrap" data-webgl-play="${esc(g.slug)}" style="cursor:pointer;">
                        <img src="${esc(g.cover_url)}" alt="${esc(g.title_zh)}" loading="lazy" />
                        <span class="game-badge-right">免费试玩</span>
                      </div>
                      <div class="game-body" style="padding:10px;">
                        <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px;">${esc(g.title_zh)}</div>
                        <button type="button" class="btn btn-sm btn-primary" data-webgl-play="${esc(g.slug)}" style="width:100%;">立即试玩</button>
                      </div>
                    </div>
                  `).join("")}
                </div>
              </div>
            ` : ""}

            <div class="panel" style="margin-top:16px;" id="home-community-games-panel">
              <div class="panel-head">
                <h3 class="panel-title">玩家自研作品 · 社员投稿 (${(state.communityGames || []).length})</h3>
                <div style="display:flex;align-items:center;gap:8px;">
                  <a href="/games?tab=community" data-nav class="panel-more">游戏库全部 ${svgIcon("arrowRight", 13)}</a>
                  <button type="button" class="btn btn-sm btn-primary" id="btn-upload-my-game">+ 上传我的游戏 (+25点)</button>
                </div>
              </div>
              ${(state.communityGames || []).length ? `
                <div class="free-trial-grid">
                  ${(state.communityGames || []).slice(0, 8).map(renderCommunityGameCard).join("")}
                </div>
              ` : `<div style="padding:18px;text-align:center;color:var(--ink-muted);font-size:13px;">还没有社员投稿作品，点击右上角「+ 上传我的游戏」发布你的第一款作品吧~</div>`}
            </div>
          </div>

          <aside class="side-col">
            ${state.user ? renderCheckinStreakCard({ checkinState: state.checkinState, user: state.user, esc }) : loginCardHtml}
            ${renderNewcomerWelcomeCard({ newcomers: state.newcomers, user: state.user, esc, avatarHtml })}

            <div class="panel">
              <div class="panel-head" style="margin-bottom:4px;">
                <h3 class="panel-title">新手引导与每日任务</h3>
                <span style="font-family:var(--font-mono);font-size:12px;color:var(--accent);font-weight:700;">${taskState.completedCount}/${taskState.totalCount}</span>
              </div>
              <div style="font-size:12px;color:var(--ink-muted);">发帖和日常任务能顺手领点积分（共 +${taskState.totalPossiblePoints} 点）</div>
              <div class="task-progress-track"><div class="task-progress-fill" style="width:${pct}%;"></div></div>
              <div class="task-list">
                ${(taskState.tasks || []).map((t) => `
                  <div class="task-item ${t.status === "claimable" ? "claimable" : t.status === "claimed" ? "claimed" : ""}">
                    <div style="min-width:0;flex:1;">
                      <div style="font-size:12.5px;font-weight:700;color:var(--ink);">${esc(t.title)}<span class="task-reward-pill">+${t.reward}点</span></div>
                      <div style="font-size:11.5px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(t.desc)}</div>
                    </div>
                    ${t.status === "guest"
                      ? `<a href="/register" data-nav class="btn btn-sm btn-outline" style="flex-shrink:0;">去注册</a>`
                      : t.status === "claimable"
                      ? `<button type="button" class="btn btn-sm btn-primary" data-claim-task="${esc(t.key)}" style="flex-shrink:0;">领取 +${t.reward}</button>`
                      : t.status === "claimed"
                      ? `<span style="font-size:11.5px;color:#1D6E55;font-weight:700;flex-shrink:0;">已领取 ✓</span>`
                      : `<button type="button" class="btn btn-sm btn-outline" data-task-go="${esc(t.action_route)}" style="flex-shrink:0;">${esc(t.action_label)}</button>`}
                  </div>
                `).join("")}
              </div>
            </div>

            <div class="panel">
              <div class="panel-head">
                <h3 class="panel-title">社员印迹</h3>
                <a href="/footprints" data-nav class="panel-more">全部 ${svgIcon("arrowRight", 13)}</a>
              </div>
              <form id="quick-fp-form" style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px;">
                <input class="input-field" id="quick-fp-input" name="content" placeholder="留下一条此刻的印迹..." />
                <div class="composer-toolbar" style="justify-content:space-between;">
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-sm btn-outline" id="btn-quick-fp-stk" title="表情包">${svgIcon("smile", 14)}</button>
                    <label class="upload-chip" title="发图">${svgIcon("image", 14)} 发图 <input type="file" id="quick-fp-img" accept="image/*" style="display:none;" /></label>
                  </div>
                  <button class="btn btn-sm btn-primary" type="submit">发布</button>
                </div>
              </form>
              <div>
                ${state.recentFootprints
                  .slice(0, 4)
                  .map(
                    (f) => `
                  <div class="fp-item">
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:4px;">
                      <strong style="color:var(--ink);">${esc(f.nickname)}</strong>
                      <span class="fp-mood">${esc(stripEmoji(f.mood))}</span>
                    </div>
                    <div style="font-size:13px;color:var(--ink-soft);">${renderRichContent(f.content, "text")}</div>
                    ${f.image_url ? `<img src="${esc(f.image_url)}" data-lightbox="${esc(f.image_url)}" style="max-height:110px;border-radius:6px;margin-top:6px;cursor:pointer;" />` : ""}
                  </div>`
                  )
                  .join("")}
              </div>
            </div>

            <div class="panel">
              <div class="panel-head">
                <h3 class="panel-title">社员印记 (${myBadges.length}/10)</h3>
                <a href="/footprints" data-nav class="panel-more">图鉴 ${svgIcon("arrowRight", 13)}</a>
              </div>
              <div class="seal-grid">
                ${state.badgesCatalog
                  .map((b) => {
                    const has = myBadges.includes(b.id);
                    return `<div class="seal-item ${has ? "unlocked" : "locked"}" title="${esc(b.desc)}"><span style="font-size:16px;">${b.icon}</span><span>${esc(b.name.slice(0, 4))}</span></div>`;
                  })
                  .join("")}
              </div>
            </div>

            <div class="panel">
              <div class="panel-head">
                <h3 class="panel-title">社区排行榜</h3>
                <a href="/rankings" data-nav class="panel-more">总榜 ${svgIcon("arrowRight", 13)}</a>
              </div>
              <div class="tab-pills" style="margin-bottom:8px;">
                <button class="tab-pill active" data-mrank="points" style="padding:3px 8px;font-size:12px;">积分</button>
                <button class="tab-pill" data-mrank="playtime" style="padding:3px 8px;font-size:12px;">时长</button>
                <button class="tab-pill" data-mrank="charm" style="padding:3px 8px;font-size:12px;">魅力</button>
              </div>
              <div id="mini-rank-list">
                ${(state.miniRankings?.points || []).map((u, idx) => `
                  <div class="mini-rank-row" data-open-user="${esc(u.username)}">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      <span class="rank-num ${idx < 3 ? `top${idx + 1}` : ""}" style="width:20px;">${idx + 1}</span>
                      ${avatarHtml(u, 24)}
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(u.nickname)}</span>
                    </div>
                    <span style="font-family:var(--font-mono);font-size:12px;color:var(--ink-soft);">${u.points} 分</span>
                  </div>`).join("")}
              </div>
            </div>

            <div class="panel" id="home-vrc-status-panel">
              <div class="panel-head">
                <h3 class="panel-title">VRC 实时状态 <small id="home-vrc-src-tag" style="font-size:11px;font-weight:500;color:var(--ink-muted);"></small></h3>
                <a href="/vrc" data-nav class="panel-more">地图馆 ${svgIcon("arrowRight", 13)}</a>
              </div>
              <div id="home-vrc-status-list" style="display:flex;flex-direction:column;gap:8px;">
                ${(state.vrcMembers || []).length ? (state.vrcMembers || []).slice(0, 6).map((m) => {
                  const lbl = m.status_label || (m.is_online ? (m.vrc_status || "在线") : "不在线");
                  const dc = vrcStatusColor(m.status_color_key, lbl);
                  const sub = lbl === "不在线" ? (m.vrc_name || "离线") : (m.vrc_current_world || m.vrc_status_desc || m.vrc_name || "VRChat");
                  return `
                    <a href="/user/${esc(m.username)}" data-nav class="mini-rank-row" style="text-decoration:none;">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                        ${avatarHtml(m, 26)}
                        <div style="min-width:0;flex:1;">
                          <div style="font-size:12.5px;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.nickname)}</div>
                          <div style="font-size:11px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sub)}</div>
                        </div>
                      </div>
                      <span class="board-tag" style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;flex-shrink:0;"><span class="vrc-status-dot" style="background:${dc};"></span>${esc(lbl)}</span>
                      <button type="button" class="btn btn-sm btn-outline" data-user-card="${esc(m.username)}" style="padding:1px 6px;font-size:10.5px;flex-shrink:0;">名片</button>
                    </a>`;
                }).join("") : `<span style="font-size:12.5px;color:var(--ink-muted);">暂无社员绑定 VRC 名片</span>`}
              </div>
            </div>

            <div class="panel">
              <div class="panel-head">
                <h3 class="panel-title">VRC 地图与 3D 展厅</h3>
                <a href="/vrc" data-nav class="panel-more">全部地图 ${svgIcon("arrowRight", 13)}</a>
              </div>
              <div>
                ${state.vrcWorlds
                  .slice(0, 3)
                  .map(
                    (w) => `
                  <div class="vrc-mini-row">
                    <img src="${esc(w.cover_url)}" alt="${esc(w.title)}" />
                    <div style="flex:1;min-width:0;">
                      <div style="font-weight:700;font-size:13px;">${esc(w.title)} <span class="board-tag" style="font-size:10.5px;">${esc(w.category)}</span></div>
                      <div style="display:flex;gap:8px;align-items:center;margin-top:2px;">
                        <a href="/vrc" data-nav style="font-size:12px;color:var(--accent);">进入地图</a>
                        ${w.panorama_url ? `<button type="button" class="btn btn-sm btn-outline" style="padding:1px 6px;font-size:11px;" data-home-pano="${esc(w.panorama_url)}" data-home-ptitle="${esc(w.title)}">360°全景</button>` : ""}
                      </div>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>
              <a href="/arcade" data-nav class="btn btn-sm btn-outline" style="width:100%;margin-top:10px;">${svgIcon("cube", 14)} 逛逛 3D 展厅与小游戏</a>
            </div>
          </aside>
        </div>
      </div>
    `;

    const upGameBtn = document.getElementById("btn-upload-my-game");
    renderXiangqiHomeCard({ state, api, esc, navigate });
    if (upGameBtn) {
      upGameBtn.onclick = () => {
        if (!state.user) return navigate("/login");
        openUploadGameModal(() => drawHome());
      };
    }
    bindCommunityGameActions(document.getElementById("home-community-games-panel"), drawHome);
    if (window.__wtHomeCgListener) window.removeEventListener("wt:new_community_game", window.__wtHomeCgListener);
    window.__wtHomeCgListener = () => {
      if (document.getElementById("home-community-games-panel") && !showComposer) drawHome();
    };
    window.addEventListener("wt:new_community_game", window.__wtHomeCgListener);

    api("/api/vrc/members-live").then((res) => {
      const listEl = document.getElementById("home-vrc-status-list");
      const tagEl = document.getElementById("home-vrc-src-tag");
      if (!listEl || !res?.ok) return;
      state.vrcMembers = res.members || [];
      if (tagEl) tagEl.textContent = res.apiConnected ? "· 官方实况" : "· 站内同步";
      listEl.innerHTML = state.vrcMembers.length ? state.vrcMembers.slice(0, 6).map((m) => {
        const lbl = m.status_label || "不在线";
        const dc = vrcStatusColor(m.status_color_key, lbl);
        const sub = lbl === "不在线" ? (m.vrc_name || "离线") : (m.vrc_current_world || m.vrc_status_desc || m.vrc_name || "VRChat");
        return `
          <a href="/user/${esc(m.username)}" data-nav class="mini-rank-row" style="text-decoration:none;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
              ${avatarHtml(m, 26)}
              <div style="min-width:0;flex:1;">
                <div style="font-size:12.5px;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.nickname)}</div>
                <div style="font-size:11px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sub)}</div>
              </div>
            </div>
            <span class="board-tag" style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;flex-shrink:0;"><span class="vrc-status-dot" style="background:${dc};"></span>${esc(lbl)}</span>
            <button type="button" class="btn btn-sm btn-outline" data-user-card="${esc(m.username)}" style="padding:1px 6px;font-size:10.5px;flex-shrink:0;">名片</button>
          </a>`;
      }).join("") : `<span style="font-size:12.5px;color:var(--ink-muted);">暂无社员绑定 VRC 名片</span>`;
    }).catch(() => {});

    const composeBtn = document.getElementById("btn-toggle-compose");
    if (composeBtn) {
      composeBtn.onclick = () => {
        if (!state.user) return navigate("/login");
        showComposer = !showComposer;
        drawHome();
      };
    }
    document.querySelectorAll("[data-claim-task]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await api("/api/tasks/claim", {
            method: "POST",
            body: JSON.stringify({ task_key: btn.dataset.claimTask }),
          });
          if (state.user) state.user.points = res.points;
          taskState = res.tasks || taskState;
          toast(`任务奖励已到账！+${res.added} 点数`);
          renderHeader();
          drawHome();
        } catch (err) { toast(err.message); }
      };
    });
    document.querySelectorAll("[data-task-go]").forEach((btn) => {
      btn.onclick = () => {
        const act = btn.dataset.taskGo;
        if (act === "compose") {
          if (!state.user) return navigate("/login");
          showComposer = true;
          drawHome();
          setTimeout(() => document.querySelector("#inline-post-form input[name='title']")?.focus(), 60);
        } else if (act === "footprint") {
          document.getElementById("quick-fp-input")?.focus();
        } else if (act === "checkin") {
          document.getElementById("btn-checkin")?.click();
        } else if (act && act.startsWith("/")) {
          navigate(act);
        }
      };
    });
    const cancelBtn = document.getElementById("cancel-inline-post");
    if (cancelBtn) cancelBtn.onclick = () => { showComposer = false; drawHome(); };

    const inlineForm = document.getElementById("inline-post-form");
    if (inlineForm) {
      const ta = document.getElementById("inline-post-ta");
      const fmtSel = document.getElementById("inline-post-fmt");
      const snipBar = document.getElementById("html-snippets-bar");
      const prevBtn = document.getElementById("btn-home-html-prev");
      const prevBox = document.getElementById("inline-html-preview");
      mountStickerPopover(document.getElementById("btn-home-post-stk"), ta);
      document.getElementById("btn-home-post-vid").onclick = () => openVideoInsertModal(ta);
      document.getElementById("inline-post-img").onchange = async (e) => {
        const files = [...e.target.files].slice(0, 4);
        for (const f of files) {
          const url = await uploadImageFile(f);
          insertAtCursor(ta, `\n[img:${url}]\n`);
        }
        if (files.length) toast(`已插入 ${files.length} 张图片`);
        e.target.value = "";
      };
      fmtSel.onchange = () => {
        const isHtml = fmtSel.value === "html";
        snipBar.style.display = isHtml ? "flex" : "none";
      };
      prevBtn.onclick = () => {
        prevBox.style.display = prevBox.style.display === "none" ? "block" : "none";
        prevBox.innerHTML = renderRichContent(ta.value, fmtSel.value);
      };
      snipBar.querySelectorAll("[data-snip]").forEach((b) => {
        b.onclick = () => {
          const map = {
            bili: `<iframe src="https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&autoplay=0"></iframe>`,
            details: `<details><summary>点击展开剧透 / 隐藏线索</summary><p>这里填写隐藏内容...</p></details>`,
            card: `<blockquote><strong>小笔记：</strong>把你的关键攻略或心得写在这里！</blockquote>`,
          };
          insertAtCursor(ta, map[b.dataset.snip] || "");
        };
      });
      inlineForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(inlineForm);
        const files = [...document.getElementById("inline-post-img").files].slice(0, 4);
        const images = [];
        for (const f of files) images.push(await uploadImageFile(f));
        const res = await api("/api/forum/posts", {
          method: "POST",
          body: JSON.stringify({
            board_slug: fd.get("board_slug"),
            title: fd.get("title"),
            content: fd.get("content"),
            content_format: fd.get("content_format"),
            images,
          }),
        });
        if (!allPosts.some((x) => x.id === res.post.id)) {
          allPosts.unshift({ ...res.post, _justArrived: true });
        }
        showComposer = false;
        toast("发布成功！已实时推送到最前面，积分 +10");
        drawHome();
      };
    }

    if (window.__wtHomePostListener) {
      window.removeEventListener("wt:new_post", window.__wtHomePostListener);
    }
    window.__wtHomePostListener = (ev) => {
      const post = ev.detail;
      if (!post || !document.getElementById("home-posts-list")) return;
      if (allPosts.some((x) => x.id === post.id)) return;
      allPosts.unshift({ ...post, _justArrived: true });
      if (!showComposer) {
        drawHome();
      } else {
        toast(`新帖推送：《${post.title}》`);
      }
    };
    window.addEventListener("wt:new_post", window.__wtHomePostListener);

    mountStickerPopover(document.getElementById("btn-quick-fp-stk"), document.getElementById("quick-fp-input"));
    document.getElementById("quick-fp-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return toast("请先登录后再发动态~");
      try {
        const content = new FormData(e.target).get("content");
        const file = document.getElementById("quick-fp-img").files[0];
        const image_url = file ? await uploadImageFile(file) : "";
        const res = await api("/api/footprints", { method: "POST", body: JSON.stringify({ content, image_url }) });
        state.recentFootprints.unshift(res.footprint);
        toast("印迹已发布！解锁「留下印迹」印记");
        drawHome();
      } catch (err) { toast(err?.message || "发布失败"); }
    };

    bindCheckinStreakEvents({ state, api, toast, onUpdated: () => { renderHeader(); renderHome(); } });
    bindDailyPollEvents({ state, api, toast, esc, onUpdated: () => { renderHeader(); renderHome(); } });
    bindPulseBarEvents(state.pulse, navigate);
    bindNewcomerWelcomeEvents({ state, api, toast, esc, onUpdated: () => { renderHeader(); renderHome(); } });

    document.querySelectorAll("[data-hboard]").forEach((b) => (b.onclick = () => { activeBoard = b.dataset.hboard; drawHome(); }));
    document.querySelectorAll("[data-hsort]").forEach((b) => (b.onclick = () => { sortMode = b.dataset.hsort; drawHome(); }));
    document.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
    document.querySelectorAll("[data-home-pano]").forEach((el) => (el.onclick = () => openPanoramaModal(el.dataset.homePtitle, el.dataset.homePano)));
    document.querySelectorAll("[data-open-user]").forEach((el) => (el.onclick = () => navigate(`/user/${el.dataset.openUser}`)));
    document.querySelectorAll("[data-mrank]").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll("[data-mrank]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const key = btn.dataset.mrank;
        const list = state.miniRankings?.[key] || [];
        document.getElementById("mini-rank-list").innerHTML = list.map((u, idx) => {
          const val = key === "playtime" ? formatPlaytime(u.playtime_seconds) : key === "charm" ? `${u.charm} 魅力` : `${u.points} 分`;
          return `
            <div class="mini-rank-row" data-open-user="${esc(u.username)}">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span class="rank-num ${idx < 3 ? `top${idx + 1}` : ""}" style="width:20px;">${idx + 1}</span>
                ${avatarHtml(u, 24)}
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(u.nickname)}</span>
              </div>
              <span style="font-family:var(--font-mono);font-size:12px;color:var(--ink-soft);">${val}</span>
            </div>`;
        }).join("");
        document.querySelectorAll("#mini-rank-list [data-open-user]").forEach((el) => (el.onclick = () => navigate(`/user/${el.dataset.openUser}`)));
      };
    });

    const loginForm = document.getElementById("home-login-form");
    if (loginForm) {
      loginForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(loginForm);
        try {
          const res = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ account: fd.get("account"), password: fd.get("password") }) });
          state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
          toast(`欢迎回来，${res.user.nickname}！`);
          renderHeader();
          renderHome();
        } catch (err) { toast(err.message); }
      };
    }
  }
  drawHome();
}

async function renderFootprintsPage() {
  let activeTab = "latest";
  let visibility = "public";

  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" id="bk3-fp-root">
      <div class="bk3-breadcrumb">
        <a href="/" data-nav>${svgIcon("home", 14)}</a>
        <span>&gt;</span>
        <span>印迹</span>
      </div>
      <div class="bk3-layout">
        <aside class="bk3-left-nav">
          <div class="bk3-nav-card">
            <button type="button" class="bk3-nav-btn" data-fptab="following">关注</button>
            <button type="button" class="bk3-nav-btn" data-fptab="mine">我的印迹</button>
            <button type="button" class="bk3-nav-btn" data-fptab="hot">热门</button>
            <button type="button" class="bk3-nav-btn active" data-fptab="latest">最新</button>
          </div>
        </aside>

        <main class="bk3-center">
          <div class="bk3-composer">
            <form id="fp-page-form">
              <textarea class="bk3-textarea" id="fp-page-ta" name="content" maxlength="420" placeholder="${state.user ? "春天留下一条印迹，秋天收获一只同好" : "请先登录后发布印迹"}"></textarea>
              <div class="bk3-composer-bar">
                <div class="bk3-composer-icons">
                  <button type="button" class="bk3-icon-btn" id="btn-fp-page-stk" title="表情包">${svgIcon("smile", 18)}</button>
                  <label class="bk3-icon-btn" title="发图 (最多4张)" style="cursor:pointer;">
                    ${svgIcon("image", 18)}
                    <input type="file" id="fp-img-input" accept="image/*" multiple style="display:none;" />
                  </label>
                  <a href="/discover?tab=random" data-nav class="bk3-icon-btn" title="随机对话">${svgIcon("message", 18)}</a>
                  <button type="button" class="bk3-icon-btn" id="btn-fp-loc-toggle" title="添加地点/世界标签">${svgIcon("link", 18)}</button>
                  <span id="fp-img-lbl" style="font-size:11.5px;color:var(--ink-muted);"></span>
                </div>
                <div class="bk3-composer-right">
                  <span class="bk3-char-left" id="fp-char-left">420</span>
                  <select class="bk3-vis-select" id="fp-vis-select" name="visibility">
                    <option value="public">公开 ∨</option>
                    <option value="friends">仅好友 ∨</option>
                    <option value="private">仅自己 ∨</option>
                  </select>
                  <button class="bk3-pub-btn" type="submit">发布</button>
                </div>
              </div>
              <div id="fp-loc-row" style="display:none;margin-top:8px;">
                <input class="input-field" name="location_tag" placeholder="所在世界 / 地点（如：浙江 · VRC 落日咖啡馆）" style="font-size:12.5px;padding:6px 10px;" />
              </div>
            </form>
          </div>
          <div id="fp-list"></div>
        </main>

        <aside class="bk3-right">
          <div id="bk3-user-card"></div>
          <div class="bk3-rec-card">
            <div class="bk3-rec-head"><span class="bk3-rec-bar"></span>可能感兴趣的社员</div>
            <div id="bk3-rec-list"></div>
          </div>
        </aside>
      </div>
    </div>
  `;

  const ta = document.getElementById("fp-page-ta");
  const charLeft = document.getElementById("fp-char-left");
  ta.oninput = () => {
    charLeft.textContent = String(Math.max(0, 420 - ta.value.length));
  };
  document.getElementById("btn-fp-loc-toggle").onclick = () => {
    const r = document.getElementById("fp-loc-row");
    r.style.display = r.style.display === "none" ? "block" : "none";
  };
  document.getElementById("fp-img-input").onchange = (e) => {
    const n = Math.min(4, e.target.files?.length || 0);
    document.getElementById("fp-img-lbl").textContent = n ? `已选 ${n} 张` : "";
  };
  mountStickerPopover(document.getElementById("btn-fp-page-stk"), ta);

  function fmtRelTime(ts) {
    if (!ts) return "刚刚";
    const d = new Date(String(ts).replace(" ", "T") + (String(ts).includes("Z") ? "" : "Z"));
    const sec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (!Number.isFinite(sec) || sec < 60) return "刚刚";
    if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`;
    if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`;
    return String(ts).slice(0, 10);
  }

  async function loadAndDraw() {
    const data = await api(`/api/footprints?tab=${activeTab}`);
    const fps = data.footprints || [];
    const st = data.myStats || { footprints_count: 0, following_count: 0, followers_count: 0 };
    const recs = data.recommendedUsers || [];

    const uCard = document.getElementById("bk3-user-card");
    if (uCard) {
      if (state.user) {
        uCard.innerHTML = `
          <div class="bk3-user-card">
            <div class="bk3-user-banner" style="${state.user.banner_url ? `background-image:url('${esc(state.user.banner_url)}');` : ""}"></div>
            <div class="bk3-user-av">${avatarHtml(state.user, 60)}</div>
            <a href="/profile" data-nav class="bk3-user-name">${esc(state.user.nickname)}</a>
            <div class="bk3-user-stats">
              <a href="/footprints" data-nav><strong>${st.footprints_count}</strong><span>印迹</span></a>
              <a href="/profile?tab=following" data-nav><strong>${st.following_count}</strong><span>关注</span></a>
              <a href="/profile?tab=followers" data-nav><strong>${st.followers_count}</strong><span>粉丝</span></a>
            </div>
          </div>
        `;
      } else {
        uCard.innerHTML = `
          <div class="bk3-user-card" style="padding:18px;text-align:center;">
            <div style="font-weight:700;margin-bottom:6px;">加入梧桐VRC</div>
            <div style="font-size:12px;color:var(--ink-muted);margin-bottom:12px;">登录后即可发布印迹、关注同好</div>
            <a href="/login" data-nav class="bk3-pub-btn" style="display:inline-block;">立即登录</a>
          </div>
        `;
      }
    }

    const recEl = document.getElementById("bk3-rec-list");
    if (recEl) {
      recEl.innerHTML = recs.length ? recs.map((r) => `
        <div class="bk3-rec-row">
          <a href="/user/${esc(r.username)}" data-nav style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            ${avatarHtml(r, 34)}
            <span style="font-size:13px;font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.nickname)}</span>
          </a>
          <button type="button" class="bk3-follow-btn" data-rec-follow="${esc(r.username)}">+ 关注</button>
        </div>
      `).join("") : `<div style="padding:12px 0;font-size:12px;color:var(--ink-muted);text-align:center;">暂无更多推荐</div>`;
      recEl.querySelectorAll("[data-rec-follow]").forEach((btn) => {
        btn.onclick = async () => {
          if (!state.user) return navigate("/login");
          await api(`/api/users/${encodeURIComponent(btn.dataset.recFollow)}/follow`, { method: "POST" });
          toast("关注成功！");
          loadAndDraw();
        };
      });
    }

    const listEl = document.getElementById("fp-list");
    if (!listEl) return;
    listEl.innerHTML = fps.length ? fps.map((f) => {
      let imgs = [];
      try { imgs = JSON.parse(f.images_json || "[]"); } catch {}
      if (!imgs.length && f.image_url) imgs = [f.image_url];
      const comments = f.comments || [];
      let badges = [];
      try { badges = JSON.parse(f.badges_json || "[]"); } catch {}
      const sealObj = (state.badgesCatalog || []).find((b) => b.id === badges[badges.length - 1]);
      const isOwner = state.user && (state.user.id === f.user_id || state.user.role === "admin");
      const visLabel = f.visibility === "friends" ? "仅好友" : f.visibility === "private" ? "仅自己" : "公开";

      return `
        <article class="bk3-card">
          <div class="bk3-card-top">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
              <a href="/user/${esc(f.username)}" data-nav style="flex-shrink:0;">${avatarHtml(f, 44)}</a>
              <div style="min-width:0;">
                <a href="/user/${esc(f.username)}" data-nav class="bk3-author">${esc(f.nickname)}</a>
                <div class="bk3-submeta">
                  <span>${fmtRelTime(f.created_at)}</span>
                  ${f.location_tag ? `<span>${esc(f.location_tag)}</span>` : ""}
                  ${f.visibility && f.visibility !== "public" ? `<span>· ${visLabel}</span>` : ""}
                  ${isOwner ? ` · <button type="button" class="bk3-link-btn" data-fp-del="${f.id}">删除</button> · <button type="button" class="bk3-link-btn" data-fp-vis="${f.id}" data-curvis="${esc(f.visibility || "public")}">修改权限</button>` : ""}
                </div>
              </div>
            </div>
            ${sealObj ? `<span class="bk3-seal" title="${esc(sealObj.name)}">${sealObj.icon}</span>` : ""}
          </div>

          <div class="bk3-card-body">
            <div>${renderRichContent(f.content, "text")}</div>
            ${imgs.length ? `<div class="bk-fp-gallery" style="margin-top:8px;">${imgs.map((u) => `<img src="${esc(u)}" data-lightbox="${esc(u)}" style="${imgs.length === 1 ? "max-height:220px;" : "width:112px;height:112px;object-fit:cover;"}border-radius:8px;cursor:pointer;" />`).join("")}</div>` : ""}
          </div>

          <div class="bk3-card-footer">
            <button type="button" class="bk3-foot-btn" data-fp-reply-toggle="${f.id}">${svgIcon("message", 15)} <span>${comments.length}</span></button>
            <button type="button" class="bk3-foot-btn ${f.likedByMe ? "liked" : ""}" data-fp-like="${f.id}">${svgIcon("heart", 15)} <span>${f.likes_count}</span></button>
          </div>

          <div class="bk-fp-replies" id="fp-replies-${f.id}" style="margin:0 16px 14px;${comments.length ? "" : "display:none;"}">
            ${(() => {
              const idSet = new Set(comments.map((c) => c.id));
              const childMap = new Map();
              const roots = [];
              for (const c of comments) {
                const pid = Number(c.parent_id || 0);
                if (pid > 0 && idSet.has(pid)) {
                  if (!childMap.has(pid)) childMap.set(pid, []);
                  childMap.get(pid).push(c);
                } else {
                  roots.push(c);
                }
              }
              return roots.map((c) => {
                const subs = childMap.get(c.id) || [];
                return `
                  <div class="bk-fp-reply-row">
                    <strong data-user-card="${esc(c.username)}" style="color:var(--ink);cursor:pointer;">${esc(c.nickname)}：</strong>${renderRichContent(c.content, "text")}
                    <button type="button" class="bk-fp-reply-btn" data-fp-reply-c="${f.id}" data-cid="${c.id}" data-cname="${esc(c.nickname)}">回复</button>
                    ${c.image_url ? `<br><img src="${esc(c.image_url)}" data-lightbox="${esc(c.image_url)}" style="max-height:100px;border-radius:6px;margin-top:4px;cursor:pointer;" />` : ""}
                    ${subs.length ? `
                      <div class="bk-fp-sub-list">
                        ${subs.map((sc) => `
                          <div style="font-size:12.5px;">
                            <strong data-user-card="${esc(sc.username)}" style="color:var(--ink);cursor:pointer;">${esc(sc.nickname)}</strong>
                            ${sc.reply_to_name ? ` 回复 <span class="reply-at">@${esc(sc.reply_to_name)}</span>` : ""}：${renderRichContent(sc.content, "text")}
                            <button type="button" class="bk-fp-reply-btn" data-fp-reply-c="${f.id}" data-cid="${sc.id}" data-cname="${esc(sc.nickname)}">回复</button>
                            ${sc.image_url ? `<br><img src="${esc(sc.image_url)}" data-lightbox="${esc(sc.image_url)}" style="max-height:90px;border-radius:6px;margin-top:4px;cursor:pointer;" />` : ""}
                          </div>
                        `).join("")}
                      </div>
                    ` : ""}
                  </div>
                `;
              }).join("");
            })()}
            <div class="reply-target-bar" id="fp-rt-${f.id}" style="display:none;"></div>
            <form class="fp-c-form" data-fp-cid="${f.id}" style="display:flex;gap:6px;margin-top:${comments.length ? "8px" : "0"};align-items:center;flex-wrap:wrap;">
              <input class="input-field" id="fp-c-in-${f.id}" name="content" placeholder="回复 ${esc(f.nickname)}..." style="padding:5px 8px;font-size:12.5px;flex:1;min-width:140px;" />
              <button type="button" class="btn btn-sm btn-outline fp-c-stk" data-target="fp-c-in-${f.id}">${svgIcon("smile", 14)}</button>
              <label class="upload-chip">${svgIcon("image", 14)} <input type="file" class="fp-c-img" accept="image/*" style="display:none;" /></label>
              <button class="btn btn-sm btn-secondary" type="submit">回复</button>
            </form>
          </div>
        </article>
      `;
    }).join("") : `<div class="bk3-card" style="padding:32px;text-align:center;color:var(--ink-muted);">这里还没有印迹动态~</div>`;

    listEl.querySelectorAll("[data-fp-like]").forEach((b) => (b.onclick = async () => {
      if (!state.user) return navigate("/login");
      await api(`/api/footprints/${b.dataset.fpLike}/like`, { method: "POST" });
      loadAndDraw();
    }));
    listEl.querySelectorAll("[data-fp-del]").forEach((b) => (b.onclick = async () => {
      if (!confirm("确定删除这条印迹吗？")) return;
      await api(`/api/footprints/${b.dataset.fpDel}`, { method: "DELETE" });
      loadAndDraw();
    }));
    listEl.querySelectorAll("[data-fp-vis]").forEach((b) => (b.onclick = async () => {
      const order = ["public", "friends", "private"];
      const next = order[(order.indexOf(b.dataset.curvis) + 1) % order.length];
      await api(`/api/footprints/${b.dataset.fpVis}/visibility`, { method: "POST", body: JSON.stringify({ visibility: next }) });
      toast(`已切换为：${next === "friends" ? "仅好友可见" : next === "private" ? "仅自己可见" : "公开"}`);
      loadAndDraw();
    }));
    listEl.querySelectorAll("[data-fp-reply-toggle]").forEach((b) => (b.onclick = () => {
      const box = document.getElementById(`fp-replies-${b.dataset.fpReplyToggle}`);
      if (!box) return;
      box.style.display = box.style.display === "none" ? "block" : "none";
      if (box.style.display === "block") document.getElementById(`fp-c-in-${b.dataset.fpReplyToggle}`)?.focus();
    }));
    const fpReplyTargets = {};
    listEl.querySelectorAll("[data-fp-reply-c]").forEach((b) => {
      b.onclick = () => {
        const fpId = b.dataset.fpReplyC;
        const box = document.getElementById(`fp-replies-${fpId}`);
        if (box) box.style.display = "block";
        fpReplyTargets[fpId] = { replyToId: Number(b.dataset.cid), name: b.dataset.cname };
        const rtBar = document.getElementById(`fp-rt-${fpId}`);
        if (rtBar) {
          rtBar.style.display = "flex";
          rtBar.innerHTML = `<span>正在回复 <span class="reply-at">@${esc(b.dataset.cname)}</span></span><button type="button" class="bk-fp-reply-btn" data-fp-rt-cancel="${fpId}">取消</button>`;
          rtBar.querySelector(`[data-fp-rt-cancel="${fpId}"]`).onclick = () => {
            delete fpReplyTargets[fpId];
            rtBar.style.display = "none";
            const inp = document.getElementById(`fp-c-in-${fpId}`);
            if (inp) inp.placeholder = "写下你的回复...";
          };
        }
        const inp = document.getElementById(`fp-c-in-${fpId}`);
        if (inp) {
          inp.placeholder = `回复 @${b.dataset.cname}...`;
          inp.focus();
        }
      };
    });
    listEl.querySelectorAll(".fp-c-stk").forEach((b) => mountStickerPopover(b, document.getElementById(b.dataset.target)));
    listEl.querySelectorAll(".fp-c-form").forEach((f) => {
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!state.user) return navigate("/login");
        const fpId = f.dataset.fpCid;
        const file = f.querySelector(".fp-c-img").files[0];
        const image_url = file ? await uploadImageFile(file) : "";
        const target = fpReplyTargets[fpId];
        await api(`/api/footprints/${fpId}/comments`, {
          method: "POST",
          body: JSON.stringify({ content: new FormData(f).get("content"), image_url, reply_to_id: target?.replyToId || 0 }),
        });
        loadAndDraw();
      };
    });
  }

  document.querySelectorAll("[data-fptab]").forEach((b) => {
    b.onclick = () => {
      activeTab = b.dataset.fptab;
      document.querySelectorAll("[data-fptab]").forEach((x) => x.classList.toggle("active", x === b));
      loadAndDraw();
    };
  });

  document.getElementById("fp-page-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!state.user) return navigate("/login");
    const fd = new FormData(e.target);
    const files = [...document.getElementById("fp-img-input").files].slice(0, 4);
    const images = [];
    for (const f of files) images.push(await uploadImageFile(f));
    visibility = document.getElementById("fp-vis-select").value;
    await api("/api/footprints", {
      method: "POST",
      body: JSON.stringify({ mood: "日常", location_tag: fd.get("location_tag"), content: fd.get("content"), images, visibility }),
    });
    e.target.reset();
    charLeft.textContent = "420";
    document.getElementById("fp-img-lbl").textContent = "";
    toast("印迹发布成功！");
    loadAndDraw();
  };

  await loadAndDraw();
}

async function renderVrcPage() {
  const data = await api("/api/vrc");
  const worlds = data.worlds;
  const cats = ["", ...new Set(worlds.map((w) => w.category).filter(Boolean))];
  let activeCat = "";

  function drawVrc() {
    const shown = activeCat ? worlds.filter((w) => w.category === activeCat) : worlds;
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="panel" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px;">
            <div>
              <h1 style="margin:0;font-size:20px;">VRChat 地图馆 (${shown.length} 个自建世界)</h1>
              <p style="margin:4px 0 0;font-size:13px;color:var(--ink-soft);">点击直达 VRChat 地图链接，支持 360° 全景网页沉浸预览与跑图打卡</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a href="/cloudray/" class="btn btn-sm btn-primary">云鳐驿 · 旅客服务</a>
              <a href="/forum" data-nav class="btn btn-sm btn-secondary">去论坛晒跑图合照</a>
              ${state.user?.role === "admin" ? `<a href="/admin" data-nav class="btn btn-sm btn-outline">后台管理 VRC 链接</a>` : ""}
            </div>
          </div>
          <div class="tab-pills">
            ${cats.map((c) => `<button class="tab-pill ${activeCat === c ? "active" : ""}" data-vrccat="${esc(c)}">${c || "全部世界"}</button>`).join("")}
          </div>
          ${state.user ? `
            <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <input class="input-field" id="vrc-auto-in" placeholder="粘贴 VRChat 世界链接或 wrld_... 自动解析收录" style="flex:1;min-width:220px;" />
              <select class="input-field" id="vrc-auto-cat" style="max-width:130px;">
                <option value="休闲聚会">休闲聚会</option><option value="温馨居所">温馨居所</option><option value="奇幻探索">奇幻探索</option><option value="阈限空间">阈限空间</option>
              </select>
              <button type="button" class="btn btn-sm btn-secondary" id="btn-vrc-parse">解析预览</button>
              <button type="button" class="btn btn-sm btn-primary" id="btn-vrc-submit">一键收录</button>
            </div>
            <div id="vrc-parse-preview"></div>
          ` : ""}
        </div>
        <div class="grid-3">
          ${shown
            .map(
              (w) => `
            <div class="game-card">
              <div class="game-cover-wrap">
                <img src="${esc(w.cover_url)}" alt="${esc(w.title)}" />
                <span class="game-badge">${esc(w.category)}</span>
                <span class="game-badge-right">PC / Quest</span>
              </div>
              <div class="game-body">
                <h3 class="game-title">${esc(w.title)}</h3>
                <div class="game-meta">${esc(w.subtitle)} · 访问 ${w.visits_count}</div>
                <p style="font-size:13px;color:var(--ink-soft);margin:4px 0;">${esc(w.description)}</p>
                <div class="game-actions" style="flex-wrap:wrap;">
                  <button class="btn btn-sm btn-primary" data-vrc-go="${w.id}" data-url="${esc(w.world_url)}" style="flex:1;">${svgIcon("external", 13)} 打开 VRC</button>
                  ${w.panorama_url ? `<button class="btn btn-sm btn-outline" data-pano-title="${esc(w.title)}" data-pano-url="${esc(w.panorama_url)}">${svgIcon("globe", 13)} 360°全景</button>` : ""}
                  <button class="btn btn-sm btn-outline" data-vrc-copy="${esc(w.world_url)}" title="复制世界链接">${svgIcon("copy", 13)}</button>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
    document.querySelectorAll("[data-vrccat]").forEach((b) => (b.onclick = () => { activeCat = b.dataset.vrccat; drawVrc(); }));
    document.querySelectorAll("[data-vrc-go]").forEach((b) => {
      b.onclick = async () => {
        await api(`/api/vrc/${b.dataset.vrcGo}/visit`, { method: "POST" });
        window.open(b.dataset.url, "_blank");
      };
    });
    document.querySelectorAll("[data-pano-url]").forEach((b) => {
      b.onclick = () => openPanoramaModal(b.dataset.panoTitle, b.dataset.panoUrl);
    });
    document.querySelectorAll("[data-vrc-copy]").forEach((b) => {
      b.onclick = () => {
        navigator.clipboard?.writeText(b.dataset.vrcCopy);
        toast("VRChat 世界链接已复制！");
      };
    });
    const parseBtn = document.getElementById("btn-vrc-parse");
    if (parseBtn) {
      parseBtn.onclick = async () => {
        const val = document.getElementById("vrc-auto-in").value.trim();
        if (!val) return toast("请先粘贴 VRChat 世界链接或 wrld_ ID");
        try {
          const res = await api(`/api/vrc/parse?input=${encodeURIComponent(val)}`);
          document.getElementById("vrc-parse-preview").innerHTML = `
            <div class="vrc-auto-card" style="margin-top:10px;">
              ${res.cover_url ? `<img class="vrc-auto-thumb" src="${esc(res.cover_url)}" />` : ""}
              <div class="vrc-auto-body">
                <strong>${esc(res.title)}</strong> <span class="board-tag">${esc(res.author || "VRChat")}</span>
                <div style="font-size:12px;color:var(--ink-soft);margin-top:2px;">${esc(res.description)}</div>
              </div>
            </div>`;
        } catch (err) { toast(err.message); }
      };
      document.getElementById("btn-vrc-submit").onclick = async () => {
        const val = document.getElementById("vrc-auto-in").value.trim();
        const cat = document.getElementById("vrc-auto-cat").value;
        if (!val) return toast("请先粘贴 VRChat 世界链接或 wrld_ ID");
        try {
          await api("/api/vrc/submit", { method: "POST", body: JSON.stringify({ input: val, category: cat }) });
          toast("已自动解析并收录到 VRC 地图馆！");
          renderVrcPage();
        } catch (err) { toast(err.message); }
      };
    }
  }
  drawVrc();
}

function renderArcadePage() {
  const allWebglGames = state.games.filter((g) => g.webgl_playable);
  const games3dLarge = state.games.filter((g) => g.dimension === "3D" && !g.webgl_playable);
  const reqPlay = new URLSearchParams(window.location.search).get("play") || "";
  let activeTab = "3d_web";
  let activeWebSlug = allWebglGames.some((g) => g.slug === reqPlay) ? reqPlay : (allWebglGames[0]?.slug || "ember-clock-survivor");
  let activeBuiltin = BUILTIN_GAMES[0].id;
  let playStartMs = Date.now();

  function startPlaytimeTracker(gameId, gameTitle) {
    if (window.__wtPlayTimer) clearInterval(window.__wtPlayTimer);
    playStartMs = Date.now();
    if (state.user) {
      setTimeout(() => {
        if (!document.hidden) {
          api("/api/playtime/heartbeat", {
            method: "POST",
            body: JSON.stringify({ game_id: gameId, game_title: gameTitle, delta_sec: 5 }),
          }).catch(() => {});
        }
      }, 3000);
    }
    window.__wtPlayTimer = setInterval(() => {
      if (!state.user || document.hidden) return;
      api("/api/playtime/heartbeat", {
        method: "POST",
        body: JSON.stringify({ game_id: gameId, game_title: gameTitle, delta_sec: 30 }),
      }).catch(() => {});
    }, 30000);
  }

  function draw() {
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="panel" style="margin-bottom:18px;">
          <h1 style="margin:0 0 10px;font-size:20px;">免费试玩展厅 · 网页即点即玩</h1>
          <div class="tab-pills">
            <button class="tab-pill ${activeTab === "3d_web" ? "active" : ""}" data-atab="3d_web">免费试玩剧场 (${allWebglGames.length}款网页直玩)</button>
            <button class="tab-pill ${activeTab === "mini" ? "active" : ""}" data-atab="mini">休闲小游戏 (4款)</button>
            <button class="tab-pill ${activeTab === "3d_gallery" ? "active" : ""}" data-atab="3d_gallery">大型 3D 世界展馆 (${games3dLarge.length}款)</button>
            <a href="/games" data-nav class="tab-pill">全部 ${state.games.length} 款归档</a>
          </div>
        </div>
        <div id="arcade-tab-body"></div>
      </div>
    `;
    document.querySelectorAll("[data-atab]").forEach((b) => (b.onclick = () => { activeTab = b.dataset.atab; draw(); }));
    const body = document.getElementById("arcade-tab-body");

    if (activeTab === "3d_web") {
      body.innerHTML = `
        <div class="sheet-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div class="tab-pills">
              ${allWebglGames.map((g) => `<button class="tab-pill ${activeWebSlug === g.slug ? "active" : ""}" data-3dslug="${esc(g.slug)}">${esc(g.title_zh)}</button>`).join("")}
            </div>
            <a href="/webgl/${esc(activeWebSlug)}/index.html" target="_blank" class="btn btn-sm btn-primary">${svgIcon("expand", 13)} 新窗口全屏运行</a>
          </div>
          <iframe class="webgl-theater" src="/webgl/${esc(activeWebSlug)}/index.html" allowfullscreen></iframe>
        </div>
      `;
      if (state.user) api("/api/seals/unlock", { method: "POST", body: JSON.stringify({ seal: "explorer_3d" }) }).catch(() => {});
      const gCur = allWebglGames.find((x) => x.slug === activeWebSlug);
      startPlaytimeTracker(activeWebSlug, gCur ? gCur.title_zh : activeWebSlug);
      body.querySelectorAll("[data-3dslug]").forEach((b) => (b.onclick = () => { activeWebSlug = b.dataset["3dslug"]; draw(); }));
    } else if (activeTab === "3d_gallery") {
      body.innerHTML = `<div class="grid-3">${games3dLarge.map(renderGameCard).join("")}</div>`;
    } else {
      body.innerHTML = `
        <div class="sheet-panel">
          <div style="display:flex;justify-content:space-between;margin-bottom:12px;">
            <div class="tab-pills">${BUILTIN_GAMES.map((g) => `<button class="tab-pill ${activeBuiltin === g.id ? "active" : ""}" data-builtin="${g.id}">${g.title}</button>`).join("")}</div>
            <button class="btn btn-sm btn-outline" id="toggle-sfx">${sfx.muted ? `${svgIcon("mute", 13)} 静音` : `${svgIcon("volume", 13)} 音效`}</button>
          </div>
          <div id="arcade-mount"></div>
        </div>
      `;
      document.getElementById("toggle-sfx").onclick = () => { sfx.muted = !sfx.muted; draw(); };
      body.querySelectorAll("[data-builtin]").forEach((b) => (b.onclick = () => { activeBuiltin = b.dataset.builtin; draw(); }));
      const mount = document.getElementById("arcade-mount");
      const curBuiltin = BUILTIN_GAMES.find((x) => x.id === activeBuiltin) || BUILTIN_GAMES[0];
      startPlaytimeTracker(curBuiltin.id, curBuiltin.title);
      const onScore = async (game_id, score, detail_text) => {
        const duration_sec = Math.max(10, Math.round((Date.now() - playStartMs) / 1000));
        playStartMs = Date.now();
        try {
          await api("/api/scores", {
            method: "POST",
            body: JSON.stringify({ game_id, game_title: curBuiltin.title, score, detail_text, duration_sec, result: score >= 100 ? "win" : "completed" }),
          });
          toast(`成绩 ${score} 与游玩记录已同步至个人主页！`);
        } catch {}
      };
      if (activeBuiltin === "nightfall-deduction") mountNightfall(mount, onScore);
      if (activeBuiltin === "ember-clock-arcade") mountEmberSurvivor(mount, onScore);
      if (activeBuiltin === "tidelantern-duel") mountTidelanternDuel(mount, onScore);
      if (activeBuiltin === "cipher-breaker") mountCipherBreaker(mount, onScore);
    }
  }
  draw();
}

function renderGameCard(g) {
  return `
    <div class="game-card">
      <div class="game-cover-wrap" data-game-detail="${esc(g.slug)}" style="cursor:pointer;">
        <img src="${esc(g.cover_url)}" alt="${esc(g.title_zh)}" loading="lazy" />
        <span class="game-badge">${esc(g.dimension)} · ${esc(g.collection)}</span>
        ${g.webgl_playable ? `<span class="game-badge-right">网页可玩</span>` : ""}
      </div>
      <div class="game-body">
        <h3 class="game-title">${esc(g.title_zh)}</h3>
        <div class="game-meta" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span>${g.avg_rating || 5.0} 分 (${g.review_count || 0})</span>
          ${Number(g.price_cny) === 0 ? `<span class="free-badge">免费</span>` : g.webgl_playable ? `<span class="free-badge">免费试玩</span>` : ""}
        </div>
        <div class="game-actions">
          <button class="btn btn-sm btn-outline" data-game-detail="${esc(g.slug)}" style="flex:1;">详情 / 评论</button>
          ${g.webgl_playable ? `<button class="btn btn-sm btn-primary" data-webgl-play="${esc(g.slug)}">免费试玩</button>` : ""}
        </div>
      </div>
    </div>
  `;
}

function renderCommunityGameCard(cg) {
  const firstTag = String(cg.tags || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean)[0] || cg.genre || "";
  const price = Number(cg.price_cny || 0);
  const hasPay = Boolean(cg.pay_url || cg.pay_qr_url);
  const score10 = Number(cg.review_count || 0) > 0 ? (Number(cg.avg_rating || 5) * 2).toFixed(1) : "";
  return `
    <div class="game-card">
      <div class="game-cover-wrap" data-cg-detail="${cg.id}" style="cursor:pointer;">
        <img src="${esc(cg.cover_url || "/assets/kawaii/roles/role_1.png")}" alt="${esc(cg.title)}" loading="lazy" />
        <span class="game-badge">${esc(cg.dimension || "2D")}${firstTag ? ` · ${esc(firstTag)}` : ""}</span>
        <span class="game-badge-right">${score10 ? `★ ${score10}` : "玩家自研"}</span>
      </div>
      <div class="game-body" style="padding:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <div data-cg-detail="${cg.id}" style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;">${esc(cg.title)}</div>
          ${price > 0 ? `<span class="price-badge-paid" style="flex-shrink:0;">¥${price}</span>` : `<span class="free-badge" style="flex-shrink:0;">免费</span>`}
        </div>
        <div style="font-size:11.5px;color:var(--ink-muted);display:flex;align-items:center;gap:4px;margin:2px 0 4px;">
          <span data-user-card="${esc(cg.username)}" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;">${avatarHtml({ avatar_url: cg.author_avatar, avatar_frame: cg.author_frame }, 16)} ${esc(cg.author_name)}</span>
          ${cg.review_count ? `<span>· ${cg.review_count} 评</span>` : ""}
        </div>
        <div style="font-size:11.5px;color:var(--ink-soft);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:32px;">${esc(cg.summary)}</div>
        <div style="display:flex;gap:4px;margin-top:6px;flex-wrap:wrap;">
          ${cg.play_url ? `<button type="button" class="btn btn-sm btn-primary" data-cg-play="${cg.id}" style="flex:1;padding:3px 6px;font-size:11.5px;">在线试玩</button>` : ""}
          <button type="button" class="btn btn-sm btn-outline" data-cg-detail="${cg.id}" style="flex:1;padding:3px 6px;font-size:11.5px;">详情 / 评论</button>
          ${hasPay ? `<button type="button" class="btn btn-sm ${price > 0 && !cg.play_url ? "btn-primary" : "btn-secondary"}" data-cg-pay="${cg.id}" style="padding:3px 7px;font-size:11.5px;">${price > 0 ? `¥${price} 购买` : "赞助"}</button>` : ""}
          <button type="button" class="btn btn-sm ${cg.likedByMe ? "btn-primary" : "btn-outline"}" data-cg-like="${cg.id}" style="padding:3px 7px;font-size:11.5px;">♥ ${cg.likes_count || 0}</button>
          ${state.user && (state.user.id === cg.author_id || state.user.role === "admin") ? `<button type="button" class="btn btn-sm btn-outline" data-cg-del="${cg.id}" style="padding:3px 6px;font-size:11px;">删</button>` : ""}
        </div>
      </div>
    </div>
  `;
}

function bindCommunityGameActions(containerEl, onChanged) {
  if (!containerEl) return;
  containerEl.querySelectorAll("[data-cg-detail]").forEach((el) => {
    el.onclick = () => navigate(`/user-game/${el.dataset.cgDetail}`);
  });
  containerEl.querySelectorAll("[data-cg-play]").forEach((el) => {
    el.onclick = () => navigate(`/user-game/${el.dataset.cgPlay}?play=1`);
  });
  containerEl.querySelectorAll("[data-cg-pay]").forEach((el) => {
    el.onclick = () => {
      const g = (state.communityGames || []).find((x) => x.id === Number(el.dataset.cgPay));
      if (g) openCommunityGamePayModal(g);
    };
  });
  containerEl.querySelectorAll("[data-cg-like]").forEach((el) => {
    el.onclick = async () => {
      if (!state.user) return navigate("/login");
      try {
        const r = await api(`/api/community-games/${el.dataset.cgLike}/like`, { method: "POST" });
        const g = (state.communityGames || []).find((x) => x.id === Number(el.dataset.cgLike));
        if (g) {
          g.likes_count = r.likes_count;
          g.likedByMe = Boolean(r.liked);
        }
        onChanged();
      } catch (err) { toast(err.message); }
    };
  });
  containerEl.querySelectorAll("[data-cg-del]").forEach((el) => {
    el.onclick = async () => {
      if (!confirm("确定删除这款投稿作品吗？")) return;
      await api(`/api/community-games/${el.dataset.cgDel}`, { method: "DELETE" });
      state.communityGames = (state.communityGames || []).filter((x) => x.id !== Number(el.dataset.cgDel));
      toast("已删除作品");
      onChanged();
    };
  });
}

async function renderTapTapGameHub({ type = "official", id = null, slug = null }) {
  try {
    const endpoint = type === "community" ? `/api/community-games/${id}` : `/api/games/${encodeURIComponent(slug)}`;
    const data = await api(endpoint);
    const g = data.game;
    const isCommunity = type === "community";
    const canonicalSlug = isCommunity ? `cg-${g.id}` : g.slug;
    const reviews = data.reviews || [];
    const relatedPosts = data.relatedPosts || [];
    const rs = data.ratingStats || { avg_rating: g.avg_rating || 5.0, score_10: ((g.avg_rating || 5.0) * 2).toFixed(1), total: reviews.length, dist: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };

    const playEmbedUrl = isCommunity
      ? (g.is_html_sandbox ? `/api/community-games/${g.id}/play-html` : (g.play_url || ""))
      : (g.webgl_playable ? `/webgl/${g.slug}/index.html` : "");
    const externalPlayUrl = isCommunity ? (g.is_html_sandbox ? `/api/community-games/${g.id}/play-html` : (g.play_url || "")) : (g.webgl_playable ? `/webgl/${g.slug}/index.html` : "");
    const downloadUrl = isCommunity ? (g.download_url || "") : `/api/download/${g.slug}`;
    const price = Number(g.price_cny || 0);
    const hasPay = isCommunity && Boolean(g.pay_url || g.pay_qr_url);
    const tagsList = String(g.tags || g.genre || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean);

    let activeTab = "reviews";
    let playerOpen = window.location.search.includes("play=1") && Boolean(playEmbedUrl);
    let playCounted = false;
    let selectedRating = 5;
    let reviewImages = [];
    let reviewVideoUrl = "";
    let postImages = [];

    const ratingLabels = { 5: "5星 · 强烈推荐", 4: "4星 · 很好玩", 3: "3星 · 中规中矩", 2: "2星 · 有待改进", 1: "1星 · 不推荐" };

    function renderHub() {
      if (playerOpen && !playCounted && isCommunity) {
        playCounted = true;
        api(`/api/community-games/${g.id}/play`, { method: "POST" }).catch(() => {});
      }
      const root = document.getElementById("main-content");
      root.innerHTML = `
        <div class="container section-block">
          <div style="margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <a href="/games${isCommunity ? "?tab=community" : ""}" data-nav class="btn btn-sm btn-outline">← 返回作品库</a>
            <span style="font-size:12px;color:var(--ink-muted);">TapTap 风格作品详情 · 支持内嵌试玩、图文视频评价与发帖讨论</span>
          </div>

          <div class="tap-hero">
            <img class="tap-cover" src="${esc(g.cover_url || "/assets/kawaii/roles/role_1.png")}" alt="${esc(isCommunity ? g.title : g.title_zh)}" />
            <div>
              <h1 class="tap-title">
                <span>${esc(isCommunity ? g.title : g.title_zh)}</span>
                <span class="board-tag">${esc(g.dimension || "2D")}</span>
                ${price > 0 ? `<span class="price-badge-paid">¥${price}</span>` : `<span class="free-badge">免费</span>`}
              </h1>
              <div style="font-size:13px;color:var(--ink-soft);display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
                ${isCommunity
                  ? `<span data-user-card="${esc(g.username)}" style="cursor:pointer;display:inline-flex;align-items:center;gap:5px;">${avatarHtml({ avatar_url: g.author_avatar, avatar_frame: g.author_frame }, 20)} <strong>${esc(g.author_name)}</strong></span>`
                  : `<span>${esc(g.title_en || g.collection || "梧桐VRC")}</span>`}
                <span>· 热度 ${g.plays_count || 0} 次游玩</span>
                ${isCommunity ? `<span>· ♥ ${g.likes_count || 0} 赞</span>` : ""}
              </div>
              <p style="margin:0 0 12px;font-size:13.5px;line-height:1.65;color:var(--ink-soft);">${esc(isCommunity ? g.summary : (g.summary_zh || "").replace(/2D 2D/g, "2D"))}</p>
              ${tagsList.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">${tagsList.map((t) => `<span class="erp-rank-tag">${esc(t)}</span>`).join("")}</div>` : ""}
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${playEmbedUrl ? `<button type="button" class="btn btn-sm btn-primary" id="tap-toggle-play">${playerOpen ? "收起内嵌试玩" : "▶ 网页内嵌试玩"}</button>` : ""}
                ${externalPlayUrl ? `<a href="${esc(externalPlayUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline">↗ 新窗口打开</a>` : ""}
                ${downloadUrl ? `<a href="${esc(downloadUrl)}" ${isCommunity ? 'target="_blank" rel="noopener"' : ""} class="btn btn-sm btn-outline">⬇ 下载${g.file_size_mb ? ` (${g.file_size_mb} MB)` : ""}</a>` : ""}
                ${hasPay ? `<button type="button" class="btn btn-sm btn-secondary" id="tap-pay-btn">${price > 0 ? `¥${price} 购买` : "赞助作者"}</button>` : ""}
                ${isCommunity ? `<button type="button" class="btn btn-sm ${g.likedByMe ? "btn-primary" : "btn-outline"}" id="tap-like-btn">♥ ${g.likes_count || 0}</button>` : ""}
                <button type="button" class="btn btn-sm btn-outline" id="tap-share-btn">🔗 分享作品</button>
              </div>
            </div>
            <div class="tap-score-box">
              <div style="font-size:11px;color:var(--ink-muted);font-weight:700;">TapTap 评分</div>
              <div class="tap-score-num">${Number(rs.score_10 || 10).toFixed(1)}</div>
              <div class="tap-score-stars">${"★".repeat(Math.round(rs.avg_rating || 5))}${"☆".repeat(5 - Math.round(rs.avg_rating || 5))}</div>
              <div style="font-size:11.5px;color:var(--ink-soft);">${rs.total || 0} 人评价</div>
            </div>
          </div>

          ${playerOpen && playEmbedUrl ? `
            <div class="tap-player-wrap" id="tap-player-stage">
              <div class="tap-player-bar">
                <div style="font-size:13.5px;font-weight:700;">🎮 正在内嵌试玩：${esc(isCommunity ? g.title : g.title_zh)}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-sm btn-outline" id="tap-iframe-reload" style="color:#fff;border-color:#4b5563;">刷新</button>
                  <button type="button" class="btn btn-sm btn-outline" id="tap-iframe-fs" style="color:#fff;border-color:#4b5563;">全屏</button>
                  <a href="${esc(externalPlayUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-primary">↗ 新窗口打开</a>
                  <button type="button" class="btn btn-sm btn-outline" id="tap-iframe-close" style="color:#fff;border-color:#4b5563;">收起</button>
                </div>
              </div>
              <iframe class="tap-player-iframe" id="tap-game-iframe" src="${esc(playEmbedUrl)}" ${g.is_html_sandbox ? 'sandbox="allow-scripts allow-pointer-lock allow-same-origin"' : 'allow="fullscreen; gamepad; autoplay; pointer-lock"'} allowfullscreen></iframe>
              <div class="tap-player-tip">
                <span>提示：若外链游戏页面禁止被站内嵌入（显示空白或拒绝连接），请直接点击右上角「新窗口打开」畅玩。</span>
              </div>
            </div>
          ` : ""}

          <div class="panel">
            <div class="tab-bar" style="margin-bottom:14px;">
              <div class="tab-pills">
                <button class="tab-pill ${activeTab === "reviews" ? "active" : ""}" data-taptab="reviews">玩家评价 (${reviews.length})</button>
                <button class="tab-pill ${activeTab === "forum" ? "active" : ""}" data-taptab="forum">发帖讨论 (${relatedPosts.length})</button>
                <button class="tab-pill ${activeTab === "detail" ? "active" : ""}" data-taptab="detail">作品详情与截图</button>
              </div>
            </div>
            <div id="tap-tab-body"></div>
          </div>
        </div>
      `;

      const togglePlay = document.getElementById("tap-toggle-play");
      if (togglePlay) togglePlay.onclick = () => { playerOpen = !playerOpen; renderHub(); };
      const closePlay = document.getElementById("tap-iframe-close");
      if (closePlay) closePlay.onclick = () => { playerOpen = false; renderHub(); };
      const reloadPlay = document.getElementById("tap-iframe-reload");
      if (reloadPlay) reloadPlay.onclick = () => { const f = document.getElementById("tap-game-iframe"); if (f) f.src = f.src; };
      const fsPlay = document.getElementById("tap-iframe-fs");
      if (fsPlay) fsPlay.onclick = () => { const f = document.getElementById("tap-game-iframe"); if (f?.requestFullscreen) f.requestFullscreen().catch(() => {}); };
      const payBtn = document.getElementById("tap-pay-btn");
      if (payBtn) payBtn.onclick = () => openCommunityGamePayModal(g);
      const likeBtn = document.getElementById("tap-like-btn");
      if (likeBtn) {
        likeBtn.onclick = async () => {
          if (!state.user) return navigate("/login");
          const r = await api(`/api/community-games/${g.id}/like`, { method: "POST" });
          g.likes_count = r.likes_count;
          g.likedByMe = Boolean(r.liked);
          renderHub();
        };
      }
      const tapShareBtn = document.getElementById("tap-share-btn");
      if (tapShareBtn) {
        tapShareBtn.onclick = () => {
          const sUrl = buildShareUrl(isCommunity ? `/user-game/${g.id}` : `/games/${g.slug}`);
          navigator.clipboard?.writeText(`【梧桐VRC】来试玩《${isCommunity ? g.title : g.title_zh}》：${sUrl}`);
          toast("作品分享链接已复制（已自动附带你的邀请码）！");
        };
      }
      root.querySelectorAll("[data-taptab]").forEach((b) => {
        b.onclick = () => { activeTab = b.dataset.taptab; drawTabBody(); root.querySelectorAll("[data-taptab]").forEach((x) => x.classList.toggle("active", x.dataset.taptab === activeTab)); };
      });
      drawTabBody();
    }

    function drawTabBody() {
      const body = document.getElementById("tap-tab-body");
      if (!body) return;
      if (activeTab === "reviews") {
        const total = Math.max(1, rs.total || 0);
        body.innerHTML = `
          <div class="tap-rating-summary">
            <div style="text-align:center;">
              <div class="tap-score-num">${Number(rs.score_10 || 10).toFixed(1)}</div>
              <div class="tap-score-stars">${"★".repeat(Math.round(rs.avg_rating || 5))}${"☆".repeat(5 - Math.round(rs.avg_rating || 5))}</div>
              <div style="font-size:12px;color:var(--ink-muted);">共 ${rs.total || 0} 条评价</div>
            </div>
            <div>
              ${[5, 4, 3, 2, 1].map((star) => {
                const cnt = (rs.dist && rs.dist[star]) || 0;
                const pct = rs.total ? Math.round((cnt / total) * 100) : 0;
                return `<div class="tap-bar-row"><span>${star}★</span><div class="tap-bar-track"><div class="tap-bar-fill" style="width:${pct}%;"></div></div><span style="min-width:28px;text-align:right;">${cnt}</span></div>`;
              }).join("")}
            </div>
          </div>

          <form id="tap-review-form" style="padding:14px;background:var(--paper);border:1px solid var(--border);border-radius:12px;display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <strong style="font-size:13.5px;">你的评分：</strong>
              <div class="tap-star-picker" id="tap-star-picker">
                ${[1, 2, 3, 4, 5].map((s) => `<button type="button" class="tap-star-btn ${s <= selectedRating ? "active" : ""}" data-star="${s}">★</button>`).join("")}
              </div>
              <span id="tap-star-label" style="font-size:12.5px;color:#b44663;font-weight:700;">${ratingLabels[selectedRating]}</span>
            </div>
            <textarea class="input-field" id="tap-rev-ta" name="content" rows="3" placeholder="写下你的游玩体验、攻略心得或建议（支持文字、表情包、图片和视频）..."></textarea>
            <div class="tap-attach-bar">
              <button type="button" class="btn btn-sm btn-outline" id="tap-rev-stk">${svgIcon("smile", 14)} 表情包</button>
              <label class="upload-chip">${svgIcon("image", 14)} <span>上传图片 (${reviewImages.length}/4)</span><input type="file" id="tap-rev-img-in" accept="image/*" multiple style="display:none;" /></label>
              <label class="upload-chip">${svgIcon("video", 14)} <span>上传视频 (≤15MB)</span><input type="file" id="tap-rev-vid-in" accept="video/mp4,video/webm,video/ogg" style="display:none;" /></label>
              <button type="button" class="btn btn-sm btn-outline" id="tap-rev-vid-link">${svgIcon("link", 14)} 视频链接</button>
              <button class="btn btn-sm btn-primary" type="submit" style="margin-left:auto;">发布评价 (+5积分)</button>
            </div>
            ${(reviewImages.length || reviewVideoUrl) ? `
              <div class="tap-attach-preview">
                ${reviewImages.map((img, i) => `<div class="tap-attach-chip"><img src="${esc(img)}" /><button type="button" class="tap-attach-rm" data-rm-rev-img="${i}">×</button></div>`).join("")}
                ${reviewVideoUrl ? `<div class="tap-attach-chip">🎬 已附带视频 <button type="button" class="tap-attach-rm" id="tap-rm-rev-vid">×</button></div>` : ""}
              </div>
            ` : ""}
          </form>

          <div>
            ${reviews.map((r) => {
              let imgs = [];
              try { imgs = JSON.parse(r.images_json || "[]"); } catch {}
              if (!imgs.length && r.image_url) imgs = [r.image_url];
              return `
                <div class="tap-review-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span data-user-card="${esc(r.username)}" style="cursor:pointer;">${avatarHtml(r, 34)}</span>
                      <div>
                        <div style="font-weight:700;font-size:13.5px;">
                          <span data-user-card="${esc(r.username)}" style="cursor:pointer;">${esc(r.nickname)}</span>
                          ${r.equipped_title ? `<span class="title-chip" style="margin-left:4px;">${esc(r.equipped_title)}</span>` : ""}
                        </div>
                        <div style="font-size:12px;color:#f59e0b;">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)} <span style="color:var(--ink-muted);margin-left:6px;">${esc(r.created_at)}</span></div>
                      </div>
                    </div>
                    ${state.user && (state.user.id === r.user_id || state.user.role === "admin") ? `<button type="button" class="btn btn-sm btn-outline" data-del-rev="${r.id}" style="padding:2px 8px;">删除</button>` : ""}
                  </div>
                  ${r.content ? `<div style="margin-top:8px;font-size:13.5px;line-height:1.65;">${renderRichContent(r.content, "text")}</div>` : ""}
                  ${imgs.length ? `<div class="tap-review-media">${imgs.map((src) => `<img src="${esc(src)}" data-lightbox="${esc(src)}" loading="lazy" />`).join("")}</div>` : ""}
                  ${r.video_url ? `<video class="tap-review-video" src="${esc(r.video_url)}" controls playsinline preload="metadata"></video>` : ""}
                </div>
              `;
            }).join("") || `<div class="empty-box">还没有玩家评价，快来抢沙发吧！</div>`}
          </div>
        `;

        mountStickerPopover(document.getElementById("tap-rev-stk"), document.getElementById("tap-rev-ta"));
        document.getElementById("tap-rev-vid-link").onclick = () => openVideoInsertModal(document.getElementById("tap-rev-ta"));
        body.querySelectorAll("[data-star]").forEach((b) => {
          b.onclick = () => {
            selectedRating = Number(b.dataset.star);
            body.querySelectorAll("[data-star]").forEach((x) => x.classList.toggle("active", Number(x.dataset.star) <= selectedRating));
            const lbl = document.getElementById("tap-star-label");
            if (lbl) lbl.textContent = ratingLabels[selectedRating];
          };
        });
        document.getElementById("tap-rev-img-in").onchange = async (e) => {
          const files = [...(e.target.files || [])].slice(0, 4 - reviewImages.length);
          for (const f of files) {
            try {
              const url = await uploadImageFile(f);
              reviewImages.push(url);
            } catch (err) { toast(err.message); }
          }
          drawTabBody();
        };
        document.getElementById("tap-rev-vid-in").onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            toast("视频上传中，请稍候...");
            reviewVideoUrl = await uploadVideoFile(f);
            toast("视频已上传！");
            drawTabBody();
          } catch (err) { toast(err.message); }
        };
        body.querySelectorAll("[data-rm-rev-img]").forEach((b) => {
          b.onclick = () => { reviewImages.splice(Number(b.dataset.rmRevImg), 1); drawTabBody(); };
        });
        const rmVid = document.getElementById("tap-rm-rev-vid");
        if (rmVid) rmVid.onclick = () => { reviewVideoUrl = ""; drawTabBody(); };

        document.getElementById("tap-review-form").onsubmit = async (e) => {
          e.preventDefault();
          if (!state.user) return navigate("/login");
          const content = document.getElementById("tap-rev-ta").value.trim();
          try {
            await api(`/api/games/${encodeURIComponent(canonicalSlug)}/reviews`, {
              method: "POST",
              body: JSON.stringify({ rating: selectedRating, content, images: reviewImages, image_url: reviewImages[0] || "", video_url: reviewVideoUrl }),
            });
            toast("评价已发布！+5 积分");
            renderTapTapGameHub({ type, id, slug });
          } catch (err) { toast(err.message); }
        };
        body.querySelectorAll("[data-del-rev]").forEach((b) => {
          b.onclick = async () => {
            await api(`/api/games/${encodeURIComponent(canonicalSlug)}/reviews/${b.dataset.delRev}`, { method: "DELETE" });
            toast("评价已删除");
            renderTapTapGameHub({ type, id, slug });
          };
        });
      } else if (activeTab === "forum") {
        body.innerHTML = `
          <form id="tap-post-form" style="padding:14px;background:var(--paper);border:1px solid var(--border);border-radius:12px;display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
            <strong style="font-size:14px;">发起游戏讨论帖（同步展示于论坛板块）</strong>
            <input class="input-field" name="title" placeholder="帖子标题（至少 2 个字）" required />
            <textarea class="input-field" id="tap-post-ta" name="content" rows="3" placeholder="分享攻略、实况截图、视频或组队想法..." required></textarea>
            <div class="tap-attach-bar">
              <button type="button" class="btn btn-sm btn-outline" id="tap-post-stk">${svgIcon("smile", 14)} 表情包</button>
              <label class="upload-chip">${svgIcon("image", 14)} <span>上传图片 (${postImages.length}/4)</span><input type="file" id="tap-post-img-in" accept="image/*" multiple style="display:none;" /></label>
              <button type="button" class="btn btn-sm btn-outline" id="tap-post-vid">${svgIcon("video", 14)} 插入/上传视频</button>
              <button class="btn btn-sm btn-primary" type="submit" style="margin-left:auto;">发布讨论帖 (+10积分)</button>
            </div>
            ${postImages.length ? `
              <div class="tap-attach-preview">
                ${postImages.map((img, i) => `<div class="tap-attach-chip"><img src="${esc(img)}" /><button type="button" class="tap-attach-rm" data-rm-post-img="${i}">×</button></div>`).join("")}
              </div>
            ` : ""}
          </form>
          <div>
            ${relatedPosts.map((p) => `
              <div class="post-row" data-open-post="${p.id}" style="cursor:pointer;">
                <div class="post-row-body">
                  <div class="post-row-title">${esc(p.title)}</div>
                  <div class="post-row-meta">
                    <span>${esc(p.author_name)}</span>
                    <span>${esc(p.created_at)}</span>
                    <span>${p.likes_count || 0} 赞 · ${p.replies_count || 0} 回复</span>
                  </div>
                </div>
              </div>
            `).join("") || `<div class="empty-box">暂无讨论帖，快来发布第一篇攻略或感想吧！</div>`}
          </div>
        `;
        mountStickerPopover(document.getElementById("tap-post-stk"), document.getElementById("tap-post-ta"));
        document.getElementById("tap-post-vid").onclick = () => openVideoInsertModal(document.getElementById("tap-post-ta"));
        document.getElementById("tap-post-img-in").onchange = async (e) => {
          const files = [...(e.target.files || [])].slice(0, 4 - postImages.length);
          for (const f of files) {
            try { postImages.push(await uploadImageFile(f)); } catch (err) { toast(err.message); }
          }
          drawTabBody();
        };
        body.querySelectorAll("[data-rm-post-img]").forEach((b) => {
          b.onclick = () => { postImages.splice(Number(b.dataset.rmPostImg), 1); drawTabBody(); };
        });
        body.querySelectorAll("[data-open-post]").forEach((el) => {
          el.onclick = () => navigate(`/forum/${el.dataset.openPost}`);
        });
        document.getElementById("tap-post-form").onsubmit = async (e) => {
          e.preventDefault();
          if (!state.user) return navigate("/login");
          const fd = new FormData(e.target);
          try {
            await api("/api/forum/posts", {
              method: "POST",
              body: JSON.stringify({
                board_slug: "guides",
                game_slug: canonicalSlug,
                title: fd.get("title"),
                content: fd.get("content"),
                content_format: "text",
                tags: isCommunity ? g.title : g.title_zh,
                images: postImages,
              }),
            });
            toast("讨论帖已发布！+10 积分");
            renderTapTapGameHub({ type, id, slug });
          } catch (err) { toast(err.message); }
        };
      } else {
        const shots = Array.isArray(g.screenshots) ? g.screenshots : [];
        body.innerHTML = `
          <h3 style="margin:0 0 8px;">作品简介</h3>
          <p style="line-height:1.75;color:var(--ink-soft);white-space:pre-wrap;">${esc(isCommunity ? g.summary : (g.summary_zh || "").replace(/2D 2D/g, "2D"))}</p>
          ${shots.length ? `
            <h3 style="margin:16px 0 8px;">实机截图</h3>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${shots.map((s) => `<img src="${esc(s)}" data-lightbox="${esc(s)}" style="width:180px;height:110px;object-fit:cover;border-radius:8px;cursor:pointer;border:1px solid var(--border);" />`).join("")}
            </div>
          ` : ""}
        `;
      }
    }

    renderHub();
  } catch {
    navigate("/games");
  }
}

function renderGamesPage() {
  const collections = [...new Set(state.games.map((g) => g.collection))];
  const reqTab = new URLSearchParams(window.location.search).get("tab");
  let activeCol = reqTab === "community" ? "__community__" : "";
  let query = "";

  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" id="games-page-root">
      <div class="white-card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <h1 id="games-total-title" style="margin:0;font-size:20px;">全部作品归档</h1>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input class="input-field" id="games-search" value="" placeholder="搜索作品或作者..." style="max-width:220px;" />
            <button type="button" class="btn btn-sm btn-primary" id="btn-games-upload">+ 上传我的游戏 (+25点)</button>
          </div>
        </div>
        <div class="tab-pills" id="games-tab-pills" style="margin-top:12px;"></div>
      </div>
      <div id="games-list-container"></div>
    </div>
  `;

  function drawResults() {
    const rootEl = document.getElementById("games-page-root");
    if (!rootEl) return;
    const communityList = state.communityGames || [];
    const q = query.trim().toLowerCase();

    const filteredCommunity = communityList.filter((cg) => {
      const isFreeCg = Boolean(cg.play_url) || (Boolean(cg.download_url) && Number(cg.price_cny || 0) === 0);
      const colOk = activeCol === "" || activeCol === "__community__" || (activeCol === "__free__" && isFreeCg);
      if (!colOk) return false;
      if (!q) return true;
      return [cg.title, cg.summary, cg.author_name, cg.genre, cg.dimension].some((v) => String(v || "").toLowerCase().includes(q));
    });

    const filteredStudio = state.games.filter((g) => {
      if (activeCol === "__community__") return false;
      const colOk = activeCol === "__free__" ? (g.webgl_playable || Number(g.price_cny) === 0) : (!activeCol || g.collection === activeCol);
      if (!colOk) return false;
      if (!q) return true;
      return [g.title_zh, g.title_en, g.collection].some((v) => String(v || "").toLowerCase().includes(q));
    });

    const totalAll = state.games.length + communityList.length;
    const freeTotal = state.games.filter((g) => g.webgl_playable || Number(g.price_cny) === 0).length
      + communityList.filter((cg) => cg.play_url || cg.download_url).length;

    const titleEl = document.getElementById("games-total-title");
    if (titleEl) titleEl.textContent = `全部作品归档 (${filteredStudio.length + filteredCommunity.length} 款)`;

    const pillsEl = document.getElementById("games-tab-pills");
    if (pillsEl) {
      pillsEl.innerHTML = `
        <button class="tab-pill ${activeCol === "" ? "active" : ""}" data-col="">全部 (${totalAll})</button>
        <button class="tab-pill ${activeCol === "__community__" ? "active" : ""}" data-col="__community__">玩家自研 (${communityList.length})</button>
        <button class="tab-pill ${activeCol === "__free__" ? "active" : ""}" data-col="__free__">免费试玩 (${freeTotal})</button>
        ${collections.map((c) => `<button class="tab-pill ${activeCol === c ? "active" : ""}" data-col="${esc(c)}">${esc(c)}</button>`).join("")}
      `;
      pillsEl.querySelectorAll("[data-col]").forEach((b) => {
        b.onclick = () => { activeCol = b.dataset.col; drawResults(); };
      });
    }

    const listEl = document.getElementById("games-list-container");
    if (!listEl) return;

    if (activeCol === "__community__") {
      listEl.innerHTML = filteredCommunity.length
        ? `<div class="grid-4">${filteredCommunity.map(renderCommunityGameCard).join("")}</div>`
        : `<div class="white-card" style="text-align:center;padding:32px;color:var(--ink-muted);">
            <div style="margin-bottom:10px;">${q ? "没有找到匹配的社员投稿作品" : "还没有社员投稿作品，快来发布第一款吧~"}</div>
            <button type="button" class="btn btn-sm btn-primary" id="btn-games-upload-empty">+ 上传我的游戏 (+25点)</button>
          </div>`;
    } else if (activeCol === "" || activeCol === "__free__") {
      if (filteredCommunity.length > 0) {
        listEl.innerHTML = `
          <div style="margin-bottom:22px;">
            <h2 style="font-size:16px;margin:0 0 12px;color:var(--ink);">玩家自研投稿 (${filteredCommunity.length})</h2>
            <div class="grid-4">${filteredCommunity.map(renderCommunityGameCard).join("")}</div>
          </div>
          ${filteredStudio.length ? `
            <div>
              <h2 style="font-size:16px;margin:0 0 12px;color:var(--ink);">站长自研与收录 (${filteredStudio.length})</h2>
              <div class="grid-4">${filteredStudio.map(renderGameCard).join("")}</div>
            </div>
          ` : ""}
        `;
      } else if (filteredStudio.length > 0) {
        listEl.innerHTML = `<div class="grid-4">${filteredStudio.map(renderGameCard).join("")}</div>`;
      } else {
        listEl.innerHTML = `<div class="white-card" style="text-align:center;padding:32px;color:var(--ink-muted);">没有找到匹配的作品</div>`;
      }
    } else {
      listEl.innerHTML = filteredStudio.length
        ? `<div class="grid-4">${filteredStudio.map(renderGameCard).join("")}</div>`
        : `<div class="white-card" style="text-align:center;padding:32px;color:var(--ink-muted);">没有找到匹配的作品</div>`;
    }

    bindCommunityGameActions(listEl, drawResults);
    const emptyUpBtn = document.getElementById("btn-games-upload-empty");
    if (emptyUpBtn) {
      emptyUpBtn.onclick = () => {
        if (!state.user) return navigate("/login");
        openUploadGameModal(() => drawResults());
      };
    }
  }

  document.getElementById("games-search").oninput = (e) => { query = e.target.value; drawResults(); };
  document.getElementById("btn-games-upload").onclick = () => {
    if (!state.user) return navigate("/login");
    openUploadGameModal(() => drawResults());
  };

  drawResults();

  api("/api/community-games").then((res) => {
    if (!document.getElementById("games-page-root") || !Array.isArray(res?.games)) return;
    state.communityGames = res.games;
    drawResults();
  }).catch(() => {});

  if (window.__wtGamesCgListener) window.removeEventListener("wt:new_community_game", window.__wtGamesCgListener);
  window.__wtGamesCgListener = () => {
    if (document.getElementById("games-page-root")) drawResults();
  };
  window.addEventListener("wt:new_community_game", window.__wtGamesCgListener);
}

async function renderForumPage(postId = null) {
  if (postId) {
    const data = await api(`/api/forum/posts/${postId}`);
    const p = data.post;
    let postImgs = [];
    try { postImgs = JSON.parse(p.images_json || "[]"); } catch {}
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="white-card">
          <a href="/forum" data-nav class="btn btn-sm btn-outline" style="margin-bottom:12px;">← 返回论坛</a>
          <h1 style="margin:0 0 10px;">${esc(p.title)}</h1>
          <div style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-soft);margin-bottom:14px;">
            ${avatarHtml(p, 32)} <a href="/user/${esc(p.username)}" data-nav style="font-weight:700;">${esc(p.author_name)}</a> · ${esc(p.board_name)}
          </div>
          <div class="forum-html-body" style="padding:14px;background:var(--paper);border:1px solid var(--border-ink);margin-bottom:12px;">${renderRichContent(p.content, p.content_format || "text")}</div>
          ${postImgs.map((u) => `<img src="${esc(u)}" data-lightbox="${esc(u)}" style="max-height:180px;margin-right:8px;cursor:pointer;" />`).join("")}
          <div style="margin:12px 0;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm ${p.likedByMe ? "btn-primary" : "btn-outline"}" id="btn-like-post">${svgIcon("heart", 13)} 点赞 (${p.likes_count})</button>
            <button class="btn btn-sm ${p.favoritedByMe ? "btn-favorited" : "btn-outline"}" id="btn-fav-post">${svgIcon("bookmark", 13)} ${p.favoritedByMe ? "已收藏" : "收藏"} (${p.favorites_count || 0})</button>
          </div>
          <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;" />
          <h3>回复 (${data.replies.length})</h3>
          ${(() => {
            const allReplies = data.replies || [];
            const idSet = new Set(allReplies.map((r) => r.id));
            const childMap = new Map();
            const roots = [];
            for (const r of allReplies) {
              const pid = Number(r.parent_id || 0);
              if (pid > 0 && idSet.has(pid)) {
                if (!childMap.has(pid)) childMap.set(pid, []);
                childMap.get(pid).push(r);
              } else {
                roots.push(r);
              }
            }
            return roots.map((r, idx) => {
              const subs = childMap.get(r.id) || [];
              return `
                <div class="reply-floor-card">
                  <div class="reply-floor-head">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span data-user-card="${esc(r.username)}" style="cursor:pointer;">${avatarHtml(r, 26)}</span>
                      <strong data-user-card="${esc(r.username)}" style="cursor:pointer;">${esc(r.author_name)}</strong>
                      <span class="board-tag">#${idx + 1}楼</span>
                      <span style="font-size:11.5px;color:var(--ink-muted);">${esc(r.created_at)}</span>
                    </div>
                    <button type="button" class="btn btn-sm btn-outline" data-forum-reply-id="${r.id}" data-forum-reply-name="${esc(r.author_name)}" style="padding:2px 8px;font-size:11.5px;">回复</button>
                  </div>
                  <div>${renderRichContent(r.content, "text")}</div>
                  ${r.image_url ? `<br><img src="${esc(r.image_url)}" data-lightbox="${esc(r.image_url)}" style="max-height:140px;margin-top:6px;border-radius:6px;cursor:pointer;" />` : ""}
                  ${subs.length ? `
                    <div class="reply-sub-list">
                      ${subs.map((sr) => `
                        <div class="reply-sub-row">
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                            <div>
                              <strong data-user-card="${esc(sr.username)}" style="cursor:pointer;">${esc(sr.author_name)}</strong>
                              ${sr.reply_to_name ? ` 回复 <span class="reply-at">@${esc(sr.reply_to_name)}</span>` : ""}：${renderRichContent(sr.content, "text")}
                            </div>
                            <button type="button" class="bk-fp-reply-btn" data-forum-reply-id="${sr.id}" data-forum-reply-name="${esc(sr.author_name)}">回复</button>
                          </div>
                          ${sr.image_url ? `<img src="${esc(sr.image_url)}" data-lightbox="${esc(sr.image_url)}" style="max-height:100px;margin-top:4px;border-radius:6px;cursor:pointer;" />` : ""}
                        </div>
                      `).join("")}
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("") || `<div class="empty-box">暂无回复，快来抢沙发~</div>`;
          })()}
          <div class="reply-target-bar" id="forum-reply-target" style="display:none;"></div>
          <form id="reply-form" style="display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap;">
            <input class="input-field" id="reply-ta" name="content" placeholder="发表你的看法..." style="flex:1;min-width:180px;" />
            <button type="button" class="btn btn-sm btn-outline" id="btn-reply-stk">${svgIcon("smile", 14)}</button>
            <label class="upload-chip">${svgIcon("image", 14)} <input type="file" id="reply-img-input" accept="image/*" style="display:none;" /></label>
            <button class="btn btn-primary" type="submit">回复</button>
          </form>
        </div>
      </div>
    `;
    mountStickerPopover(document.getElementById("btn-reply-stk"), document.getElementById("reply-ta"));
    document.getElementById("btn-like-post").onclick = async () => { await api(`/api/forum/posts/${postId}/like`, { method: "POST" }); renderForumPage(postId); };
    document.getElementById("btn-fav-post").onclick = async () => {
      if (!state.user) return navigate("/login");
      const r = await api(`/api/forum/posts/${postId}/favorite`, { method: "POST" });
      toast(r.favorited ? "已加入个人收藏夹" : "已取消收藏");
      renderForumPage(postId);
    };
    let replyTarget = null;
    document.querySelectorAll("[data-forum-reply-id]").forEach((b) => {
      b.onclick = () => {
        replyTarget = { id: Number(b.dataset.forumReplyId), name: b.dataset.forumReplyName };
        const rtEl = document.getElementById("forum-reply-target");
        if (rtEl) {
          rtEl.style.display = "flex";
          rtEl.innerHTML = `<span>正在回复 <span class="reply-at">@${esc(replyTarget.name)}</span></span><button type="button" class="bk-fp-reply-btn" id="forum-rt-cancel">取消回复</button>`;
          document.getElementById("forum-rt-cancel").onclick = () => {
            replyTarget = null;
            rtEl.style.display = "none";
            const ta = document.getElementById("reply-ta");
            if (ta) ta.placeholder = "发表你的看法...";
          };
        }
        const ta = document.getElementById("reply-ta");
        if (ta) {
          ta.placeholder = `回复 @${replyTarget.name}...`;
          ta.scrollIntoView({ behavior: "smooth", block: "center" });
          ta.focus({ preventScroll: true });
        }
      };
    });
    document.getElementById("reply-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return navigate("/login");
      const file = document.getElementById("reply-img-input").files[0];
      const image_url = file ? await uploadImageFile(file) : "";
      await api(`/api/forum/posts/${postId}/replies`, {
        method: "POST",
        body: JSON.stringify({ content: new FormData(e.target).get("content"), image_url, reply_to_id: replyTarget?.id || 0 }),
      });
      renderForumPage(postId);
    };
    return;
  }
  const postsRes = await api("/api/forum/posts");
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="white-card">
        <div class="card-header"><h1 style="margin:0;font-size:20px;">全部论坛帖子</h1><a href="/" data-nav class="btn btn-sm btn-primary">返回主页发帖</a></div>
        ${postsRes.posts.map((p) => `<div class="post-row" data-open-post="${p.id}"><strong>${p.is_pinned ? `<span class="pin-tag">置顶</span> ` : ""}${esc(p.title)}</strong> <small style="color:var(--ink-muted);">· ${esc(p.author_name)} · ${p.replies_count} 回复</small></div>`).join("")}
      </div>
    </div>
  `;
  document.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
}

function renderStorePage() {
  return renderStoreHub({ state, api, toast, esc, avatarHtml, navigate });
}

function renderSupportPage() {
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="white-card" style="max-width:600px;">
        <h1 style="margin-top:0;">联系我们 (${esc(state.siteConfig.supportEmail)})</h1>
        <form id="support-form" style="display:flex;flex-direction:column;gap:10px;">
          <input class="input-field" name="name" placeholder="您的称呼" required />
          <input class="input-field" name="email" type="email" placeholder="联系邮箱" required />
          <textarea class="input-field" name="message" rows="4" placeholder="请描述您的问题或建议..." required></textarea>
          <button class="btn btn-primary" type="submit">提交留言</button>
        </form>
      </div>
    </div>
  `;
  document.getElementById("support-form").onsubmit = async (e) => {
    e.preventDefault();
    const res = await api("/api/support", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    toast(res.message);
    e.target.reset();
  };
}

function renderLegalPage(type) {
  const cfg = state.siteConfig;
  const titles = { terms: "服务条款", privacy: "隐私政策", refund: "退款政策" };
  document.getElementById("main-content").innerHTML = `<div class="container section-block"><div class="white-card"><h1>${titles[type] || "条款"}</h1><p>本站点（${esc(cfg.domain)}）由 ${esc(cfg.studioName)} 运营，客服邮箱：${esc(cfg.supportEmail)}。</p></div></div>`;
}

function renderForgotPasswordPage() {
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" style="max-width:440px;">
      <div class="white-card">
        <h1 style="margin-top:0;font-size:21px;">邮箱验证码找回密码</h1>
        <p style="font-size:13px;color:var(--ink-soft);margin-top:0;">输入您注册时绑定的邮箱，获取 6 位验证码后即可重置密码。</p>
        <form id="forgot-reset-form" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:8px;">
            <input class="input-field" id="fp-email" name="email" type="email" placeholder="注册邮箱" required style="flex:1;" />
            <button type="button" class="btn btn-sm btn-secondary" id="btn-send-code" style="white-space:nowrap;">获取验证码</button>
          </div>
          <input class="input-field" name="code" inputmode="numeric" maxlength="6" placeholder="6 位邮箱验证码" required />
          <input class="input-field" name="newPassword" type="password" minlength="8" placeholder="新密码 (至少 8 位)" required />
          <input class="input-field" name="confirmPassword" type="password" minlength="8" placeholder="确认新密码" required />
          <button class="btn btn-primary" type="submit">确认重置密码</button>
        </form>
        <div style="margin-top:12px;font-size:13px;">
          <a href="/login" data-nav style="color:var(--ink-soft);">${svgIcon("arrowLeft", 13)} 返回登录</a>
        </div>
      </div>
    </div>
  `;

  let cdTimer = null;
  const sendBtn = document.getElementById("btn-send-code");
  const emailInput = document.getElementById("fp-email");
  sendBtn.onclick = async () => {
    const email = emailInput.value.trim();
    if (!email.includes("@")) return toast("请先输入有效的注册邮箱");
    sendBtn.disabled = true;
    try {
      const res = await api("/api/auth/forgot-password/send", { method: "POST", body: JSON.stringify({ email }) });
      toast(res.message || "验证码已发送");
      let left = res.retry_after_sec || 60;
      sendBtn.textContent = `${left}s 后重发`;
      cdTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(cdTimer);
          sendBtn.disabled = false;
          sendBtn.textContent = "获取验证码";
        } else {
          sendBtn.textContent = `${left}s 后重发`;
        }
      }, 1000);
    } catch (err) {
      toast(err.message);
      sendBtn.disabled = false;
    }
  };

  document.getElementById("forgot-reset-form").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const newPassword = fd.get("newPassword");
    if (newPassword !== fd.get("confirmPassword")) return toast("两次输入的新密码不一致");
    try {
      const res = await api("/api/auth/forgot-password/reset", {
        method: "POST",
        body: JSON.stringify({ email: fd.get("email"), code: fd.get("code"), newPassword }),
      });
      toast(res.message || "密码重置成功！");
      if (cdTimer) clearInterval(cdTimer);
      navigate("/login");
    } catch (err) { toast(err.message); }
  };
}

function buildShareUrl(path = window.location.pathname) {
  const url = new URL(path, window.location.origin);
  if (state.user?.invite_code) url.searchParams.set("invite", state.user.invite_code);
  return url.toString();
}

function renderAuthPage(mode) {
  const urlInvite = new URLSearchParams(window.location.search).get("invite") || localStorage.getItem("wt_pending_invite") || "";
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" style="max-width:460px;">
      <div class="white-card">
        <h1 style="margin-top:0;margin-bottom:6px;">${mode === "register" ? "30 秒极速入社" : "社员登录"}</h1>
        ${mode === "register" ? `<p style="margin:0 0 14px;font-size:13px;color:var(--ink-muted);">只需基础账号信息；粘贴 VRChat 主页链接或 ID 即可自动解析名片。</p>` : ""}
        <form id="auth-page-form" style="display:flex;flex-direction:column;gap:10px;">
          ${mode === "register" ? `
            <input class="input-field" name="username" placeholder="用户名（3-24 位英文/数字/下划线）" required />
            <input class="input-field" name="email" type="email" placeholder="绑定邮箱（用于找回密码）" required />
            <input class="input-field" name="password" type="password" placeholder="密码（至少 6 位）" required />
            <div style="display:flex;flex-direction:column;gap:6px;">
              <input class="input-field" id="reg-vrc-input" name="vrc_input" placeholder="VRChat 主页链接或 ID（选填 · 粘贴自动解析）" autocomplete="off" />
              <div id="reg-vrc-preview" style="display:none;padding:10px;background:var(--paper);border:1px solid var(--border);border-radius:8px;font-size:12.5px;"></div>
            </div>
            <input type="hidden" name="vrc_profile_url" id="reg-vrc-url" />
            <input type="hidden" name="vrc_name" id="reg-vrc-name" />
            <input type="hidden" name="vrc_rank" id="reg-vrc-rank" />
            <input type="hidden" name="bio" id="reg-vrc-bio" />
            <input type="hidden" name="avatar_url" id="reg-vrc-avatar" />
            ${urlInvite ? `
              <div style="font-size:12.5px;color:var(--accent);font-weight:600;background:var(--paper);padding:7px 10px;border-radius:6px;border:1px solid var(--border);">
                已自动填入邀请码：<code>${esc(urlInvite)}</code>（注册双方各得点数）
              </div>
              <input type="hidden" name="invite_code" value="${esc(urlInvite)}" />
            ` : `
              <details style="font-size:12.5px;color:var(--ink-muted);">
                <summary style="cursor:pointer;user-select:none;">有邀请码？点击填写（双方各得点数奖励）</summary>
                <input class="input-field" name="invite_code" placeholder="输入邀请码（选填）" style="margin-top:6px;" />
              </details>
            `}
          ` : `<input class="input-field" name="account" placeholder="用户名或邮箱" required /><input class="input-field" name="password" type="password" placeholder="密码" required />`}
          <button class="btn btn-primary" type="submit" style="margin-top:4px;">${mode === "register" ? "注册并进入主页" : "登录"}</button>
        </form>
        ${mode === "login" ? `<div style="margin-top:12px;text-align:right;"><a href="/forgot-password" data-nav style="font-size:13px;color:var(--accent);">忘记密码？通过邮箱找回</a></div>` : ""}
      </div>
    </div>
  `;

  if (mode === "register") {
    const vrcInput = document.getElementById("reg-vrc-input");
    const previewEl = document.getElementById("reg-vrc-preview");
    let parseTimer = null;
    let lastQuery = "";

    const runAutoParse = async (val) => {
      const q = String(val || "").trim();
      if (!q || q === lastQuery) {
        if (!q) {
          previewEl.style.display = "none";
          document.getElementById("reg-vrc-url").value = "";
          document.getElementById("reg-vrc-name").value = "";
          document.getElementById("reg-vrc-rank").value = "";
          document.getElementById("reg-vrc-bio").value = "";
          document.getElementById("reg-vrc-avatar").value = "";
        }
        return;
      }
      if (!/(usr_|wrld_|avtr_|grp_|vrchat\.com\/|vrc\.group\/)/i.test(q)) {
        previewEl.style.display = "none";
        return;
      }
      lastQuery = q;
      previewEl.style.display = "block";
      previewEl.innerHTML = `<span style="color:var(--ink-muted);">正在解析 VRChat 名片…</span>`;
      try {
        const res = await api(`/api/vrc/parse?input=${encodeURIComponent(q)}`);
        if (!res.ok) {
          previewEl.innerHTML = `<span style="color:var(--ink-muted);">${esc(res.error || "未识别到有效链接")}</span>`;
          return;
        }
        document.getElementById("reg-vrc-url").value = res.web_url || "";
        document.getElementById("reg-vrc-name").value = res.name || "";
        document.getElementById("reg-vrc-rank").value = res.rank || "User";
        document.getElementById("reg-vrc-bio").value = res.description || "";
        document.getElementById("reg-vrc-avatar").value = res.image_url || "";
        previewEl.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;">
            ${res.image_url ? `<img src="${esc(res.image_url)}" alt="VRC" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1px solid var(--border);" />` : `<div style="width:40px;height:40px;border-radius:50%;background:var(--accent-soft);color:var(--accent);display:flex;align-items:center;justify-content:center;font-weight:800;">VRC</div>`}
            <div style="min-width:0;flex:1;">
              <div style="font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(res.name || res.id)}</div>
              <div style="color:var(--ink-muted);font-size:11.5px;">已识别 ${esc(res.type === "user" ? "用户" : res.type)} · <code>${esc(res.id)}</code></div>
            </div>
          </div>
        `;
      } catch {
        previewEl.innerHTML = `<span style="color:var(--ink-muted);">解析暂不可用，注册时仍会保留你的链接</span>`;
      }
    };

    vrcInput.addEventListener("input", () => {
      clearTimeout(parseTimer);
      parseTimer = setTimeout(() => runAutoParse(vrcInput.value), 350);
    });
    vrcInput.addEventListener("paste", () => {
      setTimeout(() => runAutoParse(vrcInput.value), 50);
    });
  }

  document.getElementById("auth-page-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api(mode === "register" ? "/api/auth/register" : "/api/auth/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
      if (mode === "register") {
        state.unreadMessages = 1;
        state.unreadNotifications = 1;
      }
      connectEventStream();
      toast(mode === "register" ? "欢迎加入梧桐VRC！站长给你发了一条欢迎私信~" : "登录成功！");
      renderHeader();
      navigate(mode === "register" ? "/profile?onboarding=1" : "/");
    } catch (err) { toast(err.message); }
  };
}

async function exportProfileCardPng(u, badges = []) {
  const c = document.createElement("canvas");
  c.width = 720;
  c.height = 920;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FAF7F2";
  ctx.fillRect(0, 0, 720, 920);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(28, 28, 664, 864);
  ctx.strokeStyle = "#E8E0D7";
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 664, 864);

  const grad = ctx.createLinearGradient(28, 28, 692, 230);
  grad.addColorStop(0, "#D95B7A");
  grad.addColorStop(1, "#7C3AED");
  ctx.fillStyle = grad;
  ctx.fillRect(28, 28, 664, 200);

  const coverSrc = u.swipe_cover_url || u.banner_url || "";
  if (coverSrc) {
    try {
      const bImg = await new Promise((resolve, reject) => {
        const i = new Image();
        i.crossOrigin = "anonymous";
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = coverSrc;
      });
      ctx.drawImage(bImg, 28, 28, 664, 200);
    } catch {}
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(124, 228, 58, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = "#FCE7F3";
  ctx.fillRect(66, 170, 116, 116);
  if (u.avatar_url) {
    try {
      const aImg = await new Promise((resolve, reject) => {
        const i = new Image();
        i.crossOrigin = "anonymous";
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = u.avatar_url;
      });
      ctx.drawImage(aImg, 66, 170, 116, 116);
    } catch {}
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(124, 228, 58, 0, Math.PI * 2);
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = "#2C272B";
  ctx.font = "bold 34px sans-serif";
  ctx.fillText(String(u.nickname || u.username), 66, 330);
  ctx.fillStyle = "#7D7278";
  ctx.font = "20px monospace";
  ctx.fillText(`@${u.username}  ·  Lv.${u.level || 1}  ·  UID ${u.uid_code || 100000 + u.id}`, 66, 365);

  if (u.vrc_name) {
    ctx.fillStyle = "#D95B7A";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(`VRChat: ${u.vrc_name} (${u.vrc_status || "Join Me"} · ${u.vrc_rank || "User"})`, 66, 412);
  }

  ctx.fillStyle = "#B44663";
  ctx.font = "bold 22px sans-serif";
  const headline = String(u.swipe_headline || u.signature || "热爱 VRChat 与独立游戏的探索者");
  ctx.fillText(`“${headline.slice(0, 26)}”`, 66, 462);

  ctx.fillStyle = "#4A4348";
  ctx.font = "20px sans-serif";
  const bioText = String(u.bio || u.signature || "");
  let y = 504;
  for (let i = 0; i < bioText.length && y < 620; i += 26) {
    ctx.fillText(bioText.slice(i, i + 26), 66, y);
    y += 30;
  }

  ctx.fillStyle = "#6F6259";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(`全站排行：积分 #${u.rank_points || "-"} · 魅力 #${u.rank_charm || "-"} · 时长 #${u.rank_playtime || "-"} · 象棋 #${u.rank_xiangqi || "-"}`, 66, 650);

  ctx.fillStyle = "#FAF7F2";
  ctx.fillRect(60, 676, 600, 110);
  ctx.strokeStyle = "#E8E0D7";
  ctx.strokeRect(60, 676, 600, 110);
  const fanGrad = ctx.createLinearGradient(80, 696, 200, 736);
  fanGrad.addColorStop(0, "#ff3d8b");
  fanGrad.addColorStop(0.5, "#f59e0b");
  fanGrad.addColorStop(1, "#3b82f6");
  const cols = [
    ["粉丝", String(u.followers_count || 0), fanGrad],
    ["好友", String(u.friends_count || 0), "#2C272B"],
    ["积分", String(u.points || 0), "#D95B7A"],
    ["魅力", String(u.charm || 0), "#2C272B"],
  ];
  cols.forEach(([k, v, col], idx) => {
    const cx = 135 + idx * 150;
    ctx.fillStyle = col;
    ctx.font = "bold 28px monospace";
    ctx.textAlign = "center";
    ctx.fillText(v, cx, 726);
    ctx.fillStyle = "#7D7278";
    ctx.font = "18px sans-serif";
    ctx.fillText(k, cx, 761);
  });

  ctx.textAlign = "left";
  ctx.fillStyle = "#7D7278";
  ctx.font = "17px sans-serif";
  const swipeTags = [u.swipe_mbti, u.swipe_looking_for, u.swipe_active_time].filter(Boolean).join(" · ");
  if (swipeTags) ctx.fillText(`划卡标签：${swipeTags.slice(0, 34)}`, 66, 822);

  ctx.fillStyle = "#9C9096";
  ctx.font = "18px monospace";
  ctx.fillText(`梧桐VRC · wutongplay.top/user/${u.username}`, 66, 864);

  const a = document.createElement("a");
  a.download = `wutong_card_${u.username}.png`;
  a.href = c.toDataURL("image/png");
  a.click();
  toast("名片图已保存！");
}

async function openUserMiniCard(username) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-backdrop" id="mc-bg"><div class="mini-card-box" style="padding:28px;text-align:center;color:var(--ink-muted);">加载名片中...</div></div>`;
  document.getElementById("mc-bg").onclick = (e) => { if (e.target.id === "mc-bg") root.innerHTML = ""; };
  try {
    const data = await api(`/api/users/${encodeURIComponent(username)}`);
    const u = data.user;
    let badges = [];
    try { badges = JSON.parse(u.badges_json || "[]"); } catch {}
    const coverImg = u.swipe_cover_url || u.banner_url || "";
    const coverStyle = coverImg ? `style="background-image:url('${esc(coverImg)}');cursor:pointer;"` : "";
    const coverClass = `mini-card-cover ${coverImg ? "" : `theme-${esc(u.profile_theme || "twilight_city")}`}`;
    const isSelf = state.user && state.user.username === u.username;

    const mcPhotos = [];
    const addPhoto = (src) => { if (src && !mcPhotos.includes(src) && mcPhotos.length < 4) mcPhotos.push(src); };
    addPhoto(u.swipe_cover_url);
    addPhoto(u.banner_url);
    for (const fp of (data.footprints || [])) {
      try { JSON.parse(fp.images_json || "[]").forEach(addPhoto); } catch {}
    }
    for (const po of (data.posts || [])) {
      try { JSON.parse(po.images_json || "[]").forEach(addPhoto); } catch {}
    }

    const swipeTags = [
      u.swipe_mbti ? `MBTI · ${u.swipe_mbti}` : "",
      u.swipe_active_time || "",
      ...(String(u.swipe_looking_for || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean)),
      ...(String(u.favorite_tags || "").split(/[,，/\s]+/).filter(Boolean).slice(0, 3)),
    ].filter(Boolean).slice(0, 6);

    const cardUrl = buildShareUrl(`/user/${u.username}?card=1`);
    const ranks = [
      { label: `🏆 积分 #${u.rank_points || "-"}`, n: u.rank_points || 999 },
      { label: `🌸 魅力 #${u.rank_charm || "-"}`, n: u.rank_charm || 999 },
      { label: `⏱ 时长 #${u.rank_playtime || "-"}`, n: u.rank_playtime || 999 },
      { label: `♟ 象棋 #${u.rank_xiangqi || "-"}`, n: u.rank_xiangqi || 999 },
    ];

    root.innerHTML = `
      <div class="modal-backdrop" id="mc-bg">
        <div class="mini-card-box">
          <div class="${coverClass}" ${coverStyle} ${coverImg ? `data-lightbox="${esc(coverImg)}"` : ""}>
            <div class="profile-card-cover-badges" onclick="event.stopPropagation()">
              <span class="profile-cover-pill">Lv.${u.level || 1}${u.is_online ? " · 在线" : ""}</span>
              ${u.vrc_name ? `<span class="profile-cover-pill">${esc(u.vrc_status || "Join Me")}</span>` : ""}
              <button type="button" class="profile-cover-pill" id="mc-close" style="border:none;cursor:pointer;">×</button>
            </div>
          </div>
          <div style="padding:0 18px 18px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:8px;">
              <div class="profile-card-avatar" style="margin-top:-36px;">${avatarHtml(u, 70)}</div>
              <div style="display:flex;gap:6px;align-items:center;">
                <span class="title-chip">${esc(u.equipped_title || "社员")}</span>
                ${u.is_vip ? `<span class="vip-badge">VIP</span>` : ""}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:18px;color:var(--ink);">${esc(u.nickname)}</strong>
              <span style="font-size:12px;color:var(--ink-muted);">@${esc(u.username)} · UID ${u.uid_code || 100000 + u.id}</span>
            </div>
            ${u.vrc_name ? `<div style="font-size:12px;color:var(--accent);font-weight:700;margin-top:4px;">VRC: ${esc(u.vrc_name)} · ${esc(u.vrc_rank || "User")} · ${esc(u.vrc_device || "PCVR")}</div>` : ""}

            <div class="mc-social-bar">
              <div><div class="mc-fans-shimmer">${u.followers_count || 0}</div><div class="mc-social-lbl">粉丝</div></div>
              <div><div style="font-family:var(--font-mono);font-weight:800;font-size:16px;color:var(--ink);">${u.friends_count || 0}</div><div class="mc-social-lbl">好友</div></div>
              <div><div style="font-family:var(--font-mono);font-weight:800;font-size:16px;color:var(--ink);">${u.following_count || 0}</div><div class="mc-social-lbl">关注</div></div>
            </div>

            <div class="mc-rank-strip">
              ${ranks.map((r) => `<span class="mc-rank-pill ${r.n <= 3 ? "top" : ""}">${r.label}</span>`).join("")}
            </div>

            <div class="mc-swipe-box">
              <div class="mc-swipe-quote">${esc(u.swipe_headline || u.signature || "这个人很神秘，还没有写划卡破冰语~")}</div>
              ${u.bio ? `<div style="font-size:12.5px;color:var(--ink-soft);line-height:1.5;">${esc(u.bio)}</div>` : ""}
              ${swipeTags.length ? `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;">${swipeTags.map((t) => `<span class="erp-rank-tag">${esc(t)}</span>`).join("")}</div>` : ""}
            </div>

            ${mcPhotos.length ? `
              <div class="mc-photo-strip">
                ${mcPhotos.map((src) => `<img src="${esc(src)}" data-lightbox="${esc(src)}" alt="用户照片" loading="lazy" />`).join("")}
              </div>
            ` : ""}

            <div class="mini-card-stats" style="grid-template-columns:repeat(4,1fr);">
              <div><div style="font-family:var(--font-mono);font-weight:800;color:var(--accent);">${u.points || 0}</div><div style="font-size:11px;color:var(--ink-muted);">积分</div></div>
              <div><div style="font-family:var(--font-mono);font-weight:800;color:var(--ink);">${u.charm || 0}</div><div style="font-size:11px;color:var(--ink-muted);">魅力</div></div>
              <div><div style="font-family:var(--font-mono);font-weight:800;color:var(--ink);">${formatPlaytime(u.playtime_seconds)}</div><div style="font-size:11px;color:var(--ink-muted);">时长</div></div>
              <div><div style="font-family:var(--font-mono);font-weight:800;color:var(--ink);">${u.xiangqi_elo ?? 1200}</div><div style="font-size:11px;color:var(--ink-muted);">象棋</div></div>
            </div>

            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <a href="/user/${esc(u.username)}" data-nav id="mc-go-profile" class="btn btn-sm btn-primary" style="flex:1;justify-content:center;">进入主页</a>
              ${!isSelf ? `<a href="/messages/${esc(u.username)}" data-nav id="mc-go-dm" class="btn btn-sm btn-outline">私信</a>` : ""}
              ${!isSelf && state.user ? `<button type="button" class="btn btn-sm btn-outline" id="mc-block-btn" style="color:${u.is_blocked ? "var(--danger)" : "var(--ink-muted)"};">${u.is_blocked ? "已拉黑 · 取消" : "拉黑"}</button>` : ""}
            </div>

            <div class="mc-share-panel">
              <div style="font-size:11.5px;color:var(--ink-muted);margin-bottom:6px;font-weight:700;">多种分享形式：</div>
              <div class="mc-share-grid">
                <button type="button" class="btn btn-sm btn-outline" id="mc-save-png">🖼 保存名片图</button>
                <button type="button" class="btn btn-sm btn-outline" id="mc-copy-link">🔗 复制链接</button>
                <button type="button" class="btn btn-sm btn-outline" id="mc-copy-text">📋 复制名片文案</button>
                <button type="button" class="btn btn-sm btn-outline" id="mc-toggle-qr">📱 扫码分享</button>
                <button type="button" class="btn btn-sm btn-outline" id="mc-copy-embed">🧩 嵌入代码</button>
                ${navigator.share ? `<button type="button" class="btn btn-sm btn-secondary" id="mc-native-share">📤 系统分享</button>` : ""}
              </div>
              <div class="mc-qr-box" id="mc-qr-box" style="display:none;">
                <img src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(cardUrl)}" alt="名片二维码" style="width:140px;height:140px;border-radius:8px;border:1px solid var(--border);" />
                <div style="font-size:11.5px;color:var(--ink-muted);margin-top:6px;">微信 / QQ / 手机浏览器扫码直达名片</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.getElementById("mc-bg").onclick = (e) => { if (e.target.id === "mc-bg") root.innerHTML = ""; };
    document.getElementById("mc-close").onclick = () => (root.innerHTML = "");
    document.getElementById("mc-go-profile").onclick = () => (root.innerHTML = "");
    const dmEl = document.getElementById("mc-go-dm");
    if (dmEl) dmEl.onclick = () => (root.innerHTML = "");
    const mcBlockBtn = document.getElementById("mc-block-btn");
    if (mcBlockBtn) {
      mcBlockBtn.onclick = async () => {
        if (!u.is_blocked && !confirm(`确定拉黑 ${u.nickname} 吗？拉黑后将解除关注/好友关系并屏蔽其私信。`)) return;
        const r = await api(`/api/users/${encodeURIComponent(u.username)}/block`, { method: "POST" });
        toast(r.blocked ? `已拉黑 ${u.nickname}` : `已取消拉黑 ${u.nickname}`);
        openUserMiniCard(u.username);
      };
    }
    document.getElementById("mc-save-png").onclick = () => exportProfileCardPng(u, badges);
    document.getElementById("mc-copy-link").onclick = () => {
      navigator.clipboard?.writeText(cardUrl);
      toast("名片分享链接已复制！");
    };
    document.getElementById("mc-copy-text").onclick = () => {
      const shareTxt = `【梧桐VRC · 社员名片】\n${u.nickname} (@${u.username})\n粉丝 ${u.followers_count || 0} · 好友 ${u.friends_count || 0} · 积分榜 #${u.rank_points || "-"}\n${u.vrc_name ? `VRC: ${u.vrc_name}\n` : ""}破冰语：${u.swipe_headline || u.signature || "欢迎来找我玩~"}\n名片直达：${cardUrl}`;
      navigator.clipboard?.writeText(shareTxt);
      toast("QQ/群聊名片文案已复制！");
    };
    document.getElementById("mc-toggle-qr").onclick = () => {
      const qr = document.getElementById("mc-qr-box");
      if (qr) qr.style.display = qr.style.display === "none" ? "block" : "none";
    };
    document.getElementById("mc-copy-embed").onclick = () => {
      const code = `<a href="${cardUrl}" target="_blank">【梧桐VRC】${u.nickname} 的个人名片（粉丝 ${u.followers_count || 0} · 积分 #${u.rank_points || "-"}）</a>`;
      navigator.clipboard?.writeText(code);
      toast("HTML 嵌入代码已复制！");
    };
    const nativeBtn = document.getElementById("mc-native-share");
    if (nativeBtn) {
      nativeBtn.onclick = () => {
        navigator.share({ title: `${u.nickname} 的梧桐VRC名片`, text: u.swipe_headline || u.signature || "来看看我的社员名片~", url: cardUrl }).catch(() => {});
      };
    }
  } catch (err) {
    root.innerHTML = "";
    toast(err?.message || "加载名片失败");
  }
}

async function renderProfilePage(publicUsername = null) {
  const isSelf = !publicUsername || (state.user && state.user.username === publicUsername);
  if (!publicUsername && !state.user) return navigate("/login");
  const data = !publicUsername ? await api("/api/auth/me") : await api(`/api/users/${publicUsername}`);
  const u = data.user;
  let badges = [];
  try { badges = JSON.parse(u.badges_json || "[]"); } catch {}
  const winRate = u.matches_count > 0 ? Math.round((u.wins_count / u.matches_count) * 100) : 0;
  const maxGameSec = Math.max(1, ...(data.gameStats || []).map((g) => g.total_sec));
  const isOnboarding = isSelf && window.location.search.includes("onboarding=1");
  const reqTab = new URLSearchParams(window.location.search).get("tab") || "";
  let activeTab = isOnboarding ? "settings" : (["records", "seals", "favorites", "activity", "friends", "followers", "following", "guestbook", "settings"].includes(reqTab) ? reqTab : "records");
  let vrcLiveFetched = false;
  let vrcLiveData = null;

  function drawProfile() {
    const heroStyle = u.banner_url ? `style="background-image:url('${esc(u.banner_url)}')"` : "";
    const heroClass = `profile-hero ${u.banner_url ? "has-banner" : `theme-${esc(u.profile_theme || "twilight_city")}`}`;
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        ${isSelf && (isOnboarding || !u.banner_url) ? `
          <div class="onboarding-card">
            <div>
              <strong style="font-size:14.5px;">欢迎入站！定制你的专属个人主页</strong>
              <div style="font-size:12.5px;color:var(--ink-soft);margin-top:2px;">上传个性头像、自定义头图 Banner、填写简介与 VRChat 名片，让同好一眼认识你~</div>
            </div>
            <button type="button" class="btn btn-sm btn-primary" id="btn-go-dressup">去设置头像与头图</button>
          </div>
        ` : ""}
        <div class="profile-card-shell">
          <div class="profile-card-cover ${u.banner_url ? "" : `theme-${esc(u.profile_theme || "twilight_city")}`}" ${heroStyle}>
            <div class="profile-card-cover-badges">
              <span class="profile-cover-pill">Lv.${u.level || 1} · UID ${u.uid_code || 100000 + u.id}</span>
              ${u.vrc_name ? `<span class="profile-cover-pill" id="profile-vrc-cover-pill">VRC: ${esc(u.is_online ? (u.vrc_status || "在线") : "不在线")}</span>` : ""}
            </div>
          </div>
          <div class="profile-card-body">
            <div class="profile-card-top-row">
              <div style="display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;">
                <div class="profile-card-avatar">${avatarHtml(u, 88)}</div>
                <div style="padding-top:8px;">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <h1 style="margin:0;font-size:23px;color:var(--ink);">${esc(u.nickname)}</h1>
                    ${isSelf ? `<button type="button" class="btn btn-sm btn-outline" id="btn-quick-rename" style="padding:2px 8px;font-size:11.5px;">✏️ 改名字</button>` : ""}
                    ${u.is_vip ? `<span class="vip-badge">VIP</span>` : ""}
                    <span class="title-chip">${esc(u.equipped_title || "见习社员")}</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--ink-muted);margin-top:3px;">@${esc(u.username)} · ${esc(u.guild_name || "梧桐VRC")}</div>
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:8px;">
                ${!isSelf ? `
                  <button class="btn btn-sm ${u.friend_status === "friends" ? "btn-outline" : "btn-primary"}" id="btn-vrc-friend" ${u.friend_status === "pending_sent" ? "disabled" : ""}>${svgIcon(u.friend_status === "friends" ? "userCheck" : "userPlus", 14)} ${u.friend_status === "friends" ? (u.is_mutual ? "互关好友 ✓" : "好友 ✓") : u.friend_status === "pending_sent" ? "已发好友申请" : u.friend_status === "pending_received" ? "同意好友申请" : "申请加 VRC 好友"}</button>
                  <button class="btn btn-sm ${u.is_following ? "btn-outline" : "btn-secondary"}" id="btn-follow-user">${u.is_mutual ? "互相关注" : u.is_following ? "已关注" : "关注"}</button>
                  <a href="/messages/${esc(u.username)}" data-nav class="btn btn-sm btn-outline">${svgIcon("mail", 14)} 发私信</a>
                  <button class="btn btn-sm btn-primary" id="btn-send-flower">${svgIcon("flower", 14)} 送礼物</button>
                  ${state.user ? `<button type="button" class="btn btn-sm btn-outline" id="btn-block-user" style="color:${u.is_blocked ? "var(--danger)" : "var(--ink-muted)"};">${u.is_blocked ? "已拉黑 · 取消" : "拉黑"}</button>` : ""}
                ` : ""}
                <button type="button" class="btn btn-sm btn-primary" id="btn-show-card">${svgIcon("user", 14)} 展示名片卡</button>
                <button class="btn btn-sm btn-outline" id="btn-copy-profile">${svgIcon("copy", 14)} 复制主页</button>
                ${isSelf ? `<button class="btn btn-sm btn-outline" id="btn-logout-user">${svgIcon("logout", 14)} 退出登录</button>` : ""}
              </div>
            </div>
            <p style="margin:6px 0 10px;font-size:13.5px;color:var(--ink-soft);">${esc(u.signature || u.bio)}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button type="button" class="profile-follow-btn" data-jump-ptab="friends">好友 ${u.friends_count || 0}</button>
              <button type="button" class="profile-follow-btn" data-jump-ptab="following">关注 ${u.following_count || 0}</button>
              <button type="button" class="profile-follow-btn" data-jump-ptab="followers">粉丝 ${u.followers_count || 0}</button>
              ${u.vrc_name ? `<span class="board-tag">VRC: ${esc(u.vrc_name)}</span>` : ""}
            </div>
          </div>
        </div>

        <div class="profile-kpi-strip">
          <div class="kpi-card">
            <div class="kpi-label">${svgIcon("trophy", 14)} 社员积分</div>
            <div class="kpi-val">${u.points} <small style="font-size:12px;font-weight:600;color:var(--ink-muted);">/ ${u.points_cap || 5000}</small></div>
            <div class="kpi-sub">积分榜 第 ${u.rank_points || 1} 名</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">${svgIcon("clock", 14)} 累计游玩时长</div>
            <div class="kpi-val">${formatPlaytime(u.playtime_seconds)}</div>
            <div class="kpi-sub">共 ${u.matches_count || 0} 局 · 时长榜 第 ${u.rank_playtime || 1} 名</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">${svgIcon("flower", 14)} 魅力人气</div>
            <div class="kpi-val">${u.charm || 0}</div>
            <div class="kpi-sub">空间访问 ${u.profile_views || 0} · 魅力榜 第 ${u.rank_charm || 1} 名</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">${svgIcon("seal", 14)} 印记与胜率</div>
            <div class="kpi-val">${badges.length}/10</div>
            <div class="kpi-sub">胜率 ${winRate}% (${u.wins_count || 0} 胜)</div>
          </div>
        </div>

        ${(() => {
          const pc = state.profileCompletion;
          const claimable = (pc?.items || []).filter((it) => it.done && !it.claimed);
          const claimablePts = claimable.reduce((s, it) => s + (it.reward || 0), 0);
          if (!isSelf || !pc || (pc.pct >= 100 && claimablePts <= 0)) return "";
          return `
          <div class="prof-reward-banner">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong style="font-size:14px;color:var(--ink);">完善主页与划卡资料 · 领最高 +${pc.maxPoints} 社员积分</strong>
                <span style="font-size:12px;color:var(--ink-muted);margin-left:8px;">已完成 ${pc.doneCount}/${pc.totalCount} (${pc.pct}%)</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${claimablePts > 0 ? `<button type="button" class="btn btn-sm btn-primary" id="btn-claim-profile-rewards">立即领取 +${claimablePts} 积分</button>` : ""}
                <button type="button" class="btn btn-sm ${claimablePts > 0 ? "btn-outline" : "btn-primary"}" id="btn-jump-edit-reward">${pc.pct < 100 ? "立即编辑领积分" : "编辑资料"}</button>
              </div>
            </div>
            <div class="prof-reward-pills">
              ${(pc.items || []).map((it) => {
                const cls = it.claimed ? "done" : it.done ? "claimable" : "";
                const lbl = it.claimed
                  ? `✓ ${it.title} (已领 +${it.reward}点)`
                  : it.done
                  ? `可领 · ${it.title} (+${it.reward}点)`
                  : `${it.title} (+${it.reward}点)`;
                return `<button type="button" class="prof-reward-chip ${cls}" data-reward-key="${esc(it.key)}" data-reward-claimable="${it.done && !it.claimed ? "1" : "0"}">${esc(lbl)}</button>`;
              }).join("")}
            </div>
          </div>`;
        })()}

        <div class="forum-main-grid">
          <div class="main-col">
            <div class="panel">
              <div class="tab-bar">
                <div class="tab-pills">
                  <button class="tab-pill ${activeTab === "records" ? "active" : ""}" data-ptab="records">战绩与游玩时长</button>
                  <button class="tab-pill ${activeTab === "seals" ? "active" : ""}" data-ptab="seals">印记与荣誉</button>
                  <button class="tab-pill ${activeTab === "favorites" ? "active" : ""}" data-ptab="favorites">收藏夹 (${(data.favoritePosts || []).length})</button>
                  <button class="tab-pill ${activeTab === "activity" ? "active" : ""}" data-ptab="activity">动态与帖子</button>
                  <button class="tab-pill ${activeTab === "friends" ? "active" : ""}" data-ptab="friends">好友 (${u.friends_count || 0})</button>
                  <button class="tab-pill ${activeTab === "following" ? "active" : ""}" data-ptab="following">关注 (${u.following_count || 0})</button>
                  <button class="tab-pill ${activeTab === "followers" ? "active" : ""}" data-ptab="followers">粉丝 (${u.followers_count || 0})</button>
                  <button class="tab-pill ${activeTab === "guestbook" ? "active" : ""}" data-ptab="guestbook">空间留言板 (${(data.guestbook || []).length})</button>
                  ${isSelf ? `<button class="tab-pill ${activeTab === "settings" ? "active" : ""}" data-ptab="settings">装扮与设置</button>` : ""}
                </div>
              </div>
              <div id="profile-tab-body" style="padding-top:10px;"></div>
            </div>
          </div>

          <aside class="side-col">
            ${(u.vrc_name || u.vrc_profile_url || isSelf) ? (() => {
              const rankMap = { "Trusted User": "vrc-rank-trusted", "Known User": "vrc-rank-known", "User": "vrc-rank-user", "New User": "vrc-rank-new", "Visitor": "vrc-rank-visitor" };
              const rc = rankMap[u.vrc_rank] || "vrc-rank-user";
              const initLbl = u.is_online ? (u.vrc_status === "Do Not Disturb" ? "勿扰" : (u.vrc_status || "在线")) : "不在线";
              const dc = vrcStatusColor(u.is_online ? u.vrc_status : "offline", initLbl);
              return `
              <div class="panel" id="vrc-live-box">
                <div class="panel-head">
                  <h3 class="panel-title">VRChat 实时状态</h3>
                  ${u.vrc_name ? `<button type="button" class="btn btn-sm btn-outline" id="btn-copy-vrc" style="padding:2px 8px;font-size:11.5px;">${svgIcon("copy", 12)} 复制 ID</button>` : ""}
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span style="font-weight:700;font-size:14.5px;">${esc(u.vrc_name || "未绑定 VRC 昵称")}</span>
                  ${u.is_online ? `<span class="online-dot" title="当前在线"></span>` : ""}
                </div>
                <div class="vrc-card-strip">
                  <span class="vrc-rank ${rc}">${esc(u.vrc_rank || "User")}</span>
                  <span class="board-tag" id="profile-vrc-status-badge" style="display:inline-flex;align-items:center;gap:5px;"><span class="vrc-status-dot" style="background:${dc};"></span>${esc(initLbl)}</span>
                  <span class="board-tag">${esc(u.vrc_device || "PCVR")}</span>
                </div>
                <div id="vrc-live-extra" style="font-size:12px;color:var(--ink-soft);margin-top:6px;">
                  ${u.vrc_status_desc ? `<div>签名状态：${esc(u.vrc_status_desc)}</div>` : ""}
                  ${u.vrc_current_world ? `<div>所在世界：${esc(u.vrc_current_world)}</div>` : ""}
                </div>
                ${isSelf ? `
                  <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">
                    <div style="font-size:11.5px;color:var(--ink-muted);margin-bottom:6px;">一键切换 VRC 状态：</div>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px;">
                      ${[["Join Me", "Join Me"], ["Active", "Active"], ["Ask Me", "Ask Me"], ["Do Not Disturb", "勿扰"]].map(([val, lbl]) => `
                        <button type="button" class="btn btn-sm ${(u.vrc_status || "Join Me") === val ? "btn-primary" : "btn-outline"}" data-q-vrcst="${val}" style="padding:2px 8px;font-size:11.5px;">${lbl}</button>
                      `).join("")}
                    </div>
                    <div style="display:flex;gap:6px;">
                      <input class="input-field" id="q-vrc-world" value="${esc(u.vrc_current_world || "")}" placeholder="当前世界名或 wrld_ 链接" style="font-size:12px;padding:4px 8px;" />
                      <button type="button" class="btn btn-sm btn-outline" id="q-vrc-save" style="flex-shrink:0;">更新</button>
                    </div>
                  </div>
                ` : ""}
                ${(u.vrc_profile_url || u.vrc_name) ? `<a href="${esc(u.vrc_profile_url || `https://vrchat.com/home/search/${encodeURIComponent(u.vrc_name)}`)}" target="_blank" class="btn btn-sm btn-secondary" style="width:100%;margin-top:10px;">${svgIcon("external", 13)} 去 VRChat 加好友</a>` : ""}
              </div>`;
            })() : ""}

            <div class="panel">
              <div class="panel-head"><h3 class="panel-title">社员档案</h3></div>
              <div style="font-size:13px;display:flex;flex-direction:column;gap:8px;color:var(--ink-soft);">
                <div><strong>UID：</strong><span style="font-family:var(--font-mono);">${u.uid_code || 100000 + u.id}</span></div>
                ${isSelf && u.invite_code ? `<div><strong>我的邀请码：</strong><span style="font-family:var(--font-mono);font-weight:700;color:var(--accent);">${esc(u.invite_code)}</span> <a href="/store?tab=invite" data-nav style="font-size:11.5px;color:var(--accent);">去邀请有礼 →</a></div>` : ""}
                ${isSelf && !Number(u.invited_by || 0) ? `
                  <form id="prof-bind-invite-form" style="display:flex;gap:6px;align-items:center;margin-top:2px;">
                    <input class="input-field" name="invite_code" placeholder="补填好友邀请码 (+80点)" required style="font-size:12px;padding:4px 8px;text-transform:uppercase;" />
                    <button type="submit" class="btn btn-sm btn-primary" style="flex-shrink:0;">补填</button>
                  </form>
                ` : isSelf && Number(u.invited_by || 0) > 0 ? `<div><strong>邀请关系：</strong><span style="color:var(--mint);font-weight:700;">已绑定邀请人 ✓</span></div>` : ""}
                <div><strong>关注 / 粉丝：</strong>${u.following_count || 0} 关注 · ${u.followers_count || 0} 粉丝</div>
                <div><strong>所属社团：</strong>${esc(u.guild_name || "梧桐VRC")}</div>
                <div><strong>挚友 / 搭档：</strong>${esc(u.partner_name || "暂无")}</div>
                <div><strong>性别 / 生日：</strong>${esc(u.gender || "保密")} ${u.birthday ? `· ${esc(u.birthday)}` : ""}</div>
                <div><strong>兴趣标签：</strong>${esc(u.favorite_tags || "VRChat跑图, 独立游戏")}</div>
                <div><strong>简介：</strong>${esc(u.bio)}</div>
                <div><strong>入社时间：</strong>${esc((u.created_at || "").slice(0, 10))}</div>
              </div>
            </div>

            <div class="panel">
              <div class="panel-head">
                <h3 class="panel-title">最近访客</h3>
                <a href="/rankings" data-nav class="panel-more">排行榜 ${svgIcon("arrowRight", 13)}</a>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${(data.visitors || []).length
                  ? (data.visitors || []).map((v) => `<a href="/user/${esc(v.username)}" data-nav class="visitor-chip">${avatarHtml(v, 20)} <span>${esc(v.nickname)}</span></a>`).join("")
                  : `<span style="font-size:12.5px;color:var(--ink-muted);">暂无访客记录</span>`}
              </div>
            </div>
          </aside>
        </div>
      </div>
    `;

    const profBindInvForm = document.getElementById("prof-bind-invite-form");
    if (profBindInvForm) {
      profBindInvForm.onsubmit = async (e) => {
        e.preventDefault();
        const code = new FormData(e.target).get("invite_code");
        try {
          const res = await api("/api/invites/bind", { method: "POST", body: JSON.stringify({ invite_code: code }) });
          u.invited_by = res.inviter.id;
          u.points = res.points;
          if (state.user) {
            state.user.invited_by = res.inviter.id;
            state.user.points = res.points;
          }
          toast(`补填成功！已绑定邀请人 ${res.inviter.nickname}，你获得 +${res.added} 点！`);
          renderHeader();
          drawProfile();
        } catch (err) {
          toast(err?.message || "补填失败");
        }
      };
    }

    const quickRenameBtn = document.getElementById("btn-quick-rename");
    if (quickRenameBtn) {
      quickRenameBtn.onclick = () => {
        const root = document.getElementById("modal-root");
        root.innerHTML = `
          <div class="modal-backdrop" id="rn-bg">
            <div class="modal-box" style="max-width:400px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <h3 style="margin:0;">✏️ 修改名字</h3>
                <button type="button" class="btn btn-sm btn-outline" id="rn-close">×</button>
              </div>
              <form id="rn-form" style="display:flex;flex-direction:column;gap:10px;">
                <label style="font-size:12.5px;">显示昵称（2-24字）
                  <input class="input-field" name="nickname" value="${esc(u.nickname)}" minlength="1" maxlength="24" required />
                </label>
                <label style="font-size:12.5px;">用户名 / 主页后缀 @（2-20位字母/数字/下划线）
                  <input class="input-field" name="username" value="${esc(u.username)}" minlength="2" maxlength="20" required />
                </label>
                <button type="submit" class="btn btn-primary">保存新名字</button>
              </form>
            </div>
          </div>
        `;
        document.getElementById("rn-bg").onclick = (e) => { if (e.target.id === "rn-bg") root.innerHTML = ""; };
        document.getElementById("rn-close").onclick = () => (root.innerHTML = "");
        document.getElementById("rn-form").onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await api("/api/auth/profile", {
              method: "PATCH",
              body: JSON.stringify({ nickname: fd.get("nickname"), username: fd.get("username") }),
            });
            u.nickname = res.user.nickname;
            u.username = res.user.username;
            state.user = res.user;
            root.innerHTML = "";
            toast("名字已更新！");
            renderHeader();
            drawProfile();
          } catch (err) { toast(err?.message || "修改失败"); }
        };
      };
    }

    const goDress = document.getElementById("btn-go-dressup");
    if (goDress) goDress.onclick = () => { activeTab = "settings"; drawProfile(); };
    const showCardBtn = document.getElementById("btn-show-card");
    if (showCardBtn) showCardBtn.onclick = () => openUserMiniCard(u.username);
    if (window.location.search.includes("card=1")) {
      setTimeout(() => openUserMiniCard(u.username), 60);
    }
    document.querySelectorAll("[data-q-vrcst]").forEach((b) => {
      b.onclick = async () => {
        const res = await api("/api/auth/vrc-status", { method: "PATCH", body: JSON.stringify({ vrc_status: b.dataset.qVrcst }) });
        u.vrc_status = res.user.vrc_status;
        if (state.user) state.user.vrc_status = res.user.vrc_status;
        toast(`VRC 状态已切换为 ${res.user.vrc_status}`);
        drawProfile();
      };
    });
    const qVrcSave = document.getElementById("q-vrc-save");
    if (qVrcSave) {
      qVrcSave.onclick = async () => {
        const worldVal = document.getElementById("q-vrc-world")?.value || "";
        const res = await api("/api/auth/vrc-status", { method: "PATCH", body: JSON.stringify({ vrc_current_world: worldVal }) });
        u.vrc_current_world = res.user.vrc_current_world;
        if (state.user) state.user.vrc_current_world = res.user.vrc_current_world;
        toast("VRC 所在世界已更新");
        drawProfile();
      };
    }
    const applyVrcLive = (live) => {
      if (!live?.ok) return;
      const lbl = live.status_label || "不在线";
      const dc = vrcStatusColor(live.status_color_key, lbl);
      const pill = document.getElementById("profile-vrc-cover-pill");
      if (pill) pill.textContent = `VRC: ${lbl}`;
      const badge = document.getElementById("profile-vrc-status-badge");
      if (badge) badge.innerHTML = `<span class="vrc-status-dot" style="background:${dc};"></span>${esc(lbl)}`;
      const extra = document.getElementById("vrc-live-extra");
      if (!extra) return;
      const lines = [];
      if (live.vrc_status_desc) lines.push(`<div>签名状态：${esc(live.vrc_status_desc)}</div>`);
      if (live.vrc_current_world) {
        lines.push(`<div>所在世界：${live.vrc_world_url ? `<a href="${esc(live.vrc_world_url)}" target="_blank" style="color:var(--accent);">${esc(live.vrc_current_world)}</a>` : esc(live.vrc_current_world)}</div>`);
      }
      extra.innerHTML = lines.join("");
    };
    if (vrcLiveFetched) {
      applyVrcLive(vrcLiveData);
    } else {
      vrcLiveFetched = true;
      api(`/api/vrc/live-status?username=${encodeURIComponent(u.username)}`).then((live) => {
        vrcLiveData = live;
        applyVrcLive(live);
      }).catch(() => {});
    }

    const claimProfileMilestones = async () => {
      try {
        const res = await api("/api/profile/claim-milestones", { method: "POST" });
        if (res.profileCompletion) state.profileCompletion = res.profileCompletion;
        if (res.user) {
          state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
          u.points = res.user.points;
        }
        renderHeader();
        drawProfile();
        if (res.totalRewardAdded > 0) {
          toast(`已领取完善资料奖励 +${res.totalRewardAdded} 积分！`);
        } else {
          toast("当前暂无待领取的奖励，请先完善未完成项~");
        }
      } catch (err) {
        toast(err?.message || "领取失败");
      }
    };

    const jumpToProfileSetting = (key) => {
      activeTab = "settings";
      drawProfile();
      setTimeout(() => {
        const selectorMap = {
          prof_avatar: "#lbl-custom-av",
          prof_banner: "#lbl-custom-banner",
          prof_bio: '#profile-form input[name="signature"]',
          prof_vrc: '#profile-form input[name="vrc_name"]',
          prof_swipe_card: "#lbl-swipe-cover",
        };
        const target = document.querySelector(selectorMap[key] || "#profile-tab-body") || document.getElementById("profile-tab-body");
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.classList.add("prof-focus-pulse");
          setTimeout(() => target.classList.remove("prof-focus-pulse"), 1800);
          if (typeof target.focus === "function" && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
            target.focus({ preventScroll: true });
          }
        }
      }, 40);
    };

    const claimBtn = document.getElementById("btn-claim-profile-rewards");
    if (claimBtn) claimBtn.onclick = claimProfileMilestones;

    const jumpEditRewardBtn = document.getElementById("btn-jump-edit-reward");
    if (jumpEditRewardBtn) {
      jumpEditRewardBtn.onclick = () => {
        const firstTodo = (state.profileCompletion?.items || []).find((it) => !it.done);
        jumpToProfileSetting(firstTodo?.key || "");
      };
    }

    document.querySelectorAll("[data-reward-key]").forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.rewardClaimable === "1") return claimProfileMilestones();
        if (btn.classList.contains("done")) return;
        jumpToProfileSetting(btn.dataset.rewardKey);
      };
    });
    document.querySelectorAll("[data-jump-ptab]").forEach((b) => {
      b.onclick = () => { activeTab = b.dataset.jumpPtab; drawProfile(); };
    });

    const vrcFrBtn = document.getElementById("btn-vrc-friend");
    if (vrcFrBtn) {
      vrcFrBtn.onclick = async () => {
        if (!state.user) return navigate("/login");
        if (u.friend_status === "pending_received" && u.pending_request_id) {
          await api(`/api/friends/requests/${u.pending_request_id}/respond`, { method: "POST", body: JSON.stringify({ action: "accept" }) });
          toast(`已同意 ${u.nickname} 的 VRC 好友申请！`);
          return renderProfilePage(publicUsername);
        }
        if (u.friend_status === "friends") {
          if (!confirm(`确定解除与 ${u.nickname} 的好友关系吗？`)) return;
          await api(`/api/friends/${u.username}`, { method: "DELETE" });
          toast("已解除好友关系");
          return renderProfilePage(publicUsername);
        }
        const msg = prompt(`向 ${u.nickname} 发送 VRC 好友申请附言：`, `你好，我是 ${state.user.nickname}，想加你一起跑图~`);
        if (msg === null) return;
        try {
          await api("/api/friends/request", { method: "POST", body: JSON.stringify({ to_username: u.username, message: msg }) });
          toast("VRC 好友申请已发送！");
          renderProfilePage(publicUsername);
        } catch (err) { toast(err.message); }
      };
    }

    const blockUserBtn = document.getElementById("btn-block-user");
    if (blockUserBtn) {
      blockUserBtn.onclick = async () => {
        if (!u.is_blocked && !confirm(`确定拉黑 ${u.nickname} 吗？拉黑后将解除关注/好友关系并屏蔽其私信。`)) return;
        const r = await api(`/api/users/${encodeURIComponent(u.username)}/block`, { method: "POST" });
        toast(r.blocked ? `已拉黑 ${u.nickname}` : `已取消拉黑 ${u.nickname}`);
        renderProfilePage(publicUsername);
      };
    }
    const followBtn = document.getElementById("btn-follow-user");
    if (followBtn) {
      followBtn.onclick = async () => {
        if (!state.user) return navigate("/login");
        const r = await api(`/api/users/${u.username}/follow`, { method: "POST" });
        toast(r.became_friends ? `互相关注成功！你和 ${u.nickname} 已成为好友啦~` : r.following ? `已关注 ${u.nickname}` : `已取消关注 ${u.nickname}`);
        renderProfilePage(publicUsername);
      };
    }
    const flowerBtn = document.getElementById("btn-send-flower");
    if (flowerBtn) {
      flowerBtn.onclick = () => {
        if (!state.user) return navigate("/login");
        openGiftShopModal({ targetUser: u, state, api, toast, esc, onSent: () => renderProfilePage(publicUsername) });
      };
    }
    document.getElementById("btn-copy-profile").onclick = () => {
      navigator.clipboard?.writeText(`${window.location.origin}/user/${u.username}`);
      toast("主页链接已复制到剪贴板");
    };
    const copyVrcBtn = document.getElementById("btn-copy-vrc");
    if (copyVrcBtn) {
      copyVrcBtn.onclick = () => {
        navigator.clipboard?.writeText(u.vrc_name || "");
        toast(`已复制 VRC ID：${u.vrc_name}`);
      };
    }
    const logoutBtn = document.getElementById("btn-logout-user");
    if (logoutBtn) {
      logoutBtn.onclick = async () => {
        await api("/api/auth/logout", { method: "POST" });
        state.user = null;
        toast("已退出登录");
        renderHeader();
        navigate("/");
      };
    }

    document.querySelectorAll("[data-ptab]").forEach((b) => (b.onclick = () => { activeTab = b.dataset.ptab; drawProfile(); }));
    const body = document.getElementById("profile-tab-body");

    if (activeTab === "records") {
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="margin:0;font-size:15.5px;">各游戏游玩时长与战绩</h3>
          <a href="/arcade" data-nav class="btn btn-sm btn-secondary">${svgIcon("gamepad", 14)} 去游乐场刷战绩</a>
        </div>
        ${(data.gameStats || []).length
          ? (data.gameStats || []).map((g) => {
              const wr = g.matches > 0 ? Math.round((g.wins / g.matches) * 100) : 0;
              const pct = Math.max(8, Math.round((g.total_sec / maxGameSec) * 100));
              return `
              <div style="padding:10px 0;border-bottom:1px solid #F0EAE2;">
                <div style="display:flex;justify-content:space-between;font-size:13.5px;">
                  <strong>${esc(g.game_title)}</strong>
                  <span style="font-family:var(--font-mono);color:var(--ink-soft);">${formatPlaytime(g.total_sec)} · ${g.matches} 局 · 胜率 ${wr}% · 最高 ${g.best_score}</span>
                </div>
                <div class="playtime-bar-track"><div class="playtime-bar-fill" style="width:${pct}%;"></div></div>
              </div>`;
            }).join("")
          : `<p style="color:var(--ink-muted);font-size:13.5px;">暂无游戏记录，快去 3D 展厅或游乐场玩一局吧！</p>`}

        <h3 style="margin:18px 0 8px;font-size:15.5px;">最近对局记录</h3>
        <div>
          ${(data.recentMatches || []).length
            ? (data.recentMatches || []).map((m) => `
              <div class="match-row">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <span class="res-tag res-${esc(m.result)}">${m.result === "win" ? "胜利" : m.result === "loss" ? "惜败" : "完成"}</span>
                  <strong>${esc(m.game_title)}</strong>
                  <span style="color:var(--ink-soft);font-size:12.5px;">${esc(m.detail_text)}</span>
                </div>
                <span style="font-family:var(--font-mono);font-size:12px;color:var(--ink-muted);white-space:nowrap;">${m.score} 分 · ${formatPlaytime(m.duration_sec)}</span>
              </div>`).join("")
            : `<p style="color:var(--ink-muted);font-size:13.5px;">暂无对局流水。</p>`}
        </div>
      `;
    } else if (activeTab === "seals") {
      body.innerHTML = `
        <h3 style="margin:0 0 10px;font-size:15.5px;">社员印记墙 (${badges.length}/10)</h3>
        <div class="grid-2" style="gap:10px;margin-bottom:18px;">
          ${state.badgesCatalog.map((b) => {
            const has = badges.includes(b.id);
            return `
              <div style="display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--border);border-radius:8px;background:${has ? "var(--blush)" : "var(--paper)"};opacity:${has ? 1 : 0.55};">
                <span style="font-size:20px;">${b.icon}</span>
                <div style="flex:1;">
                  <div style="font-weight:700;font-size:13.5px;">${esc(b.name)} ${has ? svgIcon("check", 13) : svgIcon("lock", 13)}</div>
                  <div style="font-size:12px;color:var(--ink-soft);">${esc(b.desc)}</div>
                </div>
              </div>`;
          }).join("")}
        </div>
        <h3 style="margin:0 0 8px;font-size:15.5px;">个人高分榜</h3>
        ${(data.scores || []).map((s) => `<div class="match-row"><strong>${esc(s.game_id)}</strong><span>${esc(s.detail_text)}</span><span style="font-family:var(--font-mono);font-weight:700;color:var(--accent);">${s.score} 分</span></div>`).join("") || `<p style="color:var(--ink-muted);font-size:13px;">暂无高分记录</p>`}
      `;
    } else if (activeTab === "favorites") {
      body.innerHTML = `
        <h3 style="margin:0 0 8px;font-size:15.5px;">收藏的帖子 (${(data.favoritePosts || []).length})</h3>
        ${(data.favoritePosts || []).map((p) => `<div class="post-row" data-open-post="${p.id}"><div class="post-row-body"><div class="post-row-title">${esc(p.title)} <span class="board-tag">${esc(p.board_name)}</span></div><div class="post-row-meta"><span>${esc(p.author_name)}</span><span>${p.likes_count} 赞 · ${p.favorites_count || 0} 收藏</span></div></div></div>`).join("") || `<p style="color:var(--ink-muted);font-size:13px;">暂无收藏的帖子</p>`}
      `;
      body.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
    } else if (activeTab === "activity") {
      body.innerHTML = `
        <h3 style="margin:0 0 8px;font-size:15.5px;">发布的帖子 (${(data.posts || []).length})</h3>
        ${(data.posts || []).map((p) => `<div class="post-row" data-open-post="${p.id}"><div class="post-row-body"><div class="post-row-title">${esc(p.title)}</div><div class="post-row-meta"><span>${esc(p.created_at)}</span><span>${p.likes_count} 赞 · ${p.replies_count} 回复</span></div></div></div>`).join("") || `<p style="color:var(--ink-muted);font-size:13px;">暂无发帖</p>`}
        <h3 style="margin:16px 0 8px;font-size:15.5px;">最近印迹 (${(data.footprints || []).length})</h3>
        ${(data.footprints || []).map((f) => `<div class="fp-item"><div style="font-size:12px;color:var(--ink-muted);margin-bottom:3px;">${esc(stripEmoji(f.mood))} · ${esc(f.created_at)}</div><div>${renderRichContent(f.content, "text")}</div></div>`).join("") || `<p style="color:var(--ink-muted);font-size:13px;">暂无印迹</p>`}
      `;
      body.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
    } else if (activeTab === "friends") {
      const list = data.friends || [];
      body.innerHTML = list.length
        ? `<div style="display:flex;flex-direction:column;gap:8px;">
            ${list.map((m) => `
              <div class="follow-user-card">
                <a href="/user/${esc(m.username)}" data-nav style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                  ${avatarHtml(m, 42)}
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:700;font-size:13.5px;color:var(--ink);display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      ${esc(m.nickname)}
                      ${m.is_online ? `<span class="online-dot" title="在线"></span>` : ""}
                      <span class="board-tag" style="font-size:10.5px;">${m.is_mutual ? "互关好友" : "VRC 好友"}</span>
                    </div>
                    <div style="font-size:12px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${esc(m.username)}${m.vrc_name ? ` · VRC: ${esc(m.vrc_name)}` : ""}${m.bio ? ` · ${esc(m.bio)}` : ""}</div>
                  </div>
                </a>
                <div style="display:flex;gap:6px;flex-shrink:0;">
                  <a href="/messages/${esc(m.username)}" data-nav class="btn btn-sm btn-outline">私信</a>
                </div>
              </div>
            `).join("")}
          </div>`
        : `<p style="color:var(--ink-muted);font-size:13px;">互相关注即可自动成为好友，也可以在社员主页发送好友申请~</p>`;
    } else if (activeTab === "following" || activeTab === "followers") {
      const list = activeTab === "following" ? (data.following || []) : (data.followers || []);
      body.innerHTML = list.length
        ? `<div style="display:flex;flex-direction:column;gap:8px;">
            ${list.map((m) => `
              <div class="follow-user-card">
                <a href="/user/${esc(m.username)}" data-nav style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                  ${avatarHtml(m, 42)}
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:700;font-size:13.5px;color:var(--ink);">${esc(m.nickname)} <span class="title-chip">${esc(m.equipped_title || "社员")}</span></div>
                    <div style="font-size:12px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${esc(m.username)}${m.vrc_name ? ` · VRC: ${esc(m.vrc_name)}` : ""}${m.bio ? ` · ${esc(m.bio)}` : ""}</div>
                  </div>
                </a>
                <div style="display:flex;gap:6px;flex-shrink:0;">
                  <a href="/messages/${esc(m.username)}" data-nav class="btn btn-sm btn-outline">私信</a>
                  ${state.user && state.user.username !== m.username ? `<button type="button" class="btn btn-sm ${m.viewer_following ? "btn-outline" : "btn-primary"}" data-list-follow="${esc(m.username)}">${m.viewer_mutual ? "互关好友" : m.viewer_following ? "已关注" : "关注"}</button>` : ""}
                </div>
              </div>
            `).join("")}
          </div>`
        : `<p style="color:var(--ink-muted);font-size:13px;">${activeTab === "following" ? "还没有关注任何社员~" : "还没有粉丝，多发帖或留印迹会更容易被发现哦~"}</p>`;
      body.querySelectorAll("[data-list-follow]").forEach((btn) => {
        btn.onclick = async () => {
          if (!state.user) return navigate("/login");
          const res = await api(`/api/users/${encodeURIComponent(btn.dataset.listFollow)}/follow`, { method: "POST" });
          toast(res.became_friends ? "互相关注成功！已成为好友~" : (res.following ? "关注成功" : "已取消关注"));
          renderProfilePage(publicUsername);
        };
      });
    } else if (activeTab === "guestbook") {
      body.innerHTML = `
        <form id="gb-form" style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
          <textarea class="input-field" id="gb-ta" name="content" rows="2" placeholder="${state.user ? `给 ${u.nickname} 留个言吧...` : "请先登录后留言"}" required></textarea>
          <div class="composer-toolbar" style="justify-content:space-between;">
            <button type="button" class="btn btn-sm btn-outline" id="btn-gb-stk">${svgIcon("smile", 14)} 表情包</button>
            <button class="btn btn-sm btn-primary" type="submit">发布留言</button>
          </div>
        </form>
        <div>
          ${(data.guestbook || []).map((g) => `
            <div class="fp-item">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <div style="display:flex;align-items:center;gap:6px;">
                  ${avatarHtml({ avatar_url: g.author_avatar, avatar_frame: g.author_frame }, 22)}
                  <a href="/user/${esc(g.author_username)}" data-nav style="font-weight:700;font-size:13px;">${esc(g.author_name)}</a>
                  ${g.gift_type ? `<span class="pin-tag">赠送了${g.gift_type === "flower" ? "小红花" : "红茶"}</span>` : ""}
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <small style="color:var(--ink-muted);">${esc(g.created_at)}</small>
                  ${state.user && (state.user.id === u.id || state.user.id === g.author_id || state.user.role === "admin") ? `<button class="btn btn-sm btn-outline" data-del-gb="${g.id}" style="padding:2px 6px;">${svgIcon("trash", 12)}</button>` : ""}
                </div>
              </div>
              <div style="font-size:13.5px;">${renderRichContent(g.content, "text")}</div>
            </div>`).join("") || `<p style="color:var(--ink-muted);font-size:13px;">还没有人留言，来抢沙发吧！</p>`}
        </div>
      `;
      mountStickerPopover(document.getElementById("btn-gb-stk"), document.getElementById("gb-ta"));
      document.getElementById("gb-form").onsubmit = async (e) => {
        e.preventDefault();
        if (!state.user) return toast("请先登录后再留言");
        try {
          await api(`/api/users/${u.username}/guestbook`, { method: "POST", body: JSON.stringify({ content: new FormData(e.target).get("content") }) });
          toast("留言已发布！");
          activeTab = "guestbook";
          renderProfilePage(publicUsername);
        } catch (err) { toast(err?.message || "留言失败"); }
      };
      body.querySelectorAll("[data-del-gb]").forEach((b) => {
        b.onclick = async () => {
          await api(`/api/guestbook/${b.dataset.delGb}`, { method: "DELETE" });
          toast("留言已删除");
          renderProfilePage(publicUsername);
        };
      });
    } else if (activeTab === "settings" && isSelf) {
      let pickedAvatar = u.avatar_url || "/assets/kawaii/roles/role_1.png";
      let pickedBanner = u.banner_url || "";
      let pickedFrame = u.avatar_frame || "starlight";
      let pickedTheme = u.profile_theme || "twilight_city";
      body.innerHTML = `
        <h3 style="margin:0 0 10px;font-size:15.5px;">选择社员形象与自定义头图</h3>
        <div style="display:flex;align-items:center;gap:12px;padding:10px;background:var(--paper);border:1px solid var(--border);border-radius:8px;margin-bottom:12px;">
          <img src="${esc(pickedAvatar)}" alt="当前头像" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid var(--border-strong);flex-shrink:0;" />
          <div style="flex:1;height:52px;border-radius:6px;border:1px solid var(--border);overflow:hidden;background:${pickedBanner ? `url('${esc(pickedBanner)}') center/cover no-repeat` : "linear-gradient(135deg,#f3ebe2,#e8dcd0)"};display:flex;align-items:center;justify-content:center;font-size:12px;color:${pickedBanner ? "#fff" : "var(--ink-muted)"};text-shadow:${pickedBanner ? "0 1px 3px rgba(0,0,0,0.6)" : "none"};">
            ${pickedBanner ? "当前自定义头图 Banner" : "未设置自定义头图（使用主题背景）"}
          </div>
        </div>
        <div class="dressup-grid" style="margin-bottom:10px;">
          ${(state.chibiRoles || []).map((r) => `
            <div class="avatar-pick ${pickedAvatar === r.url ? "active" : ""}" data-pick-av="${esc(r.url)}">
              <img src="${esc(r.url)}" alt="${esc(r.name)}" />
              <span>${esc(r.name.split(" · ")[0])}</span>
            </div>`).join("")}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
          <label class="upload-chip" id="lbl-custom-av">${svgIcon("image", 14)} <span>上传自定义头像</span> <input type="file" id="custom-av-file" accept="image/*" style="display:none;" /></label>
          <label class="upload-chip" id="lbl-custom-banner">${svgIcon("image", 14)} <span>上传自定义头图 Banner</span> <input type="file" id="custom-banner-file" accept="image/*" style="display:none;" /></label>
          ${pickedBanner ? `<button type="button" class="btn btn-sm btn-outline" id="btn-clear-banner">清除头图</button>` : ""}
        </div>

        <form id="profile-form" style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px;">
          <div class="grid-2" style="gap:10px;">
            <label style="font-size:12.5px;">昵称 <input class="input-field" name="nickname" value="${esc(u.nickname)}" /></label>
            <label style="font-size:12.5px;">绑定邮箱（用于找回密码） <input class="input-field" name="email" type="email" value="${esc(u.email || "")}" /></label>
            <label style="font-size:12.5px;">佩戴称号
              <select class="input-field" name="equipped_title">
                ${(state.titlesCatalog || ["见习小侦探", "王牌推理官", "创世馆长"]).map((t) => `<option value="${esc(t)}" ${u.equipped_title === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
              </select>
            </label>
            <label style="font-size:12.5px;">头像框
              <select class="input-field" name="avatar_frame" id="sel-frame">
                ${(state.framesCatalog || []).map((f) => `<option value="${esc(f.id)}" ${pickedFrame === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
              </select>
            </label>
            <label style="font-size:12.5px;">主页主题
              <select class="input-field" name="profile_theme" id="sel-theme">
                ${(state.themesCatalog || []).map((t) => `<option value="${esc(t.id)}" ${pickedTheme === t.id ? "selected" : ""}>${esc(t.name)}</option>`).join("")}
              </select>
            </label>
            <label style="font-size:12.5px;">所属社团 <input class="input-field" name="guild_name" value="${esc(u.guild_name || "梧桐VRC")}" /></label>
            <label style="font-size:12.5px;">挚友 / 搭档 <input class="input-field" name="partner_name" value="${esc(u.partner_name || "")}" placeholder="可选" /></label>
            <label style="font-size:12.5px;">VRC 昵称 / ID <input class="input-field" name="vrc_name" value="${esc(u.vrc_name || "")}" placeholder="如 Wutong_Chiffon" /></label>
            <label style="font-size:12.5px;">VRC 信任等级
              <select class="input-field" name="vrc_rank">
                ${["Visitor", "New User", "User", "Known User", "Trusted User"].map((r) => `<option value="${r}" ${(u.vrc_rank || "User") === r ? "selected" : ""}>${r}</option>`).join("")}
              </select>
            </label>
            <label style="font-size:12.5px;">VRC 在线状态
              <select class="input-field" name="vrc_status">
                ${["Join Me", "Active", "Ask Me", "Do Not Disturb"].map((s) => `<option value="${s}" ${(u.vrc_status || "Join Me") === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </label>
            <label style="font-size:12.5px;">游玩设备 <input class="input-field" name="vrc_device" value="${esc(u.vrc_device || "PCVR")}" placeholder="如 PCVR · 全追 / Quest" /></label>
            <label style="font-size:12.5px;">VRChat 主页链接 <input class="input-field" name="vrc_profile_url" value="${esc(u.vrc_profile_url || "")}" placeholder="https://vrchat.com/home/user/..." /></label>
            <label style="font-size:12.5px;">性别
              <select class="input-field" name="gender">
                ${["保密", "男", "女"].map((g) => `<option value="${g}" ${(u.gender || "保密") === g ? "selected" : ""}>${g}</option>`).join("")}
              </select>
            </label>
            <label style="font-size:12.5px;">生日 <input class="input-field" name="birthday" value="${esc(u.birthday || "")}" placeholder="如 05-18" /></label>
          </div>
          <label style="font-size:12.5px;">个性签名 <input class="input-field" name="signature" value="${esc(u.signature || "")}" /></label>
          <label style="font-size:12.5px;">兴趣标签 <input class="input-field" name="favorite_tags" value="${esc(u.favorite_tags || "")}" /></label>
          <label style="font-size:12.5px;">个人简介 <textarea class="input-field" name="bio" rows="2">${esc(u.bio || "")}</textarea></label>
          <div style="padding:12px;background:var(--paper);border:1px solid var(--border);border-radius:10px;display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <strong style="font-size:13.5px;color:var(--ink);">erp.sex 风格 · 我的划卡名片设置 (+40点)</strong>
              <label style="font-size:12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="checkbox" id="chk-swipe-enabled" ${Number(u.swipe_enabled ?? 1) ? "checked" : ""} /> 允许出现在「偶遇划卡」广场
              </label>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <label class="upload-chip" id="lbl-swipe-cover">${svgIcon("image", 14)} <span>上传划卡专属封面照</span> <input type="file" id="custom-swipe-cover-file" accept="image/*" style="display:none;" /></label>
              ${u.swipe_cover_url ? `<img src="${esc(u.swipe_cover_url)}" style="height:36px;border-radius:6px;border:1px solid var(--border);" />` : `<span style="font-size:11.5px;color:var(--ink-muted);">未传则默认使用头图 Banner</span>`}
            </div>
            <label style="font-size:12.5px;">划卡一句话破冰 <input class="input-field" name="swipe_headline" value="${esc(u.swipe_headline || "")}" placeholder="如：周末晚上常在 VRC 听歌发呆，欢迎贴贴或下象棋~" /></label>
            <div>
              <div style="font-size:12.5px;margin-bottom:4px;">想认识的同好（点击多选）：</div>
              <div class="gc-tag-chips" id="prof-looking-chips" style="margin-bottom:6px;">
                ${["跑图搭子", "改模交流", "镜前贴贴", "象棋切磋", "独立游戏同好", "语音闲聊", "扩列交友"].map((t) => {
                  const active = String(u.swipe_looking_for || "").split(/[,，]/).map((x) => x.trim()).includes(t);
                  return `<button type="button" class="gc-tag-chip ${active ? "active" : ""}" data-ltag="${esc(t)}">${esc(t)}</button>`;
                }).join("")}
              </div>
              <input class="input-field" name="swipe_looking_for" id="prof-looking-in" value="${esc(u.swipe_looking_for || "")}" placeholder="或自定义想认识的同好，逗号分隔" />
            </div>
            <div class="grid-2" style="gap:10px;">
              <label style="font-size:12.5px;">常活跃时段
                <select class="input-field" name="swipe_active_time">
                  ${["", "白天党", "晚间 20-24点", "熬夜党", "周末出没"].map((t) => `<option value="${esc(t)}" ${(u.swipe_active_time || "") === t ? "selected" : ""}>${t || "不限时段"}</option>`).join("")}
                </select>
              </label>
              <label style="font-size:12.5px;">MBTI / 性格标签 <input class="input-field" name="swipe_mbti" value="${esc(u.swipe_mbti || "")}" placeholder="如 INFP / 社恐但话多" /></label>
            </div>
          </div>
          <button class="btn btn-primary" type="submit" style="align-self:flex-start;">保存档案与装扮（自动领积分）</button>
        </form>

        <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;" />
        <h4 style="margin:0 0 8px;">🚫 黑名单管理</h4>
        <div id="prof-blocks-list" style="font-size:13px;color:var(--ink-muted);margin-bottom:14px;">加载中...</div>

        <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;" />
        <h4 style="margin:0 0 8px;">修改密码</h4>
        <form id="pw-change-form" style="display:flex;gap:8px;flex-wrap:wrap;">
          <input class="input-field" name="currentPassword" type="password" placeholder="当前密码" required style="flex:1;min-width:150px;" />
          <input class="input-field" name="newPassword" type="password" placeholder="新密码 (至少8位)" required style="flex:1;min-width:150px;" />
          <button class="btn btn-outline btn-sm" type="submit">更新密码</button>
        </form>
      `;
      api("/api/blocks").then((res) => {
        const box = document.getElementById("prof-blocks-list");
        if (!box) return;
        const list = res.blocks || [];
        box.innerHTML = list.length
          ? list.map((b) => `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;background:var(--paper);border:1px solid var(--border);border-radius:8px;margin-bottom:6px;">
                <span>${esc(b.nickname)} (@${esc(b.username)})</span>
                <button type="button" class="btn btn-sm btn-outline" data-unblock-u="${esc(b.username)}">取消拉黑</button>
              </div>
            `).join("")
          : `暂无拉黑用户`;
        box.querySelectorAll("[data-unblock-u]").forEach((btn) => {
          btn.onclick = async () => {
            await api(`/api/users/${encodeURIComponent(btn.dataset.unblockU)}/block`, { method: "POST" });
            toast("已取消拉黑");
            drawProfile();
          };
        });
      }).catch(() => {});
      body.querySelectorAll("[data-pick-av]").forEach((el) => {
        el.onclick = () => {
          pickedAvatar = el.dataset.pickAv;
          body.querySelectorAll("[data-pick-av]").forEach((x) => x.classList.remove("active"));
          el.classList.add("active");
        };
      });
      document.getElementById("custom-av-file").onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const lbl = document.querySelector("#lbl-custom-av span");
        if (lbl) lbl.textContent = "头像上传中...";
        try {
          const url = await uploadImageFile(f, { maxWidth: 512, maxHeight: 512, quality: 0.88 });
          const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ avatar_url: url }) });
          u.avatar_url = res.user.avatar_url;
          state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
          toast("头像已上传并自动保存！");
          renderHeader();
          drawProfile();
        } catch (err) {
          toast("头像上传失败：" + (err?.message || "未知错误"));
        } finally {
          if (lbl) lbl.textContent = "上传自定义头像";
          e.target.value = "";
        }
      };
      document.getElementById("custom-banner-file").onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const lbl = document.querySelector("#lbl-custom-banner span");
        if (lbl) lbl.textContent = "头图上传中...";
        try {
          const url = await uploadImageFile(f, { maxWidth: 1600, maxHeight: 700, quality: 0.86 });
          const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ banner_url: url }) });
          u.banner_url = res.user.banner_url;
          state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
          toast("头图 Banner 已上传并自动保存！");
          drawProfile();
        } catch (err) {
          toast("头图上传失败：" + (err?.message || "未知错误"));
        } finally {
          if (lbl) lbl.textContent = "上传自定义头图 Banner";
          e.target.value = "";
        }
      };
      const clearBanBtn = document.getElementById("btn-clear-banner");
      if (clearBanBtn) {
        clearBanBtn.onclick = async () => {
          try {
            const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ banner_url: "" }) });
            u.banner_url = res.user.banner_url || "";
            state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
            toast("已清除自定义头图");
            drawProfile();
          } catch (err) { toast(err.message); }
        };
      }
      document.querySelectorAll("#prof-looking-chips [data-ltag]").forEach((b) => {
        b.onclick = () => {
          const inp = document.getElementById("prof-looking-in");
          const cur = inp.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
          const idx = cur.indexOf(b.dataset.ltag);
          if (idx >= 0) cur.splice(idx, 1);
          else cur.push(b.dataset.ltag);
          inp.value = cur.join(", ");
          b.classList.toggle("active", idx < 0);
        };
      });
      const swCoverInp = document.getElementById("custom-swipe-cover-file");
      if (swCoverInp) {
        swCoverInp.onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const lbl = document.querySelector("#lbl-swipe-cover span");
          if (lbl) lbl.textContent = "上传中...";
          try {
            const url = await uploadImageFile(f, { maxWidth: 1080, maxHeight: 720, quality: 0.86 });
            const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ swipe_cover_url: url }) });
            u.swipe_cover_url = res.user.swipe_cover_url;
            state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
            if (res.profileCompletion) state.profileCompletion = res.profileCompletion;
            toast(res.totalRewardAdded > 0 ? `划卡封面已上传！完善档案奖励 +${res.totalRewardAdded} 积分` : "划卡封面已上传！");
            renderHeader();
            drawProfile();
          } catch (err) { toast(err?.message || "上传失败"); }
          finally { if (lbl) lbl.textContent = "上传划卡专属封面照"; e.target.value = ""; }
        };
      }
      document.getElementById("profile-form").onsubmit = async (e) => {
        e.preventDefault();
        try {
          const payload = {
            ...Object.fromEntries(new FormData(e.target)),
            avatar_url: pickedAvatar,
            banner_url: pickedBanner,
            swipe_enabled: document.getElementById("chk-swipe-enabled")?.checked ? 1 : 0,
          };
          const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify(payload) });
          state.user = res.user;
      if (mode === "register") localStorage.removeItem("wt_pending_invite");
          if (res.profileCompletion) state.profileCompletion = res.profileCompletion;
          toast(res.totalRewardAdded > 0 ? `档案已保存！完善资料奖励 +${res.totalRewardAdded} 积分！` : "档案与装扮已保存！");
          renderHeader();
          renderProfilePage();
        } catch (err) {
          toast(err?.message || "保存失败");
        }
      };
      document.getElementById("pw-change-form").onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api("/api/auth/change-password", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
          toast("密码修改成功！");
          e.target.reset();
        } catch (err) { toast(err.message); }
      };
    }
  }
  drawProfile();
}

async function renderRankingsPage() {
  const data = await api("/api/rankings");
  let activeTab = "points";
  let scoreGameFilter = "";

  function draw() {
    const boards = {
      points: { title: "积分总榜", list: data.pointsBoard || [], unit: (u) => `${u.points} 分` },
      playtime: { title: "游玩时长榜", list: data.playtimeBoard || [], unit: (u) => formatPlaytime(u.playtime_seconds) },
      charm: { title: "魅力人气榜", list: data.charmBoard || [], unit: (u) => `${u.charm || 0} 魅力` },
      activity: { title: "印记活跃榜", list: data.activityBoard || [], unit: (u) => `${u.posts_count || 0} 帖 · ${u.footprints_count || 0} 印迹` },
      xiangqi: { title: "象棋排位榜", list: data.xiangqiBoard || [], unit: (u) => `ELO ${u.xiangqi_elo ?? 1200}` },
    };

    const cur = boards[activeTab] || boards.points;
    const filteredScores = scoreGameFilter
      ? (data.scoreBoards || []).filter((s) => s.game_id === scoreGameFilter)
      : (data.scoreBoards || []);

    const renderShowcaseCard = (u, idx) => {
      const rank = idx + 1;
      const coverSrc = u.swipe_cover_url || u.banner_url || "";
      const tagline = (u.swipe_headline || u.signature || "").trim() || "这个人很神秘，还没有写一句话简介~";
      const bio = (u.bio || "").trim() || "暂无详细简介，点击头像或「看名片」了解更多动态与资料。";
      const rawTags = [
        u.swipe_mbti ? `MBTI · ${u.swipe_mbti}` : "",
        u.swipe_looking_for ? u.swipe_looking_for : "",
        u.vrc_name ? `VRC: ${u.vrc_name}` : "",
        ...(String(u.favorite_tags || "").split(/[,，/\s]+/).filter(Boolean).slice(0, 3)),
      ].filter(Boolean).slice(0, 4);

      return `
        <article class="erp-rank-card ${rank <= 3 ? `top-${rank}` : ""}">
          <div class="erp-rank-cover" data-open-user="${esc(u.username)}">
            ${
              coverSrc
                ? `<img src="${esc(coverSrc)}" alt="${esc(u.nickname || u.username)}" loading="lazy" />`
                : `<div class="erp-rank-cover-fallback">${svgIcon("image", 24)}<span>暂无主页大图</span></div>`
            }
            <span class="erp-rank-badge ${rank <= 3 ? `rank-${rank}` : ""}">#${rank}</span>
            <span class="erp-rank-metric">${esc(cur.unit(u))}</span>
            ${u.is_online ? `<span class="erp-rank-online">在线</span>` : ""}
          </div>
          <div class="erp-rank-body">
            <div class="erp-rank-head">
              <div data-open-user="${esc(u.username)}" style="cursor:pointer;">${avatarHtml(u, 44)}</div>
              <div class="erp-rank-head-info">
                <div class="erp-rank-name">
                  <span data-open-user="${esc(u.username)}" style="cursor:pointer;">${esc(u.nickname || u.username)}</span>
                  ${u.equipped_title ? `<span class="title-chip">${esc(u.equipped_title)}</span>` : ""}
                </div>
                <div style="font-size:12px;color:var(--ink-soft);">@${esc(u.username)}${u.guild_name ? ` · ${esc(u.guild_name)}` : ""}</div>
              </div>
            </div>
            <div class="erp-rank-tagline" title="${esc(tagline)}">${esc(tagline)}</div>
            <div class="erp-rank-bio" title="${esc(bio)}">${esc(bio)}</div>
            ${rawTags.length ? `<div class="erp-rank-tags">${rawTags.map((t) => `<span class="erp-rank-tag">${esc(t)}</span>`).join("")}</div>` : ""}
            <div class="erp-rank-foot">
              <span class="erp-rank-stats">粉丝 ${u.followers_count || 0} · 帖子 ${u.posts_count || 0} · 印迹 ${u.footprints_count || 0}</span>
              <div class="erp-rank-actions">
                <button class="btn small ghost" data-open-user="${esc(u.username)}">看名片</button>
                <button class="btn small" data-dm-user="${esc(u.username)}">私信</button>
              </div>
            </div>
          </div>
        </article>
      `;
    };

    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="panel" style="margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <h1 style="margin:0;font-size:20px;display:flex;align-items:center;gap:8px;">${svgIcon("trophy", 20)} 社区排行榜 · 成员主页展示墙</h1>
            ${data.myRanks
              ? `<p style="margin:4px 0 0;font-size:13px;color:var(--ink-soft);">我的当前排名：积分榜 #${data.myRanks.points} · 时长榜 #${data.myRanks.playtime} · 魅力榜 #${data.myRanks.charm} · 象棋榜 #${data.myRanks.xiangqi || "-"}</p>`
              : `<p style="margin:4px 0 0;font-size:13px;color:var(--ink-soft);">展示成员主页大图、一句话简介与详细资料，点击卡片可查看完整名片或发起私信</p>`}
          </div>
          <div class="tab-pills">
            <button class="tab-pill ${activeTab === "points" ? "active" : ""}" data-rtab="points">积分总榜</button>
            <button class="tab-pill ${activeTab === "playtime" ? "active" : ""}" data-rtab="playtime">游玩时长榜</button>
            <button class="tab-pill ${activeTab === "charm" ? "active" : ""}" data-rtab="charm">魅力人气榜</button>
            <button class="tab-pill ${activeTab === "activity" ? "active" : ""}" data-rtab="activity">印记活跃榜</button>
            <button class="tab-pill ${activeTab === "xiangqi" ? "active" : ""}" data-rtab="xiangqi">象棋排位榜</button>
            <button class="tab-pill ${activeTab === "scores" ? "active" : ""}" data-rtab="scores">游戏高分榜</button>
          </div>
        </div>

        ${
          activeTab !== "scores"
            ? `
          <div class="erp-rank-grid">
            ${(cur.list || []).map((u, idx) => renderShowcaseCard(u, idx)).join("") || `<div class="empty-box">暂无上榜成员</div>`}
          </div>`
            : `
          <div class="panel">
            <div class="tab-pills" style="margin-bottom:12px;">
              <button class="tab-pill ${scoreGameFilter === "" ? "active" : ""}" data-sg="">全部游戏</button>
              ${BUILTIN_GAMES.map((g) => `<button class="tab-pill ${scoreGameFilter === g.id ? "active" : ""}" data-sg="${g.id}">${esc(g.title.split("：")[0])}</button>`).join("")}
            </div>
            <table class="rank-table">
              <thead><tr><th>排名</th><th>玩家</th><th>游戏</th><th>战绩详情</th><th style="text-align:right;">得分</th></tr></thead>
              <tbody>
                ${filteredScores.map((s, idx) => `
                  <tr ${s.username ? `style="cursor:pointer;" data-open-user="${esc(s.username)}"` : ""}>
                    <td class="rank-num ${idx < 3 ? `top${idx + 1}` : ""}">#${idx + 1}</td>
                    <td><div style="display:flex;align-items:center;gap:8px;">${s.avatar_url ? avatarHtml(s, 26) : ""}<strong>${esc(s.player_name)}</strong></div></td>
                    <td>${esc(s.game_id)}</td>
                    <td style="color:var(--ink-soft);font-size:12.5px;">${esc(s.detail_text)}</td>
                    <td style="text-align:right;font-family:var(--font-mono);font-weight:700;color:var(--accent);">${s.score}</td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>`
        }
      </div>
    `;

    document.querySelectorAll("[data-rtab]").forEach((b) => (b.onclick = () => { activeTab = b.dataset.rtab; draw(); }));
    document.querySelectorAll("[data-dm-user]").forEach((b) => (b.onclick = () => navigate(`/messages/${encodeURIComponent(b.dataset.dmUser)}`)));
    document.querySelectorAll("[data-sg]").forEach((b) => (b.onclick = () => { scoreGameFilter = b.dataset.sg; draw(); }));
    document.querySelectorAll("[data-open-user]").forEach((el) => (el.onclick = () => navigate(`/user/${el.dataset.openUser}`)));
  }
  draw();
}

async function renderMessagesPage(targetUsername = null) {
  if (!state.user) return navigate("/login");
  const convData = await api("/api/messages/conversations");
  state.unreadMessages = convData.total_unread || 0;
  renderHeader();
  const activePeer = targetUsername || convData.conversations[0]?.username || convData.suggestedUsers[0]?.username || "";
  let threadData = activePeer ? await api(`/api/messages/${activePeer}`).catch(() => null) : null;

  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="panel dm-layout">
        <div style="border-right:1px solid var(--border);padding-right:14px;">
          <div class="panel-head">
            <h2 class="panel-title">社员私信</h2>
          </div>
          <select class="input-field" id="dm-new-peer" style="margin-bottom:10px;font-size:12.5px;">
            <option value="">+ 选择社员发起私信...</option>
            ${(convData.suggestedUsers || []).map((u) => `<option value="${esc(u.username)}">${esc(u.nickname)} (@${esc(u.username)})</option>`).join("")}
          </select>
          <div>
            ${(convData.conversations || []).map((c) => `
              <div class="dm-conv-item ${c.username === activePeer ? "active" : ""}" data-dm-peer="${esc(c.username)}">
                ${avatarHtml(c, 36)}
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="font-size:13.5px;">${esc(c.nickname)}</strong>
                    ${c.unread_count > 0 ? `<span class="unread-dot">${c.unread_count}</span>` : ""}
                  </div>
                  <div style="font-size:12px;color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(formatPreviewText(c.last_content))}</div>
                </div>
              </div>`).join("") || `<p style="font-size:12.5px;color:var(--ink-muted);">暂无私信会话</p>`}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;">
          ${threadData
            ? `
            <div class="panel-head" style="padding-bottom:10px;border-bottom:1px solid var(--border);">
              <div style="display:flex;align-items:center;gap:8px;">
                ${avatarHtml(threadData.partner, 32)}
                <a href="/user/${esc(threadData.partner.username)}" data-nav style="font-weight:700;">${esc(threadData.partner.nickname)}</a>
                <span class="title-chip">${esc(threadData.partner.equipped_title || "社员")}</span>
              </div>
            </div>
            <div class="dm-thread" id="dm-thread">
              ${(threadData.messages || []).map((m) => `
                <div class="dm-bubble ${m.sender_id === state.user.id ? "mine" : ""}">
                  <div>${renderRichContent(m.content, "text")}</div>
                  ${m.image_url ? `<img src="${esc(m.image_url)}" data-lightbox="${esc(m.image_url)}" style="max-height:160px;border-radius:6px;margin-top:6px;cursor:pointer;" />` : ""}
                  <div style="font-size:10.5px;color:var(--ink-muted);margin-top:4px;text-align:right;">${esc(m.created_at)}</div>
                </div>`).join("") || `<p style="color:var(--ink-muted);font-size:13px;margin:auto;">打个招呼吧~</p>`}
            </div>
            <form id="dm-send-form" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input class="input-field" id="dm-input" name="content" placeholder="输入私信内容..." style="flex:1;min-width:180px;" />
              <button type="button" class="btn btn-sm btn-outline" id="btn-dm-stk">${svgIcon("smile", 14)}</button>
              <label class="upload-chip">${svgIcon("image", 14)} <input type="file" id="dm-img-in" accept="image/*" style="display:none;" /></label>
              <button class="btn btn-sm btn-primary" type="submit">${svgIcon("send", 14)} 发送</button>
            </form>`
            : `<p style="color:var(--ink-muted);margin:auto;">请在左侧选择一位社员开始私信</p>`}
        </div>
      </div>
    </div>
  `;

  document.getElementById("dm-new-peer").onchange = (e) => { if (e.target.value) navigate(`/messages/${e.target.value}`); };
  document.querySelectorAll("[data-dm-peer]").forEach((el) => (el.onclick = () => navigate(`/messages/${el.dataset.dmPeer}`)));
  const threadEl = document.getElementById("dm-thread");
  if (threadEl) threadEl.scrollTop = threadEl.scrollHeight;
  const dmForm = document.getElementById("dm-send-form");
  if (dmForm && threadData) {
    mountStickerPopover(document.getElementById("btn-dm-stk"), document.getElementById("dm-input"));
    dmForm.onsubmit = async (e) => {
      e.preventDefault();
      const file = document.getElementById("dm-img-in").files[0];
      const image_url = file ? await uploadImageFile(file) : "";
      const content = new FormData(dmForm).get("content");
      await api(`/api/messages/${threadData.partner.username}`, { method: "POST", body: JSON.stringify({ content, image_url }) });
      renderMessagesPage(threadData.partner.username);
    };
  }
}

function renderRoute() {
  window.__wtRouteSeq = (window.__wtRouteSeq || 0) + 1;
  renderHeader();
  renderFooter();
  const p = window.location.pathname;
  if (window.__wtSyncXqWaitPill) window.__wtSyncXqWaitPill(sessionStorage.getItem("wt_xq_waiting_label") || "");
  if (p === "/") return renderHome();
  if (p === "/footprints") return renderFootprintsPage();
  if (p === "/discover") return renderDiscoverPage({ state, api, toast, esc, avatarHtml, navigate, mountStickerPopover, uploadImageFile, renderHeader });
  if (p === "/xiangqi") return renderXiangqiPage({ state, api, toast, esc, avatarHtml, navigate });
  if (p === "/vrc") return renderVrcPage();
  if (p === "/arcade" || p === "/play" || p === "/3d") return renderArcadePage();
  if (p === "/games") return renderGamesPage();
  if (p === "/rankings") return renderRankingsPage();
  if (p === "/messages") return renderChatCenter({ state, api, toast, esc, avatarHtml, uploadImageFile, navigate, targetType: "dm" });
  const gmChat = p.match(/^\/messages\/group\/(\d+)$/);
  if (gmChat) return renderChatCenter({ state, api, toast, esc, avatarHtml, uploadImageFile, navigate, targetType: "group", targetId: gmChat[1] });
  const mm = p.match(/^\/messages\/([^/]+)$/);
  if (mm) return renderChatCenter({ state, api, toast, esc, avatarHtml, uploadImageFile, navigate, targetType: "dm", targetId: mm[1] });
  const ugm = p.match(/^\/user-game\/(\d+)$/);
  if (ugm) return renderTapTapGameHub({ type: "community", id: ugm[1] });
  const gm = p.match(/^\/games\/([^/]+)$/);
  if (gm) return renderTapTapGameHub({ type: "official", slug: gm[1] });
  if (p === "/forum") return renderForumPage();
  if (p === "/events") return renderEventsPage({ state, api, toast, esc, avatarHtml, navigate });
  const fm = p.match(/^\/forum\/(\d+)$/);
  if (fm) return renderForumPage(fm[1]);
  if (p === "/store") return renderStorePage();
  if (p === "/live") return renderLiveHub({ state, api, toast, esc, avatarHtml, navigate });
  if (p === "/support") return renderSupportPage();
  if (p === "/legal/terms") return renderLegalPage("terms");
  if (p === "/legal/privacy") return renderLegalPage("privacy");
  if (p === "/legal/refund") return renderLegalPage("refund");
  if (p === "/login") return renderAuthPage("login");
  if (p === "/register") return renderAuthPage("register");
  if (p === "/forgot-password") return renderForgotPasswordPage();
  if (p === "/profile") return renderProfilePage();
  const um = p.match(/^\/user\/([^/]+)$/);
  if (um) return renderProfilePage(um[1]);
  if (p === "/admin") return renderAdminPage({ state, api, toast, esc, navigate });
  return renderHome();
}

document.addEventListener("click", (e) => {
  const cardBtn = e.target.closest("[data-user-card]");
  if (cardBtn) { e.preventDefault(); e.stopPropagation(); openUserMiniCard(cardBtn.dataset.userCard); return; }
  const navEl = e.target.closest("[data-nav]");
  if (navEl) { e.preventDefault(); navigate(navEl.getAttribute("href")); return; }
  const detailBtn = e.target.closest("[data-game-detail]");
  if (detailBtn) { navigate(`/games/${detailBtn.dataset.gameDetail}`); return; }
  const webglBtn = e.target.closest("[data-webgl-play]");
  if (webglBtn) { navigate(`/arcade?play=${webglBtn.dataset.webglPlay}`); return; }
  const lb = e.target.closest("[data-lightbox]");
  if (lb) { openLightbox(lb.dataset.lightbox); }
});

window.addEventListener("popstate", renderRoute);

function connectEventStream() {
  if (typeof EventSource === "undefined") return;
  if (window.__wtSse) {
    try { window.__wtSse.close(); } catch {}
    window.__wtSse = null;
  }
  if (document.hidden) return;
  if (!window.__wtSseLifecycleBound) {
    window.__wtSseLifecycleBound = true;
    const closeSse = () => {
      if (window.__wtSse) {
        try { window.__wtSse.close(); } catch {}
        window.__wtSse = null;
      }
    };
    window.addEventListener("pagehide", closeSse);
    window.addEventListener("beforeunload", closeSse);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) closeSse();
      else connectEventStream();
    });
  }
  try {
    let cid = localStorage.getItem("wt_cid");
    if (!cid) {
      cid = `c_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem("wt_cid", cid);
    }
    const es = new EventSource(`/api/events/stream?cid=${encodeURIComponent(cid)}`);
    window.__wtSse = es;
    es.addEventListener("new_post", (ev) => {
      try {
        window.dispatchEvent(new CustomEvent("wt:new_post", { detail: JSON.parse(ev.data) }));
      } catch {}
    });
    es.addEventListener("dm_message", (ev) => {
      try {
        window.dispatchEvent(new CustomEvent("wt:dm_message", { detail: JSON.parse(ev.data) }));
      } catch {}
    });
    es.addEventListener("group_message", (ev) => {
      try {
        window.dispatchEvent(new CustomEvent("wt:group_message", { detail: JSON.parse(ev.data) }));
      } catch {}
    });
    es.addEventListener("notification", () => {
      if (!state.user) return;
      state.unreadNotifications = (state.unreadNotifications || 0) + 1;
      const badge = document.getElementById("notif-bell-badge");
      const tot = state.unreadNotifications + (state.unreadMessages || 0) + (state.pendingFriendRequests || 0);
      if (badge) {
        badge.textContent = String(tot);
        badge.style.display = tot > 0 ? "inline-block" : "none";
      }
    });
    es.addEventListener("vrc_status_update", (ev) => {
      try {
        const d = JSON.parse(ev.data);
        const idx = (state.vrcMembers || []).findIndex((m) => m.username === d.username);
        if (idx >= 0) state.vrcMembers[idx] = { ...state.vrcMembers[idx], ...d, is_online: true };
        window.dispatchEvent(new CustomEvent("wt:vrc_status_update", { detail: d }));
      } catch {}
    });
    es.addEventListener("new_community_game", (ev) => {
      try {
        const g = JSON.parse(ev.data);
        if (!Array.isArray(state.communityGames)) state.communityGames = [];
        if (!state.communityGames.some((x) => x.id === g.id)) {
          state.communityGames.unshift(g);
          window.dispatchEvent(new CustomEvent("wt:new_community_game", { detail: g }));
        }
      } catch {}
    });
    ["random_chat_matched", "random_chat_message", "random_chat_ended", "random_chat_revealed", "xiangqi_matched", "xiangqi_update", "xiangqi_invite"].forEach((evName) => {
      es.addEventListener(evName, (ev) => {
        try { window.dispatchEvent(new CustomEvent(`wt:${evName}`, { detail: JSON.parse(ev.data) })); } catch {}
      });
    });
    if (!window.__wtXqInvPopupBound) {
      window.__wtXqInvPopupBound = true;
      window.addEventListener("wt:xiangqi_invite", (ev) => {
        const inv = ev.detail;
        if (!inv?.gameId) return;
        const root = document.getElementById("modal-root");
        root.innerHTML = `
          <div class="modal-backdrop" id="xq-pop-bg">
            <div class="modal-box" style="max-width:380px;text-align:center;padding:24px;">
              <div style="font-size:11.5px;font-weight:800;color:#9A5B13;letter-spacing:0.1em;margin-bottom:6px;">XIANGQI INVITE · 象棋对战邀请</div>
              <h3 style="margin:0 0 12px;font-size:18px;">${esc(inv.fromNickname || "棋友")} 邀请你下一局象棋！</h3>
              <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">10+5 快棋 · 无需注册即可直接开局</p>
              <div style="display:flex;gap:10px;justify-content:center;">
                <button type="button" class="btn btn-outline" id="xq-pop-decline">婉拒</button>
                <button type="button" class="btn btn-primary" id="xq-pop-accept">接受对弈</button>
              </div>
            </div>
          </div>
        `;
        document.getElementById("xq-pop-decline").onclick = () => (root.innerHTML = "");
        document.getElementById("xq-pop-bg").onclick = (e) => { if (e.target.id === "xq-pop-bg") root.innerHTML = ""; };
        document.getElementById("xq-pop-accept").onclick = () => {
          root.innerHTML = "";
          navigate(`/xiangqi?room=${inv.gameId}`);
        };
      });
    }
    if (!window.__wtSyncXqWaitPill) {
      window.__wtSyncXqWaitPill = (label) => {
        let el = document.getElementById("wt-xq-wait-pill");
        const onXq = window.location.pathname === "/xiangqi";
        if (!label || onXq) { if (el) el.remove(); return; }
        if (!el) {
          el = document.createElement("button");
          el.type = "button";
          el.id = "wt-xq-wait-pill";
          el.className = "wt-xq-wait-pill";
          el.onclick = () => navigate("/xiangqi");
          document.body.appendChild(el);
        }
        el.innerHTML = `<span class="online-dot"></span><span>${esc(label)}</span>`;
      };
    }
    if (!window.__wtXqMatchedGlobalBound) {
      window.__wtXqMatchedGlobalBound = true;
      window.addEventListener("wt:xiangqi_matched", (ev) => {
        const g = ev.detail?.game;
        sessionStorage.removeItem("wt_xq_waiting_label");
        if (window.__wtSyncXqWaitPill) window.__wtSyncXqWaitPill("");
        if (!g || document.getElementById("xiangqi-page-root")) return;
        const myKey = state.user ? `u:${state.user.id}` : `g:${localStorage.getItem("wt_cid") || ""}`;
        const opp = g.red?.actorKey === myKey ? g.black : g.red;
        toast("象棋匹配成功！对手已就位，快来下棋~");
        const root = document.getElementById("modal-root");
        root.innerHTML = `
          <div class="modal-backdrop" id="xq-mready-bg">
            <div class="modal-box" style="max-width:380px;text-align:center;padding:24px;">
              <div style="font-size:11.5px;font-weight:800;color:#2E8B6E;letter-spacing:0.1em;margin-bottom:6px;">MATCH READY · 象棋匹配成功</div>
              <h3 style="margin:0 0 10px;font-size:18px;">对手 ${esc(opp?.nickname || "棋友")} 已就位！</h3>
              <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">棋局已经开局，点击立即回到棋桌开始对弈~</p>
              <div style="display:flex;gap:10px;justify-content:center;">
                <button type="button" class="btn btn-outline" id="xq-mready-later">稍后</button>
                <button type="button" class="btn btn-primary" id="xq-mready-go">立即回来下棋</button>
              </div>
            </div>
          </div>
        `;
        document.getElementById("xq-mready-later").onclick = () => (root.innerHTML = "");
        document.getElementById("xq-mready-bg").onclick = (e) => { if (e.target.id === "xq-mready-bg") root.innerHTML = ""; };
        document.getElementById("xq-mready-go").onclick = () => {
          root.innerHTML = "";
          navigate(`/xiangqi?room=${g.id}`);
        };
      });
    }
  } catch {}
}

async function init() {
  const pendingInv = new URLSearchParams(window.location.search).get("invite");
  if (pendingInv) localStorage.setItem("wt_pending_invite", pendingInv.trim().toUpperCase());
  const [boot, gamesRes] = await Promise.all([api("/api/bootstrap"), api("/api/games")]);
  Object.assign(state, {
    siteConfig: boot.siteConfig,
    user: boot.user,
    checkedInToday: boot.checkedInToday,
    checkinState: boot.checkinState || null,
    dailyPoll: boot.dailyPoll || null,
    pulse: boot.pulse || [],
    newcomers: boot.newcomers || [],
    upcomingEvents: boot.upcomingEvents || [],
    stats: boot.stats,
    boards: boot.boards || [],
    announcements: boot.announcements || [],
    recentFootprints: boot.recentFootprints || [],
    vrcWorlds: boot.vrcWorlds || [],
    topScores: boot.topScores || [],
    chibiRoles: boot.chibiRoles || [],
    badgesCatalog: boot.badgesCatalog || [],
    framesCatalog: boot.framesCatalog || [],
    themesCatalog: boot.themesCatalog || [],
    titlesCatalog: boot.titlesCatalog || [],
    giftCatalog: boot.giftCatalog || [],
    pointsCap: boot.pointsCap || 5000,
    isVip: Boolean(boot.isVip),
    ownedGames: boot.ownedGames || [],
    unreadNotifications: boot.unreadNotifications || 0,
    unreadMessages: boot.unreadMessages || 0,
    pendingFriendRequests: boot.pendingFriendRequests || 0,
    followCounts: boot.followCounts || { followers_count: 0, following_count: 0 },
    presence: boot.presence || { onlineTotal: 1, onlineMembersCount: 0, onlineMembers: [] },
    profileCompletion: boot.profileCompletion || null,
    vrcMembers: boot.vrcMembers || [],
    communityGames: boot.communityGames || [],
    miniRankings: boot.miniRankings || { points: [], playtime: [], charm: [] },
    games: gamesRes.games,
  });
  renderRoute();
  connectEventStream();

  if (!window.__wtErrCaptureBound) {
    window.__wtErrCaptureBound = true;
    window.__wtRecentErrors = [];
    window.addEventListener("error", (ev) => {
      window.__wtRecentErrors.push(`${ev.message || "Error"} (${ev.filename || ""}:${ev.lineno || 0})`);
      if (window.__wtRecentErrors.length > 5) window.__wtRecentErrors.shift();
    });
    window.addEventListener("unhandledrejection", (ev) => {
      window.__wtRecentErrors.push(`PromiseRejection: ${ev.reason?.message || ev.reason || "unknown"}`);
      if (window.__wtRecentErrors.length > 5) window.__wtRecentErrors.shift();
    });
  }

  function openFeedbackModal() {
    const root = document.getElementById("modal-root");
    let shotUrl = "";
    let cat = "网站报错 / Bug";
    const cats = ["网站报错 / Bug", "象棋 / 游戏问题", "功能建议", "其他反馈"];
    const errCount = (window.__wtRecentErrors || []).length;
    root.innerHTML = `
      <div class="modal-backdrop" id="fb-bg">
        <div class="modal-box" style="max-width:460px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;font-size:17px;">问题反馈与报错渠道</h3>
            <button type="button" class="btn btn-sm btn-outline" id="fb-close">✕</button>
          </div>
          <form id="fb-form" style="display:flex;flex-direction:column;gap:10px;">
            <div class="gc-tag-chips" id="fb-cats">
              ${cats.map((c, i) => `<button type="button" class="gc-tag-chip ${i === 0 ? "active" : ""}" data-fbcat="${esc(c)}">${esc(c)}</button>`).join("")}
            </div>
            <textarea class="input-field" name="message" rows="4" minlength="2" maxlength="1000" placeholder="请描述遇到的问题、报错现象或改进建议..." required></textarea>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <label class="upload-chip"><span>上传报错截图 (可选)</span><input type="file" id="fb-shot-file" accept="image/*" style="display:none;" /></label>
              <img id="fb-shot-prev" style="display:none;height:38px;border-radius:6px;border:1px solid var(--border);" />
            </div>
            <input class="input-field" name="email" value="${esc(state.user?.email || "")}" placeholder="联系邮箱（可选，方便回复你）" />
            <div style="font-size:11.5px;color:var(--ink-muted);">将自动附带当前页面路径${errCount ? ` · 已捕获 ${errCount} 条最近报错日志` : ""}</div>
            <button type="submit" class="btn btn-primary">提交反馈</button>
          </form>
        </div>
      </div>
    `;
    document.getElementById("fb-close").onclick = () => (root.innerHTML = "");
    document.getElementById("fb-bg").onclick = (e) => { if (e.target.id === "fb-bg") root.innerHTML = ""; };
    root.querySelectorAll("[data-fbcat]").forEach((b) => {
      b.onclick = () => {
        cat = b.dataset.fbcat;
        root.querySelectorAll("[data-fbcat]").forEach((x) => x.classList.toggle("active", x === b));
      };
    });
    document.getElementById("fb-shot-file").onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        shotUrl = await uploadImageFile(f, { maxWidth: 1200, maxHeight: 900, quality: 0.85 });
        const prev = document.getElementById("fb-shot-prev");
        prev.src = shotUrl;
        prev.style.display = "inline-block";
        toast("截图已上传");
      } catch (err) { toast(err.message); }
    };
    document.getElementById("fb-form").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await api("/api/support", {
          method: "POST",
          body: JSON.stringify({
            category: cat,
            message: fd.get("message"),
            email: fd.get("email"),
            page_url: window.location.pathname + window.location.search,
            screenshot_url: shotUrl,
            error_log: (window.__wtRecentErrors || []).join(" | "),
          }),
        });
        root.innerHTML = "";
        toast(res.message || "反馈已收到！");
      } catch (err) { toast(err.message); }
    };
  }

  if (!document.getElementById("wt-feedback-fab")) {
    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "wt-feedback-fab";
    fab.className = "wt-feedback-fab";
    fab.textContent = "反馈 / 报错";
    fab.onclick = openFeedbackModal;
    document.body.appendChild(fab);
  }

  let cid = localStorage.getItem("wt_cid");
  if (!cid) {
    cid = Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("wt_cid", cid);
  }
  const pingPresence = async () => {
    try {
      const p = await api("/api/presence/ping", { method: "POST", body: JSON.stringify({ cid, path: window.location.pathname }) });
      state.presence = p;
      document.querySelectorAll(".online-count-num").forEach((el) => (el.textContent = String(p.onlineTotal || 1)));
      if (state.user && p.unreadNotifications !== undefined) {
        state.unreadNotifications = p.unreadNotifications;
        state.unreadMessages = p.unreadMessages || 0;
        state.pendingFriendRequests = p.pendingFriendRequests || 0;
        const badge = document.getElementById("notif-bell-badge");
        const tot = state.unreadNotifications + state.unreadMessages + state.pendingFriendRequests;
        if (badge) {
          badge.textContent = String(tot);
          badge.style.display = tot > 0 ? "inline-block" : "none";
        }
      }
    } catch {}
  };
  pingPresence();
  setInterval(pingPresence, 25000);
  mountGuestRewardBar({ state, api, toast, esc, onAuthed: () => { renderHeader(); render(); } });
  mountPwaInstallBanner(toast);
  initI18n();
  window.addEventListener("wt:langchange", () => {
    const sel = document.getElementById("wt-lang-select");
    if (sel) sel.value = getLang();
    document.querySelectorAll("[data-set-lang]").forEach((b) => b.classList.toggle("active", b.dataset.setLang === getLang()));
  });
}

init();
