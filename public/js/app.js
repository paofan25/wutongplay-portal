import {
  BUILTIN_GAMES,
  mountNightfall,
  mountEmberSurvivor,
  mountTidelanternDuel,
  mountCipherBreaker,
  sfx,
} from "./games/arcade.js";
import { renderAdminPage } from "./admin.js";

const state = {
  siteConfig: {},
  user: null,
  stats: {},
  announcements: [],
  topScores: [],
  recentGallery: [],
  chibiRoles: [],
  badgesCatalog: [],
  framesCatalog: [],
  themesCatalog: [],
  games: [],
  boards: [],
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
  const src = u?.avatar_url || "/assets/kawaii/roles/role_1.svg";
  return `<span class="avatar-img-wrap ${frameClass}" style="width:${size}px;height:${size}px;"><img src="${esc(src)}" alt="avatar" /></span>`;
}

function openLightbox(url) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-backdrop" id="lb-bg"><img src="${esc(url)}" style="max-width:92vw;max-height:88vh;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,0.6);" /></div>`;
  document.getElementById("lb-bg").onclick = () => (root.innerHTML = "");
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
    { path: "/", label: "官网首页" },
    { path: "/games", label: "游戏大厅" },
    { path: "/play", label: "在线游乐" },
  ];
  const navRight = [
    { path: "/forum", label: "推理论坛" },
    { path: "/store", label: "正版商店" },
    { path: "/support", label: "客服中心" },
  ];
  if (state.user && state.user.role === "admin") {
    navRight.push({ path: "/admin", label: "🛡️ 管理后台" });
  }

  document.getElementById("site-header").innerHTML = `
    <div class="container nav-inner">
      <div class="nav-group">
        ${navLeft.map((n) => `<a href="${n.path}" data-nav class="nav-link ${p === n.path ? "active" : ""}">${n.label}</a>`).join("")}
      </div>
      <a href="/" data-nav class="brand-emblem">
        <span class="brand-title">${esc(state.siteConfig.siteName || "梧桐推理游研社")}</span>
        <span class="brand-sub">聪明人的萌系派对 · 游戏分发</span>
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
      <div>抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。</div>
      <div class="footer-links">
        <a href="/legal/terms" data-nav>服务条款 (Terms of Service)</a>
        <span>|</span>
        <a href="/legal/privacy" data-nav>隐私政策 (Privacy Policy)</a>
        <span>|</span>
        <a href="/legal/refund" data-nav>退款政策 (Refund Policy)</a>
        <span>|</span>
        <a href="/support" data-nav>客服中心 (${esc(cfg.supportEmail || "support@yourdomain.com")})</a>
      </div>
      <div>${esc(cfg.studioName || "梧桐独立游戏工作室")} · 域名: ${esc(cfg.domain || "yourdomain.com")} · ${esc(cfg.icpNumber || "待备案")}</div>
    </div>
  `;
}

