import {
  BUILTIN_GAMES,
  mountNightfall,
  mountEmberSurvivor,
  mountTidelanternDuel,
  mountCipherBreaker,
  sfx,
} from "./games/arcade.js";
import { renderAdminPage } from "./admin.js";
import { renderRichContent, mountStickerPopover, insertAtCursor } from "./stickers.js";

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
  if (window.location.pathname !== path) history.pushState({}, "", path);
  renderRoute();
  window.scrollTo({ top: 0, behavior: "smooth" });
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
          <h3 style="margin:0;">🌀 360° 全景沉浸预览 · ${esc(title)}（鼠标左右拖拽旋转视角）</h3>
          <button class="btn btn-sm btn-outline" id="pano-close">✕ 关闭</button>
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

async function uploadImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api("/api/upload/image", {
          method: "POST",
          body: JSON.stringify({ dataUrl: reader.result, filename: file.name }),
        });
        resolve(res.url);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

function renderHeader() {
  const p = window.location.pathname;
  const navLeft = [
    { path: "/", label: "社区主页" },
    { path: "/footprints", label: "印迹广场" },
    { path: "/forum", label: "论坛板块" },
  ];
  const navRight = [
    { path: "/vrc", label: "VRC 地图" },
    { path: "/arcade", label: "3D与小游戏" },
  ];
  if (state.user && state.user.role === "admin") {
    navRight.push({ path: "/admin", label: "🛡️ 后台" });
  }

  document.getElementById("site-header").innerHTML = `
    <div class="container nav-inner">
      <div class="nav-group">
        ${navLeft.map((n) => `<a href="${n.path}" data-nav class="nav-link ${p === n.path ? "active" : ""}">${n.label}</a>`).join("")}
      </div>
      <a href="/" data-nav class="brand-emblem">
        <span class="brand-title">${esc(state.siteConfig.siteName || "梧桐推理游研社")}</span>
        <span class="brand-sub">同好论坛 · 印迹</span>
      </a>
      <div class="nav-group">
        ${navRight.map((n) => `<a href="${n.path}" data-nav class="nav-link ${p.startsWith(n.path) ? "active" : ""}">${n.label}</a>`).join("")}
        ${
          state.user
            ? `<a href="/profile" data-nav class="nav-link ${p === "/profile" ? "active" : ""}" style="display:inline-flex;align-items:center;gap:6px;">${avatarHtml(state.user, 24)} ${esc(state.user.nickname)}</a>`
            : `<a href="/login" data-nav class="nav-link ${p === "/login" ? "active" : ""}">登录/注册</a>`
        }
      </div>
    </div>
  `;
}

