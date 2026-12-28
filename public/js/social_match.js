export async function renderDiscoverPage({ state, api, toast, esc, avatarHtml, navigate, mountStickerPopover, uploadImageFile, renderHeader }) {
  const reqTab = new URLSearchParams(window.location.search).get("tab");
  let activeTab = reqTab === "random" ? "random" : "swipe";
  let cards = [];
  let rcState = { status: "idle", waitingCount: 0, room: null };
  let selectedTopic = "随便聊聊";
  const topics = ["随便聊聊", "VRC 跑图", "独立游戏", "象棋切磋"];

  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" id="discover-page-root">
      <div class="white-card" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <h1 style="margin:0;font-size:20px;">偶遇广场 · 划卡交友 &amp; 随机对话</h1>
          <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">右滑喜欢即刻关注，双方互滑直接成为好友；或开启匿名随机对话</div>
        </div>
        <div class="tab-pills" style="align-items:center;">
          ${state.user ? `<button type="button" class="btn btn-sm btn-outline" id="btn-open-swipe-cfg">我的划卡设置 (+积分)</button>` : ""}
          <button type="button" class="tab-pill ${activeTab === "swipe" ? "active" : ""}" data-dtab="swipe">划卡交友</button>
          <button type="button" class="tab-pill ${activeTab === "random" ? "active" : ""}" data-dtab="random">随机对话</button>
        </div>
      </div>
      ${state.user && (!state.user.swipe_headline || !state.user.swipe_looking_for) ? `
        <div class="prof-reward-banner" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <span style="font-size:13px;">设置你的划卡名片（封面照 + 一句话破冰 + 同好标签），立领 <strong>+40~180 积分</strong> 并优先展示给在线社员！</span>
          <button type="button" class="btn btn-sm btn-primary" id="btn-banner-swipe-cfg">立即设置</button>
        </div>
      ` : ""}
      <div id="discover-body"></div>
    </div>
  `;

  function openSwipeSettingsModal() {
    if (!state.user) return navigate("/login");
    const u = state.user;
    let coverUrl = u.swipe_cover_url || "";
    const root = document.getElementById("modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" id="swcfg-bg">
        <div class="modal-box" style="max-width:520px;max-height:90vh;overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="margin:0;font-size:17px;">我的划卡名片设置（完善领 +40~180 积分）</h3>
            <button type="button" class="btn btn-sm btn-outline" id="swcfg-close">✕</button>
          </div>
          <form id="swcfg-form" style="display:flex;flex-direction:column;gap:10px;">
            <label style="font-size:12.5px;display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" id="swcfg-enabled" ${Number(u.swipe_enabled ?? 1) ? "checked" : ""} /> 允许出现在「偶遇划卡」广场
            </label>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <label class="upload-chip" id="swcfg-cover-lbl"><span>上传划卡封面照</span><input type="file" id="swcfg-cover-file" accept="image/*" style="display:none;" /></label>
              <img id="swcfg-cover-prev" src="${esc(coverUrl)}" style="height:40px;border-radius:6px;border:1px solid var(--border);display:${coverUrl ? "inline-block" : "none"};" />
            </div>
            <label style="font-size:12.5px;">一句话破冰 <input class="input-field" name="swipe_headline" value="${esc(u.swipe_headline || "")}" placeholder="如：周末常在 VRC 听歌发呆，欢迎贴贴~" /></label>
            <div>
              <div style="font-size:12.5px;margin-bottom:4px;">想认识的同好：</div>
              <div class="gc-tag-chips" id="swcfg-chips" style="margin-bottom:6px;">
                ${["跑图搭子", "改模交流", "镜前贴贴", "象棋切磋", "独立游戏同好", "语音闲聊", "扩列交友"].map((t) => {
                  const active = String(u.swipe_looking_for || "").split(/[,，]/).map((x) => x.trim()).includes(t);
                  return `<button type="button" class="gc-tag-chip ${active ? "active" : ""}" data-swtag="${esc(t)}">${esc(t)}</button>`;
                }).join("")}
              </div>
              <input class="input-field" name="swipe_looking_for" id="swcfg-looking-in" value="${esc(u.swipe_looking_for || "")}" placeholder="逗号分隔" />
            </div>
            <div class="grid-2" style="gap:8px;">
              <label style="font-size:12.5px;">常活跃时段
                <select class="input-field" name="swipe_active_time">
                  ${["", "白天党", "晚间 20-24点", "熬夜党", "周末出没"].map((t) => `<option value="${esc(t)}" ${(u.swipe_active_time || "") === t ? "selected" : ""}>${t || "不限时段"}</option>`).join("")}
                </select>
              </label>
              <label style="font-size:12.5px;">MBTI / 性格 <input class="input-field" name="swipe_mbti" value="${esc(u.swipe_mbti || "")}" placeholder="如 INFP" /></label>
            </div>
            <button type="submit" class="btn btn-primary">保存划卡设置并领积分</button>
          </form>
        </div>
      </div>
    `;
    document.getElementById("swcfg-close").onclick = () => (root.innerHTML = "");
    document.getElementById("swcfg-bg").onclick = (e) => { if (e.target.id === "swcfg-bg") root.innerHTML = ""; };
    root.querySelectorAll("[data-swtag]").forEach((b) => {
      b.onclick = () => {
        const inp = document.getElementById("swcfg-looking-in");
        const cur = inp.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean);
        const idx = cur.indexOf(b.dataset.swtag);
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(b.dataset.swtag);
        inp.value = cur.join(", ");
        b.classList.toggle("active", idx < 0);
      };
    });
    document.getElementById("swcfg-cover-file").onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f || !uploadImageFile) return;
      try {
        coverUrl = await uploadImageFile(f, { maxWidth: 1080, maxHeight: 720, quality: 0.86 });
        const prev = document.getElementById("swcfg-cover-prev");
        prev.src = coverUrl;
        prev.style.display = "inline-block";
        toast("封面已上传，点击保存生效");
      } catch (err) { toast(err.message); }
    };
    document.getElementById("swcfg-form").onsubmit = async (e) => {
      e.preventDefault();
      const payload = {
        ...Object.fromEntries(new FormData(e.target)),
        swipe_cover_url: coverUrl,
        swipe_enabled: document.getElementById("swcfg-enabled").checked ? 1 : 0,
      };
      const res = await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify(payload) });
      state.user = res.user;
      if (res.profileCompletion) state.profileCompletion = res.profileCompletion;
      root.innerHTML = "";
      toast(res.totalRewardAdded > 0 ? `划卡名片已保存！获得 +${res.totalRewardAdded} 积分！` : "划卡名片已保存！");
      if (renderHeader) renderHeader();
      renderDiscoverPage({ state, api, toast, esc, avatarHtml, navigate, mountStickerPopover, uploadImageFile, renderHeader });
    };
  }

  document.getElementById("btn-open-swipe-cfg")?.addEventListener("click", openSwipeSettingsModal);
  document.getElementById("btn-banner-swipe-cfg")?.addEventListener("click", openSwipeSettingsModal);

  document.querySelectorAll("[data-dtab]").forEach((b) => {
    b.onclick = () => {
      activeTab = b.dataset.dtab;
      document.querySelectorAll("[data-dtab]").forEach((x) => x.classList.toggle("active", x === b));
      drawBody();
    };
  });

  async function loadSwipeCards(reset = false) {
    const res = await api(`/api/discover/cards${reset ? "?reset=1" : ""}`);
    cards = res.cards || [];
  }

  async function loadRandomState() {
    rcState = await api("/api/random-chat/state");
  }

  function showMatchModal(partner) {
    const root = document.getElementById("modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" id="swipe-match-bg">
        <div class="modal-box" style="max-width:400px;text-align:center;padding:28px 24px;">
          <div style="font-size:12px;font-weight:800;color:var(--accent);letter-spacing:0.12em;margin-bottom:6px;">IT'S A MATCH!</div>
          <h3 style="margin:0 0 14px;font-size:20px;">配对成功！已成为互关好友</h3>
          <div style="display:flex;justify-content:center;align-items:center;gap:14px;margin-bottom:16px;">
            ${avatarHtml(state.user, 58)}
            <span style="font-size:22px;color:var(--accent);">♥</span>
            ${avatarHtml(partner, 58)}
          </div>
          <p style="font-size:13px;color:var(--ink-soft);margin:0 0 18px;">你和 <strong>${esc(partner.nickname)}</strong> 互相喜欢了对方，现在可以随时私信开黑~</p>
          <div style="display:flex;gap:8px;justify-content:center;">
            <button type="button" class="btn btn-sm btn-outline" id="sm-close">继续划卡</button>
            <a href="/messages/${esc(partner.username)}" data-nav class="btn btn-sm btn-primary" onclick="document.getElementById('modal-root').innerHTML=''">立即私信</a>
          </div>
        </div>
      </div>
    `;
    document.getElementById("sm-close").onclick = () => (root.innerHTML = "");
    document.getElementById("swipe-match-bg").onclick = (e) => { if (e.target.id === "swipe-match-bg") root.innerHTML = ""; };
  }

  async function doSwipe(action) {
    const top = cards[0];
    if (!top) return;
    if (!state.user) return navigate("/login");
    cards.shift();
    drawSwipe();
    try {
      const res = await api("/api/discover/swipe", {
        method: "POST",
        body: JSON.stringify({ target_username: top.username, action }),
      });
      if (res.matched && res.partner) showMatchModal(res.partner);
      else if (action === "like") toast(`已关注 ${top.nickname}，对方回关即可成为好友~`);
    } catch (err) { toast(err.message); }
  }

  function drawSwipe() {
    const body = document.getElementById("discover-body");
    if (!body) return;
    const top = cards[0];
    const next = cards[1];
    if (!top) {
      body.innerHTML = `
        <div class="white-card" style="max-width:460px;margin:0 auto;text-align:center;padding:36px 24px;">
          <div style="font-size:32px;margin-bottom:8px;">✨</div>
          <h3 style="margin:0 0 8px;">今天的可划社员都看完啦</h3>
          <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">你可以重新浏览之前跳过的社员，或者去「随机对话」即时匹配聊天~</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="btn-swipe-reset">重看跳过的社员</button>
            <button type="button" class="btn btn-outline" id="btn-go-random">试试随机对话</button>
          </div>
        </div>
      `;
      document.getElementById("btn-swipe-reset").onclick = async () => { await loadSwipeCards(true); drawSwipe(); };
      document.getElementById("btn-go-random").onclick = () => document.querySelector('[data-dtab="random"]')?.click();
      return;
    }

    const coverImg = top.swipe_cover_url || top.banner_url || "";
    const lookTags = String(top.swipe_looking_for || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean).slice(0, 4);
    const tags = lookTags.length ? lookTags : String(top.favorite_tags || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean).slice(0, 4);
    body.innerHTML = `
      <div class="swipe-stage">
        <div class="swipe-deck">
          ${next ? `<div class="swipe-card swipe-card-back"></div>` : ""}
          <div class="swipe-card" id="swipe-top-card">
            <div class="swipe-stamp swipe-stamp-like" id="swipe-lbl-like">LIKE</div>
            <div class="swipe-stamp swipe-stamp-pass" id="swipe-lbl-pass">PASS</div>
            <div class="swipe-card-banner" style="${coverImg ? `background-image:url('${esc(coverImg)}');` : ""}">
              <div class="swipe-card-avatar">${avatarHtml(top, 76)}</div>
            </div>
            <div class="swipe-card-info">
              <div style="display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;">
                <strong style="font-size:18px;">${esc(top.nickname)}</strong>
                ${top.is_online ? `<span class="online-pill" style="padding:1px 7px;font-size:11px;"><span class="online-dot"></span>在线</span>` : ""}
                <span class="title-chip">${esc(top.equipped_title || "社员")}</span>
              </div>
              <div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">@${esc(top.username)}${top.vrc_name ? ` · VRC: ${esc(top.vrc_name)}` : ""} · 粉丝 ${top.followers_count || 0}</div>
              ${top.swipe_headline ? `<div class="swipe-headline-box">${esc(top.swipe_headline)}</div>` : `<p style="font-size:13.5px;color:var(--ink-soft);margin:10px 0;line-height:1.6;">${esc(top.signature || top.bio || "这个人很神秘，还没写简介~")}</p>`}
              <div class="swipe-meta-row">
                ${top.swipe_active_time ? `<span class="board-tag">${esc(top.swipe_active_time)}</span>` : ""}
                ${top.swipe_mbti ? `<span class="board-tag">${esc(top.swipe_mbti)}</span>` : ""}
                ${tags.map((t) => `<span class="board-tag">${esc(t)}</span>`).join("")}
              </div>
            </div>
          </div>
        </div>
        <div class="swipe-controls">
          <button type="button" class="swipe-btn swipe-btn-pass" id="btn-swipe-pass" title="跳过">✕</button>
          <button type="button" class="swipe-btn swipe-btn-profile" id="btn-swipe-profile" title="查看主页">主页</button>
          <button type="button" class="swipe-btn swipe-btn-like" id="btn-swipe-like" title="喜欢并关注">♥</button>
        </div>
        <div style="font-size:12px;color:var(--ink-muted);text-align:center;">支持左右拖拽卡片 · 剩余 ${cards.length} 位社员</div>
      </div>
    `;

    document.getElementById("btn-swipe-pass").onclick = () => doSwipe("pass");
    document.getElementById("btn-swipe-like").onclick = () => doSwipe("like");
    document.getElementById("btn-swipe-profile").onclick = () => navigate(`/user/${top.username}`);

    const cardEl = document.getElementById("swipe-top-card");
    const likeLbl = document.getElementById("swipe-lbl-like");
    const passLbl = document.getElementById("swipe-lbl-pass");
    let startX = 0, dx = 0, dragging = false;
    cardEl.onpointerdown = (e) => {
      if (e.target.closest("button, a")) return;
      dragging = true;
      startX = e.clientX;
      dx = 0;
      cardEl.setPointerCapture(e.pointerId);
      cardEl.style.transition = "none";
    };
    cardEl.onpointermove = (e) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      cardEl.style.transform = `translateX(${dx}px) rotate(${dx * 0.045}deg)`;
      likeLbl.style.opacity = dx > 20 ? String(Math.min(1, dx / 95)) : "0";
      passLbl.style.opacity = dx < -20 ? String(Math.min(1, -dx / 95)) : "0";
    };
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      cardEl.style.transition = "transform 0.22s ease";
      if (dx > 85) { doSwipe("like"); return; }
      if (dx < -85) { doSwipe("pass"); return; }
      cardEl.style.transform = "";
      likeLbl.style.opacity = "0";
      passLbl.style.opacity = "0";
    };
    cardEl.onpointerup = endDrag;
    cardEl.onpointercancel = endDrag;
  }

  function drawRandom() {
    const body = document.getElementById("discover-body");
    if (!body) return;
    if (!state.user) {
      body.innerHTML = `<div class="white-card" style="max-width:480px;margin:0 auto;text-align:center;padding:32px;"><p>登录后即可开启匿名随机对话，随时交换名片成为好友~</p><a href="/login" data-nav class="btn btn-primary">立即登录</a></div>`;
      return;
    }

    if (rcState.status === "idle") {
      body.innerHTML = `
        <div class="white-card rc-lobby-card">
          <div style="font-size:32px;margin-bottom:6px;">💬</div>
          <h2 style="margin:0 0 6px;font-size:19px;">匿名随机对话</h2>
          <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">先以「神秘社员」身份匿名畅聊，聊得来随时点击「交换名片」，双方同意后自动互关成好友！</p>
          <div class="bk-mood-pills" style="justify-content:center;margin-bottom:18px;">
            ${topics.map((t) => `<button type="button" class="bk-mood-pill ${selectedTopic === t ? "active" : ""}" data-rctopic="${esc(t)}">${esc(t)}</button>`).join("")}
          </div>
          <button type="button" class="btn btn-primary" id="btn-rc-join" style="min-width:180px;">开始随机匹配</button>
          <div style="font-size:12px;color:var(--ink-muted);margin-top:10px;">当前队列等待人数：${rcState.waitingCount || 0} 人</div>
        </div>
      `;
      body.querySelectorAll("[data-rctopic]").forEach((b) => {
        b.onclick = () => { selectedTopic = b.dataset.rctopic; drawRandom(); };
      });
      document.getElementById("btn-rc-join").onclick = async () => {
        const res = await api("/api/random-chat/join", { method: "POST", body: JSON.stringify({ topic: selectedTopic }) });
        rcState = res;
        drawRandom();
      };
      return;
    }

    if (rcState.status === "waiting") {
      body.innerHTML = `
        <div class="white-card rc-lobby-card">
          <div class="rc-pulse"></div>
          <h3 style="margin:12px 0 6px;">正在为你寻找同好对话对象...</h3>
          <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">话题：${esc(selectedTopic)} · 匹配成功后将自动进入聊天室</p>
          <button type="button" class="btn btn-outline" id="btn-rc-cancel">取消匹配</button>
        </div>
      `;
      document.getElementById("btn-rc-cancel").onclick = async () => {
        await api("/api/random-chat/leave", { method: "POST" });
        rcState = { status: "idle", waitingCount: 0, room: null };
        drawRandom();
      };
      return;
    }

    const room = rcState.room;
    if (!room) { rcState.status = "idle"; return drawRandom(); }
    body.innerHTML = `
      <div class="white-card rc-chat-shell">
        <div class="rc-chat-head">
          <div style="display:flex;align-items:center;gap:10px;">
            ${avatarHtml(room.partner, 36)}
            <div>
              <div style="font-weight:700;font-size:14.5px;">${esc(room.partner.nickname)}</div>
              <div style="font-size:11.5px;color:var(--ink-muted);">话题：${esc(room.topic)}${room.bothRevealed ? ` · 已互关` : ""}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${room.bothRevealed
              ? `<a href="/user/${esc(room.partner.username)}" data-nav class="btn btn-sm btn-primary">查看主页</a>`
              : `<button type="button" class="btn btn-sm btn-primary" id="btn-rc-reveal" ${room.iRevealed ? "disabled" : ""}>${room.iRevealed ? "已请求交换名片" : "交换名片 / 互关"}</button>`}
            <button type="button" class="btn btn-sm btn-outline" id="btn-rc-next">换下一个</button>
            <button type="button" class="btn btn-sm btn-outline" id="btn-rc-leave">结束</button>
          </div>
        </div>
        <div class="rc-chat-log" id="rc-chat-log">
          ${(room.messages || []).length ? room.messages.map((m) => `
            <div class="rc-msg ${m.isMe ? "me" : "them"}">
              <div class="rc-msg-bubble">${esc(m.content)}</div>
              <span class="rc-msg-ts">${esc(m.createdAt || "")}</span>
            </div>
          `).join("") : `<div style="text-align:center;color:var(--ink-muted);font-size:12.5px;margin:auto 0;">已连接！打个招呼吧~</div>`}
        </div>
        <form id="rc-msg-form" style="display:flex;gap:8px;padding-top:10px;border-top:1px solid var(--border);align-items:center;">
          <button type="button" class="btn btn-sm btn-outline" id="btn-rc-stk">${svgIcon("smile", 14)}</button>
          <input class="input-field" id="rc-msg-in" placeholder="输入消息，按回车发送..." autocomplete="off" style="flex:1;" />
          <button type="submit" class="btn btn-sm btn-primary">发送</button>
        </form>
      </div>
    `;
    const logEl = document.getElementById("rc-chat-log");
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
    mountStickerPopover(document.getElementById("btn-rc-stk"), document.getElementById("rc-msg-in"));

    document.getElementById("rc-msg-form").onsubmit = async (e) => {
      e.preventDefault();
      const inp = document.getElementById("rc-msg-in");
      const content = inp.value.trim();
      if (!content) return;
      inp.value = "";
      await api("/api/random-chat/message", { method: "POST", body: JSON.stringify({ content }) });
    };
    const revBtn = document.getElementById("btn-rc-reveal");
    if (revBtn) {
      revBtn.onclick = async () => {
        const res = await api("/api/random-chat/reveal", { method: "POST" });
        rcState.room = res.room;
        toast(res.room?.bothRevealed ? "双方已交换名片并互关成好友！" : "已发送交换名片请求，等待对方同意~");
        drawRandom();
      };
    }
    document.getElementById("btn-rc-leave").onclick = async () => {
      await api("/api/random-chat/leave", { method: "POST" });
      rcState = { status: "idle", waitingCount: 0, room: null };
      drawRandom();
    };
    document.getElementById("btn-rc-next").onclick = async () => {
      await api("/api/random-chat/leave", { method: "POST" });
      rcState = await api("/api/random-chat/join", { method: "POST", body: JSON.stringify({ topic: selectedTopic }) });
      drawRandom();
    };
  }

  async function drawBody() {
    if (activeTab === "swipe") {
      await loadSwipeCards(false);
      drawSwipe();
    } else {
      await loadRandomState();
      drawRandom();
    }
  }

  if (window.__wtRcListeners) {
    window.__wtRcListeners.forEach(([ev, fn]) => window.removeEventListener(ev, fn));
  }
  const onMatched = (e) => {
    if (!document.getElementById("discover-page-root")) return;
    rcState = { status: "matched", waitingCount: 0, room: e.detail.room };
    if (activeTab === "random") drawRandom();
  };
  const onMsg = (e) => {
    if (!document.getElementById("discover-page-root") || !rcState.room) return;
    if (rcState.room.id !== e.detail.roomId) return;
    rcState.room.messages.push(e.detail.message);
    if (activeTab === "random") drawRandom();
  };
  const onEnded = () => {
    if (!document.getElementById("discover-page-root")) return;
    toast("对方已结束本次随机对话");
    rcState = { status: "idle", waitingCount: 0, room: null };
    if (activeTab === "random") drawRandom();
  };
  const onRevealed = (e) => {
    if (!document.getElementById("discover-page-root")) return;
    rcState.room = e.detail.room;
    if (e.detail.room?.bothRevealed) toast("双方已交换名片并互关成好友！");
    if (activeTab === "random") drawRandom();
  };
  window.__wtRcListeners = [
    ["wt:random_chat_matched", onMatched],
    ["wt:random_chat_message", onMsg],
    ["wt:random_chat_ended", onEnded],
    ["wt:random_chat_revealed", onRevealed],
  ];
  window.__wtRcListeners.forEach(([ev, fn]) => window.addEventListener(ev, fn));

  await drawBody();
}