function renderHome() {
  const featured = state.games.filter((g) => g.featured).slice(0, 4);
  const gamesToShow = featured.length >= 4 ? featured : state.games.slice(0, 4);
  let newsTab = "all";
  let slideIdx = 0;
  let activeRoleIdx = 0;

  const slides = gamesToShow.map((g) => ({
    img: g.cover_url,
    title: g.title_zh,
    sub: `${g.collection} · ${g.playtime}`,
    slug: g.slug,
  }));

  const loginCardHtml = state.user
    ? `
      <div class="login-panel cut-br">
        <div class="login-panel-title">
          <div style="display:flex;align-items:center;gap:10px;">
            ${avatarHtml(state.user, 42)}
            <div>
              <div>${esc(state.user.nickname)} <span class="title-chip">${esc(state.user.equipped_title || "见习小侦探")}</span></div>
              <small style="color:var(--ink-soft);font-family:var(--font-mono);">PTS ${state.user.points} · @${esc(state.user.username)}</small>
            </div>
          </div>
        </div>
        <div class="login-actions-row">
          <a href="/play" data-nav class="btn btn-sm btn-gold cut-pill">⚡ 立即开玩</a>
          <a href="/forum" data-nav class="btn btn-sm btn-blue cut-pill">💬 推理论坛</a>
          <a href="/profile" data-nav class="btn btn-sm btn-outline">✨ 个人装扮</a>
          ${state.user.role === "admin" ? `<a href="/admin" data-nav class="btn btn-sm btn-dark">🛡️ 管理后台</a>` : `<button class="btn btn-sm btn-outline" id="btn-logout-home">退出登录</button>`}
        </div>
      </div>
    `
    : `
      <div class="login-panel cut-br">
        <div class="login-panel-title">
          <span>玩家通行证 · 快速登录</span>
          <small style="color:var(--ink-soft);font-family:var(--font-mono);">admin / Admin123456!</small>
        </div>
        <form id="home-login-form" class="login-form-row">
          <div class="login-inputs">
            <input class="input-field" name="account" placeholder="用户名或邮箱" required />
            <input class="input-field" name="password" type="password" placeholder="密码" required />
          </div>
          <button type="submit" class="btn-gold-tall">登录</button>
        </form>
        <div class="login-actions-row">
          <a href="/store" data-nav class="btn btn-sm btn-blue">¥ 快速充值</a>
          <a href="/register" data-nav class="btn btn-sm btn-outline">👤 立即注册</a>
        </div>
      </div>
    `;

  const galleryItems = state.recentGallery.length
    ? state.recentGallery
    : gamesToShow.map((g) => ({ url: g.cover_url, title: g.title_zh, slug: g.slug }));

  const firstGame = gamesToShow[0];
  const restGames = gamesToShow.slice(1, 4);

  document.getElementById("main-content").innerHTML = `
    <section class="hero-banner">
      <div class="container grid-12" style="align-items:center;">
        <div class="span-7">
          <div class="hero-eyebrow">ISSUE 01 // 萌系推理 × 独立游戏分发档案</div>
          <h1 class="hero-headline">聪明人的<span>萌系游戏厅</span></h1>
          <p class="hero-sub">集结 ${state.stats.totalGames || 0} 款自研 2D/3D 独立游戏与经典网页推理派对。即点即玩、正版下载、萌系角色装扮与玩家社区一站直达。</p>
          <div class="hero-mono-strip">
            <span>NO.01 // 收录 ${state.stats.totalGames || 0} 款作品</span>
            <span>NO.02 // WEBGL ${state.stats.webglGames || 0} 款即玩</span>
            <span>NO.03 // 社区 ${state.stats.posts || 0} 篇讨论</span>
          </div>
          <div class="hero-cta-row">
            <a href="/play" data-nav class="btn btn-gold cut-pill">⚡ 在线游乐场（免下载）</a>
            <a href="/games" data-nav class="btn btn-dark cut-pill">📦 浏览全部自研游戏</a>
          </div>
        </div>
        <div class="span-5">
          <div class="hero-stage cut-br">
            <img src="/assets/kawaii/hero_chiffon_cutout.png" alt="戚风看板娘" class="hero-cutout" />
            ${loginCardHtml}
          </div>
        </div>
      </div>
    </section>

    <section class="section-wrap">
      <div class="watermark-num">01</div>
      <div class="container">
        <div class="ruler-head">
          <span class="ruler-index">01</span>
          <h2 class="ruler-title">精选展映与案件简报</h2>
          <div class="ruler-line"></div>
          <a href="/forum" data-nav style="font-size:13px;font-weight:800;color:var(--sky);">进入推理论坛 →</a>
        </div>
        <div class="grid-12">
          <div class="span-7 sheet-panel cut-br" style="padding:0;overflow:hidden;">
            <div class="carousel-art">
              <img id="car-img" src="${esc(slides[0]?.img || "/assets/kawaii/hero_chiffon_cutout.png")}" alt="carousel" />
            </div>
            <div class="carousel-bar">
              <div>
                <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--berry);font-weight:700;" id="car-idx">NO.01 / 0${slides.length}</div>
                <strong id="car-title" style="font-family:var(--font-display);font-size:17px;">${esc(slides[0]?.title || "精选作品")}</strong>
                <div id="car-sub" style="font-size:12.5px;color:var(--ink-soft);">${esc(slides[0]?.sub || "")}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                ${slides.map((_, i) => `<button class="btn btn-sm ${i === 0 ? "btn-dark" : "btn-outline"}" data-slide-dot="${i}">0${i + 1}</button>`).join("")}
                <button class="btn btn-sm btn-gold" id="car-go">详情 →</button>
              </div>
            </div>
          </div>

          <div class="span-5 sheet-panel">
            <div class="card-header">
              <div class="tab-pills" id="news-tabs">
                <button class="tab-pill active" data-ntab="all">综合</button>
                <button class="tab-pill" data-ntab="announcements">公告</button>
                <button class="tab-pill" data-ntab="deduction">推理</button>
                <button class="tab-pill" data-ntab="guides">攻略</button>
              </div>
            </div>
            <div id="news-tab-body"></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section-wrap">
      <div class="watermark-num">02</div>
      <div class="container">
        <div class="ruler-head">
          <span class="ruler-index">02</span>
          <h2 class="ruler-title">梧桐角色志与玩家晒图</h2>
          <div class="ruler-line"></div>
          <a href="/profile" data-nav style="font-size:13px;font-weight:800;color:var(--sky);">个人装扮中心 →</a>
        </div>
        <div class="grid-12">
          <div class="span-5 sheet-panel tint-sky">
            <div id="role-spotlight-box"></div>
            <div class="role-mini-grid">
              ${state.chibiRoles
                .map(
                  (r, i) => `
                <div class="role-mini ${i === 0 ? "active" : ""}" data-role-idx="${i}">
                  <img src="${esc(r.url)}" alt="${esc(r.name)}" />
                  <span>${esc((r.name.split("·")[0] || r.name).trim())}</span>
                </div>`
                )
                .join("")}
            </div>
          </div>

          <div class="span-7 sheet-panel" style="position:relative;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <strong style="font-family:var(--font-display);font-size:16px;">📸 玩家晒图与实机画廊</strong>
              <span class="stamp-seal" id="btn-go-share" style="position:absolute;top:-18px;right:14px;">我要<br>晒图发帖</span>
            </div>
            <div class="bento-gallery">
              <div class="bento-main" data-lightbox="${esc(galleryItems[0]?.url || "")}">
                <img src="${esc(galleryItems[0]?.url || "")}" alt="${esc(galleryItems[0]?.title || "gallery")}" />
              </div>
              <div class="bento-side">
                <div class="bento-sub" data-lightbox="${esc(galleryItems[1]?.url || galleryItems[0]?.url || "")}">
                  <img src="${esc(galleryItems[1]?.url || galleryItems[0]?.url || "")}" alt="gallery 2" />
                </div>
                <div class="bento-sub" data-lightbox="${esc(galleryItems[2]?.url || galleryItems[0]?.url || "")}">
                  <img src="${esc(galleryItems[2]?.url || galleryItems[0]?.url || "")}" alt="gallery 3" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section-wrap">
      <div class="watermark-num">03</div>
      <div class="container">
        <div class="ruler-head">
          <span class="ruler-index">03</span>
          <h2 class="ruler-title">自研游戏矩阵分发</h2>
          <div class="ruler-line"></div>
          <a href="/games" data-nav class="btn btn-sm btn-dark cut-pill">查看全部 ${state.stats.totalGames || 0} 款 →</a>
        </div>
        ${
          firstGame
            ? `
          <div class="sheet-panel cut-br grid-12" style="margin-bottom:20px;align-items:center;">
            <div class="span-5" style="overflow:hidden;border:1.5px solid var(--ink);">
              <img src="${esc(firstGame.cover_url)}" alt="${esc(firstGame.title_zh)}" style="width:100%;aspect-ratio:16/10;object-fit:cover;display:block;" />
            </div>
            <div class="span-7">
              <div style="font-family:var(--font-mono);font-size:12px;color:var(--berry);font-weight:700;margin-bottom:4px;">SPOTLIGHT // ${esc(firstGame.collection)} · ${esc(firstGame.dimension)}</div>
              <h3 style="font-family:var(--font-display);font-size:24px;margin:0 0 8px;">${esc(firstGame.title_zh)}</h3>
              <p style="color:var(--ink-soft);font-size:14px;margin:0 0 12px;">${esc(firstGame.summary_zh.replace(/2D 2D/g, "2D"))}</p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button class="btn btn-sm btn-blue" data-game-detail="${esc(firstGame.slug)}">详情与评价 (★ ${firstGame.avg_rating || 5.0})</button>
                ${firstGame.webgl_playable ? `<button class="btn btn-sm btn-gold" data-webgl-play="${esc(firstGame.slug)}">🌐 网页即玩</button>` : ""}
              </div>
            </div>
          </div>`
            : ""
        }
        <div class="grid-3">
          ${restGames.map(renderGameCard).join("")}
        </div>
      </div>
    </section>
  `;

  function drawRoleSpotlight() {
    const r = state.chibiRoles[activeRoleIdx] || state.chibiRoles[0];
    if (!r) return;
    document.getElementById("role-spotlight-box").innerHTML = `
      <div class="role-spotlight">
        <img src="${esc(r.url)}" alt="${esc(r.name)}" />
        <div style="flex:1;">
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--sky);font-weight:700;">ROLE 0${activeRoleIdx + 1} // ${esc(r.role)}</div>
          <div style="font-family:var(--font-display);font-size:18px;font-weight:800;margin:2px 0 8px;">${esc(r.name)}</div>
          <button class="btn btn-sm btn-berry" id="btn-set-role-avatar">设为我的头像</button>
        </div>
      </div>
    `;
    document.getElementById("btn-set-role-avatar").onclick = async () => {
      if (!state.user) return toast("请先登录后再更换萌系头像");
      const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ avatar_url: r.url }) });
      state.user = res.user;
      toast(`已更换头像为 ${r.name}！`);
      renderHeader();
      renderHome();
    };
  }
  drawRoleSpotlight();

  document.querySelectorAll("[data-role-idx]").forEach((el) => {
    el.onclick = () => {
      activeRoleIdx = Number(el.dataset.roleIdx);
      document.querySelectorAll("[data-role-idx]").forEach((x) => x.classList.remove("active"));
      el.classList.add("active");
      drawRoleSpotlight();
    };
  });

  document.querySelectorAll("[data-slide-dot]").forEach((btn) => {
    btn.onclick = () => {
      slideIdx = Number(btn.dataset.slideDot);
      const s = slides[slideIdx];
      document.getElementById("car-img").src = s.img;
      document.getElementById("car-idx").textContent = `NO.0${slideIdx + 1} / 0${slides.length}`;
      document.getElementById("car-title").textContent = s.title;
      document.getElementById("car-sub").textContent = s.sub;
      document.querySelectorAll("[data-slide-dot]").forEach((b, i) => {
        b.className = `btn btn-sm ${i === slideIdx ? "btn-dark" : "btn-outline"}`;
      });
    };
  });

  document.getElementById("btn-go-share").onclick = () => navigate("/forum");

  function drawNews() {
    const list = newsTab === "all" ? state.announcements : state.announcements.filter((p) => p.board_slug === newsTab);
    const first = list[0];
    const rest = list.slice(1, 5);
    document.getElementById("news-tab-body").innerHTML = `
      ${first ? `<div class="featured-strip" data-post-id="${first.id}"><span>🔥 ${esc(first.title)}</span><small>${first.replies_count} 回复</small></div>` : ""}
      <ul class="news-list">
        ${rest.map((p, i) => `<li class="news-item" data-post-id="${p.id}"><span class="news-title"><strong style="font-family:var(--font-mono);color:var(--sky);">0${i + 1}</strong> ${esc(p.title)}</span><span style="color:var(--ink-soft);font-size:12px;">💬 ${p.replies_count}</span></li>`).join("") || "<li class='news-item'>该版块暂无更多动态</li>"}
      </ul>
    `;
    document.querySelectorAll("[data-post-id]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.postId}`)));
  }
  drawNews();

  document.querySelectorAll("[data-ntab]").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll("[data-ntab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      newsTab = btn.dataset.ntab;
      drawNews();
    };
  });

  document.getElementById("car-go").onclick = () => {
    if (slides[slideIdx]) navigate(`/games/${slides[slideIdx].slug}`);
  };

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
      } catch (err) {
        toast(err.message);
      }
    };
  }
  const logoutBtn = document.getElementById("btn-logout-home");
  if (logoutBtn) {
    logoutBtn.onclick = async () => {
      await api("/api/auth/logout", { method: "POST" });
      state.user = null;
      renderHeader();
      renderHome();
    };
  }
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
          <a href="/games" data-nav class="btn btn-sm btn-outline" style="margin-bottom:14px;">← 返回游戏大厅</a>
          <div class="grid-2" style="align-items:start;">
            <div>
              <img src="${esc(g.cover_url)}" style="width:100%;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.15);" />
              <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
                ${(g.screenshots || []).map((s) => `<img src="${esc(s)}" data-lightbox="${esc(s)}" style="width:96px;height:60px;object-fit:cover;border-radius:8px;cursor:pointer;" />`).join("")}
              </div>
            </div>
            <div>
              <h1 style="margin:0 0 8px;font-size:24px;">${esc(g.title_zh)}</h1>
              <div style="color:#64748b;font-size:13px;margin-bottom:12px;">${esc(g.title_en)} · ⭐ ${g.avg_rating || 5.0} (${reviews.length} 条评价) · 下载 ${g.downloads} 次</div>
              <p style="line-height:1.7;color:#334155;">${esc(g.summary_zh)}</p>
              <div style="background:#f8fafc;padding:12px;border-radius:10px;font-size:13px;margin:14px 0;">
                <div>📁 分类：${esc(g.collection)} (${esc(g.dimension)})</div>
                <div>⏱️ 时长：${esc(g.playtime)} | 💾 体积：${g.file_size_mb} MB</div>
                <div>💰 正版定价：¥${g.price_cny} / $${g.price_usd}</div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <a href="/api/download/${esc(g.slug)}" class="btn btn-blue">⬇️ 下载完整版</a>
                <button class="btn btn-gold" id="btn-buy-game">💎 支持正版 / 立即购买</button>
                ${g.webgl_playable ? `<a href="/webgl/${esc(g.slug)}/index.html" target="_blank" class="btn btn-dark">🌐 Unity WebGL 在线试玩</a>` : ""}
              </div>
            </div>
          </div>
        </div>

        <div class="white-card">
          <h2 style="margin-top:0;">⭐ 玩家评分与评论 (${reviews.length})</h2>
          <form id="review-form" style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px;background:#f8fafc;padding:14px;border-radius:10px;">
            <div style="display:flex;gap:10px;align-items:center;">
              <label>评分：</label>
              <select class="input-field" name="rating" style="max-width:140px;">
                <option value="5">⭐⭐⭐⭐⭐ (5分)</option>
                <option value="4">⭐⭐⭐⭐ (4分)</option>
                <option value="3">⭐⭐⭐ (3分)</option>
                <option value="2">⭐⭐ (2分)</option>
                <option value="1">⭐ (1分)</option>
              </select>
            </div>
            <textarea class="input-field" name="content" rows="2" placeholder="${state.user ? "写下你的游玩体验..." : "请先登录后发表评价"}" required></textarea>
            <button class="btn btn-blue btn-sm" type="submit" style="align-self:flex-start;">发表评价</button>
          </form>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${reviews
              .map(
                (r) => `
              <div style="padding:12px;border:1px solid #e2e8f0;border-radius:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div style="display:flex;align-items:center;gap:8px;">
                    ${avatarHtml(r, 30)}
                    <a href="/user/${esc(r.username)}" data-nav style="font-weight:700;">${esc(r.nickname)}</a>
                    <span class="title-chip">${esc(r.equipped_title || "玩家")}</span>
                    <span style="color:#f59e0b;">${"⭐".repeat(r.rating)}</span>
                  </div>
                  ${state.user && (state.user.id === r.user_id || state.user.role === "admin") ? `<button class="btn btn-sm btn-danger" data-del-rev="${r.id}">删除</button>` : ""}
                </div>
                <p style="margin:8px 0 0;font-size:14px;">${esc(r.content)}</p>
              </div>`
              )
              .join("") || "<p style='color:#64748b;'>暂无评论，快来抢沙发！</p>"}
          </div>
        </div>
      </div>
    `;

    document.getElementById("btn-buy-game").onclick = () => {
      if (g.checkout_url && g.checkout_url.startsWith("http")) {
        window.open(g.checkout_url, "_blank");
      } else {
        toast("该游戏暂未绑定外部支付直链，管理员可在后台「游戏与支付链接」中配置 Creem/Stripe 链接");
      }
    };

    document.getElementById("review-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return navigate("/login");
      const fd = new FormData(e.target);
      try {
        await api(`/api/games/${slug}/reviews`, {
          method: "POST",
          body: JSON.stringify({ rating: Number(fd.get("rating")), content: fd.get("content") }),
        });
        toast("评价发表成功！积分 +5");
        renderGameDetailPage(slug);
      } catch (err) {
        toast(err.message);
      }
    };

    document.querySelectorAll("[data-del-rev]").forEach((btn) => {
      btn.onclick = async () => {
        await api(`/api/games/${slug}/reviews/${btn.dataset.delRev}`, { method: "DELETE" });
        toast("评论已删除");
        renderGameDetailPage(slug);
      };
    });
  } catch (err) {
    toast(err.message);
    navigate("/games");
  }
}

function renderGamesPage() {
  const collections = [...new Set(state.games.map((g) => g.collection))];
  let activeCol = "";
  let query = "";

  function draw() {
    const filtered = state.games.filter((g) => {
      if (activeCol && g.collection !== activeCol) return false;
      if (query) {
        const q = query.toLowerCase();
        return g.title_zh.toLowerCase().includes(q) || g.title_en.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q);
      }
      return true;
    });
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="white-card" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div>
              <h1 style="margin:0;font-size:22px;">📦 全部自研游戏库 (${filtered.length} 款)</h1>
              <p style="margin:4px 0 0;font-size:13px;color:#64748b;">点击任意卡片查看详情、下载与玩家评价</p>
            </div>
            <input class="input-field" id="games-search" value="${esc(query)}" placeholder="搜索游戏名称、类型..." style="max-width:260px;" />
          </div>
          <div class="tab-pills" style="margin-top:14px;">
            <button class="tab-pill ${activeCol === "" ? "active" : ""}" data-col="">全部 (${state.games.length})</button>
            ${collections.map((c) => `<button class="tab-pill ${activeCol === c ? "active" : ""}" data-col="${esc(c)}">${esc(c)}</button>`).join("")}
          </div>
        </div>
        <div class="grid-4">${filtered.map(renderGameCard).join("")}</div>
      </div>
    `;
    document.getElementById("games-search").oninput = (e) => { query = e.target.value; draw(); };
    document.querySelectorAll("[data-col]").forEach((btn) => (btn.onclick = () => { activeCol = btn.dataset.col; draw(); }));
  }
  draw();
}