function renderFooter() {
  const cfg = state.siteConfig;
  document.getElementById("site-footer").innerHTML = `
    <div class="container">
      <div>${esc(cfg.tagline || "推理同好论坛 · 印迹动态 · VRChat 地图与自研 3D/2D 作品分享")}</div>
      <div class="footer-links">
        <a href="/store" data-nav>☕ 支持创作与作品合集</a>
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

async function renderHome() {
  let activeBoard = "";
  let sortMode = "latest";
  let showComposer = false;
  const postsRes = await api("/api/forum/posts");
  let allPosts = postsRes.posts;

  let myBadges = [];
  if (state.user) {
    try { myBadges = JSON.parse(state.user.badges_json || "[]"); } catch {}
  }

  const loginCardHtml = state.user
    ? `
      <div class="login-panel cut-br">
        <div class="login-panel-title">
          <div style="display:flex;align-items:center;gap:10px;">
            ${avatarHtml(state.user, 42)}
            <div>
              <div>${esc(state.user.nickname)} <span class="title-chip">${esc(state.user.equipped_title || "见习小侦探")}</span></div>
              <small style="color:var(--ink-soft);font-family:var(--font-mono);">PTS ${state.user.points} · 印记 ${myBadges.length}/10</small>
            </div>
          </div>
        </div>
        <div class="login-actions-row">
          <button class="btn btn-sm ${state.checkedInToday ? "btn-outline" : "btn-gold"}" id="btn-checkin">${state.checkedInToday ? "☀️ 今日已签到 ✓" : "☀️ 每日签到 +15"}</button>
          <a href="/profile" data-nav class="btn btn-sm btn-blue">✨ 个人与印记</a>
        </div>
      </div>
    `
    : `
      <div class="login-panel cut-br">
        <div class="login-panel-title">
          <span>社员通行证 · 登录</span>
          <small style="color:var(--ink-soft);">社员专属通行证</small>
        </div>
        <form id="home-login-form" class="login-form-row">
          <div class="login-inputs">
            <input class="input-field" name="account" placeholder="用户名或邮箱" required />
            <input class="input-field" name="password" type="password" placeholder="密码" required />
          </div>
          <button type="submit" class="btn-gold-tall">登录</button>
        </form>
        <div class="login-actions-row">
          <a href="/register" data-nav class="btn btn-sm btn-blue">👤 注册入社</a>
          <a href="/footprints" data-nav class="btn btn-sm btn-outline">🐾 逛印迹广场</a>
        </div>
      </div>
    `;

  function drawHome() {
    const shownPosts = activeBoard ? allPosts.filter((p) => p.board_slug === activeBoard) : allPosts;
    const sortedPosts = sortMode === "hot"
      ? [...shownPosts].sort((a, b) => (b.likes_count * 3 + b.replies_count * 2) - (a.likes_count * 3 + a.replies_count * 2))
      : shownPosts;

    document.getElementById("main-content").innerHTML = `
      <section class="hero-banner" style="padding:22px 0;">
        <div class="container grid-12" style="align-items:center;">
          <div class="span-7">
            <div class="hero-eyebrow">WUTONG COMMUNITY // 贝克街式同好推理社区</div>
            <h1 class="hero-headline" style="font-size:36px;">梧桐推理<span>同好论坛</span></h1>
            <p class="hero-sub">分享推理脑洞、日常印迹打卡、收集社员印记，顺便一起逛自建 VRChat 地图与 3D 小空间。</p>
            <div class="hero-cta-row">
              <button class="btn btn-gold cut-pill" id="btn-toggle-compose">✍️ 立即发帖</button>
              <a href="/footprints" data-nav class="btn btn-berry cut-pill">🐾 写一条印迹</a>
              <a href="/vrc" data-nav class="btn btn-outline">🌐 VRC 地图馆</a>
              <a href="/arcade" data-nav class="btn btn-outline">🧊 3D与小游戏</a>
            </div>
          </div>
          <div class="span-5">
            <div class="hero-stage cut-br" style="min-height:220px;">
              <img src="/assets/kawaii/hero_chiffon_cutout.png" alt="戚风看板娘" class="hero-cutout" style="width:170px;top:-28px;" />
              ${loginCardHtml}
            </div>
          </div>
        </div>
      </section>

      <section class="section-wrap">
        <div class="container grid-12">
          <!-- Left 8 Cols: Primary Forum -->
          <div class="span-8">
            <div class="sheet-panel" style="margin-bottom:16px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
                <div class="tab-pills">
                  <button class="tab-pill ${activeBoard === "" ? "active" : ""}" data-hboard="">全部 (${allPosts.length})</button>
                  ${state.boards.map((b) => `<button class="tab-pill ${activeBoard === b.slug ? "active" : ""}" data-hboard="${esc(b.slug)}">${esc(b.icon)} ${esc(b.name)}</button>`).join("")}
                </div>
                <div class="tab-pills">
                  <button class="tab-pill ${sortMode === "latest" ? "active" : ""}" data-hsort="latest">最新</button>
                  <button class="tab-pill ${sortMode === "hot" ? "active" : ""}" data-hsort="hot">热门</button>
                </div>
              </div>

              ${
                showComposer
                  ? `
                <form id="inline-post-form" style="background:var(--paper-alt);padding:14px;border:1.5px solid var(--ink);margin-bottom:14px;display:flex;flex-direction:column;gap:8px;">
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <select class="input-field" name="board_slug" style="max-width:170px;">${state.boards.map((b) => `<option value="${esc(b.slug)}">${esc(b.name)}</option>`).join("")}</select>
                    <input class="input-field" name="title" placeholder="帖子标题..." required style="flex:1;min-width:180px;" />
                    <select class="input-field" id="inline-post-fmt" name="content_format" style="max-width:150px;">
                      <option value="text">📝 普通文本</option>
                      <option value="html">&lt;/&gt; HTML 嵌入</option>
                    </select>
                  </div>
                  <div id="html-snippets-bar" style="display:none;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm btn-outline" data-snip="bili">📺 插入B站视频</button>
                    <button type="button" class="btn btn-sm btn-outline" data-snip="details">🕵️ 插入折叠剧透</button>
                    <button type="button" class="btn btn-sm btn-outline" data-snip="card">🎨 插入彩色便签</button>
                  </div>
                  <textarea class="input-field" id="inline-post-ta" name="content" rows="4" placeholder="写下你的推理、日常或 HTML 嵌入代码..." required></textarea>
                  <div id="inline-html-preview" class="forum-html-body" style="display:none;background:#fff;padding:10px;border:1px dashed var(--sky);"></div>
                  <div class="composer-toolbar" style="justify-content:space-between;">
                    <div style="display:flex;gap:6px;align-items:center;">
                      <button type="button" class="btn btn-sm btn-outline" id="btn-home-post-stk">😊 表情包</button>
                      <label class="upload-chip">📷 发图 <input type="file" id="inline-post-img" accept="image/*" multiple style="display:none;" /></label>
                      <button type="button" class="btn btn-sm btn-outline" id="btn-home-html-prev" style="display:none;">👁️ 预览HTML</button>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-sm btn-gold" type="submit">发布帖子 (+10积分)</button>
                      <button class="btn btn-sm btn-outline" type="button" id="cancel-inline-post">收起</button>
                    </div>
                  </div>
                </form>`
                  : ""
              }

              <div>
                ${sortedPosts
                  .slice(0, 14)
                  .map(
                    (p) => `
                  <div class="post-row" data-open-post="${p.id}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                      <strong style="font-size:15.5px;">${p.is_pinned ? "📌 " : ""}${esc(p.title)}</strong>
                      <span style="font-family:var(--font-mono);font-size:12px;color:var(--ink-soft);">👍 ${p.likes_count} · 💬 ${p.replies_count}</span>
                    </div>
                    <div style="font-size:13px;color:var(--ink-soft);margin:4px 0 6px;">${esc((p.content || "").slice(0, 88))}${(p.content || "").length > 88 ? "..." : ""}</div>
                    <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ink-soft);">
                      ${avatarHtml(p, 22)} <strong>${esc(p.author_name)}</strong>
                      <span class="title-chip">${esc(p.equipped_title || "社员")}</span>
                      <span>[${esc(p.board_name)}] · ${esc(p.created_at)}</span>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <!-- Right 4 Cols: 印迹 + 印记 + VRC & 3D 辅助 -->
          <div class="span-4" style="display:flex;flex-direction:column;gap:16px;">
            <div class="sheet-panel tint-berry">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <strong style="font-family:var(--font-display);font-size:16px;">🐾 社员印迹动态</strong>
                <a href="/footprints" data-nav style="font-size:12px;color:var(--berry);font-weight:700;">全部印迹 →</a>
              </div>
              <form id="quick-fp-form" style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
                <input class="input-field" id="quick-fp-input" name="content" placeholder="留下一条此刻的印迹..." />
                <div class="composer-toolbar" style="justify-content:space-between;">
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="btn btn-sm btn-outline" id="btn-quick-fp-stk">😊</button>
                    <label class="upload-chip">📷 发图 <input type="file" id="quick-fp-img" accept="image/*" style="display:none;" /></label>
                  </div>
                  <button class="btn btn-sm btn-berry" type="submit">发布</button>
                </div>
              </form>
              ${state.recentFootprints
                .slice(0, 4)
                .map(
                  (f) => `
                <div class="fp-card">
                  <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                    <strong>${esc(f.nickname)}</strong>
                    <span class="fp-mood">${esc(f.mood)}</span>
                  </div>
                  <div style="font-size:13px;color:var(--ink);">${renderRichContent(f.content, "text")}</div>
                  ${f.image_url ? `<img src="${esc(f.image_url)}" data-lightbox="${esc(f.image_url)}" style="max-height:110px;border-radius:6px;margin-top:6px;cursor:pointer;" />` : ""}
                </div>`
                )
                .join("")}
            </div>

            <div class="sheet-panel">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <strong style="font-family:var(--font-display);font-size:16px;">🏅 社员印记 (${myBadges.length}/10)</strong>
                <a href="/footprints" data-nav style="font-size:12px;color:var(--sky);font-weight:700;">图鉴 →</a>
              </div>
              <div class="seal-grid">
                ${state.badgesCatalog
                  .map((b) => {
                    const has = myBadges.includes(b.id);
                    return `<div class="seal-item ${has ? "unlocked" : "locked"}" title="${esc(b.desc)}"><span style="font-size:18px;">${b.icon}</span><span>${esc(b.name.slice(0, 4))}</span></div>`;
                  })
                  .join("")}
              </div>
            </div>

            <div class="sheet-panel tint-sky">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <strong style="font-family:var(--font-display);font-size:16px;">🌐 VRC 地图 & 3D 辅助</strong>
                <a href="/vrc" data-nav style="font-size:12px;color:var(--sky);font-weight:700;">全部 →</a>
              </div>
              ${state.vrcWorlds
                .slice(0, 2)
                .map(
                  (w) => `
                <div style="display:flex;gap:10px;align-items:center;background:#fff;padding:8px;border:1px solid var(--border-ink);margin-bottom:8px;">
                  <img src="${esc(w.cover_url)}" style="width:68px;height:46px;object-fit:cover;" />
                  <div style="flex:1;min-width:0;">
                    <div style="font-weight:700;font-size:13px;">${esc(w.title)}</div>
                    <a href="/vrc" data-nav style="font-size:11.5px;color:var(--sky);">进入地图 / 360°全景 →</a>
                  </div>
                </div>`
                )
                .join("")}
              <a href="/arcade" data-nav class="btn btn-sm btn-dark" style="width:100%;">🧊 打开 3D 展厅与小游戏</a>
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById("btn-toggle-compose").onclick = () => {
      if (!state.user) return navigate("/login");
      showComposer = !showComposer;
      drawHome();
    };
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
      fmtSel.onchange = () => {
        const isHtml = fmtSel.value === "html";
        snipBar.style.display = isHtml ? "flex" : "none";
        prevBtn.style.display = isHtml ? "inline-flex" : "none";
        if (!isHtml) prevBox.style.display = "none";
      };
      prevBtn.onclick = () => {
        prevBox.style.display = prevBox.style.display === "none" ? "block" : "none";
        prevBox.innerHTML = renderRichContent(ta.value, "html");
      };
      snipBar.querySelectorAll("[data-snip]").forEach((b) => {
        b.onclick = () => {
          const map = {
            bili: `<iframe src="https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&autoplay=0"></iframe>`,
            details: `<details><summary>点击展开推理剧透 / 线索</summary><p>这里填写隐藏内容...</p></details>`,
            card: `<blockquote><strong>💡 推理笔记：</strong>把你的关键线索写在这里！</blockquote>`,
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
        toast("发帖成功！积分 +10");
        navigate(`/forum/${res.post.id}`);
      };
    }

    mountStickerPopover(document.getElementById("btn-quick-fp-stk"), document.getElementById("quick-fp-input"));
    document.getElementById("quick-fp-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return navigate("/login");
      const content = new FormData(e.target).get("content");
      const file = document.getElementById("quick-fp-img").files[0];
      const image_url = file ? await uploadImageFile(file) : "";
      const res = await api("/api/footprints", { method: "POST", body: JSON.stringify({ content, image_url }) });
      state.recentFootprints.unshift(res.footprint);
      toast("印迹已发布！解锁「留下印迹」印记");
      drawHome();
    };

    const checkinBtn = document.getElementById("btn-checkin");
    if (checkinBtn) {
      checkinBtn.onclick = async () => {
        const res = await api("/api/checkin", { method: "POST" });
        state.checkedInToday = true;
        state.user.points = res.points;
        toast(res.alreadyCheckedIn ? "今天已经签过到啦" : "签到成功！积分 +15，解锁「晨光打卡」印记");
        renderHome();
      };
    }

    document.querySelectorAll("[data-hboard]").forEach((b) => (b.onclick = () => { activeBoard = b.dataset.hboard; drawHome(); }));
    document.querySelectorAll("[data-hsort]").forEach((b) => (b.onclick = () => { sortMode = b.dataset.hsort; drawHome(); }));
    document.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));

    const loginForm = document.getElementById("home-login-form");
    if (loginForm) {
      loginForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(loginForm);
        try {
          const res = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ account: fd.get("account"), password: fd.get("password") }) });
          state.user = res.user;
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
  const data = await api("/api/footprints");
  let myBadges = [];
  if (state.user) { try { myBadges = JSON.parse(state.user.badges_json || "[]"); } catch {} }

  document.getElementById("main-content").innerHTML = `
    <div class="container section-block grid-12">
      <div class="span-8">
        <div class="sheet-panel" style="margin-bottom:16px;">
          <h1 style="margin:0 0 10px;font-size:22px;">🐾 印迹广场（社员动态）</h1>
          <form id="fp-page-form" style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <select class="input-field" name="mood" style="max-width:140px;">
                <option>☕ 摸鱼</option><option>🔍 推理中</option><option>🌐 VRC打卡</option><option>🧊 3D漫游</option><option>💡 脑洞</option>
              </select>
              <input class="input-field" name="location_tag" placeholder="所在地点/作品标签（可选）" style="max-width:220px;" />
            </div>
            <textarea class="input-field" id="fp-page-ta" name="content" rows="2" placeholder="${state.user ? "记录此刻的想法、推理灵感或游玩截图..." : "请先登录后发布印迹"}"></textarea>
            <div class="composer-toolbar" style="justify-content:space-between;">
              <div style="display:flex;gap:6px;align-items:center;">
                <button type="button" class="btn btn-sm btn-outline" id="btn-fp-page-stk">😊 表情包</button>
                <label class="upload-chip">📷 发图 (最多4张) <input type="file" id="fp-img-input" accept="image/*" multiple style="display:none;" /></label>
              </div>
              <button class="btn btn-sm btn-berry" type="submit">发布印迹 (+5积分)</button>
            </div>
          </form>
        </div>

        <div id="fp-list">
          ${data.footprints
            .map(
              (f) => `
            <div class="sheet-panel" style="margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  ${avatarHtml(f, 34)}
                  <a href="/user/${esc(f.username)}" data-nav style="font-weight:700;">${esc(f.nickname)}</a>
                  <span class="fp-mood">${esc(f.mood)}</span>
                  ${f.location_tag ? `<small style="color:var(--sky);">📍 ${esc(f.location_tag)}</small>` : ""}
                </div>
                <small style="color:var(--ink-soft);">${esc(f.created_at)}</small>
              </div>
              <div style="margin:0 0 8px;">${renderRichContent(f.content, "text")}</div>
              ${(() => {
                let imgs = [];
                try { imgs = JSON.parse(f.images_json || "[]"); } catch {}
                if (!imgs.length && f.image_url) imgs = [f.image_url];
                return imgs.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">${imgs.map((u) => `<img src="${esc(u)}" data-lightbox="${esc(u)}" style="max-height:160px;border-radius:8px;cursor:pointer;" />`).join("")}</div>` : "";
              })()}
              <div style="display:flex;gap:8px;align-items:center;">
                <button class="btn btn-sm ${f.likedByMe ? "btn-gold" : "btn-outline"}" data-fp-like="${f.id}">🐾 踩一脚 (${f.likes_count})</button>
                ${state.user && (state.user.id === f.user_id || state.user.role === "admin") ? `<button class="btn btn-sm btn-danger" data-fp-del="${f.id}">删除</button>` : ""}
              </div>
              <div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border-ink);">
                ${(f.comments || []).map((c) => `<div style="font-size:13px;margin-bottom:6px;"><strong>${esc(c.nickname)}：</strong>${renderRichContent(c.content, "text")}${c.image_url ? `<br><img src="${esc(c.image_url)}" data-lightbox="${esc(c.image_url)}" style="max-height:110px;border-radius:6px;margin-top:4px;cursor:pointer;" />` : ""}</div>`).join("")}
                <form class="fp-c-form" data-fp-cid="${f.id}" style="display:flex;gap:6px;margin-top:6px;align-items:center;flex-wrap:wrap;">
                  <input class="input-field" id="fp-c-in-${f.id}" name="content" placeholder="回复这条印迹..." style="padding:5px 8px;font-size:12.5px;flex:1;min-width:140px;" />
                  <button type="button" class="btn btn-sm btn-outline fp-c-stk" data-target="fp-c-in-${f.id}">😊</button>
                  <label class="upload-chip">📷 <input type="file" class="fp-c-img" accept="image/*" style="display:none;" /></label>
                  <button class="btn btn-sm btn-blue" type="submit">回复</button>
                </form>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="span-4">
        <div class="sheet-panel">
          <h2 style="margin-top:0;font-size:18px;">🏅 推理社印记图鉴 (${myBadges.length}/10)</h2>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${state.badgesCatalog
              .map((b) => {
                const has = myBadges.includes(b.id);
                return `
                <div style="display:flex;align-items:center;gap:10px;padding:8px;border:1px solid var(--border-ink);background:${has ? "#FFFDF9" : "#f1f5f9"};opacity:${has ? 1 : 0.6};">
                  <span style="font-size:22px;">${b.icon}</span>
                  <div style="flex:1;">
                    <div style="font-weight:700;font-size:13.5px;">${esc(b.name)} ${has ? "✅" : "🔒"}</div>
                    <div style="font-size:12px;color:var(--ink-soft);">${esc(b.desc)}</div>
                  </div>
                </div>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    </div>
  `;

  mountStickerPopover(document.getElementById("btn-fp-page-stk"), document.getElementById("fp-page-ta"));
  document.getElementById("fp-page-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!state.user) return navigate("/login");
    const fd = new FormData(e.target);
    const files = [...document.getElementById("fp-img-input").files].slice(0, 4);
    const images = [];
    for (const f of files) images.push(await uploadImageFile(f));
    await api("/api/footprints", {
      method: "POST",
      body: JSON.stringify({ mood: fd.get("mood"), location_tag: fd.get("location_tag"), content: fd.get("content"), images }),
    });
    toast("印迹发布成功！");
    renderFootprintsPage();
  };
  document.querySelectorAll("[data-fp-like]").forEach((b) => (b.onclick = async () => { await api(`/api/footprints/${b.dataset.fpLike}/like`, { method: "POST" }); renderFootprintsPage(); }));
  document.querySelectorAll("[data-fp-del]").forEach((b) => (b.onclick = async () => { await api(`/api/footprints/${b.dataset.fpDel}`, { method: "DELETE" }); renderFootprintsPage(); }));
  document.querySelectorAll(".fp-c-stk").forEach((b) => mountStickerPopover(b, document.getElementById(b.dataset.target)));
  document.querySelectorAll(".fp-c-form").forEach((f) => {
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return navigate("/login");
      const file = f.querySelector(".fp-c-img").files[0];
      const image_url = file ? await uploadImageFile(file) : "";
      await api(`/api/footprints/${f.dataset.fpCid}/comments`, { method: "POST", body: JSON.stringify({ content: new FormData(f).get("content"), image_url }) });
      renderFootprintsPage();
    };
  });
}

async function renderVrcPage() {
  const data = await api("/api/vrc");
  const worlds = data.worlds;
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="sheet-panel" style="margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <h1 style="margin:0;font-size:22px;">🌐 VRChat 地图馆 (${worlds.length} 个自建世界)</h1>
          <p style="margin:4px 0 0;font-size:13px;color:var(--ink-soft);">点击直达 VRChat 地图链接，支持 360° 全景网页沉浸预览</p>
        </div>
        ${state.user?.role === "admin" ? `<a href="/admin" data-nav class="btn btn-sm btn-gold">⚙️ 在后台管理/添加 VRC 链接</a>` : ""}
      </div>
      <div class="grid-3">
        ${worlds
          .map(
            (w) => `
          <div class="game-card">
            <div class="game-cover-wrap">
              <img src="${esc(w.cover_url)}" alt="${esc(w.title)}" />
              <span class="game-badge">${esc(w.category)}</span>
            </div>
            <div class="game-body">
              <h3 class="game-title">${esc(w.title)}</h3>
              <div class="game-meta">${esc(w.subtitle)} · 访问 ${w.visits_count}</div>
              <p style="font-size:13px;color:var(--ink-soft);margin:4px 0;">${esc(w.description)}</p>
              <div class="game-actions" style="flex-wrap:wrap;">
                <button class="btn btn-sm btn-blue" data-vrc-go="${w.id}" data-url="${esc(w.world_url)}" style="flex:1;">🚀 打开 VRC 地图</button>
                ${w.panorama_url ? `<button class="btn btn-sm btn-gold" data-pano-title="${esc(w.title)}" data-pano-url="${esc(w.panorama_url)}">🌀 360°全景</button>` : ""}
              </div>
            </div>
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;
  document.querySelectorAll("[data-vrc-go]").forEach((b) => {
    b.onclick = async () => {
      await api(`/api/vrc/${b.dataset.vrcGo}/visit`, { method: "POST" });
      window.open(b.dataset.url, "_blank");
    };
  });
  document.querySelectorAll("[data-pano-url]").forEach((b) => {
    b.onclick = () => openPanoramaModal(b.dataset.panoTitle, b.dataset.panoUrl);
  });
}

function renderArcadePage() {
  const games3dWeb = state.games.filter((g) => g.dimension === "3D" && g.webgl_playable);
  const games3dLarge = state.games.filter((g) => g.dimension === "3D" && !g.webgl_playable);
  let activeTab = "3d_web";
  let active3dSlug = games3dWeb[0]?.slug || "sunstone-vault-dash";
  let activeBuiltin = BUILTIN_GAMES[0].id;

  function draw() {
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="sheet-panel" style="margin-bottom:18px;">
          <h1 style="margin:0 0 8px;font-size:22px;">🧊 3D 展厅与辅助游乐场</h1>
          <div class="tab-pills">
            <button class="tab-pill ${activeTab === "3d_web" ? "active" : ""}" data-atab="3d_web">🧊 3D 实机剧场 (${games3dWeb.length}款直玩)</button>
            <button class="tab-pill ${activeTab === "3d_gallery" ? "active" : ""}" data-atab="3d_gallery">🏛️ 大型 3D 世界展馆 (${games3dLarge.length}款)</button>
            <button class="tab-pill ${activeTab === "mini" ? "active" : ""}" data-atab="mini">🕵️ 休闲推理小游戏 (4款)</button>
            <a href="/games" data-nav class="tab-pill">📦 全部 ${state.games.length} 款归档</a>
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
              ${games3dWeb.map((g) => `<button class="tab-pill ${active3dSlug === g.slug ? "active" : ""}" data-3dslug="${esc(g.slug)}">${esc(g.title_zh)}</button>`).join("")}
            </div>
            <a href="/webgl/${esc(active3dSlug)}/index.html" target="_blank" class="btn btn-sm btn-gold">⛶ 新窗口全屏运行</a>
          </div>
          <iframe class="webgl-theater" src="/webgl/${esc(active3dSlug)}/index.html" allowfullscreen></iframe>
        </div>
      `;
      if (state.user) api("/api/seals/unlock", { method: "POST", body: JSON.stringify({ seal: "explorer_3d" }) }).catch(() => {});
      body.querySelectorAll("[data-3dslug]").forEach((b) => (b.onclick = () => { active3dSlug = b.dataset["3dslug"]; draw(); }));
    } else if (activeTab === "3d_gallery") {
      body.innerHTML = `<div class="grid-3">${games3dLarge.map(renderGameCard).join("")}</div>`;
    } else {
      body.innerHTML = `
        <div class="sheet-panel">
          <div style="display:flex;justify-content:space-between;margin-bottom:12px;">
            <div class="tab-pills">${BUILTIN_GAMES.map((g) => `<button class="tab-pill ${activeBuiltin === g.id ? "active" : ""}" data-builtin="${g.id}">${g.title}</button>`).join("")}</div>
            <button class="btn btn-sm btn-outline" id="toggle-sfx">${sfx.muted ? "🔇 静音" : "🔊 音效"}</button>
          </div>
          <div id="arcade-mount"></div>
        </div>
      `;
      document.getElementById("toggle-sfx").onclick = () => { sfx.muted = !sfx.muted; draw(); };
      body.querySelectorAll("[data-builtin]").forEach((b) => (b.onclick = () => { activeBuiltin = b.dataset.builtin; draw(); }));
      const mount = document.getElementById("arcade-mount");
      const onScore = async (game_id, score, detail_text) => {
        try { await api("/api/scores", { method: "POST", body: JSON.stringify({ game_id, score, detail_text }) }); toast(`成绩 ${score} 已上传！`); } catch {}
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
        <div class="game-meta">⭐ ${g.avg_rating || 5.0} (${g.review_count || 0}) · ${esc(g.playtime)}</div>
        <div class="game-actions">
          <button class="btn btn-sm btn-blue" data-game-detail="${esc(g.slug)}" style="flex:1;">详情 / 评论</button>
          ${g.webgl_playable ? `<button class="btn btn-sm btn-gold" data-webgl-play="${esc(g.slug)}">试玩</button>` : ""}
        </div>
      </div>
    </div>
  `;
}

async function renderGameDetailPage(slug) {
  try {
    const data = await api(`/api/games/${slug}`);
    const g = data.game;
    const reviews = data.reviews || [];
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="white-card" style="margin-bottom:18px;">
          <a href="/games" data-nav class="btn btn-sm btn-outline" style="margin-bottom:14px;">← 返回作品库</a>
          <div class="grid-2" style="align-items:start;">
            <div>
              <img src="${esc(g.cover_url)}" style="width:100%;border-radius:10px;" />
              <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
                ${(g.screenshots || []).map((s) => `<img src="${esc(s)}" data-lightbox="${esc(s)}" style="width:96px;height:60px;object-fit:cover;cursor:pointer;" />`).join("")}
              </div>
            </div>
            <div>
              <h1 style="margin:0 0 8px;font-size:24px;">${esc(g.title_zh)}</h1>
              <div style="color:var(--ink-soft);font-size:13px;margin-bottom:12px;">${esc(g.title_en)} · ⭐ ${g.avg_rating || 5.0} (${reviews.length} 条评价)</div>
              <p style="line-height:1.7;">${esc(g.summary_zh.replace(/2D 2D/g, "2D"))}</p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
                <a href="/api/download/${esc(g.slug)}" class="btn btn-blue">⬇️ 下载离线包 (${g.file_size_mb} MB)</a>
                ${g.webgl_playable ? `<a href="/webgl/${esc(g.slug)}/index.html" target="_blank" class="btn btn-gold">🌐 网页试玩</a>` : ""}
              </div>
            </div>
          </div>
        </div>
        <div class="white-card">
          <h2 style="margin-top:0;">⭐ 玩家评价 (${reviews.length})</h2>
          <form id="review-form" style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
            <select class="input-field" name="rating" style="max-width:140px;"><option value="5">⭐⭐⭐⭐⭐</option><option value="4">⭐⭐⭐⭐</option><option value="3">⭐⭐⭐</option></select>
            <textarea class="input-field" name="content" rows="2" placeholder="写下你的游玩体验..." required></textarea>
            <button class="btn btn-blue btn-sm" type="submit" style="align-self:flex-start;">发表评价</button>
          </form>
          ${reviews.map((r) => `<div style="padding:10px;border-bottom:1px dashed var(--border-ink);"><strong>${esc(r.nickname)}</strong> ⭐${r.rating}：${esc(r.content)}</div>`).join("")}
        </div>
      </div>
    `;
    document.getElementById("review-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return navigate("/login");
      const fd = new FormData(e.target);
      await api(`/api/games/${slug}/reviews`, { method: "POST", body: JSON.stringify({ rating: Number(fd.get("rating")), content: fd.get("content") }) });
      toast("评价成功！");
      renderGameDetailPage(slug);
    };
  } catch { navigate("/games"); }
}

function renderGamesPage() {
  const collections = [...new Set(state.games.map((g) => g.collection))];
  let activeCol = "", query = "";
  function draw() {
    const filtered = state.games.filter((g) => (!activeCol || g.collection === activeCol) && (!query || g.title_zh.toLowerCase().includes(query.toLowerCase())));
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="white-card" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <h1 style="margin:0;font-size:22px;">📦 全部自研作品归档 (${filtered.length} 款)</h1>
            <input class="input-field" id="games-search" value="${esc(query)}" placeholder="搜索作品..." style="max-width:240px;" />
          </div>
          <div class="tab-pills" style="margin-top:12px;">
            <button class="tab-pill ${activeCol === "" ? "active" : ""}" data-col="">全部</button>
            ${collections.map((c) => `<button class="tab-pill ${activeCol === c ? "active" : ""}" data-col="${esc(c)}">${esc(c)}</button>`).join("")}
          </div>
        </div>
        <div class="grid-4">${filtered.map(renderGameCard).join("")}</div>
      </div>
    `;
    document.getElementById("games-search").oninput = (e) => { query = e.target.value; draw(); };
    document.querySelectorAll("[data-col]").forEach((b) => (b.onclick = () => { activeCol = b.dataset.col; draw(); }));
  }
  draw();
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
          <div style="margin:12px 0;"><button class="btn btn-sm ${p.likedByMe ? "btn-gold" : "btn-blue"}" id="btn-like-post">👍 点赞 (${p.likes_count})</button></div>
          <hr style="border:none;border-top:1px dashed var(--border-ink);margin:16px 0;" />
          <h3>💬 回复 (${data.replies.length})</h3>
          ${data.replies.map((r) => `<div style="padding:10px;background:var(--paper);margin-bottom:8px;"><strong>${esc(r.author_name)}：</strong>${renderRichContent(r.content, "text")}${r.image_url ? `<br><img src="${esc(r.image_url)}" data-lightbox="${esc(r.image_url)}" style="max-height:120px;margin-top:6px;cursor:pointer;" />` : ""}</div>`).join("")}
          <form id="reply-form" style="display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap;">
            <input class="input-field" id="reply-ta" name="content" placeholder="发表你的看法..." style="flex:1;min-width:180px;" />
            <button type="button" class="btn btn-sm btn-outline" id="btn-reply-stk">😊</button>
            <label class="upload-chip">📷 <input type="file" id="reply-img-input" accept="image/*" style="display:none;" /></label>
            <button class="btn btn-blue" type="submit">回复</button>
          </form>
        </div>
      </div>
    `;
    mountStickerPopover(document.getElementById("btn-reply-stk"), document.getElementById("reply-ta"));
    document.getElementById("btn-like-post").onclick = async () => { await api(`/api/forum/posts/${postId}/like`, { method: "POST" }); renderForumPage(postId); };
    document.getElementById("reply-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return navigate("/login");
      const file = document.getElementById("reply-img-input").files[0];
      const image_url = file ? await uploadImageFile(file) : "";
      await api(`/api/forum/posts/${postId}/replies`, { method: "POST", body: JSON.stringify({ content: new FormData(e.target).get("content"), image_url }) });
      renderForumPage(postId);
    };
    return;
  }
  const postsRes = await api("/api/forum/posts");
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="white-card">
        <div class="card-header"><h1 style="margin:0;font-size:20px;">💬 全部论坛帖子</h1><a href="/" data-nav class="btn btn-sm btn-gold">返回主页发帖</a></div>
        ${postsRes.posts.map((p) => `<div class="post-row" data-open-post="${p.id}"><strong>${p.is_pinned ? "📌 " : ""}${esc(p.title)}</strong> <small style="color:var(--ink-soft);">· ${esc(p.author_name)} · 💬 ${p.replies_count}</small></div>`).join("")}
      </div>
    </div>
  `;
  document.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
}

function renderStorePage() {
  const cfg = state.siteConfig;
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="white-card">
        <h1 style="margin-top:0;">☕ 支持创作与作品合集</h1>
        <p style="color:var(--ink-soft);">本社区以兴趣交流为主，所有网页小游戏与论坛功能均免费开放。如果您喜欢我们的自研单机作品，欢迎通过下方方式支持服务器维护与后续创作：</p>
        <div class="grid-3" style="margin-top:16px;">
          <div class="sheet-panel"><h3>🎮 单品支持</h3><p>¥12 – ¥42 / $2.99–$7.99</p><a href="/games" data-nav class="btn btn-sm btn-blue">浏览作品</a></div>
          <div class="sheet-panel"><h3>👑 全站合集支持</h3><p>¥98 / $14.99</p><button class="btn btn-sm btn-gold" onclick="alert('可在后台配置支付链接')">支持我们</button></div>
          <div class="sheet-panel"><h3>📮 客服邮箱</h3><p>${esc(cfg.supportEmail || "support@wutongplay.top")}</p><a href="/support" data-nav class="btn btn-sm btn-outline">联系我们</a></div>
        </div>
      </div>
    </div>
  `;
}

function renderSupportPage() {
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="white-card" style="max-width:600px;">
        <h1 style="margin-top:0;">📮 联系我们 (${esc(state.siteConfig.supportEmail)})</h1>
        <form id="support-form" style="display:flex;flex-direction:column;gap:10px;">
          <input class="input-field" name="name" placeholder="您的称呼" required />
          <input class="input-field" name="email" type="email" placeholder="联系邮箱" required />
          <textarea class="input-field" name="message" rows="4" placeholder="请描述您的问题或建议..." required></textarea>
          <button class="btn btn-blue" type="submit">提交留言</button>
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

function renderAuthPage(mode) {
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" style="max-width:440px;">
      <div class="white-card">
        <h1 style="margin-top:0;">${mode === "register" ? "👤 注册入社" : "🔑 社员登录"}</h1>
        <form id="auth-page-form" style="display:flex;flex-direction:column;gap:10px;">
          ${mode === "register" ? `<input class="input-field" name="username" placeholder="用户名 (3-24位)" required /><input class="input-field" name="nickname" placeholder="昵称" required /><input class="input-field" name="email" type="email" placeholder="邮箱" required /><input class="input-field" name="password" type="password" placeholder="密码 (至少6位)" required />` : `<input class="input-field" name="account" placeholder="用户名或邮箱" required /><input class="input-field" name="password" type="password" placeholder="密码" required />`}
          <button class="btn btn-gold" type="submit">${mode === "register" ? "注册并登录" : "登录"}</button>
        </form>
      </div>
    </div>
  `;
  document.getElementById("auth-page-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api(mode === "register" ? "/api/auth/register" : "/api/auth/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      state.user = res.user;
      toast("登录成功！");
      renderHeader();
      navigate("/");
    } catch (err) { toast(err.message); }
  };
}

async function renderProfilePage(publicUsername = null) {
  const isSelf = !publicUsername;
  if (isSelf && !state.user) return navigate("/login");
  const data = isSelf ? await api("/api/auth/me") : await api(`/api/users/${publicUsername}`);
  const u = data.user;
  let badges = [];
  try { badges = JSON.parse(u.badges_json || "[]"); } catch {}

  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="white-card theme-${esc(u.profile_theme || "twilight_city")}" style="margin-bottom:18px;padding:24px;">
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
          ${avatarHtml(u, 76)}
          <div>
            <h1 style="margin:0;">${esc(u.nickname)} <span class="title-chip">${esc(u.equipped_title || "社员")}</span></h1>
            <div>@${esc(u.username)} · 积分 ${u.points} · 印记 ${badges.length}/10</div>
            <p style="margin:6px 0 0;">${esc(u.bio)}</p>
          </div>
        </div>
      </div>
      <div class="grid-2">
        ${isSelf ? `<div class="white-card"><h3 style="margin-top:0;">✨ 个人简介与安全</h3><form id="profile-form" style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;"><input class="input-field" name="nickname" value="${esc(u.nickname)}" /><textarea class="input-field" name="bio" rows="2">${esc(u.bio)}</textarea><button class="btn btn-blue" type="submit">保存资料</button></form><hr style="border:none;border-top:1px dashed var(--border-ink);margin:12px 0;" /><h4 style="margin:0 0 8px;">🔐 修改密码</h4><form id="pw-change-form" style="display:flex;flex-direction:column;gap:8px;"><input class="input-field" name="currentPassword" type="password" placeholder="当前密码" required /><input class="input-field" name="newPassword" type="password" placeholder="新密码 (至少8位)" required /><button class="btn btn-gold btn-sm" type="submit">更新密码</button></form></div>` : ""}
        <div class="white-card"><h3 style="margin-top:0;">📝 发布过的帖子 (${data.posts.length})</h3>${data.posts.map((p) => `<div class="post-row" data-open-post="${p.id}">${esc(p.title)}</div>`).join("")}</div>
      </div>
    </div>
  `;
  document.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
  if (isSelf) {
    document.getElementById("profile-form").onsubmit = async (e) => {
      e.preventDefault();
      const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      state.user = res.user;
      toast("已保存！");
      renderProfilePage();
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

function renderRoute() {
  renderHeader();
  renderFooter();
  const p = window.location.pathname;
  if (p === "/") return renderHome();
  if (p === "/footprints") return renderFootprintsPage();
  if (p === "/vrc") return renderVrcPage();
  if (p === "/arcade" || p === "/play" || p === "/3d") return renderArcadePage();
  if (p === "/games") return renderGamesPage();
  const gm = p.match(/^\/games\/([^/]+)$/);
  if (gm) return renderGameDetailPage(gm[1]);
  if (p === "/forum") return renderForumPage();
  const fm = p.match(/^\/forum\/(\d+)$/);
  if (fm) return renderForumPage(fm[1]);
  if (p === "/store") return renderStorePage();
  if (p === "/support") return renderSupportPage();
  if (p === "/legal/terms") return renderLegalPage("terms");
  if (p === "/legal/privacy") return renderLegalPage("privacy");
  if (p === "/legal/refund") return renderLegalPage("refund");
  if (p === "/login") return renderAuthPage("login");
  if (p === "/register") return renderAuthPage("register");
  if (p === "/profile") return renderProfilePage();
  const um = p.match(/^\/user\/([^/]+)$/);
  if (um) return renderProfilePage(um[1]);
  if (p === "/admin") return renderAdminPage({ state, api, toast, esc, navigate });
  return renderHome();
}

document.addEventListener("click", (e) => {
  const navEl = e.target.closest("[data-nav]");
  if (navEl) { e.preventDefault(); navigate(navEl.getAttribute("href")); return; }
  const detailBtn = e.target.closest("[data-game-detail]");
  if (detailBtn) { navigate(`/games/${detailBtn.dataset.gameDetail}`); return; }
  const webglBtn = e.target.closest("[data-webgl-play]");
  if (webglBtn) { window.open(`/webgl/${webglBtn.dataset.webglPlay}/index.html`, "_blank"); return; }
  const lb = e.target.closest("[data-lightbox]");
  if (lb) { openLightbox(lb.dataset.lightbox); }
});

window.addEventListener("popstate", renderRoute);

async function init() {
  const [boot, gamesRes] = await Promise.all([api("/api/bootstrap"), api("/api/games")]);
  Object.assign(state, {
    siteConfig: boot.siteConfig,
    user: boot.user,
    checkedInToday: boot.checkedInToday,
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
    games: gamesRes.games,
  });
  renderRoute();
}

init();