function renderPlayPage() {
  const webglGames = state.games.filter((g) => g.webgl_playable);
  let activeBuiltin = BUILTIN_GAMES[0].id;
  function draw() {
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="white-card" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <h1 style="margin:0;font-size:22px;">🎮 在线游乐场（即点即玩）</h1>
              <p style="margin:4px 0 0;font-size:13px;color:#64748b;">内置 4 款推理与动作网页游戏，支持成绩上传排行榜</p>
            </div>
            <button class="btn btn-sm btn-outline" id="toggle-sfx">${sfx.muted ? "🔇 音效已关" : "🔊 音效已开"}</button>
          </div>
          <div class="tab-pills" style="margin-top:14px;">
            ${BUILTIN_GAMES.map((g) => `<button class="tab-pill ${activeBuiltin === g.id ? "active" : ""}" data-builtin="${g.id}">${g.title}</button>`).join("")}
          </div>
          <div id="arcade-mount" style="margin-top:14px;"></div>
        </div>
        <div class="white-card">
          <h2 style="margin-top:0;font-size:18px;">🌐 自研 Unity 网页版（WebGL 即点即玩 · ${webglGames.length} 款）</h2>
          <div class="grid-4">${webglGames.map(renderGameCard).join("")}</div>
        </div>
      </div>
    `;
    document.getElementById("toggle-sfx").onclick = () => { sfx.muted = !sfx.muted; draw(); };
    document.querySelectorAll("[data-builtin]").forEach((btn) => (btn.onclick = () => { activeBuiltin = btn.dataset.builtin; draw(); }));
    const mount = document.getElementById("arcade-mount");
    const onScore = async (game_id, score, detail_text) => {
      try { await api("/api/scores", { method: "POST", body: JSON.stringify({ game_id, score, detail_text }) }); toast(`成绩 ${score} 分已记录到排行榜！`); } catch {}
    };
    if (activeBuiltin === "nightfall-deduction") mountNightfall(mount, onScore);
    if (activeBuiltin === "ember-clock-arcade") mountEmberSurvivor(mount, onScore);
    if (activeBuiltin === "tidelantern-duel") mountTidelanternDuel(mount, onScore);
    if (activeBuiltin === "cipher-breaker") mountCipherBreaker(mount, onScore);
  }
  draw();
}

async function renderForumPage(postId = null) {
  if (postId) {
    try {
      const data = await api(`/api/forum/posts/${postId}`);
      const p = data.post;
      let postImgs = [];
      try { postImgs = JSON.parse(p.images_json || "[]"); } catch {}
      const canDelete = state.user && (state.user.id === p.author_id || state.user.role === "admin");

      document.getElementById("main-content").innerHTML = `
        <div class="container section-block">
          <div class="white-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <a href="/forum" data-nav class="btn btn-sm btn-outline">← 返回论坛列表</a>
              ${canDelete ? `<button class="btn btn-sm btn-danger" id="btn-del-post">删除帖子</button>` : ""}
            </div>
            <h1 style="margin:0 0 10px;font-size:22px;">${esc(p.title)}</h1>
            <div style="display:flex;align-items:center;gap:10px;font-size:13px;color:#64748b;margin-bottom:16px;">
              ${avatarHtml(p, 34)}
              <a href="/user/${esc(p.username)}" data-nav style="font-weight:700;color:#0f172a;">${esc(p.author_name)}</a>
              <span class="title-chip">${esc(p.equipped_title || "玩家")}</span>
              <span>· 版块：${esc(p.board_name)} · 浏览 ${p.views}</span>
            </div>
            <div style="white-space:pre-wrap;font-size:15px;line-height:1.7;padding:14px;background:#f8fafc;border-radius:10px;margin-bottom:14px;">${esc(p.content)}</div>
            ${
              postImgs.length
                ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">${postImgs.map((u) => `<img src="${esc(u)}" data-lightbox="${esc(u)}" style="max-height:180px;border-radius:10px;cursor:pointer;" />`).join("")}</div>`
                : ""
            }
            ${p.signature ? `<div style="font-size:12px;color:#94a3b8;margin-bottom:12px;font-style:italic;">—— ${esc(p.signature)}</div>` : ""}
            <button class="btn btn-sm ${p.likedByMe ? "btn-gold" : "btn-blue"}" id="btn-like-post">👍 点赞 (${p.likes_count})</button>

            <hr style="margin:22px 0;border:none;border-top:1px solid #e2e8f0;" />
            <h3 style="margin-top:0;">💬 全部回复 (${data.replies.length})</h3>
            <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px;">
              ${data.replies
                .map(
                  (r) => `
                <div style="padding:12px;background:#f8fafc;border-radius:8px;">
                  <div style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;margin-bottom:6px;">
                    ${avatarHtml(r, 26)}
                    <a href="/user/${esc(r.username)}" data-nav>${esc(r.author_name)}</a>
                    <span class="title-chip">${esc(r.equipped_title || "玩家")}</span>
                    <small style="color:#94a3b8;font-weight:400;">${esc(r.created_at)}</small>
                  </div>
                  <div style="font-size:14px;">${esc(r.content)}</div>
                  ${r.image_url ? `<img src="${esc(r.image_url)}" data-lightbox="${esc(r.image_url)}" style="max-height:140px;border-radius:8px;margin-top:8px;cursor:pointer;" />` : ""}
                </div>`
                )
                .join("")}
            </div>
            <form id="reply-form" style="display:flex;flex-direction:column;gap:10px;">
              <textarea class="input-field" name="content" rows="3" placeholder="${state.user ? "发表你的推理或看法..." : "请先登录后再回复..."}" required></textarea>
              <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                <input type="file" id="reply-img-input" accept="image/*" style="font-size:12px;" />
                <button class="btn btn-blue" type="submit">发表回复</button>
              </div>
            </form>
          </div>
        </div>
      `;

      document.getElementById("btn-like-post").onclick = async () => {
        try { await api(`/api/forum/posts/${postId}/like`, { method: "POST" }); renderForumPage(postId); } catch (err) { toast(err.message); }
      };
      const delBtn = document.getElementById("btn-del-post");
      if (delBtn) delBtn.onclick = async () => { await api(`/api/forum/posts/${postId}`, { method: "DELETE" }); toast("帖子已删除"); navigate("/forum"); };

      document.getElementById("reply-form").onsubmit = async (e) => {
        e.preventDefault();
        const content = new FormData(e.target).get("content");
        const file = document.getElementById("reply-img-input").files[0];
        try {
          let image_url = "";
          if (file) image_url = await uploadImageFile(file);
          await api(`/api/forum/posts/${postId}/replies`, { method: "POST", body: JSON.stringify({ content, image_url }) });
          toast("回复成功！");
          renderForumPage(postId);
        } catch (err) {
          toast(err.message);
        }
      };
    } catch (err) {
      toast(err.message);
      navigate("/forum");
    }
    return;
  }

  let activeBoard = "";
  const [boardsRes, postsRes] = await Promise.all([api("/api/forum/boards"), api("/api/forum/posts")]);
  state.boards = boardsRes.boards;
  const posts = postsRes.posts;

  function drawForum() {
    const shown = activeBoard ? posts.filter((p) => p.board_slug === activeBoard) : posts;
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block forum-layout">
        <div class="white-card" style="align-self:start;">
          <h3 style="margin-top:0;">📂 社区版块</h3>
          <div class="board-item ${activeBoard === "" ? "active" : ""}" data-board=""><span>🌐 全部帖子</span><span>${posts.length}</span></div>
          ${state.boards.map((b) => `<div class="board-item ${activeBoard === b.slug ? "active" : ""}" data-board="${esc(b.slug)}"><span>${esc(b.icon)} ${esc(b.name)}</span><span>${b.post_count}</span></div>`).join("")}
        </div>
        <div class="white-card">
          <div class="card-header">
            <h2 style="margin:0;font-size:19px;">💬 推理论坛与晒图社区</h2>
            <button class="btn btn-gold btn-sm" id="btn-new-post">✍️ 发布新帖</button>
          </div>
          <div>
            ${shown
              .map(
                (p) => `
              <div class="post-row" data-open-post="${p.id}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <strong style="font-size:15px;">${p.is_pinned ? "📌 " : ""}${esc(p.title)}</strong>
                  <span style="font-size:12px;color:#64748b;">👍 ${p.likes_count} · 💬 ${p.replies_count}</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:#64748b;margin-top:5px;">
                  ${avatarHtml(p, 22)} ${esc(p.author_name)} · [${esc(p.board_name)}] · ${esc(p.created_at)}
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    document.querySelectorAll("[data-board]").forEach((el) => (el.onclick = () => { activeBoard = el.dataset.board; drawForum(); }));
    document.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
    document.getElementById("btn-new-post").onclick = () => {
      if (!state.user) { toast("请先登录后再发帖"); return navigate("/login"); }
      const root = document.getElementById("modal-root");
      root.innerHTML = `
        <div class="modal-backdrop"><div class="modal-box">
          <h2 style="margin-top:0;">✍️ 发布新主题</h2>
          <form id="new-post-form" style="display:flex;flex-direction:column;gap:10px;">
            <select class="input-field" name="board_slug">${state.boards.map((b) => `<option value="${esc(b.slug)}">${esc(b.name)}</option>`).join("")}</select>
            <input class="input-field" name="title" placeholder="请输入帖子标题" required />
            <textarea class="input-field" name="content" rows="5" placeholder="分享你的推理思路、攻略或晒图..." required></textarea>
            <label style="font-size:13px;">📷 上传配图（可选，最多4张）：<input type="file" id="post-imgs-input" accept="image/*" multiple /></label>
            <div style="display:flex;gap:10px;"><button class="btn btn-blue" type="submit">立即发布</button><button class="btn btn-outline" type="button" id="cancel-post">取消</button></div>
          </form>
        </div></div>
      `;
      document.getElementById("cancel-post").onclick = () => (root.innerHTML = "");
      document.getElementById("new-post-form").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const files = [...document.getElementById("post-imgs-input").files].slice(0, 4);
        try {
          const images = [];
          for (const f of files) images.push(await uploadImageFile(f));
          const res = await api("/api/forum/posts", {
            method: "POST",
            body: JSON.stringify({ board_slug: fd.get("board_slug"), title: fd.get("title"), content: fd.get("content"), images }),
          });
          root.innerHTML = "";
          toast("发帖成功！积分 +10");
          navigate(`/forum/${res.post.id}`);
        } catch (err) {
          toast(err.message);
        }
      };
    };
  }
  drawForum();
}

function renderStorePage() {
  const cfg = state.siteConfig;
  const passUrl = cfg.checkoutUrls?.pass || "";
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block">
      <div class="white-card" style="margin-bottom:18px;">
        <h1 style="margin:0 0 6px;font-size:22px;">💎 正版授权与支付方案 (Store & Pricing)</h1>
        <p style="margin:0;color:#64748b;font-size:14px;">透明定价、即时数字交付。支持 Creem / Stripe / 支付宝 / 微信商户审核。</p>
      </div>
      <div class="grid-3">
        <div class="white-card">
          <h3>🎮 单品买断版</h3>
          <div style="font-size:28px;font-weight:900;color:var(--accent-blue);margin:8px 0;">¥12 – ¥42</div>
          <p style="font-size:13.5px;color:#475569;">任选单款自研 2D/3D 独立游戏，含完整离线包与后续更新。</p>
          <a href="/games" data-nav class="btn btn-blue" style="width:100%;">前往游戏大厅挑选</a>
        </div>
        <div class="white-card" style="border:2px solid var(--accent-gold);">
          <h3>👑 全站畅玩通行证</h3>
          <div style="font-size:28px;font-weight:900;color:#d97706;margin:8px 0;">¥98 <small style="font-size:14px;color:#64748b;">/ $14.99</small></div>
          <p style="font-size:13.5px;color:#475569;">解锁全站 ${state.stats.totalGames || 39} 款自研游戏无限下载 + 社区专属徽章。</p>
          <button class="btn btn-gold" id="btn-buy-pass" style="width:100%;">立即开通</button>
        </div>
        <div class="white-card">
          <h3>☕ 工作室赞助支持</h3>
          <div style="font-size:28px;font-weight:900;color:#10b981;margin:8px 0;">¥30 <small style="font-size:14px;color:#64748b;">/ $4.99</small></div>
          <p style="font-size:13.5px;color:#475569;">支持独立游戏持续开发与服务器维护，附赠论坛鸣谢头衔。</p>
          <button class="btn btn-dark" onclick="alert('支持邮箱：${esc(cfg.supportEmail || "support@yourdomain.com")}')">支持我们</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById("btn-buy-pass").onclick = () => {
    if (passUrl.startsWith("http")) window.open(passUrl, "_blank");
    else toast("管理员可在「管理后台 -> 站点与域名设置」中填入 Creem / Stripe 收款链接");
  };
}

function renderSupportPage() {
  const cfg = state.siteConfig;
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block grid-2">
      <div class="white-card">
        <h1 style="margin-top:0;font-size:22px;">📮 联系客服 (Customer Support)</h1>
        <form id="support-form" style="display:flex;flex-direction:column;gap:10px;margin-top:12px;">
          <input class="input-field" name="name" placeholder="您的称呼" required />
          <input class="input-field" name="email" type="email" placeholder="联系邮箱" required />
          <select class="input-field" name="category"><option>订单与支付咨询</option><option>游戏下载与运行问题</option><option>账号与社区反馈</option></select>
          <textarea class="input-field" name="message" rows="4" placeholder="请详细描述您的问题..." required></textarea>
          <button class="btn btn-blue" type="submit">提交工单</button>
        </form>
      </div>
      <div class="white-card">
        <h2 style="margin-top:0;">🏢 工作室信息</h2>
        <p><strong>主体名称：</strong>${esc(cfg.studioName)}</p>
        <p><strong>官方网站：</strong>${esc(cfg.domain)}</p>
        <p><strong>客服邮箱：</strong>${esc(cfg.supportEmail)}</p>
        <p><strong>服务时间：</strong>${esc(cfg.businessHours)}</p>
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
  const map = {
    terms: { title: "服务条款 (Terms of Service)", body: `本站（${cfg.siteName} / ${cfg.domain}）由 ${cfg.studioName} 运营，提供数字游戏分发、网页试玩与社区交流服务。` },
    privacy: { title: "隐私政策 (Privacy Policy)", body: `我们仅收集提供账号登录、社区发帖与客服工单所必需的最少信息，绝不向第三方出售个人数据。联系：${cfg.supportEmail}` },
    refund: { title: "退款政策 (Refund Policy)", body: `数字游戏商品在未下载前支持 7 天内无理由全额退款。联系：${cfg.supportEmail}` },
  };
  const item = map[type] || map.terms;
  document.getElementById("main-content").innerHTML = `<div class="container section-block"><div class="white-card"><h1 style="margin-top:0;">${item.title}</h1><p style="line-height:1.8;">${esc(item.body)}</p></div></div>`;
}

function renderAuthPage(mode) {
  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" style="max-width:460px;">
      <div class="white-card">
        <h1 style="margin-top:0;font-size:22px;">${mode === "register" ? "👤 注册新玩家账号" : "🔑 登录梧桐推理游研社"}</h1>
        <form id="auth-page-form" style="display:flex;flex-direction:column;gap:10px;">
          ${mode === "register" ? `<input class="input-field" name="username" placeholder="用户名 (3-24位)" required /><input class="input-field" name="nickname" placeholder="社区昵称" required /><input class="input-field" name="email" type="email" placeholder="邮箱地址" required /><input class="input-field" name="password" type="password" placeholder="密码 (至少6位)" required />` : `<input class="input-field" name="account" placeholder="用户名或邮箱" required /><input class="input-field" name="password" type="password" placeholder="密码" required />`}
          <button class="btn btn-gold" type="submit">${mode === "register" ? "立即注册并登录" : "登录"}</button>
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
    } catch (err) {
      toast(err.message);
    }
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
            <h1 style="margin:0;font-size:24px;">${esc(u.nickname)} <span class="title-chip">${esc(u.equipped_title || "见习小侦探")}</span></h1>
            <div style="opacity:0.9;font-size:13.5px;margin-top:4px;">@${esc(u.username)} · 积分 ${u.points} · 兴趣：${esc(u.favorite_tags || "推理派对")}</div>
            <p style="margin:8px 0 0;font-size:14px;">${esc(u.bio)}</p>
            ${u.signature ? `<div style="margin-top:6px;font-size:12.5px;opacity:0.85;">个性签名：${esc(u.signature)}</div>` : ""}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
          ${badges.map((bid) => {
            const b = state.badgesCatalog.find((x) => x.id === bid) || { icon: "🏅", name: bid, color: "#64748b" };
            return `<span class="badge-pill" style="background:${b.color};">${b.icon} ${esc(b.name)}</span>`;
          }).join("")}
        </div>
      </div>

      <div class="grid-2">
        ${
          isSelf
            ? `
          <div class="white-card">
            <h3 style="margin-top:0;">✨ 个人简介与萌系装扮</h3>
            <form id="profile-form" style="display:flex;flex-direction:column;gap:10px;">
              <input class="input-field" name="nickname" value="${esc(u.nickname)}" placeholder="昵称" />
              <textarea class="input-field" name="bio" rows="2" placeholder="个人简介">${esc(u.bio)}</textarea>
              <input class="input-field" name="signature" value="${esc(u.signature || "")}" placeholder="个性签名" />
              <input class="input-field" name="favorite_tags" value="${esc(u.favorite_tags || "")}" placeholder="兴趣标签（逗号分隔）" />
              <label style="font-size:13px;">选择头像框：
                <select class="input-field" name="avatar_frame">
                  ${state.framesCatalog.map((f) => `<option value="${f.id}" ${u.avatar_frame === f.id ? "selected" : ""}>${f.name}</option>`).join("")}
                </select>
              </label>
              <label style="font-size:13px;">选择主页主题：
                <select class="input-field" name="profile_theme">
                  ${state.themesCatalog.map((t) => `<option value="${t.id}" ${u.profile_theme === t.id ? "selected" : ""}>${t.name}</option>`).join("")}
                </select>
              </label>
              <button class="btn btn-blue" type="submit">保存装扮与简介</button>
            </form>
          </div>`
            : `<div class="white-card"><h3 style="margin-top:0;">⭐ 最近游戏评价 (${(data.reviews || []).length})</h3>${(data.reviews || []).map((r) => `<p style="font-size:13.5px;"><strong>${esc(r.game_slug)}</strong> ⭐${r.rating}：${esc(r.content)}</p>`).join("") || "<p>暂无评价</p>"}</div>`
        }
        <div class="white-card">
          <h3 style="margin-top:0;">📝 发布过的帖子 (${data.posts.length})</h3>
          <ul class="news-list">
            ${data.posts.map((p) => `<li class="news-item" data-post-id="${p.id}"><span>${esc(p.title)}</span><span>💬 ${p.replies_count}</span></li>`).join("") || "<li class='news-item'>暂无发帖</li>"}
          </ul>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll("[data-post-id]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.postId}`)));
  if (isSelf) {
    document.getElementById("profile-form").onsubmit = async (e) => {
      e.preventDefault();
      const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      state.user = res.user;
      toast("个人资料与装扮已保存！");
      renderHeader();
      renderProfilePage();
    };
  }
}

function renderRoute() {
  renderHeader();
  renderFooter();
  const p = window.location.pathname;
  if (p === "/") return renderHome();
  if (p === "/games") return renderGamesPage();
  const gm = p.match(/^\/games\/([^/]+)$/);
  if (gm) return renderGameDetailPage(gm[1]);
  if (p === "/play") return renderPlayPage();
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
    stats: boot.stats,
    announcements: boot.announcements,
    topScores: boot.topScores,
    recentGallery: boot.recentGallery || [],
    chibiRoles: boot.chibiRoles || [],
    badgesCatalog: boot.badgesCatalog || [],
    framesCatalog: boot.framesCatalog || [],
    themesCatalog: boot.themesCatalog || [],
    games: gamesRes.games,
  });
  renderRoute();
}

init();
